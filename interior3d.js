// Walkable interior-design version of each house: real-world scanned textures and CC0 furniture (Poly Haven).
import * as THREE from 'three';
import { t } from './i18n.js';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from './vendor/jsm/loaders/RGBELoader.js';
import { RoundedBoxGeometry } from './vendor/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from './vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from './vendor/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from './vendor/jsm/postprocessing/OutputPass.js';
import { PLANS } from './interior-plans.js';

const BASE = 'media/in';
const WALL_H = 2.9;
const DOOR_H = 2.2;
const SILL = 0.6;
const HEAD = 2.45;
const EYE = 1.55;
const T = 0.14; // wall thickness
const RADIUS = 0.2;
const LEVEL = 3.05; // floor to floor
const $ = (id) => document.getElementById(id);
const PI = Math.PI;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// ---------- materials ----------
const texLoader = new THREE.TextureLoader();
const texCache = new Map();
function tex(file, metres, srgb) {
  const key = file + metres;
  if (!texCache.has(key)) {
    const t = texLoader.load(`${BASE}/tex/${file}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / metres); // UVs are in metres
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
  }
  return texCache.get(key);
}

const cache = new Map();
function mat(color, o = {}) {
  const key = `${color}${JSON.stringify(o)}`;
  if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o }));
  return cache.get(key);
}
// scanned surface: colour, normal and roughness maps
function surface(name, metres, { tint = '#ffffff', rough = 1, bump = 1, plain } = {}) {
  const key = `s:${name}${metres}${tint}${rough}${plain}`;
  if (!cache.has(key)) {
    const m = new THREE.MeshStandardMaterial({
      color: tint,
      map: plain ? null : tex(`${name}_c`, metres, true),
      normalMap: tex(`${name}_n`, metres),
      roughnessMap: tex(`${name}_r`, metres),
      roughness: rough,
    });
    m.normalScale.setScalar(bump);
    cache.set(key, m);
  }
  return cache.get(key);
}
const paint = (color) => surface('painted_plaster_wall', 2, { tint: color, plain: true, bump: 0.25 });
function ceilingPaint(color) {
  const key = `ceil${color}`;
  if (!cache.has(key)) {
    const m = paint(color).clone();
    m.emissive.set(color).multiplyScalar(0.16);
    cache.set(key, m);
  }
  return cache.get(key);
}
const wood = (tint = '#ffffff') => surface('laminate_floor_02', 1.4, { tint, rough: 0.7, bump: 0.3 });
const stone = (tint = '#ffffff') => surface('marble_tiles', 5.5, { tint, rough: 0.42, bump: 0.35, plain: true });
const granite = (tint = '#ffffff') => surface('granite_tile', 1.6, { tint, rough: 0.5, bump: 0.3 });
const fabric = (color) => surface('painted_plaster_wall', 0.35, { tint: color, plain: true, bump: 1.2 });

const FLOORS = {
  greyoak: () => surface('laminate_floor_02', 1.6, { tint: '#9aabc0', rough: 0.45 }),
  bamboo: () => surface('wood_floor', 2.2, { tint: '#e9d3b4', rough: 0.55 }),
  oak: () => surface('laminate_floor_02', 2, { rough: 0.55 }),
  cherry: () => surface('wood_floor', 2.2, { tint: '#b98a6e', rough: 0.5 }),
  stone: () => stone('#bdb4a5'),
  cream: () => stone('#d3c9b6'),
  darkTile: () => surface('floor_tiles_02', 1.6, { tint: '#8a6a58', rough: 0.4 }),
  granite: () => granite('#cdbfae'),
  deck: () => surface('wood_floor', 1.6, { tint: '#a58b73' }),
};

const BRASS = () => mat('#b69256', { metalness: 1, roughness: 0.32 });
const STEEL = () => mat('#c4c6c8', { metalness: 1, roughness: 0.34 });
const DARK = () => mat('#17161a', { roughness: 0.25, metalness: 0.2 });
const CERAMIC = () => mat('#f4f3ef', { roughness: 0.12 });
const LACQUER = () => mat('#e9e5dc', { roughness: 0.35 });
const MIRROR = () => mat('#dfe5e6', { metalness: 1, roughness: 0.03 });
const LIGHT = (color, k) => mat('#000000', { emissive: color, emissiveIntensity: k });
const GLASS = () => mat('#dcebf0', { transparent: true, opacity: 0.16, roughness: 0.03, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });

// ---------- geometry helpers ----------
// UVs in metres, so every surface shows its texture at true size
function metreUV(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    if (nx > ny && nx > nz) uv.setXY(i, p.getZ(i), p.getY(i));
    else if (ny > nz) uv.setXY(i, p.getX(i), p.getZ(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
  return geo;
}
function mesh(g, geo, m, x, y, z, cast = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = cast && !m.transparent;
  o.receiveShadow = true;
  g.add(o);
  return o;
}
const box = (g, w, h, d, m, x = 0, y = 0, z = 0, cast = true) =>
  mesh(g, metreUV(new THREE.BoxGeometry(w, h, d)), m, x, y + h / 2, z, cast);
const soft = (g, w, h, d, m, x = 0, y = 0, z = 0, r = 0.04) =>
  mesh(g, metreUV(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.1, h / 2.1, d / 2.1))), m, x, y + h / 2, z);
const cyl = (g, r1, r2, h, m, x = 0, y = 0, z = 0, seg = 32) =>
  mesh(g, new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y + h / 2, z);
const lathe = (g, pts, m, x = 0, y = 0, z = 0) =>
  mesh(g, new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), 48), m, x, y, z);
function plane(g, w, h, m, x, y, z, rx = 0, ry = 0) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  const o = mesh(g, geo, m, x, y, z, false);
  o.rotation.set(rx, ry, 0);
  return o;
}

// ---------- scanned furniture models ----------
const gltf = new GLTFLoader();
const models = new Map();
function loadModel(name) {
  if (!models.has(name)) {
    models.set(name, gltf.loadAsync(`${BASE}/m/${name}/m.gltf`).then(({ scene }) => {
      scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
      const b = new THREE.Box3().setFromObject(scene);
      return { scene, size: b.getSize(new THREE.Vector3()), centre: b.getCenter(new THREE.Vector3()), min: b.min.clone() };
    }));
  }
  return models.get(name);
}
// place a model centred on the group, optionally stretched to the wanted width / depth / height (metres)
function model(g, name, { w, d, h, rot = 0, y = 0, x = 0, z = 0, hang, tint, flat } = {}) {
  g.userData.pending.push(loadModel(name).then((src) => {
    const holder = new THREE.Group();
    const o = src.scene.clone(true);
    if (tint) {
      o.traverse((c) => {
        if (!c.isMesh) return;
        c.material = c.material.clone();
        c.material.color.set(tint);
        if (flat) {
          c.material.map = null;
          c.material.roughness = 0.45;
          c.material.roughnessMap = c.material.metalnessMap = null;
          c.material.metalness = 0;
        }
      });
    }
    o.position.set(-src.centre.x, hang ? -(src.min.y + src.size.y) : -src.min.y, -src.centre.z);
    holder.add(o);
    const k = h ? h / src.size.y : 1;
    holder.scale.set(w ? w / src.size.x : k, k, d ? d / src.size.z : k);
    const turned = new THREE.Group();
    turned.add(holder);
    turned.rotation.y = rot;
    turned.position.set(x, hang ? WALL_H : y, z);
    g.add(turned);
  }));
}

// ---------- self-modelled pieces (origin on the floor, front towards +z) ----------
function wovenRug(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (kind === 'diamond' || kind === 'zigzag') {
    const grey = kind === 'diamond';
    x.fillStyle = grey ? '#8f939a' : '#ece9e2';
    x.fillRect(0, 0, 512, 512);
    x.strokeStyle = grey ? '#35383e' : '#2b2b2e';
    x.lineWidth = 3;
    for (let j = 0; j < 5; j++) {
      const y = j * 112 + 30;
      if (grey) {
        for (let i = 0; i < 5; i++) {
          const cx = i * 112 + 30 + (j % 2) * 56;
          x.fillStyle = '#dcdcd8';
          x.beginPath();
          x.moveTo(cx, y - 42); x.lineTo(cx + 34, y); x.lineTo(cx, y + 42); x.lineTo(cx - 34, y); x.closePath();
          x.fill();
          x.setLineDash([7, 7]); x.stroke(); x.setLineDash([]);
        }
      } else {
        x.beginPath();
        for (let i = 0; i <= 10; i++) x[i ? 'lineTo' : 'moveTo'](i * 52, y + (i % 2) * 44);
        x.stroke();
      }
    }
  } else if (kind === 'stripe' || kind === 'bath') {
    const tones = kind === 'stripe' ? ['#c9404c', '#d8d5d2', '#3a4478', '#e8975a', '#aeb4cc', '#b9344f', '#e6e1da'] : ['#a5481f', '#e8d9bd', '#4a281c', '#cf8a3c', '#7a2f1c'];
    for (let px = 0, i = 0; px < 512; i++) {
      const w = 8 + Math.floor(rnd() * 26);
      x.fillStyle = tones[(i * 3) % tones.length];
      x.fillRect(px, 0, w, 512);
      px += w;
    }
  } else if (kind === 'swirl') {
    x.fillStyle = '#d8cfbd';
    x.fillRect(0, 0, 512, 512);
    x.strokeStyle = '#5a4434';
    x.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const cx = rnd() * 512, cy = rnd() * 512, from = rnd() * 6.28, r = 24 + rnd() * 40;
      x.lineWidth = 4 + rnd() * 8;
      x.beginPath();
      for (let t = 0; t <= 1; t += 0.05) x[t ? 'lineTo' : 'moveTo'](cx + Math.cos(from + t * 4.4) * r * (1 - t * 0.75), cy + Math.sin(from + t * 4.4) * r * (1 - t * 0.75));
      x.stroke();
    }
  } else { // beige runner with a black border
    x.fillStyle = '#17120f';
    x.fillRect(0, 0, 512, 512);
    x.fillStyle = '#b5895a';
    x.fillRect(46, 26, 420, 460);
  }
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.08)';
    x.fillRect(rnd() * 512, rnd() * 512, 3, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function rugTexture(base, line) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = base;
  x.fillRect(0, 0, 512, 512);
  x.strokeStyle = line;
  x.globalAlpha = 0.22;
  x.lineWidth = 3;
  for (let px = 92; px <= 420; px += 41) {
    for (let py = 92; py <= 420; py += 41) {
      x.beginPath();
      x.moveTo(px, py - 14); x.lineTo(px + 14, py); x.lineTo(px, py + 14); x.lineTo(px - 14, py);
      x.closePath(); x.stroke();
    }
  }
  x.globalAlpha = 0.6;
  for (const [inset, width] of [[14, 10], [36, 3], [46, 3]]) {
    x.lineWidth = width;
    x.strokeRect(inset, inset, 512 - 2 * inset, 512 - 2 * inset);
  }
  let seed = 11;
  for (let i = 0; i < 9000; i++) {
    seed = (seed * 16807) % 2147483647;
    x.fillStyle = seed % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)';
    x.fillRect(seed % 512, (seed >> 9) % 512, 2 + (seed % 5), 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// curtain with soft, slightly irregular folds
function drape(g, width, m, x, z) {
  const geo = new THREE.PlaneGeometry(width, 2.55, Math.max(8, Math.round(width * 40)), 8);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), low = 0.5 - p.getY(i) / 2.55;
    p.setZ(i, (Math.sin(px * 34) + 0.4 * Math.sin(px * 13 + 1)) * 0.03 * (0.6 + low * 0.5));
  }
  geo.computeVertexNormals();
  mesh(g, geo, m, x, 1.3, z, !m.transparent);
}

function door(g, w, x = 0, m = wood('#c9a27c')) {
  soft(g, w, DOOR_H - 0.03, 0.045, m, x, 0.005, 0, 0.008);
  for (const side of [-1, 1]) {
    for (const [y, h] of [[0.2, 0.75], [1.1, 0.9]]) box(g, w - 0.22, h, 0.012, wood('#b58b66'), x, y, side * 0.025);
    box(g, 0.13, 0.025, 0.02, BRASS(), x + w / 2 - 0.15, 1.02, side * 0.062);
    box(g, 0.022, 0.022, 0.04, BRASS(), x + w / 2 - 0.095, 1.02, side * 0.042);
  }
}

function cabinetRun(g, w, d, h, y, front, z = 0) {
  box(g, w, h, d - 0.02, front, 0, y, z - 0.01);
  const n = Math.max(1, Math.round(w / 0.6));
  for (let i = 0; i < n; i++) {
    const dw = w / n, x = -w / 2 + dw * (i + 0.5);
    soft(g, dw - 0.012, h - 0.012, 0.02, front, x, y + 0.006, z + d / 2 - 0.01, 0.004);
    box(g, 0.012, Math.min(0.2, h * 0.5), 0.022, BRASS(), x + dw * 0.36, y + (y > 1 ? 0.06 : h - 0.26), z + d / 2 + 0.01);
  }
}

function wardrobe(g, w, front, mirrors) {
  box(g, w, 0.08, 0.56, DARK());
  box(g, w, 2.36, 0.56, front, 0, 0.08);
  box(g, w + 0.08, 0.08, 0.62, front, 0, 2.44);
  const n = Math.max(2, Math.round(w / 0.55));
  for (let i = 0; i < n; i++) {
    const dw = w / n, x = -w / 2 + dw * (i + 0.5);
    soft(g, dw - 0.014, 2.28, 0.03, mirrors && i > 0 && i < n - 1 ? MIRROR() : front, x, 0.12, 0.29, 0.006);
    box(g, 0.014, 0.36, 0.024, BRASS(), x + dw * (i % 2 ? -0.38 : 0.38), 1.0, 0.315);
  }
}

// ---------- kitchen: a run of real cabinet modules ----------
const MODULE = { corner: 0.6, door: 0.6, drawers: 0.6, sink: 0.6, stove: 0.6, dw: 0.6, tall: 0.6, fridge: 0.78 };
let tiles = null;
function subway() { // glazed wall tiles, 30 x 10 cm
  if (!tiles) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d');
    x.fillStyle = '#b9b2a4';
    x.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 6; j++) {
      for (let i = -1; i < 2; i++) {
        x.fillStyle = `hsl(40 18% ${86 + ((i * 7 + j * 5) % 4)}%)`;
        x.fillRect(i * 256 + (j % 2) * 128 + 3, (j * 512) / 6 + 3, 250, 512 / 6 - 6);
      }
      x.fillStyle = `hsl(40 18% 87%)`;
      x.fillRect(3 + (j % 2) * 128 + 512 - 256 - 256, (j * 512) / 6 + 3, (j % 2) * 122, 512 / 6 - 6);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1 / 0.6, 1 / 0.6);
    map.anisotropy = 8;
    tiles = new THREE.MeshStandardMaterial({ map, roughness: 0.18 });
  }
  return tiles;
}

let glassBits = null;
function mosaic() {
  if (!glassBits) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d');
    x.fillStyle = '#5a4a34';
    x.fillRect(0, 0, 512, 512);
    const tones = ['#b08a3e', '#8a6a34', '#c9a85c', '#6e5a3a', '#a89a78', '#7d7a62'];
    for (let j = 0; j < 32; j++) {
      for (let i = -1; i < 7; i++) {
        x.fillStyle = tones[(i * 5 + j * 7 + ((i * j) % 3) + 12) % 6];
        x.fillRect(i * 85 + (j % 3) * 28 + 2, j * 16 + 2, 81, 13);
      }
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1 / 0.6, 1 / 0.6);
    map.anisotropy = 8;
    glassBits = new THREE.MeshStandardMaterial({ map, roughness: 0.15, metalness: 0.2 });
  }
  return glassBits;
}

function kitchen(g, { mods, uppers = [], front = 'white', splash }) {
  const face = front === 'wood' ? wood('#9a6440') : mat('#e6e1d5', { roughness: 0.32 });
  const top = () => granite('#5f5750');
  const total = mods.reduce((sum, m) => sum + MODULE[m], 0);
  let x = -total / 2;
  mods.forEach((kind, i) => {
    const w = MODULE[kind];
    const cx = x + w / 2;
    x += w;
    const panel = (h, y, z = 0.295) => soft(g, w - 0.008, h, 0.022, face, cx, y, z, 0.004);
    const pull = (y, len = w * 0.45) => box(g, len, 0.014, 0.028, BRASS(), cx, y, 0.33);
    if (kind === 'fridge') {
      soft(g, w - 0.03, 1.92, 0.66, STEEL(), cx, 0.02, 0.02, 0.02);
      box(g, w - 0.02, 0.008, 0.012, DARK(), cx, 0.78, 0.352);
      for (const [y, h] of [[0.3, 0.42], [0.92, 0.6]]) box(g, 0.022, h, 0.035, DARK(), cx - w / 2 + 0.1, y, 0.375);
      box(g, w, 0.52, 0.58, face, cx, 1.96, -0.02);
      pull(2.02);
      return;
    }
    if (kind === 'tall') {
      box(g, w, 0.09, 0.5, DARK(), cx, 0, -0.04);
      box(g, w, 2.39, 0.56, face, cx, 0.09, -0.02);
      panel(0.7, 0.1);
      pull(0.72);
      for (const [y, h] of [[0.83, 0.6], [1.46, 0.4]]) { // oven and microwave
        soft(g, w - 0.03, h, 0.025, STEEL(), cx, y, 0.295, 0.004);
        box(g, w - 0.14, h - 0.17, 0.008, DARK(), cx, y + 0.04, 0.312);
        pull(y + h - 0.08, w - 0.16);
      }
      panel(0.58, 1.89);
      pull(1.94);
      return;
    }
    box(g, w, 0.09, 0.5, DARK(), cx, 0, -0.05);
    box(g, w, 0.77, 0.56, face, cx, 0.09, -0.02);
    if (kind === 'drawers') {
      for (const [y, h] of [[0.1, 0.33], [0.44, 0.22], [0.67, 0.18]]) { panel(h, y); pull(y + h - 0.05); }
    } else if (kind === 'door') {
      panel(0.57, 0.1); pull(0.6, 0.014);
      panel(0.18, 0.68); pull(0.8);
    } else if (kind === 'dw') {
      panel(0.76, 0.1); pull(0.79, w * 0.7);
      box(g, w * 0.5, 0.008, 0.004, DARK(), cx, 0.835, 0.308);
    } else if (kind === 'sink') {
      panel(0.76, 0.1); pull(0.79);
    } else if (kind === 'stove') {
      soft(g, w - 0.02, 0.56, 0.025, STEEL(), cx, 0.27, 0.295, 0.004);
      box(g, w - 0.14, 0.34, 0.008, DARK(), cx, 0.33, 0.312);
      pull(0.74, w - 0.14);
      for (let k = -1.5; k <= 1.5; k++) cyl(g, 0.018, 0.018, 0.025, DARK(), cx + k * 0.1, 0.77, 0.32).rotation.x = PI / 2;
      panel(0.15, 0.1); pull(0.2);
    } else {
      panel(0.76, 0.1);
    }

    // worktop, left open above the sink bowl
    const slab = (sw, sd, sx, sz) => soft(g, sw, 0.04, sd, top(), sx, 0.86, sz, 0.004);
    if (kind === 'sink') {
      slab(w, 0.13, cx, -0.245);
      slab(w, 0.1, cx, 0.26);
      for (const s of [-1, 1]) slab(0.06, 0.4, cx + s * (w / 2 - 0.03), 0.01);
      const bowl = mat('#9aa0a3', { metalness: 1, roughness: 0.34, side: THREE.DoubleSide });
      box(g, w - 0.12, 0.008, 0.39, bowl, cx, 0.72, 0.01);
      for (const s of [-1, 1]) {
        box(g, 0.008, 0.18, 0.39, bowl, cx + s * (w / 2 - 0.064), 0.72, 0.01);
        box(g, w - 0.12, 0.18, 0.008, bowl, cx, 0.72, 0.01 + s * 0.192);
      }
      cyl(g, 0.022, 0.028, 0.26, STEEL(), cx, 0.9, -0.23);
      const neck = mesh(g, new THREE.TorusGeometry(0.11, 0.015, 10, 24, PI), STEEL(), cx, 1.16, -0.12);
      neck.rotation.y = PI / 2;
      cyl(g, 0.017, 0.017, 0.05, STEEL(), cx, 1.11, -0.01);
      cyl(g, 0.012, 0.012, 0.09, STEEL(), cx + 0.06, 1.0, -0.23).rotation.z = -PI / 3;
    } else {
      slab(w, 0.62, cx, 0.0);
    }

    const upper = uppers[i] ?? 'cab';
    // tiled splashback (only up to the sill where there is a window)
    if (upper !== 'none') plane(g, w, upper === 'window' ? 0.2 : 0.62, splash === 'mosaic' ? mosaic() : subway(), cx, upper === 'window' ? 1.0 : 1.21, -0.298);
    if (kind === 'stove') {
      soft(g, w - 0.04, 0.012, 0.5, mat('#0c0c0e', { roughness: 0.06 }), cx, 0.9, 0.01, 0.004);
      for (const [ox, oz, r] of [[-0.13, -0.11, 0.075], [0.13, -0.11, 0.06], [-0.13, 0.13, 0.06], [0.13, 0.13, 0.085]]) {
        mesh(g, new THREE.TorusGeometry(r, 0.004, 6, 32), mat('#8d9094', { metalness: 1, roughness: 0.3 }), cx + ox, 0.914, oz, false).rotation.x = PI / 2;
      }
      lathe(g, [[0.001, 0], [0.09, 0], [0.1, 0.02], [0.105, 0.13], [0.09, 0.14], [0.001, 0.16]], STEEL(), cx - 0.13, 0.915, -0.11);
      // chimney hood up to the ceiling
      const hood = mesh(g, new THREE.CylinderGeometry(0.19, 0.42, 0.24, 4, 1), STEEL(), cx, 1.68, -0.085);
      hood.rotation.y = PI / 4;
      hood.scale.z = 0.72;
      box(g, 0.24, WALL_H - 1.8, 0.22, STEEL(), cx, 1.8, -0.18);
      box(g, 0.36, 0.006, 0.2, LIGHT('#fff1d6', 2.2), cx, 1.553, -0.08, false);
      return;
    }
    if (upper === 'cab') {
      box(g, w, 0.74, 0.33, face, cx, 1.52, -0.135);
      soft(g, w - 0.008, 0.73, 0.022, face, cx, 1.525, 0.04, 0.004);
      box(g, 0.014, 0.2, 0.028, BRASS(), cx + (i % 2 ? -1 : 1) * (w / 2 - 0.06), 1.6, 0.064);
      box(g, w, 0.05, 0.37, face, cx, 2.26, -0.11);
      box(g, w - 0.06, 0.008, 0.03, LIGHT('#ffe2b4', 2.4), cx, 1.51, -0.05, false);
    }
    // a few everyday things on the counter
    if (kind === 'drawers') {
      soft(g, 0.3, 0.025, 0.22, wood('#c9a27c'), cx - 0.02, 0.9, -0.02, 0.008);
      lathe(g, [[0.001, 0], [0.075, 0], [0.085, 0.04], [0.06, 0.2], [0.03, 0.23], [0.001, 0.235]], mat('#2f3437', { roughness: 0.25, metalness: 0.5 }), cx + 0.14, 0.9, -0.14);
    } else if (kind === 'door') {
      lathe(g, [[0.001, 0.008], [0.08, 0.008], [0.16, 0.08], [0.15, 0.085], [0.001, 0.025]], CERAMIC(), cx, 0.9, -0.02);
      for (const [ox, oz, c] of [[-0.05, 0, '#d9822b'], [0.05, 0.02, '#b8352c'], [0, -0.05, '#d8b12c']]) {
        mesh(g, new THREE.SphereGeometry(0.043, 16, 12), mat(c, { roughness: 0.45 }), cx + ox, 0.965, -0.02 + oz);
      }
    } else if (kind === 'corner') {
      for (const [ox, h] of [[-0.12, 0.24], [0.01, 0.19], [0.13, 0.15]]) {
        cyl(g, 0.055, 0.055, h, mat('#e8e2d4', { roughness: 0.25 }), cx + ox, 0.9, -0.16);
        cyl(g, 0.058, 0.058, 0.03, wood('#c9a27c'), cx + ox, 0.9 + h, -0.16);
      }
    }
  });
}

// ---------- one walkable flight between the two floors ----------
function staircase(st) {
  const g = new THREE.Group();
  const n = 16, rise = LEVEL / n;
  const along = st.axis === 'x';
  const run = st.top - st.bottom;
  const width = along ? st.z2 - st.z1 : st.x2 - st.x1;
  const mid = along ? (st.z1 + st.z2) / 2 : (st.x1 + st.x2) / 2;
  const step = Math.abs(run) / n;
  const put = (w, h, d, m, a, y, off, cast = true) =>
    (along ? box(g, d, h, w, m, a, y, mid + off, cast) : box(g, w, h, d, m, mid + off, y, a, cast));
  for (let i = 0; i < n; i++) {
    const a = st.bottom + (run * (i + 0.5)) / n;
    const y = (i + 1) * rise;
    put(width - 0.04, Math.max(0.02, y - 0.05), step, paint('#e6e0d4'), a, 0, 0);
    put(width, 0.05, step + 0.03, wood('#9a6b48'), a, y - 0.05, 0);
    for (const s of [-1, 1]) put(0.022, 0.92, 0.022, DARK(), a, y, s * (width / 2 - 0.04));
  }
  for (const s of [-1, 1]) {
    const rail = soft(g, along ? Math.hypot(run, LEVEL) : 0.06, 0.055, along ? 0.06 : Math.hypot(run, LEVEL), wood('#7a4a30'), 0, 0, 0, 0.025);
    const c = (st.bottom + st.top) / 2;
    rail.position.set(along ? c : mid + s * (width / 2 - 0.04), LEVEL / 2 + 0.92 + rise / 2, along ? mid + s * (width / 2 - 0.04) : c);
    if (along) rail.rotation.z = Math.atan2(LEVEL, run);
    else rail.rotation.x = -Math.atan2(LEVEL, run);
  }
  return g;
}

// ---------- pierced fretwork, as on the gallery railings and lit ceiling panels ----------
function scrolls(x, w, h) { // one mirrored quadrant of curls
  const curl = (cx, cy, r, from, dir) => {
    x.beginPath();
    for (let t = 0; t <= 1; t += 0.04) {
      const a = from + dir * t * 4.6, k = r * (1 - t * 0.72);
      x[t ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * k, cy + Math.sin(a) * k);
    }
    x.stroke();
  };
  curl(w * 0.3, h * 0.34, h * 0.27, 0.4, 1);
  curl(w * 0.72, h * 0.66, h * 0.27, 3.5, 1);
  curl(w * 0.74, h * 0.2, h * 0.15, 2, -1);
  curl(w * 0.22, h * 0.8, h * 0.15, -1, -1);
  x.beginPath();
  x.moveTo(0, h); x.bezierCurveTo(w * 0.45, h * 0.85, w * 0.45, h * 0.15, w, 0);
  x.stroke();
}
const frets = new Map();
function fret(kind) {
  if (!frets.has(kind)) {
    const W = kind === 'panel' ? 1024 : 512, H = 512;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d');
    x.lineCap = 'round';
    const draw = (color, grow) => {
      x.strokeStyle = x.fillStyle = color;
      x.lineWidth = 38 + grow;
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        x.save();
        x.translate(W / 2, H / 2);
        x.scale(sx, sy);
        scrolls(x, W / 2, H / 2);
        x.restore();
      }
      x.lineWidth = 36 + grow;
      x.strokeRect(0, 0, W, H);
    };
    draw('#8f887a', 14);
    draw('#f6f3ec', 0);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;
    frets.set(kind, new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: kind === 'panel' ? THREE.FrontSide : THREE.DoubleSide, roughness: 0.45, emissive: kind === 'panel' ? '#15140f' : '#2a2925' }));
  }
  return frets.get(kind);
}
function fretPlane(g, w, h, m, x, y, z, rx = 0, ry = 0, tile = 0) {
  const geo = new THREE.PlaneGeometry(w, h);
  if (tile) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile);
  }
  const o = mesh(g, geo, m, x, y, z, false);
  o.rotation.set(rx, ry, 0);
  o.userData.noAO = true; // the occlusion pass would treat the holes as solid
  return o;
}
const OAK = () => wood('#8a5a3a');

// carved railing between wooden posts, from one point to another
function fretRailing(g, [x1, z1, x2, z2]) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const part = new THREE.Group();
  part.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
  part.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
  const n = Math.max(1, Math.round(len / 1.4));
  for (let i = 0; i < n; i++) {
    const cx = -len / 2 + (len / n) * (i + 0.5);
    // one face per side, each showing the carved face
    fretPlane(part, len / n - 0.09, 0.72, fret('panel'), cx, 0.5, 0.008);
    fretPlane(part, len / n - 0.09, 0.72, fret('panel'), cx, 0.5, -0.008, 0, PI);
  }
  for (let i = 0; i <= n; i++) {
    const px = -len / 2 + (len / n) * i;
    soft(part, 0.085, 1.0, 0.085, OAK(), px, 0, 0, 0.012);
    soft(part, 0.11, 0.05, 0.11, OAK(), px, 1.0, 0, 0.02);
  }
  soft(part, len, 0.07, 0.085, OAK(), 0, 0.9, 0, 0.025);
  box(part, len, 0.09, 0.07, OAK(), 0, 0.03, 0);
  g.add(part);
}

// turned white baluster
function baluster(g, x, y, z) {
  lathe(g, [[0.001, 0], [0.028, 0], [0.028, 0.14], [0.017, 0.18], [0.027, 0.3], [0.016, 0.62], [0.022, 0.7], [0.022, 0.86], [0.001, 0.86]], LACQUER(), x, y, z);
}
function sloped(g, ax, ay, az, bx, by, bz, w, h, m) {
  const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
  const o = mesh(g, metreUV(new THREE.BoxGeometry(w, h, a.distanceTo(b))), m, 0, 0, 0);
  o.position.copy(a).add(b).multiplyScalar(0.5);
  o.lookAt(b);
  return o;
}

// two flights turning through winders under the paintings, as in the house
function staircaseU() {
  const g = new THREE.Group();
  const tread = () => wood('#5c3826');
  const riser = () => LACQUER();
  const stepAt = (x1, x2, z1, z2, y, solid) => {
    const w = x2 - x1, d = z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    box(g, w, solid ? y - 0.045 : 0.2, d, riser(), cx, solid ? 0 : y - 0.245, cz);
    box(g, w + 0.02, 0.045, d + 0.02, tread(), cx, y - 0.045, cz);
  };
  const n = 7;
  for (let i = 0; i < n; i++) { // first flight, rising north
    const z2 = -0.6 - (i * 1.9) / n, y = ((i + 1) * 1.25) / n;
    stepAt(1.4, 2.5, z2 - 1.9 / n, z2, y, true);
    baluster(g, 1.46, y, z2 - 0.14);
  }
  stepAt(1.4, 2.25, -3.43, -2.5, 1.38, true); // winders
  stepAt(2.25, 2.85, -3.43, -2.5, 1.58, false);
  stepAt(2.85, 3.53, -3.43, -2.5, 1.79, false);
  for (let i = 0; i < n; i++) { // second flight, rising south
    const z1 = -2.5 + (i * 1.9) / n, y = 1.85 + (i * 1.2) / n;
    stepAt(2.5, 3.53, z1, z1 + 1.9 / n, y + 1.2 / n, false);
    baluster(g, 2.56, y + 1.2 / n, z1 + 0.14);
  }
  // handrails, newel posts and the sloped soffit of the upper flight
  sloped(g, 1.46, 0.95, -0.6, 1.46, 2.2, -2.5, 0.07, 0.06, OAK());
  sloped(g, 2.56, 2.72, -2.5, 2.56, 3.95, -0.6, 0.07, 0.06, OAK());
  sloped(g, 3.02, 1.6, -2.5, 3.02, 2.82, -0.6, 1.02, 0.1, paint('#e6e1d6'));
  for (const [x, z, y, h] of [[1.46, -0.56, 0, 1.12], [1.46, -2.52, 1.25, 1.1], [2.52, -2.52, 1.25, 1.75], [2.56, -0.62, 3.05, 1.05]]) {
    soft(g, 0.09, h, 0.09, OAK(), x, y, z, 0.012);
    soft(g, 0.12, 0.06, 0.12, OAK(), x, y + h, z, 0.025);
  }
  // close the joint between the two storeys so the stair wall reads as one surface
  box(g, 2.13, 0.46, 0.02, paint('#d8d2c4'), 2.465, 2.74, -3.405, false);
  box(g, 0.02, 0.46, 0.93, paint('#d8d2c4'), 3.505, 2.74, -2.965, false);
  // the pictures on the stair wall, cut from the walkthrough video
  [[1.95, 3.34, 0.56, 0.45], [1.95, 2.76, 0.62, 0.5], [2.78, 3.18, 0.52, 0.5], [2.78, 2.54, 0.38, 0.48]].forEach(([x, y, w, h], i) => {
    const map = texLoader.load(`media/galeri/art/${i}.webp`);
    map.colorSpace = THREE.SRGBColorSpace;
    box(g, w + 0.05, h + 0.05, 0.03, LACQUER(), x, y - h / 2 - 0.025, -3.415);
    plane(g, w, h, new THREE.MeshStandardMaterial({ map, roughness: 0.5 }), x, y, -3.395);
    g.children.at(-1).geometry.attributes.uv.array.set([0, 1, 1, 1, 0, 0, 1, 0]);
  });
  return g;
}

// white doors with a curved glass slit, the dark entrance door and the balcony door
function styledDoor(g, w, style) {
  if (style === 'steel') { door(g, w, 0, wood('#2e1e18')); return; }
  if (style === 'wenge') { // dark door with three square panes
    const dark = wood('#33201a');
    soft(g, w, DOOR_H - 0.03, 0.045, dark, 0, 0.005, 0, 0.008);
    const frosted = mat('#cfd9da', { roughness: 0.5, emissive: '#39403f' });
    for (const side of [-1, 1]) {
      for (const y of [0.55, 1.05, 1.55]) box(g, 0.22, 0.24, 0.006, frosted, 0, y, side * 0.024);
      box(g, 0.13, 0.022, 0.02, STEEL(), w / 2 - 0.12, 1.02, side * 0.055);
    }
    return;
  }
  if (style === 'oak' || style === 'bath') {
    const frame = style === 'oak' ? wood('#d0904a') : wood('#3a2218');
    const frosted = mat('#cfd9da', { roughness: 0.5, emissive: '#2c3434' });
    const h = DOOR_H - 0.035, stile = 0.11, panes = style === 'oak' ? 4 : 1;
    for (const s of [-1, 1]) box(g, stile, h, 0.045, frame, s * (w / 2 - stile / 2), 0.005);
    const rail = 0.075, bottom = 0.2, pane = (h - bottom - 0.12 - rail * (panes - 1)) / panes;
    box(g, w - 2 * stile, bottom, 0.045, frame, 0, 0.005);
    box(g, w - 2 * stile, 0.12, 0.045, frame, 0, h - 0.115);
    for (let i = 0; i < panes; i++) {
      const y = 0.005 + bottom + i * (pane + rail);
      box(g, w - 2 * stile, pane, 0.012, frosted, 0, y);
      if (i < panes - 1) box(g, w - 2 * stile, rail, 0.045, frame, 0, y + pane);
    }
    for (const side of [-1, 1]) {
      box(g, 0.12, 0.022, 0.02, BRASS(), w / 2 - 0.12, 1.02, side * 0.055);
      box(g, 0.022, 0.022, 0.035, BRASS(), w / 2 - 0.07, 1.02, side * 0.038);
    }
    return;
  }
  if (style === 'balcony') {
    soft(g, w, DOOR_H - 0.03, 0.045, wood('#4a2a1c'), 0, 0.005, 0, 0.008);
    for (const side of [-1, 1]) plane(g, w - 0.18, 1.85, mat('#10151d', { roughness: 0.04, metalness: 0.6 }), 0, 1.15, side * 0.025, 0, side > 0 ? 0 : PI);
    box(g, 0.025, 0.16, 0.11, BRASS(), w / 2 - 0.06, 1.0, 0);
    return;
  }
  soft(g, w, DOOR_H - 0.03, 0.045, LACQUER(), 0, 0.005, 0, 0.008);
  const k = w * 0.22;
  const shape = new THREE.Shape();
  shape.moveTo(-k, 0.3);
  shape.lineTo(k, 0.3);
  shape.bezierCurveTo(k * 1.7, 0.8, k * 0.5, 1.4, k * 1.3, 1.95);
  shape.lineTo(-k, 1.95);
  shape.closePath();
  const glass = style === 'dark'
    ? mat('#1a2027', { roughness: 0.12, metalness: 0.5 })
    : mat('#c3cbcc', { roughness: 0.35, emissive: '#3c4242' });
  for (const side of [-1, 1]) {
    const o = mesh(g, new THREE.ShapeGeometry(shape, 24), glass, 0, 0, side * 0.0245, false);
    if (side < 0) o.rotation.y = PI;
    box(g, 0.13, 0.022, 0.02, STEEL(), w / 2 - 0.15, 1.02, side * 0.062);
    box(g, 0.022, 0.022, 0.04, STEEL(), w / 2 - 0.095, 1.02, side * 0.042);
  }
}
function waveCove(g, r, y, trim) {
  const inset = (k) => { // a soft wave running round the room
    const pts = [], n = 40;
    const side = (ax, az, bx, bz, nx, nz) => {
      const len = Math.hypot(bx - ax, bz - az), waves = Math.max(1, Math.round(len / 2.4));
      for (let i = 0; i < n; i++) {
        const t = i / n, o = k + 0.16 * (1 - Math.cos(t * waves * 2 * PI)) / 2;
        const u = Math.min(1 - k / len, Math.max(k / len, t));
        pts.push([ax + (bx - ax) * u + nx * o, az + (bz - az) * u + nz * o]);
      }
    };
    side(r.x1, r.z1, r.x2, r.z1, 0, 1);
    side(r.x2, r.z1, r.x2, r.z2, -1, 0);
    side(r.x2, r.z2, r.x1, r.z2, 0, -1);
    side(r.x1, r.z2, r.x1, r.z1, 1, 0);
    return pts;
  };
  const v = ([x, z]) => new THREE.Vector2(x, -z);
  const shape = new THREE.Shape([[r.x1, r.z1], [r.x2, r.z1], [r.x2, r.z2], [r.x1, r.z2]].map(v));
  const edge = inset(0.3);
  shape.holes.push(new THREE.Path(edge.map(v)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: false });
  geo.rotateX(-PI / 2);
  mesh(g, geo, trim, 0, y - 0.02, 0, false);
  const curve = new THREE.CatmullRomCurve3(edge.map(([x, z]) => new THREE.Vector3(x, y + 0.08, z)), true);
  mesh(g, new THREE.TubeGeometry(curve, 480, 0.018, 6, true), LIGHT('#fff0d8', 3), 0, 0, 0, false);
}

// ---------- Teras Dubleks: granite stair with winders, turned oak balusters ----------
const HONEY = () => wood('#d89a55');
function turned(g, x, y, z, h = 0.86) {
  const k = h / 0.86;
  lathe(g, [[0.001, 0], [0.034, 0], [0.034, 0.16], [0.018, 0.2], [0.036, 0.34], [0.022, 0.52], [0.016, 0.66], [0.028, 0.72], [0.03, 0.86], [0.001, 0.86]]
    .map(([r, v]) => [r, v * k]), HONEY(), x, y, z);
}
function newel(g, x, y, z, h) {
  soft(g, 0.085, h, 0.085, HONEY(), x, y, z, 0.012);
  mesh(g, new THREE.SphereGeometry(0.058, 16, 12), HONEY(), x, y + h + 0.045, z);
}
function turnedRailing(g, [x1, z1, x2, z2]) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const n = Math.max(2, Math.round(len / 0.14));
  for (let i = 1; i < n; i++) turned(g, x1 + ((x2 - x1) * i) / n, 0, z1 + ((z2 - z1) * i) / n);
  newel(g, x1, 0, z1, 0.95);
  newel(g, x2, 0, z2, 0.95);
  sloped(g, x1, 0.89, z1, x2, 0.89, z2, 0.075, 0.06, HONEY());
}

function staircaseTeras() {
  const g = new THREE.Group();
  const tread = () => granite('#8a6654');
  const riser = () => granite('#6d5348');
  const wall = paint('#a8552f');
  const stepAt = (x1, x2, z1, z2, y, solid) => {
    const w = x2 - x1, d = z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    box(g, w, solid ? y - 0.04 : 0.2, d, riser(), cx, solid ? 0 : y - 0.24, cz);
    box(g, w + 0.02, 0.04, d + 0.02, tread(), cx, y - 0.04, cz);
  };
  const n = 7, run = 1.6 / n;
  for (let i = 0; i < n; i++) { // first flight, rising westwards
    const x2 = -1.97 - i * run, y = ((i + 1) * 1.25) / n;
    stepAt(x2 - run, x2, 0.31, 1.36, y, true);
    turned(g, x2 - run / 2, y, 0.37);
  }
  // three fanned winders around the inner post
  const prism = (points, y) => {
    const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
    for (const [from, depth, m] of [[0, y - 0.04, riser()], [y - 0.04, 0.04, tread()]]) {
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      geo.rotateX(-PI / 2);
      mesh(g, geo, m, 0, from, 0);
    }
  };
  const pivot = [-3.57, 0.31];
  prism([pivot, [-3.57, 1.36], [-4.59, 1.36], [-4.59, 0.85]], 1.42);
  prism([pivot, [-4.59, 0.85], [-4.59, -0.23]], 1.63);
  prism([pivot, [-4.59, -0.23], [-4.59, -0.73], [-3.57, -0.73]], 1.85);
  for (let i = 0; i < n; i++) { // second flight, back eastwards to the upper floor
    const x1 = -3.57 + i * run, y = 1.85 + ((i + 1) * 1.2) / n;
    stepAt(x1, x1 + run, -0.73, 0.31, y, false);
    turned(g, x1 + run / 2, y, 0.25);
  }
  sloped(g, -1.99, 1.02, 0.37, -3.57, 2.16, 0.37, 0.075, 0.06, HONEY());
  sloped(g, -3.57, 2.82, 0.25, -1.99, 3.96, 0.25, 0.075, 0.06, HONEY());
  sloped(g, -3.57, 1.55, -0.21, -1.97, 2.75, -0.21, 1.0, 0.08, paint('#e9e4da'));
  newel(g, -1.99, 0, 0.37, 1.1);
  newel(g, -3.57, 0, 0.31, 3.0);
  newel(g, -1.99, 3.05, 0.31, 0.95);
  // the wall runs on between the two storeys, with the small blue step lights
  box(g, 0.02, 0.5, 2.09, wall, -4.515, 2.72, 0.315, false);
  box(g, 2.62, 0.5, 0.02, wall, -3.28, 2.72, 1.285, false);
  box(g, 2.62, 0.3, 0.02, wall, -3.28, 2.74, -0.655, false);
  for (const [x, y, z] of [[-2.5, 0.62, 1.285], [-3.3, 1.3, 1.285], [-4.515, 1.75, 0.6], [-4.515, 2.0, -0.2]]) {
    box(g, z === 1.285 ? 0.11 : 0.012, 0.055, z === 1.285 ? 0.012 : 0.11, LIGHT('#2b49ff', 3), x, y, z, false);
  }
  return g;
}

const sofaFor = (w) => (w >= 2.4 ? 'sofa_03' : w >= 1.75 ? 'sofa_02' : 'Sofa_01');

const BUILD = {
  kitchen,
  whiteConsole(g) { // white hall console under two round gilt mirrors
    soft(g, 1.5, 0.2, 0.4, LACQUER(), 0, 0.68, 0, 0.02);
    for (const x of [-0.36, 0.36]) box(g, 0.56, 0.1, 0.01, DARK(), x, 0.73, 0.205);
    for (const x of [-0.66, 0.66]) for (const z of [-0.14, 0.14]) cyl(g, 0.035, 0.018, 0.68, LACQUER(), x, 0, z);
    for (const x of [-0.38, 0.38]) {
      cyl(g, 0.17, 0.17, 0.03, BRASS(), x, 1.45, -0.19).rotation.x = PI / 2;
      cyl(g, 0.11, 0.11, 0.008, MIRROR(), x, 1.45, -0.17).rotation.x = PI / 2;
    }
  },
  wallClock(g) {
    box(g, 0.14, 0.6, 0.05, wood('#2a1a14'), 0, 1.35, 0.03);
    cyl(g, 0.11, 0.11, 0.04, BRASS(), 0, 1.72, 0.06).rotation.x = PI / 2;
    cyl(g, 0.085, 0.085, 0.01, LACQUER(), 0, 1.72, 0.085).rotation.x = PI / 2;
  },
  niches(g) { // lit display niches in the salon wall
    for (const [x, y, w] of [[-0.3, 1.9, 0.9], [-0.55, 1.35, 0.32], [0, 1.35, 0.32]]) {
      box(g, w, 0.34, 0.012, mat('#c9c9c6', { roughness: 0.8 }), x, y, 0.006);
      box(g, w - 0.04, 0.02, 0.1, LACQUER(), x, y, 0.05);
      lathe(g, [[0.001, 0], [0.05, 0], [0.07, 0.09], [0.02, 0.17], [0.001, 0.17]], BRASS(), x - w / 4, y + 0.02, 0.06);
    }
  },
  whiteFridge(g) {
    soft(g, 0.72, 1.9, 0.68, LACQUER(), 0, 0, 0, 0.025);
    box(g, 0.7, 0.008, 0.01, DARK(), 0, 0.75, 0.342);
    for (const [y, h] of [[0.3, 0.4], [0.9, 0.6]]) box(g, 0.022, h, 0.03, STEEL(), -0.27, y, 0.355);
  },
  desk(g) { // desk, monitor and the red gaming chair
    box(g, 1.2, 0.04, 0.55, LACQUER(), 0, 0.72);
    for (const x of [-0.57, 0.57]) box(g, 0.04, 0.72, 0.5, LACQUER(), x);
    box(g, 0.55, 0.33, 0.025, DARK(), 0, 0.84, -0.18);
    box(g, 0.05, 0.1, 0.03, DARK(), 0, 0.76, -0.18);
    const black = mat('#17171a', { roughness: 0.6 }), red = mat('#a5202a', { roughness: 0.6 });
    soft(g, 0.5, 0.1, 0.48, black, 0, 0.42, 0.55, 0.04);
    soft(g, 0.48, 0.78, 0.1, black, 0, 0.5, 0.78, 0.045);
    soft(g, 0.2, 0.7, 0.02, red, 0, 0.54, 0.722, 0.008);
    cyl(g, 0.03, 0.03, 0.4, STEEL(), 0, 0.03, 0.55);
    for (const r of [0, PI / 2]) box(g, 0.6, 0.04, 0.06, black, 0, 0.03, 0.55).rotation.y = r;
  },
  bathScreen(g) { // bath behind a sliding screen
    soft(g, 2.2, 0.55, 0.75, CERAMIC(), 0, 0, 0, 0.04);
    const pane = mat('#d5dcde', { transparent: true, opacity: 0.72, roughness: 0.45, depthWrite: false });
    for (let i = 0; i < 4; i++) box(g, 0.53, 1.45, 0.02, pane, -0.82 + i * 0.547, 0.56, 0.36, false);
    for (let i = 0; i <= 4; i++) box(g, 0.035, 1.5, 0.035, LACQUER(), -1.093 + i * 0.547, 0.55, 0.37);
    for (const y of [0.55, 2.02]) box(g, 2.22, 0.035, 0.05, LACQUER(), 0, y, 0.37);
  },
  tallWhite(g) {
    box(g, 0.6, 2.2, 0.5, LACQUER(), 0, 0.02);
    box(g, 0.004, 2.1, 0.004, DARK(), 0, 0.06, 0.252);
    box(g, 0.02, 0.2, 0.03, STEEL(), -0.06, 1.1, 0.262);
  },
  gildedHead(g) {
    const gold = mat('#c8a866', { metalness: 0.6, roughness: 0.4 });
    soft(g, 2, 0.85, 0.08, mat('#cdb98f', { roughness: 0.8 }), 0, 0.3, 0.05, 0.035);
    for (const [x, r] of [[0, 0.2], [-0.4, 0.13], [0.4, 0.13], [-0.75, 0.09], [0.75, 0.09]]) {
      mesh(g, new THREE.TorusGeometry(r, 0.028, 8, 32, PI), gold, x, 1.15, 0.09);
    }
    box(g, 2.04, 0.05, 0.1, gold, 0, 1.13, 0.06);
  },
  mirror(g) {
    box(g, 0.62, 0.82, 0.03, LACQUER(), 0, 0.92, 0.015);
    plane(g, 0.52, 0.72, MIRROR(), 0, 1.33, 0.033);
  },
  glassTable(g) { // glass top over a cloth, yellow wooden legs
    for (const x of [-0.58, 0.58]) for (const z of [-0.33, 0.33]) cyl(g, 0.03, 0.022, 0.73, wood('#d9a04a'), x, 0, z);
    soft(g, 1.3, 0.025, 0.85, fabric('#ece5d6'), 0, 0.73, 0, 0.01);
    for (const s of [-1, 1]) box(g, 1.3, 0.1, 0.004, fabric('#ece5d6'), 0, 0.64, s * 0.427);
    box(g, 1.24, 0.012, 0.8, mat('#dcebf0', { transparent: true, opacity: 0.3, roughness: 0.03 }), 0, 0.757, 0, false);
  },
  stool(g) {
    for (const x of [-0.1, 0.1]) for (const z of [-0.1, 0.1]) cyl(g, 0.012, 0.012, 0.45, STEEL(), x, 0, z, 8);
    cyl(g, 0.16, 0.16, 0.05, mat('#b8303a', { roughness: 0.5 }), 0, 0.45, 0);
  },
  wallTv(g) {
    box(g, 0.75, 0.45, 0.04, DARK(), 0, 1.45, 0.025);
  },
  picture(g) {
    box(g, 0.5, 0.36, 0.025, DARK(), 0, 1.6, 0.012);
    box(g, 0.43, 0.29, 0.006, mat('#cdc4b4', { roughness: 0.8 }), 0, 1.635, 0.028);
    for (const [x, c] of [[-0.09, '#7a3a2a'], [0.05, '#34404e'], [0.13, '#8a6a3a']]) box(g, 0.05, 0.17, 0.004, mat(c), x, 1.67, 0.032);
  },
  lace(g, { w, d, y }) { // white crocheted cloth on a table
    const cloth = fabric('#f4f1ea');
    box(g, w, 0.008, d, cloth, 0, y);
    for (const s of [-1, 1]) {
      box(g, w, 0.11, 0.004, cloth, 0, y - 0.105, s * d / 2);
      box(g, 0.004, 0.11, d, cloth, s * w / 2, y - 0.105, 0);
    }
    lathe(g, [[0.001, 0], [0.07, 0], [0.13, 0.06], [0.12, 0.065], [0.001, 0.015]], STEEL(), 0, y + 0.008, 0);
  },
  vitrine(g) { // tall dark display cabinet
    const dark = wood('#4a2416');
    box(g, 1.0, 0.75, 0.42, dark);
    for (const s of [-1, 1]) box(g, 0.06, 1.3, 0.4, dark, s * 0.47, 0.75);
    box(g, 1.0, 1.3, 0.03, wood('#6a3a22'), 0, 0.75, -0.19);
    for (const y of [1.15, 1.55]) box(g, 0.9, 0.012, 0.36, GLASS(), 0, y, 0, false);
    for (const y of [1.162, 1.562, 0.76]) for (const x of [-0.28, 0, 0.28]) lathe(g, [[0.001, 0], [0.05, 0], [0.015, 0.02], [0.012, 0.09], [0.055, 0.17], [0.001, 0.12]], CERAMIC(), x, y, 0);
    for (const x of [-0.225, 0.225]) box(g, 0.43, 1.25, 0.008, GLASS(), x, 0.77, 0.2, false);
    for (const x of [-0.45, 0, 0.45]) box(g, 0.04, 1.3, 0.025, dark, x, 0.75, 0.205);
    box(g, 1.1, 0.12, 0.48, dark, 0, 2.05);
  },
  boiler(g) {
    cyl(g, 0.17, 0.17, 0.65, mat('#b8352c', { roughness: 0.3 }), 0, 1.55, 0.18);
    cyl(g, 0.175, 0.175, 0.14, LACQUER(), 0, 1.74, 0.18);
    cyl(g, 0.02, 0.02, 0.6, STEEL(), 0, 0.95, 0.18);
  },
  pot(g, { s = 1 }) { // terracotta pot with a young plant
    lathe(g, [[0.001, 0], [0.11, 0], [0.17, 0.26], [0.19, 0.27], [0.19, 0.3], [0.001, 0.28]].map(([r, h]) => [r * s, h * s]), mat('#a9603c', { roughness: 0.7 }), 0, 0, 0);
    const leaf = mat('#4c7a38', { roughness: 0.8 });
    cyl(g, 0.008, 0.012, 0.3 * s, wood('#5a3a22'), 0, 0.27 * s, 0, 6);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = (0.04 + (i % 4) * 0.025) * s;
      mesh(g, new THREE.SphereGeometry(0.045 * s, 8, 6), leaf, Math.cos(a) * r, (0.36 + (i % 6) * 0.045) * s, Math.sin(a) * r).scale.y = 0.45;
    }
  },
  tileWall(g, { w, color = '#c49a6c', dx = 0.33, dy = 0.55, h = 2.6 }) { // large glazed wall tiles
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#e3d6c0';
    x.fillRect(0, 0, 128, 128);
    x.fillStyle = color;
    x.fillRect(1, 1, 126, 126);
    for (let i = 0; i < 260; i++) {
      x.fillStyle = i % 2 ? 'rgba(255,255,255,.06)' : 'rgba(80,40,10,.07)';
      x.fillRect((i * 53) % 128, (i * 91) % 128, 7, 4);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(w / dx, h / dy);
    plane(g, w, h, new THREE.MeshStandardMaterial({ map, roughness: 0.22 }), 0, h / 2, 0.004);
  },
  tiledBox(g) { // the boxed cistern behind the wall-hung toilet
    box(g, 0.75, 1.15, 0.18, mat('#4a241c', { roughness: 0.2 }), 0, 0, 0);
    box(g, 0.77, 0.03, 0.2, stone('#c9b9a0'), 0, 1.15, 0);
    box(g, 0.2, 0.13, 0.012, STEEL(), 0, 0.9, 0.095);
  },
  wallPanel(g, { w, color }) { box(g, w, 2.78, 0.012, mat(color, { roughness: 0.75 }), 0, 0.02, 0, false); },
  harlequin(g, { w }) { // cream and brown diamonds in the washroom
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#e4c58c';
    x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#5c2f22';
    x.beginPath();
    x.moveTo(64, 0); x.lineTo(128, 64); x.lineTo(64, 128); x.lineTo(0, 64);
    x.fill();
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(w / 0.3, 8);
    plane(g, w, 2.4, new THREE.MeshStandardMaterial({ map, roughness: 0.3 }), 0, 1.2, 0.004);
  },
  arch(g, { w }) { // plaster arch on two columns
    const half = w / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-half, WALL_H);
    shape.lineTo(-half, 2.15);
    shape.bezierCurveTo(-half + 0.1, 2.65, -half + 0.6, 2.62, 0, 2.66);
    shape.bezierCurveTo(half - 0.6, 2.62, half - 0.1, 2.65, half, 2.15);
    shape.lineTo(half, WALL_H);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false, curveSegments: 32 });
    geo.translate(0, 0, -0.1);
    mesh(g, geo, paint('#f1ede4'), 0, 0, 0);
    for (const x of [-half + 0.1, half - 0.1]) {
      cyl(g, 0.085, 0.1, 2.1, paint('#f1ede4'), x, 0.1, 0);
      box(g, 0.26, 0.1, 0.26, paint('#f1ede4'), x, 0, 0);
      box(g, 0.26, 0.09, 0.26, paint('#f1ede4'), x, 2.14, 0);
    }
  },
  ironingBoard(g) {
    soft(g, 1.2, 0.05, 0.34, fabric('#a9c4dd'), 0, 0.86, 0, 0.02);
    for (const s of [-1, 1]) sloped(g, -0.35 * s, 0, 0, 0.35 * s, 0.86, 0, 0.03, 0.03, STEEL());
  },
  shower(g) { // quarter-round cabin
    const R = 0.75;
    lathe(g, [[0.001, 0], [R * 0.6, 0], [R * 0.6, 0.12], [0.001, 0.1]], CERAMIC());
    const shell = new THREE.CylinderGeometry(R * 0.62, R * 0.62, 1.9, 40, 1, true, -PI / 4, PI * 1.1);
    mesh(g, shell, GLASS(), 0, 1.07, 0, false);
    for (const y of [0.12, 2.02]) mesh(g, new THREE.TorusGeometry(R * 0.62, 0.018, 8, 48), STEEL(), 0, y, 0).rotation.x = PI / 2;
    cyl(g, 0.014, 0.014, 1.2, STEEL(), 0, 0.8, -R * 0.58);
  },
  plantShelf(g, { w }) {
    for (const y of [1.25, 1.72]) {
      box(g, w, 0.025, 0.2, LACQUER(), 0, y, 0.1);
      for (let x = -w / 2 + 0.15; x < w / 2; x += 0.3) {
        lathe(g, [[0.001, 0], [0.05, 0], [0.075, 0.12], [0.001, 0.11]], mat('#a85a3c', { roughness: 0.6 }), x, y + 0.025, 0.1);
        for (let i = 0; i < 7; i++) mesh(g, new THREE.SphereGeometry(0.035, 8, 6), mat('#4f7a3a', { roughness: 0.8 }), x + Math.cos(i * 2.4) * 0.05, y + 0.17 + (i % 3) * 0.035, 0.1 + Math.sin(i * 2.4) * 0.05);
      }
    }
  },
  fretCeil(g, { w, d }) { // lit panel behind a pierced screen
    box(g, w, 0.012, d, LIGHT('#f2f6ff', 1.5), 0, WALL_H - 0.02, 0, false);
    fretPlane(g, w, d, fret('tile'), 0, WALL_H - 0.035, 0, PI / 2, 0, Math.min(w, d));
    for (const sx of [-1, 1]) box(g, 0.035, 0.03, d, LACQUER(), (sx * w) / 2, WALL_H - 0.035, 0, false);
    for (const sz of [-1, 1]) box(g, w, 0.03, 0.035, LACQUER(), 0, WALL_H - 0.035, (sz * d) / 2, false);
  },
  ceilBox(g, { w, d }) { // dropped box with the ventilation grille
    box(g, w, 0.3, d, paint('#a8a196'), 0, WALL_H - 0.3, 0, false);
    box(g, 0.4, 0.008, 0.4, DARK(), 0, WALL_H - 0.306, 0, false);
  },
  ringCabinet(g, { w, h }) {
    box(g, w, h, 0.42, LACQUER());
    const n = Math.round(w / 0.45);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / n) * (i + 0.5);
      soft(g, w / n - 0.012, h - 0.08, 0.02, LACQUER(), x, 0.04, 0.215, 0.004);
      mesh(g, new THREE.TorusGeometry(0.038, 0.007, 8, 24), DARK(), x + (i % 2 ? -1 : 1) * 0.11, Math.min(h * 0.55, 1.1), 0.235);
    }
  },
  topiary(g) {
    box(g, 0.34, 0.34, 0.34, wood('#8a5a3a'));
    cyl(g, 0.014, 0.018, 1.05, wood('#4a3020'), 0, 0.34, 0);
    for (const [y, r] of [[1.45, 0.17], [1.05, 0.12], [0.62, 0.2]]) {
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4, b = Math.acos(1 - (2 * (i + 0.5)) / 40);
        mesh(g, new THREE.SphereGeometry(r * 0.3, 8, 6), mat(i % 3 ? '#e9e6d4' : '#6f8a55', { roughness: 0.9 }),
          r * Math.sin(b) * Math.cos(a), y + r * Math.cos(b), r * Math.sin(b) * Math.sin(a));
      }
    }
  },
  flowers(g) {
    lathe(g, [[0.001, 0], [0.11, 0], [0.09, 0.1], [0.14, 0.38], [0.11, 0.4], [0.001, 0.36]], mat('#4a3a30', { roughness: 0.35 }));
    for (let i = 0; i < 34; i++) {
      const a = i * 2.4, r = 0.03 + (i % 7) * 0.026, y = 0.55 + ((i * 7) % 11) * 0.035;
      cyl(g, 0.003, 0.003, y - 0.36, mat('#44582f'), Math.cos(a) * r * 0.4, 0.36, Math.sin(a) * r * 0.4, 5);
      mesh(g, new THREE.SphereGeometry(0.035, 8, 6), mat(i % 3 ? '#c4558a' : '#8a5cae', { roughness: 0.8 }), Math.cos(a) * r, y, Math.sin(a) * r);
    }
  },
  wallPlates(g) { // the plate collection
    const tones = ['#e8e2d6', '#3f6f9a', '#b5687c', '#d9b45a', '#7fa08c', '#8c5a8f', '#c9d2d8'];
    for (let i = 0; i < 26; i++) {
      const x = -2 + (i % 9) * 0.5 + ((i * 7) % 5) * 0.04, y = 1.05 + Math.floor(i / 9) * 0.46 + ((i * 13) % 7) * 0.035;
      const r = 0.085 + ((i * 11) % 5) * 0.018;
      const p = lathe(g, [[0.001, 0.008], [r * 0.6, 0.008], [r, 0.026], [r * 0.97, 0.034], [0.001, 0.018]], mat(tones[i % 7], { roughness: 0.18 }), x, y, 0.072);
      p.rotation.x = PI / 2;
      mesh(g, new THREE.TorusGeometry(r * 0.55, 0.005, 6, 32), mat(tones[(i + 3) % 7], { roughness: 0.25 }), x, y, 0.094, false);
    }
  },
  screen(g) { // white folding screen
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Group();
      p.position.set((i - 1) * 0.46, 0, i === 1 ? -0.09 : 0);
      p.rotation.y = (i - 1) * 0.35;
      for (const x of [-0.21, 0.21]) box(p, 0.035, 1.5, 0.035, LACQUER(), x, 0, 0);
      for (const y of [0.1, 0.8, 1.46]) box(p, 0.42, 0.035, 0.03, LACQUER(), 0, y, 0);
      for (let x = -0.15; x <= 0.16; x += 0.06) box(p, 0.012, 1.36, 0.012, LACQUER(), x, 0.12, 0);
      mesh(p, new THREE.TorusGeometry(0.21, 0.018, 8, 24, PI), LACQUER(), 0, 1.5, 0);
      g.add(p);
    }
  },
  mirrorPanels(g, { w, d }) { // the salon's mirrored ceiling
    const nx = Math.round(w / 0.6), nz = Math.round(d / 0.6);
    const glass = mat('#e4ecee', { metalness: 1, roughness: 0.05, emissive: '#4a4d50' });
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) box(g, w / nx - 0.014, 0.012, d / nz - 0.014, glass, -w / 2 + (w / nx) * (i + 0.5), WALL_H - 0.05, -d / 2 + (d / nz) * (j + 0.5), false);
    }
    for (const sx of [-1, 1]) box(g, 0.05, 0.05, d + 0.1, LIGHT('#eef3ff', 2.2), sx * (w / 2 + 0.06), WALL_H - 0.07, 0, false);
    for (const sz of [-1, 1]) box(g, w + 0.1, 0.05, 0.05, LIGHT('#eef3ff', 2.2), 0, WALL_H - 0.07, sz * (d / 2 + 0.06), false);
  },
  sconce(g) {
    box(g, 0.07, 0.16, 0.05, STEEL(), 0, 2.2, 0.09);
    box(g, 0.05, 0.06, 0.04, LIGHT('#fff2d8', 4), 0, 2.36, 0.09, false);
    box(g, 0.05, 0.06, 0.04, LIGHT('#fff2d8', 4), 0, 2.14, 0.09, false);
  },
  accentWall(g, { w }) {
    box(g, w, 2.78, 0.02, mat('#1c1a1d', { roughness: 0.55 }), 0, 0.02, 0.08, false);
    for (const x of [-0.45, 0.45]) {
      model(g, 'ornate_mirror_01', { h: 1, y: 1.15, z: 0.11, x, tint: '#e8d9a8' });
      plane(g, 0.5, 0.8, MIRROR(), x, 1.63, 0.13);
    }
    cabinetRun(g, 2, 0.45, 0.74, 0.12, mat('#e8e0cc', { roughness: 0.3 }), 0.34);
    soft(g, 2.06, 0.04, 0.5, mat('#e8e0cc', { roughness: 0.2 }), 0, 0.86, 0.34, 0.006);
    for (const x of [-0.96, 0.96]) cyl(g, 0.018, 0.028, 0.12, BRASS(), x, 0, 0.5);
  },
  sofa(g, { w = 2.2, color, tint, flat }) {
    if (tint) return model(g, 'Sofa_01', { w, d: 0.95, tint, flat });
    const dark = color === '#44597a' || color === '#5b3b55' || color === '#77777d';
    model(g, dark ? sofaFor(w) : (w >= 2.4 ? 'sofa_03' : 'Sofa_01'), { w, d: 0.92 });
  },
  armchair(g, { tint, flat }) { model(g, 'ArmChair_01', { tint, flat }); },
  classicSofa(g, { w = 3 }) {
    if (w < 1.5) model(g, 'ArmChair_01');
    else model(g, 'sofa_03', { w, d: 0.95 });
  },
  coffee(g, { wood: w }) { model(g, w ? 'CoffeeTable_01' : 'modern_coffee_table_01', w ? { w: 1.3, d: 0.8, h: 0.46 } : { rot: PI / 2 }); },
  table(g, { w, d, tint }) { model(g, 'dining_table', { w, d: Math.max(d, 0.85), h: 0.78, tint, flat: !!tint }); },
  chair(g, { tint }) { model(g, 'dining_chair_02', { tint, flat: !!tint }); },
  console(g) {
    model(g, 'ClassicConsole_01', { w: 1.15, d: 0.42, h: 0.85 });
    model(g, 'ceramic_vase_01', { x: -0.35, y: 0.85 });
    model(g, 'potted_plant_04', { x: 0.35, y: 0.85 });
  },
  roundMirror(g) {
    model(g, 'ornate_mirror_01', { h: 1.05, y: 1.1, z: 0.03 });
    plane(g, 0.56, 0.86, MIRROR(), 0, 1.6, 0.05);
  },
  tvUnit(g) {
    model(g, 'modern_wooden_cabinet', { w: 1.9, d: 0.42, h: 0.5 });
    box(g, 1.5, 0.86, 0.035, DARK(), 0, 0.82, -0.16);
    model(g, 'ceramic_vase_01', { x: 0.78, y: 0.5 });
  },
  sideTable(g) {
    model(g, 'side_table_01', { w: 0.5, d: 0.42 });
    model(g, 'potted_plant_04', { y: 0.55 });
  },
  ottoman(g) { model(g, 'Ottoman_01', { w: 1.1, d: 0.75, h: 0.5 }); },
  vase(g) { model(g, 'potted_plant_01'); },
  planter(g) {
    model(g, 'planter_box_01', { w: 0.8, d: 0.32, h: 0.34 });
    for (const x of [-0.24, 0, 0.24]) model(g, 'potted_plant_04', { x, y: 0.24, h: 0.34 });
  },
  plant(g) { model(g, 'potted_plant_01'); },
  dresser(g, { w, white }) {
    cabinetRun(g, w, 0.48, 0.74, 0.1, white ? LACQUER() : wood('#8a5a3c'));
    box(g, w + 0.04, 0.035, 0.52, stone(), 0, 0.84);
    for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) box(g, 0.05, 0.1, 0.4, BRASS(), x);
    model(g, 'ceramic_vase_01', { x: w / 4, y: 0.875 });
  },
  bed(g, { w, color }) {
    const linen = fabric('#efece4');
    soft(g, w + 0.12, 0.26, 2.1, fabric('#8d8478'), 0, 0.08, 0, 0.05);
    for (const x of [-w / 2, w / 2]) for (const z of [-0.95, 0.95]) cyl(g, 0.03, 0.022, 0.08, DARK(), x, 0, z);
    soft(g, w, 0.24, 2.02, linen, 0, 0.3, 0, 0.09);
    const cover = new RoundedBoxGeometry(w + 0.09, 0.13, 1.42, 6, 0.06);
    const p = cover.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 9 + p.getZ(i) * 4) * 0.006 + Math.sin(p.getZ(i) * 13) * 0.005);
    }
    cover.computeVertexNormals();
    mesh(g, metreUV(cover), fabric(color), 0, 0.54, 0.33);
    soft(g, w + 0.1, 0.05, 0.42, fabric('#cbbfa6'), 0, 0.59, 0.72, 0.02);
    // upholstered, channel-tufted headboard
    const n = Math.round((w + 0.3) / 0.22);
    for (let i = 0; i < n; i++) {
      const cw = (w + 0.3) / n;
      soft(g, cw - 0.006, 1.05, 0.11, fabric('#a89c8a'), -(w + 0.3) / 2 + cw * (i + 0.5), 0.2, -1.09, 0.05);
    }
    const pillows = w > 1.4 ? [-0.38, 0.38] : [0];
    for (const x of pillows) {
      soft(g, 0.64, 0.16, 0.4, linen, x, 0.55, -0.78, 0.075).rotation.x = -0.25;
      soft(g, 0.42, 0.12, 0.3, fabric(color), x, 0.6, -0.52, 0.06).rotation.x = -0.35;
    }
  },
  carvedWardrobe(g, { w, mirror }) { wardrobe(g, w, wood('#7a4a30'), mirror); },
  slideWardrobe(g, { w, white, color }) { wardrobe(g, w, color ? mat(color, { roughness: 0.5 }) : white ? LACQUER() : wood('#c9a27c'), false); },
  closet(g, { w }) { wardrobe(g, w, LACQUER(), true); },
  radiator(g, { w = 1 }) {
    for (let x = -w / 2; x < w / 2 - 0.02; x += 0.07) soft(g, 0.055, 0.6, 0.07, LACQUER(), x + 0.035, 0.12, 0, 0.02);
    for (const y of [0.16, 0.66]) box(g, w, 0.035, 0.045, LACQUER(), 0, y);
  },
  towelRail(g) {
    for (const s of [-1, 1]) cyl(g, 0.016, 0.016, 1.3, STEEL(), s * 0.28, 0.6, 0.05);
    for (let y = 0.7; y < 1.85; y += 0.16) cyl(g, 0.01, 0.01, 0.56, STEEL(), 0, y, 0.05).rotation.z = PI / 2;
    soft(g, 0.36, 0.5, 0.04, fabric('#d8cdb8'), 0, 1.05, 0.08, 0.015);
  },
  counter(g, { w, upper, sink, stove, wood: isWood }) {
    const front = isWood ? wood('#9a6440') : LACQUER();
    box(g, w, 0.09, 0.5, DARK(), 0, 0, -0.04);
    cabinetRun(g, w, 0.6, 0.77, 0.09, front);
    soft(g, w + 0.02, 0.04, 0.64, granite('#6f665d'), 0, 0.86, 0.01, 0.006);
    plane(g, w, 0.6, stone('#cdb999'), 0, 1.2, -0.285);
    if (upper) {
      cabinetRun(g, w, 0.35, 0.72, 1.52, front, -0.12);
      box(g, w - 0.1, 0.012, 0.03, LIGHT('#ffe3b8', 2.2), 0, 1.505, -0.02, false);
    }
    if (sink) {
      box(g, 0.66, 0.006, 0.42, STEEL(), 0, 0.9, 0.02);
      box(g, 0.56, 0.004, 0.32, mat('#6d7072', { metalness: 1, roughness: 0.42 }), 0, 0.907, 0.02);
      const tap = mesh(g, new THREE.TorusGeometry(0.1, 0.016, 10, 24, PI), STEEL(), 0, 1.12, -0.11);
      tap.rotation.y = PI / 2;
      cyl(g, 0.016, 0.022, 0.22, STEEL(), 0, 0.9, -0.21);
    }
    if (stove) {
      soft(g, 0.62, 0.012, 0.5, mat('#0c0c0e', { roughness: 0.08 }), 0.5, 0.9, 0.02, 0.004);
      for (const x of [0.36, 0.64]) {
        for (const z of [-0.1, 0.14]) {
          const ring = mesh(g, new THREE.TorusGeometry(0.07, 0.008, 8, 28), STEEL(), x, 0.92, z);
          ring.rotation.x = PI / 2;
        }
      }
      lathe(g, [[0.001, 0], [0.095, 0], [0.105, 0.03], [0.11, 0.15], [0.09, 0.16], [0.001, 0.17]], STEEL(), 0.36, 0.925, -0.1);
    }
    model(g, 'potted_plant_04', { x: -w / 2 + 0.2, y: 0.9, z: -0.1 });
    model(g, 'ceramic_vase_01', { x: w / 2 - 0.18, y: 0.9, z: -0.12, h: 0.28 });
  },
  fridge(g) {
    soft(g, 0.76, 1.9, 0.68, STEEL(), 0, 0.02, 0, 0.02);
    box(g, 0.77, 0.008, 0.01, DARK(), 0, 1.22, 0.338);
    for (const [y, h] of [[0.6, 0.5], [1.3, 0.4]]) box(g, 0.022, h, 0.03, STEEL(), -0.29, y, 0.37);
  },
  tallUnit(g, { w }) {
    cabinetRun(g, w, 0.6, 2.4, 0.02, LACQUER());
    for (const [y, h] of [[0.85, 0.58], [1.5, 0.4]]) {
      soft(g, 0.58, h, 0.02, STEEL(), -w / 4, y, 0.31, 0.004);
      box(g, 0.48, h - 0.14, 0.008, DARK(), -w / 4, y + 0.04, 0.322);
    }
  },
  rug(g, { w, d, tex: kind, color }) {
    const tones = { tulip: ['#bfb29a', '#5e4c36'], grey: ['#a9a296', '#e4ded2'], stripe: ['#7c4a40', '#d8c7a8'] };
    const [base, line] = tones[kind] || [color === '#a5522a' ? '#8d6b58' : color || '#a9a296', '#efe9dd'];
    const m = new THREE.MeshStandardMaterial({ map: ['stripe', 'swirl', 'runner', 'bath', 'diamond', 'zigzag'].includes(kind) ? wovenRug(kind) : rugTexture(base, line), normalMap: tex('painted_plaster_wall_n', 0.3), roughness: 1 });
    const o = mesh(g, new RoundedBoxGeometry(w, 0.018, d, 2, 0.008), m, 0, 0.01, 0, false);
    o.receiveShadow = true;
  },
  curtain(g, { w, color }) {
    const sheer = mat('#f3eee4', { transparent: true, opacity: 0.55, roughness: 1, side: THREE.DoubleSide, depthWrite: false, emissive: '#f3eee4', emissiveIntensity: 0.12 });
    const heavy = mat(color, { roughness: 1, side: THREE.DoubleSide });
    drape(g, w - 0.5, sheer, 0, 0.05);
    for (const s of [-1, 1]) drape(g, 0.45, heavy, s * (w / 2 - 0.22), 0.11);
    cyl(g, 0.014, 0.014, w + 0.1, BRASS(), 0, 2.58 - (w + 0.1) / 2, 0.1).rotation.z = PI / 2; // cyl() takes the base height
  },
  toilet(g) {
    soft(g, 0.42, 0.42, 0.18, CERAMIC(), 0, 0.42, -0.22, 0.04);
    lathe(g, [[0.001, 0], [0.13, 0], [0.11, 0.18], [0.19, 0.38], [0.21, 0.42], [0.17, 0.42], [0.13, 0.33], [0.001, 0.3]], CERAMIC(), 0, 0, 0.07).scale.z = 1.3;
  },
  vanity(g) {
    cabinetRun(g, 1.1, 0.48, 0.5, 0.3, wood('#c9a27c'));
    soft(g, 1.14, 0.04, 0.5, stone(), 0, 0.8, 0, 0.006);
    lathe(g, [[0.001, 0.01], [0.14, 0.01], [0.22, 0.13], [0.2, 0.13], [0.13, 0.04], [0.001, 0.03]], CERAMIC(), 0, 0.84, 0.02);
    cyl(g, 0.014, 0.018, 0.24, BRASS(), 0, 0.84, -0.19);
    box(g, 0.024, 0.024, 0.14, BRASS(), 0, 1.06, -0.12);
    plane(g, 0.9, 0.95, MIRROR(), 0, 1.65, -0.2);
    box(g, 0.94, 0.02, 0.03, LIGHT('#fff0d6', 2), 0, 2.14, -0.19, false);
  },
  washer(g) {
    soft(g, 0.6, 0.85, 0.6, LACQUER(), 0, 0, 0, 0.02);
    cyl(g, 0.22, 0.22, 0.04, STEEL(), 0, 0.17, 0.3).rotation.x = PI / 2;
    cyl(g, 0.16, 0.16, 0.02, mat('#20262b', { roughness: 0.05, metalness: 0.5 }), 0, 0.23, 0.32).rotation.x = PI / 2;
    box(g, 0.56, 0.1, 0.01, DARK(), 0, 0.72, 0.302);
  },
  tub(g) {
    lathe(g, [[0.001, 0], [0.68, 0], [0.76, 0.5], [0.73, 0.56], [0.66, 0.53], [0.56, 0.15], [0.001, 0.12]], CERAMIC());
    const shell = new THREE.CylinderGeometry(0.72, 0.72, 1.45, 48, 1, true, -PI / 2, PI * 1.25);
    mesh(g, shell, GLASS(), 0, 1.28, 0, false);
    const rim = mesh(g, new THREE.TorusGeometry(0.72, 0.022, 8, 64, PI * 1.25), STEEL(), 0, 2.0, 0);
    rim.rotation.set(PI / 2, 0, -PI * 0.0);
    cyl(g, 0.014, 0.014, 1.2, STEEL(), 0, 0.8, -0.62);
    lathe(g, [[0.001, 0.03], [0.09, 0], [0.03, 0.04], [0.001, 0.05]], STEEL(), 0, 1.98, -0.55);
  },
  stairs(g, { w, len, down }) {
    const n = 14, step = len / n, rise = down ? 0 : 0.19;
    for (let i = 0; i < n; i++) {
      const z = len / 2 - step * (i + 0.5);
      const h = down ? 0.015 : (i + 1) * rise;
      if (!down) box(g, w, h - 0.04, step, paint('#e8e2d6'), 0, 0, z);
      soft(g, w + 0.02, down ? 0.012 : 0.045, step + 0.02, down && i % 2 ? wood('#5a3a26') : granite('#cdbfae'), 0, down ? 0.001 : h - 0.045, z, 0.01);
      for (const s of [-1, 1]) cyl(g, 0.014, 0.014, 0.92, DARK(), s * (w / 2 - 0.06), h - (down ? 0.015 : 0), z, 12);
    }
    for (const s of [-1, 1]) {
      const total = n * rise;
      const rail = soft(g, 0.06, 0.06, Math.hypot(len, total), wood('#8a5a3c'), s * (w / 2 - 0.06), 0, 0, 0.025);
      rail.position.y = 0.94 + total / 2;
      rail.rotation.x = Math.atan2(total, len);
    }
  },
  railing(g, { w }) {
    for (let x = -w / 2; x <= w / 2; x += 0.14) cyl(g, 0.011, 0.011, 0.92, DARK(), x, 0, 0, 10);
    soft(g, w, 0.055, 0.08, wood('#8a5a3c'), 0, 0.92, 0, 0.025);
  },
  plates(g) {
    for (let i = 0; i < 9; i++) {
      const p = lathe(g, [[0.001, 0.012], [0.09, 0.012], [0.16, 0.035], [0.155, 0.045], [0.001, 0.025]], CERAMIC(), -1 + (i % 5) * 0.5 + (i > 4 ? 0.25 : 0), 1.4 + (i > 4 ? 0.4 : 0), 0.01);
      p.rotation.x = PI / 2;
    }
  },
  // ---- ceiling pieces ----
  pendant(g) { model(g, 'modern_ceiling_lamp_01', { hang: true, h: 0.6 }); },
  chandelier(g) { model(g, 'Chandelier_02', { hang: true, h: 0.7 }); },
  ceilDisc(g) {
    cyl(g, 0.3, 0.3, 0.035, LACQUER(), 0, WALL_H - 0.035).castShadow = false;
    cyl(g, 0.2, 0.2, 0.012, LIGHT('#fff1da', 2.4), 0, WALL_H - 0.047).castShadow = false;
  },
  ceilRing(g) { model(g, 'Chandelier_02', { hang: true, h: 0.65, w: 1, d: 1 }); },
  cloudCeil(g) { model(g, 'Chandelier_02', { hang: true, h: 0.75, w: 1, d: 1 }); },
  mirrorCeil(g) { model(g, 'Chandelier_02', { hang: true, h: 0.8, w: 1.2, d: 1.2 }); },
  lattice(g, { y }) {
    box(g, 2.6, 0.03, 1.2, LIGHT('#fff3dc', 1.6), 0, y, 0, false);
    for (let x = -1.3; x <= 1.31; x += 0.325) box(g, 0.03, 0.05, 1.2, wood('#c9a27c'), x, y - 0.05, 0, false);
  },
};
const SOLID = new Set(['whiteConsole', 'whiteFridge', 'desk', 'bathScreen', 'tallWhite', 'glassTable', 'vitrine', 'ringCabinet', 'topiary', 'flowers', 'screen', 'accentWall', 'kitchen', 'sofa', 'armchair', 'classicSofa', 'coffee', 'table', 'bed', 'carvedWardrobe', 'slideWardrobe',
  'closet', 'dresser', 'counter', 'fridge', 'tallUnit', 'ottoman', 'tub', 'washer', 'vanity', 'tvUnit', 'railing', 'stairs']);

// ---------- floor assembly ----------
// a rectangle minus the openings in it
function cutOut(rect, holes) {
  return holes.reduce((parts, h) => parts.flatMap((r) => {
    const x1 = Math.max(r.x1, h.x1), x2 = Math.min(r.x2, h.x2), z1 = Math.max(r.z1, h.z1), z2 = Math.min(r.z2, h.z2);
    if (x1 >= x2 || z1 >= z2) return [r];
    return [
      { x1: r.x1, x2: x1, z1: r.z1, z2: r.z2 }, { x1: x2, x2: r.x2, z1: r.z1, z2: r.z2 },
      { x1, x2, z1: r.z1, z2: z1 }, { x1, x2, z1: z2, z2: r.z2 },
    ].filter((p) => p.x2 - p.x1 > 0.01 && p.z2 - p.z1 > 0.01);
  }), [rect]);
}

async function buildFloor(plan, floor) {
  const s = plan.s;
  const xs = floor.rooms.flatMap((r) => [r.r[0], r.r[2]]), zs = floor.rooms.flatMap((r) => [r.r[1], r.r[3]]);
  const [cx, cz] = floor.origin || [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  const X = (v) => (v - cx) / s, Z = (v) => (v - cz) / s;
  const rect = (r) => ({ x1: X(r[0]), z1: Z(r[1]), x2: X(r[2]), z2: Z(r[3]) });
  const group = new THREE.Group();
  group.userData.pending = [];
  const solids = [], lamps = [], doors = [];
  const level = plan.floors.indexOf(floor);
  const openings = plan.openings || (plan.stair ? [plan.stair, ...(plan.voids || [])] : []);
  const floorHoles = level === 1 ? openings : [];
  const ceilHoles = level === 0 ? openings : [];
  const slab = (r, y, m, up) => plane(group, r.x2 - r.x1, r.z2 - r.z1, m, (r.x1 + r.x2) / 2, y, (r.z1 + r.z2) / 2, up ? -PI / 2 : PI / 2);

  for (const room of floor.rooms) {
    const r = rect(room.r);
    const w = r.x2 - r.x1, d = r.z2 - r.z1, mx = (r.x1 + r.x2) / 2, mz = (r.z1 + r.z2) / 2;
    const floorMat = (FLOORS[room.floor] || FLOORS.oak)();
    if (room.floor === 'checker') {
      const n = Math.round(w / 0.55), k = Math.round(d / 0.55);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < k; j++) {
          const q = { x1: r.x1 + (i * w) / n, x2: r.x1 + ((i + 1) * w) / n, z1: r.z1 + (j * d) / k, z2: r.z1 + ((j + 1) * d) / k };
          slab(q, 0, stone((i + j) % 2 ? '#2b2a2c' : '#f1ece2'), true);
        }
      }
    } else for (const part of cutOut(r, floorHoles)) slab(part, 0, floorMat, true);

    if (!room.open) {
      const pierced = ceilHoles.some((h) => h.x1 < r.x2 && h.x2 > r.x1 && h.z1 < r.z2 && h.z2 > r.z1);
      for (const part of cutOut(r, ceilHoles)) slab(part, WALL_H, ceilingPaint(room.dark ? '#4a474a' : '#f2efe8'), false);
      if (w > 1.6 && d > 1.6 && !room.hide && !pierced) { // dropped ceiling with a hidden light line
        const b = 0.36, y = WALL_H - 0.12;
        const trim = ceilingPaint(room.dark ? '#565256' : '#f4f1ea');
        if (room.wave) waveCove(group, r, y, trim);
        else for (const [bw, bd, x, z] of [[w, b, mx, r.z1 + b / 2], [w, b, mx, r.z2 - b / 2], [b, d - 2 * b, r.x1 + b / 2, mz], [b, d - 2 * b, r.x2 - b / 2, mz]]) {
          box(group, bw, 0.07, bd, trim, x, y, z, false);
        }
        const led = LIGHT('#ffdfb0', 2.6);
        if (!room.wave) for (const [bw, bd, x, z] of [[w - 2 * b, 0.025, mx, r.z1 + b + 0.02], [w - 2 * b, 0.025, mx, r.z2 - b - 0.02], [0.025, d - 2 * b, r.x1 + b + 0.02, mz], [0.025, d - 2 * b, r.x2 - b - 0.02, mz]]) {
          box(group, bw, 0.02, bd, led, x, y + 0.075, z, false);
        }
      }
      if (!room.hide) lamps.push({ x: mx, y: 2.35, z: mz, power: Math.min(9, 1.6 + w * d * 0.22), reach: Math.hypot(w, d) * 0.9 + 1 });
    }
  }

  // edges of the openings in the upper floor, with railings where one could fall
  if (level === 1) {
    for (const h of openings) {
      const w = h.x2 - h.x1, d = h.z2 - h.z1, mx = (h.x1 + h.x2) / 2, mz = (h.z1 + h.z2) / 2;
      const sides = { north: [w, 0.02, mx, h.z1], south: [w, 0.02, mx, h.z2], west: [0.02, d, h.x1, mz], east: [0.02, d, h.x2, mz] };
      // the top end of the stairs stays open
      const open = h === plan.stair ? (h.axis === 'x' ? (h.top < h.bottom ? 'west' : 'east') : (h.top < h.bottom ? 'north' : 'south')) : null;
      for (const [name, [bw, bd, x, z]] of Object.entries(sides)) {
        box(group, bw, LEVEL - WALL_H + 0.01, bd, paint('#e9e4da'), x, -(LEVEL - WALL_H), z, false);
        if (name === open || plan.railings) continue;
        const long = bw > bd;
        const len = long ? bw : bd;
        for (let t = -len / 2 + 0.03; t <= len / 2; t += 0.13) cyl(group, 0.011, 0.011, 0.92, DARK(), x + (long ? t : 0), 0, z + (long ? 0 : t), 8);
        soft(group, long ? len : 0.07, 0.055, long ? 0.07 : len, wood('#7a4a30'), x, 0.92, z, 0.025);
        solids.push({ x1: x - bw / 2, x2: x + bw / 2, z1: z - bd / 2, z2: z + bd / 2 });
      }
    }
  }

  if (level === 1 && plan.railings) {
    for (const seg of plan.railings) {
      (plan.railingStyle === 'turned' ? turnedRailing : fretRailing)(group, seg);
      solids.push({ x1: Math.min(seg[0], seg[2]) - 0.04, x2: Math.max(seg[0], seg[2]) + 0.04, z1: Math.min(seg[1], seg[3]) - 0.04, z2: Math.max(seg[1], seg[3]) + 0.04 });
    }
  }

  // walls: merge shared room edges, then cut door and window openings
  const lines = new Map();
  for (const room of floor.rooms) {
    const [x1, z1, x2, z2] = room.r;
    for (const [axis, at, a, b] of [['x', z1, x1, x2], ['x', z2, x1, x2], ['z', x1, z1, z2], ['z', x2, z1, z2]]) {
      const key = `${axis}:${at}`;
      if (!lines.has(key)) lines.set(key, { axis, at, spans: [] });
      lines.get(key).spans.push({ a, b, color: room.wall, open: !!room.open });
    }
  }
  const roomAt = (px, pz) => floor.rooms.find((q) => px > q.r[0] && px < q.r[2] && pz > q.r[1] && pz < q.r[3]);
  const sideColor = (axis, at, mid, side, fallback) => {
    const e = 0.02 * s;
    return roomAt(axis === 'x' ? mid : at + side * e, axis === 'x' ? at + side * e : mid)?.wall || fallback;
  };
  const wallPiece = (axis, at, a, b, y, h, solid, fallback) => {
    const len = (b - a) / s;
    if (len < 0.02) return;
    const mid = (a + b) / 2;
    const near = paint(sideColor(axis, at, mid, 1, fallback)), far = paint(sideColor(axis, at, mid, -1, fallback));
    const m = axis === 'x' ? [near, near, near, near, near, far] : [near, far, near, near, near, near];
    const o = axis === 'x'
      ? box(group, len + T, h, T, m, X(mid), y, Z(at))
      : box(group, T - 0.002, h, len + T - 0.004, m, X(at), y, Z(mid));
    if (solid) {
      const hx = axis === 'x' ? len / 2 + T / 2 : T / 2, hz = axis === 'x' ? T / 2 : len / 2 + T / 2;
      solids.push({ x1: o.position.x - hx, z1: o.position.z - hz, x2: o.position.x + hx, z2: o.position.z + hz });
      for (const side of [-1, 1]) { // skirting board
        const off = side * (T / 2 + 0.006);
        box(group, axis === 'x' ? len : 0.012, 0.09, axis === 'x' ? 0.012 : len, LACQUER(), axis === 'x' ? X(mid) : X(at) + off, 0, axis === 'x' ? Z(at) + off : Z(mid), false);
      }
    }
  };

  // hinged door leaves; wide openings get a pair
  function hang(kind, px, pz, axis, len, style, ajar) {
    const g = new THREE.Group();
    g.position.set(px, 0, pz);
    if (axis === 'z') g.rotation.y = PI / 2;
    const leaves = len > (plan.railings ? 1.3 : 1.5) ? 2 : 1;
    const width = (len - 0.1) / leaves;
    const pivots = [];
    for (let i = 0; i < leaves; i++) {
      const dir = i ? -1 : 1; // the second leaf hinges on the other jamb
      const pivot = new THREE.Group();
      pivot.position.x = -dir * (len / 2 - 0.05);
      const leaf = new THREE.Group();
      leaf.position.x = dir * (width / 2);
      if (dir < 0) leaf.rotation.y = PI;
      if (style) styledDoor(leaf, width - 0.006, style);
      else door(leaf, width - 0.006, 0, kind === 'entry' ? wood('#6a432c') : kind === 'panel' ? LACQUER() : wood('#c9a27c'));
      pivot.add(leaf);
      g.add(pivot);
      pivots.push({ node: pivot, dir });
    }
    const half = axis === 'x' ? [len / 2, 0.07] : [0.07, len / 2];
    const entry = { group: g, pivots, open: !!ajar, swing: 1, x: px, z: pz, level,
      box: { x1: px - half[0], x2: px + half[0], z1: pz - half[1], z2: pz + half[1] },
      blocksAlways: kind === 'entry' || kind === 'panel' };
    g.traverse((o) => { o.userData.door = entry; if (o.isMesh) o.castShadow = false; });
    doors.push(entry);
    group.add(g);
  }

  // what is behind the entrance and the rooms that are not modelled
  function niche(px, pz, axis, len, out) {
    const g = new THREE.Group();
    g.position.set(px, 0, pz);
    g.rotation.y = axis === 'x' ? (out > 0 ? 0 : PI) : (out > 0 ? PI / 2 : -PI / 2);
    const depth = 1.2, w = len + 0.5, m = paint('#d9d2c3');
    plane(g, w, depth, stone('#bdb4a5'), 0, 0.002, depth / 2, -PI / 2);
    plane(g, w, depth, ceilingPaint('#e9e5dc'), 0, DOOR_H + 0.15, depth / 2, PI / 2);
    plane(g, w, DOOR_H + 0.15, m, 0, (DOOR_H + 0.15) / 2, depth, 0, PI);
    for (const sx of [-1, 1]) plane(g, depth, DOOR_H + 0.15, m, (sx * w) / 2, (DOOR_H + 0.15) / 2, depth / 2, 0, (-sx * PI) / 2);
    box(g, 0.5, 0.02, 0.1, LIGHT('#ffe6bd', 2.6), 0, DOOR_H + 0.12, depth * 0.6, false);
    group.add(g);
  }

  const glazed = floor.windows.filter((w) => !w.entry && !w.panel);
  for (const { axis, at, spans } of lines.values()) {
    const cuts = [...new Set(spans.flatMap((p) => [p.a, p.b]))].sort((p, q) => p - q);
    const onLine = (p) => Math.abs((axis === 'x' ? p.at[1] : p.at[0]) - at) < 0.05 * s;
    const toSpan = (p, kind) => {
      const c = axis === 'x' ? p.at[0] : p.at[1];
      const width = kind === 'entry' || kind === 'panel' ? Math.min(p.w, (plan.railings ? 1.6 : 1.1) * s) : p.w;
      return { a: c - width / 2, b: c + width / 2, plain: p.plain, full: p.full, sill: p.sill, style: p.style, ajar: p.ajar, kind };
    };
    const holes = [
      ...floor.doors.filter(onLine).map((p) => toSpan(p, 'door')),
      ...glazed.filter(onLine).map((p) => toSpan(p, 'window')),
      ...floor.windows.filter((p) => (p.entry || p.panel) && onLine(p)).map((p) => toSpan(p, p.entry ? 'entry' : 'panel')),
    ];
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1];
      const here = spans.filter((p) => p.a <= a && p.b >= b);
      if (!here.length) continue;
      const low = here.every((p) => p.open);
      const h = low ? 1.05 : WALL_H;
      const fallback = here[0].color;
      let from = a;
      for (const o of holes.filter((q) => q.b > a && q.a < b).sort((p, q) => p.a - q.a)) {
        const da = Math.max(a, o.a), db = Math.min(b, o.b);
        wallPiece(axis, at, from, da, 0, h, true, fallback);
        from = db;
        const len = (db - da) / s, mid = (da + db) / 2;
        const px = axis === 'x' ? X(mid) : X(at), pz = axis === 'x' ? Z(at) : Z(mid);
        const bar = (along, height, depth, m, shift, y) => {
          const off = shift / 1;
          box(group, axis === 'x' ? along : depth, height, axis === 'x' ? depth : along, m, axis === 'x' ? px + off : px, y, axis === 'x' ? pz : pz + off, false);
        };
        if (o.kind === 'window') {
          if (low) continue;
          const sillY = o.sill ?? SILL;
          wallPiece(axis, at, da, db, 0, sillY, true, fallback);
          wallPiece(axis, at, da, db, HEAD, WALL_H - HEAD, false, fallback);
          solids.push({ x1: px - (axis === 'x' ? len / 2 : T / 2), x2: px + (axis === 'x' ? len / 2 : T / 2), z1: pz - (axis === 'x' ? T / 2 : len / 2), z2: pz + (axis === 'x' ? T / 2 : len / 2) });
          const frame = mat('#3b2a20', { roughness: 0.4 });
          for (const y of [sillY, HEAD - 0.05]) bar(len, 0.05, 0.07, frame, 0, y);
          const panes = Math.max(2, Math.round(len / 0.8));
          for (let k = 0; k <= panes; k++) bar(0.05, HEAD - sillY, 0.07, frame, -len / 2 + (len * k) / panes, sillY);
          bar(len, HEAD - sillY, 0.008, GLASS(), 0, sillY);
          bar(len + 0.06, 0.03, T + 0.1, stone(), 0, sillY - 0.03);
          // soft evening sky just outside
          const out = roomAt(axis === 'x' ? mid : at + 0.02 * s, axis === 'x' ? at + 0.02 * s : mid) ? -1 : 1;
          const sky = new THREE.MeshBasicMaterial({ color: '#9db4d0' });
          plane(group, len + 0.3, HEAD - sillY + 0.3, sky, axis === 'x' ? px : px + out * 0.25, (sillY + HEAD) / 2, axis === 'x' ? pz + out * 0.25 : pz, 0, axis === 'x' ? (out < 0 ? 0 : PI) : (out < 0 ? PI / 2 : -PI / 2));
          continue;
        }
        if (o.kind === 'entry' || o.kind === 'panel') {
          if (low) continue;
          wallPiece(axis, at, da, db, DOOR_H, WALL_H - DOOR_H, false, fallback);
          const out = roomAt(axis === 'x' ? mid : at + 0.02 * s, axis === 'x' ? at + 0.02 * s : mid) ? -1 : 1;
          niche(px, pz, axis, len, out);
          const frame = o.style && o.style !== 'steel' && o.style !== 'balcony' ? LACQUER() : wood('#4a2c1e');
          for (const e of [-len / 2, len / 2]) bar(0.08, DOOR_H, T + 0.05, frame, e, 0);
          bar(len + 0.08, 0.08, T + 0.05, frame, 0, DOOR_H - 0.04);
          hang(o.kind, px, pz, axis, len, o.style, o.ajar);
          continue;
        }
        if (!low && !o.full) wallPiece(axis, at, da, db, DOOR_H, WALL_H - DOOR_H, false, fallback);
        if (!o.plain) {
          const frame = o.style === 'oak' ? wood('#d0904a') : o.style === 'bath' ? wood('#3a2218') : o.style === 'wenge' ? wood('#2c1b16') : o.style ? LACQUER() : wood('#b58b66');
          for (const e of [-len / 2, len / 2]) bar(0.08, DOOR_H, T + 0.05, frame, e, 0);
          bar(len + 0.08, 0.08, T + 0.05, frame, 0, DOOR_H - 0.04);
          hang(o.kind, px, pz, axis, len, o.style, o.ajar);
        }
      }
      wallPiece(axis, at, from, b, 0, h, true, fallback);
    }
  }

  for (const item of floor.items) {
    const g = new THREE.Group();
    g.userData.pending = group.userData.pending;
    BUILD[item.t]?.(g, item);
    g.position.set(X(item.at[0]), 0, Z(item.at[1]));
    g.rotation.y = (item.rot * PI) / 180;
    group.add(g);
    if (SOLID.has(item.t)) g.userData.solid = true;
  }
  await Promise.all(group.userData.pending);
  group.updateMatrixWorld(true);
  for (const g of group.children) {
    if (!g.userData.solid) continue;
    const b = new THREE.Box3().setFromObject(g);
    solids.push({ x1: b.min.x, z1: b.min.z, x2: b.max.x, z2: b.max.z });
  }
  return { group, solids, lamps, doors, rect, level };
}

// ---------- viewer ----------
export function createStudio() {
  const root = $('studio');
  const canvas = $('sgl');
  const phone = matchMedia('(pointer:coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // nothing moves, one render per floor is enough

  const scene = new THREE.Scene();
  const sky = document.createElement('canvas');
  sky.width = 4;
  sky.height = 256;
  const paintSky = sky.getContext('2d');
  const shade = paintSky.createLinearGradient(0, 0, 0, 256);
  for (const [at, c] of [[0, '#5d7fae'], [0.42, '#b7c8de'], [0.52, '#e8d9c6'], [0.6, '#8b8780'], [1, '#55524d']]) shade.addColorStop(at, c);
  paintSky.fillStyle = shade;
  paintSky.fillRect(0, 0, 4, 256);
  scene.background = new THREE.CanvasTexture(sky);
  scene.background.mapping = THREE.EquirectangularReflectionMapping;
  scene.background.colorSpace = THREE.SRGBColorSpace;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(68, 1, 0.05, 60);
  camera.rotation.order = 'YXZ';

  const sun = new THREE.DirectionalLight('#fff1dc', 1.5);
  sun.position.set(3.5, 11, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 30 });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 5;
  scene.add(sun, new THREE.HemisphereLight('#fff7ee', '#6d5d4d', 0.35));

  let composer = null;
  if (!phone) { // ambient occlusion: the contact shading that makes objects sit in the room
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    const ao = new GTAOPass(scene, camera, 1, 1);
    ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1, scale: 1.2, samples: 12 });
    ao.blendIntensity = 0.9;
    const hide = ao.overrideVisibility.bind(ao);
    ao.overrideVisibility = () => {
      hide();
      scene.traverse((o) => { if (o.userData.noAO) o.visible = false; });
    };
    composer.addPass(ao);
    composer.addPass(new OutputPass());
  }

  const environment = new RGBELoader().loadAsync(`${BASE}/env.hdr`).then((hdr) => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    pmrem.dispose();
  });

  let plan, floor, built = null, running = false, feet = 0, level = 0, yaw = 0, pitch = 0, opener = null, token = 0;
  const pos = new THREE.Vector3();
  const keys = new Set();
  const stick = { x: 0, y: 0 };
  const houses = new Map();

  const inBox = (b, x, z) => x > b.x1 - RADIUS && x < b.x2 + RADIUS && z > b.z1 - RADIUS && z < b.z2 + RADIUS;
  const blocked = (x, z) => built.levels[level].solids.some((b) => inBox(b, x, z))
    || built.rails.some((b) => (b.level === undefined || b.level === level) && inBox(b, x, z))
    || built.levels[level].doors.some((d) => (d.blocksAlways || !d.open) && inBox(d.box, x, z));

  // height of the floor under the visitor
  function ground(x, z) {
    const st = plan.stair;
    const pieces = plan.flights || (st ? [{ ...st, from: st.bottom, to: st.top, y1: 0, y2: LEVEL }] : []);
    let best = null;
    for (const p of pieces) {
      if (x < p.x1 || x > p.x2 || z < p.z1 || z > p.z2) continue;
      const y = p.y1 + (p.y2 - p.y1) * clamp01(((p.axis === 'x' ? x : z) - p.from) / (p.to - p.from));
      if (Math.abs(y - feet) < 0.5 && (best === null || Math.abs(y - feet) < Math.abs(best - feet))) best = y;
    }
    return best ?? level * LEVEL;
  }

  async function buildHouse(p) {
    const levels = await Promise.all(p.floors.map((f) => buildFloor(p, f)));
    const root3d = new THREE.Group();
    const lights = [], rails = [];
    levels.forEach((data, i) => {
      data.group.position.y = i * LEVEL;
      root3d.add(data.group);
      data.group.traverse((o) => { o.userData.casts = o.castShadow; });
      for (const l of data.lamps) {
        const lamp = new THREE.PointLight('#ffdcae', l.power, l.reach, 1.7);
        lamp.position.set(l.x, l.y + i * LEVEL, l.z);
        lamp.userData = { level: i, power: l.power };
        lights.push(lamp);
        root3d.add(lamp);
      }
    });
    if (p.flights) {
      root3d.add(p.stairKind === 'teras' ? staircaseTeras() : staircaseU());
      rails.push(...p.rails);
    }
    const st = p.stair;
    if (st) {
      root3d.add(staircase(st));
      // the sides of the flight, and no walking under its high end
      const thin = 0.03;
      if (st.axis === 'x') {
        for (const z of [st.z1, st.z2]) rails.push({ x1: st.x1, x2: st.x2, z1: z - thin, z2: z + thin });
        rails.push({ x1: st.top - thin, x2: st.top + thin, z1: st.z1, z2: st.z2, level: 0 });
      } else {
        for (const x of [st.x1, st.x2]) rails.push({ x1: x - thin, x2: x + thin, z1: st.z1, z2: st.z2 });
        rails.push({ x1: st.x1, x2: st.x2, z1: st.top - thin, z2: st.top + thin, level: 0 });
      }
    }
    return { group: root3d, levels, lights, rails };
  }

  function setLevel(n) {
    level = n;
    floor = plan.floors[n];
    for (const l of built.lights) l.intensity = l.userData.level === n ? l.userData.power : l.userData.power * 0.3;
    // the upper floor must not throw its shadows through the ceiling onto the lower one
    built.levels[1]?.group.traverse((o) => { if (o.isMesh) o.castShadow = n === 1 && o.userData.casts; });
    renderer.shadowMap.needsUpdate = true;
    $('sFloors').innerHTML = plan.floors.length > 1
      ? plan.floors.map((f, i) => `<button data-id="${f.id}" aria-pressed="${i === n}">${t(f.name)}</button>`).join('')
      : '';
    $('sRooms').innerHTML = floor.rooms.filter((r) => !r.hide).map((r) => `<button data-id="${r.id}">${t(r.name)}</button>`).join('');
  }

  // stand on a free spot near the room edge and look towards the room centre
  function spawn(room) {
    const here = built.levels[level];
    const r = here.rect(room.hole ? [room.hole[2], room.r[1], room.r[2], room.r[3]] : room.r);
    const cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;
    let best = null, score = -Infinity;
    for (let x = r.x1 + 0.3; x <= r.x2 - 0.25; x += 0.15) {
      for (let z = r.z1 + 0.3; z <= r.z2 - 0.25; z += 0.15) {
        if (blocked(x, z)) continue;
        const d = Math.hypot(x - cx, z - cz);
        const along = r.x2 - r.x1 > r.z2 - r.z1 ? Math.abs(x - cx) : Math.abs(z - cz);
        let clear = 0;
        const ux = (cx - x) / (d || 1), uz = (cz - z) / (d || 1);
        while (clear < 2 && ![-0.5, 0, 0.5].some((k) => blocked(x + ux * (clear + 0.3) - uz * k * clear, z + uz * (clear + 0.3) + ux * k * clear))) clear += 0.25;
        const value = Math.min(d, 2.6) + along * 0.3 + clear;
        if (value > score) { score = value; best = [x, z]; }
      }
    }
    let [x, z] = best || [cx, cz];
    let tx = cx, tz = cz;
    if (room.view) { // a hand-picked viewpoint
      const v = here.rect([room.view[0], room.view[1], room.view[2], room.view[3]]);
      [x, z, tx, tz] = [v.x1, v.z1, v.x2, v.z2];
    }
    feet = level * LEVEL;
    pos.set(x, feet + EYE, z);
    yaw = Math.atan2(x - tx, z - tz);
    pitch = room.view ? -0.22 : -0.09;
    document.querySelectorAll('#sRooms button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === room.id));
  }

  async function show(floorId, roomId) {
    const mine = ++token;
    const p = plan;
    $('sLoading').hidden = false;
    $('sLoading').textContent = t('Oda döşeniyor…');
    if (!houses.has(p)) houses.set(p, buildHouse(p));
    const [data] = await Promise.all([houses.get(p), environment]);
    if (mine !== token) return;
    if (built !== data) {
      if (built) scene.remove(built.group);
      built = data;
      scene.add(built.group);
    }
    setLevel(Math.max(0, p.floors.findIndex((f) => f.id === floorId)));
    const visible = floor.rooms.filter((r) => !r.hide);
    spawn(floor.rooms.find((r) => r.id === roomId) || visible[0]);
    resize();
    $('sLoading').hidden = true;
  }

  // ---------- doors ----------
  const nearDoor = () => {
    let best = null, bestD = 1.8;
    for (const d of built.levels[level].doors) {
      const dx = d.x - pos.x, dz = d.z - pos.z, dist = Math.hypot(dx, dz);
      const facing = (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / (dist || 1);
      if (dist < bestD && facing > 0.35) { best = d; bestD = dist; }
    }
    return best;
  };
  function toggle(d) {
    if (!d) return;
    if (!d.open) { // swing away from the visitor
      const local = d.group.worldToLocal(pos.clone());
      d.swing = local.z > 0 ? 1 : -1;
    }
    d.open = !d.open;
  }
  function animateDoors(dt) {
    const ease = 1 - Math.exp(-dt * 7);
    for (const data of built.levels) {
      for (const d of data.doors) {
        for (const { node, dir } of d.pivots) node.rotation.y += ((d.open ? 1.62 * d.swing * dir : 0) - node.rotation.y) * ease;
      }
    }
    const d = nearDoor();
    $('sDoor').hidden = !d;
    if (d) $('sDoor').textContent = t(d.open ? 'Kapıyı kapat' : 'Kapıyı aç');
  }

  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(renderer.getPixelRatio());
    composer?.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 84 : 66;
    camera.updateProjectionMatrix();
  }

  let last = 0;
  function frame(time) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (time - last) / 1000 || 0);
    last = time;
    if (!built) return;
    let f = -stick.y, side = stick.x;
    if (keys.has('w') || keys.has('arrowup')) f += 1;
    if (keys.has('s') || keys.has('arrowdown')) f -= 1;
    if (keys.has('d')) side += 1;
    if (keys.has('a')) side -= 1;
    if (keys.has('arrowleft')) yaw += 1.9 * dt;
    if (keys.has('arrowright')) yaw -= 1.9 * dt;
    const len = Math.hypot(f, side);
    if (len > 0) {
      const v = (2.2 * dt) / Math.max(1, len);
      const dx = (-Math.sin(yaw) * f + Math.cos(yaw) * side) * v;
      const dz = (-Math.cos(yaw) * f - Math.sin(yaw) * side) * v;
      const stuck = blocked(pos.x, pos.z); // never trap the visitor
      if (stuck || !blocked(pos.x + dx, pos.z)) pos.x += dx;
      if (stuck || !blocked(pos.x, pos.z + dz)) pos.z += dz;
      feet = ground(pos.x, pos.z);
      const n = plan.floors.length > 1 && feet > LEVEL / 2 ? 1 : 0;
      if (n !== level) setLevel(n);
    }
    pos.y += (feet + EYE - pos.y) * (1 - Math.exp(-dt * 14));
    animateDoors(dt);
    camera.position.copy(pos);
    camera.rotation.set(pitch, yaw, 0);
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    $('sHelp').style.opacity = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    yaw += (e.clientX - drag.x) * 0.005;
    pitch = Math.max(-1.1, Math.min(1.1, pitch + (e.clientY - drag.y) * 0.004));
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  const ray = new THREE.Raycaster();
  canvas.addEventListener('pointerup', (e) => {
    if (drag && built && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8) {
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObject(built.group, true).find((h) => h.object.isMesh && !h.object.material.transparent);
      if (hit && hit.distance < 4) toggle(hit.object.userData.door);
    }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => (drag = null));
  $('sDoor').addEventListener('click', () => toggle(nearDoor()));

  const pad = $('sStick'), knob = pad.firstElementChild;
  let held = null;
  const moveStick = (e) => {
    const r = pad.getBoundingClientRect();
    const x = (e.clientX - r.left - r.width / 2) / 45, y = (e.clientY - r.top - r.height / 2) / 45;
    const l = Math.max(1, Math.hypot(x, y));
    stick.x = x / l;
    stick.y = y / l;
    knob.style.transform = `translate(${stick.x * 33}px, ${stick.y * 33}px)`;
  };
  const dropStick = () => { held = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  pad.addEventListener('pointerdown', (e) => { held = e.pointerId; pad.setPointerCapture(held); moveStick(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === held) moveStick(e); });
  pad.addEventListener('pointerup', dropStick);
  pad.addEventListener('pointercancel', dropStick);

  addEventListener('keydown', (e) => {
    if (!running) return;
    if (e.key === 'Escape') return close();
    const k = e.key.toLowerCase();
    if (k === 'e' && built && !e.repeat) toggle(nearDoor());
    if (k.startsWith('arrow') || 'wasd'.includes(k)) { keys.add(k); e.preventDefault(); $('sHelp').style.opacity = 0; }
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  addEventListener('resize', () => running && resize());

  const report = (err) => {
    console.error(err);
    $('sLoading').hidden = false;
    $('sLoading').textContent = t('Oda yüklenemedi, tekrar deneyin.');
  };
  $('sFloors').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !built) return;
    setLevel(plan.floors.findIndex((f) => f.id === b.dataset.id));
    spawn(floor.rooms.find((r) => !r.hide));
  });
  $('sRooms').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) spawn(floor.rooms.find((r) => r.id === b.dataset.id));
  });
  $('sClose').addEventListener('click', () => close());

  function close() {
    if (!running) return;
    running = false;
    keys.clear();
    dropStick();
    root.hidden = true;
    document.body.style.overflow = '';
    opener?.focus({ preventScroll: true });
  }

  return {
    close,
    open(house, chapterTitle) {
      opener = document.activeElement;
      const nextPlan = PLANS[house.id];
      if (nextPlan !== plan) {
        if (built) scene.remove(built.group);
        built = null;
        plan = nextPlan;
      }
      root.hidden = false;
      document.body.style.overflow = 'hidden';
      $('sName').textContent = t(house.name);
      $('sHelp').style.opacity = 1;
      $('sHelp').textContent = phone
        ? t('Daireyle yürüyün · kapıya dokunarak açın')
        : t('W A S D ile yürüyün · kapıya tıklayın veya E');
      const [f, r] = plan.chapters[chapterTitle] || [plan.floors[0].id];
      resize();
      show(f, r).catch(report);
      canvas.focus();
      running = true;
      requestAnimationFrame(frame);
    },
  };
}
