# Rendering Pipeline Report — GTA Kathmandu

## 1. Dual-Track Rendering Status
- **Canonical Production Target (Unreal Engine 5.8):** `UEProject/` (`DefaultEngine.ini`, `DefaultScalability.ini`, `Optimization` module) configures Nanite (`1,280–4,096 MB` pool), Software Lumen (Medium/High/Ultra), Virtual Shadow Maps, TSR, and 4 hardware tiers. **Live UE 5.8 Execution Status: `BLOCKED`** (`UnrealEditor` not installed on host).
- **Live Playable WebGL Twin (`web_twin/`, Three.js `0.188.0`):** Overhauled from untextured flat blocks to a physically lit WebGL pipeline:
  - **Atmospheric Sky (`Sky.js`):** Physical Rayleigh/Mie scattering synced across **8 Kathmandu `1,340 m` presets** (Clear Winter Morning, Clear Afternoon, Cloudy Afternoon, Valley Haze, Monsoon Rainstorm, Wet-Road Post-Rain, Golden-Hour Sunset, Nighttime Urban + TIA).
  - **Outer Kathmandu Valley & Himalayan Horizon Skirt:** `26 km × 26 km` Mahabharat valley ridge + northern snow-capped Langtang/Gaurishankar silhouettes (`buildSkyAndValleyRim()`), eliminating the black horizontal map-cutoff artifact.
  - **Shadows & Reflections:** `PCFSoftShadowMap` (`2048×2048` frustum tracking active player `±145 m`) + `PMREMGenerator` (`RoomEnvironment`) IBL reflections (`scene.environmentIntensity = 0.45` day / `0.18` night) + ACES Filmic tone mapping (`exposure 0.85–1.05`).
  - **PBR Materials (`web_twin/modules/textures.js`):** Procedural `512×512` asphalt albedo & roughness (dashed white centerlines, yellow edge lines, black-white painted curbstones, sidewalks, valley curb dust, repair patches), `512×512` Kathmandu RCC/shutter facade + glass roughness + varied nighttime window emissive atlas, and `256×256` terrain detail texture over `16 m` (`368×288`) Copernicus GLO-30 terrain.
