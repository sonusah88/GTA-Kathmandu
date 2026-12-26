# Overhaul Baseline Audit — GTA Kathmandu

**Audit Date:** `2026-12-26`  
**Audited Revision:** `b9af9e03facf9580648a9508d311be81a2acfdda` + live `web_twin/` (`three@0.188.0`)  
**Canonical Production Engine:** Unreal Engine 5.8 (**NOT INSTALLED** on host; `:8000/mcp` and `:3000` offline)  
**Observed Screenshot Source Engine:** **Three.js `0.188.0` WebGLRenderer** (`web_twin/main.js`, `602` lines, served on `http://127.0.0.1:4173/`)

---

## 1. Forensic Diagnosis: Engine & Architecture Reality
- **Actual Renderer:** The browser build in `web_twin/` is a standalone **Three.js WebGL** visualization/prototype using `MeshStandardMaterial` without shadows, PMREM IBL reflections, or procedural PBR textures—it is **not** running Unreal Engine 5.8 (Nanite/Lumen/ChaosVehicles).
- **Reusable Core Data (Preserved 100%):**
  - `EPSG:32645` Copernicus GLO-30 DEM (`ktm_phase1_dem_utm45n.tif`, `184×144` WebGL grid), `3,496` OSM road/bridge splines, `419` parks/TIA aeroway polygons, `68,674` building footprints, `references/verified_landmarks.json`, HUD, live 2D minimap, teleport buttons, BICC Era Toggle, and 7 weather presets.
- **Native UE 5.8 Production Status (`BLOCKED` on this host):**
  - `UEProject/` has `14` C++20 module sources and Python importers (`import_milestone1_world.py`, `import_vertical_slice_m2a.py`, `import_corridors_m3.py`, `import_megastructures_m4.py`, `run_m2b_pie_telemetry.py`, `run_m5_release_qa.py`), but `UnrealEditor`, `blender`, `uvx`, and `chrome_devtools` MCP are absent on this host.

---

## 2. Root-Cause Mapping for All 13 Visual, Physics & Audio Defects

| # | Observed Defect | Exact Root Cause in `web_twin/main.js` / Workspace | Corrective Engineering Action |
| :-: | :--- | :--- | :--- |
| 1 | Primitive black rectangular vehicle | `playerGroup` uses 2 raw `BoxGeometry` primitives (`0x1e242b`) + 4 static cylinders (`lines 293-312`); no cockpit interior, glass, lights, or wheel spin. | Replace with multi-part **RHD Mahindra Scorpio Classic W110** (`4.456×1.820×1.995 m`, sculpted hood/grille/fenders/roof rails/mirrors/taillights/headlights/windshield glass/door handles/exhaust/RHD dashboard + gauges + animated spinning & steering wheels + opening doors). |
| 2–3 | Rectangular box buildings; no facades/windows/shutters/rooftop details | `buildInstancedBuildings()` renders `68,674` un-textured `BoxGeometry(1,1,1)` blocks (`lines 180-199`). | Generate district-specific **procedural PBR facade/normal/roughness/emissive texture atlases** (Nepali RCC shopfronts with ground-floor rolling shutters, recessed windows, balconies, Newari brick, Rana plaster) + **instanced rooftop water tanks** (black/blue poly tanks) & parapet/penthouse silhouettes on near/midground buildings. |
| 4–5 | Flat dark polygon roads; poor markings & sidewalks | `addRibbonLayer()` renders untextured flat ribbons (`0x30343c`, `lines 125-145`) with zero lane paint, sidewalks, curbs, or crosswalks. | Build **procedural PBR Asphalt + LHT Lane Marking + Curb/Sidewalk textures** (`UV`-mapped along every road spline!) with dashed white centerlines, yellow edge lines, painted curb stripes, and intersection zebra crossings. |
| 6 | Ground appears flat, lacks terrain detail | `terrainSampler` uses coarse `32 m` grid with flat vertex color and zero normal/micro-detail texture (`lines 80-103`). | Upgrade WebGL terrain export to **`16 m` (`368×288` grid)** + **multi-octave procedural soil/grass/gravel PBR normal & detail albedo textures** + real-time directional shadows. |
| 7 | Obvious dark horizontal boundary at horizon | Terrain mesh terminates abruptly at `5,888×4,608 m` (`lines 99-100`) leaving empty background void beyond the map edge. | Add an outer **`24 km × 24 km` Kathmandu Valley & Mahabharat / Himalayan Rim terrain skirt** around the Phase 1 core + exponential atmospheric height fog blend to eliminate the hard edge completely. |
| 8 | Basic sky, lacks atmospheric depth | `scene.background = new THREE.Color(...)` flat solid fill (`line 360`). | Replace with Three.js **`Sky` Rayleigh/Mie atmospheric scattering shader** + procedural cloud dome + sun elevation/turbidity synced to the 7 Kathmandu weather presets. |
| 9 | Inadequate lighting, shadows, reflections, AO | `renderer.shadowMap.enabled` is `false`; zero `PMREMGenerator` environment map (`scene.environment` unset); zero material normal/roughness maps. | Enable `PCFSoftShadowMap` (`2048×2048` shadow frustum tracking player), `PMREMGenerator` sky/environment IBL reflections on vehicle clearcoat/glass/water, and PBR normal+roughness maps. |
| 10–11 | Almost no vegetation or environmental street detail | Zero trees, zero streetlights, zero utility poles, zero bus shelters. | Add `InstancedMesh` Kathmandu street trees (Jacaranda/Pipal/pine canopies along parks & avenues), **streetlights** (with night emissive cones), **NEA utility poles** on non-undergrounded streets, and roadside props. |
| 12 | Unproven vehicle handling, collision & suspension | `animate()` uses purely kinematic `x += sin(heading)*speed*dt` (`lines 500-513`): zero fixed timestep, zero spring-damper suspension, zero building/boundary collision, zero on-foot walking. | Implement **fixed-timestep (`120 Hz` substepped) 4-wheel suspension + lateral tire grip/slip + body roll/pitch + AABB building/curb collision + vehicle reset (`R`) + on-foot character walk/enter/exit (`E`)** + anti-clipping camera spring-arm raycast. |
| 13 | No spatial soundscape | Zero Web Audio API or MetaSounds integration in `web_twin/`. | Implement **Web Audio API Spatial Soundscape Engine** with RPM-linked Scorpio 2.2L diesel synth + gear shifts, tire-on-asphalt noise, brake screech/air hiss, distance-attenuated **Pashupatinath bells/water**, **TIA Runway 02/20 jet Doppler**, **No-Horn selective honk/whistle**, and **monsoon rain**. |

---

## 3. Hardware & Performance Baseline
- **CPU:** AMD Ryzen 7 7435HS (8C / 16T) | **RAM:** 22 GiB | **GPU:** NVIDIA GeForce RTX 4050 Laptop (`6141 MiB` VRAM).
- **Target WebGL Budget:** Keep draw calls low via `InstancedMesh` (buildings, trees, streetlights, rooftop tanks), single-pass `2048×2048` directional shadow map, and `< 2,000` active dynamic lights/particles so RTX 4050 runs smoothly at `60 FPS` (`1080p`).
