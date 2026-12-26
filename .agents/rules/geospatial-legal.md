---
trigger: model_decision
description: >-
  Apply when ingesting GIS/DEM/OSM datasets, writing coordinate scripts, inspecting
  Google Maps or Street View, planning reference capture, or updating Documentation/LICENSE_REGISTER.md.
---

# Geospatial Truth & Legal Compliance (`geospatial-legal`)

## 1. Locked Geospatial CRS & Origin
- **Projected CRS:** `EPSG:32645` (WGS 84 / UTM Zone 45N).
- **World Origin `(0, 0, 0)`:** New Baneshwor Chowk (`Lat 27.69034`, `Lon 85.33590`, `Elev 1308.0 m AMSL`, `E = 335902.95 m`, `N = 3064008.09 m`).
- **UE5 Transform:** Always use `scripts/gis/utm_to_ue5.py` (`UE_X = +dE * 100`, `UE_Y = -dN * 100`, `UE_Z = +dZ * 100`).
- Tag any unverified secondary height, width, or metadata field explicitly as `APPROXIMATE`.

## 2. Google Maps Platform ToS §3.2.3 Gate
- Google Street View (live in Nepal since Aug 15, 2025) and Google Maps/Earth are permitted **ONLY** for live visual inspection via `/browser` to produce observational JSON style briefs (palette, signage typography, façade proportions, road lane count).
- **Prohibited:** Automated HTTP scraping, tile ripping, Street View panorama downloading, `maps.googleapis.com` / `earth.google.com` caching, or converting Google imagery into project textures or meshes.

## 3. OpenStreetMap & Attribution (`ODbL`)
- Use OpenStreetMap / Kathmandu Living Labs (KLL) extracts (`ODbL`) and Copernicus/ALOS DEMs as the legal base geometry layer.
- Every dataset placed in `gis_data/` or `UEProject/` MUST have a completed row in `Documentation/LICENSE_REGISTER.md` (Source, Publisher, Download Date, Coverage, License, Permitted Usage, Attribution, Limitations, Processing) and an entry in `gis_data/manifest.json`.
- Never commit raw large rasters or PBF archives to Git (keep them ignored via `.gitignore` and tracked via manifests).

## 4. Nepal CAAN & MoHA Drone No-Fly Zone Gate
- Unauthorized drones are strictly illegal within **5 km** of Tribhuvan International Airport (TIA) and **1,000 m** of Singha Durbar, Maitighar Mandala, and Pashupatinath Temple.
- Reject any plan, script, or subagent instruction that schedules or relies on unauthorized drone capture. Use legal ground-level photography/360° walks or authorized open DEMs only.
