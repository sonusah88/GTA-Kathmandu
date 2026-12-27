/**
 * Pillar 2: Heavy GTA V-Style 4-Layer Collision Sound Effects + Continuous Wall/Guardrail Scrape.
 * Triggered directly from physics impulses with 120 ms per-body cooldown so rapid micro-contacts never clip.
 */
export class CollisionAudioSystem {
  constructor(masterBus) {
    this.bus = masterBus;
    this.cooldowns = new Map();
    this.scrapeActive = false;
    this.scrapeGain = null;
    this.scrapeBp = null;
    this.scrapeTimer = null;
  }

  _canTrigger(key = "world") {
    const now = performance.now();
    const prev = this.cooldowns.get(key) || 0;
    if (now - prev < 120) return false;
    this.cooldowns.set(key, now);
    if (this.cooldowns.size > 120) {
      for (const [k, t] of this.cooldowns) {
        if (now - t > 2000) this.cooldowns.delete(k);
      }
    }
    return true;
  }

  _makeCrunchCurve() {
    const n = 256;
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      c[i] = Math.tanh(x * 4.5);
    }
    return c;
  }

  playCollision(speedMs, kind = "building", pos = null, bodyKey = null) {
    if (!this.bus?.ctx || this.bus.muted || !this.bus.buses.collisionsAndSfx) return;
    const key = bodyKey || kind || "world";
    if (!this._canTrigger(key)) return;

    const relSpeedKmh = Math.max(4, (Number(speedMs) || 6) * 3.6);
    const impulseNorm = Math.max(0.12, Math.min(1.0, relSpeedKmh / 85));
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;

    let dest = this.bus.buses.collisionsAndSfx;
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z)) {
      const p = this.bus.createSpatialPanner(pos.x, pos.y || 1.0, pos.z, 14, 150);
      if (p) {
        p.connect(this.bus.buses.collisionsAndSfx);
        dest = p;
      }
    }

    // LAYER 1: Sub-Bass Chassis Impact Thud (115 Hz -> 32 Hz pitch drop)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "triangle";
    subOsc.frequency.setValueAtTime(115, now);
    subOsc.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.58 * impulseNorm, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    subOsc.connect(subGain);
    subGain.connect(dest);
    subOsc.start(now);
    subOsc.stop(now + 0.28);

    // LAYER 2: Metallic Crunch & Crumple (FM inharmonic partials + distorted noise burst)
    const carOsc = ctx.createOscillator();
    const modOsc = ctx.createOscillator();
    const modGain = ctx.createGain();
    const crunchGain = ctx.createGain();
    carOsc.type = "sawtooth";
    modOsc.type = "square";
    const baseClang = kind === "pole" || kind === "guardrail" || kind === "bridge_railing" ? 540 : 280;
    carOsc.frequency.setValueAtTime(baseClang, now);
    carOsc.frequency.exponentialRampToValueAtTime(baseClang * 0.42, now + 0.28);
    modOsc.frequency.setValueAtTime(1120, now);
    modGain.gain.setValueAtTime(420 * impulseNorm, now);
    crunchGain.gain.setValueAtTime(0.001, now);
    crunchGain.gain.linearRampToValueAtTime(0.32 * impulseNorm, now + 0.01);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    modOsc.connect(modGain);
    modGain.connect(carOsc.frequency);
    carOsc.connect(crunchGain);
    crunchGain.connect(dest);
    modOsc.start(now);
    carOsc.start(now);
    modOsc.stop(now + 0.32);
    carOsc.stop(now + 0.32);

    if (this.bus.noiseBuf) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = this.bus.noiseBuf;
      const ws = ctx.createWaveShaper();
      ws.curve = this._makeCrunchCurve();
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(kind === "concrete_divider" || kind === "wall" ? 920 : 1280, now);
      bp.Q.value = 1.1;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.38 * impulseNorm, now + 0.008);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22 + impulseNorm * 0.20);
      nSrc.connect(ws);
      ws.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      nSrc.start(now);
      nSrc.stop(now + 0.45);
    }

    // LAYER 3: Windshield / Headlight Glass Shatter on strong hits (relSpeedKmh >= 38)
    if (relSpeedKmh >= 38) {
      const shards = 14;
      for (let i = 0; i < shards; i++) {
        const dtShard = 0.015 + (i / shards) * 0.22 + Math.random() * 0.03;
        const t = now + dtShard;
        const chOsc = ctx.createOscillator();
        const chG = ctx.createGain();
        chOsc.type = "sine";
        chOsc.frequency.setValueAtTime(3500 + Math.random() * 6800, t);
        chG.gain.setValueAtTime(0.055 * impulseNorm, t);
        chG.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
        chOsc.connect(chG);
        chG.connect(dest);
        chOsc.start(t);
        chOsc.stop(t + 0.10);
      }
      if (this.bus.noiseBuf) {
        const gSrc = ctx.createBufferSource();
        gSrc.buffer = this.bus.noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.setValueAtTime(4200, now + 0.02);
        const gg = ctx.createGain();
        gg.gain.setValueAtTime(0.18 * impulseNorm, now + 0.02);
        gg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        gSrc.connect(hp);
        hp.connect(gg);
        gg.connect(dest);
        gSrc.start(now + 0.02);
        gSrc.stop(now + 0.36);
      }
    }

    // LAYER 4: Surface-Specific Character (Vehicle slam + alarm, Pole ring, Ped thud)
    if (kind === "ai_vehicle" || kind === "vehicle" || kind === "taxi" || kind === "bus") {
      // Hollow sheet-metal slam + brief car-alarm chirp on heavy crashes
      const metal = ctx.createOscillator();
      const mg = ctx.createGain();
      metal.type = "sine";
      metal.frequency.setValueAtTime(210, now);
      metal.frequency.exponentialRampToValueAtTime(95, now + 0.18);
      mg.gain.setValueAtTime(0.28 * impulseNorm, now);
      mg.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
      metal.connect(mg);
      mg.connect(dest);
      metal.start(now);
      metal.stop(now + 0.22);

      if (impulseNorm > 0.65) {
        for (let a = 0; a < 3; a++) {
          const at = now + 0.35 + a * 0.42;
          const al = ctx.createOscillator();
          const ag = ctx.createGain();
          al.type = "square";
          al.frequency.setValueAtTime(1180, at);
          al.frequency.setValueAtTime(940, at + 0.12);
          ag.gain.setValueAtTime(0.045, at);
          ag.gain.exponentialRampToValueAtTime(0.001, at + 0.24);
          al.connect(ag);
          ag.connect(dest);
          al.start(at);
          al.stop(at + 0.26);
        }
      }
    } else if (kind === "pole" || kind === "gantry_pylon" || kind === "guardrail" || kind === "bridge_railing") {
      const ring = ctx.createOscillator();
      const rg = ctx.createGain();
      ring.type = "sine";
      ring.frequency.setValueAtTime(760, now);
      rg.gain.setValueAtTime(0.22 * impulseNorm, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      ring.connect(rg);
      rg.connect(dest);
      ring.start(now);
      ring.stop(now + 0.58);
    } else if (kind === "pedestrian") {
      const pedThud = ctx.createOscillator();
      const pg = ctx.createGain();
      pedThud.type = "sine";
      pedThud.frequency.setValueAtTime(140, now);
      pedThud.frequency.exponentialRampToValueAtTime(38, now + 0.15);
      pg.gain.setValueAtTime(0.32, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      pedThud.connect(pg);
      pg.connect(dest);
      pedThud.start(now);
      pedThud.stop(now + 0.18);
    }
  }

  triggerScrape(lateralSpeedMs = 4.0) {
    if (!this.bus?.ctx || this.bus.muted || !this.bus.noiseBuf || lateralSpeedMs < 2.2) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;

    if (!this.scrapeGain) {
      const src = ctx.createBufferSource();
      src.buffer = this.bus.noiseBuf;
      src.loop = true;
      const ws = ctx.createWaveShaper();
      ws.curve = this._makeCrunchCurve();
      this.scrapeBp = ctx.createBiquadFilter();
      this.scrapeBp.type = "bandpass";
      this.scrapeBp.frequency.value = 1600;
      this.scrapeBp.Q.value = 2.2;
      this.scrapeGain = ctx.createGain();
      this.scrapeGain.gain.value = 0;
      src.connect(ws);
      ws.connect(this.scrapeBp);
      this.scrapeBp.connect(this.scrapeGain);
      this.scrapeGain.connect(this.bus.buses.collisionsAndSfx);
      src.start();
    }

    const vol = Math.min(0.24, (lateralSpeedMs / 18) * 0.22);
    this.scrapeGain.gain.setTargetAtTime(vol, now, 0.025);
    this.scrapeBp.frequency.setTargetAtTime(1350 + Math.min(1200, lateralSpeedMs * 75), now, 0.04);

    clearTimeout(this.scrapeTimer);
    this.scrapeTimer = setTimeout(() => {
      if (this.scrapeGain && this.bus?.ctx) {
        this.scrapeGain.gain.setTargetAtTime(0, this.bus.ctx.currentTime, 0.04);
      }
    }, 140);
  }
}
