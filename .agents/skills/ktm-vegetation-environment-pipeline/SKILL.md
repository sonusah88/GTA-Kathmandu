---
name: ktm-vegetation-environment-pipeline
description: Sources and integrates high-quality trees, shrubs, grass, rocks, terrain props, park assets and environmental set dressing for Kathmandu, including optimized foliage and LODs. Use for vegetation and natural environment assets; for PBR surface maps use ktm-pbr-texture-material-pipeline.
---

# Vegetation and Environment Pipeline

## Asset sourcing
Prefer licensed botanical models with correct species identity, textures, wind setup and LODs. If the exact local species cannot be established, use a visually plausible generic species and label it approximate. Never claim a specific species without evidence.

## Quality requirements
- Correct scale and pivot.
- High-quality leaf cards or geometry appropriate to viewing distance.
- Natural translucency/subsurface treatment where suitable.
- Wind animation with restrained motion.
- Multiple age/shape variants.
- Collision only where gameplay requires it.
- Nanite/foliage compatibility tested for the actual engine version.
- HLOD/instancing for distant coverage.

## Kathmandu placement
Follow verified park boundaries and vegetation references. Keep roads, footpaths, monuments and sightlines clear. Distinguish urban street trees, park planting, riverbank vegetation and heritage forest. Do not fill open spaces randomly.

## Performance
Use foliage instancing, cull distances, LODs, impostors or HLOD as appropriate. Measure GPU cost and avoid thousands of unique material instances.

## Outputs
Create a vegetation catalogue, source/license entries, density map and representative daytime/nighttime performance captures.
