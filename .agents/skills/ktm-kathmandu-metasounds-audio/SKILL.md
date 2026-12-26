---
name: ktm-kathmandu-metasounds-audio
description: >-
  Authors MetaSounds ambient and vehicle audio (post-April 2017 "No Horn"
  traffic bed, EV/diesel motors, khalasi calls, bazaar chatter, Pashupatinath
  bells & 6:00 PM Ganga Aarati, TIA jet Doppler) plus 1,340 m SkyAtmosphere
  weather presets. Do not use for NPC AI routing or MassTraffic state machines
  (use ktm-nepali-crowd-traffic-sim).
---

# Kathmandu MetaSounds Audio & Valley Atmosphere

## Soundscape Rules ([sound_and_weather_presets.json](./references/sound_and_weather_presets.json))
1. **Post-April 2017 "No Horn" Urban Traffic Policy:**
   - Default background horn probability MUST remain near-zero (`<= 0.02` emergency/blind-curve triggers only); emphasize authentic tire-on-asphalt rumble, 2-wheeler exhaust hum, diesel microbus idles, and Sajha/Safa Tempo EV whine.
2. **District & Cultural Audio Zones:**
   - **Baneshwor / Ratna Park / Koteshwor:** *Khalasi* destination calls, pedestrian footsteps, shutter roll sounds, bazaar chatter.
   - **Pashupatinath & Bagmati Eastern Terraces:** Temple brass bells, distant Vedic chants, and scheduled **6:00 PM Ganga Aarati** spatial emitter (respectful volume curve outside restricted sanctum).
   - **Sinamangal / TIA Approach:** Realistic jet takeoff/landing Doppler envelopes aligned to Runway `02/20`.

## 1,340 m Altitude SkyAtmosphere & Weather Presets
- Configure `SkyAtmosphere` Rayleigh/Mie scattering for Kathmandu Valley (`~1,340 m AMSL`):
  - **Crisp Himalayan Morning:** Low Mie turbidity (`0.08`), sharp distant mountain silhouettes.
  - **Dry Winter Valley Haze:** Elevated bowl inversion Mie haze (`0.45`) with warm golden-hour dust scatter.
  - **Monsoon Rain & Wet Asphalt:** Dynamic puddle roughness modulation (`0.12–0.25`) + rain MetaSound sheet.
