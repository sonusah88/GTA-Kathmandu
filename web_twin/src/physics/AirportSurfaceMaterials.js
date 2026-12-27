/**
 * Physically Distinct Tribhuvan International Airport (VNKT) Surface Materials.
 * Tagging every airport collider/triangle lets vehicles & aircraft compute realistic
 * dry/monsoon grip, rolling drag, concrete slab expansion joints, speed-bump impulses,
 * and turf overrun deceleration every 1/120 s physics substep.
 */

export const TIA_SURFACE_MATERIALS = {
  RUNWAY_GROOVED_ASPHALT: {
    surfaceType: "RUNWAY_GROOVED_ASPHALT",
    dryGrip: 1.12,
    wetGrip: 0.78,
    rollingDrag: 0.012,
    jointPitchM: 0,
    bumpAmp: 0.002,
    kickupKind: "spray",
  },
  APRON_CONCRETE_SLABS: {
    surfaceType: "APRON_CONCRETE_SLABS",
    dryGrip: 1.00,
    wetGrip: 0.70,
    rollingDrag: 0.014,
    jointPitchM: 6.0,
    bumpAmp: 0.012,
    kickupKind: "spray",
  },
  BOULEVARD_ASPHALT: {
    surfaceType: "BOULEVARD_ASPHALT",
    dryGrip: 0.98,
    wetGrip: 0.72,
    rollingDrag: 0.016,
    jointPitchM: 0,
    bumpAmp: 0.004,
    kickupKind: "spray",
  },
  AIRFIELD_TURF_STRIP: {
    surfaceType: "AIRFIELD_TURF_STRIP",
    dryGrip: 0.58,
    wetGrip: 0.38,
    rollingDrag: 0.065,
    jointPitchM: 0,
    bumpAmp: 0.024,
    kickupKind: "turf",
  },
  EMBANKMENT_SLOPE_TERRACE: {
    surfaceType: "EMBANKMENT_SLOPE_TERRACE",
    dryGrip: 0.52,
    wetGrip: 0.34,
    rollingDrag: 0.085,
    jointPitchM: 0,
    bumpAmp: 0.030,
    kickupKind: "turf",
  },
};

/**
 * Classifies any world (x, z) point inside TIA (via runway SW coords and base surface kind)
 * into its exact physical surface material specification.
 */
export function classifyTIASurfaceMaterial(x, z, baseKind, s, w, terrainSlope = 0.0) {
  const inTIABounds = s >= -280 && s <= 3620 && w >= -420 && w <= 340;
  if (!inTIABounds) return null;

  if (baseKind === "runway") {
    return TIA_SURFACE_MATERIALS.RUNWAY_GROOVED_ASPHALT;
  }
  if (baseKind === "apron") {
    return TIA_SURFACE_MATERIALS.APRON_CONCRETE_SLABS;
  }
  if (baseKind === "taxiway") {
    // Link taxiways & Parallel P carry dense tarmac grip slightly below grooved runway
    return {
      ...TIA_SURFACE_MATERIALS.BOULEVARD_ASPHALT,
      surfaceType: "TAXIWAY_ASPHALT",
      dryGrip: 1.02,
      wetGrip: 0.73,
      rollingDrag: 0.014,
    };
  }
  if (
    baseKind === "tia_ramp" ||
    baseKind === "tia_roundabout" ||
    baseKind === "tia_parking" ||
    baseKind === "tia_forecourt"
  ) {
    return TIA_SURFACE_MATERIALS.BOULEVARD_ASPHALT;
  }

  // Off-tarmac ground inside TIA airfield safety strip (60 m wide) & 240 m RESAs
  if (s >= -260 && s <= 3600 && w >= -196 && w <= 220) {
    return TIA_SURFACE_MATERIALS.AIRFIELD_TURF_STRIP;
  }
  // Steep perimeter terraced flanks (22–32 deg)
  if (terrainSlope > 0.20 || w > 220 || w < -280) {
    return TIA_SURFACE_MATERIALS.EMBANKMENT_SLOPE_TERRACE;
  }
  return TIA_SURFACE_MATERIALS.AIRFIELD_TURF_STRIP;
}

/**
 * Evaluates physical vertical speed-bump & concrete slab expansion-joint impulses
 * along TIA roadways & aprons so tires thump realistically on suspension.
 */
export function evaluateTIASurfaceMicroBump(matSpec, s, w, speedMs) {
  if (!matSpec || speedMs < 0.8) return 0;
  let bump = 0;

  // 1. Concrete apron 6.0 m expansion-joint rhythmic thump-thump
  if (matSpec.jointPitchM > 0) {
    const phaseS = Math.abs((s % matSpec.jointPitchM) - matSpec.jointPitchM * 0.5);
    const phaseW = Math.abs((w % matSpec.jointPitchM) - matSpec.jointPitchM * 0.5);
    if (phaseS < 0.22 || phaseW < 0.22) {
      bump += matSpec.bumpAmp;
    }
  }

  // 2. Speed-bump rumble strips at Golden Gate Entrance (s ~ 1388..1396, w ~ -193..-200)
  //    and International Arrivals Exit Gate (s ~ 1514..1522, w ~ -234..-244)
  if (matSpec.surfaceType === "BOULEVARD_ASPHALT") {
    const dGate1 = Math.abs(s - 1392.0);
    const dArr = Math.abs(s - 1518.0);
    if (dGate1 < 1.8 && w < -184 && w > -212) {
      bump += Math.max(0, Math.cos((dGate1 / 1.8) * Math.PI * 0.5)) * 0.055;
    } else if (dArr < 1.6 && w < -222 && w > -252) {
      bump += Math.max(0, Math.cos((dArr / 1.6) * Math.PI * 0.5)) * 0.048;
    }
  }

  // 3. Soft valley turf / soil micro-undulation
  if (matSpec.surfaceType === "AIRFIELD_TURF_STRIP" || matSpec.surfaceType === "EMBANKMENT_SLOPE_TERRACE") {
    bump += (Math.sin(s * 1.9 + w * 1.3) * 0.5 + 0.5) * matSpec.bumpAmp;
  }

  return bump;
}
