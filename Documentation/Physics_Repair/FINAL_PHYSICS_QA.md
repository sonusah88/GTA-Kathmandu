# Phase 11 — Final Physics & Grounding QA Sign-Off

**Overall Verdict:** **PASS** (All 8 automated tests A–H, 4-location grounding gate, knockable props + HDR sparks gate, handbrake drift skidmarks gate, and Chrome visual inspections passed with **0 runtime/console errors**).

## Acceptance Checklist Verification

| # | Criterion | Status | Evidence |
| :--- | :--- | :--- | :--- |
| 1 | Scorpio sits above road surface | **PASS** | `GroundClearance_m = 0.210 m` at rest, `0.0000 m` wheel penetration (`01_koteshwor_grounded_clean.png`) |
| 2 | All 4 wheels maintain ground contact | **PASS** | Koteshwor, Baneshwor, Bijulibazar, Tinkune all report `penetrationMm = 0.0` |
| 3 | Mass-calibrated suspension functions properly | **PASS** | Launch squat pitch `-0.0241 rad`, steering opposing roll `+0.0222 / -0.0004 rad` |
| 4 | Roads & bridges have actual 1:1 collision surfaces | **PASS** | Unified `RoadSurfaceSystem` matches visible road/bridge/sidewalk heights 1:1 |
| 5 | Buildings block the vehicle cleanly | **PASS** | Test F wall crash blocked at wall boundary (`collisionCount += 2`, `frontDamage = 0.419`, steam VFX) |
| 6 | Other vehicles & knockables interact physically | **PASS** | Test G2 stopped flush against `sajha_ev_bus`; Test G1 launched `barrier_0` (`21` HDR sparks + `9` dust puffs) |
| 7 | Bridge transitions & guardrails work | **PASS** | Smooth bridge ramps + `0.92 m` railings; `surfaceKind = "bridge"`, `0.0000 m` sink |
| 8 | Intersection transitions work | **PASS** | `36 m` spatial junction apron buckets keep transitions seamless |
| 9 | Zero gradual sinking (5-min idle) | **PASS** | `36,000` substeps idle vertical drift = `0.000 m` |
| 10 | Fixed-timestep 120 Hz + interpolation stability | **PASS** | Zero oscillation or physics explosion across all driving & collision tests |
| 11 | Camera & vehicle transforms synchronized | **PASS** | `getRenderPose()` interpolates chassis/wheels/chase camera + damped crash shake |
| 12 | Performance stable (`60+ FPS` High) | **PASS** | `69–95+ FPS` in High preset with physics overhead `< 0.3 ms` |

## Screenshots Archived
- `Documentation/Physics_Repair/screenshots/01_koteshwor_grounded_clean.png`
- `Documentation/Physics_Repair/screenshots/02_koteshwor_phys_debug.png` (`Physics Debug B / F4`)
- `Documentation/Physics_Repair/screenshots/03_handbrake_drift_skid_smoke.png` (Skidmarks on asphalt)
- `Documentation/Physics_Repair/screenshots/04_bijulibazar_debug.png`
- `Documentation/Physics_Repair/screenshots/05_baneshwor_clean.png`
- `Documentation/Physics_Repair/screenshots/06_baneshwor_debug.png`
- `Documentation/Physics_Repair/screenshots/07_building_impact_vfx.png` (Building collision block + steam)
- `Documentation/Physics_Repair/screenshots/08_vehicle_impact_vfx.png` (Flush AI Sajha EV Bus collision)
- `Documentation/Physics_Repair/screenshots/09_knockable_barrier_sparks.png` (Barrier launch + active HDR sparks)
