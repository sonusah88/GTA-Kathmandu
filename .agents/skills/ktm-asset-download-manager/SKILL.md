---
name: ktm-asset-download-manager
description: Downloads project-approved game assets from their official publisher or marketplace using permitted download flows, verifies files and hashes, records versions and stages raw assets for review. Use only after ktm-asset-license-auditor clears the asset; for importing into Unreal/Blender use ktm-photoreal-3d-model-integration or the relevant specialist skill.
---

# Asset Download Manager

## Safety and permission
Download only assets whose exact license status is `CLEARED` or `CLEARED_WITH_ATTRIBUTION`. Paid assets require owner approval and must be obtained by the account holder through the publisher's official workflow. Do not bypass login, DRM, subscriptions, paywalls, rate limits, signed URLs, download restrictions or access controls. Do not scrape marketplace pages or hidden endpoints.

## Download workflow
1. Read the approved asset manifest entry.
2. Confirm the exact publisher, product ID, source URL, version, license status, approved format and destination.
3. Use the publisher's official download button, official marketplace integration, documented API or provided direct download link.
4. Never execute downloaded scripts, installers, plugins or macros automatically. Quarantine them for inspection.
5. Save original archives to `AssetLibrary/Raw/<category>/<asset_id>/` without overwriting prior versions.
6. Record download timestamp, source URL, file names, sizes and SHA-256 hashes.
7. Scan archives for unexpected executables, path traversal, suspicious nested archives and excessive file sizes before extraction.
8. Extract into a staging directory, never directly into the live Unreal Content folder.
9. Verify expected files, archive integrity, texture maps, mesh formats and license documents.
10. Hand the staged asset to the relevant integration skill.

## Download reliability
Use resumable downloads only when the source permits them. Respect publisher throttling. Retry transient failures with bounded backoff. Do not retry permanent authorization or license failures. Do not download duplicate versions unnecessarily.

## Folder separation
- `AssetLibrary/Raw/`: original publisher files, immutable.
- `AssetLibrary/Staging/`: inspection and conversion.
- `UEProject/Content/`: approved imported game assets only.
- `AssetLibrary/Quarantine/`: suspicious or unreviewed files.

## Outputs
Update the asset manifest with local paths, version, timestamp, file size and SHA-256. Report failed downloads honestly. Never say an asset was downloaded unless the files exist and pass integrity checks.
