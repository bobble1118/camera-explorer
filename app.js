import * as cm from './camera-math.js';
import { LESSONS } from './lessons.js';

const $ = id => document.getElementById(id);
const { WIDTH, HEIGHT } = cm;
const fmt = (v, d = 3) => { const s = v.toFixed(d); return (Number(s) === 0 ? (0).toFixed(d) : s).replace('-', '−'); };

// ---------- Objects: vertices in metres; faces wind anticlockwise seen from outside ----------
const box = [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, -1, 2], [1, -1, 2], [1, 1, 2], [-1, 1, 2]];
const OBJECTS = {
  cube: {
    name: 'Cube, 2 m', solid: true, target: [0, 0, 1], verts: box, start: 5,
    faces: [[[0, 1, 5, 4], '#f2b01e'], [[1, 2, 6, 5], '#e4572e'], [[2, 3, 7, 6], '#7a5bd6'], [[3, 0, 4, 7], '#17a398'], [[4, 5, 6, 7], '#4a90e2'], [[3, 2, 1, 0], '#8a93a8']],
  },
  house: {
    name: 'House', solid: true, target: [0, 0, 1], start: 8,
    verts: [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, -1, 1.3], [1, -1, 1.3], [1, 1, 1.3], [-1, 1, 1.3], [0, -1, 2.2], [0, 1, 2.2]],
    faces: [[[0, 1, 5, 8, 4], '#f2c14e'], [[2, 3, 7, 9, 6], '#d99a2b'], [[1, 2, 6, 5], '#e8ddc7'], [[3, 0, 4, 7], '#cbbd9f'], [[5, 6, 9, 8], '#c8452d'], [[7, 4, 8, 9], '#a83420'], [[3, 2, 1, 0], '#8a93a8']],
  },
  board: { name: 'Checkerboard', solid: false, target: [0, 0, 1.25], start: 0, verts: [], faces: [] },
};
{
  // Upright 8 x 6 board of 25 cm squares, facing the default camera.
  const b = OBJECTS.board, cols = 8, rows = 6, s = 0.25;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) b.verts.push([(i - cols / 2) * s, 0, 0.5 + j * s]);
  const at = (i, j) => j * (cols + 1) + i;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) b.faces.push([[at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], (i + j) % 2 ? '#ffffff' : '#1b2238']);
  b.start = at(cols, rows);
}

// ---------- State ----------
const TABS = ['one-camera', 'lens-distortion', 'two-cameras'];
const [ONE, LENS, TWO] = TABS;
const DEFAULTS = {
  X: 0, Y: -5, Z: 1, yaw: 0, pitch: 0, roll: 0, fx: 600, fy: 600, cx: 320, cy: 240, link: true, object: 'cube', px: 1, py: -1, pz: 2,
  k1: -0.2, k2: 0, k3: 0, p1: 0, p2: 0, grid: true, base: 0.5, ahead: 0, toe: 0, err: 0,
};
const ZERO = { k1: 0, k2: 0, k3: 0, p1: 0, p2: 0 };
const CAMERA = Object.fromEntries(['X', 'Y', 'Z', 'yaw', 'pitch', 'roll', 'fx', 'fy', 'cx', 'cy'].map(k => [k, DEFAULTS[k]]));
const PAIR = { base: 0.5, ahead: 0, toe: 0, err: 0 };
const aimed = (X, Y, Z) => { const a = cm.lookAt([X, Y, Z], [0, 0, 1]); return { X, Y, Z, yaw: +a.yaw.toFixed(1), pitch: +a.pitch.toFixed(1) }; };
// Each tab's presets change only the settings that tab is about.
const PRESETS = {
  [ONE]: {
    'Straight on': { ...CAMERA },
    'From the corner': { ...CAMERA, ...aimed(-3.5, -5, 3) },
    'Looking down': { ...CAMERA, ...aimed(0, -3, 6) },
    'Rolled 30°': { ...CAMERA, roll: 30 },
    'Close with a wide lens': { ...CAMERA, Y: -3, fx: 300, fy: 300 },
    'Far with a long lens': { ...CAMERA, Y: -9, fx: 1200, fy: 1200 },
  },
  [LENS]: {
    'Mild barrel': { ...ZERO, k1: -0.2 },
    'Strong barrel': { ...ZERO, k1: -0.3 },
    'Pincushion': { ...ZERO, k1: 0.3 },
    'Tilted lens': { ...ZERO, p1: 0.03, p2: 0.05 },
    'Folding back': { ...ZERO, k1: -0.5 },
    'Perfect lens': { ...ZERO },
  },
  [TWO]: {
    'Side by side': { ...PAIR },
    'Wide baseline': { ...PAIR, base: 1.5 },
    'Turned inwards': { ...PAIR, base: 1.5, toe: 17 },
    'One in front of the other': { ...PAIR, base: 0, ahead: 1 },
    'Same position': { ...PAIR, base: 0, toe: 10 },
  },
};
const GROUPS = [
  { id: 'lens', tab: LENS, name: 'Lens distortion', extra: '<label class="check"><input type="checkbox" id="grid"><span>Show a straight-line grid</span></label>', params: [['k1', 'k<sub>1</sub>', -0.5, 0.5, 0.01], ['k2', 'k<sub>2</sub>', -0.5, 0.5, 0.01], ['k3', 'k<sub>3</sub>', -0.5, 0.5, 0.01], ['p1', 'p<sub>1</sub>', -0.05, 0.05, 0.001], ['p2', 'p<sub>2</sub>', -0.05, 0.05, 0.001]] },
  { id: 'pair', tab: TWO, name: 'Camera 2 placement', extra: '<p class="note">Measured from camera 1. Right and ahead are in metres, toe-in is in degrees. Error shifts the measured pixel in image 2 sideways.</p>', params: [['base', 'Right', 0, 2, 0.05], ['ahead', 'Ahead', -1, 1, 0.05], ['toe', 'Toe-in', -30, 30, 1], ['err', 'Error', -5, 5, 0.1]] },
  { id: 'position', name: 'Position (m)', params: [['X', 'X', -10, 10, 0.1], ['Y', 'Y', -10, 10, 0.1], ['Z', 'Z', -10, 10, 0.1]] },
  { id: 'rotation', name: 'Rotation (°)', extra: '<button id="aim">Aim at the object</button>', params: [['yaw', 'Yaw', -180, 180, 1], ['pitch', 'Pitch', -90, 90, 1], ['roll', 'Roll', -180, 180, 1]] },
  { id: 'intrinsics', name: 'Intrinsics (px)', extra: '<label class="check"><input type="checkbox" id="link"><span>Keep f<sub>x</sub> and f<sub>y</sub> equal</span></label>', params: [['fx', 'f<sub>x</sub>', 100, 2000, 10], ['fy', 'f<sub>y</sub>', 100, 2000, 10], ['cx', 'c<sub>x</sub>', 0, 640, 5], ['cy', 'c<sub>y</sub>', 0, 480, 5]] },
  { id: 'point', name: 'Object and point (m)', object: true, params: [['px', 'X', -10, 10, 0.1], ['py', 'Y', -10, 10, 0.1], ['pz', 'Z', -10, 10, 0.1]] },
];
const PARAMS = Object.fromEntries(GROUPS.flatMap(g => g.params).map(p => [p[0], p]));

let S = { ...DEFAULTS }, tab = ONE, picked = { [ONE]: 'pixel', [LENS]: 'bent', [TWO]: 'line' }, past = [], future = [], committed = JSON.stringify(S);
let scene3d = null;

const clampTo = (k, v) => Math.min(PARAMS[k][3], Math.max(PARAMS[k][2], v));
function set(patch) { S = { ...S, ...patch }; queue(); }
/** End of one user action: becomes a single undo step. */
function commit() {
  const now = JSON.stringify(S);
  if (now === committed) return;
  past.push(committed); if (past.length > 200) past.shift();
  future = []; committed = now; queue();
}
function travel(from, to) {
  if (!from.length) return;
  to.push(committed); committed = from.pop(); S = JSON.parse(committed); queue();
}

// ---------- Derived values ----------
/** One camera's view of the object and the chosen point. */
function look(C, E, K, P, obj, lens = null) {
  const r = cm.project(P, E, K, lens);
  const faces = obj.faces.map(([ids, color]) => {
    const pts = ids.map(i => obj.verts[i]);
    const n = cm.cross(cm.sub(pts[1], pts[0]), cm.sub(pts[2], pts[0]));
    return { pts, color, front: !obj.solid || cm.dot(n, cm.sub(C, pts[0])) > 0 };
  });
  const reach = lens && cm.lensReach(lens, S);
  const beyond = !!lens && !!r.plane && Math.hypot(...r.plane) > reach.radius;
  return {
    C, E, K, P, obj, lens, faces, ...r, reach, beyond,
    inside: obj.solid && faces.every(f => !f.front),
    hidden: !!r.pixel && faces.some(f => cm.segmentHits(C, P, f.pts)),
    visible: !!r.pixel && !beyond && cm.inImage(r.pixel),
  };
}
function solve() {
  const C = [S.X, S.Y, S.Z], K = cm.intrinsics(S), E = cm.extrinsics(C, S.yaw, S.pitch, S.roll);
  const obj = OBJECTS[S.object], P = [S.px, S.py, S.pz], lens = Object.fromEntries(Object.keys(ZERO).map(k => [k, S[k]]));
  const one = look(C, E, K, P, obj, tab === LENS ? lens : null);
  if (tab === ONE) return { one };
  if (tab === LENS) return { one, two: look(C, E, K, P, obj) };
  const rel = cm.secondCamera(C, E, [S.base, 0, S.ahead], S.toe), two = look(rel.C, rel.E, K, P, obj), ep = cm.epipolar(rel.R21, rel.t21, K);
  const D = { one, two, rel, ep };
  if (two.pixel) D.seen = [two.pixel[0] + S.err, two.pixel[1]];
  if (!ep) return D;
  // Epipoles: where each camera would see the other one
  const e2 = cm.mulVec(K, rel.t21), e1 = cm.mulVec(K, cm.mulVec(E.R, cm.sub(rel.C, C)));
  if (Math.abs(e2[2]) > 1e-9) D.epipole2 = [e2[0] / e2[2], e2[1] / e2[2]];
  if (Math.abs(e1[2]) > 1e-9) D.epipole1 = [e1[0] / e1[2], e1[1] / e1[2]];
  if (one.pixel) D.line2 = cm.epipolarLine(ep.F, one.pixel);
  if (D.seen) D.line1 = cm.epipolarLine(cm.transpose(ep.F), D.seen);
  if (one.pixel && D.seen) {
    const hit = cm.triangulate(C, cm.pixelRay(one.pixel, E, K), rel.C, cm.pixelRay(D.seen, rel.E, K));
    if (hit && hit.depth1 > 0 && hit.depth2 > 0 && hit.depth1 < 1e4) D.found = hit;
  }
  return D;
}

// ---------- Images, drawn only from our own projection ----------
const POINT = '#d43d00', EPI = '#0b6b3a';
/** Drawing helpers for one canvas. All positions given to them are pixels of the 640 x 480 image. */
function pen(canvas) {
  const g = canvas.getContext('2d'), q = canvas.width / WIDTH, at = ([u, v]) => [(u + 0.5) * q, (v + 0.5) * q];
  const T = 14 * Math.min(4, canvas.width / (canvas.clientWidth || 640)); // text reads as 14px at any display size
  g.lineJoin = 'round';
  const trace = (pts, close) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(p))); if (close) g.closePath(); };
  return {
    g, T, at,
    fill(pts, color) { if (pts.length > 2) { trace(pts, true); g.fillStyle = color; g.fill(); } },
    stroke(pts, color, width = 3, dash = []) { if (pts.length < 2) return; trace(pts); g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.stroke(); g.setLineDash([]); },
    dot(p, hollow, color = POINT, size = 11) { g.beginPath(); g.arc(...at(p), size, 0, 7); g.fillStyle = hollow ? '#fff' : color; g.fill(); g.strokeStyle = hollow ? color : '#fff'; g.lineWidth = 4; g.stroke(); },
    text(s, p, color, dx = 0, dy = 0, align = 'left') {
      const [x, y] = at(p); g.font = `600 ${T}px Inter, system-ui, sans-serif`; g.textAlign = align;
      g.lineWidth = T / 3.5; g.strokeStyle = 'rgba(255,255,255,.9)'; g.strokeText(s, x + dx, y + dy); g.fillStyle = color; g.fillText(s, x + dx, y + dy);
    },
    label(p, s, color = POINT) {
      const [x, y] = at(p), right = x > canvas.width - T * 9;
      this.text(s, p, color, right ? -20 : 20, y < T * 2.2 ? T * 1.5 : -20, right ? 'right' : 'left');
    },
  };
}
/** Short steps along a line, so that a bent lens can curve it. */
function steps(a, b) {
  const n = Math.min(120, Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02)));
  return Array.from({ length: n + 1 }, (_, i) => cm.add(a, cm.scale(cm.sub(b, a), i / n)));
}
function drawView(canvas, V) {
  const d = pen(canvas), { g } = d, R = V.reach?.radius;
  const toCam = p => cm.add(cm.mulVec(V.E.R, p), V.E.t), flat = c => [c[0] / c[2], c[1] / c[2]];
  const toPix = ([x, y]) => { const [a, b] = V.lens ? cm.distort([x, y], V.lens) : [x, y]; return [S.fx * a + S.cx, S.fy * b + S.cy]; };
  const flatLine = (a, b, color, width) => {
    if (!V.lens) return d.stroke([toPix(a), toPix(b)], color, width);
    const s = cm.clipSegment(a, b, R); if (s) d.stroke(steps(...s).map(toPix), color, width);
  };
  const line = (a, b, color, width) => { const s = cm.clipNear([toCam(a), toCam(b)]); if (s.length > 1) flatLine(flat(s[0]), flat(s[1]), color, width); };
  const fill = (pts, color, edge) => {
    let poly = cm.clipNear(pts.map(toCam)).map(flat);
    if (V.lens) { poly = cm.clipDisc(poly, R); poly = poly.flatMap((a, i) => steps(a, poly[(i + 1) % poly.length]).slice(0, -1)); }
    d.fill(poly.map(toPix), color);
    if (edge) pts.forEach((a, i) => line(a, pts[(i + 1) % pts.length], edge, 3));
  };
  const ground = () => {
    if (V.C[2] > 0) fill([[-60, -60, 0], [60, -60, 0], [60, 60, 0], [-60, 60, 0]], '#c3cbb8');
    for (let i = -6; i <= 6; i++) { line([i, -6, 0], [i, 6, 0], 'rgba(40,55,40,.35)', 2); line([-6, i, 0], [6, i, 0], 'rgba(40,55,40,.35)', 2); }
  };
  g.fillStyle = V.lens ? '#1b2238' : '#dce8f7'; g.fillRect(0, 0, canvas.width, canvas.height);
  if (V.lens) d.fill(Array.from({ length: 180 }, (_, i) => toPix([R * Math.cos(i * Math.PI / 90), R * Math.sin(i * Math.PI / 90)])), '#dce8f7');
  if (V.C[2] >= 0) ground();
  for (const f of V.faces) if (f.front) fill(f.pts, f.color, V.obj.solid ? 'rgba(10,16,32,.75)' : null);
  if (V.C[2] < 0) ground();
  if (tab === LENS && S.grid) {
    const x = u => (u - S.cx) / S.fx, y = v => (v - S.cy) / S.fy, c = 'rgba(18,64,224,.75)';
    for (let u = 0; u <= WIDTH; u += 80) flatLine([x(u), y(0)], [x(u), y(HEIGHT)], c, 2.5);
    for (let v = 0; v <= HEIGHT; v += 80) flatLine([x(0), y(v)], [x(WIDTH), y(v)], c, 2.5);
  }
  const O = [S.cx, S.cy];
  d.stroke([[O[0] - 7, O[1]], [O[0] + 7, O[1]]], '#0b1020'); d.stroke([[O[0], O[1] - 7], [O[0], O[1] + 7]], '#0b1020');
  d.text('(0, 0)', [0, 0], '#0b1020', 12, d.T * 1.2); d.text('(639, 479)', [WIDTH - 1, HEIGHT - 1], '#0b1020', -12, -14, 'right');
  return d;
}
const pix = p => `(${fmt(p[0], 1)}, ${fmt(p[1], 1)})`;
const guides = (d, p) => { d.stroke([[p[0], -0.5], p], POINT, 3, [10, 8]); d.stroke([[-0.5, p[1]], p], POINT, 3, [10, 8]); };
/** The visible part of a u + b v + c = 0, from edge to edge. */
function drawLine(d, l) {
  if (!l) return;
  const [a, b, c] = l, ends = Math.abs(b) > Math.abs(a) ? [-1, WIDTH].map(u => [u, -(a * u + c) / b]) : [-1, HEIGHT].map(v => [-(b * v + c) / a, v]);
  d.stroke(ends, '#fff', 9); d.stroke(ends, EPI, 4.5);
}
const image2Scale = () => ($('image2').clientWidth || WIDTH) / WIDTH;
function drawImages(D) {
  const { one, two } = D, step = picked[tab], O = [S.cx, S.cy], d = drawView($('image'), one);
  if (tab === ONE && one.visible) {
    if (step === 'pixel') guides(d, one.pixel);
    if (step === 'plane') d.stroke([O, [one.pixel[0], O[1]], one.pixel], POINT, 4);
  }
  if (tab === LENS) {
    const e = drawView($('image2'), two);
    if (two.visible) { if (step === 'plane') e.stroke([O, [two.pixel[0], O[1]], two.pixel], POINT, 4); e.dot(two.pixel, two.hidden); e.label(two.pixel, pix(two.pixel)); }
    if (one.visible) {
      if (step === 'pixel') guides(d, one.pixel);
      if (step === 'bent') { d.stroke([two.pixel, one.pixel], POINT, 4); d.dot(two.pixel, true, '#5a6480', 8); }
    }
  }
  if (tab === TWO) {
    const e = drawView($('image2'), two);
    drawLine(d, D.line1); drawLine(e, D.line2);
    for (const [x, p] of [[d, D.epipole1], [e, D.epipole2]]) if (p && cm.inImage(p)) { x.dot(p, false, EPI, 9); x.text('epipole', p, EPI, 16, x.T * 1.3); }
    let last = null;
    if (step === 'line' && D.line2) for (const z of [2, 3, 5, 10]) {
      // The same pixel in image 1, placed at other depths
      const p = cm.project(cm.add(one.C, cm.scale(cm.pixelRay(one.pixel, one.E, one.K), z)), two.E, two.K).pixel;
      if (p && cm.inImage(p)) { e.dot(p, true, EPI, 7);
        if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) * image2Scale() < 42) continue; // no room for the label
        e.text(`${z} m`, p, EPI, 0, e.T * 1.7, 'center'); last = p;
      }
    }
    if (one.visible && step === 'pixel') guides(d, one.pixel);
    if (D.seen && cm.inImage(D.seen)) {
      if (step === 'pixel2') guides(e, D.seen);
      if (S.err) e.dot(two.pixel, true, '#5a6480', 8);
      e.dot(D.seen, two.hidden); e.label(D.seen, pix(D.seen));
    }
  }
  if (one.visible) { d.dot(one.pixel, one.hidden); d.label(one.pixel, pix(one.pixel)); }
}
for (const [id, which] of [['image', 'one'], ['image2', 'two']]) $(id).addEventListener('click', e => {
  const b = $(id).getBoundingClientRect(), V = solve()[which];
  const at = [(e.clientX - b.left) / b.width * WIDTH - 0.5, (e.clientY - b.top) / b.height * HEIGHT - 0.5];
  let best = null, dist = 40;
  for (const v of V.obj.verts) {
    const { pixel, plane } = cm.project(v, V.E, V.K, V.lens);
    if (!pixel || (V.lens && Math.hypot(...plane) > V.reach.radius) || V.faces.some(f => cm.segmentHits(V.C, v, f.pts))) continue;
    const d = Math.hypot(pixel[0] - at[0], pixel[1] - at[1]);
    if (d < dist) { dist = d; best = v; }
  }
  if (best) { set({ px: best[0], py: best[1], pz: best[2] }); commit(); }
});

// ---------- Controls ----------
$('groups').innerHTML = GROUPS.map(gr => `<div class="group" data-tab="${gr.tab ?? ''}"><details open>
  <summary>${gr.name}</summary><div class="rows">
  ${gr.object ? `<div class="pick"><label for="object">Object</label><select id="object">${Object.entries(OBJECTS).map(([k, o]) => `<option value="${k}">${o.name}</option>`).join('')}</select></div>` : ''}
  ${gr.params.map(([k, label, lo, hi, step]) => `<div class="param"${'XYZ'.includes(label) ? ` data-axis="${label}"` : ''}><label for="n-${k}">${label}</label><input type="range" id="r-${k}" data-k="${k}" min="${lo}" max="${hi}" step="${step}" aria-label="${gr.name} ${label.replace(/<[^>]+>/g, '')} slider"><input type="number" id="n-${k}" data-k="${k}" min="${lo}" max="${hi}" step="any" inputmode="text"></div>`).join('')}
  ${gr.extra ?? ''}
</div></details><button class="reset" data-reset="${gr.id}" aria-label="Reset ${gr.name}">Reset</button></div>`).join('');

const patchFor = (k, v) => S.link && (k === 'fx' || k === 'fy') ? { fx: v, fy: v } : { [k]: v };
$('groups').addEventListener('input', e => {
  const k = e.target.dataset.k;
  if (!k || e.target.value.trim() === '') return;
  const v = Number(e.target.value);
  if (Number.isFinite(v)) set(patchFor(k, clampTo(k, v)));
});
$('groups').addEventListener('change', e => {
  if (e.target.id === 'object') { const o = OBJECTS[e.target.value], v = o.verts[o.start]; set({ object: e.target.value, px: v[0], py: v[1], pz: v[2] }); }
  if (e.target.id === 'link') set(e.target.checked ? { link: true, fy: S.fx } : { link: false });
  if (e.target.id === 'grid') set({ grid: e.target.checked });
  commit(); syncControls(true);
});
$('groups').addEventListener('click', e => {
  const id = e.target.dataset.reset;
  if (id) {
    const gr = GROUPS.find(x => x.id === id), patch = Object.fromEntries(gr.params.map(p => [p[0], DEFAULTS[p[0]]]));
    if (gr.object) patch.object = DEFAULTS.object;
    if (id === 'intrinsics') patch.link = true;
    set(patch); commit();
  }
  if (e.target.id === 'aim') { const a = cm.lookAt([S.X, S.Y, S.Z], OBJECTS[S.object].target); set({ yaw: a.yaw, pitch: a.pitch, roll: 0 }); commit(); }
});
$('preset').addEventListener('change', e => {
  const p = PRESETS[tab][e.target.value]; if (!p) return;
  set(tab === ONE ? { ...p, link: true } : p); commit(); scene3d?.setView('home', solve());
});
$('undo').onclick = () => travel(past, future);
$('redo').onclick = () => travel(future, past);
$('reset-all').onclick = () => { set(DEFAULTS); commit(); };
addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.target.matches('input[type=number]')) return;
  e.preventDefault(); e.shiftKey ? travel(future, past) : travel(past, future);
});
function syncControls(force) {
  for (const k in PARAMS) {
    const [, , lo, hi] = PARAMS[k], part = v => Math.min(1, Math.max(0, (v - lo) / (hi - lo))), from = part(0), to = part(S[k]), bar = $('r-' + k);
    bar.value = S[k]; // the filled part runs from zero to the value
    bar.style.setProperty('--a', Math.min(from, to)); bar.style.setProperty('--b', Math.max(from, to));
    if (force || document.activeElement !== $('n-' + k)) $('n-' + k).value = +S[k].toFixed(3);
  }
  $('object').value = S.object; $('link').checked = S.link; $('grid').checked = S.grid;
  $('undo').disabled = !past.length; $('redo').disabled = !future.length;
  $('preset').value = Object.entries(PRESETS[tab]).find(([, p]) => Object.keys(p).every(k => p[k] === S[k]))?.[0] ?? '';
}

// ---------- Math panel ----------
const mat = (M, d = 3, cls = '') => `<span class="m ${cls}" style="grid-template-columns:repeat(${M[0].length},auto)">${M.flat().map(v => `<span>${typeof v === 'number' ? fmt(v, d) : v}</span>`).join('')}</span>`;
const col = (v, d, cls) => mat(v.map(x => [x]), d, cls);
const tup = (v, d = 3) => `(${v.map(x => fmt(x, d)).join(', ')})`;
const WORLD = ['world', 'World', 'Where the point is, measured from the world origin.', D => [`<span>X<sub>w</sub> =</span> ${col(D.one.P)}`, `${tup(D.one.P)} m`]];
const CAM = ['cam', 'Camera', 'Rotate and shift the world so the camera is the origin and z is depth.', ({ one: v }) => [`${mat(v.E.R)} ${col(v.P)} + ${col(v.E.t)} = ${col(v.cam, 3, 'res')}`, `${tup(v.cam)} m`]];
const PLANE = ['plane', 'Image plane', 'Divide by depth. This is the step where distance is lost.', ({ one: v }) => v.plane ? [`<span>x = ${fmt(v.cam[0])} ÷ ${fmt(v.cam[2])}, &nbsp; y = ${fmt(v.cam[1])} ÷ ${fmt(v.cam[2])}</span>`, tup(v.plane, 4)] : BEHIND];
const PIXEL = ['pixel', 'Pixel', 'Scale by the focal length, then move the origin to the top left.', ({ one: v }) => v.pixel ? [`${mat(v.K, 1)} ${col([...v.bent, 1])} = ${col([...v.pixel, 1], 2, 'res')}`, `${tup(v.pixel, 2)} px`] : BEHIND];
const BEHIND = ['<span>No image: the point is not in front of the camera.</span>', ''];
const rename = (s, name, why) => [s[0], name, why ?? s[2], s[3]];
const STAGES = {
  [ONE]: [WORLD, CAM, PLANE, PIXEL],
  [LENS]: [WORLD, CAM, PLANE,
    ['bent', 'Lens distortion', 'The radial part moves the point along the line from the centre. The tangential part adds a small extra shift.', ({ one: v }) => {
      if (!v.plane) return BEHIND;
      const [x, y] = v.plane, r2 = x * x + y * y, radial = 1 + r2 * (S.k1 + r2 * (S.k2 + r2 * S.k3)), shift = [v.bent[0] - x * radial, v.bent[1] - y * radial];
      return [`<span>r² = ${fmt(r2, 4)}, &nbsp; radial = ${fmt(radial, 4)}</span></div><div class="eq">${fmt(radial, 4)} ${col(v.plane, 4)} + ${col(shift, 4)} = ${col(v.bent, 4, 'res')}`, v.beyond ? 'Past the fold: not a real image point' : tup(v.bent, 4)];
    }], PIXEL],
  [TWO]: [
    rename(CAM, 'Camera 1', 'The point in camera 1’s own axes.'),
    rename(PIXEL, 'Pixel in image 1', 'One pixel fixes a ray, but not how far along it the point is.'),
    ['cam2', 'Camera 2', 'Turn and shift from camera 1’s axes into camera 2’s.', D => [`${mat(D.rel.R21)} ${col(D.one.cam)} + ${col(D.rel.t21)} = ${col(D.two.cam, 3, 'res')}`, `${tup(D.two.cam)} m`]],
    ['pixel2', 'Pixel in image 2', 'The same K gives the pixel. The error slider then shifts it.', ({ two: v, seen }) => seen ? [`${mat(v.K, 1)} ${col([...v.plane, 1])} = ${col([...v.pixel, 1], 2, 'res')}`, `${tup(seen, 2)} px${S.err ? ` with ${fmt(S.err, 1)} px error` : ''}`] : BEHIND],
    ['line', 'Epipolar line', 'The match for pixel 1 must lie on this line in image 2. The dots show where it would be at other depths.', D => {
      if (!D.ep) return ['<span>No line: both cameras are in the same place.</span>', ''];
      if (!D.one.pixel) return BEHIND;
      if (!D.line2) return ['<span>No line: pixel 1 is the epipole.</span>', ''];
      const l = D.line2.map((v, i) => fmt(v, i < 2 ? 3 : 1).replace('−', '− ').replace(/^(?!−)/, '+ '));
      return [`<span>F p<sub>1</sub>, scaled =</span> ${col(D.line2, 3, 'res')}`, `${l[0].replace('+ ', '')}u ${l[1]}v ${l[2]} = 0`];
    }],
    ['found', 'Triangulated point', 'Cross the two rays to recover the depth that one image lost.', D => {
      if (!D.ep) return ['<span>No depth: without a baseline the two rays are the same.</span>', ''];
      if (!D.found) return ['<span>No depth: the two rays do not meet in front of both cameras.</span>', ''];
      const f = D.found, off = Math.hypot(...cm.sub(f.point, D.one.P));
      return [`<span>depth from camera 1 = ${fmt(f.depth1)} m, &nbsp; true depth = ${fmt(D.one.cam[2])} m</span></div><div class="eq"><span>world point = ${tup(f.point)}, &nbsp; off by ${fmt(off * 100, 1)} cm</span>`, `${fmt(f.depth1)} m deep`];
    }],
  ],
};
function buildStages() {
  $('stages').innerHTML = STAGES[tab].map(([key, name]) => `<button class="stage" id="stage-${key}" data-key="${key}"><b>${name}</b><span class="out"></span></button>`).join('');
}
$('stages').addEventListener('click', e => { const b = e.target.closest('.stage'); if (b) { picked[tab] = b.dataset.key; queue(); } });
function drawMath(D) {
  for (const [key, name, why, f] of STAGES[tab]) {
    const b = $('stage-' + key), [eq, out] = f(D);
    b.setAttribute('aria-pressed', key === picked[tab]);
    b.querySelector('.out').textContent = out || 'No result';
    if (key === picked[tab]) $('detail').innerHTML = `<h3>${name}</h3><p>${why}</p><div class="eq">${eq}</div>`;
  }
  const { K, E } = D.one, Rt = E.R.map((r, i) => [...r, E.t[i]]);
  if (tab === ONE) $('full').innerHTML = `<h3>All steps in one matrix</h3><p>World point in, pixel out, after dividing by the third row.</p><div class="eq"><span>P = K [R | t] =</span> ${mat(cm.mul(K, Rt), 2)}</div>`;
  if (tab === LENS) $('full').innerHTML = '<p>Distortion is not linear, so no single matrix can do every step any more. Straight lines in the world can become curves in the image.</p>';
  if (tab === TWO) {
    const big = D.ep && Math.max(...D.ep.F.flat().map(Math.abs));
    $('full').innerHTML = D.ep ? `<h3>Essential and fundamental matrices</h3><div class="eq"><span>E = [t]<sub>×</sub> R =</span> ${mat(D.ep.E)}</div><div class="eq"><span>F = K<sup>−T</sup> E K<sup>−1</sup> ∝</span> ${mat(D.ep.F.map(r => r.map(v => v / big)), 5)}</div><p>F has no fixed scale, so its largest entry is shown as 1. For matching pixels without error, p<sub>2</sub><sup>T</sup> F p<sub>1</sub> = 0.</p>`
      : '<p>Both cameras are in the same place, so E and F are zero and depth cannot be recovered.</p>';
  }
}
$('copy').onclick = async () => {
  const D = solve(), { one, two } = D, n = v => String(+v.toFixed(10)), arr = M => '[' + M.map(r => '[' + r.map(n).join(', ') + ']').join(', ') + ']';
  const vec = v => '[' + v.map(n).join(', ') + ']', expect = p => p ? `  # expected: ${p.map(v => v.toFixed(3)).join(', ')}` : '  # the point is behind this camera, so this has no meaning';
  let code = `import numpy as np\nimport cv2\n\nK = np.array(${arr(one.K)}, dtype=float)\nR = np.array(${arr(one.E.R)}, dtype=float)\nt = np.array(${vec(one.E.t)}, dtype=float)\npoint = np.array([[${vec(one.P)}]], dtype=float)\n`;
  if (tab === LENS) code += `dist = np.array(${vec([S.k1, S.k2, S.p1, S.p2, S.k3])}, dtype=float)  # k1, k2, p1, p2, k3\n`;
  const dist = tab === LENS ? 'dist' : 'None';
  code += `\npixel, _ = cv2.projectPoints(point, cv2.Rodrigues(R)[0], t, K, ${dist})\nprint(pixel.ravel())${expect(one.pixel)}\n`;
  if (tab === TWO) {
    code += `\n# Camera 2\nR2 = np.array(${arr(two.E.R)}, dtype=float)\nt2 = np.array(${vec(two.E.t)}, dtype=float)\npixel2, _ = cv2.projectPoints(point, cv2.Rodrigues(R2)[0], t2, K, None)\nprint(pixel2.ravel())${expect(two.pixel)}\n`;
    if (D.ep) code += `\n# Triangulate from the two pixels\nP1 = K @ np.column_stack([R, t])\nP2 = K @ np.column_stack([R2, t2])\nX = cv2.triangulatePoints(P1, P2, pixel.reshape(2, 1), pixel2.reshape(2, 1)).ravel()\nprint(X[:3] / X[3])  # expected: ${one.P.map(v => v.toFixed(3)).join(', ')}\n`;
  }
  let ok = true;
  try { await navigator.clipboard.writeText(code); } catch { ok = false; }
  const label = $('copy').lastElementChild;
  label.textContent = ok ? 'Copied' : 'Copying was blocked';
  setTimeout(() => { label.textContent = 'Copy as OpenCV code'; }, 1800);
};

// ---------- One render for everything ----------
let queued = false;
function queue() { if (!queued) { queued = true; requestAnimationFrame(render); } }
function note(D) {
  const { one } = D, p = one.pixel;
  if (tab === TWO && !one.inside && p) {
    if (!D.two.pixel) return 'The chosen point is behind camera 2, so it has no second pixel.';
    if (!D.ep) return 'Both cameras are in the same place, so there is no epipolar line and no depth.';
    if (!one.visible) return 'The chosen point is outside image 1.';
    if (!cm.inImage(D.seen)) return `The chosen point lands at ${pix(D.seen)}, outside image 2.`;
    return 'Click a corner in either image. Its match lies on the green line in the other one.';
  }
  return one.inside ? 'The camera is inside the object, so its faces are not drawn.'
    : !p ? 'The chosen point is behind the camera, so it has no pixel.'
    : one.beyond ? 'The chosen point is past the fold in this lens, so it has no real pixel.'
    : one.reach?.folds ? 'These values fold the image back on itself. The dark area is where the lens model stops making sense.'
    : !one.visible ? `The chosen point lands at ${pix(p)}, outside the image.`
    : one.hidden ? 'The chosen point is hidden behind the object. The hollow marker shows where it would land.'
    : 'Click near a corner of the object to follow that point.';
}
function render() {
  queued = false;
  const D = solve(), [h, v] = cm.fieldOfView(S);
  drawImages(D); scene3d?.imageChanged(); drawMath(D); syncControls(); scene3d?.update(D, S, picked[tab], tab);
  const { one } = D, cell = (name, value) => `<span>${name}<b>${value}</b></span>`;
  $('status').innerHTML = cell(tab === TWO ? 'Camera 1' : 'Camera', `${tup(one.C, 2)} m`) + cell('Yaw, pitch, roll', [S.yaw, S.pitch, S.roll].map(a => fmt(a, 1) + '°').join(', '))
    + cell(tab === LENS ? 'Field of view without distortion' : 'Field of view', `${fmt(h, 1)}° × ${fmt(v, 1)}°`) + cell('Point depth', `${fmt(one.cam[2], 2)} m`) + cell('Distance to point', `${fmt(Math.hypot(...one.cam), 2)} m`);
  $('image-note').textContent = note(D);
  checkTasks();
}
const TITLES = { [ONE]: ['Camera image'], [LENS]: ['Through the lens', 'Without distortion'], [TWO]: ['Camera 1 image', 'Camera 2 image'] };
const INTRO = {
  [ONE]: 'Move the camera or change its lens, and follow one point from the world to a pixel.',
  [LENS]: 'Bend the image with the five lens coefficients, and compare it with a perfect lens.',
  [TWO]: 'Add a second camera, and see how two images give back the depth that one image loses.',
};
function openTab(keep) {
  const name = location.hash.slice(1), n = LESSONS.findIndex((_, i) => `lesson-${i + 1}` === name);
  tab = n >= 0 ? LESSONS[n].tab : TABS.find(t => t === name) ?? ONE;
  if (n !== lesson || (n >= 0 && !keep)) openLesson(n, keep);
  document.body.dataset.tab = tab;
  document.querySelectorAll('header nav a').forEach(a => a.hash === '#' + tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.querySelectorAll('.group').forEach(f => { f.hidden = !!f.dataset.tab && f.dataset.tab !== tab; });
  $('preset').innerHTML = '<option value="">Custom</option>' + Object.keys(PRESETS[tab]).map(n => `<option>${n}</option>`).join('');
  $('image-title').textContent = TITLES[tab][0]; $('image2-title').textContent = TITLES[tab][1] ?? ''; $('intro').textContent = INTRO[tab];
  buildStages(); queue();
}
addEventListener('hashchange', () => openTab());

// ---------- Lessons ----------
const SAVED = 'camera-explorer-lessons';
let lesson = -1, ticks = [], solved = false, finished = [], last = 0;
try { ({ finished = [], last = 0 } = JSON.parse(localStorage.getItem(SAVED)) ?? {}); } catch { /* storage may be blocked */ }
const save = () => { try { localStorage.setItem(SAVED, JSON.stringify({ finished, last })); } catch { /* fine without it */ } };

/** Show lesson n, or none for -1. keep leaves the student's settings and ticks as they are. */
function openLesson(n, keep) {
  lesson = n;
  $('lesson').hidden = n < 0; $('lessons').setAttribute('aria-pressed', n >= 0); document.body.toggleAttribute('data-lesson', n >= 0);
  if (n < 0) return;
  const L = LESSONS[n]; last = n; save();
  if (!keep) {
    ticks = []; solved = false; picked[L.tab] = L.step;
    set({ ...DEFAULTS, ...L.setup }); commit(); scene3d?.setView('home', solve());
  }
  $('lesson').innerHTML = `<div class="bar">
      <h2 id="lesson-title" tabindex="-1">Lesson ${n + 1}: ${L.title}</h2>
      <nav aria-label="Lessons">${LESSONS.map((x, i) => `<a href="#lesson-${i + 1}" title="${x.title}" aria-label="Lesson ${i + 1}: ${x.title}"${i === n ? ' aria-current="step"' : ''}>${i + 1}</a>`).join('')}</nav>
      <button id="lesson-again">Start again</button><button id="lesson-close">Close</button>
    </div>
    <div class="cols">
      <p>${L.text}</p>
      <div><h3>Try it</h3><ul>${L.tasks.map(([t]) => `<li><span class="tick"></span><span>${t}</span></li>`).join('')}</ul></div>
      <form id="quiz"><h3 id="ask">${L.ask.text}</h3>
        ${L.ask.choices ? `<div class="choices" role="group" aria-labelledby="ask">${L.ask.choices.map((c, i) => `<button type="button" data-choice="${i}">${c}</button>`).join('')}</div>`
          : `<div class="typed"><input id="answer" type="text" inputmode="decimal" autocomplete="off" aria-labelledby="ask"><span>${L.ask.unit}</span><button>Check</button></div>`}
        <p id="feedback" role="status"></p>
      </form>
    </div>`;
  if (solved) judge(true);
}
/** Tasks stay ticked once done, so later tasks can change the same settings. */
function checkTasks() {
  if (lesson < 0) return;
  const L = LESSONS[lesson];
  document.querySelectorAll('#lesson li').forEach((li, i) => {
    ticks[i] ||= !!L.tasks[i][1](S, picked[tab]);
    li.classList.toggle('done', ticks[i]); li.firstChild.setAttribute('aria-label', ticks[i] ? 'Done:' : 'To do:');
  });
  if (solved && L.tasks.every((_, i) => ticks[i]) && !finished[lesson]) { finished[lesson] = true; save(); }
  document.querySelectorAll('#lesson nav a').forEach((a, i) => a.classList.toggle('done', !!finished[i]));
  const all = LESSONS.every((_, i) => finished[i]), left = solved && !L.tasks.every((_, i) => ticks[i]);
  if (solved) $('feedback').innerHTML = `${L.ask.why} ${left ? 'Finish the tasks to complete the lesson.' : lesson + 1 < LESSONS.length ? `<a href="#lesson-${lesson + 2}">Go to lesson ${lesson + 2}</a>` : all ? 'You have completed all 8 lessons.' : 'This is the last lesson. The numbers above show which ones are left.'}`;
}
function judge(ok, button) {
  const { ask } = LESSONS[lesson];
  solved ||= ok;
  $('feedback').className = ok ? 'good' : 'bad'; $('feedback').textContent = ok ? ask.why : ask.hint;
  document.querySelectorAll('[data-choice]').forEach((b, i) => { b.classList.toggle('good', solved && i === ask.right); b.classList.toggle('bad', !ok && b === button); b.disabled = solved; });
  queue();
}
$('lesson').addEventListener('click', e => {
  if (e.target.dataset.choice) judge(+e.target.dataset.choice === LESSONS[lesson].ask.right, e.target);
  if (e.target.id === 'lesson-again') { openLesson(lesson); buildStages(); queue(); }
  if (e.target.id === 'lesson-close') location.hash = tab;
});
$('lesson').addEventListener('submit', e => {
  e.preventDefault();
  if (solved || !$('answer')) return;
  const text = $('answer').value.trim().replace('−', '-').replace(',', '.'), v = Number(text), { ask } = LESSONS[lesson];
  if (!text || !Number.isFinite(v)) { $('feedback').className = 'bad'; $('feedback').textContent = 'Type a number first.'; return; }
  judge(Math.abs(v - ask.answer) <= ask.tol);
});
$('lessons').onclick = () => { location.hash = lesson >= 0 ? tab : `lesson-${Math.min(LESSONS.length, last + 1)}`; };

// A page update keeps the student's work.
const hot = window.claude?.hot;
hot?.snapshot(() => ({ S, picked, past: past.slice(-50), ticks, solved, typed: $('answer')?.value }));
const start = d => {
  if (d?.S) { S = { ...DEFAULTS, ...d.S }; picked = { ...picked, ...d.picked }; past = d.past ?? []; committed = JSON.stringify(S); }
  ticks = d?.ticks ?? ticks; solved = !!d?.solved;
  openTab(!!d?.S);
  if (d?.typed && $('answer')) $('answer').value = d.typed;
};
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
document.fonts?.ready.then(queue);
const imageSize = new ResizeObserver(queue);
imageSize.observe($('image'));
imageSize.observe($('image2'));

// The 3D library loads last, so the image and the math work even without it.
import('./scene.js').then(m => {
  scene3d = m.createScene({
    canvas: $('scene-canvas'), labels: $('labels'), images: [$('image'), $('image2')], objects: OBJECTS,
    onMove: p => set(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, clampTo(k, v)]))), onDone: commit,
  });
  $('scene-msg').textContent = '';
  for (const mode of ['translate', 'rotate']) $('mode-' + mode).onclick = () => {
    scene3d.setMode(mode);
    for (const x of ['translate', 'rotate']) $('mode-' + x).setAttribute('aria-pressed', x === mode);
  };
  for (const v of ['home', 'top', 'side']) $('view-' + v).onclick = () => scene3d.setView(v, solve());
  queue();
}).catch(err => {
  console.error(err);
  $('scene-msg').textContent = 'The 3D view could not start. It needs a browser with WebGL turned on. The camera image, controls and math still work.';
});
