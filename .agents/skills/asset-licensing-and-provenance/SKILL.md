---
name: asset-licensing-and-provenance
description: >-
  Audits dataset and asset licenses (OSM ODbL, Copernicus/ALOS, CC0 Poly Haven,
  SIL OFL fonts, original IP) and maintains Documentation/DATA_SOURCES.md,
  Documentation/LICENSE_REGISTER.md, and Documentation/REFERENCE_CATALOG.md. Do
  not use for UE5 rendering FPS or VRAM optimization (use
  ktm-visual-qa-and-optimization).
---

# Asset Licensing & Provenance

## Non-Negotiable IP & Provenance Policy
1. **Zero Rockstar / Third-Party Game IP:** Never import textures, meshes, audio, scripts, or naming from copyrighted games.
2. **Permitted Base Sources:**
   - OpenStreetMap / Kathmandu Living Labs (`ODbL` — attribution required in `LICENSE_REGISTER.md` and end credits).
   - Copernicus GLO-30 / ALOS World 3D DEMs (official distribution licenses).
   - CC0 textures/HDRIs (Poly Haven, AmbientCG).
   - SIL Open Font License (`Noto Sans Devanagari`, `Noto Serif Devanagari`).
   - Original Blender meshes and legal ground-level captures.

## Audit Workflow
1. Before committing or importing any dataset into `gis_data/` or `UEProject/Content/`, record a row in `Documentation/LICENSE_REGISTER.md` with all 9 required columns:
   `Source | Publisher | Download Date | Coverage | License | Permitted Usage | Attribution | Limitations | Processing`.
2. Ensure the dataset ID also exists in `gis_data/manifest.json` or `reference_boards/manifest.json` and `Documentation/DATA_SOURCES.md`.
3. Run [audit_license_register.py](./scripts/audit_license_register.py) to confirm zero unlogged datasets and zero unattributed ODbL/CC-BY dependencies.
