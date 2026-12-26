# Overhaul QA Report — GTA Kathmandu

**Report Date:** `2026-12-26`  
**Git Baseline:** Pre-overhaul checkpoint `11c680b` -> Overhaul deliverables in `web_twin/` & `Documentation/`

---

## 1. Automated & Server Checks Executed
| Check | Scope | Result | Notes |
| :--- | :--- | :--- | :--- |
| Gameplay Recovery Root-Cause Fix | `main.js`, `world.js`, `scorpio.js`, `physics.js` | **FIXED** | Fixed `(0,0,0)` front-camera bug via `snapCameraBehindPlayer()`, removed `transmission: 0.45` double-scene render pass, cached static `minimapBg` once (eliminating ~1.14M Canvas2D calls/sec), added `Perf: Recovery` mode (`1024` shadow, `bldgInst.castShadow=false`, hidden distant rooftop tanks, `pixelRatio <= 1.25`), and moved spawn onto Koteshwor Ring Road (`1325.0, 1318.0` facing North). |
| ESM Syntax Validation (`node --check`) | `main.js`, `world.js`, `baneshwor_showcase.js`, `scorpio.js`, `physics.js`, `audio.js`, `textures.js` | **PASS (7/7)** | Zero syntax errors |
| Real-Dataset Scene & Physics Harness (Node `120 Hz`) | Real `ktm_world.json` + `68,674` `ktm_buildings.json`, `baneshwor_showcase.js` (`64` detailed buildings, `16` pedestrians), `scorpio.js` (`4` vehicle specs), `physics.js` (Koteshwor `(1325, 1318)` & Showcase `(-24, -3.2)` `21.9 km/h` in `2 s`, zero collision overlap, `2155` scene meshes, all valid `THREE.Texture` instances) | **PASS** | Verified in headless Node harness after final edits |
| Previous User Browser Runtime Session (`task-618` at `21:47:54`) | Pre-showcase WebGL baseline on Chromium | **PASS (`86 FPS`)** | `frame_60` reported `fps: 86, calls: 420, tris: 1189841` before current showcase edits; new showcase edits require user browser refresh on `http://127.0.0.1:4173/` |
| Live Local HTTP Server (`task-618`) | `http://127.0.0.1:4173/` serving `web_twin/` (`Cache-Control: no-store` + `/_diag`) | **RUNNING** | Replaced stale `304`-caching server |
| Geospatial & Hook Validators | `test_hooks.py` (`6/6` tests) | **PASS** | All checks clean |

## 2. Visual Capture, Test F (5-Min Profiling) & UE 5.8 Gates (`NOT RUN` — Real Blockers)
- **Automated Live-Browser Screenshot Verification:** **`NOT RUN`** (`chrome_devtools` MCP is unavailable, `OI-003`; headless Firefox fails framebuffer creation in this Linux session). Live user inspection in Chromium at `http://127.0.0.1:4173/` (and `Showcase: Baneshwor` button) is needed to visually confirm the newly wired New Baneshwor showcase build.
- **UE 5.8 `1920×1080` `HighResShot` Gallery & `stat unit` / `stat gpu` Telemetry:** **`NOT RUN`** (`UnrealEditor` and Blender are not installed on host, `OI-001`, `OI-002`). Saved offline visual artifacts on disk remain [milestone1_gis_overlay.png](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/milestone1_gis_overlay.png), [nepal_schedule1_albedo_4k.png](file:///mnt/F22E7F652E7F21B1/gta2/UEProject/Content/Street_Props/Flag_Nepal/nepal_schedule1_albedo_4k.png), and [nepal_plates_hybrid_2026_atlas.png](file:///mnt/F22E7F652E7F21B1/gta2/UEProject/Content/Vehicles/Plates/nepal_plates_hybrid_2026_atlas.png).

## 3. Known Limitations & Remaining Work
- **Three.js vs UE5 Fidelity Gap:** Procedural `512×512` building/road atlases and box-footprint OSM extrusion greatly improve visual density over flat blocks, but still cannot match native UE 5.8 Nanite meshes, hardware/software Lumen GI, or ChaosVehicles wheel raycasts until UE 5.8 is installed.
- **Traffic AI:** WebGL AI traffic (`44` vehicles) follows arterial spline tangents kinematically rather than full collision-aware `MassTraffic` intersection signaling (`SIM-001` remains `BLOCKED` on UE 5.8).
- **Conflict Resolution:** TIA Runway `02/20` `0.675%` vs `1.2%` slope (`OI-004`) and Antigravity config corrections (`OI-005`, `OI-006`) remain tracked in [OPEN_ISSUES.md](file:///mnt/F22E7F652E7F21B1/gta2/OPEN_ISSUES.md).
