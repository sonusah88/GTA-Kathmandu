---
name: ktm-asset-research-and-discovery
description: Researches and shortlists high-quality external game assets for GTA Kathmandu, including sky HDRIs, cloud and atmosphere resources, 3D models, vegetation, architecture, vehicles, textures, animations and sound. Use before sourcing or acquiring assets; for license clearance use ktm-asset-license-auditor, and for downloads use ktm-asset-download-manager.
---

# Asset Research and Discovery

## Purpose
Find assets that materially improve the existing game. Prefer production-ready, well-documented, high-quality resources with clear redistribution rights for an embedded game build. Do not select assets solely because they are free or visually attractive in a thumbnail.

## Required workflow
1. Inspect the current renderer, engine version, platform targets, existing asset library, project scale, art direction and actual bottleneck.
2. Create a category-specific needs list: sky/HDRI, clouds, atmosphere, PBR materials, modular buildings, hero landmarks, vehicles, vegetation, road props, decals, characters, animations, audio and UI fonts.
3. Search official creator/marketplace pages and primary publisher documentation. Record the exact product page, publisher, version, supported formats, quality information, price, license and download method.
4. Inspect preview images, wireframes, texture maps, topology, LODs, collision, rigging and Unreal compatibility when disclosed.
5. Rank candidates by visual fit to Kathmandu, technical quality, license clarity, integration effort, performance cost and provenance.
6. Send a shortlist to the project owner when a paid purchase, account login, subscription or unclear license is required. Do not buy anything.
7. Only hand cleared candidates to `ktm-asset-license-auditor` and `ktm-asset-download-manager`.

## Preferred source families
- Poly Haven: CC0 HDRIs, PBR textures and 3D models. Verify the individual asset page and current license.
- ambientCG: CC0 materials and other downloadable assets. Verify the asset page and current license.
- Epic Fab: production-oriented UE/3D assets. Check the exact product license and tier; do not assume every listing has the same terms.
- Other publishers: use only when the individual license, source and permitted game redistribution are explicit.
- Original Kathmandu references: use properly licensed photographs, public-domain/CC images, authorized field photographs and public heritage documents. A reference photograph is not automatically a reusable texture or 3D model.

## Quality filters
- Prefer 4K/8K/16K source maps only where the asset's screen size and hardware justify them.
- Prefer unclipped, high-dynamic-range HDRIs for lighting and reflection use.
- Prefer PBR map sets with documented color space and channel packing.
- For meshes, require real scale, clean topology, sensible pivots, UVs, LOD strategy and usable collision or a clear plan to create it.
- For vehicles, require correct dimensions, wheel/axle structure, rigging and interior completeness if used as a player vehicle.
- For audio, require clear usage rights, sample rate, channels, loop points and clean recordings.

## Kathmandu fit test
Reject a generic asset when it changes the city's identity. Use generic licensed assets as a base only when the appearance is adapted with original Kathmandu-specific geometry, signs, materials and wear. Never use generic European/US building kits as the dominant visual language for Kathmandu.

## Outputs
Write candidate records to `AssetLibrary/Research/asset_shortlist.json` and a human-readable summary to `Documentation/ASSET_ACQUISITION_PLAN.md`. Include rejected candidates and reasons. No download or import is complete at this stage.
