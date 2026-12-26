# Technical Architecture — GTA Kathmandu (UE 5.8)

## Core Engine & Coordinate Architecture
- **Engine:** Unreal Engine 5.8 (C++20, `1 UE unit = 1 cm`, left-handed `+X=East, +Y=South, +Z=Up`).
- **Geospatial Anchor:** WGS 84 -> UTM Zone 45N (`EPSG:32645`), Origin `(0, 0, 0)` = New Baneshwor Chowk (`Lat 27.69034`, `Lon 85.33590`, `Elev 1308.0 m AMSL`, `E=335902.95 m`, `N=3064008.09 m`).
- **Streaming:** World Partition `5.86 km × 4.56 km` (`26.76 km²`), `256 m × 256 m` cells (`23 × 18 = 414` cells), `768 m` loading range (~28 active cells), 3-tier HLODs.

## 14 C++20 / Blueprint Modules

| # | Module Name | Responsibility | Primary Dependencies |
| :--- | :--- | :--- | :--- |
| 1 | `GeospatialSystems` | `EPSG:32645` <-> UE5 transforms, CesiumGeoreference sync, Era Toggle data layer state | `Core`, `CesiumRuntime` |
| 2 | `WorldGeneration` | World Partition landscape tiles, riverbeds, PCG parcel/vegetation scattering | `Landscape`, `PCG`, `GeospatialSystems` |
| 3 | `EnvironmentAssets` | District modular kits (Baneshwor, Thamel, Patan border, New Road), PBR materials | `Engine`, `Environment` |
| 4 | `LandmarkAssets` | Hero landmarks (BICC Era Toggle variants, Singha Durbar, Maitighar, Pashupatinath terraces, TIA) | `GeospatialSystems`, `EnvironmentAssets` |
| 5 | `RoadSystems` | Spline roads, Ring Road flyovers/roundabouts, Nepali lane markings, traffic signs | `ZoneGraph`, `GeospatialSystems` |
| 6 | `TrafficAI` | `MassTraffic` LHT vehicle spawning, chowk right-of-way, lane-change & signal logic | `MassEntity`, `MassTraffic`, `RoadSystems` |
| 7 | `PedestrianAI` | `MassCrowd` Nepali pedestrian behavior, sidewalk/crosswalk flow, heritage terrace routing | `MassEntity`, `MassCrowd`, `RoadSystems` |
| 8 | `VehicleSystems` | RHD Chaos Vehicles (microbus, tempo, scooter, taxi, truck) & physics tuning | `ChaosVehicles`, `PhysicsCore` |
| 9 | `AudioSystems` | MetaSounds Kathmandu soundscapes (chowk traffic, temple bells, RHD engine beds) | `MetasoundEngine`, `AudioMixer` |
| 10 | `WeatherSystems` | Valley haze, clear Himalayan winter sky, monsoon rain/wetness, time-of-day | `VolumetricCloud`, `Niagara` |
| 11 | `Gameplay` | Original IP player controller, RHD vehicle entry/exit, exploration, non-intrusive heritage boundaries | `EnhancedInput`, `VehicleSystems` |
| 12 | `UI` | Unicode Devanagari + English HUD, mini-map aligned to `EPSG:32645`, Era Toggle UI | `UMG`, `CommonUI` |
| 13 | `Optimization` | 3-tier HLOD build rules, Nanite/Lumen scalability presets (6 GB Dev -> Epic), streaming telemetry | `Engine`, `RenderCore` |
| 14 | `AutomatedTesting` | Coordinate round-trip tests, LHT lane validators, landmark accuracy (`<= 1.0 m`), VRAM/FPS soak tests | `UnrealEd`, `AutomationController` |
