# Audio Implementation Report — GTA Kathmandu

## 1. Canonical UE 5.8 Target (`AudioSystems`)
- `UEProject/Source/AudioSystems/Public/KathmanduMetaSoundDirector.h` & `sound_and_weather_presets.json` define the MetaSounds zone graph architecture, post-April 14, 2017 "No Horn" baseline (`0.015`), and TIA Doppler formula (`BLOCKED` pending UE 5.8 launch).

## 2. Live Spatial Soundscape (`web_twin/modules/audio.js`)
- **Engineered with Web Audio API (`AudioContext` + `HRTF PannerNode`):**
  - **Dynamic Scorpio 2.2L Diesel Synth:** Sawtooth + triangle harmonic oscillators routed through a dynamic low-pass filter driven continuously by real `120 Hz` physics **RPM** (`820–4,200 RPM`), throttle load, and **Cockpit vs Chase camera attenuation** (`240–500 Hz` muffled interior vs `420–1,070 Hz` exterior).
  - **Surface & Weather Audio:** Speed-scaled tire-on-asphalt bandpass noise (brighter wet-road hiss on Monsoon/Wet-Road presets) + high-pass Monsoon rainstorm bed + impact thud on building collisions + selective dual-tone horn (`H`) + mute toggle (`M`).
  - **3D Spatial Zones (`PannerNode` synced to camera pose):**
    - **Pashupatinath Temple Gorge (`1230.55, 5.0, -2239.71`):** Distance-attenuated Bagmati river flow + periodic temple bell chimes (`refDistance = 45 m`, `maxDistance = 450 m`).
    - **TIA Runway `02/20` Jet Flyover:** Spatial `PannerNode` tracking the live AI aircraft along Runway `02/20` over Koteshwor/Tinkune/Sinamangal.
- **License Compliance:** 100% real-time procedural synthesis; zero copyrighted audio files.
- **Pending Live Browser Listening QA:** Automated headless audio verification `NOT RUN` (requires interactive browser session; `chrome_devtools` MCP unavailable).
