---
trigger: manual
description: >-
  Invoke via @milestone-audit to verify quantitative accuracy, legal compliance,
  Street View observational parity, and VRAM/FPS performance thresholds before signing off a milestone.
---

# Milestone Audit Protocol (`@milestone-audit`)

Run this checklist before closing any milestone (M1–M6) and record results in `Documentation/GEOGRAPHIC_ACCURACY.md` and `Documentation/PERFORMANCE_REPORT.md`:

1. **Geospatial Precision Gates**
   - World Origin `(0, 0, 0)` matches New Baneshwor Chowk (`27.69034, 85.33590`, `1308.0 m AMSL`, `E=335902.95`, `N=3064008.09`) within `0.00 m`.
   - Hero landmarks (BICC, Singha Durbar, Maitighar Mandala, Pashupatinath complex, Dharahara) positional error `<= 1.0 m` against `EPSG:32645` footprints.
   - Tribhuvan International Airport (TIA) Runway `02/20` elevation and alignment error `<= 0.5 m`.
   - All unverified secondary measurements explicitly tagged `APPROXIMATE`.

2. **Traffic & Gameplay Invariants**
   - 100% Left-Hand Traffic (LHT) lane flow across `ZoneGraph` & `MassTraffic`; zero wrong-way roundabout loops.
   - 100% Right-Hand Drive (RHD) cockpit & driver placement across `ChaosVehicles`.
   - Both Era Toggle layers (`Classic Intact (Pre-Sept 2025)` default & `2026 Contemporary Post-Fire State`) load cleanly without overlapping collisions.

3. **Observational Parity & Legal Compliance**
   - Every district/landmark references a JSON style brief in `reference_boards/` and a valid entry in `Documentation/LICENSE_REGISTER.md`.
   - Zero cached Google imagery/tiles; zero unauthorized drone capture plans within CAAN 5 km (TIA) or 1,000 m (Singha Durbar, Maitighar, Pashupatinath) No-Fly Zones.
   - Heritage boundary triggers verified at Pashupatinath inner sanctum and Arya Ghat cremation platforms.

4. **Performance & VRAM Telemetry (Dev Target: RTX 4050 6 GB VRAM)**
   - Measure Avg FPS, 1% Low FPS, Peak VRAM (MiB), Peak System RAM (GiB), and active World Partition cell count (~28 cells at `768 m` loading range).
   - Verify Dev Medium scalability tier stays safely under `6141 MiB` VRAM without OOM thrashing.
