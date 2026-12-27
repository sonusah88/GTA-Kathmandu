/**
 * Pillar 3: Spoken Angry Nepali Street Reactions, Police Callouts & Ambient Vendor/Khalasi Barks.
 * - Pre-loads 28 MP3 clips from ./public/audio/voices/nepali_barks/manifest.json into Web Audio buffers.
 * - Spatial 3D PannerNode playback + Police megaphone bandpass + 1.6 s global cooldown + shuffle bag.
 * - -6 dB music ducking + bottom-center GTA-style Nepali + Romanized subtitle toast (2.8 s).
 * - Zero-failure runtime fallback to window.speechSynthesis ('ne-NP' / 'hi-IN').
 */
export class NepaliVoiceBarks {
  constructor(masterBus) {
    this.bus = masterBus;
    this.clips = [];
    this.byCat = { crash: [], ped: [], nearmiss: [], police: [], ambient: [] };
    this.cleanByCat = { crash: [], ped: [], nearmiss: [], police: [], ambient: [] };
    this.shuffleBag = new Map();
    this.lastBarkMs = 0;
    this.lastAmbientMs = 0;
    this.lastPlayedClip = null;
    this.barkCount = 0;
    this._manifestLoaded = false;
    this._preloadPromise = null;
    this._subtitleEl = null;
    this._subtitleTimer = null;

    this._injectSubtitleDom();
  }

  _injectSubtitleDom() {
    if (typeof document === "undefined") return;
    if (!document.getElementById("ktm-voice-subtitle")) {
      const el = document.createElement("div");
      el.id = "ktm-voice-subtitle";
      el.style.cssText = [
        "position:fixed",
        "bottom:68px",
        "left:50%",
        "transform:translateX(-50%)",
        "z-index:44",
        "max-width:min(760px, 88vw)",
        "background:rgba(8,12,20,0.88)",
        "backdrop-filter:blur(8px)",
        "border:1px solid rgba(255,209,102,0.45)",
        "border-radius:10px",
        "padding:8px 18px",
        "text-align:center",
        "color:#f8fafc",
        "font-size:14px",
        "font-weight:600",
        "box-shadow:0 8px 24px rgba(0,0,0,0.65)",
        "pointer-events:none",
        "opacity:0",
        "transition:opacity 0.16s ease",
      ].join(";");
      document.body.appendChild(el);
      this._subtitleEl = el;
    } else {
      this._subtitleEl = document.getElementById("ktm-voice-subtitle");
    }
  }

  _showSubtitle(clip) {
    if (!this._subtitleEl || !clip) return;
    const profanityOn = this.bus.settings.profanityEnabled !== false;
    const neText = profanityOn ? clip.text : this._censorText(clip.text);
    const roText = profanityOn ? clip.roman : this._censorText(clip.roman);
    const speakerCol = clip.cat === "police" ? "#60a5fa" : (clip.cat === "ambient" ? "#4ef0b8" : "#ffd166");
    this._subtitleEl.innerHTML =
      `<span style="color:${speakerCol};font-weight:800;">${clip.speaker}:</span> ` +
      `<span style="font-family:'Noto Sans Devanagari',sans-serif;color:#ffffff;">"${neText}"</span> ` +
      `<span style="color:#94a3b8;font-size:12px;">(${roText})</span>`;
    this._subtitleEl.style.opacity = "1";
    clearTimeout(this._subtitleTimer);
    this._subtitleTimer = setTimeout(() => {
      if (this._subtitleEl) this._subtitleEl.style.opacity = "0";
    }, 2800);
  }

  _censorText(str) {
    return String(str || "").replace(/मुजी|चिक्ने|माचिक्ने|रन्डीको छोरा|लाँडो|खाते|साला|muji|chikne|machikne|randi ko chhora|lado|khate|sala/gi, "•••");
  }

  async preloadManifest() {
    if (this._preloadPromise) return this._preloadPromise;
    this._preloadPromise = (async () => {
      try {
        const res = await fetch("./public/audio/voices/nepali_barks/manifest.json");
        if (!res.ok) return 0;
        const rows = await res.json();
        this.clips = Array.isArray(rows) ? rows : [];
        this.byCat = { crash: [], ped: [], nearmiss: [], police: [], ambient: [] };
        this.cleanByCat = { crash: [], ped: [], nearmiss: [], police: [], ambient: [] };
        for (const c of this.clips) {
          if (this.byCat[c.cat]) this.byCat[c.cat].push(c);
          const hasSwear = /मुजी|चिक्ने|माचिक्ने|रन्डी|लाँडो|खाते/i.test(c.text);
          if (!hasSwear && this.cleanByCat[c.cat]) this.cleanByCat[c.cat].push(c);
        }
        this._manifestLoaded = true;
        // Pre-decode priority crash & ped lines immediately once AudioContext is unlocked
        if (this.bus?.ctx) {
          await Promise.allSettled(
            this.clips.slice(0, 18).map((c) => this.bus.loadDecodedBuffer(c.file))
          );
        }
        return this.clips.length;
      } catch {
        return 0;
      }
    })();
    return this._preloadPromise;
  }

  _pickFromBag(cat) {
    const profanityOn = this.bus.settings.profanityEnabled !== false;
    const pool = (!profanityOn && this.cleanByCat[cat]?.length)
      ? this.cleanByCat[cat]
      : this.byCat[cat];
    if (!pool || !pool.length) return null;

    let bag = this.shuffleBag.get(cat);
    if (!bag || !bag.length) {
      bag = pool.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      this.shuffleBag.set(cat, bag);
    }
    return bag.pop();
  }

  _speakFallback(text) {
    try {
      if (typeof window === "undefined" || !window.speechSynthesis) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "ne-NP";
      u.rate = 1.15;
      u.pitch = 1.05;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {}
  }

  async triggerBark(cat = "crash", worldPos = null, force = false) {
    if (!this.bus?.ctx || this.bus.muted || !this.bus.buses.nepaliVoices) return null;
    if (this.bus.settings.profanityEnabled === false && (cat === "crash" || cat === "ped" || cat === "nearmiss")) {
      // Allow police/clean calls; skip strong profanity barks unless clean alternatives exist
      if (!this.cleanByCat[cat]?.length) cat = "police";
    }

    const nowMs = performance.now();
    if (cat === "ambient") {
      if (!force && nowMs - this.lastAmbientMs < 14000) return null;
      this.lastAmbientMs = nowMs;
    } else {
      if (!force && nowMs - this.lastBarkMs < 1600) return null;
      this.lastBarkMs = nowMs;
    }

    if (cat === "ambient" && (nowMs - this.lastBarkMs < 5000)) return null;

    if (!this._manifestLoaded) await this.preloadManifest();
    const clip = this._pickFromBag(cat) || this._pickFromBag("crash");
    if (!clip) return null;

    if (cat !== "ambient") {
      this.lastPlayedClip = clip;
      this.barkCount++;
      this._showSubtitle(clip);
      // -6 dB music/radio ducking so voice is crystal clear
      this.bus.duckMusic(0.50, 2.2);
    } else {
      this.lastAmbientClip = clip;
    }

    const buf = await this.bus.loadDecodedBuffer(clip.file);
    if (!buf) {
      if (cat !== "ambient") this._speakFallback(clip.text);
      return clip;
    }

    const ctx = this.bus.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const voiceGain = ctx.createGain();
    voiceGain.gain.value = cat === "ambient" ? 0.58 : 1.35;

    let head = src;
    if (cat === "police") {
      // Crisp handheld radio / megaphone bandpass timbre
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1650;
      bp.Q.value = 1.4;
      head.connect(bp);
      head = bp;
    }
    head.connect(voiceGain);

    if (worldPos && Number.isFinite(worldPos.x) && Number.isFinite(worldPos.z)) {
      const p = this.bus.createSpatialPanner(
        worldPos.x,
        worldPos.y || 1.6,
        worldPos.z,
        cat === "ambient" ? 12 : 24,
        cat === "ambient" ? 68 : 150
      );
      if (p) {
        voiceGain.connect(p);
        p.connect(this.bus.buses.nepaliVoices);
      } else {
        voiceGain.connect(this.bus.buses.nepaliVoices);
      }
    } else {
      voiceGain.connect(this.bus.buses.nepaliVoices);
    }

    src.start(ctx.currentTime);
    return clip;
  }

  getLastClip() {
    return this.lastPlayedClip;
  }
}
