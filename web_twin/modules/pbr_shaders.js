import * as THREE from "three/webgpu";
import {
  attachNodeWeatheringMaterial,
  createTSLBuildingGlassMaterial,
  createTSLBuildingWallMaterial,
  createTSLFacadeAtlasMaterial,
  createTSLHighlandTerrainMaterial,
  createTSLRoadAsphaltMaterial,
} from "../src/shaders/tslKathmanduWeathering.js";

/**
 * WebGPU/TSL pass-through for CSMShadowNode (operates scene-wide automatically on WebGPURenderer).
 * Never injects GLSL onBeforeCompile patches.
 */
export function registerMaterialWithCSMAndShader(mat) {
  return attachNodeWeatheringMaterial(mat);
}

export function sanitizeSkyMaterial() {
  // Superseded cleanly by Three.js r188 TSL SkyMesh
}

export function createRoadAsphaltMaterial(roadTex, sharedUniforms) {
  return createTSLRoadAsphaltMaterial(roadTex, sharedUniforms);
}

export function createParallaxFacadeMaterial(facTex, sharedUniforms) {
  return createTSLFacadeAtlasMaterial(facTex, sharedUniforms);
}

export function createHighlandTerrainMaterial(detailTex, sharedUniforms, _csm, stoneTex = null) {
  return createTSLHighlandTerrainMaterial(detailTex, stoneTex, sharedUniforms);
}

export function createBuildingWallMaterial(plasterTex, sharedUniforms, brickTex = null) {
  return createTSLBuildingWallMaterial(plasterTex, sharedUniforms, brickTex);
}

export function createBuildingParallaxGlassMaterial(sharedUniforms) {
  return createTSLBuildingGlassMaterial(sharedUniforms);
}
