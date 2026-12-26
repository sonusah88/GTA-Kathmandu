---
trigger: glob
globs: "*.cpp, *.h, *.py"
---

# UE 5.8 C++20 & Python Standards (`ue5-cpp-python`)

## 1. C++20 & 14-Module Separation
- Organize `UEProject/Source/` into the 14 cleanly decoupled modules defined in `Documentation/TECHNICAL_ARCHITECTURE.md`:
  `GeospatialSystems`, `WorldGeneration`, `EnvironmentAssets`, `LandmarkAssets`, `RoadSystems`, `TrafficAI`, `PedestrianAI`, `VehicleSystems`, `AudioSystems`, `WeatherSystems`, `Gameplay`, `UI`, `Optimization`, `AutomatedTesting`.
- Avoid circular module dependencies; geospatial transforms flow downstream from `GeospatialSystems`.
- Use UE5 reflection (`UCLASS`, `USTRUCT`, `UPROPERTY`, `UFUNCTION`) with `TObjectPtr<>` for UObject member pointers and explicit `UE_LOG` categories per module.

## 2. World Partition & Streaming Safety
- All level actors placed via Python/MCP MUST belong to a deterministic World Partition grid (`256 m × 256 m` cells, `768 m` loading range) or explicit Data Layers (e.g., `DL_Era_Classic_PreSept2025`, `DL_Era_2026_PostFire`).
- Never leave unbounded actors marked non-spatially-loaded unless they are global managers (`CesiumGeoreference`, `GameMode`, Sky/Weather controllers).
- Batch Python/MCP actor spawns inside scoped undo/dirty transactions and verify cell bounds before saving.

## 3. Coordinate & Chaos Vehicle Conventions
- Never hand-roll UTM-to-UE5 math in ad-hoc scripts; import `scripts/gis/utm_to_ue5.py` (`UE_X = +dE * 100`, `UE_Y = -dN * 100`, `UE_Z = +dZ * 100`).
- Chaos Vehicles (`VehicleSystems`) MUST default to **Right-Hand Drive (RHD)** driver seat offsets (`+Y` right-side cabin in vehicle local space `+X` forward, `+Z` up) and Left-Hand Traffic (LHT) lane alignment.
- Enforce `ZoneGraph` lane directionality checks in `AutomatedTesting` before committing road networks.

## 4. Target Hardware Guardrails (Dev Machine: RTX 4050 6 GB VRAM)
- Keep Dev editor/runtime profiles tuned for **6 GB VRAM**: Virtual Texture/Nanite streaming pools capped conservatively (`<= 1536 MB` Nanite, `<= 2048 MB` TexturePool), avoid unbounded 8K textures on generic props, and profile VRAM before enabling heavy Lumen Hardware Ray Tracing.
