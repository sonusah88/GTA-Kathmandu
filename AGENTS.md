# AGENTS.md — GTA Kathmandu Studio Constitution (UE 5.8)

**Project:** *GTA Kathmandu: Phase 1 Real-World Digital Twin* — 100% original IP, geographically exact 1:1 open-world game covering **26.76 km²** of Kathmandu, Nepal.  
**Priority Order:** (1) Real Kathmandu Geography -> (2) AAA Unreal Engine 5.8 Visuals -> (3) Gameplay.  
**IP Firewall:** Never copy Rockstar Games copyrighted assets, characters, code, branding, music, maps, or proprietary files.

---

## 1. Single Geospatial Truth (`EPSG:32645`)
- Every terrain tile, road, bridge, building footprint, and landmark MUST derive from **WGS 84** projected to **UTM Zone 45N (`EPSG:32645`)**.
- **Locked World Origin `(0, 0, 0)` = New Baneshwor Chowk:**
  - Latitude: `27.69034` | Longitude: `85.33590` | Elevation: `1308.0 m AMSL`
  - UTM Zone 45N: `E = 335902.95 m`, `N = 3064008.09 m`
- Never alter, drift, or re-center this locked origin.

## 2. UE5 Coordinate Axis Formula (`1 UE unit = 1 cm`)
- Convert local UTM meter offsets `(dE, dN, dZ)` relative to the locked origin into Unreal Engine 5 left-handed centimeters (`+X = East`, `+Y = South`, `+Z = Up`, aligned with `CesiumGeoreference`) **exclusively** via `scripts/gis/utm_to_ue5.py`:
  - `UE_X = +dE * 100.0`
  - `UE_Y = -dN * 100.0`
  - `UE_Z = +dZ * 100.0`

## 3. World Partition Grid
- **Extent:** `5.86 km × 4.56 km` (`26.76 km²`)
- **Cell Size:** `256 m × 256 m` (`23 × 18 = 414` cells)
- **Streaming:** `768 m` loading range (~28 active cells at runtime), 3-tier HLODs.

## 4. Left-Hand Traffic (LHT) & RHD Vehicles
- Nepal drives on the **left**.
- All `ChaosVehicles` MUST use **Right-Hand Drive (RHD)** cockpits and driver positions.
- All `ZoneGraph` and `MassTraffic` lanes MUST orient to **LHT** flow, including roundabouts (Maitighar Mandala, Tinkune, New Baneshwor) clockwise circulation.

## 5. Legal Data Compliance (Google Maps Platform ToS §3.2.3)
- Google Street View (live in Nepal since Aug 15, 2025) and Google Maps/Earth may **ONLY** be inspected visually via `/browser` to author observational JSON style briefs.
- **Strictly Forbidden:** Scraping, caching, bulk-downloading, or extracting Google tiles, Street View panoramas, or photogrammetry into offline textures, meshes, or `gis_data/`.
- All editable geometry & base data MUST originate from **OpenStreetMap (Kathmandu Living Labs, ODbL)**, **Copernicus/ALOS DEMs**, **CC0 Poly Haven** textures, legal ground-level scans, or original Blender meshes, logged in `Documentation/LICENSE_REGISTER.md`.

## 6. Drone Law Compliance (Nepal CAAN & Ministry of Home Affairs)
- Unauthorized drone operations are strictly prohibited within **5 km of Tribhuvan International Airport (TIA)** and **1,000 m of Singha Durbar, Maitighar Mandala, and Pashupatinath Temple**.
- Never generate scripts, tasks, or capture plans requesting unauthorized drone flights. Use permitted datasets or legal ground-level smartphone/360° walks only.

## 7. Cultural Respect at Heritage Sites
- Model **Pashupatinath Temple** and **Arya Ghat** with cultural dignity.
- Route player exploration strictly along public walkways and eastern Bagmati viewing terraces; never stage combat, stunts, or disrespectful gameplay inside the restricted inner sanctum or on cremation platforms.

## 8. Explicit Era Toggle
- Support two explicit world data-layer states for **BICC Federal Parliament** and affected **Singha Durbar** sections:
  1. `Classic Intact (Pre-Sept 2025)` **(Default)**
  2. `2026 Contemporary Post-Fire State`

## 9. Source Control, Honesty & Context Discipline
- Commit clean Git / Git LFS checkpoints before batch UE5 or Blender MCP runs.
- Never invent measurements, coordinates, or tool results: explicitly tag unverified secondary details `APPROXIMATE`.
- Keep combined always-on rules lean (under Antigravity's 20,000-token rules budget).
