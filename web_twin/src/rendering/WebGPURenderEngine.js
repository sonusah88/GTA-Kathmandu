import * as THREE from "three/webgpu";
import {
  Fn,
  clamp,
  dot,
  float,
  max,
  min,
  mix,
  mrt,
  normalView,
  emissive,
  output,
  pass,
  pow,
  renderOutput,
  screenUV,
  smoothstep,
  uniform,
  vec3,
  vec4,
} from "three/tsl";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { smaa } from "three/addons/tsl/display/SMAANode.js";
import { CSMShadowNode } from "three/addons/csm/CSMShadowNode.js";
import { SkyMesh } from "three/addons/objects/SkyMesh.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";

/**
 * Unified Three.js r188 WebGPURenderer (automatic WebGL2 fallback) + TSL RenderPipeline:
 * - Single-pass MRT (output + emissive + normalView + depth)
 * - 3-cascade CSMShadowNode on the main DirectionalLight (cascades: 3, maxFar: 280, practical)
 * - Ground-Truth Ambient Occlusion (GTAONode) with cool sky-shadow tint
 * - Selective MRT Emissive BloomNode (zero road/car-paint blowout)
 * - Linear-space SMAA -> renderOutput (ACESFilmic + sRGB) -> Los Santos / Kathmandu TSL Grade
 */
export async function createWebGPURenderEngine(containerEl, scene, camera) {
  const renderer = new THREE.WebGPURenderer({
    antialias: false, // Cleanly handled by TSL SMAANode
    powerPreference: "high-performance",
    outputBufferType: THREE.HalfFloatType,
    reversedDepthBuffer: true,
  });
  await renderer.init();
  renderer.info.autoReset = false;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r186+ WebGPURenderer standard PCF
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  containerEl.appendChild(renderer.domElement);

  const isWebGPU = Boolean(renderer.backend?.isWebGPUBackend);
  const activeBackendLabel = isWebGPU ? "WebGPU" : "WebGL2 Fallback";
  console.log(`[KTM_ENGINE] Active Rendering Backend: ${activeBackendLabel}`);

  // 1. Directional Sun Light + 3-Cascade Practical CSMShadowNode
  const sunLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sunLight.position.set(140, 180, 110);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.bias = -0.00032;
  sunLight.shadow.normalBias = 0.025;

  const csmNode = new CSMShadowNode(sunLight, {
    cascades: 1,
    maxFar: 145,
    mode: "practical",
    lightMargin: 75,
  });
  csmNode.fade = true;
  sunLight.shadow.shadowNode = csmNode;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Natural Himalayan sky (#9cc4eb) / warm valley-earth (#8c7b66) bounce fill so shaded facades remain readable
  const ambLight = new THREE.HemisphereLight(0x9cc4eb, 0x8c7b66, 1.05);
  scene.add(ambLight);

  // 2. TSL Volumetric-Cloud Physical SkyMesh (fits strictly inside tightened camera.far = 6500)
  const sky = new SkyMesh();
  sky.scale.setScalar(5600);
  sky.rayleigh.value = 1.45;
  sky.mieCoefficient.value = 0.0045;
  sky.mieDirectionalG.value = 0.82;
  sky.cloudCoverage.value = 0.38;
  sky.cloudDensity.value = 0.44;
  sky.cloudElevation.value = 0.55;
  scene.add(sky);

  // 3. Poly Haven 2K HDRI IBL Loader & Weather Cache (clamping 65k-nit solar spikes <= 3.6 linear HDR)
  const clampHdriRadiance = (tex, maxRad = 3.6) => {
    const data = tex?.image?.data;
    if (!data) return tex;
    if (data instanceof Uint16Array) {
      for (let i = 0; i < data.length; i += 4) {
        const r = THREE.DataUtils.fromHalfFloat(data[i]);
        const g = THREE.DataUtils.fromHalfFloat(data[i + 1]);
        const b = THREE.DataUtils.fromHalfFloat(data[i + 2]);
        const peak = Math.max(r, g, b);
        if (peak > maxRad || !Number.isFinite(peak)) {
          const s = Number.isFinite(peak) && peak > 0 ? maxRad / peak : 0.5;
          data[i] = THREE.DataUtils.toHalfFloat(Math.min(maxRad, r * s));
          data[i + 1] = THREE.DataUtils.toHalfFloat(Math.min(maxRad, g * s));
          data[i + 2] = THREE.DataUtils.toHalfFloat(Math.min(maxRad, b * s));
        }
      }
    } else if (data instanceof Float32Array) {
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const peak = Math.max(r, g, b);
        if (peak > maxRad || !Number.isFinite(peak)) {
          const s = Number.isFinite(peak) && peak > 0 ? maxRad / peak : 0.5;
          data[i] = Math.min(maxRad, r * s);
          data[i + 1] = Math.min(maxRad, g * s);
          data[i + 2] = Math.min(maxRad, b * s);
        }
      }
    }
    tex.needsUpdate = true;
    return tex;
  };

  const hdrLoader = new HDRLoader();
  const hdriFiles = {
    morning: "./public/hdri/kloofendal_48d_partly_cloudy_puresky.hdr",
    sunset: "./public/hdri/sunflowers_puresky.hdr",
    overcast: "./public/hdri/overcast_soil_puresky.hdr",
    dusk: "./public/hdri/kloppenheim_02_puresky.hdr",
    night: "./public/hdri/moonless_golf.hdr",
  };
  const hdriCache = {};
  const loadedHdris = [];

  const preloadHdris = Promise.allSettled(
    Object.entries(hdriFiles).map(async ([key, url]) => {
      try {
        const tex = clampHdriRadiance(await hdrLoader.loadAsync(url), 3.6);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        hdriCache[key] = tex;
        loadedHdris.push(url);
      } catch (err) {
        console.warn(`[HDRI] Failed loading ${url}:`, err);
      }
    })
  );

  // 4. Unified Single-Pass MRT RenderPipeline (GTAO + Selective Bloom + SMAA + ACES + Grade)
  const renderPipeline = new THREE.RenderPipeline(renderer);
  renderPipeline.outputColorTransform = false;

  const scenePass = pass(scene, camera, { samples: 0 });
  scenePass.setMRT(mrt({ output, emissive, normal: normalView }));

  const sceneColor = scenePass.getTextureNode("output");
  const sceneDepth = scenePass.getTextureNode("depth");
  const sceneNormal = scenePass.getTextureNode("normal");
  const sceneEmissive = scenePass.getTextureNode("emissive");

  const aoPass = ao(sceneDepth, sceneNormal, camera);
  aoPass.radius.value = 1.6;
  aoPass.thickness.value = 1.0;
  aoPass.scale.value = 1.35;
  aoPass.samples.value = 12;
  aoPass.resolutionScale = 0.5;

  const bloomPass = bloom(sceneEmissive, 0.32, 0.45, 1.0);

  const gradeUniforms = {
    uExpTrim: uniform(1.0),
    uBlack: uniform(0.015),
    uContrast: uniform(1.10),
    uSaturation: uniform(1.06),
    uTemp: uniform(0.03),
    uShadowTint: uniform(new THREE.Color(0.86, 0.92, 1.04)),
    uHighlightTint: uniform(new THREE.Color(1.05, 1.01, 0.93)),
    uVignette: uniform(0.18),
    uAoEnabled: uniform(1.0),
  };

  const applyLosSantosGrade = Fn(([srgbCol]) => {
    const c = clamp(srgbCol.rgb.mul(gradeUniforms.uExpTrim), 0.0, 1.0).toVar();
    // Soft black floor + gentle Filmic S-curve contrast
    c.assign(clamp(c.sub(gradeUniforms.uBlack).div(float(1.0).sub(gradeUniforms.uBlack)), 0.0, 1.0));
    c.assign(clamp(c.sub(0.5).mul(gradeUniforms.uContrast).add(0.5), 0.0, 1.0));

    // Subtle cool sky shadow / warm sunlit highlight split-toning
    const lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    const shMask = smoothstep(0.45, 0.05, lum);
    const hiMask = smoothstep(0.50, 0.95, lum);
    c.assign(mix(c, c.mul(gradeUniforms.uShadowTint), shMask.mul(0.28)));
    c.assign(mix(c, c.mul(gradeUniforms.uHighlightTint), hiMask.mul(0.22)));

    // Warm/cool white balance & disciplined saturation
    c.r.addAssign(gradeUniforms.uTemp.mul(0.045));
    c.b.subAssign(gradeUniforms.uTemp.mul(0.045));
    const l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c.assign(clamp(mix(vec3(l2), c, gradeUniforms.uSaturation), 0.0, 1.0));

    // Subtle edge vignette (zero dark corners)
    const distC = screenUV.sub(0.5).length();
    const vig = smoothstep(0.92, 0.42, distC).mul(1.0 - 0.18).add(0.18);
    const vigMix = mix(float(1.0), vig, gradeUniforms.uVignette);
    return vec4(c.mul(vigMix), srgbCol.a);
  });

  const buildPipelineGraph = (opts = { ao: true, aoRes: 0.5, bloom: true, smaa: true }) => {
    aoPass.resolutionScale = opts.aoRes ?? 0.5;
    gradeUniforms.uAoEnabled.value = opts.ao ? 1.0 : 0.0;

    let baseNode = sceneColor;
    if (opts.ao) {
      const aoVal = aoPass.getTextureNode().sample(screenUV).r;
      // Subtle cool slate contact occlusion under tires, curbs & shopfronts without blackening shaded walls
      const aoTint = mix(vec3(0.68, 0.72, 0.78), vec3(1.0), aoVal);
      baseNode = vec4(sceneColor.rgb.mul(aoTint), sceneColor.a);
    }

    const hdrCombined = opts.bloom
      ? vec4(min(baseNode.rgb.add(bloomPass.rgb), vec3(6.0)), baseNode.a)
      : vec4(min(baseNode.rgb, vec3(6.0)), baseNode.a);

    const aaNode = opts.smaa ? smaa(hdrCombined) : hdrCombined;
    const toneMapped = renderOutput(aaNode);
    renderPipeline.outputNode = applyLosSantosGrade(toneMapped);
    renderPipeline.needsUpdate = true;
  };

  buildPipelineGraph({ ao: true, aoRes: 0.5, bloom: true, smaa: true });

  return {
    renderer,
    renderPipeline,
    sunLight,
    csmNode,
    ambLight,
    sky,
    bloomPass,
    aoPass,
    gradeUniforms,
    hdriCache,
    loadedHdris,
    preloadHdris,
    isWebGPU,
    activeBackendLabel,
    setEnvironmentByKey(key, intensity = 0.42) {
      const tex = hdriCache[key];
      if (tex && scene.environment !== tex) {
        scene.environment = tex;
      }
      scene.environmentIntensity = intensity;
    },
    configureQuality({ ao: useAo, aoRes = 0.5, bloom: useBloom, smaa: useSmaa, shadowSize = 2048, pixelCap = 1.5 }) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelCap));
      sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      buildPipelineGraph({ ao: useAo, aoRes, bloom: useBloom, smaa: useSmaa });
    },
    renderFrame(camPos, sunDirVec) {
      // Snap sun position direction cleanly; CSMShadowNode aligns shadow cascades to texels
      sunLight.target.position.set(0, 0, 0);
      sunLight.position.set(
        sunDirVec.x * 200,
        Math.max(24, sunDirVec.y * 200),
        sunDirVec.z * 200
      );
      sunLight.target.updateMatrixWorld();
      sunLight.updateMatrixWorld();
      renderer.info.reset();
      renderPipeline.render();
      this.lastDrawCalls = renderer.info.render.drawCalls || renderer.info.render.frameCalls || renderer.info.render.calls || 0;
      this.lastTriangles = renderer.info.render.triangles || 0;
    },
    lastDrawCalls: 0,
    lastTriangles: 0,
    resize(w, h, pixelCap = 1.5) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelCap));
      renderer.setSize(w, h);
    },
  };
}
