/**
 * Interactive GTA V iFruit-Style Nepali Smartphone UI (`src/ui/NepaliPhoneUI.js`)
 * Toggle with ArrowUp (or HUD button / Gamepad D-Pad Up) — zero conflict with driving W.
 * 6 Full Apps:
 *   1. यात्रा सेवा (Ride & Bus Jobs)
 *   2. ग्यारेज (Garage Delivery)
 *   3. नक्सा (KTM GPS & Teleport)
 *   4. रेडियो (Nepali FM Dial)
 *   5. क्यामेरा (HUD-Free Photo Mode + PNG Download)
 *   6. सेटिङ (Weather, Era Toggle, Graphics, Clear Wanted)
 */
export class NepaliPhoneUI {
  constructor(callbacks) {
    this.cb = callbacks; // { getJobs, startRide, startSajha, cancelJob, summonVehicle, getVehicles, getLandmarks, plotGps, teleportLandmark, getRadio, cycleStation, setVolume, getSettings, setWeather, toggleEra, setPreset, clearWanted, setHudHidden, enterPhotoMode, exitPhotoMode, capturePng }
    this.isOpen = false;
    this.inPhotoMode = false;
    this.activeApp = "home"; // "home" | "rides" | "garage" | "gps" | "radio" | "camera" | "settings"
    this.hoverIdx = 0;
    this.toastTimer = 0;

    this.apps = [
      { id: "rides", ne: "यात्रा सेवा", en: "Ride Jobs", icon: "🚕", color: "#eab308" },
      { id: "garage", ne: "ग्यारेज", en: "Garage", icon: "🏍", color: "#ef4444" },
      { id: "gps", ne: "नक्सा GPS", en: "KTM GPS", icon: "📍", color: "#22c55e" },
      { id: "radio", ne: "रेडियो FM", en: "Nepali FM", icon: "📻", color: "#3b82f6" },
      { id: "camera", ne: "क्यामेरा", en: "Photo Mode", icon: "📷", color: "#a855f7" },
      { id: "settings", ne: "सेटिङ", en: "Settings", icon: "⚙", color: "#64748b" },
    ];

    this._buildDom();
  }

  _buildDom() {
    const style = document.createElement("style");
    style.textContent = `
      #ktm-phone {
        position: fixed; right: 18px; bottom: 16px; width: 304px; height: 500px;
        z-index: 35; border-radius: 30px; padding: 12px;
        background: linear-gradient(160deg, rgba(16,22,34,0.96), rgba(9,13,22,0.98));
        border: 2px solid rgba(255,255,255,0.22);
        box-shadow: 0 22px 54px rgba(0,0,0,0.72), inset 0 0 18px rgba(78,240,184,0.08);
        color: #f1f5f9; font-family: "Inter", "Noto Sans Devanagari", system-ui, sans-serif;
        display: flex; flex-direction: column;
        transform: translateY(560px); opacity: 0; pointer-events: none;
        transition: transform 0.24s cubic-bezier(0.22,1,0.36,1), opacity 0.2s ease;
      }
      #ktm-phone.open { transform: translateY(0); opacity: 1; pointer-events: auto; }
      #ktm-phone-notch { display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: #94a3b8; padding: 0 8px 6px; border-bottom: 1px solid rgba(255,255,255,0.09); }
      #ktm-phone-body { flex: 1; overflow-y: auto; padding: 8px 2px; display: flex; flex-direction: column; gap: 7px; }
      .ktm-app-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 6px; }
      .ktm-app-tile {
        background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12);
        border-radius: 14px; padding: 12px 8px; text-align: center; cursor: pointer;
        transition: transform 0.12s ease, border-color 0.12s ease, background 0.12s ease;
      }
      .ktm-app-tile:hover, .ktm-app-tile.sel { background: rgba(255,255,255,0.14); border-color: #ffd166; transform: translateY(-1px); }
      .ktm-list-btn {
        width: 100%; text-align: left; background: rgba(255,255,255,0.06);
        border: 1px solid rgba(255,255,255,0.11); border-radius: 10px; padding: 7px 10px;
        color: #f1f5f9; font-size: 11px; cursor: pointer; display: flex; justify-content: space-between; align-items: center;
      }
      .ktm-list-btn:hover { background: rgba(78,240,184,0.16); border-color: #4ef0b8; }
      #ktm-phone-nav { display: flex; justify-content: space-between; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.1); gap: 6px; }
      #ktm-photo-bar {
        position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%); z-index: 42;
        background: rgba(12,16,24,0.88); backdrop-filter: blur(12px);
        border: 1px solid rgba(255,255,255,0.22); border-radius: 14px;
        padding: 10px 16px; display: none; gap: 12px; align-items: center; font-size: 12px; color: #f1f5f9;
      }
      #ktm-photo-bar.open { display: flex; }
      #ktm-phone-toast {
        position: fixed; top: 18px; left: 50%; transform: translateX(-50%); z-index: 45;
        background: rgba(12,18,28,0.92); border: 1px solid #4ef0b8; border-radius: 999px;
        padding: 7px 18px; color: #4ef0b8; font-size: 12.5px; font-weight: 700; display: none;
        box-shadow: 0 10px 28px rgba(0,0,0,0.45); pointer-events: none;
      }
    `;
    document.head.appendChild(style);

    this.root = document.createElement("div");
    this.root.id = "ktm-phone";
    this.root.innerHTML = `
      <div id="ktm-phone-notch">
        <span>Ncell 5G • काठमाडौँ</span>
        <span id="ktm-phone-cash" style="color:#4ef0b8;font-weight:700;">NPR 25,000</span>
        <span id="ktm-phone-clock">09:42</span>
      </div>
      <div id="ktm-phone-body"></div>
      <div id="ktm-phone-nav">
        <button id="ktm-ph-back" style="flex:1;">◀ Back</button>
        <button id="ktm-ph-home" style="flex:1;">⌂ Home</button>
        <button id="ktm-ph-close" style="flex:1;">✕ Close (↑)</button>
      </div>
    `;
    document.body.appendChild(this.root);

    this.photoBar = document.createElement("div");
    this.photoBar.id = "ktm-photo-bar";
    this.photoBar.innerHTML = `
      <span style="font-weight:700;color:#ffd166;">📷 Photo Mode</span>
      <label>FOV <input id="ph-fov" type="range" min="32" max="90" value="58" style="width:76px;vertical-align:middle;"></label>
      <label>Time <input id="ph-weather" type="range" min="0" max="7" value="0" style="width:72px;vertical-align:middle;"></label>
      <button id="ph-dof">DoF: Off</button>
      <button id="ph-snap" style="background:#16a34a;border-color:#4ade80;font-weight:700;">Save PNG</button>
      <button id="ph-exit" style="background:#b91c1c;">Exit Photo</button>
    `;
    document.body.appendChild(this.photoBar);

    this.toastEl = document.createElement("div");
    this.toastEl.id = "ktm-phone-toast";
    document.body.appendChild(this.toastEl);

    this.bodyEl = this.root.querySelector("#ktm-phone-body");
    this.cashEl = this.root.querySelector("#ktm-phone-cash");
    this.clockEl = this.root.querySelector("#ktm-phone-clock");

    this.root.querySelector("#ktm-ph-back").addEventListener("click", (e) => { e.currentTarget.blur(); this.goBack(); });
    this.root.querySelector("#ktm-ph-home").addEventListener("click", (e) => { e.currentTarget.blur(); this.openApp("home"); });
    this.root.querySelector("#ktm-ph-close").addEventListener("click", (e) => { e.currentTarget.blur(); this.close(); });

    this.photoBar.querySelector("#ph-fov").addEventListener("input", (e) => this.cb.setCameraFov?.(Number(e.target.value)));
    this.photoBar.querySelector("#ph-weather").addEventListener("input", (e) => this.cb.setWeather?.(Number(e.target.value)));
    this._dofOn = false;
    this.photoBar.querySelector("#ph-dof").addEventListener("click", (e) => {
      e.currentTarget.blur();
      this._dofOn = !this._dofOn;
      this.cb.setPhotoDof?.(this._dofOn);
      e.currentTarget.textContent = `DoF: ${this._dofOn ? "On" : "Off"}`;
    });
    this.photoBar.querySelector("#ph-snap").addEventListener("click", (e) => { e.currentTarget.blur(); this.cb.capturePng?.(); });
    this.photoBar.querySelector("#ph-exit").addEventListener("click", (e) => { e.currentTarget.blur(); this.exitPhotoMode(); });
  }

  showToast(msg, durationSec = 2.6) {
    this.toastEl.textContent = msg;
    this.toastEl.style.display = "block";
    this.toastTimer = durationSec;
  }

  _clickSound(high = false) {
    this.cb.getAudio?.()?.playUiTap?.(high);
  }

  toggle() {
    if (this.inPhotoMode) {
      this.exitPhotoMode();
      return;
    }
    if (this.isOpen) this.close();
    else this.open("home");
  }

  open(appId = "home") {
    this.isOpen = true;
    this.root.classList.add("open");
    this.openApp(appId);
    this.cb.getAudio?.()?.playPhoneToggle?.(true);
  }

  close() {
    this.isOpen = false;
    this.root.classList.remove("open");
    this.cb.getAudio?.()?.playPhoneToggle?.(false);
  }

  goBack() {
    if (this.activeApp !== "home") this.openApp("home");
    else this.close();
  }

  openApp(appId) {
    if (appId === "camera") {
      this.enterPhotoMode();
      return;
    }
    this.activeApp = appId;
    this._render();
    this._clickSound();
  }

  enterPhotoMode() {
    this.close();
    this.inPhotoMode = true;
    this.photoBar.classList.add("open");
    this.cb.setPhotoMode?.(true);
  }

  exitPhotoMode() {
    this.inPhotoMode = false;
    this.photoBar.classList.remove("open");
    this.cb.setPhotoMode?.(false);
  }

  handleNavKey(code) {
    if (!this.isOpen) return false;
    if (code === "Escape" || code === "Backspace") {
      this.goBack();
      return true;
    }
    if (this.activeApp === "home") {
      if (code === "ArrowRight") { this.hoverIdx = (this.hoverIdx + 1) % this.apps.length; this._render(); return true; }
      if (code === "ArrowLeft") { this.hoverIdx = (this.hoverIdx - 1 + this.apps.length) % this.apps.length; this._render(); return true; }
      if (code === "ArrowDown") { this.hoverIdx = (this.hoverIdx + 2) % this.apps.length; this._render(); return true; }
      if (code === "Enter") { this.openApp(this.apps[this.hoverIdx].id); return true; }
    }
    return false;
  }

  _render() {
    const job = this.cb.getJobs?.() || { walletNpr: 25000 };
    this.cashEl.textContent = `NPR ${job.walletNpr.toLocaleString()}`;
    const now = new Date();
    this.clockEl.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    if (this.activeApp === "home") {
      this.bodyEl.innerHTML = `
        <div style="font-size:12px;font-weight:700;color:#ffd166;text-align:center;">Kathmandu OS • काठमाडौँ</div>
        <div class="ktm-app-grid">
          ${this.apps.map((a, idx) => `
            <div class="ktm-app-tile ${idx === this.hoverIdx ? "sel" : ""}" data-app="${a.id}">
              <div style="font-size:24px;margin-bottom:3px;">${a.icon}</div>
              <div style="font-size:11.5px;font-weight:700;">${a.ne}</div>
              <div style="font-size:10px;color:#94a3b8;">${a.en}</div>
            </div>
          `).join("")}
        </div>
        <div style="margin-top:auto;padding:8px;border-radius:10px;background:rgba(255,255,255,0.05);font-size:10.5px;color:#cbd5e1;">
          <b>Active:</b> ${job.mode === "IDLE" ? "Free Roam • Ready for Jobs" : job.targetName}
        </div>
      `;
      this.bodyEl.querySelectorAll("[data-app]").forEach((el) => {
        el.addEventListener("click", () => this.openApp(el.dataset.app));
      });
      return;
    }

    if (this.activeApp === "rides") {
      this.bodyEl.innerHTML = `
        <div style="font-weight:700;color:#facc15;font-size:13px;">🚕 यात्रा सेवा • Pathao & Sajha Jobs</div>
        <div style="background:rgba(255,255,255,0.05);padding:8px;border-radius:10px;font-size:11px;">
          <div><b>Status:</b> ${job.mode}</div>
          <div><b>Route:</b> ${job.targetName} (${job.distM} m)</div>
          <div><b>Completed Trips:</b> ${job.totalJobsCompleted} • Earned NPR ${job.totalEarnedNpr.toLocaleString()}</div>
        </div>
        <button id="ph-start-ride" class="ktm-list-btn" style="border-color:#facc15;"><span>🚕 Accept Nearest Ride / Pathao</span><span>+NPR</span></button>
        <button id="ph-start-sajha" class="ktm-list-btn" style="border-color:#22c55e;"><span>🚌 Start Sajha Bus Route</span><span>+350/bay</span></button>
        <button id="ph-cancel-job" class="ktm-list-btn"><span>✖ Cancel Active Job / GPS</span><span>Clear</span></button>
      `;
      this.bodyEl.querySelector("#ph-start-ride").addEventListener("click", () => { this.cb.startRide?.(); this._render(); });
      this.bodyEl.querySelector("#ph-start-sajha").addEventListener("click", () => { this.cb.startSajha?.(); this._render(); });
      this.bodyEl.querySelector("#ph-cancel-job").addEventListener("click", () => { this.cb.cancelJob?.(); this._render(); });
      return;
    }

    if (this.activeApp === "garage") {
      const vehs = this.cb.getVehicles?.() || [];
      this.bodyEl.innerHTML = `
        <div style="font-weight:700;color:#f87171;font-size:13px;">🏍 ग्यारेज • Curb Delivery (15 m)</div>
        ${vehs.map((v) => `
          <button class="ktm-list-btn" data-veh="${v.idx}">
            <span>${v.wheels === 2 ? "🏍 " : "🚙 "}${v.name}</span>
            <span style="color:#4ef0b8;">Deliver</span>
          </button>
        `).join("")}
      `;
      this.bodyEl.querySelectorAll("[data-veh]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.cb.summonVehicle?.(Number(btn.dataset.veh));
          this.showToast("Vehicle Delivered to Nearest LHT Curb!");
        });
      });
      return;
    }

    if (this.activeApp === "gps") {
      const lms = this.cb.getLandmarks?.() || [];
      this.bodyEl.innerHTML = `
        <div style="font-weight:700;color:#4ade80;font-size:13px;">📍 काठमाडौँ नक्सा • 15 Landmarks</div>
        ${lms.map((lm, i) => `
          <div class="ktm-list-btn" style="gap:4px;">
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${i + 1}. ${lm.name}</span>
            <button data-gps="${i}" style="padding:2px 6px;">GPS</button>
            <button data-tp="${i}" style="padding:2px 6px;background:#1e3a8a;">Go</button>
          </div>
        `).join("")}
      `;
      this.bodyEl.querySelectorAll("[data-gps]").forEach((b) => {
        b.addEventListener("click", () => { this.cb.plotGps?.(Number(b.dataset.gps)); this.close(); });
      });
      this.bodyEl.querySelectorAll("[data-tp]").forEach((b) => {
        b.addEventListener("click", () => { this.cb.teleportLandmark?.(Number(b.dataset.tp)); this.close(); });
      });
      return;
    }

    if (this.activeApp === "radio") {
      const r = this.cb.getRadio?.() || { stationName: "Radio Kantipur", frequency: "96.1 MHz", volume: 0.7 };
      this.bodyEl.innerHTML = `
        <div style="font-weight:700;color:#60a5fa;font-size:13px;">📻 नेपाली एफ.एम. • Live FM Dial</div>
        <div style="background:rgba(59,130,246,0.14);border:1px solid #3b82f6;border-radius:12px;padding:12px;text-align:center;">
          <div style="font-size:18px;font-weight:800;color:#ffd166;">${r.frequency || "OFF"}</div>
          <div style="font-size:13px;font-weight:700;margin-top:2px;">${r.stationName || "Radio Off"}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button id="ph-fm-prev" style="flex:1;padding:8px;">◀ Prev</button>
          <button id="ph-fm-next" style="flex:1;padding:8px;">Next ▶</button>
        </div>
        <div style="display:flex;gap:6px;">
          <button id="ph-vol-down" style="flex:1;padding:6px;">🔉 Vol -</button>
          <button id="ph-vol-up" style="flex:1;padding:6px;">🔊 Vol +</button>
        </div>
      `;
      this.bodyEl.querySelector("#ph-fm-prev").addEventListener("click", () => { this.cb.cycleStation?.(-1); this._render(); });
      this.bodyEl.querySelector("#ph-fm-next").addEventListener("click", () => { this.cb.cycleStation?.(1); this._render(); });
      this.bodyEl.querySelector("#ph-vol-down").addEventListener("click", () => this.cb.setVolume?.(-0.1));
      this.bodyEl.querySelector("#ph-vol-up").addEventListener("click", () => this.cb.setVolume?.(+0.1));
      return;
    }

    if (this.activeApp === "settings") {
      const s = this.cb.getSettings?.() || {};
      const aud = this.cb.getAudio?.();
      const am = aud?.getSettings?.() || {
        master: 0.88,
        vehiclesAndHorns: 0.90,
        collisionsAndSfx: 0.95,
        nepaliVoices: 1.00,
        musicAndRadio: 0.65,
        environmentAndCrowd: 0.60,
        muted: false,
        profanityEnabled: true,
      };
      const chRows = [
        ["master", "Master Vol"],
        ["vehiclesAndHorns", "Vehicles & Horns"],
        ["collisionsAndSfx", "Crash & UI SFX"],
        ["nepaliVoices", "Nepali Voices"],
        ["musicAndRadio", "Music & Radio FM"],
        ["environmentAndCrowd", "City & Crowd"],
      ];
      this.bodyEl.innerHTML = `
        <div style="font-weight:700;color:#cbd5e1;font-size:13px;">⚙ सेटिङ • Game & 3D Audio Mixer</div>
        <button id="ph-set-weather" class="ktm-list-btn"><span>☀ Weather</span><span>${s.weatherName || "Clear"}</span></button>
        <button id="ph-set-era" class="ktm-list-btn"><span>🏛 BICC Era</span><span>${s.era2026 ? "2026 Post-Fire" : "Pre-2025"}</span></button>
        <button id="ph-set-gfx" class="ktm-list-btn"><span>🖥 Graphics</span><span>${s.preset || "HIGH"}</span></button>
        <button id="ph-set-stars" class="ktm-list-btn" style="border-color:#ef4444;"><span>🚓 Clear Wanted</span><span>${s.wanted || 0}★ → 0</span></button>
        <div style="margin-top:4px;padding:7px 8px;background:rgba(255,255,255,0.05);border-radius:10px;display:flex;flex-direction:column;gap:5px;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;color:#ffd166;">
            <span>🔊 3D Audio Channels</span>
            <button id="ph-aud-mute" style="padding:2px 7px;">${am.muted ? "🔇 Muted" : "🔊 On"}</button>
          </div>
          ${chRows.map(([k, lbl]) => `
            <label style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;gap:6px;">
              <span style="min-width:105px;">${lbl}</span>
              <input data-aud-ch="${k}" type="range" min="0" max="1.2" step="0.05" value="${am[k] ?? 0.85}" style="flex:1;" />
            </label>
          `).join("")}
          <button id="ph-aud-profanity" class="ktm-list-btn" style="margin-top:2px;">
            <span>🤬 Profanity / Street Barks</span>
            <span>${am.profanityEnabled !== false ? "ON" : "OFF"}</span>
          </button>
        </div>
      `;
      this.bodyEl.querySelector("#ph-set-weather").addEventListener("click", () => { this.cb.nextWeather?.(); this._render(); });
      this.bodyEl.querySelector("#ph-set-era").addEventListener("click", () => { this.cb.toggleEra?.(); this._render(); });
      this.bodyEl.querySelector("#ph-set-gfx").addEventListener("click", () => { this.cb.nextPreset?.(); this._render(); });
      this.bodyEl.querySelector("#ph-set-stars").addEventListener("click", () => { this.cb.clearWanted?.(); this._render(); });
      this.bodyEl.querySelector("#ph-aud-mute").addEventListener("click", () => {
        document.getElementById("btn-mute")?.click();
        this._render();
      });
      this.bodyEl.querySelectorAll("[data-aud-ch]").forEach((inp) => {
        inp.addEventListener("input", (e) => {
          aud?.setChannelVolume?.(e.target.dataset.audCh, Number(e.target.value));
        });
      });
      this.bodyEl.querySelector("#ph-aud-profanity").addEventListener("click", () => {
        const next = aud?.getSettings?.().profanityEnabled === false;
        aud?.setProfanityEnabled?.(next);
        this._render();
      });
    }
  }

  update(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.style.display = "none";
    }
    if (this.isOpen && (this.activeApp === "rides" || this.activeApp === "home")) {
      const job = this.cb.getJobs?.();
      if (job) this.cashEl.textContent = `NPR ${job.walletNpr.toLocaleString()}`;
    }
  }
}
