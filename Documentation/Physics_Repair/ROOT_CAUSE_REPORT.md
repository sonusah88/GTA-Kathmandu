# Phase 1 — Root Cause Report (`Documentation/Physics_Repair/ROOT_CAUSE_REPORT.md`)

This report mirrors [../PHYSICS_ROOT_CAUSE_REPORT.md](../PHYSICS_ROOT_CAUSE_REPORT.md) for the `Documentation/Physics_Repair/` QA package.

| ID | Category | Severity | Confirmed Location | Observed Failure Mechanism |
| :--- | :--- | :--- | :--- | :--- |
| **RC-1** | Missing Road/Bridge Surface Collision | **CRITICAL** | `physics.js` (`terrainSampler`) vs `roads_and_curbs.js` (`lift`) | Vehicles sample raw DEM terrain (`+0.00 m`) while visible roads sit `+0.36..+0.545 m` higher and bridges sit `+1.15 m` higher -> `100%` of `0.37–0.38 m` wheels bury beneath asphalt. |
| **RC-2** | AI Traffic & Pedestrians Below Surface | **CRITICAL** | `main.js:743,765`, `scorpio.js:506` | `buildTrafficVehicleMesh` cancels `+0.85 m` offset -> AI buses/tempos/taxis sink `0.52–1.15 m` into roads/bridges; characters sink into roads/sidewalks. |
| **RC-3** | GLB Wheel Radius / Track & Suspension Coupling | **HIGH** | `build_kathmandu_glb_models.py:377`, `scorpio.js:18,473`, `physics.js:260` | GLB wheels (`r=0.38`, `±0.83`) overridden to `(r=0.37, ±0.78)`; chassis lacks independent sprung heave vs hard wheel ground contact clamping. |
| **RC-4** | Missing Non-Building Colliders & Normal Impulse | **HIGH** | `physics.js:27-60,232-241` | Zero collision on AI vehicles, trees, barriers, medians, poles, hero bridge piers; wall hits damp `vx *= 0.35` instead of normal velocity projection + wall slide; single `r=1.45` circle lets bumpers clip walls. |
| **RC-5** | `+0.63 m` Bridge End Vertical Step | **HIGH** | `roads_and_curbs.js:69-70` | Bridges jump from `lift = 0.52 m` directly to `lift = 1.15 m` without approach ramps. |
| **RC-6** | Uninterpolated Fixed Timestep | **MEDIUM** | `physics.js:126-138` | `120 Hz` physics state rendered without `alpha = accum / FIXED_DT` interpolation. |

**Suspected Causes Investigated & Ruled Out:** Double animation loops (only 1 `requestAnimationFrame` in `main.js`), inverted UP axis (`+Y` up verified across all glTFs and Three.js terrain), and non-functional keyboard events (fixed previously via button `.blur()`).
