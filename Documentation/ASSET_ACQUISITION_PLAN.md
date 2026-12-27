# GTA Kathmandu — Curated Asset Acquisition Plan (Batch 1)

**Date:** `2026-12-27`  
**Pipeline Rule:** Needs -> Shortlist (`AssetLibrary/Research/asset_shortlist.json`) -> `ktm-asset-license-auditor` -> `ktm-asset-download-manager` -> `AssetLibrary/Raw/` + SHA-256 -> `AssetLibrary/Staging/` -> Integration + QA -> Stop-and-Report Gate before any mass expansion.

---

## Batch 1 Focus (High Visual/Audio ROI, Zero Risk to Locked Geography & Physics)

1. **Category A — Sky HDRIs (`Poly Haven CC0 1.0`, 2K–4K `.hdr` / `.exr`):**
   - `Clear Morning / Valley Sun`: e.g., `kloofendal_48d_partly_cloudy_puresky` or `kloppenheim_06_puresky` (clean bright Himalayan daylight + crisp blue sky)
   - `Overcast / Monsoon`: e.g., `overcast_soil_puresky` or `kiara_9_dusk` / `pretoria_gardens` (soft diffused overcast sky for Monsoon Rainstorm & Wet Post-Rain without whiteout blowout!)
   - `Golden Hour Sunset`: warm low-elevation sunset HDRI
   - `Nighttime Urban + TIA`: clean clear night HDRI for subtle moonlight/specular glass reflections without lifting ambient shadow blacks
   - **Integration Target:** Bake crisp PMREM cubemaps in `web_twin/main.js` `applyWeather()` (combining physical `THREE.Sky` atmospheric sun disc + dynamic fog with real HDRI reflection environment!) and store original `.hdr`/`.exr` inside `AssetLibrary/Raw/Skies/` for UE5 `HDRIBackdrop` / `SkyLight`.

2. **Category C — High-Detail Scanned PBR Texture Sets (`Poly Haven` & `ambientCG`, `CC0 1.0`, 2K runtime / 2K–4K raw):**
   - **Corrugated Steel / Shop Shutters** (`corrugated_iron` / `Metal0xx` — replaces procedural shutter shading on Baneshwor/Koteshwor shopfronts & TIA hangars!)
   - **Weathered Poured Concrete / Retaining Walls** (`concrete_wall_008` / `concrete_floor_worn` — upgrades flyover box girders, dividers, TIA concrete aprons & parking decks!)
   - **Carved / Weathered Timber Planks** (`wood_planks` / `bark_brown` — upgrades Newari *jhyal* struts, Pashupatinath timber, and market stalls!)
   - **River Stones & Valley Gravel** (`river_small_rocks` / `gravel_concrete` — upgrades Bagmati, Dhobi Khola, Manohara embankments & TIA turf/gravel flanks!)
   - **Upgrade existing `1K` Poly Haven packs** (`asphalt_02`, `brick_4`, `damaged_plaster`, `brick_pavement_02`) to crisp **`2K`** where beneficial on close-range driving/walking cameras.

3. **Category B — Curated 3D Street & Riverbank Props (`Poly Haven CC0 1.0` glTF/GLB):**
   - Natural **River Rocks / Boulders**, **Wooden Barrels / Potted Urban Planters**, and **Park Stone Lanterns / Furniture** for Bagmati banks, Maitighar Mandala, and Tinkune Park.

4. **Category D — Audio & Soundscapes (`CC0` / Explicit `CC-BY` Game-Cleared WAV/OGG):**
   - Query clean, API-accessible `CC0` / open-license audio sources (e.g., Wikimedia Commons `CC0` / `PD` / `CC-BY` verified SFX or OpenGameArt `CC0` packs — NO account-bypass, NO Freesound scraping if login-gated!):
     * Rainstorm ambient loop
     * Flowing river water (Bagmati / Arya Ghat)
     * Urban crowd/bazaar murmur
     * Concrete footsteps & metallic bell chime
   - Record exact sample rate, channels, duration, SHA-256, and attribution before wiring cleanly into `KathmanduAmbientAudio.js`.

5. **Owner Approval Queue (Blocked/Gated — Will NOT Auto-Download):**
   - Any paid/EULA-gated **Epic Fab** megascans or **Mixamo / Adobe** character mocap packs requiring user account sign-in will be logged cleanly under `OWNER_APPROVAL_REQUIRED` in `asset_manifest.json` and `asset_shortlist.json`.
