import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";
import { createCarContactShadowTexture } from "../../modules/textures.js";

/**
 * Zero-Config Three.js CC0/Manifest GLB Vehicle Auto-Importer & Normalizer:
 * - Reads ./public/models/vehicles/vehicle_manifest.json
 * - Reuses ONE singleton GLTFLoader + MeshoptDecoder + local DRACOLoader/KTX2Loader
 * - Auto-orients (+Z forward), scales to exact real-world Kathmandu meter dimensions,
 *   locks tire bottom strictly to Y=0.000, extracts & pivot-centers wheel nodes (zero wobble!),
 *   upgrades materials to clearcoat automotive PBR (albedo <= #cfd4d8),
 *   and attaches 2026 Bagmati bumper plates + contact shadow + emissive lenses.
 */

const PALETTE_HEX = [
  0xcfd4d8, // Pearl White (<= #cfd4d8 clamp)
  0xd0d4d8, // Taxi White
  0x94a3b8, // Metallic Silver
  0x334155, // Slate Graphite
  0x7f1d1d, // Deep Crimson
  0x1e3a8a, // Napoli / Royal Blue
  0x57534e, // Earth Metallic
  0x0d8a32, // Sajha Coop Green
  0xd49934, // Nepal Yatayat Ochre
  0x181b20, // Utility Obsidian
];

let _shadowTex = null;
let _plateAtlasMat = null;

function getShadowTex() {
  if (!_shadowTex) _shadowTex = createCarContactShadowTexture();
  return _shadowTex;
}

function getBagmatiPlateMat() {
  if (_plateAtlasMat) return _plateAtlasMat;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 64;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = "#dc143c";
  ctx.fillRect(10, 10, 24, 44);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BAGMATI", 142, 24);
  ctx.font = "bold 24px monospace";
  ctx.fillText("BAA 2082", 142, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _plateAtlasMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.38,
    metalness: 0.15,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.12,
  });
  return _plateAtlasMat;
}

class VehicleGLBAutoImporterImpl {
  constructor() {
    this.manifest = null;
    this.entries = new Map();
    this.lod0Prototypes = new Map();
    this.lod1Prototypes = new Map();
    this.sharedPaintPalette = new Map();
    this.sharedGlassMat = null;
    this.sharedTireMat = null;
    this.sharedChromeMat = null;
    this.sharedBrakeMat = null;
    this.sharedHeadMat = null;
    this.loader = null;
    this.dracoLoader = null;
    this.ktx2Loader = null;
    this.renderer = null;
    this.stats = {
      manifestCount: 0,
      preloadMs: 0,
      warmupMs: 0,
      normalizedSpecs: {},
      errors: [],
    };
  }

  async _ensureLoader(renderer = null, csm = null) {
    if (!this.loader) {
      this.loader = new GLTFLoader();
      this.dracoLoader = new DRACOLoader();
      this.dracoLoader.setDecoderPath("./decoders/draco/");
      this.loader.setDRACOLoader(this.dracoLoader);

      this.ktx2Loader = new KTX2Loader();
      this.ktx2Loader.setTranscoderPath("./decoders/basis/");
      if (renderer) {
        this.renderer = renderer;
        try { this.ktx2Loader.detectSupport(renderer); } catch {}
      }
      this.loader.setKTX2Loader(this.ktx2Loader);

      if (MeshoptDecoder.ready) await MeshoptDecoder.ready;
      this.loader.setMeshoptDecoder(MeshoptDecoder);
    } else if (renderer && !this.renderer && this.ktx2Loader) {
      this.renderer = renderer;
      try { this.ktx2Loader.detectSupport(renderer); } catch {}
    }

    if (!this.sharedGlassMat) {
      this.sharedGlassMat = new THREE.MeshPhysicalMaterial({
        color: 0x0f1d2a,
        roughness: 0.06,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.2,
        transparent: true,
        opacity: 0.68,
      });
      this.sharedTireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.85, metalness: 0.04 });
      this.sharedChromeMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe2, roughness: 0.22, metalness: 0.85 });
      this.sharedBrakeMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0xff2020, emissiveIntensity: 0.35, roughness: 0.22 });
      this.sharedHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: 0xffeeb8, emissiveIntensity: 0.22, roughness: 0.2 });

      for (const m of [this.sharedGlassMat, this.sharedTireMat, this.sharedChromeMat, this.sharedBrakeMat, this.sharedHeadMat]) {
        registerMaterialWithCSMAndShader(m, csm, "auto_importer_shared");
      }
      for (const hex of PALETTE_HEX) {
        const pm = new THREE.MeshPhysicalMaterial({
          color: hex,
          roughness: 0.22,
          metalness: 0.18,
          clearcoat: 0.78,
          clearcoatRoughness: 0.12,
          envMapIntensity: 0.74,
        });
        registerMaterialWithCSMAndShader(pm, csm, `auto_palette_${hex.toString(16)}`);
        this.sharedPaintPalette.set(hex, pm);
      }
    }
  }

  _loadGlb(url) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.stats.errors.push(`Timeout: ${url}`);
        resolve(null);
      }, 12000);
      this.loader.load(
        url,
        (gltf) => { clearTimeout(timer); resolve(gltf.scene); },
        undefined,
        (err) => {
          clearTimeout(timer);
          this.stats.errors.push(`Error ${url}: ${err?.message || err}`);
          resolve(null);
        }
      );
    });
  }

  _upgradeAndNormalize(rawRoot, entry, isLod1, csm = null) {
    const wrapper = new THREE.Group();
    wrapper.name = `${entry.id}_${isLod1 ? "lod1" : "lod0"}`;
    const inner = new THREE.Group();
    inner.add(rawRoot);
    wrapper.add(inner);

    // Strip police roof lightbars / siren emblems so CC0 models adapt cleanly to civilian Kathmandu traffic
    const toStrip = [];
    rawRoot.traverse((o) => {
      if (!o.isMesh) return;
      const mn = ((o.material?.name || "") + " " + (o.name || "")).toLowerCase();
      if (mn.includes("siren") || mn.includes("lightbar")) toStrip.push(o);
    });
    for (const s of toStrip) s.parent?.remove(s);

    rawRoot.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(inner);
    const sz = box.getSize(new THREE.Vector3());

    // Auto-axis detection: fix Z-up exports AND align longest horizontal axis along forward +Z
    if (sz.y > sz.z * 1.45 && sz.y > sz.x * 1.45) {
      inner.rotation.x -= Math.PI * 0.5;
      inner.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(inner);
    }
    const szH = box.getSize(new THREE.Vector3());
    if (szH.x > szH.z * 1.15) {
      inner.rotation.y += Math.PI * 0.5;
    }
    if (entry.yawOffsetDeg) {
      inner.rotation.y += THREE.MathUtils.degToRad(entry.yawOffsetDeg);
    }

    inner.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(inner);
    const alignedSz = box.getSize(new THREE.Vector3());
    const scaleFactor = (entry.targetLengthM || alignedSz.z || 4.3) / Math.max(0.1, alignedSz.z);
    inner.scale.setScalar(scaleFactor);

    inner.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(inner);
    const center = box.getCenter(new THREE.Vector3());
    // Ground-zero tire lock (minY = 0.000) & horizontal centering (x=0, z=0)
    inner.position.set(-center.x * 1.0, -box.min.y, -center.z * 1.0);
    // Keep exact shift vector relative to pre-position
    inner.position.set(-center.x, -box.min.y, -center.z);
    wrapper.updateMatrixWorld(true);

    const finalBox = new THREE.Box3().setFromObject(wrapper);
    const finalSize = finalBox.getSize(new THREE.Vector3());

    // Auto wheel extraction & pivot centering on LOD0 so wheels spin with ZERO axle wobble!
    const wheelPivots = { front: [], rear: [] };
    let measuredWheelRadius = 0.35;
    if (!isLod1) {
      const wheelCandidates = [];
      const wheelNames = new Set((entry.detectedWheelNodes || []).map((n) => n.toLowerCase()));
      const isAncestor = (anc, desc) => {
        let cur = desc?.parent;
        while (cur) { if (cur === anc) return true; cur = cur.parent; }
        return false;
      };
      wrapper.traverse((node) => {
        const nl = (node.name || "").toLowerCase();
        if (!nl) return;
        if (wheelNames.has(nl) || /wheel|tire|tyre|front_l|front_r|rear_l|rear_r/i.test(nl)) {
          if (node !== wrapper && node !== inner && !wheelCandidates.some((p) => p === node || isAncestor(p, node))) {
            wheelCandidates.push(node);
          }
        }
      });

      const radii = [];
      for (const wNode of wheelCandidates) {
        wNode.updateMatrixWorld(true);
        const wb = new THREE.Box3().setFromObject(wNode);
        if (wb.isEmpty()) continue;
        const wCenterWorld = wb.getCenter(new THREE.Vector3());
        const wSize = wb.getSize(new THREE.Vector3());
        const wRad = Math.max(0.18, Math.min(0.65, 0.5 * Math.max(wSize.y, wSize.z)));
        radii.push(wRad);

        // Bake current world orientation/scale of wheel meshes around centered pivot origin at (cx, cy, cz)
        const pivot = new THREE.Group();
        pivot.name = `${wNode.name}_Pivot`;
        pivot.position.copy(wCenterWorld);
        wrapper.add(pivot);

        const meshes = [];
        wNode.traverse((ch) => { if (ch.isMesh) meshes.push(ch); });
        for (const m of meshes) {
          m.updateMatrixWorld(true);
          const geoClone = m.geometry.clone();
          const mRel = new THREE.Matrix4().makeTranslation(-wCenterWorld.x, -wCenterWorld.y, -wCenterWorld.z);
          mRel.multiply(m.matrixWorld);
          geoClone.applyMatrix4(mRel);
          const newMesh = new THREE.Mesh(geoClone, m.material);
          newMesh.castShadow = true;
          newMesh.receiveShadow = true;
          pivot.add(newMesh);
          m.parent?.remove(m);
        }
        wNode.visible = false;
        if (wCenterWorld.z >= 0) wheelPivots.front.push(pivot);
        else wheelPivots.rear.push(pivot);
      }
      if (radii.length) {
        measuredWheelRadius = radii.reduce((a, b) => a + b, 0) / radii.length;
      }
    }

    // Automatic GTA V Clearcoat PBR material upgrade (never leaves flat/whiteout diffuse!)
    const paintHexDefault = entry.category === "taxi_hatchback"
      ? 0xd0d4d8
      : (entry.category === "bus_transit" ? 0x0d8a32 : (entry.category === "suv_hero" ? 0xcfd4d8 : 0x334155));

    wrapper.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      o.castShadow = !isLod1;
      o.receiveShadow = true;
      const m = o.material;
      const mn = (m.name || "").toLowerCase();

      if (mn.includes("glass") || mn.includes("window") || mn.includes("windshield")) {
        o.material = this.sharedGlassMat;
        o.castShadow = false;
      } else if (mn.includes("tire") || mn.includes("tyre") || mn.includes("rubber") || mn.includes("black")) {
        o.material = mn.includes("tire") || mn.includes("tyre") || mn.includes("rubber") ? this.sharedTireMat : m;
        if (o.material.isMeshStandardMaterial && !o.material.map) {
          o.material.roughness = 0.84;
          registerMaterialWithCSMAndShader(o.material, csm, `auto_trim_${entry.id}`);
        }
      } else if (mn.includes("chrome") || mn.includes("rim") || mn.includes("metal") || mn.includes("grey")) {
        o.material = this.sharedChromeMat;
      } else if (mn.includes("tail") || mn.includes("brake") || mn.includes("red")) {
        o.material = this.sharedBrakeMat;
      } else if (mn.includes("head") || mn.includes("light")) {
        o.material = this.sharedHeadMat;
      } else if (m.isMeshStandardMaterial) {
        const c = m.color ? m.color.clone() : new THREE.Color(paintHexDefault);
        // Albedo luminance cap <= #cfd4d8 so sky/sun never blows out white surfaces
        if (c.r > 0.81 && c.g > 0.83 && c.b > 0.85) c.setHex(0xcfd4d8);
        const up = new THREE.MeshPhysicalMaterial({
          color: c,
          map: m.map || null,
          normalMap: m.normalMap || null,
          roughness: m.map ? 0.28 : 0.22,
          metalness: 0.18,
          clearcoat: isLod1 ? 0.25 : 0.78,
          clearcoatRoughness: 0.12,
          envMapIntensity: 0.74,
        });
        up.name = m.name || "Car_Paint_PBR";
        registerMaterialWithCSMAndShader(up, csm, `auto_pbr_${entry.id}_${up.name}`);
        o.material = up;
      }
    });

    // Attach Bagmati Embossed Plates (+Z front and -Z rear bumper centers) + AO contact shadow on LOD0
    if (!isLod1) {
      const plateMat = getBagmatiPlateMat();
      const pw = entry.category === "motorcycle_scooter" ? 0.24 : 0.43;
      const ph = entry.category === "motorcycle_scooter" ? 0.08 : 0.11;
      const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), plateMat);
      fPlate.position.set(0, Math.max(0.32, finalSize.y * 0.26), finalBox.max.z + 0.015);
      const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), plateMat);
      rPlate.position.set(0, Math.max(0.36, finalSize.y * 0.30), finalBox.min.z - 0.015);
      rPlate.rotation.y = Math.PI;
      wrapper.add(fPlate, rPlate);

      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(finalSize.x * 1.28, finalSize.z * 1.14),
        new THREE.MeshBasicMaterial({ map: getShadowTex(), transparent: true, opacity: 0.72, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI * 0.5;
      shadow.position.y = 0.025;
      wrapper.add(shadow);
    }

    wrapper.userData.normalizedMeta = {
      id: entry.id,
      category: entry.category,
      size: { x: +finalSize.x.toFixed(3), y: +finalSize.y.toFixed(3), z: +finalSize.z.toFixed(3) },
      minY: +finalBox.min.y.toFixed(4),
      wheelRadius: +measuredWheelRadius.toFixed(3),
      wheelPivotCount: wheelPivots.front.length + wheelPivots.rear.length,
    };
    this._batchStaticNonWheelMeshes(wrapper, wheelPivots);
    if (!isLod1) {
      this.stats.normalizedSpecs[entry.id] = wrapper.userData.normalizedMeta;
    }
    return wrapper;
  }

  _batchStaticNonWheelMeshes(wrapper, wheelPivots) {
    wrapper.updateMatrixWorld(true);
    const invW = new THREE.Matrix4().copy(wrapper.matrixWorld).invert();
    const pivotSet = new Set([...(wheelPivots?.front || []), ...(wheelPivots?.rear || [])]);
    const isUnderWheel = (node) => {
      let cur = node;
      while (cur) { if (pivotSet.has(cur)) return true; cur = cur.parent; }
      return false;
    };
    const byMat = new Map();
    const toRemove = [];
    wrapper.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry || !o.material || Array.isArray(o.material)) return;
      if (isUnderWheel(o)) return;
      o.castShadow = false;
      const hasCol = Boolean(o.material.vertexColors && o.geometry.attributes?.color);
      const key = `${o.material.uuid}_${hasCol ? 1 : 0}`;
      let rec = byMat.get(key);
      if (!rec) { rec = { mat: o.material, hasCol, geos: [] }; byMat.set(key, rec); }
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const [attrName, itemSize] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]]) {
        const attr = g.attributes[attrName];
        if (!attr || (attr.array instanceof Float32Array && !attr.normalized)) continue;
        const arr = new Float32Array(attr.count * itemSize);
        for (let ai = 0; ai < attr.count; ai++) {
          arr[ai * itemSize] = attr.getX(ai);
          if (itemSize >= 2) arr[ai * itemSize + 1] = attr.getY(ai);
          if (itemSize >= 3) arr[ai * itemSize + 2] = attr.getZ(ai);
        }
        g.setAttribute(attrName, new THREE.BufferAttribute(arr, itemSize));
      }
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(invW, o.matrixWorld));
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      for (const a of Object.keys(g.attributes)) {
        if (a !== "position" && a !== "normal" && a !== "uv" && !(rec.hasCol && a === "color")) g.deleteAttribute(a);
      }
      rec.geos.push(g);
      toRemove.push(o);
    });
    if (toRemove.length <= byMat.size + 1) {
      for (const rec of byMat.values()) rec.geos.forEach((g) => g.dispose());
      return;
    }
    for (const o of toRemove) o.parent?.remove(o);
    for (const rec of byMat.values()) {
      const merged = mergeGeometries(rec.geos, false);
      rec.geos.forEach((g) => g.dispose());
      if (merged) {
        const m = new THREE.Mesh(merged, rec.mat);
        m.castShadow = false;
        m.receiveShadow = true;
        wrapper.add(m);
      }
    }
  }

  async preloadFromManifest(renderer = null, csm = null, manifestUrl = "./public/models/vehicles/vehicle_manifest.json") {
    if (typeof window !== "undefined" && window.__isHeadlessNodeTest) return null;
    await this._ensureLoader(renderer, csm);
    const t0 = performance.now();
    try {
      const res = await fetch(manifestUrl);
      if (!res.ok) return null;
      this.manifest = await res.json();
    } catch (e) {
      this.stats.errors.push(`Manifest fetch failed: ${e?.message || e}`);
      return null;
    }

    const list = this.manifest?.vehicles || [];
    this.stats.manifestCount = list.length;

    await Promise.allSettled(
      list.map(async (entry) => {
        try {
          this.entries.set(entry.id, entry);
          const [raw0, raw1] = await Promise.all([
            this._loadGlb(entry.lod0Url),
            this._loadGlb(entry.lod1Url),
          ]);
          if (raw0) this.lod0Prototypes.set(entry.id, this._upgradeAndNormalize(raw0, entry, false, csm));
          if (raw1) this.lod1Prototypes.set(entry.id, this._upgradeAndNormalize(raw1, entry, true, csm));
        } catch (err) {
          this.stats.errors.push(`Normalize ${entry.id}: ${err?.message || err}`);
        }
      })
    );

    this.stats.preloadMs = Number((performance.now() - t0).toFixed(1));
    return this.stats;
  }

  async warmupGpu(renderer, scene, camera) {
    if (!renderer || !camera) return 0;
    const t0 = performance.now();
    const warmupGrp = new THREE.Group();
    const seenTex = new Set();
    for (const proto of [...this.lod0Prototypes.values(), ...this.lod1Prototypes.values()]) {
      proto.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const m = o.material;
        for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap"]) {
          if (m[k] && !seenTex.has(m[k])) {
            seenTex.add(m[k]);
            try { renderer.initTexture(m[k]); } catch {}
          }
        }
      });
      const c = proto.clone();
      c.position.set(0, -600, 0);
      c.frustumCulled = false;
      warmupGrp.add(c);
    }
    if (scene) scene.add(warmupGrp);
    if (renderer.compileAsync) {
      try { await renderer.compileAsync(warmupGrp, camera, scene); } catch {}
    }
    if (scene) scene.remove(warmupGrp);
    this.stats.warmupMs = Number((performance.now() - t0).toFixed(1));
    return this.stats.warmupMs;
  }

  /**
   * Instantiates a normalized CC0/CC-BY prototype in < 1ms sharing geometry & palette materials.
   */
  cloneVehicle(id, { lod1 = false, paintHex = null } = {}) {
    const map = lod1 ? this.lod1Prototypes : this.lod0Prototypes;
    const src = map.get(id);
    if (!src) return null;
    const inst = src.clone();
    if (paintHex && this.sharedPaintPalette.has(paintHex)) {
      const sharedMat = this.sharedPaintPalette.get(paintHex);
      inst.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mn = (o.material.name || "").toLowerCase();
        if (mn.includes("paint") || mn.includes("car") || mn.includes("body") || mn.includes("blue") || mn.includes("red") || mn.includes("yellow")) {
          if (!o.material.map) o.material = sharedMat;
        }
      });
    }
    // Re-index cloned wheel pivots by name suffix `_Pivot`
    const pivots = { front: [], rear: [] };
    inst.traverse((n) => {
      if (n.name && n.name.endsWith("_Pivot")) {
        if (n.position.z >= 0) pivots.front.push(n);
        else pivots.rear.push(n);
      }
    });
    inst.userData.wheelPivots = pivots;
    inst.userData.normalizedMeta = src.userData.normalizedMeta;
    return inst;
  }
}

export const vehicleGLBAutoImporter = new VehicleGLBAutoImporterImpl();
