---
name: ktm-photoreal-3d-model-integration
description: Inspects, converts, imports and validates external high-quality 3D models, including mesh scale, pivots, UVs, materials, LODs, collision and Unreal compatibility. Use for general model integration; for Kathmandu-specific building design use ktm-kathmandu-architecture-asset-maker, and for hero monuments use ktm-hero-landmark-asset-builder.
---

# Photorealistic 3D Model Integration

## Pre-import inspection
- Confirm license clearance and source manifest.
- Inspect file type (FBX, glTF/GLB, USD, OBJ, BLEND or native UE asset).
- Inspect units, axis, scale, pivot, transforms and bounding box.
- Inspect topology, normals, UV sets, material slots and texture dependencies.
- Check rigging/animation if applicable.
- Check LODs and collision. If absent, create project-appropriate versions.
- Reject broken archives, missing textures, suspicious embedded scripts and assets with unclear provenance.

## Conversion
Preserve immutable raw downloads. Convert only within staging. Apply transforms, correct normals, generate UVs only where necessary, preserve material assignments and document any retopology/decimation. Do not silently alter metric scale.

## Unreal import
Use the version-compatible import path. Verify material maps, collision, Nanite suitability, LOD behavior, lightmap needs where relevant, and project folder placement. Nanite is not a replacement for clean topology, sensible materials or collision.

## Visual validation
Preview at close, medium and distant views. Check silhouette, texture quality, normal seams, reflections, collision and performance. Compare asset style against Kathmandu art direction.

## Outputs
Write an import report containing original source, converted path, units, triangle count, material count, texture list, LODs, collision status, warnings and screenshot paths.
