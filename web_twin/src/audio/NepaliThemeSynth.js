/**
 * Pillar 4A: Original Procedural Nepali Folk-Urban Theme Synthesizer.
 * Plays authentic Resham-scale (D - E - F# - A - B) Bansuri bamboo flute +
 * double-headed Madal percussion (Dhing / Tang) + Sarangi drone + warm GTA sub-bass groove.
 * Two modes: "theme" (GTA KTM Theme vibes) and "lok" (upbeat Lok Dohori Himalayan beats).
 */
export class NepaliThemeSynth {
  constructor(masterBus) {
    this.bus = masterBus;
    this.playing = false;
    this.mode = "theme"; // "theme" | "lok"
    this.gainFactor = 1.0;
    this.timerId = null;
    this.stepIdx = 0;
    this.modeGain = null;
    this.droneOsc = null;
    this.droneGain = null;
  }

  _ensureNode() {
    if (!this.bus?.ctx || !this.bus.buses.musicAndRadio) return false;
    if (!this.modeGain) {
      this.modeGain = this.bus.ctx.createGain();
      this.modeGain.gain.value = this.gainFactor;
      this.modeGain.connect(this.bus.buses.musicAndRadio);
    }
    return true;
  }

  setMode(mode = "theme") {
    this.mode = mode === "lok" ? "lok" : "theme";
  }

  setGainFactor(val) {
    this.gainFactor = Math.max(0, Math.min(1.5, val));
    if (this.modeGain && this.bus?.ctx) {
      this.modeGain.gain.setTargetAtTime(this.gainFactor, this.bus.ctx.currentTime, 0.06);
    }
  }

  start(mode = "theme") {
    this.setMode(mode);
    if (!this._ensureNode() || this.playing) return;
    this.playing = true;
    this.stepIdx = 0;

    const ctx = this.bus.ctx;
    // Soft bowed Sarangi root drone (D3 = 146.83 Hz + fifth A3 = 220 Hz)
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.055;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 620;
    this.droneOsc = ctx.createOscillator();
    this.droneOsc.type = "sawtooth";
    this.droneOsc.frequency.value = 146.83;
    this.droneOsc2 = ctx.createOscillator();
    this.droneOsc2.type = "triangle";
    this.droneOsc2.frequency.value = 220.0;
    this.droneOsc.connect(lp);
    this.droneOsc2.connect(lp);
    lp.connect(this.droneGain);
    this.droneGain.connect(this.modeGain);
    this.droneOsc.start();
    this.droneOsc2.start();

    this._scheduleLoop();
  }

  stop() {
    this.playing = false;
    clearTimeout(this.timerId);
    this.timerId = null;
    if (this.droneOsc) {
      try { this.droneOsc.stop(); this.droneOsc.disconnect(); } catch {}
      this.droneOsc = null;
    }
    if (this.droneOsc2) {
      try { this.droneOsc2.stop(); this.droneOsc2.disconnect(); } catch {}
      this.droneOsc2 = null;
    }
    if (this.droneGain) {
      try { this.droneGain.disconnect(); } catch {}
      this.droneGain = null;
    }
  }

  _playMadal(kind = "dhing", vol = 0.24) {
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    if (kind === "dhing") {
      // Resonant low skin boom
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(148, now);
      o.frequency.exponentialRampToValueAtTime(66, now + 0.14);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      o.connect(g);
      g.connect(this.modeGain);
      o.start(now);
      o.stop(now + 0.25);
    } else {
      // Crisp high Madal 'Tang' slap
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(420, now);
      o.frequency.exponentialRampToValueAtTime(215, now + 0.055);
      g.gain.setValueAtTime(vol * 0.72, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      o.connect(g);
      g.connect(this.modeGain);
      o.start(now);
      o.stop(now + 0.10);

      if (this.bus.noiseBuf) {
        const ns = ctx.createBufferSource();
        ns.buffer = this.bus.noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1850;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(vol * 0.35, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        ns.connect(bp);
        bp.connect(ng);
        ng.connect(this.modeGain);
        ns.start(now);
        ns.stop(now + 0.07);
      }
    }
  }

  _playBansuri(freq, durSec = 0.42, vol = 0.19) {
    if (!freq) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 0.96, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.06);

    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    vib.frequency.value = 5.4;
    vibG.gain.value = freq * 0.012;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.055);
    g.gain.setValueAtTime(vol * 0.88, now + Math.max(0.08, durSec - 0.09));
    g.gain.exponentialRampToValueAtTime(0.001, now + durSec);

    osc.connect(g);
    g.connect(this.modeGain);
    vib.start(now);
    osc.start(now);
    vib.stop(now + durSec + 0.02);
    osc.stop(now + durSec + 0.02);

    // Subtle breathy bamboo airchiff
    if (this.bus.noiseBuf) {
      const ns = ctx.createBufferSource();
      ns.buffer = this.bus.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = freq * 2.0;
      bp.Q.value = 4.5;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.0005, now + Math.min(0.22, durSec));
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(this.modeGain);
      ns.start(now);
      ns.stop(now + Math.min(0.24, durSec + 0.02));
    }
  }

  _playSubGroove(freq, durSec = 0.28, vol = 0.20) {
    if (!freq) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + durSec);
    o.connect(g);
    g.connect(this.modeGain);
    o.start(now);
    o.stop(now + durSec + 0.02);
  }

  _scheduleLoop() {
    if (!this.playing || !this.bus?.ctx) return;
    const stepMs = this.mode === "lok" ? 210 : 275;

    // Resham / Himalayan pentatonic D major (D4=293.66, E4=329.63, F#4=369.99, A4=440, B4=493.88, D5=587.33, E5=659.25, F#5=739.99)
    const themeNotes = [587.33, 0, 659.25, 739.99, 659.25, 0, 587.33, 493.88, 440.0, 0, 493.88, 587.33, 440.0, 369.99, 329.63, 293.66];
    const lokNotes = [440.0, 493.88, 587.33, 493.88, 659.25, 587.33, 493.88, 440.0, 587.33, 493.88, 440.0, 369.99, 440.0, 493.88, 440.0, 293.66];
    const bassLine = [73.42, 0, 0, 73.42, 110.0, 0, 82.41, 0, 73.42, 0, 98.0, 0, 110.0, 0, 73.42, 0];

    const i = this.stepIdx % 16;
    if (!this.bus.muted && this.bus.ctx.state === "running") {
      // 6/8 & 4/4 Jhyaure / Urban groove Madal pattern
      if (i % 4 === 0) this._playMadal("dhing", 0.28);
      if (i % 4 === 2 || (this.mode === "lok" && i % 4 === 3)) this._playMadal("tang", 0.24);
      const melody = this.mode === "lok" ? lokNotes[i] : themeNotes[i];
      if (melody > 0) this._playBansuri(melody, (stepMs / 1000) * 1.45, 0.20);
      if (bassLine[i] > 0) this._playSubGroove(bassLine[i], (stepMs / 1000) * 1.2, 0.24);
    }

    this.stepIdx++;
    this.timerId = setTimeout(() => this._scheduleLoop(), stepMs);
  }
}
