---
name: ktm-hero-landmark-builder
description: >-
  Constructs museum-grade 1:1 Blender MCP and UE5 Nanite + UCX collision hero
  monuments for TIA, Pashupatinath, Bijulibazar 51.5 m Arch Bridge, Tinkune
  85 m Bagmati Bridge, BICC (Era Toggle), Babar Mahal Revisited, Singha Durbar,
  Maitighar Mandala, Rani Pokhari (180x140 m), and Ghantaghar (15 m). Do not use
  for generic modular city blocks (use ktm-architectural-asset-factory) or
  terrain/DEM grids (use ktm-geospatial-world-builder).
---

# Kathmandu Hero Landmark Builder

## Reference Specs & Coordinate Truth
- Load dimensional briefs from [hero_specs.json](./references/hero_specs.json) and world-space UE5 coordinates from [verified_landmarks.json](../../../../references/verified_landmarks.json).
- Tag any unverified secondary architectural detail `APPROXIMATE` in asset metadata.

## Mandatory Build Standards
1. **Nanite + UCX Collision:**
   - Every hero monument exports with high-detail Nanite render geometry and explicit `UCX_<MeshName>` convex collision hulls (never rely on complex-as-simple per-poly collision on high-tri Nanite meshes).
2. **Era Toggle Data Layers (`BICC` & `Singha Durbar`):**
   - Author two distinct static mesh / material sets assigned to:
     - `DL_Era_Classic_PreSept2025` **(Default)** — intact parliamentary dome/corridors and Singha Durbar wings.
     - `DL_Era_2026_PostFire` — authentic 2026 post-fire damaged wing/facade state.
3. **Cultural Respect (`Pashupatinath` & `Arya Ghat`):**
   - Model the pagoda, gilded roofs, and Bagmati stone ghats with dignity.
   - Add navigation-blocking volumes over the restricted inner sanctum and Arya Ghat cremation platforms so player routing stays on public walkways and eastern Bagmati viewing terraces.
4. **Structural Dimensions:**
   - **Bijulibazar Twin Arch Bridge:** `51.5 m` arch span across Dhobi Khola; steel tie-rods & deck approaches aligned to LHT lanes.
   - **Tinkune Bagmati Bridge:** `85.0 m` signature network-arch / multi-span bridge geometry.
   - **Rani Pokhari:** `180 m × 140 m` stepped brick reservoir + Balgopaleshwar temple on central causeway.
   - **Ghantaghar:** `15 m` primary clock-tower structural body (tagged with spire `APPROXIMATE` proportions where field survey pending).
