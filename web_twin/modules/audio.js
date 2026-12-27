import { AudioMasterBus } from "../src/audio/AudioMasterBus.js";
import { VehicleAudioSystem } from "../src/audio/VehicleAudioSystem.js";
import { CollisionAudioSystem } from "../src/audio/CollisionAudioSystem.js";
import { NepaliVoiceBarks } from "../src/audio/NepaliVoiceBarks.js";
import { NepaliMusicSystem } from "../src/audio/NepaliMusicSystem.js";
import { KathmanduAmbienceEngine } from "../src/audio/KathmanduAmbienceEngine.js";
import { GameUISfx } from "../src/audio/GameUISfx.js";

/**
 * Unified GTA Kathmandu Web Audio Coordinator.
 * Preserves compatibility across modules while routing every sound through
 * AudioMasterBus -> MasterGain -> DynamicsCompressor -> AnalyserNode -> destination.
 */
export class KathmanduAudioEngine {
  constructor() {
    this.masterBus = new AudioMasterBus();
    this.vehicle = new VehicleAudioSystem(this.masterBus);
    this.collision = new CollisionAudioSystem(this.masterBus);
    this.voices = new NepaliVoiceBarks(this.masterBus);
    this.music = new NepaliMusicSystem(this.masterBus);
    this.ambience = new KathmanduAmbienceEngine(this.masterBus, this.voices);
    this.uiSfx = new GameUISfx(this.masterBus);
    this.started = false;
  }

  get ctx() {
    return this.masterBus.ctx;
  }
  get master() {
    return this.masterBus.masterGain;
  }
  get noiseBuf() {
    return this.masterBus.noiseBuf;
  }
  get buses() {
    return this.masterBus.buses;
  }
  get muted() {
    return this.masterBus.muted;
  }
  set muted(v) {
    this.masterBus.toggleMute(Boolean(v));
  }

  attachUnlockListeners() {
    this.masterBus.attachUnlockListeners();
    this.masterBus.onUnlock(() => {
      this.started = true;
      this.vehicle.ensureInit();
      this.ambience.ensureInit();
      this.voices.preloadManifest();
    });
  }

  async unlock() {
    const ok = await this.masterBus.unlock();
    if (this.masterBus.ctx) {
      this.started = true;
      this.vehicle.ensureInit();
      this.ambience.ensureInit();
      this.voices.preloadManifest();
    }
    return ok;
  }

  toggleMute(force = null) {
    return this.masterBus.toggleMute(force);
  }

  setChannelVolume(channel, val) {
    return this.masterBus.setChannelVolume(channel, val);
  }

  getSettings() {
    return this.masterBus.getSettings();
  }

  setProfanityEnabled(enabled) {
    this.masterBus.setProfanityEnabled(enabled);
  }

  getAudioMetrics() {
    return {
      ...this.masterBus.getAudioMetrics(),
      lastBark: this.voices.getLastClip(),
      barkCount: this.voices.barkCount,
      localMusicTrack: this.music.activeTrack,
    };
  }

  startHorn(vehId = "toyota_fortuner") {
    this.vehicle.startHorn(vehId);
  }

  stopHorn() {
    this.vehicle.stopHorn();
  }

  playHorn(vehId = "toyota_fortuner") {
    this.vehicle.playHornPulse(vehId, 0.22);
  }

  playBeep(freq = 1180) {
    this.uiSfx.playBeep(freq);
  }

  playCashChime() {
    this.uiSfx.playCashChime();
  }

  playGpsPing() {
    this.uiSfx.playGpsPing();
  }

  playUiTap(high = false) {
    this.uiSfx.playUiTap(high);
  }

  playPhoneToggle(opening = true) {
    this.uiSfx.playPhoneToggle(opening);
  }

  playRadioWheelWhoosh(opening = true) {
    this.uiSfx.playRadioWheelWhoosh(opening);
  }

  playDoorAndIgnition(entering = true) {
    this.vehicle.playDoorAndIgnition(entering);
  }

  playImpact(strengthOrSpeed, kind = "building", pos = null, bodyKey = null) {
    // Support both normalized 0..1 strength (legacy callers) and raw m/s impact speed
    const speedMs = strengthOrSpeed <= 1.25 ? strengthOrSpeed * 22.0 : strengthOrSpeed;
    this.collision.playCollision(speedMs, kind, pos, bodyKey);
  }

  playWallScrape(lateralSpeedMs) {
    this.collision.triggerScrape(lateralSpeedMs);
  }

  triggerNepaliBark(cat = "crash", pos = null, force = false) {
    return this.voices.triggerBark(cat, pos, force);
  }

  _safeSet(param, val, now, tc = 0.05) {
    if (param && Number.isFinite(val) && Number.isFinite(now)) {
      param.setTargetAtTime(val, now, tc);
    }
  }

  update(camera, phys, throttle, isRaining, wetRoad, isCockpit, jetPos, specOrBikeStyle = null, trafficMgr = null, crowdMgr = null, wPreset = null, dt = 0.016) {
    if (!this.masterBus.ctx) return;
    this.masterBus.updateListener(camera);

    const spec = (specOrBikeStyle && typeof specOrBikeStyle === "object")
      ? specOrBikeStyle
      : { id: "toyota_fortuner", bikeStyle: specOrBikeStyle };

    this.vehicle.update(dt, phys, spec, throttle, wetRoad, isCockpit);
    this.ambience.update(
      dt,
      phys,
      trafficMgr,
      crowdMgr,
      wPreset || { rain: isRaining, night: false },
      jetPos,
      this.vehicle,
      this.collision
    );
  }
}
