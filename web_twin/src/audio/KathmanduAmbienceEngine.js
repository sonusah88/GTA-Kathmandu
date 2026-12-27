/**
 * Pillar 5: Living Kathmandu Environment, Crowd, Heritage, Airport & Weather Soundscape.
 * - Urban street chatter + khalasi/vendor voice barks near stops + Traffic Police whistle trills.
 * - Pashupatinath zone: bronze temple bells (wav + harmonic shimmer) + Bagmati River flow.
 * - TIA Airport (VNKT) zone: 3D panning commercial jet flyover/takeoff roar + apron hum.
 * - Weather & Time-of-Day: Monsoon rain (with cozy inside-vehicle roof muffle!) + thunderclaps,
 *   morning Himalayan birdsong, and nighttime crickets/street dog barks.
 */
export class KathmanduAmbienceEngine {
  constructor(masterBus, voiceBarks = null) {
    this.bus = masterBus;
    this.voices = voiceBarks;
    this.started = false;
    this.lastBellTime = 0;
    this.lastBirdTime = 0;
    this.lastCricketTime = 0;
    this.lastThunderTime = 0;
    this.lastWhistleTime = 0;
    this.lastAiBrakeTime = 0;
    this.lastPedThudTime = 0;
    this._bellBuffer = null;
  }

  ensureInit() {
    if (this.started || !this.bus?.ctx || !this.bus.buses.environmentAndCrowd) return this.started;
    const ctx = this.bus.ctx;
    const out = this.bus.buses.environmentAndCrowd;
    this.started = true;

    if (this.bus.noiseBuf) {
      // 1. Busy Kathmandu Crowd / Street Chatter + Traffic Wash
      this.crowdSrc = ctx.createBufferSource();
      this.crowdSrc.buffer = this.bus.noiseBuf;
      this.crowdSrc.loop = true;
      this.crowdBp = ctx.createBiquadFilter();
      this.crowdBp.type = "bandpass";
      this.crowdBp.frequency.value = 540;
      this.crowdBp.Q.value = 0.75;
      this.crowdGain = ctx.createGain();
      this.crowdGain.gain.value = 0.08;
      this.crowdSrc.connect(this.crowdBp);
      this.crowdBp.connect(this.crowdGain);
      this.crowdGain.connect(out);
      this.crowdSrc.start();

      // 2. Monsoon Rain Layer (lowpass muffles cozily when seated inside vehicle)
      this.rainSrc = ctx.createBufferSource();
      this.rainSrc.buffer = this.bus.noiseBuf;
      this.rainSrc.loop = true;
      this.rainHp = ctx.createBiquadFilter();
      this.rainHp.type = "highpass";
      this.rainHp.frequency.value = 850;
      this.rainMuffle = ctx.createBiquadFilter();
      this.rainMuffle.type = "lowpass";
      this.rainMuffle.frequency.value = 5200;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0.0;
      this.rainSrc.connect(this.rainHp);
      this.rainHp.connect(this.rainMuffle);
      this.rainMuffle.connect(this.rainGain);
      this.rainGain.connect(out);
      this.rainSrc.start();

      // 3. Spatial 3D Bagmati River & Pashupatinath Temple Gorge
      this.pashuPanner = this.bus.createSpatialPanner(1230.55, 5.0, -2239.71, 60, 520);
      this.riverGain = ctx.createGain();
      this.riverGain.gain.value = 0.28;
      this.riverSrc = ctx.createBufferSource();
      this.riverSrc.buffer = this.bus.noiseBuf;
      this.riverSrc.loop = true;
      const rivLp = ctx.createBiquadFilter();
      rivLp.type = "lowpass";
      rivLp.frequency.value = 560;
      this.riverSrc.connect(rivLp);
      rivLp.connect(this.pashuPanner);
      this.pashuPanner.connect(this.riverGain);
      this.riverGain.connect(out);
      this.riverSrc.start();

      // 4. Spatial 3D TIA Runway 02/20 Jet Flyover & Apron Bed
      this.jetPanner = this.bus.createSpatialPanner(2180, 45, -725, 110, 1750);
      this.jetGain = ctx.createGain();
      this.jetGain.gain.value = 0.0;
      this.jetSrc = ctx.createBufferSource();
      this.jetSrc.buffer = this.bus.noiseBuf;
      this.jetSrc.loop = true;
      this.jetBp = ctx.createBiquadFilter();
      this.jetBp.type = "bandpass";
      this.jetBp.frequency.value = 280;
      this.jetBp.Q.value = 0.9;
      this.jetSrc.connect(this.jetBp);
      this.jetBp.connect(this.jetPanner);
      this.jetPanner.connect(this.jetGain);
      this.jetGain.connect(out);
      this.jetSrc.start();
    }

    // Load Pashupatinath real temple bell WAV buffer asynchronously
    this.bus.loadDecodedBuffer("./assets/audio/temple_bell_chime.wav").then((buf) => {
      if (buf) this._bellBuffer = buf;
    });

    return true;
  }

  _safeSet(param, val, now, tc = 0.08) {
    if (param && Number.isFinite(val) && Number.isFinite(now)) {
      param.setTargetAtTime(val, now, tc);
    }
  }

  triggerTempleBell(pos = null) {
    if (!this.ensureInit() || this.bus.muted) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const p = pos
      ? this.bus.createSpatialPanner(pos.x, pos.y || 5, pos.z, 55, 500)
      : this.pashuPanner;
    const dest = p || this.bus.buses.environmentAndCrowd;
    if (p && p !== this.pashuPanner) p.connect(this.bus.buses.environmentAndCrowd);

    if (this._bellBuffer) {
      const s = ctx.createBufferSource();
      s.buffer = this._bellBuffer;
      const g = ctx.createGain();
      g.gain.value = 0.45;
      s.connect(g);
      g.connect(dest);
      s.start(now);
    } else {
      for (const [f, amp] of [[528, 0.22], [1056, 0.12], [1584, 0.07]]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(amp, now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 2.4);
        o.connect(g);
        g.connect(dest);
        o.start(now);
        o.stop(now + 2.45);
      }
    }
  }

  triggerBirdChirp() {
    if (!this.ensureInit() || this.bus.muted) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const base = 2400 + Math.random() * 1100;
    for (let k = 0; k < 2; k++) {
      const t = now + k * 0.11;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * 1.32, t + 0.055);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);
      o.connect(g);
      g.connect(this.bus.buses.environmentAndCrowd);
      o.start(t);
      o.stop(t + 0.09);
    }
  }

  triggerNightCricket() {
    if (!this.ensureInit() || this.bus.muted) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    for (let k = 0; k < 3; k++) {
      const t = now + k * 0.075;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(4250 + Math.random() * 250, t);
      g.gain.setValueAtTime(0.025, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.045);
      o.connect(g);
      g.connect(this.bus.buses.environmentAndCrowd);
      o.start(t);
      o.stop(t + 0.05);
    }
  }

  triggerThunderclap() {
    if (!this.ensureInit() || this.bus.muted || !this.bus.noiseBuf) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.bus.noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(220, now);
    lp.frequency.exponentialRampToValueAtTime(65, now + 1.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.45, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.bus.buses.environmentAndCrowd);
    src.start(now);
    src.stop(now + 2.45);
  }

  playPoliceWhistle(pos = null) {
    if (!this.ensureInit() || this.bus.muted) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    if (now - this.lastWhistleTime < 4.0) return;
    this.lastWhistleTime = now;

    const o = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(2880, now);
    lfo.frequency.setValueAtTime(36, now);
    lfoG.gain.setValueAtTime(175, now);
    lfo.connect(lfoG);
    lfoG.connect(o.frequency);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    o.connect(g);

    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z)) {
      const p = this.bus.createSpatialPanner(pos.x, pos.y || 1.6, pos.z, 12, 95);
      if (p) {
        g.connect(p);
        p.connect(this.bus.buses.environmentAndCrowd);
      } else {
        g.connect(this.bus.buses.environmentAndCrowd);
      }
    } else {
      g.connect(this.bus.buses.environmentAndCrowd);
    }
    lfo.start(now);
    o.start(now);
    lfo.stop(now + 0.36);
    o.stop(now + 0.36);
  }

  update(dt, playerPhys, trafficMgr, crowdMgr, wPreset = null, jetPos = null, vehicleAudio = null, collisionAudio = null) {
    if (!this.ensureInit() || !this.bus.ctx || this.bus.muted) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const px = playerPhys.onFoot ? playerPhys.charX : playerPhys.x;
    const py = playerPhys.onFoot ? playerPhys.charY : playerPhys.y;
    const pz = playerPhys.onFoot ? playerPhys.charZ : playerPhys.z;
    const isNight = Boolean(wPreset?.night);
    const isRaining = Boolean(wPreset?.rain);
    const inVeh = !playerPhys.onFoot;

    // 1. Dynamic Kathmandu Crowd Chatter + Busy Urban Wash
    const activePeds = crowdMgr?.activeCount || 40;
    const urbanBed = Math.min(0.16, 0.055 + (activePeds / 90) * 0.08) * (isNight ? 0.32 : 1.0) * (inVeh ? 0.65 : 1.0);
    this._safeSet(this.crowdGain.gain, urbanBed, now, 0.25);

    // Occasional ambient khalasi/vendor call near active urban stops
    if (!isNight && activePeds > 15 && Math.random() < dt * 0.09) {
      this.voices?.triggerBark?.("ambient", { x: px + 14, y: py + 1.5, z: pz - 12 });
    }

    // 2. Monsoon Rain + Vehicle Interior Muffler + Rolling Thunderclaps
    this._safeSet(this.rainGain.gain, isRaining ? (inVeh ? 0.14 : 0.26) : 0.0, now, 0.25);
    this._safeSet(this.rainMuffle.frequency, inVeh ? 1350 : 6200, now, 0.2);
    if (isRaining && now - this.lastThunderTime > 12.0 && Math.random() < dt * 0.12) {
      this.lastThunderTime = now;
      this.triggerThunderclap();
    }

    // 3. Pashupatinath Temple Zone (1230, -2240)
    const distPashu = Math.hypot(px - 1230.55, pz + 2239.71);
    if (distPashu < 420 && now - this.lastBellTime > 4.2) {
      this.lastBellTime = now;
      this.triggerTempleBell({ x: 1230.55, y: 6.0, z: -2239.71 });
    }

    // 4. TIA Airport Zone (Sinamangal / Runway 02/20 around +1750..+2450, -1900..+650)
    const distTia = Math.hypot(px - 2100, pz + 725);
    if (jetPos && this.jetPanner?.positionX) {
      this._safeSet(this.jetPanner.positionX, jetPos.x, now, 0.08);
      this._safeSet(this.jetPanner.positionY, jetPos.y, now, 0.08);
      this._safeSet(this.jetPanner.positionZ, jetPos.z, now, 0.08);
    }
    const jetProx = distTia < 1200 ? Math.max(0.08, 1.0 - distTia / 1200) * 0.34 : 0.04;
    this._safeSet(this.jetGain.gain, jetProx, now, 0.25);

    // 5. Morning Birdsong vs Night Crickets
    if (!isNight && !isRaining && now - this.lastBirdTime > 4.5 && Math.random() < dt * 0.28) {
      this.lastBirdTime = now;
      this.triggerBirdChirp();
    } else if (isNight && !isRaining && now - this.lastCricketTime > 2.6 && Math.random() < dt * 0.45) {
      this.lastCricketTime = now;
      this.triggerNightCricket();
    }
  }
}
