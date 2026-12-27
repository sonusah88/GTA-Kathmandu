import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createSignboardTexture } from "./textures.js";
import { registerMaterialWithCSMAndShader } from "./pbr_shaders.js";

const SHOWCASE_SIGNS = [
  ["न्यू बानेश्वर प्लाजा", "NEW BANESHWOR PLAZA", "#1e3a8a"],
  ["एभरेष्ट फार्मेसी", "EVEREST PHARMACY", "#b91c1c"],
  ["हिमालयन बेकरी एण्ड क्याफे", "HIMALAYAN BAKERY & CAFE", "#b45309"],
  ["बानेश्वर किराना स्टोर", "BANESHWOR KIRANA STORE", "#0f766e"],
  ["सगरमाथा कफी शप", "SAGARMATHA COFFEE SHOP", "#4c1d95"],
  ["काठमाडौँ बैंक लि.", "KATHMANDU BANK LTD.", "#14532d"],
];

export function isInsideBaneshworShowcase(x, z) {
  return Math.abs(x) <= 155 && Math.abs(z) <= 88;
}

/**
 * Builds the 300m New Baneshwor architectural showcase with full batched geometry merging
 * (~20 draw calls total instead of ~2,000+ individual meshes) + solid grounded foundations.
 */
export function buildNewBaneshworShowcase(scene, buildings, terrainSampler, facTex, csm = null, assetLib = null, surfaceSys = null) {
  const grp = new THREE.Group();
  const pedestrians = [];
  const handledIndices = new Set();
  const obstacleColliders = [];
  const knockableProps = [];
  const surfY = (x, z) => (surfaceSys ? surfaceSys.sampleSurface(x, z).y : terrainSampler(x, z));
  const isRoadSurf = (x, z) => {
    if (!surfaceSys) return false;
    const k = surfaceSys.sampleSurface(x, z).kind;
    return k === "arterial" || k === "street" || k === "bridge" || k === "junction" || k === "alley";
  };

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xb7b1a6, roughness: 0.9, normalMap: facTex.normalMap });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x2c333d, roughness: 0.45, metalness: 0.72 });
  const blueSteelMat = new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.42, metalness: 0.55 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x182b3a, roughness: 0.06, metalness: 0.15, clearcoat: 1.0, envMapIntensity: 1.45 });
  const warmShopMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1d, emissive: 0xffc978, emissiveIntensity: 0.85, roughness: 0.4 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x5c6672, roughness: 0.55, metalness: 0.5 });
  const tankBlackMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.45 });
  const tankBlueMat = new THREE.MeshStandardMaterial({ color: 0x1b4f94, roughness: 0.42 });
  const dirtMat = new THREE.MeshStandardMaterial({
    color: 0x3b3126,
    map: assetLib?.pbr?.brown_mud_leaves_01?.map || null,
    roughness: 0.96,
  });
  for (const m of [concreteMat, darkMetalMat, blueSteelMat, glassMat, shutterMat]) {
    registerMaterialWithCSMAndShader(m, csm, "ktm_showcase");
  }

  const wallPalettes = [0xe8d5b5, 0xd49d7a, 0xc4d4e0, 0xe2dcd0, 0xc26e58, 0xb8c0c9];
  const wallMats = wallPalettes.map((hex, i) => {
    const useBrick = i % 3 === 1 && assetLib?.pbr?.brick_4;
    const usePlaster = !useBrick && assetLib?.pbr?.damaged_plaster;
    const pbrSet = useBrick ? assetLib.pbr.brick_4 : (usePlaster ? assetLib.pbr.damaged_plaster : null);
    const wm = new THREE.MeshStandardMaterial({
      color: hex,
      map: pbrSet ? pbrSet.map : null,
      normalMap: pbrSet ? pbrSet.normalMap : facTex.normalMap,
      roughnessMap: pbrSet ? pbrSet.roughnessMap : null,
      aoMap: pbrSet ? pbrSet.aoMap : null,
      roughness: 0.86,
    });
    registerMaterialWithCSMAndShader(wm, csm, `ktm_swall_${i}`);
    return wm;
  });

  const signTexs = SHOWCASE_SIGNS.map(([ne, en, bg]) => createSignboardTexture(ne, en, bg));
  const signMats = signTexs.map((tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));

  // Per-material batch geometry buckets for massive draw-call reduction
  const buckets = new Map();
  const pushGeo = (key, mat, rawGeo, mat4, castShadow = true) => {
    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
    g.applyMatrix4(mat4);
    if (!g.attributes.uv) {
      g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    if (!buckets.has(key)) buckets.set(key, { mat, geos: [], castShadow });
    buckets.get(key).geos.push(g);
  };

  const bMat = new THREE.Matrix4();
  const lMat = new THREE.Matrix4();
  const wMat4 = new THREE.Matrix4();
  const posV = new THREE.Vector3();
  const quatV = new THREE.Quaternion();
  const scaleV = new THREE.Vector3();
  const eulerV = new THREE.Euler();

  const pushBox = (key, mat, bw, bh, bd, px, py, pz, rx = 0, ry = 0, castShadow = true, parentMat = bMat) => {
    const g = new THREE.BoxGeometry(bw, bh, bd).toNonIndexed();
    eulerV.set(rx, ry, 0);
    quatV.setFromEuler(eulerV);
    posV.set(px, py, pz);
    scaleV.set(1, 1, 1);
    lMat.compose(posV, quatV, scaleV);
    wMat4.multiplyMatrices(parentMat, lMat);
    pushGeo(key, mat, g, wMat4, castShadow);
    g.dispose();
  };

  const cylTankGeo = new THREE.CylinderGeometry(0.65, 0.65, 1.4, 10).toNonIndexed();
  const pipeGeoUnit = new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6).toNonIndexed();
  // Note: Streetfront 3D buildings across New Baneshwor & all Kathmandu corridors are built uniformly
  // by KathmanduBuildingFactory.js (balconies, open lit shops, corrugated shutters, Noto Devanagari signage, rooftops).
  cylTankGeo.dispose();
  pipeGeoUnit.dispose();

  // 2. Central Concrete Median Planters superseded cleanly by spline-aligned RoadDividerBuilder (removed axis-aligned duplicates)
  const idMat = new THREE.Matrix4();

  // 3. New Baneshwor Pedestrian Steel Skybridge moved cleanly to KathmanduBridgeBuilder (>= 6.05 m headroom, stairs on outer footpaths)

  // 4. BICC Colonade & Fountain
  const biccY = terrainSampler(151.05, 64.09);
  for (let cx = -30; cx <= 30; cx += 6) {
    pushBox("concrete", concreteMat, 1.1, 16.5, 1.4, 151.05 + cx, biccY + 8.25, 64.09 - 28.4, 0, 0, true, idMat);
  }
  const ftnY = terrainSampler(151.05, 22.0);
  const fountainRim = new THREE.Mesh(new THREE.TorusGeometry(12, 0.6, 8, 32), concreteMat);
  fountainRim.rotation.x = Math.PI / 2;
  fountainRim.position.set(151.05, ftnY + 0.35, 22.0);
  const fountainWater = new THREE.Mesh(new THREE.CircleGeometry(11.6, 32), new THREE.MeshStandardMaterial({ color: 0x2d5863, roughness: 0.15, metalness: 0.3 }));
  fountainWater.rotation.x = -Math.PI / 2;
  fountainWater.position.set(151.05, ftnY + 0.40, 22.0);
  grp.add(fountainRim, fountainWater);
  obstacleColliders.push({ x: 151.05, z: 22.0, r: 12.5, kind: "fountain" });

  // Merge all showcase material buckets into ~16 total meshes (down from ~2,000!)
  for (const { mat, geos, castShadow } of buckets.values()) {
    if (!geos.length) continue;
    const merged = mergeGeometries(geos, false);
    if (merged) {
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      grp.add(m);
    }
    for (const g of geos) g.dispose();
  }

  // 5. NEA Underground Feeder Pillars & Side-Street Utility Poles
  const isBlockedSpot = (x, z) => (surfaceSys ? surfaceSys.isPointInAsphaltOrJunction(x, z, -1, 1.5, 3) || surfaceSys.nearJunction(x, z, 16.5) : isRoadSurf(x, z));
  for (const fx of [-90, -25, 35, 95]) {
    if (isBlockedSpot(fx, 11.5)) continue;
    const feeder = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.7), new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.5 }));
    feeder.position.set(fx, surfY(fx, 11.5) + 0.75, 11.5);
    grp.add(feeder);
    obstacleColliders.push({ x: fx, z: 11.5, w: 0.9, d: 0.7, rot: 0, kind: "feeder" });
  }
  for (const sideX of [-18, 22]) {
    const poleCoords = [];
    for (let pz = -80; pz <= 80; pz += 32) {
      if (Math.abs(pz) < 18 || isRoadSurf(sideX, pz)) continue;
      const py = surfY(sideX, pz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 8.8, 6), concreteMat);
      pole.position.set(sideX, py + 4.4, pz);
      pole.castShadow = false;
      grp.add(pole);
      poleCoords.push(new THREE.Vector3(sideX, py + 8.3, pz));
      const pid = `sh_pole_${knockableProps.length}`;
      knockableProps.push({ id: pid, mesh: pole, origX: sideX, origY: py + 4.4, origZ: pz, origYaw: 0, baseOffsetY: 4.4, x: sideX, y: py + 4.4, z: pz, vx: 0, vy: 0, vz: 0, avx: 0, avz: 0, knocked: false, timer: 0, kind: "pole" });
      obstacleColliders.push({ x: sideX, z: pz, r: 0.25, kind: "pole", knockableId: pid });
    }
    const cableGeos = [];
    for (let i = 0; i < poleCoords.length - 1; i++) {
      if (Math.abs(poleCoords[i].z - poleCoords[i + 1].z) > 40) continue;
      const mid = poleCoords[i].clone().lerp(poleCoords[i + 1], 0.5);
      mid.y -= 0.85;
      const curve = new THREE.QuadraticBezierCurve3(poleCoords[i], mid, poleCoords[i + 1]);
      cableGeos.push(new THREE.TubeGeometry(curve, 6, 0.045, 5, false).toNonIndexed());
    }
    if (cableGeos.length) {
      const mc = mergeGeometries(cableGeos, false);
      if (mc) grp.add(new THREE.Mesh(mc, darkMetalMat));
      cableGeos.forEach((g) => g.dispose());
    }
  }

  // 6. Showcase 3D Botanical Trees (single merged instanced batch)
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x4b7f48, roughness: 0.88 });
  const showcaseTreePts = [];
  for (const [tx, tz] of [[-110, -13], [-75, 13], [-18, -14], [18, 14], [75, -13], [115, 13]]) {
    if (isRoadSurf(tx, tz)) continue;
    const ty = surfY(tx, tz);
    obstacleColliders.push({ x: tx, z: tz, r: 0.36, kind: "tree" });
    showcaseTreePts.push([tx, ty + 4.8, tz]);
  }
  if (showcaseTreePts.length) {
    const tInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.3, 1), treeMat, showcaseTreePts.length);
    tInst.castShadow = true;
    const td = new THREE.Object3D();
    showcaseTreePts.forEach(([x, y, z], idx) => { td.position.set(x, y, z); td.updateMatrix(); tInst.setMatrixAt(idx, td.matrix); });
    tInst.instanceMatrix.needsUpdate = true;
    grp.add(tInst);
  }

  const stallSrc = assetLib?.models?.ktm_roadside_stall;
  const crateSrc = assetLib?.models?.ktm_market_crate;
  const binSrc = assetLib?.models?.ktm_trash_bin;
  const benchSrc = assetLib?.models?.painted_wooden_bench;
  for (const [sx, sz, yaw] of [[-95, -12.6, 0], [-62, 12.6, Math.PI], [34, -12.6, 0], [82, 12.6, Math.PI]]) {
    if (isRoadSurf(sx, sz)) continue;
    const sy = surfY(sx, sz);
    if (stallSrc) {
      const st = stallSrc.clone();
      st.position.set(sx, sy, sz);
      st.rotation.y = yaw;
      st.traverse((ch) => { if (ch.isMesh) ch.castShadow = false; });
      grp.add(st);
      obstacleColliders.push({ x: sx, z: sz, w: 3.2, d: 2.0, rot: yaw, kind: "stall" });
    }
    if (crateSrc) {
      const cy = surfY(sx + 2.4, sz);
      const cr = crateSrc.clone();
      cr.position.set(sx + 2.4, cy, sz);
      cr.traverse((ch) => { if (ch.isMesh) ch.castShadow = false; });
      grp.add(cr);
      const kid = `crate_${knockableProps.length}`;
      knockableProps.push({ id: kid, mesh: cr, origX: sx + 2.4, origY: cy, origZ: sz, origYaw: 0, x: sx + 2.4, y: cy, z: sz, vx: 0, vy: 0, vz: 0, avx: 0, avz: 0, knocked: false, timer: 0, kind: "prop" });
      obstacleColliders.push({ x: sx + 2.4, z: sz, r: 0.55, kind: "prop", knockableId: kid });
    }
    if (binSrc) {
      const by = surfY(sx - 2.4, sz);
      const bn = binSrc.clone();
      bn.position.set(sx - 2.4, by, sz);
      bn.traverse((ch) => { if (ch.isMesh) ch.castShadow = false; });
      grp.add(bn);
      const bid = `bin_${knockableProps.length}`;
      knockableProps.push({ id: bid, mesh: bn, origX: sx - 2.4, origY: by, origZ: sz, origYaw: 0, x: sx - 2.4, y: by, z: sz, vx: 0, vy: 0, vz: 0, avx: 0, avz: 0, knocked: false, timer: 0, kind: "pole" });
      obstacleColliders.push({ x: sx - 2.4, z: sz, r: 0.38, kind: "pole", knockableId: bid });
    }
    if (benchSrc) {
      const bcy = surfY(sx + 5.2, sz);
      const bc = benchSrc.clone();
      bc.position.set(sx + 5.2, bcy, sz);
      bc.rotation.y = yaw;
      bc.traverse((ch) => { if (ch.isMesh) ch.castShadow = false; });
      grp.add(bc);
      const beid = `bench_${knockableProps.length}`;
      knockableProps.push({ id: beid, mesh: bc, origX: sx + 5.2, origY: bcy, origZ: sz, origYaw: yaw, x: sx + 5.2, y: bcy, z: sz, vx: 0, vy: 0, vz: 0, avx: 0, avz: 0, knocked: false, timer: 0, kind: "prop" });
      obstacleColliders.push({ x: sx + 5.2, z: sz, w: 1.8, d: 0.7, rot: yaw, kind: "prop", knockableId: beid });
    }
  }

  scene.add(grp);
  return { grp, pedestrians, handledIndices, obstacleColliders, knockableProps };
}
