---
name: ktm-sky-hdri-atmosphere
description: Sources, validates and integrates high-quality sky HDRIs, cloud resources, sky domes and physically based atmosphere systems for Kathmandu day/night/weather looks. Use for sky, clouds, HDRI lighting and atmosphere; for general PBR materials use ktm-pbr-texture-material-pipeline.
---

# Sky, HDRI and Atmosphere Pipeline

## Distinguish the systems
- Use a physically based dynamic atmosphere for a continuous sun path and time-of-day changes.
- Use HDRIs for image-based lighting, reflections, reference lighting and selected fixed environment presets.
- Use volumetric clouds or compatible cloud assets for cloud depth and changing weather.
- Use a distant backdrop or terrain horizon only when it is geographically credible. An HDRI is not a substitute for Kathmandu's real terrain and skyline.

## Asset sourcing
Prefer high-quality unclipped HDRIs with clear rights, ideally 8K minimum for hero lighting and 16K where justified by close inspection and available memory. Prefer EXR/HDR formats with documented bit depth and color space. Record resolution, projection, dynamic range, orientation, source and license.

## Kathmandu presets
Create calibrated presets for:
1. Clear winter morning with plausible northern mountain visibility only where the real terrain/haze conditions support it.
2. Clear afternoon.
3. Hazy urban afternoon.
4. Overcast sky.
5. Monsoon cloud and rain.
6. Golden-hour sunset.
7. Night sky and urban lighting.

Do not make the sky permanently dramatic, orange, teal or oversaturated. Match local daylight and haze references.

## Unreal integration
Inspect the exact engine version and supported components. Evaluate SkyAtmosphere, Directional Light, SkyLight, Volumetric Clouds, Exponential Height Fog, HDRI Backdrop and Post Process Volume. Avoid duplicate SkyLight components when using an HDRI Backdrop configuration that supplies its own light. Check horizon seams, exposure, rotation, intensity and reflection consistency.

## Validation
Test full 360-degree camera rotation, horizon continuity, sun position, cloud scale, reflections, exposure transitions, weather transitions and GPU cost. Capture the same landmark at morning, noon, sunset and night. Do not claim physical accuracy solely from a visually attractive HDRI.

## Outputs
Store source files in `AssetLibrary/Raw/Skies/`, integrated assets in the appropriate UE Content folder, and configuration in `Documentation/SKY_ATMOSPHERE_REPORT.md`.
