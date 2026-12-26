---
name: ktm-photogrammetry-3dgs-pipeline
description: >-
  Enforces Nepal CAAN 5 km (TIA) and 1,000 m (Singha Durbar, Maitighar,
  Pashupatinath) drone No-Fly Zones and processes legal ground-level smartphone
  or 360-degree capture walks via RealityScan or 3DGS (PostShot, SuperSplat,
  Luma/XV3DGS UE plugin with shadow-catcher proxies). Do not use for OSM
  extrusion or DEM terrain generation (use ktm-geospatial-world-builder).
---

# Kathmandu Photogrammetry & 3DGS Pipeline

## CAAN & MoHA Drone Law Gate
- Unauthorized UAV/drone flights are **strictly illegal** within:
  - **5,000 m** of Tribhuvan International Airport (TIA ARP `27.69715, 85.35792`).
  - **1,000 m** of Singha Durbar (`27.69718, 85.32479`), Maitighar Mandala (`27.69450, 85.32035`), and Pashupatinath Temple (`27.71070, 85.34807`).
- Run [check_caan_nfz.py](./scripts/check_caan_nfz.py) before logging any capture plan. Never accept or generate unauthorized drone capture requests.

## Legal Ground-Level Capture & Processing SOP
1. **Field Capture (Ground-Only):**
   - Walk public sidewalks / heritage viewing terraces with smartphone or 360° camera at `70–80%` frame overlap under overcast diffuse lighting (minimizing harsh cast shadows).
   - Respect cultural boundaries at Pashupatinath inner sanctum and Arya Ghat cremation platforms.
2. **Photogrammetry Route (RealityScan):**
   - Align frames, mask moving vehicles/pedestrians, export decimated high-poly + baked PBR textures (`2K–4K` max for 6 GB VRAM budget), and anchor pivot in `EPSG:32645` via `utm_to_ue5.py`.
3. **3D Gaussian Splatting (3DGS) Route:**
   - Train in **PostShot**, prune/compress `70–90%` in **SuperSplat** (`.ply`/`.splat`), import via **Luma** or **XV3DGS** UE5 plugin.
   - Pair every 3DGS hero prop with a simplified invisible **shadow-catcher & collision proxy mesh** so Lumen shadows and Chaos Vehicle collisions work accurately.
