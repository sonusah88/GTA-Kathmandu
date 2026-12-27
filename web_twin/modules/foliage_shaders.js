import { createTSLFoliageWindMaterial } from "../src/shaders/tslKathmanduWeathering.js";

/**
 * TSL Node-Based Kathmandu Foliage Wind & Leaf Translucency Material
 * (compatible with both WebGPURenderer and WebGL2 fallback; zero GLSL onBeforeCompile).
 */
export function createGTAVFoliageMaterial(options) {
  return createTSLFoliageWindMaterial(options);
}
