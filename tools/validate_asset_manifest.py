#!/usr/bin/env python3
"""Validate the GTA Kathmandu asset manifest and verify local-file SHA-256 hashes."""
import argparse, hashlib, json, re, sys
from pathlib import Path

REQUIRED = ["asset_id", "name", "category", "publisher", "source_url", "license_name", "license_url", "license_status", "downloaded_at", "local_files"]
ALLOWED = {"CLEARED", "CLEARED_WITH_ATTRIBUTION", "OWNER_APPROVAL_REQUIRED", "REVIEW_REQUIRED", "REJECTED"}
SHA_RE = re.compile(r"^[0-9a-fA-F]{64}$")

def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("manifest", type=Path)
    ap.add_argument("--project-root", type=Path, default=Path.cwd())
    ap.add_argument("--verify-hashes", action="store_true")
    args = ap.parse_args()
    try:
        data = json.loads(args.manifest.read_text(encoding="utf-8"))
    except Exception as e:
        print(f"ERROR: cannot read JSON: {e}"); return 2
    errors, warnings = [], []
    if not isinstance(data, dict) or not isinstance(data.get("assets"), list):
        print("ERROR: manifest must be an object containing an assets array"); return 2
    seen = set()
    for i, a in enumerate(data["assets"]):
        label = f"assets[{i}]"
        if not isinstance(a, dict):
            errors.append(f"{label}: expected object"); continue
        for key in REQUIRED:
            if not a.get(key): errors.append(f"{label}: missing {key}")
        aid = a.get("asset_id")
        if aid in seen: errors.append(f"{label}: duplicate asset_id {aid}")
        seen.add(aid)
        if a.get("license_status") not in ALLOWED:
            errors.append(f"{label}: invalid license_status")
        if a.get("license_status") in {"REJECTED", "REVIEW_REQUIRED", "OWNER_APPROVAL_REQUIRED"}:
            warnings.append(f"{label}: not approved for automatic import ({a.get('license_status')})")
        for key in ("source_url", "license_url"):
            v = a.get(key, "")
            if v and not (v.startswith("https://") or v.startswith("http://")):
                errors.append(f"{label}: {key} must be an explicit http(s) URL")
        if a.get("attribution_required") and not a.get("attribution_text"):
            errors.append(f"{label}: attribution required but attribution_text is empty")
        if args.verify_hashes:
            files = a.get("files", [])
            for f in files:
                rel, expected = f.get("path"), f.get("sha256", "")
                if not rel or not SHA_RE.match(expected):
                    errors.append(f"{label}: invalid file path or SHA-256 record"); continue
                path = (args.project_root / rel).resolve()
                try: path.relative_to(args.project_root.resolve())
                except ValueError:
                    errors.append(f"{label}: path escapes project root: {rel}"); continue
                if not path.is_file(): errors.append(f"{label}: file not found: {rel}"); continue
                actual = sha256(path)
                if actual.lower() != expected.lower(): errors.append(f"{label}: hash mismatch: {rel}")
    for w in warnings: print("WARNING:", w)
    for e in errors: print("ERROR:", e)
    if errors:
        print(f"FAILED: {len(errors)} error(s), {len(warnings)} warning(s)"); return 1
    print(f"PASS: {len(data['assets'])} asset record(s), {len(warnings)} warning(s)")
    return 0

if __name__ == "__main__":
    sys.exit(main())
