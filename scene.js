import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { anglesFromR, WIDTH, HEIGHT } from './camera-math.js';

// Directions to look from; the distance fits both the camera and the object.
const VIEWS = { home: [0.59, -0.71, 0.38], top: [0, -0.001, 1], side: [1, 0, 0.03] };

export function createScene({ canvas, labels, images, objects, onMove, onDone }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  eye.up.set(0, 0, 1);
  const css = name => { labels.style.color = `var(--${name})`; const c = getComputedStyle(labels).color; labels.style.color = ''; return new THREE.Color().setStyle(c); };

  const V = a => new THREE.Vector3(...a);
  const line = (name, dashed) => {
    const mat = dashed ? new THREE.LineDashedMaterial({ dashSize: 0.12, gapSize: 0.08 }) : new THREE.LineBasicMaterial();
    const l = new THREE.LineSegments(new THREE.BufferGeometry(), mat);
    l.frustumCulled = false; l.userData.css = name; scene.add(l); return l;
  };
  const setLine = (l, pts) => {
    l.visible = pts.length > 0;
    l.geometry.dispose(); l.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    if (l.material.isLineDashedMaterial) l.computeLineDistances();
  };

  // Ground grid and axes
  const grid = line('grid'), gp = [];
  for (let i = -10; i <= 10; i++) gp.push(V([i, -10, 0]), V([i, 10, 0]), V([-10, i, 0]), V([10, i, 0]));
  setLine(grid, gp);
  const major = line('major'), mp = [];
  for (const i of [-10, -5, 0, 5, 10]) mp.push(V([i, -10, 0.002]), V([i, 10, 0.002]), V([-10, i, 0.002]), V([10, i, 0.002]));
  setLine(major, mp);
  const arrow = name => { const a = new THREE.ArrowHelper(V([1, 0, 0]), V([0, 0, 0]), 1, 0xffffff, 0.16, 0.09); a.userData.css = name; scene.add(a); return a; };
  const worldAxes = ['x', 'y', 'z'].map(arrow);
  worldAxes.forEach((a, i) => { a.setDirection(V([+(i === 0), +(i === 1), +(i === 2)])); a.setLength(1.6, 0.18, 0.1); });

  // Objects share the image's face data
  const meshes = Object.fromEntries(Object.entries(objects).map(([key, o]) => {
    const group = new THREE.Group();
    for (const [ids, color] of o.faces) {
      const pts = ids.map(i => V(o.verts[i])), tri = [];
      for (let i = 1; i < pts.length - 1; i++) tri.push(pts[0], pts[i], pts[i + 1]);
      group.add(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(tri), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
      if (o.solid) group.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#0b1020' })));
    }
    scene.add(group); return [key, group];
  }));

  const dot = (r, name) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshBasicMaterial()); m.userData.css = name; scene.add(m); return m; };
  // Labels are HTML so they stay sharp and follow the theme
  const allTags = [];
  const tag = (text, color) => { const s = document.createElement('span'); s.textContent = text; s.style.color = `var(--${color})`; labels.append(s); const t = { s, at: new THREE.Vector3(), dx: 7, dy: -22, show: true }; allTags.push(t); return t; };
  const tags = { wx: tag('X', 'x'), wy: tag('Y', 'y'), wz: tag('Z', 'z'), pt: tag('point', 'point') };
  tags.wx.at.set(1.8, 0, 0); tags.wy.at.set(0, 1.8, 0); tags.wz.at.set(0, 0, 2.45);
  worldAxes[2].setLength(2.3, 0.18, 0.1); worldAxes[0].setLength(1.65, 0.18, 0.1); worldAxes[1].setLength(1.65, 0.18, 0.1);

  /** One drawn camera: centre, axes, view pyramid, and its live image on the plane at depth 1. */
  function rig(image, color) {
    const parts = new THREE.Group(); scene.add(parts);
    const own = o => { parts.add(o); return o; };
    const texture = new THREE.CanvasTexture(image);
    texture.colorSpace = THREE.SRGBColorSpace; texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const plane = own(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })));
    plane.frustumCulled = false;
    const frustum = own(line(color)), ray = own(line('point', true)), centre = own(dot(0.08, color)), hitDot = own(dot(0.045, 'point'));
    const axes = ['x', 'y', 'z'].map(n => own(arrow(n))), names = ['x', 'y', 'z'].map(n => tag(n, n)), title = tag('camera', color);
    Object.assign(title, { dx: -98, dy: -8 });
    // A simple camera body behind the centre, so the lens sits at the origin
    const body = own(new THREE.Group()), block = (geo, z, name) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial()); m.position.z = z; m.userData.css = name; body.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 40), new THREE.LineBasicMaterial()); e.position.z = z; e.userData.css = 'scene'; body.add(e);
    };
    block(new THREE.BoxGeometry(0.46, 0.32, 0.3), -0.32, 'body');
    block(new THREE.CylinderGeometry(0.11, 0.13, 0.17, 24).rotateX(Math.PI / 2), -0.085, color);
    return {
      texture, parts, title,
      show(on) { parts.visible = on; for (const t of [...names, title]) t.show = on; },
      update(view, S, pixel, end) {
        const R = view.E.R, C = V(view.C);
        const at = (x, y, z) => new THREE.Vector3(...[0, 1, 2].map(i => view.C[i] + R[0][i] * x + R[1][i] * y + R[2][i] * z));
        // Pixel edges sit half a pixel outside the pixel centres
        const edge = (u, v) => at((u - S.cx) / S.fx, (v - S.cy) / S.fy, 1);
        const q = [edge(-0.5, -0.5), edge(WIDTH - 0.5, -0.5), edge(WIDTH - 0.5, HEIGHT - 0.5), edge(-0.5, HEIGHT - 0.5)];
        q.forEach((p, i) => geo.attributes.position.setXYZ(i, p.x, p.y, p.z));
        geo.attributes.position.needsUpdate = true;
        setLine(frustum, q.flatMap((p, i) => [C, p, p, q[(i + 1) % 4]]));
        body.position.copy(C); body.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(R[0]), V(R[1]), V(R[2])));
        centre.position.copy(C); title.at.copy(C);
        axes.forEach((a, i) => { const len = i === 2 ? 1.5 : 0.8; a.position.copy(C); a.setDirection(V(R[i])); a.setLength(len, 0.13, 0.08); names[i].at.copy(at(...[0, 1, 2].map(j => i === j ? len + 0.09 : 0))); });
        const hit = pixel && edge(...pixel);
        hitDot.visible = !!hit; if (hit) hitDot.position.copy(hit);
        setLine(ray, hit ? [C, end && view.cam[2] >= 1 ? end : hit] : []);
        return { C, at, edge, hit, corner: q[0] };
      },
    };
  }
  const first = rig(images[0], 'link'), second = rig(images[1], 'second');
  const path = line('point'), baseline = line('epi'), pDot = dot(0.085, 'point'), foundDot = dot(0.085, 'epi');
  const triangle = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.22, depthWrite: false }));
  triangle.userData.css = 'epi'; triangle.frustumCulled = false; scene.add(triangle);

  // Interaction
  const orbit = new OrbitControls(eye, canvas);
  orbit.minDistance = 2; orbit.maxDistance = 45;
  const handle = new THREE.Object3D(); scene.add(handle);
  const gizmo = new TransformControls(eye, canvas);
  gizmo.setSize(1.1); gizmo.attach(handle); scene.add(gizmo.getHelper());
  let state = null, dragging = false;
  gizmo.addEventListener('dragging-changed', e => { dragging = e.value; orbit.enabled = !e.value; if (!e.value) onDone(); });
  gizmo.addEventListener('objectChange', () => {
    if (gizmo.mode === 'translate') onMove({ X: handle.position.x, Y: handle.position.y, Z: handle.position.z });
    else {
      const e = new THREE.Matrix4().makeRotationFromQuaternion(handle.quaternion).elements;
      onMove(anglesFromR([[e[0], e[1], e[2]], [e[4], e[5], e[6]], [e[8], e[9], e[10]]], state?.yaw));
    }
  });
  gizmo.addEventListener('change', draw); orbit.addEventListener('change', draw);

  function draw() {
    renderer.render(scene, eye);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const t of allTags) {
      const p = t.at.clone().project(eye), ok = t.show && p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
      t.s.style.display = ok ? '' : 'none';
      if (ok) t.s.style.transform = `translate(${Math.max(4, (p.x + 1) / 2 * w + t.dx)}px,${(1 - p.y) / 2 * h + t.dy}px)`;
    }
  }
  function theme() {
    scene.background = css('scene');
    scene.traverse(o => {
      const c = o.userData.css; if (!c) return;
      if (o.setColor) o.setColor(css(c)); else o.material.color.copy(css(c));
    });
    draw();
  }
  function setView(name, D) {
    const C = V(D?.one.C ?? [0, -5, 1]), centre = V([0, 0, 1]);
    const away = Math.min(44, (name === 'top' ? 1.4 : 1) * (3.6 + 1.35 * C.distanceTo(centre)));
    orbit.target.copy(C).add(centre).multiplyScalar(0.5);
    eye.position.copy(orbit.target).addScaledVector(V(VIEWS[name]).normalize(), away);
    orbit.update(); draw();
  }

  function update(D, S, step, tab) {
    state = S;
    const { one, two } = D, R = one.E.R, C = V(one.C), P = V(one.P), pair = tab === 'two-cameras';
    for (const k in meshes) meshes[k].visible = k === S.object;
    pDot.position.copy(P); tags.pt.at.copy(P);

    // With measured pixels the rays go to the triangulated point, otherwise to the true one
    const target = pair && D.found ? V(D.found.point) : P;
    const straight = tab === 'lens-distortion' ? two.pixel : one.pixel;
    const a = first.update(one, S, straight, target);
    first.title.s.textContent = pair ? 'camera 1' : 'camera';
    second.show(pair);
    const b = pair ? second.update(two, S, D.seen, target) : null;
    if (b) { second.title.s.textContent = 'camera 2'; Object.assign(second.title, { dx: 8, dy: 6 }); }

    const linked = pair && !!D.ep;
    setLine(baseline, linked ? [a.C, b.C] : []);
    triangle.visible = linked && !!one.pixel && !!two.pixel;
    if (triangle.visible) { triangle.geometry.dispose(); triangle.geometry = new THREE.BufferGeometry().setFromPoints([a.C, b.C, P]); }
    foundDot.visible = pair && !!D.found && S.err !== 0;
    if (foundDot.visible) foundDot.position.copy(target);

    const legs = pts => pts.slice(1).flatMap((p, i) => [pts[i], p]);
    const axesTo = (r, c) => legs([r.C, r.at(0, 0, c[2]), r.at(c[0], 0, c[2]), P]);
    const fromCorner = (r, p) => p && p[0] >= -0.5 && p[0] < WIDTH && p[1] >= -0.5 && p[1] < HEIGHT ? legs([r.corner, r.edge(p[0], -0.5), r.edge(...p)]) : [];
    const paths = {
      world: () => legs([V([0, 0, 0]), V([one.P[0], 0, 0]), V([one.P[0], one.P[1], 0]), P]),
      cam: () => axesTo(a, one.cam),
      cam2: () => axesTo(b, two.cam),
      plane: () => one.plane ? legs([a.at(0, 0, 1), a.at(one.plane[0], 0, 1), a.at(...one.plane, 1)]) : [],
      bent: () => one.bent ? legs([a.at(...one.plane, 1), a.at(...one.bent, 1)]) : [],
      pixel: () => fromCorner(a, one.pixel),
      pixel2: () => fromCorner(b, D.seen),
    };
    setLine(path, paths[step]?.() ?? []);
    if (!dragging) {
      handle.position.copy(C);
      handle.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(R[0]), V(R[1]), V(R[2])));
    } else if (gizmo.mode === 'translate') handle.position.copy(C);
    draw();
  }

  const size = new ResizeObserver(() => {
    const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); eye.aspect = w / h;
    eye.fov = w < h * 1.25 ? 52 : 40; eye.updateProjectionMatrix(); draw();
  });
  size.observe(canvas.parentElement);
  const onTheme = new MutationObserver(theme);
  onTheme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);
  setView('home'); theme();

  return {
    update, setView,
    imageChanged() { first.texture.needsUpdate = second.texture.needsUpdate = true; },
    setMode(m) { gizmo.setMode(m); gizmo.setSpace(m === 'rotate' ? 'local' : 'world'); draw(); },
  };
}
