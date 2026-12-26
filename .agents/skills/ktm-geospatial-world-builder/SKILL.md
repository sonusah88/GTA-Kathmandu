---
name: ktm-geospatial-world-builder
description: >-
  Ingests OSM/KLL vectors and Copernicus/ALOS DEMs into EPSG:32645, builds the
  23x18 UE5.8 World Partition landscape (414 cells), carves Bagmati/Manohara/Dhobi
  Khola riverbeds, grades TIA's 1.2% runway, and drives PCG road splines. Do not
  use for bespoke hero monuments (use ktm-hero-landmark-builder) or ground
  photogrammetry/3DGS scans (use ktm-photogrammetry-3dgs-pipeline).
---

# Kathmandu Geospatial World Builder

## Locked Reference Frame
- **CRS:** WGS 84 / UTM Zone 45N (`EPSG:32645`)
- **World Origin `(0, 0, 0)`:** New Baneshwor Chowk (`27.69034, 85.33590`, `1308.0 m AMSL`, `E=335902.95 m`, `N=3064008.09 m`).
- **UE5 Transform:** Always invoke [utm_to_ue5.py](../../../../scripts/gis/utm_to_ue5.py) (`UE_X = +dE * 100`, `UE_Y = -dN * 100`, `UE_Z = +dZ * 100`).
- **Anchor Table:** Reference [verified_landmarks.json](../../../../references/verified_landmarks.json) for all 15 Phase 1 anchors and 9 sequential corridor legs.

## Workflow SOP
1. **DEM Ingestion & Tile Prep**
   - Reproject Copernicus GLO-30 / ALOS 30 m DEMs to `EPSG:32645` (`1 m/px` bilinear/cubic resample for UE5 Landscape heightmap tiles).
   - Log the DEM download and processing steps in `gis_data/manifest.json` and `Documentation/LICENSE_REGISTER.md` before import.
2. **World Partition Grid Setup (`26.76 km²`)**
   - Configure UE 5.8 World Partition for `5.86 km × 4.56 km`, `256 m × 256 m` cells (`23 cols × 18 rows = 414 cells`), `768 m` loading range (~28 active cells), 3-tier HLODs.
   - Align `CesiumGeoreference` to New Baneshwor Chowk (`27.69034, 85.33590, 1308.0`).
3. **Hydrology & Airport Grading**
   - Carve Bagmati, Manohara, and Dhobi Khola river channels using OSM `waterway` polygons and smoothed thalweg profiles; preserve bridge abutment elevations (`Bijulibazar`, `Tinkune`).
   - Grade Tribhuvan International Airport (VNKT) Runway `02/20` along its authentic `1.2%` longitudinal slope (`tolerance <= 0.5 m`).
4. **PCG Spline & Footprint Extrusion**
   - Extract OSM/KLL `highway` splines and `building` footprints in `EPSG:32645` and convert vertices via `utm_to_ue5.py`.
   - Drive PCG graphs per `256 m` cell batch so non-overlapping workers never touch shared cells.
5. **Residual Validation**
   - Run [validate_landmark_residuals.py](./scripts/validate_landmark_residuals.py) on exported UE5 actor transforms to enforce `<= 1.0 m` landmark residuals and `<= 0.5 m` TIA runway residuals.
