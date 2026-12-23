// The camera never saw the far side of his face, so there is nothing to show when he turns.
// This builds the missing cheek: it carries the head on backwards from the edge of the photo,
// and covers it with fur borrowed from his other cheek.

import { depth, smooth, topFade } from './sculpt.js';

const EDGE = [[382, 30], [368, 56], [357, 84], [362, 118], [361, 150], [350, 186], [330, 218], [316, 248], [296, 276], [262, 296]];
const STEPS = 96;
const OVERLAP = 14; // how far the cheek tucks under the photo
const DEPTH = 105; // how far back it goes
const WIDTH = 96; // size of its texture, in photo units
export const HEIGHT = 96;

// Which column of the near cheek to copy fur from, for each height: [y, column].
const NEAR_FRONT = [[30, 150], [60, 126], [118, 114], [150, 112], [186, 128], [218, 150], [248, 168], [296, 195]];
const NEAR_BACK = [[30, 95], [75, 62], [100, 50], [150, 50], [218, 84], [248, 118], [296, 165]];

function lookUp(table, v) {
  let i = 0;
  while (i < table.length - 2 && v > table[i + 1][0]) i++;
  const [a, b] = [table[i], table[i + 1]];
  const t = Math.max(0, Math.min(1, (v - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * t;
}

// Smooth the edge, and at each point note which way leads into the face.
const path = (() => {
  const lengths = [0];
  for (let i = 1; i < EDGE.length; i++) lengths.push(lengths[i - 1] + Math.hypot(EDGE[i][0] - EDGE[i - 1][0], EDGE[i][1] - EDGE[i - 1][1]));
  const total = lengths[lengths.length - 1];
  const xs = lengths.map((l, i) => [l, EDGE[i][0]]);
  const ys = lengths.map((l, i) => [l, EDGE[i][1]]);
  let points = Array.from({ length: STEPS + 1 }, (_, i) => [lookUp(xs, (total * i) / STEPS), lookUp(ys, (total * i) / STEPS)]);
  for (let pass = 0; pass < 30; pass++) {
    points = points.map((p, i) => (i && i < STEPS ? [0, 1].map((k) => (points[i - 1][k] + 2 * p[k] + points[i + 1][k]) / 4) : p));
  }
  return points.map(([x, y], i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(STEPS, i + 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [x, y, (a[1] - b[1]) / length, (b[0] - a[0]) / length];
  });
})();

function edgeAt(t) {
  const i = Math.min(STEPS - 1, Math.floor(t * STEPS));
  return path[i].map((v, k) => v + (path[i + 1][k] - v) * (t * STEPS - i));
}

// Adds the cheek's fur as extra rows under the photo.
export function addFur({ data, width, height }, scale) {
  const rows = HEIGHT * scale;
  const out = new Uint8ClampedArray(width * (height + rows) * 4);
  out.set(data);
  const read = (x, y, c) => {
    const px = Math.max(0, Math.min(width - 2, x * scale));
    const py = Math.max(0, Math.min(height - 2, y * scale));
    const u = px | 0;
    const v = py | 0;
    const k = (v * width + u) * 4 + c;
    const top = data[k] + (data[k + 4] - data[k]) * (px - u);
    const below = data[k + width * 4] + (data[k + width * 4 + 4] - data[k + width * 4]) * (px - u);
    return top + (below - top) * (py - v);
  };
  const here = (e, s) => [e[0] + e[2] * (OVERLAP - s), e[1] + e[3] * (OVERLAP - s)];
  const there = (e, s) => {
    const front = lookUp(NEAR_FRONT, e[1]);
    return [front + (lookUp(NEAR_BACK, e[1]) - front) * Math.max(-0.12, (s - OVERLAP) / (WIDTH - OVERLAP)), e[1] - 16];
  };
  for (let j = 0; j < rows; j++) {
    const e = edgeAt(j / rows);
    // Match the borrowed fur to the colour of the fur it joins.
    const match = [0, 1, 2].map((c) => {
      let a = 0;
      let b = 0;
      for (let q = 0; q < 7; q++) {
        for (let r = -3; r <= 3; r++) {
          const f = edgeAt(Math.max(0, Math.min(0.999, (j + r * 9) / rows)));
          a += read(...here(f, 2 + q * 1.4), c);
          b += read(...there(f, OVERLAP + q * 3), c);
        }
      }
      return Math.max(0.6, Math.min(1.5, a / b));
    });
    for (let i = 0; i < WIDTH * scale; i++) {
      const s = i / scale;
      const mix = smooth(1, 10, s);
      const from = here(e, s);
      const to = there(e, s);
      const strength = 1 - smooth(OVERLAP, WIDTH, s) * 0.6;
      const k = ((height + j) * width + i) * 4;
      for (let c = 0; c < 3; c++) out[k + c] = read(...from, c) * (1 - mix) + read(...to, c) * (1 + (match[c] - 1) * strength) * mix;
      out[k + 3] = 255;
    }
  }
  return { data: out, width, height: height + rows };
}

// The cheek's points and triangles. `skip` leaves some out, for a rougher cat.
export function cheekMesh(photoHeight, skip = 1) {
  const down = Math.max(6, Math.round(STEPS / skip));
  const under = Math.max(2, Math.round(5 / skip));
  const back = Math.max(3, Math.round(21 / skip));
  const mesh = { positions: [], uvs: [], alpha: [], tuck: [], triangles: [] };
  for (let j = 0; j <= down; j++) {
    const t = j / down;
    const e = edgeAt(t);
    const x0 = e[0] + e[2] * 3;
    const y0 = e[1] + e[3] * 3;
    for (let i = 0; i <= under + back; i++) {
      let x, y, z, s;
      if (i <= under) {
        s = (i / under) * OVERLAP;
        const inset = OVERLAP - s + (3 * s) / OVERLAP;
        x = e[0] + e[2] * inset;
        y = e[1] + e[3] * inset;
        z = depth(x, y);
      } else {
        const turn = (i - under) / back;
        s = OVERLAP + turn * (WIDTH - OVERLAP - 1);
        const inwards = 15 * (1 - Math.cos((turn * Math.PI) / 2));
        x = x0 + e[2] * inwards;
        y = y0 + e[3] * inwards;
        z = depth(x0, y0) - DEPTH * Math.sin((turn * Math.PI) / 2);
      }
      mesh.positions.push(x, y, z - 2);
      mesh.tuck.push(14 * Math.max(0, 1 - i / under)); // keeps the overlap hidden behind the photo
      mesh.uvs.push(s, photoHeight + Math.min(HEIGHT - 0.7, t * HEIGHT));
      mesh.alpha.push(topFade(x0, y0) * smooth(0, 0.75, s / OVERLAP) * smooth(1, 0.72, t) * smooth(1, 0.55, i / (under + back)));
    }
  }
  const across = under + back + 1;
  for (let j = 0; j < down; j++) {
    // Furthest back first, so nearer fur blends over it.
    for (let i = under + back - 1; i >= 0; i--) {
      const a = j * across + i;
      mesh.triangles.push(a, a + 1, a + across, a + 1, a + across + 1, a + across);
    }
  }
  return mesh;
}
