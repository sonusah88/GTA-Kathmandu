# GTA Kathmandu — Internet Asset & Engine Audit (V7.0 Stage 0)

**Audit Date:** `2026-12-27`  
**Workspace:** `/mnt/F22E7F652E7F21B1/gta2`  
**Scope:** Non-destructive audit of active rendering engines, hardware targets, installed Antigravity skills, existing assets, licensing state, and network/download constraints.

---

## 1. Active Rendering & Simulation Engines
Do not confuse the interactive browser digital twin with the target Unreal Engine workspace — both exist side-by-side in this repository:

1. **Live Playable Browser Twin (`web_twin/` — Active Runtime at `http://127.0.0.1:4173`):**
   - **Renderer:** `Three.js ^0.188.0` (WebGL2, `EffectComposer` with `HalfFloatType` MSAA `samples=4`, `CSM` directional shadow cascade, `N8AOPass`, `UnrealBloomPass`, `OutputPass` `ACESFilmic` / `AgX`, and custom `GTAVColorGradeShader`).
   - **Physics & World Systems:** Custom fixed-timestep (`1/120 s`) `VehiclePhysicsController` + `RenderedGroundCollider` (16 m spatial triangle hash grid over exact rendered world-space vertices), `AirportPhysicsBuilder` + `AirportSurfaceMaterials` + `JetBlastSystem` + `AircraftFlightModel`, `RoadTerrainGrader`, `UrbanTerrainFlattener`, `KathmanduBuildingFactory`, `KathmanduTrafficManager`, `NepaliCrowdManager`, `NepalPoliceSystem`, `KathmanduJobsManager`.
   - **Audio:** Procedural Web Audio synthesizers (`modules/audio.js`, `KathmanduAmbientAudio.js`) plus live online Nepali FM radio proxy (`NepaliRadioEngine.js` via `web_twin/server.py`).
2. **Unreal Engine Production Target (`UEProject/GTAKathmandu.uproject`):**
   - **Engine Association:** `5.8` (14 C++20/Blueprint modules: `GeospatialSystems`, `WorldGeneration`, `EnvironmentAssets`, `LandmarkAssets`, `RoadSystems`, `VehicleSystems`, `TrafficAI`, `PedestrianAI`, `Gameplay`, `AudioSystems`, `WeatherSystems`, `UI`, `Optimization`, `AutomatedTesting`).
   - **Enabled Plugins:** `CesiumForUnreal`, `PCG`, `ZoneGraph`, `MassTraffic`, `MassCrowd`, `ChaosVehiclesPlugin`, `Metasound`, `PythonScriptPlugin`, `EditorScriptingUtilities`, `ModelContextProtocol`.
   - **Host Availability:** Unreal Engine 5.8 and Blender binaries are **not currently installed on host `PATH`**, so assets acquired cleanly into `AssetLibrary/Raw/` and `AssetLibrary/Staging/` must be format-compatible with both `web_twin/` (`.glb` / WebP / JPG / WAV / HDR-EXR) and `UEProject/` (high-res source PBR/HDRI/FBX/OBJ/WAV preserved immutably in `AssetLibrary/Raw/`).

---

## 2. Host Hardware & Storage Envelope
Measured directly on host (`2026-12-27`):
- **CPU:** `AMD Ryzen 7 7435HS` (`8` physical cores / `16` threads, `x86_64`)
- **System RAM:** `22 GiB` total (`4.5 GiB` available under current load; `8.0 GiB` swap)
- **GPU:** `NVIDIA GeForce RTX 4050 Laptop GPU` (`6,141 MiB` total VRAM, **`3,050 MiB` free VRAM**, driver `620.73.04`)
- **Disk Space:** `/mnt/F22E7F652E7F21B1/gta2` — **`66 GiB` available** (`301 GiB` NVMe, `79%` used)
- **Hardware Implications:** With a `6 GB` VRAM RTX 4050 Laptop GPU and active WebGL2 + future UE5.8 Lumen targets:
  - Keep runtime WebGL textures capped at `1K–2K` (with `2K–4K` source maps / `4K–8K` `.hdr`/`.exr` lighting HDRIs stored in `AssetLibrary/Raw/` and optimized down appropriately for WebGL vs UE5!). Avoid bloated `16K` runtime textures unless justified on hero sky domes.

---

## 3. Existing Installed Assets Inventory
Verified directly on disk (`Documentation/LICENSE_REGISTER.md`, `web_twin/assets/`, `web_twin/public/models/vehicles/`):

| Category | Current Assets on Disk | Source & License Status | Technical Notes |
| :--- | :--- | :--- | :--- |
| **Sky / Atmosphere / HDRI** | Procedural `THREE.Sky` shader (`main.js` + `envSky` PMREM bake) | Original / Three.js MIT | **Zero external HDR/EXR skydomes on disk.** Reflections rely solely on synthetic gradient sky. |
| **PBR Surface Materials** | `asphalt_02`, `brick_pavement_02`, `brick_4`, `damaged_plaster` (`web_twin/assets/pbr/*/1k.jpg`) + Canvas procedural maps (`KMCFootpathTextures.js`, `textures.js`) | Poly Haven (`CC0 1.0`) + Studio Canvas procedural | Only 4 `1K` CC0 PBR packs installed (`~9.9 MB` total). Close-range corrugated shutters, weathered concrete walls, river rock/mud, timber carving, and metal roofing remain procedural or missing. |
| **3D Props & Vegetation** | `concrete_road_barrier`, `metal_trash_can`, `plastic_crate_01`, `painted_wooden_bench`, `island_tree_01` (`web_twin/assets/cc0_models/`); `ktm_{barrier,market_crate,roadside_stall,trash_bin,maple_tree,canopy_tree,pine_tree,pine_tree_b,forest_shrub}.glb`; `tia_chainlink_fence.glb` | Poly Haven (`CC0 1.0`) + Studio IP + User `materials/` (requires upstream Sketchfab verification before commercial release) | Core street furniture present, though missing bazaar shop props, temple stone/bell props, utility/cable assemblies, and rocks/ground cover. |
| **Hero Landmarks & Aircraft** | `dharahara.glb`, `bijulibazar_arch.glb`, `pashupatinath_pagoda.glb`, `postfire_ruins.glb`, `tia_a319.glb`, `tia_widebody.glb` | User `materials/` + Studio procedural (`TIAAirportComplex.js`, `KathmanduBridgeBuilder.js`, `KathmanduBuildingFactory.js`) | Architectural geometry is procedurally strong; textures can be dramatically enriched with real scanned brick, stucco, metal, and wood PBR sets. |
| **Vehicles** | 9 Poly Pizza GLBs (`assets_raw/vehicles/*` -> `web_twin/public/models/vehicles/*_{lod0,lod1}.glb`), 8 `materials/` GLBs (`toyota_fortuner.glb`, `mahindra_scorpio_real.glb`, `scorpio_n.glb`, `skoda_combi.glb`, `white_taxi.glb`, `nagoya_bus.glb`, `scania_touring_bus.glb`, `commuter_bike.glb`, `scooter.glb`, `cycle_bike.glb`), 3 Kathmandu transit GLBs (`safa_tempo.glb`, `nepal_yatayat_bus.glb`, `sajha_ev_bus.glb`) | `CC0 1.0` (Quaternius) + `CC-BY 4.0` (Poly Pizza authors) + Studio IP + User `materials/` | Vehicle roster is rich; `mahindra_scorpio_real.glb` & `toyota_fortuner.glb` lack full animated steering/cockpit detail upgrades for 1P interior feel, and all `materials/` assets still carry `Verify upstream license` flag. |
| **Characters & Animations** | `balen_shah.glb` + procedural pedestrians (`NepaliCrowdManager.js`) | User `materials/` + Studio procedural | Crowd pedestrians are low-poly procedural articulated rigs with zero external mocap walk/idle/boarding cycles. |
| **Audio & Sound Effects** | **0 WAV/OGG/MP3 files on disk** | Procedural Web Audio oscillators/noise (`modules/audio.js`, `KathmanduAmbientAudio.js`) + Radio Browser live FM streams | **Critical gap:** zero real recorded ambient street/temple/monsoon/bird/diesel/jet audio files. |
| **Fonts** | `NotoSansDevanagari-Regular.ttf`, `NotoSansDevanagari-Bold.ttf` (`web_twin/assets/fonts/`) | `SIL OFL 1.1` | Clean Unicode Devanagari shaping verified. |

---

## 4. Antigravity Skills & Tooling Verification
- Extracted & merged all **13 new V7.0 asset-pipeline skills** from `GTA_Kathmandu_Antigravity_Asset_Skills_Bundle.zip` into `.agents/skills/` (verified zero name conflicts with the 11 pre-existing Kathmandu skills -> **24 total project skills**).
- Installed `schemas/asset_manifest.schema.json`, `templates/asset_manifest.json`, `tools/validate_asset_manifest.py`, and `tools/hash_asset_files.py`.
- Verified manifest validator execution:
  `.venv/bin/python tools/validate_asset_manifest.py templates/asset_manifest.json` -> **`PASS: 0 asset record(s), 0 warning(s)`**.
- Initialized clean directory separation: `AssetLibrary/Research/`, `AssetLibrary/Raw/{Skies,Models,Textures,Vegetation,Vehicles,Characters,Animations,Audio,Fonts}`, `AssetLibrary/Staging/`, `AssetLibrary/Quarantine/`, `AssetLibrary/Manifests/`, `AssetLibrary/Previews/`.
- **Network Access Note:** Standard terminal sandbox blocks outbound network; approved official publisher downloads (`api.polyhaven.com`, `ambientcg.com`) execute via `BypassSandbox: true` ONLY for verified `CLEARED` / `CLEARED_WITH_ATTRIBUTION` URLs.
