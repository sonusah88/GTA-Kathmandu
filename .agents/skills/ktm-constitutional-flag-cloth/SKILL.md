---
name: ktm-constitutional-flag-cloth
description: >-
  Constructs the National Flag of Nepal per Schedule 1 of the Constitution of
  Nepal with exact concave double-pennant geometry (1.2190103378:1 outer ratio,
  A/B/E/G/C vertices, #DC143C crimson, #003893 blue border, #FFFFFF 8-ray
  crescent moon and 12-ray sun) and UE5 Chaos Cloth hoist pinning. Do not use
  for shop signs, billboards, or street banners (use
  ktm-architectural-asset-factory).
---

# Constitutional Flag of Nepal (Schedule 1 + Chaos Cloth)

## Exact Schedule 1 Mathematical Construction
1. **Crimson Field Vertices (`AB = 3`, `AC = 4` base units):**
   - `A = (0, 0)` (bottom hoist)
   - `B = (3, 0)` (lower fly tip)
   - `E = (3 - 3/sqrt(2), 3/sqrt(2))` (concave waist vertex along `BD` where `AD = 3`, `BE = 3`)
   - `G = (3, 3/sqrt(2))` (upper fly tip, `FG = 3`)
   - `C = (0, 4)` (top hoist peak)
2. **Deep-Blue Outer Border (`#003893`):**
   - Uniform outward offset `t` around `A-B-E-G-C` yielding exact Schedule 1 outer aspect ratio `Height : Width = 1.2190103378 : 1`.
3. **Celestial Emblems (`#FFFFFF`):**
   - **Upper Pennant:** Stylized crescent moon with **8 visible upward-pointing rays** (exact Schedule 1 arcs).
   - **Lower Pennant:** Sun with **12 radiating triangular rays**.
4. **Colors & Chaos Cloth Rig:**
   - Crimson `#DC143C`, Border `#003893`, Emblems `#FFFFFF`.
   - Generate geometry & hoist pin weights via [build_schedule1_flag_mesh.py](./scripts/build_schedule1_flag_mesh.py), pinning hoist vertices (`x <= 0.02 * width`) at `MaxDistance = 0 cm` for UE5 Chaos Cloth wind simulation (`BICC`, `Singha Durbar`, `Maitighar`, `TIA`).
