---
name: ktm-pbr-texture-material-pipeline
description: Acquires, validates and builds high-quality PBR materials and surface libraries for Kathmandu asphalt, brick, concrete, plaster, stone, timber, metal, glass, roofing and vegetation. Use for material/texture work; for sky HDRIs use ktm-sky-hdri-atmosphere and for full mesh integration use ktm-photoreal-3d-model-integration.
---

# PBR Texture and Material Pipeline

## Material workflow
1. Research the surface appearance required for the target district and asset.
2. Search approved CC0 or explicitly licensed sources for high-quality scanned materials.
3. Verify the exact license before downloading.
4. Prefer complete map sets: base color, normal, roughness, metallic, ambient occlusion and height/displacement where relevant.
5. Record bit depth, dimensions, color space, channel packing, tiling scale and physical scale.
6. Create Unreal Material Instances with exposed parameters rather than duplicating many materials.
7. Add original localized weathering and variation masks without copying protected photo pixels.

## Required Kathmandu material families
- Worn bituminous asphalt and repaired asphalt.
- Sidewalk concrete, curb concrete and drainage concrete.
- Exposed red brick, weathered brick mortar and painted plaster.
- Cream/ochre/terracotta/muted-blue painted RCC surfaces.
- Weathered timber, carved timber, roof metal and galvanized shutters.
- Stone paving, river stone and heritage stone.
- Gilded copper and silver-plated heritage metal where appropriate.
- Glass, rubber, painted automotive metal and interior fabrics.

## Quality controls
- Use consistent real-world texel density.
- Avoid visible tiling and stretched UVs.
- Confirm normal-map convention (DirectX/OpenGL) before import.
- Set sRGB correctly: color maps generally sRGB; data maps generally linear.
- Avoid making concrete or asphalt glossy like polished plastic.
- Check texture memory and mip behavior at multiple distances.
- Use decals for localized marks only when their cost is acceptable.

## Outputs
Create `Documentation/PBR_MATERIAL_CATALOG.md`, update the asset manifest, and save preview renders showing each material on a representative mesh under neutral and outdoor lighting.
