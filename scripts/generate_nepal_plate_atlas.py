#!/usr/bin/env python3
"""Canonical entrypoint delegating to ktm-vehicle-physics-engineer plate atlas generator."""

from __future__ import annotations

import runpy
from pathlib import Path

TARGET = Path(__file__).resolve().parents[1] / ".agents" / "skills" / "ktm-vehicle-physics-engineer" / "scripts" / "generate_nepal_plate_atlas.py"

if __name__ == "__main__":
    runpy.run_path(str(TARGET), run_name="__main__")
