# Data Sources Registry

All geometry, elevation, and reference datasets trace to verified legal sources recorded below and in [LICENSE_REGISTER.md](file:///mnt/F22E7F652E7F21B1/gta2/Documentation/LICENSE_REGISTER.md).

## Ingested Milestone 1 (Part 3A) Primary Sources
1. **OpenStreetMap / Kathmandu Living Labs (Overpass API):**
   - **URL:** `https://overpass-api.de/api/interpreter` (via `osmnx 2.2.0`)
   - **Download UTC:** `2026-12-26T15:25:20Z`
   - **BBox (WGS 84):** `[27.674, 85.310, 27.716, 85.370]`, clipped & projected to `EPSG:32645` (`[333300, 3062200, 339188, 3066808]`)
   - **Extracted Counts:** `5,845` road splines (`98` bridge features), `64` waterways/waterbodies, `521` parks/stadium/aeroway features, `68,674` building footprints.
2. **Copernicus DEM GLO-30 (30 m, Tile `N27_00_E085_00`):**
   - **URL:** `https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N27_00_E085_00_DEM/Copernicus_DSM_COG_10_N27_00_E085_00_DEM.tif`
   - **Download UTC:** `2026-12-26T15:24:36Z`
   - **Projection & Output:** Bilinearly resampled & reprojected via `rasterio 1.5.2` (`GDAL 3.12.2`) to `EPSG:32645` at `1.0 m/px` (`5888 × 4608` px = `23 × 18` World Partition cells @ `256 m`).
   - **Measured Elevation Range:** `1273.835 m` to `1356.349 m` AMSL (mean `1305.961 m`).
3. **Google Street View / Maps (Visual Browser Inspection Only):** Pending Part 4 (`/browser` ToS §3.2.3 observational JSON style briefs only; zero cached tiles).
4. **Original Blender Meshes & Legal Ground Captures:** Pending Part 4+ under CAAN drone NFZ compliance.
