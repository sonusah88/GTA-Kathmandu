import * as THREE from "three";

/**
 * Physical Jet Blast & Prop Wash System (VNKT / KTM Aprons & Runways).
 * Projects dynamic conical exhaust volumes behind active high-thrust aircraft:
 *  - A320 / Widebody Jet: 45 m long x 14 m wide cone when N1 > 40%
 *  - ATR-72 Turboprop: 28 m long x 9 m wide prop-wash cone when N1 > 40%
 * Applies physical Rapier-style pushback velocity, suspension buffeting,
 * prop scattering, and tarmac dust/spray bursts.
 */
export class JetBlastSystem {
  constructor(surfaceSys, airportPhys = null) {
    this.surfaceSys = surfaceSys;
    this.airportPhys = airportPhys;
    this.emitters = [];
    this.lastPlayerPushMs2 = 0;
    this.lastPlayerN1 = 0;
    this.totalBlastFrames = 0;
  }

  clearEmitters() {
    this.emitters.length = 0;
  }

  registerEmitter(emitter) {
    this.emitters.push(emitter);
  }

  /**
   * Steps jet blast physics against player vehicle/character & nearby sleeping airport props.
   */
  step(dt, phys, spec, vfx, audio, isWet = false) {
    this.lastPlayerPushMs2 = 0;
    this.lastPlayerN1 = 0;
    if (!this.emitters.length) return;

    const px = phys.onFoot ? phys.charX : phys.x;
    const pz = phys.onFoot ? phys.charZ : phys.z;
    const py = phys.onFoot ? phys.charY : phys.y;

    for (let ei = 0; ei < this.emitters.length; ei++) {
      const em = this.emitters[ei];
      if (!em.active || em.n1Pct <= 40) continue;

      const thrustFrac = THREE.MathUtils.clamp((em.n1Pct - 40) / 60, 0, 1);
      const coneLen = em.coneLenM || 45.0;
      const halfConeW = (em.coneWidthM || 14.0) * 0.5;
      // Exhaust travels opposite to aircraft nose forward vector
      const bx = em.exhaustDirX;
      const bz = em.exhaustDirZ;
      const rx = -bz;
      const rz = bx;

      // Ambient tarmac swirl particles behind active spooling jet when player is nearby
      if ((px - em.x) ** 2 + (pz - em.z) ** 2 < 120 * 120 && Math.random() < 0.45) {
        const dP = 8 + Math.random() * (coneLen * 0.65);
        const lP = (Math.random() - 0.5) * halfConeW * (0.4 + dP / coneLen);
        vfx?.emitDustOrSmoke?.(
          em.x + bx * dP + rx * lP,
          em.y + 0.35,
          em.z + bz * dP + rz * lP,
          isWet ? 2 : 1,
          isWet,
          1.2
        );
      }

      // 1. Player check
      const dx = px - em.x;
      const dz = pz - em.z;
      const along = dx * bx + dz * bz;
      const lat = Math.abs(dx * rx + dz * rz);
      const localHalfW = THREE.MathUtils.lerp(2.4, halfConeW, THREE.MathUtils.clamp(along / coneLen, 0, 1));
      if (along > 3.5 && along < coneLen && lat < localHalfW && Math.abs(py - em.y) < 6.5) {
        const distFalloff = 1.0 - along / coneLen;
        const latFalloff = 1.0 - (lat / localHalfW) * 0.55;
        const massScale = phys.onFoot ? 2.1 : THREE.MathUtils.clamp(1900 / (spec.massKg || 1900), 0.35, 1.5);
        const pushAccel = (em.maxAccelMs2 || 13.5) * thrustFrac * distFalloff * latFalloff * massScale;

        if (phys.onFoot) {
          phys.charX += bx * pushAccel * dt * 0.6;
          phys.charZ += bz * pushAccel * dt * 0.6;
        } else {
          phys.vx += bx * pushAccel * dt;
          phys.vz += bz * pushAccel * dt;
          phys.chassisVelY += (Math.random() - 0.5) * pushAccel * 0.08 * dt;
          phys.roll += (Math.random() - 0.5) * 0.012 * thrustFrac;
        }
        this.lastPlayerPushMs2 = Number(pushAccel.toFixed(2));
        this.lastPlayerN1 = em.n1Pct;
        this.totalBlastFrames++;

        if (Math.random() < 0.75) {
          vfx?.emitDustOrSmoke?.(px, py + 0.35, pz, 3, isWet, 1.5);
        }
      }

      // 2. Wake and push nearby sleeping airport props inside exhaust blast
      if (this.airportPhys?.sleepingProps) {
        const props = this.airportPhys.sleepingProps;
        for (let pi = 0; pi < props.length; pi++) {
          const pr = props[pi];
          const pdx = pr.x - em.x, pdz = pr.z - em.z;
          const pAlong = pdx * bx + pdz * bz;
          if (pAlong <= 2.5 || pAlong >= coneLen) continue;
          const pLat = Math.abs(pdx * rx + pdz * rz);
          const pHalfW = THREE.MathUtils.lerp(2.2, halfConeW, pAlong / coneLen);
          if (pLat < pHalfW && Math.abs(pr.y - em.y) < 4.5) {
            const pAccel = (em.maxAccelMs2 || 13.5) * thrustFrac * (1 - pAlong / coneLen) * 1.4;
            pr.asleep = false;
            pr.awakeTimer = 2.5;
            pr.vx += bx * pAccel * dt;
            pr.vz += bz * pAccel * dt;
          }
        }
      }
    }
  }
}
