// Turns the photo into a 3D cat: a sheet of triangles, pushed into shape, with the photo as its skin.

import { EYES, depth, mask } from './sculpt.js';
import { addFur, cheekMesh } from './cheek.js';

export const PHOTO = { width: 451, height: 300 };
const CENTRE = [225, 150, 85];

// Which way each point of the surface faces: the average of the triangles that share it.
export function findNormals(positions, triangles) {
  const normals = new Float32Array(positions.length);
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t] * 3;
    const b = triangles[t + 1] * 3;
    const c = triangles[t + 2] * 3;
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vy = positions[c + 1] - positions[a + 1];
    const vz = positions[c + 2] - positions[a + 2];
    for (const k of [a, b, c]) {
      normals[k] += uy * vz - uz * vy;
      normals[k + 1] += uz * vx - ux * vz;
      normals[k + 2] += ux * vy - uy * vx;
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    for (let k = 0; k < 3; k++) normals[i + k] /= length;
  }
  return normals;
}

// Raises light hairs and lowers dark ones a tiny bit, so the bare shape still looks furry.
function furDetail({ data, width, height }, scale) {
  const spot = (x, y) => {
    const k = (Math.min(height - 1, Math.max(0, Math.round(y * scale))) * width + Math.min(width - 1, Math.max(0, Math.round(x * scale)))) * 4;
    return (data[k] + data[k + 1] + data[k + 2]) / 765;
  };
  const light = (x, y) => (2 * spot(x, y) + spot(x - 1, y) + spot(x + 1, y) + spot(x, y - 1) + spot(x, y + 1)) / 6;
  return (x, y) => {
    let around = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) around += light(x + i * 4, y + j * 4) / 25;
    return Math.max(-1.6, Math.min(1.6, (light(x, y) - around) * 9));
  };
}

// How far the photo can slide at this spot when he looks around. It is zero outside the eyes.
function eyeSlide(x, y) {
  for (const eye of EYES) {
    const d = ((x - eye.x) / (eye.w * 0.93)) ** 2 + ((y - eye.y) / (eye.h * 0.93)) ** 2;
    if (d < 1) return [eye.w * 0.3 * (1 - d) ** 0.8, eye.h * 0.24 * (1 - d) ** 0.8];
  }
  return [0, 0];
}

// Makes the background of the photo see-through.
function cutOut({ data, width, height }, scale) {
  const across = PHOTO.width + 1;
  const grid = new Float32Array(across * (PHOTO.height + 1));
  for (let i = 0; i < grid.length; i++) grid[i] = 255 * mask(i % across, Math.floor(i / across));
  for (let y = 0; y < height; y++) {
    const gy = Math.floor(y / scale);
    const fy = y / scale - gy;
    for (let x = 0; x < width; x++) {
      const gx = Math.floor(x / scale);
      const fx = x / scale - gx;
      const k = gy * across + gx;
      const top = grid[k] + (grid[k + 1] - grid[k]) * fx;
      const below = grid[k + across] + (grid[k + across + 1] - grid[k + across]) * fx;
      data[(y * width + x) * 4 + 3] = top + (below - top) * fy;
    }
  }
}

export function prepareSkin(photo) {
  const scale = photo.width / PHOTO.width;
  const skin = { ...addFur(photo, scale), scale, detail: furDetail(photo, scale) };
  cutOut({ data: skin.data, width: photo.width, height: photo.height }, scale);
  return skin;
}

// `size` is how big each square of the sheet is before it is cut into two triangles.
export function buildCat(skin, size = 2.5) {
  // One extra row and column if needed, so big triangles still reach the edge of the photo.
  const across = Math.ceil((PHOTO.width - 1) / size) + 1;
  const down = Math.ceil((PHOTO.height - 1) / size) + 1;
  const column = (i) => Math.min(PHOTO.width - 1, i * size);
  const line = (j) => Math.min(PHOTO.height - 1, j * size);
  const cheek = cheekMesh(PHOTO.height, size / 2.5);
  const first = cheek.alpha.length;
  // The cheek comes first, so the soft edge of the photo blends over it.
  const { positions, uvs, alpha, triangles } = cheek;
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const x = column(i);
      const y = line(j);
      const eye = EYES.some((e) => ((x - e.x) / e.w) ** 2 + ((y - e.y) / e.h) ** 2 < 1.1);
      positions.push(x, y, depth(x, y) + (eye || size > 5 ? 0 : skin.detail(x, y)));
      uvs.push(x, y);
      alpha.push(1);
    }
  }
  for (let j = 0; j < down - 1; j++) {
    for (let i = 0; i < across - 1; i++) {
      const a = first + j * across + i;
      const b = a + 1;
      const c = a + across;
      const d = c + 1;
      const x = column(i);
      const y = line(j);
      if (![[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].some(([u, v]) => mask(x + u * size, y + v * size) > 0)) continue;
      if ((i + j) % 2) triangles.push(a, b, c, b, d, c);
      else triangles.push(a, b, d, a, d, c);
    }
  }
  // Leave out the background points that no triangle uses.
  const used = [...new Set(triangles)].sort((a, b) => a - b);
  const renumber = new Map(used.map((old, i) => [old, i]));
  const mesh = {
    positions: Float32Array.from(used.flatMap((i) => [0, 1, 2].map((k) => positions[i * 3 + k] - CENTRE[k]))),
    uvs: Float32Array.from(used.flatMap((i) => [uvs[i * 2], uvs[i * 2 + 1]])),
    alpha: Float32Array.from(used, (i) => alpha[i]),
    eyes: Float32Array.from(used.flatMap((i) => eyeSlide(uvs[i * 2], uvs[i * 2 + 1]))),
    triangles: Int32Array.from(triangles, (i) => renumber.get(i)),
    behind: used.filter((i) => i < first).length, // points before this one belong to the cheek
    skin,
  };
  mesh.normals = findNormals(mesh.positions, mesh.triangles);
  for (let i = 0; i < mesh.behind; i++) mesh.positions[i * 3 + 2] -= cheek.tuck[used[i]];
  return mesh;
}
