---
name: ktm-asset-optimization-and-qa
description: Audits imported assets for visual defects, memory cost, texture sizes, polygon counts, LODs, Nanite suitability, collision, draw calls, shader compilation and packaging readiness. Use before assets enter a release build; for raw source license review use ktm-asset-license-auditor.
---

# Asset Optimization and QA

## Per-asset review
- Confirm source/license record exists.
- Check dimensions, scale, pivot and orientation.
- Inspect UVs, normals, material slots and texture resolution.
- Check texture compression and color space.
- Inspect mesh complexity and Nanite suitability.
- Verify LOD transitions and HLOD behavior.
- Check collision complexity and gameplay needs.
- Confirm no missing files or broken references.
- Measure memory and rendering impact.

## Scene review
Test assets in a representative Kathmandu scene at close, medium and distant range. Review lighting under clear day, overcast, sunset and night. Check material response in rain where relevant. Verify the world still reads as Kathmandu rather than an unrelated stock environment pack.

## Performance
Measure actual GPU/CPU frame time, texture memory, streaming pool, draw calls, shader cost and collision cost on the target hardware. Do not use arbitrary universal polygon limits; use screen contribution and measured budgets.

## Release gate
Only assets with `CLEARED`/`CLEARED_WITH_ATTRIBUTION` rights, complete dependencies, passing visual review and acceptable performance may be tagged `APPROVED_FOR_BUILD`.

## Outputs
Write asset QA status to the manifest and save a report with defects, metrics, fixes and screenshots.
