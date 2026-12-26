import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { Pass } from "three/addons/postprocessing/Pass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { GTAVColorGradeShader } from "../src/rendering/GTAVColorGradeShader.js";

/**
 * Sanitizes THREE.Sky against NaN/Inf/HalfFloatType overflow at the solar disc
 * and caps maximum linear HDR radiance before rendering or baking into PMREM.
 */
export function sanitizeSkyMaterial(skyMesh, maxRadiance = 2.2) {
  const mat = skyMesh?.material;
  if (!mat || !mat.fragmentShader) return;
  const maxR = maxRadiance.toFixed(2);
  mat.fragmentShader = mat.fragmentShader.replace(
    "gl_FragColor = vec4( texColor, 1.0 );",
    `vec3 ktmSafeSky = mix(vec3(0.45, 0.65, 0.90), clamp(texColor, 0.0, ${maxR}), step(0.0, texColor));
    if (any(isnan(ktmSafeSky)) || any(isinf(ktmSafeSky))) ktmSafeSky = vec3(0.45, 0.65, 0.90);
    gl_FragColor = vec4(min(ktmSafeSky, vec3(${maxR})), 1.0);`
  );
  mat.needsUpdate = true;
}

const HDRSanitizeClampShader = {
  uniforms: {
    tDiffuse: { value: null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
      c = clamp(c, 0.0, 3.5);
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

class SceneStatsPass extends Pass {
  constructor(renderer) {
    super();
    this.needsSwap = false;
    this.renderer = renderer;
    this.calls = 0;
    this.triangles = 0;
  }
  render() {
    this.calls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  }
}

/**
 * Safely attaches CSM + a custom onBeforeCompile GLSL patch without overwriting CSM's hook.
 */
export function registerMaterialWithCSMAndShader(mat, csm, cacheKey, patchFn) {
  if (csm) {
    csm.setupMaterial(mat);
  }
  const prevCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    if (patchFn) patchFn(shader, renderer);
  };
  if (cacheKey) {
    mat.customProgramCacheKey = () => `${cacheKey}_${csm ? csm.cascades : 0}`;
  }
  mat.needsUpdate = true;
}

/**
 * Multi-layer procedural PBR Kathmandu road asphalt material:
 * - World-space macro variation (eliminates texture tiling)
 * - Kathmandu valley ochre-grey curb dust gradient along outer edges
 * - Monsoon wetness porosity darkening + puddle mirror masking via uWetness
 */
export function createRoadAsphaltMaterial(roadTex, sharedUniforms, csm) {
  const mat = new THREE.MeshStandardMaterial({
    map: roadTex.map,
    normalMap: roadTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: roadTex.roughnessMap,
    aoMap: roadTex.aoMap,
    aoMapIntensity: 0.72,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 1.05,
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: 0,
  });

  registerMaterialWithCSMAndShader(mat, csm, "ktm_asphalt_v2", (shader) => {
    shader.uniforms.uWetness = sharedUniforms.uWetness;
    shader.uniforms.uTime = sharedUniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWorldPos;\nvarying vec2 vRoadUv;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vRoadUv = uv;
        vec4 ktmWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          ktmWp = instanceMatrix * ktmWp;
        #endif
        ktmWp = modelMatrix * ktmWp;
        vWorldPos = ktmWp.xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uWetness;
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec2 vRoadUv;
        float ktmHash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float ktmNoise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = ktmHash21(i);
          float b = ktmHash21(i + vec2(1.0, 0.0));
          float c = ktmHash21(i + vec2(0.0, 1.0));
          float d = ktmHash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float macroA = ktmNoise2(vWorldPos.xz * 0.045);
        float macroB = ktmNoise2(vWorldPos.xz * 0.19);
        float sunBleach = mix(0.84, 1.14, macroA * 0.65 + macroB * 0.35);
        diffuseColor.rgb *= sunBleach;

        // Warm ochre-grey Kathmandu curbside dust along road UV edges (unless puddle-washed)
        float edgeDist = min(vRoadUv.x, 1.0 - vRoadUv.x);
        float dustFactor = smoothstep(0.16, 0.015, edgeDist) * (0.55 + 0.45 * macroB) * (1.0 - uWetness * 0.5);
        vec3 dustCol = vec3(0.31, 0.27, 0.22);
        diffuseColor.rgb = mix(diffuseColor.rgb, dustCol, dustFactor * 0.62);

        // Monsoon rain porosity darkening (deep charcoal #1e2126-#282c33 wet asphalt) + patchy world-space puddle mask
        float puddleNoise = ktmNoise2(vWorldPos.xz * 0.085) * 0.6 + ktmNoise2(vWorldPos.xz * 0.24) * 0.4;
        float puddleMask = smoothstep(0.58, 0.72, puddleNoise) * uWetness;
        float dampDarken = mix(1.0, 0.56, uWetness * 0.90 + puddleMask * 0.14);
        diffuseColor.rgb *= dampDarken;`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        float edgeR = smoothstep(0.16, 0.015, min(vRoadUv.x, 1.0 - vRoadUv.x));
        roughnessFactor = mix(roughnessFactor, 0.96, edgeR * 0.55 * (1.0 - uWetness));
        float pN = ktmNoise2(vWorldPos.xz * 0.085) * 0.6 + ktmNoise2(vWorldPos.xz * 0.24) * 0.4;
        float pMask = smoothstep(0.58, 0.72, pN) * uWetness;
        float fresnelGuard = smoothstep(0.06, 0.36, abs(normalize(cameraPosition - vWorldPos).y));
        float puddleRough = mix(0.28, 0.12, fresnelGuard);
        float targetWetRough = mix(0.42, puddleRough, smoothstep(0.58, 0.72, pN));
        roughnessFactor = mix(roughnessFactor, targetWetRough, uWetness);`
      );
  });

  return mat;
}

/**
 * Building Facade Material with Interior Room Parallax Glass + Ground Plinth Grime.
 */
export function createParallaxFacadeMaterial(facTex, sharedUniforms, csm) {
  const mat = new THREE.MeshStandardMaterial({
    map: facTex.map,
    roughnessMap: facTex.roughnessMap,
    normalMap: facTex.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    emissiveMap: facTex.emissiveMap,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
    roughness: 0.84,
    metalness: 0.05,
    envMapIntensity: 1.15,
  });

  registerMaterialWithCSMAndShader(mat, csm, "ktm_parallax_facade_v1", (shader) => {
    shader.uniforms.uNightMix = sharedUniforms.uNightMix;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWorldPos;\nvarying vec2 vFacUv;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vFacUv = uv;
        vec4 kWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          kWp = instanceMatrix * kWp;
        #endif
        kWp = modelMatrix * kWp;
        vWorldPos = kWp.xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uNightMix;\nvarying vec3 vWorldPos;\nvarying vec2 vFacUv;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        // Damp street-level plinth darkening near building base
        float plinth = smoothstep(0.10, 0.0, vFacUv.y);
        diffuseColor.rgb *= mix(1.0, 0.72, plinth);`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        // Specular window glass parallax interior depth (after roughnessFactor is sampled)
        float glassMask = 1.0 - smoothstep(0.08, 0.24, roughnessFactor);
        vec3 viewDirW = normalize(cameraPosition - vWorldPos);
        vec2 roomGrid = fract(vFacUv * 4.0 + viewDirW.xz * 0.08);
        float interiorWall = smoothstep(0.05, 0.95, roomGrid.x) * (0.4 + 0.6 * roomGrid.y);
        vec3 roomTint = mix(vec3(0.05, 0.09, 0.14), vec3(0.32, 0.25, 0.16), uNightMix) * (0.65 + 0.35 * interiorWall);
        diffuseColor.rgb = mix(diffuseColor.rgb, roomTint, glassMask * 0.58);`
      );
  });

  return mat;
}

const ScreenSpaceAOShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uCameraNear: { value: 0.3 },
    uCameraFar: { value: 28000.0 },
    uStrength: { value: 0.55 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uStrength;
    varying vec2 vUv;

    float getViewZ(vec2 uvCoord) {
      float fragCoordZ = texture2D(tDepth, uvCoord).x;
      return perspectiveDepthToViewZ(fragCoordZ, uCameraNear, uCameraFar);
    }

    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      float zCenter = getViewZ(vUv);
      // Skip sky & ultra-distant horizon cleanly
      if (zCenter < -320.0) {
        gl_FragColor = col;
        return;
      }
      vec2 texel = 1.0 / uResolution;
      float ao = 0.0;
      float radius = clamp(18.0 / max(2.0, -zCenter), 2.5, 11.0);
      vec2 dirs[8];
      dirs[0] = vec2(1.0, 0.0);
      dirs[1] = vec2(-1.0, 0.0);
      dirs[2] = vec2(0.0, 1.0);
      dirs[3] = vec2(0.0, -1.0);
      dirs[4] = vec2(0.707, 0.707);
      dirs[5] = vec2(-0.707, 0.707);
      dirs[6] = vec2(0.707, -0.707);
      dirs[7] = vec2(-0.707, -0.707);

      for (int i = 0; i < 8; i++) {
        float zSample = getViewZ(vUv + dirs[i] * texel * radius);
        float diff = zSample - zCenter;
        float rangeCheck = smoothstep(2.4, 0.12, abs(diff));
        ao += step(0.045, diff) * rangeCheck;
      }
      ao /= 8.0;
      float factor = clamp(1.0 - ao * uStrength, 0.42, 1.0);
      gl_FragColor = vec4(col.rgb * factor, col.a);
    }
  `,
};

/**
 * Creates the Linear-HDR -> Bloom -> OutputPass -> sRGB GTA V Color Grade Post-Processing Pipeline:
 * MSAA RenderTarget -> RenderPass -> StatsCapture -> Contact AO -> Selective HDR Bloom -> OutputPass -> GTAVColorGradeShader -> SMAA
 */
export function createGTAVisualComposer(renderer, scene, camera, width, height) {
  const renderTarget = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, renderTarget);
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const statsPass = new SceneStatsPass(renderer);
  composer.addPass(statsPass);

  const aoTarget = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)), {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  });
  aoTarget.depthTexture = new THREE.DepthTexture(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
  aoTarget.depthTexture.type = THREE.UnsignedIntType;

  const depthOverrideMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  const aoPass = new ShaderPass(ScreenSpaceAOShader);
  aoPass.uniforms.tDepth.value = aoTarget.depthTexture;
  aoPass.uniforms.uResolution.value.set(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
  composer.addPass(aoPass);

  // Kill NaN/Inf & cap extreme HDR spikes before Bloom mip pyramid blurs across screen
  const hdrClampPass = new ShaderPass(HDRSanitizeClampShader);
  composer.addPass(hdrClampPass);

  // Conservative selective HDR bloom (daytime >= 2.35, sunset >= 1.85, night >= 1.15)
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.08, 0.22, 2.35);
  composer.addPass(bloomPass);

  // Apply toneMapping (ACESFilmic / AgX) and Linear-to-sRGB conversion ONCE
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // GTA V Timecycle Color Correction in post-tonemapped [0, 1] sRGB space
  const gradePass = new ShaderPass(GTAVColorGradeShader);
  gradePass.uniforms.uResolution.value.set(width, height);
  composer.addPass(gradePass);

  const smaaPass = new SMAAPass();
  smaaPass.enabled = false;
  composer.addPass(smaaPass);

  return {
    composer,
    statsPass,
    aoTarget,
    aoPass,
    depthOverrideMat,
    hdrClampPass,
    bloomPass,
    outputPass,
    gradePass,
    smaaPass,
    renderWithOptions(aoEnabled) {
      if (aoEnabled && aoPass.enabled) {
        const prevBg = scene.background;
        scene.background = null;
        scene.overrideMaterial = depthOverrideMat;
        renderer.setRenderTarget(aoTarget);
        renderer.clear();
        renderer.render(scene, camera);
        scene.overrideMaterial = null;
        scene.background = prevBg;
        renderer.setRenderTarget(null);
      }
      renderer.info.reset();
      composer.render();
    },
    resize(w, h, pixelRatio) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(w, h);
      const aw = Math.max(1, Math.floor(w * 0.5));
      const ah = Math.max(1, Math.floor(h * 0.5));
      aoTarget.setSize(aw, ah);
      aoPass.uniforms.uResolution.value.set(aw, ah);
      gradePass.uniforms.uResolution.value.set(Math.max(1, Math.floor(w * pixelRatio)), Math.max(1, Math.floor(h * pixelRatio)));
    },
  };
}
