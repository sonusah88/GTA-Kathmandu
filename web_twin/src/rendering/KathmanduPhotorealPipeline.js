import { createWebGPURenderEngine } from "./WebGPURenderEngine.js";

/**
 * Kathmandu Photorealism & Look-Dev Pipeline (Pillar 2):
 * Re-exports/wraps the single unified Three.js r188 WebGPURenderer + TSL RenderPipeline
 * (3-cascade practical CSMShadowNode, cool-slate GTAONode, controlled selective MRT Bloom,
 * SMAA, ACES Filmic tone mapping, and Kathmandu mountain-daylight color grade).
 */
export async function createKathmanduPhotorealPipeline(containerEl, scene, camera) {
  return createWebGPURenderEngine(containerEl, scene, camera);
}

export { createWebGPURenderEngine };
