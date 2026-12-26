# Phase 5 & VFX — Vehicle, Building & Prop Collision Report

## 1. Collision Interaction Matrix (`71,959` Registered Static Colliders + Dynamic Bodies)

| Pair | Solver Behavior | Measured Result |
| :--- | :--- | :--- |
| **Scorpio <-> Roads / Bridges / Slopes** | Unified `RoadSurfaceSystem` + hard uphill clamp + gravity downhill | `0.0000 m` sink across Koteshwor, Baneshwor, Bijulibazar, Tinkune, uneven terrain |
| **Scorpio <-> Buildings (`68,674` OBBs)** | 2-circle oriented vehicle hull (`halfW = 0.913 m`, `span = 4.46 m`) + normal velocity cancellation & tangential slide (`e = 0.15`) | Struck building at `(-18.7, 15.6)` -> blocked at `(-16.9, 19.15)`, `collisionCount += 2`, `frontDamage = 0.419`, steam puffs active (`46`), zero wall clipping |
| **Scorpio <-> Bridge Railings & Medians** | `0.92 m` instanced bridge railings + median OBB colliders | Continuous protection along all bridge spans (`bridge_railing` colliders registered) |
| **Scorpio <-> AI Traffic Vehicles** | Multi-circle capsule mass-weighted impulse sharing (`mPlayer` vs `mAi`) + AI stun/separation | Struck `sajha_ev_bus` -> `collisionCount += 2`, `lastCollisionKind = "sajha_ev_bus"`, speed dropped cleanly to `0.0 km/h`, flush bumper contact |
| **Scorpio <-> Knockable Props (`>= 4.5 m/s`)** | Speed-gated detachment (`barrier`, `pole`, `crate`, `bin`, `bench`) + ballistic tumble + 25s auto-cleanup | Struck `barrier_0` at `25.6 km/h` (`7.81 m/s`) -> `knockedCount = 1`, `sparks = 21`, `puffs = 9`, barrier launched & tumbled |
| **Scorpio <-> Pedestrians / Trees / Landmarks** | Circle/OBB separation + sidewalk walk surface parity | Tree trunks, poles, fountains, BICC, Rani Pokhari, Ghantaghar, Maitighar Mandala blocked cleanly |
| **Handbrake Drift & Skidmarks** | Rear lateral grip drop (`7.8 -> 2.1`) + ring-buffered skid quads (`1,200` max) + tire smoke & Web Audio screech | `drift_skidQuads = 11`, dual dark rubber skid lines rendered on asphalt in Chrome capture |
