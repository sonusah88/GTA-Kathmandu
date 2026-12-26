#!/usr/bin/env python3
"""Canonical EPSG:32645 (UTM 45N) <-> Unreal Engine 5.8 coordinate converter.

World Origin (0, 0, 0) = New Baneshwor Chowk:
  WGS84 Lat/Lon: (27.69034, 85.33590)
  Elevation:     1308.0 m AMSL
  UTM Zone 45N:  E = 335902.95 m, N = 3064008.09 m

UE5 Axis Convention (1 UE unit = 1 cm, aligned with CesiumGeoreference):
  UE_X = +dE * 100.0   (+X = East)
  UE_Y = -dN * 100.0   (+Y = South)
  UE_Z = +dZ * 100.0   (+Z = Up)
"""

from __future__ import annotations

import argparse
import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Tuple

ORIGIN_LAT_DEG: float = 27.69034
ORIGIN_LON_DEG: float = 85.33590
ORIGIN_ELEV_M: float = 1308.0
ORIGIN_UTM_E_M: float = 335902.95
ORIGIN_UTM_N_M: float = 3064008.09
UTM_EPSG: str = "EPSG:32645"

# WGS84 ellipsoid constants for UTM Zone 45N (central meridian 87 deg E)
_WGS84_A = 6378137.0
_WGS84_F = 1.0 / 298.257223563
_WGS84_E2 = _WGS84_F * (2.0 - _WGS84_F)
_WGS84_EP2 = _WGS84_E2 / (1.0 - _WGS84_E2)
_UTM_K0 = 0.9996
_UTM45_LON0_RAD = math.radians(87.0)


@dataclass(frozen=True)
class UE5Coord:
    x_cm: float
    y_cm: float
    z_cm: float


def wgs84_to_utm45n(lat_deg: float, lon_deg: float) -> Tuple[float, float]:
    """Convert WGS84 (lat, lon) in degrees to UTM Zone 45N (easting, northing) in meters."""
    lat = math.radians(lat_deg)
    lon = math.radians(lon_deg)
    sin_lat = math.sin(lat)
    cos_lat = math.cos(lat)
    tan_lat = math.tan(lat)

    n = _WGS84_A / math.sqrt(1.0 - _WGS84_E2 * sin_lat * sin_lat)
    t = tan_lat * tan_lat
    c = _WGS84_EP2 * cos_lat * cos_lat
    a_val = cos_lat * (lon - _UTM45_LON0_RAD)

    e4 = _WGS84_E2 * _WGS84_E2
    e6 = e4 * _WGS84_E2
    m = _WGS84_A * (
        (1.0 - _WGS84_E2 / 4.0 - 3.0 * e4 / 64.0 - 5.0 * e6 / 256.0) * lat
        - (3.0 * _WGS84_E2 / 8.0 + 3.0 * e4 / 32.0 + 45.0 * e6 / 1024.0) * math.sin(2.0 * lat)
        + (15.0 * e4 / 256.0 + 45.0 * e6 / 1024.0) * math.sin(4.0 * lat)
        - (35.0 * e6 / 3072.0) * math.sin(6.0 * lat)
    )

    easting = 500000.0 + _UTM_K0 * n * (
        a_val
        + (1.0 - t + c) * (a_val ** 3) / 6.0
        + (5.0 - 18.0 * t + t * t + 72.0 * c - 58.0 * _WGS84_EP2) * (a_val ** 5) / 120.0
    )
    northing = _UTM_K0 * (
        m
        + n * tan_lat * (
            (a_val ** 2) / 2.0
            + (5.0 - t + 9.0 * c + 4.0 * c * c) * (a_val ** 4) / 24.0
            + (61.0 - 58.0 * t + t * t + 600.0 * c - 330.0 * _WGS84_EP2) * (a_val ** 6) / 720.0
        )
    )
    return (round(easting, 2), round(northing, 2))


def utm_to_ue5(easting_m: float, northing_m: float, elev_m: float = ORIGIN_ELEV_M) -> UE5Coord:
    """Convert EPSG:32645 (easting, northing, elevation in meters) to UE5 cm."""
    de = easting_m - ORIGIN_UTM_E_M
    dn = northing_m - ORIGIN_UTM_N_M
    dz = elev_m - ORIGIN_ELEV_M
    return UE5Coord(
        x_cm=round(de * 100.0, 4) + 0.0,
        y_cm=round(-dn * 100.0, 4) + 0.0,
        z_cm=round(dz * 100.0, 4) + 0.0,
    )


def ue5_to_utm(x_cm: float, y_cm: float, z_cm: float = 0.0) -> Tuple[float, float, float]:
    """Convert UE5 cm coordinates back to EPSG:32645 meters (easting, northing, elev)."""
    easting_m = ORIGIN_UTM_E_M + (x_cm / 100.0)
    northing_m = ORIGIN_UTM_N_M - (y_cm / 100.0)
    elev_m = ORIGIN_ELEV_M + (z_cm / 100.0)
    return (round(easting_m, 4), round(northing_m, 4), round(elev_m, 4))


def verify_landmarks_file(landmarks_path: Path) -> Dict[str, object]:
    """Verify round-trip UTM<->UE5 conversion and sequential leg distances."""
    data = json.loads(landmarks_path.read_text(encoding="utf-8"))
    by_id: Dict[str, dict] = {}
    max_roundtrip_err_m = 0.0

    for lm in data["landmarks"]:
        by_id[lm["id"]] = lm
        e_m = float(lm["utm_easting_m"])
        n_m = float(lm["utm_northing_m"])
        z_m = float(lm["elev_amsl_m"])
        ue = utm_to_ue5(e_m, n_m, z_m)
        rt_e, rt_n, rt_z = ue5_to_utm(ue.x_cm, ue.y_cm, ue.z_cm)
        err = math.sqrt((rt_e - e_m) ** 2 + (rt_n - n_m) ** 2 + (rt_z - z_m) ** 2)
        max_roundtrip_err_m = max(max_roundtrip_err_m, err)
        assert err == 0.0, f"Non-zero roundtrip error for {lm['id']}: {err} m"

        expected_ue = lm["ue5_cm"]
        assert abs(ue.x_cm - expected_ue["x"]) < 1e-3, f"X mismatch on {lm['id']}: {ue.x_cm} vs {expected_ue['x']}"
        assert abs(ue.y_cm - expected_ue["y"]) < 1e-3, f"Y mismatch on {lm['id']}: {ue.y_cm} vs {expected_ue['y']}"
        assert abs(ue.z_cm - expected_ue["z"]) < 1e-3, f"Z mismatch on {lm['id']}: {ue.z_cm} vs {expected_ue['z']}"

    leg_results: List[Dict[str, object]] = []
    for leg in data["sequential_legs"]:
        a = by_id[leg["from_id"]]
        b = by_id[leg["to_id"]]
        dist_m = math.hypot(
            float(b["utm_easting_m"]) - float(a["utm_easting_m"]),
            float(b["utm_northing_m"]) - float(a["utm_northing_m"]),
        )
        diff_m = abs(dist_m - float(leg["expected_distance_m"]))
        assert diff_m <= 1.0, f"Leg {leg['from_id']}->{leg['to_id']} error {diff_m:.2f} m"
        leg_results.append({
            "leg": f"{leg['from_id']} -> {leg['to_id']}",
            "computed_m": round(dist_m, 2),
            "expected_m": leg["expected_distance_m"],
            "delta_m": round(diff_m, 2),
        })

    return {
        "landmark_count": len(data["landmarks"]),
        "max_roundtrip_err_m": round(max_roundtrip_err_m, 6),
        "leg_count": len(leg_results),
        "legs": leg_results,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="EPSG:32645 <-> UE5 coordinate utility")
    parser.add_argument("--verify", type=Path, help="Path to references/verified_landmarks.json")
    args = parser.parse_args()

    origin_ue = utm_to_ue5(ORIGIN_UTM_E_M, ORIGIN_UTM_N_M, ORIGIN_ELEV_M)
    assert origin_ue == UE5Coord(0.0, 0.0, 0.0), f"Origin mismatch: {origin_ue}"
    print(f"Verified Origin {UTM_EPSG} ({ORIGIN_UTM_E_M}, {ORIGIN_UTM_N_M}, {ORIGIN_ELEV_M}) -> {origin_ue}")

    if args.verify:
        summary = verify_landmarks_file(args.verify)
        print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
