import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  createKathmanduFacadeTextures,
  createTerrainDetailTexture,
  createRiverNormalTexture,
  createLeafClusterTexture,
} from "./textures.js";
import { buildNewBaneshworShowcase } from "./baneshwor_showcase.js";
import { buildRoadAndCurbSystem } from "./roads_and_curbs.js";
import { createParallaxFacadeMaterial, registerMaterialWithCSMAndShader, sanitizeSkyMaterial } from "./pbr_shaders.js";

export function buildSkyAndValleyRim(scene) {
  const sky = new Sky();
  sky.scale.setScalar(45000);
  sanitizeSkyMaterial(sky, 2.2);
  scene.add(sky);

  // Outer 26 km x 26 km Kathmandu Valley Rim & Himalayan northern silhouettes (eliminates black horizon edge!)
  const rimSize = 26000;
  const segs = 96;
  const rimGeo = new THREE.PlaneGeometry(rimSize, rimSize, segs, segs);
  rimGeo.rotateX(-Math.PI / 2);
  const pos = rimGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x / 3400, z / 2800);
    let h = -8.0;
    if (r > 0.95) {
      const t = Math.min(1.0, (r - 0.95) / 1.4);
      const ridge = Math.sin(x * 0.00055) * Math.cos(z * 0.0005) * 140 + Math.sin(x * 0.0014 + z * 0.0011) * 75;
      // Extra tall northern Langtang / Gaurishankar Himalayan wall (z < -4500 m)
      const himalaya = z < -4500 ? Math.min(1650, (-z - 4500) * 0.22) * (0.7 + 0.3 * Math.sin(x * 0.0008)) : 0;
      h = -6.0 + t * t * 420 + Math.max(0, ridge) * t + himalaya;
    } else {
      // Slightly below inner Copernicus DEM so zero Z-fighting inside Phase 1 area
      h = -18.0;
    }
    pos.setY(i, h);
    if (h > 650) {
      c.setHex(0xeef4fa); // Snow-capped northern peaks
    } else if (h > 120) {
      c.setHex(0x3a5244); // Mahabharat forested valley hills
    } else {
      c.setHex(0x4b5842);
    }
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  rimGeo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  rimGeo.computeVertexNormals();
  const rimMesh = new THREE.Mesh(rimGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.0 }));
  rimMesh.receiveShadow = true;
  scene.add(rimMesh);

  return sky;
}

export function buildDetailedTerrain(scene, t, csm = null) {
  const geo = new THREE.PlaneGeometry(t.width_m, t.depth_m, t.cols - 1, t.rows - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const h = t.elev_rel_m[i];
    pos.setY(i, h);
    const norm = THREE.MathUtils.clamp((h + 25) / 70, 0, 1);
    c.setHSL(0.26 - norm * 0.08, 0.22, 0.36 + norm * 0.14);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.translate(t.west_x_m + t.width_m / 2, 0, t.north_z_m + t.depth_m / 2);

  const detail = createTerrainDetailTexture();
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: detail.map,
    normalMap: detail.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.94,
    metalness: 0.02,
  });
  registerMaterialWithCSMAndShader(terrainMat, csm, "ktm_terrain");
  const mesh = new THREE.Mesh(geo, terrainMat);
  mesh.receiveShadow = true;
  scene.add(mesh);

  return (x, z) => {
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
}

export function buildKathmanduWorld(scene, worldData, buildings, terrainSampler, sharedUniforms, csm = null, assetLib = null, surfaceSys = null) {
  const { roadMats, curbInst, barrierColliders, medianColliders, knockableProps } = buildRoadAndCurbSystem(
    scene,
    surfaceSys,
    sharedUniforms,
    csm,
    assetLib
  );
  const obstacleColliders = [...barrierColliders, ...medianColliders];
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

  // Parks & Airport Apron (merged into 2 draw calls instead of 419!)
  const parkGeos = [];
  const aeroGeos = [];
  for (const p of worldData.parks) {
    if (p.pts.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(p.pts[0][0], p.pts[0][2]);
    for (let i = 1; i < p.pts.length; i++) shape.lineTo(p.pts[i][0], p.pts[i][2]);
    const geo = new THREE.ShapeGeometry(shape).toNonIndexed();
    geo.rotateX(Math.PI / 2);
    const avgY = p.pts.reduce((s, v) => s + v[1], 0) / p.pts.length;
    geo.translate(0, avgY + (p.aero ? 0.22 : 0.16), 0);
    if (p.aero) aeroGeos.push(geo);
    else parkGeos.push(geo);
  }
  if (parkGeos.length) {
    const mergedParks = mergeGeometries(parkGeos, false);
    if (mergedParks) {
      const m = new THREE.Mesh(mergedParks, new THREE.MeshStandardMaterial({ color: 0x366d42, roughness: 0.94, side: THREE.DoubleSide }));
      m.receiveShadow = true;
      scene.add(m);
    }
  }
  if (aeroGeos.length) {
    const mergedAero = mergeGeometries(aeroGeos, false);
    if (mergedAero) {
      const m = new THREE.Mesh(mergedAero, new THREE.MeshStandardMaterial({ color: 0x3b404c, roughness: 0.9, side: THREE.DoubleSide }));
      m.receiveShadow = true;
      scene.add(m);
    }
  }

  // 300 m New Baneshwor Street Architectural Showcase + 4x4 Frustum-Culled Instanced City Tiles
  const facTex = createKathmanduFacadeTextures();
  const showcase = buildNewBaneshworShowcase(scene, buildings, terrainSampler, facTex, csm, assetLib, surfaceSys);
  obstacleColliders.push(...showcase.obstacleColliders);
  allKnockables.push(...showcase.knockableProps);
  const bldgMat = createParallaxFacadeMaterial(facTex, sharedUniforms, csm);
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);

  const tankGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.3, 6);
  const tankMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 });
  registerMaterialWithCSMAndShader(tankMat, csm, "ktm_tanks");

  const palette = [0xebd8be, 0xd8a888, 0xc9d7e3, 0xe8e2d5, 0xc47760, 0xbbc4cf];
  const ranaPalette = [0xf4efe4, 0xebe3d3, 0xf7f3ea];
  const brickPalette = [0xb65c42, 0xc97b58, 0xe3d5c0, 0x9f4b36];
  const tankCols = [0x141619, 0x1e4d8c];

  // Partition 68,674 buildings into 4x4 spatial World Partition tiles for GPU frustum culling
  const bBins = Array.from({ length: 16 }, () => []);
  for (let i = 0; i < buildings.length; i++) {
    if (showcase.handledIndices.has(i)) continue;
    const [x, , z] = buildings[i];
    const gx = Math.max(0, Math.min(3, Math.floor(((x + 3000) / 6000) * 4)));
    const gz = Math.max(0, Math.min(3, Math.floor(((z + 2500) / 5000) * 4)));
    bBins[gz * 4 + gx].push(i);
  }

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const bldgTiles = [];
  const tankTiles = [];

  for (const bin of bBins) {
    if (!bin.length) continue;
    const bTile = new THREE.InstancedMesh(bldgGeo, bldgMat, bin.length);
    bTile.castShadow = true;
    bTile.receiveShadow = true;
    const tCount = Math.floor(bin.length / 3);
    const tTile = tCount > 0 ? new THREE.InstancedMesh(tankGeo, tankMat, tCount) : null;
    let tIdx = 0;

    for (let k = 0; k < bin.length; k++) {
      const idx = bin[k];
      const [x, y, z, w, h, d, rot, pIdx] = buildings[idx];
      dummy.position.set(x, y + h * 0.5, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(w, h, d);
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

      if (tTile && k % 3 === 0 && tIdx < tCount) {
        dummy.position.set(x, y + h + 0.65, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tTile.setMatrixAt(tIdx, dummy.matrix);
        col.setHex(tankCols[tIdx % 2]);
        tTile.setColorAt(tIdx, col);
        tIdx++;
      }
    }
    bTile.instanceMatrix.needsUpdate = true;
    if (bTile.instanceColor) bTile.instanceColor.needsUpdate = true;
    bTile.computeBoundingSphere();
    scene.add(bTile);
    bldgTiles.push(bTile);

    if (tTile) {
      tTile.instanceMatrix.needsUpdate = true;
      if (tTile.instanceColor) tTile.instanceColor.needsUpdate = true;
      tTile.computeBoundingSphere();
      scene.add(tTile);
      tankTiles.push(tTile);
    }
  }

  const bldgInst = {
    get castShadow() { return bldgTiles[0]?.castShadow ?? true; },
    set castShadow(v) { for (const t of bldgTiles) t.castShadow = v; },
  };
  const tankInst = {
    get visible() { return tankTiles[0]?.visible ?? true; },
    set visible(v) { for (const t of tankTiles) t.visible = v; },
  };

  // Vegetation (Kathmandu Trees kept strictly clear of roads, carriageways & chowk aprons)
  const ROAD_CELL = 24;
  const roadSpatialMap = new Map();
  for (const r of worldData.roads) {
    const isMaj = r.hw.includes("trunk") || r.hw.includes("primary") || r.hw.includes("secondary");
    const minDist = isMaj ? 12.2 : 6.8;
    for (let k = 0; k < r.pts.length; k++) {
      const [rx, , rz] = r.pts[k];
      const key = `${Math.floor(rx / ROAD_CELL)}_${Math.floor(rz / ROAD_CELL)}`;
      let arr = roadSpatialMap.get(key);
      if (!arr) { arr = []; roadSpatialMap.set(key, arr); }
      arr.push([rx, rz, minDist]);
    }
  }
  const isClearOfRoadsAndChowks = (tx, tz) => {
    for (const lm of worldData.landmarks) {
      const dx = tx - lm.ue5_cm.x * 0.01;
      const dz = tz - lm.ue5_cm.y * 0.01;
      if (dx * dx + dz * dz < 22 * 22) return false;
    }
    const cx = Math.floor(tx / ROAD_CELL);
    const cz = Math.floor(tz / ROAD_CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const arr = roadSpatialMap.get(`${gx}_${gz}`);
        if (!arr) continue;
        for (const [rx, rz, md] of arr) {
          const dx = tx - rx, dz = tz - rz;
          if (dx * dx + dz * dz < md * md) return false;
        }
      }
    }
    return true;
  };

  const treePositions = [];
  for (const p of worldData.parks) {
    if (p.aero || p.pts.length < 3) continue;
    for (let k = 0; k < p.pts.length; k += 3) {
      const [px, , pz] = p.pts[k];
      if (isClearOfRoadsAndChowks(px, pz)) treePositions.push([px, terrainSampler(px, pz), pz]);
    }
  }
  for (let i = 0; i < worldData.roads.length && treePositions.length < 1200; i += 5) {
    const r = worldData.roads[i];
    if (!(r.hw.includes("trunk") || r.hw.includes("primary") || r.hw.includes("secondary"))) continue;
    for (let j = 0; j < r.pts.length - 1; j += 3) {
      const [rx, , rz] = r.pts[j];
      const [nxp, , nzp] = r.pts[j + 1];
      const dx = nxp - rx, dz = nzp - rz;
      const segLen = Math.hypot(dx, dz) || 1;
      const side = (i + j) % 2 === 0 ? 1 : -1;
      const ox = rx + (-dz / segLen) * 14.0 * side;
      const oz = rz + (dx / segLen) * 14.0 * side;
      if (isClearOfRoadsAndChowks(ox, oz)) treePositions.push([ox, terrainSampler(ox, oz), oz]);
    }
  }
  const treeCount = treePositions.length;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3b2c, roughness: 0.95 });
  registerMaterialWithCSMAndShader(trunkMat, csm, "ktm_trunk");
  const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.30, 3.6, 6), trunkMat, treeCount);
  trunkInst.castShadow = true;

  // Crossed botanical leaf cards (3 intersecting planes merged into 1 instanced geometry)
  const leafClusterTex = createLeafClusterTexture();
  const cardGeos = [];
  for (let a = 0; a < 3; a++) {
    const g = new THREE.PlaneGeometry(5.0, 4.4);
    g.rotateY((a * Math.PI) / 3);
    cardGeos.push(g);
  }
  const crownGeo = mergeGeometries(cardGeos, false);
  const crownMat = new THREE.MeshStandardMaterial({
    map: leafClusterTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  registerMaterialWithCSMAndShader(crownMat, csm, "ktm_crown");
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  crownInst.castShadow = true;
  crownInst.receiveShadow = true;
  const treePalette = [0x4c8248, 0x568d4e, 0x3b6e3e, 0x9b74c7];
  for (let i = 0; i < treeCount; i++) {
    const [tx, ty, tz] = treePositions[i];
    dummy.position.set(tx, ty + 1.8, tz);
    dummy.rotation.set(0, (i * 1.1) % Math.PI, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    const sc = 0.85 + (i % 5) * 0.14;
    dummy.position.set(tx, ty + 4.3, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);
    col.setHex(i % 14 === 0 ? treePalette[3] : treePalette[i % 3]);
    crownInst.setColorAt(i, col);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  scene.add(trunkInst, crownInst);

  // Register tree trunk colliders (skip inside showcase where showcase already registers)
  for (let i = 0; i < treeCount; i++) {
    const [tx, , tz] = treePositions[i];
    obstacleColliders.push({ x: tx, z: tz, r: 0.34, kind: "tree" });
  }

  // Streetlights along main arterials (placed cleanly outside carriageway width via normal offset)
  const lightPositions = [];
  for (let i = 0; i < worldData.roads.length && lightPositions.length < 900; i++) {
    const r = worldData.roads[i];
    if (!(r.hw.includes("trunk") || r.hw.includes("primary"))) continue;
    for (let j = 0; j < r.pts.length - 1; j += 3) {
      const [lx, , lz] = r.pts[j];
      const [nxp, , nzp] = r.pts[j + 1];
      const dx = nxp - lx, dz = nzp - lz;
      const segLen = Math.hypot(dx, dz) || 1;
      const ox = lx + (-dz / segLen) * 9.8;
      const oz = lz + (dx / segLen) * 9.8;
      if (!isClearOfRoadsAndChowks(ox, oz)) continue;
      const oy = surfaceSys ? surfaceSys.sampleSurface(ox, oz).y : terrainSampler(ox, oz);
      lightPositions.push([ox, oy, oz]);
      obstacleColliders.push({ x: ox, z: oz, r: 0.22, kind: "pole" });
    }
  }
  const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.10, 0.14, 7.5, 6), new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.7, roughness: 0.4 }), lightPositions.length);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x333842, emissive: 0xffd278, emissiveIntensity: 0.0 });
  const lampInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 6, 6), lampMat, lightPositions.length);
  for (let i = 0; i < lightPositions.length; i++) {
    const [lx, ly, lz] = lightPositions[i];
    dummy.position.set(lx, ly + 3.75, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, ly + 7.5, lz);
    dummy.updateMatrix();
    lampInst.setMatrixAt(i, dummy.matrix);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  lampInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  lampInst.computeBoundingSphere();
  scene.add(poleInst, lampInst);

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

  // Pashupatinath 23.7m 2-Tier Gilded Pagoda (Lofted GLB when available)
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

  // TIA Runway 02/20 + PAPI lights + AI Aircraft
  const rwy = worldData.m4_audit.tribhuvan_intl_airport.runway_02_20;
  const r02 = rwy.rwy02_thr_ue5_cm;
  const r20 = rwy.rwy20_thr_ue5_cm;
  const p0 = new THREE.Vector3((r02.x_cm ?? r02.x) / 100, (r02.z_cm ?? r02.z) / 100 + 0.6, (r02.y_cm ?? r02.y) / 100);
  const p1 = new THREE.Vector3((r20.x_cm ?? r20.x) / 100, (r20.z_cm ?? r20.z) / 100 + 0.6, (r20.y_cm ?? r20.y) / 100);
  const rwyMesh = new THREE.Mesh(new THREE.BoxGeometry(46, 0.8, p0.distanceTo(p1)), new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.82 }));
  rwyMesh.position.copy(p0.clone().add(p1).multiplyScalar(0.5));
  rwyMesh.lookAt(p1);
  rwyMesh.receiveShadow = true;
  scene.add(rwyMesh);

  const nightLightsGroup = new THREE.Group();
  for (let i = 0; i <= 24; i++) {
    const lp = p0.clone().lerp(p1, i / 24);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 6, 6),
      new THREE.MeshStandardMaterial({ color: i < 4 ? 0xff4444 : 0xfff2b2, emissive: i < 4 ? 0xff3333 : 0xffe699, emissiveIntensity: 3.2 })
    );
    bulb.position.set(lp.x, lp.y + 1.1, lp.z);
    nightLightsGroup.add(bulb);
  }
  nightLightsGroup.visible = false;
  scene.add(nightLightsGroup);

  const aiAircraft = [];
  for (let i = 0; i < 2; i++) {
    const plane = new THREE.Group();
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 34, 12), new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.25 }));
    fuse.rotation.x = Math.PI / 2;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(32, 0.5, 5.5), new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.35 }));
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 4), new THREE.MeshStandardMaterial({ color: 0xc62828 }));
    tail.position.set(0, 3.5, -14);
    plane.add(fuse, wing, tail);
    scene.add(plane);
    aiAircraft.push({ mesh: plane, phase: i * 0.5, p0, p1 });
  }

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
    aiAircraft,
    riverNormal,
    showcase,
    obstacleColliders,
    knockableProps: allKnockables,
    getFlag: () => ({ flagMesh, flagBasePos }),
  };
}
