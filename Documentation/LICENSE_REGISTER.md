# License Register

Every external dataset, texture pack, or asset ingested into the project is logged below prior to UE5/Blender import.

| Source | Publisher | Download Date | Coverage | License | Permitted Usage | Attribution | Limitations | Processing |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Copernicus DEM GLO-30 (N27 E085)** | European Space Agency (ESA) / Sinergise (AWS Open Data) | `2026-12-26` | Kathmandu Phase 1 `[27.674, 85.310, 27.716, 85.370]` | Copernicus DEM License (Free & Open, commercial permitted) | Terrain heightmap & elevation sampling | `© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA` | 30 m native posting; DSM includes urban canopy/rooftop bias; requires local grading on TIA RWY 02/20 | Window-read COG via `rasterio`, bilinearly reprojected to `EPSG:32645` (`1 m/px`, `5888×4608`) -> `ktm_phase1_dem_utm45n.tif`, `.png`, `.r16` |
| **OpenStreetMap / Kathmandu Living Labs Vector Extract** | OpenStreetMap Contributors / KLL | `2026-12-26` | Kathmandu Phase 1 `[27.674, 85.310, 27.716, 85.370]` | Open Database License (`ODbL 1.0`) | Road splines, bridges, waterways, parks, aeroway, building footprints | `© OpenStreetMap contributors (ODbL)` | Building `height` tags sparse (fallback `levels*3.2m` or `9.6m` tagged `APPROXIMATE`) | Downloaded via `osmnx 2.2.0`, reprojected to `EPSG:32645`, sampled against DEM, converted to UE5 cm via `utm_to_ue5.py` |
