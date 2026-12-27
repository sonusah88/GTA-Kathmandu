import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  registerMaterialWithCSMAndShader,
  createBuildingWallMaterial,
  createBuildingParallaxGlassMaterial,
} from "../../modules/pbr_shaders.js";
import { isInsideTIAExclusion } from "../../modules/tia_highland.js";
import { createTSLKathmanduMasonryMaterial, createTSLOpenShopMaterial } from "../shaders/tslKathmanduWeathering.js";
import {
  buildExternalStairMixedHouse,
  buildNewariHeritageHouse,
  buildRCCCommercialHouse,
  createCorrugatedShutterAtlas,
  createJhingatiRoofTileTextures,
  createKathmanduBuildingPropGeos,
  createNewariWoodworkAtlas,
  createOpenShopInteriorAtlas,
  createSignboardAtlasTextures,
} from "./KathmanduBuildingKit.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRoadFacingFrame(bx, bz, w, d, rot, surfaceSys) {
  const cor = surfaceSys?.queryNearestRoadCorridor?.(bx, bz);
  let toRoadX = 0, toRoadZ = -1;
  if (cor && cor.seg) {
    const s = cor.seg;
    const t = Math.max(0, Math.min(1, ((bx - s.x0) * s.dx + (bz - s.z0) * s.dz) / s.len2));
    const rx = s.x0 + s.dx * t;
    const rz = s.z0 + s.dz * t;
    const l = Math.hypot(rx - bx, rz - bz);
    if (l > 0.1) {
      toRoadX = (rx - bx) / l;
      toRoadZ = (rz - bz) / l;
    }
  }
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const candidates = [
    { dirX: sin, dirZ: cos, spanW: w, spanD: d, localRot: 0 },
    { dirX: -sin, dirZ: -cos, spanW: w, spanD: d, localRot: Math.PI },
    { dirX: cos, dirZ: -sin, spanW: d, spanD: w, localRot: Math.PI * 0.5 },
    { dirX: -cos, dirZ: sin, spanW: d, spanD: w, localRot: -Math.PI * 0.5 },
  ];
  let best = candidates[0], bestDot = -Infinity;
  for (const c of candidates) {
    const dot = c.dirX * toRoadX + c.dirZ * toRoadZ;
    if (dot > bestDot) { bestDot = dot; best = c; }
  }
  return best;
}

function classifyDistrictZone(bx, bz, h) {
  // Heritage Edges: Pashupatinath, Gaushala & Ratna Park -> 45% A, 35% C, 20% B
  const nearPashupati = Math.hypot(bx - 1230, bz + 2240) < 420;
  const nearGaushala = Math.hypot(bx - 770, bz + 1951) < 340;
  const nearRatnaPark = Math.hypot(bx + 2015, bz + 1767) < 360;
  if (nearPashupati || nearGaushala || nearRatnaPark) return "heritage";
  if (bx < -820 && bx > -1520 && bz < -120 && bz > -980 && h >= 10) return "babarmahal";
  return "arterial";
}

function chooseArchetype(zone, rVal, prevArch) {
  let arch;
  if (zone === "heritage") {
    arch = rVal < 0.45 ? "A" : rVal < 0.80 ? "C" : "B";
  } else {
    // Koteshwor, Tinkune, Baneshwor, Sinamangal arterials: 55% B, 30% C, 15% A
    arch = rVal < 0.55 ? "B" : rVal < 0.85 ? "C" : "A";
  }
  // Anti-twin rule: avoid identical neighboring archetypes side-by-side
  if (arch === prevArch) {
    arch = arch === "B" ? "C" : arch === "C" ? "B" : "B";
  }
  return arch;
}

const SHOWCASE_TRIAD_PLOT_LOCKS = new Map([
  [55395, { arch: "A", signs: [0] }],       // Newari Heritage House (sajhya + jhingati + garlands + pots)
  [55396, { arch: "B", signs: [0, 1] }],    // RCC Commercial House (Kirana + Momo shutter + Hilltake tanks + sariya)
  [55398, { arch: "C", signs: [2] }],       // Yellow/Blue Exterior Staircase + Jasta Awning + Shrine + Prayer Flags
  [55399, { arch: "B", signs: [3, 4] }],    // RCC Pharmacy & Stationery
]);

/**
 * District-Aware Kathmandu Procedural Building Placer:
 * - Builds 3 signature Kathmandu archetypes (Newari Heritage, RCC Commercial, Exterior-Staircase Mixed)
 * - Merges shared PBR material buckets across 2x2 spatial tiles (<= 14 materials total)
 * - Batches 16 repeating rooftop/street prop layers cleanly into InstancedMesh draws
 * - Emits building/step/wall Rapier3D colliders + 2nd-floor electrical service-drop anchor points
 */
export function buildKathmanduDistrictBuildings(
  scene,
  buildings,
  surfaceSys,
  terrainSampler,
  sharedUniforms,
  csm = null,
  assetLib = null,
  maxAniso = 8
) {
  const grp = new THREE.Group();
  grp.name = "Kathmandu_3D_Architecture";
  scene.add(grp);

  const handledIndices = new Set();
  const extraColliders = [];
  const serviceDropAnchors = [];
  const padElevs = terrainSampler.urbanPadData?.buildingPadElevs;

  // 1. Shared Photo-Scanned + World-Space Weathered PBR Material Library (<= 12 materials)
  const plasterPbr = assetLib?.pbr?.beige_wall_001 || assetLib?.pbr?.concrete_wall_008 || assetLib?.pbr?.damaged_plaster;
  const brickPbr = assetLib?.pbr?.brick_wall_001 || assetLib?.pbr?.brick_4;
  const concPbr = assetLib?.pbr?.concrete_wall_008 || assetLib?.pbr?.chipped_concrete;
  const ironPbr = assetLib?.pbr?.corrugated_iron;
  const tilePbr = createJhingatiRoofTileTextures(maxAniso);
  const woodAtlas = createNewariWoodworkAtlas(maxAniso);
  const signAtlas = createSignboardAtlasTextures(maxAniso);
  const shutterAtlas = createCorrugatedShutterAtlas(maxAniso);
  const openShopAtlas = createOpenShopInteriorAtlas(maxAniso);

  const wallMat = createBuildingWallMaterial(plasterPbr, sharedUniforms, brickPbr);
  const brickMat = createTSLKathmanduMasonryMaterial({
    pbrTex: brickPbr, sharedUniforms, roughness: 0.88, metalness: 0.0, normalScale: 0.92, uvScale: 0.36,
  });
  const concreteMat = createTSLKathmanduMasonryMaterial({
    pbrTex: concPbr, sharedUniforms, roughness: 0.90, metalness: 0.0, normalScale: 0.72, uvScale: 0.28,
  });
  const tileRoofMat = createTSLKathmanduMasonryMaterial({
    pbrTex: tilePbr, sharedUniforms, roughness: 0.85, metalness: 0.0, normalScale: 1.05, uvScale: 0.45,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodAtlas.map,
    normalMap: woodAtlas.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.78,
  });
  const rustMetalMat = new THREE.MeshStandardMaterial({
    map: ironPbr?.map || null,
    normalMap: ironPbr?.normalMap || null,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.48,
    envMapIntensity: 0.72,
  });
  const glassMat = createBuildingParallaxGlassMaterial(sharedUniforms);
  const shutterMat = new THREE.MeshStandardMaterial({
    map: shutterAtlas.map,
    normalMap: shutterAtlas.normalMap,
    roughnessMap: shutterAtlas.roughnessMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.66,
    metalness: 0.52,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const openShopMat = createTSLOpenShopMaterial(openShopAtlas, sharedUniforms);
  const signMat = new THREE.MeshStandardMaterial({
    map: signAtlas.map,
    emissiveMap: signAtlas.emissiveMap,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.14,
    roughness: 0.42,
    metalness: 0.08,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  for (const m of [woodMat, rustMetalMat, shutterMat, openShopMat, signMat]) {
    registerMaterialWithCSMAndShader(m, csm, "ktm_arch_kit");
  }

  // 2. Spatial 2x2 Tile Buckets
  const TILE_N = 2;
  const tileBuckets = Array.from({ length: TILE_N * TILE_N }, () => ({
    wall: [],
    brick: [],
    concrete: [],
    tileRoof: [],
    wood: [],
    rustMetal: [],
    glass: [],
    shutter: [],
    openShop: [],
    sign: [],
  }));

  const props = {
    tanksBlack: [],
    tanksBlue: [],
    solars: [],
    dishes: [],
    rebars: [],
    acUnits: [],
    awnings: [],
    tundals: [],
    laundries: [],
    pottedPlants: [],
    shrines: [],
    prayerFlags: [],
    garlands: [],
    brassPots: [],
    waterDrums: [],
    dustbins: [],
    parkedBikes: [],
  };

  // 3. Priority Selection (Always guarantees Koteshwor–Tinkune–Baneshwor–Maitighar–Pashupati hubs!)
  const MAX_HERO_3D = 1320;
  const heroCandidates = [];
  const bgRooftopCandidates = [];

  for (let i = 0; i < buildings.length; i++) {
    const [bx, , bz, w, h] = buildings[i];
    if (Math.abs(bx - 151.05) < 55 && bz > 10 && bz < 120) continue;
    if (Math.hypot(bx - (-2325.1), bz - (-1162.7)) < 36 && (h > 40 || Math.hypot(bx - (-2354.3), bz - (-1168.3)) < 12)) continue;
    if (isInsideTIAExclusion(bx, bz)) continue;
    if (Math.hypot(bx, bz) > 2450) continue;

    if (SHOWCASE_TRIAD_PLOT_LOCKS.has(i)) {
      heroCandidates.push({ i, score: -5000 });
      continue;
    }

    const corridor = surfaceSys?.queryNearestRoadCorridor?.(bx, bz);
    const keyHubDist = Math.min(
      Math.hypot(bx, bz),
      Math.hypot(bx - 1300, bz - 970),
      Math.hypot(bx - 1315, bz - 1323),
      Math.hypot(bx - 1245, bz - 586),
      Math.hypot(bx + 1273, bz + 471),
      Math.hypot(bx + 2014, bz + 1767),
      Math.hypot(bx - 770, bz + 1951),
      Math.hypot(bx - 1230, bz + 2240)
    );
    const nearShowcaseRow = Math.hypot(bx - 1300, bz - 970) < 185;
    const isFront = corridor && corridor.seg.tier <= 2 && corridor.dist <= corridor.halfW + 45.0;
    if (isFront || nearShowcaseRow || (corridor && corridor.dist <= corridor.halfW + 26.0 && keyHubDist < 420)) {
      const tierBonus = (corridor?.seg.tier ?? 3) <= 1 ? -900 : 200;
      const showcaseBonus = nearShowcaseRow ? -1400 : 0;
      const score = tierBonus + showcaseBonus + Math.min(1100, keyHubDist * 0.85) + (corridor?.dist ?? 30) * 2.2;
      heroCandidates.push({ i, score });
    } else if (h >= 5.0 && i % 3 === 0) {
      bgRooftopCandidates.push(i);
    }
  }
  heroCandidates.sort((a, b) => a.score - b.score);
  const selected = heroCandidates.slice(0, MAX_HERO_3D);

  let heroBuilt = 0;
  let prevArch = "";
  const counts = { A: 0, B: 0, C: 0 };
  const dummyQ = new THREE.Quaternion(), dummyE = new THREE.Euler(), dummyP = new THREE.Vector3(), dummyS = new THREE.Vector3();
  const toMat = (x, y, z, yaw, sx = 1, sy = 1, sz = 1) => {
    dummyE.set(0, yaw, 0); dummyQ.setFromEuler(dummyE); dummyP.set(x, y, z); dummyS.set(sx, sy, sz);
    return new THREE.Matrix4().compose(dummyP, dummyQ, dummyS);
  };

  for (const { i } of selected) {
    const [bx, , bz, w, h, d, rot] = buildings[i];
    const padY = (padElevs && padElevs[i] !== undefined) ? padElevs[i] : terrainSampler(bx, bz);
    const rnd = mulberry32(i * 7919 + 131);
    handledIndices.add(i);
    heroBuilt++;

    const gx = Math.max(0, Math.min(TILE_N - 1, Math.floor(((bx + 3000) / 6000) * TILE_N)));
    const gz = Math.max(0, Math.min(TILE_N - 1, Math.floor(((bz + 2500) / 5000) * TILE_N)));
    const bucket = tileBuckets[gz * TILE_N + gx];

    const ff = pickRoadFacingFrame(bx, bz, w, d, rot, surfaceSys);
    const faceYaw = rot + ff.localRot;
    const staggerY = ((i * 37) % 7) * 0.015;
    const basePos = { x: bx, y: padY + staggerY, z: bz };

    const lock = SHOWCASE_TRIAD_PLOT_LOCKS.get(i);
    const zone = classifyDistrictZone(bx, bz, h);
    const arch = lock ? lock.arch : chooseArchetype(zone, rnd(), prevArch);
    prevArch = arch;
    counts[arch]++;

    const buildCtx = {
      bucket,
      props,
      basePos,
      faceYaw,
      spanW: Math.max(6.4, Math.min(18.0, ff.spanW)),
      spanD: Math.max(5.5, Math.min(16.0, ff.spanD)),
      h,
      rnd,
      padY,
      extraColliders,
      serviceDropAnchors,
      preferredSignIndices: lock?.signs || null,
    };

    if (arch === "A") buildNewariHeritageHouse(buildCtx);
    else if (arch === "C") buildExternalStairMixedHouse(buildCtx);
    else buildRCCCommercialHouse(buildCtx);

    // Street-edge dustbins & parked commuter motorcycles neatly alongside building steps (clear of plinth!)
    if (props.dustbins.length < 280 && rnd() < 0.25) {
      const sideX = Math.cos(faceYaw), sideZ = -Math.sin(faceYaw);
      const fwdX = Math.sin(faceYaw), fwdZ = Math.cos(faceYaw);
      const dx = bx + sideX * (buildCtx.spanW * 0.48) + fwdX * (buildCtx.spanD * 0.5 + 1.05);
      const dz = bz + sideZ * (buildCtx.spanW * 0.48) + fwdZ * (buildCtx.spanD * 0.5 + 1.05);
      if (!surfaceSys.isPointInAsphaltOrJunction(dx, dz, -1, 0.8)) {
        props.dustbins.push(toMat(dx, padY + 0.42, dz, faceYaw));
      }
    }
    if (props.parkedBikes.length < 180 && (lock || rnd() < 0.16)) {
      const sideX = Math.cos(faceYaw), sideZ = -Math.sin(faceYaw);
      const fwdX = Math.sin(faceYaw), fwdZ = Math.cos(faceYaw);
      const mx = bx - sideX * (buildCtx.spanW * 0.40) + fwdX * (buildCtx.spanD * 0.5 + 1.38);
      const mz = bz - sideZ * (buildCtx.spanW * 0.40) + fwdZ * (buildCtx.spanD * 0.5 + 1.38);
      if (!surfaceSys.isPointInAsphaltOrJunction(mx, mz, -1, 1.1)) {
        props.parkedBikes.push(toMat(mx, padY, mz, faceYaw + 0.42));
      }
    }
  }

  // Rooftop tanks on remaining background buildings for skyline richness
  for (const bi of bgRooftopCandidates) {
    if (props.tanksBlack.length + props.tanksBlue.length >= 2600) break;
    const [bx, , bz, , h, , rot] = buildings[bi];
    const padY = (padElevs && padElevs[bi] !== undefined) ? padElevs[bi] : terrainSampler(bx, bz);
    const mat = toMat(bx, padY + h + 0.05, bz, rot);
    if (bi % 2 === 0) props.tanksBlack.push(mat);
    else props.tanksBlue.push(mat);
  }

  // 4. Merge Spatial Tiles Cleanly (wall/brick/concrete/tileRoof cast crisp shadows; fine layers don't bloat CSM!)
  const mergeBucket = (arr, mat, castShadow = true) => {
    if (!arr.length) return;
    const merged = mergeGeometries(arr, false);
    if (merged) {
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      grp.add(m);
    }
    for (const g of arr) g.dispose();
  };

  for (const tb of tileBuckets) {
    mergeBucket(tb.wall, wallMat, true);
    mergeBucket(tb.brick, brickMat, true);
    mergeBucket(tb.concrete, concreteMat, false);
    mergeBucket(tb.tileRoof, tileRoofMat, true);
    mergeBucket(tb.wood, woodMat, false);
    mergeBucket(tb.rustMetal, rustMetalMat, false);
    mergeBucket(tb.glass, glassMat, false);
    mergeBucket(tb.shutter, shutterMat, false);
    mergeBucket(tb.openShop, openShopMat, false);
    mergeBucket(tb.sign, signMat, false);
  }

  // 5. Emit Batched InstancedMesh Rooftop & Street-Edge Prop Layers
  const geos = createKathmanduBuildingPropGeos();
  const emitInst = (geo, mat, mats, cols = null) => {
    if (!mats.length) { geo.dispose(); return null; }
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    inst.castShadow = false;
    inst.receiveShadow = true;
    const c = new THREE.Color();
    for (let i = 0; i < mats.length; i++) {
      inst.setMatrixAt(i, mats[i]);
      if (cols) {
        c.setHex(cols[i % cols.length]);
        inst.setColorAt(i, c);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    grp.add(inst);
    return inst;
  };

  const blackTankMat = new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.38, metalness: 0.08 });
  const blueTankMat = new THREE.MeshStandardMaterial({ color: 0x1b5ca8, roughness: 0.38, metalness: 0.06 });
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.24, metalness: 0.68 });
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.42, metalness: 0.35 });
  const rebarMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88, metalness: 0.35 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd6dbe0, roughness: 0.55, metalness: 0.25 });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0x6f5547, map: ironPbr?.map || null, normalMap: ironPbr?.normalMap || null, roughness: 0.62, metalness: 0.45 });
  const tundalMat = new THREE.MeshStandardMaterial({ color: 0x452616, roughness: 0.82 });
  const laundryMat = new THREE.MeshStandardMaterial({ roughness: 0.86, envMapIntensity: 0.72 });
  const plantMat = new THREE.MeshStandardMaterial({ color: 0x688c42, roughness: 0.84, envMapIntensity: 0.75 });
  const shrineMat = new THREE.MeshStandardMaterial({ color: 0xb4523b, map: brickPbr?.map || null, normalMap: brickPbr?.normalMap || null, roughness: 0.86 });
  const deityMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xff9f1c, emissiveIntensity: 0.55, roughness: 0.48 });
  const prayerMat = new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide });
  const garlandMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.14, roughness: 0.75 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc58b2a, metalness: 0.82, roughness: 0.28 });
  const drumMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48, metalness: 0.08 });
  const binMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });

  for (const m of [blackTankMat, blueTankMat, solarMat, dishMat, rebarMat, acMat, awningMat, tundalMat, laundryMat, plantMat, shrineMat, deityMat, prayerMat, garlandMat, brassMat, drumMat, binMat]) {
    registerMaterialWithCSMAndShader(m, csm, "ktm_arch_prop");
  }

  const blackTanks = emitInst(geos.tankGeo.clone(), blackTankMat, props.tanksBlack);
  const blueTanks = emitInst(geos.tankGeo, blueTankMat, props.tanksBlue);
  emitInst(geos.solarGeo, solarMat, props.solars);
  emitInst(geos.dishGeo, dishMat, props.dishes);
  emitInst(geos.rebarGeo, rebarMat, props.rebars);
  emitInst(geos.acGeo, acMat, props.acUnits);
  emitInst(new THREE.BoxGeometry(1, 1, 1), awningMat, props.awnings, [0x745848, 0x3d5162, 0x5c3e36, 0x4b5563]);
  emitInst(geos.tundalGeo, tundalMat, props.tundals);
  emitInst(geos.laundryGeo, laundryMat, props.laundries, [0xdc2626, 0x2563eb, 0xfbbf24, 0xf8fafc, 0x10b981]);
  emitInst(geos.plantGeo, plantMat, props.pottedPlants, [0x6f9642, 0x8fb048, 0xd97706]);
  emitInst(geos.shrineGeo, shrineMat, props.shrines);
  emitInst(geos.deityGeo, deityMat, props.shrines);
  emitInst(geos.prayerFlagGeo, prayerMat, props.prayerFlags, [0x3b82f6, 0xfef08a, 0xef4444, 0x22c55e, 0xf8fafc]);
  emitInst(geos.garlandGeo, garlandMat, props.garlands);
  emitInst(geos.gagriGeo, brassMat, props.brassPots);
  emitInst(geos.drumGeo, drumMat, props.waterDrums);
  emitInst(new THREE.CylinderGeometry(0.24, 0.20, 0.84, 8), binMat, props.dustbins);

  // Sidewalk-parked motorcycles cleanly instanced from commuter_bike_lod1
  const bikeGlb = assetLib?.models?.commuter_bike_lod1 || assetLib?.models?.commuter_bike;
  if (bikeGlb && props.parkedBikes.length) {
    bikeGlb.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(bikeGlb);
    const liftY = Number.isFinite(box.min.y) ? -box.min.y : 0;
    const liftM = new THREE.Matrix4().makeTranslation(0, liftY, 0);
    const tmpW = new THREE.Matrix4(), instM = new THREE.Matrix4();
    bikeGlb.traverse((ch) => {
      if (!ch.isMesh || !ch.geometry) return;
      const inst = new THREE.InstancedMesh(ch.geometry, ch.material, props.parkedBikes.length);
      inst.castShadow = false;
      inst.receiveShadow = true;
      tmpW.copy(ch.matrixWorld).premultiply(liftM);
      props.parkedBikes.forEach((bm, idx) => {
        instM.multiplyMatrices(bm, tmpW);
        inst.setMatrixAt(idx, instM);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      grp.add(inst);
    });
  }

  return {
    grp,
    handledIndices,
    extraColliders,
    serviceDropAnchors,
    openShopMat,
    signMat,
    glassMat,
    tankInstGroup: [blackTanks, blueTanks],
    stats: {
      hero3DBuildings: heroBuilt,
      archetypeCounts: counts,
      blackTanks: props.tanksBlack.length,
      blueTanks: props.tanksBlue.length,
      solars: props.solars.length,
      dishes: props.dishes.length,
      rebars: props.rebars.length,
      shrines: props.shrines.length,
      prayerFlags: props.prayerFlags.length,
      laundries: props.laundries.length,
      parkedBikes: props.parkedBikes.length,
      serviceDrops: serviceDropAnchors.length,
    },
  };
}
