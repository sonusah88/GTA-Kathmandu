import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createSpeciesFoliageTexture, createFallenPetalTexture } from "./foliage_and_highway_textures.js";
import { createGTAVFoliageMaterial } from "./foliage_shaders.js";
import { registerMaterialWithCSMAndShader } from "./pbr_shaders.js";
import {
  applyBotanicalFoliageMaterial,
  buildCleanKathmanduTreeGeometries,
  createCleanLeafClusterTexture,
  normalizeFoliageNormalsToCrown,
} from "../src/materials/FoliageShaderFix.js";

function makeOrganicCrownFallbackGeo(radiusX = 3.2, radiusY = 2.6, centerY = 5.4) {
  const parts = [];
  const offsets = [
    [0, 0, 0, 1.0],
    [radiusX * 0.45, -radiusY * 0.12, radiusX * 0.25, 0.72],
    [-radiusX * 0.45, -radiusY * 0.10, -radiusX * 0.22, 0.74],
    [radiusX * 0.15, radiusY * 0.35, -radiusX * 0.35, 0.68],
    [-radiusX * 0.18, radiusY * 0.32, radiusX * 0.38, 0.65],
  ];
  for (const [ox, oy, oz, sc] of offsets) {
    const g = new THREE.IcosahedronGeometry(radiusX * 0.62 * sc, 1).toNonIndexed();
    g.scale(1.0, radiusY / Math.max(0.5, radiusX), 1.0);
    g.translate(ox, centerY + oy, oz);
    parts.push(g);
  }
  return mergeGeometries(parts, false);
}

function makeOrganicShrubFallbackGeo(w = 1.65, h = 1.25) {
  const parts = [];
  const offsets = [[0, 0, 0, 1.0], [w * 0.28, -h * 0.08, w * 0.22, 0.72], [-w * 0.26, -h * 0.06, -w * 0.20, 0.74]];
  for (const [ox, oy, oz, sc] of offsets) {
    const g = new THREE.IcosahedronGeometry(w * 0.36 * sc, 0).toNonIndexed();
    g.scale(1.0, h / Math.max(0.4, w), 1.0);
    g.translate(ox, h * 0.42 + oy, oz);
    parts.push(g);
  }
  return mergeGeometries(parts, false);
}

function makeGrassTuftGeo() {
  // Genuine curved 3D tapered grass blades (7 blades radially splayed — zero flat PlaneGeometry billboards)
  const positions = [];
  const normals = [];
  const uvs = [];
  const bladeCount = 7;
  for (let b = 0; b < bladeCount; b++) {
    const ang = (b * Math.PI * 2) / bladeCount + (b % 2) * 0.22;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const rx = -sa, rz = ca;
    const r0 = 0.08 + (b % 3) * 0.06;
    const bx = ca * r0, bz = sa * r0;
    const h = 0.48 + (b % 3) * 0.14;
    const lean = 0.22 + (b % 2) * 0.10;
    const w0 = 0.048, w1 = 0.028;

    const p0x = bx - rx * w0, p0z = bz - rz * w0;
    const p1x = bx + rx * w0, p1z = bz + rz * w0;
    const m0x = bx + ca * lean * 0.35 - rx * w1, m0z = bz + sa * lean * 0.35 - rz * w1, my = h * 0.52;
    const m1x = bx + ca * lean * 0.35 + rx * w1, m1z = bz + sa * lean * 0.35 + rz * w1;
    const tipX = bx + ca * lean, tipZ = bz + sa * lean, tipY = h;

    const pushTri = (ax, ay, az, au, av, bx_, by_, bz_, bu, bv, cx, cy, cz, cu, cv) => {
      positions.push(ax, ay, az, bx_, by_, bz_, cx, cy, cz);
      uvs.push(au, av, bu, bv, cu, cv);
      normals.push(0, 0.85, 0.25, 0, 0.85, 0.25, 0, 0.85, 0.25);
    };
    pushTri(p0x, 0, p0z, 0, 0, p1x, 0, p1z, 1, 0, m1x, my, m1z, 0.85, 0.55);
    pushTri(p0x, 0, p0z, 0, 0, m1x, my, m1z, 0.85, 0.55, m0x, my, m0z, 0.15, 0.55);
    pushTri(m0x, my, m0z, 0.15, 0.55, m1x, my, m1z, 0.85, 0.55, tipX, tipY, tipZ, 0.5, 1.0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Spatial Grid of interactive drive-through median shrubs / hedges / grasses.
 */
export class InteractiveShrubGrid {
  constructor(cellSize = 24) {
    this.cellSize = cellSize;
    this.buckets = new Map();
    this.totalShrubs = 0;
  }

  add(x, y, z, r = 0.85, colorHex = 0x4ca64c, isFlower = false) {
    const c = Math.floor(x / this.cellSize);
    const row = Math.floor(z / this.cellSize);
    const key = `${c},${row}`;
    if (!this.buckets.has(key)) this.buckets.set(key, []);
    this.buckets.get(key).push({ x, y, z, r, colorHex, isFlower, cooldown: 0 });
    this.totalShrubs++;
  }

  queryContact(x, z, carRadius = 1.05, simTime = 0) {
    const c = Math.floor(x / this.cellSize);
    const row = Math.floor(z / this.cellSize);
    let hits = 0;
    let petalHex = 0x4ca64c;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.buckets.get(`${c + dx},${row + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          const maxR = s.r + carRadius;
          const d2 = (x - s.x) ** 2 + (z - s.z) ** 2;
          if (d2 < maxR * maxR) {
            hits++;
            if (s.isFlower) petalHex = s.colorHex;
            if (simTime - s.cooldown > 0.35) {
              s.cooldown = simTime;
              return { hit: true, count: hits, x: s.x, y: s.y + 0.55, z: s.z, colorHex: petalHex, emitBurst: true };
            }
          }
        }
      }
    }
    return { hit: hits > 0, count: hits, emitBurst: false };
  }
}

/**
 * Builds the 6-species Kathmandu Urban Plantation & Greenbelt Vegetation Engine
 * with zero road/building clipping, alpha-tested dappled canopy shadows,
 * spherical normals, backlit translucency, and GPU vertex wind breeze.
 */
export function buildKathmanduVegetation(scene, worldData, surfaceSys, colliderGrid, highwayRefs, sharedUniforms, csm, assetLib = null) {
  const { terrainSampler } = surfaceSys;
  const shrubGrid = new InteractiveShrubGrid(24);
  const treeColliders = [];
  const placedTreePts = [];
  let roadRejectCount = 0;

  // Strict spatial corridor & building clearance verification: NEVER spawn vegetation inside roads or footpaths
  const isSafeTerrainSpot = (x, z, curbClearance = 1.2) => {
    const corridor = surfaceSys.queryNearestRoadCorridor?.(x, z);
    if (corridor && corridor.dist < corridor.halfW + 2.85 + curbClearance * 0.4) {
      roadRejectCount++;
      return false;
    }
    const s = surfaceSys.sampleSurface(x, z);
    if (s.kind !== "terrain") {
      roadRejectCount++;
      return false;
    }
    for (const [ox, oz] of [[curbClearance, 0], [-curbClearance, 0], [0, curbClearance], [0, -curbClearance]]) {
      const sk = surfaceSys.sampleSurface(x + ox, z + oz).kind;
      if (sk !== "terrain") {
        roadRejectCount++;
        return false;
      }
    }
    if (colliderGrid.resolveCircle(x, z, 0.95).hit) return false;
    return true;
  };

  const tooCloseToExistingTree = (x, z, minSep = 7.5) => {
    for (let i = placedTreePts.length - 1; i >= Math.max(0, placedTreePts.length - 120); i--) {
      if ((placedTreePts[i][0] - x) ** 2 + (placedTreePts[i][1] - z) ** 2 < minSep * minSep) return true;
    }
    return false;
  };

  // Bucket candidates into species lists:
  // 1) Jacaranda, 2) Shade (Poplar/Eucalyptus/Silver Oak), 3) Ficus/Banyan
  const jacarandaPts = [];
  const shadePts = [];
  const ficusPts = [];
  const saplingGuardPts = [];
  const petalDecalPts = [];

  // A. Park & Heritage Plantation Placement (Ratna Park, Tundikhel, Rani Pokhari, Maitighar, Babar Mahal, Mrigasthali)
  for (const p of worldData.parks) {
    if (p.aero || p.pts.length < 3) continue;
    for (let k = 0; k < p.pts.length; k += 2) {
      const [px, , pz] = p.pts[k];
      if (!isSafeTerrainSpot(px, pz, 1.4) || tooCloseToExistingTree(px, pz, 8.2)) continue;
      placedTreePts.push([px, pz]);
      const py = terrainSampler(px, pz);
      // Downtown Ratna Park / Rani Pokhari / Tundikhel / Babar Mahal / Maitighar -> Jacaranda emphasis
      const isJacZone = (px < -900 && pz < -250 && pz > -2200);
      const isFicusZone = (px > 750 && pz < -1800) || (k % 9 === 0);
      if (isFicusZone) {
        ficusPts.push([px, py, pz]);
      } else if (isJacZone || k % 4 === 0) {
        jacarandaPts.push([px, py, pz]);
        if (jacarandaPts.length % 2 === 0) petalDecalPts.push([px + 1.4, py + 0.04, pz - 1.1]);
      } else {
        shadePts.push([px, py, pz]);
      }
    }
  }

  // B. Formal Roadside Greenbelt Avenue Shade & Jacaranda Trees (with sapling tree guards)
  for (let i = 0; i < highwayRefs.greenbeltNodes.length && placedTreePts.length < 1350; i++) {
    const [gx, gz, yaw, ri, s] = highwayRefs.greenbeltNodes[i];
    if (!isSafeTerrainSpot(gx, gz, 1.5) || tooCloseToExistingTree(gx, gz, 9.5)) continue;
    placedTreePts.push([gx, gz]);
    const gy = terrainSampler(gx, gz);
    const inJacCorridor = (gx < -700 && gz > -2100 && gz < -150);
    if (inJacCorridor && (ri + s) % 2 === 0) {
      jacarandaPts.push([gx, gy, gz]);
      petalDecalPts.push([gx, gy + 0.04, gz]);
    } else if (gx > 800 && gz < -1850) {
      ficusPts.push([gx, gy, gz]);
    } else {
      shadePts.push([gx, gy, gz]);
      if ((ri + s) % 3 === 0 && saplingGuardPts.length < 220) {
        saplingGuardPts.push([gx, gy, gz, yaw, i % 2]);
      }
    }
  }

  // C. Planted Central Median Shrubs (Bougainvillea + Duranta Hedges) + Tinkune & Maitighar Gardens
  const bougPts = [];
  const hedgePts = [];
  for (let i = 0; i < highwayRefs.plantedMedianNodes.length && bougPts.length + hedgePts.length < 1100; i++) {
    const [mx, my, mz, yaw] = highwayRefs.plantedMedianNodes[i];
    if (i % 2 === 0) {
      bougPts.push([mx, my, mz, yaw]);
      shrubGrid.add(mx, my, mz, 0.85, 0xdb2777, true);
    } else {
      hedgePts.push([mx, my, mz, yaw]);
      shrubGrid.add(mx, my, mz, 0.80, 0x4ca64c, false);
    }
  }
  // Tinkune Park perimeter shrubs & Maitighar Mandala circular flower/hedge ring
  for (const ang of Array.from({ length: 18 }, (_, k) => (k * Math.PI * 2) / 18)) {
    const mx = -1527.35 + Math.cos(ang) * 14.5;
    const mz = -481.71 + Math.sin(ang) * 14.5;
    const my = terrainSampler(mx, mz) + 0.82;
    bougPts.push([mx, my, mz, ang]);
    shrubGrid.add(mx, my, mz, 0.85, 0xdb2777, true);
  }
  for (const [tx, tz] of [[1244.9, 586.3], [1238, 594], [1252, 578], [1240, 576]]) {
    const ty = terrainSampler(tx, tz);
    if (isSafeTerrainSpot(tx, tz, 0.7)) {
      hedgePts.push([tx, ty, tz, 0.4]);
      shrubGrid.add(tx, ty, tz, 0.85, 0xf59e0b, true);
    }
  }

  // D. 3D Turf Grass Tufts & Riverbank Reeds (verges, parks & river corridors)
  const grassPts = [];
  for (let i = 0; i < highwayRefs.greenbeltNodes.length && grassPts.length < 1800; i++) {
    const [gx, gz, yaw] = highwayRefs.greenbeltNodes[i];
    for (let g = 0; g < 3; g++) {
      const px = gx + Math.cos(g * 2.1 + yaw) * 1.4;
      const pz = gz + Math.sin(g * 2.1 + yaw) * 1.4;
      if (!isSafeTerrainSpot(px, pz, 0.8)) continue;
      grassPts.push([px, terrainSampler(px, pz), pz, g]);
    }
  }
  for (const rv of worldData.rivers) {
    for (let i = 0; i < rv.pts.length && grassPts.length < 2500; i += 4) {
      const [rx, , rz] = rv.pts[i];
      for (const side of [-10.5, 10.5]) {
        const px = rx + side, pz = rz + (i % 3) - 1;
        if (!isSafeTerrainSpot(px, pz, 0.8)) continue;
        grassPts.push([px, terrainSampler(px, pz), pz, i % 3]);
      }
    }
  }

  // Shared Helpers for Real 3D Poly Haven / Kathmandu Botanical GLB Instancing (ZERO PlaneGeometry billboards!)
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  const buildGltfInstancedVegetation = (speciesKey, glbModel, pts, baseScale, pal, trunkRadius, castShadow = true, isTree = true) => {
    if (!glbModel || !pts.length) return null;
    glbModel.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(glbModel);
    const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
    const scaleM = new THREE.Matrix4().makeScale(baseScale, baseScale, baseScale);
    const liftM = new THREE.Matrix4().makeTranslation(0, -minY * baseScale, 0);
    const instMat = new THREE.Matrix4();
    const tmpWorld = new THREE.Matrix4();

    const crownInsts = [];
    let subIdx = 0;
    glbModel.traverse((ch) => {
      if (!ch.isMesh || !ch.geometry) return;
      const g = ch.geometry;
      const srcM = Array.isArray(ch.material) ? ch.material[0] : ch.material;
      const matName = ((ch.name || "") + " " + (srcM?.name || "")).toLowerCase();
      const isLeaf =
        matName.includes("leaf") ||
        matName.includes("leaves") ||
        matName.includes("foliage") ||
        matName.includes("crown") ||
        Boolean(srcM?.alphaMap) ||
        Boolean(srcM?.transparent) ||
        (srcM?.alphaTest > 0);
      const isBark =
        !isLeaf ||
        matName.includes("bark") ||
        matName.includes("trunk") ||
        matName.includes("wood") ||
        matName.includes("stem") ||
        matName.includes("branch");
      let m;
      if (srcM?.map && !isBark) {
        const res = createGTAVFoliageMaterial({
          map: srcM.map,
          csm,
          sharedUniforms,
          cacheKey: `ktm_glb_fol_${speciesKey}_${subIdx}`,
          translucencyHex: speciesKey === "jacaranda" ? 0xc084fc : speciesKey === "bougainvillea" ? 0xdb2777 : 0x5c8a32,
          windSway: isTree ? 0.20 : 0.10,
          windFreq: isTree ? 1.5 : 2.3,
          windBaseY: isTree ? 2.2 : 0.05,
          sphereCenterY: isTree ? 4.8 : 0.45,
          alphaTest: Math.max(srcM.alphaTest || 0, 0.36),
        });
        m = res.mat;
      } else {
        m = srcM ? srcM.clone() : new THREE.MeshStandardMaterial({ color: isBark ? 0x4d3a2c : 0x3b662d, roughness: 0.90 });
        if (srcM?.map) m.alphaTest = Math.max(m.alphaTest || 0, 0.36);
        m.roughness = isBark ? 0.94 : 0.86;
        m.metalness = 0.0;
        m.envMapIntensity = 0.28;
        if (isBark && speciesKey === "shade" && m.color) m.color.setHex(0x6e5a49);
        registerMaterialWithCSMAndShader(m, csm, `ktm_glb_${speciesKey}_${subIdx}`);
      }

      const inst = new THREE.InstancedMesh(g, m, pts.length);
      inst.castShadow = castShadow;
      inst.receiveShadow = true;

      tmpWorld.copy(ch.matrixWorld).premultiply(scaleM).premultiply(liftM);
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const x = pt[0], y = pt[1], z = pt[2];
        const sc = isTree ? (0.86 + ((i * 37) % 100) / 340) : (0.85 + ((i * 29) % 100) / 330);
        const yaw = pt.length >= 4 && !isTree ? pt[3] : ((i * 1.618) % 1) * Math.PI * 2;
        const leanX = isTree ? (((i * 13) % 11) - 5) * 0.008 : 0;
        dummy.position.set(x, y, z);
        dummy.rotation.set(leanX, yaw, -leanX * 0.5);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        instMat.multiplyMatrices(dummy.matrix, tmpWorld);
        inst.setMatrixAt(i, instMat);
        if (!isBark && pal?.length) {
          col.setHex(pal[i % pal.length]);
          inst.setColorAt(i, col);
        }
        if (subIdx === 0 && isTree) {
          treeColliders.push({ x, z, r: trunkRadius * sc, kind: "tree_trunk", treeColorHex: pal ? pal[i % pal.length] : 0x456e35 });
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
      if (!isBark) crownInsts.push(inst);
      subIdx++;
    });
    return { crownInst: crownInsts[0] || null, allCrownMeshes: crownInsts };
  };

  const trunkMat = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0.0 });
  registerMaterialWithCSMAndShader(trunkMat, csm, "ktm_species_trunk");

  const buildTreeSpeciesBatch = (name, pts, fallbackRadiusX, fallbackRadiusY, fallbackCenterY, foliageSpec, trunkPal, crownPal, shadowDistLimit = true) => {
    if (!pts.length) return { crownInst: null };
    const avgH = fallbackCenterY * 1.15;
    const avgR = (fallbackRadiusX + fallbackRadiusY) * 0.52;
    const { trunkGeo, crownGeo } = buildCleanKathmanduTreeGeometries(foliageSpec.trunkRadius, avgH, avgR);

    const tInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pts.length);
    tInst.castShadow = shadowDistLimit;
    tInst.receiveShadow = true;

    const cMat = applyBotanicalFoliageMaterial({
      map: createCleanLeafClusterTexture(name === "jacaranda" ? "jacaranda" : name === "ficus" ? "ficus" : "shade"),
      sharedUniforms,
      translucencyHex: foliageSpec.transHex,
      ambientFloorHex: name === "jacaranda" ? 0x4b4a5e : 0x44682f,
      windSway: foliageSpec.windSway,
      windFreq: foliageSpec.windFreq,
      windBaseY: foliageSpec.windBaseY * 0.65,
      sphereCenterY: avgH * 0.70,
    });
    const cInst = new THREE.InstancedMesh(crownGeo, cMat, pts.length);
    cInst.castShadow = shadowDistLimit;
    cInst.receiveShadow = true;

    for (let i = 0; i < pts.length; i++) {
      const [x, y, z] = pts[i];
      const sc = 0.86 + ((i * 37) % 100) / 340;
      const yaw = ((i * 1.618) % 1) * Math.PI * 2;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);
      cInst.setMatrixAt(i, dummy.matrix);
      col.setHex(trunkPal[i % trunkPal.length]);
      tInst.setColorAt(i, col);
      col.setHex(crownPal[i % crownPal.length]);
      cInst.setColorAt(i, col);
      treeColliders.push({ x, z, r: foliageSpec.trunkRadius * sc, kind: "tree_trunk", treeColorHex: crownPal[i % crownPal.length] });
    }
    tInst.instanceMatrix.needsUpdate = true;
    cInst.instanceMatrix.needsUpdate = true;
    if (tInst.instanceColor) tInst.instanceColor.needsUpdate = true;
    if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
    tInst.computeBoundingSphere();
    cInst.computeBoundingSphere();
    scene.add(tInst, cInst);
    return { crownInst: cInst };
  };

  // Species 1: Jacaranda
  const jacBatch = buildTreeSpeciesBatch(
    "jacaranda",
    jacarandaPts,
    3.4, 2.3, 6.8,
    { texId: "jacaranda", transHex: 0xc084fc, windSway: 0.22, windFreq: 1.5, windBaseY: 4.2, sphereCenterY: 6.8, trunkRadius: 0.28 },
    [0x544032, 0x4b382b],
    [0x9e74cc, 0x8b62b8, 0xb28be0]
  );

  // Species 2: Roadside Avenue Shade Trees (Clean Volumetric Kathmandu Canopy — zero speckled artifacts!)
  const shadeBatch = buildTreeSpeciesBatch(
    "shade",
    shadePts,
    3.1, 3.2, 7.6,
    { texId: "shade", transHex: 0x7cb842, windSway: 0.18, windFreq: 1.65, windBaseY: 4.6, sphereCenterY: 7.6, trunkRadius: 0.30 },
    [0x574334, 0x614c3b, 0x4a392c],
    [0x6ea64d, 0x5c933f, 0x7cb359, 0x538637]
  );

  // Species 3: Heritage Banyan / Peepal (Ficus) wide canopy
  const ficusBatch = buildTreeSpeciesBatch(
    "ficus",
    ficusPts,
    4.6, 2.8, 7.2,
    { texId: "ficus", transHex: 0x6ca83b, windSway: 0.14, windFreq: 1.25, windBaseY: 4.2, sphereCenterY: 7.2, trunkRadius: 0.40 },
    [0x544034, 0x47362b],
    [0x5d943f, 0x4c8032, 0x6ea44e]
  );

  // Sapling Tree Guards around young avenue trees (white brick / green iron rings)
  if (saplingGuardPts.length) {
    const gMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.15 });
    const gInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.56, 0.60, 1.35, 8, 1, true), gMat, saplingGuardPts.length);
    for (let i = 0; i < saplingGuardPts.length; i++) {
      const [gx, gy, gz, yaw, kind] = saplingGuardPts[i];
      dummy.position.set(gx, gy + 0.68, gz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      gInst.setMatrixAt(i, dummy.matrix);
      col.setHex(kind === 0 ? 0xf1f5f9 : 0x15803d);
      gInst.setColorAt(i, col);
    }
    gInst.instanceMatrix.needsUpdate = true;
    if (gInst.instanceColor) gInst.instanceColor.needsUpdate = true;
    gInst.computeBoundingSphere();
    scene.add(gInst);
  }

  // Species 4 & 5: Sunlit Volumetric Kathmandu Shrubs (spherical crown normals, zero pitch-black blobs!)
  const buildShrubBatch = (name, pts, texId, transHex, geoW, geoH, pal) => {
    if (!pts.length) return null;
    const mat = applyBotanicalFoliageMaterial({
      map: createCleanLeafClusterTexture(texId === "bougainvillea" ? "bougainvillea" : "shade"),
      sharedUniforms,
      translucencyHex: transHex,
      ambientFloorHex: 0x44672f,
      windSway: 0.10,
      windFreq: 2.2,
      windBaseY: 0.05,
      sphereCenterY: geoH * 0.46,
    });
    const shrubGeo = normalizeFoliageNormalsToCrown(makeOrganicShrubFallbackGeo(geoW, geoH), new THREE.Vector3(0, geoH * 0.45, 0), 0.85);
    const inst = new THREE.InstancedMesh(shrubGeo, mat, pts.length);
    inst.castShadow = false;
    inst.receiveShadow = true;
    for (let i = 0; i < pts.length; i++) {
      const [sx, sy, sz, yaw] = pts[i];
      const sc = 0.85 + ((i * 29) % 100) / 330;
      dummy.position.set(sx, sy, sz);
      dummy.rotation.set(0, yaw + (i % 5) * 0.5, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      col.setHex(pal[i % pal.length]);
      inst.setColorAt(i, col);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
    return inst;
  };

  const bougInst = buildShrubBatch("bougainvillea", bougPts, "bougainvillea", 0xff7eb6, 1.45, 1.25, [0xd4e8c4, 0xf2d7e5, 0xe8f0db]);
  const hedgeInst = buildShrubBatch("hedge", hedgePts, "hedge", 0x9ccc65, 1.45, 0.92, [0x9cc46b, 0x89b359, 0xadd178]);

  // Species 6: 3D Turf Grass Blade Tufts & Riverbank Reeds
  let grassInst = null;
  if (grassPts.length) {
    const grassMat = applyBotanicalFoliageMaterial({
      map: createSpeciesFoliageTexture("grass"),
      sharedUniforms,
      translucencyHex: 0xa3c952,
      ambientFloorHex: 0x4c6e34,
      windSway: 0.28,
      windFreq: 2.6,
      windBaseY: 0.0,
      sphereCenterY: 0.4,
      alphaTest: 0.36,
      isGrass: true,
    });
    grassInst = new THREE.InstancedMesh(makeGrassTuftGeo(), grassMat, grassPts.length);
    grassInst.receiveShadow = true;
    grassInst.castShadow = false;
    for (let i = 0; i < grassPts.length; i++) {
      const [gx, gy, gz, kind] = grassPts[i];
      const sc = 0.8 + ((i * 19) % 100) / 140;
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set(0, (i * 1.1) % Math.PI, 0);
      dummy.scale.set(sc, sc * (kind === 0 ? 1.25 : 0.9), sc);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
      col.setHex(kind === 0 ? 0xdff5cb : kind === 1 ? 0xf2f7db : 0xffffff);
      grassInst.setColorAt(i, col);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();
    scene.add(grassInst);
  }

  // Fallen Violet Jacaranda Petal Decals along downtown avenues
  if (petalDecalPts.length) {
    const petalTex = createFallenPetalTexture();
    const petalMat = new THREE.MeshBasicMaterial({ map: petalTex, transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const petalInst = new THREE.InstancedMesh(new THREE.CircleGeometry(1.7, 8), petalMat, petalDecalPts.length);
    for (let i = 0; i < petalDecalPts.length; i++) {
      const [px, py, pz] = petalDecalPts[i];
      dummy.position.set(px, py, pz);
      dummy.rotation.set(-Math.PI / 2, (i * 0.9) % Math.PI, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      petalInst.setMatrixAt(i, dummy.matrix);
    }
    petalInst.instanceMatrix.needsUpdate = true;
    petalInst.computeBoundingSphere();
    scene.add(petalInst);
  }

  const allTreeCrowns = [jacBatch.crownInst, shadeBatch.crownInst, ficusBatch.crownInst].filter(Boolean);
  return {
    treeColliders,
    shrubGrid,
    allTreeCrowns,
    grassInst,
    stats: {
      treeInstances: jacarandaPts.length + shadePts.length + ficusPts.length,
      jacarandaCount: jacarandaPts.length,
      shadeCount: shadePts.length,
      ficusCount: ficusPts.length,
      shrubInstances: bougPts.length + hedgePts.length,
      grassInstances: grassPts.length,
      roadRejectCount,
    },
    setQualityTier: (tierId) => {
      const castShadows = tierId === "ultra" || tierId === "high";
      for (const c of allTreeCrowns) c.castShadow = castShadows;
      if (bougInst) bougInst.castShadow = tierId === "ultra";
      if (grassInst) grassInst.visible = tierId !== "recovery";
    },
  };
}
