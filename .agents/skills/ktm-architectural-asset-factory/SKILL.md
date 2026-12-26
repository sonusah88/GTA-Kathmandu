---
name: ktm-architectural-asset-factory
description: >-
  Builds modular Kathmandu architectural kits in Blender MCP and UE5 PCG: RCC
  shopfronts, rolling shutters, rooftop black/blue water tanks, Rana stucco,
  Newari Dachi Appa brick and Sal timber struts, steel pedestrian overhead
  bridges, NEA underground vs overhead utilities, patched asphalt, and UTF-8
  Devanagari signage. Do not use for one-off hero monuments (use
  ktm-hero-landmark-builder) or Nepal's national flag cloth (use
  ktm-constitutional-flag-cloth).
---

# Kathmandu Architectural Asset Factory

## Modular Kit Categories (`UEProject/Content/Buildings/` & `Street_Props/`)
1. **Contemporary RCC Infill (Baneshwor / Tinkune / Sinamangal / Gaushala):**
   - Ground-floor corrugated rolling shutters, recessed shop bays, 3–6 story reinforced concrete frames, tiled/plaster facades, rooftop black/blue polyethylene water tanks (500–2000 L), solar water heaters, steel railings.
2. **Rana Neoclassical & Newari Heritage Kits:**
   - Lime-plaster white colonnades & shuttered windows (Singha Durbar / Babar Mahal fringes).
   - Kiln/glazed *Dachi Appa* brick modules, carved *Sal* wood struts, *Ankhijhyal* lattice windows.
3. **Street Furniture, Bridges & NEA Utility Transition:**
   - Steel truss pedestrian overhead bridges (Koteshwor, New Baneshwor, Ratna Park).
   - **Underground-Converted Corridors** (Maitighar–Baneshwor–Tinkune, Ratnapark/Putalisadak): clean skylines with NEA feeder pillars & pad-mounted transformers.
   - **Non-Undergrounded Side Streets:** concrete/timber poles with instanced black fiber/ISP coils (HLOD-culled).
   - Patched asphalt materials (`Roughness 0.72–0.90`) with sun-faded LHT markings.
4. **Unicode Devanagari Signage:**
   - Validate all shopboards and directional gantries via [check_devanagari_signage.py](./scripts/check_devanagari_signage.py) using UTF-8 Unicode (`U+0900..U+097F`) and `Noto Sans Devanagari`.
5. **Blender MCP Export Rules:**
   - `1 Blender unit = 1 m` exported to FBX/GLB (`Apply Transforms`, `UE5 cm` import scale `100` or pre-scaled), watertight `UCX_<MeshName>` collision primitives, LOD0–LOD2.
