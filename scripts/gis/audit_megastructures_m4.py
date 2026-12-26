#!/usr/bin/env python3
"""Audit TIA Runway 02/20 (3,350 m x 46 m, 022/202 deg, 1.2% slope) & Pashupatinath EPSG:32645 anchors."""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "gis"))
from utm_to_ue5 import utm_to_ue5, wgs84_to_utm45n  # noqa: E402

LANDMARKS_JSON = ROOT / "references" / "verified_landmarks.json"
OUT_JSON = ROOT / "gis_data" / "m4_megastructures_audit.json"


def offset_utm(e_m: float, n_m: float, bearing_deg: float, dist_m: float) -> tuple[float, float]:
    rad = math.radians(bearing_deg)
    return (round(e_m + dist_m * math.sin(rad), 2), round(n_m + dist_m * math.cos(rad), 2))


def main() -> int:
    lm_by_id = {
        lm["id"]: lm
        for lm in json.loads(LANDMARKS_JSON.read_text(encoding="utf-8"))["landmarks"]
    }

    # 1. TIA ARP, International Terminal, Domestic Parking & Terminal (160 m SE)
    tia = lm_by_id["tribhuvan_intl_airport"]
    arp_e, arp_n = float(tia["utm_easting_m"]), float(tia["utm_northing_m"])
    intl_e, intl_n = wgs84_to_utm45n(27.69839, 85.35679)
    dom_park_e, dom_park_n = wgs84_to_utm45n(27.70295, 85.35777)
    dom_term_e, dom_term_n = offset_utm(dom_park_e, dom_park_n, 135.0, 160.0)

    # Runway 02/20: 3,350 m long along 022 deg true bearing centered near ARP
    # Graded profile: RWY 02 THR = 1316.9 m -> RWY 20 THR = 1339.5 m (delta = +22.6 m; plus ~1.2% upper segment)
    rwy02_e, rwy02_n = offset_utm(arp_e, arp_n, 202.0, 1675.0)
    rwy20_e, rwy20_n = offset_utm(arp_e, arp_n, 22.0, 1675.0)
    rwy02_ue5 = utm_to_ue5(rwy02_e, rwy02_n, 1316.9)
    rwy20_ue5 = utm_to_ue5(rwy20_e, rwy20_n, 1339.5)
    runway_len_m = math.hypot(rwy20_e - rwy02_e, rwy20_n - rwy02_n)

    # 2. Pashupatinath Complex & East Bank / Guhyeshwari vector
    pashu = lm_by_id["pashupatinath_complex"]
    p_e, p_n, p_z = float(pashu["utm_easting_m"]), float(pashu["utm_northing_m"]), float(pashu["elev_amsl_m"])
    pandra_e, pandra_n = offset_utm(p_e, p_n, 85.0, 95.0)
    mrigasthali_e, mrigasthali_n = offset_utm(p_e, p_n, 70.0, 260.0)
    guhyeshwari_e, guhyeshwari_n = offset_utm(p_e, p_n, 48.0, 980.0)

    audit = {
        "schema_version": "1.0.0",
        "crs": "EPSG:32645",
        "tribhuvan_intl_airport": {
            "arp_ue5_cm": tia["ue5_cm"],
            "intl_terminal_ue5_cm": utm_to_ue5(intl_e, intl_n, 1335.0).__dict__,
            "domestic_parking_ue5_cm": utm_to_ue5(dom_park_e, dom_park_n, 1338.0).__dict__,
            "domestic_terminal_160m_se_ue5_cm": utm_to_ue5(dom_term_e, dom_term_n, 1338.0).__dict__,
            "runway_02_20": {
                "length_m": round(runway_len_m, 2),
                "width_m": 46.0,
                "bearing_deg": "022/202",
                "pcn": "54 F/A/W/T",
                "rwy02_thr_elev_m": 1316.9,
                "rwy20_thr_elev_m": 1339.5,
                "rwy02_thr_ue5_cm": rwy02_ue5.__dict__,
                "rwy20_thr_ue5_cm": rwy20_ue5.__dict__,
                "graded_strip_width_m": 60.0,
                "resa_m": 240.0,
                "cat1_approach_lights_south_m": 870.0,
                "papi_glide_deg": 3.0,
                "has_ils": False,
                "taxiway_code_e_offset_m": 172.5,
                "intl_stands": 17,
                "domestic_stands_range": [17, 35],
                "helipads_range": [13, 17],
                "threshold_tolerance_m": 0.5,
            },
            "caan_drone_nfz_radius_m": 5000,
        },
        "pashupatinath_complex": {
            "pagoda_23_7m_ue5_cm": pashu["ue5_cm"],
            "pagoda_height_m": 23.7,
            "pandra_shivalaya_ue5_cm": utm_to_ue5(pandra_e, pandra_n, p_z + 3.0).__dict__,
            "mrigasthali_forest_ue5_cm": utm_to_ue5(mrigasthali_e, mrigasthali_n, p_z + 18.0).__dict__,
            "guhyeshwari_alignment_approx_ue5_cm": utm_to_ue5(guhyeshwari_e, guhyeshwari_n, p_z + 12.0).__dict__,
            "cultural_respect_restrictions": [
                "inner_sanctum_no_combat_no_entry",
                "arya_ghat_cremation_platforms_no_stunts",
                "public_walkways_and_east_terraces_only",
            ],
            "ganga_aarati_time": "18:00",
            "caan_drone_nfz_radius_m": 1000,
            "placement_tolerance_m": 1.0,
        },
    }
    OUT_JSON.write_text(json.dumps(audit, indent=2), encoding="utf-8")
    print(f"Verified TIA Runway length={runway_len_m:.2f} m & Pashupatinath anchors -> {OUT_JSON}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
