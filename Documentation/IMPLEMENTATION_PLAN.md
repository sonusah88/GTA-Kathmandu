# GTA Kathmandu — Implementation Plan

**Project:** GTA Kathmandu: Phase 1 Real-World Digital Twin (100% Original IP)  
**Target Engine:** Unreal Engine 5.8 (C++20 + Blueprints)  
**Geospatial Extent:** 26.76 km² (`5.86 km × 4.56 km`), anchored at New Baneshwor Chowk (`EPSG:32645`)

## Milestone Roadmap

| Milestone | Scope | Primary Deliverables | Gate Criteria |
| :--- | :--- | :--- | :--- |
| **M0** | Studio OS Bootstrap & Environment Audit | `AGENTS.md`, `.agents/rules/`, `.agents/hooks.json`, `mcp_config.json`, `Documentation/`, `UEProject/` skeleton | Hook tests pass; toolchain & hardware audited |
| **M1** | Geospatial Foundation & World Partition Terrain | DEM ingestion (`EPSG:32645`), `utm_to_ue5.py`, `23 × 18` World Partition grid (`256 m` cells), Bagmati/Manohara/Dhobi Khola water beds | Origin lock verified; TIA runway `<= 0.5 m` elevation error |
| **M2** | Road Network, Bridges & Left-Hand Traffic (LHT) | OSM road extraction, Ring Road / Tinkune / Maitighar / Baneshwor intersections, ZoneGraph LHT lanes, NEA utility corridors | Zero RHT regressions; continuous LHT connectivity |
| **M3** | Landmarks & District Architecture | BICC Federal Parliament (with Era Toggle), Singha Durbar, Maitighar Mandala, Pashupatinath & Arya Ghat (public terraces), TIA terminal/runway, Dharahara/Basantapur/New Road/Thamel districts | Landmark placement `<= 1.0 m` |
| **M4** | Vehicles, Traffic AI & Crowd AI | RHD Chaos Vehicles (microbus, tempo, scooter, taxi, truck), MassTraffic LHT, MassCrowd Nepali pedestrians | RHD cockpit verified; 30+ FPS target on Dev tier |
| **M5** | Audio, Weather, Gameplay & UI | MetaSounds ambient/vehicle audio, Kathmandu monsoon/haze weather, Devanagari HUD/signage, original missions | Zero copyrighted IP; automated QA green |
| **M6** | Optimization, HLODs & Final Verification | 3-tier HLODs, Nanite/Lumen budget tuning for target VRAM, `@milestone-audit` pass | Performance report signed off |

## Era Toggle Support
- **Default:** `Classic Intact (Pre-Sept 2025)`
- **Alternate:** `2026 Contemporary Post-Fire State` (BICC Federal Parliament & affected Singha Durbar sections)
