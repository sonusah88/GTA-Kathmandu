import * as THREE from "three";

export const GTAVColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposureTrim: { value: 1.0 },
    uBlackPoint: { value: 0.018 },
    uWhitePoint: { value: 0.985 },
    uContrast: { value: 1.12 },
    uSaturation: { value: 1.08 },
    uVibrance: { value: 0.22 },
    uShadowTint: { value: new THREE.Color(0.86, 0.93, 1.04) },
    uMidtoneTint: { value: new THREE.Color(1.01, 1.00, 0.98) },
    uHighlightTint: { value: new THREE.Color(1.06, 1.01, 0.93) },
    uTemperature: { value: 0.04 },
    uTint: { value: -0.01 },
    uVignetteStrength: { value: 0.24 },
    uVignetteSoftness: { value: 0.62 },
    uSharpenAmount: { value: 0.14 },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
  },

  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uExposureTrim;
    uniform float uBlackPoint;
    uniform float uWhitePoint;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVibrance;
    uniform vec3 uShadowTint;
    uniform vec3 uMidtoneTint;
    uniform vec3 uHighlightTint;
    uniform float uTemperature;
    uniform float uTint;
    uniform float uVignetteStrength;
    uniform float uVignetteSoftness;
    uniform float uSharpenAmount;
    uniform vec2 uResolution;

    varying vec2 vUv;

    float getLuma(vec3 c) {
      return dot(c, vec3(0.2126, 0.7152, 0.0722));
    }

    vec3 applyMicroSharpen(vec2 uv, vec3 center) {
      if (uSharpenAmount <= 0.001) return center;
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 n = texture2D(tDiffuse, uv + vec2(0.0, texel.y)).rgb;
      vec3 s = texture2D(tDiffuse, uv - vec2(0.0, texel.y)).rgb;
      vec3 e = texture2D(tDiffuse, uv + vec2(texel.x, 0.0)).rgb;
      vec3 w = texture2D(tDiffuse, uv - vec2(texel.x, 0.0)).rgb;
      vec3 blur = (n + s + e + w) * 0.25;
      vec3 detail = clamp(center - blur, -0.08, 0.08);
      return center + detail * uSharpenAmount;
    }

    vec3 applySplitToning(vec3 col) {
      float luma = clamp(getLuma(col), 0.0, 1.0);
      float shadowW = 1.0 - smoothstep(0.0, 0.45, luma);
      float highlightW = smoothstep(0.50, 1.0, luma);
      float midW = clamp(1.0 - shadowW - highlightW, 0.0, 1.0);
      vec3 grade = shadowW * uShadowTint + midW * uMidtoneTint + highlightW * uHighlightTint;
      return col * grade;
    }

    vec3 applyFilmicContrast(vec3 col, float contrast) {
      vec3 centered = col - 0.5;
      vec3 curved = centered * contrast + 0.5;
      vec3 softS = col * col * (3.0 - 2.0 * col);
      return mix(clamp(curved, 0.0, 1.0), softS, clamp((contrast - 1.0) * 0.35, 0.0, 0.35));
    }

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      col = applyMicroSharpen(vUv, col);

      // 1. Exposure trim & Black/White point anchoring (eliminates grey/white haze)
      col *= uExposureTrim;
      col = clamp((col - uBlackPoint) / max(0.001, (uWhitePoint - uBlackPoint)), 0.0, 1.0);

      // 2. White Balance (Temperature & Tint)
      col.r *= (1.0 + uTemperature * 0.08 + uTint * 0.03);
      col.g *= (1.0 - uTint * 0.04);
      col.b *= (1.0 - uTemperature * 0.08 + uTint * 0.02);
      col = clamp(col, 0.0, 1.0);

      // 3. 3-Way GTA V Split Toning (cool shadows, warm highlights)
      col = applySplitToning(col);

      // 4. Filmic S-Curve Contrast
      col = applyFilmicContrast(col, uContrast);

      // 5. Smart Vibrance + Global Saturation
      float luma = getLuma(col);
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float curSat = maxC - minC;
      float vibAmt = uVibrance * (1.0 - clamp(curSat * 1.4, 0.0, 1.0));
      col = mix(vec3(luma), col, uSaturation + vibAmt);

      // 6. Subtle Cinema Vignette
      vec2 dist = vUv - 0.5;
      float vig = smoothstep(0.85, 0.85 - uVignetteSoftness, length(dist));
      col *= mix(1.0 - uVignetteStrength, 1.0, vig);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};
