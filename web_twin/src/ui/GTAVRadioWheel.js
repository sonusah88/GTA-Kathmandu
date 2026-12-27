/**
 * Exact GTA V Circular Radio Wheel UI + Top-Center Banner + Live FM Drawer.
 * - Dark blurred radial ring with 10 Kathmandu FM stations + RADIO OFF locked at 6 o'clock.
 * - Smooth #4da6ff sky-blue highlight + 1.18x badge scale + 0.22x slow-motion time dilation.
 * - Center hub shows English + Devanagari name, frequency, pulsing ● LIVE equalizer & status.
 */
export class GTAVRadioWheel {
  constructor(radioEngine) {
    this.radio = radioEngine;
    this.isOpen = false;
    this.hoverIdx = radioEngine.currentStationIdx;
    this.timeScale = 1.0;
    this.bannerTimer = null;
    this.drawerOpen = false;
    this.inputMode = "keyboard"; // "keyboard" | "gamepad"
    this._built = false;

    this._injectStylesAndDom();
    this.radio.onStateChange = (snap) => this._onRadioStateChange(snap);
  }

  _injectStylesAndDom() {
    if (this._built || typeof document === "undefined") return;
    this._built = true;

    const style = document.createElement("style");
    style.textContent = `
      #gtav-slowmo-backdrop {
        position: fixed; inset: 0; z-index: 28; pointer-events: none;
        opacity: 0; transition: opacity 0.16s ease;
        background: radial-gradient(circle at center, rgba(10,16,26,0.14) 22%, rgba(4,8,14,0.62) 100%);
        backdrop-filter: saturate(0.76) contrast(1.04);
      }
      #gtav-slowmo-backdrop.open { opacity: 1; }

      #gtav-radio-overlay {
        position: fixed; left: 50%; top: 50%; width: 468px; height: 468px;
        transform: translate(-50%, -50%) scale(0.92);
        z-index: 32; pointer-events: none; opacity: 0;
        transition: opacity 0.14s ease, transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
      }
      #gtav-radio-overlay.open { opacity: 1; transform: translate(-50%, -50%) scale(1.0); }

      .gtav-wheel-ring {
        position: absolute; inset: 0; border-radius: 50%;
        background: radial-gradient(circle, rgba(12,16,22,0) 34%, rgba(12,16,22,0.78) 35%, rgba(10,14,20,0.84) 100%);
        backdrop-filter: blur(10px);
        box-shadow: 0 18px 54px rgba(0, 0, 0, 0.72), inset 0 0 0 1.5px rgba(255,255,255,0.15);
      }
      .gtav-wedge-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
      .gtav-station-node {
        position: absolute; width: 64px; height: 64px; margin: -32px 0 0 -32px;
        border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center;
        background: rgba(16, 22, 32, 0.90); border: 2px solid rgba(255,255,255,0.22);
        box-shadow: 0 4px 12px rgba(0,0,0,0.55);
        transition: transform 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease, background 0.12s ease;
        text-align: center; user-select: none;
      }
      .gtav-station-node.active {
        transform: scale(1.18);
        border-color: #4da6ff;
        background: rgba(20, 38, 62, 0.96);
        box-shadow: 0 0 22px rgba(77, 166, 255, 0.85), inset 0 0 12px rgba(77, 166, 255, 0.35);
        z-index: 4;
      }
      .gtav-badge-freq { font-size: 10px; font-weight: 800; color: #f8fafc; letter-spacing: 0.2px; margin-top: 1px; }
      .gtav-badge-sub { font-size: 8.5px; font-weight: 600; color: #94a3b8; max-width: 54px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

      .gtav-wheel-center {
        position: absolute; left: 50%; top: 50%; width: 176px; height: 176px;
        transform: translate(-50%, -50%); border-radius: 50%;
        background: rgba(10, 14, 22, 0.90);
        border: 2px solid rgba(77, 166, 255, 0.55);
        box-shadow: 0 0 28px rgba(0,0,0,0.75);
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        padding: 12px; text-align: center;
      }
      .gtav-center-ne { font-family: "Noto Sans Devanagari", sans-serif; font-size: 14px; font-weight: 700; color: #ffffff; line-height: 1.25; }
      .gtav-center-en { font-size: 11px; font-weight: 700; color: #4da6ff; letter-spacing: 0.5px; text-transform: uppercase; margin-top: 2px; }
      .gtav-center-freq { font-size: 12px; font-weight: 800; color: #ffd166; margin-top: 2px; }
      .gtav-center-genre { font-size: 9.5px; color: #a7b4c6; margin-top: 1px; }
      .gtav-live-row { display: flex; align-items: center; gap: 5px; margin-top: 6px; font-size: 10px; font-weight: 700; }
      .gtav-live-dot { width: 7px; height: 7px; border-radius: 50%; background: #4ef0b8; box-shadow: 0 0 8px #4ef0b8; animation: gtavPulse 1.1s infinite alternate; }
      .gtav-eq-bars { display: inline-flex; align-items: flex-end; gap: 2px; height: 10px; }
      .gtav-eq-bars span { width: 2.5px; background: #4da6ff; border-radius: 1px; animation: gtavEq 0.55s infinite ease-in-out alternate; }
      .gtav-eq-bars span:nth-child(2) { animation-delay: 0.14s; }
      .gtav-eq-bars span:nth-child(3) { animation-delay: 0.28s; }
      .gtav-eq-bars span:nth-child(4) { animation-delay: 0.10s; }
      .gtav-eq-bars span:nth-child(5) { animation-delay: 0.36s; }
      .gtav-vol-bar { width: 92px; height: 4px; background: rgba(255,255,255,0.16); border-radius: 2px; margin-top: 6px; overflow: hidden; }
      .gtav-vol-fill { height: 100%; background: #4da6ff; width: 72%; transition: width 0.1s ease; }
      .gtav-hint-foot {
        position: absolute; bottom: -32px; left: 50%; transform: translateX(-50%); white-space: nowrap;
        background: rgba(10,14,22,0.86); border: 1px solid rgba(255,255,255,0.18);
        border-radius: 14px; padding: 4px 12px; font-size: 11px; color: #cbd5e1;
      }

      #gtav-radio-banner {
        position: fixed; top: 14px; left: 50%; transform: translate(-50%, -18px);
        z-index: 30; pointer-events: none; opacity: 0;
        background: rgba(12, 16, 24, 0.86); backdrop-filter: blur(10px);
        border: 1.5px solid rgba(77, 166, 255, 0.55); border-radius: 12px;
        padding: 8px 16px; display: flex; align-items: center; gap: 12px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.55);
        transition: opacity 0.06s ease, transform 0.08s cubic-bezier(0.22, 1, 0.36, 1);
      }
      #gtav-radio-banner.show { opacity: 1; transform: translate(-50%, 0); }

      #gtav-radio-drawer {
        position: fixed; right: 14px; top: 68px; width: 320px; max-height: 62vh;
        z-index: 34; display: none; flex-direction: column;
        background: rgba(12, 16, 24, 0.94); backdrop-filter: blur(12px);
        border: 1px solid rgba(77, 166, 255, 0.45); border-radius: 12px; padding: 12px;
        box-shadow: 0 16px 40px rgba(0,0,0,0.68); font-size: 11.5px;
      }
      #gtav-radio-drawer.open { display: flex; }
      #gtav-controller-toast {
        position: fixed; top: 74px; left: 50%; transform: translateX(-50%); z-index: 35;
        background: rgba(12, 18, 28, 0.90); border: 1.5px solid #4ef0b8; color: #eef2f7;
        padding: 7px 16px; border-radius: 20px; font-size: 12px; font-weight: 700;
        opacity: 0; pointer-events: none; transition: opacity 0.25s ease;
      }
      #gtav-controller-toast.show { opacity: 1; }

      @keyframes gtavPulse { from { opacity: 0.45; } to { opacity: 1.0; } }
      @keyframes gtavEq { from { height: 2px; } to { height: 10px; } }
    `;
    document.head.appendChild(style);

    const backdrop = document.createElement("div");
    backdrop.id = "gtav-slowmo-backdrop";
    document.body.appendChild(backdrop);

    const overlay = document.createElement("div");
    overlay.id = "gtav-radio-overlay";
    overlay.innerHTML = `
      <div class="gtav-wheel-ring"></div>
      <svg class="gtav-wedge-svg" viewBox="0 0 468 468">
        <path id="gtav-active-wedge" d="" fill="rgba(77, 166, 255, 0.22)" stroke="#4da6ff" stroke-width="2"></path>
      </svg>
      <div id="gtav-wheel-nodes"></div>
      <div class="gtav-wheel-center">
        <div class="gtav-center-ne" id="gtav-c-ne">रेडियो कान्तिपुर</div>
        <div class="gtav-center-en" id="gtav-c-en">RADIO KANTIPUR</div>
        <div class="gtav-center-freq" id="gtav-c-freq">96.1 MHz</div>
        <div class="gtav-center-genre" id="gtav-c-genre">Pop / News / Aadhunik</div>
        <div class="gtav-live-row" id="gtav-c-live-row">
          <span class="gtav-live-dot"></span>
          <span id="gtav-c-status" style="color:#4ef0b8;">LIVE</span>
          <span class="gtav-eq-bars" id="gtav-c-eq"><span></span><span></span><span></span><span></span><span></span></span>
        </div>
        <div class="gtav-vol-bar"><div class="gtav-vol-fill" id="gtav-c-vol"></div></div>
        <div style="font-size:9px;color:#94a3b8;margin-top:2px;" id="gtav-c-vol-txt">Vol 72%</div>
      </div>
      <div class="gtav-hint-foot" id="gtav-wheel-hint">Move Mouse or A/D to Highlight • Release Q to Tune • Wheel/-/+ Vol</div>
    `;
    document.body.appendChild(overlay);

    const banner = document.createElement("div");
    banner.id = "gtav-radio-banner";
    banner.innerHTML = `
      <div id="gtav-b-badge" style="width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:11px;border:2px solid #4da6ff;">FM</div>
      <div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span id="gtav-b-en" style="font-weight:800;color:#4da6ff;font-size:12.5px;letter-spacing:0.4px;">RADIO KANTIPUR</span>
          <span id="gtav-b-freq" style="color:#ffd166;font-weight:700;font-size:11.5px;">96.1 MHz</span>
          <span id="gtav-b-stat" style="font-size:10px;color:#4ef0b8;font-weight:700;">● ON AIR</span>
        </div>
        <div id="gtav-b-ne" style="font-family:'Noto Sans Devanagari',sans-serif;font-size:12px;color:#e2e8f0;">रेडियो कान्तिपुर • Pop / News</div>
      </div>
    `;
    document.body.appendChild(banner);

    const drawer = document.createElement("div");
    drawer.id = "gtav-radio-drawer";
    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <b style="color:#ffd166;font-size:12.5px;">Nepal FM Directory & Custom Stream</b>
        <button id="gtav-drawer-close">✕</button>
      </div>
      <div style="display:flex;gap:5px;margin-bottom:8px;">
        <input id="gtav-custom-url" type="text" placeholder="https://stream... (.mp3 / .m3u8)" style="flex:1;background:#0f1520;color:#fff;border:1px solid rgba(255,255,255,0.22);border-radius:6px;padding:4px 7px;font-size:11px;" />
        <button id="gtav-custom-play">Tune</button>
      </div>
      <div id="gtav-drawer-list" style="overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:4px;"></div>
    `;
    document.body.appendChild(drawer);

    const toast = document.createElement("div");
    toast.id = "gtav-controller-toast";
    document.body.appendChild(toast);

    drawer.querySelector("#gtav-drawer-close").addEventListener("click", (e) => {
      e.currentTarget.blur();
      this.toggleDrawer(false);
    });
    drawer.querySelector("#gtav-custom-play").addEventListener("click", (e) => {
      e.currentTarget.blur();
      const url = drawer.querySelector("#gtav-custom-url").value;
      if (this.radio.setCustomStream(url, "Custom Nepal FM")) {
        this.showQuickBanner();
      }
    });

    this._buildStationBadges();
    this._syncCenterDisplay();
  }

  _makeBadgeSvg(st) {
    if (st.isOff) {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="2.4"><circle cx="12" cy="12" r="8"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    }
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${st.color}" stroke-width="2.2">
      <circle cx="12" cy="14" r="3" fill="${st.color}"/>
      <path d="M7.5 11.5a6.5 6.5 0 0 1 9 0"/><path d="M4.5 8.5a11 11 0 0 1 15 0"/>
    </svg>`;
  }

  _buildStationBadges() {
    const host = document.getElementById("gtav-wheel-nodes");
    if (!host) return;
    host.innerHTML = "";
    const cx = 234, cy = 234, r = 166;
    this.badgeEls = this.radio.stations.map((st, idx) => {
      const rad = (st.angleDeg * Math.PI) / 180;
      const x = cx + Math.cos(rad) * r;
      const y = cy + Math.sin(rad) * r;
      const el = document.createElement("div");
      el.className = "gtav-station-node";
      el.dataset.idx = String(idx);
      el.style.left = `${x.toFixed(1)}px`;
      el.style.top = `${y.toFixed(1)}px`;
      const shortName = st.isOff ? "OFF" : st.name.replace(/^Radio\s+/i, "").replace(/\s+Network$/i, "");
      el.innerHTML = `
        ${this._makeBadgeSvg(st)}
        <div class="gtav-badge-freq">${st.isOff ? "OFF" : st.freq.replace(" MHz", "")}</div>
        <div class="gtav-badge-sub">${shortName}</div>
      `;
      host.appendChild(el);
      return el;
    });
  }

  _updateWedgePath(idx) {
    const pathEl = document.getElementById("gtav-active-wedge");
    if (!pathEl) return;
    const st = this.radio.stations[idx];
    if (!st) return;
    const spanDeg = (360 / Math.max(1, this.radio.stations.length + 1)) * 0.5;
    const a0 = ((st.angleDeg - spanDeg) * Math.PI) / 180;
    const a1 = ((st.angleDeg + spanDeg) * Math.PI) / 180;
    const cx = 234, cy = 234, rIn = 94, rOut = 231;
    const x0i = cx + Math.cos(a0) * rIn, y0i = cy + Math.sin(a0) * rIn;
    const x0o = cx + Math.cos(a0) * rOut, y0o = cy + Math.sin(a0) * rOut;
    const x1o = cx + Math.cos(a1) * rOut, y1o = cy + Math.sin(a1) * rOut;
    const x1i = cx + Math.cos(a1) * rIn, y1i = cy + Math.sin(a1) * rIn;
    pathEl.setAttribute(
      "d",
      `M ${x0i.toFixed(1)} ${y0i.toFixed(1)} L ${x0o.toFixed(1)} ${y0o.toFixed(1)} A ${rOut} ${rOut} 0 0 1 ${x1o.toFixed(1)} ${y1o.toFixed(1)} L ${x1i.toFixed(1)} ${y1i.toFixed(1)} A ${rIn} ${rIn} 0 0 0 ${x0i.toFixed(1)} ${y0i.toFixed(1)} Z`
    );
  }

  _syncCenterDisplay() {
    const idx = this.isOpen ? this.hoverIdx : this.radio.currentStationIdx;
    const st = this.radio.stations[idx] || this.radio.stations[10];
    if (this.badgeEls) {
      this.badgeEls.forEach((el, i) => el.classList.toggle("active", i === idx));
    }
    this._updateWedgePath(idx);

    const ne = document.getElementById("gtav-c-ne");
    const en = document.getElementById("gtav-c-en");
    const fr = document.getElementById("gtav-c-freq");
    const gn = document.getElementById("gtav-c-genre");
    const stTxt = document.getElementById("gtav-c-status");
    const eqEl = document.getElementById("gtav-c-eq");
    const volFill = document.getElementById("gtav-c-vol");
    const volTxt = document.getElementById("gtav-c-vol-txt");
    const hintEl = document.getElementById("gtav-wheel-hint");

    if (ne) ne.textContent = st.nameNe;
    if (en) en.textContent = st.name;
    if (fr) fr.textContent = st.freq;
    if (gn) gn.textContent = st.isOff ? st.genre : (st.matchedApiName ? `${st.genre} (${st.matchedApiName})` : st.genre);
    if (volFill) volFill.style.width = `${Math.round(this.radio.radioVolume * 100)}%`;
    if (volTxt) volTxt.textContent = `Radio Vol ${Math.round(this.radio.radioVolume * 100)}%`;
    if (hintEl) {
      hintEl.textContent = this.inputMode === "gamepad"
        ? "Right Stick to Pick • Release ◀ D-Pad to Tune • LB/RB Vol"
        : "Move Mouse or A/D to Pick • Release Q to Tune • Wheel / -/+ Vol";
    }

    const isSelectedPlaying = !st.isOff && (!this.isOpen || idx === this.radio.currentStationIdx);
    const statLabel = st.isOff ? "OFF" : (isSelectedPlaying ? (this.radio.status === "ON_AIR" ? "● LIVE • ON AIR" : "TUNING...") : "READY TO TUNE");
    if (stTxt) {
      stTxt.textContent = statLabel;
      stTxt.style.color = st.isOff ? "#94a3b8" : (this.radio.status === "TUNING" ? "#ffd166" : "#4ef0b8");
    }
    if (eqEl) eqEl.style.display = st.isOff ? "none" : "inline-flex";
  }

  _onRadioStateChange(snap) {
    this._syncCenterDisplay();
    if (this.drawerOpen) this._populateDrawer();
    const bannerStat = document.getElementById("gtav-b-stat");
    if (bannerStat) {
      bannerStat.textContent = snap.station.isOff ? "OFF" : (snap.status === "ON_AIR" ? "● ON AIR" : "◌ TUNING...");
      bannerStat.style.color = snap.station.isOff ? "#94a3b8" : (snap.status === "TUNING" ? "#ffd166" : "#4ef0b8");
    }
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.hoverIdx = this.radio.currentStationIdx;
    this.radio.sfxEngine?.playRadioWheelWhoosh?.(true);
    document.getElementById("gtav-radio-overlay")?.classList.add("open");
    document.getElementById("gtav-slowmo-backdrop")?.classList.add("open");
    this._syncCenterDisplay();
  }

  close(applyTune = true) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.radio.sfxEngine?.playRadioWheelWhoosh?.(false);
    document.getElementById("gtav-radio-overlay")?.classList.remove("open");
    document.getElementById("gtav-slowmo-backdrop")?.classList.remove("open");
    if (applyTune && this.hoverIdx !== this.radio.currentStationIdx) {
      this.radio.selectStation(this.hoverIdx, true);
      this.showQuickBanner();
    } else if (applyTune) {
      this.showQuickBanner();
    }
  }

  selectByAngleDeg(angleDeg) {
    let bestIdx = this.hoverIdx;
    let bestDiff = 999;
    this.radio.stations.forEach((st, idx) => {
      let d = Math.abs((((angleDeg - st.angleDeg) % 360) + 540) % 360 - 180);
      if (d < bestDiff) {
        bestDiff = d;
        bestIdx = idx;
      }
    });
    if (bestIdx !== this.hoverIdx) {
      this.hoverIdx = bestIdx;
      this._syncCenterDisplay();
    }
  }

  selectByPointerXY(clientX, clientY) {
    if (!this.isOpen || typeof window === "undefined") return;
    const dx = clientX - window.innerWidth * 0.5;
    const dy = clientY - window.innerHeight * 0.5;
    if (Math.hypot(dx, dy) < 28) return;
    this.selectByAngleDeg((Math.atan2(dy, dx) * 180) / Math.PI);
  }

  stepHover(dir = 1) {
    this.hoverIdx = (this.hoverIdx + dir + this.radio.stations.length) % this.radio.stations.length;
    this._syncCenterDisplay();
  }

  showQuickBanner() {
    const snap = this.radio.getStateSnapshot();
    const st = snap.station;
    const ban = document.getElementById("gtav-radio-banner");
    if (!ban) return;
    document.getElementById("gtav-b-en").textContent = st.name;
    document.getElementById("gtav-b-freq").textContent = st.freq;
    document.getElementById("gtav-b-ne").textContent = `${st.nameNe} • ${st.genre}`;
    document.getElementById("gtav-b-badge").style.borderColor = st.color || "#4da6ff";
    document.getElementById("gtav-b-badge").textContent = st.isOff ? "OFF" : st.freq.replace(" MHz", "");
    document.getElementById("gtav-b-stat").textContent = st.isOff ? "OFF" : (snap.status === "ON_AIR" ? "● ON AIR" : "◌ TUNING...");

    ban.classList.add("show");
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => {
      ban.classList.remove("show");
    }, 2800);
  }

  toggleDrawer(force) {
    this.drawerOpen = typeof force === "boolean" ? force : !this.drawerOpen;
    const el = document.getElementById("gtav-radio-drawer");
    if (el) el.classList.toggle("open", this.drawerOpen);
    if (this.drawerOpen) {
      if (!this.radio.discoveryReady) this.radio.discoverLiveStreams().then(() => this._populateDrawer());
      else this._populateDrawer();
    }
  }

  _populateDrawer() {
    const list = document.getElementById("gtav-drawer-list");
    if (!list) return;
    const rows = this.radio.discoveredStations.slice(0, 36);
    if (!rows.length) {
      list.innerHTML = `<div style="color:#94a3b8;padding:8px;">Discovering live Nepal FM streams via Radio Browser...</div>`;
      return;
    }
    list.innerHTML = "";
    for (const r of rows) {
      const b = document.createElement("button");
      b.style.cssText = "text-align:left;display:flex;justify-content:space-between;align-items:center;padding:5px 8px;width:100%;";
      b.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:210px;">${r.name}</span><span style="color:#4ef0b8;font-size:10px;">${r.codec}</span>`;
      b.onclick = (e) => {
        e.currentTarget.blur();
        this.radio.setCustomStream(r.url, r.name);
        this.showQuickBanner();
      };
      list.appendChild(b);
    }
  }

  showControllerToast(msg) {
    const el = document.getElementById("gtav-controller-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  setInputMode(mode) {
    if (this.inputMode !== mode) {
      this.inputMode = mode;
      this._syncCenterDisplay();
    }
  }

  stepTimeScale(realDt) {
    const target = this.isOpen ? 0.22 : 1.0;
    const speed = this.isOpen ? 16.0 : 20.0;
    this.timeScale += (target - this.timeScale) * Math.min(1, realDt * speed);
    if (Math.abs(this.timeScale - target) < 0.005) this.timeScale = target;
    return this.timeScale;
  }
}
