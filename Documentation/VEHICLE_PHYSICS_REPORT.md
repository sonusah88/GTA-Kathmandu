# Vehicle Physics Report — GTA Kathmandu

## 1. Canonical UE 5.8 Target (`VehicleSystems`)
- `UEProject/Source/VehicleSystems/Public/KathmanduRHDVehiclePawn.h` defines `AKathmanduRHDVehiclePawn` (`ChaosWheeledVehicleMovementComponent`, RHD `+Y` seat polarity) alongside `vehicle_specs.json` and `run_m2b_pie_telemetry.py` (`BLOCKED` pending UE 5.8 installation).

## 2. Live WebGL Fixed-Timestep Vehicle Simulation (`web_twin/modules/physics.js`)
- **Solver:** `FIXED_DT = 1 / 120` s (`120 Hz` substepped accumulator independent of render FPS).
- **Default Vehicle:** `Mahindra Scorpio Classic W110 (RHD)` (`1,860 kg`, `2.68 m` wheelbase, `1.56 m` track, `0.37 m` wheel radius, `300 Nm` peak torque, `6`-speed + Reverse transmission, RHD driver seat `-0.42 m` right in `+Z` forward frame).
- **Suspension & Contact:** 4-corner terrain elevation sampling (`FL, FR, RL, RR`), spring-damper vertical heave (`k=36, c=5.5`), terrain slope pitch/roll + dynamic acceleration squat, brake dive, cornering body roll, and per-wheel vertical travel (`±0.14 m`).
- **Surface & Collision:** Spatial-hash `BuildingColliderGrid` (`32 m` buckets indexing `68,674` OSM buildings) with OBB circle push-out and velocity damping; wet-road friction scaling (`0.74×` grip on Monsoon/Wet-Road presets); `R` vehicle recovery; `E` on-foot walk/enter/exit.

## 3. Measured Node.js `120 Hz` Physics Acceptance Results (`web_twin/modules/physics.js`)
- **0–100 km/h Straight-Line Acceleration (Scorpio Classic W110 on TIA Runway 02/20):** **`14.25 s`** (target `~14.0 s`; **PASS**)
- **35-Second Top Speed:** **`156.7 km/h`** (approaching `165 km/h` aerodynamic equilibrium)
- **3-Second Handbrake Stop:** **`0.0 km/h`** (complete controlled stop)
- **Building Collision Resolution:** `building_collision_pushed_out = true` against `68,674` indexed OSM footprints
- **On-Foot Exit / Walk / Re-Enter (`E`):** `on_foot_exit_ok = true`, `walk_distance_m = 3.7 m` (1s), `reenter_ok = true`
- **4-Corner Wheel Travel Sample:** `[+0.0372 m, +0.0427 m, -0.0422 m, -0.0377 m]` (wheels track sloped terrain without floating)

*Note: Torque curve, suspension spring/damper constants, and aerodynamic Cd (`0.00034`) are tuned estimates (`Evidence Class E` / `APPROXIMATE`) calibrated to public `14.0 s` 0–100 km/h and `165 km/h` Scorpio Classic benchmarks.*
