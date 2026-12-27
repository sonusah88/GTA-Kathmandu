import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";
import {
  createTSLTinkuneGroundMaterial,
  createTSLTinkuneGrassMaterial,
} from "../shaders/tslKathmanduWeathering.js";
import {
  applyBotanicalFoliageMaterial,
  buildCleanKathmanduTreeGeometries,
  createCleanLeafClusterTexture,
  normalizeFoliageNormalsToCrown,
} from "../materials/FoliageShaderFix.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointInPoly(px, pz, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][2];
    const xj = pts[j][0], zj = pts[j][2];
    const intersect = ((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function minDistToEdges(px, pz, pts) {
  let minD2 = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][2];
    const bx = pts[i + 1][0], bz = pts[i + 1][2];
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
    const d2 = (px - (ax + dx * t)) ** 2 + (pz - (az + dz * t)) ** 2;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

function minDistToPolyline(px, pz, lines) {
  let minD2 = Infinity;
  for (const pts of lines) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
      const d2 = (px - (ax + dx * t)) ** 2 + (pz - (az + dz * t)) ** 2;
      if (d2 < minD2) minD2 = d2;
    }
  }
  return Math.sqrt(minD2);
}

/**
 * 5-blade curved crossed 3D grass clump (15 triangles per clump, upward-blended normals)
 * for single-draw-call InstancedMesh rendering of 16,000+ clumps.
 */
function buildCrossedGrassClumpGeo() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const blades = 5;
  for (let b = 0; b < blades; b++) {
    const ang = (b * Math.PI * 2) / blades + 0.28;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const rx = -sa, rz = ca;
    const h = 0.28 + (b % 3) * 0.085;
    const lean = 0.12 + (b % 2) * 0.055;
    const r0 = 0.065 + (b % 2) * 0.035;
    const bx = ca * r0, bz = sa * r0;
    const w0 = 0.056, w1 = 0.030;

    const p0x = bx - rx * w0, p0z = bz - rz * w0;
    const p1x = bx + rx * w0, p1z = bz + rz * w0;
    const m0x = bx + ca * lean * 0.42 - rx * w1, m0z = bz + sa * lean * 0.42 - rz * w1, my = h * 0.54;
    const m1x = bx + ca * lean * 0.42 + rx * w1, m1z = bz + sa * lean * 0.42 + rz * w1;
    const tx = bx + ca * lean, tz = bz + sa * lean;

    const pushTri = (ax, ay, az, au, av, bx_, by_, bz_, bu, bv, cx, cy, cz, cu, cv) => {
      positions.push(ax, ay, az, bx_, by_, bz_, cx, cy, cz);
      uvs.push(au, av, bu, bv, cu, cv);
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    };
    pushTri(p0x, 0, p0z, 0, 0, p1x, 0, p1z, 1, 0, m1x, my, m1z, 0.85, 0.55);
    pushTri(p0x, 0, p0z, 0, 0, m1x, my, m1z, 0.85, 0.55, m0x, my, m0z, 0.15, 0.55);
    pushTri(m0x, my, m0z, 0.15, 0.55, m1x, my, m1z, 0.85, 0.55, tx, h, tz, 0.5, 1.0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

function buildOrganicShrubGeo(w = 1.45, h = 1.05) {
  const parts = [];
  for (const [ox, oy, oz, sc] of [
    [0, 0, 0, 1.0],
    [w * 0.24, -0.05, w * 0.20, 0.72],
    [-w * 0.24, -0.05, -w * 0.18, 0.72],
  ]) {
    const g = new THREE.IcosahedronGeometry(w * 0.36 * sc, 0).toNonIndexed();
    g.scale(1.0, h / Math.max(0.4, w), 1.0);
    g.translate(ox, h * 0.42 + oy, oz);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  return normalizeFoliageNormalsToCrown(merged, new THREE.Vector3(0, h * 0.42, 0), 0.85);
}

/**
 * Photorealistic Tinkune Ground (OSM way 120031045, ~6.3-acre triangular park):
 * - 4-layer world-space multi-splat PBR shader (Dubo grass, seasonal grass, compacted ochre paths, pebble trim)
 * - Sculpted perimeter earth berms (0.9–1.4 m) + 14,000 GPU-instanced wind-swaying 3D grass clumps (1 draw call)
 * - Weathered KMC perimeter brick/concrete dwarf wall + green tubular steel fence + entry gate pillars
 * - Paved 2.2 m interlocking walkway loop, benches, solar lamps, central circular flag plaza & 32 Kathmandu shade trees
 */
export function buildRealTinkuneGround(scene, worldData, terrainSampler, surfaceSys, sharedUniforms, csm = null, maxAniso = 8, assetLib = null) {
  const tinkune = (worldData.parks || []).find(
    (p) => !p.aero && p.pts && p.pts.length >= 6 && p.pts.some((pt) => Math.hypot(pt[0] - 1263, pt[2] - 569) < 160)
  );
  if (!tinkune) return null;

  const grp = new THREE.Group();
  grp.name = "Tinkune_Real_Ground";
  scene.add(grp);

  const pts = tinkune.pts;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let cenX = 0, cenZ = 0;
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (pt[0] < minX) minX = pt[0];
    if (pt[0] > maxX) maxX = pt[0];
    if (pt[2] < minZ) minZ = pt[2];
    if (pt[2] > maxZ) maxZ = pt[2];
    if (i < pts.length - 1) {
      cenX += pt[0];
      cenZ += pt[2];
    }
  }
  cenX /= Math.max(1, pts.length - 1);
  cenZ /= Math.max(1, pts.length - 1);
  const bounds = { minX, maxX, minZ, maxZ, spanX: Math.max(10, maxX - minX), spanZ: Math.max(10, maxZ - minZ) };

  // Pedestrian desire-path polylines crisscrossing Tinkune toward gates & central plaza
  const desirePaths = [
    [[1185, 535], [1222, 560], [cenX, cenZ], [1282, 562], [1335, 516]],
    [[1202, 495], [1234, 538], [cenX, cenZ], [1268, 635], [1292, 695]],
    [[1158, 590], [1214, 588], [cenX, cenZ]],
  ];

  const gateSpots = [pts[2], pts[16], pts[33]].filter(Boolean);
  const nearGate = (x, z, r = 9.0) => gateSpots.some((g) => Math.hypot(x - g[0], z - g[2]) < r);

  // Smooth elevation field including contoured 0.9–1.4 m perimeter earth berms
  const sampleTinkuneHeight = (wx, wz) => {
    const baseY = terrainSampler(wx, wz) + 0.19;
    const dEdge = minDistToEdges(wx, wz, pts);
    const dCen = Math.hypot(wx - cenX, wz - cenZ);
    // Berm peaks smoothly between 8 m and 16 m inside the boundary, flattened at entry gates & central plaza
    const innerRamp = THREE.MathUtils.smoothstep(dEdge, 4.8, 10.5) * (1.0 - THREE.MathUtils.smoothstep(dEdge, 14.5, 25.0));
    const gateFlatten = nearGate(wx, wz, 11.0) ? 0.15 : 1.0;
    const plazaFlatten = THREE.MathUtils.smoothstep(dCen, 13.0, 22.0);
    const hillWave = 0.85 + 0.25 * Math.sin(wx * 0.045 + wz * 0.032);
    return baseY + innerRamp * 1.18 * hillWave * gateFlatten * plazaFlatten;
  };

  // 1. Subdivided 2.5 m 4-Layer Multi-Splat PBR Ground Mesh
  const step = 2.5;
  const cols = Math.ceil(bounds.spanX / step) + 1;
  const rows = Math.ceil(bounds.spanZ / step) + 1;
  const gPos = [];
  const gUv = [];
  const gPathMask = [];
  const gEdgeMask = [];
  const gBermMask = [];
  const vGrid = new Int32Array(cols * rows).fill(-1);
  let vIdx = 0;

  for (let r = 0; r < rows; r++) {
    const wz = bounds.minZ + r * step;
    for (let c = 0; c < cols; c++) {
      const wx = bounds.minX + c * step;
      const dEdge = minDistToEdges(wx, wz, pts);
      const inside = pointInPoly(wx, wz, pts);
      if (inside || dEdge <= 2.6) {
        const wy = sampleTinkuneHeight(wx, wz);
        const dPath = minDistToPolyline(wx, wz, desirePaths);
        const dCen = Math.hypot(wx - cenX, wz - cenZ);
        const pathW = Math.max(
          1.0 - THREE.MathUtils.smoothstep(dPath, 1.1, 3.6),
          1.0 - THREE.MathUtils.smoothstep(dCen, 10.0, 16.5)
        );
        const edgeW = 1.0 - THREE.MathUtils.smoothstep(Math.abs(dEdge - 3.6), 0.6, 2.4);
        const bermW = THREE.MathUtils.smoothstep(dEdge, 5.2, 10.5) * (1.0 - THREE.MathUtils.smoothstep(dEdge, 14.5, 24.0));

        gPos.push(wx, wy, wz);
        gUv.push((wx - bounds.minX) / bounds.spanX, 1.0 - (wz - bounds.minZ) / bounds.spanZ);
        gPathMask.push(pathW);
        gEdgeMask.push(edgeW);
        gBermMask.push(bermW);
        vGrid[r * cols + c] = vIdx++;
      }
    }
  }
  const gIdx = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = vGrid[r * cols + c];
      const b = vGrid[r * cols + c + 1];
      const d = vGrid[(r + 1) * cols + c];
      const e = vGrid[(r + 1) * cols + c + 1];
      if (a >= 0 && b >= 0 && e >= 0 && d >= 0) {
        gIdx.push(a, d, e, a, e, b);
      }
    }
  }

  const colliderGeos = [];
  if (gIdx.length) {
    const groundGeo = new THREE.BufferGeometry();
    groundGeo.setAttribute("position", new THREE.Float32BufferAttribute(gPos, 3));
    groundGeo.setAttribute("uv", new THREE.Float32BufferAttribute(gUv, 2));
    groundGeo.setAttribute("aPathMask", new THREE.Float32BufferAttribute(gPathMask, 1));
    groundGeo.setAttribute("aEdgeMask", new THREE.Float32BufferAttribute(gEdgeMask, 1));
    groundGeo.setAttribute("aBermMask", new THREE.Float32BufferAttribute(gBermMask, 1));
    groundGeo.setIndex(gIdx);
    groundGeo.computeVertexNormals();

    const groundMat = createTSLTinkuneGroundMaterial({
      grassTex: assetLib?.pbr?.aerial_grass_rock,
      mudTex: assetLib?.pbr?.brown_mud_leaves_01,
      gravelTex: assetLib?.pbr?.gravel_road,
      sharedUniforms,
    });
    const gMesh = new THREE.Mesh(groundGeo, groundMat);
    gMesh.receiveShadow = true;
    grp.add(gMesh);
    colliderGeos.push(groundGeo);
  }

  // 2. Weathered KMC Dwarf Wall (0.55 m) + Green Steel Fence (1.15 m) + Gate Pillars + Perimeter Walkway Loop
  const wallGeos = [], fenceGeos = [], pillarGeos = [], walkwayGeos = [];
  const fenceColliders = [];
  const brickPbr = assetLib?.pbr?.brick_wall_001 || assetLib?.pbr?.brick_4;
  const concPbr = assetLib?.pbr?.concrete_wall_008;
  const pavePbr = assetLib?.pbr?.brick_pavement || assetLib?.pbr?.concrete_floor_worn_001;

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xc2b8aa,
    map: brickPbr?.map || null,
    normalMap: brickPbr?.normalMap || null,
    roughness: 0.88,
    envMapIntensity: 0.72,
  });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x1e4d3a, metalness: 0.58, roughness: 0.36, envMapIntensity: 0.65 });
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0xd0cbc2,
    map: concPbr?.map || null,
    normalMap: concPbr?.normalMap || null,
    roughness: 0.84,
    envMapIntensity: 0.72,
  });
  const walkwayMat = new THREE.MeshStandardMaterial({
    color: 0xd8cec2,
    map: pavePbr?.map || null,
    normalMap: pavePbr?.normalMap || null,
    roughness: 0.86,
    envMapIntensity: 0.70,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const m of [wallMat, fenceMat, pillarMat, walkwayMat]) {
    registerMaterialWithCSMAndShader(m, csm, "ktm_tinkune_arch");
  }

  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();
  const pushBox = (arr, w, h, d, x, y, z, yaw, uvScale = 1) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    if (uvScale !== 1 && g.attributes.uv) {
      const uvAttr = g.attributes.uv;
      for (let k = 0; k < uvAttr.count; k++) {
        uvAttr.setXY(k, uvAttr.getX(k) * uvScale, uvAttr.getY(k) * uvScale);
      }
    }
    tmpE.set(0, yaw, 0); tmpQ.setFromEuler(tmpE); tmpP.set(x, y, z); tmpS.set(1, 1, 1);
    tmpM.compose(tmpP, tmpQ, tmpS);
    g.applyMatrix4(tmpM);
    arr.push(g);
  };

  const benchMatrices = [];
  const lampMatrices = [];
  const plazaFlagPoles = [];
  const walkwayAnchors = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const rawAx = pts[i][0], rawAz = pts[i][2];
    const rawBx = pts[i + 1][0], rawBz = pts[i + 1][2];
    const segTotalLen = Math.hypot(rawBx - rawAx, rawBz - rawAz);
    if (segTotalLen < 1.2) continue;

    const isGateGap = i === 2 || i === 16 || i === 33;
    const nSub = Math.max(1, Math.ceil(segTotalLen / 8.0));
    for (let s = 0; s < nSub; s++) {
      const f0 = s / nSub, f1 = (s + 1) / nSub;
      let ax = rawAx + (rawBx - rawAx) * f0, az = rawAz + (rawBz - rawAz) * f0;
      let bx = rawAx + (rawBx - rawAx) * f1, bz = rawAz + (rawBz - rawAz) * f1;
      const pull = (px, pz, distM) => {
        const vx = cenX - px, vz = cenZ - pz;
        const vl = Math.hypot(vx, vz) || 1;
        return [px + (vx / vl) * distM, pz + (vz / vl) * distM];
      };
      const [wax, waz] = pull(ax, az, 2.2);
      const [wbx, wbz] = pull(bx, bz, 2.2);
      const dx = wbx - wax, dz = wbz - waz;
      const len = Math.hypot(dx, dz);
      if (len < 0.8) continue;
      const mx = 0.5 * (wax + wbx), mz = 0.5 * (waz + wbz);
      if (
        surfaceSys?.isPointInAsphaltOrJunction(mx, mz, -1, 1.4, 3) ||
        surfaceSys?.isPointInAsphaltOrJunction(wax, waz, -1, 1.0, 3) ||
        surfaceSys?.isPointInAsphaltOrJunction(wbx, wbz, -1, 1.0, 3)
      ) continue;

      const yaw = Math.atan2(dx, dz);
      const my = sampleTinkuneHeight(mx, mz);

      // Paved 2.2 m perimeter interlocking walkway loop just inside fence
      const [wkax, wkaz] = pull(ax, az, 4.1);
      const [wkbx, wkbz] = pull(bx, bz, 4.1);
      const wkmx = 0.5 * (wkax + wkbx), wkmz = 0.5 * (wkaz + wkbz);
      const wkLen = Math.hypot(wkbx - wkax, wkbz - wkaz);
      if (wkLen > 0.8 && pointInPoly(wkmx, wkmz, pts)) {
        const wky = sampleTinkuneHeight(wkmx, wkmz);
        pushBox(walkwayGeos, 2.2, 0.10, wkLen + 0.35, wkmx, wky + 0.03, wkmz, yaw, Math.max(1, wkLen * 0.4));
        if (s === 0 && i % 3 === 0 && benchMatrices.length < 18) {
          const [bPx, bPz] = pull(ax, az, 5.6);
          const toCenterYaw = Math.atan2(cenX - bPx, cenZ - bPz);
          benchMatrices.push(
            new THREE.Matrix4().compose(
              new THREE.Vector3(bPx, sampleTinkuneHeight(bPx, bPz), bPz),
              new THREE.Quaternion().setFromEuler(new THREE.Euler(0, toCenterYaw, 0)),
              new THREE.Vector3(1, 1, 1)
            )
          );
        }
        if (s === 0 && i % 4 === 1 && lampMatrices.length < 16) {
          const [lPx, lPz] = pull(ax, az, 3.0);
          lampMatrices.push(
            new THREE.Matrix4().compose(
              new THREE.Vector3(lPx, sampleTinkuneHeight(lPx, lPz), lPz),
              new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
              new THREE.Vector3(1, 1, 1)
            )
          );
        }
        walkwayAnchors.push([wkmx, wkmz]);
      }

      if (isGateGap) {
        if (s === 0) {
          pushBox(pillarGeos, 0.52, 1.85, 0.52, wax, my + 0.92, waz, yaw);
          pushBox(pillarGeos, 0.52, 1.85, 0.52, wbx, my + 0.92, wbz, yaw);
        }
        continue;
      }

      // 0.55 m weathered masonry dwarf wall + 1.15 m green steel top & mid rails + vertical tubular bars
      pushBox(wallGeos, 0.34, 0.55, len + 0.08, mx, my + 0.275, mz, yaw, Math.max(1, len * 0.4));
      pushBox(fenceGeos, 0.06, 0.05, len + 0.06, mx, my + 1.66, mz, yaw);
      pushBox(fenceGeos, 0.05, 0.04, len + 0.06, mx, my + 1.08, mz, yaw);
      const posts = Math.max(1, Math.round(len / 1.8));
      for (let p = 0; p < posts; p++) {
        const f = (p + 0.5) / posts;
        const px = wax + dx * f, pz = waz + dz * f;
        pushBox(fenceGeos, 0.045, 1.12, 0.045, px, sampleTinkuneHeight(px, pz) + 1.10, pz, yaw);
      }
      if (s === 0 && i % 2 === 0) {
        pushBox(pillarGeos, 0.44, 1.78, 0.44, wax, sampleTinkuneHeight(wax, waz) + 0.89, waz, yaw);
      }
      fenceColliders.push({ x: mx, z: mz, w: 0.46, d: len + 0.08, rot: yaw, kind: "park_fence" });
    }
  }

  // 3. Central Circular Landscaped Garden Plaza + Stone-Plinth Nepal Flag Mast
  const plazaY = sampleTinkuneHeight(cenX, cenZ);
  const plazaDisk = new THREE.CylinderGeometry(11.5, 12.2, 0.28, 28).toNonIndexed();
  plazaDisk.translate(cenX, plazaY + 0.08, cenZ);
  walkwayGeos.push(plazaDisk);

  const plinthCyl = new THREE.CylinderGeometry(2.6, 3.1, 0.85, 18).toNonIndexed();
  plinthCyl.translate(cenX, plazaY + 0.56, cenZ);
  pillarGeos.push(plinthCyl);

  const mastCyl = new THREE.CylinderGeometry(0.11, 0.17, 14.5, 10).toNonIndexed();
  mastCyl.translate(cenX, plazaY + 7.9, cenZ);
  pillarGeos.push(mastCyl);

  const texLoader = new THREE.TextureLoader();
  const nepalFlagTex = texLoader.load("./assets/nepal_flag.png");
  nepalFlagTex.colorSpace = THREE.SRGBColorSpace;
  // Exact Schedule 1 Nepal Flag concave double-pennant silhouette (eliminates square blue frame!)
  const flagW = 2.95, flagH = 3.60;
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(0, flagH);
  flagShape.lineTo(flagW, flagH * 0.56);
  flagShape.lineTo(flagW * 0.34, flagH * 0.56);
  flagShape.lineTo(flagW * 0.98, 0);
  flagShape.closePath();
  const flagGeo = new THREE.ShapeGeometry(flagShape, 1);
  const fPos = flagGeo.attributes.position;
  const fUv = new Float32Array(fPos.count * 2);
  for (let i = 0; i < fPos.count; i++) {
    fUv[i * 2] = fPos.getX(i) / flagW;
    fUv[i * 2 + 1] = fPos.getY(i) / flagH;
  }
  flagGeo.setAttribute("uv", new THREE.BufferAttribute(fUv, 2));
  const flagMat = new THREE.MeshStandardMaterial({
    map: nepalFlagTex,
    side: THREE.DoubleSide,
    roughness: 0.55,
    envMapIntensity: 0.72,
  });
  registerMaterialWithCSMAndShader(flagMat, csm, "ktm_tinkune_flag");
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(cenX + 0.06, plazaY + 11.4, cenZ);
  grp.add(flagMesh);
  plazaFlagPoles.push(flagMesh);

  const mergeAdd = (arr, mat, castShadow = true, recordCollider = false) => {
    if (!arr.length) return;
    const mg = mergeGeometries(arr, false);
    if (mg) {
      const m = new THREE.Mesh(mg, mat);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      grp.add(m);
      if (recordCollider) colliderGeos.push(mg);
    }
    for (const g of arr) g.dispose();
  };
  mergeAdd(wallGeos, wallMat, false, false);
  mergeAdd(fenceGeos, fenceMat, false, false);
  mergeAdd(pillarGeos, pillarMat, false, false);
  mergeAdd(walkwayGeos, walkwayMat, false, true);

  // Instanced Park Benches (wood + cast-iron frame merged into 1 geo = 1 draw call)
  if (benchMatrices.length) {
    const seatG = new THREE.BoxGeometry(1.75, 0.08, 0.52).toNonIndexed(); seatG.translate(0, 0.45, 0);
    const backG = new THREE.BoxGeometry(1.75, 0.42, 0.07).toNonIndexed(); backG.rotateX(-0.18); backG.translate(0, 0.72, -0.24);
    const legL = new THREE.BoxGeometry(0.08, 0.45, 0.48).toNonIndexed(); legL.translate(-0.74, 0.225, 0);
    const legR = new THREE.BoxGeometry(0.08, 0.45, 0.48).toNonIndexed(); legR.translate(0.74, 0.225, 0);
    const benchGeo = mergeGeometries([seatG, backG, legL, legR], false);
    [seatG, backG, legL, legR].forEach((g) => g.dispose());
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.78, metalness: 0.15, envMapIntensity: 0.65 });
    registerMaterialWithCSMAndShader(benchMat, csm, "ktm_tinkune_bench");
    const bInst = new THREE.InstancedMesh(benchGeo, benchMat, benchMatrices.length);
    bInst.castShadow = false; bInst.receiveShadow = true;
    benchMatrices.forEach((m, idx) => bInst.setMatrixAt(idx, m));
    bInst.instanceMatrix.needsUpdate = true;
    bInst.computeBoundingSphere();
    grp.add(bInst);
  }

  // Instanced Solar Park Lamps (1 draw call)
  if (lampMatrices.length) {
    const poleG = new THREE.CylinderGeometry(0.055, 0.085, 3.6, 6).toNonIndexed(); poleG.translate(0, 1.8, 0);
    const headG = new THREE.BoxGeometry(0.45, 0.10, 0.26).toNonIndexed(); headG.translate(0, 3.65, 0);
    const lampGeo = mergeGeometries([poleG, headG], false);
    [poleG, headG].forEach((g) => g.dispose());
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x2f3b47, metalness: 0.72, roughness: 0.34, envMapIntensity: 0.68 });
    registerMaterialWithCSMAndShader(lampMat, csm, "ktm_tinkune_lamp");
    const lInst = new THREE.InstancedMesh(lampGeo, lampMat, lampMatrices.length);
    lInst.castShadow = false; lInst.receiveShadow = true;
    lampMatrices.forEach((m, idx) => lInst.setMatrixAt(idx, m));
    lInst.instanceMatrix.needsUpdate = true;
    lInst.computeBoundingSphere();
    grp.add(lInst);
  }

  // 4. SE Across-Street Blue-Roofed Jasta Tin Sheds Compound (merged cleanly in 2 draws)
  const shedRoofGeos = [], shedBodyGeos = [];
  const shedRoofMat = new THREE.MeshStandardMaterial({ color: 0x526b84, roughness: 0.48, metalness: 0.45 });
  const shedBodyMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85, envMapIntensity: 0.72 });
  registerMaterialWithCSMAndShader(shedRoofMat, csm, "tinkune_se_shed");
  registerMaterialWithCSMAndShader(shedBodyMat, csm, "tinkune_se_shed_body");
  const seSpecs = [
    [1362, 608, 22, 7.5, -0.32], [1372, 622, 24, 7.5, -0.32], [1382, 636, 22, 7.5, -0.32],
    [1352, 650, 18, 6.8, -0.32], [1365, 668, 22, 7.5, -0.32], [1378, 684, 20, 7.2, -0.32],
  ];
  for (const [sx, sz, sw, sd, syaw] of seSpecs) {
    if (surfaceSys?.isPointInAsphaltOrJunction?.(sx, sz, -1, 1.5)) continue;
    const sy = terrainSampler(sx, sz);
    pushBox(shedBodyGeos, sw, 3.2, sd, sx, sy + 1.6, sz, syaw);
    pushBox(shedRoofGeos, sw + 0.8, 0.35, sd + 0.8, sx, sy + 3.35, sz, syaw);
  }
  mergeAdd(shedBodyGeos, shedBodyMat, true, false);
  mergeAdd(shedRoofGeos, shedRoofMat, true, false);

  // 5. 14,000 GPU-Instanced Wind-Swaying 3D Grass Clumps (1 Draw Call!) + Flower Beds + 32 Sunlit Shade Trees
  const rnd = mulberry32(88991);
  const grassClumpMats = [], grassClumpCols = [];
  const bushMats = [], bushCols = [];
  const treeMats = [], treeCols = [];

  const toM = (x, y, z, yaw, sx = 1, sy = 1, sz = 1) => {
    tmpE.set(0, yaw, 0); tmpQ.setFromEuler(tmpE); tmpP.set(x, y, z); tmpS.set(sx, sy, sz);
    return new THREE.Matrix4().compose(tmpP, tmpQ, tmpS);
  };

  // Perimeter flower/hedge shrubs + central plaza marigold/bougainvillea ring
  for (let k = 0; k < 22; k++) {
    const ang = (k * Math.PI * 2) / 22;
    const r = 10.6;
    const fx = cenX + Math.cos(ang) * r;
    const fz = cenZ + Math.sin(ang) * r;
    const fy = sampleTinkuneHeight(fx, fz);
    bushMats.push(toM(fx, fy, fz, ang, 0.88, 0.80, 0.88));
    bushCols.push(k % 2 === 0 ? 0xf59e0b : 0xdb2777);
  }

  for (let attempt = 0; attempt < 72000 && grassClumpMats.length < 16000; attempt++) {
    const wx = bounds.minX + rnd() * bounds.spanX;
    const wz = bounds.minZ + rnd() * bounds.spanZ;
    if (!pointInPoly(wx, wz, pts)) continue;
    const dEdge = minDistToEdges(wx, wz, pts);
    if (dEdge < 2.4) continue;

    const wy = sampleTinkuneHeight(wx, wz);
    const dPath = minDistToPolyline(wx, wz, desirePaths);
    const dCen = Math.hypot(wx - cenX, wz - cenZ);
    const onWalkway = dEdge >= 2.8 && dEdge <= 5.4;

    if (!onWalkway && dCen > 12.6 && dPath > 1.55) {
      // Bias extra density on the lush perimeter berms & sunlit grass slopes
      const onBerm = dEdge >= 5.5 && dEdge <= 16.0;
      if (onBerm || rnd() < 0.85) {
        const hSc = 1.05 + rnd() * 0.85;
        const wSc = 1.15 + rnd() * 0.65;
        grassClumpMats.push(toM(wx, wy - 0.02, wz, rnd() * 6.28, wSc, hSc, wSc));
        grassClumpCols.push(
          rnd() < 0.45 ? 0x99b864 : rnd() < 0.78 ? 0x84a652 : 0xb2b068
        );
      }
    }

    if (dEdge >= 4.2 && dEdge <= 11.2 && bushMats.length < 280 && rnd() < 0.025 && !nearGate(wx, wz, 10.0)) {
      const sc = 0.85 + rnd() * 0.55;
      bushMats.push(toM(wx, wy, wz, rnd() * 6.28, sc, sc * 0.86, sc));
      bushCols.push(rnd() < 0.22 ? 0xd9468f : rnd() < 0.62 ? 0x4b7d34 : 0x5c8f3e);
    }

    if (dEdge >= 5.2 && dEdge <= 16.5 && treeMats.length < 32 && rnd() < 0.014 && !nearGate(wx, wz, 11.0)) {
      let tooNear = false;
      for (let ti = 0; ti < treeMats.length; ti++) {
        const tx = treeMats[ti].elements[12], tz = treeMats[ti].elements[14];
        if (Math.hypot(tx - wx, tz - wz) < 12.5) { tooNear = true; break; }
      }
      if (!tooNear) {
        const sc = 0.82 + rnd() * 0.42;
        treeMats.push(toM(wx, wy, wz, rnd() * 6.28, sc, sc, sc));
        treeCols.push(rnd() < 0.26 ? 0xb49ae6 : rnd() < 0.65 ? 0x679d4b : 0x7cb058);
      }
    }
  }

  const emitInst = (geo, mat, mats, cols, castShadow = false) => {
    if (!mats.length) { geo.dispose(); return null; }
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    const c = new THREE.Color();
    for (let i = 0; i < mats.length; i++) {
      inst.setMatrixAt(i, mats[i]);
      if (cols && cols[i] !== undefined) {
        c.setHex(cols[i]);
        inst.setColorAt(i, c);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    grp.add(inst);
    return inst;
  };

  // 1 Draw Call for 14,000 3D Grass Clumps!
  const grassMat = createTSLTinkuneGrassMaterial({ sharedUniforms });
  emitInst(buildCrossedGrassClumpGeo(), grassMat, grassClumpMats, grassClumpCols, false);

  // Lush Sunlit Perimeter & Plaza Shrubs (Spherical normals + olive ambient lift -> ZERO black blobs!)
  const bushMat = applyBotanicalFoliageMaterial({
    map: createCleanLeafClusterTexture("bougainvillea", maxAniso),
    sharedUniforms,
    translucencyHex: 0x8cc846,
    ambientFloorHex: 0x45662f,
    windSway: 0.08,
    windFreq: 2.0,
    sphereCenterY: 0.48,
  });
  emitInst(buildOrganicShrubGeo(1.55, 1.10), bushMat, bushMats, bushCols, false);

  // 32 Multi-Branch Kathmandu Shade & Jacaranda Trees (ZERO speckled leaf dots!)
  if (treeMats.length) {
    const { trunkGeo, crownGeo } = buildCleanKathmanduTreeGeometries(0.24, 7.6, 2.95);
    const tTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.90, envMapIntensity: 0.65 });
    registerMaterialWithCSMAndShader(tTrunkMat, csm, "tinkune_tree_trunk");
    emitInst(trunkGeo, tTrunkMat, treeMats, null, true);

    const tCrownMat = applyBotanicalFoliageMaterial({
      map: createCleanLeafClusterTexture("shade", maxAniso),
      sharedUniforms,
      translucencyHex: 0x94c450,
      ambientFloorHex: 0x466b32,
      windSway: 0.16,
      windFreq: 1.45,
      windBaseY: 3.4,
      sphereCenterY: 5.3,
    });
    emitInst(crownGeo, tCrownMat, treeMats, treeCols, true);
  }

  return {
    grp,
    fenceColliders,
    colliderGeos,
    stats: {
      grassClumps: grassClumpMats.length,
      bushes: bushMats.length,
      trees: treeMats.length,
      benches: benchMatrices.length,
      lamps: lampMatrices.length,
      fenceColliders: fenceColliders.length,
    },
  };
}
