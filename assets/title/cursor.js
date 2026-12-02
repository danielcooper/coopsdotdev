// Spinning, Gouraud-shaded triangle cursor rendered at low resolution.
import * as THREE from 'three';
import { ps1, makeSnap } from './ps1.js';

function prism() {
  const A = [0.55, 0], B = [-0.4, 0.46], C = [-0.4, -0.46], d = 0.13;
  const cA = [1, 0.95, 0.4], cB = [1, 0.18, 0.2], cC = [0.2, 0.4, 1];
  const pos = [], col = [];
  const v = (p, z) => [p[0], p[1], z];
  const dim = (c, f) => c.map((x) => x * f);
  const tri = (...pts) => { for (let i = 0; i < 6; i += 2) { pos.push(...pts[i]); col.push(...pts[i + 1]); } };
  tri(v(A, d), cA, v(B, d), cB, v(C, d), cC);
  tri(v(A, -d), dim(cA, 0.55), v(C, -d), dim(cC, 0.55), v(B, -d), dim(cB, 0.55));
  const side = (p, q, cp, cq, f) => {
    tri(v(p, d), dim(cp, f), v(p, -d), dim(cp, f * 0.75), v(q, d), dim(cq, f));
    tri(v(q, d), dim(cq, f), v(p, -d), dim(cp, f * 0.75), v(q, -d), dim(cq, f * 0.75));
  };
  side(A, B, cA, cB, 0.8);
  side(B, C, cB, cC, 0.45);
  side(C, A, cC, cA, 0.8);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

export function createCursor(canvas, { reduceMotion }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);

  const snap = makeSnap(8, 8);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
  camera.position.z = 3.3;
  const mesh = new THREE.Mesh(
    prism(),
    ps1(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), snap, { levels: 15 }),
  );
  scene.add(mesh);

  let res = 0;
  let confirmAt = -Infinity;
  const start = performance.now();

  function draw(now) {
    const t = (now - start) / 1000;
    const c = Math.min(1, (now - confirmAt) / 380);
    const confirming = c < 1;
    mesh.rotation.x = reduceMotion ? 0.6 : t * 2.4 + (confirming ? c * 12 : 0);
    mesh.position.x = reduceMotion ? 0 : Math.sin(t * 6) * 0.06 + (confirming ? Math.sin(c * Math.PI) * 0.35 : 0);
    renderer.render(scene, camera);
  }

  function resize(cssSize) {
    // Match the scene's chunky pixels (240 lines tall), at double density so the shape reads.
    const n = Math.max(12, Math.round((cssSize / (innerHeight / 240)) * 2));
    if (n === res) return;
    res = n;
    renderer.setSize(n, n, false);
    snap.value.set(n / 2, n / 2);
    if (reduceMotion) draw(performance.now());
  }

  let active = true;
  if (!reduceMotion) {
    let last = 0;
    (function loop(now) {
      if (active && now - last >= 1000 / 30) { last = now; draw(now); }
      requestAnimationFrame(loop);
    })(0);
  }

  return {
    resize,
    confirm() { confirmAt = performance.now(); },
    setActive(on) { active = on; }, // pause rendering while offscreen
  };
}
