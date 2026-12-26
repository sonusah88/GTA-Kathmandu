---
name: ktm-vehicle-physics-engineer
description: >-
  Configures Right-Hand Drive (RHD) UE5.8 Chaos Vehicles (Scorpio Classic/N,
  Sajha Yatayat EV/diesel, Nepal Yatayat, Safa Tempo 3-wheeler), Nepal number
  plate atlases, and PIE vehicle telemetry tests. Do not use for citywide AI
  traffic routing or pedestrian behavior (use ktm-nepali-crowd-traffic-sim).
---

# Kathmandu Vehicle Physics Engineer

## Non-Negotiable RHD & LHT Conventions
- Nepal drives on the **left**; every Chaos Vehicle MUST use a **Right-Hand Drive (RHD)** cockpit (`+Y > 0` driver offset in UE5 vehicle local space `+X` forward, `+Z` up).
- Never reuse copyrighted game vehicle models or handling tables; build original meshes and tune `UChaosWheeledVehicleMovementComponent` from [vehicle_specs.json](./references/vehicle_specs.json).

## Vehicle Roster & Physics Setup
1. **Scorpio Classic / Scorpio-N SUV (Hero & Police/Gov Variants):** High-ground-clearance ladder-frame suspension tuned for Baneshwor speed-breakers and Ring Road asphalt.
2. **Sajha Yatayat EV & Diesel Transit Bus:** Long-wheelbase (`6.1 m`) heavy rear-drive transit bus; EV variant uses silent instant-torque curve (`MetaSounds` EV whine).
3. **Nepal Yatayat Minibus:** Narrower commuter bus with lively roll stiffness and frequent chowk stop-start gearing.
4. **Safa Tempo (3-Wheeler EV):** Authentic front single-steered wheel + dual rear driven wheels (`3` wheel setups in `ChaosWheeledVehicleMovementComponent`), low top speed (`~45 km/h`), tight turning radius.

## Plate Atlas & PIE Verification
1. Generate UTF-8 Devanagari/Province license plate metadata & SVG templates via [generate_nepal_plate_atlas.py](./scripts/generate_nepal_plate_atlas.py).
2. Run [pie_vehicle_telemetry.py](./scripts/pie_vehicle_telemetry.py) in PIE to confirm RHD cockpit camera/seat polarity (`+Y > 0`), 3-wheel/4-wheel ground contact, and braking distances.
