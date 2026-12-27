import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";
import { isInsideTIAExclusion } from "../../modules/tia_highland.js";

function createSteelBarrierTexture(maxAniso = 16) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext("2d");

  // Top bar: Yellow & Black diagonal Nepal Traffic Police stripes + bottom bar: Red & White reflective DoR hazard stripes
  ctx.fillStyle = "#facc15";
  ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = "#18181b";
  for (let x = -256; x < 1280; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + 48, 0);
    ctx.lineTo(x - 40, 128); ctx.lineTo(x - 88, 128);
    ctx.closePath(); ctx.fill();
  }

  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 128, 1024, 128);
  ctx.fillStyle = "#dc2626";
  for (let x = -256; x < 1280; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 128); ctx.lineTo(x + 48, 128);
    ctx.lineTo(x - 40, 256); ctx.lineTo(x - 88, 256);
    ctx.closePath(); ctx.fill();
  }

  // Center Nepal Traffic Police / DoR Stencil Band
  ctx.fillStyle = "rgba(15, 23, 42, 0.90)";
  ctx.fillRect(140, 82, 744, 92);
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 4;
  ctx.strokeRect(144, 86, 736, 84);
  ctx.fillStyle = "#facc15";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '800 34px "Noto Sans Devanagari", sans-serif';
  ctx.fillText("नेपाल प्रहरी • ट्राफिक   |   सडक विभाग • DoR", 512, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function createRoadClosedSignAtlas(maxAniso = 16) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext("2d");

  const em = document.createElement("canvas");
  em.width = 1024;
  em.height = 1024;
  const ectx = em.getContext("2d");
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, 1024, 1024);

  const drawPanel = (y0, neTitle, enTitle, neSub, enSub, bgCol, borderCol) => {
    ctx.fillStyle = bgCol;
    ctx.fillRect(16, y0 + 16, 992, 480);
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 14;
    ctx.strokeRect(26, y0 + 26, 972, 460);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 6;
    ctx.strokeRect(42, y0 + 42, 940, 428);

    // Official Nepal Red-Circle White-Bar Prohibition Disc (प्रवेश निषेध / NO ENTRY)
    const cx = 178, cy = y0 + 256, r = 108;
    ctx.fillStyle = "#dc2626";
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(cx - 72, cy - 20, 144, 40);

    // High-contrast bilingual warning text (crisp dark navy/crimson on clean reflective yellow/white panel!)
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(344, y0 + 78, 608, 356);
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 6;
    ctx.strokeRect(344, y0 + 78, 608, 356);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#b91c1c";
    ctx.font = '900 80px "Noto Sans Devanagari", sans-serif';
    ctx.fillText(neTitle, 648, y0 + 150, 565);

    ctx.fillStyle = "#09090b";
    ctx.font = "900 66px Inter, system-ui, sans-serif";
    ctx.fillText(enTitle, 648, y0 + 246, 565);

    ctx.fillStyle = "#1e293b";
    ctx.font = '800 32px "Noto Sans Devanagari", sans-serif';
    ctx.fillText(neSub, 648, y0 + 332, 565);

    ctx.fillStyle = "#b91c1c";
    ctx.font = "900 27px Inter, system-ui, sans-serif";
    ctx.fillText(enSub, 648, y0 + 388, 565);

    // Night-only selective retro-reflective emissive highlight (zero washout behind black text!)
    ectx.fillStyle = "#b91c1c";
    ectx.beginPath(); ectx.arc(cx, cy, r, 0, Math.PI * 2); ectx.fill();
    ectx.fillStyle = "#ffffff";
    ectx.fillRect(cx - 72, cy - 20, 144, 40);
    ectx.textAlign = "center";
    ectx.textBaseline = "middle";
    ectx.fillStyle = "#facc15";
    ectx.font = '900 80px "Noto Sans Devanagari", sans-serif';
    ectx.fillText(neTitle, 648, y0 + 150, 565);
    ectx.fillStyle = "#ffffff";
    ectx.font = "900 66px Inter, system-ui, sans-serif";
    ectx.fillText(enTitle, 648, y0 + 246, 565);
  };

  // Top half (v: 0.5..1.0): Map Boundary Road Closed
  drawPanel(
    0,
    "बाटो बन्द छ",
    "ROAD CLOSED",
    "सीमा क्षेत्र • मर्मत कार्य जारी",
    "MAP BOUNDARY — PLEASE TURN AROUND",
    "#facc15",
    "#ffffff"
  );

  // Bottom half (v: 0.0..0.5): Stub / No Entry
  drawPanel(
    512,
    "प्रवेश निषेध",
    "NO ENTRY",
    "अगाडि जान निषेध छ",
    "NO ACCESS BEYOND THIS POINT",
    "#fef08a",
    "#dc2626"
  );

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAniso;
  return { map, emissiveMap };
}

function makeUvSignGeo(topHalf = true) {
  const g = new THREE.BoxGeometry(3.4, 1.55, 0.08);
  const uv = g.attributes.uv;
  const v0 = topHalf ? 0.51 : 0.01;
  const v1 = topHalf ? 0.99 : 0.49;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
  }
  uv.needsUpdate = true;
  return g;
}

/**
 * Automatically detects every truncated map-boundary road end and inaccessible dead-end stub
 * across the entire 26.76 km² Kathmandu road network, placing authentic Nepali DoR / Traffic Police
 * "बाटो बन्द छ • ROAD CLOSED" barricade assemblies with solid colliders, flashing solar beacons,
 * cones, Jersey blocks, and behind-barrier construction props.
 */
export function buildRoadClosedBarricadeSystem(scene, surfaceSys, csm = null, maxAniso = 16, sharedUniforms = null) {
  const grp = new THREE.Group();
  grp.name = "Nepali_Road_Closed_Barricades";
  scene.add(grp);

  const segs = surfaceSys?.roadField?.allSegs || [];
  const nodeDeg = new Map();
  const qKey = (x, z) => `${Math.round(x / 6) * 6},${Math.round(z / 6) * 6}`;

  for (const s of segs) {
    if (s.br || s.tier > 2 || s.len < 4.0) continue;
    const endpoints = [
      { px: s.x0, py: s.y0, pz: s.z0, outX: -s.dirX, outZ: -s.dirZ, s },
      { px: s.x1, py: s.y1, pz: s.z1, outX: s.dirX, outZ: s.dirZ, s },
    ];
    for (const ep of endpoints) {
      const k = qKey(ep.px, ep.pz);
      let rec = nodeDeg.get(k);
      if (!rec) {
        rec = { ...ep, count: 0 };
        nodeDeg.set(k, rec);
      }
      rec.count++;
    }
  }

  const barricades = [];
  const barricadeColliders = [];

  const isBoundaryPoint = (x, z) => Math.abs(x) >= 2320 || Math.abs(z) >= 2020 || Math.hypot(x, z) >= 2480;

  // Deterministic ordering: Map Boundaries first, then dangling interior Tier 1/2 dead-end stubs
  const candidates = Array.from(nodeDeg.values())
    .filter((r) => r.count === 1)
    .sort((a, b) => (isBoundaryPoint(b.px, b.pz) ? 1 : 0) - (isBoundaryPoint(a.px, a.pz) ? 1 : 0));

  for (const cand of candidates) {
    const atBoundary = isBoundaryPoint(cand.px, cand.pz);
    if (!atBoundary) {
      // Only barricade isolated stub roads well clear of TIA aprons & junctions
      if (isInsideTIAExclusion(cand.px, cand.pz)) continue;
      if (surfaceSys.nearJunction(cand.px, cand.pz, 22.0)) continue;
      if (cand.s.len < 16.0) continue;
    }

    const backOffset = atBoundary ? 42.0 : 8.0;
    const bx = cand.px - cand.outX * backOffset;
    const bz = cand.pz - cand.outZ * backOffset;
    if (barricades.some((b) => Math.hypot(b.x - bx, b.z - bz) < 24.0)) continue;

    const surf = surfaceSys.sampleSurface(bx, bz);
    const by = surf.y;
    const yaw = Math.atan2(cand.outX, cand.outZ);
    const spanW = Math.min(22.0, Math.max(8.5, cand.s.hw * 2.0 + (cand.s.footpathW || 1.2) * 1.2));

    const kind = atBoundary ? "map_boundary" : "stub_closed";
    barricades.push({
      id: `dor_bar_${barricades.length}`,
      kind,
      label: atBoundary ? "बाटो बन्द छ • ROAD CLOSED" : "प्रवेश निषेध • NO ENTRY",
      x: bx,
      y: by,
      z: bz,
      rawEndX: cand.px,
      rawEndZ: cand.pz,
      yaw,
      outX: cand.outX,
      outZ: cand.outZ,
      spanW,
    });

    barricadeColliders.push({
      x: bx,
      z: bz,
      w: spanW + 1.4,
      d: 1.55,
      rot: yaw,
      kind: "road_closed_barricade",
      minY: by - 0.5,
      maxY: by + 3.4,
    });
  }

  // Batched InstancedMesh Assembly (~8 draws total for all barricades!)
  const beaconBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0xff9f1c,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });

  if (barricades.length > 0) {
    const steelTex = createSteelBarrierTexture(maxAniso);
    const signAtlas = createRoadClosedSignAtlas(maxAniso);

    const railMat = new THREE.MeshStandardMaterial({ map: steelTex, roughness: 0.45, metalness: 0.35 });
    const steelFrameMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.72 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.44, metalness: 0.05 });
    const coneStripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe2e8f0, emissiveIntensity: 0.14, roughness: 0.35 });
    const jerseyMat = new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0.04 });
    const signMat = new THREE.MeshStandardMaterial({
      map: signAtlas.map,
      emissiveMap: signAtlas.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0.08,
      roughness: 0.52,
    });
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x7c828a, roughness: 0.88, metalness: 0.04 });

    for (const m of [railMat, steelFrameMat, coneMat, jerseyMat, signMat, pipeMat]) {
      registerMaterialWithCSMAndShader(m, csm, "ktm_barricade");
    }

    // 1. Wide Movable Steel Traffic Police Barricade Rail Unit (scaled to spanW)
    const railUnitGeo = (() => {
      const topBar = new THREE.BoxGeometry(1.0, 0.36, 0.10).toNonIndexed(); topBar.translate(0, 0.98, 0);
      const lowBar = new THREE.BoxGeometry(1.0, 0.24, 0.10).toNonIndexed(); lowBar.translate(0, 0.44, 0);
      const m = mergeGeometries([topBar, lowBar], false);
      topBar.dispose(); lowBar.dispose();
      return m;
    })();
    const railInst = new THREE.InstancedMesh(railUnitGeo, railMat, barricades.length);
    railInst.castShadow = true; railInst.receiveShadow = true;

    // 2. Galvanized Steel A-Frame Support Posts + Beacon Brackets
    const postGeo = new THREE.BoxGeometry(0.10, 1.32, 0.65);
    postGeo.translate(0, 0.66, 0);
    const postInst = new THREE.InstancedMesh(postGeo, steelFrameMat, barricades.length * 4);
    postInst.castShadow = true;

    // 3. Two Sign Variants: Map Boundary ("ROAD CLOSED") & Stub ("NO ENTRY")
    const boundaryBars = barricades.filter((b) => b.kind === "map_boundary");
    const stubBars = barricades.filter((b) => b.kind !== "map_boundary");
    const signBoundGeo = makeUvSignGeo(true);
    const signStubGeo = makeUvSignGeo(false);
    const signBoundInst = boundaryBars.length ? new THREE.InstancedMesh(signBoundGeo, signMat, boundaryBars.length) : null;
    const signStubInst = stubBars.length ? new THREE.InstancedMesh(signStubGeo, signMat, stubBars.length) : null;
    if (signBoundInst) { signBoundInst.castShadow = true; grp.add(signBoundInst); }
    if (signStubInst) { signStubInst.castShadow = true; grp.add(signStubInst); }

    // Sign Vertical A-Frame Legs
    const signLegGeo = (() => {
      const l1 = new THREE.CylinderGeometry(0.04, 0.04, 2.55, 6).toNonIndexed(); l1.translate(-1.35, 1.275, -0.05);
      const l2 = new THREE.CylinderGeometry(0.04, 0.04, 2.55, 6).toNonIndexed(); l2.translate(1.35, 1.275, -0.05);
      const m = mergeGeometries([l1, l2], false);
      l1.dispose(); l2.dispose();
      return m;
    })();
    const signLegInst = new THREE.InstancedMesh(signLegGeo, steelFrameMat, barricades.length);

    // 4. Reflective Traffic Cones (4 per barricade)
    const coneBodyGeo = new THREE.ConeGeometry(0.24, 0.76, 10); coneBodyGeo.translate(0, 0.38, 0);
    const coneRingGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.18, 10); coneRingGeo.translate(0, 0.44, 0);
    const coneInst = new THREE.InstancedMesh(coneBodyGeo, coneMat, barricades.length * 4);
    const coneRingInst = new THREE.InstancedMesh(coneRingGeo, coneStripeMat, barricades.length * 4);

    // 5. Water-Filled Jersey Barriers (3 per barricade alternating Red / White)
    const jerseyGeo = new THREE.BoxGeometry(2.1, 0.88, 0.62); jerseyGeo.translate(0, 0.44, 0);
    const jerseyInst = new THREE.InstancedMesh(jerseyGeo, jerseyMat, barricades.length * 3);
    jerseyInst.castShadow = true;

    // 6. Behind-Barrier Stacked Concrete Construction Culvert Pipes
    const pipeGeo = (() => {
      const p1 = new THREE.CylinderGeometry(0.45, 0.45, 2.6, 12).toNonIndexed(); p1.rotateZ(Math.PI * 0.5); p1.translate(-0.5, 0.45, 0);
      const p2 = new THREE.CylinderGeometry(0.45, 0.45, 2.6, 12).toNonIndexed(); p2.rotateZ(Math.PI * 0.5); p2.translate(0.5, 0.45, 0);
      const p3 = new THREE.CylinderGeometry(0.45, 0.45, 2.6, 12).toNonIndexed(); p3.rotateZ(Math.PI * 0.5); p3.translate(0, 1.24, 0);
      const m = mergeGeometries([p1, p2, p3], false);
      p1.dispose(); p2.dispose(); p3.dispose();
      return m;
    })();
    const pipeInst = new THREE.InstancedMesh(pipeGeo, pipeMat, barricades.length);

    // 7. Flashing Amber Solar Strobe Beacons (2 per barricade)
    const beaconGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.22, 8);
    beaconGeo.translate(0, 1.38, 0);
    const beaconInst = new THREE.InstancedMesh(beaconGeo, beaconBulbMat, barricades.length * 2);

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let bIdxBound = 0, bIdxStub = 0;

    barricades.forEach((b, i) => {
      const cos = Math.cos(b.yaw), sin = Math.sin(b.yaw);
      const toW = (lx, ly, lz) => [b.x + cos * lx + sin * lz, b.y + ly, b.z - sin * lx + cos * lz];

      // Main Steel Hazard Barricade Span
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.spanW, 1, 1);
      dummy.updateMatrix();
      railInst.setMatrixAt(i, dummy.matrix);

      // 4 Steel Support A-Frame Posts across span
      for (let pi = 0; pi < 4; pi++) {
        const lx = -b.spanW * 0.46 + (pi / 3) * (b.spanW * 0.92);
        const [px, py, pz] = toW(lx, 0, 0);
        dummy.position.set(px, py, pz);
        dummy.rotation.set(0, b.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postInst.setMatrixAt(i * 4 + pi, dummy.matrix);
      }

      // Eye-Level Bilingual Signboard (just behind center steel barrier facing approach!)
      const [sx, sy, sz] = toW(0, 1.85, 0.12);
      dummy.position.set(sx, sy, sz);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      if (b.kind === "map_boundary" && signBoundInst) signBoundInst.setMatrixAt(bIdxBound++, dummy.matrix);
      else if (signStubInst) signStubInst.setMatrixAt(bIdxStub++, dummy.matrix);

      const [lx0, ly0, lz0] = toW(0, 0, 0.12);
      dummy.position.set(lx0, ly0, lz0);
      dummy.updateMatrix();
      signLegInst.setMatrixAt(i, dummy.matrix);

      // 4 Traffic Cones 2.4 m in front of barricade
      for (let ci = 0; ci < 4; ci++) {
        const lx = -b.spanW * 0.42 + (ci / 3) * (b.spanW * 0.84);
        const [cx, cy, cz] = toW(lx, 0, -2.35);
        dummy.position.set(cx, cy, cz);
        dummy.rotation.set(0, b.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        coneInst.setMatrixAt(i * 4 + ci, dummy.matrix);
        coneRingInst.setMatrixAt(i * 4 + ci, dummy.matrix);
      }

      // 3 Red/White Water-Filled Jersey Barriers right behind steel fence
      for (let ji = 0; ji < 3; ji++) {
        const lx = (ji - 1) * Math.min(3.4, b.spanW * 0.28);
        const [jx, jy, jz] = toW(lx, 0, 1.15);
        dummy.position.set(jx, jy, jz);
        dummy.rotation.set(0, b.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        jerseyInst.setMatrixAt(i * 3 + ji, dummy.matrix);
        col.setHex(ji % 2 === 0 ? 0xdc2626 : 0xf1f5f9);
        jerseyInst.setColorAt(i * 3 + ji, col);
      }

      // Stacked Construction Concrete Pipes 3.8 m behind barrier
      const [px, py, pz] = toW(b.spanW * 0.16, 0, 3.8);
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, b.yaw + 0.15, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pipeInst.setMatrixAt(i, dummy.matrix);

      // 2 Solar Flashing Amber Strobe Beacons at barrier ends
      for (let bi = 0; bi < 2; bi++) {
        const lx = (bi === 0 ? -1 : 1) * (b.spanW * 0.44);
        const [ax, ay, az] = toW(lx, 0, 0);
        dummy.position.set(ax, ay, az);
        dummy.rotation.set(0, b.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        beaconInst.setMatrixAt(i * 2 + bi, dummy.matrix);
      }
    });

    for (const inst of [railInst, postInst, signLegInst, coneInst, coneRingInst, jerseyInst, pipeInst, beaconInst, signBoundInst, signStubInst]) {
      if (!inst) continue;
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      if (inst !== signBoundInst && inst !== signStubInst) grp.add(inst);
    }
  }

  return {
    grp,
    barricades,
    barricadeColliders,
    beaconBulbMat,
    getNearestAhead(x, z, maxDist = 20.0) {
      let best = null, bd = maxDist;
      for (const b of barricades) {
        const d = Math.hypot(b.x - x, b.z - z);
        if (d < bd) { bd = d; best = b; }
      }
      return best;
    },
  };
}
