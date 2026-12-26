---
name: ktm-reference-recon-auditor
description: >-
  Performs ToS-compliant visual reconnaissance via /browser on Google Street View
  (Aug 2025+ Nepal coverage) and Wikimedia Commons to author observational JSON
  style briefs for Kathmandu districts and landmarks. Never scrape tiles, cache
  panoramas, or build 3D geometry (use ktm-architectural-asset-factory or
  ktm-hero-landmark-builder).
---

# Kathmandu Reference Recon Auditor

## Legal Boundary (Google Maps Platform ToS §3.2.3)
- **Allowed:** Interactive visual inspection via `/browser` in live sessions to observe architectural proportions, façade colors, road lane markings, NEA utility state, and Devanagari signage.
- **Strictly Forbidden:** Downloading, caching, tiling, OCR-scraping, or saving Street View images, `maps.googleapis.com` responses, or `earth.google.com` meshes into `reference_boards/`, `gis_data/`, or `UEProject/`.

## Observational JSON Style Brief SOP
1. Open the target intersection or landmark visually in `/browser` (using coordinates from `references/verified_landmarks.json`).
2. Record pure descriptive observations into `reference_boards/<district_or_landmark>.brief.json`:
   - `district`, `landmark_id`, `observed_date`, `source_type` (`"visual_browser_observation"` or `"wikimedia_commons"`).
   - `facade_materials`: brick/stucco/glass ratios, base color hex approximations (`APPROXIMATE`), weathering notes.
   - `road_cross_section`: LHT lane count, median type, sidewalk curb height/color, zebra/lane paint condition.
   - `nea_utility_state`: `"underground_converted"` vs `"overhead_poles_present"`.
   - `signage_samples`: exact UTF-8 Devanagari/English text layout descriptions (no copyrighted brand logos).
   - `era_notes`: observations for `Classic Intact (Pre-Sept 2025)` vs `2026 Contemporary Post-Fire State`.
3. Validate the JSON brief with [validate_style_brief.py](./scripts/validate_style_brief.py) and register it in `reference_boards/manifest.json` and `Documentation/REFERENCE_CATALOG.md`.
