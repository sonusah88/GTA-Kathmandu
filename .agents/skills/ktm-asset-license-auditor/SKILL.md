---
name: ktm-asset-license-auditor
description: Audits exact asset licenses, attribution, commercial game use, redistribution, modification, source restrictions and provenance before any Internet asset is downloaded or embedded. Use for license clearance; for candidate discovery use ktm-asset-research-and-discovery, and for downloading cleared assets use ktm-asset-download-manager.
---

# Asset License Auditor

## Mandatory rule
Never infer rights from the words “free”, “download”, “royalty-free”, a preview image, or a search result. Read the exact asset's license and publisher terms as they apply on the acquisition date.

## Audit workflow
1. Open the exact asset/product page and the official license page.
2. Identify publisher, title, asset ID, license name/version, date checked and whether the license is attached to that exact asset.
3. Determine whether the license allows: use in a commercial or non-commercial game; modification; embedding in a packaged game; team sharing; offline use; redistribution as part of a larger project; and use in trailers/screenshots.
4. Identify attribution requirements and exact wording. Record whether source files may be shared with collaborators or only embedded in a build.
5. Check restrictions: non-commercial, editorial-only, reference-only, no-derivatives, no-AI, seat count, platform, subscription expiry, attribution, prohibited standalone redistribution and other conditions.
6. Check third-party embedded components: fonts, logos, audio, textures, model parts and branded elements may have separate rights.
7. Assign status: `CLEARED`, `CLEARED_WITH_ATTRIBUTION`, `OWNER_APPROVAL_REQUIRED`, `REJECTED`, or `REVIEW_REQUIRED`.
8. Do not let rejected or review-required assets enter the shipping Content folder.

## Source-specific reminders
- Poly Haven states its asset library (HDRIs, textures and 3D models) is CC0. Still record the exact asset page, publisher and version/date checked.
- ambientCG states its downloadable assets are CC0. Record the specific item and license evidence.
- Fab has more than one license category, including CC-BY and Standard license tiers. Check the specific product, selected tier and current Fab EULA. Never assume all Fab listings use identical terms.
- Sketchfab, BlenderKit, Gumroad, GitHub and other platforms contain assets under varying licenses. Platform availability does not grant reuse rights.
- Google Maps, Google Earth and Street View imagery/tiles are not a generic free asset library. Do not scrape, cache, extract, trace or bake their content into independent game assets. Keep any permitted visual inspection separate from asset production and follow current service terms.

## Approval gates
A paid product, subscription, login-gated asset, unclear license or account-specific entitlement requires explicit project-owner approval. Never purchase, subscribe, accept terms on behalf of the user, or use payment credentials.

## Outputs
Update `Documentation/LICENSE_REGISTER.md` and `AssetLibrary/Manifests/asset_manifest.json`. Save a license evidence note or permitted copy of the license page where allowed. Provide precise unresolved questions; do not invent legal conclusions.
