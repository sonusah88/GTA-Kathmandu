# Changelog

## [Unreleased] — 2026-12-26 (AAA WebGL Overhaul & Reports)
- Overhauled `web_twin/` (`textures.js`, `scorpio.js`, `physics.js`, `audio.js`, `world.js`, `main.js`, `index.html`) + `16 m` (`368×288`) DEM export: multi-part RHD Scorpio Classic W110, 120 Hz 4-wheel suspension & 68,674-building spatial-hash collision, `E` on-foot walk/enter, `Sky.js` + `26 km` Mahabharat/Himalayan rim eliminating black horizon edge, `PCFSoftShadowMap` + `PMREMGenerator` IBL, UV-mapped asphalt/curb/sidewalk roads, Kathmandu facade/shutter/tank/tree/streetlight instancing, and Web Audio API RPM/spatial soundscape.
- Added `OVERHAUL_BASELINE_AUDIT.md`, `RENDERING_PIPELINE.md`, `VEHICLE_PHYSICS_REPORT.md`, `ASSET_QUALITY_REPORT.md`, `AUDIO_IMPLEMENTATION.md`, and `OVERHAUL_QA_REPORT.md`.

## `11c680b` — 2026-12-26 (Governance & Conflict Audit)
- Added Master Control Addendum v3.0 governance files (`PROJECT_STATE.md`, `REQUIREMENTS_TRACEABILITY.csv`, `DECISION_LOG.md`, `OPEN_ISSUES.md`, `CHANGELOG.md`, `HANDOFF_FOR_NEXT_PART.md`, `BUILD_MANIFEST.json`).
- Added `Documentation/SPECIFICATION_CONFLICT_AUDIT.md` and `gis_data/metadata/phase1_extent.json` resolving/logging all 12 specification conflicts and `pyproj` UTM discrepancies.
- Built local playable Three.js 3D Kathmandu Digital Twin (`web_twin/`, `scripts/gis/export_web_twin_data.py`), serving on `http://127.0.0.1:4173/` (pending Chrome verification).

## `b9af9e0` — 2026-12-26 (Part 8A)
- Scaffolded remaining 5 C++20 UE5 modules (`AudioSystems`, `WeatherSystems`, `UI`, `Optimization`, `AutomatedTesting`), 7 weather presets, `DefaultScalability.ini`, and `run_m5_release_qa.py`.

## `e4daa4a` — 2026-12-26 (Part 7A)
- Added `audit_megastructures_m4.py`, `TIAAviationLoopActor`, `PashupatinathSanctuaryManager`, and Blender/UE5 M4 scripts.

## `069d5a5` — 2026-12-26 (Part 6A)
- Added `partition_corridor_tracks.py` verifying non-overlapping Track A/B/C WP cells and continuous OSM road connectivity (`5,504.4 m` Route 1, `4,446.3 m` Route 2), plus `KathmanduGameMode`.

## `6d434e6` — 2026-12-26 (Part 5A)
- Added 64-plate 2026 hybrid Bagmati atlas, RHD vehicle specs, `export_lht_zonegraph.py`, and C++20 `RoadSystems`/`VehicleSystems`/`TrafficAI`/`PedestrianAI`/`Gameplay`.

## `5ea0e15` — 2026-12-26 (Part 4A)
- Added Schedule 1 Flag 4K albedo/SDF PNGs + Chaos Cloth `.obj` meshes, UTF-8 Devanagari signage, `EraToggleLandmarkActor`, and Blender M2A scripts.

## `0f48fbf` — 2026-12-26 (Part 3A)
- Ingested real Copernicus GLO-30 DEM (`EPSG:32645`, `1 m/px`, `5888×4608`) and OSM `[27.674, 85.310, 27.716, 85.370]`; initialized `GTAKathmandu.uproject`, `GeospatialSystems`, `WorldGeneration`, and `milestone1_gis_overlay.png`.

## `cf91216` — 2026-12-26 (Parts 1–2)
- Bootstrapped `AGENTS.md`, 4 `.agents/rules/*.md`, `.agents/hooks.json`, `mcp_config.json`, 11 skills, 5 subagents, `utm_to_ue5.py`, `verified_landmarks.json`, and `workflows/build_corridor.py`.
