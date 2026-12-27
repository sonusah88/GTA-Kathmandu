import { buildKathmanduDistrictBuildings } from "../buildings/KathmanduDistrictPlacer.js";

/**
 * Unified 3-Archetype Kathmandu Building Architecture Entrypoint
 * (delegates cleanly to modular KathmanduBuildingKit + KathmanduDistrictPlacer).
 */
export function buildKathmanduArchitecture(
  scene,
  buildings,
  surfaceSys,
  terrainSampler,
  sharedUniforms,
  csm = null,
  assetLib = null,
  maxAniso = 8
) {
  return buildKathmanduDistrictBuildings(
    scene,
    buildings,
    surfaceSys,
    terrainSampler,
    sharedUniforms,
    csm,
    assetLib,
    maxAniso
  );
}
