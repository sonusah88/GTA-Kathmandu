import * as THREE from "three";

/**
 * Live Visual Physics Diagnostics Overlay (toggleable via F4 or HUD button).
 * Displays 4-wheel suspension rays, ground contact & tire-bottom spheres,
 * vehicle hull OBB, CoM marker, sampled road collision grid, and nearby colliders.
 */
export class PhysicsDebugVisualizer {
  constructor(scene, surfaceSys, colliderGrid) {
    this.scene = scene;
    this.surfaceSys = surfaceSys;
    this.colliderGrid = colliderGrid;
    this.enabled = false;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this._lastGridX = 1e9;
    this._lastGridZ = 1e9;

    // 1. Vehicle OBB wireframe + CoM sphere
    this.hullMesh = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.82, 1.55, 4.46)),
      new THREE.LineBasicMaterial({ color: 0x00ff88, depthTest: false })
    );
    this.hullMesh.renderOrder = 50;
    this.group.add(this.hullMesh);

    this.comMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff00ff, depthTest: false })
    );
    this.comMesh.renderOrder = 51;
    this.group.add(this.comMesh);

    // 2. 4 Wheel Contact Spheres (yellow = surface hit) + Tire Bottoms (cyan) + Rays
    this.wheelHitSpheres = [];
    this.tireBotSpheres = [];
    this.rayLines = [];
    const hitGeo = new THREE.SphereGeometry(0.10, 8, 8);
    const botGeo = new THREE.SphereGeometry(0.07, 8, 8);
    for (let i = 0; i < 4; i++) {
      const hs = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ color: 0xfacc15, depthTest: false }));
      const bs = new THREE.Mesh(botGeo, new THREE.MeshBasicMaterial({ color: 0x22d3ee, depthTest: false }));
      const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]);
      const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0x4ade80, depthTest: false }));
      hs.renderOrder = 52;
      bs.renderOrder = 53;
      ray.renderOrder = 52;
      this.group.add(hs, bs, ray);
      this.wheelHitSpheres.push(hs);
      this.tireBotSpheres.push(bs);
      this.rayLines.push(ray);
    }

    // 3. Local Sampled Road & Surface Collision Wireframe Grid (44m x 44m, 2m step)
    this.gridN = 22;
    this.gridStep = 2.0;
    const gridPos = new Float32Array((this.gridN + 1) * (this.gridN + 1) * 3);
    const gridCol = new Float32Array((this.gridN + 1) * (this.gridN + 1) * 3);
    const indices = [];
    const stride = this.gridN + 1;
    for (let r = 0; r < this.gridN; r++) {
      for (let c = 0; c < this.gridN; c++) {
        const i = r * stride + c;
        indices.push(i, i + 1, i, i + stride);
      }
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute("position", new THREE.BufferAttribute(gridPos, 3));
    sGeo.setAttribute("color", new THREE.BufferAttribute(gridCol, 3));
    sGeo.setIndex(indices);
    this.surfaceWire = new THREE.LineSegments(
      sGeo,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72 })
    );
    this.group.add(this.surfaceWire);

    // 4. Nearby Collider Pool (red OBBs / orange AI boxes)
    this.colliderLines = new THREE.Group();
    this.group.add(this.colliderLines);
    this._boxEdgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 3.2, 1));
    this._redMat = new THREE.LineBasicMaterial({ color: 0xff4444 });
    this._orangeMat = new THREE.LineBasicMaterial({ color: 0xfb923c });
    this._cyanMat = new THREE.LineBasicMaterial({ color: 0x22d3ee });
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    this.group.visible = this.enabled;
    const el = document.getElementById("phys-debug-panel");
    if (el) el.style.display = this.enabled ? "block" : "none";
    if (this.enabled) {
      this._lastGridX = 1e9;
      this._lastGridZ = 1e9;
    }
  }

  _rebuildSurfaceGrid(cx, cz) {
    const pos = this.surfaceWire.geometry.attributes.position;
    const col = this.surfaceWire.geometry.attributes.color;
    const half = (this.gridN * this.gridStep) * 0.5;
    const baseX = Math.round(cx) - half;
    const baseZ = Math.round(cz) - half;
    let idx = 0;
    for (let r = 0; r <= this.gridN; r++) {
      for (let c = 0; c <= this.gridN; c++) {
        const wx = baseX + c * this.gridStep;
        const wz = baseZ + r * this.gridStep;
        const s = this.surfaceSys.sampleSurface(wx, wz);
        pos.setXYZ(idx, wx, s.y + 0.04, wz);
        if (s.kind === "bridge") {
          col.setXYZ(idx, 0.2, 1.0, 0.9);
        } else if (s.kind !== "terrain") {
          col.setXYZ(idx, 0.2, 0.95, 0.35);
        } else {
          col.setXYZ(idx, 0.85, 0.65, 0.2);
        }
        idx++;
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this._lastGridX = cx;
    this._lastGridZ = cz;
  }

  _rebuildNearbyColliders(cx, cz, aiTraffic) {
    while (this.colliderLines.children.length) {
      this.colliderLines.remove(this.colliderLines.children[0]);
    }
    const items = this.colliderGrid.queryNearby(cx, cz, 52);
    for (let i = 0; i < Math.min(48, items.length); i++) {
      const it = items[i];
      const baseY = it.minY !== null && it.minY !== undefined ? it.minY : this.surfaceSys.sampleSurface(it.x, it.z).y;
      const mat = it.kind === "building" ? this._redMat : (it.kind === "road_closed_barricade" ? this._cyanMat : this._orangeMat);
      const line = new THREE.LineSegments(this._boxEdgeGeo, mat);
      const hScale = it.minY !== null && it.maxY !== null ? Math.max(0.4, (it.maxY - it.minY) / 3.2) : 1.0;
      if (it.type === "circle") {
        line.scale.set(it.r * 2, hScale, it.r * 2);
      } else {
        line.scale.set(it.hw * 2, hScale, it.hd * 2);
        line.rotation.y = Math.atan2(-it.sin, it.cos);
      }
      line.position.set(it.x, baseY + 1.6 * hScale, it.z);
      this.colliderLines.add(line);
    }
    for (let i = 0; i < aiTraffic.length; i++) {
      const ai = aiTraffic[i];
      if (!ai.mesh?.visible) continue;
      const p = ai.mesh.position;
      if ((p.x - cx) ** 2 + (p.z - cz) ** 2 > 55 * 55) continue;
      const cs = ai.mesh.userData?.collisionSpec || { w: 1.8, l: 4.0 };
      const line = new THREE.LineSegments(this._boxEdgeGeo, this._orangeMat);
      line.scale.set(cs.w, 0.7, cs.l);
      line.position.set(p.x, p.y + 1.0, p.z);
      line.rotation.y = ai.mesh.rotation.y;
      this.colliderLines.add(line);
    }
  }

  update(phys, spec, aiTraffic, acPhys = null) {
    if (!this.enabled) return;

    if (acPhys && acPhys.active) {
      this.hullMesh.position.set(acPhys.x, acPhys.y + 2.6, acPhys.z);
      this.hullMesh.rotation.set(acPhys.pitch, acPhys.heading, acPhys.roll);
      this.comMesh.position.set(acPhys.x, acPhys.y + 2.2, acPhys.z);
      for (let i = 0; i < 4; i++) {
        const gd = acPhys.gearDebug[Math.min(i, acPhys.gearDebug.length - 1)];
        this.wheelHitSpheres[i].position.set(gd.wx || acPhys.x, (gd.surfY ?? acPhys.y) + 0.04, gd.wz || acPhys.z);
        this.tireBotSpheres[i].position.set(gd.wx || acPhys.x, (gd.wheelBottomY ?? acPhys.y) + 0.04, gd.wz || acPhys.z);
        const posAttr = this.rayLines[i].geometry.attributes.position;
        posAttr.setXYZ(0, gd.wx || acPhys.x, gd.surfY ?? acPhys.y, gd.wz || acPhys.z);
        posAttr.setXYZ(1, gd.wx || acPhys.x, acPhys.y + 1.85, gd.wz || acPhys.z);
        posAttr.needsUpdate = true;
      }
      if (Math.hypot(acPhys.x - this._lastGridX, acPhys.z - this._lastGridZ) > 5.0) {
        this._rebuildSurfaceGrid(acPhys.x, acPhys.z);
        this._rebuildNearbyColliders(acPhys.x, acPhys.z, aiTraffic);
      }
      const el = document.getElementById("phys-debug-panel");
      if (el) {
        const maxPenMm = Math.max(...acPhys.gearDebug.map((g) => g.penMm || 0));
        el.innerHTML =
          `<b>AIRCRAFT PHYSICS DEBUG (B / F4)</b> | ${acPhys.spec.name} | N1=${Math.round(acPhys.throttleN1 * 100)}% | Spd=${acPhys.getSpeedKts().toFixed(1)} kts | Brake=${acPhys.parkingBrake ? "PARK" : "OFF"} | MaxPen=${maxPenMm.toFixed(2)}mm<br>` +
          acPhys.gearDebug.map((g) => `${g.name} [${g.surfaceType}] surf=${g.surfY}m bot=${g.wheelBottomY}m pen=${g.penMm}mm`).join("<br>");
      }
      return;
    }

    // 1. Hull & CoM
    this.hullMesh.position.set(phys.x, phys.y + 0.95 + phys.chassisHeave, phys.z);
    this.hullMesh.rotation.set(phys.pitch, phys.heading, phys.roll);
    this.comMesh.position.set(phys.x, phys.y + 0.72 + phys.chassisHeave, phys.z);

    // 2. 4 Wheel Contact & Suspension Rays
    for (let i = 0; i < 4; i++) {
      const wd = phys.wheelDebug[Math.min(i, phys.wheelDebug.length - 1)];
      this.wheelHitSpheres[i].position.set(wd.wx, wd.surfY + 0.03, wd.wz);
      this.tireBotSpheres[i].position.set(wd.wx, wd.tireBottomY + 0.03, wd.wz);
      const posAttr = this.rayLines[i].geometry.attributes.position;
      posAttr.setXYZ(0, wd.wx, wd.surfY, wd.wz);
      posAttr.setXYZ(1, wd.wx, phys.y + spec.wheelRadius + phys.chassisHeave + 0.35, wd.wz);
      posAttr.needsUpdate = true;
    }

    // 3. Re-sample surface grid and nearby static colliders when moved > 5m (or on first frame)
    if (Math.hypot(phys.x - this._lastGridX, phys.z - this._lastGridZ) > 5.0) {
      this._rebuildSurfaceGrid(phys.x, phys.z);
      this._rebuildNearbyColliders(phys.x, phys.z, aiTraffic);
    }

    // 4. Live mini-HUD telemetry readout (Clearance, Penetration, LastImpact, ActiveColliders)
    const el = document.getElementById("phys-debug-panel");
    if (el) {
      const maxPen = Math.max(...phys.wheelDebug.map((w) => w.penetrationM));
      const clearance = (spec.clearance || 0.21) + phys.chassisHeave;
      const lines = phys.wheelDebug.map((w, idx) =>
        `W${idx} [${w.kind}] surf=${w.surfY.toFixed(3)}m bot=${w.tireBottomY.toFixed(3)}m pen=${w.penetrationM.toFixed(4)}m`
      );
      el.innerHTML =
        `<b>PHYSICS DEBUG (B / F4)</b> | GroundClearance_m=${clearance.toFixed(3)}m | WheelPenetration_m=${maxPen.toFixed(4)}m | LastImpact_m/s=${phys.lastImpactSpeedMs.toFixed(2)} (${phys.lastCollisionKind || "none"}) | ActiveColliders=${this.colliderGrid.totalStaticBodies}<br>` +
        `chassisY=${phys.y.toFixed(3)}m heave=${(phys.chassisHeave * 100).toFixed(1)}cm step=${phys.physicsMs.toFixed(2)}ms | pitch=${(phys.pitch * 57.3).toFixed(1)}° roll=${(phys.roll * 57.3).toFixed(1)}° slip=${phys.tireSlip.toFixed(2)} knocked=${phys.knockedCount}<br>` +
        lines.join("<br>");
    }
  }
}
