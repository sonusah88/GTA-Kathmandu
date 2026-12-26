# Phase 2 — Road, Bridge & Surface Collision Audit

**Source of Truth Module:** [`web_twin/modules/road_surface.js`](../../web_twin/modules/road_surface.js) (`createRoadSurfaceSystem`)

## 1. Unified Surface Hierarchy & Elevation Parity
All visible road ribbons, bridge approach ramps, rounded intersection aprons, sidewalk pavers, and TIA Runway 02/20 share exact geometry vertices and spatial elevation lookups with `VehiclePhysicsController` and `aiTraffic`:

| Surface Type | Elevation Offset vs Terrain (`m`) | Half-Width (`m`) | Friction Coeff | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Bridge Decks (`r.br === true`) | `+0.52 m` ramp -> `+1.15 m` midspan | `7.50 m` | `1.00` | Smoothstep approach ramps eliminate prior `0.63 m` step defect; guarded by `0.92 m` steel railings + colliders (`bridge_railing`). |
| Arterial Highways (`trunk`, `primary`) | `+0.52 m + (ri % 5)*0.0022 m` | `7.50 m` | `1.00` | LHT dual-carriageway width with `15.0 m` roadbed and `2.6 m` flanking sidewalks. |
| Secondary / Tertiary Streets | `+0.44 m` | `4.75 m` | `0.96` | Connects Baneshwor, Old Baneshwor, Battisputali, and inner arterials cleanly. |
| Local / Residential / Alley | `+0.36 m` | `2.90 m` | `0.92` | Passable inner street grid. |
| Intersection Aprons | `+junc.lift + 0.015 m` | `8.5–16.5 m` radius | `1.00` | Spatial-bucketed (`36 m` cell) junction discs eliminating Z-fighting and spline seams. |
| Sidewalk Pavers | `roadY + 0.08 m` | `2.60 m` strip | `0.90` | Beveled curb step cleanly separated from carriageway asphalt. |
| TIA Runway 02/20 (`VNKT`) | `1,316.9 m` -> `1,339.5 m` AMSL (`+1.0 m` local) | `23.0 m` | `1.04` | Drivable 1.2% uphill northward runway slab. |

## 2. Continuity Verification Across Bridges, Slopes & Chowks
- **Koteshwor Chowk (`1325.0, 1318.0`):** Arterial road surface (`y = 1.429 m`), zero terrain dip.
- **New Baneshwor (`-7.2, 42.0`):** Secondary corridor (`y = 0.923 m`), longitudinal slope pitch `0.0062 rad`, zero sink.
- **Bijulibazar Twin Arch Bridge (`-617.45, -224.41`):** Surface `y = -12.239 m`, zero drop below deck.
- **Bridge Approaches (`(-14.92, 8.2)` & ramp transitions):** Smooth continuous transitions (`surfY = 2.142 m -> 2.256 m`, surface kind `"bridge"`, tire bottom locks at `0.0000 m` penetration).
