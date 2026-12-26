# Specification Conflict Audit — GTA Kathmandu

**Version:** 1.0 (Master Control Addendum v3.0 Audit)  
**Date:** `2026-12-26`  
**Baseline Git Commit:** `b9af9e03facf9580648a9508d311be81a2acfdda` (plus uncommitted `web_twin/` prototype)  
**Status:** **PARTIAL BLOCKERS IDENTIFIED** — precision geometry & UE5 imports must resolve or accept explicit `APPROXIMATE` / `BLOCKED` controls below.

---

## 1. TIA Runway 02/20 Slope Arithmetic Conflict (`CONFLICT-01` — `BLOCKED`)
- **Claimed in Spec (Part 3 / Part 7):** Runway `02/20` length = `3,350 m`, RWY 02 THR = `1,316.9 m`, RWY 20 THR = `1,339.5 m`, slope = `1.2%` uphill northward.
- **Observed Arithmetic Discrepancy:** `(1,339.5 - 1,316.9) / 3,350 = 22.6 / 3,350 = 0.6746%` (~`0.675%`), **NOT** `1.2%` (a `1.2%` average grade over `3,350 m` requires `40.2 m` elevation rise). Additionally, raw Copernicus GLO-30 sampling (`gis_data/milestone1_validation_report.json`, Evidence Class B/C) measured `1,313.44 m` (SW) to `1,336.24 m` (NE) over `2,756.1 m` (`0.827%`).
- **Evidence & Status:** `DISPUTED` (`Evidence Class D` prompt figures vs `Class B` GLO-30 DSM). Precision runway grading is **BLOCKED** until verified against authoritative **Nepal AIP VNKT AD 2.12** (`Evidence Class A`).

## 2. Landmark Count vs Atomic Control Points (`CONFLICT-02` — `OPEN`)
- **Conflict:** `references/verified_landmarks.json` currently stores `15` top-level rows, while rows `9, 10, 12, 13` bundle `5` distinct sub-anchors (`tundikhel`, `ghantaghar`, `caan_hq`, `tia_intl_terminal`, `tia_domestic_parking`), and `m4_megastructures_audit.json` adds `tia_domestic_terminal_160m_se` (`21` physical control points total).
- **Resolution:** Refactor `references/verified_landmarks.json` into atomic unique IDs (`GEO-002`) with a `parent_district_id` grouping field, reporting exact atomic point counts (`20–21`) separately from district summaries.

## 3. Coordinate Math vs Survey Positional Accuracy (`CONFLICT-03` — `CORROBORATED` / `APPROXIMATE`)
- **Audit Method:** Reprojected all `15` WGS84 pairs in `references/verified_landmarks.json` via `pyproj 3.8.0` (`EPSG:4326 -> EPSG:32645`, `always_xy=True`).
- **Measured Discrepancies (Supplied UTM vs `pyproj`):**
  - Minimum delta: `0.001 m` (`new_baneshwor`), `0.006 m` (`bicc_parliament`).
  - Maximum delta: `0.058 m` (`tinkune_park`, `rani_pokhari`), `0.053 m` (`gaushala_chowk`), `0.051 m` (`babar_mahal_revisited`).
- **Control:** Round-trip `0.000 m` error (`utm_to_ue5.py`) verifies arithmetic consistency only (`Evidence Class E`), **not** 1:1 survey positional truth (`Evidence Class D` input coordinates). Store numerical round-trip error, `pyproj` delta, source positional uncertainty, and vertical datum uncertainty as separate fields.

## 4. Bounding-Box vs World-Size Reconciliation (`CONFLICT-04` — `VERIFIED` WITH CLIPPING)
- **Supplied Geographic BBox (`[27.674, 85.310, 27.716, 85.370]`):** Projects via `pyproj` to `SW=(333323.71, 3062232.41)` .. `NE=(339303.69, 3066806.18)` = **`5,980.0 m × 4,573.8 m` (`27.35 km²`)**.
- **Prompt Map Extent:** Quoted `5.86 km × 4.56 km` (`26.76 km²`, note `5.86 × 4.56 = 26.7216 km²`).
- **Selected World Partition Grid (`gis_data/metadata/phase1_extent.json`):** `23 × 18` cells @ `256 m` = **`5,888.0 m × 4,608.0 m` (`27.13 km²`)**, UTM `[333300.0, 3062200.0]` to `[339188.0, 3066808.0]`. Intentionally clips `115.69 m` on the far-east buffer (`339188..339303.69`, outside TIA/all landmarks).

## 5. Straight-Line vs Routed Road-Network Distances (`CONFLICT-05` — `VERIFIED`)
- Straight-line Euclidean UTM distances (`GEOGRAPHIC_ACCURACY.md`, e.g., `tinkune -> new_baneshwor = 1376.09 m`, `maitighar -> ratna_park = 1374.83 m`) differ substantially from real OSM routed road distances (`m3_corridor_partition_report.json`: `1548.1 m` and `1555.6 m` respectively). Both metrics are stored in separate fields and never interchanged.

## 6. Airport Operational States & Planned Infrastructure (`CONFLICT-06` — `OPEN`)
- **Conflict:** Part 7 lists `ADB-planned 1,140 m Code E taxiway`, `17` international stands, `17–35` domestic stands, and `13–17` helipads alongside existing facilities without separating `AS_BUILT_CURRENT`, `UNDER_CONSTRUCTION`, `PLANNED`, and `HISTORICAL` states, nor distinguishing true bearing (`022°/202°`) from magnetic runway designation (`02/20`, magnetic variation epoch unrecorded).
- **Resolution:** Separate state tags in `m4_megastructures_audit.json` and verify against current Nepal AIP VNKT before UE5 asset authoring.

## 7. Landmark & Bridge Dimensions (`CONFLICT-07` — `APPROXIMATE`)
- Dimensions such as Bijulibazar (`51.5 m` span, `12.0 m` per deck, `10.0 m` rise), Tinkune Bagmati (`85.0 m` span), Rani Pokhari (`180 × 140 m`), Ghantaghar (`15 m`), Pashupatinath pagoda (`23.7 m`), and BICC fountain (`24 m`) are currently `Evidence Class D` candidate specs (`APPROXIMATE`) until corroborated against engineering drawings or official heritage/municipal records (`Evidence Class A/B`).

## 8. Time-Sensitive Building Conditions (`CONFLICT-08` — `DISPUTED` / `UNVERIFIED`)
- The `Classic Intact (Pre-Sept 2025)` vs `2026 Post-Fire Damaged State` variants for BICC and Singha Durbar (`EraToggleLandmarkActor`) currently rely on prompt assertions (`Evidence Class D`). Do not label either state current or fire-damaged without corroborating dated official/news evidence (`Evidence Class A/C`) recording event date and access date.

## 9. OSM Object Identifiers (`CONFLICT-09` — `VERIFIED` WITH RISK)
- OSM way IDs (e.g., Tinkune Park `way/120031045`, TIA Runway `340948564`) were observed in the `2026-12-26` Overpass extract (`ODbL 1.0`, `Evidence Class B`), but OSM IDs are not guaranteed immutable across upstream edits; future scripts must query by spatial geometry + tags and record changeset/timestamp.

## 10. DEM Resolution & Vertical Datum (`CONFLICT-10` — `CORROBORATED` / `APPROXIMATE`)
- `ktm_phase1_dem_utm45n.tif` resamples 30 m native Copernicus GLO-30 DSM (`EGM2008` orthometric datum, `Evidence Class B`) to `1.0 m/px`. Measured deltas against supplied spot elevations range from `-17.53 m` (Singha Durbar) to `+5.66 m` (BICC). Resampling does **not** yield 1 m terrain accuracy; precision civil features require higher-resolution elevation control.

## 11. Drone Permissions (`CONFLICT-11` — `CORROBORATED`)
- The prompt's blanket `5 km` (TIA) and `1,000 m` (heritage/civic) radii are conservative heuristics (`Evidence Class D`), not a substitute for current CAAN UAS regulations, ATC clearance, and site-owner permits. Default policy: **zero UAV/drone capture** unless verified written permits are logged; use legal ground-level capture or open datasets only.

## 12. User-Supplied Overview Image (`CONFLICT-12` — `UNKNOWN`)
- No user-supplied Kathmandu overview image file exists in the repository. Any future user-supplied image must be logged as `USER_SUPPLIED_ORIGIN_UNKNOWN` for qualitative visual reference only (never traced/georeferenced/redistributed without verified licence).
