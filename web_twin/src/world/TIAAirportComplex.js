import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";
import { AirportPhysicsSystem } from "../physics/AirportPhysicsBuilder.js";

/**
 * Complete 1:1 Tribhuvan International Airport (VNKT / KTM) Architectural,
 * Landside Gate/Boulevard/Terminal, Parking, Hangar, Fuel Depot & Continuous Perimeter System.
 * Zero restricted interiors modeled — strictly public-facing & open-AIP visible architecture.
 */

function makeBilingualSignTex(line1, line2 = "", bgHex = "#102a5c", fgHex = "#ffffff", borderHex = "#ffd166", w = 1024, h = 256) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);
  if (borderHex) {
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = Math.max(4, Math.round(h * 0.04));
    ctx.strokeRect(8, 8, w - 16, h - 16);
  }
  ctx.fillStyle = fgHex;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (line2) {
    ctx.font = `700 ${Math.round(h * 0.27)}px "Inter", system-ui, sans-serif`;
    ctx.fillText(line1, w * 0.5, h * 0.36);
    ctx.font = `700 ${Math.round(h * 0.23)}px "Noto Sans Devanagari", sans-serif`;
    ctx.fillText(line2, w * 0.5, h * 0.72);
  } else {
    ctx.font = `800 ${Math.round(h * 0.38)}px "Inter", "Noto Sans Devanagari", sans-serif`;
    ctx.fillText(line1, w * 0.5, h * 0.52);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeBrickPBRTextures() {
  const diff = document.createElement("canvas");
  const norm = document.createElement("canvas");
  diff.width = norm.width = 512;
  diff.height = norm.height = 512;
  const dCtx = diff.getContext("2d");
  const nCtx = norm.getContext("2d");

  dCtx.fillStyle = "#b8afa3"; // mortar base
  dCtx.fillRect(0, 0, 512, 512);
  nCtx.fillStyle = "rgb(128,128,220)";
  nCtx.fillRect(0, 0, 512, 512);

  const brickH = 16, brickW = 42, mortar = 3;
  const rows = Math.floor(512 / brickH);
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (brickW * 0.5);
    for (let x = -brickW; x < 512 + brickW; x += brickW) {
      const h = ((r * 37 + x * 13) & 255) / 255;
      const rr = Math.round(150 + h * 36);
      const gg = Math.round(62 + h * 24);
      const bb = Math.round(44 + h * 18);
      dCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
      dCtx.fillRect(x + off + mortar * 0.5, r * brickH + mortar * 0.5, brickW - mortar, brickH - mortar);

      // Subtle beveled normal bump around brick edges
      nCtx.fillStyle = "rgb(128,128,255)";
      nCtx.fillRect(x + off + mortar, r * brickH + mortar, brickW - mortar * 2, brickH - mortar * 2);
      nCtx.fillStyle = "rgb(128,175,235)";
      nCtx.fillRect(x + off + mortar * 0.5, r * brickH + mortar * 0.5, brickW - mortar, 2);
    }
  }
  // Monsoon darkening streak gradient near eaves/ground
  const g = dCtx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "rgba(25,20,18,0.22)");
  g.addColorStop(0.25, "rgba(0,0,0,0)");
  g.addColorStop(0.85, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(22,18,15,0.34)");
  dCtx.fillStyle = g;
  dCtx.fillRect(0, 0, 512, 512);

  const map = new THREE.CanvasTexture(diff);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 3);
  map.anisotropy = 16;

  const normalMap = new THREE.CanvasTexture(norm);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(6, 3);
  normalMap.anisotropy = 8;

  return { map, normalMap };
}

function makeCheckeredTowerTex() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d");
  const cells = 8;
  const s = 256 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? "#dc2626" : "#f1f5f9";
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildTIAAirportComplex({
  scene = null,
  grp,
  fromRunwaySW,
  runwayElevationAtS,
  terrainSampler,
  rwyYaw,
  rampInfo,
  surfaceSys,
  csm,
  obstacleColliders,
  colliderGrid = null,
  assetLib,
}) {
  const { map: brickMap, normalMap: brickNorm } = makeBrickPBRTextures();
  const tiaBrickPbr = assetLib?.pbr?.brick_4;
  const tiaConcPbr = assetLib?.pbr?.concrete_wall_008;
  const tiaIronPbr = assetLib?.pbr?.corrugated_iron;
  const brickMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tiaBrickPbr?.map || brickMap,
    normalMap: tiaBrickPbr?.normalMap || brickNorm,
    roughnessMap: tiaBrickPbr?.roughnessMap || null,
    aoMap: tiaBrickPbr?.aoMap || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.78,
    metalness: 0.04,
  });
  const concMat = new THREE.MeshStandardMaterial({
    color: 0xd6d1c6,
    map: tiaConcPbr?.map || null,
    normalMap: tiaConcPbr?.normalMap || null,
    roughnessMap: tiaConcPbr?.roughnessMap || null,
    roughness: 0.82,
  });
  const beigeStoneMat = new THREE.MeshStandardMaterial({
    color: 0xc9bfa8,
    map: assetLib?.pbr?.beige_wall_001?.map || null,
    normalMap: assetLib?.pbr?.beige_wall_001?.normalMap || null,
    roughness: 0.76,
  });
  const darkSlateCanopyMat = new THREE.MeshStandardMaterial({
    color: 0x374352,
    map: tiaIronPbr?.map || null,
    normalMap: tiaIronPbr?.normalMap || null,
    roughness: 0.44,
    metalness: 0.56,
  });
  const tealRoofMat = new THREE.MeshStandardMaterial({
    color: 0x1e5c5e,
    map: tiaIronPbr?.map || null,
    normalMap: tiaIronPbr?.normalMap || null,
    roughness: 0.42,
    metalness: 0.35,
  });
  const maroonTrimMat = new THREE.MeshStandardMaterial({ color: 0x6b1d1d, roughness: 0.65, metalness: 0.12 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xdca532, roughness: 0.32, metalness: 0.76 });
  const crimsonBandMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.45, metalness: 0.15 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x122b3d,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.15,
  });
  const silverMetalMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.36, metalness: 0.72 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.46, metalness: 0.68 });
  const blueBoothMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.25 });
  const yellowRailMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38, metalness: 0.35 });
  const whiteTankMat = new THREE.MeshStandardMaterial({ color: 0xe2e6eb, roughness: 0.45, metalness: 0.28 });
  const greenCanopyMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 });
  const redCanopyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });

  for (const [k, m] of Object.entries({
    brickMat, concMat, beigeStoneMat, darkSlateCanopyMat, tealRoofMat,
    maroonTrimMat, goldMat, crimsonBandMat, glassMat, silverMetalMat, steelMat, whiteTankMat, yellowRailMat,
  })) {
    registerMaterialWithCSMAndShader(m, csm, `tia_comp_${k}`);
  }

  const nightEmissiveMats = [];
  const registerEmissive = (mat, dayI = 0.05, nightI = 1.65) => {
    nightEmissiveMats.push({ mat, dayI, nightI });
    mat.emissiveIntensity = dayI;
  };

  // Pre-rotated arched canopy geometry: +Y is strictly upward arch rise!
  const makeArchedRoofGeo = (spanW, lenZ, archH, segs = 12) => {
    const r = Math.max(0.5, spanW * 0.5);
    const g = new THREE.CylinderGeometry(r, r, lenZ, segs, 1, false, -Math.PI * 0.5, Math.PI);
    g.rotateX(-Math.PI * 0.5);
    g.scale(1.0, archH / r, 1.0);
    return g;
  };

  const staticRoot = new THREE.Group();
  grp.add(staticRoot);

  const airportPhys = new AirportPhysicsSystem({
    scene,
    grp,
    surfaceSys,
    colliderGrid,
    fromRunwaySW,
    runwayElevationAtS,
    terrainSampler,
    rwyYaw,
  });
  const upperBarriers = [];
  const upperDecksGeo = [];

  // Helper to orient an asset at (s, w) with yaw offset relative to rwyYaw
  const placeSW = (obj, s, w, yOverride = null, yawOff = 0) => {
    const p = fromRunwaySW(s, w);
    const y = yOverride !== null ? yOverride : runwayElevationAtS(s);
    obj.position.set(p.x, y, p.z);
    obj.rotation.y = rwyYaw + yawOff;
    staticRoot.add(obj);
    return { p, y };
  };
  const swWorldXZ = (s, w, lx, lz) => {
    const c = Math.cos(rwyYaw), sn = Math.sin(rwyYaw);
    const p = fromRunwaySW(s, w);
    return { x: p.x + lx * c + lz * sn, z: p.z - lx * sn + lz * c };
  };

  // =========================================================================
  // 1. ICONIC TIA "GOLDEN GATE" ENTRANCE (Sinamangal Ring Road Junction)
  // =========================================================================
  const rDx = rampInfo.x1 - rampInfo.x0;
  const rDz = rampInfo.z1 - rampInfo.z0;
  const rLen = Math.hypot(rDx, rDz) || 1;
  const rUx = rDx / rLen, rUz = rDz / rLen;
  const rYaw = Math.atan2(rUx, rUz);

  const gateGrp = new THREE.Group();
  const gateDist = 16.0;
  const gx = rampInfo.x0 + rUx * gateDist;
  const gz = rampInfo.z0 + rUz * gateDist;
  const gy = terrainSampler(gx, gz) + 0.02;
  gateGrp.position.set(gx, gy, gz);
  gateGrp.rotation.y = rYaw;

  // 4 Massive Terracotta-Red Circular Columns (paired on each flank) + Stepped Red Pedestals + Golden Kalash Finials
  for (const sx of [-10.2, 10.2]) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 5.2), brickMat);
    ped.position.set(sx, 0.67, 0);
    ped.castShadow = true;
    gateGrp.add(ped);
    for (const sz of [-1.45, 1.45]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 6.4, 14), brickMat);
      col.position.set(sx, 4.45, sz);
      col.castShadow = true;
      gateGrp.add(col);
      const kalash = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), goldMat);
      kalash.position.set(sx, 8.0, sz);
      gateGrp.add(kalash);
    }
    // Flared Dark Maroon-Brown Nepalese Pagoda Side Eaves
    const eave = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.8, 4), maroonTrimMat);
    eave.rotation.y = Math.PI * 0.25;
    eave.position.set(sx + Math.sign(sx) * 0.9, 8.6, 0);
    eave.castShadow = true;
    gateGrp.add(eave);
  }
  // Central Golden-Ochre Arched Lintel + Gilded Pagoda Tiered Gajur Spire + Bilingual Fascia (>= 6.6 m clearance!)
  const mainLintel = new THREE.Mesh(new THREE.BoxGeometry(23.5, 2.1, 3.8), goldMat);
  mainLintel.position.set(0, 7.85, 0);
  mainLintel.castShadow = true;
  gateGrp.add(mainLintel);
  for (let tier = 0; tier < 3; tier++) {
    const wT = 9.0 - tier * 2.5;
    const roofT = new THREE.Mesh(new THREE.ConeGeometry(wT, 1.35, 4), goldMat);
    roofT.rotation.y = Math.PI * 0.25;
    roofT.position.set(0, 9.55 + tier * 1.05, 0);
    gateGrp.add(roofT);
  }
  const gajurPinnacle = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.6, 8), goldMat);
  gajurPinnacle.position.set(0, 13.0, 0);
  gateGrp.add(gajurPinnacle);

  const gateSignTex = makeBilingualSignTex("TRIBHUVAN INTERNATIONAL AIRPORT", "त्रिभुवन अन्तर्राष्ट्रिय विमानस्थल", "#8c5b10", "#fff8dc", "#ffd166", 1024, 256);
  const gateSignMat = new THREE.MeshStandardMaterial({ map: gateSignTex, roughness: 0.32, emissive: 0xffffff, emissiveMap: gateSignTex });
  registerEmissive(gateSignMat, 0.14, 1.45);
  for (const sgn of [-1, 1]) {
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(17.2, 1.85), gateSignMat);
    plaque.position.set(0, 7.85, sgn * 1.94);
    if (sgn < 0) plaque.rotation.y = Math.PI;
    gateGrp.add(plaque);
  }
  // Blue Security Check Booth next to Left Entrance Pillar + Speed-Bump Rumble Strips
  const secBooth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, 2.4), blueBoothMat);
  secBooth.position.set(-7.6, 1.25, 0);
  secBooth.castShadow = true;
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 2.8), silverMetalMat);
  boothRoof.position.set(-7.6, 2.6, 0);
  const rumble = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.08, 0.55), yellowRailMat);
  rumble.position.set(0, 0.04, 1.6);
  gateGrp.add(secBooth, boothRoof, rumble);
  staticRoot.add(gateGrp);
  obstacleColliders.push({ x: gx - (rUz) * 10.2, z: gz + (rUx) * 10.2, r: 1.75, kind: "pillar" });
  obstacleColliders.push({ x: gx + (rUz) * 10.2, z: gz - (rUx) * 10.2, r: 1.75, kind: "pillar" });
  // Overhead Golden Gate Lintel (hollow >= 6.4 m headroom underneath!)
  upperBarriers.push({ x: gx, z: gz, w: 23.5, d: 3.8, rot: rYaw, minY: gy + 6.4, maxY: gy + 14.0, kind: "overhead_gate" });

  // Approach Boulevard Median Planters (Yellow-Black stripes + spaced Shrubs + Flags + Sajha Airport Bus Stop)
  const bouMedMat = new THREE.MeshStandardMaterial({ color: 0xd9a938, roughness: 0.72 });
  const nBlvd = 9;
  for (let i = 1; i < nBlvd; i++) {
    const u = (i + 0.3) / (nBlvd + 0.5);
    const bx = THREE.MathUtils.lerp(rampInfo.x0, rampInfo.x1, u);
    const bz = THREE.MathUtils.lerp(rampInfo.z0, rampInfo.z1, u);
    const by = terrainSampler(bx, bz);
    const med = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 16.0), i % 2 === 0 ? bouMedMat : steelMat);
    med.position.set(bx, by + 0.21, bz);
    med.rotation.y = rYaw;
    staticRoot.add(med);
    if (i === 4) {
      // Sajha Yatayat Airport Bus Shelter on inbound shoulder
      const bs = new THREE.Group();
      const sX = bx + (-rUz) * 8.6, sZ = bz + (rUx) * 8.6;
      bs.position.set(sX, terrainSampler(sX, sZ), sZ);
      bs.rotation.y = rYaw;
      const shRoof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 7.5), greenCanopyMat);
      shRoof.position.y = 2.75;
      const shBack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 7.2), steelMat);
      shBack.position.set(-0.95, 1.35, 0);
      bs.add(shRoof, shBack);
      staticRoot.add(bs);
    }
  }

  // =========================================================================
  // 2. CENTRAL ROUNDABOUT & "Welcome to TIA" LANDSCAPED PLAZA (s=1675, w=-246, +23.5m)
  // =========================================================================
  const rbtCenterS = 1675, rbtCenterW = -246;
  const rbtGrp = new THREE.Group();
  const rbtY = 23.5; // Verified 1,331.5 m AMSL
  placeSW(rbtGrp, rbtCenterS, rbtCenterW, rbtY, 0);

  const rbtLawn = new THREE.Mesh(new THREE.CylinderGeometry(13.8, 14.4, 0.45, 28), new THREE.MeshStandardMaterial({ color: 0x3b6e28, roughness: 0.92 }));
  rbtLawn.position.y = 0.22;
  rbtLawn.receiveShadow = true;
  const rbtBrickRing = new THREE.Mesh(new THREE.CylinderGeometry(14.6, 14.8, 0.35, 28), brickMat);
  rbtBrickRing.position.y = 0.16;
  rbtGrp.add(rbtBrickRing, rbtLawn);

  // Circle of Ceremonial Colorful Flags + Central Nepali National Flag Pole
  const flagCols = [0xdc143c, 0xfacc15, 0x2563eb, 0x16a34a, 0xf8fafc];
  for (let f = 0; f < 10; f++) {
    const a = (f / 10) * Math.PI * 2;
    const fx = Math.cos(a) * 10.6, fz = Math.sin(a) * 10.6;
    const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.2, 6), silverMetalMat);
    fp.position.set(fx, 3.1, fz);
    const fb = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 2.2), new THREE.MeshStandardMaterial({ color: flagCols[f % flagCols.length], side: THREE.DoubleSide, roughness: 0.6 }));
    fb.position.set(fx + 0.45, 4.6, fz);
    fb.rotation.y = a;
    rbtGrp.add(fp, fb);
  }
  const centerMast = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 11.5, 8), silverMetalMat);
  centerMast.position.y = 5.75;
  rbtGrp.add(centerMast);
  if (assetLib?.models?.ktm_maple_tree) {
    for (let k = 0; k < 4; k++) {
      const ca = (k * Math.PI) / 2 + 0.4;
      const sh = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.8, 8), new THREE.MeshStandardMaterial({ color: 0x2f5e24, roughness: 0.88 }));
      sh.position.set(Math.cos(ca) * 6.5, 1.5, Math.sin(ca) * 6.5);
      rbtGrp.add(sh);
    }
  }

  // Iconic Navy-Blue "Welcome to TIA" Sign on Stepped Brick Planter Wall
  const welWall = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.15, 1.2), brickMat);
  welWall.position.set(0, 0.85, 12.2);
  const welTex = makeBilingualSignTex("Welcome to TIA", "त्रिभुवन अन्तर्राष्ट्रिय विमानस्थलमा स्वागत छ", "#0b2253", "#ffffff", "#ffffff", 1024, 256);
  const welMat = new THREE.MeshStandardMaterial({ map: welTex, roughness: 0.28, emissive: 0xffffff, emissiveMap: welTex });
  registerEmissive(welMat, 0.15, 1.5);
  const welBoard = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.65, 0.22), welMat);
  welBoard.position.set(0, 2.25, 12.2);
  rbtGrp.add(welWall, welBoard);
  obstacleColliders.push({ x: fromRunwaySW(rbtCenterS, rbtCenterW).x, z: fromRunwaySW(rbtCenterS, rbtCenterW).z, r: 14.2, kind: "mandala" });

  // Green Overhead Directional Gantry beside Roundabout
  const gntGrp = new THREE.Group();
  placeSW(gntGrp, 1712, -238, rbtY, 0);
  const gPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.8, 8), silverMetalMat);
  gPostL.position.set(-7.5, 3.4, 0);
  const gPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.8, 8), silverMetalMat);
  gPostR.position.set(7.5, 3.4, 0);
  const gTex = makeBilingualSignTex("← Domestic Terminal   |   ↑ Intl Departure   |   ↓ Exit & Parking", "← आन्तरिक टर्मिनल   |   ↑ अन्तर्राष्ट्रिय प्रस्थान   |   ↓ निकास", "#166534", "#ffffff", "#ffffff", 1024, 192);
  const gBoard = new THREE.Mesh(new THREE.BoxGeometry(13.8, 2.2, 0.25), new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.35 }));
  gBoard.position.set(0, 6.1, 0);
  gntGrp.add(gPostL, gPostR, gBoard);

  // =========================================================================
  // 3. MAIN INTERNATIONAL TERMINAL COMPLEX (s=1665..1855, w=-205..-168, +23.5m)
  // =========================================================================
  const intlGrp = new THREE.Group();
  const intlAnchor = placeSW(intlGrp, 1763, -184, rbtY, 0);
  // A) 3-Story Exposed Red-Brick Operations & Admin Wing (with PBR normal-mapped brick + ribbon windows)
  const adminWing = new THREE.Mesh(new THREE.BoxGeometry(34, 14.5, 118), brickMat);
  adminWing.position.set(0, 7.25, 12);
  adminWing.castShadow = true; adminWing.receiveShadow = true;
  intlGrp.add(adminWing);
  for (let fl = 0; fl < 3; fl++) {
    const winRibbon = new THREE.Mesh(new THREE.BoxGeometry(34.5, 2.1, 108), glassMat);
    winRibbon.position.set(0, 3.4 + fl * 4.2, 12);
    intlGrp.add(winRibbon);
  }
  for (let pZ = -42; pZ <= 66; pZ += 18) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(35.2, 14.8, 2.2), brickMat);
    pilaster.position.set(0, 7.4, pZ);
    intlGrp.add(pilaster);
  }
  // Giant 3D White-and-Blue Roof Fascia Lettering
  const intlFasciaTex = makeBilingualSignTex("TRIBHUVAN INTERNATIONAL AIRPORT", "त्रिभुवन अन्तर्राष्ट्रिय विमानस्थल", "#12346b", "#ffffff", "#60a5fa", 1024, 192);
  const intlFasciaMat = new THREE.MeshStandardMaterial({ map: intlFasciaTex, roughness: 0.30, emissive: 0xffffff, emissiveMap: intlFasciaTex });
  registerEmissive(intlFasciaMat, 0.14, 1.45);
  const intlFascia = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.0, 56), intlFasciaMat);
  intlFascia.position.set(-17.3, 15.8, 12);
  intlGrp.add(intlFascia);

  // B) Traditional Stepped Slanted Red-Brick International Departure Hall (South Wing)
  for (let step = 0; step < 3; step++) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(30 - step * 5.2, 3.8, 52 - step * 4.5), brickMat);
    sb.position.set(0, 2.0 + step * 3.8, -68);
    sb.castShadow = true; sb.receiveShadow = true;
    const eaves = new THREE.Mesh(new THREE.BoxGeometry(32.5 - step * 5.2, 0.55, 55 - step * 4.5), maroonTrimMat);
    eaves.position.set(0, 3.95 + step * 3.8, -68);
    intlGrp.add(sb, eaves);
  }
  const depSignTex = makeBilingualSignTex("INTERNATIONAL DEPARTURE", "अन्तर्राष्ट्रिय प्रस्थान", "#0f2e63", "#ffffff", "#ffd166", 1024, 192);
  const depSign = new THREE.Mesh(new THREE.PlaneGeometry(24, 2.2), new THREE.MeshStandardMaterial({ map: depSignTex, roughness: 0.3 }));
  depSign.position.set(-15.5, 5.2, -68);
  depSign.rotation.y = -Math.PI * 0.5;
  intlGrp.add(depSign);

  // C) Sweeping Sleek Arched Dark-Slate Steel Departure Forecourt Canopy on Heavy Brick Columns
  const canopyArc = new THREE.Mesh(makeArchedRoofGeo(20.0, 178, 2.4, 12), darkSlateCanopyMat);
  canopyArc.position.set(-24.2, 7.5, -12);
  canopyArc.castShadow = true;
  intlGrp.add(canopyArc);
  const canopyFasciaEdge = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.55, 178), darkSlateCanopyMat);
  canopyFasciaEdge.position.set(-24.2, 7.4, -12);
  intlGrp.add(canopyFasciaEdge);
  for (let cz = -92; cz <= 70; cz += 20) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, 7.8, 1.15), brickMat);
    col.position.set(-18.2, 3.9, cz);
    col.castShadow = true;
    intlGrp.add(col);
    const colW = swWorldXZ(1763, -184, -18.2, cz);
    obstacleColliders.push({ x: colW.x, z: colW.z, r: 0.72, kind: "pillar" });
  }
  // Overhead International Departure Canopy Deck (hollow >= 6.0 m clearance beneath!)
  const intlCanopyW = swWorldXZ(1763, -184, -24.2, -12);
  upperBarriers.push({ x: intlCanopyW.x, z: intlCanopyW.z, w: 20.0, d: 178, rot: rwyYaw, minY: rbtY + 6.0, maxY: rbtY + 12.0, kind: "canopy_roof" });
  // Warm Recessed Canopy Downlight Strips (glow at night!)
  const canopyGlowMat = new THREE.MeshStandardMaterial({ color: 0xfff5d6, emissive: 0xffd584 });
  registerEmissive(canopyGlowMat, 0.05, 2.2);
  const canopyStrip = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 164), canopyGlowMat);
  canopyStrip.rotation.x = Math.PI * 0.5;
  canopyStrip.position.set(-24.2, 7.18, -12);
  intlGrp.add(canopyStrip);

  // D) Iconic Octagonal Air Traffic Control (ATC) Tower Rising Directly Above Brick Wing!
  const atcGrp = new THREE.Group();
  placeSW(atcGrp, 1685, -172, rbtY, 0);
  const atcShaft = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 5.4, 30, 8), concMat);
  atcShaft.position.y = 15;
  const atcBand = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.2, 2.6, 8), crimsonBandMat);
  atcBand.position.y = 30.8;
  const atcCab = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 6.4, 4.4, 8), glassMat);
  atcCab.position.y = 34.3;
  const atcObs = new THREE.Mesh(new THREE.CylinderGeometry(8.1, 7.8, 0.9, 12), concMat);
  atcObs.position.y = 36.8;
  const atcDome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8), whiteTankMat);
  atcDome.position.y = 38.6;
  const atcMast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 6.2, 6), crimsonBandMat);
  atcMast.position.y = 40.5;
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x4ade80, emissiveIntensity: 2.6 });
  const atcBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), beaconMat);
  atcBeacon.position.set(0, 43.8, 0);
  [atcShaft, atcBand, atcCab, atcObs, atcDome, atcMast].forEach((m) => { m.castShadow = true; atcGrp.add(m); });
  atcBeacon.position.set(atcGrp.position.x, atcGrp.position.y + 43.8, atcGrp.position.z);
  grp.add(atcBeacon);

  // Main International Terminal solid building behind canopy columns (never blocks departure driveway!)
  const intlTermBack = swWorldXZ(1763, -184, 1.5, 0);
  obstacleColliders.push({ x: intlTermBack.x, z: intlTermBack.z, w: 30, d: 185, rot: rwyYaw, kind: "landmark" });

  // =========================================================================
  // 4. LOWER MULTI-LEVEL / UNDERGROUND PARKING, ARRIVALS "DELUXE HALL" & SWOOPING EXIT ARCH
  // =========================================================================
  const arrGrp = new THREE.Group();
  const arrY = 17.0; // 1,325.0 m AMSL
  const arrAnchor = placeSW(arrGrp, 1555, -238, arrY, 0);

  // Modern International Arrivals Exit Building ("DELUXE HALL" / "SUPERIOR HALL")
  const arrBody = new THREE.Mesh(new THREE.BoxGeometry(22, 8.2, 74), beigeStoneMat);
  arrBody.position.set(8, 4.1, 0);
  arrBody.castShadow = true;
  const arrGlass = new THREE.Mesh(new THREE.BoxGeometry(22.6, 5.4, 68), glassMat);
  arrGlass.position.set(8, 3.2, 0);
  const arrVault = new THREE.Mesh(makeArchedRoofGeo(24.0, 76, 3.6, 12), silverMetalMat);
  arrVault.position.set(8, 8.1, 0);
  arrGrp.add(arrBody, arrGlass, arrVault);

  const arrTex = makeBilingualSignTex("INTERNATIONAL ARRIVALS  •  DELUXE HALL  •  SUPERIOR HALL", "अन्तर्राष्ट्रिय आगमन कक्ष", "#6b1d1d", "#ffffff", "#ffd166", 1024, 192);
  const arrBanner = new THREE.Mesh(new THREE.PlaneGeometry(52, 2.0), new THREE.MeshStandardMaterial({ map: arrTex, roughness: 0.32 }));
  arrBanner.position.set(-3.4, 7.2, 0);
  arrBanner.rotation.y = -Math.PI * 0.5;
  arrGrp.add(arrBanner);

  // Red-and-Green Corrugated Arched Underground Parking Ramp Canopies
  for (let pk = 0; pk < 2; pk++) {
    const pz = -18 + pk * 32;
    const canopyMesh = new THREE.Mesh(
      makeArchedRoofGeo(7.6, 18, 2.4, 10),
      pk === 0 ? redCanopyMat : greenCanopyMat
    );
    canopyMesh.rotation.y = Math.PI * 0.5;
    canopyMesh.position.set(-14, 2.8, pz);
    canopyMesh.castShadow = true;
    arrGrp.add(canopyMesh);
  }
  // Underground / Multi-Level Parking Concrete Ceiling Slab (+4.0 m clear headroom above Lower Arrivals!)
  const pkSlab = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.45, 72), concMat);
  pkSlab.position.set(-16.5, 4.15, 0);
  pkSlab.castShadow = true;
  pkSlab.receiveShadow = true;
  arrGrp.add(pkSlab);
  pkSlab.updateMatrixWorld(true);
  const deckGeo = pkSlab.geometry.toNonIndexed();
  deckGeo.translate(-16.5, 4.15, 0);
  deckGeo.rotateY(rwyYaw);
  deckGeo.translate(arrAnchor.p.x, arrY, arrAnchor.p.z);
  upperDecksGeo.push(deckGeo);
  for (const psZ of [-28, -10, 8, 26]) {
    for (const psX of [-24.5, -8.5]) {
      const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 4.0, 10), concMat);
      pCol.position.set(psX, 2.0, psZ);
      pCol.castShadow = true;
      arrGrp.add(pCol);
      const colWorld = swWorldXZ(1555, -238, psX, psZ);
      obstacleColliders.push({ x: colWorld.x, z: colWorld.z, r: 0.54, kind: "pillar", minY: arrY - 0.5, maxY: arrY + 4.0 });
    }
  }
  const arrBldgWorld = swWorldXZ(1555, -238, 8, 0);
  obstacleColliders.push({ x: arrBldgWorld.x, z: arrBldgWorld.z, w: 22, d: 74, rot: rwyYaw, kind: "landmark" });

  // Sloped Descent Retaining Wall with Weep Holes (between Upper Departure +23.5m & Lower Arrivals +17.0m)
  const retWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, 85), concMat);
  const retWAnchor = placeSW(retWall, 1618, -220, 19.2, 0.14);
  obstacleColliders.push({ x: retWAnchor.p.x, z: retWAnchor.p.z, w: 1.4, d: 85, rot: rwyYaw + 0.14, kind: "concrete_divider", minY: arrY - 1.5, maxY: arrY + 6.0 });

  // Iconic Swooping Twin-Leg Concave Pointed Exit Arch Gate (rejoining Sinamangal Ring Road at s=1498, w=-226!)
  const exArchGrp = new THREE.Group();
  const exY = terrainSampler(fromRunwaySW(1498, -226).x, fromRunwaySW(1498, -226).z);
  const exAnchor = placeSW(exArchGrp, 1498, -226, exY, 0.52);
  for (const sx of [-7.8, 7.8]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 9.8, 8), beigeStoneMat);
    leg.position.set(sx * 0.72, 4.7, 0);
    leg.rotation.z = Math.sign(sx) * 0.36;
    leg.castShadow = true;
    const gPav = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 2.8), brickMat);
    gPav.position.set(sx * 1.18, 1.3, 0);
    const gRoof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.2, 4), maroonTrimMat);
    gRoof.rotation.y = Math.PI * 0.25;
    gRoof.position.set(sx * 1.18, 3.1, 0);
    exArchGrp.add(leg, gPav, gRoof);
    const exLegC = Math.cos(rwyYaw + 0.52), exLegS = Math.sin(rwyYaw + 0.52);
    obstacleColliders.push({ x: exAnchor.p.x + sx * 1.18 * exLegC, z: exAnchor.p.z - sx * 1.18 * exLegS, r: 1.8, kind: "pillar" });
  }
  upperBarriers.push({ x: exAnchor.p.x, z: exAnchor.p.z, w: 18.0, d: 3.4, rot: rwyYaw + 0.52, minY: exY + 6.2, maxY: exY + 13.0, kind: "overhead_gate" });
  const exPinnacle = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.4, 4), beigeStoneMat);
  exPinnacle.rotation.y = Math.PI * 0.25;
  exPinnacle.position.set(0, 10.2, 0);
  exArchGrp.add(exPinnacle);

  // =========================================================================
  // 5. DOMESTIC TERMINAL COMPLEX, WATER TOWER & KANTIPUR CAFE (s=2120..2285, +26.0m)
  // =========================================================================
  const domY = 26.0; // 1,334.0 m AMSL
  // Iconic Checkered Red-and-White Elevated Water Tank Tower (s=1975, w=-226)
  const wtGrp = new THREE.Group();
  placeSW(wtGrp, 1975, -226, runwayElevationAtS(1975), 0);
  const wtShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 16, 10), concMat);
  wtShaft.position.y = 8;
  const wtTank = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.2, 5.2, 16), new THREE.MeshStandardMaterial({ map: makeCheckeredTowerTex(), roughness: 0.55 }));
  wtTank.position.y = 18.2;
  wtTank.castShadow = true;
  wtGrp.add(wtShaft, wtTank);

  // Domestic Arrivals & Departure Buildings (Curved Teal Roof Canopy over Red-Brick Pillars)
  const domGrp = new THREE.Group();
  const domAnchor = placeSW(domGrp, 2195, -196, domY, 0);
  const domMain = new THREE.Mesh(new THREE.BoxGeometry(24, 9.6, 98), beigeStoneMat);
  domMain.position.set(0, 4.8, 0);
  domMain.castShadow = true;
  const domGlass = new THREE.Mesh(new THREE.BoxGeometry(24.6, 5.2, 90), glassMat);
  domGlass.position.set(0, 3.6, 0);
  const domTealRoof = new THREE.Mesh(makeArchedRoofGeo(31.0, 108, 3.4, 12), tealRoofMat);
  domTealRoof.position.set(-2.5, 9.6, 0);
  domTealRoof.castShadow = true;
  domGrp.add(domMain, domGlass, domTealRoof);

  for (let dz = -44; dz <= 44; dz += 14.5) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 9.4, 0.95), brickMat);
    col.position.set(-14.5, 4.7, dz);
    col.castShadow = true;
    domGrp.add(col);
  }
  const domArrTex = makeBilingualSignTex("DOMESTIC ARRIVALS", "आन्तरिक आगमन", "#134e4a", "#ffffff", "#5eead4", 1024, 192);
  const domDepTex = makeBilingualSignTex("DOMESTIC DEPARTURE", "आन्तरिक प्रस्थान भवन", "#134e4a", "#ffffff", "#5eead4", 1024, 192);
  const dSignA = new THREE.Mesh(new THREE.PlaneGeometry(24, 2.2), new THREE.MeshStandardMaterial({ map: domArrTex }));
  dSignA.position.set(-15.2, 8.6, -24); dSignA.rotation.y = -Math.PI * 0.5;
  const dSignD = new THREE.Mesh(new THREE.PlaneGeometry(26, 2.2), new THREE.MeshStandardMaterial({ map: domDepTex }));
  dSignD.position.set(-15.2, 8.6, 24); dSignD.rotation.y = -Math.PI * 0.5;
  domGrp.add(dSignA, dSignD);

  // White Covered Pedestrian Walkway Canopy & Kantipur Cafe Brick Eatery
  const walkCanopy = new THREE.Mesh(makeArchedRoofGeo(4.4, 72, 1.15, 10), whiteTankMat);
  walkCanopy.position.set(-22, 3.0, 0);
  const kantipurCafe = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 16), brickMat);
  kantipurCafe.position.set(-34, 2.1, -38);
  domGrp.add(walkCanopy, kantipurCafe);
  obstacleColliders.push({ x: domAnchor.p.x, z: domAnchor.p.z, w: 26, d: 102, rot: rwyYaw, kind: "landmark" });

  // =========================================================================
  // 6. SUPPORTING AIRSIDE INFRASTRUCTURE: EAST HANGARS, ARFF FIRE STATION, NOC FUEL DEPOT & CAAN HQ
  // =========================================================================
  // A) True Hollow 3-Wall + Arched Roof Open-Front Airline Hangars (Nepal Airlines, Buddha Air, Yeti, Shree) at w = +178
  // West doorway (toward w=+158) is 100% OPEN (>= 13.2m headroom) so player SUV or KTM-ATR72 taxis cleanly inside!
  for (let hi = 0; hi < 4; hi++) {
    const hs = 1580 + hi * 125;
    const hGrp = new THREE.Group();
    const ha = placeSW(hGrp, hs, 178, null, 0);
    const wallMat = hi % 2 === 0 ? silverMetalMat : beigeStoneMat;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 13.5, 58), wallMat);
    backWall.position.set(-17.3, 6.75, 0);
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(36, 13.5, 1.4), wallMat);
    northWall.position.set(0, 6.75, 28.3);
    const southWall = new THREE.Mesh(new THREE.BoxGeometry(36, 13.5, 1.4), wallMat);
    southWall.position.set(0, 6.75, -28.3);
    const floorApron = new THREE.Mesh(new THREE.BoxGeometry(35, 0.08, 56), concMat);
    floorApron.position.set(0, 0.04, 0);
    const hArch = new THREE.Mesh(makeArchedRoofGeo(37.0, 59, 4.2, 12), tealRoofMat);
    hArch.position.y = 13.4;
    backWall.castShadow = northWall.castShadow = southWall.castShadow = hArch.castShadow = true;
    hGrp.add(backWall, northWall, southWall, floorApron, hArch);

    const bwW = swWorldXZ(hs, 178, -17.3, 0);
    const nwW = swWorldXZ(hs, 178, 0, 28.3);
    const swW = swWorldXZ(hs, 178, 0, -28.3);
    obstacleColliders.push({ x: bwW.x, z: bwW.z, w: 1.8, d: 58, rot: rwyYaw, kind: "hangar_wall" });
    obstacleColliders.push({ x: nwW.x, z: nwW.z, w: 36, d: 1.8, rot: rwyYaw, kind: "hangar_wall" });
    obstacleColliders.push({ x: swW.x, z: swW.z, w: 36, d: 1.8, rot: rwyYaw, kind: "hangar_wall" });
    upperBarriers.push({ x: ha.p.x, z: ha.p.z, w: 36, d: 58, rot: rwyYaw, minY: ha.y + 13.2, maxY: ha.y + 19.0, kind: "hangar_roof" });
  }

  // B) ARFF Red-and-White Fire Station (East side mid-runway, s=1320, w=+152)
  const arffGrp = new THREE.Group();
  const arffA = placeSW(arffGrp, 1320, 152, null, 0);
  const arffBody = new THREE.Mesh(new THREE.BoxGeometry(22, 7.2, 34), whiteTankMat);
  arffBody.position.y = 3.6;
  const arffStripe = new THREE.Mesh(new THREE.BoxGeometry(22.4, 2.0, 34.4), crimsonBandMat);
  arffStripe.position.y = 6.2;
  const fireTruck1 = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.3, 9.2), crimsonBandMat);
  fireTruck1.position.set(-16, 1.65, -6);
  arffGrp.add(arffBody, arffStripe, fireTruck1);
  obstacleColliders.push({ x: arffA.p.x, z: arffA.p.z, w: 22.4, d: 34.4, rot: rwyYaw, kind: "landmark" });
  const ftWorld = swWorldXZ(1320, 152, -16, -6);
  obstacleColliders.push({ x: ftWorld.x, z: ftWorld.z, w: 3.2, d: 9.4, rot: rwyYaw, kind: "fire_truck" });

  // C) NOC Aviation Jet Fuel Storage Tanks & Blue-Silver Cargo Sheds (Southwest Flank s=960..1220, w=-202..-186)
  const nocGrp = new THREE.Group();
  const nocA = placeSW(nocGrp, 1085, -196, null, 0);
  for (let ti = 0; ti < 6; ti++) {
    const txL = (ti % 2) * 11 - 5.5;
    const tzL = Math.floor(ti / 2) * 12 - 12;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 9.2, 14), whiteTankMat);
    tank.position.set(txL, 4.6, tzL);
    tank.castShadow = true;
    nocGrp.add(tank);
    const tw = swWorldXZ(1085, -196, txL, tzL);
    obstacleColliders.push({ x: tw.x, z: tw.z, r: 4.6, kind: "noc_fuel_tank" });
  }
  for (let ci = 0; ci < 3; ci++) {
    const czL = -75 - ci * 44;
    const shed = new THREE.Mesh(new THREE.BoxGeometry(16, 7.4, 38), blueBoothMat);
    shed.position.set(-2, 3.7, czL);
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.7, 39), silverMetalMat);
    shedRoof.position.set(-2, 7.6, czL);
    nocGrp.add(shed, shedRoof);
    const cw = swWorldXZ(1085, -196, -2, czL);
    obstacleColliders.push({ x: cw.x, z: cw.z, w: 16.5, d: 38.5, rot: rwyYaw, kind: "landmark" });
  }

  // D) CAAN Headquarters (27.69795, 85.35455 -> s=1637.2, w=-341.9)
  const caanGrp = new THREE.Group();
  const caanY = terrainSampler(1850.63, -818.47);
  caanGrp.position.set(1850.63, caanY, -818.47);
  caanGrp.rotation.y = rwyYaw;
  const caanMain = new THREE.Mesh(new THREE.BoxGeometry(28, 16, 44), concMat);
  caanMain.position.y = 8;
  const caanGlass = new THREE.Mesh(new THREE.BoxGeometry(28.6, 11, 38), glassMat);
  caanGlass.position.y = 9.2;
  caanMain.castShadow = true;
  caanGrp.add(caanMain, caanGlass);
  staticRoot.add(caanGrp);

  // =========================================================================
  // 7. COMPLETE ~9.5 KM OUTER PERIMETER WALL + MATERIALS/ CHAIN-LINK FENCE + YELLOW RAILINGS
  // =========================================================================
  // Separate continuous chains strictly on airport property (never bridging diagonally across Ring Road!)
  const wallChains = [];
  // Chain 1: South-West Runway flank east of Ring Road (Tinkune -> Sinamangal approach)
  const cSW = [];
  for (let s = -40; s <= 1330; s += 16) cSW.push(fromRunwaySW(s, s < 1050 ? -194 : -184));
  wallChains.push(cSW);
  // Chain 2: North-West Domestic & Remote Apron Perimeter (north of Sinamangal divergence, s = 1710..3520)
  const cNW = [];
  for (let s = 1710; s <= 2330; s += 16) cNW.push(fromRunwaySW(s, -264));
  for (let s = 2350; s <= 3520; s += 18) cNW.push(fromRunwaySW(s, -195));
  wallChains.push(cNW);
  // Chain 3: North RWY20 -> East Gothatar / Manohara -> South-East RWY02 flank
  const cNE = [];
  for (let w = -180; w <= 225; w += 16) cNE.push(fromRunwaySW(3520, w));
  for (let s = 3500; s >= -140; s -= 18) cNE.push(fromRunwaySW(s, 232));
  for (let w = 215; w >= -165; w -= 16) cNE.push(fromRunwaySW(-155, w));
  wallChains.push(cNE);

  const isWallClearOfAllRoads = (ax, az, bx, bz) => {
    const gatePos = fromRunwaySW(1498, -226);
    const steps = 9;
    for (let st = 0; st <= steps; st++) {
      const u = st / steps;
      const qx = ax + (bx - ax) * u;
      const qz = az + (bz - az) * u;
      if (Math.hypot(qx - rampInfo.x0, qz - rampInfo.z0) < 20) return false;
      if (Math.hypot(qx - gatePos.x, qz - gatePos.z) < 20) return false;
      if (surfaceSys?.isPointInAsphaltOrJunction?.(qx, qz, -1, 7.5, 3)) return false;
      const surf = surfaceSys?.sampleSurface?.(qx, qz);
      if (surf && surf.kind !== "terrain") return false;
      const corr = surfaceSys?.queryNearestRoadCorridor?.(qx, qz);
      if (corr && (corr.seg?.tier ?? 3) <= 2 && corr.dist < (corr.halfW || 8) + 7.5) return false;
    }
    return true;
  };

  const dummy = new THREE.Object3D();
  const wallSegs = [];
  for (const chain of wallChains) {
    for (let i = 0; i < chain.length - 1; i++) {
      const a = chain[i];
      const b = chain[i + 1];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (d < 1 || d > 36) continue;
      if (!isWallClearOfAllRoads(a.x, a.z, b.x, b.z)) continue;
      const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
      const my = terrainSampler(mx, mz);
      wallSegs.push({ mx, my, mz, len: d, yaw: Math.atan2(b.x - a.x, b.z - a.z) });
    }
  }

  if (wallSegs.length) {
    // 2.6m concrete/ochre perimeter boundary wall (1 InstancedMesh) + pillars + barbed-wire Y-arm top
    const wallInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 2.6, 1), concMat, wallSegs.length);
    const wireBandInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.55, 1), steelMat, wallSegs.length);
    const postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.56, 2.95, 0.56), brickMat, wallSegs.length);
    wallSegs.forEach((ws, idx) => {
      dummy.position.set(ws.mx, ws.my + 1.25, ws.mz);
      dummy.rotation.set(0, ws.yaw, 0);
      dummy.scale.set(1, 1, ws.len + 0.25);
      dummy.updateMatrix();
      wallInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(ws.mx, ws.my + 2.82, ws.mz);
      dummy.updateMatrix();
      wireBandInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(ws.mx, ws.my + 1.45, ws.mz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);

      obstacleColliders.push({ x: ws.mx, z: ws.mz, w: 0.8, d: ws.len, rot: ws.yaw, kind: "wall" });
    });
    for (const im of [wallInst, wireBandInst, postInst]) {
      im.instanceMatrix.needsUpdate = true;
      im.receiveShadow = true;
      grp.add(im);
    }
  }

  // B) Inner Airside Chain-Link Barbed-Wire Separation Fence (`materials/chainlink_fence_tileable.glb`!)
  // Breakable at >= 55 km/h (triggers 3-Star Wanted Alert!) while solid against low bumps (< 55 km/h)
  const chainModel = assetLib?.models?.tia_chainlink_fence;
  const innerFenceMats = [];
  const panelCoords = [];
  const PANEL_LEN = 12.0;
  for (let s = 1520; s <= 2480; s += PANEL_LEN) {
    const fp = fromRunwaySW(s + PANEL_LEN * 0.5, -181.0);
    const fy = runwayElevationAtS(s + PANEL_LEN * 0.5);
    dummy.position.set(fp.x, fy, fp.z);
    dummy.rotation.set(0, rwyYaw + Math.PI * 0.5, 0);
    dummy.scale.set(1.0, 1.18, 1.0);
    dummy.updateMatrix();
    innerFenceMats.push(dummy.matrix.clone());
    panelCoords.push({ x: fp.x, y: fy, z: fp.z, yaw: rwyYaw + Math.PI * 0.5, len: PANEL_LEN });
  }
  if (chainModel && innerFenceMats.length) {
    chainModel.updateMatrixWorld(true);
    let cmIdx = 0;
    const tmpM = new THREE.Matrix4();
    chainModel.traverse((ch) => {
      if (!ch.isMesh || !ch.geometry) return;
      const srcM = Array.isArray(ch.material) ? ch.material[0] : ch.material;
      const fm = srcM ? srcM.clone() : new THREE.MeshStandardMaterial({ color: 0x7a808a, metalness: 0.65, roughness: 0.4 });
      fm.side = THREE.DoubleSide;
      if (fm.map) { fm.alphaTest = 0.35; fm.transparent = false; }
      registerMaterialWithCSMAndShader(fm, csm, `tia_chainlink_${cmIdx}`);
      const inst = new THREE.InstancedMesh(ch.geometry, fm, innerFenceMats.length);
      for (let i = 0; i < innerFenceMats.length; i++) {
        tmpM.multiplyMatrices(innerFenceMats[i], ch.matrixWorld);
        inst.setMatrixAt(i, tmpM);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.receiveShadow = true;
      grp.add(inst);
      airportPhys.registerFenceVisualInst(inst, ch.matrixWorld.clone(), innerFenceMats, panelCoords);
      cmIdx++;
    });
  } else if (innerFenceMats.length) {
    const fbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(PANEL_LEN, 2.7, 0.08), steelMat, innerFenceMats.length);
    innerFenceMats.forEach((m, i) => {
      dummy.matrix.copy(m);
      dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
      dummy.position.y += 1.35;
      dummy.updateMatrix();
      fbInst.setMatrixAt(i, dummy.matrix);
    });
    fbInst.instanceMatrix.needsUpdate = true;
    grp.add(fbInst);
    airportPhys.registerFenceVisualInst(fbInst, new THREE.Matrix4().makeTranslation(0, 1.35, 0), innerFenceMats, panelCoords);
  }

  // C) Yellow Tubular Double-Bar Pedestrian Railings along Domestic & Roundabout Avenues (1 draw call!)
  const railLocs = [];
  for (let s = 1710; s <= 2280; s += 8.0) {
    railLocs.push([s, -224]);
    railLocs.push([s, -206]);
  }
  if (railLocs.length) {
    const railInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.10, 0.95, 7.6), yellowRailMat, railLocs.length);
    railLocs.forEach(([s, w], i) => {
      const rp = fromRunwaySW(s, w);
      const ry = s > 1950 ? domY : rbtY;
      dummy.position.set(rp.x, ry + 0.48, rp.z);
      dummy.rotation.set(0, rwyYaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      railInst.setMatrixAt(i, dummy.matrix);
    });
    railInst.instanceMatrix.needsUpdate = true;
    grp.add(railInst);
  }

  // =========================================================================
  // 8. INTERACTIVE LIFTING & BREAKABLE SECURITY BOOM BARRIERS
  // =========================================================================
  const boomGates = [];
  const spawnBoom = (s, w, yVal, yawOff = 0) => {
    const bg = new THREE.Group();
    placeSW(bg, s, w, yVal, yawOff);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 0.42), yellowRailMat);
    box.position.y = 0.52;
    const armPivot = new THREE.Group();
    armPivot.position.set(0, 0.95, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 5.2, 8), crimsonBandMat);
    arm.rotation.z = Math.PI * 0.5;
    arm.position.set(2.6, 0, 0);
    armPivot.add(arm);
    bg.add(box, armPivot);
    const entry = { grp: bg, pivot: armPivot, armMesh: arm, x: bg.position.x, z: bg.position.z, yaw: rwyYaw + yawOff, angle: 0 };
    boomGates.push(entry);
    airportPhys.registerBoomGate(entry);
  };
  spawnBoom(1394, -196, terrainSampler(rampInfo.x0, rampInfo.z0), 0.15); // Golden Gate Entry Boom
  spawnBoom(2105, -238, domY, 0);                                       // Domestic Parking Boom
  spawnBoom(1508, -228, arrY, 0.35);                                    // Arrivals Exit Boom

  // Spawn Sleeping Dynamic Airport Props (water chicanes, luggage trolleys, cones, bollards)
  airportPhys.spawnSleepingProps();

  // =========================================================================
  // 9. PARKED BUDDHA AIR / YETI ATR-72 TURBOPROPS VISIBLE BEHIND DOMESTIC FENCE
  // =========================================================================
  for (let ti = 0; ti < 3; ti++) {
    const tpGrp = new THREE.Group();
    const sPos = 2110 + ti * 65;
    placeSW(tpGrp, sPos, -142, runwayElevationAtS(sPos) + 0.18, -Math.PI * 0.5);
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 24, 12), whiteTankMat);
    fuse.rotation.x = Math.PI * 0.5; fuse.position.y = 2.6;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(25, 0.32, 3.0), whiteTankMat);
    wing.position.set(0, 3.7, 0.5);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.4, 2.8), ti === 1 ? greenCanopyMat : blueBoothMat);
    tail.position.set(0, 5.4, -10.5);
    tpGrp.add(fuse, wing, tail);
  }

  // Batch-merge all static TIA architecture into 1 draw call per shared material (~16 calls instead of ~170!)
  staticRoot.updateMatrixWorld(true);
  const shadowCastingMats = new Set([brickMat, concMat, beigeStoneMat, darkSlateCanopyMat, tealRoofMat, goldMat]);
  const matBuckets = new Map();
  staticRoot.traverse((ch) => {
    if (!ch.isMesh || !ch.geometry) return;
    const mat = Array.isArray(ch.material) ? ch.material[0] : ch.material;
    if (!mat) return;
    const g = ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry.clone();
    g.applyMatrix4(ch.matrixWorld);
    if (!g.attributes.uv) {
      g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    if (!matBuckets.has(mat.uuid)) {
      matBuckets.set(mat.uuid, { mat, geos: [] });
    }
    matBuckets.get(mat.uuid).geos.push(g);
  });
  for (const { mat, geos } of matBuckets.values()) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = shadowCastingMats.has(mat);
    m.receiveShadow = true;
    grp.add(m);
  }
  grp.remove(staticRoot);

  return {
    nightEmissiveMats,
    atcBeacon,
    boomGates: airportPhys.boomGates,
    airportPhys,
    upperBarriers,
    upperDecksGeo,
    update(dt, playerX, playerZ) {
      if (atcBeacon) atcBeacon.rotation.y += dt * 3.2;
    },
  };
}
