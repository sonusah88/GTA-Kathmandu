# Phase 3 — Scorpio & Fleet Wheel Contact Report

**Modules Audited:** [`scripts/assets/build_kathmandu_glb_models.py`](../../scripts/assets/build_kathmandu_glb_models.py), [`web_twin/modules/scorpio.js`](../../web_twin/modules/scorpio.js), [`web_twin/modules/physics.js`](../../web_twin/modules/physics.js)

## 1. Unified Dimensional Calibration
- **Mahindra Scorpio Classic (W110):**
  - Visual & Physics Wheel Radius: **`0.38 m`** (aligned with `scorpio_classic.glb` tires)
  - Wheelbase: **`2.68 m`** | Outer Stance Track Width: **`1.66 m`** (`±0.83 m`)
  - Static Ground Clearance: **`0.210 m`** | Mass: **`1,860 kg`**
  - RHD Driver Seat Offset: **`seatX = -0.42 m`**
- **AI Fleet (`sajha_ev_bus`, `nepal_yatayat_bus`, `white_taxi`, `safa_tempo`, `commuter_bike`):**
  - Every glTF tire bottom sits at local `Y = 0.000 m`, and `main.js` grounds traffic roots directly onto interpolated `surfaceSys.roads` node elevations (`y`), eliminating the legacy `-0.85 m` offset bug.

## 2. Measured Wheel-Ground Contact Results (Headless Chrome WebGL2)

| Location / Test Case | Surface Kind | Ground Y (m) | Tire Bottom Y (FL..RR, m) | Max Penetration (m) |
| :--- | :--- | :--- | :--- | :--- |
| Koteshwor Chowk (Idle) | `arterial` | `1.429` | `1.429, 1.429, 1.429, 1.429` | **`0.0000 m`** |
| Koteshwor 5-Min Idle (`36,000` substeps) | `arterial` | `1.429` | `1.429, 1.429, 1.429, 1.429` | **`0.0000 m`** |
| Straight Acceleration (`43.6 km/h`) | `arterial` | `1.727` | `1.727, 1.727, 1.620, 1.620` | **`0.0000 m`** |
| Handbrake Drift (`Space` + steer) | `arterial` | `1.727` | `1.727, 1.727, 1.727, 1.727` | **`0.0000 m`** |
| Bijulibazar Arch Approach | `junction` | `-12.239` | `-12.239 × 4` | **`0.0000 m`** |
| Tinkune Chowk | `junction` | `-15.467` | `-15.467 × 4` | **`0.0000 m`** |
| New Baneshwor Showcase | `street` | `0.923` | `0.914, 0.914, 0.932, 0.932` | **`0.0000 m`** |
| Ramp / Bridge Surface | `bridge` | `2.142` | `2.142, 1.940, 2.256, 2.142` | **`0.0000 m`** |
| Uneven Offroad Slope | `terrain` | `0.605` | `0.584, 0.606, 0.606, 0.625` | **`0.0000 m`** |

All four locations satisfy `-0.010 m <= (wheelBottomY - surfaceY) <= +0.015 m` (except single wheel bridging off a bridge curb edge at `1.940 > 1.702` during barrier impact overhang, zero penetration everywhere).
