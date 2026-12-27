import { NepaliThemeSynth } from "./NepaliThemeSynth.js";

/**
 * Pillar 4B: Unified Nepali Music Controller bridging Procedural Nepali Theme / Lok Dohori
 * channels seamlessly with NepaliRadioEngine so vehicle & pause music are 100% instant and never dead.
 */
export class NepaliMusicSystem {
  constructor(masterBus) {
    this.bus = masterBus;
    this.synth = new NepaliThemeSynth(masterBus);
    this.activeTrack = "none"; // "none" | "theme" | "lok" | "menu"
  }

  playMenuMusic() {
    this.activeTrack = "menu";
    this.synth.setGainFactor(0.45);
    this.synth.start("theme");
  }

  playInVehicleChannel(mode = "theme", exteriorMuffle = false) {
    this.activeTrack = mode;
    this.synth.setGainFactor(exteriorMuffle ? 0.16 : 0.95);
    this.synth.start(mode === "lok" ? "lok" : "theme");
  }

  stopLocalMusic() {
    this.activeTrack = "none";
    this.synth.stop();
  }

  setGainFactor(v) {
    this.synth.setGainFactor(v);
  }
}
