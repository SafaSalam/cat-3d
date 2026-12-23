// The shape of the cat's face, worked out by eye from the photo.
// Positions are in photo units: the photo is 451 wide and 300 tall.

export const EYES = [
  { x: 171, y: 117, w: 34, h: 31 },
  { x: 319, y: 137, w: 24, h: 28 },
];

// 0 below a, 1 above b, and a smooth slope in between. Works backwards if a > b.
export function smooth(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// A soft bump centred on (cx, cy).
const bump = (x, y, cx, cy, w, h) => Math.exp(-(((x - cx) / w) ** 2 + ((y - cy) / h) ** 2) / 2);

// How far this part of the photo should stick out towards you.
export function depth(x, y) {
  // Start with half an egg for the head.
  const w = x < 222 ? 205 : 152;
  const h = y < 138 ? 205 : 178;
  let z = 135 * Math.sqrt(Math.max(0, 1 - ((x - 222) / w) ** 2 - ((y - 138) / h) ** 2) + 0.02);

  // The bridge of the nose: a ridge that rises as it goes down.
  const t = Math.max(0, Math.min(1, (y - 70) / 155));
  z += (6 + 15 * t * t) * Math.exp(-(((x - 250 - 12 * t) / (27 - 3 * t)) ** 2) / 2) * smooth(40, 100, y) * (1 - smooth(228, 268, y));

  // Pull the muzzle, whisker pads and nose out.
  z += 30 * bump(x, y, 250, 242, 52, 42);
  z += 8 * bump(x, y, 212, 240, 28, 22) + 9 * bump(x, y, 292, 238, 18, 18);
  z += 8 * bump(x, y, 263, 233, 15, 13) - 5 * bump(x, y, 257, 258, 6, 8);

  // Push the eye sockets in and the brows out, then put round eyeballs in the sockets.
  z -= 17 * bump(x, y, 171, 118, 38, 33) + 15 * bump(x, y, 319, 138, 28, 31);
  z += 7 * bump(x, y, 165, 74, 44, 13) + 6 * bump(x, y, 322, 98, 26, 12);
  for (const eye of EYES) {
    const e = 1 - ((x - eye.x) / eye.w) ** 2 - ((y - eye.y) / eye.h) ** 2;
    if (e > 0) z += 13 * e ** 0.8;
  }

  // Cheek, jaw and chin.
  z += 10 * bump(x, y, 85, 140, 34, 38) - 10 * bump(x, y, 120, 215, 40, 18);
  z -= 16 * smooth(266, 300, y);
  return z;
}

const OUTLINE = [
  [36, -20], [30, 60], [28, 120], [44, 165], [66, 205], [100, 243], [148, 276], [205, 292], [262, 296], [296, 276],
  [316, 248], [330, 218], [350, 186], [361, 150], [362, 118], [353, 84], [366, 58], [384, 30], [402, -20],
];

// The photo is cropped at the top, so fade him out there in a curve.
export const topFade = (x, y) => smooth(0, 62, y - 27 * ((x - 215) / 175) ** 2);

// 1 on the cat, 0 on the background, with a soft edge.
export function mask(x, y) {
  let inside = false;
  let nearest = Infinity;
  for (let i = 0; i < OUTLINE.length; i++) {
    const [ax, ay] = OUTLINE[i];
    const [bx, by] = OUTLINE[(i + 1) % OUTLINE.length];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const vx = bx - ax;
    const vy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
    nearest = Math.min(nearest, Math.hypot(x - ax - vx * t, y - ay - vy * t));
  }
  if (!inside) return 0;
  return smooth(0, 11, nearest) * topFade(x, y) * smooth(300, 268, y) * smooth(6, 55, x - Math.max(0, y - 150) * 0.25);
}
