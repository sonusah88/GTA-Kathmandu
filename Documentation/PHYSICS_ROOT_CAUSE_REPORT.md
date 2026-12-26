# GTA Kathmandu — Physics & Vehicle Grounding Root Cause Report

**Date:** 2026-12-26  
**Target Environment Audited:** Browser WebGL2 / Three.js Digital Twin (`web_twin/`) — Three.js + custom `120 Hz` fixed-timestep physics (`web_twin/modules/physics.js`) + procedural glTF/GLB fleet (`scripts/assets/build_kathmandu_glb_models.py`)  
**Canonical Production Target:** Unreal Engine 5.8 (ChaosVehicles / World Partition); browser prototype repaired in-place per project guidelines without introducing a competing physics engine.

---

## 1. Confirmed Root Causes (Verified Directly in Source Code)

### RC-1 (Critical): Vehicle Physics Samples Raw Terrain While Roads/Bridges/Sidewalks Sit `+0.36 m` to `+1.15 m` Higher
- **Evidence in `web_twin/modules/roads_and_curbs.js` (lines 68–75, 148–150, 200–201, 249–250):**
  - Bridges (`r.br === true`): visible surface drawn at `terrainSampler(x, z) + 1.15 m` (`halfW = 7.5 m`)
  - `trunk` / `primary` arterials: drawn at `terrainSampler(x, z) + 0.52 m + (ri % 5) * 0.0022 m` (`halfW = 7.5 m`)
  - `secondary` / `tertiary` roads: drawn at `terrainSampler(x, z) + 0.44 m` (`halfW = 4.75 m`)
  - `residential` / other roads: drawn at `terrainSampler(x, z) + 0.36 m` (`halfW = 2.9 m`)
  - Intersection aprons (`junctions`): drawn at `terrainSampler(x, z) + junc.lift + 0.015 m`
  - Sidewalk pavers (`sidewalkPos`): drawn at `terrainSampler(x, z) + 0.60 m` (`lift + 0.08`)
- **Evidence in `web_twin/modules/physics.js` (lines 68, 254, 261) and `web_twin/main.js` (lines 410, 560):**
  - `VehiclePhysicsController` has NO road/bridge/sidewalk surface collider and queries ONLY raw `this.terrainSampler(wx, wz)` (ground relief before road prism lift).
  - On `trunk`/`primary` arterials (`+0.52 m`), the Mahindra Scorpio Classic (`wheelRadius = 0.37–0.38 m`, tire diameter `0.74–0.76 m`) sits `0.52 m` below the visible asphalt — burying **100% of all four wheels** and the bottom `~0.14 m` of the front/rear bumpers inside the road surface (directly visible in `koteshwor_morning.png` and `baneshwor_morning.png`). On bridges (`+1.15 m`), the entire vehicle passes underneath the deck.

### RC-2 (Critical): AI Traffic & Pedestrians Also Ignore Road/Bridge/Sidewalk Elevations
- **Evidence in `web_twin/main.js` (lines 743, 765) & `web_twin/modules/scorpio.js` (line 506) & `web_twin/modules/physics.js` (lines 114, 152):**
  - `aiTraffic` places vehicle roots at `pts_y + 0.85 m`, while `buildTrafficVehicleMesh()` offsets loaded GLB models by `clone.position.y = -0.85 m` -> net world Y = raw `terrain` (`0.52 m`–`1.15 m` submerged under roads/bridges).
  - Player on-foot `charY` queries raw `terrainSampler` (sunk `0.52–0.60 m`), and showcase pedestrians sit at `+0.45 m` (`0.15 m` below `+0.60 m` sidewalks).

### RC-3 (High): GLB Wheel Radius / Track Mismatch & Uncoupled Wheel-Hub vs Chassis Suspension
- **Evidence in `scripts/assets/build_kathmandu_glb_models.py` (lines 377–383) vs `web_twin/modules/scorpio.js` (lines 18, 22, 473–479):**
  - `scorpio_classic.glb` builds `Wheel_FL/FR/RL/RR` with tire radius `0.38 m` at `±0.83 m` track half-width (`1.66 m` track), whereas `VEHICLE_SPECS[0]` sets `wheelRadius = 0.37 m` and `track = 1.56 m` (`±0.78 m`), and `scorpio.js` overrides `pivot.position` to `(±0.78, 0.37, ±1.34)` and resets `spinGrp.position.set(0, 0, 0)` -> `1 cm` baseline tire sink even on raw terrain.
  - `physics.js` mixes root heave `this.y` with `wheelOffsets[i] = clamp(gHeights[i] - this.y, -0.14, 0.14)` while `chassis` only rotates (`pitch`, `roll`) without independent sprung-mass heave/travel stops or true wheel-to-ground contact clamping, and `contactShadow` (`root.y + 0.03`) follows `phys.y` rather than the road surface underneath each corner.

### RC-4 (High): Missing World Obstacle & Vehicle-to-Vehicle Collisions + Velocity Damping Without Normal Projection
- **Evidence in `web_twin/modules/physics.js` (lines 5–60, 232–241) & `web_twin/main.js` (lines 727–745):**
  - Only `BuildingColliderGrid` (`buildings` OBBs) is resolved against a single `radius = 1.45 m` bounding circle (leaving Scorpio `4.456 m` front/rear bumpers able to overhang building faces by `~0.8 m`).
  - `resolveCircle` damps velocity via `vx *= 0.35; vz *= 0.35` instead of cancelling inward normal velocity (`v_n < 0`), allowing sustained `W` throttle to push/jitter against walls rather than sliding cleanly along building tangents.
  - **Missing Colliders:** Zero physical collision on AI traffic vehicles (`aiTraffic` ghost through the player Scorpio), concrete chowk barriers (`ktm_barrier`), central concrete medians (`medianSamples`), pedestrian bridge piers (`pedX = -46`), roadside trees (`treePositions`), streetlight poles (`lightPositions`), showcase roadside stalls, and Maitighar Mandala (`R = 19 m`).

### RC-5 (High): Discontinuous `+0.63 m` Vertical Step at Bridge Endpoints
- **Evidence in `web_twin/modules/roads_and_curbs.js` (lines 69–70):**
  - Bridge ways (`r.br === true`) jump directly to `lift = 1.15 m`, while adjacent approach arterials end at `lift = 0.52 m`, creating a `0.63 m` sheer vertical discontinuity at both ends of every bridge deck.

### RC-6 (Medium): Fixed-Timestep State Without Render Interpolation
- **Evidence in `web_twin/modules/physics.js` (lines 126–138) & `web_twin/main.js` (lines 660–675):**
  - `VehiclePhysicsController` steps `FIXED_DT = 1/120 s` without interpolating `prevState -> currState` by `accum / FIXED_DT`, producing sub-tick temporal aliasing against render frame times.

---

## 2. Secondary / Ruled-Out Causes
- **Rendering engine mismatch:** Confirmed **Three.js WebGL2** (`WebGLRenderer` + `EffectComposer`), not Unreal Engine runtime (UE5.8 remains the offline repo target under `UEProject/`). No duplicate Three.js animation loop exists (`animate()` has a single `requestAnimationFrame`).
- **Keyboard focus loss:** Already patched via `.blur()` on UI controls and `e.preventDefault()` on arrow/space keys in `main.js`.

---

## 3. Corrective Architecture Plan
1. **Shared Parametric `RoadSurfaceSystem` (`web_twin/modules/road_surface.js`):** Single deterministic spatial query (`sampleSurface(x, z)`) consumed identically by visible mesh generation (`roads_and_curbs.js`, `world.js`, `baneshwor_showcase.js`), player vehicle 4-wheel ray/contact queries, AI traffic, and pedestrians — including continuous bridge approach ramps, intersection aprons, curbs/sidewalks (`+0.08 m` step), TIA Runway 02/20, and Maitighar Mandala.
2. **Exact 4-Wheel Scorpio Suspension & Grounding (`scorpio.js` + `physics.js`):** Sync `VEHICLE_SPECS` wheel radii/tracks (`0.38 m` radius, `1.66 m` outer stance track matching `scorpio_classic.glb`), per-wheel ground height query + tire-to-asphalt lock (`tireBottom >= groundY`), 4-corner Hooke's-law spring-damper (`k`, `c`, `bumpStop`), dynamic sprung `chassisHeave`/`pitch`/`roll`, plus 120 Hz fixed-timestep render interpolation.
3. **Full World & Multi-Body Collision Matrix (`physics.js`):** Vehicle oriented bounding hull (`2-circle / OBB capsule` matching `4.46 m × 1.82 m`), rigid-body normal impulse + tangential wall slide (`e = 0.15`), barriers/medians/trees/poles/hero structures OBB/circle colliders, dynamic **Player <-> AI Vehicle** elastic momentum collision + audio impulse, and **Vehicle <-> Pedestrian** avoidance/separation.
4. **Live Physics Debug Mode (`F4` / `PhysDebug` button) + Automated Physics Test Suite:** Wireframe road/terrain surface grid, 4 wheel suspension rays & ground contact spheres, chassis OBB, CoM marker, building/barrier/traffic colliders, and automated Puppeteer/Chrome headless verification across Tests A–H.
