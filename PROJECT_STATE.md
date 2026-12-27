# Project State — GTA Kathmandu

- **Governance Standard:** `GTA_Kathmandu_Ultimate_Master_Prompt_V8.md` (**V8.0 Gated Lifecycle**)
- **Active Phase / Gate:** **PHASE 0 COMPLETE — STOPPED FOR USER APPROVAL** before Phase 1
- **Current Milestone:** Phase 0 Forensic Workspace, Runtime, Hardware, Provenance & Baseline Visual Audit Delivered ([PROJECT_READINESS.md](file:///mnt/F22E7F652E7F21B1/gta2/PROJECT_READINESS.md), [BASELINE_AUDIT.md](file:///mnt/F22E7F652E7F21B1/gta2/BASELINE_AUDIT.md))
- **Git Branch & Recovery Anchor:** `master` @ `33420a1` (`146` uncommitted working-tree paths preserved untouched during Phase 0; requires `-c safe.directory=/mnt/F22E7F652E7F21B1/gta2`)
- **Authoritative Runtime Status:**
  - **Live Playable Twin (`web_twin/`):** Three.js `0.188.0` + `120 Hz` custom physics (`web_twin/modules/physics.js`) serving at `http://127.0.0.1:4173/` (`task-3650`). Verified via Chrome QA (`task-4442` TIA Physics + `task-4476` KMC Footpath/Police 3-Star Chase, `0` JS/network errors).
  - **Production Target (`UEProject/`):** `Unreal Engine 5.8` (`14` C++20 module stubs, uncompiled) — **BLOCKED** (`UnrealEditor`, `blender`, `uvx`, `git-lfs` not installed on host).
- **Hardware Envelope (`VERIFIED`):** `AMD Ryzen 7 7435HS` (`16` threads) | `22 GiB` RAM (`5.9 GiB` avail) | `RTX 4050 Laptop GPU` (`6,141 MiB` VRAM, `5,299 MiB` free) | `66 GiB` free disk (`301 GiB` NVMe).
- **Asset Staging State (Pre-V8 Hold):** `AssetLibrary/` (`71` files, `111 MB`) holds Batch 1 `CC0` Poly Haven HDRIs/PBR/props & OpenGameArt audio (`14/14` SHA-256 verified in `AssetLibrary/Manifests/asset_manifest.json`, `0` warnings) **not yet integrated** into `web_twin/` pending V8.0 gated progression.
- **Active Blockers (`OPEN_ISSUES.md` + V8.0 Audit):**
  - `OI-001`/`OI-002`: Missing UE 5.8, Blender, `uvx`, `git-lfs` on host.
  - `OI-004` (`CONFLICT-01`): TIA RWY `02/20` slope contradiction (`0.675%` vs `1.2%` vs DEM `0.827%`) — needs official Nepal AIP VNKT AD 2.12 verification.
  - **V8.0 §3.2 Legal Conflict:** `AGENTS.md`, `geospatial-legal.md`, `reference_boards/manifest.json`, and `guard_tos_and_safety.py` still allow `/browser` Street View recon (must align to zero Google Maps/Earth/Street View asset derivation in Phase 1).
  - **Heritage & Visual Debt:** Pashupatinath lacks verified entrances/stairs/courtyards/ghats/Mrigasthali (`Phase 8`); fallback box buildings, cylinder crowds, duplicate `km/h km/h` HUD text, and `639` Koteshwor draw calls remain open.
- **Next Permitted Action (Awaiting User Approval for Phase 1):**
  1. Create a clean Git commit/checkpoint of current pre-V8 working state (with large binaries handled safely).
  2. Unpack & compare-merge V8.0 package items (`Reference_Images/` -> `reference_boards/`, `Companion_Skills/.../tools/validate_skills.py`, `9` V8 skills without losing project additions, `.agents/mcp_config.json`, updated `AGENTS.md` / `.agents/hooks.json` aligning with V8.0 §3.2).
  3. Initialize full V8.0 traceability & governance ledgers (`CONFLICT_REGISTER.md`, `ASSUMPTIONS_REGISTER.md`, `ASSET_REGISTER.csv`, `LICENSE_REGISTER.csv`, `TEST_EVIDENCE_INDEX.md`, `Documentation/Visual_Rebuild/KATHMANDU_VISUAL_ART_BIBLE.md`, `HANDOFF_FOR_NEXT_PHASE.md`) and validate skills + hooks.
