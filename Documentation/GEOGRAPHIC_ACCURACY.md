# Geographic Accuracy Ledger

## Locked Reference Frame
- **CRS:** WGS 84 / UTM Zone 45N (`EPSG:32645`)
- **World Origin `(0, 0, 0)`:** New Baneshwor Chowk (`Lat 27.69034° N`, `Lon 85.33590° E`, `Elev 1308.0 m AMSL`, `UTM E = 335902.95 m`, `N = 3064008.09 m`)
- **UE5 Transform (`scripts/gis/utm_to_ue5.py`):** `UE_X = +dE * 100`, `UE_Y = -dN * 100`, `UE_Z = +dZ * 100`
- **Part 3A Status:** Offline GIS projection & residual audit **PASS** (`max_roundtrip_err_m = 0.0` m).  
- **Part 3B Status (Live UE5 Landscape Import, PIE Pawn Drive & HighResShot):** **`PENDING_UE5_LAUNCH`** (requires UE 5.8 + MCP servers online).

## Real Measured GIS Audit (Part 3A — Copernicus GLO-30 + OSM `EPSG:32645`)
- **DEM Grid:** `5888 × 4608` px @ `1.0 m/px` (`23 × 18 = 414` World Partition cells of `256 m`), `1273.835 m .. 1356.349 m AMSL` (mean `1305.961 m`).
- **TIA Runway `02/20` (OSM `340948564` + displaced thresholds `1453500826`/`1453500827`):** Raw GLO-30 spans `1313.44 m` (SW) to `1336.24 m` (NE) over `2756.1 m` (`0.827%` raw DSM slope). Part 3B (`import_milestone1_world.py`) grades RWY `02/20` to `1316.9 m .. 1339.5 m` (`1.2%` uphill northward) within `<= 0.50 m`.

| # | Landmark | UTM E / N (`EPSG:32645`) | Ref Elev (m) | GLO-30 DEM (m) | UTM↔UE5 RT Err | Nearest OSM Road (m) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Koteshwor Chowk | `337217.9 / 3062685.0` | `1320.0` | `1308.84` | `0.00 m` | `1.34` (`footway`) |
| 2 | Tinkune Park (`120031045`) | `337147.9 / 3063421.8` | `1300.0` | `1292.00` | `0.00 m` | `49.53` (`footway`) |
| 3 | New Baneshwor Chowk (Origin) | `335902.95 / 3064008.09` | `1308.0` | `1308.37` | `0.00 m` | `0.01` (`भक्तथापा रोड`) |
| 4 | Federal Parliament (BICC) | `336054.0 / 3063944.0` | `1308.0` | `1313.66` | `0.00 m` | `49.72` (`service`) |
| 5 | Bijulibazar Twin Arch Bridge | `335285.5 / 3064232.5` | `1298.0` | `1295.35` | `0.00 m` | `0.53` (`भक्तथापा रोड`) |
| 6 | Babar Mahal Revisited | `334630.0 / 3064479.7` | `1295.0` | `1292.37` | `0.00 m` | `10.66` (`footway`) |
| 7 | Maitighar Mandala | `334375.6 / 3064489.8` | `1290.0` | `1286.97` | `0.00 m` | `22.04` (`trunk`) |
| 8 | Singha Durbar | `334817.5 / 3064780.8` | `1310.0` | `1292.47` | `0.00 m` | `0.87` (`service`) |
| 9 | Ratna Park | `333888.1 / 3065775.3` | `1300.0` | `1298.78` | `0.00 m` | `6.33` (`path`) |
| 10 | Rani Pokhari | `333912.6 / 3065975.6` | `1302.0` | `1296.50` | `0.00 m` | `14.05` (`footway`) |
| 11 | Old Baneshwor Chowk | `336426.5 / 3065382.9` | `1318.0` | `1316.47` | `0.00 m` | `7.76` (`बत्तीसपुतली मार्ग`) |
| 12 | Sinamangal & TIA Gate | `337800.9 / 3064526.7` | `1320.0` | `1317.64` | `0.00 m` | `0.04` (`Kathmandu Ringroad`) |
| 13 | Tribhuvan Int'l Airport (VNKT) | `338084.7 / 3064733.5` | `1339.5` | `1331.35` | `0.00 m` | `17.59` (`service`) |
| 14 | Gaushala Chowk | `336673.0 / 3065959.2` | `1330.0` | `1322.72` | `0.00 m` | `0.34` (`Kathmandu Ringroad`) |
| 15 | Pashupatinath Complex | `337133.5 / 3066247.8` | `1313.0` | `1315.46` | `0.00 m` | `0.69` (`footway`) |

## Sequential Corridor UTM Leg Distances (Verified)
- `koteshwor_chowk -> tinkune_park`: `740.12 m` (expected `740.0 m`, delta `0.12 m`)
- `tinkune_park -> new_baneshwor`: `1376.09 m` (expected `1376.0 m`, delta `0.09 m`)
- `new_baneshwor -> bijulibazar_bridge`: `656.97 m` (expected `657.0 m`, delta `0.03 m`)
- `bijulibazar_bridge -> babar_mahal_revisited`: `700.56 m` (expected `701.0 m`, delta `0.44 m`)
- `babar_mahal_revisited -> maitighar_mandala`: `254.60 m` (expected `255.0 m`, delta `0.40 m`)
- `maitighar_mandala -> ratna_park`: `1374.83 m` (expected `1375.0 m`, delta `0.17 m`)
- `tinkune_park -> sinamangal_tia_gate`: `1283.44 m` (expected `1283.0 m`, delta `0.44 m`)
- `sinamangal_tia_gate -> gaushala_chowk`: `1823.24 m` (expected `1823.0 m`, delta `0.24 m`)
- `gaushala_chowk -> pashupatinath_complex`: `543.46 m` (expected `543.0 m`, delta `0.46 m`)
