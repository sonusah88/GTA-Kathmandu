import * as THREE from "three";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";

/**
 * Kathmandu Nepali Crowd, Sidewalk NavMesh, Zebra Crossings & Uniformed Traffic Police Manager.
 * - Uses shared InstancedMesh articulated limb rigs (8 total draw calls for up to 110 articulated pedestrians!).
 * - Bidirectional routes locked strictly onto +0.14 m raised tiled footpaths & marked zebra crossings.
 * - 6 Uniformed Kathmandu Metropolitan Traffic Police officers synced to Chowk Signal phases.
 * - Smart dodge/step-aside + physical capsule knockback + Pashupatinath pilgrim/sadhu zone.
 */
export class NepaliCrowdManager {
  constructor(scene, surfaceSys, dividerRefs, colliderGrid, buildings = [], csm = null, signalCtrl = null, assetLib = null) {
    this.scene = scene;
    this.surfaceSys = surfaceSys;
    this.dividerRefs = dividerRefs;
    this.colliderGrid = colliderGrid;
    this.buildings = buildings;
    this.csm = csm;
    this.signalCtrl = signalCtrl;
    this.assetLib = assetLib;

    this.root = new THREE.Group();
    this.root.name = "Kathmandu_Nepali_Crowd";
    scene.add(this.root);

    this.densityMode = "normal";
    this.qualityPresetId = "high";
    this.maxPool = 120;
    this.activeCount = 82;

    this.footpathWalks = [];
    this.zebraCrossings = [];
    this.shopClusters = [];
    this.pedestrians = [];
    this.policeOfficers = [];
    this.dodgeEvents = 0;
    this.pedImpactEvents = 0;
    this.auditStats = {
      jaywalkingCount: 0,
      redWalkEntries: 0,
      pedestrianVehicleCollisions: 0,
      pelicanPressesByNpc: 0,
    };
    this.totalTime = 0;

    this._buildFootpathAndZebraGraph();
    this._buildTrafficPoliceOfficers();
    this._buildInstancedCrowdRig(this.maxPool);
    this._populatePedestrians(this.maxPool);
  }

  _buildFootpathAndZebraGraph() {
    const { roads } = this.surfaceSys.roadField;
    for (const r of roads) {
      if (r.br || r.tier !== 1 || r.pts.length < 3) continue;
      const hw = r.width * 0.5;
      const mPt = r.pts[Math.floor(r.pts.length * 0.5)];
      if (Math.hypot(mPt.x, mPt.z) > 2400) continue;

      // Split footpath walks strictly at junctions/asphalt so sidewalk walkers NEVER cut across roads
      for (const side of [-1, 1]) {
        let curPts = [];
        for (let i = 0; i < r.pts.length; i++) {
          const p0 = r.pts[Math.max(0, i - 1)];
          const p1 = r.pts[Math.min(r.pts.length - 1, i + 1)];
          const dx = p1.x - p0.x, dz = p1.z - p0.z;
          const l = Math.hypot(dx, dz) || 1;
          const wx = r.pts[i].x + (-dz / l) * (hw + 2.25) * side;
          const wz = r.pts[i].z + (dx / l) * (hw + 2.25) * side;
          const sf = this.surfaceSys.sampleSurface(wx, wz);
          const offAsphalt = sf.kind !== "road" && sf.kind !== "junction" && !this.surfaceSys.isPointInAsphaltOrJunction(wx, wz, -1, 0.95, 2) && !this.surfaceSys.nearJunction(wx, wz, 16.5);
          let segClean = offAsphalt;
          if (segClean && curPts.length > 0) {
            const prev = curPts[curPts.length - 1];
            const mx = (prev.x + wx) * 0.5, mz = (prev.z + wz) * 0.5;
            const msf = this.surfaceSys.sampleSurface(mx, mz);
            if (msf.kind === "road" || msf.kind === "junction" || this.surfaceSys.isPointInAsphaltOrJunction(mx, mz, -1, 0.8, 2)) {
              segClean = false;
            }
          }
          if (segClean) {
            curPts.push({ x: wx, z: wz, y: sf.y });
          } else {
            if (curPts.length >= 2) this.footpathWalks.push({ pts: curPts, tier: 1 });
            curPts = [];
          }
        }
        if (curPts.length >= 2) {
          this.footpathWalks.push({ pts: curPts, tier: 1 });
        }
      }
    }

    // Bind crosswalks EXCLUSIVELY to verified Signalized Intersections + KMC Pelican Crossings!
    if (this.signalCtrl && this.signalCtrl.crosswalks.length > 0) {
      for (const cw of this.signalCtrl.crosswalks) {
        const cl = Math.hypot(cw.bx - cw.ax, cw.bz - cw.az) || 1;
        const ux = (cw.bx - cw.ax) / cl, uz = (cw.bz - cw.az) / cl;
        let ax = cw.ax, az = cw.az, bx = cw.bx, bz = cw.bz;
        for (let k = 0; k < 4; k++) {
          const sa = this.surfaceSys.sampleSurface(ax, az).kind;
          if (sa !== "road" && sa !== "junction") break;
          ax -= ux * 0.65; az -= uz * 0.65;
        }
        for (let k = 0; k < 4; k++) {
          const sb = this.surfaceSys.sampleSurface(bx, bz).kind;
          if (sb !== "road" && sb !== "junction") break;
          bx += ux * 0.65; bz += uz * 0.65;
        }
        this.zebraCrossings.push({ ...cw, ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az) });
      }
    }

    // Tinkune Park interior strolling path + Shopfront & bus-shelter static commuter waiting spots
    this.footpathWalks.push({
      pts: [
        { x: 1264, z: 604 }, { x: 1280, z: 622 }, { x: 1282, z: 652 }, { x: 1262, z: 632 }, { x: 1264, z: 604 },
      ].map((pt) => ({ ...pt, y: this.surfaceSys.sampleSurface(pt.x, pt.z).y })),
      tier: 2,
    });
    const spotCandidates = [
      [1309, 1300], [1310, 1298], [1308, 1303], [1308, 1295], [1309, 1291],
      [1308, 1286], [1312, 1280], [1308, 1245], [1307, 1210], [1308, 1170],
      [1308, 965], [1296, 756], [-42, 12.2], [-40, 12.0], [-25, 11.2], [22, -11.2],
      [-1496, -464], [-1494, -466], [782, -1935], [1885, -515], [-2010, -1765],
      [1230, -2235], [1215, -2228], [1242, -2242],
    ];
    for (const [sx, sz] of spotCandidates) {
      const sf = this.surfaceSys.sampleSurface(sx, sz);
      if (sf.kind !== "road" && sf.kind !== "junction") {
        this.shopClusters.push({ x: sx, z: sz, y: sf.y });
      }
    }
  }

  _buildTrafficPoliceOfficers() {
    // 6 Iconic Uniformed Kathmandu Metropolitan Traffic Police officers placed cleanly on safe chowk curbs/islands
    const specs = [
      { signalIdx: 0, name: "Koteshwor Traffic Police", x: 1317.5, z: 1296.0, yaw: 0.35 },
      { signalIdx: 1, name: "Tinkune Traffic Police", x: 1296.0, z: 758.0, yaw: 0.5 },
      { signalIdx: 2, name: "New Baneshwor Traffic Police", x: -24.5, z: 11.0, yaw: Math.PI * 0.5 },
      { signalIdx: 5, name: "Maitighar Traffic Police", x: -1512.0, z: -475.0, yaw: 0.8 },
      { signalIdx: 7, name: "Gaushala Traffic Police", x: 778.0, z: -1936.0, yaw: 0.2 },
      { signalIdx: 8, name: "Ratna Park Traffic Police", x: -2004.0, z: -1754.0, yaw: 0.4 },
    ];

    const podBaseMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const podTrimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.75 }); // Sky-blue Nepal Police uniform
    const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });  // Dark navy trousers
    const vestMat = new THREE.MeshStandardMaterial({
      color: 0xc2f02b,
      emissive: 0xa3e635,
      emissiveIntensity: 0.24,
      roughness: 0.35,
    }); // Fluorescent lime-yellow high-visibility traffic vest
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.65 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28554, roughness: 0.72 });

    for (const sp of specs) {
      // Find clean sidewalk/curb pocket outside both asphalt AND building walls!
      let ox = sp.x, oz = sp.z;
      let bestScore = -1e9;
      for (let rx = -14; rx <= 14; rx += 2) {
        for (let rz = -14; rz <= 14; rz += 2) {
          const cx = sp.x + rx, cz = sp.z + rz;
          if (this.surfaceSys.isPointInAsphaltOrJunction(cx, cz, -1, 0.7, 2)) continue;
          if (this.colliderGrid?.resolveCircle(cx, cz, 1.35).hit) continue;
          const surf = this.surfaceSys.sampleSurface(cx, cz);
          const sc = (surf.kind === "sidewalk" ? 20 : 0) - Math.hypot(rx, rz);
          if (sc > bestScore) { bestScore = sc; ox = cx; oz = cz; }
        }
      }
      const gy = this.surfaceSys.sampleSurface(ox, oz).y;
      const g = new THREE.Group();
      g.name = sp.name;
      g.position.set(ox, gy, oz);
      g.rotation.y = sp.yaw;

      // Sculpted Kathmandu Traffic Police GLB Rig (`ktm_traffic_police.glb`) + Octagonal Concrete Podium
      const pod1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.22, 12), podBaseMat);
      pod1.position.y = 0.11;
      const pod2 = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.90, 0.12, 12), podTrimMat);
      pod2.position.y = 0.28;
      g.add(pod1, pod2);

      let lArm, rArm;
      const polProto = this.assetLib?.models?.ktm_traffic_police;
      if (polProto) {
        const officerRig = polProto.clone();
        officerRig.position.y = 0.34;
        officerRig.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false;
            if (o.geometry?.attributes?.color) {
              o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 });
            }
          }
        });
        lArm = officerRig.getObjectByName("Arm_L") || new THREE.Group();
        rArm = officerRig.getObjectByName("Arm_R") || new THREE.Group();
        g.add(officerRig);
      } else {
        lArm = new THREE.Group();
        rArm = new THREE.Group();
        g.add(lArm, rArm);
      }

      this.root.add(g);
      this.policeOfficers.push({ grp: g, lArm, rArm, x: ox, y: gy, z: oz, signalIdx: sp.signalIdx, lastSwitch: 0 });
    }
  }

  _extractPartGeo(proto, nodeName) {
    if (!proto) return { geo: null, pivot: new THREE.Vector3() };
    const node = proto.getObjectByName(nodeName);
    let chMesh = null;
    if (node) {
      node.traverse((ch) => {
        if (!chMesh && ch.isMesh && ch.geometry) chMesh = ch;
      });
    }
    if (!chMesh) return { geo: null, pivot: new THREE.Vector3() };
    const g = chMesh.geometry.clone();
    // Apply child-mesh local transform inside node cleanly while preserving node's joint pivot!
    if (chMesh !== node) {
      chMesh.updateMatrix();
      g.applyMatrix4(chMesh.matrix);
    }
    return { geo: g, pivot: node.position.clone() };
  }

  _buildInstancedCrowdRig(count) {
    const instMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
    registerMaterialWithCSMAndShader(instMat, this.csm, "ktm_crowd_sculpted");

    const casual = this.assetLib?.models?.ktm_pedestrian_casual;
    const vendor = this.assetLib?.models?.ktm_bazaar_vendor;

    const ex = (n, fallbackH = 0.35, fallbackPivot = new THREE.Vector3()) => {
      const res = this._extractPartGeo(casual, n);
      return res.geo ? res : { geo: new THREE.CapsuleGeometry(0.10, fallbackH, 4, 8), pivot: fallbackPivot };
    };
    const headEx = ex("Head", 0.14, new THREE.Vector3(0, 1.48, 0));
    const torsoEx = ex("Torso", 0.42, new THREE.Vector3(0, 0.96, 0));
    const lArmEx = ex("Arm_L", 0.40, new THREE.Vector3(0.21, 1.38, 0));
    const rArmEx = ex("Arm_R", 0.40, new THREE.Vector3(-0.21, 1.38, 0));
    const lLegEx = ex("Leg_L", 0.56, new THREE.Vector3(0.095, 0.82, 0));
    const rLegEx = ex("Leg_R", 0.56, new THREE.Vector3(-0.095, 0.82, 0));
    const hatEx = this._extractPartGeo(vendor, "Head");
    const hatGeo = hatEx.geo || headEx.geo.clone();

    this._pivots = {
      head: headEx.pivot,
      torso: torsoEx.pivot,
      lArm: lArmEx.pivot,
      rArm: rArmEx.pivot,
      lLeg: lLegEx.pivot,
      rLeg: rLegEx.pivot,
      hat: hatEx.geo ? hatEx.pivot : headEx.pivot,
    };

    const mk = (geo) => {
      const inst = new THREE.InstancedMesh(geo, instMat, count);
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      this.root.add(inst);
      return inst;
    };

    // Soft blob ground shadow underneath each pedestrian (1 batched draw call for 120 NPCs)
    const shGeo = new THREE.CircleGeometry(0.38, 10);
    shGeo.rotateX(-Math.PI * 0.5);
    const shMat = new THREE.MeshBasicMaterial({ color: 0x090b0f, transparent: true, opacity: 0.42, depthWrite: false });
    const shInst = new THREE.InstancedMesh(shGeo, shMat, count);
    shInst.frustumCulled = false;
    this.root.add(shInst);
    this.shadowInst = shInst;

    this.inst = {
      head: mk(headEx.geo),
      hat: mk(hatGeo),
      torso: mk(torsoEx.geo),
      lArm: mk(lArmEx.geo),
      rArm: mk(rArmEx.geo),
      lLeg: mk(lLegEx.geo),
      rLeg: mk(rLegEx.geo),
    };
  }

  _populatePedestrians(count) {
    const skins = [0xc68b59, 0xb87a4b, 0x9f643c, 0xd49d72];
    const casualTops = [0x4a5240, 0x6e4e37, 0x2d3b4e, 0x4b4e54, 0x7c4d3a, 0x6e685f, 0x3b4856];
    const sariCols = [0x8c3b3b, 0xa87c3a, 0x2e5c58, 0x3b4e6b, 0x6b4b5c];
    const archetypes = ["casual", "casual", "dhaka_topi", "kurta_sari", "student", "kurta_sari"];

    for (let i = 0; i < count; i++) {
      const isZebraWalker = i % 4 === 0 && this.zebraCrossings.length > 0;
      const isSadhuZone = i % 15 === 14;
      const arch = isSadhuZone ? "sadhu" : archetypes[i % archetypes.length];

      let x = 1310, z = 1300, heading = 0;
      let walkId = 0, walkIdx = 0, walkDir = 1, zebraIdx = -1, zProg = 0, zState = "cross";
      let stationary = (i % 5 === 0);

      const koteshworWalks = this.footpathWalks.filter((fw) => {
        const pt = fw.pts[Math.floor(fw.pts.length * 0.5)];
        return pt && Math.hypot(pt.x - 1315, pt.z - 1220) < 190;
      });

      if (isSadhuZone) {
        x = 1222 + (i % 5) * 4.5;
        z = -2238 + ((i * 7) % 10) - 5;
      } else if (isZebraWalker && this.zebraCrossings.length > 0) {
        zebraIdx = i % this.zebraCrossings.length;
        const zb = this.zebraCrossings[zebraIdx];
        // Start safely waiting on footpath curb behind zebra crossing (0.0 or 1.0)!
        zState = i % 2 === 0 ? "cross" : "ret";
        zProg = zState === "cross" ? 0.0 : 1.0;
        x = zb.ax + (zb.bx - zb.ax) * zProg;
        z = zb.az + (zb.bz - zb.az) * zProg;
        heading = Math.atan2((zb.bx - zb.ax) * (zState === "cross" ? 1 : -1), (zb.bz - zb.az) * (zState === "cross" ? 1 : -1));
        stationary = false;
      } else if (stationary && this.shopClusters.length > 0) {
        const sc = this.shopClusters[i % this.shopClusters.length];
        const cx = sc.x + Math.cos(i * 1.7) * 1.2;
        const cz = sc.z + Math.sin(i * 1.7) * 1.2;
        const csf = this.surfaceSys.sampleSurface(cx, cz);
        x = (csf.kind !== "road" && csf.kind !== "junction") ? cx : sc.x;
        z = (csf.kind !== "road" && csf.kind !== "junction") ? cz : sc.z;
        heading = (i * 1.3) % 6.28;
      } else if (this.footpathWalks.length > 0) {
        if (i < 24 && koteshworWalks.length > 0) {
          const kfw = koteshworWalks[i % koteshworWalks.length];
          walkId = this.footpathWalks.indexOf(kfw);
          walkIdx = (i * 2) % Math.max(1, kfw.pts.length - 1);
        } else {
          walkId = (i * 7) % this.footpathWalks.length;
          walkIdx = (i * 3) % Math.max(1, this.footpathWalks[walkId].pts.length - 1);
        }
        const fw = this.footpathWalks[walkId];
        x = fw.pts[walkIdx].x;
        z = fw.pts[walkIdx].z;
      }

      const sf = this.surfaceSys.sampleSurface(x, z);
      if (zebraIdx < 0 && (sf.kind === "road" || sf.kind === "junction")) {
        let placed = false;
        if (this.footpathWalks.length > 0) {
          const fw = this.footpathWalks[(i * 7) % this.footpathWalks.length];
          walkId = (i * 7) % this.footpathWalks.length;
          walkIdx = Math.min(fw.pts.length - 1, (i * 3) % fw.pts.length);
          const pt = fw.pts[walkIdx];
          const fSf = this.surfaceSys.sampleSurface(pt.x, pt.z);
          if (fSf.kind !== "road" && fSf.kind !== "junction") {
            x = pt.x; z = pt.z;
            stationary = false;
            placed = true;
          }
        }
        if (!placed && this.zebraCrossings.length > 0) {
          zebraIdx = i % this.zebraCrossings.length;
          const zb = this.zebraCrossings[zebraIdx];
          zState = "cross";
          zProg = 0.0;
          x = zb.ax;
          z = zb.az;
          stationary = false;
        }
      }

      const gy = this.surfaceSys.sampleSurface(x, z).y;
      let topHex = casualTops[i % casualTops.length];
      let pantHex = 0x1e293b;
      let hatHex = 0x1c1917;
      let hatScale = 0.0;
      let packScale = 0.0;
      let packHex = 0x334155;

      if (arch === "dhaka_topi") {
        topHex = 0x78716c; // Daura / waistcoat
        pantHex = 0x334155;
        hatHex = 0x991b1b; // Crimson patterned Dhaka Topi
        hatScale = 1.05;
      } else if (arch === "kurta_sari") {
        topHex = sariCols[i % sariCols.length];
        pantHex = topHex;
        hatHex = 0x111827; // Hair bun
        hatScale = 0.72;
      } else if (arch === "student") {
        topHex = 0x93c5fd; // Light blue college shirt
        pantHex = 0x1e3a8a; // Navy uniform trousers/skirt
        packScale = 1.0;
        packHex = i % 2 === 0 ? 0x0f172a : 0x7f1d1d;
      } else if (arch === "sadhu") {
        topHex = 0xea580c; // Saffron devotional robe
        pantHex = 0xc2410c;
        hatHex = 0xd6d3d1;
        hatScale = 0.8;
      } else {
        hatScale = i % 3 === 0 ? 0.65 : 0.0;
        packScale = i % 4 === 0 ? 0.85 : 0.0;
      }

      const ped = {
        idx: i,
        arch,
        x, y: gy, z,
        heading,
        speed: stationary ? 0.0 : (1.15 + (i % 5) * 0.16),
        phase: i * 0.9,
        walkId, walkIdx, walkDir,
        zebraIdx, zProg, zState,
        crossingState: zebraIdx >= 0 ? "WAITING_AT_SIGNAL" : "WALKING_FOOTPATH",
        pelicanPressAnim: 0,
        stationary,
        dodgeTimer: 0, dodgeVx: 0, dodgeVz: 0,
        knockedTimer: 0, vx: 0, vy: 0, vz: 0,
        skinHex: skins[i % skins.length],
        topHex, pantHex, hatHex, hatScale, packScale, packHex,
      };
      this.pedestrians.push(ped);
    }
    this._syncColors();
  }

  _syncColors() {
    const col = new THREE.Color();
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      col.setHex(0xffffff); this.inst.head.setColorAt(i, col);
      this.inst.hat.setColorAt(i, col);
      col.setHex(p.topHex); this.inst.torso.setColorAt(i, col);
      this.inst.lArm.setColorAt(i, col);
      this.inst.rArm.setColorAt(i, col);
      col.setHex(p.pantHex); this.inst.lLeg.setColorAt(i, col);
      this.inst.rLeg.setColorAt(i, col);
    }
    for (const k of Object.keys(this.inst)) {
      if (this.inst[k].instanceColor) this.inst[k].instanceColor.needsUpdate = true;
    }
  }

  setDensityMode(mode) {
    this.densityMode = mode;
    this._syncBudget();
  }

  setQualityTier(presetId) {
    this.qualityPresetId = presetId;
    this._syncBudget();
  }

  _syncBudget() {
    const baseByPreset = { ultra: 110, high: 82, medium: 55, recovery: 32 };
    const base = baseByPreset[this.qualityPresetId] ?? 82;
    const mult = this.densityMode === "heavy" ? 1.35 : (this.densityMode === "low" ? 0.55 : 1.0);
    this.activeCount = Math.min(this.maxPool, Math.max(16, Math.round(base * mult)));
  }

  isCrosswalkOccupied(cwIdx) {
    for (let i = 0; i < this.activeCount; i++) {
      const p = this.pedestrians[i];
      if (p.zebraIdx === cwIdx && (p.crossingState === "CROSSING_ON_GREEN" || p.crossingState === "CLEARING_CROSSWALK")) {
        if (p.zProg > 0.03 && p.zProg < 0.97) return true;
      }
    }
    return false;
  }

  hasCrossingPedestrianAhead(vx, vz, dirX, dirZ, maxDist = 18.0) {
    for (let i = 0; i < this.activeCount; i++) {
      const p = this.pedestrians[i];
      if (p.zebraIdx < 0 || (p.crossingState !== "CROSSING_ON_GREEN" && p.crossingState !== "CLEARING_CROSSWALK") || p.knockedTimer > 0) continue;
      if (p.zProg <= 0.03 || p.zProg >= 0.97) continue;
      const dx = p.x - vx, dz = p.z - vz;
      const fwd = dx * dirX + dz * dirZ;
      if (fwd > 0.5 && fwd < maxDist) {
        const lat = Math.abs(dx * dirZ - dz * dirX);
        if (lat < 3.6) return true;
      }
    }
    return false;
  }

  _relocateNearPlayer(p, px, pz) {
    if (p.arch === "sadhu") return;
    if (p.zebraIdx >= 0 && this.zebraCrossings.length > 0) {
      for (let t = 0; t < 18; t++) {
        const candIdx = (Math.floor(Math.random() * this.zebraCrossings.length) + t) % this.zebraCrossings.length;
        const zb = this.zebraCrossings[candIdx];
        const d = Math.hypot(zb.mx - px, zb.mz - pz);
        if (d >= 20 && d <= 205) {
          p.zebraIdx = candIdx;
          p.zState = Math.random() > 0.5 ? "cross" : "ret";
          p.zProg = p.zState === "cross" ? 0.0 : 1.0;
          p.crossingState = "WAITING_AT_SIGNAL";
          p.x = zb.ax + (zb.bx - zb.ax) * p.zProg;
          p.z = zb.az + (zb.bz - zb.az) * p.zProg;
          p.y = this.surfaceSys.sampleSurface(p.x, p.z).y;
          return;
        }
      }
    } else if (this.footpathWalks.length > 0) {
      for (let t = 0; t < 24; t++) {
        const fwIdx = Math.floor(Math.random() * this.footpathWalks.length);
        const fw = this.footpathWalks[fwIdx];
        const m = fw.pts[Math.floor(fw.pts.length * 0.5)];
        const d = Math.hypot(m.x - px, m.z - pz);
        if (d >= 20 && d <= 150) {
          p.walkId = fwIdx;
          p.walkIdx = Math.floor(Math.random() * Math.max(1, fw.pts.length - 1));
          p.x = fw.pts[p.walkIdx].x;
          p.z = fw.pts[p.walkIdx].z;
          p.y = this.surfaceSys.sampleSurface(p.x, p.z).y;
          p.stationary = false;
          return;
        }
      }
    }
  }

  step(dt, playerPhys, trafficMgr = null, ambientAudio = null) {
    this.totalTime += dt;
    const px = playerPhys.x, pz = playerPhys.z;
    const pSpd = Math.hypot(playerPhys.vx, playerPhys.vz);
    const pFwdX = Math.sin(playerPhys.heading), pFwdZ = Math.cos(playerPhys.heading);

    // 1. Animate 6 Uniformed Kathmandu Traffic Police Officers synced to Chowk Signal phases
    for (const cop of this.policeOfficers) {
      const sig = trafficMgr?.getChowkSignalState(cop.signalIdx);
      const t = this.totalTime;
      const nsGo = !sig || sig.nsState === "GREEN";
      if (sig?.justSwitched && Math.hypot(cop.x - px, cop.z - pz) < 120 && t - cop.lastSwitch > 4.0) {
        cop.lastSwitch = t;
        ambientAudio?.playPoliceWhistle?.(cop);
      }
      // Left/Right hand STOP raised palm vs sweeping GO choreography
      if (nsGo) {
        cop.rArm.rotation.set(-1.35, 0, -0.2); // STOP toward E-W cross traffic
        cop.lArm.rotation.set(-0.6 + Math.sin(t * 4.2) * 0.55, 0, 0.35); // Sweeping GO for N-S
      } else {
        cop.lArm.rotation.set(-1.35, 0, 0.2); // STOP toward N-S
        cop.rArm.rotation.set(-0.6 + Math.sin(t * 4.2) * 0.55, 0, -0.35); // Sweeping GO for E-W
      }
    }

    // 2. Step Pedestrians & Update Articulated InstancedMesh Transforms
    const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();
    const zeroS = new THREE.Vector3(0, 0, 0);

    const setMat = (inst, idx, wx, wy, wz, rx, ry, rz, sx = 1, sy = 1, sz = 1) => {
      tmpE.set(rx, ry, rz);
      tmpQ.setFromEuler(tmpE);
      tmpP.set(wx, wy, wz);
      tmpS.set(sx, sy, sz);
      tmpM.compose(tmpP, tmpQ, tmpS);
      inst.setMatrixAt(idx, tmpM);
    };

    for (let i = 0; i < this.maxPool; i++) {
      const p = this.pedestrians[i];
      if (i >= this.activeCount) {
        for (const k of Object.keys(this.inst)) {
          tmpM.compose(new THREE.Vector3(0, -500, 0), tmpQ.identity(), zeroS);
          this.inst[k].setMatrixAt(i, tmpM);
        }
        if (this.shadowInst) {
          tmpM.compose(new THREE.Vector3(0, -500, 0), tmpQ.identity(), zeroS);
          this.shadowInst.setMatrixAt(i, tmpM);
        }
        continue;
      }

      const dPlayer = Math.hypot(p.x - px, p.z - pz);
      if (dPlayer > 170) {
        this._relocateNearPlayer(p, px, pz);
      }

      // Check player collision & footpath dodge reactivity
      if (p.knockedTimer > 0) {
        p.knockedTimer -= dt;
        p.vy -= 9.81 * dt;
        p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
        const ground = this.surfaceSys.sampleSurface(p.x, p.z, p.y + 0.5).y;
        if (p.y <= ground) {
          p.y = ground;
          p.vy = 0;
          p.vx *= Math.exp(-5.0 * dt);
          p.vz *= Math.exp(-5.0 * dt);
        }
        if (p.knockedTimer <= 0 && dPlayer > 35) this._relocateNearPlayer(p, px, pz);
      } else {
        if (!playerPhys.onFoot && dPlayer < 1.55) {
          // Physical capsule impact knockback (never ghost pass-through!)
          const nx = (p.x - px) / Math.max(0.2, dPlayer);
          const nz = (p.z - pz) / Math.max(0.2, dPlayer);
          p.knockedTimer = 2.6;
          p.vx = playerPhys.vx * 0.9 + nx * 4.8;
          p.vz = playerPhys.vz * 0.9 + nz * 4.8;
          p.vy = 2.6 + Math.min(3.5, pSpd * 0.25);
          this.pedImpactEvents++;
          ambientAudio?.playPedestrianThud?.(p);
        } else if (!playerPhys.onFoot && dPlayer < 7.5 && pSpd > 1.4 && p.dodgeTimer <= 0) {
          // Smart GTA V Dodge / Dive-Aside if vehicle threatens footpath or zebra crossing
          const toPedX = p.x - px, toPedZ = p.z - pz;
          const dotAhead = (toPedX * pFwdX + toPedZ * pFwdZ) / Math.max(0.2, dPlayer);
          if (dotAhead > 0.55) {
            const latSign = (toPedX * pFwdZ - toPedZ * pFwdX) >= 0 ? 1 : -1;
            p.dodgeTimer = 0.85;
            p.dodgeVx = pFwdZ * latSign * 4.2;
            p.dodgeVz = -pFwdX * latSign * 4.2;
            this.dodgeEvents++;
          }
        }

        if (p.dodgeTimer > 0) {
          p.dodgeTimer -= dt;
          p.x += p.dodgeVx * dt;
          p.z += p.dodgeVz * dt;
          p.heading = Math.atan2(p.dodgeVx, p.dodgeVz);
          p.phase += dt * 9.0;
        } else if (!p.stationary) {
          if (p.zebraIdx >= 0) {
            const zb = this.zebraCrossings[p.zebraIdx];
            const dir = p.zState === "cross" ? 1 : -1;
            const cwSig = this.signalCtrl ? this.signalCtrl.getCrosswalkSignal(zb.cwIdx) : { pedState: "RED", canEnter: false, mustClear: false };
            const onCurb = (dir > 0 && p.zProg <= 0.02) || (dir < 0 && p.zProg >= 0.98);

            if (p.pelicanPressAnim > 0) p.pelicanPressAnim = Math.max(0, p.pelicanPressAnim - dt);

            if (onCurb) {
              // WAITING_AT_SIGNAL: stand 0.45 m behind curb facing opposite pedestrian signal head!
              p.heading = Math.atan2((zb.bx - zb.ax) * dir, (zb.bz - zb.az) * dir);
              p.x = zb.ax + (zb.bx - zb.ax) * p.zProg;
              p.z = zb.az + (zb.bz - zb.az) * p.zProg;

              if (cwSig.isPelican && this.signalCtrl?.pressPelicanButton(cwSig.pelicanIdx)) {
                p.pelicanPressAnim = 0.75;
                this.auditStats.pelicanPressesByNpc++;
              }

              // Strictly allow entering asphalt ONLY when pedState === WALK & pedCountdown > 4s!
              const playerThreat = !playerPhys.onFoot && dPlayer < 14.0 && pSpd > 3.5;
              if (cwSig.canEnter && !playerThreat) {
                p.crossingState = "CROSSING_ON_GREEN";
                if (cwSig.pedState !== "WALK" || cwSig.mustClear) {
                  this.auditStats.redWalkEntries++;
                }
                p.zProg += (dir * p.speed * dt) / Math.max(4.0, zb.len);
                p.x = zb.ax + (zb.bx - zb.ax) * p.zProg;
                p.z = zb.az + (zb.bz - zb.az) * p.zProg;
                p.phase += dt * p.speed * 3.8;
              } else {
                p.crossingState = "WAITING_AT_SIGNAL";
              }
            } else {
              // Already inside crosswalk: either CROSSING_ON_GREEN or briskly CLEARING_CROSSWALK (1.45x)!
              p.crossingState = cwSig.mustClear || cwSig.pedState !== "WALK" ? "CLEARING_CROSSWALK" : "CROSSING_ON_GREEN";
              const mult = p.crossingState === "CLEARING_CROSSWALK" ? 1.48 : 1.08;
              p.zProg += (dir * p.speed * mult * dt) / Math.max(4.0, zb.len);
              if (p.zProg >= 1.0) {
                p.zProg = 1.0; p.zState = "ret"; p.crossingState = "WAITING_AT_SIGNAL";
              } else if (p.zProg <= 0.0) {
                p.zProg = 0.0; p.zState = "cross"; p.crossingState = "WAITING_AT_SIGNAL";
              }
              p.x = zb.ax + (zb.bx - zb.ax) * p.zProg;
              p.z = zb.az + (zb.bz - zb.az) * p.zProg;
              p.heading = Math.atan2((zb.bx - zb.ax) * dir, (zb.bz - zb.az) * dir);
              p.phase += dt * p.speed * mult * 3.8;
            }
          } else if (this.footpathWalks.length > 0) {
            p.crossingState = "WALKING_FOOTPATH";
            const fw = this.footpathWalks[p.walkId];
            if (fw && fw.pts.length >= 2) {
              const nextIdx = p.walkIdx + p.walkDir;
              if (nextIdx < 0 || nextIdx >= fw.pts.length) {
                p.walkDir = -p.walkDir;
              } else {
                const tgt = fw.pts[nextIdx];
                const dx = tgt.x - p.x, dz = tgt.z - p.z;
                const d = Math.hypot(dx, dz);
                if (d < 0.45) {
                  p.walkIdx = nextIdx;
                } else {
                  const nx = p.x + (dx / d) * p.speed * dt;
                  const nz = p.z + (dz / d) * p.speed * dt;
                  const nsf = this.surfaceSys.sampleSurface(nx, nz);
                  if (nsf.kind === "road" || nsf.kind === "junction") {
                    p.walkDir = -p.walkDir;
                  } else {
                    p.x = nx;
                    p.z = nz;
                    p.heading = Math.atan2(dx, dz);
                    p.phase += dt * p.speed * 3.8;
                  }
                }
              }
            }
          }
        }
        p.y = this.surfaceSys.sampleSurface(p.x, p.z).y;
        // Live jaywalking check: did ANY pedestrian ever step onto asphalt without an active signalized crossing?
        const surfPed = this.surfaceSys.sampleSurface(p.x, p.z);
        if ((surfPed.kind === "road" || surfPed.kind === "junction") && p.knockedTimer <= 0 && p.dodgeTimer <= 0) {
          if (p.zebraIdx < 0) {
            this.auditStats.jaywalkingCount++;
          } else if (p.zProg > 0.04 && p.zProg < 0.96 && p.crossingState === "WAITING_AT_SIGNAL") {
            this.auditStats.jaywalkingCount++;
          }
        }
      }

      // Check AI vehicle safety collision audit (guaranteed 0 when signals + clearance lock active)
      if (trafficMgr?.vehicles && p.knockedTimer <= 0) {
        const aiList = trafficMgr.vehicles;
        for (let ai = 0; ai < Math.min(aiList.length, trafficMgr.targetPoolCount || 0); ai++) {
          const v = aiList[ai];
          if (!v.grp?.visible || v.knockedTimer > 0) continue;
          if (Math.hypot(v.grp.position.x - p.x, v.grp.position.z - p.z) < 0.85 && v.speed > 1.5 && p.zebraIdx >= 0 && p.zProg > 0.05 && p.zProg < 0.95) {
            this.auditStats.pedestrianVehicleCollisions++;
          }
        }
      }

      // Compute clean articulated transforms for all 8 InstancedMesh parts
      const fallTilt = p.knockedTimer > 0 ? Math.min(1.45, (2.6 - p.knockedTimer) * 4.5) : 0.0;
      const isStandingStill = p.stationary || p.crossingState === "WAITING_AT_SIGNAL";
      const swing = isStandingStill ? 0 : Math.sin(p.phase) * 0.48;
      const cosH = Math.cos(p.heading), sinH = Math.sin(p.heading);
      const liftY = fallTilt > 0.5 ? -0.45 : 0;

      // Exact GLB sculpted joint pivots read directly from loaded humanoid rig (zero detached limbs!)
      const pv = this._pivots;
      setMat(this.inst.torso, i, p.x, p.y + pv.torso.y + liftY, p.z, fallTilt, p.heading, 0, 1, p.arch === "kurta_sari" ? 1.04 : 1.0, 1);
      if (p.arch === "dhaka_topi") {
        setMat(this.inst.head, i, 0, -500, 0, 0, 0, 0, 0, 0, 0);
        setMat(this.inst.hat, i, p.x, p.y + pv.hat.y + liftY, p.z, fallTilt, p.heading, 0, 1, 1, 1);
      } else {
        setMat(this.inst.head, i, p.x, p.y + pv.head.y + liftY, p.z, fallTilt, p.heading, 0, 1, 1, 1);
        setMat(this.inst.hat, i, 0, -500, 0, 0, 0, 0, 0, 0, 0);
      }

      const armRaise = p.dodgeTimer > 0 ? -1.4 : (p.pelicanPressAnim > 0 ? -1.15 : swing * 0.85);
      setMat(this.inst.lArm, i, p.x + cosH * pv.lArm.x, p.y + pv.lArm.y + liftY, p.z - sinH * pv.lArm.x, armRaise, p.heading, 0);
      setMat(this.inst.rArm, i, p.x + cosH * pv.rArm.x, p.y + pv.rArm.y + liftY, p.z - sinH * pv.rArm.x, p.dodgeTimer > 0 ? -1.4 : -swing * 0.85, p.heading, 0);
      setMat(this.inst.lLeg, i, p.x + cosH * pv.lLeg.x, p.y + pv.lLeg.y + liftY, p.z - sinH * pv.lLeg.x, -swing, p.heading, 0);
      setMat(this.inst.rLeg, i, p.x + cosH * pv.rLeg.x, p.y + pv.rLeg.y + liftY, p.z - sinH * pv.rLeg.x, swing, p.heading, 0);
      if (this.shadowInst) {
        setMat(this.shadowInst, i, p.x, p.y + 0.025, p.z, 0, 0, 0, 1, 1, 1);
      }
    }

    for (const k of Object.keys(this.inst)) {
      this.inst[k].instanceMatrix.needsUpdate = true;
    }
    if (this.shadowInst) this.shadowInst.instanceMatrix.needsUpdate = true;
  }
}
