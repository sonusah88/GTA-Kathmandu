#!/usr/bin/env python3
"""Antigravity PreToolUse safety & legal compliance guard for GTA Kathmandu.

Reads Antigravity's camelCase JSON payload on stdin and emits strict protojson
on stdout:
  - {"decision": "allow"}
  - {"decision": "deny", "reason": "errorMessage: ..."}
"""

from __future__ import annotations

import json
import re
import sys
from typing import Any, Dict, Optional


LOCKED_LAT = "27.69034"
LOCKED_LON = "85.33590"

GOOGLE_SCRAPE_RE = re.compile(
    r"(maps\.googleapis\.com|earth\.google\.com|streetviewpixels-pa\.googleapis\.com|"
    r"cbk\d*\.google\.com|khms\d*\.google\.com|mt\d*\.google\.com)",
    re.IGNORECASE,
)

BULK_DELETE_CONTENT_RE = re.compile(
    r"(\brm\s+-[^\n]*[rf][^\n]*UEProject/Content|"
    r"\bgit\s+rm\s+-[^\n]*r[^\n]*UEProject/Content|"
    r"\bfind\s+[^\n]*UEProject/Content[^\n]*-delete|"
    r"shutil\.rmtree\([^\n]*UEProject/Content)",
    re.IGNORECASE,
)

DRONE_CAPTURE_RE = re.compile(
    r"(\b(drone|uav|quadcopter|mavic|phantom|ardupilot|px4|pix4d|dji)\b[^\n]*"
    r"(capture|flight|fly|survey|mission|waypoint|photogrammetry|tia|singha|maitighar|pashupatinath|kathmandu)|"
    r"(schedule|plan|fly|launch)[^\n]*\b(drone|uav)\b)",
    re.IGNORECASE,
)

ORIGIN_MUTATION_RE = re.compile(
    r"(ORIGIN_LAT_DEG\s*=|ORIGIN_LON_DEG\s*=|ORIGIN_UTM_E_M\s*=|ORIGIN_UTM_N_M\s*=|"
    r"CesiumGeoreference[^\n]*(OriginLatitude|OriginLongitude|SetOrigin)|"
    r"(sed|perl|python3?)\b[^\n]*(27\.69034|85\.33590|335902\.95|3064008\.09)[^\n]*(replace|sub|set))",
    re.IGNORECASE,
)


def _flatten_strings(obj: Any) -> str:
    if isinstance(obj, str):
        return obj
    if isinstance(obj, dict):
        return " ".join(f"{k}={_flatten_strings(v)}" for k, v in obj.items())
    if isinstance(obj, list):
        return " ".join(_flatten_strings(v) for v in obj)
    return str(obj) if obj is not None else ""


def evaluate_payload(payload: Dict[str, Any]) -> Optional[str]:
    """Return a violation errorMessage string if blocked, else None."""
    tool_call = payload.get("toolCall") or {}
    tool_name = str(tool_call.get("name", ""))
    args = tool_call.get("args") or {}
    text = _flatten_strings(args)

    if GOOGLE_SCRAPE_RE.search(text):
        return (
            "errorMessage: Google Maps Platform ToS §3.2.3 violation — "
            "automated access, scraping, or caching of maps.googleapis.com / earth.google.com "
            "is strictly forbidden. Use /browser visual inspection only for JSON style briefs."
        )

    if BULK_DELETE_CONTENT_RE.search(text):
        return (
            "errorMessage: Destructive bulk deletion of UEProject/Content/ is blocked. "
            "Commit a Git/LFS checkpoint and remove individual assets explicitly."
        )

    if DRONE_CAPTURE_RE.search(text):
        return (
            "errorMessage: Nepal CAAN / MoHA Drone No-Fly Zone violation — "
            "unauthorized drone capture is prohibited within 5 km of TIA and 1,000 m of "
            "Singha Durbar, Maitighar Mandala, and Pashupatinath. Use legal ground captures or open DEMs."
        )

    if ORIGIN_MUTATION_RE.search(text):
        # Allow if the exact locked coordinates are unchanged in a read/assert context
        if "assert" in text and LOCKED_LAT in text and LOCKED_LON in text:
            return None
        return (
            "errorMessage: Locked Geospatial Origin protection — "
            f"World Origin New Baneshwor Chowk ({LOCKED_LAT}, {LOCKED_LON}, EPSG:32645) "
            "cannot be altered via command or MCP tool."
        )

    # Extra check for MCP calls attempting to shift CesiumGeoreference origin
    if tool_name.startswith("mcp_") or tool_name == "call_mcp_tool":
        lowered = text.lower()
        if "originlatitude" in lowered or "originlongitude" in lowered:
            if LOCKED_LAT not in text or LOCKED_LON not in text:
                return (
                    "errorMessage: MCP CesiumGeoreference origin must remain locked at "
                    f"({LOCKED_LAT}, {LOCKED_LON})."
                )

    return None


def main() -> int:
    raw = sys.stdin.read().strip()
    if not raw:
        print(json.dumps({"decision": "allow"}))
        return 0

    try:
        payload = json.loads(raw)
    except json.JSONDecodeError as exc:
        print(json.dumps({
            "decision": "deny",
            "reason": f"errorMessage: Invalid PreToolUse JSON payload: {exc}",
        }))
        return 0

    violation = evaluate_payload(payload)
    if violation:
        print(violation, file=sys.stderr)
        print(json.dumps({"decision": "deny", "reason": violation}))
        return 0

    print(json.dumps({"decision": "allow"}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
