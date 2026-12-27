# Baseline Audit — GTA Kathmandu (V8.0 Phase 0 Forensic Report)

**Audit Date:** `2026-12-27T10:42:00+05:45`  
**Controlling Constitution:** `GTA_Kathmandu_Ultimate_Master_Prompt_V8.md` (**Phase 0 ONLY**)  
**Source-Control Checkpoint:** Branch `master` @ `33420a1` (`Fix vehicle grounding, road/bridge collision pipeline, suspension physics, and collision VFX`), `146` uncommitted working-tree files preserved without destructive changes.

---

## 1. Renderer & Physics Matrix (`VERIFIED`)

| Layer | Live Playable Build (`web_twin/`, `http://127.0.0.1:4173/`) | Production Target Architecture (`UEProject/`) |
| :--- | :--- | :--- |
| **Status on Host** | **VERIFIED RUNNING** (`task-3650` HTTP server + headless Chrome QA `task-4442`, `task-4476`) | **BLOCKED** — `UnrealEditor` 5.8, `blender`, `uvx`, and UE/Blender MCPs not installed on host |
| **Rendering Engine** | `Three.js ^0.188.0` WebGL2 (`EffectComposer`, `HalfFloatType` MSAA `samples=4`, `CSM`, `N8AOPass`/SSAO, `UnrealBloomPass`, `OutputPass` ACESFilmic, `GTAVColorGradeShader`) | `Unreal Engine 5.8` (Nanite, Lumen, World Partition `23×18`, `CesiumForUnreal`, `PCG` — configured in `.uproject`, uncompiled) |
| **Physics Authority** | Custom fixed-timestep `1/120 s` (`FIXED_DT = 1/120` in `web_twin/modules/physics.js`) + `RenderedGroundCollider` + `BuildingColliderGrid` + `AirportPhysicsBuilder` + `AircraftFlightModel` (**Rapier3D is NOT installed**) | `ChaosVehiclesPlugin`, `ZoneGraph`, `MassTraffic`, `MassCrowd` (`UEProject/Source/*`, uncompiled) |
| **Audio Authority** | Web Audio procedural engine (`modules/audio.js`, `KathmanduAmbientAudio.js`) + Radio Browser FM proxy (`NepaliRadioEngine.js`) | UE5 `Metasound` plugin enabled in `.uproject` (uncompiled) |

**Single Authoritative Runtime Decision (`V8.0 §2.2`):** Do not mix runtimes or create competing physics loops. `web_twin/` is the live playable testbed on this Linux host, while `UEProject/` and `AssetLibrary/Raw/` hold immutable UE 5.8 preparation assets.

---

## 2. Existing Feature & Verification Inventory (`web_twin/` + Offline GIS)

| Subsystem | Observed Capabilities | Latest Verified Test Evidence | Evidence Label |
| :--- | :--- | :--- | :--- |
| **Geospatial & DEM Data** | `EPSG:32645` origin `(27.69034, 85.33590, 1308.0 m)`; Copernicus GLO-30 DEM (`ktm_phase1_dem_utm45n.tif`, `1 m/px` resampled from `30 m` native); OSM vectors (`5,845` roads, `98` bridges, `64` waterways, `521` parks/aeroway, `68,674` buildings) | `gis_data/milestone1_validation_report.json` (`0.0 m` roundtrip math error; up to `-17.53 m` DEM delta vs spot elevs) | `CORROBORATED` / `APPROXIMATE` |
| **Player Vehicles & Controls** | RHD default `Toyota Fortuner 2.8L 4x4`, `Mahindra Scorpio Classic`, `Scorpio-N`, buses, tempo, bikes/scooters, `Balen Shah` on-foot walk (`E`), exponential coasting, chase/cockpit cameras, `Physics Debug (B)` | Verified live in Chrome (`task-4442`, `task-4476`): `maxPenMm: 0`, `maxRollDeg: 0.75` over curb climb; `0 km/h km/h` duplicate HUD unit label defect (`web_twin/main.js:1966`) | `VERIFIED` (physics) / `OBSERVED` (HUD bug) |
| **TIA Airport Complex (`VNKT`)** | Sloped Runway `02/20`, Parallel Taxiway P, aprons, Golden Gate -> departure/arrival plazas -> covered lower parking (`y=17.057 m` below `21.2 m` ceiling), hollow East Hangars (`w=181.6`), auto/snap boom gates, breakable chainlink fence, `JetBlastSystem`, playable `ktm_a320` & `ktm_atr72` | `scripts/tests/verify_tia_airport_physics_qa.mjs` (`task-4442`): all 5 test blocks + 3 screenshots (`maxPenMm: 0`, `maxGearPenMm: 0`, `wasAirborne: true`, `landedOnGround: true`, `snappedBoomCount: 1`, `breachedFences: 1` -> `3-star` alert, `calls: 381`, `0` console/network errors) | `VERIFIED` (web prototype geometry — runway slope `CONFLICT-01` unresolved in AIP) |
| **Roads, Footpaths & Dividers** | `RoadGraphElevation`, separated LHT lanes, KMC bricks (`brick_pavement_02` + `KMCFootpathTextures.js`), blue/yellow curbs, concrete flyover, 3 skybridges, Tinkune park plaza, planted central dividers | `scripts/tests/verify_kmc_footpath_and_road_qa.mjs` (`task-4476`): `400/400` trench samples clean (`openTrenchCount: 0`, `maxDropM: 0`), curb climb `0 mm` penetration | `VERIFIED` (trench fix) / `OBSERVED` (seam defects below) |
| **AI Traffic, Police, Crowd, Radio & Phone UI** | LHT two-wheeler/car/bus AI (`KathmanduTrafficManager`), procedural pedestrian crowds + traffic signals (`NepaliCrowdManager`, `TrafficSignalController`), 1–5 star Nepal Police chase (`wanted: 3`, `activeUnits: 4`), GTA-style FM Radio Wheel + Phone UI | `task-4476`: `wanted: 3`, `activeUnits: 4`, `0` errors; `calls: 639` / `8.28M tris` at Koteshwor, `calls: 417`–`561` at Baneshwor | `VERIFIED` (loop stability) / `OBSERVED` (high draw calls & blocky crowds) |

---

## 3. Forensic Defect Ledger (Visual, Physics, Heritage, Legal & Config)

### A. Visual & Art Direction Defects (`OBSERVED` in `01/02/03` QA Captures)
1. **Fallback Box Buildings & Flat Windows (`HIGH`):** In `02_kmc_footpath_closeup_lainchaur_style.png` and `03_police_3star_chase_fixed.png`, plots outside the hero batch render as flat `BoxGeometry` tiles with painted white rectangles or parallax windows and flat colored shutter bands — looking blocky and repetitive.
2. **Intersection Corner / Curb Fillet Overlapping (`MEDIUM`):** Visible in `03_police_3star_chase_fixed.png` (foreground corner) where an asphalt ribbon slice cuts diagonally across KMC interlocking brick sidewalks without a flush curb lip.
3. **Low-Poly Crowd Pedestrians (`HIGH`):** Pedestrians visible in `03_police_3star_chase_fixed.png` remain crude cylinder/box/sphere primitives without anatomical garments or external mocap animations.
4. **Foliage Card Harshness (`MEDIUM`):** Roadside trees in `01_koteshwor_trench_eliminated_3p.png` show bright white specular/alpha cutouts on leaf clusters under sky light.
5. **Unintegrated Batch 1 Assets (`HIGH`):** `AssetLibrary/` (`71` files, `111 MB`) holds downloaded/staged `CC0` Poly Haven skies (`4` `.hdr`), `5` PBR sets, `2` props (`boulder_01.glb`, `wooden_crate_01.glb`), and `CC0` OpenGameArt audio (`ktm_rain_loop.ogg`, `temple_bell_chime.wav`), **none of which are wired into live `web_twin/` lighting/materials yet** (`THREE.Sky` gradient only, 0 audio files loaded).
6. **Draw Call Spike Under Dense Koteshwor Traffic (`MEDIUM`):** Koteshwor scene measured **`639` draw calls** and **`8,287,131` triangles** (`Kathmandu_LHT_Traffic: 649 visMeshes`, `Nepal_Police_Pursuit: 234 visMeshes`) in `task-4476`, above the `< 520` target ceiling.
7. **Minor HUD Typo (`LOW`):** Speedometer displays `0 km/h km/h` (`web_twin/main.js:1966` assigns `.nextSibling` instead of `.nextElementSibling`).

### B. Heritage & Landmark Gaps (`OBSERVED`)
1. **Pashupatinath Completeness (`CRITICAL` for Phase 8):** Currently only `pashupatinath_pagoda.glb` + simple river strips exist at `(1230.55, -2239.71)`. Missing individually modeled verified entrances (Western/South Gate/Pradakshina Path), measured staircases, Nandi & courtyard shrines (`Vasuki`, `Pandra Shivalaya`, `Guhyeshwari`, etc.), distinct stone ghats (including Arya Ghat), footbridges, and eastern Mrigasthali terraces/forest paths.
2. **Park / Landmark Completeness (`MEDIUM`):** `Rani Pokhari` (`12×8×12` white box) and `Ghantaghar` (`6×15×6` plain box) remain primitive `BoxGeometry` placeholders in `web_twin/modules/world.js`.

### C. Geospatial, Legal & Configuration Conflicts (`CONFLICTED` / `BLOCKED`)
1. **Google Maps / Street View Policy Supersession (`CRITICAL` — `CONFLICTED`):** `AGENTS.md §5`, `.agents/rules/geospatial-legal.md`, `reference_boards/manifest.json`, `scripts/hooks/guard_tos_and_safety.py`, and `.agents/skills/ktm-reference-recon-auditor/` still permit `/browser` visual Street View recon; **V8.0 §3.2** explicitly prohibits deriving game assets, palettes, models, or geometry from Google Maps, Google Earth, or Street View content.
2. **TIA Runway Slope Conflict (`CONFLICT-01` — `BLOCKED`):** `(1,339.5 - 1,316.9) / 3,350 = 0.675%` vs claimed `1.2%` grade (`40.2 m` rise), vs Copernicus GLO-30 `0.827%`. Authoritative Nepal AIP VNKT AD 2.12 data not yet retrieved.
3. **DEM Uncertainty (`CONFLICT-10` — `APPROXIMATE`):** `1 m/px` landscape heightmap is bilinearly resampled from `30 m` Copernicus GLO-30 DSM (`-17.53 m` to `+5.66 m` discrepancy against landmark spot heights).
4. **Asset Provenance Debt (`UNVERIFIED`):** User-supplied `materials/` GLBs (`toyota_fortuner`, `mahindra_scorpio_real`, `scorpio_n`, `balen_shah`, `dharahara`, `tia_a319`, `tia_widebody`, `skoda_combi`, etc.) and `.7z` footstep archive still lack per-listing upstream author/license URL verification (`OWNER_APPROVAL_REQUIRED` for Mixamo/Fab).
5. **Antigravity Bundle & Config Sync (`MEDIUM`):** `mcp_config.json` sits at repo root rather than `.agents/mcp_config.json`; `V8.0` companion zip provides `9` additional game-specific skills, `validate_skills.py`, and the 2 official `Reference_Images/` not yet merged into workspace.

---

## 4. Baseline Screenshot Evidence Index (Phase 0 Inspected at High Res)
- [01_koteshwor_trench_eliminated_3p.png](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/KMC_Footpath_QA/01_koteshwor_trench_eliminated_3p.png) — Koteshwor highway (`openTrenchCount: 0`, fallback left building blocks, foliage card cutout specular, `0 km/h km/h`).
- [02_kmc_footpath_closeup_lainchaur_style.png](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/KMC_Footpath_QA/02_kmc_footpath_closeup_lainchaur_style.png) — Close-up KMC footpath brick tiling vs flat parallax/shutter box facades.
- [03_police_3star_chase_fixed.png](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/KMC_Footpath_QA/03_police_3star_chase_fixed.png) — New Baneshwor 3-star chase (`wanted: 3`, `activeUnits: 4`, foreground asphalt corner overlap, boxy ochre/green right buildings, cylinder-limb pedestrians).
- [01_tia_canopy_and_landside_loop_debug.png](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/TIA_Airport_Physics_QA/01_tia_canopy_and_landside_loop_debug.png), [02_tia_a320_sloped_runway_oleo_debug.png](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/TIA_Airport_Physics_QA/02_tia_a320_sloped_runway_oleo_debug.png), [03_tia_hollow_hangar_and_airfield.png](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/TIA_Airport_Physics_QA/03_tia_hollow_hangar_and_airfield.png) — Verified `maxPenMm: 0` landside/airside physics (`task-4442`, `calls: 381`).
