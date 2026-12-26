#!/usr/bin/env python3
"""Generate 2026 Hybrid Nepal (Bagmati Province) license plate PNG atlas & randomized plate registry.

Covers both:
  - 2026 DoTM Embossed Aluminum Plates (430x110 mm 4W, 300x80 mm 2W; Bagmati Province, Nepal Flag, NEP, RFID)
  - Legacy Hand-Painted Devanagari Plates (Private Red/White, Public Black/White, Tourist Green/White, Diplomatic Blue/White)
"""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path
from typing import Dict, List

from PIL import Image, ImageDraw, ImageFont

EMBEDDED_CLASSES: List[Dict[str, str]] = [
    {"id": "embossed_private_white_black", "style": "embossed_2026", "bg": "#F4F6F8", "fg": "#111111", "accent": "#003893", "prefix": "BAA", "desc": "2026 DoTM Embossed Private (White/Black)"},
    {"id": "embossed_public_yellow_black", "style": "embossed_2026", "bg": "#FBC02D", "fg": "#111111", "accent": "#003893", "prefix": "BAB", "desc": "2026 DoTM Embossed Public & Tourist (Yellow/Black)"},
    {"id": "embossed_gov_white_red", "style": "embossed_2026", "bg": "#F4F6F8", "fg": "#B71C1C", "accent": "#B71C1C", "prefix": "BAG", "desc": "2026 DoTM Embossed Government (White/Red)"},
    {"id": "embossed_diplomatic_white_blue", "style": "embossed_2026", "bg": "#F4F6F8", "fg": "#0D47A1", "accent": "#0D47A1", "prefix": "CD", "desc": "2026 DoTM Embossed Diplomatic (White/Blue)"},
    {"id": "legacy_private_red_white", "style": "legacy_devanagari", "bg": "#C62828", "fg": "#FFFFFF", "accent": "#FFFFFF", "prefix": "बा प्र ०१-०२५ च", "desc": "Legacy Hand-Painted Private (Red/White)"},
    {"id": "legacy_public_black_white", "style": "legacy_devanagari", "bg": "#181818", "fg": "#FFFFFF", "accent": "#FFFFFF", "prefix": "बा २ ख", "desc": "Legacy Hand-Painted Public (Black/White)"},
    {"id": "legacy_tourist_green_white", "style": "legacy_devanagari", "bg": "#1B5E20", "fg": "#FFFFFF", "accent": "#FFFFFF", "prefix": "बा १ प", "desc": "Legacy Hand-Painted Tourist (Green/White)"},
    {"id": "legacy_diplomatic_blue_white", "style": "legacy_devanagari", "bg": "#0D47A1", "fg": "#FFFFFF", "accent": "#FFFFFF", "prefix": "०७ सी डी", "desc": "Legacy Hand-Painted Diplomatic (Blue/White)"},
]

DEV_DIGITS = "०१२३४५६७८९"


def _to_dev_digits(num: int) -> str:
    return "".join(DEV_DIGITS[int(ch)] for ch in f"{num:04d}")


def _load_font(size: int, script: str = "latin") -> ImageFont.ImageFont:
    candidates = (
        [
            "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf",
            "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf",
        ]
        if script == "devanagari"
        else [
            "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
    )
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default()


def generate_unique_plates(seed: int = 2026, per_class: int = 8) -> List[Dict[str, str]]:
    rng = random.Random(seed)
    seen = set()
    generated: List[Dict[str, str]] = []
    for cls in EMBEDDED_CLASSES:
        for idx in range(per_class):
            while True:
                num = rng.randint(1001, 9999)
                if cls["style"] == "embossed_2026":
                    code = f"BAGMATI {cls['prefix']} {num:04d}"
                else:
                    code = f"{cls['prefix']} {_to_dev_digits(num)}"
                if code not in seen:
                    seen.add(code)
                    break
            generated.append({
                "slot": len(generated),
                "class_id": cls["id"],
                "style": cls["style"],
                "plate_text": code,
                "bg": cls["bg"],
                "fg": cls["fg"],
                "spec_4w_mm": "430x110" if cls["style"] == "embossed_2026" else "legacy_4w",
                "spec_2w_mm": "300x80" if cls["style"] == "embossed_2026" else "legacy_2w",
                "player_default": (cls["id"] == "embossed_private_white_black" and idx == 0),
            })
    return generated


def render_atlas_png(plates: List[Dict[str, str]], out_png: Path) -> None:
    """Render 4 columns x 16 rows = 64 unique Bagmati plates at 2048x1024."""
    cols, rows = 4, 16
    w, h = 2048, 1024
    cell_w, cell_h = w // cols, h // rows
    img = Image.new("RGB", (w, h), (30, 30, 30))
    draw = ImageDraw.Draw(img)
    font_lat_lg = _load_font(22, "latin")
    font_lat_sm = _load_font(12, "latin")
    font_dev_lg = _load_font(22, "devanagari")

    for idx, p in enumerate(plates[: cols * rows]):
        c, r = idx % cols, idx // cols
        x0, y0 = c * cell_w + 6, r * cell_h + 4
        x1, y1 = (c + 1) * cell_w - 6, (r + 1) * cell_h - 4
        draw.rounded_rectangle([(x0, y0), (x1, y1)], radius=6, fill=p["bg"], outline="#222222", width=2)

        if p["style"] == "embossed_2026":
            # Left Bagmati / Nepal Flag / NEP badge strip
            draw.rectangle([(x0 + 6, y0 + 6), (x0 + 46, y1 - 6)], fill="#E3E8EE", outline="#003893", width=1)
            # Mini Schedule 1 double-pennant silhouette
            draw.polygon([(x0 + 14, y0 + 10), (x0 + 36, y0 + 18), (x0 + 21, y0 + 18), (x0 + 36, y0 + 27), (x0 + 14, y0 + 27)], fill="#DC143C", outline="#003893")
            draw.text((x0 + 12, y1 - 22), "NEP", fill="#003893", font=font_lat_sm)
            draw.text((x0 + 58, y0 + 16), p["plate_text"], fill=p["fg"], font=font_lat_lg)
            draw.text((x1 - 44, y0 + 10), "RFID", fill="#666666", font=font_lat_sm)
        else:
            draw.text((x0 + 24, y0 + 16), p["plate_text"], fill=p["fg"], font=font_dev_lg)

    img.save(out_png)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate 2026 Hybrid Nepal Bagmati License Plate Atlas.")
    parser.add_argument("--out-dir", type=Path, default=Path("UEProject/Content/Vehicles/Plates"))
    args = parser.parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    plates = generate_unique_plates(seed=2026, per_class=8)
    atlas_png = args.out_dir / "nepal_plates_hybrid_2026_atlas.png"
    atlas_json = args.out_dir / "nepal_plates_hybrid_2026_atlas.json"

    render_atlas_png(plates, atlas_png)
    atlas_json.write_text(json.dumps({"total_plates": len(plates), "plates": plates}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Generated {atlas_png} (2048x1024) and {atlas_json} ({len(plates)} unique Bagmati plates)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
