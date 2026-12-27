import * as THREE from "three";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  createKathmanduFacadeTextures,
  createTerrainDetailTexture,
  createRiverNormalTexture,
} from "./textures.js";
import { buildNewBaneshworShowcase } from "./baneshwor_showcase.js";
import { buildRoadAndCurbSystem } from "./roads_and_curbs.js";
import { createParallaxFacadeMaterial, createHighlandTerrainMaterial, registerMaterialWithCSMAndShader } from "./pbr_shaders.js";
import { createTSLMountainRimMaterial } from "../src/shaders/tslKathmanduWeathering.js";
import { buildKathmanduVegetation } from "./vegetation.js";
import { sculptKathmanduHeightfield, buildTIAHighlandComplex, toRunwaySW, isInsideTIAExclusion } from "./tia_highland.js";
import { buildGradedRoadNetwork, carveTerrainHeightfieldToRoads } from "../src/world/RoadTerrainGrader.js";
import { buildUrbanPadGrid, flattenUrbanBuildingPadsAndMask } from "../src/world/UrbanTerrainFlattener.js";
import { buildKathmanduBridgesAndFlyovers } from "../src/world/KathmanduBridgeBuilder.js";
import { buildKathmanduUrbanFiller } from "../src/world/UrbanFillerProps.js";
import { buildKathmanduArchitecture } from "../src/world/KathmanduBuildingFactory.js";
import { buildKathmanduRoadDividers } from "../src/world/RoadDividerBuilder.js";
import { buildKathmanduUtilityPoles } from "../src/world/KathmanduUtilityPoles.js";
import { buildKathmanduMountainBackdrop } from "../src/world/KathmanduMountainBackdrop.js";
import { buildRealTinkuneGround } from "../src/world/TinkuneGroundBuilder.js";
import { buildRoadClosedBarricadeSystem } from "../src/world/RoadClosedBarricadeSystem.js";
import { RenderedGroundCollider } from "../src/physics/RenderedGroundCollider.js";

function hash2dRim(ix, iz) {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function noise2dRim(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2dRim(ix, iz), b = hash2dRim(ix + 1, iz);
  const c = hash2dRim(ix, iz + 1), d = hash2dRim(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbmRim(x, z, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    val += amp * noise2dRim(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}
function ridgedRim(x, z, octaves = 4) {
  let val = 0, amp = 0.55, freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    const n = 1.0 - Math.abs(noise2dRim(x * freq, z * freq) * 2.0 - 1.0);
    val += amp * n * n;
    freq *= 2.12;
    amp *= 0.5;
  }
  return val;
}

export function buildSkyAndValleyRim(scene, assetLib = null, sharedUniforms = null) {
  // Sky is provided by WebGPURenderEngine's TSL SkyMesh + 5 Poly Haven 2K HDRIs; keep the 32 km Mahabharat/Himalayan rim mesh!
  const rimSize = 12400;
  const segs = 220;
  const rimGeo = new THREE.PlaneGeometry(rimSize, rimSize, segs, segs);
  rimGeo.rotateX(-Math.PI / 2);
  const pos = rimGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x / 2580, z / 2150);
    let h = -3.5;
    if (r > 0.96) {
      const u = Math.min(1.0, (r - 0.96) / 1.45);
      const t = u * u * (3 - 2 * u);
      const foothill = fbmRim(x * 0.00028 + 3.1, z * 0.00028 - 1.7, 4) * 110.0;
      const ridge = ridgedRim(x * 0.00022 - 4.2, z * 0.00022 + 2.4, 4) * 95.0;
      // Low soft green Mahabharat valley skirt blending seamlessly into the 360° Himalayan panorama cyclorama
      h = -3.5 + t * (58.0 + foothill + ridge);
    }
    pos.setY(i, h);
    if (h > 110) {
      c.setHex(0x3a5238);
    } else if (h > 30) {
      c.setHex(0x41593c);
    } else {
      c.setHex(0x4b5c44);
    }
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  rimGeo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  rimGeo.computeVertexNormals();
  const grassPbr = assetLib?.pbr?.aerial_grass_rock;
  const stonePbr = assetLib?.pbr?.byzantine_stone_wall;
  const rimMat = sharedUniforms
    ? createTSLMountainRimMaterial(grassPbr, stonePbr, sharedUniforms)
    : new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: grassPbr?.map || null,
        normalMap: grassPbr?.normalMap || null,
        roughness: 0.94,
        metalness: 0.0,
      });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.receiveShadow = true;
  scene.add(rimMesh);

  const mountainBackdrop = buildKathmanduMountainBackdrop(scene, sharedUniforms, assetLib);
  return { rimMesh, mountainBackdrop };
}

export function buildDetailedTerrain(scene, worldData, buildings = [], csm = null, sharedUniforms = null, assetLib = null) {
  const t = worldData.terrain;
  const rawDemSampler = (x, z) => {
    const fx = THREE.MathUtils.clamp((x - t.west_x_m) / t.step_m, 0, t.cols - 1.001);
    const fz = THREE.MathUtils.clamp((z - t.north_z_m) / t.step_m, 0, t.rows - 1.001);
    const c0 = Math.floor(fx), r0 = Math.floor(fz);
    const tx = fx - c0, tz = fz - r0;
    const i00 = r0 * t.cols + c0;
    const h00 = t.elev_rel_m[i00];
    const h10 = t.elev_rel_m[i00 + 1];
    const h01 = t.elev_rel_m[i00 + t.cols];
    const h11 = t.elev_rel_m[i00 + t.cols + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  };

  const { hiCols, hiRows, stepX, stepZ, hiElev, sampler: tiaSampler } = sculptKathmanduHeightfield(t, rawDemSampler);
  const roadField = buildGradedRoadNetwork(worldData, tiaSampler);
  const urbanPadData = buildUrbanPadGrid(buildings, roadField, tiaSampler);

  const geo = new THREE.PlaneGeometry(t.width_m, t.depth_m, hiCols - 1, hiRows - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const urbanMixAttr = new Float32Array(pos.count);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const h = hiElev[i];
    const norm = THREE.MathUtils.clamp((h + 25) / 70, 0, 1);
    c.setHSL(0.26 - norm * 0.08, 0.22, 0.36 + norm * 0.14);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  // Deterministic Road-First Grading + Building-Pad Setback Flattening & Urban Concrete/Paver Splatting
  carveTerrainHeightfieldToRoads(hiElev, colors, hiCols, hiRows, t.west_x_m, t.north_z_m, stepX, stepZ, roadField);
  flattenUrbanBuildingPadsAndMask(
    hiElev, urbanMixAttr, hiCols, hiRows, t.west_x_m, t.north_z_m, stepX, stepZ, roadField, urbanPadData, worldData
  );
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, hiElev[i]);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aUrbanMix", new THREE.BufferAttribute(urbanMixAttr, 1));
  geo.computeVertexNormals();
  geo.translate(t.west_x_m + t.width_m / 2, 0, t.north_z_m + t.depth_m / 2);

  const detail = assetLib?.pbr?.aerial_grass_rock || createTerrainDetailTexture();
  const stoneTex = assetLib?.pbr?.byzantine_stone_wall || assetLib?.pbr?.river_small_rocks || null;
  const terrainMat = createHighlandTerrainMaterial(detail, sharedUniforms, csm, stoneTex);
  const mesh = new THREE.Mesh(geo, terrainMat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  scene.add(mesh);

  const finalSampler = (x, z) => {
    const fx = THREE.MathUtils.clamp((x - t.west_x_m) / stepX, 0, hiCols - 1.001);
    const fz = THREE.MathUtils.clamp((z - t.north_z_m) / stepZ, 0, hiRows - 1.001);
    const c0 = Math.floor(fx), r0 = Math.floor(fz);
    const tx = fx - c0, tz = fz - r0;
    const i00 = r0 * hiCols + c0;
    const h00 = hiElev[i00];
    const h10 = hiElev[i00 + 1];
    const h01 = hiElev[i00 + hiCols];
    const h11 = hiElev[i00 + hiCols + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  };
  finalSampler.rawDemSampler = rawDemSampler;
  finalSampler.roadField = roadField;
  finalSampler.urbanPadData = urbanPadData;
  return finalSampler;
}

export function buildKathmanduWorld(scene, worldData, buildings, terrainSampler, sharedUniforms, csm = null, assetLib = null, surfaceSys = null, colliderGrid = null, maxAniso = 8) {
  const highwayRefs = buildRoadAndCurbSystem(
    scene,
    surfaceSys,
    sharedUniforms,
    csm,
    assetLib
  );
  const dividerRefs = buildKathmanduRoadDividers(scene, surfaceSys, sharedUniforms, csm, maxAniso, assetLib);
  const { roadMats, curbInst, barrierColliders, medianColliders, knockableProps } = highwayRefs;
  const obstacleColliders = [...barrierColliders, ...medianColliders, ...dividerRefs.dividerColliders];
  const allKnockables = [...knockableProps];

  // Rivers & Waterbodies (natural silty Himalayan tone + animated ripples)
  const riverNormal = createRiverNormalTexture();
  const riverMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c3b36,
    roughness: 0.22,
    metalness: 0.15,
    normalMap: riverNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    clearcoat: 0.15,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.50,
    side: THREE.DoubleSide,
  });
  const waterPolyGeos = [];
  for (const wp of worldData.water_polys) {
    if (wp.pts.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(wp.pts[0][0], wp.pts[0][2]);
    for (let i = 1; i < wp.pts.length; i++) shape.lineTo(wp.pts[i][0], wp.pts[i][2]);
    const geo = new THREE.ShapeGeometry(shape).toNonIndexed();
    geo.rotateX(Math.PI / 2);
    const avgY = wp.pts.reduce((s, v) => s + v[1], 0) / wp.pts.length;
    geo.translate(0, avgY + 0.35, 0);
    waterPolyGeos.push(geo);
  }
  if (waterPolyGeos.length) {
    const mergedWater = mergeGeometries(waterPolyGeos, false);
    if (mergedWater) scene.add(new THREE.Mesh(mergedWater, riverMat));
  }
  const rivPos = [];
  const rivUvs = [];
  for (const rv of worldData.rivers) {
    for (let i = 0; i < rv.pts.length - 1; i++) {
      const [x0, y0, z0] = rv.pts[i];
      const [x1, y1, z1] = rv.pts[i + 1];
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * 9.0, nz = (dx / len) * 9.0;
      rivPos.push(x0 - nx, y0 + 0.28, z0 - nz, x0 + nx, y0 + 0.28, z0 + nz, x1 + nx, y1 + 0.28, z1 + nz, x0 - nx, y0 + 0.28, z0 - nz, x1 + nx, y1 + 0.28, z1 + nz, x1 - nx, y1 + 0.28, z1 - nz);
      rivUvs.push(0, 0, 1, 0, 1, len * 0.08, 0, 0, 1, len * 0.08, 0, len * 0.08);
    }
  }
  if (rivPos.length) {
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute("position", new THREE.Float32BufferAttribute(rivPos, 3));
    rGeo.setAttribute("uv", new THREE.Float32BufferAttribute(rivUvs, 2));
    rGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(rGeo, riverMat));
  }

  // Compact urban parks draped directly onto sculpted terrain vertices (removes all hovering flat aero/slope slabs!)
  const parkGeos = [];
  for (const p of worldData.parks) {
    if (p.aero || p.pts.length < 3) continue;
    if (p.pts.length >= 6 && p.pts.some((pt) => Math.hypot(pt[0] - 1263, pt[2] - 569) < 160)) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const pt of p.pts) {
      if (pt[0] < minX) minX = pt[0];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[2] < minZ) minZ = pt[2];
      if (pt[2] > maxZ) maxZ = pt[2];
    }
    if (maxX - minX > 260 || maxZ - minZ > 260) continue;
    const shape = new THREE.Shape();
    shape.moveTo(p.pts[0][0], p.pts[0][2]);
    for (let i = 1; i < p.pts.length; i++) shape.lineTo(p.pts[i][0], p.pts[i][2]);
    const geo = new THREE.ShapeGeometry(shape).toNonIndexed();
    geo.rotateX(Math.PI / 2);
    const pAttr = geo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const px = pAttr.getX(i), pz = pAttr.getZ(i);
      pAttr.setY(i, terrainSampler(px, pz) + 0.14);
    }
    geo.computeVertexNormals();
    parkGeos.push(geo);
  }
  if (parkGeos.length) {
    const mergedParks = mergeGeometries(parkGeos, false);
    if (mergedParks) {
      const m = new THREE.Mesh(mergedParks, new THREE.MeshStandardMaterial({ color: 0x366d42, roughness: 0.94, side: THREE.DoubleSide }));
      m.receiveShadow = true;
      scene.add(m);
    }
  }

  // 300 m New Baneshwor Street Architectural Showcase + 4x4 Frustum-Culled Instanced City Tiles
  const facTex = createKathmanduFacadeTextures();
  const showcase = buildNewBaneshworShowcase(scene, buildings, terrainSampler, facTex, csm, assetLib, surfaceSys);
  const archRefs = buildKathmanduArchitecture(scene, buildings, surfaceSys, terrainSampler, sharedUniforms, csm, assetLib, maxAniso);
  obstacleColliders.push(...showcase.obstacleColliders);
  if (archRefs?.extraColliders?.length) obstacleColliders.push(...archRefs.extraColliders);
  allKnockables.push(...showcase.knockableProps);
  const bldgMat = createParallaxFacadeMaterial(facTex, sharedUniforms, csm);
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  // Set +Y roof & -Y base face UVs (indices 8..15) strictly to solid plaster corner -> zero windows painted on flat rooftops!
  const bUv = bldgGeo.attributes.uv;
  for (let vi = 8; vi < 16; vi++) {
    bUv.setXY(vi, 0.02, 0.96);
  }
  bUv.needsUpdate = true;
  const bColArr = new Float32Array(bldgGeo.attributes.position.count * 3).fill(1.0);
  bldgGeo.setAttribute("color", new THREE.BufferAttribute(bColArr, 3));

  const palette = [0xebd8be, 0xd8a888, 0xc9d7e3, 0xe8e2d5, 0xc47760, 0xbbc4cf];
  const ranaPalette = [0xf4efe4, 0xebe3d3, 0xf7f3ea];
  const brickPalette = [0xb65c42, 0xc97b58, 0xe3d5c0, 0x9f4b36];

  // Partition remaining background buildings into 2x2 spatial World Partition tiles (keeps Calls <= 420)
  const GRID_N = 2;
  const bBins = Array.from({ length: GRID_N * GRID_N }, () => []);
  for (let i = 0; i < buildings.length; i++) {
    if (showcase.handledIndices.has(i) || archRefs.handledIndices.has(i)) continue;
    const [x, , z, , h] = buildings[i];
    if (Math.abs(x - 151.05) < 55 && z > 10 && z < 120) continue;
    if (Math.hypot(x - (-2325.1), z - (-1162.7)) < 36 && (h > 40 || Math.hypot(x - (-2354.3), z - (-1168.3)) < 12)) continue;
    if (isInsideTIAExclusion(x, z)) continue;
    const gx = Math.max(0, Math.min(GRID_N - 1, Math.floor(((x + 3000) / 6000) * GRID_N)));
    const gz = Math.max(0, Math.min(GRID_N - 1, Math.floor(((z + 2500) / 5000) * GRID_N)));
    bBins[gz * GRID_N + gx].push(i);
  }

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const bldgTiles = [];

  for (const bin of bBins) {
    if (!bin.length) continue;
    const bTile = new THREE.InstancedMesh(bldgGeo, bldgMat, bin.length);
    bTile.castShadow = false; // Showcase, hero architecture, landmarks, trees & vehicles cast crisp shadows
    bTile.receiveShadow = true;

    const padElevs = terrainSampler.urbanPadData?.buildingPadElevs;
    for (let k = 0; k < bin.length; k++) {
      const idx = bin[k];
      const [x, , z, w, h, d, rot, pIdx] = buildings[idx];
      const groundBase = (padElevs && padElevs[idx] !== undefined) ? padElevs[idx] : terrainSampler(x, z);
      const foundH = h + 1.50;
      dummy.position.set(x, groundBase + foundH * 0.5 - 1.50, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(w, foundH, d);
      dummy.updateMatrix();
      bTile.setMatrixAt(k, dummy.matrix);

      if (x < -850 && x > -1500 && z < -200 && z > -980) {
        col.setHex(ranaPalette[idx % ranaPalette.length]);
      } else if (x > 250 && z < -1100) {
        col.setHex(brickPalette[idx % brickPalette.length]);
      } else {
        col.setHex(palette[pIdx]);
      }
      bTile.setColorAt(k, col);
    }
    bTile.instanceMatrix.needsUpdate = true;
    if (bTile.instanceColor) bTile.instanceColor.needsUpdate = true;
    bTile.computeBoundingSphere();
    scene.add(bTile);
    bldgTiles.push(bTile);
  }

  const bldgInst = {
    get castShadow() { return bldgTiles[0]?.castShadow ?? false; },
    set castShadow(v) { for (const t of bldgTiles) t.castShadow = false; },
  };
  const tankInst = {
    get visible() { return archRefs.tankInstGroup?.[0]?.visible ?? true; },
    set visible(v) { for (const t of (archRefs.tankInstGroup || [])) if (t) t.visible = v; },
  };

  // 6-Species Kathmandu Valley Urban Plantation, Medians, Shrubs, Grass & Botanical Wind Foliage (Real 3D GLBs)
  const vegetation = buildKathmanduVegetation(scene, worldData, surfaceSys, colliderGrid, highwayRefs, sharedUniforms, csm, assetLib);
  obstacleColliders.push(...vegetation.treeColliders);
  const crownInst = {
    get castShadow() { return vegetation.allTreeCrowns[0]?.castShadow ?? true; },
    set castShadow(v) {
      for (const c of vegetation.allTreeCrowns) c.castShadow = v;
    },
  };

  // Outer Sidewalk-Edge Streetlights + Kathmandu Yellow/Black Base Safety Collars (inside blue/yellow curb!)
  const lightPositions = [];
  for (let i = 0; i < surfaceSys.roads.length && lightPositions.length < 750; i++) {
    const r = surfaceSys.roads[i];
    if (r.br || !(r.hw.includes("trunk") || r.hw.includes("primary"))) continue;
    const roadHw = r.tier === 1 ? (r.width ? r.width * 0.5 : 8.6) : 5.75;
    for (let j = 0; j < r.pts.length - 1; j += 5) {
      if (r.tier === 1 || r.tier === 2) continue; // Handled cleanly by NEA concrete utility poles on footpaths
      const { x: lx, z: lz } = r.pts[j];
      const { x: nxp, z: nzp } = r.pts[j + 1];
      const dx = nxp - lx, dz = nzp - lz;
      const segLen = Math.hypot(dx, dz) || 1;
      const ox = lx + (-dz / segLen) * (roadHw + 0.52);
      const oz = lz + (dx / segLen) * (roadHw + 0.52);
      if (surfaceSys.nearJunction(ox, oz, 18.0)) continue;
      if (surfaceSys.isPointInAsphaltOrJunction(ox, oz, -1, 1.5, 3)) continue;
      const oy = surfaceSys.sampleSurface(ox, oz).y;
      lightPositions.push([ox, oy, oz]);
      obstacleColliders.push({ x: ox, z: oz, r: 0.22, kind: "pole" });
    }
  }
  const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.10, 0.14, 7.5, 6), new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.7, roughness: 0.4 }), lightPositions.length);
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xe0b81c, roughness: 0.55, metalness: 0.15 });
  const collarInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.145, 0.155, 1.05, 8), collarMat, lightPositions.length);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x333842, emissive: 0xffd278, emissiveIntensity: 0.0 });
  const lampInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 6, 6), lampMat, lightPositions.length);
  for (let i = 0; i < lightPositions.length; i++) {
    const [lx, ly, lz] = lightPositions[i];
    dummy.position.set(lx, ly + 3.75, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, ly + 0.52, lz);
    dummy.updateMatrix();
    collarInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, ly + 7.5, lz);
    dummy.updateMatrix();
    lampInst.setMatrixAt(i, dummy.matrix);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  collarInst.instanceMatrix.needsUpdate = true;
  lampInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  collarInst.computeBoundingSphere();
  lampInst.computeBoundingSphere();
  scene.add(poleInst, collarInst, lampInst);

  // Hero Landmarks (Maitighar Flag .obj, BICC Era Toggle, Bijulibazar Arch, Rani Pokhari, Ghantaghar, Pashupatinath, TIA Runway 02/20 + AI Aircraft)
  const texLoader = new THREE.TextureLoader();
  const flagTex = texLoader.load("./assets/nepal_flag.png");
  let flagMesh = null;
  let flagBasePos = null;

  const mPos = [-1527.35, terrainSampler(-1527.35, -481.71), -481.71];
  const mandala = new THREE.Mesh(new THREE.CylinderGeometry(18, 19, 0.8, 36), new THREE.MeshStandardMaterial({ color: 0xd4c29a, roughness: 0.75 }));
  mandala.position.set(mPos[0], mPos[1] + 0.4, mPos[2]);
  mandala.receiveShadow = true;
  scene.add(mandala);
  obstacleColliders.push({ x: mPos[0], z: mPos[2], r: 17.8, kind: "landmark" });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 22, 12), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.25 }));
  mast.position.set(mPos[0], mPos[1] + 11, mPos[2]);
  mast.castShadow = true;
  scene.add(mast);

  const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.5 });
  new OBJLoader().load("./assets/nepal_flag.obj", (obj) => {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.material = flagMat;
        child.castShadow = true;
        flagMesh = child;
        flagBasePos = child.geometry.attributes.position.array.slice();
      }
    });
    obj.rotation.x = -Math.PI / 2;
    obj.position.set(mPos[0], mPos[1] + 12.0, mPos[2]);
    scene.add(obj);
  });

  // BICC Federal Parliament with Era Toggle
  const bPos = [151.05, terrainSampler(151.05, 64.09), 64.09];
  const biccBase = new THREE.Mesh(new THREE.BoxGeometry(74, 16, 56), new THREE.MeshStandardMaterial({ color: 0xe0d1b8, roughness: 0.72 }));
  biccBase.position.set(bPos[0], bPos[1] + 8, bPos[2]);
  biccBase.castShadow = true;
  biccBase.receiveShadow = true;
  scene.add(biccBase);
  obstacleColliders.push({ x: bPos[0], z: bPos[2], w: 74, d: 56, rot: 0, kind: "landmark" });
  const biccClassicRoof = new THREE.Mesh(new THREE.CylinderGeometry(18, 25, 9, 24), new THREE.MeshStandardMaterial({ color: 0xb9543d, roughness: 0.6 }));
  biccClassicRoof.position.set(bPos[0], bPos[1] + 20.5, bPos[2]);
  biccClassicRoof.castShadow = true;
  scene.add(biccClassicRoof);
  const biccFireRoof = new THREE.Mesh(new THREE.CylinderGeometry(15, 23, 3.2, 16), new THREE.MeshStandardMaterial({ color: 0x26211f, roughness: 0.95 }));
  biccFireRoof.position.set(bPos[0], bPos[1] + 17.5, bPos[2]);
  biccFireRoof.visible = false;
  scene.add(biccFireRoof);

  // Post-Fire Ruins & Rubble Props from materials/apocalyptic_city.glb (Era Toggle: 2026 Post-Fire)
  const biccPostFireRuins = new THREE.Group();
  if (assetLib?.models?.postfire_ruins) {
    const ruinSrc = assetLib.models.postfire_ruins;
    const facadeNode = ruinSrc.getObjectByName("DamagedFacade");
    const rubbleNode = ruinSrc.getObjectByName("RubblePile");
    if (facadeNode) {
      for (const [ox, oz, yaw] of [[-16, -24, 0], [18, -24, Math.PI], [-1085.45 - bPos[0], -772.71 - bPos[2], 0.4]]) {
        const fc = facadeNode.clone();
        fc.position.set(bPos[0] + ox, bPos[1] + 4.9, bPos[2] + oz);
        fc.rotation.y = yaw;
        biccPostFireRuins.add(fc);
      }
    }
    if (rubbleNode) {
      for (const [rx, rz, yaw] of [[-10, -32, 0.3], [14, -30, -0.5], [-1095 - bPos[0], -782 - bPos[2], 1.1]]) {
        const rb = rubbleNode.clone();
        rb.position.set(bPos[0] + rx, bPos[1] + 1.65, bPos[2] + rz);
        rb.rotation.y = yaw;
        biccPostFireRuins.add(rb);
      }
    }
  }
  biccPostFireRuins.visible = false;
  scene.add(biccPostFireRuins);

  // Dharahara Sundhara 72m Hero Landmark (at exact Sundhara Dharahara tower footprint -2325.1, -1162.7)
  const dhPos = [-2325.1, terrainSampler(-2325.1, -1162.7), -1162.7];
  if (assetLib?.models?.dharahara) {
    const dhClone = assetLib.models.dharahara.clone();
    dhClone.position.set(dhPos[0], dhPos[1], dhPos[2]);
    scene.add(dhClone);
    obstacleColliders.push({ x: dhPos[0], z: dhPos[2], r: 12.5, kind: "landmark" });
  }

  // Bijulibazar 51.5m Twin Network Arch Bridge (Lofted GLB when available)
  const bjPos = [-617.45, terrainSampler(-617.45, -224.41), -224.41];
  if (assetLib?.models?.bijulibazar_arch) {
    const bridgeClone = assetLib.models.bijulibazar_arch.clone();
    bridgeClone.position.set(bjPos[0], bjPos[1] + 0.3, bjPos[2]);
    bridgeClone.rotation.y = 0.34;
    scene.add(bridgeClone);
  } else {
    for (const offZ of [-7, 7]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(25.75, 0.52, 8, 28, Math.PI), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.55, roughness: 0.3 }));
      arch.position.set(bjPos[0], bjPos[1] + 1.5, bjPos[2] + offZ);
      arch.rotation.y = 0.34;
      arch.castShadow = true;
      scene.add(arch);
    }
  }

  // Rani Pokhari & Ghantaghar
  const rpPos = [-1990.35, terrainSampler(-1990.35, -1967.51), -1967.51];
  const raniTemple = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 12), new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.7 }));
  raniTemple.position.set(rpPos[0], rpPos[1] + 4.5, rpPos[2]);
  raniTemple.castShadow = true;
  scene.add(raniTemple);
  obstacleColliders.push({ x: rpPos[0], z: rpPos[2], w: 12, d: 12, rot: 0, kind: "landmark" });
  const ghPos = [-1855.8, terrainSampler(-1855.8, -1927.9), -1927.9];
  const ghTower = new THREE.Mesh(new THREE.BoxGeometry(6, 15, 6), new THREE.MeshStandardMaterial({ color: 0xf0ebe1, roughness: 0.7 }));
  ghTower.position.set(ghPos[0], ghPos[1] + 7.5, ghPos[2]);
  ghTower.castShadow = true;
  scene.add(ghTower);
  obstacleColliders.push({ x: ghPos[0], z: ghPos[2], w: 6, d: 6, rot: 0, kind: "landmark" });

  // Pashupatinath 23.7m 2-Tier Gilded Pagoda (Lofted GLB when available) + Diya & Bagmati Boulder Dressing
  const pPos = [1230.55, terrainSampler(1230.55, -2239.71), -2239.71];
  if (assetLib?.models?.pashupatinath_pagoda) {
    const pagClone = assetLib.models.pashupatinath_pagoda.clone();
    pagClone.position.set(pPos[0], pPos[1], pPos[2]);
    scene.add(pagClone);
  } else {
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(16, 12, 16), new THREE.MeshStandardMaterial({ color: 0x9c4632, roughness: 0.78 }));
    pBase.position.set(pPos[0], pPos[1] + 6, pPos[2]);
    pBase.castShadow = true;
    scene.add(pBase);
    const pRoof = new THREE.Mesh(new THREE.ConeGeometry(12, 11.7, 4), new THREE.MeshStandardMaterial({ color: 0xd9a738, metalness: 0.8, roughness: 0.25 }));
    pRoof.position.set(pPos[0], pPos[1] + 17.8, pPos[2]);
    pRoof.rotation.y = Math.PI / 4;
    pRoof.castShadow = true;
    scene.add(pRoof);
  }

  // Brass Diya Lanterns around Pashupatinath Temple Terrace (Poly Haven CC0 asset)
  if (assetLib?.models?.brass_diya_lantern) {
    const dDummy = new THREE.Object3D();
    const diyaOffsets = [[-11, -11], [11, -11], [-11, 11], [11, 11], [0, -14], [0, 14]];
    assetLib.models.brass_diya_lantern.traverse((ch) => {
      if (!ch.isMesh || !ch.geometry) return;
      const dMat = ch.material ? ch.material.clone() : new THREE.MeshStandardMaterial({ color: 0xd4a438, metalness: 0.8, roughness: 0.3 });
      dMat.emissive = new THREE.Color(0xff9933);
      dMat.emissiveIntensity = 1.4;
      const dInst = new THREE.InstancedMesh(ch.geometry, dMat, diyaOffsets.length);
      diyaOffsets.forEach(([ox, oz], idx) => {
        const y = terrainSampler(pPos[0] + ox, pPos[2] + oz);
        dDummy.position.set(pPos[0] + ox, y, pPos[2] + oz);
        dDummy.scale.setScalar(1.4);
        dDummy.updateMatrix();
        dInst.setMatrixAt(idx, dDummy.matrix);
      });
      dInst.instanceMatrix.needsUpdate = true;
      scene.add(dInst);
    });
  }

  // Poly Haven Riverbank Boulders along Bagmati / Dhobi Khola Embankments
  const boulderSrc = assetLib?.models?.boulder_01 || assetLib?.models?.coast_rocks_01;
  if (boulderSrc && worldData?.rivers?.length) {
    const boulderPts = [];
    for (const rv of worldData.rivers) {
      for (let i = 0; i < rv.pts.length && boulderPts.length < 180; i += 6) {
        const [rx, , rz] = rv.pts[i];
        const bx = rx + (i % 2 === 0 ? 11.0 : -11.0);
        const bz = rz + ((i * 7) % 5) - 2;
        if (!surfaceSys.isPointInAsphaltOrJunction(bx, bz, -1, 1.5, 2)) {
          boulderPts.push([bx, terrainSampler(bx, bz) - 0.15, bz, 0.7 + (i % 4) * 0.25, (i * 1.3) % 6.28]);
        }
      }
    }
    if (boulderPts.length) {
      const bDummy = new THREE.Object3D();
      boulderSrc.traverse((ch) => {
        if (!ch.isMesh || !ch.geometry) return;
        const bInst = new THREE.InstancedMesh(ch.geometry, ch.material, boulderPts.length);
        bInst.castShadow = false;
        bInst.receiveShadow = true;
        boulderPts.forEach(([bx, by, bz, sc, yaw], idx) => {
          bDummy.position.set(bx, by, bz);
          bDummy.rotation.set(0, yaw, 0);
          bDummy.scale.setScalar(sc);
          bDummy.updateMatrix();
          bInst.setMatrixAt(idx, bDummy.matrix);
        });
        bInst.instanceMatrix.needsUpdate = true;
        bInst.computeBoundingSphere();
        scene.add(bInst);
      });
    }
  }

  // Full Sloped Tribhuvan International Airport Highland Complex (Runway 02/20, Taxiway G, Aprons, Terminals, ATC Tower, Cat-I Trestles, Perimeter Wall & Hillside Canopy)
  const tiaRefs = buildTIAHighlandComplex(
    scene,
    worldData,
    terrainSampler,
    terrainSampler.rawDemSampler || terrainSampler,
    surfaceSys,
    sharedUniforms,
    csm,
    highwayRefs,
    obstacleColliders,
    assetLib,
    colliderGrid
  );
  const { nightLightsGroup, aiAircraft } = tiaRefs;

  // Uplifted Kathmandu Concrete Box-Girder Flyover (>= 6.05m headroom), 3 Steel Skybridges, OSM Concrete Bridge Decks & Instanced Urban Fill
  const bridgeRefs = buildKathmanduBridgesAndFlyovers(scene, surfaceSys, highwayRefs, sharedUniforms, csm, assetLib);
  if (tiaRefs?.complex?.upperBarriers?.length) {
    bridgeRefs.upperBarriers.push(...tiaRefs.complex.upperBarriers);
  }
  surfaceSys.setElevatedBridgeData?.(bridgeRefs);
  obstacleColliders.push(...bridgeRefs.pierColliders);
  const urbanFillRefs = buildKathmanduUrbanFiller(scene, buildings, surfaceSys, terrainSampler.urbanPadData, csm, assetLib);
  const utilityRefs = buildKathmanduUtilityPoles(scene, surfaceSys, csm, assetLib, archRefs?.serviceDropAnchors || []);
  if (utilityRefs?.poleColliders?.length) obstacleColliders.push(...utilityRefs.poleColliders);
  const tinkuneRefs = buildRealTinkuneGround(scene, worldData, terrainSampler, surfaceSys, sharedUniforms, csm, maxAniso, assetLib);
  if (tinkuneRefs?.fenceColliders?.length) obstacleColliders.push(...tinkuneRefs.fenceColliders);

  // Automatic Nepali "बाटो बन्द छ • ROAD CLOSED" Barricades at every map boundary & inaccessible stub end
  const roadClosedBarricades = buildRoadClosedBarricadeSystem(scene, surfaceSys, csm, maxAniso, sharedUniforms);
  if (roadClosedBarricades?.barricadeColliders?.length) obstacleColliders.push(...roadClosedBarricades.barricadeColliders);

  // Single Authoritative Ground Collider built from the EXACT rendered road, apron, sidewalk & bridge vertex triangles
  const renderedGroundCollider = new RenderedGroundCollider(terrainSampler, 16.0);
  const rb = highwayRefs.renderedRoadBuffers;
  if (rb) {
    const tierFric = [1.0, 1.0, 0.96, 0.92];
    const tierKinds = ["bridge", "arterial", "street", "alley"];
    for (let t = 0; t < 4; t++) {
      if (rb.tierPos[t]?.length) renderedGroundCollider.addTrianglesFromPositions(rb.tierPos[t], tierKinds[t], tierFric[t]);
    }
    if (rb.mergedApronsGeo) renderedGroundCollider.addBufferGeometry(rb.mergedApronsGeo, "junction", 1.0);
    if (rb.sidewalkPos?.length) renderedGroundCollider.addTrianglesFromPositions(rb.sidewalkPos, "sidewalk", 0.92);
    if (rb.tactilePos?.length) renderedGroundCollider.addTrianglesFromPositions(rb.tactilePos, "sidewalk", 0.92);
    if (rb.blisterPos?.length) renderedGroundCollider.addTrianglesFromPositions(rb.blisterPos, "sidewalk", 0.92);
  }
  if (tiaRefs?.groundMeshes) {
    const gmKinds = ["runway", "runway", "runway", "runway", "taxiway", "apron", "tia_ramp"];
    tiaRefs.groundMeshes.forEach((gm, idx) => {
      if (gm?.geometry) renderedGroundCollider.addBufferGeometry(gm.geometry, gmKinds[idx] || "tia_ramp", 1.02);
    });
  }
  if (tiaRefs?.complex?.upperDecksGeo?.length) {
    for (const dg of tiaRefs.complex.upperDecksGeo) {
      renderedGroundCollider.addBufferGeometry(dg, "tia_parking", 1.0);
    }
  }
  if (tinkuneRefs?.colliderGeos?.length) {
    for (const tg of tinkuneRefs.colliderGeos) {
      renderedGroundCollider.addBufferGeometry(tg, "tinkune_turf", 0.92);
    }
  }
  surfaceSys.setRenderedGroundCollider?.(renderedGroundCollider);

  // Final unbreakable road-clearance safeguard: NEVER place poles, trees, shelters, stalls, or fences inside active driving lanes
  const cleanObstacleColliders = obstacleColliders.filter((ob) => {
    if (ob.kind === "concrete_divider" || ob.kind === "bridge_railing" || ob.kind === "road_closed_barricade" || ob.kind === "barrier") return true;
    const rad = ob.r ? Math.min(1.2, ob.r * 0.5) : 0.4;
    return !surfaceSys.isPointInAsphaltOrJunction(ob.x, ob.z, -1, rad, 2);
  });

  return {
    bldgMat,
    bldgInst,
    tankInst,
    crownInst,
    curbInst,
    roadMats,
    lampMat,
    nightLightsGroup,
    biccClassicRoof,
    biccFireRoof,
    biccPostFireRuins,
    aiAircraft,
    riverNormal,
    showcase,
    obstacleColliders: cleanObstacleColliders,
    knockableProps: allKnockables,
    vegetation,
    highwayRefs,
    bridges: bridgeRefs,
    urbanFillRefs,
    utilityRefs,
    archRefs,
    dividers: dividerRefs,
    tinkune: tinkuneRefs,
    roadClosedBarricades,
    tiaController: tiaRefs,
    renderedGroundCollider,
    polePositions: lightPositions,
    getFlag: () => ({ flagMesh, flagBasePos }),
  };
}
