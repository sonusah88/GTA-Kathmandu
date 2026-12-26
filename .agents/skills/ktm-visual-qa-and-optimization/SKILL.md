---
name: ktm-visual-qa-and-optimization
description: >-
  Executes automated HighResShot/MRQ captures, Street View observational parity
  grading, 3-tier HLOD builds, and Low/Medium/High/Ultra VRAM & FPS profiling
  for Documentation/PERFORMANCE_REPORT.md. Do not use to mutate raw GIS
  coordinates or reproject DEMs (use ktm-geospatial-world-builder).
---

# Kathmandu Visual QA & Optimization

## Dev Hardware Guardrail (RTX 4050 Laptop GPU — 6141 MiB VRAM)
- Run [check_vram_budget.py](./scripts/check_vram_budget.py) against captured telemetry before signing off any scalability tier.
- Default Dev tier is **Medium** (`Nanite.Streaming.PoolSize <= 1536`, `r.Streaming.PoolSize <= 2048`, TSR/DLSS Balanced, Software Lumen).

## Visual QA & HLOD Pipeline
1. **Automated Captures:** Capture deterministic `HighResShot` / Movie Render Queue viewpoints at all 15 landmarks from `references/verified_landmarks.json` (plus both BICC Era Toggle states).
2. **Observational Parity Grading:** Compare captures visually against `reference_boards/*.brief.json` (never store Google tiles in repo) for silhouette accuracy, NEA utility compliance, LHT lane alignment, and Devanagari legibility.
3. **3-Tier HLOD Build:** Build instanced/merged/simplified HLOD0–HLOD2 across the `414` World Partition cells (`768 m` streaming range, ~28 active cells) and update `Documentation/PERFORMANCE_REPORT.md`.
