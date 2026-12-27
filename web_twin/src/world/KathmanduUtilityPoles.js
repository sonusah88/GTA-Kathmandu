import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";

/**
 * Builds Authentic Weathered Kathmandu NEA Utility Poles + Horizontal T-Crossarms,
 * Ceramic Pin Insulators, Fiber Coil Loops, Meter Boxes & Sagging Black Overhead Catenary Cables
 * batched cleanly into InstancedMesh + 512m spatial wire meshes (<= 10 draw calls total).
 */
export function buildKathmanduUtilityPoles(scene, surfaceSys, csm = null, assetLib = null, serviceDropAnchors = []) {
  const grp = new THREE.Group();
  grp.name = "Kathmandu_NEA_Utility_Network";
  scene.add(grp);

  const concPbr = assetLib?.pbr?.concrete_wall_008;
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x8f9499,
    map: concPbr?.map || null,
    normalMap: concPbr?.normalMap || null,
    roughness: 0.88,
    metalness: 0.06,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x6c747e, metalness: 0.72, roughness: 0.40 });
  const insulatorMat = new THREE.MeshStandardMaterial({ color: 0xe6e8eb, roughness: 0.25, metalness: 0.05 });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.72, metalness: 0.18 });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x707880, roughness: 0.55, metalness: 0.35 });
  for (const m of [poleMat, steelMat, insulatorMat, wireMat, boxMat]) {
    registerMaterialWithCSMAndShader(m, csm, "ktm_nea_utility");
  }

  const poles = [];
  const poleColliderPts = [];
  const roadList = surfaceSys?.roadField?.roads || [];
  const prioritizedRoads = [...roadList]
    .filter((r) => !r.br && r.tier <= 2 && r.pts?.length >= 2)
    .sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      const ma = a.pts[Math.floor(a.pts.length * 0.5)];
      const mb = b.pts[Math.floor(b.pts.length * 0.5)];
      const da = Math.min(Math.hypot(ma.x, ma.z), Math.hypot(ma.x - 1315, ma.z - 1100));
      const db = Math.min(Math.hypot(mb.x, mb.z), Math.hypot(mb.x - 1315, mb.z - 1100));
      return da - db;
    });
  const GRID = 1600;
  const wireBuckets = new Map();
  const pushWireGeo = (x, z, geo) => {
    const key = `${Math.floor(x / GRID)},${Math.floor(z / GRID)}`;
    if (!wireBuckets.has(key)) wireBuckets.set(key, []);
    wireBuckets.get(key).push(geo);
  };

  const addCatenaryTube = (p0, p1, sagM, radiusM, segs = 6) => {
    const mid = p0.clone().lerp(p1, 0.5);
    mid.y -= sagM;
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    const geo = new THREE.TubeGeometry(curve, segs, radiusM, 4, false).toNonIndexed();
    pushWireGeo(mid.x, mid.z, geo);
  };

  for (let ri = 0; ri < prioritizedRoads.length && poles.length < 620; ri++) {
    const r = prioritizedRoads[ri];
    const hw = (r.width || 11.5) * 0.5;
    const fW = r.tier === 1 ? 2.4 : 2.1;
    const latOff = hw + fW; // Anchored neatly along outer footpath edge / grass verge

    let prevPole = null;
    for (let j = 0; j < r.pts.length - 1 && poles.length < 620; j++) {
      const a = r.pts[j], b = r.pts[j + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nSub = Math.max(1, Math.floor(len / 28.0));
      const rx = -dz / len, rz = dx / len;
      const yaw = Math.atan2(dx, dz);

      for (let sub = 0; sub < nSub && poles.length < 620; sub++) {
        const f = sub / nSub;
        const sx = a.x + dx * f, sz = a.z + dz * f;
        // Prefer outer sidewalk side (avoid central median by verifying opposite probe isn't sibling asphalt)
        let chosenSide = 1;
        const testPos = !surfaceSys.isPointInAsphaltOrJunction(sx + rx * latOff, sz + rz * latOff, -1, 0.9, 2);
        const testNeg = !surfaceSys.isPointInAsphaltOrJunction(sx - rx * latOff, sz - rz * latOff, -1, 0.9, 2);
        const posOuter = testPos && !surfaceSys.isPointInAsphaltOrJunction(sx + rx * (latOff + 2.5), sz + rz * (latOff + 2.5), -1, 0.6, 1);
        const negOuter = testNeg && !surfaceSys.isPointInAsphaltOrJunction(sx - rx * (latOff + 2.5), sz - rz * (latOff + 2.5), -1, 0.6, 1);
        if (posOuter) chosenSide = 1;
        else if (negOuter) chosenSide = -1;
        else if (testPos) chosenSide = 1;
        else if (testNeg) chosenSide = -1;
        else { prevPole = null; continue; }

        const px = sx + rx * latOff * chosenSide;
        const pz = sz + rz * latOff * chosenSide;

        if (Math.hypot(px, pz) > 2350) { prevPole = null; continue; }
        if (surfaceSys.isPointInAsphaltOrJunction(px, pz, -1, 0.85, 2) || surfaceSys.nearJunction(px, pz, 11.0)) {
          prevPole = null;
          continue;
        }
        if (prevPole && Math.hypot(px - prevPole.x, pz - prevPole.z) < 25.0) continue;

        const py = surfaceSys.sampleSurface(px, pz).y;
        const poleH = 9.8;
        const poleObj = {
          x: px,
          y: py,
          z: pz,
          yaw,
          h: poleH,
          rx: rx * chosenSide,
          rz: rz * chosenSide,
          hasCoil: poles.length % 2 === 0,
          hasBox: poles.length % 3 === 0,
        };
        poles.push(poleObj);
        poleColliderPts.push({ x: px, z: pz, r: 0.22, kind: "pole" });

        // Generate 3 HV catenaries across top T-crossarm + 2 bundled black telecom cables + occasional service drop
        if (prevPole && Math.hypot(px - prevPole.x, pz - prevPole.z) < 48.0) {
          for (const armOff of [-0.66, 0.0, 0.66]) {
            const s0 = new THREE.Vector3(prevPole.x + prevPole.rx * armOff, prevPole.y + poleH - 0.16, prevPole.z + prevPole.rz * armOff);
            const s1 = new THREE.Vector3(px + poleObj.rx * armOff, py + poleH - 0.16, pz + poleObj.rz * armOff);
            addCatenaryTube(s0, s1, 0.62, 0.016, 5);
          }
          for (const telH of [poleH - 1.35, poleH - 1.65]) {
            const t0 = new THREE.Vector3(prevPole.x + prevPole.rx * 0.15, prevPole.y + telH, prevPole.z + prevPole.rz * 0.15);
            const t1 = new THREE.Vector3(px + poleObj.rx * 0.15, py + telH, pz + poleObj.rz * 0.15);
            addCatenaryTube(t0, t1, 0.85, 0.025, 5);
          }
          // Connect sagging overhead service drop wires directly to nearby 2nd-floor building brackets
          let snappedDrop = false;
          for (let ai = 0; ai < serviceDropAnchors.length; ai++) {
            const aPt = serviceDropAnchors[ai];
            const d = Math.hypot(aPt.x - px, aPt.z - pz);
            if (d < 22.0) {
              const dropStart = new THREE.Vector3(px, py + poleH - 1.5, pz);
              addCatenaryTube(dropStart, new THREE.Vector3(aPt.x, aPt.y, aPt.z), 0.45, 0.017, 4);
              snappedDrop = true;
              break;
            }
          }
          if (!snappedDrop && poles.length % 2 === 1) {
            const dropEnd = new THREE.Vector3(px + poleObj.rx * 5.2, py + 5.8, pz + poleObj.rz * 5.2);
            const dropStart = new THREE.Vector3(px, py + poleH - 1.5, pz);
            addCatenaryTube(dropStart, dropEnd, 0.42, 0.016, 4);
          }
        }
        prevPole = poleObj;
      }
    }
  }

  // Batched Pole Hardware Assembly (1 instanced draw per hardware material)
  if (poles.length) {
    const dummy = new THREE.Object3D();

    const poleGeo = new THREE.CylinderGeometry(0.11, 0.165, 9.8, 7).toNonIndexed();
    poleGeo.translate(0, 4.9, 0);
    const collarGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.42, 8).toNonIndexed();
    collarGeo.translate(0, 0.21, 0);
    const mergedPoleGeo = mergeGeometries([poleGeo, collarGeo], false);
    const poleInst = new THREE.InstancedMesh(mergedPoleGeo, poleMat, poles.length);
    poleInst.castShadow = true;
    poleInst.receiveShadow = true;

    // Crossarm + diagonal angle braces + telecom clamp
    const armBar = new THREE.BoxGeometry(1.62, 0.09, 0.09).toNonIndexed();
    armBar.translate(0, 9.52, 0);
    const braceL = new THREE.BoxGeometry(0.68, 0.045, 0.045).toNonIndexed();
    braceL.rotateZ(0.68);
    braceL.translate(-0.28, 9.26, 0);
    const braceR = new THREE.BoxGeometry(0.68, 0.045, 0.045).toNonIndexed();
    braceR.rotateZ(-0.68);
    braceR.translate(0.28, 9.26, 0);
    const clampBar = new THREE.BoxGeometry(0.38, 0.10, 0.18).toNonIndexed();
    clampBar.translate(0.10, 8.25, 0);
    const mergedArmGeo = mergeGeometries([armBar, braceL, braceR, clampBar], false);
    const armInst = new THREE.InstancedMesh(mergedArmGeo, steelMat, poles.length);
    armInst.castShadow = false;

    // 3 Ceramic Pin Insulators sitting cleanly atop the crossarm
    const insParts = [];
    for (const ax of [-0.66, 0.0, 0.66]) {
      const ins = new THREE.CylinderGeometry(0.055, 0.075, 0.14, 7).toNonIndexed();
      ins.translate(ax, 9.63, 0);
      insParts.push(ins);
    }
    const insInst = new THREE.InstancedMesh(mergeGeometries(insParts, false), insulatorMat, poles.length);

    // Rolled black fiber-optic coil loop + meter box
    const coilPts = poles.filter((p) => p.hasCoil);
    const coilGeo = new THREE.TorusGeometry(0.28, 0.045, 6, 12).toNonIndexed();
    coilGeo.translate(0.18, 7.75, 0.14);
    const coilInst = coilPts.length ? new THREE.InstancedMesh(coilGeo, wireMat, coilPts.length) : null;

    const boxPts = poles.filter((p) => p.hasBox);
    const boxGeo = new THREE.BoxGeometry(0.34, 0.56, 0.24).toNonIndexed();
    boxGeo.translate(0, 2.4, 0.22);
    const boxInst = boxPts.length ? new THREE.InstancedMesh(boxGeo, boxMat, boxPts.length) : null;

    let ci = 0, bi = 0;
    poles.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(idx, dummy.matrix);
      armInst.setMatrixAt(idx, dummy.matrix);
      insInst.setMatrixAt(idx, dummy.matrix);
      if (p.hasCoil && coilInst) coilInst.setMatrixAt(ci++, dummy.matrix);
      if (p.hasBox && boxInst) boxInst.setMatrixAt(bi++, dummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    insInst.instanceMatrix.needsUpdate = true;
    grp.add(poleInst, armInst, insInst);
    if (coilInst) { coilInst.instanceMatrix.needsUpdate = true; grp.add(coilInst); }
    if (boxInst) { boxInst.instanceMatrix.needsUpdate = true; grp.add(boxInst); }
  }

  // Merge sagging overhead wires per 512 m spatial tile
  let wireTiles = 0;
  for (const geos of wireBuckets.values()) {
    if (!geos.length) continue;
    const merged = mergeGeometries(geos, false);
    if (merged) {
      const m = new THREE.Mesh(merged, wireMat);
      m.castShadow = false;
      m.receiveShadow = false;
      grp.add(m);
      wireTiles++;
    }
    geos.forEach((g) => g.dispose());
  }

  return { grp, poleColliders: poleColliderPts, stats: { poles: poles.length, wireTiles } };
}
