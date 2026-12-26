# Phase 10 — Physics & Rendering Performance Report

Measured inside live Chromium WebGL2 (`Graphics: High`, `1280×720`, ACES Filmic + CSM 3-cascade shadows + SSAO/GTAO + Selective Bloom + Timecycle LUT):

- **Physics Step Time (`VehiclePhysicsController.step`):** **`0.0 – 0.6 ms`** per frame (`0.1–0.3 ms` typical with `71,959` spatially bucketed static colliders in `32 m` grid cells).
- **Fixed Timestep Rate:** Locked `120 Hz` (`8.33 ms` substep, capped at `0.1 s` accumulator).
- **Frame Telemetry in `Graphics: High`:**
  - Koteshwor Chowk (stationary & driving): `510 -> 118 -> 95 FPS` tick, `2,272–2,299` draw calls, `~2.43–2.50M` triangles.
  - New Baneshwor Showcase (dense detailed blocks + VFX + Physics Debug): `69–74 FPS`, `2,188–2,641` draw calls, `~2.52–2.78M` triangles (`0` console errors).
  - VRAM/Texture Pool Safeguards: Instanced `4×4` spatial World Partition tiles for `68,674` buildings & tanks, instanced `CollisionVFXManager` (`180` sparks + `120` clouds + `1,200`-quad skid ring buffer = zero per-frame mesh allocation).
