import * as THREE from "three";
import { createSignboardTexture, createLeafClusterTexture } from "./textures.js";
import { registerMaterialWithCSMAndShader } from "./pbr_shaders.js";

const SHOWCASE_SIGNS = [
  ["न्यू बानेश्वर प्लाजा", "NEW BANESHWOR PLAZA", "#1e3a8a"],
  ["एभरेष्ट फार्मेसी", "EVEREST PHARMACY", "#b91c1c"],
  ["हिमालयन बेकरी एण्ड क्याफे", "HIMALAYAN BAKERY & CAFE", "#b45309"],
  ["बानेश्वर किराना स्टोर", "BANESHWOR KIRANA STORE", "#0f766e"],
  ["सगरमाथा कफी शप", "SAGARMATHA COFFEE SHOP", "#4c1d95"],
  ["काठमाडौँ बैंक लि.", "KATHMANDU BANK LTD.", "#14532d"],
];

export function isInsideBaneshworShowcase(x, z) {
  return Math.abs(x) <= 155 && Math.abs(z) <= 88;
}

export function buildNewBaneshworShowcase(scene, buildings, terrainSampler, facTex, csm = null, assetLib = null, surfaceSys = null) {
  const grp = new THREE.Group();
  const pedestrians = [];
  const handledIndices = new Set();
  const obstacleColliders = [];
  const knockableProps = [];
  const surfY = (x, z) => (surfaceSys ? surfaceSys.sampleSurface(x, z).y : terrainSampler(x, z));
  const isRoadSurf = (x, z) => {
    if (!surfaceSys) return false;
    const k = surfaceSys.sampleSurface(x, z).kind;
    return k === "arterial" || k === "street" || k === "bridge" || k === "junction" || k === "alley";
  };

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xb7b1a6, roughness: 0.9, normalMap: facTex.normalMap });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x2c333d, roughness: 0.45, metalness: 0.72 });
  const blueSteelMat = new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.42, metalness: 0.55 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x182b3a, roughness: 0.06, metalness: 0.15, clearcoat: 1.0, envMapIntensity: 1.75 });
  const warmShopMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1d, emissive: 0xffc978, emissiveIntensity: 0.85, roughness: 0.4 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x5c6672, roughness: 0.55, metalness: 0.5 });
  const tankBlackMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.45 });
  const tankBlueMat = new THREE.MeshStandardMaterial({ color: 0x1b4f94, roughness: 0.42 });
  const foliageTex = createLeafClusterTexture();
  const leafMat = new THREE.MeshStandardMaterial({
    map: foliageTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.82,
    color: 0x4b7f48,
  });
  for (const m of [concreteMat, darkMetalMat, blueSteelMat, glassMat, shutterMat, leafMat]) {
    registerMaterialWithCSMAndShader(m, csm, "ktm_showcase");
  }

  const wallPalettes = [0xe8d5b5, 0xd49d7a, 0xc4d4e0, 0xe2dcd0, 0xc26e58, 0xb8c0c9];
  const signTexs = SHOWCASE_SIGNS.map(([ne, en, bg]) => createSignboardTexture(ne, en, bg));

  // 1. Multi-part 3D Nepali Commercial/RCC Buildings for every real OSM footprint inside showcase
  let detailCount = 0;
  for (let i = 0; i < buildings.length && detailCount < 64; i++) {
    const [x, y, z, w, h, d, rot, pIdx] = buildings[i];
    if (!isInsideBaneshworShowcase(x, z)) continue;
    // Skip BICC footprint (built separately as hero monument)
    if (x > 105 && z > 15 && z < 110) continue;
    handledIndices.add(i);
    detailCount++;

    const bGrp = new THREE.Group();
    bGrp.position.set(x, y, z);
    bGrp.rotation.y = rot;

    const useBrick = detailCount % 3 === 1 && assetLib?.pbr?.brick_4;
    const usePlaster = !useBrick && assetLib?.pbr?.damaged_plaster;
    const pbrSet = useBrick ? assetLib.pbr.brick_4 : (usePlaster ? assetLib.pbr.damaged_plaster : null);
    const wallMat = new THREE.MeshStandardMaterial({
      color: wallPalettes[pIdx],
      map: pbrSet ? pbrSet.map : null,
      normalMap: pbrSet ? pbrSet.normalMap : facTex.normalMap,
      roughnessMap: pbrSet ? pbrSet.roughnessMap : null,
      aoMap: pbrSet ? pbrSet.aoMap : null,
      roughness: 0.86,
    });
    registerMaterialWithCSMAndShader(wallMat, csm, `ktm_swall_${pIdx}`);
    const floors = Math.max(2, Math.min(6, Math.round(h / 3.2)));
    const actualH = floors * 3.2;

    // Ground floor recessed shopfront core + structural RCC corner columns + rolling shutters
    const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 3.1, d * 0.92), wallMat);
    core.position.y = 1.55;
    core.castShadow = true;
    core.receiveShadow = true;
    bGrp.add(core);

    const colCoords = [[-w * 0.46, -d * 0.46], [w * 0.46, -d * 0.46], [-w * 0.46, d * 0.46], [w * 0.46, d * 0.46]];
    for (const [cx, cz] of colCoords) {
      const colMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.2, 0.42), concreteMat);
      colMesh.position.set(cx, 1.6, cz);
      bGrp.add(colMesh);
    }

    // Rolling shutter bays (mix of closed shutters & warm lit interiors) + Devanagari shop signboard
    const frontZ = z >= 0 ? -d * 0.47 : d * 0.47;
    const bayCount = Math.max(1, Math.min(3, Math.floor(w / 3.4)));
    for (let b = 0; b < bayCount; b++) {
      const bx = -w * 0.32 + (b + 0.5) * ((w * 0.64) / bayCount);
      const isOpen = (detailCount + b) % 3 === 1;
      const bay = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.3, 0.12), isOpen ? warmShopMat : shutterMat);
      bay.position.set(bx, 1.15, frontZ);
      bGrp.add(bay);
    }
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(w * 0.85, 6.2), 0.95, 0.14),
      new THREE.MeshStandardMaterial({ map: signTexs[detailCount % signTexs.length], roughness: 0.45 })
    );
    signBoard.position.set(0, 2.85, frontZ * 1.05);
    if (z >= 0) signBoard.rotation.y = Math.PI;
    bGrp.add(signBoard);

    // Upper stories: wall core + floor slabs/balconies + railings + windows + AC units
    for (let fl = 1; fl < floors; fl++) {
      const fy = fl * 3.2;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, 3.05, d), wallMat);
      body.position.y = fy + 1.52;
      body.castShadow = true;
      body.receiveShadow = true;
      bGrp.add(body);

      // Projecting floor slab / chajja
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.65, 0.18, d + 0.65), concreteMat);
      slab.position.y = fy + 0.09;
      bGrp.add(slab);

      // Balcony railing on front edge
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.06, 0.06), darkMetalMat);
      rail.position.set(0, fy + 0.95, frontZ * 1.12);
      bGrp.add(rail);

      // Recessed window bays
      const winCount = Math.max(2, Math.min(4, Math.floor(w / 2.8)));
      for (let wi = 0; wi < winCount; wi++) {
        const wx = -w * 0.36 + (wi + 0.5) * ((w * 0.72) / winCount);
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.55, 0.12), glassMat);
        win.position.set(wx, fy + 1.65, frontZ * 1.02);
        bGrp.add(win);
      }

      if (fl === 1 && detailCount % 2 === 0) {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.52, 0.32), concreteMat);
        ac.position.set(w * 0.32, fy + 1.1, frontZ * 1.08);
        bGrp.add(ac);
      }
    }

    // Roof parapet + staircase headhouse (bharyang) + water tank + satellite dish + drainpipe
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.75, d + 0.3), concreteMat);
    parapet.position.y = actualH + 0.38;
    bGrp.add(parapet);

    const stairHead = new THREE.Mesh(new THREE.BoxGeometry(Math.min(3.0, w * 0.38), 2.4, Math.min(3.0, d * 0.38)), wallMat);
    stairHead.position.set(-w * 0.22, actualH + 1.2, 0);
    stairHead.castShadow = true;
    bGrp.add(stairHead);

    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 1.4, 12),
      detailCount % 2 === 0 ? tankBlackMat : tankBlueMat
    );
    tank.position.set(w * 0.22, actualH + 1.45, 0);
    tank.castShadow = true;
    bGrp.add(tank);

    if (detailCount % 2 === 0) {
      const solar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.1), darkMetalMat);
      solar.position.set(0, actualH + 0.85, -d * 0.18);
      solar.rotation.x = 0.42;
      bGrp.add(solar);
    }

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, actualH, 6), concreteMat);
    pipe.position.set(w * 0.48, actualH * 0.5, frontZ);
    bGrp.add(pipe);

    grp.add(bGrp);
  }

  // 2. Central Concrete Median Planters with Shrubs (only off arterial junctions)
  const dirtMat = new THREE.MeshStandardMaterial({ color: 0x3b3126, roughness: 0.96 });
  for (const mx of [-110, -68, 68, 110]) {
    const my = terrainSampler(mx, 0) + 0.56;
    const med = new THREE.Mesh(new THREE.BoxGeometry(34, 0.38, 1.1), concreteMat);
    med.position.set(mx, my + 0.19, 0);
    med.castShadow = true;
    med.receiveShadow = true;
    const planter = new THREE.Mesh(new THREE.BoxGeometry(32, 0.12, 0.72), dirtMat);
    planter.position.set(mx, my + 0.36, 0);
    grp.add(med, planter);
    obstacleColliders.push({ x: mx, z: 0, w: 34, d: 1.1, rot: 0, kind: "planter" });
    for (let sx = -12; sx <= 12; sx += 6) {
      const shrub = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.1), leafMat);
      shrub.position.set(mx + sx, my + 0.82, 0);
      grp.add(shrub);
    }
  }

  // 3. New Baneshwor Steel Pedestrian Overhead Bridge (28m span just west of chowk at x = -46)
  const pedX = -46;
  const pedY = terrainSampler(pedX, 0) + 0.45;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.42, 27.0), concreteMat);
  deck.position.set(pedX, pedY + 5.6, 0);
  deck.castShadow = true;
  grp.add(deck);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 27.4), blueSteelMat);
  canopy.position.set(pedX, pedY + 8.3, 0);
  canopy.castShadow = true;
  grp.add(canopy);
  for (const sz of [-12.5, 12.5]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.8, 0.9), blueSteelMat);
    pier.position.set(pedX, pedY + 2.9, sz);
    pier.castShadow = true;
    const stair = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 8.2), darkMetalMat);
    stair.position.set(pedX + 2.4, pedY + 2.8, sz + (sz > 0 ? 3.5 : -3.5));
    stair.rotation.x = sz > 0 ? 0.62 : -0.62;
    grp.add(pier, stair);
    obstacleColliders.push({ x: pedX, z: sz, w: 1.0, d: 1.0, rot: 0, kind: "bridge_pier" });
  }
  const bridgeSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 1.3, 10.5),
    new THREE.MeshStandardMaterial({ map: signTexs[0], roughness: 0.4 })
  );
  bridgeSign.position.set(pedX + 1.8, pedY + 6.9, 0);
  bridgeSign.rotation.y = Math.PI / 2;
  grp.add(bridgeSign);

  // 4. BICC Federal Parliament Hero Facade Upgrade (+151.05, +64.09)
  const biccY = terrainSampler(151.05, 64.09);
  for (let cx = -30; cx <= 30; cx += 6) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.1, 16.5, 1.4), concreteMat);
    pil.position.set(151.05 + cx, biccY + 8.25, 64.09 - 28.4);
    pil.castShadow = true;
    grp.add(pil);
  }
  const fountainRim = new THREE.Mesh(new THREE.TorusGeometry(12, 0.6, 8, 32), concreteMat);
  fountainRim.rotation.x = Math.PI / 2;
  fountainRim.position.set(151.05, biccY + 0.5, 22.0);
  const fountainWater = new THREE.Mesh(new THREE.CircleGeometry(11.6, 32), new THREE.MeshStandardMaterial({ color: 0x2d5863, roughness: 0.15, metalness: 0.3 }));
  fountainWater.rotation.x = -Math.PI / 2;
  fountainWater.position.set(151.05, biccY + 0.55, 22.0);
  grp.add(fountainRim, fountainWater);
  obstacleColliders.push({ x: 151.05, z: 22.0, r: 12.5, kind: "fountain" });

  // 5. NEA Underground Feeder Pillars on Avenue + Side-Street Utility Poles & Sagging Cables
  for (const fx of [-90, -25, 35, 95]) {
    if (isRoadSurf(fx, 11.5)) continue;
    const feeder = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.7), new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.5 }));
    feeder.position.set(fx, surfY(fx, 11.5) + 0.75, 11.5);
    grp.add(feeder);
    obstacleColliders.push({ x: fx, z: 11.5, w: 0.9, d: 0.7, rot: 0, kind: "feeder" });
  }
  for (const sideX of [-18, 22]) {
    const poleCoords = [];
    for (let pz = -80; pz <= 80; pz += 32) {
      if (Math.abs(pz) < 18 || isRoadSurf(sideX, pz)) continue;
      const py = surfY(sideX, pz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 8.8, 6), concreteMat);
      pole.position.set(sideX, py + 4.4, pz);
      pole.castShadow = true;
      grp.add(pole);
      poleCoords.push(new THREE.Vector3(sideX, py + 8.3, pz));
      const pid = `sh_pole_${knockableProps.length}`;
      knockableProps.push({ id: pid, mesh: pole, origX: sideX, origY: py + 4.4, origZ: pz, origYaw: 0, baseOffsetY: 4.4, x: sideX, y: py + 4.4, z: pz, vx: 0, vy: 0, vz: 0, avx: 0, avz: 0, knocked: false, timer: 0, kind: "pole" });
      obstacleColliders.push({ x: sideX, z: pz, r: 0.25, kind: "pole", knockableId: pid });
    }
    for (let i = 0; i < poleCoords.length - 1; i++) {
      if (Math.abs(poleCoords[i].z - poleCoords[i + 1].z) > 40) continue;
      const mid = poleCoords[i].clone().lerp(poleCoords[i + 1], 0.5);
      mid.y -= 0.85;
      const curve = new THREE.QuadraticBezierCurve3(poleCoords[i], mid, poleCoords[i + 1]);
      const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.045, 5, false), darkMetalMat);
      grp.add(cable);
    }
  }

  // 6. Multi-Branch Leafy Kathmandu Showcase Trees + Roadside Kiosks & Props + Pedestrians
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4f3a2b, roughness: 0.95 });
  for (const [tx, tz] of [[-110, -13], [-75, 13], [-18, -14], [18, 14], [75, -13], [115, 13]]) {
    if (isRoadSurf(tx, tz)) continue;
    const ty = surfY(tx, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.34, 4.0, 7), barkMat);
    trunk.position.set(tx, ty + 2.0, tz);
    trunk.castShadow = true;
    grp.add(trunk);
    obstacleColliders.push({ x: tx, z: tz, r: 0.36, kind: "tree" });
    for (let ang = 0; ang < 3; ang++) {
      const card = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.6), leafMat);
      card.position.set(tx, ty + 4.9, tz);
      card.rotation.y = (ang * Math.PI) / 3;
      card.castShadow = true;
      grp.add(card);
    }
  }

  // Authentic Nepali Roadside Shops / Stalls + Crates, Trash Bins & CC0 Benches
  const stallSrc = assetLib?.models?.ktm_roadside_stall;
  const crateSrc = assetLib?.models?.ktm_market_crate;
  const binSrc = assetLib?.models?.ktm_trash_bin;
  const benchSrc = assetLib?.models?.painted_wooden_bench;
  for (const [sx, sz, yaw] of [[-95, -12.6, 0], [-62, 12.6, Math.PI], [34, -12.6, 0], [82, 12.6, Math.PI]]) {
    if (isRoadSurf(sx, sz)) continue;
    const sy = surfY(sx, sz);
    if (stallSrc) {
      const st = stallSrc.clone();
      st.position.set(sx, sy, sz);
      st.rotation.y = yaw;
      grp.add(st);
      obstacleColliders.push({ x: sx, z: sz, w: 3.2, d: 2.0, rot: yaw, kind: "stall" });
    }
    if (crateSrc) {
      const cy = surfY(sx + 2.4, sz);
      const cr = crateSrc.clone();
      cr.position.set(sx + 2.4, cy, sz);
      grp.add(cr);
      const kid = `crate_${knockableProps.length}`;
      knockableProps.push({ id: kid, mesh: cr, origX: sx + 2.4, origY: cy, origZ: sz, origYaw: 0, x: sx + 2.4, y: cy, z: sz, vx: 0, vy: 0, vz: 0, avx: 0, avz: 0, knocked: false, timer: 0, kind: "prop" });
      obstacleColliders.push({ x: sx + 2.4, z: sz, r: 0.55, kind: "prop", knockableId: kid });
    }
    if (binSrc) {
      const by = surfY(sx - 2.4, sz);
      const bn = binSrc.clone();
      bn.position.set(sx - 2.4, by, sz);
      grp.add(bn);
      const bid = `bin_${knockableProps.length}`;
      knockableProps.push({ id: bid, mesh: bn, origX: sx - 2.4, origY: by, origZ: sz, origYaw: 0, x: sx - 2.4, y: by, z: sz, vx: 0, vy: 0, vz: 0, avx: 0, avz: 0, knocked: false, timer: 0, kind: "pole" });
      obstacleColliders.push({ x: sx - 2.4, z: sz, r: 0.38, kind: "pole", knockableId: bid });
    }
    if (benchSrc) {
      const bcy = surfY(sx + 5.2, sz);
      const bc = benchSrc.clone();
      bc.position.set(sx + 5.2, bcy, sz);
      bc.rotation.y = yaw;
      grp.add(bc);
      const beid = `bench_${knockableProps.length}`;
      knockableProps.push({ id: beid, mesh: bc, origX: sx + 5.2, origY: bcy, origZ: sz, origYaw: yaw, x: sx + 5.2, y: bcy, z: sz, vx: 0, vy: 0, vz: 0, avx: 0, avz: 0, knocked: false, timer: 0, kind: "prop" });
      obstacleColliders.push({ x: sx + 5.2, z: sz, w: 1.8, d: 0.7, rot: yaw, kind: "prop", knockableId: beid });
    }
  }

  const pedCols = [0xc62828, 0x1d4ed8, 0x0f766e, 0xd97706, 0x475569, 0x7e22ce];
  for (let i = 0; i < 16; i++) {
    const pGrp = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.58, 0.22), new THREE.MeshStandardMaterial({ color: pedCols[i % pedCols.length], roughness: 0.8 }));
    torso.position.y = 1.1;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshStandardMaterial({ color: 0xc28554, roughness: 0.7 }));
    head.position.y = 1.55;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.7, 0.14), darkMetalMat);
    legL.position.set(0.1, 0.42, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.7, 0.14), darkMetalMat);
    legR.position.set(-0.1, 0.42, 0);
    pGrp.add(torso, head, legL, legR);

    const sideZ = i % 2 === 0 ? -10.5 : 10.5;
    const startX = -115 + i * 14;
    pGrp.position.set(startX, surfY(startX, sideZ), sideZ);
    grp.add(pGrp);
    pedestrians.push({ grp: pGrp, legL, legR, x: startX, z: sideZ, dir: i % 3 === 0 ? -1 : 1, speed: 1.2 + (i % 4) * 0.25 });
  }

  scene.add(grp);
  return { grp, pedestrians, handledIndices, obstacleColliders, knockableProps };
}
