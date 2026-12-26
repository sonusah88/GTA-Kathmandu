# Overhaul QA Report — GTA Kathmandu

**Report Date:** `2026-12-26`  
**Git Baseline:** Pre-overhaul checkpoint `11c680b` -> Overhaul deliverables in `web_twin/` & `Documentation/`

---

## 1. Automated & Server Checks Executed
| Check | Scope | Result | Notes |
| :--- | :--- | :--- | :--- |
| Gameplay Recovery Root-Cause Fix | `main.js`, `world.js`, `scorpio.js`, `physics.js` | **FIXED** | Fixed `(0,0,0)` front-camera bug via `snapCameraBehindPlayer()`, removed `transmission: 0.45` double-scene render pass, cached static `minimapBg` once (eliminating ~1.14M Canvas2D calls/sec), added `Perf: Recovery` mode (`1024` shadow, `bldgInst.castShadow=false`, hidden distant rooftop tanks, `pixelRatio <= 1.25`), and moved spawn onto Koteshwor Ring Road (`1325.0, 1318.0` facing North). |
| ESM Syntax Validation (`node --check`) | All `9` WebGL JS modules (`main.js`, `world.js`, `baneshwor_showcase.js`, `roads_and_curbs.js`, `pbr_shaders.js`, `scorpio.js`, `physics.js`, `audio.js`, `textures.js`) | **PASS (9/9)** | Zero syntax errors |
| AAA WebGL2 Graphics & 90-Frame Node Harness | `main.js` initialized with real `ktm_world.json` + `68,674` `ktm_buildings.json`, `CSM` 3-cascade shadows, `EffectComposer` (AO + Bloom + Grade + Output), `roads_and_curbs.js`, `baneshwor_showcase.js`, `scorpio.js`, `High` & `Ultra` presets, Weather presets (`0`, `4`, `6`, `7`), `Showcase: Baneshwor` jump (`-20.92, -3.2`, `15.7 km/h`) | **PASS** | Zero JS/shader-hook runtime errors across 90 frames (`439201c`) |
| Live Local HTTP Server (`task-618`) | `http://127.0.0.1:4173/` serving `web_twin/` (`Cache-Control: no-store` + `/_diag`) | **RUNNING (`200 OK`)** | Verified serving `index.html`, `main.js?v=8`, `pbr_shaders.js`, `roads_and_curbs.js` |
| Geospatial & Hook Validators | `test_hooks.py` (`6/6` tests) | **PASS** | All checks clean |

## 2. Visual Capture, Live GPU FPS & UE 5.8 Gates (`NOT RUN` — Real Blockers)
- **Automated `/browser` Chrome Screenshots & Live High/Ultra GPU FPS Telemetry:** **`NOT RUN`** — the `browser` subagent (`2d11c28f-35dc-4b96-b86b-f959e4a7af80`) reported `chrome_devtools` MCP is not connected (`OI-003`), and no local `google-chrome`/`chromium`/`playwright` CLI binary is available on this host. Refresh **`Ctrl+Shift+R`** on **`http://127.0.0.1:4173/`** to inspect the upgraded **High (GTA V Balanced)** preset visually (`window.__ktmTelemetry()` & `/_diag` log real browser FPS/calls/triangles cleanly to `task-618`).
- **UE 5.8 `1920×1080` `HighResShot` Gallery & `stat unit` / `stat gpu` Telemetry:** **`NOT RUN`** (`UnrealEditor` and Blender are not installed on host, `OI-001`, `OI-002`). Saved offline visual artifacts on disk remain [milestone1_gis_overlay.png](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/milestone1_gis_overlay.png), [nepal_schedule1_albedo_4k.png](file:///mnt/F22E7F652E7F21B1/gta2/UEProject/Content/Street_Props/Flag_Nepal/nepal_schedule1_albedo_4k.png), and [nepal_plates_hybrid_2026_atlas.png](file:///mnt/F22E7F652E7F21B1/gta2/UEProject/Content/Vehicles/Plates/nepal_plates_hybrid_2026_atlas.png).

## 3. Known Limitations & Remaining Work
- **Three.js vs UE5 Fidelity Gap:** Procedural `512×512` building/road atlases and box-footprint OSM extrusion greatly improve visual density over flat blocks, but still cannot match native UE 5.8 Nanite meshes, hardware/software Lumen GI, or ChaosVehicles wheel raycasts until UE 5.8 is installed.
- **Traffic AI:** WebGL AI traffic (`44` vehicles) follows arterial spline tangents kinematically rather than full collision-aware `MassTraffic` intersection signaling (`SIM-001` remains `BLOCKED` on UE 5.8).
- **Conflict Resolution:** TIA Runway `02/20` `0.675%` vs `1.2%` slope (`OI-004`) and Antigravity config corrections (`OI-005`, `OI-006`) remain tracked in [OPEN_ISSUES.md](file:///mnt/F22E7F652E7F21B1/gta2/OPEN_ISSUES.md).
