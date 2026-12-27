import Hls from "../../libs/hls.min.mjs";

const RAW_STATIONS = [
  {
    id: "ktm_theme",
    name: "GTA KTM Theme",
    nameNe: "काठमाडौँ भाइब्स",
    freq: "THEME",
    genre: "Madal, Bansuri & Sarangi Groove",
    color: "#ffd166",
    keywords: [],
    isLocal: "theme",
  },
  {
    id: "ktm_lok",
    name: "Lok Dohori Beats",
    nameNe: "लोक भाका",
    freq: "FOLK",
    genre: "Himalayan Folk Synth",
    color: "#f97316",
    keywords: [],
    isLocal: "lok",
  },
  {
    id: "kantipur",
    name: "Radio Kantipur",
    nameNe: "रेडियो कान्तिपुर",
    freq: "96.1 MHz",
    genre: "Pop / News / Aadhunik",
    color: "#e63946",
    keywords: ["kantipur", "96.1"],
  },
  {
    id: "hits",
    name: "Hits FM",
    nameNe: "हिट्स एफ.एम.",
    freq: "91.2 MHz",
    genre: "Nepali & Int'l Hits",
    color: "#f59e0b",
    keywords: ["hits fm", "hits 91", "91.2"],
  },
  {
    id: "image",
    name: "Image FM",
    nameNe: "इमेज एफ.एम.",
    freq: "97.9 MHz",
    genre: "Kathmandu Music & Talk",
    color: "#3b82f6",
    keywords: ["image fm", "image news", "image", "97.9"],
  },
  {
    id: "ujyaalo",
    name: "Ujyaalo 90 Network",
    nameNe: "उज्यालो ९० नेटवर्क",
    freq: "90.0 MHz",
    genre: "News & Folk/Modern",
    color: "#10b981",
    keywords: ["ujyaalo", "ujyalo", "90 network"],
  },
  {
    id: "audio",
    name: "Radio Audio",
    nameNe: "रेडियो अडियो",
    freq: "106.3 MHz",
    genre: "Comedy, Talk & Urban",
    color: "#a855f7",
    keywords: ["radio audio", "106.3"],
  },
  {
    id: "capital",
    name: "Capital FM",
    nameNe: "क्यापिटल एफ.एम.",
    freq: "92.4 MHz",
    genre: "Kathmandu City Mix",
    color: "#06b6d4",
    keywords: ["capital fm", "capital 92", "92.4"],
  },
  {
    id: "radionepal",
    name: "Radio Nepal",
    nameNe: "रेडियो नेपाल",
    freq: "100.0 MHz",
    genre: "Heritage & Lok Dohori",
    color: "#dc2626",
    keywords: ["radio nepal", "radionepal", "100.0"],
  },
  {
    id: "kalika",
    name: "Kalika FM",
    nameNe: "कालिका एफ.एम.",
    freq: "95.2 MHz",
    genre: "Popular Nepali Songs",
    color: "#ec4899",
    keywords: ["kalika", "95.2"],
  },
  {
    id: "sagarmatha",
    name: "Radio Sagarmatha",
    nameNe: "रेडियो सगरमाथा",
    freq: "102.4 MHz",
    genre: "Community & Culture",
    color: "#14b8a6",
    keywords: ["sagarmatha", "102.4"],
  },
  {
    id: "classic",
    name: "Classic FM",
    nameNe: "क्लासिक एफ.एम.",
    freq: "101.2 MHz",
    genre: "Melodies & Oldies",
    color: "#eab308",
    keywords: ["classic fm", "classic", "101.2"],
  },
  {
    id: "off",
    name: "RADIO OFF",
    nameNe: "बन्द",
    freq: "OFF",
    genre: "Vehicle & City Audio Only",
    color: "#64748b",
    keywords: [],
    isOff: true,
  },
];

// Evenly distribute 13 nodes around the wheel with RADIO OFF pinned at 6 o'clock (+90 deg)
export const KATHMANDU_RADIO_STATIONS = RAW_STATIONS.map((s, idx) => {
  if (s.isOff) return { ...s, angleDeg: 90 };
  const nonOffCount = RAW_STATIONS.length - 1;
  const offSlot = 6; // symmetric bottom position
  const slot = idx < offSlot ? idx : idx + 1;
  const stepDeg = 360 / (nonOffCount + 1);
  const angleDeg = -90 + slot * stepDeg;
  return { ...s, angleDeg };
});

const RADIO_BROWSER_SERVERS = [
  "https://de1.api.radio-browser.info",
  "https://nl1.api.radio-browser.info",
  "https://fi1.api.radio-browser.info",
];

/**
 * Live Streaming Nepali FM Discovery, Instant Local Nepali Music Channels,
 * 3.5s Failover & GTA V In-Vehicle Acoustics.
 */
export class NepaliRadioEngine {
  constructor(sfxEngine = null) {
    this.sfxEngine = sfxEngine;
    this.stations = KATHMANDU_RADIO_STATIONS.map((s) => ({
      ...s,
      streams: [],
      matchedApiName: null,
      resolvedUrl: null,
    }));
    this.discoveredStations = [];
    this.discoveryReady = false;
    this.discoveryPromise = null;

    // Default Station 0 ("GTA KTM THEME") plays instantaneously with zero dead-air or buffering!
    this.currentStationIdx = 0;
    this.vehicleStations = new Map();
    this.activeVehId = null;

    this.radioVolume = 0.72;
    this.muted = false;
    this.isInVehicle = true;
    this.parkedCarPos = null;
    this.altitudeAglM = 0;
    this.duckGain = 1.0;
    this.duckTarget = 1.0;

    this.status = "IDLE"; // IDLE | TUNING | ON_AIR | OFF | STATIC
    this.lastError = null;
    this.activeUrl = null;
    this.backupTryIdx = 0;
    this.watchdogTimer = null;
    this.unlocked = false;

    this.audioEl = null;
    this.hls = null;
    this.customStream = null;
    this.onStateChange = null;
  }

  _emit() {
    if (this.onStateChange) this.onStateChange(this.getStateSnapshot());
  }

  getStateSnapshot() {
    const offIdx = this.stations.length - 1;
    const st = this.stations[this.currentStationIdx] || this.stations[offIdx];
    return {
      stationIdx: this.currentStationIdx,
      station: this.customStream ? this.customStream : st,
      stationName: (this.customStream || st).name,
      frequency: (this.customStream || st).freq,
      isCustom: Boolean(this.customStream),
      status: this.status,
      volume: Math.round(this.radioVolume * 100),
      isInVehicle: this.isInVehicle,
      discoveryReady: this.discoveryReady,
      discoveredCount: this.discoveredStations.length,
      resolvedStationsCount: this.stations.filter((s) => !s.isOff && (s.isLocal || s.streams.length > 0)).length,
      activeUrl: this.activeUrl,
    };
  }

  _ensureAudioElement() {
    if (this.audioEl || typeof document === "undefined") return;
    const el = document.createElement("audio");
    el.preload = "none";
    el.playsInline = true;
    el.style.display = "none";
    document.body.appendChild(el);

    el.addEventListener("playing", () => {
      this._clearWatchdog();
      if (this.status !== "OFF") {
        this.status = "ON_AIR";
        this.lastError = null;
        this._emit();
      }
    });
    el.addEventListener("canplay", () => {
      this._clearWatchdog();
    });
    el.addEventListener("waiting", () => {
      if (this.status === "ON_AIR") {
        this.status = "TUNING";
        this._armWatchdog();
        this._emit();
      }
    });
    el.addEventListener("error", () => {
      this._handleStreamFail("audio_element_error");
    });

    this.audioEl = el;
  }

  async discoverLiveStreams() {
    if (this.discoveryPromise) return this.discoveryPromise;
    this.discoveryPromise = (async () => {
      let rows = null;
      const queryPath = "/json/stations/bycountrycodeexact/NP?hidebroken=true&order=clickcount&reverse=true&limit=120";
      for (const srv of RADIO_BROWSER_SERVERS) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 4500);
          const res = await fetch(`${srv}${queryPath}`, { signal: ctrl.signal });
          clearTimeout(t);
          if (res.ok) {
            rows = await res.json();
            if (Array.isArray(rows) && rows.length > 0) break;
          }
        } catch {}
      }
      if (!rows || !rows.length) {
        try {
          const res = await fetch("/_radio_discover");
          if (res.ok) rows = await res.json();
        } catch {}
      }

      if (Array.isArray(rows)) {
        const clean = rows.filter((r) => (r.url_resolved || r.url) && Number(r.lastcheckok) === 1);
        const scoreRow = (r) => {
          const u = (r.url_resolved || r.url || "").toLowerCase();
          const c = (r.codec || "").toLowerCase();
          let sc = Math.min(500, Number(r.clickcount) || 0) * 0.1;
          if (u.startsWith("https://")) sc += 40;
          if (c.includes("mp3") || c.includes("aac")) sc += 20;
          if (u.includes(".m3u8")) sc += 12;
          return sc;
        };
        clean.sort((a, b) => scoreRow(b) - scoreRow(a));

        this.discoveredStations = clean.map((r) => ({
          name: r.name?.trim() || "Nepal FM",
          url: r.url_resolved || r.url,
          codec: r.codec || "MP3",
          bitrate: Number(r.bitrate) || 0,
          clicks: Number(r.clickcount) || 0,
          tags: r.tags || "",
        }));

        const verifiedUrls = this.discoveredStations.map((d) => ({
          url: d.url,
          name: d.name,
          codec: d.codec,
          isHls: d.url.toLowerCase().includes(".m3u8") || (d.codec || "").toLowerCase().includes("hls"),
        }));

        let fallbackCursor = 0;
        for (const st of this.stations) {
          if (st.isOff || st.isLocal) continue;
          const matches = this.discoveredStations.filter((d) => {
            const hay = `${d.name} ${d.tags}`.toLowerCase();
            return st.keywords.some((kw) => hay.includes(kw));
          });
          const picked = [];
          const seen = new Set();
          for (const m of matches) {
            if (!seen.has(m.url)) {
              seen.add(m.url);
              picked.push({ url: m.url, name: m.name, codec: m.codec, isHls: m.url.toLowerCase().includes(".m3u8") });
            }
            if (picked.length >= 2) break;
          }
          while (picked.length < 3 && verifiedUrls.length > 0) {
            const cand = verifiedUrls[fallbackCursor % verifiedUrls.length];
            fallbackCursor++;
            if (!seen.has(cand.url)) {
              seen.add(cand.url);
              picked.push(cand);
            }
            if (fallbackCursor > verifiedUrls.length * 3) break;
          }
          st.streams = picked;
          st.matchedApiName = picked[0]?.name || null;
          st.resolvedUrl = picked[0]?.url || null;
        }
      }

      this.discoveryReady = true;
      this._emit();
      return this.getStateSnapshot();
    })();
    return this.discoveryPromise;
  }

  unlock() {
    this.unlocked = true;
    this._ensureAudioElement();
    if (!this.discoveryPromise) this.discoverLiveStreams();
    const cur = this.stations[this.currentStationIdx];
    if (this.isInVehicle && cur && !cur.isOff) {
      if (cur.isLocal) {
        this.sfxEngine?.music?.playInVehicleChannel(cur.isLocal, false);
        this.status = "ON_AIR";
        this._emit();
      } else if (!this.activeUrl) {
        this._tuneCurrentStation(false);
      }
    }
  }

  playStaticBurst(durationSec = 0.22) {
    const ctx = this.sfxEngine?.ctx;
    const out = this.sfxEngine?.buses?.musicAndRadio || this.sfxEngine?.master;
    if (!ctx || ctx.state !== "running" || this.sfxEngine?.muted || this.muted || !out) return;
    try {
      const now = ctx.currentTime;
      const buf = this.sfxEngine.noiseBuf;
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1450, now);
        bp.Q.value = 1.1;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(0.14 * this.radioVolume, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
        src.connect(bp);
        bp.connect(g);
        g.connect(out);
        src.start(now);
        src.stop(now + durationSec + 0.02);
      }
      const osc = ctx.createOscillator();
      const cg = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.03);
      cg.gain.setValueAtTime(0.06, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      osc.connect(cg);
      cg.connect(out);
      osc.start(now);
      osc.stop(now + 0.04);
    } catch {}
  }

  _clearWatchdog() {
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  _armWatchdog() {
    this._clearWatchdog();
    // 3.5 s stall timeout triggers clean failover to backup FM or instant local Nepali music
    this.watchdogTimer = setTimeout(() => {
      this._handleStreamFail("stall_timeout_3.5s");
    }, 3500);
  }

  _stopPlayback() {
    this._clearWatchdog();
    if (this.hls) {
      try { this.hls.destroy(); } catch {}
      this.hls = null;
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.removeAttribute("src");
        this.audioEl.load();
      } catch {}
    }
    this.activeUrl = null;
  }

  _handleStreamFail(reason) {
    this.lastError = reason;
    const st = this.stations[this.currentStationIdx];
    if (!st || st.isOff || st.isLocal || !this.unlocked) return;
    this.backupTryIdx++;
    const candList = this._getCandidateUrlsForStation(st);
    if (this.backupTryIdx < candList.length) {
      this.status = "TUNING";
      this._emit();
      this._startStreamUrl(candList[this.backupTryIdx]);
    } else {
      // Seamless automatic failover into local GTA KTM Theme so music NEVER goes dead silent
      this._stopPlayback();
      this.playStaticBurst(0.18);
      this.sfxEngine?.music?.playInVehicleChannel("theme", !this.isInVehicle);
      this.status = "ON_AIR";
      this._emit();
    }
  }

  _getCandidateUrlsForStation(st) {
    if (this.customStream) {
      return [{ url: this.customStream.url, isHls: this.customStream.url.toLowerCase().includes(".m3u8") }];
    }
    const list = [];
    for (const s of st.streams || []) {
      list.push({ url: s.url, isHls: s.isHls });
      if (!s.isHls && (s.url.startsWith("http://") || s.url.startsWith("https://"))) {
        list.push({ url: `/_radio_proxy?url=${encodeURIComponent(s.url)}`, isHls: false });
      }
    }
    return list;
  }

  _startStreamUrl(entry) {
    this._ensureAudioElement();
    if (!this.audioEl || !entry?.url) return;
    this._stopPlayback();
    this.sfxEngine?.music?.stopLocalMusic();
    this.activeUrl = entry.url;
    this.status = "TUNING";
    this._armWatchdog();
    this._updateEffectiveVolume(0, 0, 0);
    this._emit();

    const url = entry.url;
    const useHls = (entry.isHls || url.toLowerCase().includes(".m3u8")) && Hls && Hls.isSupported();
    if (useHls) {
      const hls = new Hls({ enableWorker: false, lowLatencyMode: true, backBufferLength: 10 });
      this.hls = hls;
      hls.loadSource(url);
      hls.attachMedia(this.audioEl);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        this.audioEl.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (data?.fatal) this._handleStreamFail(`hls_fatal_${data.type || "err"}`);
      });
    } else {
      this.audioEl.src = url;
      this.audioEl.play().catch(() => {});
    }
  }

  async _tuneCurrentStation(playStatic = true) {
    this.customStream = null;
    const st = this.stations[this.currentStationIdx];
    if (this.activeVehId !== null) {
      this.vehicleStations.set(this.activeVehId, this.currentStationIdx);
    }
    if (playStatic && this.isInVehicle) this.playStaticBurst(0.22);

    if (!st || st.isOff) {
      this._stopPlayback();
      this.sfxEngine?.music?.stopLocalMusic();
      this.status = "OFF";
      this._emit();
      return;
    }

    if (st.isLocal) {
      this._stopPlayback();
      this.sfxEngine?.music?.playInVehicleChannel(st.isLocal, !this.isInVehicle);
      this.status = "ON_AIR";
      this._emit();
      return;
    }

    if (!this.discoveryReady) {
      this.status = "TUNING";
      this._emit();
      await this.discoverLiveStreams();
    }

    this.backupTryIdx = 0;
    const cands = this._getCandidateUrlsForStation(st);
    if (cands.length > 0 && this.unlocked) {
      this._startStreamUrl(cands[0]);
    } else if (this.unlocked) {
      // Fallback to instant Nepali theme when offline
      this.sfxEngine?.music?.playInVehicleChannel("theme", !this.isInVehicle);
      this.status = "ON_AIR";
      this._emit();
    } else {
      this.status = "TUNING";
      this._emit();
    }
  }

  selectStation(idx, playStatic = true) {
    const safeIdx = ((idx % this.stations.length) + this.stations.length) % this.stations.length;
    this.currentStationIdx = safeIdx;
    return this._tuneCurrentStation(playStatic);
  }

  cycleStation(dir = 1) {
    const next = (this.currentStationIdx + dir + this.stations.length) % this.stations.length;
    return this.selectStation(next, true);
  }

  setCustomStream(url, label = "Custom Nepal FM") {
    const trimmed = String(url || "").trim();
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return false;
    this.customStream = {
      id: "custom",
      name: label,
      nameNe: "कस्टम एफ.एम.",
      freq: "LIVE",
      genre: "Custom Stream URL",
      color: "#38bdf8",
      url: trimmed,
    };
    this.backupTryIdx = 0;
    this.playStaticBurst(0.22);
    if (this.unlocked) {
      this._startStreamUrl({ url: trimmed, isHls: trimmed.toLowerCase().includes(".m3u8") });
    }
    this._emit();
    return true;
  }

  adjustVolume(delta) {
    this.radioVolume = Math.max(0.0, Math.min(1.0, this.radioVolume + delta));
    this._emit();
    return Math.round(this.radioVolume * 100);
  }

  onEnterVehicle(vehId, carX, carZ) {
    this.isInVehicle = true;
    this.parkedCarPos = { x: carX, z: carZ };
    this.activeVehId = vehId;
    if (!this.vehicleStations.has(vehId)) {
      this.vehicleStations.set(vehId, vehId === 0 ? 0 : (Math.floor(Math.random() * (this.stations.length - 1))));
    }
    const memIdx = this.vehicleStations.get(vehId);
    this.selectStation(memIdx, this.unlocked);
  }

  onExitVehicle(carX, carZ) {
    this.isInVehicle = false;
    this.parkedCarPos = { x: carX, z: carZ };
    this._emit();
  }

  triggerDuck(durationSec = 1.2) {
    this.duckTarget = 0.50;
    clearTimeout(this._duckTimer);
    this._duckTimer = setTimeout(() => {
      this.duckTarget = 1.0;
    }, durationSec * 1000);
  }

  setMuted(m) {
    this.muted = Boolean(m);
    this._emit();
  }

  _updateEffectiveVolume(dt, playerX, playerZ, altitudeAgl = 0) {
    const ramp = dt > 0 ? Math.min(1, dt * 6.5) : 1;
    this.duckGain += (this.duckTarget - this.duckGain) * ramp;

    const st = this.stations[this.currentStationIdx];
    const isMutedOrOff = this.muted || this.sfxEngine?.muted || st?.isOff;

    let envScale = 1.0;
    if (!this.isInVehicle && this.parkedCarPos) {
      const dist = Math.hypot(playerX - this.parkedCarPos.x, playerZ - this.parkedCarPos.z);
      envScale = dist >= 12.0 ? 0.0 : 0.14 * Math.max(0, 1.0 - dist / 12.0);
    } else if (altitudeAgl > 1500.0) {
      envScale = Math.max(0.0, 1.0 - (altitudeAgl - 1500.0) / 400.0);
      if (envScale <= 0.02 && this.status === "ON_AIR") this.status = "STATIC";
    }

    const eff = isMutedOrOff ? 0 : Math.max(0, Math.min(1, this.radioVolume * this.duckGain * envScale));
    if (this.sfxEngine?.music?.activeTrack !== "none") {
      this.sfxEngine.music.setGainFactor(eff);
    }
    if (this.audioEl) this.audioEl.volume = eff;
  }

  update(dt, playerX, playerZ, altitudeAgl = 0) {
    this._updateEffectiveVolume(dt, playerX, playerZ, altitudeAgl);
  }
}
