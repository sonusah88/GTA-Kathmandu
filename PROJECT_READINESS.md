# Project Readiness — GTA Kathmandu (V8.0 Phase 0 Audit)

**Audit Date:** `2026-12-27T10:35:00+05:45`  
**Governance Authority:** `GTA_Kathmandu_Ultimate_Master_Prompt_V8.md` (**Phase 0 — Forensic Workspace & Runtime Audit ONLY**)  
**Workspace Root:** `/mnt/F22E7F652E7F21B1/gta2`  
**Recovery Anchor (Git):** Branch `master` @ commit `33420a1` (`Fix vehicle grounding, road/bridge collision pipeline, suspension physics, and collision VFX`), `146` modified/untracked files preserved cleanly without destructive mutation (`--safe.directory` note logged below).

---

## 1. Host Hardware & Storage Envelope (`VERIFIED`)

| Component | Measured Host Value | Verification Source | Impact / Budget Constraint |
| :--- | :--- | :--- | :--- |
| **CPU** | `AMD Ryzen 7 7435HS` (`16` hardware threads / `8` cores) | `lscpu` | Sufficient for Vite/Node static tooling, Python GIS/asset optimization, and single-instance simulation. |
| **GPU & VRAM** | `NVIDIA GeForce RTX 4050 Laptop GPU` — `6,141 MiB` total VRAM (`5,299 MiB` free under current desktop load; driver `620.73.04`) | `nvidia-smi` | Tight `6 GB` VRAM ceiling requires `1K–2K` runtime textures (WebGL) and mip/streaming discipline (`LOD0`/`LOD1`, instancing). |
| **System RAM** | `22 GiB` total (`5.9 GiB` available, `16 GiB` used, `8.0 GiB` swap) | `free -h` | High memory pressure when running Chromium + multi-GB caches; keep heavy headless QA single-shot. |
| **Disk Free** | **`66 GiB` free** on `/dev/nvme0n1p5` (`301 GiB` total, `79%` used) | `df -h .` | Current footprint: `materials/` (`815 MB`), `gis_data/` (`214 MB`), `web_twin/` (`211 MB`), `AssetLibrary/` (`111 MB`), `UEProject/` (`1.1 MB`). |

---

## 2. Toolchain, Engine & MCP Availability (`VERIFIED`)

| Tool / Engine | Status | Version / Path | Notes / Blockers |
| :--- | :--- | :--- | :--- |
| **Unreal Engine 5.8 (`UnrealEditor`)** | **BLOCKED (Not Installed)** | Expected in `UEProject/GTAKathmandu.uproject` (`EngineAssociation: "5.8"`) | `UnrealEditor` / `UnrealEditorUE5` absent from `$PATH` and standard `/opt`, `/usr/local`, `$HOME`; `127.0.0.1:8000/mcp` and `:3000` offline. `UEProject/Source/` (`14` C++20 module stubs) is uncompiled. |
| **Blender + `uvx` (`mcp-for-blender`)** | **BLOCKED (Not Installed)** | Configured in `mcp_config.json` | `blender` and `uvx` absent on host. |
| **`Three.js` WebGL2 Digital Twin (`web_twin/`)** | **VERIFIED RUNNING** | `three ^0.188.0`, Node `v26.14.0`, Chrome (`/opt/google/chrome/google-chrome`), `http://127.0.0.1:4173/` (`web_twin/server.py`) | **Sole currently executable live 3D game runtime** on host (`task-3650`). |
| **Asset Optimizer Toolchain** | **VERIFIED** | `@gltf-transform/cli 4.5.1`, `meshoptimizer 1.0.1`, `sharp 0.34.5` (`web_twin/package.json`), `ffprobe`, `Pillow` | Tested successfully on Meshopt + WebP optimization. |
| **Python GIS Environment (`.venv`)** | **VERIFIED** | `pyproj 3.8.0`, `shapely 2.2.0`, `geopandas 1.2.1`, `osmnx 2.2.0`, `rasterio 1.5.2`, `numpy` | Bundled `rasterio` GDAL active; system `gdalinfo` CLI not installed. |
| **Antigravity Hooks & Validation** | **VERIFIED (Local)** | `scripts/hooks/test_hooks.py` (`6/6 PASS`), `tools/validate_asset_manifest.py` | Root `mcp_config.json` must move/sync to `.agents/mcp_config.json` in Phase 1; `7z` CLI missing for `.7z` footstep extraction. |
| **Git & Git LFS** | **PARTIAL (`CONFLICTED`)** | Git works with `-c safe.directory=/mnt/F22E7F652E7F21B1/gta2`; **`git-lfs` NOT INSTALLED** | `dubious ownership` warning on NTFS mount `/mnt/F22E7F652E7F21B1/gta2`; `146` uncommitted working-tree paths exist (`33420a1` is last committed baseline). |

---

## 3. Single Authoritative Runtime Determination (`V8.0 §2.2`)

- **Live Playable Runtime:** `web_twin/` (`Three.js 0.188.0` WebGL2 + custom `120 Hz` fixed-timestep physics in `web_twin/modules/physics.js` + `RenderedGroundCollider` + `AirportPhysicsBuilder` + `KathmanduAudioEngine`). It is **not** Unreal Engine 5.8 and does not execute UE Nanite, Lumen, Virtual Shadow Maps, ChaosVehicles, ZoneGraph, or MetaSounds.
- **Unbuilt Production Target Architecture:** `UEProject/` (`14` C++20 runtime modules + `6` editor Python scripts targeting `Unreal Engine 5.8` with `CesiumForUnreal`, `PCG`, `ZoneGraph`, `MassTraffic`, `MassCrowd`, `ChaosVehiclesPlugin`, `Metasound`).
- **Decision for Phase 1+:** Until an actual `Unreal Engine 5.8` binary + hardware/build environment is supplied by the project owner, `web_twin/` remains the **sole executable authoritative runtime for testing gameplay, physics, visuals, audio, and performance**, while `UEProject/` and `AssetLibrary/Raw/` preserve full UE 5.8 readiness cleanly with **zero competing physics authorities**.

---

## 4. V8.0 Companion Package Discovery (`GTA_Kathmandu_Ultimate_Master_Package_V8.zip`)

Inspected archive cleanly via `unzip -l` and `unzip -p` (no workspace files overwritten during Phase 0):
- Contains `22` skills in `Companion_Skills/ktm_asset_skills_bundle/.agents/skills/` (`13` asset skills already present on disk from Batch 0/V7 + **`9` new/updated V8 game-specific skills** including `ktm-pashupatinath-complete-site-builder`, `ktm-reference-provenance-auditor`, `ktm-vehicle-physics-and-collision-engineer`, `ktm-nepali-traffic-crowd-simulation`, `ktm-gameplay-and-player-controller`, `ktm-nepal-flag-cloth`, `ktm-build-and-release-verifier`, plus updated `ktm-geospatial-world-builder` and `ktm-photogrammetry-3dgs-pipeline`).
- Contains `tools/validate_skills.py` (new skill validator), `Reference_Images/previous_game_visual_baseline.webp`, `Reference_Images/kathmandu_overview_user_reference.webp`, and consolidated V8.0 prompt/manifest files for clean **Phase 1 installation & reconciliation**.

---

## 5. Readiness Verdict for Phase 1 Transition

- **Workspace Preserved & Recoverable:** YES (working tree intact on `master`, commit `33420a1`, zero Phase 0 destructive writes).
- **Phase 0 Gate Status:** **READY FOR USER REVIEW & PHASE 1 APPROVAL.** All runtime/engine/hardware/provenance facts and blockers (`OI-001`..`OI-012`) are explicitly separated in [BASELINE_AUDIT.md](file:///mnt/F22E7F652E7F21B1/gta2/BASELINE_AUDIT.md) and [PROJECT_STATE.md](file:///mnt/F22E7F652E7F21B1/gta2/PROJECT_STATE.md).
