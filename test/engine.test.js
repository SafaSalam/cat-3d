import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, perspective, rotate } from '../src/engine.js';
import { buildCat, findNormals, prepareSkin, PHOTO } from '../src/mesh.js';
import { depth, mask } from '../src/sculpt.js';

// A see-through-free skin in one colour.
const plain = (r, g, b) => ({ data: Uint8ClampedArray.from({ length: 8 * 8 * 4 }, (_, i) => [r, g, b, 255][i % 4]), width: 8, height: 8, scale: 1 });

// A flat square facing you, z towards you.
function square(half, z, skin) {
  const positions = Float32Array.from([-half, -half, z, half, -half, z, -half, half, z, half, half, z]);
  const triangles = Int32Array.from([0, 1, 2, 1, 3, 2]);
  return { positions, triangles, normals: findNormals(positions, triangles), uvs: new Float32Array(8).fill(3), alpha: new Float32Array(4).fill(1), skin };
}

function join(a, b) {
  const all = (key) => Float32Array.from([...a[key], ...b[key]]);
  const count = a.alpha.length;
  return { positions: all('positions'), normals: all('normals'), uvs: all('uvs'), alpha: all('alpha'), triangles: Int32Array.from([...a.triangles, ...Array.from(b.triangles, (i) => i + count)]), skin: a.skin };
}

// Checks give each pixel a different photo colour, so we know which spot was drawn.
const photo = (() => {
  const width = PHOTO.width * 2;
  const height = PHOTO.height * 2;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([60 + x / 8, 60 + y / 6, 120, 255], (y * width + x) * 4);
  return { data, width, height };
})();
const skin = prepareSkin(photo);
const cat = buildCat(skin, 6);

test('turning keeps every point the same distance from the middle', () => {
  const [x, y, z] = rotate(3, -4, 12, 0.7, -0.3);
  assert.ok(Math.abs(Math.hypot(x, y, z) - 13) < 1e-9);
  const quarter = rotate(1, 0, 0, Math.PI / 2, 0);
  assert.ok(Math.abs(quarter[0]) < 1e-9 && Math.abs(quarter[2] + 1) < 1e-9);
});

test('closer things look bigger', () => {
  assert.equal(perspective(0), 1);
  assert.equal(perspective(550), 2);
  assert.ok(perspective(-100) < 1);
});

test('the nearest thing wins, whichever is drawn first', () => {
  const red = square(20, 50, plain(200, 0, 0));
  const far = square(20, -50, plain(200, 0, 0));
  const engine = createEngine(60, 60);
  for (const mesh of [join(red, far), join(far, red)]) {
    engine.render(mesh);
    const middle = 30 * 60 + 30;
    assert.ok(Math.abs(engine.nearest[middle] - 1 / 1050) < 1e-7);
  }
});

test('triangles facing away are not drawn', () => {
  const engine = createEngine(60, 60);
  engine.render(square(20, 0, plain(200, 0, 0)), { yaw: Math.PI });
  assert.ok(engine.nearest.every((v) => v === 0));
});

test('the flat, unturned cat shows the photo in the right place', () => {
  const engine = createEngine(PHOTO.width, PHOTO.height);
  engine.render(cat, { relief: 0, x: 225, y: 150 });
  for (const [x, y] of [[171, 117], [260, 235], [100, 140], [250, 100]]) {
    const o = (y * PHOTO.width + x) * 4;
    // The flat photo sits level with the middle, so nothing should shift by more than a few pixels.
    const red = Math.min(255, ((60 + (x * 2) / 8) / 255) ** 1.12 * 262);
    const green = Math.min(255, ((60 + (y * 2) / 6) / 255) ** 1.12 * 262);
    assert.ok(Math.abs(engine.pixels[o] - red) < 4, `red at ${x},${y}`);
    assert.ok(Math.abs(engine.pixels[o + 1] - green) < 4, `green at ${x},${y}`);
  }
});

test('the nose sticks out and the background is cut away', () => {
  assert.ok(depth(263, 233) > depth(171, 80) && depth(263, 233) > depth(100, 140));
  assert.ok(depth(171, 88) > depth(60, 60));
  assert.equal(mask(430, 200), 0);
  assert.equal(mask(10, 280), 0);
  assert.equal(mask(220, 150), 1);
});

test('there are no holes in his face at any angle he can reach', () => {
  const engine = createEngine(400, 340);
  for (const yaw of [-0.42, -0.2, 0, 0.32]) {
    for (const pitch of [-0.26, 0, 0.26]) {
      engine.render(cat, { yaw, pitch });
      for (let y = 0; y < 340; y++) {
        const filled = [];
        for (let x = 0; x < 400; x++) if (engine.nearest[y * 400 + x] > 0) filled.push(x);
        // Rows through the eyes and nose should be one unbroken line of cat.
        if (y > 130 && y < 230 && filled.length) assert.equal(filled.at(-1) - filled[0] + 1, filled.length, `gap in row ${y} at ${yaw}, ${pitch}`);
      }
    }
  }
});

test('turning shows the cheek the photo never had', () => {
  const engine = createEngine(400, 340);
  const cheekPixels = (yaw) => {
    const without = { ...cat, triangles: cat.triangles.filter((_, i) => cat.triangles[i - (i % 3)] >= cat.behind) };
    engine.render(cat, { yaw });
    const all = engine.nearest.reduce((n, v) => n + (v > 0), 0);
    engine.render(without, { yaw });
    return all - engine.nearest.reduce((n, v) => n + (v > 0), 0);
  };
  assert.ok(cheekPixels(-0.42) > 2000);
  assert.ok(cheekPixels(0) < 600);
});

test('he keeps his whole face, however big the triangles are', () => {
  const engine = createEngine(PHOTO.width, PHOTO.height);
  const lowest = [40, 30, 21, 3].map((size) => {
    engine.render(buildCat(skin, size), { relief: 0, x: 225, y: 150 });
    return Math.floor(engine.nearest.findLastIndex((v) => v > 0) / PHOTO.width);
  });
  for (const row of lowest) assert.ok(Math.abs(row - lowest[3]) <= 3, `chins end at rows ${lowest}`);
});
