// ============================================================================
//  WRAPPING PANIC! — Santa's Newest Wrapping Elf
//  Meshy #SomeonesSanta Co-Create Challenge, Wish #3 (by Novare):
//  "you're Santa's newest wrapping elf, and the conveyor belt keeps sending
//  gifts that refuse to be wrapped: a cactus, a trumpet, a very angry cat"
//  One-level 3D browser game (Three.js). No build step; host as static files.
// ============================================================================

// ============================================================================
//  MODEL_SWAP — HERO MODEL CONFIG (edit this block to swap the models)
//  ------------------------------------------------------------------------
//  The hero subjects are REAL Meshy GLBs. If a GLB fails to load, that is a
//  FAILURE to report — the game must NOT silently substitute a procedural
//  character for the elf or the cat. (Cactus and trumpet are simple
//  geometric props by design — they are simple objects in real life too.)
// ============================================================================
const MODEL_SWAP = {
  // The player: cheerful wrapping elf (green outfit, wrapping paper + tape).
  elf: {
    glbPath: './wrapping-elf.glb',
    glbPathAlt: '../wrapping-elf.glb',
    // Target height in world units (model is normalized to this height).
    targetHeight: 2.3,
    // Faces diagonally: toward the incoming gifts (+X) and the camera (+Z).
    rotationY: Math.PI / 3,
  },
  // The signature obstacle: very angry orange tabby with a Santa hat.
  // USE THE FIXED FILE (floating pom-pom removed in Blender) — never angry-cat.glb.
  cat: {
    glbPath: './angry-cat-fixed.glb',
    glbPathAlt: '../angry-cat-fixed.glb',
    // Target height in world units when riding the belt.
    // 2.0 (was 1.0): at 1.0 the cat was a tiny unreadable speck on the
    // belt; at 2.0 it reads as an orange tabby with a red Santa hat.
    targetHeight: 2.0,
    // Model forward should be -X (facing the elf at the left end).
    rotationY: -Math.PI / 2,
  },
};
// ============================================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ------------------------------- Constants --------------------------------
const BELT = { top: 1.0, xMin: -11, xMax: 11, halfWidth: 1.2 };
const SPAWN_X = 11.8;          // items appear here (right end)
const FALLOFF_X = -10.2;       // items drop off here (left end)
const WRAPS_TO_WIN = 15;
const SHIFT_SECONDS = 60;
const MAX_HEARTS = 3;
const BASE_SPEED = 2.2;        // belt speed units/s at shift start
const MAX_SPEED = 4.6;

// ------------------------------- Game state -------------------------------
const game = {
  state: 'menu',          // 'menu' | 'playing' | 'paused' | 'won' | 'lost'
  score: 0,
  wrapped: 0,
  hearts: MAX_HEARTS,
  timeLeft: SHIFT_SECONDS,
  elapsed: 0,
  beltSpeed: BASE_SPEED,
  spawnTimer: 0,
  stunnedUntil: 0,
  invulnUntil: 0,
  shakeT: 0,
  toastStage: 0,
  loadError: null,
};
// Exposed for automated testing / debugging (window.__game).
window.__game = game;

// ------------------------------- Renderer / scene -------------------------
const container = document.getElementById('game-container');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a0f0a);
scene.fog = new THREE.Fog(0x1a0f0a, 30, 75);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0.5, 4.6, 13.5);

// --- Responsive camera rig -----------------------------------------------
// Landscape frames the whole 22-unit belt. Portrait (narrow screen) cannot
// fit the whole belt, so it frames the working zone: the elf end fully
// visible, items entering from the right edge (normal for the genre).
const camRig = { fov: 55, x: 0.5, y: 3.6, z: 11.8, lookX: -0.8, lookY: 3.6 };
function applyAspect() {
  const aspect = window.innerWidth / window.innerHeight;
  const portrait = aspect < 0.9;
  document.body.classList.toggle('portrait', portrait);
  if (portrait) {
    // Tighter than before (was fov 68, y 4.8, z 17.1, lookY 1.8): the belt
    // was a thin strip with ~45% empty floor below. Closer + narrower FOV
    // fills the phone frame with elf + belt + items. lookY is LEVEL with
    // the camera (3.6): the belt sits at ~67% of frame height, so the
    // floor band below it shrinks to ~30% and the wall/lights still fill
    // the top (top ray hits the wall at y≈13.6 < 14). lookX is -5.0, not
    // -4.2: at -4.2 the elf (x -7.6) was half cut off at the left edge;
    // at -5.0 he sits ~140px inside the frame, fully visible. Horizontal
    // window still spans ~8.4 units so items get ~9.4 units of visible
    // travel before the fall-off.
    Object.assign(camRig, { fov: 58, x: -5.0, y: 3.6, z: 13.5, lookX: -5.0, lookY: 3.6 });
  } else {
    // Tighter than before (was y 4.4, z 13.5, lookY 1.7): belt + items
    // read bigger. Level look (lookY = camera y) puts the belt at ~71%
    // of frame height, floor below ~26%, wall still fills the top.
    Object.assign(camRig, { fov: 55, x: 0.5, y: 3.6, z: 11.8, lookX: -0.8, lookY: 3.6 });
  }
  camera.aspect = aspect;
  camera.fov = camRig.fov;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
applyAspect();
// Single place the camera is positioned (playing + menu), so both rigs agree.
function placeCamera(shakeX = 0, shakeY = 0) {
  camera.position.set(camRig.x + shakeX, camRig.y + shakeY, camRig.z);
  camera.lookAt(camRig.lookX, camRig.lookY, 0);
}

// --- Lights ----------------------------------------------------------------
scene.add(new THREE.HemisphereLight(0xffe8c8, 0x33201a, 0.75));
const sun = new THREE.DirectionalLight(0xffe0b0, 1.5);
sun.position.set(8, 14, 10);
sun.castShadow = true;
sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -6;
sun.shadow.mapSize.set(1024, 1024);
scene.add(sun);
const treeLight = new THREE.PointLight(0xffb060, 0.9, 12);
treeLight.position.set(9.5, 3.2, -2);
scene.add(treeLight);

// ------------------------------- Helpers ----------------------------------
function rand(a, b) { return a + Math.random() * (b - a); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function canvasTexture(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

// ------------------------------- Workshop environment ---------------------
// Wooden floor
const floorTex = canvasTexture(512, 512, (g, w, h) => {
  g.fillStyle = '#6b4423'; g.fillRect(0, 0, w, h);
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    g.fillStyle = row % 2 ? '#7a4e28' : '#5f3c1e';
    g.fillRect(0, y, w, 62);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
    g.strokeRect(-2, y, w + 4, 62);
    // grain
    g.strokeStyle = 'rgba(0,0,0,.12)';
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      const gy = y + 8 + Math.random() * 48;
      g.moveTo(0, gy); g.bezierCurveTo(150, gy + 4, 350, gy - 4, w, gy);
      g.stroke();
    }
  }
}, 6, 4);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(46, 28),
  new THREE.MeshLambertMaterial({ map: floorTex })
);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, 0, 5);
floor.receiveShadow = true;
scene.add(floor);

// Back wall (warm deep red with subtle vertical stripes)
const wallTex = canvasTexture(512, 256, (g, w, h) => {
  g.fillStyle = '#4a1a12'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 32) {
    g.fillStyle = 'rgba(255,255,255,0.03)';
    g.fillRect(x, 0, 16, h);
  }
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, h - 14, w, 14);
}, 4, 1);
const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(36, 14),
  new THREE.MeshLambertMaterial({ map: wallTex })
);
wall.position.set(0, 7, -4.5);
wall.receiveShadow = true;
scene.add(wall);

// Window on the back wall: snowy night sky + moon + stars
const windowTex = canvasTexture(256, 256, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0a1230'); grad.addColorStop(0.6, '#1b2f5e'); grad.addColorStop(1, '#3a5a8a');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff';
  for (let i = 0; i < 60; i++) { g.fillRect(Math.random() * w, Math.random() * h * 0.7, 2, 2); }
  g.fillStyle = '#ffeec2';
  g.beginPath(); g.arc(190, 52, 22, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,238,194,.25)';
  g.beginPath(); g.arc(190, 52, 32, 0, Math.PI * 2); g.fill();
  // snowy rooftops at the bottom
  g.fillStyle = '#dfe9f5';
  g.beginPath(); g.moveTo(0, 210); g.lineTo(70, 170); g.lineTo(140, 210); g.fill();
  g.beginPath(); g.moveTo(120, 220); g.lineTo(200, 180); g.lineTo(256, 220); g.lineTo(256, 256); g.lineTo(120, 256); g.fill();
});
const winFrameMat = new THREE.MeshLambertMaterial({ color: 0x5a3a1a });
const windowGroup = new THREE.Group();
{
  const frame = new THREE.Mesh(new THREE.BoxGeometry(5.4, 4.6, 0.18), winFrameMat);
  windowGroup.add(frame);
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.9, 4.1),
    new THREE.MeshBasicMaterial({ map: windowTex })
  );
  pane.position.z = 0.1;
  windowGroup.add(pane);
  const barV = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.1, 0.06), winFrameMat);
  barV.position.z = 0.14; windowGroup.add(barV);
  const barH = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.12, 0.06), winFrameMat);
  barH.position.z = 0.14; windowGroup.add(barH);
  windowGroup.position.set(-6.5, 4.4, -4.4);
  scene.add(windowGroup);
}

// Snow falling outside the window (confined to the window region)
const SNOW_N = 130;
const snowGeo = new THREE.BufferGeometry();
const snowPos = new Float32Array(SNOW_N * 3);
const snowVel = new Float32Array(SNOW_N);
for (let i = 0; i < SNOW_N; i++) {
  snowPos[i * 3] = rand(-9, -4);
  snowPos[i * 3 + 1] = rand(2.2, 6.4);
  snowPos[i * 3 + 2] = rand(-4.35, -4.25);
  snowVel[i] = rand(0.4, 0.9);
}
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
  color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9, sizeAttenuation: true,
}));
scene.add(snow);

// Christmas tree (right background) with ornaments + star
const treeGroup = new THREE.Group();
{
  const green = new THREE.MeshLambertMaterial({ color: 0x1f6b2e });
  const green2 = new THREE.MeshLambertMaterial({ color: 0x2a7d38 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.9, 8),
    new THREE.MeshLambertMaterial({ color: 0x5a3a1a }));
  trunk.position.y = 0.45; treeGroup.add(trunk);
  const tiers = [[1.9, 1.6, 1.1], [1.5, 1.5, 2.3], [1.05, 1.4, 3.3]];
  tiers.forEach(([r, h, y], i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), i % 2 ? green2 : green);
    cone.position.y = y; cone.castShadow = true; treeGroup.add(cone);
  });
  const ornColors = [0xff4444, 0xffd23e, 0x4da6ff, 0xff8ac2, 0x8dff6a];
  for (let i = 0; i < 14; i++) {
    const orn = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshLambertMaterial({ color: pick(ornColors), emissive: 0x222222 }));
    const a = Math.random() * Math.PI * 2, r = rand(0.3, 1.15);
    orn.position.set(Math.cos(a) * r, rand(1.2, 3.6), Math.sin(a) * r * 0.7);
    treeGroup.add(orn);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.3),
    new THREE.MeshLambertMaterial({ color: 0xffd23e, emissive: 0x8a6d00 }));
  star.position.y = 4.35; treeGroup.add(star);
  treeGroup.position.set(9.5, 0, -3.2);
  scene.add(treeGroup);
}

// Gift pile (left background)
const pileGroup = new THREE.Group();
{
  const cols = [0xc22a2a, 0x1f6b2e, 0x1a4d8a, 0xd8a820, 0x7a2a8a];
  const spots = [[0, 0.35, 0, 0.9], [0.95, 0.3, 0.2, 0.75], [-0.9, 0.28, -0.1, 0.7], [0.1, 0.95, 0, 0.7], [0.9, 0.85, 0.1, 0.55]];
  for (const [x, y, z, s] of spots) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s),
      new THREE.MeshLambertMaterial({ color: pick(cols) }));
    box.position.set(x, y, z); box.castShadow = true; pileGroup.add(box);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 0.82, s * 0.16),
      new THREE.MeshLambertMaterial({ color: 0xffd23e }));
    rib.position.set(x, y, z); pileGroup.add(rib);
  }
  pileGroup.position.set(-9.8, 0, -3.2);
  scene.add(pileGroup);
}

// Christmas light strings (twinkling bulbs)
const bulbMats = [];
function makeLightString(x0, y0, z0, x1, y1, z1, count) {
  const g = new THREE.Group();
  const wirePts = [];
  const cols = [0xff4444, 0x39d353, 0xffd23e, 0x4da6ff];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 0.9; // sag
    const z = z0 + (z1 - z0) * t;
    wirePts.push(new THREE.Vector3(x, y, z));
    if (i > 0 && i < count) {
      const mat = new THREE.MeshLambertMaterial({
        color: cols[i % cols.length], emissive: cols[i % cols.length], emissiveIntensity: 1,
      });
      bulbMats.push({ mat, phase: Math.random() * Math.PI * 2, speed: rand(2, 4) });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), mat);
      bulb.position.set(x, y - 0.12, z);
      g.add(bulb);
    }
  }
  const wireGeo = new THREE.BufferGeometry().setFromPoints(wirePts);
  g.add(new THREE.Line(wireGeo, new THREE.LineBasicMaterial({ color: 0x111111 })));
  scene.add(g);
}
makeLightString(-13, 7.6, 2.6, 13, 7.6, 2.6, 22);
makeLightString(-13, 7.2, -4.2, 13, 7.2, -4.2, 22);

// ------------------------------- Conveyor belt ----------------------------
const beltTex = canvasTexture(256, 128, (g, w, h) => {
  g.fillStyle = '#3a3f46'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#4a5058';
  for (let x = 0; x < w; x += 64) { g.fillRect(x, 0, 32, h); }
  // Chevrons point LEFT — the direction the belt travels and the items
  // move. (They used to point right, opposite to the travel.)
  g.fillStyle = 'rgba(255,210,62,.85)';
  for (let x = 0; x < w; x += 64) {
    g.beginPath();
    g.moveTo(x + 56, h * 0.2); g.lineTo(x + 40, h * 0.5); g.lineTo(x + 56, h * 0.8);
    g.lineTo(x + 48, h * 0.8); g.lineTo(x + 32, h * 0.5); g.lineTo(x + 48, h * 0.2);
    g.fill();
  }
}, 6, 1);
const beltGroup = new THREE.Group();
{
  const beltTop = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.3, 2.4),
    new THREE.MeshLambertMaterial({ map: beltTex })
  );
  beltTop.position.y = BELT.top - 0.15;
  beltTop.receiveShadow = true;
  beltGroup.add(beltTop);
  const sideMat = new THREE.MeshLambertMaterial({ color: 0x8a6d3b });
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 0.12), sideMat);
    side.position.set(0, BELT.top - 0.25, sx * 1.26);
    beltGroup.add(side);
  }
  // Legs
  const legMat = new THREE.MeshLambertMaterial({ color: 0x444444 });
  for (const lx of [-10, -5, 0, 5, 10]) {
    for (const lz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, BELT.top - 0.3, 0.18), legMat);
      leg.position.set(lx, (BELT.top - 0.3) / 2, lz);
      beltGroup.add(leg);
    }
  }
  scene.add(beltGroup);
}
// End rollers (spinning)
const rollers = [];
for (const rx of [BELT.xMin, BELT.xMax]) {
  const holder = new THREE.Group();
  const roller = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 2.3, 14),
    new THREE.MeshLambertMaterial({ color: 0x777777 })
  );
  roller.rotation.x = Math.PI / 2;
  holder.add(roller);
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 2.34, 10),
    new THREE.MeshLambertMaterial({ color: 0xd8a820, emissive: 0x332200 })
  );
  cap.rotation.x = Math.PI / 2;
  holder.add(cap);
  holder.position.set(rx, BELT.top - 0.42, 0);
  scene.add(holder);
  rollers.push(holder);
}

// ------------------------------- Hero models ------------------------------
// Normalize a loaded GLB: uniform scale to targetHeight, bottom at y=0,
// centered on x/z (after the configured facing rotation).
function normalizeModel(model, cfg) {
  model.rotation.y = cfg.rotationY;
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const center = new THREE.Vector3();
  box.getCenter(center);
  const s = cfg.targetHeight / size.y;
  model.scale.setScalar(s);
  model.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return model;
}

const elfGroup = new THREE.Group();
elfGroup.position.set(-7.6, 0, 2.3);
scene.add(elfGroup);
const catGroup = new THREE.Group(); // reused single cat instance
catGroup.visible = false;
scene.add(catGroup);

let elfModel = null;
let catModel = null;
const loadFlags = { elf: false, cat: false };
window.__game.modelsLoaded = loadFlags;

async function loadModels() {
  const loader = new GLTFLoader();
  for (const key of ['elf', 'cat']) {
    const cfg = MODEL_SWAP[key];
    let loaded = null;
    for (const path of [cfg.glbPath, cfg.glbPathAlt]) {
      try {
        const gltf = await loader.loadAsync(path);
        loaded = gltf.scene;
        console.info(`[WrappingPanic] Loaded ${key} GLB:`, path);
        break;
      } catch (e) {
        console.warn(`[WrappingPanic] ${key} GLB not loaded from`, path, '-', e?.message || e);
      }
    }
    if (!loaded) {
      game.loadError = `${key} GLB failed to load — see console`;
      console.error(`[WrappingPanic] FAILED to load ${key} GLB from both paths`);
      continue;
    }
    normalizeModel(loaded, cfg);
    if (key === 'elf') { elfModel = loaded; elfGroup.add(loaded); }
    else { catModel = loaded; catGroup.add(loaded); }
    loadFlags[key] = true;
  }
}
loadModels();

// Elf animation state
const elfAnim = { reachT: 0, flinchT: 0, bounceT: 0, dizzyT: 0, winT: 0 };
const catAnim = { hissT: 0 };

// ------------------------------- Items ------------------------------------
const items = []; // {group, type, meshes, falling, fallV, fadeT}
window.__game.items = items;
const GIFT_COLORS = [0xc22a2a, 0x1f6b2e, 0x1a4d8a, 0xd8a820, 0x7a2a8a, 0x0e7a7a];
const RIBBON_COLORS = [0xffd23e, 0xffffff, 0xff8ac2];

function makeGiftBox() {
  const g = new THREE.Group();
  const s = rand(0.7, 0.95);
  const color = pick(GIFT_COLORS);
  const box = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s),
    new THREE.MeshLambertMaterial({ color }));
  box.position.y = s * 0.4;
  box.castShadow = true;
  g.add(box);
  const rib = pick(RIBBON_COLORS);
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 0.82, s * 0.18),
    new THREE.MeshLambertMaterial({ color: rib }));
  r1.position.y = s * 0.4; g.add(r1);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(s * 0.18, s * 0.82, s * 1.02),
    new THREE.MeshLambertMaterial({ color: rib }));
  r2.position.y = s * 0.4; g.add(r2);
  const bow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8),
    new THREE.MeshLambertMaterial({ color: rib, emissive: 0x333333 }));
  bow.position.y = s * 0.8 + 0.08; bow.scale.set(1.4, 0.7, 1.4);
  g.add(bow);
  return g;
}
function makeGiftBall() {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12),
    new THREE.MeshLambertMaterial({ color: pick(GIFT_COLORS) }));
  ball.position.y = 0.42; ball.castShadow = true; g.add(ball);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 20),
    new THREE.MeshLambertMaterial({ color: 0xffd23e }));
  band.position.y = 0.42; band.rotation.x = Math.PI / 2; g.add(band);
  return g;
}
function makeGiftDrum() {
  const g = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.5, 14),
    new THREE.MeshLambertMaterial({ color: 0xc22a2a }));
  drum.position.y = 0.25; drum.castShadow = true; g.add(drum);
  for (const dy of [0.02, 0.48]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 18),
      new THREE.MeshLambertMaterial({ color: 0xffd23e }));
    rim.position.y = dy; rim.rotation.x = Math.PI / 2; g.add(rim);
  }
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.34, 14),
    new THREE.MeshLambertMaterial({ color: 0xffe8c8 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.51; g.add(top);
  return g;
}

function makeCactus() {
  const g = new THREE.Group();
  const green = new THREE.MeshLambertMaterial({ color: 0x2a8a3a });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.34, 10),
    new THREE.MeshLambertMaterial({ color: 0xb5651d }));
  pot.position.y = 0.17; pot.castShadow = true; g.add(pot);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.72, 10), green);
  body.position.y = 0.7; body.castShadow = true; g.add(body);
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.4, 8), green);
  armL.position.set(-0.24, 0.62, 0); armL.rotation.z = 0.5; g.add(armL);
  const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 8), green);
  armR.position.set(0.24, 0.78, 0); armR.rotation.z = -0.5; g.add(armR);
  // spikes
  const spikeMat = new THREE.MeshLambertMaterial({ color: 0xe8e8d8 });
  for (let i = 0; i < 7; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 5), spikeMat);
    const a = (i / 7) * Math.PI * 2;
    spike.position.set(Math.cos(a) * 0.18, 0.5 + (i % 3) * 0.2, Math.sin(a) * 0.18);
    spike.rotation.z = -Math.cos(a) * 1.2;
    spike.rotation.x = Math.sin(a) * 1.2;
    g.add(spike);
  }
  const flower = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8),
    new THREE.MeshLambertMaterial({ color: 0xff6fa5, emissive: 0x551122 }));
  flower.position.y = 1.1; g.add(flower);
  return g;
}

function makeTrumpet() {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8a820, metalness: 0.85, roughness: 0.3 });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.85, 10), gold);
  tube.rotation.z = Math.PI / 2; tube.position.y = 0.16; tube.castShadow = true; g.add(tube);
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 12), gold);
  bell.rotation.z = -Math.PI / 2; bell.position.set(-0.58, 0.16, 0); bell.castShadow = true; g.add(bell);
  for (let i = 0; i < 3; i++) {
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8), gold);
    valve.position.set(-0.1 + i * 0.14, 0.3, 0); g.add(valve);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    cap.position.set(-0.1 + i * 0.14, 0.4, 0); g.add(cap);
  }
  const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.14, 8), gold);
  mouth.rotation.z = Math.PI / 2; mouth.position.set(0.5, 0.16, 0); g.add(mouth);
  return g;
}

function catIsOnBelt() {
  return items.some((it) => it.type === 'cat');
}

// Belt-item scale-up (framing fix): at 1.0x the items were tiny and
// unreadable on the belt. The cat scales via MODEL_SWAP.targetHeight
// (2.0); the procedural props scale here. Gifts at 1.5x are also easier
// to tap on a phone. Spawn spacing (min ~3.1 units at max belt speed)
// still clears the widest item (trumpet ~2.4 units long).
const ITEM_SCALE = { gift: 1.5, cactus: 1.8, trumpet: 1.7 };

function spawnItem(type) {
  let group;
  if (type === 'gift') group = pick([makeGiftBox, makeGiftBall, makeGiftDrum])();
  else if (type === 'cactus') group = makeCactus();
  else if (type === 'trumpet') group = makeTrumpet();
  else if (type === 'cat') {
    if (!catModel || catIsOnBelt()) return null;
    catGroup.visible = true;
    group = catGroup; // reuse the single cat instance
  } else return null;
  if (type !== 'cat') {
    group.position.set(SPAWN_X, BELT.top, rand(-0.35, 0.35));
    group.scale.setScalar(ITEM_SCALE[type]);
    scene.add(group);
  } else {
    group.position.set(SPAWN_X, BELT.top, 0);
  }
  const item = { group, type, falling: false, fallV: 0, fadeT: 0, phase: Math.random() * Math.PI * 2, stepPhase: 0 };
  group.traverse((o) => { if (o.isMesh) o.userData.itemRef = item; });
  items.push(item);
  return item;
}

function pickSpawnType() {
  const troubleProb = Math.min(0.45, 0.22 + game.elapsed * 0.004);
  if (Math.random() < troubleProb) {
    const r = Math.random();
    if (r < 0.4) return 'cactus';
    if (r < 0.7) return 'trumpet';
    return 'cat';
  }
  return 'gift';
}

function removeItem(item) {
  const i = items.indexOf(item);
  if (i >= 0) items.splice(i, 1);
  if (item.type === 'cat') { catGroup.visible = false; return; }
  scene.remove(item.group);
}

// ------------------------------- Particles & popups -----------------------
const bursts = [];
function spawnBurst(pos, colors) {
  const n = 36;
  const positions = new Float32Array(n * 3);
  const cols = new Float32Array(n * 3);
  const vels = [];
  for (let i = 0; i < n; i++) {
    positions[i * 3] = pos.x; positions[i * 3 + 1] = pos.y; positions[i * 3 + 2] = pos.z;
    const c = new THREE.Color(pick(colors));
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    const a = Math.random() * Math.PI * 2, up = rand(1.5, 4), sp = rand(0.5, 2.2);
    vels.push(new THREE.Vector3(Math.cos(a) * sp, up, Math.sin(a) * sp));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.16, vertexColors: true, transparent: true, opacity: 1, depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  bursts.push({ pts, vels, life: 0.85, maxLife: 0.85 });
}

const popups = [];
function spawnPopup(pos, text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.font = '900 64px "Segoe UI", system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.85)';
  g.strokeText(text, 128, 64);
  g.fillStyle = color; g.fillText(text, 128, 64);
  const tex = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.position.copy(pos);
  sprite.scale.set(1.9, 0.95, 1);
  scene.add(sprite);
  popups.push({ sprite, life: 0.9, maxLife: 0.9 });
}

function updateBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.life -= dt;
    const arr = b.pts.geometry.attributes.position.array;
    for (let j = 0; j < b.vels.length; j++) {
      const v = b.vels[j];
      v.y -= 7 * dt;
      arr[j * 3] += v.x * dt; arr[j * 3 + 1] += v.y * dt; arr[j * 3 + 2] += v.z * dt;
    }
    b.pts.geometry.attributes.position.needsUpdate = true;
    b.pts.material.opacity = Math.max(0, b.life / b.maxLife);
    if (b.life <= 0) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.life -= dt;
    p.sprite.position.y += dt * 1.4;
    p.sprite.material.opacity = Math.max(0, p.life / p.maxLife);
    if (p.life <= 0) { scene.remove(p.sprite); p.sprite.material.map.dispose(); p.sprite.material.dispose(); popups.splice(i, 1); }
  }
}

// ------------------------------- HUD / DOM --------------------------------
const $ = (id) => document.getElementById(id);
const hudEl = $('hud'), wrappedEl = $('wrapped'), heartsEl = $('hearts'),
  scoreEl = $('score'), timerEl = $('timer'), stunChip = $('stun-chip'),
  flashEl = $('damage-flash'), stunFlashEl = $('stun-flash'),
  pauseBtn = $('pause-btn'), toastEl = $('toast');

function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(Math.max(0, s));
  return `${m}:${String(ss % 60).padStart(2, '0')}`;
}
function updateHUD() {
  wrappedEl.textContent = `🎁 Wrapped: ${game.wrapped}/${WRAPS_TO_WIN}`;
  heartsEl.textContent = '❤'.repeat(game.hearts) + '🖤'.repeat(MAX_HEARTS - game.hearts);
  scoreEl.textContent = `Score: ${game.score}`;
  timerEl.textContent = `⏱ ${fmtTime(Math.ceil(game.timeLeft))}`;
}
function flashDamage() {
  flashEl.style.opacity = '1';
  setTimeout(() => { flashEl.style.opacity = '0'; }, 160);
}
function flashStun() {
  stunFlashEl.style.opacity = '1';
  setTimeout(() => { stunFlashEl.style.opacity = '0'; }, 220);
}
let toastTimer = null;
function showToast(text, ms = 1600) {
  toastEl.textContent = text;
  toastEl.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; }, ms);
}

// ------------------------------- Flow control -----------------------------
function clearField() {
  for (const it of [...items]) removeItem(it);
  for (const b of bursts) { scene.remove(b.pts); }
  bursts.length = 0;
  for (const p of popups) { scene.remove(p.sprite); }
  popups.length = 0;
}

function startGame() {
  clearField();
  Object.assign(game, {
    state: 'playing', score: 0, wrapped: 0, hearts: MAX_HEARTS,
    timeLeft: SHIFT_SECONDS, elapsed: 0, beltSpeed: BASE_SPEED,
    spawnTimer: 0.5, stunnedUntil: 0, invulnUntil: 0, shakeT: 0, toastStage: 0,
  });
  elfGroup.position.set(-7.6, 0, 2.3);
  elfGroup.rotation.set(0, 0, 0);
  elfGroup.scale.set(1, 1, 1);
  elfAnim.reachT = 0; elfAnim.flinchT = 0; elfAnim.bounceT = 0; elfAnim.dizzyT = 0; elfAnim.winT = 0;
  catAnim.hissT = 0;
  $('menu-screen').classList.add('hidden');
  $('win-screen').classList.add('hidden');
  $('lose-screen').classList.add('hidden');
  hudEl.style.display = 'flex';
  pauseBtn.style.display = 'block';
  stunChip.style.display = 'none';
  updateHUD();
  showToast('🎄 Shift started — wrap those gifts!', 1800);
}
function endGame(won, reason) {
  game.state = won ? 'won' : 'lost';
  if (won) {
    elfAnim.winT = 1.6; // happy jump while the win screen shows
  } else {
    elfGroup.rotation.z = 0.15; // slump
    elfGroup.position.y = 0;
  }
  let bonus = 0;
  if (won) { bonus = Math.ceil(game.timeLeft) * 5; game.score += bonus; }
  const stats = `🎁 Wrapped: ${game.wrapped}/${WRAPS_TO_WIN} &nbsp;•&nbsp; ❤ Hearts left: ${game.hearts}<br>⏱ Time: ${fmtTime(SHIFT_SECONDS - game.timeLeft)} &nbsp;•&nbsp; Score: <b>${game.score}</b>${bonus ? ` (incl. time bonus +${bonus})` : ''}`;
  if (won) {
    $('win-stats').innerHTML = stats;
    $('win-screen').classList.remove('hidden');
    // Celebration bursts
    for (let i = 0; i < 5; i++) {
      setTimeout(() => spawnBurst(
        new THREE.Vector3(rand(-6, 6), rand(2.5, 4.5), rand(-1, 1)),
        [0xff4444, 0xffd23e, 0x39d353, 0x4da6ff, 0xff8ac2]
      ), i * 220);
    }
  } else {
    $('lose-text').textContent = reason === 'hearts'
      ? 'Three strikes — the cactus pricked, the trumpet blasted, and the cat scratched. The elf needs a bandage and a nap.'
      : 'Time ran out — the shift ended with gifts still on the belt. Santa is waiting…';
    $('lose-stats').innerHTML = stats;
    $('lose-screen').classList.remove('hidden');
  }
  hudEl.style.display = 'none';
  pauseBtn.style.display = 'none';
  stunChip.style.display = 'none';
  updateHUD();
}
function togglePause() {
  if (game.state === 'playing') { game.state = 'paused'; pauseBtn.textContent = '▶'; }
  else if (game.state === 'paused') { game.state = 'playing'; pauseBtn.textContent = '⏸'; }
}
$('start-btn').addEventListener('click', startGame);
$('win-restart-btn').addEventListener('click', startGame);
$('lose-restart-btn').addEventListener('click', startGame);
pauseBtn.addEventListener('click', togglePause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing') togglePause();
});

// ------------------------------- Input ------------------------------------
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();

function itemFromIntersection(hit) {
  let o = hit.object;
  while (o) {
    if (o.userData.itemRef) return o.userData.itemRef;
    o = o.parent;
  }
  return null;
}

function onPointerDown(clientX, clientY) {
  if (game.state !== 'playing') return;
  pointerNDC.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointerNDC, camera);
  const meshes = [];
  for (const it of items) it.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const hits = raycaster.intersectObjects(meshes, false);
  if (!hits.length) return;
  const item = itemFromIntersection(hits[0]);
  if (!item || item.falling) return;
  handleItemClick(item);
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  onPointerDown(e.clientX, e.clientY);
});

function wrapNearestGift() {
  if (game.state !== 'playing') return;
  if (game.elapsed < game.stunnedUntil) return;
  let best = null;
  for (const it of items) {
    if (it.type !== 'gift' || it.falling) continue;
    if (!best || it.group.position.x < best.group.position.x) best = it;
  }
  if (best) wrapGift(best);
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'p' || e.key === 'P') togglePause();
  if (e.key === ' ') { wrapNearestGift(); e.preventDefault(); }
  if (e.key === 'Enter' && (game.state === 'menu' || game.state === 'won' || game.state === 'lost')) startGame();
});
window.addEventListener('resize', applyAspect);

// ------------------------------- Click outcomes ----------------------------
const PAPER_COLORS = [0xff4444, 0xffd23e, 0x39d353, 0x4da6ff, 0xff8ac2, 0xffffff];

function wrapGift(item) {
  const pos = item.group.position.clone();
  pos.y += 0.9; // burst at the (now 1.5x) gift's centre
  spawnBurst(pos, PAPER_COLORS);
  spawnPopup(pos.clone().add(new THREE.Vector3(0, 0.9, 0)), '+10', '#8dff6a');
  game.score += 10;
  game.wrapped++;
  elfAnim.reachT = 0.35;
  elfAnim.bounceT = 0.45;
  removeItem(item);
  updateHUD();
  if (game.wrapped >= WRAPS_TO_WIN) { endGame(true); }
}

function damageHearts(n, source) {
  const now = game.elapsed;
  if (now < game.invulnUntil) return;
  game.hearts -= n;
  game.invulnUntil = now + 0.6;
  flashDamage();
  elfAnim.flinchT = 0.45;
  updateHUD();
  if (game.hearts <= 0) endGame(false, 'hearts');
}

function handleItemClick(item) {
  const now = game.elapsed;
  if (item.type === 'gift') {
    if (now < game.stunnedUntil) { showToast('😵 Still stunned!', 900); return; }
    wrapGift(item);
    return;
  }
  // Troublemakers: never wrap them — clicking is the mistake.
  if (item.type === 'cactus') {
    if (now < game.invulnUntil) return;
    spawnPopup(item.group.position.clone().add(new THREE.Vector3(0, 2.3, 0)), 'OUCH! -1 ❤', '#ff8a94');
    damageHearts(1, 'cactus');
    // cactus wiggles
    item.group.rotation.z = 0.25;
    setTimeout(() => { item.group.rotation.z = 0; }, 220);
  } else if (item.type === 'trumpet') {
    if (now < game.stunnedUntil) return;
    game.stunnedUntil = now + 2;
    elfAnim.dizzyT = 2;
    flashStun();
    spawnPopup(item.group.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 'TOOT! 😵', '#ffd05a');
    showToast('📯 The trumpet blasted — STUNNED for 2s!', 2000);
    item.group.rotation.z = -0.3;
    setTimeout(() => { item.group.rotation.z = 0; }, 300);
  } else if (item.type === 'cat') {
    if (now < game.invulnUntil) return;
    game.shakeT = 0.45;
    catAnim.hissT = 0.6;
    spawnPopup(item.group.position.clone().add(new THREE.Vector3(0, 3.1, 0)), 'HISS! -1 ❤', '#ff8a94');
    damageHearts(1, 'cat');
  }
}

// ------------------------------- Main loop --------------------------------
const clock = new THREE.Clock();

// Cat walking gait (whole-model procedural animation).
// The cat GLB is a SINGLE MERGED MESH with no skeleton: legs, tail and
// ears cannot move independently. The walk is therefore expressed in
// whole-body height and tilt, with the step cadence synced to belt speed
// (one step per ~0.9 units of belt travel: faster belt = faster steps).
// The cat faces -X (toward the elf), so a forward lean is +rotation.z
// (top tips toward -X) and rearing up is -rotation.z.
const CAT_STRIDE = 0.9;
function updateCatGait(it, dt, speed) {
  it.stepPhase = (it.stepPhase || 0) + dt * (speed / CAT_STRIDE) * Math.PI * 2;
  const s = it.stepPhase;
  const bob = 0.09 * (1 - Math.cos(s)) / 2;  // one bob per step
  const lean = 0.10 + 0.03 * Math.sin(s);     // forward lean, pulsing
  const roll = 0.06 * Math.sin(s);            // side-to-side roll
  const yaw = 0.07 * Math.sin(s * 0.5);       // gentle yaw wiggle
  if (catAnim.hissT > 0) {
    const p = 1 - catAnim.hissT / 0.6;
    it.group.rotation.z = -0.45 * Math.sin(p * Math.PI); // rear up (pitch back)
    it.group.rotation.x = roll * 0.5;
    it.group.rotation.y = yaw;
    it.group.position.y = BELT.top + bob + 0.3 * Math.sin(p * Math.PI);
    it.group.position.x += Math.sin(clock.elapsedTime * 40) * 0.02;
  } else {
    it.group.rotation.z = lean;
    it.group.rotation.x = roll;
    it.group.rotation.y = yaw;
    it.group.position.y = BELT.top + bob;
  }
}

function updateItems(dt) {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.falling) {
      it.fallV -= 9 * dt;
      it.group.position.y += it.fallV * dt;
      it.group.position.x -= game.beltSpeed * 0.5 * dt;
      it.group.rotation.x += dt * 4;
      it.fadeT -= dt;
      if (it.fadeT <= 0) removeItem(it);
      continue;
    }
    it.group.position.x -= game.beltSpeed * dt;
    if (it.type === 'gift') {
      it.group.rotation.y += dt * 0.6;
      it.group.position.y = BELT.top + Math.sin(clock.elapsedTime * 2 + it.phase) * 0.06;
      it.group.rotation.z = Math.sin(clock.elapsedTime * 2 + it.phase) * 0.05;
    } else if (it.type === 'cat') {
      updateCatGait(it, dt, game.beltSpeed);
    } else {
      // Cactus / trumpet: gentle bob so the whole belt feels alive.
      it.group.position.y = BELT.top + Math.sin(clock.elapsedTime * 2.2 + it.phase) * 0.04;
    }
    if (it.group.position.x < FALLOFF_X) {
      if (it.type === 'gift') {
        // Missed an unwrapped gift: it tumbles off the belt — costs a heart.
        it.falling = true;
        it.fallV = 0;
        it.fadeT = 0.7;
        spawnPopup(it.group.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 'MISSED! -1 ❤', '#ff8a94');
        damageHearts(1, 'miss');
      } else {
        removeItem(it); // troublemakers ride past harmlessly
      }
    }
  }
}

function updatePlaying(dt) {
  game.elapsed += dt;
  game.timeLeft = Math.max(0, SHIFT_SECONDS - game.elapsed);

  // Difficulty ramp: belt speeds up through the shift.
  game.beltSpeed = Math.min(MAX_SPEED, BASE_SPEED + game.elapsed * 0.04);
  // "Speed up!" toasts at 15s marks.
  const stage = Math.floor(game.elapsed / 15);
  if (stage > game.toastStage && game.elapsed < SHIFT_SECONDS - 2) {
    game.toastStage = stage;
    showToast(stage === 1 ? '⚡ The belt speeds up!' : stage === 2 ? '⚡⚡ Faster! Christmas is coming!' : '⚡⚡⚡ Final rush — hold on!', 1800);
  }

  // Stun state
  const stunned = game.elapsed < game.stunnedUntil;
  stunChip.style.display = stunned ? 'inline-block' : 'none';

  // Spawn items
  game.spawnTimer -= dt;
  if (game.spawnTimer <= 0) {
    spawnItem(pickSpawnType());
    const interval = Math.max(0.85, 1.7 - game.elapsed * 0.012);
    game.spawnTimer = interval * rand(0.8, 1.2);
  }

  updateItems(dt);
  if (game.state !== 'playing') return; // e.g. lost all hearts on a missed gift
  updateBursts(dt);

  // Belt texture scroll + rollers spin (offset 1.0 = one full 22-unit belt).
  // Scroll/rotation direction: the texture features and the roller tops
  // move LEFT, the same direction the items travel.
  beltTex.offset.x += (game.beltSpeed * dt) / 22;
  for (const r of rollers) r.rotation.z += (game.beltSpeed * dt) / 0.42;

  // Elf animation — whole-model acting (the elf GLB is a single merged
  // mesh: no limbs move, so the acting is in steps, leans and jumps).
  const t = clock.elapsedTime;
  let reachDip = 0, flinchDip = 0;
  if (elfAnim.reachT > 0) {
    elfAnim.reachT -= dt;
    const p = 1 - Math.max(0, elfAnim.reachT) / 0.35;
    elfGroup.position.x = -7.6 + 0.7 * Math.sin(p * Math.PI); // clear step toward the gift
    elfGroup.rotation.z = -0.16 * Math.sin(p * Math.PI);     // lean into the wrap
    reachDip = 0.06 * Math.sin(p * Math.PI);                 // dip as he grabs
  } else if (elfAnim.flinchT > 0) {
    elfAnim.flinchT -= dt;
    const p = 1 - Math.max(0, elfAnim.flinchT) / 0.45;
    elfGroup.position.x = -7.6 - 0.5 * Math.sin(p * Math.PI); // recoil step back
    elfGroup.rotation.z = 0.2 * Math.sin(p * Math.PI * 2);
    flinchDip = 0.08 * Math.sin(p * Math.PI);                // crouch
  } else {
    elfGroup.position.x += (-7.6 - elfGroup.position.x) * Math.min(1, dt * 8);
    elfGroup.rotation.z = Math.sin(t * 1.5) * 0.04;
    // Idle: breathing (scale) + slow look-around toward the incoming gifts.
    elfGroup.rotation.y = 0.1 * Math.sin(t * 0.7);
    elfGroup.scale.set(1, 1 + 0.02 * Math.sin(t * 2), 1);
  }
  if (elfAnim.dizzyT > 0) {
    elfAnim.dizzyT -= dt;
    elfGroup.rotation.z = 0.25 * Math.sin(t * 18);
    elfGroup.position.x += 0.1 * Math.sin(t * 9); // wobble side to side
  }
  if (elfAnim.bounceT > 0) {
    elfAnim.bounceT -= dt;
    const p = 1 - Math.max(0, elfAnim.bounceT) / 0.45;
    elfGroup.position.y = 0.22 * Math.sin(p * Math.PI) - reachDip - flinchDip;
  } else {
    elfGroup.position.y = Math.sin(t * 2) * 0.03 - reachDip - flinchDip;
  }
  if (catAnim.hissT > 0) catAnim.hissT -= dt;

  // Camera: mostly fixed + shake on cat scratch
  let sx = 0, sy = 0;
  if (game.shakeT > 0) {
    game.shakeT -= dt;
    const m = game.shakeT * 0.9;
    sx = rand(-m, m); sy = rand(-m, m);
  }
  placeCamera(sx, sy);

  // Snow outside the window
  const sp = snow.geometry.attributes.position.array;
  for (let i = 0; i < SNOW_N; i++) {
    sp[i * 3 + 1] -= snowVel[i] * dt;
    sp[i * 3] += Math.sin(t * 0.8 + i) * dt * 0.15;
    if (sp[i * 3 + 1] < 2.2) sp[i * 3 + 1] = 6.4;
  }
  snow.geometry.attributes.position.needsUpdate = true;

  // Twinkling lights
  for (const b of bulbMats) {
    b.mat.emissiveIntensity = 1.1 + Math.sin(t * b.speed + b.phase) * 0.8;
  }

  // Timer end
  if (game.timeLeft <= 0) {
    endGame(false, 'time');
    return;
  }
  updateHUD();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (game.state === 'playing') {
    updatePlaying(dt);
  } else if (game.state === 'menu') {
    // Lively menu backdrop: belt runs, demo gifts ride past, elf idles.
    beltTex.offset.x += (1.6 * dt) / 22;
    for (const r of rollers) r.rotation.z += (1.6 * dt) / 0.42;
    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0) {
      const it = spawnItem(Math.random() < 0.7 ? 'gift' : pick(['cactus', 'trumpet', 'cat']));
      if (it) { /* demo items ride and drop off silently */ }
      game.spawnTimer = 2.0;
    }
    // Demo items move and drop off without penalties.
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.group.position.x -= 1.6 * dt;
      if (it.type === 'cat') updateCatGait(it, dt, 1.6);
      else if (it.type === 'gift') {
        it.group.rotation.y += dt * 0.6;
        it.group.position.y = BELT.top + Math.sin(t * 2 + it.phase) * 0.06;
        it.group.rotation.z = Math.sin(t * 2 + it.phase) * 0.05;
      } else {
        it.group.position.y = BELT.top + Math.sin(t * 2.2 + it.phase) * 0.04;
      }
      if (it.group.position.x < FALLOFF_X) removeItem(it);
    }
    updateBursts(dt);
    // Elf idle sway
    elfGroup.position.y = Math.sin(t * 2) * 0.05;
    elfGroup.rotation.z = Math.sin(t * 1.5) * 0.05;
    // Gentle camera drift around the rig position
    placeCamera(Math.sin(t * 0.08) * 0.8, Math.sin(t * 0.15) * 0.3);
    // Snow + lights keep twinkling behind the menu
    const sp = snow.geometry.attributes.position.array;
    for (let i = 0; i < SNOW_N; i++) {
      sp[i * 3 + 1] -= snowVel[i] * dt;
      if (sp[i * 3 + 1] < 2.2) sp[i * 3 + 1] = 6.4;
    }
    snow.geometry.attributes.position.needsUpdate = true;
    for (const b of bulbMats) {
      b.mat.emissiveIntensity = 1.1 + Math.sin(t * b.speed + b.phase) * 0.8;
    }
  } else if (game.state === 'won') {
    // Win celebration: the elf keeps jumping while the win screen shows,
    // and the celebration bursts actually fly (they were frozen before,
    // because updateBursts only ran while playing).
    updateBursts(dt);
    if (elfAnim.winT > 0) {
      elfAnim.winT -= dt;
      elfGroup.position.y = Math.abs(Math.sin(t * 6)) * 0.3;
      elfGroup.rotation.z = Math.sin(t * 6) * 0.1;
    } else {
      elfGroup.position.y = 0;
      elfGroup.rotation.z = 0;
    }
    placeCamera();
  }
  renderer.render(scene, camera);
}
animate();
updateHUD();
console.info('[WrappingPanic] Game initialised. State:', game.state);

// ------------------------------- Test / debug API -------------------------
window.__game.clickAt = (x, y) => onPointerDown(x, y);
window.__game.wrapNearest = wrapNearestGift;
window.__game.spawnItem = spawnItem;
window.__game.itemScreenPositions = () => {
  // Aim heights per type (world units above the item's base), scaled to
  // match the belt-item scale-up: the trumpet is low-profile, so its aim
  // point sits lower than a gift box or the cat.
  const AIM_Y = { gift: 0.9, cactus: 1.0, trumpet: 0.35, cat: 1.0 };
  const out = [];
  const v = new THREE.Vector3();
  for (const it of items) {
    if (it.falling) continue;
    v.copy(it.group.position); v.y += (AIM_Y[it.type] ?? 0.5); v.project(camera);
    out.push({
      type: it.type,
      x: (v.x + 1) / 2 * window.innerWidth,
      y: (-v.y + 1) / 2 * window.innerHeight,
      worldX: it.group.position.x,
    });
  }
  return out;
};
window.__game.elfVisible = () => !!elfModel;
window.__game.catVisible = () => catGroup.visible;
