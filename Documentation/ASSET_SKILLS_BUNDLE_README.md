# GTA Kathmandu — Internet Asset Acquisition & Antigravity Skill Pack

This bundle contains 13 workspace skills plus manifest templates and verification tools. Copy the `.agents/` directory into the root of the GTA Kathmandu workspace. Antigravity discovers workspace skills in `.agents/skills/<skill-folder>/SKILL.md`; skills use progressive disclosure and can be invoked by their slash names when available.

## Included skills
- `ktm-asset-research-and-discovery`
- `ktm-asset-license-auditor`
- `ktm-asset-download-manager`
- `ktm-sky-hdri-atmosphere`
- `ktm-pbr-texture-material-pipeline`
- `ktm-photoreal-3d-model-integration`
- `ktm-kathmandu-architecture-asset-maker`
- `ktm-hero-landmark-asset-builder`
- `ktm-vegetation-environment-pipeline`
- `ktm-vehicle-model-asset-pipeline`
- `ktm-audio-asset-pipeline`
- `ktm-character-animation-asset-pipeline`
- `ktm-asset-optimization-and-qa`

## Install
1. Back up the current project and inspect existing `.agents/skills/` before merging. Do not overwrite user-created skills with the same name.
2. Copy/merge `.agents/skills/` into the project root.
3. Copy `schemas/`, `templates/`, and `tools/` to suitable project locations, or keep them within this bundle and update paths in the project rules.
4. Verify skill discovery in Antigravity's Customizations UI or run `/agy-customizations` where supported.
5. The skills are project-specific; they do not install or download assets automatically merely by being copied.

## Manifest tools
```bash
python tools/validate_asset_manifest.py templates/asset_manifest.json
python tools/hash_asset_files.py AssetLibrary/Raw --output AssetLibrary/Manifests/raw_hashes.json
```

## Asset policy
- Free assets with clear rights can be downloaded using official publisher workflows.
- Paid assets require explicit owner approval and must be acquired through the publisher's official account workflow.
- Never bypass accounts, DRM, paywalls, rate limits or download controls.
- Never execute downloaded installers, plugins or scripts automatically.
- Google Maps/Earth/Street View content is not to be scraped or extracted into independent game assets.
- No asset enters the shipping project without a license record, provenance, integrity check and visual/performance QA.

## Official starting points (verify exact current terms per asset)
- Poly Haven: https://polyhaven.com/ — CC0 HDRIs, textures and models; see https://polyhaven.com/license
- ambientCG: https://ambientcg.com/ — CC0 assets; see https://docs.ambientcg.com/license/
- Fab: https://www.fab.com/ — inspect the exact product and selected license; see https://dev.epicgames.com/documentation/fab/licenses-and-pricing-in-fab
- Antigravity Skills documentation: https://antigravity.google/docs/skills/
- Unreal Sky Atmosphere: https://dev.epicgames.com/documentation/unreal-engine/sky-atmosphere-component-in-unreal-engine
- Unreal Sky Lights: https://dev.epicgames.com/documentation/unreal-engine/sky-lights-in-unreal-engine
- Unreal MetaSounds: https://dev.epicgames.com/documentation/unreal-engine/metasounds-the-next-generation-sound-sources-in-unreal-engine
