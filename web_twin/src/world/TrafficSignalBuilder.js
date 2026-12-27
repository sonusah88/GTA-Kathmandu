import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";
import { createTSLSignalAtlasMaterial } from "../shaders/tslKathmanduWeathering.js";

/**
 * Creates a crisp 7-segment digital countdown atlas (10 columns '0'-'9', 3 rows: Green, Amber, Red)
 * for single-draw-call InstancedMesh live countdown timers across Kathmandu.
 */
function createCountdownAtlasTexture() {
  const cw = 1280, ch = 384;
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#080b10";
  ctx.fillRect(0, 0, cw, ch);

  const rowCols = ["#22ff66", "#ffb703", "#ff2a2a"];
  const segsByDigit = [
    [1, 1, 1, 1, 1, 1, 0], // 0
    [0, 1, 1, 0, 0, 0, 0], // 1
    [1, 1, 0, 1, 1, 0, 1], // 2
    [1, 1, 1, 1, 0, 0, 1], // 3
    [0, 1, 1, 0, 0, 1, 1], // 4
    [1, 0, 1, 1, 0, 1, 1], // 5
    [1, 0, 1, 1, 1, 1, 1], // 6
    [1, 1, 1, 0, 0, 0, 0], // 7
    [1, 1, 1, 1, 1, 1, 1], // 8
    [1, 1, 1, 1, 0, 1, 1], // 9
  ];

  const cellW = 128, cellH = 128;
  for (let row = 0; row < 3; row++) {
    for (let d = 0; d < 10; d++) {
      const ox = d * cellW, oy = row * cellH;
      ctx.fillStyle = "#10141c";
      ctx.fillRect(ox + 6, oy + 6, cellW - 12, cellH - 12);

      const segs = segsByDigit[d];
      const drawSeg = (x, y, w, h, on) => {
        ctx.fillStyle = on ? rowCols[row] : "rgba(40,48,58,0.22)";
        ctx.fillRect(ox + x, oy + y, w, h);
      };
      // A (top), B (tr), C (br), D (bot), E (bl), F (tl), G (mid)
      drawSeg(34, 16, 60, 12, segs[0]);
      drawSeg(86, 26, 12, 34, segs[1]);
      drawSeg(86, 68, 12, 34, segs[2]);
      drawSeg(34, 100, 60, 12, segs[3]);
      drawSeg(26, 68, 12, 34, segs[4]);
      drawSeg(26, 26, 12, 34, segs[5]);
      drawSeg(34, 58, 60, 12, segs[6]);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Creates a crisp 2-row Pedestrian Signal Atlas:
 *   Top half (v: 0.5..1.0): Red Standing Man + "पर्खनुहोस् / STOP"
 *   Bottom half (v: 0.0..0.5): Green Walking Man + "बाटो काट्नुहोस् / WALK"
 */
function createPedestrianIconAtlasTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#090c12";
  ctx.fillRect(0, 0, 256, 512);

  // Top box: RED Standing Man
  ctx.fillStyle = "#180a0c";
  ctx.fillRect(14, 14, 228, 228);
  ctx.strokeStyle = "#ff2a2a";
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 228, 228);
  ctx.fillStyle = "#ff3b3b";
  ctx.beginPath(); ctx.arc(128, 62, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(108, 86, 40, 64);
  ctx.fillRect(108, 152, 16, 44);
  ctx.fillRect(132, 152, 16, 44);
  ctx.font = "bold 20px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("DON'T WALK", 128, 226);

  // Bottom box: GREEN Walking Man
  ctx.fillStyle = "#081c10";
  ctx.fillRect(14, 270, 228, 228);
  ctx.strokeStyle = "#22ff66";
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 270, 228, 228);
  ctx.fillStyle = "#28ff6e";
  ctx.beginPath(); ctx.arc(134, 314, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(114, 338, 36, 58);
  // Striding legs
  ctx.save();
  ctx.translate(128, 396);
  ctx.rotate(0.42);
  ctx.fillRect(-7, 0, 14, 48);
  ctx.rotate(-0.88);
  ctx.fillRect(-7, 0, 14, 48);
  ctx.restore();
  ctx.font = "bold 22px Inter, sans-serif";
  ctx.fillText("WALK", 128, 482);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Constructs batched InstancedMesh 3D Kathmandu Traffic Signals, 2-Digit LED Countdowns,
 * KMC Push-Button Pelican Crossings, Pedestrian Walk Signals & White Stop Bars.
 */
export function buildKathmanduTrafficSignals(scene, signalCtrl, surfaceSys, csm = null) {
  const root = new THREE.Group();
  root.name = "Kathmandu_Traffic_Signals";
  scene.add(root);

  const steelGeos = [], darkGeos = [], yellowBandGeos = [], stopBarGeos = [];
  const pushB = (arr, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    if (rx || ry || rz) {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
      );
      g.applyMatrix4(m);
    } else {
      g.translate(x, y, z);
    }
    arr.push(g);
  };

  // Dynamic LED heads track references to synchronize every frame with TrafficSignalController
  const headBindings = [];      // { kind: 'inter'|'pel', idx, axis, yaw, wx, wy, wz, type: 'veh'|'timer' }
  const pedSignalBindings = []; // { cwIdx, wx, wy, wz, yaw }
  const pelicanWaitBtns = [];   // { pelIdx, wx, wy, wz, yaw }

  const placeFootpathSafePost = (candX, candZ, fallbackOutX, fallbackOutZ) => {
    let x = candX, z = candZ;
    for (let step = 0; step <= 4; step++) {
      const tx = x + fallbackOutX * step * 0.65;
      const tz = z + fallbackOutZ * step * 0.65;
      if (!surfaceSys.isPointInAsphaltOrJunction(tx, tz, -1, 0.55, 2)) {
        return { x: tx, z: tz };
      }
    }
    return { x, z };
  };

  // 1. Intersection Cantilever Mast-Arm Signals (5.95 m arm clearance!) + Curb Pedestrian Signals + White Stop Bars
  for (const inter of signalCtrl.intersections) {
    for (const app of inter.approaches) {
      // Check approach is actually on a road before dropping cantilever hardware
      const stopSurf = surfaceSys.sampleSurface(app.stopX, app.stopZ);
      const cwSurf = surfaceSys.sampleSurface(app.cwX, app.cwZ);
      const postPos = placeFootpathSafePost(app.postX, app.postZ, app.leftX, app.leftZ);
      const gy = surfaceSys.sampleSurface(postPos.x, postPos.z).y;
      const yawFaceOncoming = Math.atan2(-app.travelDirX, -app.travelDirZ);

      // Painted thick white solid Stop Bar (0.45 m wide, 2.2 m before zebra crossing across LHT lanes)
      if ((stopSurf.kind === "road" || stopSurf.kind === "junction") && Math.hypot(app.stopX - 1245, app.stopZ - 586) >= 68) {
        pushB(stopBarGeos, 6.2, 0.02, 0.45, app.stopX, stopSurf.y + 0.032, app.stopZ, 0, Math.atan2(app.travelDirX, app.travelDirZ));
      }

      // Skip placing physical poles on overlapping buildings if no valid sidewalk
      if (surfaceSys.isPointInAsphaltOrJunction(postPos.x, postPos.z, -1, 0.35, 2)) continue;

      // Galvanized Vertical Mast Column (6.35 m tall) + Black/Yellow Safety Base
      pushB(steelGeos, 0.28, 6.35, 0.28, postPos.x, gy + 3.17, postPos.z, 0, yawFaceOncoming);
      pushB(yellowBandGeos, 0.31, 0.45, 0.31, postPos.x, gy + 0.55, postPos.z, 0, yawFaceOncoming);
      pushB(darkGeos, 0.31, 0.35, 0.31, postPos.x, gy + 0.95, postPos.z, 0, yawFaceOncoming);
      pushB(yellowBandGeos, 0.31, 0.35, 0.31, postPos.x, gy + 1.30, postPos.z, 0, yawFaceOncoming);

      // Overhead Horizontal Cantilever Mast Arm soaring >= 5.95 m cleanly above asphalt toward road center
      const armLen = 4.6;
      const armCenterX = postPos.x - app.leftX * (armLen * 0.5);
      const armCenterZ = postPos.z - app.leftZ * (armLen * 0.5);
      const armY = Math.max(gy + 6.05, stopSurf.y + 6.05);
      pushB(steelGeos, armLen, 0.22, 0.22, armCenterX, armY, armCenterZ, 0, yawFaceOncoming);

      // Overhead 3-Aspect Hooded Signal Head + Right-beside 2-Digit LED Countdown
      const headX = postPos.x - app.leftX * 3.6;
      const headZ = postPos.z - app.leftZ * 3.6;
      const headY = armY - 0.52;
      pushB(darkGeos, 0.42, 1.12, 0.32, headX, headY, headZ, 0, yawFaceOncoming);
      // Side repeater signal head at 2.85 m height on post
      pushB(darkGeos, 0.34, 0.88, 0.26, postPos.x - app.leftX * 0.25, gy + 2.85, postPos.z - app.leftZ * 0.25, 0, yawFaceOncoming);

      // 2-Digit Countdown Housing beside overhead head
      const timerX = headX - app.leftX * 0.58;
      const timerZ = headZ - app.leftZ * 0.58;
      pushB(darkGeos, 0.62, 0.56, 0.26, timerX, headY + 0.08, timerZ, 0, yawFaceOncoming);

      headBindings.push({ kind: "inter", idx: inter.idx, axis: app.axis, wx: headX, wy: headY, wz: headZ, yaw: yawFaceOncoming, timerX, timerY: headY + 0.08, timerZ });

      // Dedicated 2-Aspect Pedestrian Signal Head on Curb facing straight across the zebra crossing
      const pedHeadX = postPos.x + app.travelDirX * 0.16;
      const pedHeadZ = postPos.z + app.travelDirZ * 0.16;
      const pedYaw = Math.atan2(-app.leftX, -app.leftZ); // Faces across road toward opposite curb
      pushB(darkGeos, 0.32, 0.64, 0.24, pedHeadX, gy + 2.65, pedHeadZ, 0, pedYaw);
      pedSignalBindings.push({ cwIdx: app.cwIdx, wx: pedHeadX, wy: gy + 2.65, wz: pedHeadZ, yaw: pedYaw });
    }
  }

  // 2. KMC Push-Button Pelican Crossings (Mid-Block Signals + Interactive Yellow Button Box!)
  for (const pel of signalCtrl.pelicans) {
    for (const bar of pel.stopBars) {
      const bSurf = surfaceSys.sampleSurface(bar.x, bar.z);
      pushB(stopBarGeos, 5.4, 0.02, 0.45, bar.x, bSurf.y + 0.032, bar.z, 0, Math.atan2(bar.dirX, bar.dirZ));
    }
    for (let pi = 0; pi < pel.posts.length; pi++) {
      const post = pel.posts[pi];
      const pSafe = placeFootpathSafePost(post.x, post.z, -post.dirX, -post.dirZ);
      const gy = surfaceSys.sampleSurface(pSafe.x, pSafe.z).y;
      const pedYaw = Math.atan2(post.dirX, post.dirZ); // Faces across zebra
      const vehYaw = Math.atan2(pi === 0 ? -pel.tx : pel.tx, pi === 0 ? -pel.tz : pel.tz);

      // Post + Cantilever Arm (>= 5.95 m) + Vehicle 3-Aspect Head + 2-Digit Countdown
      pushB(steelGeos, 0.24, 6.25, 0.24, pSafe.x, gy + 3.12, pSafe.z, 0, vehYaw);
      pushB(yellowBandGeos, 0.27, 0.50, 0.27, pSafe.x, gy + 0.65, pSafe.z, 0, vehYaw);
      const armX = pSafe.x + post.dirX * 1.9, armZ = pSafe.z + post.dirZ * 1.9;
      pushB(steelGeos, 3.8, 0.18, 0.18, armX, gy + 6.05, armZ, 0, vehYaw);

      const headX = pSafe.x + post.dirX * 3.1, headZ = pSafe.z + post.dirZ * 3.1;
      const headY = gy + 5.52;
      pushB(darkGeos, 0.38, 1.05, 0.28, headX, headY, headZ, 0, vehYaw);
      const timerX = headX + post.dirX * 0.54, timerZ = headZ + post.dirZ * 0.54;
      pushB(darkGeos, 0.56, 0.50, 0.24, timerX, headY + 0.08, timerZ, 0, vehYaw);
      headBindings.push({ kind: "pel", idx: pel.idx, axis: 1, wx: headX, wy: headY, wz: headZ, yaw: vehYaw, timerX, timerY: headY + 0.08, timerZ });

      // Pedestrian 2-Aspect Head (y = 2.65 m) + KMC Yellow Push-Button Box (y = 1.20 m)
      pushB(darkGeos, 0.32, 0.64, 0.24, pSafe.x, gy + 2.65, pSafe.z, 0, pedYaw);
      pedSignalBindings.push({ cwIdx: pel.cwIdx, wx: pSafe.x, wy: gy + 2.65, wz: pSafe.z, yaw: pedYaw });

      pushB(yellowBandGeos, 0.16, 0.30, 0.14, pSafe.x + post.dirX * 0.16, gy + 1.20, pSafe.z + post.dirZ * 0.16, 0, pedYaw);
      pelicanWaitBtns.push({ pelIdx: pel.idx, wx: pSafe.x + post.dirX * 0.24, wy: gy + 1.24, wz: pSafe.z + post.dirZ * 0.24, yaw: pedYaw });
    }
  }

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.36, metalness: 0.72 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.78, metalness: 0.18 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.48, metalness: 0.12 });
  const stopBarMat = new THREE.MeshStandardMaterial({
    color: 0xe8edf3,
    roughness: 0.80,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const m of [steelMat, darkMat, yellowMat, stopBarMat]) {
    registerMaterialWithCSMAndShader(m, csm, "ktm_signal_hardware");
  }

  const emit = (arr, mat, shadow = true) => {
    if (!arr.length) return null;
    const mg = mergeGeometries(arr, false);
    for (const g of arr) g.dispose();
    const mesh = new THREE.Mesh(mg, mat);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  emit(steelGeos, steelMat, true);
  emit(darkGeos, darkMat, true);
  emit(yellowBandGeos, yellowMat, true);
  emit(stopBarGeos, stopBarMat, false);

  // 3. Instanced Red/Amber/Green Signal Bulbs (3 InstancedMeshes = only 3 draw calls total!)
  const bulbCount = Math.max(1, headBindings.length);
  const bulbGeo = new THREE.CircleGeometry(0.115, 12);
  const mkBulbInst = (hex, emHex) => {
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: emHex,
      emissiveIntensity: 1.55,
      roughness: 0.2,
    });
    const inst = new THREE.InstancedMesh(bulbGeo, mat, bulbCount);
    inst.frustumCulled = false;
    root.add(inst);
    return inst;
  };
  const redBulbs = mkBulbInst(0xff2b2b, 0xff1e1e);
  const amberBulbs = mkBulbInst(0xffb703, 0xffaa00);
  const greenBulbs = mkBulbInst(0x22ff66, 0x16ff55);

  // 4. Instanced 2-Digit 7-Segment LED Timers (1 draw call for all Tens + Ones digits via TSL!)
  const atlasTex = createCountdownAtlasTexture();
  const digitQuad = new THREE.PlaneGeometry(0.24, 0.42);
  const digitCount = Math.max(1, headBindings.length * 2);
  const digitData = new Float32Array(digitCount * 3); // col, row, bright
  const digitAttr = new THREE.InstancedBufferAttribute(digitData, 3);
  digitQuad.setAttribute("aDigit", digitAttr);
  const timerMat = createTSLSignalAtlasMaterial(atlasTex, false);
  const timerInst = new THREE.InstancedMesh(digitQuad, timerMat, digitCount);
  timerInst.frustumCulled = false;
  root.add(timerInst);

  // 5. Instanced Pedestrian Signal Icons (1 draw call via TSL!)
  const pedTex = createPedestrianIconAtlasTexture();
  const pedQuad = new THREE.PlaneGeometry(0.26, 0.48);
  const pedCount = Math.max(1, pedSignalBindings.length);
  const pedData = new Float32Array(pedCount * 2); // rowOffset (0=WALK, 0.5=STOP), brightness
  const pedAttr = new THREE.InstancedBufferAttribute(pedData, 2);
  pedQuad.setAttribute("aPed", pedAttr);
  const pedMat = createTSLSignalAtlasMaterial(pedTex, true);
  const pedInst = new THREE.InstancedMesh(pedQuad, pedMat, pedCount);
  pedInst.frustumCulled = false;
  root.add(pedInst);

  // 6. KMC Pelican WAIT Button Indicator LEDs
  const btnInst = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.10, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    Math.max(1, pelicanWaitBtns.length)
  );
  btnInst.frustumCulled = false;
  root.add(btnInst);

  // Update dynamic signal lenses, countdown digits & WAIT LEDs every frame (zero allocations!)
  const mTmp = new THREE.Matrix4(), qTmp = new THREE.Quaternion(), eTmp = new THREE.Euler(), pTmp = new THREE.Vector3(), sTmp = new THREE.Vector3();
  const cTmp = new THREE.Color();

  function syncVisuals() {
    for (let i = 0; i < headBindings.length; i++) {
      const hb = headBindings[i];
      let state = "GREEN", cd = 22;
      if (hb.kind === "inter") {
        const inter = signalCtrl.intersections[hb.idx];
        state = hb.axis === 1 ? inter.axis1State : inter.axis2State;
        cd = hb.axis === 1 ? inter.axis1Countdown : inter.axis2Countdown;
      } else {
        const pel = signalCtrl.pelicans[hb.idx];
        state = pel.vehState;
        cd = pel.countdown;
      }

      eTmp.set(0, hb.yaw, 0);
      qTmp.setFromEuler(eTmp);
      const fwdX = Math.sin(hb.yaw) * 0.17, fwdZ = Math.cos(hb.yaw) * 0.17;

      const setBulb = (inst, yOff, on, onHex) => {
        sTmp.setScalar(on ? 1.0 : 0.85);
        pTmp.set(hb.wx + fwdX, hb.wy + yOff, hb.wz + fwdZ);
        mTmp.compose(pTmp, qTmp, sTmp);
        inst.setMatrixAt(i, mTmp);
        cTmp.setHex(on ? onHex : 0x1c1f24);
        inst.setColorAt(i, cTmp);
      };
      setBulb(redBulbs, +0.34, state === "RED", 0xff2b2b);
      setBulb(amberBulbs, 0.0, state === "AMBER", 0xffb703);
      setBulb(greenBulbs, -0.34, state === "GREEN", 0x22ff66);

      // Update 2-digit LED countdown card (Tens + Ones)
      const tens = Math.floor(Math.min(99, cd) / 10);
      const ones = Math.min(99, cd) % 10;
      const row = state === "GREEN" ? 2.0 : (state === "AMBER" ? 1.0 : 0.0); // Canvas bottom->top UV row (0=Red,1=Amber,2=Green)
      const rightX = Math.cos(hb.yaw) * 0.13, rightZ = -Math.sin(hb.yaw) * 0.13;
      const tFwdX = Math.sin(hb.yaw) * 0.14, tFwdZ = Math.cos(hb.yaw) * 0.14;
      sTmp.set(1, 1, 1);

      pTmp.set(hb.timerX - rightX + tFwdX, hb.timerY, hb.timerZ - rightZ + tFwdZ);
      mTmp.compose(pTmp, qTmp, sTmp);
      timerInst.setMatrixAt(i * 2, mTmp);
      digitData[i * 6 + 0] = tens;
      digitData[i * 6 + 1] = row;
      digitData[i * 6 + 2] = 1.45;

      pTmp.set(hb.timerX + rightX + tFwdX, hb.timerY, hb.timerZ + rightZ + tFwdZ);
      mTmp.compose(pTmp, qTmp, sTmp);
      timerInst.setMatrixAt(i * 2 + 1, mTmp);
      digitData[i * 6 + 3] = ones;
      digitData[i * 6 + 4] = row;
      digitData[i * 6 + 5] = 1.45;
    }

    for (let i = 0; i < pedSignalBindings.length; i++) {
      const pb = pedSignalBindings[i];
      const cwSig = signalCtrl.getCrosswalkSignal(pb.cwIdx);
      const isWalk = cwSig.pedState === "WALK";
      const isFlash = cwSig.pedState === "FLASHING_CLEAR";
      const showWalk = isWalk || (isFlash && Math.sin(signalCtrl.totalTime * 11.0) > 0);
      eTmp.set(0, pb.yaw, 0);
      qTmp.setFromEuler(eTmp);
      sTmp.set(1, 1, 1);
      pTmp.set(pb.wx + Math.sin(pb.yaw) * 0.135, pb.wy, pb.wz + Math.cos(pb.yaw) * 0.135);
      mTmp.compose(pTmp, qTmp, sTmp);
      pedInst.setMatrixAt(i, mTmp);
      pedData[i * 2 + 0] = showWalk ? 0.0 : 0.5;
      pedData[i * 2 + 1] = showWalk ? 1.55 : 1.35;
    }

    for (let i = 0; i < pelicanWaitBtns.length; i++) {
      const bt = pelicanWaitBtns[i];
      const pel = signalCtrl.pelicans[bt.pelIdx];
      eTmp.set(0, bt.yaw, 0);
      qTmp.setFromEuler(eTmp);
      sTmp.set(1, 1, 1);
      pTmp.set(bt.wx, bt.wy, bt.wz);
      mTmp.compose(pTmp, qTmp, sTmp);
      btnInst.setMatrixAt(i, mTmp);
      cTmp.setHex(pel?.waitLit ? 0xffe042 : 0x2a2f3a);
      btnInst.setColorAt(i, cTmp);
    }

    for (const im of [redBulbs, amberBulbs, greenBulbs]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    timerInst.instanceMatrix.needsUpdate = true;
    digitAttr.needsUpdate = true;
    pedInst.instanceMatrix.needsUpdate = true;
    pedAttr.needsUpdate = true;
    btnInst.instanceMatrix.needsUpdate = true;
    if (btnInst.instanceColor) btnInst.instanceColor.needsUpdate = true;
  }

  syncVisuals();
  return { root, syncVisuals, counts: { heads: headBindings.length, pelicans: pelicanWaitBtns.length, pedSignals: pedSignalBindings.length } };
}
