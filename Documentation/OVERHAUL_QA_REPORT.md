# Overhaul QA Report — GTA Kathmandu

**Report Date:** `2026-12-26`  
**Git Baseline:** Pre-overhaul checkpoint `11c680b` -> Overhaul deliverables in `web_twin/` & `Documentation/`

---

## 1. Automated & Server Checks Executed
| Check | Scope | Result | Notes |
| :--- | :--- | :--- | :--- |
| Gameplay Recovery Root-Cause Fix | `main.js`, `world.js`, `scorpio.js`, `physics.js` | **FIXED** | Fixed `(0,0,0)` front-camera bug via `snapCameraBehindPlayer()`, removed `transmission: 0.45` double-scene render pass, cached static `minimapBg` once (eliminating ~1.14M Canvas2D calls/sec), added `Perf: Recovery` mode (`1024` shadow, `bldgInst.castShadow=false`, hidden distant rooftop tanks, `pixelRatio <= 1.25`), and moved spawn onto Koteshwor Ring Road (`1325.0, 1318.0` facing North). |
| ESM Syntax Validation (`node --check`) | `main.js`, `world.js`, `scorpio.js`, `physics.js`, `audio.js`, `textures.js` | **PASS (6/6)** | Zero syntax errors |
| Recovery Tests A–E (Node `120 Hz` Harness) | Spawn, Chase Cam (`-8.4 m`), `W` (`47.2 km/h` in 5s, `+35.6 m` N), `S` reverse (`-3.16 m/s`), `A`/`D` steer (`+0.102`/`-2.262 rad`), Minimap UV | **PASS** | Verified against real `368×288` DEM & `68,674` OSM buildings |
| Live Local HTTP Server (`task-464`) | `http://127.0.0.1:4173/` serving `web_twin/` | **PASS (`200 OK`)** | Serving all updated modules & data |
| Geospatial & Governance Validators | `utm_to_ue5.py --verify`, `test_hooks.py`, `audit_license_register.py` | **PASS** | All checks clean |

## 2. Visual Capture, Test F (5-Min Profiling) & UE 5.8 Gates (`NOT RUN` — Real Blockers)
- **Test F (5-Min Browser GPU/VRAM/FPS Profiling) & Step 7 Screenshots:** **`NOT RUN`** from automated session (`chrome_devtools` MCP is unavailable, `OI-003`). Live user verification at `http://127.0.0.1:4173/` is required.
- **UE 5.8 `1920×1080` `HighResShot` Gallery & `stat unit` / `stat gpu` Telemetry:** **`NOT RUN`** (`UnrealEditor` and Blender are not installed on host, `OI-001`, `OI-002`). Saved offline visual artifacts on disk remain [milestone1_gis_overlay.png](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/milestone1_gis_overlay.png), [nepal_schedule1_albedo_4k.png](file:///mnt/F22E7F652E7F21B1/gta2/UEProject/Content/Street_Props/Flag_Nepal/nepal_schedule1_albedo_4k.png), and [nepal_plates_hybrid_2026_atlas.png](file:///mnt/F22E7F652E7F21B1/gta2/UEProject/Content/Vehicles/Plates/nepal_plates_hybrid_2026_atlas.png).

## 3. Known Limitations & Remaining Work
- **Three.js vs UE5 Fidelity Gap:** Procedural `512×512` building/road atlases and box-footprint OSM extrusion greatly improve visual density over flat blocks, but still cannot match native UE 5.8 Nanite meshes, hardware/software Lumen GI, or ChaosVehicles wheel raycasts until UE 5.8 is installed.
- **Traffic AI:** WebGL AI traffic (`44` vehicles) follows arterial spline tangents kinematically rather than full collision-aware `MassTraffic` intersection signaling (`SIM-001` remains `BLOCKED` on UE 5.8).
- **Conflict Resolution:** TIA Runway `02/20` `0.675%` vs `1.2%` slope (`OI-004`) and Antigravity config corrections (`OI-005`, `OI-006`) remain tracked in [OPEN_ISSUES.md](file:///mnt/F22E7F652E7F21B1/gta2/OPEN_ISSUES.md).
