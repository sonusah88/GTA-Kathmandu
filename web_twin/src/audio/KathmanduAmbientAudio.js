/**
 * Post-April 14, 2017 "No Horn" Kathmandu Traffic, EV Whine, Diesel Air-Brakes,
 * Police Whistle, Pedestrian Impact Thuds & Angry Nepali Road-Rage Voice Reactions.
 */
export class KathmanduAmbientAudio {
  constructor(audioEngine) {
    this.base = audioEngine;
    this.evOsc = null;
    this.evGain = null;
    this.initialized = false;
    this.lastPoliteHorn = 0;
    this.lastPedImpact = 0;
  }

  _ensureInit() {
    if (this.initialized || !this.base?.ctx || !this.base?.buses?.environmentAndCrowd) return false;
    const ctx = this.base.ctx;
    this.initialized = true;

    this.evOsc = ctx.createOscillator();
    this.evOsc.type = "sine";
    this.evOsc.frequency.value = 540;
    this.evGain = ctx.createGain();
    this.evGain.gain.value = 0.0;
    this.evOsc.connect(this.evGain);
    this.evGain.connect(this.base.buses.environmentAndCrowd);
    this.evOsc.start();
    return true;
  }

  playPoliteAiHorn(pos, kind = "taxi") {
    if (!this.base?.ctx || this.base.muted) return;
    const now = this.base.ctx.currentTime;
    if (now - this.lastPoliteHorn < 3.6) return;
    this.lastPoliteHorn = now;
    this.base.vehicle?.playSpatialAiHorn(pos, kind);
    if (Math.random() < 0.65) {
      this.base.voices?.triggerBark("nearmiss", pos);
    }
  }

  playPoliceWhistle(pos) {
    this.base.ambience?.playPoliceWhistle(pos);
  }

  playAirBrakeHiss(pos) {
    this.base.vehicle?.playAirBrakeRelease(pos);
  }

  playPedestrianThud(pos) {
    if (!this.base?.ctx || this.base.muted) return;
    const now = performance.now();
    if (now - this.lastPedImpact < 350) return;
    this.lastPedImpact = now;
    this.base.collision?.playCollision(9.5, "pedestrian", pos, "pedestrian_hit");
    this.base.voices?.triggerBark("ped", pos, true);
  }

  update(playerPhys, trafficMgr, _crowdMgr) {
    if (!this._ensureInit() || this.base.muted || !this.base.ctx) return;
    const now = this.base.ctx.currentTime;
    const px = playerPhys.x, pz = playerPhys.z;

    let nearestEvDist = 999;
    let nearestEvSpeed = 0;
    if (trafficMgr?.vehicles) {
      for (const v of trafficMgr.vehicles) {
        if (!v.grp.visible || !v.spec.ev || v.speed < 0.8) continue;
        const d = Math.hypot(v.grp.position.x - px, v.grp.position.z - pz);
        if (d < nearestEvDist) {
          nearestEvDist = d;
          nearestEvSpeed = v.speed;
        }
      }
    }
    const evVol = nearestEvDist < 36 ? (1 - nearestEvDist / 36) * 0.04 : 0.0;
    this.base._safeSet(this.evGain.gain, evVol, now, 0.08);
    this.base._safeSet(this.evOsc.frequency, 420 + nearestEvSpeed * 28, now, 0.08);
  }
}
