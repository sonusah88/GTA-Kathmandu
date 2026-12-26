#!/usr/bin/env python3
"""Generate Nepal vehicle license plate atlas metadata and SVG templates."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Dict, List

PLATE_CATEGORIES: List[Dict[str, str]] = [
    {"id": "private_bagmati", "bg": "#FFFFFF", "fg": "#D32F2F", "text": "बा प्र ०१-०२५ च ४८१२", "desc": "Private Bagmati Province"},
    {"id": "public_transport", "bg": "#111111", "fg": "#FFFFFF", "text": "बा २ ख ४९१५", "desc": "Public Bus / Minibus"},
    {"id": "ev_green", "bg": "#2E7D32", "fg": "#FFFFFF", "text": "बा प्र ०१-००१ ज १२०४", "desc": "Electric Public / Tempo"},
    {"id": "government", "bg": "#FFFFFF", "fg": "#B71C1C", "text": "बा २ झ १०४२", "desc": "Government Plate"},
    {"id": "tourist", "bg": "#1B5E20", "fg": "#FFFFFF", "text": "बा १ प २१०८", "desc": "Tourist Vehicle"},
]


def build_svg(plates: List[Dict[str, str]]) -> str:
    row_h = 90
    width = 460
    height = row_h * len(plates)
    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">'
    ]
    for idx, p in enumerate(plates):
        y = idx * row_h
        lines.append(
            f'  <rect x="8" y="{y + 8}" width="{width - 16}" height="{row_h - 16}" rx="8" '
            f'fill="{p["bg"]}" stroke="#333333" stroke-width="3"/>'
        )
        lines.append(
            f'  <text x="{width // 2}" y="{y + 55}" text-anchor="middle" '
            f'font-family="Noto Sans Devanagari, sans-serif" font-size="30" font-weight="bold" '
            f'fill="{p["fg"]}">{p["text"]}</text>'
        )
    lines.append("</svg>")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Nepal number plate atlas SVG & JSON.")
    parser.add_argument("--out-dir", type=Path, default=Path("UEProject/Content/Vehicles/Plates"))
    args = parser.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    svg_path = args.out_dir / "nepal_plates_atlas.svg"
    meta_path = args.out_dir / "nepal_plates_atlas.json"

    svg_path.write_text(build_svg(PLATE_CATEGORIES), encoding="utf-8")
    meta_path.write_text(json.dumps({"plates": PLATE_CATEGORIES}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Generated {svg_path} and {meta_path} ({len(PLATE_CATEGORIES)} plate classes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
