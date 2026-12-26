#!/usr/bin/env python3
"""Generate UTF-8 Devanagari + bilingual Kathmandu street signage & shopboards for the Golden Vertical Slice."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

SIGNS = [
    {"id": "sign_baneshwor_chowk", "text_ne": "नयाँ बानेश्वर चोक", "text_en": "NEW BANESHWOR CHOWK", "bg": "#0D47A1", "fg": "#FFFFFF", "nea_utility_state": "underground_converted"},
    {"id": "sign_bicc_parliament", "text_ne": "संघीय संसद भवन (बी.आई.सी.सी.)", "text_en": "FEDERAL PARLIAMENT (BICC)", "bg": "#1B5E20", "fg": "#FFFFFF", "nea_utility_state": "underground_converted"},
    {"id": "sign_bijulibazar_bridge", "text_ne": "बिजुलीबजार धोबीखोला पुल", "text_en": "BIJULIBAZAR DHOBI KHOLA BRIDGE", "bg": "#0D47A1", "fg": "#FFFFFF", "nea_utility_state": "underground_converted"},
    {"id": "sign_babar_mahal", "text_ne": "बबरमहल रिभिजिटेड", "text_en": "BABAR MAHAL REVISITED", "bg": "#4E342E", "fg": "#FFF8E1", "nea_utility_state": "underground_converted"},
    {"id": "sign_singha_durbar", "text_ne": "सिंहदरबार दक्षिण गेट", "text_en": "SINGHA DURBAR SOUTH GATE", "bg": "#880E4F", "fg": "#FFFFFF", "nea_utility_state": "underground_converted"},
    {"id": "sign_maitighar_mandala", "text_ne": "माइतीघर मण्डला — बायाँ तर्फ मोड्नुहोस्", "text_en": "MAITIGHAR MANDALA — KEEP LEFT", "bg": "#0D47A1", "fg": "#FFFFFF", "nea_utility_state": "underground_converted"},
    {"id": "shop_everest_pharmacy", "text_ne": "बानेश्वर फार्मेसी तथा क्लिनिक", "text_en": "BANESHWOR PHARMACY & CLINIC", "bg": "#C62828", "fg": "#FFFFFF", "nea_utility_state": "underground_converted"},
    {"id": "shop_himalayan_bakery", "text_ne": "अन्नपूर्ण बेकरी र चिया पसल", "text_en": "ANNAPURNA BAKERY & TEA SHOP", "bg": "#E65100", "fg": "#FFFFFF", "nea_utility_state": "overhead_poles_present"},
]


def main() -> int:
    parser = argparse.ArgumentParser(description="Export bilingual Devanagari signage manifest + SVGs.")
    parser.add_argument("--out-dir", type=Path, default=Path("UEProject/Content/Traffic_Signs"))
    args = parser.parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    json_path = args.out_dir / "vertical_slice_signage.json"
    json_path.write_text(json.dumps({"signs": SIGNS}, ensure_ascii=False, indent=2), encoding="utf-8")

    # Export clean 1024x256 SVG strip atlas
    w, row_h = 1024, 160
    h = row_h * len(SIGNS)
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">']
    for i, s in enumerate(SIGNS):
        y = i * row_h
        svg.append(f'  <rect x="8" y="{y+8}" width="{w-16}" height="{row_h-16}" rx="10" fill="{s["bg"]}" stroke="#FFFFFF" stroke-width="4"/>')
        svg.append(f'  <text x="{w//2}" y="{y+70}" text-anchor="middle" font-family="Noto Sans Devanagari, sans-serif" font-size="38" font-weight="bold" fill="{s["fg"]}">{s["text_ne"]}</text>')
        svg.append(f'  <text x="{w//2}" y="{y+122}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="24" font-weight="bold" fill="{s["fg"]}">{s["text_en"]}</text>')
    svg.append("</svg>")
    (args.out_dir / "vertical_slice_signage_atlas.svg").write_text("\n".join(svg), encoding="utf-8")
    print(f"Exported {len(SIGNS)} UTF-8 Devanagari signage boards -> {args.out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
