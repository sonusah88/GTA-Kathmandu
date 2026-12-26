#!/usr/bin/env python3
"""Unit tests for PreToolUse guard_tos_and_safety.py and PostToolUse lint_ue_and_gis.py."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GUARD_SCRIPT = ROOT / "scripts" / "hooks" / "guard_tos_and_safety.py"
LINT_SCRIPT = ROOT / "scripts" / "hooks" / "lint_ue_and_gis.py"


def run_hook(script: Path, payload: dict, cwd: Path) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(script)],
        input=json.dumps(payload),
        text=True,
        capture_output=True,
        cwd=str(cwd),
        check=False,
    )


def test_guard_blocks_google_scrape() -> None:
    bad_host = "maps." + "googleapis.com"
    payload = {
        "conversationId": "test-conv",
        "hookEventName": "PreToolUse",
        "cwd": str(ROOT),
        "toolCall": {
            "id": "t1",
            "name": "run_command",
            "args": {"CommandLine": f"curl -s https://{bad_host}/maps/api/streetview?location=27.69,85.33"},
        },
    }
    # Test from .agents/ directory (matching Antigravity hooks.json CWD)
    res = run_hook(GUARD_SCRIPT, payload, ROOT / ".agents")
    assert res.returncode == 0, res.stderr
    out = json.loads(res.stdout)
    assert out["decision"] == "deny", out
    assert "errorMessage:" in out["reason"], out


def test_guard_blocks_bulk_delete_content() -> None:
    payload = {
        "hookEventName": "PreToolUse",
        "toolCall": {
            "id": "t2",
            "name": "run_command",
            "args": {"CommandLine": "rm -rf UEProject/Content/Vehicles"},
        },
    }
    res = run_hook(GUARD_SCRIPT, payload, ROOT)
    out = json.loads(res.stdout)
    assert out["decision"] == "deny", out
    assert "UEProject/Content/" in out["reason"], out


def test_guard_blocks_unauthorized_drone_capture() -> None:
    payload = {
        "hookEventName": "PreToolUse",
        "toolCall": {
            "id": "t3",
            "name": "run_command",
            "args": {"CommandLine": "python3 plan_drone_flight.py --target singha_durbar --capture-uav"},
        },
    }
    res = run_hook(GUARD_SCRIPT, payload, ROOT)
    out = json.loads(res.stdout)
    assert out["decision"] == "deny", out
    assert "CAAN" in out["reason"], out


def test_guard_blocks_origin_mutation() -> None:
    payload = {
        "hookEventName": "PreToolUse",
        "toolCall": {
            "id": "t4",
            "name": "call_mcp_tool",
            "args": {"OriginLatitude": 27.70000, "OriginLongitude": 85.30000},
        },
    }
    res = run_hook(GUARD_SCRIPT, payload, ROOT)
    out = json.loads(res.stdout)
    assert out["decision"] == "deny", out
    assert "27.69034" in out["reason"], out


def test_guard_allows_valid_osm_command() -> None:
    payload = {
        "conversationId": "test-conv",
        "hookEventName": "PreToolUse",
        "cwd": str(ROOT),
        "toolCall": {
            "id": "t5",
            "name": "run_command",
            "args": {"CommandLine": "python3 scripts/gis/utm_to_ue5.py && curl -s https://overpass-api.de/api/status"},
        },
    }
    res = run_hook(GUARD_SCRIPT, payload, ROOT / ".agents")
    assert res.returncode == 0
    out = json.loads(res.stdout)
    assert out["decision"] == "allow", out


def test_lint_validates_python_cpp_json() -> None:
    # 1. Valid Python script
    res_py = run_hook(
        LINT_SCRIPT,
        {"hookEventName": "PostToolUse", "toolCall": {"name": "write_file", "args": {"Path": str(ROOT / "scripts/gis/utm_to_ue5.py")}}},
        ROOT,
    )
    assert res_py.returncode == 0, res_py.stderr
    assert json.loads(res_py.stdout) == {}

    # 2. Invalid JSON should exit non-zero and log error
    with tempfile.TemporaryDirectory() as tmp:
        bad_json = Path(tmp) / "broken.json"
        bad_json.write_text("{bad json", encoding="utf-8")
        res_bad = run_hook(
            LINT_SCRIPT,
            {"hookEventName": "PostToolUse", "toolCall": {"name": "write_file", "args": {"Path": str(bad_json)}}},
            ROOT,
        )
        assert res_bad.returncode == 1
        assert "Invalid JSON" in res_bad.stderr


if __name__ == "__main__":
    tests = [
        test_guard_blocks_google_scrape,
        test_guard_blocks_bulk_delete_content,
        test_guard_blocks_unauthorized_drone_capture,
        test_guard_blocks_origin_mutation,
        test_guard_allows_valid_osm_command,
        test_lint_validates_python_cpp_json,
    ]
    for fn in tests:
        fn()
        print(f"PASS: {fn.__name__}")
    print(f"All {len(tests)} hook tests passed.")
