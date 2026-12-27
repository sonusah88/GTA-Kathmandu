/**
 * Pillar 6: Crisp GTA V-Style Gameplay, UI & Police Siren Sound Effects.
 * - Smartphone open/close/tap clicks, GPS lock ping, Job accepted, NPR Cash earned chime,
 *   Mod Shop wrench + spray hiss, Petrol pump ding, Airport Boom Gate beep, Pelican Crossing
 *   button + walk beeps, Radio Wheel slow-mo whoosh + FM static burst, and Police alternating wail/yelp.
 */
export class GameUISfx {
  constructor(masterBus) {
    this.bus = masterBus;
    this.sirenPhase = 0;
    this.nextSirenTime = 0;
  }

  _out() {
    return this.bus?.buses?.collisionsAndSfx || null;
  }

  playUiTap(high = false) {
    if (!this.bus?.ctx || this.bus.muted || !this._out()) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(high ? 1420 : 1080, now);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    o.connect(g);
    g.connect(this._out());
    o.start(now);
    o.stop(now + 0.05);
  }

  playPhoneToggle(opening = true) {
    if (!this.bus?.ctx || this.bus.muted || !this._out()) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(opening ? 520 : 880, now);
    o.frequency.exponentialRampToValueAtTime(opening ? 980 : 460, now + 0.09);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    o.connect(g);
    g.connect(this._out());
    o.start(now);
    o.stop(now + 0.12);
  }

  playCashChime() {
    if (!this.bus?.ctx || this.bus.muted || !this._out()) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    for (const [idx, f] of [[0, 987.77], [1, 1318.51]]) {
      const t = now + idx * 0.075;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(g);
      g.connect(this._out());
      o.start(t);
      o.stop(t + 0.25);
    }
  }

  playGpsPing() {
    if (!this.bus?.ctx || this.bus.muted || !this._out()) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(880, now);
    o.frequency.setValueAtTime(1174.66, now + 0.07);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    o.connect(g);
    g.connect(this._out());
    o.start(now);
    o.stop(now + 0.24);
  }

  playBeep(freq = 1180) {
    if (!this.bus?.ctx || this.bus.muted || !this._out()) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    o.connect(g);
    g.connect(this._out());
    o.start(now);
    o.stop(now + 0.15);
  }

  playRadioWheelWhoosh(opening = true) {
    if (!this.bus?.ctx || this.bus.muted || !this.bus.noiseBuf || !this._out()) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.bus.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(opening ? 700 : 320, now);
    bp.frequency.exponentialRampToValueAtTime(opening ? 260 : 760, now + 0.18);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
    src.connect(bp);
    bp.connect(g);
    g.connect(this._out());
    src.start(now);
    src.stop(now + 0.21);
  }

  stepPoliceSiren(wantedLevel, closestDist, pos = null) {
    if (!this.bus?.ctx || this.bus.muted || wantedLevel < 2 || closestDist > 165 || !this._out()) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    if (now < this.nextSirenTime) return;
    this.nextSirenTime = now + 0.52;

    const vol = Math.max(0.04, Math.min(1.0, 1.0 - closestDist / 165)) * 0.18;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2100;
    osc.type = "sawtooth";
    const hi = this.sirenPhase % 2 === 0;
    osc.frequency.setValueAtTime(hi ? 680 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(hi ? 980 : 680, now + 0.48);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.04);
    g.gain.setValueAtTime(vol, now + 0.42);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.51);

    osc.connect(lp);
    lp.connect(g);
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z)) {
      const p = this.bus.createSpatialPanner(pos.x, pos.y || 1.8, pos.z, 18, 165);
      if (p) {
        g.connect(p);
        p.connect(this._out());
      } else {
        g.connect(this._out());
      }
    } else {
      g.connect(this._out());
    }
    osc.start(now);
    osc.stop(now + 0.52);
    this.sirenPhase++;
  }
}
