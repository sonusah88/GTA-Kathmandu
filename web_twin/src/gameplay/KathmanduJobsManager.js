import * as THREE from "three";

const WALLET_STORAGE_KEY = "ktm_wallet_npr";

export const RIDE_HUBS = [
  { id: "koteshwor", name: "Koteshwor Chowk", ne: "कोटेश्वर चोक", x: 1322.0, z: 1308.0 },
  { id: "tinkune", name: "Tinkune Park", ne: "तिनकुने पार्क", x: 1280.0, z: 760.0 },
  { id: "baneshwor", name: "New Baneshwor", ne: "नयाँ बानेश्वर", x: -38.0, z: 14.0 },
  { id: "babarmahal", name: "Babar Mahal", ne: "बबरमहल", x: -1265.0, z: -468.0 },
  { id: "ratnapark", name: "Ratna Park", ne: "रत्नपार्क", x: -2005.0, z: -1755.0 },
  { id: "tia_arrivals", name: "TIA Arrivals Gate", ne: "विमानस्थल आगमन", x: 1898.0, z: -516.0 },
  { id: "gaushala", name: "Gaushala Chowk", ne: "गौशाला चोक", x: 775.0, z: -1945.0 },
  { id: "pashupati", name: "Pashupatinath Gate", ne: "पशुपतिनाथ गेट", x: 1185.0, z: -2225.0 },
];

export const SAJHA_ROUTE_STOPS = [
  { name: "Koteshwor Bay", ne: "कोटेश्वर बस स्टप", x: 1309.0, z: 1300.0 },
  { name: "Tinkune Bay", ne: "तिनकुने स्टप", x: 1272.0, z: 750.0 },
  { name: "New Baneshwor Bay", ne: "नयाँ बानेश्वर स्टप", x: -42.0, z: 12.2 },
  { name: "Bijulibazar Bay", ne: "बिजुलीबजार स्टप", x: -612.0, z: -220.0 },
  { name: "Babar Mahal Bay", ne: "बबरमहल स्टप", x: -1265.0, z: -468.0 },
  { name: "Maitighar Mandala", ne: "माइतीघर मण्डला", x: -1496.0, z: -464.0 },
  { name: "Ratna Park Hub", ne: "रत्नपार्क बसपार्क", x: -2010.0, z: -1765.0 },
];

/**
 * Kathmandu Ride-Hailing (Pathao/InDrive), Taxi & Sajha Bus Mission Engine
 * + Persistent `localStorage` NPR Wallet & Dijkstra LHT Minimap GPS Router.
 */
export class KathmanduJobsManager {
  constructor(scene, surfaceSys, trafficMgr, ambientAudio, audio, worldData, assetLib = null) {
    this.scene = scene;
    this.surfaceSys = surfaceSys;
    this.trafficMgr = trafficMgr;
    this.ambientAudio = ambientAudio;
    this.audio = audio;
    this.worldData = worldData;
    this.assetLib = assetLib;

    this.walletNpr = this._loadWallet();
    this.totalJobsCompleted = 0;
    this.totalEarnedNpr = 0;

    // Active Mission State
    this.mode = "IDLE"; // "IDLE" | "RIDE_TO_PICKUP" | "RIDE_BOARDING" | "RIDE_TO_DROPOFF" | "SAJHA_BUS" | "GPS_ONLY"
    this.pickupHub = null;
    this.dropoffHub = null;
    this.sajhaIdx = 0;
    this.busDwellTimer = 0;
    this.boardingTimer = 0;
    this.routePoints = []; // [{ x, z }, ...]
    this.fareNpr = 0;
    this.tripDistM = 0;
    this.cleanBonusActive = true;
    this.gpsDestination = null;

    this.onWalletPopup = null; // (deltaNpr, reason) => void
    this.onToast = null; // (msg) => void

    this.grp = new THREE.Group();
    this.grp.name = "KTM_Jobs_Markers";
    this.scene.add(this.grp);

    this._initMarkers();
    this._initRoadGraph();
  }

  _loadWallet() {
    try {
      const raw = window.localStorage?.getItem(WALLET_STORAGE_KEY);
      const parsed = raw !== null ? Number(raw) : NaN;
      if (Number.isFinite(parsed) && parsed >= 0) return Math.round(parsed);
    } catch {}
    return 25000;
  }

  _saveWallet() {
    try {
      window.localStorage?.setItem(WALLET_STORAGE_KEY, String(Math.round(this.walletNpr)));
    } catch {}
  }

  addCash(amount, reason = "") {
    const d = Math.round(amount);
    this.walletNpr = Math.max(0, this.walletNpr + d);
    if (d > 0) {
      this.totalEarnedNpr += d;
      this.audio?.playCashChime?.();
    }
    this._saveWallet();
    this.onWalletPopup?.(d, reason);
  }

  _initMarkers() {
    // Glowing yellow & green destination beacons + articulated boarding NPC passenger
    const ringGeo = new THREE.RingGeometry(2.6, 3.3, 28);
    ringGeo.rotateX(-Math.PI * 0.5);
    this.pickupMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    this.dropoffMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.88 });

    this.markerRing = new THREE.Mesh(ringGeo, this.pickupMat);
    const pillarGeo = new THREE.CylinderGeometry(1.1, 1.4, 9.5, 16, 1, true);
    this.pillarMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.20, depthWrite: false });
    this.markerPillar = new THREE.Mesh(pillarGeo, this.pillarMat);
    this.markerPillar.position.y = 4.75;
    this.markerGrp = new THREE.Group();
    this.markerGrp.add(this.markerRing, this.markerPillar);
    this.markerGrp.visible = false;
    this.grp.add(this.markerGrp);

    // Ambient pickup beacons at all 8 Ride Hubs when IDLE
    const hubRingGeo = new THREE.RingGeometry(1.8, 2.35, 20);
    hubRingGeo.rotateX(-Math.PI * 0.5);
    this.hubBeacons = [];
    for (const h of RIDE_HUBS) {
      const m = new THREE.Mesh(hubRingGeo, new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }));
      const y = this.surfaceSys.sampleSurface(h.x, h.z).y + 0.08;
      m.position.set(h.x, y, h.z);
      this.grp.add(m);
      this.hubBeacons.push({ hub: h, mesh: m });
    }

    // Sculpted Nepali Passenger GLB for Boarding / Dropoff Animation (Zero Box/SphereGeometry)
    const passProto = this.assetLib?.models?.ktm_bazaar_vendor || this.assetLib?.models?.ktm_pedestrian_kurta;
    if (passProto) {
      this.passGrp = passProto.clone();
      this.passGrp.traverse((o) => {
        if (o.isMesh && o.geometry?.attributes?.color) {
          o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
        }
      });
      this.passLegL = this.passGrp.getObjectByName("Leg_L") || new THREE.Group();
      this.passLegR = this.passGrp.getObjectByName("Leg_R") || new THREE.Group();
    } else {
      this.passGrp = new THREE.Group();
      this.passLegL = new THREE.Group();
      this.passLegR = new THREE.Group();
    }
    this.passGrp.visible = false;
    this.grp.add(this.passGrp);
    this.passPos = { x: 0, z: 0, phase: 0 };
  }

  _initRoadGraph() {
    // Build fast Dijkstra graph over TrafficManager LHT lanes + cross-junction transfers
    this.graphNodes = [];
    const lanes = this.trafficMgr?.lanes || [];
    if (!lanes.length) return;

    for (let i = 0; i < lanes.length; i++) {
      const l = lanes[i];
      const p0 = l.pts[0];
      const pm = l.pts[Math.floor(l.pts.length * 0.5)];
      const p1 = l.pts[l.pts.length - 1];
      this.graphNodes.push({
        laneId: i,
        sx: p0.x, sz: p0.z,
        mx: pm.x, mz: pm.z,
        ex: p1.x, ez: p1.z,
        len: l.totalLen,
        edges: [],
      });
    }
    for (let i = 0; i < lanes.length; i++) {
      const node = this.graphNodes[i];
      for (const nextId of lanes[i].nextLanes || []) {
        node.edges.push({ to: nextId, cost: Math.max(10, this.graphNodes[nextId].len) });
      }
    }
    // Bridge nearby lane ends onto closest lane starts (within 42m) so graph is globally connected
    for (let i = 0; i < this.graphNodes.length; i++) {
      const a = this.graphNodes[i];
      if (a.edges.length >= 2) continue;
      for (let j = 0; j < this.graphNodes.length; j++) {
        if (i === j) continue;
        const b = this.graphNodes[j];
        const d = Math.hypot(b.sx - a.ex, b.sz - a.ez);
        if (d < 42) a.edges.push({ to: j, cost: d + b.len * 0.5 });
      }
    }
  }

  _nearestNode(x, z) {
    let best = -1, bd = 1e9;
    for (let i = 0; i < this.graphNodes.length; i++) {
      const n = this.graphNodes[i];
      const d = Math.min(
        Math.hypot(n.sx - x, n.sz - z),
        Math.hypot(n.mx - x, n.mz - z),
        Math.hypot(n.ex - x, n.ez - z)
      );
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  computeLhtRoute(sx, sz, dx, dz) {
    if (!this.graphNodes.length) return [{ x: sx, z: sz }, { x: dx, z: dz }];
    const startIdx = this._nearestNode(sx, sz);
    const goalIdx = this._nearestNode(dx, dz);
    if (startIdx < 0 || goalIdx < 0 || startIdx === goalIdx) {
      return [{ x: sx, z: sz }, { x: dx, z: dz }];
    }

    const N = this.graphNodes.length;
    const dist = new Float32Array(N).fill(1e12);
    const prev = new Int32Array(N).fill(-1);
    const vis = new Uint8Array(N);
    dist[startIdx] = 0;

    // Simple binary-free fast Dijkstra (N ~ 400..900 -> < 1 ms)
    const pq = [[0, startIdx]];
    let steps = 0;
    while (pq.length && steps < 2400) {
      steps++;
      let minI = 0;
      for (let k = 1; k < pq.length; k++) {
        if (pq[k][0] < pq[minI][0]) minI = k;
      }
      const [dCur, u] = pq[minI];
      pq[minI] = pq[pq.length - 1];
      pq.pop();
      if (vis[u]) continue;
      vis[u] = 1;
      if (u === goalIdx) break;
      for (const e of this.graphNodes[u].edges) {
        if (vis[e.to]) continue;
        const nd = dCur + e.cost;
        if (nd < dist[e.to]) {
          dist[e.to] = nd;
          prev[e.to] = u;
          pq.push([nd, e.to]);
        }
      }
    }

    if (prev[goalIdx] === -1) {
      // Smooth mid-waypoint fallback along corridor
      return [{ x: sx, z: sz }, { x: (sx + dx) * 0.5, z: (sz + dz) * 0.5 }, { x: dx, z: dz }];
    }

    const chain = [];
    let cur = goalIdx;
    while (cur !== -1) {
      chain.push(cur);
      cur = prev[cur];
    }
    chain.reverse();

    const pts = [{ x: sx, z: sz }];
    const lanes = this.trafficMgr.lanes;
    for (const lid of chain) {
      const l = lanes[lid];
      if (!l) continue;
      const step = Math.max(1, Math.floor(l.pts.length / 4));
      for (let k = 0; k < l.pts.length; k += step) {
        pts.push({ x: l.pts[k].x, z: l.pts[k].z });
      }
    }
    pts.push({ x: dx, z: dz });
    return pts;
  }

  plotGpsTo(destX, destZ, label, playerX, playerZ) {
    this.gpsDestination = { x: destX, z: destZ, name: label };
    this.routePoints = this.computeLhtRoute(playerX, playerZ, destX, destZ);
    this._placeMarker(destX, destZ, false);
    this.audio?.playGpsPing?.();
    this.onToast?.(`GPS Route Plotted: ${label}`);
  }

  _placeMarker(x, z, isPickup) {
    const y = this.surfaceSys.sampleSurface(x, z).y + 0.12;
    this.markerGrp.position.set(x, y, z);
    this.markerRing.material = isPickup ? this.pickupMat : this.dropoffMat;
    this.pillarMat.color.setHex(isPickup ? 0xfacc15 : 0x22c55e);
    this.markerGrp.visible = true;
  }

  startRideJob(playerX, playerZ, forceNearest = true) {
    // Pick closest pickup hub (unless already near one) and a scenic drop-off >= 600 m away
    const sorted = [...RIDE_HUBS].sort(
      (a, b) => Math.hypot(a.x - playerX, a.z - playerZ) - Math.hypot(b.x - playerX, b.z - playerZ)
    );
    const pickup = forceNearest ? sorted[0] : RIDE_HUBS[Math.floor(Math.random() * RIDE_HUBS.length)];
    const dropCandidates = RIDE_HUBS.filter((h) => h.id !== pickup.id && Math.hypot(h.x - pickup.x, h.z - pickup.z) > 450);
    const dropoff = dropCandidates[Math.floor(Math.random() * dropCandidates.length)] || sorted[sorted.length - 1];

    this.mode = "RIDE_TO_PICKUP";
    this.pickupHub = pickup;
    this.dropoffHub = dropoff;
    this.boardingTimer = 0;
    this.cleanBonusActive = true;
    this.tripDistM = Math.hypot(dropoff.x - pickup.x, dropoff.z - pickup.z);
    this.fareNpr = Math.round(150 + (this.tripDistM / 1000) * 145);
    this.routePoints = this.computeLhtRoute(playerX, playerZ, pickup.x, pickup.z);
    this._placeMarker(pickup.x, pickup.z, true);

    // Spawn articulated Nepali passenger waiting on curb edge beside pickup ring
    this.passPos.x = pickup.x - 4.2;
    this.passPos.z = pickup.z + 2.4;
    this.passGrp.position.set(this.passPos.x, this.surfaceSys.sampleSurface(this.passPos.x, this.passPos.z).y, this.passPos.z);
    this.passGrp.visible = true;

    this.onToast?.(`Pathao / Taxi Request: ${pickup.name} → ${dropoff.name} (Est. NPR ${this.fareNpr})`);
    this.audio?.playGpsPing?.();
    return this.getStateSnapshot(playerX, playerZ);
  }

  startSajhaBusRoute(playerX, playerZ) {
    this.mode = "SAJHA_BUS";
    this.sajhaIdx = 0;
    let bestD = 1e9;
    for (let i = 0; i < SAJHA_ROUTE_STOPS.length; i++) {
      const d = Math.hypot(SAJHA_ROUTE_STOPS[i].x - playerX, SAJHA_ROUTE_STOPS[i].z - playerZ);
      if (d < bestD) { bestD = d; this.sajhaIdx = i; }
    }
    const stop = SAJHA_ROUTE_STOPS[this.sajhaIdx];
    this.busDwellTimer = 0;
    this.routePoints = this.computeLhtRoute(playerX, playerZ, stop.x, stop.z);
    this._placeMarker(stop.x, stop.z, true);
    this.onToast?.(`Sajha Route Started: Next Stop ${stop.name}`);
    return this.getStateSnapshot(playerX, playerZ);
  }

  cancelJob() {
    this.mode = "IDLE";
    this.pickupHub = null;
    this.dropoffHub = null;
    this.routePoints = [];
    this.gpsDestination = null;
    this.markerGrp.visible = false;
    this.passGrp.visible = false;
    this.onToast?.("Job / GPS Cancelled");
  }

  notifyCollision(impactSpeedMs) {
    if (impactSpeedMs > 6.5 && (this.mode === "RIDE_TO_DROPOFF" || this.mode === "SAJHA_BUS")) {
      this.cleanBonusActive = false;
    }
  }

  notifyWantedTrigger() {
    if (this.mode === "RIDE_TO_DROPOFF") this.cleanBonusActive = false;
  }

  update(dt, phys, spec) {
    const px = phys.onFoot ? phys.charX : phys.x;
    const pz = phys.onFoot ? phys.charZ : phys.z;
    const speedMs = Math.hypot(phys.vx, phys.vz);

    // Subtle idle beacon pulse
    const pulse = 0.72 + 0.28 * Math.sin(performance.now() * 0.004);
    this.pickupMat.opacity = pulse;
    this.dropoffMat.opacity = pulse;

    for (const hb of this.hubBeacons) {
      hb.mesh.visible = this.mode === "IDLE" || this.mode === "GPS_ONLY";
    }

    if (this.mode === "GPS_ONLY" && this.gpsDestination) {
      if (Math.hypot(px - this.gpsDestination.x, pz - this.gpsDestination.z) < 16) {
        this.onToast?.(`Arrived: ${this.gpsDestination.name}`);
        this.mode = "IDLE";
        this.gpsDestination = null;
        this.routePoints = [];
        this.markerGrp.visible = false;
      }
      return;
    }

    if (this.mode === "RIDE_TO_PICKUP" && this.pickupHub) {
      const dPick = Math.hypot(px - this.pickupHub.x, pz - this.pickupHub.z);
      if (dPick < 10.5 && speedMs < 2.2 && !phys.onFoot) {
        this.mode = "RIDE_BOARDING";
        this.boardingTimer = 0;
        this.onToast?.("Passenger Boarding...");
      }
    } else if (this.mode === "RIDE_BOARDING") {
      this.boardingTimer += dt;
      // Walk passenger briskly toward left door / pillion
      const doorX = px + Math.cos(phys.heading) * 1.1;
      const doorZ = pz - Math.sin(phys.heading) * 1.1;
      this.passPos.x = THREE.MathUtils.lerp(this.passPos.x, doorX, Math.min(1, dt * 2.4));
      this.passPos.z = THREE.MathUtils.lerp(this.passPos.z, doorZ, Math.min(1, dt * 2.4));
      this.passPos.phase += dt * 11;
      const sw = Math.sin(this.passPos.phase) * 0.45;
      this.passLegL.rotation.x = sw;
      this.passLegR.rotation.x = -sw;
      this.passGrp.position.set(this.passPos.x, this.surfaceSys.sampleSurface(this.passPos.x, this.passPos.z).y, this.passPos.z);
      this.passGrp.rotation.y = Math.atan2(doorX - this.passPos.x, doorZ - this.passPos.z);

      if (this.boardingTimer >= 1.8) {
        this.passGrp.visible = false;
        this.mode = "RIDE_TO_DROPOFF";
        this.routePoints = this.computeLhtRoute(px, pz, this.dropoffHub.x, this.dropoffHub.z);
        this._placeMarker(this.dropoffHub.x, this.dropoffHub.z, false);
        this.onToast?.(`Drive to ${this.dropoffHub.name} (Meter Live)`);
      }
    } else if (this.mode === "RIDE_TO_DROPOFF" && this.dropoffHub) {
      const dDrop = Math.hypot(px - this.dropoffHub.x, pz - this.dropoffHub.z);
      if (dDrop < 11.5 && speedMs < 2.5 && !phys.onFoot) {
        const bonus = this.cleanBonusActive ? Math.round(this.fareNpr * 0.30) : 0;
        const total = this.fareNpr + bonus;
        this.addCash(total, bonus > 0 ? "Ride + 30% Clean Bonus" : "Ride Complete");
        this.totalJobsCompleted++;
        // Briefly place passenger at destination curb
        this.passPos.x = this.dropoffHub.x - 3.0;
        this.passPos.z = this.dropoffHub.z + 2.0;
        this.passGrp.position.set(this.passPos.x, this.surfaceSys.sampleSurface(this.passPos.x, this.passPos.z).y, this.passPos.z);
        this.passGrp.visible = true;
        this.mode = "IDLE";
        this.routePoints = [];
        this.markerGrp.visible = false;
        this.onToast?.(`Drop-off Complete! +NPR ${total}${bonus > 0 ? " (Clean Driving +30%)" : ""}`);
      }
    } else if (this.mode === "SAJHA_BUS") {
      if (spec.id !== "sajha_ev") {
        this.onToast?.("Switch to Sajha EV Bus to continue Bus Route!");
        this.cancelJob();
        return;
      }
      const stop = SAJHA_ROUTE_STOPS[this.sajhaIdx];
      const dStop = Math.hypot(px - stop.x, pz - stop.z);
      if (dStop < 12.0 && speedMs < 1.2) {
        if (this.busDwellTimer === 0) {
          this.ambientAudio?.playAirBrakeHiss?.({ x: px, y: phys.y, z: pz });
          this.onToast?.(`Boarding at ${stop.name}... (Hold 3s)`);
        }
        this.busDwellTimer += dt;
        if (this.busDwellTimer >= 3.0) {
          this.addCash(350, `${stop.name} Stop`);
          this.totalJobsCompleted++;
          this.busDwellTimer = 0;
          this.sajhaIdx = (this.sajhaIdx + 1) % SAJHA_ROUTE_STOPS.length;
          const next = SAJHA_ROUTE_STOPS[this.sajhaIdx];
          this.routePoints = this.computeLhtRoute(px, pz, next.x, next.z);
          this._placeMarker(next.x, next.z, true);
          this.onToast?.(`+NPR 350! Next Bay: ${next.name}`);
        }
      } else {
        this.busDwellTimer = Math.max(0, this.busDwellTimer - dt);
      }
    }
  }

  getStateSnapshot(playerX = 0, playerZ = 0) {
    let targetName = "--";
    let distM = 0;
    if (this.mode === "RIDE_TO_PICKUP" && this.pickupHub) {
      targetName = `Pickup: ${this.pickupHub.name}`;
      distM = Math.round(Math.hypot(this.pickupHub.x - playerX, this.pickupHub.z - playerZ));
    } else if (this.mode === "RIDE_BOARDING") {
      targetName = `Boarding at ${this.pickupHub?.name || "Pickup"}`;
      distM = 0;
    } else if (this.mode === "RIDE_TO_DROPOFF" && this.dropoffHub) {
      targetName = `Drop: ${this.dropoffHub.name}`;
      distM = Math.round(Math.hypot(this.dropoffHub.x - playerX, this.dropoffHub.z - playerZ));
    } else if (this.mode === "SAJHA_BUS") {
      const stop = SAJHA_ROUTE_STOPS[this.sajhaIdx];
      targetName = `Bus Bay: ${stop.name}`;
      distM = Math.round(Math.hypot(stop.x - playerX, stop.z - playerZ));
    } else if (this.mode === "GPS_ONLY" && this.gpsDestination) {
      targetName = `GPS: ${this.gpsDestination.name}`;
      distM = Math.round(Math.hypot(this.gpsDestination.x - playerX, this.gpsDestination.z - playerZ));
    }
    return {
      mode: this.mode,
      walletNpr: this.walletNpr,
      totalJobsCompleted: this.totalJobsCompleted,
      totalEarnedNpr: this.totalEarnedNpr,
      fareNpr: this.fareNpr,
      cleanBonusActive: this.cleanBonusActive,
      targetName,
      distM,
      busDwellPct: this.mode === "SAJHA_BUS" ? Math.round((this.busDwellTimer / 3.0) * 100) : 0,
      hasRoute: this.routePoints.length >= 2,
      routePointCount: this.routePoints.length,
    };
  }
}
