import * as THREE from "three/webgpu";
import {
  Fn,
  abs,
  attribute,
  cameraPosition,
  clamp,
  color,
  dot,
  float,
  floor,
  fract,
  length,
  max,
  min,
  mix,
  mx_noise_float,
  normalLocal,
  normalWorld,
  positionLocal,
  positionWorld,
  pow,
  sin,
  cos,
  smoothstep,
  step,
  texture,
  time,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from "three/tsl";

/**
 * Attaches Shadow / CSM helper stub cleanly on WebGPURenderer (CSMShadowNode operates scene-wide from DirectionalLight).
 */
export function attachNodeWeatheringMaterial(mat) {
  return mat;
}

/**
 * Photo-scanned Poly Haven Asphalt + World-Space TSL Anti-Tiling, LHT Tire Tracks,
 * Dusty Ochre Curb Buildup & Monsoon Puddle Reflection Mask (`roughness 0.08–0.18`).
 */
export function createTSLRoadAsphaltMaterial(roadTex, sharedUniforms) {
  const mat = new THREE.MeshStandardNodeMaterial({
    map: roadTex.map,
    normalMap: roadTex.normalMap,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughnessMap: roadTex.roughnessMap,
    aoMap: roadTex.aoMap,
    aoMapIntensity: 0.78,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: 0,
  });

  const uWet = sharedUniforms.uWetnessNode;
  const texDiff = roadTex.map;
  const texRough = roadTex.roughnessMap;

  // Seamless world-space XZ sampling eliminates UV seams across crossing road ribbons & intersection aprons
  const wp = positionWorld;
  const roadUv = uv();
  const worldAsphUv = wp.xz.mul(0.155);
  const worldAsphUv2 = wp.xz.mul(0.068).add(vec2(1.7, 3.1));
  const baseDiff = texDiff
    ? mix(texture(texDiff, worldAsphUv).rgb, texture(texDiff, worldAsphUv2).rgb, float(0.28))
    : vec3(0.18, 0.19, 0.21);
  const macro = mx_noise_float(wp.xz.mul(0.036)).mul(0.5).add(0.5);
  const micro = mx_noise_float(wp.xz.mul(0.26)).mul(0.5).add(0.5);

  // Subtle asphalt patching + LHT dark wheel-track wear channels (u in [0.16..0.38] and [0.62..0.84])
  const trL = expBump(roadUv.x, 0.27, 0.11);
  const trR = expBump(roadUv.x, 0.73, 0.11);
  const tireTrack = clamp(trL.add(trR), 0.0, 1.0);
  const edgeMask = smoothstep(0.0, 0.06, roadUv.x).oneMinus().add(smoothstep(0.94, 1.0, roadUv.x));

  const dryAsphalt = baseDiff
    .mul(mix(0.84, 1.12, macro))
    .mul(mix(1.0, 0.80, tireTrack.mul(0.55)));
  const dustyEdge = mix(dryAsphalt, vec3(0.32, 0.29, 0.24), clamp(edgeMask, 0.0, 1.0).mul(0.34));

  // Monsoon puddle patches: low-frequency puddle pockets in world space
  const puddleNoise = mx_noise_float(wp.xz.mul(0.11).add(vec2(14.3, -7.8))).mul(0.5).add(0.5);
  const puddleMask = smoothstep(0.52, 0.78, puddleNoise.add(micro.mul(0.18))).mul(uWet);
  const wetColor = mix(dustyEdge.mul(0.54), dustyEdge.mul(0.42), puddleMask);

  mat.colorNode = mix(dustyEdge, wetColor, uWet);

  const texR = texRough ? texture(texRough, worldAsphUv).g : float(0.86);
  const dryRough = clamp(texR.sub(tireTrack.mul(0.22)), 0.60, 0.94);
  const wetRough = mix(float(0.32), float(0.09), puddleMask);
  mat.roughnessNode = mix(dryRough, wetRough, uWet);

  return mat;
}

/**
 * Multi-Elevation Kathmandu Mahabharat Forested Hills + Snow-Capped Himalayan Rim (TSL).
 * Preserves clear valley mist aerial perspective while giving mountain ridges crisp forest/rock/snow strata.
 */
export function createTSLMountainRimMaterial(grassTex, stoneTex, sharedUniforms) {
  const mat = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: 0.93,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });

  const wp = positionWorld;
  const slopeUp = clamp(abs(normalWorld.y), 0.0, 1.0);
  const ridgeVar = mx_noise_float(wp.xz.mul(0.0022)).mul(0.5).add(0.5);
  const detailNoise = mx_noise_float(wp.xz.mul(0.015)).mul(0.5).add(0.5);

  const forestTex = grassTex?.map
    ? texture(grassTex.map, wp.xz.mul(0.025)).rgb
    : vec3(0.18, 0.28, 0.19);
  const rockTex = stoneTex?.map
    ? texture(stoneTex.map, wp.xy.add(wp.zy).mul(0.018)).rgb
    : vec3(0.36, 0.38, 0.42);

  // Layered forest canopy + exposed granite cliff strata + crisp alpine snow above ~720 m
  const forestCol = mix(vec3(0.14, 0.23, 0.16), vec3(0.24, 0.34, 0.21), ridgeVar.mul(0.7).add(detailNoise.mul(0.3)))
    .mul(mix(vec3(0.72), vec3(1.18), forestTex));
  const cliffCol = mix(vec3(0.32, 0.34, 0.38), vec3(0.48, 0.49, 0.53), detailNoise)
    .mul(mix(vec3(0.78), vec3(1.15), rockTex));

  const rockWeight = smoothstep(0.86, 0.62, slopeUp).max(smoothstep(420.0, 740.0, wp.y));
  const snowMask = smoothstep(740.0, 960.0, wp.y.add(ridgeVar.mul(110.0))).mul(smoothstep(0.58, 0.84, slopeUp));
  const snowCol = mix(vec3(0.78, 0.86, 0.96), vec3(0.95, 0.97, 1.00), clamp(normalWorld.y, 0.0, 1.0));

  let col = mix(forestCol, cliffCol, rockWeight);
  col = mix(col, snowCol, snowMask);
  col = col.mul(mix(vec3(1.0), vertexColor(), float(0.25)));

  // Soft Kathmandu Valley aerial perspective: lower foothill bases fade softly into atmospheric blue-grey mist
  const camDist = cameraPosition.sub(wp).length();
  const distHaze = smoothstep(3200.0, 14500.0, camDist).mul(smoothstep(1350.0, 40.0, wp.y)).mul(0.52);
  const valleyMistCol = mix(vec3(0.56, 0.66, 0.78), vec3(0.12, 0.16, 0.24), sharedUniforms?.uNightMixNode || float(0.0));
  col = mix(col, valleyMistCol, clamp(distHaze, 0.0, 0.68));

  mat.colorNode = col;
  mat.roughnessNode = mix(float(0.92), float(0.68), snowMask);
  return mat;
}

function expBump(v, center, width) {
  const d = abs(v.sub(center)).div(float(width));
  return smoothstep(1.0, 0.0, clamp(d, 0.0, 1.0));
}

/**
 * Slope-Aware TSL Highland & Urban Block Terrain Shader:
 * - Flat green valley pasture / grass (<18 deg)
 * - Ochre river-terrace clay (18–34 deg)
 * - Stacked weathered stone / gabion masonry (>34 deg)
 * - Urban block concrete/paver infill driven by aUrbanMix attribute
 */
export function createTSLHighlandTerrainMaterial(grassTex, stoneTex, sharedUniforms) {
  const mat = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    map: grassTex?.map || null,
    normalMap: grassTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.60, 0.60),
    roughness: 0.92,
    metalness: 0.02,
  });

  const uWet = sharedUniforms.uWetnessNode;
  const aUrban = attribute("aUrbanMix", "float");
  const wp = positionWorld;
  const slopeUp = clamp(abs(normalWorld.y), 0.0, 1.0);
  const nMacro = mx_noise_float(wp.xz.mul(0.028)).mul(0.5).add(0.5);
  const nFine = mx_noise_float(wp.xz.mul(0.42)).mul(0.5).add(0.5);

  const nxA = abs(normalWorld.x), nyA = abs(normalWorld.y), nzA = abs(normalWorld.z);
  const wSum = nxA.add(nyA).add(nzA).add(0.001);
  const wSide = nxA.add(nzA).div(wSum);
  const slopeUv = mix(wp.xy, wp.zy, step(nzA, nxA)).mul(0.16);

  const grassFlat = grassTex?.map ? texture(grassTex.map, wp.xz.mul(0.18)).rgb : vec3(0.24, 0.36, 0.19);
  const grassSlope = grassTex?.map ? texture(grassTex.map, slopeUv).rgb : grassFlat;
  const grassBase = mix(grassFlat, grassSlope, wSide.mul(0.8)).mul(mix(0.82, 1.16, nMacro));

  const stoneBase = stoneTex?.map
    ? texture(stoneTex.map, wp.xy.add(wp.zy).mul(0.25)).rgb
    : mix(vec3(0.29, 0.28, 0.25), vec3(0.44, 0.41, 0.37), nFine);

  const clayCol = mix(grassBase.mul(vec3(1.12, 0.96, 0.72)), stoneBase, float(0.32));

  const wClay = smoothstep(0.955, 0.895, slopeUp);
  const wStone = smoothstep(0.845, 0.74, slopeUp);
  let triCol = mix(grassBase, clayCol, wClay);
  triCol = mix(triCol, stoneBase, wStone);

  // Urban commercial infill floor (muted concrete / dry alley stone)
  const urbanCol = mix(vec3(0.37, 0.36, 0.34), vec3(0.46, 0.44, 0.41), nMacro.mul(0.6).add(nFine.mul(0.4)));
  const urbanBlend = clamp(aUrban, 0.0, 1.0).mul(float(1.0).sub(wStone));
  triCol = mix(triCol, urbanCol, urbanBlend);

  const vCol = vertexColor();
  const baseWithTint = triCol.mul(mix(vec3(1.0), vCol, float(0.22)));
  mat.colorNode = mix(baseWithTint, baseWithTint.mul(0.72), uWet.mul(0.65));
  mat.roughnessNode = mix(float(0.90), float(0.48), uWet);

  return mat;
}

/**
 * Clean HD Background Facade Atlas Material (TSL) for far/midground city blocks:
 * Uses 1:1 mipmapped facade atlas UVs (no 2.4x mini-window aliasing) and smooth night glow.
 */
export function createTSLFacadeAtlasMaterial(facTex, sharedUniforms) {
  const mat = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    map: facTex?.map || null,
    normalMap: facTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: facTex?.roughnessMap || null,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.78,
  });

  const baseTex = facTex?.map ? texture(facTex.map, uv()).rgb : vec3(0.86, 0.84, 0.80);
  const vCol = vertexColor();
  const tinted = baseTex.mul(vCol);
  mat.colorNode = mix(tinted, tinted.mul(0.82), sharedUniforms.uWetnessNode.mul(0.45));

  if (facTex?.emissiveMap) {
    const em = texture(facTex.emissiveMap, uv()).rgb;
    mat.emissiveNode = em.mul(vec3(1.0, 0.76, 0.44)).mul(sharedUniforms.uNightMixNode.mul(0.28));
  }
  return mat;
}

/**
 * HD Weathered Kathmandu Stucco/Brick Building Wall Material (TSL):
 * Uses 16x-aniso mipmapped World-Space Triplanar sampling (zero stretched UVs, zero distant
 * sub-pixel noise strobe/jitter) with lifted sky-bounce fill so shaded walls show crisp masonry.
 */
export function createTSLBuildingWallMaterial(plasterTex, sharedUniforms, brickTex = null) {
  const mat = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    map: plasterTex?.map || null,
    normalMap: plasterTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: plasterTex?.roughnessMap || null,
    aoMap: plasterTex?.aoMap || null,
    aoMapIntensity: 0.52,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.84,
  });

  const wp = positionWorld;
  const vCol = vertexColor();
  // Smooth mipmapped world-space triplanar coordinates (zero high-frequency un-mipmapped noise!)
  const nx = abs(normalWorld.x);
  const nz = abs(normalWorld.z);
  const wX = nx.div(nx.add(nz).add(0.001));
  const uvFrontBack = wp.xy.mul(0.24);
  const uvLeftRight = wp.zy.mul(0.24);

  const pMap = plasterTex?.map;
  const plasterRgb = pMap
    ? mix(texture(pMap, uvFrontBack).rgb, texture(pMap, uvLeftRight).rgb, wX)
    : vec3(0.90, 0.88, 0.84);

  const bMap = brickTex?.map;
  const brickRgb = bMap
    ? mix(texture(bMap, uvFrontBack.mul(1.15)).rgb, texture(bMap, uvLeftRight.mul(1.15)).rgb, wX)
    : plasterRgb;

  // Use clean brick blend primarily when vertex tint is warm terracotta/brick (red > blue + 0.14)
  const brickTintMask = smoothstep(0.10, 0.22, vCol.r.sub(vCol.b));
  const baseTex = mix(plasterRgb, brickRgb.mul(vec3(1.12, 1.06, 1.02)), brickTintMask.mul(0.75));

  // Ultra-low-frequency macro weathering + subtle vertical monsoon drip streaks (zero distant aliasing)
  const macroVar = mx_noise_float(wp.xz.mul(0.022)).mul(0.5).add(0.5);
  const dripCol = mx_noise_float(vec2(wp.x.add(wp.z).mul(0.82), wp.y.mul(0.11))).mul(0.5).add(0.5);
  const dripMask = smoothstep(0.60, 0.92, dripCol).mul(0.16);
  const warmTone = mix(vec3(0.90, 0.89, 0.87), vec3(1.04, 1.02, 0.99), macroVar).mul(float(1.0).sub(dripMask));

  const tinted = mix(baseTex, vec3(0.88, 0.87, 0.85), float(0.24)).mul(vCol).mul(warmTone);
  mat.colorNode = mix(tinted, tinted.mul(0.80), sharedUniforms.uWetnessNode.mul(0.50));
  mat.roughnessNode = mix(float(0.86), float(0.56), sharedUniforms.uWetnessNode);

  return mat;
}

/**
 * Specialized Photo-Scanned Kathmandu Masonry PBR Material (brick / concrete / wood / roof tiles):
 * World-space triplanar 16x-aniso sampling + subtle rainwater drip patina + crisp mortar/grain relief.
 */
export function createTSLKathmanduMasonryMaterial({ pbrTex, sharedUniforms, roughness = 0.88, metalness = 0.0, normalScale = 0.85, uvScale = 0.34, tint = 0xffffff }) {
  const mat = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    color: tint,
    map: pbrTex?.map || null,
    normalMap: pbrTex?.normalMap || null,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: pbrTex?.roughnessMap || null,
    aoMap: pbrTex?.aoMap || null,
    aoMapIntensity: 0.60,
    roughness,
    metalness,
    envMapIntensity: 0.82,
  });

  const wp = positionWorld;
  const vCol = vertexColor();
  const nx = abs(normalWorld.x);
  const nz = abs(normalWorld.z);
  const wX = nx.div(nx.add(nz).add(0.001));
  const uvFB = wp.xy.mul(uvScale);
  const uvLR = wp.zy.mul(uvScale);

  const texRgb = pbrTex?.map
    ? mix(texture(pbrTex.map, uvFB).rgb, texture(pbrTex.map, uvLR).rgb, wX).mul(float(1.38))
    : vec3(0.86, 0.84, 0.80);

  const macro = mx_noise_float(wp.xz.mul(0.032)).mul(0.5).add(0.5);
  const drip = smoothstep(0.62, 0.94, mx_noise_float(vec2(wp.x.add(wp.z).mul(0.75), wp.y.mul(0.14))).mul(0.5).add(0.5)).mul(0.18);
  const weathered = texRgb.mul(vCol).mul(mix(0.88, 1.06, macro)).mul(float(1.0).sub(drip));

  mat.colorNode = mix(weathered, weathered.mul(0.78), sharedUniforms.uWetnessNode.mul(0.5));
  mat.roughnessNode = mix(float(roughness), float(Math.max(0.45, roughness - 0.28)), sharedUniforms.uWetnessNode);
  return mat;
}

/**
 * Architectural Window Glass Material with Subtle Daytime Reflections & Warm Night Room Glow (TSL).
 * Restrained roughness & clearcoat prevent distant sub-pixel specular sparkle aliasing.
 */
export function createTSLBuildingGlassMaterial(sharedUniforms) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    color: 0x3b5369,
    roughness: 0.18,
    metalness: 0.12,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const wp = positionWorld;
  // Subtle sash mullions + interior curtain depth hint across window panes
  const paneU = fract(uv().x.mul(2.0));
  const paneV = fract(uv().y.mul(2.0));
  const mullion = smoothstep(0.05, 0.08, paneU).mul(smoothstep(0.05, 0.08, paneV));
  const dayGlass = mix(vec3(0.16, 0.21, 0.26), vec3(0.28, 0.40, 0.50), mullion);
  mat.colorNode = dayGlass;

  const roomSeed = fract(sin(dot(floor(wp.xz.mul(0.35).add(wp.y.mul(0.28))), vec2(12.9898, 78.233))).mul(43758.545));
  const litMask = step(0.40, roomSeed).mul(sharedUniforms.uNightMixNode).mul(mullion);
  mat.emissiveNode = color(0xffc970).mul(litMask.mul(1.38));

  return mat;
}

/**
 * Open Streetfront Shop Interior Material (TSL):
 * Shaded cozy timber shelves in daytime, warm golden tungsten shop light at night.
 */
export function createTSLOpenShopMaterial(openShopAtlas, sharedUniforms) {
  const mat = new THREE.MeshStandardNodeMaterial({
    map: openShopAtlas.map,
    roughness: 0.68,
    metalness: 0.02,
    envMapIntensity: 0.65,
  });
  const em = texture(openShopAtlas.emissiveMap, uv()).rgb;
  const glowScale = mix(float(0.16), float(1.18), sharedUniforms.uNightMixNode);
  mat.emissiveNode = em.mul(vec3(1.0, 0.90, 0.72)).mul(glowScale);
  return mat;
}

/**
 * Animated TSL Foliage Wind Sway + Spherical Crown Lighting & Sunlit Leaf Translucency
 * (WebGPU + WebGL2 compatible; keeps shadowed shrub & canopy sides rich olive-green, never black).
 */
export function createTSLFoliageWindMaterial(options) {
  const {
    map,
    sharedUniforms,
    translucencyHex = 0x7cb342,
    ambientFloorHex = 0x3b5826,
    windSway = 0.16,
    windFreq = 1.5,
    windBaseY = 0.25,
    sphereCenterY = 0.6,
    alphaTest = 0.48,
    roughness = 0.84,
    isGrass = false,
  } = options;

  const mat = new THREE.MeshStandardNodeMaterial({
    map,
    alphaTest,
    depthWrite: true,
    side: THREE.DoubleSide,
    roughness,
    metalness: 0.0,
    envMapIntensity: 0.62,
  });

  const uWind = sharedUniforms.uWindStrengthNode;
  const hWeight = clamp(positionLocal.y.sub(float(windBaseY)).mul(isGrass ? 0.95 : 0.28), 0.0, 1.4);
  const phase = positionWorld.x.mul(0.22).add(positionWorld.z.mul(0.18));
  const swayX = sin(time.mul(windFreq).add(phase).add(positionLocal.y.mul(0.7))).mul(windSway).mul(uWind).mul(hWeight);
  const swayZ = cos(time.mul(windFreq * 1.9).add(phase.mul(1.6))).mul(windSway * 0.45).mul(uWind).mul(hWeight);

  mat.positionNode = positionLocal.add(vec3(swayX, float(0.0), swayZ));

  // Spherical outward normal blend eliminates dark silhouette cards on trees & shrubs
  const radialDir = positionLocal.sub(vec3(0.0, float(sphereCenterY), 0.0)).add(vec3(0.0, float(0.18), 0.0)).normalize();
  const targetDir = isGrass ? vec3(0.0, 1.0, 0.0) : radialDir;
  mat.normalNode = mix(normalLocal, targetDir, float(isGrass ? 0.85 : 0.72)).normalize();

  // Warm backlit leaf subsurface translucency + lifted daytime olive ambient floor (scales cleanly down at night)
  const dayWeight = float(1.0).sub(sharedUniforms.uNightMixNode.mul(0.86));
  const viewDir = cameraPosition.sub(positionWorld).normalize();
  const sunBack = sharedUniforms.uSunDirNode.negate().normalize();
  const backLit = pow(clamp(dot(viewDir, sunBack), 0.0, 1.0), 2.2);
  const baseSamp = map ? texture(map, uv()).rgb : vec3(0.32, 0.48, 0.24);
  const ambientLift = baseSamp.mul(color(ambientFloorHex)).mul(0.88);
  mat.emissiveNode = ambientLift.add(color(translucencyHex).mul(backLit.mul(0.24))).mul(dayWeight);

  return mat;
}

/**
 * 4-Layer World-Space Multi-Splat PBR Shader for Tinkune Ground (6.3-acre triangular park):
 * Blends (1) Lush Kathmandu Dubo Grass, (2) Sun-Dried Seasonal Valley Grass,
 * (3) Compacted Ochre-Brown Earth Paths & Clearings, (4) Fine Pebble Gravel Trim.
 */
export function createTSLTinkuneGroundMaterial({ grassTex, mudTex, gravelTex, sharedUniforms }) {
  const mat = new THREE.MeshStandardNodeMaterial({
    map: grassTex?.map || null,
    normalMap: grassTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.82, 0.82),
    aoMap: grassTex?.aoMap || null,
    aoMapIntensity: 0.65,
    roughness: 0.90,
    metalness: 0.0,
    envMapIntensity: 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const wp = positionWorld;
  const aPath = attribute("aPathMask", "float");
  const aEdge = attribute("aEdgeMask", "float");
  const aBerm = attribute("aBermMask", "float");

  // Multi-octave world-space fBM + 25 m / 80 m macro breakup (zero tiled grid from ground or aircraft)
  const n25 = mx_noise_float(wp.xz.mul(0.040)).mul(0.5).add(0.5);
  const n80 = mx_noise_float(wp.xz.mul(0.0125).add(vec2(7.3, -4.1))).mul(0.5).add(0.5);
  const nFine = mx_noise_float(wp.xz.mul(0.24)).mul(0.5).add(0.5);

  const uvGrass = wp.xz.mul(0.22);
  const uvMud = wp.xz.mul(0.24);
  const uvGravel = wp.xz.mul(0.32);

  const grassMapCol = grassTex?.map ? texture(grassTex.map, uvGrass).rgb : vec3(0.34, 0.46, 0.25);
  const mudMapCol = mudTex?.map ? texture(mudTex.map, uvMud).rgb : vec3(0.45, 0.37, 0.27);
  const gravelMapCol = gravelTex?.map ? texture(gravelTex.map, uvGravel).rgb : vec3(0.48, 0.47, 0.44);

  // Layer 1: Lush Kathmandu Dubo Grass (#4d6b38 to #627e44)
  const duboCol = grassMapCol.mul(mix(vec3(0.76, 0.94, 0.68), vec3(1.06, 1.18, 0.88), n25));
  // Layer 2: Sun-Dried Seasonal Valley Grass (#8a8352)
  const dryGrassCol = grassMapCol.mul(vec3(1.36, 1.24, 0.82)).mul(mix(0.88, 1.12, nFine));
  const dryMix = smoothstep(0.42, 0.74, n25.mul(0.65).add(n80.mul(0.35))).mul(float(1.0).sub(aBerm.mul(0.65)));
  let turf = mix(duboCol, dryGrassCol, dryMix.mul(0.72));

  // Layer 3: Compacted Ochre-Brown Earth & Worn Footpaths (#8b7355)
  const earthCol = mudMapCol.mul(mix(vec3(1.08, 0.96, 0.78), vec3(1.26, 1.14, 0.92), nFine));
  const patchWear = smoothstep(0.64, 0.88, n80.mul(0.7).add(n25.mul(0.3))).mul(float(1.0).sub(aBerm)).mul(0.48);
  const pathBlend = clamp(aPath.max(patchWear), 0.0, 1.0);
  turf = mix(turf, earthCol, pathBlend);

  // Layer 4: Fine Pebble Gravel & Drainage Trim (#7d7b74)
  const gravelCol = gravelMapCol.mul(mix(0.92, 1.12, nFine));
  turf = mix(turf, gravelCol, clamp(aEdge, 0.0, 1.0).mul(0.85));

  const macroLum = mix(0.86, 1.14, n25.mul(0.55).add(n80.mul(0.45)));
  const finalDay = turf.mul(macroLum);
  mat.colorNode = mix(finalDay, finalDay.mul(0.72), sharedUniforms.uWetnessNode.mul(0.65));

  const dryR = mix(float(0.84), float(0.96), clamp(pathBlend.mul(0.6).add(aEdge.mul(0.4)), 0.0, 1.0));
  mat.roughnessNode = mix(dryR, float(0.46), sharedUniforms.uWetnessNode);

  return mat;
}

/**
 * GPU-Instanced Wind-Swaying 3D Grass Carpet Shader (Tinkune Ground):
 * - Smoothly oriented upward normals (zero dark dots)
 * - Earthy root (#3b4d2b) -> sunlit warm green tips (#7ea14e / #99b05c)
 * - Smooth distance fade (55 m .. 110 m) into underlying PBR texture
 */
export function createTSLTinkuneGrassMaterial({ sharedUniforms }) {
  const mat = new THREE.MeshStandardNodeMaterial({
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });

  const wp = positionWorld;
  const bladeH = uv().y;
  const camDist = cameraPosition.sub(wp).length();
  const distFade = smoothstep(110.0, 55.0, camDist);

  const uWind = sharedUniforms.uWindStrengthNode;
  const swayPhase = wp.x.mul(0.24).add(wp.z.mul(0.19)).add(time.mul(2.1));
  const bend = bladeH.mul(bladeH).mul(0.12).mul(uWind);
  const wx = sin(swayPhase).mul(bend);
  const wz = cos(swayPhase.mul(0.85)).mul(bend.mul(0.6));

  mat.positionNode = vec3(
    positionLocal.x.add(wx),
    positionLocal.y.mul(distFade),
    positionLocal.z.add(wz)
  );
  // Upward-biased normal prevents dark blade silhouettes on sun-shaded sides
  mat.normalNode = mix(normalLocal, vec3(0.0, 1.0, 0.0), float(0.86)).normalize();

  const rootCol = color(0x3b4d2b);
  const tipCol = color(0x88ab54);
  const bladeCol = mix(rootCol, tipCol, smoothstep(0.05, 0.95, bladeH));
  mat.colorNode = bladeCol;

  const dayWeight = float(1.0).sub(sharedUniforms.uNightMixNode.mul(0.88));
  const viewDir = cameraPosition.sub(wp).normalize();
  const backLit = pow(clamp(dot(viewDir, sharedUniforms.uSunDirNode.negate().normalize()), 0.0, 1.0), 2.0);
  mat.emissiveNode = bladeCol.mul(0.22).add(color(0x99b05c).mul(backLit.mul(0.18))).mul(dayWeight);

  return mat;
}

/**
 * Natural Dusty-Earth & Patchy Valley Grass Verge Shader (replaces flat green strips beside KMC footpaths).
 */
export function createTSLRoadsideVergeMaterial({ grassTex, mudTex, sharedUniforms }) {
  const mat = new THREE.MeshStandardNodeMaterial({
    map: grassTex?.map || null,
    normalMap: grassTex?.normalMap || null,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.60,
  });

  const wp = positionWorld;
  const nMix = mx_noise_float(wp.xz.mul(0.16)).mul(0.5).add(0.5);
  const nMacro = mx_noise_float(wp.xz.mul(0.035)).mul(0.5).add(0.5);
  const gCol = grassTex?.map ? texture(grassTex.map, wp.xz.mul(0.32)).rgb : vec3(0.34, 0.44, 0.25);
  const dCol = mudTex?.map ? texture(mudTex.map, wp.xz.mul(0.30)).rgb : vec3(0.46, 0.39, 0.30);

  const patch = smoothstep(0.28, 0.72, nMix);
  const blended = mix(dCol.mul(vec3(1.12, 1.02, 0.88)), gCol.mul(vec3(0.95, 1.08, 0.82)), patch);
  const finalCol = blended.mul(mix(0.86, 1.12, nMacro));
  mat.colorNode = mix(finalCol, finalCol.mul(0.72), sharedUniforms.uWetnessNode.mul(0.6));
  mat.roughnessNode = mix(float(0.92), float(0.48), sharedUniforms.uWetnessNode);
  return mat;
}

/**
 * TSL Instanced Atlas Lookup for 2-Digit Traffic Countdown Timers & Pedestrian Walk/Stop Icons.
 */
export function createTSLSignalAtlasMaterial(atlasTex, isPed = false) {
  const mat = new THREE.MeshBasicNodeMaterial({
    map: atlasTex,
    toneMapped: false,
  });

  if (isPed) {
    const aPed = attribute("aPed", "vec2");
    const pUv = vec2(uv().x, aPed.x.add(uv().y.mul(0.5)));
    const samp = texture(atlasTex, pUv);
    mat.colorNode = samp.rgb.mul(aPed.y);
    mat.emissiveNode = samp.rgb.mul(aPed.y.mul(0.95));
  } else {
    const aDigit = attribute("aDigit", "vec3");
    const cellUv = vec2(aDigit.x.add(uv().x).mul(0.1), aDigit.y.add(uv().y).div(3.0));
    const samp = texture(atlasTex, cellUv);
    mat.colorNode = samp.rgb.mul(aDigit.z);
    mat.emissiveNode = samp.rgb.mul(aDigit.z.mul(0.95));
  }
  return mat;
}
