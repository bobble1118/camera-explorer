// Camera math for the explorer. No drawing here, so it can be tested on its own.
// World: X right, Y away, Z up (metres). Camera: x right, y down, z forward (OpenCV).
// Pixels: u right, v down; whole numbers are pixel centres.

export const WIDTH = 640, HEIGHT = 480;
const RAD = Math.PI / 180;

export const add = (a, b) => a.map((v, i) => v + b[i]);
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const scale = (a, s) => a.map(v => v * s);
export const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mulVec = (M, v) => M.map(row => dot(row, v));
export const transpose = M => M[0].map((_, j) => M.map(row => row[j]));
export const mul = (A, B) => A.map(row => transpose(B).map(col => dot(row, col)));

const rotX = a => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const rotY = a => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
const rotZ = a => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];

// World to camera when yaw = pitch = roll = 0: level, looking along world +Y.
const R0 = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];

/** Extrinsics from camera centre C and angles in degrees: Xc = R Xw + t. */
export function extrinsics(C, yaw, pitch, roll) {
  const camToWorld = mul(mul(mul(rotZ(yaw * RAD), transpose(R0)), rotX(pitch * RAD)), rotZ(roll * RAD));
  const R = transpose(camToWorld);
  return { R, t: scale(mulVec(R, C), -1) };
}

/** Yaw, pitch and roll in degrees from R. Straight up or down, yaw is ambiguous, so keepYaw is used. */
export function anglesFromR(R, keepYaw = 0) {
  const f = R[2];
  const pitch = Math.asin(Math.max(-1, Math.min(1, f[2])));
  const yaw = Math.hypot(f[0], f[1]) < 1e-6 ? keepYaw * RAD : Math.atan2(-f[0], f[1]);
  const rz = mul(rotX(-pitch), mul(R0, mul(rotZ(-yaw), transpose(R))));
  return { yaw: yaw / RAD, pitch: pitch / RAD, roll: Math.atan2(rz[1][0], rz[0][0]) / RAD };
}

/** Yaw and pitch in degrees that point a camera at C towards a target. */
export function lookAt(C, target) {
  const d = sub(target, C);
  const flat = Math.hypot(d[0], d[1]);
  return { yaw: flat < 1e-9 ? 0 : Math.atan2(-d[0], d[1]) / RAD, pitch: Math.atan2(d[2], flat) / RAD };
}

export const intrinsics = ({ fx, fy, cx, cy }) => [[fx, 0, cx], [0, fy, cy], [0, 0, 1]];

/** OpenCV's five-coefficient lens model, applied to image-plane coordinates. */
export function distort([x, y], { k1, k2, k3, p1, p2 }) {
  const r2 = x * x + y * y, radial = 1 + r2 * (k1 + r2 * (k2 + r2 * k3));
  return [x * radial + 2 * p1 * x * y + p2 * (r2 + 2 * x * x), y * radial + p1 * (r2 + 2 * y * y) + 2 * p2 * x * y];
}

/** Determinant of the lens model's Jacobian. The image folds back on itself where this reaches zero. */
function lensDet([x, y], { k1, k2, k3, p1, p2 }) {
  const r2 = x * x + y * y, f = 1 + r2 * (k1 + r2 * (k2 + r2 * k3)), g = 2 * (k1 + r2 * (2 * k2 + r2 * 3 * k3));
  const xx = f + x * x * g + 2 * p1 * y + 6 * p2 * x, yy = f + y * y * g + 6 * p1 * y + 2 * p2 * x;
  const xy = x * y * g + 2 * p1 * x + 2 * p2 * y;
  return xx * yy - xy * xy;
}

/**
 * Radius on the ideal image plane that is safe to draw: far enough to cover the whole image,
 * or up to the first fold. folds is true if the fold leaves part of the image without light.
 */
export function lensReach(lens, { fx, fy, cx, cy }) {
  const need = 1.05 * Math.hypot(Math.max(cx, WIDTH - cx) / fx, Math.max(cy, HEIGHT - cy) / fy);
  const dirs = Array.from({ length: 48 }, (_, i) => [Math.cos(i * Math.PI / 24), Math.sin(i * Math.PI / 24)]);
  const step = need / 200;
  for (let r = step; r < need * 12; r += step) {
    if (dirs.some(d => lensDet(scale(d, r), lens) <= 0)) return { radius: r - step, folds: true };
    if (dirs.every(d => Math.hypot(...distort(scale(d, r), lens)) >= need)) return { radius: r, folds: false };
  }
  return { radius: need * 12, folds: false };
}

/** Every stage for one world point. plane, bent and pixel are null at or behind the camera. */
export function project(Xw, { R, t }, K, lens = null) {
  const cam = add(mulVec(R, Xw), t);
  if (cam[2] <= 1e-9) return { cam, plane: null, bent: null, pixel: null };
  const plane = [cam[0] / cam[2], cam[1] / cam[2]], bent = lens ? distort(plane, lens) : plane;
  return { cam, plane, bent, pixel: mulVec(K, [...bent, 1]).slice(0, 2) };
}

// ---------- Two cameras ----------
/** Camera 2 from camera 1: X2 = R21 X1 + t21. offset is its centre in camera 1's axes; positive toe turns it left. */
export function secondCamera(C1, E1, offset, toe) {
  const R21 = rotY(toe * RAD), t21 = scale(mulVec(R21, offset), -1);
  const C = add(C1, mulVec(transpose(E1.R), offset)), R = mul(R21, E1.R);
  return { C, E: { R, t: scale(mulVec(R, C), -1) }, R21, t21 };
}

const skew = ([x, y, z]) => [[0, -z, y], [z, 0, -x], [-y, x, 0]];
const inverseK = K => [[1 / K[0][0], 0, -K[0][2] / K[0][0]], [0, 1 / K[1][1], -K[1][2] / K[1][1]], [0, 0, 1]];

/** Essential and fundamental matrices, or null when the camera centres coincide. */
export function epipolar(R21, t21, K) {
  if (Math.hypot(...t21) < 1e-9) return null;
  const E = mul(skew(t21), R21), Ki = inverseK(K);
  return { E, F: mul(transpose(Ki), mul(E, Ki)) };
}

/** Line a u + b v + c = 0 scaled so that (a, b) has length 1; null at the epipole, where there is no line. */
export function epipolarLine(F, [u, v]) {
  const l = mulVec(F, [u, v, 1]), n = Math.hypot(l[0], l[1]);
  return n < 1e-12 ? null : scale(l, 1 / n);
}

/** World direction of the ray through a pixel, scaled so that its depth is 1. */
export const pixelRay = (pixel, { R }, K) => mulVec(transpose(R), mulVec(inverseK(K), [...pixel, 1]));

/** Midpoint of the shortest segment between two rays, or null when they are parallel. */
export function triangulate(C1, d1, C2, d2) {
  const w = sub(C2, C1), n = cross(d1, d2), den = dot(n, n);
  if (den < 1e-14 * dot(d1, d1) * dot(d2, d2)) return null;
  const s1 = dot(cross(w, d2), n) / den, s2 = dot(cross(w, d1), n) / den;
  const a = add(C1, scale(d1, s1)), b = add(C2, scale(d2, s2));
  return { point: scale(add(a, b), 0.5), depth1: s1, depth2: s2, gap: Math.hypot(...sub(a, b)) };
}

export const inImage = ([u, v]) => u >= -0.5 && u < WIDTH - 0.5 && v >= -0.5 && v < HEIGHT - 0.5;

export const fieldOfView = ({ fx, fy, cx, cy }) => [
  (Math.atan((cx + 0.5) / fx) + Math.atan((WIDTH - 0.5 - cx) / fx)) / RAD,
  (Math.atan((cy + 0.5) / fy) + Math.atan((HEIGHT - 0.5 - cy) / fy)) / RAD,
];

/** Clip a polygon in camera coordinates to depth >= near. */
export function clipNear(poly, near = 0.02) {
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    if (a[2] >= near) out.push(a);
    if ((a[2] >= near) !== (b[2] >= near)) out.push(add(a, scale(sub(b, a), (near - a[2]) / (b[2] - a[2]))));
  });
  return out;
}

/** Does the segment from a to b hit the convex polygon before reaching b? */
export function segmentHits(a, b, poly) {
  const n = cross(sub(poly[1], poly[0]), sub(poly[2], poly[0]));
  const d = sub(b, a), den = dot(n, d);
  if (Math.abs(den) < 1e-12) return false;
  const s = dot(n, sub(poly[0], a)) / den;
  if (s <= 1e-6 || s >= 1 - 1e-6) return false;
  const p = add(a, scale(d, s));
  return poly.every((v, i) => dot(cross(sub(poly[(i + 1) % poly.length], v), sub(p, v)), n) >= -1e-9);
}

/** Clip a convex polygon on the image plane to a circle about the origin (as a 64-sided polygon). */
export function clipDisc(poly, radius) {
  let out = poly;
  const inner = radius * Math.cos(Math.PI / 64);
  for (let i = 0; i < 64 && out.length; i++) {
    const n = [Math.cos(i * Math.PI / 32), Math.sin(i * Math.PI / 32)], inside = p => inner - dot(n, p), next = [];
    out.forEach((a, j) => {
      const b = out[(j + 1) % out.length], da = inside(a), db = inside(b);
      if (da >= 0) next.push(a);
      if ((da >= 0) !== (db >= 0)) next.push(add(a, scale(sub(b, a), da / (da - db))));
    });
    out = next;
  }
  return out;
}

/** The part of a segment within a circle about the origin, or null. */
export function clipSegment(a, b, radius) {
  const d = sub(b, a), A = dot(d, d), B = dot(a, d), disc = B * B - A * (dot(a, a) - radius * radius);
  if (A < 1e-18 || disc <= 0) return null;
  const s0 = Math.max(0, (-B - Math.sqrt(disc)) / A), s1 = Math.min(1, (-B + Math.sqrt(disc)) / A);
  return s0 < s1 ? [add(a, scale(d, s0)), add(a, scale(d, s1))] : null;
}
