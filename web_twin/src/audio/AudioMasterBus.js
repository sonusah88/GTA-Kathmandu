import * as THREE from "three";

const STORAGE_KEY = "ktm_audio_settings_v1";

export const DEFAULT_AUDIO_SETTINGS = {
  master: 0.88,
  vehiclesAndHorns: 0.90,
  collisionsAndSfx: 0.95,
  nepaliVoices: 1.00,
  musicAndRadio: 0.65,
  environmentAndCrowd: 0.60,
  muted: false,
  profanityEnabled: true,
};

/**
 * Phase 0: Singleton Web Audio Master Bus, Categorized Mixers,
 * Browser Autoplay Unlock Pill Badge, 3D HRTF Listener Sync & AnalyserNode Telemetry.
 */
export class AudioMasterBus {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.analyser = null;
    this.buses = {};
    this.noiseBuf = null;
    this.settings = this._loadSettings();
    this.muted = Boolean(this.settings.muted);
    this.unlocked = false;
    this._unlockHooksAttached = false;
    this._onUnlockCallbacks = [];
    this._audioCache = new Map();
    this._timeData = new Float32Array(2048);
    this._freqData = new Uint8Array(1024);

    // Pre-allocated listener scratch vectors (zero per-frame GC allocations)
    this._fwd = new THREE.Vector3();
    this._up = new THREE.Vector3();

    this._badgeEl = null;
    this._muteChipEl = null;
    this._injectOverlayDom();
  }

  _loadSettings() {
    try {
      const raw = window.localStorage?.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULT_AUDIO_SETTINGS, ...JSON.parse(raw) };
    } catch {}
    return { ...DEFAULT_AUDIO_SETTINGS };
  }

  _saveSettings() {
    try {
      window.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ ...this.settings, muted: this.muted }));
    } catch {}
  }

  _injectOverlayDom() {
    if (typeof document === "undefined") return;
    if (!document.getElementById("ktm-audio-unlock-badge")) {
      const b = document.createElement("button");
      b.id = "ktm-audio-unlock-badge";
      b.type = "button";
      b.innerHTML = "🔇 Click or Press Any Key to Enable Audio";
      b.style.cssText = [
        "position:fixed",
        "top:16px",
        "left:50%",
        "transform:translateX(-50%)",
        "z-index:60",
        "background:rgba(15,23,42,0.92)",
        "backdrop-filter:blur(10px)",
        "color:#ffd166",
        "border:1.5px solid rgba(255,209,102,0.65)",
        "border-radius:999px",
        "padding:7px 18px",
        "font-size:12.5px",
        "font-weight:700",
        "letter-spacing:0.2px",
        "box-shadow:0 10px 28px rgba(0,0,0,0.55)",
        "cursor:pointer",
        "transition:opacity 0.25s ease, transform 0.25s ease",
      ].join(";");
      b.addEventListener("click", (e) => {
        e.currentTarget.blur();
        this.unlock();
      });
      document.body.appendChild(b);
      this._badgeEl = b;
    } else {
      this._badgeEl = document.getElementById("ktm-audio-unlock-badge");
    }
    this._syncBadge();
  }

  _syncBadge() {
    if (!this._badgeEl) return;
    const isRunning = this.ctx && this.ctx.state === "running";
    if (isRunning) {
      this._badgeEl.style.opacity = "0";
      this._badgeEl.style.pointerEvents = "none";
      setTimeout(() => {
        if (this.ctx?.state === "running" && this._badgeEl) {
          this._badgeEl.style.display = "none";
        }
      }, 260);
    } else {
      this._badgeEl.style.display = "block";
      this._badgeEl.style.opacity = "1";
      this._badgeEl.style.pointerEvents = "auto";
    }
  }

  _ensureGraph() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;

    if (!window.__gtaAudioCtx || window.__gtaAudioCtx.state === "closed") {
      window.__gtaAudioCtx = new AC({ latencyHint: "interactive" });
    }
    this.ctx = window.__gtaAudioCtx;

    // SubMixers -> MasterGain -> DynamicsCompressorNode -> AnalyserNode -> destination
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.settings.master;

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.18;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.25;

    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    const busNames = [
      "vehiclesAndHorns",
      "collisionsAndSfx",
      "nepaliVoices",
      "musicAndRadio",
      "environmentAndCrowd",
    ];
    for (const name of busNames) {
      const g = this.ctx.createGain();
      g.gain.value = this.settings[name] ?? 0.85;
      g.connect(this.masterGain);
      this.buses[name] = g;
    }

    // 3-second full-spectrum pink/white noise buffer for tires, rain, thunder, crashes & crowd
    const bufLen = this.ctx.sampleRate * 3;
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2) * 2.2 + white * 0.35));
    }
    this.noiseBuf = buf;

    this.ctx.addEventListener("statechange", () => {
      if (this.ctx?.state === "running") {
        this.unlocked = true;
        this._syncBadge();
        this._fireUnlockCallbacks();
      }
    });

    window.__gtaAudioMaster = this;
    window.__gtaAudioAnalyser = this.analyser;
    return this.ctx;
  }

  attachUnlockListeners() {
    if (this._unlockHooksAttached || typeof window === "undefined") return;
    this._unlockHooksAttached = true;
    this._ensureGraph();

    const tryResume = () => {
      this.unlock();
      if (this.ctx?.state === "running") {
        for (const ev of ["pointerdown", "keydown", "touchstart", "mousedown"]) {
          window.removeEventListener(ev, tryResume, true);
        }
      }
    };
    for (const ev of ["pointerdown", "keydown", "touchstart", "mousedown"]) {
      window.addEventListener(ev, tryResume, { once: false, capture: true, passive: true });
    }
  }

  onUnlock(fn) {
    if (typeof fn !== "function") return;
    this._onUnlockCallbacks.push(fn);
    if (this.ctx?.state === "running") fn(this.ctx);
  }

  _fireUnlockCallbacks() {
    const cbs = this._onUnlockCallbacks.splice(0, this._onUnlockCallbacks.length);
    for (const fn of cbs) {
      try { fn(this.ctx); } catch (e) { console.warn("[AudioMasterBus] unlock cb error", e); }
    }
  }

  async unlock() {
    const ctx = this._ensureGraph();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {}
    }
    if (ctx.state === "running") {
      this.unlocked = true;
      this._syncBadge();
      this._fireUnlockCallbacks();
      return true;
    }
    this._syncBadge();
    return false;
  }

  isRunning() {
    return Boolean(this.ctx && this.ctx.state === "running");
  }

  setChannelVolume(channel, val) {
    const v = Math.max(0, Math.min(1.5, Number(val) || 0));
    this.settings[channel] = v;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (channel === "master" && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : v, now, 0.02);
      } else if (this.buses[channel]) {
        this.buses[channel].gain.setTargetAtTime(v, now, 0.02);
      }
    }
    this._saveSettings();
    return v;
  }

  getSettings() {
    return { ...this.settings, muted: this.muted };
  }

  setProfanityEnabled(enabled) {
    this.settings.profanityEnabled = Boolean(enabled);
    this._saveSettings();
  }

  toggleMute(forceMuted = null) {
    this.muted = forceMuted === null ? !this.muted : Boolean(forceMuted);
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      if (this.muted) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(0, now);
      } else {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(this.settings.master, now, 0.015);
      }
    }
    this._saveSettings();
    return this.muted;
  }

  duckMusic(factor = 0.50, durationSec = 1.6) {
    const bus = this.buses.musicAndRadio;
    if (!bus || !this.ctx) return;
    const base = this.settings.musicAndRadio ?? 0.65;
    const now = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(base * factor, now, 0.04);
    clearTimeout(this._duckTimer);
    this._duckTimer = setTimeout(() => {
      if (this.buses.musicAndRadio && this.ctx) {
        this.buses.musicAndRadio.gain.setTargetAtTime(this.settings.musicAndRadio ?? 0.65, this.ctx.currentTime, 0.16);
      }
    }, Math.max(150, durationSec * 1000));
  }

  createSpatialPanner(x = 0, y = 0, z = 0, refDistance = 12, maxDistance = 180) {
    if (!this.ctx) return null;
    const p = this.ctx.createPanner();
    p.panningModel = "HRTF";
    p.distanceModel = "inverse";
    p.refDistance = refDistance;
    p.maxDistance = maxDistance;
    p.rolloffFactor = 1.15;
    if (p.positionX) {
      p.positionX.value = x;
      p.positionY.value = y;
      p.positionZ.value = z;
    } else {
      p.setPosition(x, y, z);
    }
    return p;
  }

  updateListener(camera) {
    if (!this.ctx || !camera) return;
    const now = this.ctx.currentTime;
    const L = this.ctx.listener;
    this._fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(camera.quaternion);

    const setParam = (param, val) => {
      if (param && Number.isFinite(val)) param.setTargetAtTime(val, now, 0.02);
    };

    if (L.positionX) {
      setParam(L.positionX, camera.position.x);
      setParam(L.positionY, camera.position.y);
      setParam(L.positionZ, camera.position.z);
      setParam(L.forwardX, this._fwd.x);
      setParam(L.forwardY, this._fwd.y);
      setParam(L.forwardZ, this._fwd.z);
      setParam(L.upX, this._up.x);
      setParam(L.upY, this._up.y);
      setParam(L.upZ, this._up.z);
    } else if (L.setPosition) {
      L.setPosition(camera.position.x, camera.position.y, camera.position.z);
      L.setOrientation?.(this._fwd.x, this._fwd.y, this._fwd.z, this._up.x, this._up.y, this._up.z);
    }
  }

  async loadDecodedBuffer(url) {
    const ctx = this._ensureGraph();
    if (!ctx || !url) return null;
    if (this._audioCache.has(url)) return this._audioCache.get(url);
    const p = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        return await ctx.decodeAudioData(arr);
      } catch {
        return null;
      }
    })();
    this._audioCache.set(url, p);
    return p;
  }

  getMasterRms() {
    if (!this.analyser || !this.ctx || this.ctx.state !== "running") return 0;
    this.analyser.getFloatTimeDomainData(this._timeData);
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < this._timeData.length; i++) {
      const s = this._timeData[i];
      sumSq += s * s;
      const a = Math.abs(s);
      if (a > peak) peak = a;
    }
    const rms = Math.sqrt(sumSq / this._timeData.length);
    return Number.isFinite(rms) ? rms : 0;
  }

  getAudioMetrics() {
    const rms = this.getMasterRms();
    let dominantHz = 0;
    if (this.analyser && this.ctx?.state === "running") {
      this.analyser.getByteFrequencyData(this._freqData);
      let maxV = 0, maxIdx = 0;
      for (let i = 1; i < this._freqData.length; i++) {
        if (this._freqData[i] > maxV) {
          maxV = this._freqData[i];
          maxIdx = i;
        }
      }
      if (maxV > 8) {
        dominantHz = Math.round((maxIdx * this.ctx.sampleRate) / this.analyser.fftSize);
      }
    }
    return {
      state: this.ctx?.state || "uninitialized",
      muted: this.muted,
      rms: Number(rms.toFixed(5)),
      dominantHz,
      settings: this.getSettings(),
    };
  }
}
