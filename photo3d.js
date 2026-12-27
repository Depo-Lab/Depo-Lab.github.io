// 3D rooms built from the real photographs: every pixel is pushed to its estimated depth.
import * as THREE from './vendor/three.module.min.js';
import { VIEWS } from './views.js';
import { t } from './i18n.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

// depth is stored as 16 bit in the red (high) and green (low) channels
async function loadDepth(src) {
  const blob = await (await fetch(src)).blob();
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  const px = g.getImageData(0, 0, c.width, c.height).data;
  const z = new Float32Array(c.width * c.height);
  for (let i = 0; i < z.length; i++) z[i] = ((px[i * 4] * 256 + px[i * 4 + 1]) / 65535) * 20;
  return { z, w: c.width, h: c.height };
}

function makeLayer(view, depth, image, tear) {
  const { z, w, h } = depth;
  const f = (view.f * w) / view.w;
  const pos = new Float32Array(w * h * 3);
  const uv = new Float32Array(w * h * 2);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i, d = z[k];
      pos.set([((i - (w - 1) / 2) * d) / f, (-(j - (h - 1) / 2) * d) / f, -d], k * 3);
      uv.set([i / (w - 1), 1 - j / (h - 1)], k * 2);
    }
  }
  const index = [];
  for (let j = 0; j < h - 1; j++) {
    for (let i = 0; i < w - 1; i++) {
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
      // the front layer is cut at depth edges so objects do not smear into the wall behind them
      const lo = Math.min(z[a], z[b], z[c], z[d]), hi = Math.max(z[a], z[b], z[c], z[d]);
      if (tear && hi / lo > 1.22) continue;
      index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return mesh;
}

export function createViewer() {
  const root = $('viewer');
  const canvas = $('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);

  let house = null, views = [], index = 0, running = false, opener = null, token = 0;
  let meshes = [], view = null, pivot = 3;
  // where the visitor is: sideways, up, forward (metres) - eased towards the target
  const target = { x: 0, y: 0, z: 0 };
  const now = { x: 0, y: 0, z: 0 };
  const keys = new Set();
  const stick = { x: 0, y: 0 };
  let touched = false;

  const limit = () => {
    const room = pivot * 0.16;
    target.z = clamp(target.z, -0.05, pivot * 0.24);
    const side = 0.08 * pivot + target.z * 0.2;
    target.x = clamp(target.x, -Math.min(side, room), Math.min(side, room));
    target.y = clamp(target.y, -0.07 * pivot, 0.07 * pivot);
  };

  function frameCanvas() {
    if (!view) return;
    const W = root.clientWidth, H = root.clientHeight;
    const photo = view.w / view.h;
    // portrait screens are filled; wide screens show the whole height over a blurred backdrop
    const width = W / H < photo ? W : Math.min(W, H * Math.min(1.05, photo * 1.3));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${H}px`;
    renderer.setSize(width, H, false);
    camera.aspect = width / H;
    // the slight zoom keeps the picture borders out of sight while moving
    const tanV = view.h / 2 / view.f;
    const tanH = view.w / 2 / view.f;
    const tan = Math.min(tanV, tanH / camera.aspect) * 0.88;
    camera.fov = (2 * Math.atan(tan) * 180) / Math.PI;
    camera.updateProjectionMatrix();
  }

  async function show(i) {
    const mine = ++token;
    index = (i + views.length) % views.length;
    const v = views[index];
    const base = `media/${house.id}/3d/${index}`;
    canvas.classList.add('fading');
    document.querySelectorAll('#rooms button').forEach((b, k) => {
      b.setAttribute('aria-pressed', k === index);
      if (k === index) b.scrollIntoView({ inline: 'center', block: 'nearest' });
    });
    $('loading').hidden = false;
    const [img, bg, z, bz] = await Promise.all([
      loadImage(`${base}.webp`), loadImage(`${base}_bg.webp`), loadDepth(`${base}_z.png`), loadDepth(`${base}_bz.png`),
    ]);
    if (mine !== token) return;
    for (const m of meshes) {
      scene.remove(m);
      m.geometry.dispose();
      m.material.map.dispose();
      m.material.dispose();
    }
    view = v;
    const back = makeLayer(v, bz, bg, false);
    back.scale.setScalar(1.004); // sits just behind the front layer
    meshes = [back, makeLayer(v, z, img, true)];
    scene.add(...meshes);
    pivot = Float32Array.from(z.z).sort()[z.z.length >> 1];
    Object.assign(target, { x: 0, y: 0, z: 0 });
    Object.assign(now, { x: 0, y: 0, z: -0.25 }); // small step in on arrival
    $('backdrop').style.backgroundImage = `url("${base}_bg.webp")`;
    $('loading').hidden = true;
    frameCanvas();
    canvas.classList.remove('fading');
  }

  let last = 0;
  function frame(time) {
    if (!running) return;
    const dt = Math.min(0.05, (time - last) / 1000 || 0);
    last = time;
    const step = dt * 1.1;
    let fwd = -stick.y, side = stick.x;
    if (keys.has('w') || keys.has('arrowup')) fwd += 1;
    if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
    if (keys.has('d') || keys.has('arrowright')) side += 1;
    if (keys.has('a') || keys.has('arrowleft')) side -= 1;
    if (fwd || side) { target.z += fwd * step; target.x += side * step * 0.7; touched = true; }
    limit();
    const ease = 1 - Math.exp(-dt * 8);
    for (const k of ['x', 'y', 'z']) now[k] += (target[k] - now[k]) * ease;
    // until the visitor takes over, sway gently so the depth is visible
    const sway = touched || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
    camera.position.set(now.x + sway * Math.sin(time / 1700) * 0.09, now.y + sway * Math.sin(time / 2300) * 0.04, -now.z);
    camera.lookAt(now.x * 0.35, now.y * 0.35, -pivot);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    touched = true;
    $('help').style.opacity = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    target.x -= (e.clientX - drag.x) * 0.0028;
    target.y += (e.clientY - drag.y) * 0.002;
    drag.x = e.clientX;
    drag.y = e.clientY;
    limit();
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => (drag = null));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    target.z -= e.deltaY * 0.0016;
    touched = true;
    limit();
  }, { passive: false });

  const pad = $('stick'), knob = pad.firstElementChild;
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
    if (k.startsWith('arrow') || 'wasd'.includes(k)) { keys.add(k); e.preventDefault(); $('help').style.opacity = 0; }
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  addEventListener('resize', () => running && frameCanvas());

  const report = (err) => {
    console.error(err);
    $('loading').textContent = t('Oda yüklenemedi, tekrar deneyin.');
  };
  $('rooms').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) show(+b.dataset.i).catch(report);
  });
  $('prev').addEventListener('click', () => show(index - 1).catch(report));
  $('next').addEventListener('click', () => show(index + 1).catch(report));
  $('close').addEventListener('click', () => close());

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
    open(h, chapterTitle) {
      opener = document.activeElement;
      house = h;
      views = VIEWS[h.id];
      root.hidden = false;
      document.body.style.overflow = 'hidden';
      $('vName').textContent = t(h.name);
      $('loading').textContent = t('Oda hazırlanıyor…');
      $('help').style.opacity = 1;
      $('help').textContent = matchMedia('(pointer:coarse)').matches
        ? t('Sürükleyerek bakın · daireyle ilerleyin')
        : t('Sürükleyerek bakın · fare tekeri veya W A S D ile ilerleyin');
      $('rooms').innerHTML = views.map((v, i) => `<button data-i="${i}">${t(v.name)}</button>`).join('');
      touched = false;
      running = true;
      show(Math.max(0, views.findIndex((v) => v.chapters.includes(chapterTitle)))).catch(report);
      canvas.focus();
      requestAnimationFrame(frame);
    },
  };
}
