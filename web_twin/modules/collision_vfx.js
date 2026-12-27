import * as THREE from "three";

/**
 * GPU-Friendly Instanced Collision VFX & Persistent Skidmark System.
 * Renders ballistic HDR metallic sparks, Kathmandu impact dust & tire drift smoke,
 * radiator steam puffs, and a ring-buffered 1,200-quad asphalt skidmark strip.
 */
export class CollisionVFXManager {
  constructor(scene, surfaceSys) {
    this.scene = scene;
    this.surfaceSys = surfaceSys;

    // 1. Metallic HDR Sparks Pool (180 instanced streaks)
    this.maxSparks = 180;
    this.sparks = Array.from({ length: this.maxSparks }, () => ({
      active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4,
    }));
    this.sparkCursor = 0;
    const sparkGeo = new THREE.BoxGeometry(0.035, 0.035, 0.36);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.2, 2.1, 0.55), // HDR emissive below 3.5 clamp for crisp selective bloom
      toneMapped: false,
    });
    this.sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, this.maxSparks);
    this.sparkInst.frustumCulled = false;
    this.sparkInst.count = 0;
    this.scene.add(this.sparkInst);

    // 2. Impact Dust, Drift Smoke & Radiator Steam Pool (120 instanced soft clouds)
    this.maxPuffs = 120;
    this.puffs = Array.from({ length: this.maxPuffs }, () => ({
      active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.8, size0: 0.4, size1: 1.8, colorHex: 0xb8ad99,
    }));
    this.puffCursor = 0;
    const puffGeo = new THREE.DodecahedronGeometry(0.5, 0);
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    this.puffInst = new THREE.InstancedMesh(puffGeo, puffMat, this.maxPuffs);
    this.puffInst.frustumCulled = false;
    this.puffInst.count = 0;
    this.scene.add(this.puffInst);

    // 3. Persistent Ring-Buffered Tire Skidmarks (1,200 quads = 7,200 vertices)
    this.maxSkidQuads = 1200;
    this.skidHead = 0;
    this.skidCount = 0;
    const vCount = this.maxSkidQuads * 6;
    this.skidPos = new Float32Array(vCount * 3);
    this.skidGeo = new THREE.BufferGeometry();
    this.skidGeo.setAttribute("position", new THREE.BufferAttribute(this.skidPos, 3));
    this.skidGeo.setDrawRange(0, 0);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x111317,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -5,
      side: THREE.DoubleSide,
    });
    this.skidMesh = new THREE.Mesh(this.skidGeo, skidMat);
    this.skidMesh.frustumCulled = false;
    this.skidMesh.renderOrder = 4;
    this.scene.add(this.skidMesh);

    this._lastWheelSkid = [null, null, null, null];
    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();
    this._lookVec = new THREE.Vector3();
    this.activeSparkCount = 0;
    this.activePuffCount = 0;
    this.totalSparksEmitted = 0;
    this.totalPuffsEmitted = 0;
    this.totalLeavesEmitted = 0;
  }

  emitLeavesBurst(x, y, z, colorHex = 0x55a630, count = 14) {
    this.totalLeavesEmitted += count;
    for (let i = 0; i < count; i++) {
      const p = this.puffs[this.puffCursor];
      this.puffCursor = (this.puffCursor + 1) % this.maxPuffs;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 1.4;
      p.y = y + Math.random() * 0.8;
      p.z = z + (Math.random() - 0.5) * 1.4;
      p.vx = (Math.random() - 0.5) * 5.2;
      p.vy = 1.6 + Math.random() * 3.8;
      p.vz = (Math.random() - 0.5) * 5.2;
      p.maxLife = 0.75 + Math.random() * 0.55;
      p.life = p.maxLife;
      p.size0 = 0.22;
      p.size1 = 0.44;
      p.colorHex = i % 3 === 0 ? colorHex : (i % 3 === 1 ? 0x3b7d34 : 0x65a346);
    }
  }

  emitSparks(x, y, z, nx = 0, nz = 1, count = 18, speedScale = 1.0) {
    this.totalSparksEmitted += count;
    for (let i = 0; i < count; i++) {
      const s = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.maxSparks;
      const spread = 1.3;
      const spd = (3.5 + Math.random() * 7.5) * speedScale;
      s.active = true;
      s.x = x + (Math.random() - 0.5) * 0.25;
      s.y = y + Math.random() * 0.22;
      s.z = z + (Math.random() - 0.5) * 0.25;
      s.vx = (nx + (Math.random() - 0.5) * spread) * spd;
      s.vy = 2.2 + Math.random() * 5.2 * speedScale;
      s.vz = (nz + (Math.random() - 0.5) * spread) * spd;
      s.maxLife = 0.25 + Math.random() * 0.35;
      s.life = s.maxLife;
    }
  }

  emitDustOrSmoke(x, y, z, count = 8, isSmoke = false, spread = 1.2) {
    this.totalPuffsEmitted += count;
    const colorHex = isSmoke ? 0xd2d6dc : 0xb8ab95;
    for (let i = 0; i < count; i++) {
      const p = this.puffs[this.puffCursor];
      this.puffCursor = (this.puffCursor + 1) % this.maxPuffs;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * spread * 0.6;
      p.y = y + 0.15 + Math.random() * 0.25;
      p.z = z + (Math.random() - 0.5) * spread * 0.6;
      p.vx = (Math.random() - 0.5) * spread * (isSmoke ? 0.9 : 2.2);
      p.vy = (isSmoke ? 0.75 : 0.45) + Math.random() * 1.1;
      p.vz = (Math.random() - 0.5) * spread * (isSmoke ? 0.9 : 2.2);
      p.maxLife = isSmoke ? (0.65 + Math.random() * 0.45) : (0.55 + Math.random() * 0.40);
      p.life = p.maxLife;
      p.size0 = isSmoke ? 0.32 : 0.42;
      p.size1 = isSmoke ? 1.55 : 2.10;
      p.colorHex = colorHex;
    }
  }

  stampWheelSkid(wheelIdx, wx, surfY, wz, heading, halfWidth = 0.13) {
    const prev = this._lastWheelSkid[wheelIdx];
    const curr = { x: wx, y: surfY + 0.015, z: wz };
    if (!prev) {
      this._lastWheelSkid[wheelIdx] = curr;
      return;
    }
    const dx = curr.x - prev.x;
    const dz = curr.z - prev.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return;
    if (dist > 3.5) {
      this._lastWheelSkid[wheelIdx] = curr;
      return;
    }
    const dirX = dx / dist, dirZ = dz / dist;
    const rx = -dirZ * halfWidth, rz = dirX * halfWidth;

    const base = this.skidHead * 18;
    const arr = this.skidPos;
    // Triangle 1
    arr[base + 0] = prev.x - rx; arr[base + 1] = prev.y; arr[base + 2] = prev.z - rz;
    arr[base + 3] = prev.x + rx; arr[base + 4] = prev.y; arr[base + 5] = prev.z + rz;
    arr[base + 6] = curr.x + rx; arr[base + 7] = curr.y; arr[base + 8] = curr.z + rz;
    // Triangle 2
    arr[base + 9] = prev.x - rx;  arr[base + 10] = prev.y; arr[base + 11] = prev.z - rz;
    arr[base + 12] = curr.x + rx; arr[base + 13] = curr.y; arr[base + 14] = curr.z + rz;
    arr[base + 15] = curr.x - rx; arr[base + 16] = curr.y; arr[base + 17] = curr.z - rz;

    this.skidHead = (this.skidHead + 1) % this.maxSkidQuads;
    this.skidCount = Math.min(this.maxSkidQuads, this.skidCount + 1);
    this.skidGeo.attributes.position.needsUpdate = true;
    this.skidGeo.setDrawRange(0, this.skidCount * 6);
    this._lastWheelSkid[wheelIdx] = curr;
  }

  clearWheelSkidChain(wheelIdx) {
    this._lastWheelSkid[wheelIdx] = null;
  }

  clearAll() {
    this.skidHead = 0;
    this.skidCount = 0;
    this.skidGeo.setDrawRange(0, 0);
    this._lastWheelSkid.fill(null);
  }

  update(dt) {
    // Update Sparks
    let sCount = 0;
    for (let i = 0; i < this.maxSparks; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) { s.active = false; continue; }
      s.vy -= 14.5 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const gY = this.surfaceSys ? this.surfaceSys.sampleSurface(s.x, s.z).y : 0;
      if (s.y < gY + 0.02) {
        s.y = gY + 0.02;
        s.vy = Math.abs(s.vy) * 0.42;
        s.vx *= 0.78;
        s.vz *= 0.78;
      }
      this._dummy.position.set(s.x, s.y, s.z);
      this._lookVec.set(s.x + s.vx, s.y + s.vy, s.z + s.vz);
      this._dummy.lookAt(this._lookVec);
      const tScale = Math.max(0.15, s.life / s.maxLife);
      const speedLen = Math.min(2.2, Math.hypot(s.vx, s.vy, s.vz) * 0.14);
      this._dummy.scale.set(tScale, tScale, Math.max(0.4, speedLen));
      this._dummy.updateMatrix();
      this.sparkInst.setMatrixAt(sCount++, this._dummy.matrix);
    }
    this.sparkInst.count = sCount;
    this.activeSparkCount = sCount;
    if (sCount > 0) this.sparkInst.instanceMatrix.needsUpdate = true;

    // Update Dust & Smoke Puffs
    let pCount = 0;
    for (let i = 0; i < this.maxPuffs; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= Math.max(0, 1 - 1.8 * dt);
      p.vz *= Math.max(0, 1 - 1.8 * dt);
      const age = 1.0 - p.life / p.maxLife;
      const sc = THREE.MathUtils.lerp(p.size0, p.size1, age) * Math.sin((1 - age) * Math.PI * 0.5);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(age * 1.2, age * 2.1, 0);
      this._dummy.scale.set(sc, sc * 0.72, sc);
      this._dummy.updateMatrix();
      this.puffInst.setMatrixAt(pCount, this._dummy.matrix);
      this._col.setHex(p.colorHex);
      this.puffInst.setColorAt(pCount, this._col);
      pCount++;
    }
    this.puffInst.count = pCount;
    this.activePuffCount = pCount;
    if (pCount > 0) {
      this.puffInst.instanceMatrix.needsUpdate = true;
      if (this.puffInst.instanceColor) this.puffInst.instanceColor.needsUpdate = true;
    }
  }
}
