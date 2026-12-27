/**
 * Pillar 1: Realistic Multi-Layered Vehicle Engines, Turbo Spool, Gear Dips,
 * Authentic Multi-Harmonic Nepali Horns (Hold & Tap + 3D AI Horns),
 * Tire Screech / Wet Spray, Suspension Curb Clunk, Door/Ignition & Wind Rush.
 */
export class VehicleAudioSystem {
  constructor(masterBus) {
    this.bus = masterBus;
    this.started = false;
    this.hornHold = null; // { oscs, gain }
    this.hornActive = false;
    this.lastGear = 1;
    this.gearDip = 1.0;
    this.gearDipTimer = 0;
    this.lastWheelY = [null, null, null, null];
    this.lastSuspensionTime = 0;
    this.lastAiHorn = 0;
    this.lastAirBrake = 0;
    this.wasOnFoot = false;
    this.wasMovingFast = false;
  }

  _makeGrowlCurve(amount = 8) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((1 + amount) * x) / (1 + amount * Math.abs(x));
    }
    return curve;
  }

  ensureInit() {
    if (this.started || !this.bus?.ctx || !this.bus.buses.vehiclesAndHorns) return this.started;
    const ctx = this.bus.ctx;
    const out = this.bus.buses.vehiclesAndHorns;
    this.started = true;

    // 1. Multi-layer Engine Synth -> Waveshaper -> Dynamic Lowpass -> EngGain
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0.0;
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = "lowpass";
    this.engFilter.frequency.value = 420;
    this.engFilter.Q.value = 1.4;

    this.engDrive = ctx.createWaveShaper();
    this.engDrive.curve = this._makeGrowlCurve(5.5);

    this.engOscSub = ctx.createOscillator();
    this.engOscSub.type = "sawtooth";
    this.engOscSub.frequency.value = 34;

    this.engOscHarm = ctx.createOscillator();
    this.engOscHarm.type = "triangle";
    this.engOscHarm.frequency.value = 68;

    this.engOscPulse = ctx.createOscillator();
    this.engOscPulse.type = "sawtooth";
    this.engOscPulse.frequency.value = 51;

    this.engSubGain = ctx.createGain();
    this.engSubGain.gain.value = 0.65;
    this.engHarmGain = ctx.createGain();
    this.engHarmGain.gain.value = 0.45;
    this.engPulseGain = ctx.createGain();
    this.engPulseGain.gain.value = 0.28;

    this.engOscSub.connect(this.engSubGain);
    this.engOscHarm.connect(this.engHarmGain);
    this.engOscPulse.connect(this.engPulseGain);
    this.engSubGain.connect(this.engDrive);
    this.engHarmGain.connect(this.engDrive);
    this.engPulseGain.connect(this.engDrive);
    this.engDrive.connect(this.engFilter);
    this.engFilter.connect(this.engGain);
    this.engGain.connect(out);

    this.engOscSub.start();
    this.engOscHarm.start();
    this.engOscPulse.start();

    // 2. Turbocharger / EV Inverter Whine Layer
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = "sine";
    this.turboOsc.frequency.value = 1850;
    this.turboBp = ctx.createBiquadFilter();
    this.turboBp.type = "bandpass";
    this.turboBp.frequency.value = 2100;
    this.turboBp.Q.value = 2.6;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0.0;
    this.turboOsc.connect(this.turboBp);
    this.turboBp.connect(this.turboGain);
    this.turboGain.connect(out);
    this.turboOsc.start();

    // 3. Tire Road Roll + Wind Rush + Dual-Band Screech
    if (this.bus.noiseBuf) {
      this.tireSrc = ctx.createBufferSource();
      this.tireSrc.buffer = this.bus.noiseBuf;
      this.tireSrc.loop = true;
      this.tireFilter = ctx.createBiquadFilter();
      this.tireFilter.type = "bandpass";
      this.tireFilter.frequency.value = 460;
      this.tireGain = ctx.createGain();
      this.tireGain.gain.value = 0.0;
      this.tireSrc.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(out);
      this.tireSrc.start();

      // Wind rush > 65 km/h
      this.windSrc = ctx.createBufferSource();
      this.windSrc.buffer = this.bus.noiseBuf;
      this.windSrc.loop = true;
      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = "lowpass";
      this.windFilter.frequency.value = 520;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0.0;
      this.windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(out);
      this.windSrc.start();

      // Pink-noise squeal layer
      this.skidNoiseSrc = ctx.createBufferSource();
      this.skidNoiseSrc.buffer = this.bus.noiseBuf;
      this.skidNoiseSrc.loop = true;
      this.skidBp1 = ctx.createBiquadFilter();
      this.skidBp1.type = "bandpass";
      this.skidBp1.frequency.value = 950;
      this.skidBp1.Q.value = 8.0;
      this.skidBp2 = ctx.createBiquadFilter();
      this.skidBp2.type = "bandpass";
      this.skidBp2.frequency.value = 2400;
      this.skidBp2.Q.value = 7.5;
      this.skidGain = ctx.createGain();
      this.skidGain.gain.value = 0.0;
      this.skidNoiseSrc.connect(this.skidBp1);
      this.skidNoiseSrc.connect(this.skidBp2);
      this.skidBp1.connect(this.skidGain);
      this.skidBp2.connect(this.skidGain);
      this.skidGain.connect(out);
      this.skidNoiseSrc.start();
    }

    return true;
  }

  _safeSet(param, val, now, tc = 0.05) {
    if (param && Number.isFinite(val) && Number.isFinite(now)) {
      param.setTargetAtTime(val, now, tc);
    }
  }

  _hornProfileForVehicle(vehId = "toyota_fortuner") {
    if (vehId === "sajha_ev" || vehId === "nepal_yatayat") {
      return { freqs: [285, 355], bellHz: 950, wave: "sawtooth", ramp: 0.045, gain: 0.34 };
    }
    if (vehId === "safa_tempo" || vehId === "pulsar_220" || vehId === "royal_enfield" || vehId === "dio_scooter") {
      return { freqs: [680, 860], bellHz: 1850, wave: "square", ramp: 0.012, gain: 0.22 };
    }
    // Fortuner / Scorpio / Taxi dual-tone Roots/Bosch wind-tone horn
    return { freqs: [415, 518], bellHz: 1400, wave: "sawtooth", ramp: 0.015, gain: 0.30 };
  }

  startHorn(vehId = "toyota_fortuner") {
    if (!this.ensureInit() || this.bus.muted || this.hornActive) return;
    this.hornActive = true;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const prof = this._hornProfileForVehicle(vehId);

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(prof.bellHz, now);
    bp.Q.value = 1.65;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(prof.gain, now + prof.ramp);

    bp.connect(g);
    g.connect(this.bus.buses.vehiclesAndHorns);

    const oscs = prof.freqs.map((freq) => {
      const o = ctx.createOscillator();
      o.type = prof.wave;
      o.frequency.setValueAtTime(freq, now);
      o.connect(bp);
      o.start(now);
      return o;
    });

    this.hornHold = { oscs, gain: g, bp };
  }

  stopHorn() {
    if (!this.hornActive) return;
    this.hornActive = false;
    const h = this.hornHold;
    this.hornHold = null;
    if (!h || !this.bus?.ctx) return;
    const now = this.bus.ctx.currentTime;
    try {
      h.gain.gain.cancelScheduledValues(now);
      h.gain.gain.setTargetAtTime(0.0001, now, 0.02);
      setTimeout(() => {
        for (const o of h.oscs) {
          try { o.stop(); o.disconnect(); } catch {}
        }
        try { h.bp.disconnect(); h.gain.disconnect(); } catch {}
      }, 95);
    } catch {}
  }

  playHornPulse(vehId = "toyota_fortuner", durationSec = 0.18) {
    this.startHorn(vehId);
    clearTimeout(this._hornPulseTimer);
    this._hornPulseTimer = setTimeout(() => this.stopHorn(), Math.max(80, durationSec * 1000));
  }

  playSpatialAiHorn(pos, vehKind = "taxi") {
    if (!this.ensureInit() || this.bus.muted || !pos) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    if (now - this.lastAiHorn < 2.2) return;
    this.lastAiHorn = now;

    const vehMap = {
      sajha_ev: "sajha_ev",
      nepal_yatayat: "nepal_yatayat",
      safa_tempo: "safa_tempo",
      moto: "pulsar_220",
      scooter: "dio_scooter",
    };
    const prof = this._hornProfileForVehicle(vehMap[vehKind] || "toyota_fortuner");
    const panner = this.bus.createSpatialPanner(pos.x, pos.y || 1.2, pos.z, 10, 95);
    if (!panner) return;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(prof.bellHz, now);
    bp.Q.value = 1.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(prof.gain * 0.72, now + prof.ramp);
    g.gain.setValueAtTime(prof.gain * 0.72, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    bp.connect(g);
    g.connect(panner);
    panner.connect(this.bus.buses.vehiclesAndHorns);

    for (const freq of prof.freqs) {
      const o = ctx.createOscillator();
      o.type = prof.wave;
      o.frequency.setValueAtTime(freq, now);
      o.connect(bp);
      o.start(now);
      o.stop(now + 0.26);
    }
  }

  playAirBrakeRelease(pos = null) {
    if (!this.ensureInit() || this.bus.muted || !this.bus.noiseBuf) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    if (now - this.lastAirBrake < 2.2) return;
    this.lastAirBrake = now;

    const src = ctx.createBufferSource();
    src.buffer = this.bus.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(2400, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(hp);
    hp.connect(g);
    if (pos) {
      const p = this.bus.createSpatialPanner(pos.x, pos.y || 1.2, pos.z, 10, 95);
      if (p) {
        g.connect(p);
        p.connect(this.bus.buses.vehiclesAndHorns);
      } else {
        g.connect(this.bus.buses.vehiclesAndHorns);
      }
    } else {
      g.connect(this.bus.buses.vehiclesAndHorns);
    }
    src.start(now);
    src.stop(now + 0.44);
  }

  playDoorAndIgnition(entering = true) {
    if (!this.ensureInit() || this.bus.muted) return;
    const ctx = this.bus.ctx;
    const out = this.bus.buses.vehiclesAndHorns;
    const now = ctx.currentTime;

    // Metallic latch click + heavy SUV door thud
    const latch = ctx.createOscillator();
    const lg = ctx.createGain();
    latch.type = "square";
    latch.frequency.setValueAtTime(1650, now);
    latch.frequency.exponentialRampToValueAtTime(520, now + 0.04);
    lg.gain.setValueAtTime(0.08, now);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    latch.connect(lg);
    lg.connect(out);
    latch.start(now);
    latch.stop(now + 0.05);

    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = "sine";
    thud.frequency.setValueAtTime(98, now + 0.06);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.20);
    tg.gain.setValueAtTime(0.26, now + 0.06);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    thud.connect(tg);
    tg.connect(out);
    thud.start(now + 0.06);
    thud.stop(now + 0.23);

    // 0.65 s starter motor crank + diesel ignition catch when entering
    if (entering) {
      for (let k = 0; k < 4; k++) {
        const t = now + 0.24 + k * 0.11;
        const cOsc = ctx.createOscillator();
        const cg = ctx.createGain();
        cOsc.type = "sawtooth";
        cOsc.frequency.setValueAtTime(145, t);
        cOsc.frequency.linearRampToValueAtTime(195, t + 0.06);
        cg.gain.setValueAtTime(0.09, t);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        cOsc.connect(cg);
        cg.connect(out);
        cOsc.start(t);
        cOsc.stop(t + 0.09);
      }
      const ig = ctx.createOscillator();
      const igG = ctx.createGain();
      ig.type = "sawtooth";
      ig.frequency.setValueAtTime(75, now + 0.68);
      ig.frequency.exponentialRampToValueAtTime(36, now + 0.96);
      igG.gain.setValueAtTime(0.20, now + 0.68);
      igG.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      ig.connect(igG);
      igG.connect(out);
      ig.start(now + 0.68);
      ig.stop(now + 1.02);
    }
  }

  _playSuspensionThump(strength = 0.5) {
    if (!this.bus?.ctx || this.bus.muted) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    if (now - this.lastSuspensionTime < 0.18) return;
    this.lastSuspensionTime = now;

    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(78, now);
    o.frequency.exponentialRampToValueAtTime(32, now + 0.11);
    g.gain.setValueAtTime(Math.min(0.22, 0.18 * strength), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    o.connect(g);
    g.connect(this.bus.buses.vehiclesAndHorns);
    o.start(now);
    o.stop(now + 0.13);
  }

  update(dt, phys, spec, throttle, wetRoad, isCockpit) {
    if (!this.ensureInit() || !this.bus.ctx) return;
    const now = this.bus.ctx.currentTime;

    if (phys.onFoot !== this.wasOnFoot) {
      this.wasOnFoot = phys.onFoot;
      this.stopHorn();
    }

    if (phys.onFoot) {
      this._safeSet(this.engGain.gain, 0.0, now, 0.12);
      this._safeSet(this.turboGain.gain, 0.0, now, 0.10);
      this._safeSet(this.tireGain.gain, 0.0, now, 0.10);
      this._safeSet(this.windGain.gain, 0.0, now, 0.10);
      this._safeSet(this.skidGain.gain, 0.0, now, 0.06);
      return;
    }

    const rpm = Math.max(780, Math.min(4800, phys.rpm || 820));
    const rpmNorm = (rpm - 780) / 3720;
    const speedMs = Math.hypot(phys.vx || 0, phys.vz || 0);
    const kmh = speedMs * 3.6;
    const gear = phys.gear || 1;
    const vehId = spec?.id || "toyota_fortuner";

    // Gear-shift momentary torque dip
    if (gear !== this.lastGear) {
      if (gear > this.lastGear && kmh > 10) this.gearDipTimer = 0.11;
      this.lastGear = gear;
    }
    if (this.gearDipTimer > 0) {
      this.gearDipTimer = Math.max(0, this.gearDipTimer - dt);
      this.gearDip = 0.62;
    } else {
      this.gearDip += (1.0 - this.gearDip) * Math.min(1, dt * 14);
    }

    const isBus = vehId === "nepal_yatayat";
    const isEv = vehId === "safa_tempo" || vehId === "sajha_ev";
    const bikeStyle = spec?.bikeStyle || null;

    let subHz = 28 + rpmNorm * 82;
    let harmMul = 2.01;
    let pulseMul = 1.5;
    let filtHz = (isCockpit ? 260 : 480) + rpmNorm * 820;
    let turboVol = 0.0;
    let turboHz = 1800 + rpmNorm * 2300;
    let engBaseGain = 0.11 + Math.abs(throttle) * 0.13;

    if (isEv) {
      // Smooth EV inverter whine + faint bus air-compressor pulse
      subHz = 36 + Math.min(45, kmh * 0.55);
      engBaseGain = vehId === "sajha_ev" ? 0.08 : 0.06;
      filtHz = isCockpit ? 190 : 280;
      turboHz = 320 + Math.min(1150, kmh * 16.5);
      turboVol = 0.035 + Math.min(0.085, (kmh / 70) * 0.075 + Math.abs(throttle) * 0.025);
    } else if (isBus) {
      subHz = 34 + rpmNorm * 95;
      filtHz = (isCockpit ? 240 : 420) + rpmNorm * 580;
      engBaseGain = 0.22 + Math.abs(throttle) * 0.12;
      turboVol = Math.max(0, throttle) * rpmNorm * 0.028;
    } else if (bikeStyle === "classic") {
      // Iconic slow single-cylinder Royal Enfield dug-dug-dug thump
      const cadence = 13 + rpmNorm * 38;
      const thump = 0.80 + 0.22 * Math.sin(now * cadence);
      subHz = (19 + rpmNorm * 38) * thump;
      harmMul = 2.0;
      pulseMul = 3.0;
      filtHz = 320 + rpmNorm * 440;
      engBaseGain = 0.20 + Math.abs(throttle) * 0.10;
    } else if (bikeStyle === "pulsar") {
      subHz = 52 + rpmNorm * 118;
      filtHz = 540 + rpmNorm * 780;
      engBaseGain = 0.16 + Math.abs(throttle) * 0.10;
    } else if (bikeStyle === "dio") {
      subHz = 68 + rpmNorm * 124;
      harmMul = 1.5;
      filtHz = 460 + rpmNorm * 540;
      engBaseGain = 0.13 + Math.abs(throttle) * 0.08;
    } else {
      // Toyota Fortuner 2.8L / Mahindra Scorpio 2.2L turbo-diesel
      turboVol = Math.max(0, throttle) * Math.max(0, rpmNorm - 0.15) * 0.036;
    }

    this._safeSet(this.engOscSub.frequency, subHz * this.gearDip, now, 0.045);
    this._safeSet(this.engOscHarm.frequency, subHz * harmMul * this.gearDip, now, 0.045);
    this._safeSet(this.engOscPulse.frequency, subHz * pulseMul * this.gearDip, now, 0.045);
    this._safeSet(this.engFilter.frequency, filtHz, now, 0.05);
    this._safeSet(this.engGain.gain, engBaseGain, now, 0.05);

    this._safeSet(this.turboOsc.frequency, turboHz, now, 0.05);
    this._safeSet(this.turboBp.frequency, turboHz, now, 0.05);
    this._safeSet(this.turboGain.gain, turboVol * (isCockpit ? 0.65 : 1.0), now, 0.06);

    // Pneumatic bus air-brake release hiss on coming to a stop
    if ((isBus || vehId === "sajha_ev")) {
      if (kmh > 14) this.wasMovingFast = true;
      else if (this.wasMovingFast && kmh < 2.2) {
        this.wasMovingFast = false;
        this.playAirBrakeRelease();
      }
    } else {
      this.wasMovingFast = false;
    }

    // Tire road roll + wet rain splash
    if (this.tireGain) {
      const tVol = Math.min(0.18, (kmh / 120) * (wetRoad ? 0.18 : 0.10));
      this._safeSet(this.tireGain.gain, tVol * (isCockpit ? 0.68 : 1.0), now, 0.08);
      this._safeSet(this.tireFilter.frequency, wetRoad ? 920 : 380 + speedMs * 13, now, 0.08);
    }

    // Wind rush > 65 km/h
    if (this.windGain) {
      const wNorm = Math.max(0, Math.min(1, (kmh - 65) / 95));
      this._safeSet(this.windGain.gain, wNorm * (isCockpit ? 0.06 : 0.13), now, 0.12);
      this._safeSet(this.windFilter.frequency, 450 + wNorm * 950, now, 0.12);
    }

    // Tire screech when drifting/slipping > 0.25
    if (this.skidGain) {
      const slip = Math.max(0, Math.min(1, phys.tireSlip || 0));
      const squealAmp = !wetRoad && kmh > 12 && slip > 0.25 ? (slip - 0.25) * 0.28 : 0.0;
      this._safeSet(this.skidGain.gain, squealAmp, now, 0.035);
      this._safeSet(this.skidBp1.frequency, 920 + slip * 180, now, 0.04);
      this._safeSet(this.skidBp2.frequency, 2320 + slip * 260, now, 0.04);
    }

    // Suspension thump when climbing 14cm curbs or abrupt step-changes
    if (Array.isArray(phys.wheelDebug) && kmh > 4) {
      for (let i = 0; i < phys.wheelDebug.length; i++) {
        const wy = phys.wheelDebug[i]?.surfY;
        if (Number.isFinite(wy)) {
          if (this.lastWheelY[i] !== null && Math.abs(wy - this.lastWheelY[i]) > 0.085) {
            this._playSuspensionThump(Math.min(1, kmh / 40));
          }
          this.lastWheelY[i] = wy;
        }
      }
    }
  }
}
