import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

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

        // Monsoon rain porosity darkening + world-space puddle mask
        float puddleNoise = ktmNoise2(vWorldPos.xz * 0.085) * 0.6 + ktmNoise2(vWorldPos.xz * 0.24) * 0.4;
        float puddleMask = smoothstep(0.54, 0.68, puddleNoise) * uWetness;
        float dampDarken = mix(1.0, 0.56, uWetness * 0.85 + puddleMask * 0.35);
        diffuseColor.rgb *= dampDarken;`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        float edgeR = smoothstep(0.16, 0.015, min(vRoadUv.x, 1.0 - vRoadUv.x));
        roughnessFactor = mix(roughnessFactor, 0.96, edgeR * 0.55 * (1.0 - uWetness));
        float pN = ktmNoise2(vWorldPos.xz * 0.085) * 0.6 + ktmNoise2(vWorldPos.xz * 0.24) * 0.4;
        float pMask = smoothstep(0.54, 0.68, pN) * uWetness;
        roughnessFactor = mix(roughnessFactor, mix(0.28, 0.07, pMask), uWetness);`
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

const GTAColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.06 },
    uWarmth: { value: 0.04 },
    uVignette: { value: 0.16 },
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
    uniform float uContrast;
    uniform float uWarmth;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;
      // Subtle split-tone: warm sunlit highlights, crisp cool shadow depth
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c += mix(vec3(-0.008, 0.0, 0.015), vec3(0.02, 0.01, -0.01), smoothstep(0.15, 0.75, luma)) * uWarmth * 4.0;
      c = clamp((c - 0.5) * uContrast + 0.5, 0.0, 65000.0);

      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignette;
      gl_FragColor = vec4(c * vig, tex.a);
    }
  `,
};

/**
 * Creates the HDR Post-Processing Pipeline:
 * MSAA RenderTarget -> RenderPass -> Screen-Space Contact AO -> Selective HDR Bloom -> GTA V Color Grade -> SMAA -> OutputPass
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

  const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.30, 0.42, 1.08);
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(GTAColorGradeShader);
  composer.addPass(gradePass);

  const smaaPass = new SMAAPass();
  smaaPass.enabled = false;
  composer.addPass(smaaPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    aoTarget,
    aoPass,
    depthOverrideMat,
    bloomPass,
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
      composer.render();
    },
    resize(w, h, pixelRatio) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(w, h);
      const aw = Math.max(1, Math.floor(w * 0.5));
      const ah = Math.max(1, Math.floor(h * 0.5));
      aoTarget.setSize(aw, ah);
      aoPass.uniforms.uResolution.value.set(aw, ah);
    },
  };
}
