// A small 3D engine. No libraries and no graphics card: every pixel is worked out here.
//
//   1. turn every point of the cat
//   2. flatten it onto the screen, making far things smaller
//   3. fill in the triangles, keeping whatever is nearest
//   4. colour each pixel from the photo, and light it

const EYE_DISTANCE = 1100; // how far away you are, in photo units
const LIGHT = [-0.42, -0.55, 0.72]; // where the light comes from
const STONE = [232, 220, 212];
const LINE = [255, 179, 92];

// Turns a point left/right (yaw), then up/down (pitch).
export function rotate(x, y, z, yaw, pitch) {
  const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
  const z1 = z * Math.cos(yaw) - x * Math.sin(yaw);
  return [x1, y * Math.cos(pitch) + z1 * Math.sin(pitch), z1 * Math.cos(pitch) - y * Math.sin(pitch)];
}

// Things further away look smaller: divide by the distance.
export const perspective = (z) => EYE_DISTANCE / (EYE_DISTANCE - z);

const clamp = (v, low, high) => (v < low ? low : v > high ? high : v);
const brightness = (x, y, z) => 0.35 + 0.75 * Math.max(0, x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]);

// A little extra contrast for the photo, worked out once.
const CONTRAST = Uint8ClampedArray.from({ length: 512 }, (_, i) => (i / 255) ** 1.12 * 262);

export function createEngine(width, height) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const nearest = new Float32Array(width * height); // how close the nearest thing is at each pixel
  const soft = new Float32Array(width * height);
  const spare = new Float32Array(width * height);
  let points = {};

  function reserve(count) {
    if (points.count === count) return;
    points = { count };
    for (const name of ['x', 'y', 'near', 'u', 'v', 'light', 'stone']) points[name] = new Float32Array(count);
  }

  // relief: 0 is the flat photo, 1 is the full shape
  // stone:  0 is the photo skin, 1 is bare grey
  // lines:  how strongly to draw the triangle edges
  // lookX, lookY: where the eyes point, from -1 to 1
  function render(mesh, { yaw = 0, pitch = 0, lookX = 0, lookY = 0, relief = 1, stone = 0, lines = 0, scale = 1, x = width / 2, y = height / 2 } = {}) {
    const { positions, normals, uvs, alpha, triangles, behind = 0, eyes, skin } = mesh;
    const count = alpha.length;
    reserve(count);
    pixels.fill(0);
    nearest.fill(0);
    const { x: px, y: py, near, u: pu, v: pv, light, stone: grey } = points;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    let left = width;
    let right = 0;
    let top = height;
    let bottom = 0;

    for (let i = 0; i < count; i++) {
      const k = i * 3;
      // The same sums as rotate(), written out because this runs for every point in every frame.
      const ax = positions[k];
      const ay = positions[k + 1];
      const az = positions[k + 2] * relief - (i < behind ? 2 * (1 - relief) : 0);
      const turned = az * cosY - ax * sinY;
      const depth = turned * cosP - ay * sinP;
      const size = scale * perspective(depth);
      px[i] = x + (ax * cosY + az * sinY) * size;
      py[i] = y + (ay * cosP + turned * sinP) * size;
      near[i] = 1 / (EYE_DISTANCE - depth);
      if (alpha[i] > 0) {
        left = Math.min(left, px[i]);
        right = Math.max(right, px[i]);
        top = Math.min(top, py[i]);
        bottom = Math.max(bottom, py[i]);
      }

      // Light it. The photo already has light in it, so only add the difference that turning makes.
      const bx = normals[k] * relief;
      const by = normals[k + 1] * relief;
      const bz = normals[k + 2];
      const length = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
      const nx = (bx * cosY + bz * sinY) / length;
      const n1 = (bz * cosY - bx * sinY) / length;
      const ny = (by / length) * cosP + n1 * sinP;
      const nz = n1 * cosP - (by / length) * sinP;
      const lit = brightness(nx, ny, nz);
      const facing = clamp((nz + 0.02) / 0.42, 0, 1);
      const change = lit / brightness(normals[k], normals[k + 1], normals[k + 2]) - 1;
      light[i] = Math.min(1.22, 1 + change * 0.6 * relief) * (1 - relief * 0.85 * (1 - facing * facing * (3 - 2 * facing)));
      if (stone > 0) grey[i] = 0.07 + 0.95 * ((lit - 0.35) / 0.75) ** 1.3 + 0.35 * Math.max(0, nz * 0.3 + nx * 0.8) ** 4;

      // Move the eyes by sliding the photo inside each eye.
      pu[i] = (uvs[i * 2] - (eyes ? lookX * eyes[i * 2] : 0)) * skin.scale;
      pv[i] = (uvs[i * 2 + 1] - (eyes ? lookY * eyes[i * 2 + 1] : 0)) * skin.scale;
    }

    const photo = skin.data;
    const row = skin.width * 4;
    const maxU = skin.width - 1.01;
    const maxV = skin.height - 1.01;
    const thick = Math.max(0.6, width / 900);

    for (let t = 0; t < triangles.length; t += 3) {
      const a = triangles[t];
      const b = triangles[t + 1];
      const c = triangles[t + 2];
      const ax = px[a], ay = py[a], bx = px[b], by = py[b], cx = px[c], cy = py[c];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (area <= 0) continue; // facing away from you
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
      const x1 = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
      const y1 = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      if (x0 > x1 || y0 > y1) continue;

      // How close a pixel is to each corner. It changes by a fixed step from one pixel to the next.
      const aStepX = (by - cy) / area, aStepY = (cx - bx) / area;
      const bStepX = (cy - ay) / area, bStepY = (ax - cx) / area;
      let aRow = ((cx - bx) * (y0 + 0.5 - by) - (cy - by) * (x0 + 0.5 - bx)) / area;
      let bRow = ((ax - cx) * (y0 + 0.5 - cy) - (ay - cy) * (x0 + 0.5 - cx)) / area;
      const na = near[a], nb = near[b], nc = near[c];
      let edgeA = 0, edgeB = 0, edgeC = 0;
      if (lines > 0) {
        edgeA = area / Math.hypot(cx - bx, cy - by);
        edgeB = area / Math.hypot(ax - cx, ay - cy);
        edgeC = area / Math.hypot(bx - ax, by - ay);
      }

      for (let sy = y0; sy <= y1; sy++, aRow += aStepY, bRow += bStepY) {
        let wa = aRow;
        let wb = bRow;
        for (let sx = x0; sx <= x1; sx++, wa += aStepX, wb += bStepX) {
          const wc = 1 - wa - wb;
          if (wa < -1e-5 || wb < -1e-5 || wc < -1e-5) continue;
          const closeness = wa * na + wb * nb + wc * nc;
          const o = sy * width + sx;
          if (closeness <= nearest[o]) continue; // something nearer is already here
          const A = (wa * na) / closeness;
          const B = (wb * nb) / closeness;
          const C = 1 - A - B;
          // Find this spot on the photo and blend the four pixels around it.
          const u = clamp(A * pu[a] + B * pu[b] + C * pu[c], 0, maxU);
          const v = clamp(A * pv[a] + B * pv[b] + C * pv[c], 0, maxV);
          const ui = u | 0;
          const vi = v | 0;
          const fu = u - ui;
          const fv = v - vi;
          const k = vi * row + ui * 4;
          const cover = ((A * alpha[a] + B * alpha[b] + C * alpha[c]) * photo[k + 3]) / 255;
          if (cover < 0.02) continue;
          nearest[o] = closeness;
          const shade = A * light[a] + B * light[b] + C * light[c];
          const bare = stone > 0 ? A * grey[a] + B * grey[b] + C * grey[c] : 0;
          let line = 0;
          if (lines > 0) line = lines * clamp(thick + 0.5 - Math.min(wa * edgeA, wb * edgeB, wc * edgeC), 0, 1) * 0.85;
          for (let j = 0; j < 3; j++) {
            const upper = photo[k + j] + (photo[k + 4 + j] - photo[k + j]) * fu;
            const lower = photo[k + row + j] + (photo[k + row + 4 + j] - photo[k + row + j]) * fu;
            let colour = CONTRAST[((upper + (lower - upper) * fv) * shade) | 0];
            if (stone > 0) colour += (Math.min(255, bare * STONE[j]) - colour) * stone;
            if (line > 0) colour += (LINE[j] - colour) * line;
            pixels[o * 4 + j] = colour * cover + pixels[o * 4 + j] * (1 - cover);
          }
        }
      }
    }

    soften(Math.max(1, Math.round(scale * 3.4)), left, right, top, bottom);
    return pixels;
  }

  // Fade the outline so it looks like fur, not paper cut with scissors.
  function soften(reach, left, right, top, bottom) {
    const x0 = Math.max(0, Math.floor(left) - 1), x1 = Math.min(width - 1, Math.ceil(right) + 1);
    const y0 = Math.max(0, Math.floor(top) - 1), y1 = Math.min(height - 1, Math.ceil(bottom) + 1);
    const size = 2 * reach + 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) soft[y * width + x] = nearest[y * width + x] > 0 ? 1 : 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let y = y0; y <= y1; y++) {
        let sum = 0;
        for (let x = x0 - reach; x <= x1; x++) {
          if (x + reach <= x1) sum += soft[y * width + x + reach];
          if (x - reach - 1 >= x0) sum -= soft[y * width + x - reach - 1];
          if (x >= x0) spare[y * width + x] = sum / size;
        }
      }
      const sums = new Float32Array(x1 - x0 + 1);
      for (let y = y0 - reach; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (y + reach <= y1) sums[x - x0] += spare[(y + reach) * width + x];
          if (y - reach - 1 >= y0) sums[x - x0] -= spare[(y - reach - 1) * width + x];
          if (y >= y0) soft[y * width + x] = sums[x - x0] / size;
        }
      }
    }
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const o = y * width + x;
        if (nearest[o] === 0) continue;
        const t = clamp((soft[o] - 0.5) / 0.42, 0, 1);
        pixels[o * 4 + 3] = 255 * t * t * (3 - 2 * t);
      }
    }
  }

  return { render, pixels, nearest, width, height };
}
