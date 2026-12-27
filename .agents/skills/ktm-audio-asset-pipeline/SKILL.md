---
name: ktm-audio-asset-pipeline
description: Finds, license-checks, downloads, cleans and integrates high-quality vehicle engines, tires, city ambience, crowds, temple bells, rain, wind, birds, public transport and environmental audio for Kathmandu. Use for audio assets; for procedural Unreal sound graph design use the project's MetaSounds audio skill.
---

# Audio Asset Acquisition and Integration

## Rights first
Use original recordings, properly licensed audio packs or assets with explicit CC0/CC-BY or suitable commercial game rights. Check attribution and redistribution requirements per recording. Do not download copyrighted songs, film/game audio or recordings without permission.

## Technical checks
Record sample rate, bit depth, channel count, duration, loop points, loudness, peak/clipping, background noise and source license. Prefer high-quality WAV masters. Create compressed game formats only after retaining the master and documenting conversion settings.

## Kathmandu sound categories
- Scorpio-like diesel engine source (clearly labelled as reference/synthetic if not recorded from the exact model).
- Motorcycles, scooters, buses, electric tempos and taxis.
- Tire-on-asphalt, brakes, suspension and doors.
- Market/crowd beds, public transport ambience and traffic police whistles.
- Rain, wind, birds and river ambience.
- Temple bells and culturally appropriate Pashupatinath ambience.
- Airport/aircraft ambience where lawful and properly sourced.

## Integration
Use zone-aware, distance-attenuated audio. Avoid looping artifacts and excessive horns. Link vehicle audio parameters to actual engine/simulation telemetry. Keep sensitive religious ambience respectful and geographically localized.

## Outputs
Update the audio asset manifest and `Documentation/AUDIO_SOURCE_REGISTER.md`; create listening previews and integration test results.
