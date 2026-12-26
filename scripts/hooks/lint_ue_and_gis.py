#!/usr/bin/env python3
"""Antigravity PostToolUse linter for Python GIS scripts, UE5 C++ files, and JSON files."""

from __future__ import annotations

import json
import os
import py_compile
import sys
from pathlib import Path
from typing import List


def lint_python(path: Path) -> List[str]:
    errors: List[str] = []
    try:
        py_compile.compile(str(path), doraise=True)
    except py_compile.PyCompileError as exc:
        errors.append(f"Python syntax error in {path}: {exc}")
    return errors


def lint_cpp(path: Path) -> List[str]:
    errors: List[str] = []
    try:
        text = path.read_text(encoding="utf-8")
    except UnicodeDecodeError as exc:
        return [f"Non-UTF-8 encoding in {path}: {exc}"]

    if path.suffix == ".h" and "#pragma once" not in text:
        errors.append(f"C++ header {path} is missing '#pragma once'")

    if text.count("{") != text.count("}"):
        errors.append(f"Unbalanced curly braces in {path}")
    return errors


def lint_json(path: Path) -> List[str]:
    errors: List[str] = []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return [f"Invalid JSON in {path}: {exc}"]

    norm = str(path).replace("\\", "/")
    if "/landmarks/" in norm.lower() or "landmark" in path.name.lower():
        if isinstance(data, dict) and "crs" not in data and "utm_easting_m" not in data:
            errors.append(f"Landmark JSON {path} missing geospatial fields ('crs' or 'utm_easting_m')")
    return errors


def main() -> int:
    raw = sys.stdin.read().strip()
    if not raw:
        print("{}")
        return 0

    try:
        payload = json.loads(raw)
    except json.JSONDecodeError:
        print("{}")
        return 0

    args = (payload.get("toolCall") or {}).get("args") or {}
    file_path = args.get("Path") or args.get("TargetFile") or args.get("path")
    if not file_path:
        print("{}")
        return 0

    path = Path(file_path)
    if not path.is_absolute():
        cwd = payload.get("cwd") or os.getcwd()
        path = Path(cwd) / path

    if not path.exists() or not path.is_file():
        print("{}")
        return 0

    errors: List[str] = []
    suffix = path.suffix.lower()
    if suffix == ".py":
        errors = lint_python(path)
    elif suffix in {".h", ".hpp", ".cpp", ".cc"}:
        errors = lint_cpp(path)
    elif suffix == ".json":
        errors = lint_json(path)

    print("{}")
    if errors:
        for err in errors:
            print(f"[lint_ue_and_gis] {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
