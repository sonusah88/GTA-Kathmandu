import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  createAsphaltTextures,
  createThermoplasticMarkingsTexture,
  createZebraMarkingTexture,
  createSidewalkCurbTexture,
} from "./textures.js";
import { createRoadAsphaltMaterial, registerMaterialWithCSMAndShader } from "./pbr_shaders.js";

function makeBeveledCurbGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.11, 0);
  shape.lineTo(0.11, 0);
  shape.lineTo(0.085, 0.16);
  shape.lineTo(-0.085, 0.16);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 2.85,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Builds the zero-Z-fighting Kathmandu Road, Filleted Intersection Apron,
 * Weathered Thermoplastic Markings, 3D Beveled Curbs & Sidewalk Paver System.
 */
export function buildRoadAndCurbSystem(scene, worldData, terrainSampler, sharedUniforms, csm, assetLib = null) {
  const procAsphalt = createAsphaltTextures();
  const cc0Asphalt = assetLib?.pbr?.asphalt_02;
  const roadTex = cc0Asphalt ? {
    map: cc0Asphalt.map,
    normalMap: cc0Asphalt.normalMap || procAsphalt.normalMap,
    roughnessMap: cc0Asphalt.roughnessMap || procAsphalt.roughnessMap,
    aoMap: cc0Asphalt.aoMap || procAsphalt.aoMap,
  } : procAsphalt;
  const markTex = createThermoplasticMarkingsTexture();
  const zebraTex = createZebraMarkingTexture();
  const procWalk = createSidewalkCurbTexture();
  const cc0Paver = assetLib?.pbr?.brick_pavement_02;
  const walkTex = cc0Paver ? {
    map: cc0Paver.map,
    normalMap: cc0Paver.normalMap || procWalk.normalMap,
    roughnessMap: cc0Paver.roughnessMap || null,
    aoMap: cc0Paver.aoMap || null,
  } : procWalk;

  // 1. Detect intersection nodes (degree >= 3 endpoints) + major landmark chowks
  const nodeCounts = new Map();
  const nodeMeta = new Map();
  const addNode = (x, y, z, halfW, lift) => {
    const kx = Math.round(x * 0.35);
    const kz = Math.round(z * 0.35);
    const key = `${kx},${kz}`;
    nodeCounts.set(key, (nodeCounts.get(key) || 0) + 1);
    const prev = nodeMeta.get(key);
    if (!prev) {
      nodeMeta.set(key, { x, y, z, halfW, lift });
    } else {
      prev.halfW = Math.max(prev.halfW, halfW);
      prev.lift = Math.max(prev.lift, lift);
    }
  };

  const getRoadParams = (r) => {
    const hw = r.hw || "";
    if (r.br) return { width: 15.0, lift: 1.15, tier: 0 };
    if (hw.includes("trunk") || hw.includes("primary")) return { width: 15.0, lift: 0.52, tier: 1 };
    if (hw.includes("secondary") || hw.includes("tertiary")) return { width: 9.5, lift: 0.44, tier: 2 };
    return { width: 5.8, lift: 0.36, tier: 3 };
  };

  for (const r of worldData.roads) {
    if (r.br || r.pts.length < 2) continue;
    const { width, lift } = getRoadParams(r);
    const hw = width * 0.5;
    const p0 = r.pts[0];
    const p1 = r.pts[r.pts.length - 1];
    addNode(p0[0], p0[1], p0[2], hw, lift);
    addNode(p1[0], p1[1], p1[2], hw, lift);
  }

  const junctions = [];
  for (const [key, cnt] of nodeCounts.entries()) {
    if (cnt >= 3) junctions.push(nodeMeta.get(key));
  }
  // Always ensure clean rounded chowk aprons at landmark chowks
  for (const lm of worldData.landmarks || []) {
    if (lm.index === 13) continue; // Skip TIA ARP runway center
    const lx = lm.ue5_cm.x / 100;
    const lz = lm.ue5_cm.y / 100;
    junctions.push({ x: lx, y: terrainSampler(lx, lz), z: lz, halfW: 9.5, lift: 0.53 });
  }

  // Spatial bucket lookup for junctions so marking pullback is O(1)
  const jGrid = new Map();
  const JCELL = 40;
  for (const j of junctions) {
    const k = `${Math.floor(j.x / JCELL)},${Math.floor(j.z / JCELL)}`;
    if (!jGrid.has(k)) jGrid.set(k, []);
    jGrid.get(k).push(j);
  }
  const nearJunction = (x, z, radius) => {
    const cx = Math.floor(x / JCELL);
    const cz = Math.floor(z / JCELL);
    const r2 = radius * radius;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = jGrid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const j = list[i];
          const ddx = x - j.x;
          const ddz = z - j.z;
          if (ddx * ddx + ddz * ddz < r2) return j;
        }
      }
    }
    return null;
  };

  // 2. Unified Asphalt Tier Meshes (subtle micro-bias eliminates coplanar Z-fighting)
  const roadMats = [];
  const tierPos = [[], [], [], []];
  const tierUvs = [[], [], [], []];
  const tierUv2 = [[], [], [], []];

  const markPos = [];
  const markUvs = [];
  const zebraPos = [];
  const zebraUvs = [];

  const sidewalkPos = [];
  const sidewalkUvs = [];
  const curbSamples = [];
  const manholeSamples = [];
  const drainSamples = [];
  const medianSamples = [];

  for (let ri = 0; ri < worldData.roads.length; ri++) {
    const r = worldData.roads[ri];
    if (r.pts.length < 2) continue;
    const { width, lift, tier } = getRoadParams(r);
    const hw = width * 0.5;
    const microBias = (ri % 5) * 0.0022;
    let distAcc = 0;

    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x0, y0, z0] = r.pts[i];
      const [x1, y1, z1] = r.pts[i + 1];
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len, dirZ = dz / len;
      const nx = -dirZ * hw, nz = dirX * hw;

      const ay = y0 + lift + microBias;
      const by = y1 + lift + microBias;
      const v0 = distAcc / 16.0;
      distAcc += len;
      const v1 = distAcc / 16.0;

      tierPos[tier].push(
        x0 - nx, ay, z0 - nz, x0 + nx, ay, z0 + nz, x1 + nx, by, z1 + nz,
        x0 - nx, ay, z0 - nz, x1 + nx, by, z1 + nz, x1 - nx, by, z1 - nz
      );
      tierUvs[tier].push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
      tierUv2[tier].push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);

      // Thermoplastic lane lines + zebra crossings stopped cleanly behind junctions
      if (tier <= 2 && len > 4.0) {
        const j0 = nearJunction(x0, z0, 11.5);
        const j1 = nearJunction(x1, z1, 11.5);
        const trim0 = j0 ? Math.min(len * 0.35, 11.2) : 0;
        const trim1 = j1 ? Math.min(len * 0.35, 11.2) : 0;
        if (len - trim0 - trim1 > 2.5) {
          const mx0 = x0 + dirX * trim0, mz0 = z0 + dirZ * trim0;
          const mx1 = x1 - dirX * trim1, mz1 = z1 - dirZ * trim1;
          const my0 = y0 + (y1 - y0) * (trim0 / len) + lift + 0.024;
          const my1 = y1 - (y1 - y0) * (trim1 / len) + lift + 0.024;
          const mv0 = trim0 / 16.0, mv1 = (len - trim1) / 16.0;
          const mnx = -dirZ * (hw * 0.92), mnz = dirX * (hw * 0.92);
          markPos.push(
            mx0 - mnx, my0, mz0 - mnz, mx0 + mnx, my0, mz0 + mnz, mx1 + mnx, my1, mz1 + mnz,
            mx0 - mnx, my0, mz0 - mnz, mx1 + mnx, my1, mz1 + mnz, mx1 - mnx, my1, mz1 - mnz
          );
          markUvs.push(0, mv0, 1, mv0, 1, mv1, 0, mv0, 1, mv1, 0, mv1);

          // Place crosswalk zebra bars strictly at approach outside junction apron
          if ((j0 || j1) && Math.hypot(x0, z0) < 2400 && len > 16.0) {
            const atStart = Boolean(j0);
            const tCenter = atStart ? trim0 + 1.9 : len - trim1 - 1.9;
            const zx0 = x0 + dirX * (tCenter - 1.8), zz0 = z0 + dirZ * (tCenter - 1.8);
            const zx1 = x0 + dirX * (tCenter + 1.8), zz1 = z0 + dirZ * (tCenter + 1.8);
            const zy = y0 + (y1 - y0) * (tCenter / len) + lift + 0.028;
            const znx = -dirZ * (hw * 0.88), znz = dirX * (hw * 0.88);
            zebraPos.push(
              zx0 - znx, zy, zz0 - znz, zx0 + znx, zy, zz0 + znz, zx1 + znx, zy, zz1 + znz,
              zx0 - znx, zy, zz0 - znz, zx1 + znx, zy, zz1 + znz, zx1 - znx, zy, zz1 - znz
            );
            zebraUvs.push(0, atStart ? 1 : 0, 1, atStart ? 1 : 0, 1, atStart ? 0 : 1, 0, atStart ? 1 : 0, 1, atStart ? 0 : 1, 0, atStart ? 0 : 1);
          }
        }
      }

      // 3D Beveled Curbs, Sidewalk Pavers, Manholes, Storm Drains & Medians along Core Corridors
      if (!r.br && tier === 1 && Math.hypot(x0, z0) < 2400) {
        const wOffIn = hw;
        const wOffOut = hw + 2.6;
        const swY0 = y0 + lift + 0.08;
        const swY1 = y1 + lift + 0.08;
        for (const side of [-1, 1]) {
          const ix0 = x0 + (-dirZ * wOffIn) * side, iz0 = z0 + (dirX * wOffIn) * side;
          const ox0 = x0 + (-dirZ * wOffOut) * side, oz0 = z0 + (dirX * wOffOut) * side;
          const ix1 = x1 + (-dirZ * wOffIn) * side, iz1 = z1 + (dirX * wOffIn) * side;
          const ox1 = x1 + (-dirZ * wOffOut) * side, oz1 = z1 + (dirX * wOffOut) * side;
          sidewalkPos.push(
            ix0, swY0, iz0, ox0, swY0, oz0, ox1, swY1, oz1,
            ix0, swY0, iz0, ox1, swY1, oz1, ix1, swY1, iz1
          );
          sidewalkUvs.push(0, v0 * 2.5, 1, v0 * 2.5, 1, v1 * 2.5, 0, v0 * 2.5, 1, v1 * 2.5, 0, v1 * 2.5);
        }

        const yaw = Math.atan2(dirX, dirZ);
        const steps = Math.max(1, Math.floor(len / 3.0));
        for (let s = 0; s < steps && curbSamples.length < 4800; s++) {
          const frac = (s + 0.5) / steps;
          const px = x0 + dx * frac;
          const pz = z0 + dz * frac;
          if (nearJunction(px, pz, 11.2)) continue;
          const py = y0 + (y1 - y0) * frac + lift;
          for (const side of [-1, 1]) {
            curbSamples.push([px + (-dirZ * (hw + 0.12)) * side, py + 0.06, pz + (dirX * (hw + 0.12)) * side, yaw, s % 2]);
          }
          if (s % 14 === 3 && manholeSamples.length < 220) {
            manholeSamples.push([px + (-dirZ * (hw * 0.45)), py + 0.015, pz + (dirX * (hw * 0.45))]);
          }
          if (s % 10 === 1 && drainSamples.length < 320) {
            drainSamples.push([px + (-dirZ * (hw - 0.35)), py + 0.015, pz + (dirX * (hw - 0.35)), yaw]);
          }
          if (s % 2 === 0 && Math.hypot(px, pz) < 1800 && medianSamples.length < 650) {
            medianSamples.push([px, py + 0.18, pz, yaw, s % 4]);
          }
        }
      }
    }
  }

  for (let tier = 0; tier < 4; tier++) {
    if (!tierPos[tier].length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(tierPos[tier], 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(tierUvs[tier], 2));
    geo.setAttribute("uv2", new THREE.Float32BufferAttribute(tierUv2[tier], 2));
    geo.computeVertexNormals();
    const mat = createRoadAsphaltMaterial(roadTex, sharedUniforms, csm);
    mat.polygonOffsetFactor = tier === 0 ? -2 : 0;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
    roadMats.push(mat);
  }

  // 3. Filleted Intersection Aprons (same world-space asphalt shader -> seamless junctions!)
  const apronGeos = [];
  for (let j = 0; j < junctions.length; j++) {
    const junc = junctions[j];
    const rad = Math.min(16.5, Math.max(8.5, junc.halfW * 1.28));
    const disc = new THREE.CircleGeometry(rad, 18);
    disc.rotateX(-Math.PI / 2);
    // Planar world UV so noise, tire roughness, & puddles stay continuous across apron seams
    const pAttr = disc.attributes.position;
    const uvArr = disc.attributes.uv;
    for (let k = 0; k < pAttr.count; k++) {
      uvArr.setXY(k, 0.5 + pAttr.getX(k) * 0.03, (pAttr.getZ(k)) * 0.06);
    }
    disc.translate(junc.x, terrainSampler(junc.x, junc.z) + junc.lift + 0.015, junc.z);
    apronGeos.push(disc.index ? disc.toNonIndexed() : disc);
  }
  if (apronGeos.length) {
    const mergedAprons = mergeGeometries(apronGeos, false);
    if (mergedAprons) {
      mergedAprons.setAttribute("uv2", mergedAprons.getAttribute("uv"));
      const apronMat = createRoadAsphaltMaterial(roadTex, sharedUniforms, csm);
      apronMat.polygonOffsetFactor = -1;
      apronMat.polygonOffsetUnits = -2;
      const apronMesh = new THREE.Mesh(mergedAprons, apronMat);
      apronMesh.receiveShadow = true;
      scene.add(apronMesh);
      roadMats.push(apronMat);
    }
  }

  // 4. Weathered Thermoplastic Markings & Zebra Crosswalks (strictly offset above asphalt)
  if (markPos.length) {
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute("position", new THREE.Float32BufferAttribute(markPos, 3));
    mGeo.setAttribute("uv", new THREE.Float32BufferAttribute(markUvs, 2));
    mGeo.computeVertexNormals();
    const mMat = new THREE.MeshStandardMaterial({
      map: markTex,
      transparent: true,
      alphaTest: 0.15,
      depthWrite: false,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -4,
    });
    registerMaterialWithCSMAndShader(mMat, csm, "ktm_markings");
    const mMesh = new THREE.Mesh(mGeo, mMat);
    mMesh.receiveShadow = true;
    mMesh.renderOrder = 2;
    scene.add(mMesh);
  }

  if (zebraPos.length) {
    const zGeo = new THREE.BufferGeometry();
    zGeo.setAttribute("position", new THREE.Float32BufferAttribute(zebraPos, 3));
    zGeo.setAttribute("uv", new THREE.Float32BufferAttribute(zebraUvs, 2));
    zGeo.computeVertexNormals();
    const zMat = new THREE.MeshStandardMaterial({
      map: zebraTex,
      transparent: true,
      alphaTest: 0.12,
      depthWrite: false,
      roughness: 0.74,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -5,
    });
    registerMaterialWithCSMAndShader(zMat, csm, "ktm_zebra");
    const zMesh = new THREE.Mesh(zGeo, zMat);
    zMesh.receiveShadow = true;
    zMesh.renderOrder = 3;
    scene.add(zMesh);
  }

  // 5. Sidewalk Pavers, 3D Beveled Curbs, Manholes, Drains & Concrete Medians
  if (sidewalkPos.length) {
    const swGeo = new THREE.BufferGeometry();
    swGeo.setAttribute("position", new THREE.Float32BufferAttribute(sidewalkPos, 3));
    swGeo.setAttribute("uv", new THREE.Float32BufferAttribute(sidewalkUvs, 2));
    swGeo.computeVertexNormals();
    const swMat = new THREE.MeshStandardMaterial({
      map: walkTex.map,
      normalMap: walkTex.normalMap,
      roughnessMap: walkTex.roughnessMap || null,
      aoMap: walkTex.aoMap || null,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    registerMaterialWithCSMAndShader(swMat, csm, "ktm_sidewalk");
    const swMesh = new THREE.Mesh(swGeo, swMat);
    swMesh.receiveShadow = true;
    scene.add(swMesh);
  }

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  let curbInst = null;
  if (curbSamples.length) {
    const curbGeo = makeBeveledCurbGeometry();
    const curbMat = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.04 });
    registerMaterialWithCSMAndShader(curbMat, csm, "ktm_curb");
    curbInst = new THREE.InstancedMesh(curbGeo, curbMat, curbSamples.length);
    curbInst.castShadow = true;
    curbInst.receiveShadow = true;
    for (let i = 0; i < curbSamples.length; i++) {
      const [cx, cy, cz, yaw, alt] = curbSamples[i];
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      curbInst.setMatrixAt(i, dummy.matrix);
      col.setHex(alt === 0 ? 0xd2d5d9 : 0x26292e);
      curbInst.setColorAt(i, col);
    }
    curbInst.instanceMatrix.needsUpdate = true;
    if (curbInst.instanceColor) curbInst.instanceColor.needsUpdate = true;
    curbInst.computeBoundingSphere();
    scene.add(curbInst);
  }

  if (manholeSamples.length) {
    const mhMat = new THREE.MeshStandardMaterial({ color: 0x3b3d42, metalness: 0.78, roughness: 0.36 });
    const mhInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 12), mhMat, manholeSamples.length);
    for (let i = 0; i < manholeSamples.length; i++) {
      dummy.position.set(manholeSamples[i][0], manholeSamples[i][1], manholeSamples[i][2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mhInst.setMatrixAt(i, dummy.matrix);
    }
    mhInst.instanceMatrix.needsUpdate = true;
    mhInst.computeBoundingSphere();
    scene.add(mhInst);
  }

  if (drainSamples.length) {
    const drMat = new THREE.MeshStandardMaterial({ color: 0x2a2e33, metalness: 0.72, roughness: 0.44 });
    const drInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.03, 0.85), drMat, drainSamples.length);
    for (let i = 0; i < drainSamples.length; i++) {
      dummy.position.set(drainSamples[i][0], drainSamples[i][1], drainSamples[i][2]);
      dummy.rotation.set(0, drainSamples[i][3], 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      drInst.setMatrixAt(i, dummy.matrix);
    }
    drInst.instanceMatrix.needsUpdate = true;
    drInst.computeBoundingSphere();
    scene.add(drInst);
  }

  if (medianSamples.length) {
    const medMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.05 });
    registerMaterialWithCSMAndShader(medMat, csm, "ktm_median");
    const medInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.65, 0.36, 2.75), medMat, medianSamples.length);
    medInst.castShadow = true;
    medInst.receiveShadow = true;
    for (let i = 0; i < medianSamples.length; i++) {
      const [mx, my, mz, yaw, alt] = medianSamples[i];
      dummy.position.set(mx, my, mz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      medInst.setMatrixAt(i, dummy.matrix);
      col.setHex(alt === 0 ? 0xd9a938 : alt === 2 ? 0x24272c : 0x7d7a72);
      medInst.setColorAt(i, col);
    }
    medInst.instanceMatrix.needsUpdate = true;
    if (medInst.instanceColor) medInst.instanceColor.needsUpdate = true;
    medInst.computeBoundingSphere();
    scene.add(medInst);
  }

  // Poly Haven CC0 concrete road barriers at key corridor chowks
  if (assetLib?.models?.concrete_road_barrier) {
    const barrierSrc = assetLib.models.concrete_road_barrier;
    for (const [bx, bz, yaw] of [[-18, 0.8, 0], [18, -0.8, 0], [1245, 586, 0.6], [1315, 1323, 0.2], [-1527, -481, 0]]) {
      const bClone = barrierSrc.clone();
      bClone.position.set(bx, terrainSampler(bx, bz) + 0.52, bz);
      bClone.rotation.y = yaw;
      scene.add(bClone);
    }
  }

  return { roadMats, curbInst };
}
