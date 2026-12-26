# Overhaul QA Report — GTA Kathmandu

**Report Date:** `2026-12-26`  
**Git Baseline:** Pre-overhaul checkpoint `11c680b` -> Overhaul deliverables in `web_twin/` & `Documentation/`

---

## 1. Automated & Server Checks Executed
| Check | Scope | Result | Notes |
| :--- | :--- | :--- | :--- |
| ESM Syntax Validation (`node --check`) | `main.js`, `world.js`, `scorpio.js`, `physics.js`, `audio.js`, `textures.js` | **PASS (6/6)** | Zero syntax errors |
| `120 Hz` Physics & Collision Suite | `VehiclePhysicsController` + `BuildingColliderGrid` (`68,674` OSM buildings, `368×288` `16 m` DEM) | **PASS** | `0–100 km/h = 14.25 s`, `35s top = 156.7 km/h`, `3s brake = 0 km/h`, building push-out `true`, exit/walk/re-enter `true` |
| Live Local HTTP Server (`task-464`) | `http://127.0.0.1:4173/` serving `web_twin/` | **PASS (`200 OK`)** | Observed live client requests for all 6 modules, `three` addons (`Sky.js`, `RoomEnvironment.js`, `OBJLoader.js`), `ktm_world.json`, `ktm_buildings.json` |
| Geospatial & Governance Validators | `utm_to_ue5.py --verify`, `test_hooks.py`, `audit_license_register.py` | **PASS** | All checks clean |

## 2. Visual Capture & Unreal Engine 5.8 Gates (`NOT RUN` — Real Blockers)
- **UE 5.8 `1920×1080` `HighResShot` Gallery & `stat unit` / `stat gpu` Telemetry:** **`NOT RUN`** (`UnrealEditor` and Blender are not installed on host, `OI-001`, `OI-002`).
- **Automated Chrome Browser Screenshot Capture of `web_twin/`:** **`NOT RUN`** (`chrome_devtools` MCP is unavailable in this session's toolset, `OI-003`). Saved visual artifacts on disk remain [milestone1_gis_overlay.png](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/milestone1_gis_overlay.png), [nepal_schedule1_albedo_4k.png](file:///mnt/F22E7F652E7F21B1/gta2/UEProject/Content/Street_Props/Flag_Nepal/nepal_schedule1_albedo_4k.png), and [nepal_plates_hybrid_2026_atlas.png](file:///mnt/F22E7F652E7F21B1/gta2/UEProject/Content/Vehicles/Plates/nepal_plates_hybrid_2026_atlas.png).

## 3. Known Limitations & Remaining Work
- **Three.js vs UE5 Fidelity Gap:** Procedural `512×512` building/road atlases and box-footprint OSM extrusion greatly improve visual density over flat blocks, but still cannot match native UE 5.8 Nanite meshes, hardware/software Lumen GI, or ChaosVehicles wheel raycasts until UE 5.8 is installed.
- **Traffic AI:** WebGL AI traffic (`44` vehicles) follows arterial spline tangents kinematically rather than full collision-aware `MassTraffic` intersection signaling (`SIM-001` remains `BLOCKED` on UE 5.8).
- **Conflict Resolution:** TIA Runway `02/20` `0.675%` vs `1.2%` slope (`OI-004`) and Antigravity config corrections (`OI-005`, `OI-006`) remain tracked in [OPEN_ISSUES.md](file:///mnt/F22E7F652E7F21B1/gta2/OPEN_ISSUES.md).
