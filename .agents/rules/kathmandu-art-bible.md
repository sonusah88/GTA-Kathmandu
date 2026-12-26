---
trigger: model_decision
description: >-
  Apply when creating or reviewing Kathmandu district architecture, Blender/UE5 assets,
  PBR materials, utility poles/cables, Devanagari signage, heritage zones, or Era Toggle variants.
---

# Kathmandu Art Bible & Cultural Guidelines (`kathmandu-art-bible`)

## 1. District PBR Material Language
- **New Baneshwor / Tinkune / Koteshwor:** Reinforced concrete commercial blocks, weathered terracotta/stucco infill, blue/green tinted curtain glass, dust-weathered asphalt (`Roughness 0.72–0.90`), sun-faded curb paint, concrete medians.
- **Singha Durbar / Maitighar:** Neoclassical Rana-era lime-plaster white facades, colonnades, red-oxide/slate roofs, manicured ceremonial lawns, clean Ring/Araniko arterial paving.
- **Old Kathmandu / Pashupatinath Corridor:** Traditional Newari *Dachi Appa* glazed/kiln red brick, hand-carved *Sal* wood struts & *Ankhijhyal* lattice windows, gilded copper roofs, stone *Dhungedhara* & riverfront *ghat* stonework.
- **Base Textures:** Build from legal CC0 bases (Poly Haven / AmbientCG) or original procedural/Blender materials; never copy copyrighted game textures.

## 2. NEA 2025–2026 Utility Transition
- **Underground-Converted Corridors (clean skyline, minimal overhead tangles):** Maitighar–Baneshwor–Tinkune arterial, Ring Road priority stretches, Ratnapark/Putalisadak/Durbarmarg undergrounded zones (model NEA feeder pillars & pad-mounted transformers instead of overhead bundles).
- **Non-Undergrounded Side Streets (dense overhead realism):** Narrow inner gallis and secondary residential lanes still carry timber/concrete utility poles with realistic bundled black fiber/ISP/power coils—keep instanced and HLOD-culled for 6 GB VRAM efficiency.

## 3. Unicode Devanagari Signage Rules
- All road signs, shopfronts, bus boards, and Nepal number plates MUST use valid **UTF-8 Unicode Devanagari** (e.g., `नयाँ बानेश्वर`, `सिंहदरबार`, `पशुपतिनाथ`) paired with clean English where authentic, rendered via UE5 fonts with proper conjunct/matra shaping (`Noto Sans Devanagari` / `Noto Serif Devanagari`).
- Keep Left-Hand Traffic road markings authentic (broken white centerlines, yellow edge lines, zebra crossings, Nepali directional gantries).

## 4. Cultural Respect & Era Toggle
- **Pashupatinath Temple & Arya Ghat:** Model with architectural dignity; restrict player pathing and gameplay events to public walkways and eastern Bagmati viewing terraces—never inside the restricted inner sanctum or on cremation platforms.
- **Era Toggle Data Layers:**
  - `Classic Intact (Pre-Sept 2025)` **(Default)**: Intact BICC Federal Parliament & Singha Durbar facades.
  - `2026 Contemporary Post-Fire State`: Authentic post-fire facade/roof damage states for BICC and affected Singha Durbar wings.
