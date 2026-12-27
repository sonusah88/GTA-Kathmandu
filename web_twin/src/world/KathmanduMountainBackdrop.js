import * as THREE from "three/webgpu";
import {
  clamp,
  float,
  mix,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from "three/tsl";

/**
 * Pillar 1: 1:1 Kathmandu Valley Mahabharat Foothills & Snow-Capped Himalayan Backdrop.
 * WebGPU + TSL (MeshBasicNodeMaterial) 3x-repeated seamless 360-degree cyclorama with
 * silhouette sky mask, lower valley mist fusion, camera-locked parallax, and time-of-day weather tinting.
 */
export function buildKathmanduMountainBackdrop(scene) {
  const texLoader = new THREE.TextureLoader();

  const panoTex = texLoader.load("./public/textures/sky/kathmandu_hills_panorama.jpg");
  panoTex.colorSpace = THREE.SRGBColorSpace;
  panoTex.wrapS = THREE.RepeatWrapping;
  panoTex.wrapT = THREE.ClampToEdgeWrapping;
  panoTex.anisotropy = 8;

  const maskTex = texLoader.load("./public/textures/sky/kathmandu_hills_mask.png");
  maskTex.colorSpace = THREE.NoColorSpace;
  maskTex.wrapS = THREE.RepeatWrapping;
  maskTex.wrapT = THREE.ClampToEdgeWrapping;

  const uParallax = uniform(new THREE.Vector2(0, 0));
  const uAzimuth = uniform(0.22);
  const uSkyTint = uniform(new THREE.Color(0xf6f9fc));
  const uFogColor = uniform(new THREE.Color(0xa8bfd4));
  const uFogStrength = uniform(0.28);
  const uNightMix = uniform(0.0);

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    fog: false,
  });

  const baseUv = uv();
  // Repeat 4x around 360 deg cylinder so 3:1 seamless panorama keeps exact 1:1 natural mountain slope proportions
  const wrappedU = baseUv.x.mul(4.0).add(uAzimuth).add(uParallax.x);
  const shiftedV = clamp(baseUv.y.add(uParallax.y), float(0.002), float(0.998));
  const sampleUv = vec2(wrappedU, shiftedV);

  const panoRgb = texture(panoTex, sampleUv).rgb;
  const ridgeMask = texture(maskTex, sampleUv).r;

  const lowMist = float(1.0).sub(smoothstep(float(0.12), float(0.45), baseUv.y));
  const highRidgeCool = smoothstep(float(0.48), float(0.68), baseUv.y);

  const dayLit = panoRgb.mul(uSkyTint);
  // Subtle deep midnight mountain silhouette in linear space (~#0c121e sRGB) so peaks never glow brighter than night sky
  const nightSil = panoRgb.mul(vec3(0.008, 0.011, 0.020)).add(vec3(0.002, 0.004, 0.008).mul(highRidgeCool));
  const litMountain = mix(dayLit, nightSil, uNightMix);
  const mistedMountain = mix(litMountain, uFogColor, lowMist.mul(uFogStrength));

  mat.colorNode = mistedMountain;
  mat.opacityNode = smoothstep(float(0.56), float(0.95), ridgeMask);

  // Horizon ring calibrated so forested foothills sit just above rooftops & snowy Himalayas soar ~11-13 deg
  const cylGeo = new THREE.CylinderGeometry(4900, 4900, 2350, 96, 1, true);
  const backdropRing = new THREE.Mesh(cylGeo, mat);
  backdropRing.name = "KathmanduHimalayanCyclorama";
  backdropRing.position.set(0, 460, 0);
  backdropRing.frustumCulled = false;
  backdropRing.renderOrder = -4;
  scene.add(backdropRing);

  const tmpSkyCol = new THREE.Color();
  const tmpFogCol = new THREE.Color();

  function update(camPos, _sunDir, wPreset = null) {
    if (camPos) {
      backdropRing.position.x = camPos.x;
      backdropRing.position.z = camPos.z;
      backdropRing.position.y = camPos.y + 460;
      uParallax.value.set(camPos.x * 0.000004, -camPos.y * 0.000025);
    }

    if (wPreset) {
      uNightMix.value = wPreset.night ? 1.0 : 0.0;
      tmpFogCol.setHex(wPreset.fog || 0xa8bfd4);
      uFogColor.value.copy(tmpFogCol);

      if (wPreset.night) {
        uSkyTint.value.setHex(0x28354b);
        uFogStrength.value = 0.55;
      } else if (wPreset.name?.includes("Golden")) {
        uSkyTint.value.setHex(0xffc99e);
        uFogStrength.value = 0.34;
      } else if (wPreset.rain || wPreset.name?.includes("Monsoon") || wPreset.name?.includes("Cloudy")) {
        uSkyTint.value.setHex(0xb8c5d1);
        uFogStrength.value = wPreset.rain ? 0.58 : 0.42;
      } else if (wPreset.name?.includes("Haze")) {
        uSkyTint.value.setHex(0xf3dec4);
        uFogStrength.value = 0.45;
      } else {
        tmpSkyCol.setHex(0xf5f8fc);
        uSkyTint.value.copy(tmpSkyCol);
        uFogStrength.value = 0.26;
      }
    }
  }

  return { backdropRing, update };
}
