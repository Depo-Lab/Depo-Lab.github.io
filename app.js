import { HOUSES } from './data.js';

const $ = (id) => document.getElementById(id);
const film = $('film');
const ctx = film.getContext('2d');
const tiny = document.createElement('canvas'); // cheap blurred backdrop
tiny.width = tiny.height = 24;
const tinyCtx = tiny.getContext('2d');

const PX_PER_FRAME = 14;
let house = null;
let frames = [];
let segments = [];
let current = -1;
let queued = false;
let viewer = null;
let studio = null;

$('cards').innerHTML = HOUSES.map((h) => `
  <a class="card" href="#/${h.id}">
    <img src="media/${h.id}/cover.webp" alt="${h.name} içinden görünüm">
    <div><h3>${h.name}</h3><p>${h.place}</p><span class="gold small">Turu başlat</span></div>
  </a>`).join('');
$('tabs').innerHTML = HOUSES.map((h) => `<a href="#/${h.id}" data-id="${h.id}">${h.name}</a>`).join('');

// ---------- frame loading: coarse pass first, then fill in ----------
function loadFrames(h) {
  const list = new Array(h.frames);
  const order = [];
  const seen = new Set();
  for (const step of [12, 4, 2, 1]) {
    for (let i = 0; i < h.frames; i += step) {
      if (!seen.has(i)) { seen.add(i); order.push(i); }
    }
  }
  let next = 0;
  const pump = () => {
    if (house !== h || next >= order.length) return;
    const i = order[next++];
    const img = new Image();
    img.onload = () => { list[i] = img; schedule(); pump(); };
    img.onerror = pump;
    img.src = `media/${h.id}/${String(i).padStart(4, '0')}.webp`;
  };
  for (let k = 0; k < 8; k++) pump();
  return list;
}

function nearest(i) {
  for (let d = 0; d < frames.length; d++) {
    if (frames[i - d]) return frames[i - d];
    if (frames[i + d]) return frames[i + d];
  }
  return null;
}

// ---------- layout: each chapter is a film part followed by a hold ----------
function layout() {
  if (!house) return;
  const vh = innerHeight;
  let y = 0;
  segments = house.chapters.map((c) => {
    const play = (c.end - c.start + 1) * PX_PER_FRAME;
    const hold = vh * (c.photo ? 1 : 0.35);
    const s = { c, from: y, play, hold, to: y + play + hold };
    y = s.to;
    return s;
  });
  $('tour').style.height = `${y + vh}px`;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  film.width = Math.round(film.clientWidth * dpr);
  film.height = Math.round(film.clientHeight * dpr);
  current = -1;
  schedule();
}

function place(img, alpha = 1, zoom = 1) {
  const W = film.width, H = film.height;
  const ratio = (img.width / img.height) / (W / H);
  const fill = ratio > 0.72 && ratio < 1.4;
  const s = (fill ? Math.max : Math.min)(W / img.width, H / img.height) * zoom;
  const w = img.width * s, h = img.height * s;
  // on wide screens keep tall pictures a little right of centre so the caption has room
  const x = (W - w) * (!fill && W > H && w < W ? 0.62 : 0.5);
  ctx.globalAlpha = alpha;
  if (!fill) {
    tinyCtx.drawImage(img, 0, 0, 24, 24);
    ctx.drawImage(tiny, 0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.drawImage(img, x, (H - h) / 2, w, h);
  ctx.globalAlpha = 1;
}

function draw() {
  queued = false;
  if (!house || $('tour').hidden) return;
  const y = Math.max(0, -$('tour').getBoundingClientRect().top);
  let idx = segments.findIndex((s) => y < s.to);
  if (idx < 0) idx = segments.length - 1;
  const s = segments[idx];
  const local = y - s.from;
  const frame = s.c.start + Math.min(s.c.end - s.c.start, Math.floor(Math.max(0, local) / PX_PER_FRAME));
  const img = nearest(frame);
  ctx.fillStyle = '#0f0d0a';
  ctx.fillRect(0, 0, film.width, film.height);
  if (img) place(img);
  if (s.c.photo) {
    const t = (local - s.play) / s.hold;
    if (t > 0) {
      const last = idx === segments.length - 1;
      const alpha = Math.min(1, t / 0.2, last ? 1 : (1 - t) / 0.15);
      if (s.photo?.complete && s.photo.naturalWidth) place(s.photo, Math.max(0, alpha), 1 + 0.05 * Math.min(1, t));
    }
  }
  for (const k of [idx, idx + 1]) {
    const g = segments[k];
    if (g?.c.photo && !g.photo) {
      g.photo = new Image();
      g.photo.onload = schedule;
      g.photo.src = `media/${house.id}/${g.c.photo}`;
    }
  }
  $('progress').style.width = `${Math.min(100, (y / segments.at(-1).to) * 100)}%`;
  $('hint').hidden = y > 40;
  if (idx !== current) setChapter(idx);
}
function schedule() {
  if (!queued) { queued = true; requestAnimationFrame(draw); }
}

function setChapter(i) {
  current = i;
  const cap = $('caption');
  cap.classList.add('out');
  clearTimeout(setChapter.timer);
  setChapter.timer = setTimeout(() => {
    const c = house.chapters[i];
    $('count').textContent = `${String(i + 1).padStart(2, '0')} / ${String(house.chapters.length).padStart(2, '0')}`;
    $('title').textContent = c.title;
    $('text').textContent = c.text;
    cap.classList.remove('out');
  }, 180);
  document.querySelectorAll('#dots button').forEach((b, k) => b.toggleAttribute('aria-current', k === i));
}

function open(id) {
  const h = HOUSES.find((x) => x.id === id) || null;
  viewer?.close();
  studio?.close();
  house = h;
  $('home').hidden = !!h;
  $('tour').hidden = !h;
  $('walkTop').hidden = !h;
  $('designTop').hidden = !h;
  document.querySelectorAll('#tabs a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.id === h?.id));
  document.title = h ? `${h.name} · Sanal Tur` : 'Üç Ev · Sanal Tur';
  scrollTo(0, 0);
  if (!h) return;
  $('dots').innerHTML = h.chapters.map((c, i) => `<li><button data-i="${i}" aria-label="${c.title}"><span>${c.title}</span></button></li>`).join('');
  frames = loadFrames(h);
  layout();
}

$('dots').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const s = segments[+b.dataset.i];
  // land on the sharp still when the room has one
  scrollTo({ top: $('tour').offsetTop + s.from + (s.c.photo ? s.play + s.hold * 0.45 : 1), behavior: 'auto' });
});

async function walk(chapterTitle) {
  try {
    viewer ||= (await import('./photo3d.js')).createViewer();
    viewer.open(house, chapterTitle);
  } catch (err) {
    console.error(err);
    alert('3D gezinti bu cihazda açılamadı.');
  }
}
async function design(chapterTitle) {
  try {
    studio ||= (await import('./interior3d.js')).createStudio();
    studio.open(house, chapterTitle);
  } catch (err) {
    console.error(err);
    alert('3D gezinti bu cihazda açılamadı.');
  }
}
$('design').addEventListener('click', () => design(house.chapters[current]?.title));
$('designTop').addEventListener('click', () => design(house.chapters[current]?.title));
$('walk').addEventListener('click', () => walk(house.chapters[current]?.title));
$('walkTop').addEventListener('click', () => walk(house.chapters[current]?.title));

addEventListener('scroll', schedule, { passive: true });
let lastWidth = innerWidth;
addEventListener('resize', () => {
  // mobile browsers resize while scrolling (address bar); only re-layout on real changes
  if (innerWidth !== lastWidth || !matchMedia('(pointer:coarse)').matches) { lastWidth = innerWidth; layout(); }
});
addEventListener('hashchange', () => open(location.hash.slice(2)));
open(location.hash.slice(2));
