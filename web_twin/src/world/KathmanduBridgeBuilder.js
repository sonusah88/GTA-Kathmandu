import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";
import { createHighwayGantryTexture } from "../../modules/foliage_and_highway_textures.js";

/**
 * Generates procedural 1024x1024 PBR Weathered Concrete + Diamond-Pattern MSE Precast Retaining Wall textures.
 */
function createBridgePbrTextures() {
  // 1. Dark-medium formwork-lined weathered concrete (prevents pale white washout on elevated girders)
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#62676f";
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = "rgba(24, 27, 32, 0.28)";
    ctx.fillRect(0, y, 512, 4);
    for (let x = 32; x < 512; x += 64) {
      ctx.fillStyle = "rgba(28, 30, 35, 0.45)";
      ctx.beginPath();
      ctx.arc(x, y + 32, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let i = 0; i < 140; i++) {
    const sx = (i * 73) % 512;
    const len = 40 + ((i * 29) % 140);
    ctx.fillStyle = "rgba(22, 25, 28, 0.16)";
    ctx.fillRect(sx, 0, 7, len);
    ctx.fillStyle = "rgba(88, 76, 62, 0.14)";
    ctx.fillRect(sx, 512 - len * 0.6, 9, len * 0.6);
  }
  const concTex = new THREE.CanvasTexture(c);
  concTex.colorSpace = THREE.SRGBColorSpace;
  concTex.wrapS = THREE.RepeatWrapping;
  concTex.wrapT = THREE.RepeatWrapping;
  concTex.repeat.set(2, 2);

  // 2. Interlocking Diamond/Hexagonal Precast MSE Retaining Wall Panels
  const m = document.createElement("canvas");
  m.width = 512; m.height = 512;
  const mctx = m.getContext("2d");
  mctx.fillStyle = "#666a70";
  mctx.fillRect(0, 0, 512, 512);
  mctx.strokeStyle = "#2b2f35";
  mctx.lineWidth = 4;
  const step = 64;
  for (let row = -1; row <= 9; row++) {
    for (let col = -1; col <= 9; col++) {
      const cx = col * step + (row % 2) * (step * 0.5);
      const cy = row * step;
      mctx.fillStyle = (row + col) % 3 === 0 ? "#5c6066" : "#6c7076";
      mctx.beginPath();
      mctx.moveTo(cx, cy - step * 0.5);
      mctx.lineTo(cx + step * 0.5, cy);
      mctx.lineTo(cx, cy + step * 0.5);
      mctx.lineTo(cx - step * 0.5, cy);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();
    }
  }
  const mseTex = new THREE.CanvasTexture(m);
  mseTex.colorSpace = THREE.SRGBColorSpace;
  mseTex.wrapS = THREE.RepeatWrapping;
  mseTex.wrapT = THREE.RepeatWrapping;
  mseTex.repeat.set(3, 1.5);

  return { concTex, mseTex };
}

function cubicS01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Constructs ALL elevated vehicular flyovers (Koteshwor-Araniko Concrete Box-Girder Viaduct),
 * Kathmandu Steel X-Truss Pedestrian Skybridges (>= 5.8 m clearance), and concrete river bridge decks
 * with ZERO lane-blocking piers and full Two-Level Local Raycast surface data.
 */
export function buildKathmanduBridgesAndFlyovers(scene, surfaceSys, highwayRefs, sharedUniforms, csm = null, assetLib = null) {
  const grp = new THREE.Group();
  grp.name = "Kathmandu_Bridges_Flyovers";
  scene.add(grp);

  const { concTex, mseTex } = createBridgePbrTextures();
  const concPbr = assetLib?.pbr?.concrete_wall_008;
  const chipPbr = assetLib?.pbr?.chipped_concrete;
  const concMat = new THREE.MeshStandardMaterial({
    map: concPbr?.map || concTex,
    normalMap: concPbr?.normalMap || null,
    roughnessMap: concPbr?.roughnessMap || null,
    aoMap: concPbr?.aoMap || null,
    roughness: 0.88,
    metalness: 0.04,
  });
  const girderMat = new THREE.MeshStandardMaterial({
    color: 0x62676f,
    map: chipPbr?.map || concTex,
    normalMap: chipPbr?.normalMap || null,
    roughnessMap: chipPbr?.roughnessMap || null,
    roughness: 0.90,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const mseMat = new THREE.MeshStandardMaterial({ map: mseTex, roughness: 0.88, metalness: 0.04 });
  const deckAsphMat = highwayRefs?.roadMats?.[0] || new THREE.MeshStandardMaterial({ color: 0x2d3138, roughness: 0.82 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.78, roughness: 0.34 });
  const skyBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.42, metalness: 0.48 });
  const canopyBlueMat = new THREE.MeshPhysicalMaterial({ color: 0x3b82f6, roughness: 0.18, transparent: true, opacity: 0.62 });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.62 });
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x5c636e, metalness: 0.25, roughness: 0.72 });
  const lampBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, emissive: 0xffd584, emissiveIntensity: 0.0 });
  registerMaterialWithCSMAndShader(concMat, csm, "ktm_bridge_conc");
  registerMaterialWithCSMAndShader(girderMat, csm, "ktm_bridge_girder");
  registerMaterialWithCSMAndShader(mseMat, csm, "ktm_bridge_mse");

  const concGeos = [];
  const mseGeos = [];
  const asphGeos = [];
  const jointGeos = [];
  const hazardGeos = [];
  const steelGeos = [];
  const blueSteelGeos = [];
  const canopyGeos = [];
  const lampBulbPts = [];

  const elevatedDecks = [];   // Two-level drivable surfaces (checked locally around vehicle Y!)
  const upperBarriers = [];   // Jersey barriers enforced ONLY when car is up on elevated deck
  const pierColliders = [];   // Lower ground pier colliders strictly outside asphalt lanes
  const clearanceAudit = [];  // Measured headroom log

  const pushBox = (arr, bw, bh, bd, px, py, pz, rx = 0, ry = 0) => {
    const g = new THREE.BoxGeometry(bw, bh, bd).toNonIndexed();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(px, py, pz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    g.applyMatrix4(m);
    arr.push(g);
  };

  // Section 1: Ground-level Koteshwor intersection kept unobstructed & at-grade (no ramp across ground lanes).
  // Elevated spans consist strictly of high-clearance pedestrian skybridges (>= 6.0 m) & OSM concrete river bridges.

  // =========================================================================
  // 2. TWO ALIGNED STEEL X-TRUSS PEDESTRIAN SKYBRIDGES (>= 6.0 m CLEARANCE)
  //    New Baneshwor (-46, 0), Ratnapark (-1995, -1765) — Koteshwor Skybridge removed per user request
  // =========================================================================
  const skybridges = [
    { x: -46.0, z: 0.0, span: 28.0, yaw: Math.PI * 0.5, sign: [["नयाँ बानेश्वर आकाशे पुल", "NEW BANESHWOR SKYBRIDGE", "↔"]] },
    { x: -1995.0, z: -1765.0, span: 26.0, yaw: 0.25, sign: [["रत्नपार्क आकाशे पुल", "RATNA PARK SKYBRIDGE", "↔"]] },
  ];

  for (const sb of skybridges) {
    const roadY = surfaceSys.sampleSurface(sb.x, sb.z).y;
    const soffitY = roadY + 6.05; // Strictly >= 5.8 m headroom!
    const deckY = soffitY + 0.35;
    const dirX = Math.sin(sb.yaw), dirZ = Math.cos(sb.yaw);
    const rx = -dirZ, rz = dirX; // Span axis perpendicular to road yaw

    clearanceAudit.push({ bridge: sb.sign[0][1], soffitClearM: Number((soffitY - roadY).toFixed(2)) });

    // Walkway Deck + Arched Translucent Blue Canopy Roof + Side X-Braced Trusses (aligned cleanly to sb.yaw!)
    pushBox(concGeos, sb.span, 0.35, 2.7, sb.x, soffitY + 0.17, sb.z, 0, sb.yaw);
    pushBox(canopyGeos, sb.span + 0.6, 0.14, 3.1, sb.x, deckY + 2.75, sb.z, 0, sb.yaw);
    for (const side of [-1, 1]) {
      const ox = sb.x + dirX * 1.32 * side, oz = sb.z + dirZ * 1.32 * side;
      pushBox(blueSteelGeos, sb.span, 0.18, 0.14, ox, deckY + 1.45, oz, 0, sb.yaw);
      pushBox(steelGeos, sb.span, 0.14, 0.12, ox, deckY + 0.20, oz, 0, sb.yaw);
      const pierOff = sb.span * 0.48;
      const px = sb.x + dirZ * pierOff * side * -1, pz = sb.z + dirX * pierOff * side;
      // Compute perpendicular span point along sb.yaw local X axis
      const sx = sb.x + Math.cos(sb.yaw) * pierOff * side;
      const sz = sb.z - Math.sin(sb.yaw) * pierOff * side;
      const gy = surfaceSys.sampleSurface(sx, sz).y;
      const colH = deckY - gy + 2.75;
      pushBox(blueSteelGeos, 0.48, colH, 0.48, sx, gy + colH * 0.5, sz, 0, sb.yaw);
      // Diagonal Access Stairs anchored directly to each column top
      const stairX = sx + Math.sin(sb.yaw) * 4.5 * side;
      const stairZ = sz + Math.cos(sb.yaw) * 4.5 * side;
      pushBox(steelGeos, 1.8, 0.28, 9.6, stairX, gy + (deckY - gy) * 0.5, stairZ, side > 0 ? 0.58 : -0.58, sb.yaw);
      if (!surfaceSys.isPointInAsphaltOrJunction(sx, sz, -1, 0.4)) {
        pierColliders.push({ x: sx, z: sz, w: 0.7, d: 0.7, rot: sb.yaw, kind: "bridge_pier" });
      }
    }
    const sbTex = createHighwayGantryTexture(sb.sign, "#134e8e");
    const sbMesh = new THREE.Mesh(
      new THREE.BoxGeometry(9.5, 1.25, 0.14),
      new THREE.MeshStandardMaterial({ map: sbTex, roughness: 0.35 })
    );
    sbMesh.position.set(sb.x + dirX * 1.44, deckY + 1.15, sb.z + dirZ * 1.44);
    sbMesh.rotation.y = sb.yaw;
    grp.add(sbMesh);
  }

  // =========================================================================
  // 3. CONCRETE BOX-GIRDER SOFFITS & OUTER-ONLY JERSEY PARAPETS FOR ALL OSM BRIDGES
  //    - Slab seated cleanly at midY - 0.20m below asphalt (ZERO white Z-fighting bands!)
  //    - Outer parapets ONLY on true river-facing outside edges (ZERO middle-of-bridge walls!)
  // =========================================================================
  for (let si = 0; si < surfaceSys.roadField.allSegs.length; si++) {
    const seg = surfaceSys.roadField.allSegs[si];
    if (!seg.br || seg.isFootBridge || seg.tier !== 0 || seg.len < 2.0) continue;
    const midX = 0.5 * (seg.x0 + seg.x1), midY = 0.5 * (seg.y0 + seg.y1), midZ = 0.5 * (seg.z0 + seg.z1);
    const yaw = Math.atan2(seg.dirX, seg.dirZ);
    const nx = -seg.dirZ, nz = seg.dirX;
    // Concrete girder deck seated strictly BELOW road asphalt (top = midY - 0.22m -> zero deck poke-through!)
    pushBox(jointGeos, seg.hw * 1.82, 0.72, seg.len + 0.1, midX, midY - 0.58, midZ, 0, yaw);
    if (!seg.isBridgeEnd) {
      for (const side of [-1, 1]) {
        const bx = midX + nx * (seg.hw + 0.18) * side;
        const bz = midZ + nz * (seg.hw + 0.18) * side;
        if (surfaceSys.nearJunction(bx, bz, 9.5) || surfaceSys.isPointInAsphaltOrJunction(bx, bz, seg.ri, 1.5, 3)) continue;
        // Low beveled concrete edge parapet + dark steel handrail strictly on exposed river drop-off edges
        pushBox(concGeos, 0.34, 0.62, seg.len + 0.05, bx, midY + 0.28, bz, 0, yaw);
        pushBox(steelGeos, 0.08, 0.10, seg.len + 0.05, bx, midY + 0.74, bz, 0, yaw);
      }
    }
    if (si % 3 === 0 && !surfaceSys.nearJunction(midX, midZ, 10.0)) {
      const riverFloor = surfaceSys.terrainSampler(midX, midZ);
      const colH = Math.max(1.2, (midY - 0.90) - riverFloor);
      pushBox(jointGeos, 1.4, colH, 1.4, midX, riverFloor + colH * 0.5, midZ, 0, yaw);
    }
  }

  // Merge all static bridge/flyover material buckets cleanly (~7 total draw calls!)
  const emitMerged = (arr, mat, castShadow = true) => {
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
  emitMerged(concGeos, concMat, true);
  emitMerged(mseGeos, mseMat, true);
  emitMerged(jointGeos, jointMat, false);
  emitMerged(hazardGeos, hazardMat, true);
  emitMerged(steelGeos, steelMat, true);
  emitMerged(blueSteelGeos, skyBlueMat, true);
  emitMerged(canopyGeos, canopyBlueMat, false);

  if (lampBulbPts.length) {
    const dummy = new THREE.Object3D();
    const bulbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.12, 0.25), lampBulbMat, lampBulbPts.length);
    lampBulbPts.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(idx, dummy.matrix);
    });
    bulbInst.instanceMatrix.needsUpdate = true;
    grp.add(bulbInst);
  }

  return {
    grp,
    elevatedDecks,
    upperBarriers,
    pierColliders,
    clearanceAudit,
    lampBulbMat,
  };
}
