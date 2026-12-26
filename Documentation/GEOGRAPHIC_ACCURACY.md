# Geographic Accuracy Ledger

## Locked Reference Frame
- **CRS:** WGS 84 / UTM Zone 45N (`EPSG:32645`)
- **World Origin `(0, 0, 0)`:** New Baneshwor Chowk
  - Latitude: `27.69034° N`
  - Longitude: `85.33590° E`
  - Elevation: `1308.0 m AMSL`
  - UTM Easting: `335902.95 m`
  - UTM Northing: `3064008.09 m`
- **UE5 Transform (`scripts/gis/utm_to_ue5.py`):**
  - `UE_X = +dE * 100` (East in cm)
  - `UE_Y = -dN * 100` (South in cm)
  - `UE_Z = +dZ * 100` (Up in cm)

## Accuracy Targets & Measurements

| Feature / Landmark | Target Tolerance | Measured Error | Verification Method | Status |
| :--- | :--- | :--- | :--- | :--- |
| World Origin (New Baneshwor Chowk) | `0.00 m` | `Pending M1` | `utm_to_ue5.py` + UE5 World Check | Pending |
| TIA Runway (02/20) Elevation & Alignment | `<= 0.50 m` | `Pending M1/M3` | DEM & OSM alignment audit | Pending |
| Major Landmarks (BICC, Singha Durbar, Maitighar, Pashupatinath) | `<= 1.00 m` | `Pending M3` | UTM centroid vs UE5 actor transform | Pending |
| Road Centerlines & Chowks | `<= 1.50 m` | `Pending M2` | OSM `EPSG:32645` overlay check | Pending |
