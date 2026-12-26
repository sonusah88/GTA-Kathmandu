export class KathmanduAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.lastBellTime = 0;
  }

  unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.started = true;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.45;
    this.master.connect(this.ctx.destination);

    // 1. Dynamic Scorpio 2.2L Diesel Engine Synth (linked to RPM + cockpit filter)
    this.engFilter = this.ctx.createBiquadFilter();
    this.engFilter.type = "lowpass";
    this.engFilter.frequency.value = 380;
    this.engGain = this.ctx.createGain();
    this.engGain.gain.value = 0.08;
    this.engFilter.connect(this.engGain);
    this.engGain.connect(this.master);

    this.engOsc1 = this.ctx.createOscillator();
    this.engOsc1.type = "sawtooth";
    this.engOsc1.frequency.value = 36;
    this.engOsc2 = this.ctx.createOscillator();
    this.engOsc2.type = "triangle";
    this.engOsc2.frequency.value = 72;
    this.engOsc1.connect(this.engFilter);
    this.engOsc2.connect(this.engFilter);
    this.engOsc1.start();
    this.engOsc2.start();

    // 2. Shared Noise Buffer for Tire Roll + Rain + Jet Roar
    const bufSize = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) ch[i] = Math.random() * 2 - 1;

    // Tire rolling noise
    this.tireSrc = this.ctx.createBufferSource();
    this.tireSrc.buffer = noiseBuf;
    this.tireSrc.loop = true;
    this.tireFilter = this.ctx.createBiquadFilter();
    this.tireFilter.type = "bandpass";
    this.tireFilter.frequency.value = 420;
    this.tireGain = this.ctx.createGain();
    this.tireGain.gain.value = 0;
    this.tireSrc.connect(this.tireFilter);
    this.tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.master);
    this.tireSrc.start();

    // Monsoon Rain layer
    this.rainSrc = this.ctx.createBufferSource();
    this.rainSrc.buffer = noiseBuf;
    this.rainSrc.loop = true;
    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = "highpass";
    this.rainFilter.frequency.value = 950;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    this.rainSrc.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.master);
    this.rainSrc.start();

    // 3. Spatial 3D Panner: Pashupatinath Bagmati River & Temple Gorge
    this.pashuPanner = this.ctx.createPanner();
    this.pashuPanner.panningModel = "HRTF";
    this.pashuPanner.distanceModel = "inverse";
    this.pashuPanner.refDistance = 45;
    this.pashuPanner.maxDistance = 450;
    this.pashuPanner.positionX.value = 1230.55;
    this.pashuPanner.positionY.value = 5.0;
    this.pashuPanner.positionZ.value = -2239.71;
    this.pashuGain = this.ctx.createGain();
    this.pashuGain.gain.value = 0.25;
    this.pashuPanner.connect(this.pashuGain);
    this.pashuGain.connect(this.master);

    this.riverSrc = this.ctx.createBufferSource();
    this.riverSrc.buffer = noiseBuf;
    this.riverSrc.loop = true;
    const riverFilt = this.ctx.createBiquadFilter();
    riverFilt.type = "lowpass";
    riverFilt.frequency.value = 520;
    this.riverSrc.connect(riverFilt);
    riverFilt.connect(this.pashuPanner);
    this.riverSrc.start();

    // 4. Spatial 3D Panner: TIA Runway 02/20 Jet Flyover
    this.jetPanner = this.ctx.createPanner();
    this.jetPanner.panningModel = "HRTF";
    this.jetPanner.distanceModel = "inverse";
    this.jetPanner.refDistance = 90;
    this.jetPanner.maxDistance = 1600;
    this.jetGain = this.ctx.createGain();
    this.jetGain.gain.value = 0.22;
    this.jetPanner.connect(this.jetGain);
    this.jetGain.connect(this.master);

    this.jetSrc = this.ctx.createBufferSource();
    this.jetSrc.buffer = noiseBuf;
    this.jetSrc.loop = true;
    const jetFilt = this.ctx.createBiquadFilter();
    jetFilt.type = "bandpass";
    jetFilt.frequency.value = 260;
    this.jetSrc.connect(jetFilt);
    jetFilt.connect(this.jetPanner);
    this.jetSrc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  playHorn() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (const freq of [392, 494]) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      o.connect(g);
      g.connect(this.master);
      o.start(now);
      o.stop(now + 0.24);
    }
  }

  playImpact(strength) {
    if (!this.ctx || this.muted || strength <= 0.05) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(95, now);
    o.frequency.exponentialRampToValueAtTime(28, now + 0.16);
    g.gain.setValueAtTime(0.28 * strength, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.2);
  }

  _triggerTempleBell() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(660, now);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    o.connect(g);
    g.connect(this.pashuPanner);
    o.start(now);
    o.stop(now + 1.85);
  }

  _safeSet(param, val, now, tc) {
    if (param && Number.isFinite(val) && Number.isFinite(now)) {
      param.setTargetAtTime(val, now, tc);
    }
  }

  update(camera, phys, throttle, isRaining, wetRoad, isCockpit, jetPos) {
    if (!this.ctx || !this.started) return;
    const now = this.ctx.currentTime;

    // Sync AudioListener to camera pose safely
    const L = this.ctx.listener;
    if (L.positionX) {
      this._safeSet(L.positionX, camera.position.x, now, 0.03);
      this._safeSet(L.positionY, camera.position.y, now, 0.03);
      this._safeSet(L.positionZ, camera.position.z, now, 0.03);
    }

    // Engine synth driven by real physics RPM & on-foot state
    const speedMs = Math.hypot(phys.vx, phys.vz);
    if (phys.onFoot) {
      this._safeSet(this.engGain.gain, 0.012, now, 0.1);
      this._safeSet(this.tireGain.gain, 0, now, 0.1);
    } else {
      const baseFreq = 24 + (phys.rpm / 4000) * 82;
      this._safeSet(this.engOsc1.frequency, baseFreq, now, 0.05);
      this._safeSet(this.engOsc2.frequency, baseFreq * 2.02, now, 0.05);
      this._safeSet(this.engFilter.frequency, isCockpit ? 240 + (phys.rpm / 4000) * 260 : 420 + (phys.rpm / 4000) * 650, now, 0.05);
      this._safeSet(this.engGain.gain, 0.055 + Math.abs(throttle) * 0.055, now, 0.06);

      const tireVol = Math.min(0.14, (speedMs / 35) * (wetRoad ? 0.14 : 0.08));
      this._safeSet(this.tireGain.gain, tireVol, now, 0.08);
      this._safeSet(this.tireFilter.frequency, wetRoad ? 780 : 380 + speedMs * 12, now, 0.08);
    }

    this._safeSet(this.rainGain.gain, isRaining ? 0.12 : 0.0, now, 0.2);

    if (jetPos && this.jetPanner.positionX) {
      this._safeSet(this.jetPanner.positionX, jetPos.x, now, 0.05);
      this._safeSet(this.jetPanner.positionY, jetPos.y, now, 0.05);
      this._safeSet(this.jetPanner.positionZ, jetPos.z, now, 0.05);
    }

    // Periodic spatial Pashupatinath bell when near temple
    if (now - this.lastBellTime > 4.5 && Math.hypot(camera.position.x - 1230, camera.position.z + 2240) < 380) {
      this.lastBellTime = now;
      this._triggerTempleBell();
    }
  }
}
