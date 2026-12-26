import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";

const ORIGIN_E = 335902.95;
const ORIGIN_N = 3064008.09;
const ORIGIN_Z = 1308.0;

const VEHICLES = [
  { name: "Scorpio Classic W110 (RHD)", plate: "BAGMATI BAA 2952 (2026 Embossed)", maxKmh: 165, accel: 16, color: 0x1e242b, w: 1.82, h: 1.99, l: 4.45, seatX: 0.42, wheels: 4 },
  { name: "Scorpio-N Z101 Trim (RHD)", plate: "BAGMATI BAA 6235 (2026 Embossed)", maxKmh: 175, accel: 20, color: 0x2c3a47, w: 1.92, h: 1.86, l: 4.66, seatX: 0.44, wheels: 4 },
  { name: "Sajha Yatayat 9m EV Bus (RHD)", plate: "BAGMATI BAB 9043 (EV Transit)", maxKmh: 75, accel: 9, color: 0x1b7a43, w: 2.50, h: 3.20, l: 9.00, seatX: 0.76, wheels: 4 },
  { name: "Safa Tempo 3-Wheeler EV", plate: "BAGMATI BAB 8227 (3W EV)", maxKmh: 44, accel: 10, color: 0x2e8b57, w: 1.47, h: 1.91, l: 3.07, seatX: 0.0, wheels: 3 },
];

const WEATHER_PRESETS = [
  { name: "Crisp Winter Morning", sky: 0x7cb8e8, fog: 0x9ec8eb, fogDensity: 0.00018, sunInt: 2.6, sunCol: 0xfff5e0, sunPos: [900, 1200, -700], amb: 0.85, night: false, rain: false },
  { name: "Clear Afternoon", sky: 0x62a8e5, fog: 0x8ec2eb, fogDensity: 0.00024, sunInt: 2.9, sunCol: 0xffffff, sunPos: [300, 1800, 200], amb: 0.9, night: false, rain: false },
  { name: "Morning Valley Haze", sky: 0xc9b99b, fog: 0xcab999, fogDensity: 0.00062, sunInt: 1.9, sunCol: 0xffd79b, sunPos: [1100, 650, -300], amb: 0.8, night: false, rain: false },
  { name: "Overcast Winter Sky", sky: 0x8d99a6, fog: 0x919ca8, fogDensity: 0.00045, sunInt: 1.2, sunCol: 0xdbe3eb, sunPos: [400, 1400, 300], amb: 0.95, night: false, rain: false },
  { name: "Monsoon Rainstorm", sky: 0x3b4856, fog: 0x435160, fogDensity: 0.00085, sunInt: 0.85, sunCol: 0xb8c8d8, sunPos: [200, 1200, 400], amb: 0.75, night: false, rain: true },
  { name: "Golden-Hour Sunset", sky: 0xd97848, fog: 0xc77758, fogDensity: 0.00042, sunInt: 2.4, sunCol: 0xff9b54, sunPos: [-1600, 420, 200], amb: 0.6, night: false, rain: false },
  { name: "Nighttime Urban + TIA Lights", sky: 0x09101d, fog: 0x0b1322, fogDensity: 0.00048, sunInt: 0.35, sunCol: 0x8aa8d8, sunPos: [-500, 1400, -500], amb: 0.38, night: true, rain: false },
];

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById("canvas-wrap").appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 16000);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enabled = false;
orbit.enableDamping = true;

const sun = new THREE.DirectionalLight(0xfff5e0, 2.6);
scene.add(sun);
const amb = new THREE.HemisphereLight(0xbad6f5, 0x3b362f, 0.85);
scene.add(amb);

let worldData = null;
let terrainSampler = () => 0;
let era2026 = false;
let biccClassicRoof = null;
let biccFireRoof = null;
let flagMesh = null;
let flagBasePos = null;
let aiAircraft = [];
let aiTraffic = [];
let rainSystem = null;
let nightLightsGroup = new THREE.Group();
scene.add(nightLightsGroup);

// Player state (Default First Playable Spawn = Koteshwor Chowk)
const player = {
  x: 1314.95,
  y: 12.0,
  z: 1323.09,
  heading: Math.PI * 0.78, // pointing NW toward Tinkune
  speedMs: 0,
  steer: 0,
  vehIdx: 0,
  camMode: 0, // 0=Chase, 1=RHD Cockpit, 2=Orbit
};
const keys = {};

function buildTerrain(t) {
  const geo = new THREE.PlaneGeometry(t.width_m, t.depth_m, t.cols - 1, t.rows - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const h = t.elev_rel_m[i];
    pos.setY(i, h);
    const norm = THREE.MathUtils.clamp((h + 25) / 70, 0, 1);
    const c = new THREE.Color().setHSL(0.28 - norm * 0.14, 0.24, 0.24 + norm * 0.16);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  // Offset so vertex (0,0) aligns to (west_x_m, north_z_m)
  geo.translate(t.west_x_m + t.width_m / 2, 0, t.north_z_m + t.depth_m / 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 }));
  scene.add(mesh);

  terrainSampler = (x, z) => {
    const fx = THREE.MathUtils.clamp((x - t.west_x_m) / t.step_m, 0, t.cols - 1.001);
    const fz = THREE.MathUtils.clamp((z - t.north_z_m) / t.step_m, 0, t.rows - 1.001);
    const c0 = Math.floor(fx), r0 = Math.floor(fz);
    const tx = fx - c0, tz = fz - r0;
    const i00 = r0 * t.cols + c0;
    const h00 = t.elev_rel_m[i00];
    const h10 = t.elev_rel_m[i00 + 1];
    const h01 = t.elev_rel_m[i00 + t.cols];
    const h11 = t.elev_rel_m[i00 + t.cols + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  };
}

function addRibbonLayer(lines, widthM, yLift, colorHex, filterFn = null) {
  const positions = [];
  for (const item of lines) {
    if (filterFn && !filterFn(item)) continue;
    const pts = item.pts || item;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0, z0] = pts[i];
      const [x1, y1, z1] = pts[i + 1];
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * (widthM * 0.5);
      const nz = (dx / len) * (widthM * 0.5);
      const ay = y0 + yLift, by = y1 + yLift;
      positions.push(
        x0 - nx, ay, z0 - nz, x0 + nx, ay, z0 + nz, x1 + nx, by, z1 + nz,
        x0 - nx, ay, z0 - nz, x1 + nx, by, z1 + nz, x1 - nx, by, z1 - nz
      );
    }
  }
  if (!positions.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.88, side: THREE.DoubleSide })));
}

function buildParksAndWater(data) {
  for (const p of data.parks) {
    if (p.pts.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(p.pts[0][0], p.pts[0][2]);
    for (let i = 1; i < p.pts.length; i++) shape.lineTo(p.pts[i][0], p.pts[i][2]);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(Math.PI / 2);
    const avgY = p.pts.reduce((s, v) => s + v[1], 0) / p.pts.length;
    const col = p.aero ? 0x3b404c : 0x2f6b3d;
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: THREE.DoubleSide }));
    mesh.position.y = avgY + (p.aero ? 0.25 : 0.18);
    scene.add(mesh);
  }
  for (const wp of data.water_polys) {
    if (wp.pts.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(wp.pts[0][0], wp.pts[0][2]);
    for (let i = 1; i < wp.pts.length; i++) shape.lineTo(wp.pts[i][0], wp.pts[i][2]);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(Math.PI / 2);
    const avgY = wp.pts.reduce((s, v) => s + v[1], 0) / wp.pts.length;
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x1d70a6, roughness: 0.22, metalness: 0.15, side: THREE.DoubleSide }));
    mesh.position.y = avgY + 0.35;
    scene.add(mesh);
  }
  addRibbonLayer(data.rivers, 16.0, 0.3, 0x247bb5);
  addRibbonLayer(data.roads, 14.0, 0.45, 0x30343c, (r) => r.hw.includes("trunk") || r.hw.includes("primary"));
  addRibbonLayer(data.roads, 8.5, 0.40, 0x3a3f48, (r) => r.hw.includes("secondary") || r.hw.includes("tertiary"));
  addRibbonLayer(data.roads, 5.2, 0.35, 0x454a54, (r) => !r.hw.includes("trunk") && !r.hw.includes("primary") && !r.hw.includes("secondary") && !r.hw.includes("tertiary"));
  addRibbonLayer(data.roads, 15.0, 1.1, 0x8a7d68, (r) => r.br);
}

function buildInstancedBuildings(buildings) {
  const palette = [0xd8c3a5, 0xc88d68, 0xb8c8d8, 0xd9d2c5, 0xb55d47, 0x9aa4b0];
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
  const inst = new THREE.InstancedMesh(geo, mat, buildings.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  for (let i = 0; i < buildings.length; i++) {
    const [x, y, z, w, h, d, rot, pIdx] = buildings[i];
    dummy.position.set(x, y + h * 0.5, z);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    col.setHex(palette[pIdx]);
    inst.setColorAt(i, col);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  scene.add(inst);
}

function buildHeroLandmarks(data) {
  const texLoader = new THREE.TextureLoader();
  const flagTex = texLoader.load("./assets/nepal_flag.png");

  // 1. Maitighar Mandala + 10m Schedule 1 Nepal Flag
  const mPos = [-1527.35, terrainSampler(-1527.35, -481.71), -481.71];
  const mandala = new THREE.Mesh(new THREE.CylinderGeometry(18, 19, 0.8, 36), new THREE.MeshStandardMaterial({ color: 0xc9b48d, roughness: 0.8 }));
  mandala.position.set(mPos[0], mPos[1] + 0.4, mPos[2]);
  scene.add(mandala);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 22, 12), new THREE.MeshStandardMaterial({ color: 0xdce3ec, metalness: 0.7, roughness: 0.3 }));
  mast.position.set(mPos[0], mPos[1] + 11, mPos[2]);
  scene.add(mast);

  const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.55 });
  new OBJLoader().load("./assets/nepal_flag.obj", (obj) => {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.material = flagMat;
        flagMesh = child;
        flagBasePos = child.geometry.attributes.position.array.slice();
      }
    });
    obj.rotation.x = -Math.PI / 2;
    obj.position.set(mPos[0], mPos[1] + 12.0, mPos[2]);
    scene.add(obj);
  });

  // 2. BICC Federal Parliament (+151.05, +64.09) with Era Toggle
  const bPos = [151.05, terrainSampler(151.05, 64.09), 64.09];
  const biccBase = new THREE.Mesh(new THREE.BoxGeometry(74, 16, 56), new THREE.MeshStandardMaterial({ color: 0xdccbb0, roughness: 0.75 }));
  biccBase.position.set(bPos[0], bPos[1] + 8, bPos[2]);
  scene.add(biccBase);
  biccClassicRoof = new THREE.Mesh(new THREE.CylinderGeometry(18, 25, 9, 24), new THREE.MeshStandardMaterial({ color: 0xb9543d, roughness: 0.65 }));
  biccClassicRoof.position.set(bPos[0], bPos[1] + 20.5, bPos[2]);
  scene.add(biccClassicRoof);
  biccFireRoof = new THREE.Mesh(new THREE.CylinderGeometry(15, 23, 3.2, 16), new THREE.MeshStandardMaterial({ color: 0x2a2523, roughness: 0.95 }));
  biccFireRoof.position.set(bPos[0], bPos[1] + 17.5, bPos[2]);
  biccFireRoof.visible = false;
  scene.add(biccFireRoof);

  // 3. Bijulibazar Twin Network Tied Arch Bridge (51.5m span)
  const bjPos = [-617.45, terrainSampler(-617.45, -224.41), -224.41];
  for (const offZ of [-7, 7]) {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(25.75, 0.45, 8, 24, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xe6edf5, metalness: 0.5, roughness: 0.35 })
    );
    arch.position.set(bjPos[0], bjPos[1] + 1.5, bjPos[2] + offZ);
    arch.rotation.y = 0.34;
    scene.add(arch);
  }

  // 4. Rani Pokhari (180x140 m) & 15m Ghantaghar Clock Tower
  const rpPos = [-1990.35, terrainSampler(-1990.35, -1967.51), -1967.51];
  const raniTemple = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 12), new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.7 }));
  raniTemple.position.set(rpPos[0], rpPos[1] + 4.5, rpPos[2]);
  scene.add(raniTemple);
  const ghPos = [-1855.8, terrainSampler(-1855.8, -1927.9), -1927.9];
  const ghTower = new THREE.Mesh(new THREE.BoxGeometry(6, 15, 6), new THREE.MeshStandardMaterial({ color: 0xf0ebe1, roughness: 0.7 }));
  ghTower.position.set(ghPos[0], ghPos[1] + 7.5, ghPos[2]);
  scene.add(ghTower);

  // 5. Pashupatinath 23.7m 2-Tier Gilded Pagoda + Aarati glow
  const pPos = [1230.55, terrainSampler(1230.55, -2239.71), -2239.71];
  const pBase = new THREE.Mesh(new THREE.BoxGeometry(16, 12, 16), new THREE.MeshStandardMaterial({ color: 0x9c4632, roughness: 0.8 }));
  pBase.position.set(pPos[0], pPos[1] + 6, pPos[2]);
  scene.add(pBase);
  const pRoof = new THREE.Mesh(new THREE.ConeGeometry(12, 11.7, 4), new THREE.MeshStandardMaterial({ color: 0xd9a738, metalness: 0.75, roughness: 0.3 }));
  pRoof.position.set(pPos[0], pPos[1] + 17.8, pPos[2]);
  pRoof.rotation.y = Math.PI / 4;
  scene.add(pRoof);

  // 6. TIA Runway 02/20 graded strip (3350m x 46m, 022/202 deg, 1316.9m -> 1339.5m)
  const rwy = data.m4_audit.tribhuvan_intl_airport.runway_02_20;
  const r02 = rwy.rwy02_thr_ue5_cm;
  const r20 = rwy.rwy20_thr_ue5_cm;
  const p0 = new THREE.Vector3(r02.x / 100, r02.z / 100 + 0.6, r02.y / 100);
  const p1 = new THREE.Vector3(r20.x / 100, r20.z / 100 + 0.6, r20.y / 100);
  const mid = p0.clone().add(p1).multiplyScalar(0.5);
  const rwyMesh = new THREE.Mesh(new THREE.BoxGeometry(46, 0.8, p0.distanceTo(p1)), new THREE.MeshStandardMaterial({ color: 0x242830, roughness: 0.82 }));
  rwyMesh.position.copy(mid);
  rwyMesh.lookAt(p1);
  scene.add(rwyMesh);

  // Night PAPI / Runway lights + Streetlights
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const lp = p0.clone().lerp(p1, t);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.6, 6, 6), new THREE.MeshBasicMaterial({ color: i < 3 ? 0xff4444 : 0xfff2b2 }));
    bulb.position.set(lp.x, lp.y + 1.2, lp.z);
    nightLightsGroup.add(bulb);
  }
  nightLightsGroup.visible = false;

  // AI Aircraft taking off/landing along Runway 02/20 over Koteshwor/Sinamangal
  for (let i = 0; i < 2; i++) {
    const plane = new THREE.Group();
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 34, 12), new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.3 }));
    fuse.rotation.x = Math.PI / 2;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(32, 0.5, 5.5), new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.4 }));
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 4), new THREE.MeshStandardMaterial({ color: 0xc62828 }));
    tail.position.set(0, 3.5, -14);
    plane.add(fuse, wing, tail);
    scene.add(plane);
    aiAircraft.push({ mesh: plane, phase: i * 0.5, p0, p1 });
  }
}

// Player Vehicle Mesh
const playerGroup = new THREE.Group();
const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1.82, 1.3, 4.45), new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.35, metalness: 0.45 }));
bodyMesh.position.y = 1.05;
const cabinMesh = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.72, 2.55), new THREE.MeshStandardMaterial({ color: 0x151a20, roughness: 0.25, metalness: 0.5 }));
cabinMesh.position.set(0, 1.9, -0.2);
const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 16), new THREE.MeshStandardMaterial({ color: 0x111111 }));
steeringWheel.position.set(0.42, 1.45, 0.65); // RHD right side
const headL = new THREE.SpotLight(0xfff4d6, 40, 120, Math.PI / 5, 0.4);
headL.position.set(0, 1.1, 2.2);
const headTarget = new THREE.Object3D();
headTarget.position.set(0, 0.2, 28);
playerGroup.add(bodyMesh, cabinMesh, steeringWheel, headL, headTarget);
headL.target = headTarget;
const wheelMeshes = [];
for (const [wx, wz] of [[-0.86, 1.34], [0.86, 1.34], [-0.86, -1.34], [0.86, -1.34]]) {
  const wm = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 14), new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.9 }));
  wm.rotation.z = Math.PI / 2;
  wm.position.set(wx, 0.38, wz);
  playerGroup.add(wm);
  wheelMeshes.push(wm);
}
scene.add(playerGroup);

function rebuildPlayerVehicle() {
  const v = VEHICLES[player.vehIdx];
  bodyMesh.scale.set(v.w / 1.82, (v.h * 0.65) / 1.3, v.l / 4.45);
  bodyMesh.material.color.setHex(v.color);
  cabinMesh.scale.set(v.w / 1.82, (v.h * 0.35) / 0.72, (v.l * 0.58) / 2.55);
  steeringWheel.position.x = v.seatX;
  wheelMeshes[0].visible = v.wheels === 4;
  wheelMeshes[1].position.x = v.wheels === 3 ? 0 : 0.86 * (v.w / 1.82);
  document.getElementById("veh-label").textContent = v.name;
  document.getElementById("plate-label").textContent = `Plate: ${v.plate}`;
}

function spawnLHTTraffic(roads) {
  const arterial = roads.filter((r) => (r.hw.includes("trunk") || r.hw.includes("primary")) && r.pts.length >= 4);
  const colors = [0x1b7a43, 0x2e8b57, 0xf2f4f7, 0xc62828, 0x264653, 0xe9c46a];
  for (let i = 0; i < Math.min(40, arterial.length); i++) {
    const r = arterial[(i * 7) % arterial.length];
    const isBus = i % 5 === 0;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(isBus ? 2.4 : 1.6, isBus ? 2.9 : 1.4, isBus ? 8.5 : 3.8),
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.45 })
    );
    scene.add(mesh);
    aiTraffic.push({ mesh, pts: r.pts, t: (i * 0.13) % 1, speed: isBus ? 0.025 : 0.045, dir: i % 2 === 0 ? 1 : -1 });
  }
}

function buildRain() {
  const count = 2500;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = (Math.random() - 0.5) * 160;
    arr[i * 3 + 1] = Math.random() * 60;
    arr[i * 3 + 2] = (Math.random() - 0.5) * 160;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  rainSystem = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xb9d6f2, size: 0.45, transparent: true, opacity: 0.65 }));
  rainSystem.visible = false;
  scene.add(rainSystem);
}

function applyWeather(idx) {
  const p = WEATHER_PRESETS[idx];
  scene.background = new THREE.Color(p.sky);
  scene.fog = new THREE.FogExp2(p.fog, p.fogDensity);
  sun.intensity = p.sunInt;
  sun.color.setHex(p.sunCol);
  sun.position.set(...p.sunPos);
  amb.intensity = p.amb;
  headL.intensity = p.night ? 75 : 0;
  nightLightsGroup.visible = p.night;
  if (rainSystem) rainSystem.visible = p.rain;
  document.getElementById("sel-weather").value = String(idx);
}

function toggleEra() {
  era2026 = !era2026;
  if (biccClassicRoof) biccClassicRoof.visible = !era2026;
  if (biccFireRoof) biccFireRoof.visible = era2026;
  const btn = document.getElementById("btn-era");
  btn.textContent = era2026 ? "Era: 2026 Post-Fire (E)" : "Era: Pre-Sept 2025 (E)";
  btn.classList.toggle("active", era2026);
}

function populateLandmarks(landmarks) {
  const container = document.getElementById("landmark-list");
  for (const lm of landmarks) {
    const btn = document.createElement("button");
    btn.className = "lm-btn";
    btn.textContent = `${lm.index}. ${lm.name}`;
    btn.onclick = () => {
      player.x = lm.ue5_cm.x / 100;
      player.z = lm.ue5_cm.y / 100;
      player.y = terrainSampler(player.x, player.z) + 0.2;
      player.speedMs = 0;
      document.getElementById("zone-name").textContent = lm.name;
    };
    container.appendChild(btn);
  }
}

function drawMinimap() {
  const canvas = document.getElementById("minimap");
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0e1520";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const t = worldData.terrain;
  const toMx = (x) => ((x - t.west_x_m) / t.width_m) * canvas.width;
  const toMy = (z) => ((z - t.north_z_m) / t.depth_m) * canvas.height;

  ctx.strokeStyle = "#2d7bb8";
  ctx.lineWidth = 2;
  for (const rv of worldData.rivers) {
    ctx.beginPath();
    rv.pts.forEach((p, idx) => (idx ? ctx.lineTo(toMx(p[0]), toMy(p[2])) : ctx.moveTo(toMx(p[0]), toMy(p[2]))));
    ctx.stroke();
  }
  ctx.strokeStyle = "#6e7a8c";
  ctx.lineWidth = 0.8;
  for (const rd of worldData.roads) {
    ctx.beginPath();
    rd.pts.forEach((p, idx) => (idx ? ctx.lineTo(toMx(p[0]), toMy(p[2])) : ctx.moveTo(toMx(p[0]), toMy(p[2]))));
    ctx.stroke();
  }

  for (const lm of worldData.landmarks) {
    ctx.fillStyle = "#4ef0b8";
    ctx.fillRect(toMx(lm.ue5_cm.x / 100) - 2, toMy(lm.ue5_cm.y / 100) - 2, 4, 4);
  }

  // Player dot
  const px = toMx(player.x), py = toMy(player.z);
  ctx.fillStyle = "#ff4d4d";
  ctx.beginPath();
  ctx.arc(px, py, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

async function init() {
  const [worldRes, bldgRes] = await Promise.all([fetch("./data/ktm_world.json"), fetch("./data/ktm_buildings.json")]);
  worldData = await worldRes.json();
  const buildings = await bldgRes.json();

  buildTerrain(worldData.terrain);
  buildParksAndWater(worldData);
  buildInstancedBuildings(buildings);
  buildHeroLandmarks(worldData);
  spawnLHTTraffic(worldData.roads);
  buildRain();
  populateLandmarks(worldData.landmarks);
  applyWeather(0);
  rebuildPlayerVehicle();

  player.y = terrainSampler(player.x, player.z);
  document.getElementById("loading").style.display = "none";

  // UI hooks
  document.getElementById("btn-cam").onclick = () => {
    player.camMode = (player.camMode + 1) % 3;
    const labels = ["Cam: Chase (C)", "Cam: RHD Cockpit (C)", "Cam: Free Orbit (C)"];
    document.getElementById("btn-cam").textContent = labels[player.camMode];
    orbit.enabled = player.camMode === 2;
    if (orbit.enabled) orbit.target.set(player.x, player.y + 1.5, player.z);
  };
  document.getElementById("btn-veh").onclick = () => {
    player.vehIdx = (player.vehIdx + 1) % VEHICLES.length;
    rebuildPlayerVehicle();
  };
  document.getElementById("btn-era").onclick = toggleEra;
  document.getElementById("sel-weather").onchange = (e) => applyWeather(Number(e.target.value));

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "KeyC") document.getElementById("btn-cam").click();
    if (e.code === "KeyV") document.getElementById("btn-veh").click();
    if (e.code === "KeyE") toggleEra();
    if (e.code === "KeyT") {
      const nxt = (Number(document.getElementById("sel-weather").value) + 1) % WEATHER_PRESETS.length;
      applyWeather(nxt);
    }
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let lastT = performance.now(), fpsAcc = 0, fpsCount = 0;
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    // Player RHD Vehicle Physics
    const vSpec = VEHICLES[player.vehIdx];
    const maxMs = vSpec.maxKmh / 3.6;
    const throttle = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const steerIn = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    if (keys.Space) {
      player.speedMs *= Math.max(0, 1 - 6.0 * dt);
    } else if (throttle !== 0) {
      player.speedMs = THREE.MathUtils.clamp(player.speedMs + throttle * vSpec.accel * dt, -maxMs * 0.3, maxMs);
    } else {
      player.speedMs *= Math.max(0, 1 - 1.2 * dt);
    }

    player.steer = THREE.MathUtils.lerp(player.steer, steerIn * 0.55, 8 * dt);
    if (Math.abs(player.speedMs) > 0.2) {
      player.heading += player.steer * (player.speedMs / 10) * dt * 1.8;
    }
    player.x += Math.sin(player.heading) * player.speedMs * dt;
    player.z += Math.cos(player.heading) * player.speedMs * dt;
    const targetY = terrainSampler(player.x, player.z);
    player.y = THREE.MathUtils.lerp(player.y, targetY, 15 * dt);

    playerGroup.position.set(player.x, player.y, player.z);
    playerGroup.rotation.set(0, player.heading, -player.steer * Math.min(1, Math.abs(player.speedMs) / 18) * 0.08);
    steeringWheel.rotation.z = player.steer * 2.2;

    // Camera modes
    if (player.camMode === 0) {
      const camBack = 9.5 + (Math.abs(player.speedMs) / 40) * 3.0;
      const cx = player.x - Math.sin(player.heading) * camBack;
      const cz = player.z - Math.cos(player.heading) * camBack;
      camera.position.lerp(new THREE.Vector3(cx, player.y + 4.0, cz), 7 * dt);
      camera.lookAt(player.x + Math.sin(player.heading) * 6, player.y + 1.6, player.z + Math.cos(player.heading) * 6);
    } else if (player.camMode === 1) {
      // RHD 1st-person cockpit view (+seatX on vehicle right)
      const rightX = Math.cos(player.heading) * vSpec.seatX;
      const rightZ = -Math.sin(player.heading) * vSpec.seatX;
      camera.position.set(player.x + rightX + Math.sin(player.heading) * 0.4, player.y + vSpec.h * 0.78, player.z + rightZ + Math.cos(player.heading) * 0.4);
      camera.lookAt(player.x + Math.sin(player.heading) * 30, player.y + vSpec.h * 0.75, player.z + Math.cos(player.heading) * 30);
    } else {
      orbit.update();
    }

    // Animate Schedule 1 Flag cloth wave (X=0 hoist pinned -> +X fly)
    if (flagMesh && flagBasePos) {
      const pos = flagMesh.geometry.attributes.position;
      const tSec = now * 0.003;
      for (let i = 0; i < pos.count; i++) {
        const bx = flagBasePos[i * 3];
        const bz = flagBasePos[i * 3 + 2];
        const pin = THREE.MathUtils.clamp(bx / 8.2, 0, 1);
        pos.setY(i, flagBasePos[i * 3 + 1] + Math.sin(bx * 0.9 - tSec * 2.5 + bz * 0.4) * 0.95 * pin);
      }
      pos.needsUpdate = true;
    }

    // Animate AI Aircraft over TIA Runway 02/20
    for (const ac of aiAircraft) {
      ac.phase = (ac.phase + dt * 0.04) % 1;
      const ap = ac.p0.clone().lerp(ac.p1, ac.phase * 1.6 - 0.3);
      const altArc = ac.phase > 0.65 ? Math.pow((ac.phase - 0.65) * 3.0, 2) * 180 : ac.phase < 0.25 ? Math.pow((0.25 - ac.phase) * 4.0, 2) * 120 : 2.0;
      ac.mesh.position.set(ap.x, ap.y + altArc, ap.z);
      ac.mesh.lookAt(ac.p1.x, ac.p1.y + altArc + 20, ac.p1.z);
    }

    // Animate LHT Traffic
    for (const tr of aiTraffic) {
      tr.t = (tr.t + tr.dir * tr.speed * dt + 1) % 1;
      const segF = tr.t * (tr.pts.length - 1);
      const idx = Math.min(tr.pts.length - 2, Math.floor(segF));
      const frac = segF - idx;
      const a = tr.pts[idx], b = tr.pts[idx + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2];
      const len = Math.hypot(dx, dz) || 1;
      // Offset 2.1m to the LEFT (LHT) relative to travel direction
      const dirSign = tr.dir;
      const lx = (dz / len) * 2.1 * dirSign;
      const lz = (-dx / len) * 2.1 * dirSign;
      tr.mesh.position.set(a[0] + dx * frac + lx, a[1] + (b[1] - a[1]) * frac + 0.8, a[2] + dz * frac + lz);
      tr.mesh.lookAt(tr.mesh.position.x + dx * dirSign, tr.mesh.position.y, tr.mesh.position.z + dz * dirSign);
    }

    if (rainSystem && rainSystem.visible) {
      rainSystem.position.set(player.x, player.y, player.z);
    }

    // HUD updates
    document.getElementById("speed-num").textContent = Math.round(Math.abs(player.speedMs) * 3.6);
    const utmE = (ORIGIN_E + player.x).toFixed(1);
    const utmN = (ORIGIN_N - player.z).toFixed(1);
    const elev = (ORIGIN_Z + player.y).toFixed(1);
    document.getElementById("coords-readout").textContent = `UTM E: ${utmE} | N: ${utmN} | Elev: ${elev} m`;
    drawMinimap();

    fpsAcc += 1 / Math.max(0.001, dt);
    fpsCount++;
    if (fpsCount >= 15) {
      document.getElementById("fps-label").textContent = `FPS: ${Math.round(fpsAcc / fpsCount)} | 68,674 Buildings`;
      fpsAcc = 0; fpsCount = 0;
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);
}

init();
