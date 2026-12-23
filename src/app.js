import { buildCat, prepareSkin } from './mesh.js';
import { createEngine } from './engine.js';

const $ = (id) => document.getElementById(id);
const canvas = $('stage');
const context = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// The four stages of making him.
const STEPS = {
  photo: { relief: 0, stone: 0, lines: 0, about: 'The photo I started with. It turns like a card, because it has no shape.' },
  triangles: { relief: 1, stone: 0, lines: 1, about: 'The photo cut into triangles. More triangles make a smoother cat.' },
  shape: { relief: 1, stone: 1, lines: 0, about: 'The triangles pushed into a face: nose out, eyes in.' },
  cat: { relief: 1, stone: 0, lines: 0, about: 'The photo wrapped back on. He looks real, but he is still just one photo.' },
};

let skin;
let full; // the detailed cat
let rough; // the cat with fewer triangles, for the triangles step
let step = 'cat';
let engine;
let image;
let view;
let quality = 1;
let dirty = true;
let slow = [];

const target = { x: 0, y: 0 }; // where he should look, from -1 to 1
const eyes = { x: 0, y: 0 };
const head = { x: 0, y: 0 };
const look = { relief: 1, stone: 0, lines: 0 };
let lastMoved = -Infinity;

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  const sharpness = Math.min(devicePixelRatio || 1, 1000 / Math.max(w, h), 2) * quality;
  const width = Math.max(1, Math.round(w * sharpness));
  const height = Math.max(1, Math.round(h * sharpness));
  if (!engine || engine.width !== width || engine.height !== height) {
    engine = createEngine(width, height);
    canvas.width = width;
    canvas.height = height;
    image = new ImageData(engine.pixels, width, height);
  }
  // Keep him clear of the title and the buttons.
  const top = document.querySelector('header').offsetHeight;
  const bottom = w < 900 ? document.querySelector('.controls').offsetHeight : 0;
  const room = Math.max(120, h - top * 0.8 - bottom);
  const scale = Math.min((w * 0.94) / 370, room / 300);
  // On a wide screen, move him over so he isn't behind the words.
  const half = 190 * scale;
  const cssX = w < 900 ? w / 2 : Math.max(w / 2, Math.min(w - half, 480 + half));
  view = { cssX, cssY: top * 0.8 + room / 2, sharpness, scale };
  dirty = true;
}

// Move part of the way to the target each frame, by the same amount however fast the screen is.
const ease = (from, to, speed, time) => (Math.abs(to - from) < 0.0005 ? to : from + (to - from) * (1 - Math.exp(-speed * time)));

let previous = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const time = Math.min(0.1, (now - previous) / 1000);
  previous = now;

  // Left alone, he looks around by himself.
  if (now - lastMoved > 4000 && !calm.matches) {
    const t = now / 1000;
    target.x = Math.sin(t * 0.7) * 0.75;
    target.y = Math.sin(t * 0.43 + 1) * 0.4;
  }

  const before = [eyes.x, eyes.y, head.x, head.y, look.relief, look.stone, look.lines].join();
  for (const axis of ['x', 'y']) {
    eyes[axis] = ease(eyes[axis], target[axis], 14, time); // the eyes get there first
    head[axis] = ease(head[axis], target[axis], 5, time);
  }
  for (const key of ['relief', 'stone', 'lines']) look[key] = calm.matches ? STEPS[step][key] : ease(look[key], STEPS[step][key], 6, time);
  if (!dirty && before === [eyes.x, eyes.y, head.x, head.y, look.relief, look.stone, look.lines].join()) return;
  dirty = false;
  draw();
}

function draw() {
  const started = performance.now();
  // In the photo he already looks to one side, so facing you means turning him back a little.
  const yaw = -0.22 + head.x * (head.x < 0 ? 0.2 : 0.54);
  engine.render(step === 'triangles' ? rough : full, {
    yaw,
    pitch: head.y * 0.26,
    lookX: Math.max(-1, Math.min(1, eyes.x * 0.9 + (eyes.x - head.x) * 0.5)),
    lookY: Math.max(-1, Math.min(1, eyes.y * 0.7 + (eyes.y - head.y) * 0.5)),
    ...look,
    scale: view.scale * view.sharpness,
    x: view.cssX * view.sharpness,
    y: view.cssY * view.sharpness,
  });
  context.putImageData(image, 0, 0);
  keepUp(performance.now() - started);
}

// If this device is slow, draw fewer pixels so he still moves smoothly.
function keepUp(spent) {
  slow.push(spent);
  if (slow.length < 12) return;
  const typical = slow.sort((a, b) => a - b)[6];
  slow = [];
  if (typical > 22 && quality > 0.4) {
    quality = Math.max(0.4, quality * Math.max(0.6, Math.sqrt(16 / typical)));
    resize();
  }
}

function lookAt(x, y) {
  target.x = Math.max(-1, Math.min(1, (x - view.cssX) / Math.min(420, view.cssX, canvas.clientWidth - view.cssX)));
  target.y = Math.max(-1, Math.min(1, (y - view.cssY) / Math.min(320, view.cssY)));
  lastMoved = performance.now();
}

function setDetail() {
  const size = 40 * (3.4 / 40) ** ($('detail').value / 100);
  rough = buildCat(skin, size);
  const words = `${(rough.triangles.length / 3).toLocaleString('en')} triangles`;
  $('amount').textContent = words;
  $('detail').setAttribute('aria-valuetext', words);
  dirty = true;
}

function setStep(name) {
  step = name;
  $('about').textContent = STEPS[name].about;
  $('detail-row').hidden = name !== 'triangles';
  resize();
}

async function start() {
  const photo = new Image();
  photo.src = 'images/cat.jpg';
  await photo.decode();
  const copy = document.createElement('canvas');
  copy.width = photo.naturalWidth;
  copy.height = photo.naturalHeight;
  const pen = copy.getContext('2d', { willReadFrequently: true });
  pen.drawImage(photo, 0, 0);
  skin = prepareSkin(pen.getImageData(0, 0, copy.width, copy.height));
  full = buildCat(skin);
  $('detail').setAttribute('aria-label', 'Number of triangles');
  setDetail();
  setStep(document.querySelector('[name="step"]:checked').value);

  addEventListener('resize', resize);
  addEventListener('pointermove', (event) => lookAt(event.clientX, event.clientY));
  addEventListener('pointerdown', (event) => lookAt(event.clientX, event.clientY));
  $('detail').addEventListener('input', setDetail);
  document.querySelector('.steps').addEventListener('change', (event) => setStep(event.target.value));
  canvas.addEventListener('keydown', (event) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!move) return;
    event.preventDefault();
    target.x = Math.max(-1, Math.min(1, target.x + move[0] * 0.25));
    target.y = Math.max(-1, Math.min(1, target.y + move[1] * 0.25));
    lastMoved = performance.now();
  });
  requestAnimationFrame(frame);
}

start().catch((error) => {
  console.error(error);
  document.body.classList.add('failed');
  $('about').textContent = '';
  const message = document.createElement('p');
  message.textContent = "The cat didn't load. Check your connection and refresh the page.";
  document.querySelector('.controls').prepend(message);
});
