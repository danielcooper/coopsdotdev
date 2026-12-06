// Title-screen background: a low-poly guy walks to his desk and gets to work.
// Everything is built in code (no model files) and rendered at 240 lines tall.
import * as THREE from 'three';
import { ps1, makeSnap } from './ps1.js';

const BASE_H = 240;
const FPS = 30;

// ---------------------------------------------------------------- helpers

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = rng(1337);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (t, a, b) => smooth((t - a) / (b - a));
const bump = (t, a, b, r) => ramp(t, a, a + r) * (1 - ramp(t, b - r, b));
const TAU = Math.PI * 2;

function shade(hex, f) {
  const c = (s) => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * f)));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

const px = (g, x, y, style) => { g.fillStyle = style; g.fillRect(x, y, 1, 1); };

function noiseTex(hex, amount = 0.1, size = 16, repeat) {
  return canvasTexture(size, size, (g) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) px(g, x, y, shade(hex, 1 + (R() - 0.5) * 2 * amount));
  }, repeat);
}

// ---------------------------------------------------------------- scene

export function startScene(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(1);

  const params = new URLSearchParams(location.search);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const snap = makeSnap();
  const lambert = (opts) => ps1(new THREE.MeshLambertMaterial(opts), snap);
  const basic = (opts) => ps1(new THREE.MeshBasicMaterial(opts), snap);
  const solid = (hex, amount = 0.08) => lambert({ map: noiseTex(hex, amount) });
  const box = (parent, w, h, d, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const FOG = 0x0a0818;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(FOG);
  scene.fog = new THREE.Fog(FOG, 4.5, 11);
  const camera = new THREE.PerspectiveCamera(50, 4 / 3, 0.1, 40);

  // --- lights: moonlight through the window, a warm desk lamp, the monitor glow
  const hemi = new THREE.HemisphereLight(0x5a64a8, 0x1c1424, 1.1);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x8fa6ff, 1.3);
  moon.position.set(2.5, 3.5, -5);
  moon.target.position.set(0.6, 0, -0.8);
  scene.add(moon, moon.target);
  const fill = new THREE.DirectionalLight(0x6a5878, 0.6);
  fill.position.set(-3, 2.5, 4);
  scene.add(fill);
  const lamp = new THREE.PointLight(0xffa850, 3.2, 5, 1.1);
  lamp.position.set(0.62, 1.12, -2.35);
  scene.add(lamp);
  const glow = new THREE.PointLight(0x4dffc8, 1.8, 2.6, 1);
  glow.position.set(1.2, 1.0, -1.95);
  scene.add(glow);

  // --- room
  const floorTex = canvasTexture(32, 32, (g) => {
    const tones = [0x6b4428, 0x5c3a22, 0x744b2c, 0x633f25];
    for (let row = 0; row < 4; row++) {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 32; x++) {
        px(g, x, row * 8 + y, shade(tones[row], 0.9 + R() * 0.2 - (y === 7 ? 0.35 : 0)));
      }
      g.fillStyle = shade(tones[row], 0.55);
      g.fillRect((row * 13 + 5) % 32, row * 8, 1, 8);
    }
  }, [6, 6]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12, 12, 12), lambert({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = 0.5;
  scene.add(floor);

  const wallTex = canvasTexture(16, 16, (g) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const stripe = x % 8 === 0 ? 0.82 : x % 8 === 4 ? 0.93 : 1;
      px(g, x, y, shade(0x4a4062, stripe * (0.95 + R() * 0.1)));
    }
  }, [8, 2.2]);
  const wallMat = lambert({ map: wallTex });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(12, 3.2, 12, 4), wallMat);
  backWall.position.set(0, 1.6, -2.9);
  scene.add(backWall);
  const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.2, 6, 4), wallMat);
  sideWall.rotation.y = -Math.PI / 2;
  sideWall.position.set(3.1, 1.6, 0.1);
  scene.add(sideWall);
  const trim = solid(0xcfc6b4, 0.05);
  box(scene, 12, 0.12, 0.03, trim, 0, 0.06, -2.88);
  box(scene, 0.03, 0.12, 6, trim, 3.08, 0.06, 0.1);

  // window: one skyline under four skies. (R is consumed in the same order as the
  // original night sky, so the rest of the room's textures come out unchanged.)
  const stars = Array.from({ length: 14 }, () => [Math.floor(R() * 32), Math.floor(R() * 14)]);
  const skyline = [];
  for (let x = 0, b = 0; x < 32; x += 3 + b) {
    b = Math.floor(R() * 3);
    const h = 4 + Math.floor(R() * 7);
    const windows = [];
    for (let wy = 24 - h + 1; wy < 23; wy += 2) for (let wx = x + 1; wx < x + 2 + b; wx += 2) windows.push([wx, wy, R()]);
    skyline.push({ x, w: 3 + b, h, windows });
  }
  const mixHex = (a, b, k) => {
    const c = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
    return `rgb(${c(16)},${c(8)},${c(0)})`;
  };
  const SKIES = {
    dawn: { row: (y) => (y < 12 ? mixHex(0x2a2a6a, 0xc86a8a, y / 12) : mixHex(0xc86a8a, 0xffb070, (y - 12) / 11)), stars: 4, sun: [8, 19, 3, '#ffe2a0'], city: '#2a1a3a', lit: 0.12, glass: '#ffd36a' },
    day: { row: (y) => mixHex(0x3f86dc, 0xb4dcff, y / 23), sun: [25, 4, 2, '#fff6c0'], clouds: true, city: '#5e6c88', lit: 0.3, glass: '#b8d4f0' },
    dusk: { row: (y) => (y < 12 ? mixHex(0x24164c, 0xa83a5a, y / 12) : mixHex(0xa83a5a, 0xff8a3a, (y - 12) / 11)), stars: 3, sun: [21, 19, 3, '#ff6a3a'], city: '#1a0e24', lit: 0.45, glass: '#ffd36a' },
    night: { row: (y) => shade(0x0d1848, 1 + (y / 24) * 0.9), stars: 14, moon: true, city: '#070a1e', lit: 0.35, glass: '#ffd36a' },
  };
  const skyTextures = {};
  for (const [kind, S] of Object.entries(SKIES)) {
    skyTextures[kind] = canvasTexture(32, 24, (g) => {
      for (let y = 0; y < 24; y++) { g.fillStyle = S.row(y); g.fillRect(0, y, 32, 1); }
      for (const [x, y] of stars.slice(0, S.stars || 0)) px(g, x, y, '#cfd8ff');
      if (S.moon) {
        g.fillStyle = '#f4f0d0'; g.fillRect(23, 4, 4, 4); g.fillRect(22, 5, 6, 2);
        g.fillStyle = '#0d1848'; g.fillRect(25, 4, 2, 2);
      }
      if (S.sun) {
        const [cx, cy, r, c] = S.sun;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + 1) px(g, cx + dx, cy + dy, c);
      }
      if (S.clouds) {
        g.fillStyle = '#ffffff';
        for (const [cx, cy, w] of [[3, 5, 7], [13, 9, 8], [21, 12, 5]]) { g.fillRect(cx, cy, w, 2); g.fillRect(cx + 2, cy - 1, w - 4, 1); }
      }
      for (const b of skyline) {
        g.fillStyle = S.city;
        g.fillRect(b.x, 24 - b.h, b.w, b.h);
        for (const [wx, wy, r] of b.windows) if (r < S.lit) px(g, wx, wy, S.glass);
      }
    });
  }
  // two layers so one sky can fade into the next
  const skyBack = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.85), basic({ map: skyTextures.night, fog: false }));
  skyBack.position.set(1.2, 1.78, -2.895);
  const skyFront = new THREE.Mesh(skyBack.geometry, basic({ map: skyTextures.night, fog: false, transparent: true, opacity: 0 }));
  skyFront.position.set(1.2, 1.78, -2.893);
  scene.add(skyBack, skyFront);

  // wall clock, between the poster and the window (tap it to change the time of day)
  const clock = new THREE.Group();
  clock.position.set(0.3, 2.0, -2.9);
  scene.add(clock);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12), solid(0x24242c, 0.1));
  rim.rotation.x = Math.PI / 2;
  rim.position.z = 0.025;
  clock.add(rim);
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), lambert({ map: canvasTexture(32, 32, (g) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) px(g, x, y, shade(0xe8e0c8, 0.96 + R() * 0.08));
    g.fillStyle = '#2a2a30';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const big = i % 3 === 0 ? 2 : 1;
      g.fillRect(Math.round(15.5 + Math.sin(a) * 12.5 - big / 2), Math.round(15.5 - Math.cos(a) * 12.5 - big / 2), big, big);
    }
  }) }));
  clockFace.position.z = 0.051;
  clock.add(clockFace);
  const handMat = solid(0x1c1c24, 0.05);
  const hand = (len, w, mat, z) => {
    const g = new THREE.Group();
    g.position.z = z;
    clock.add(g);
    box(g, w, len, 0.006, mat, 0, len / 2 - 0.02, 0);
    return g;
  };
  const hourHand = hand(0.1, 0.024, handMat, 0.056);
  const minuteHand = hand(0.14, 0.016, handMat, 0.063);
  const secondHand = hand(0.15, 0.008, basic({ color: 0xd03030 }), 0.07);
  box(clock, 0.026, 0.026, 0.01, handMat, 0, 0, 0.076);
  const clockHit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
  clock.add(clockHit);
  const frameMat = solid(0xd8d0c0, 0.05);
  box(scene, 1.22, 0.07, 0.08, frameMat, 1.2, 2.2, -2.87);
  box(scene, 1.22, 0.07, 0.08, frameMat, 1.2, 1.36, -2.87);
  box(scene, 0.07, 0.85, 0.08, frameMat, 0.62, 1.78, -2.87);
  box(scene, 0.07, 0.85, 0.08, frameMat, 1.78, 1.78, -2.87);
  box(scene, 0.04, 0.85, 0.05, frameMat, 1.2, 1.78, -2.87);
  box(scene, 1.1, 0.04, 0.05, frameMat, 1.2, 1.8, -2.87);
  box(scene, 1.34, 0.04, 0.16, frameMat, 1.2, 1.32, -2.84);

  // poster
  const posterTex = canvasTexture(16, 22, (g) => {
    for (let y = 0; y < 22; y++) { g.fillStyle = shade(0x2a1050, 1 + y * 0.12); g.fillRect(0, y, 16, 1); }
    g.fillStyle = '#ffb347';
    g.fillRect(5, 6, 6, 6);
    g.fillRect(4, 7, 8, 4);
    g.fillStyle = '#ff5e7a';
    for (let y = 9; y < 12; y += 2) g.fillRect(3, y, 10, 1);
    g.fillStyle = '#12082a';
    g.beginPath(); g.moveTo(0, 22); g.lineTo(5, 13); g.lineTo(9, 17); g.lineTo(12, 12); g.lineTo(16, 18); g.lineTo(16, 22); g.fill();
    g.strokeStyle = '#e8e0ff'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, 15, 21);
  });
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.75), lambert({ map: posterTex }));
  poster.position.set(-0.3, 1.62, -2.885);
  scene.add(poster);

  // bookshelf
  const darkWood = solid(0x4a2e1c, 0.1);
  const shelf = new THREE.Group();
  shelf.position.set(-1.65, 0, -2.72);
  scene.add(shelf);
  box(shelf, 0.04, 1.9, 0.32, darkWood, -0.5, 0.95, 0);
  box(shelf, 0.04, 1.9, 0.32, darkWood, 0.5, 0.95, 0);
  box(shelf, 1.04, 1.9, 0.02, darkWood, 0, 0.95, -0.15);
  const bookColours = [0x8c2b2b, 0x2b4f8c, 0x2f7a4a, 0xc29a3a, 0x6a3a7a, 0xd8d0c0, 0x3a3a3a, 0xb85a2a];
  for (const y of [0.04, 0.5, 0.96, 1.42, 1.88]) {
    box(shelf, 1.0, 0.04, 0.3, darkWood, 0, y, 0);
    if (y > 1.8) continue;
    let x = -0.46;
    while (x < 0.4) {
      const w = 0.04 + R() * 0.05;
      const h = 0.26 + R() * 0.12;
      if (R() < 0.12) { x += 0.08; continue; }
      const book = box(shelf, w, h, 0.22, solid(bookColours[Math.floor(R() * bookColours.length)], 0.12), x + w / 2, y + 0.02 + h / 2, 0.02);
      if (R() < 0.15) book.rotation.z = 0.25;
      x += w + 0.005;
    }
  }

  // rug
  const rugTex = canvasTexture(32, 24, (g) => {
    for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x++) {
      const edge = Math.min(x, y, 31 - x, 23 - y);
      const diamond = (Math.abs(x - 16) + Math.abs(y - 12)) % 6 < 2;
      const hex = edge < 2 ? 0x2a2a5a : edge < 3 ? 0xd8b060 : diamond ? 0xd8b060 : 0x8a2a2a;
      px(g, x, y, shade(hex, 0.9 + R() * 0.2));
    }
  });
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6, 4, 3), lambert({ map: rugTex }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(1.0, 0.012, -1.25);
  scene.add(rug);

  // desk
  const deskWood = canvasTexture(32, 8, (g) => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 32; x++) {
      px(g, x, y, shade(0x8a5a34, 0.92 + 0.12 * Math.sin(x * 0.7 + y * 2.1) + R() * 0.06));
    }
  });
  const deskMat = lambert({ map: deskWood });
  const desk = new THREE.Group();
  desk.position.set(1.2, 0, -2.35);
  scene.add(desk);
  box(desk, 1.6, 0.05, 0.7, deskMat, 0, 0.74, 0);
  for (const [x, z] of [[-0.76, -0.31], [-0.76, 0.31]]) box(desk, 0.05, 0.72, 0.05, deskMat, x, 0.36, z);
  box(desk, 0.42, 0.72, 0.66, deskMat, 0.57, 0.36, 0);
  const handle = solid(0xc0c0c0, 0.05);
  for (const y of [0.58, 0.36, 0.14]) {
    box(desk, 0.38, 0.005, 0.01, darkWood, 0.57, y + 0.11, 0.335);
    box(desk, 0.1, 0.02, 0.02, handle, 0.57, y, 0.34);
  }

  // computer
  const beige = solid(0xcfc4a8, 0.06);
  box(desk, 0.22, 0.03, 0.2, beige, 0, 0.78, -0.08);
  box(desk, 0.44, 0.38, 0.4, beige, 0, 0.98, -0.08);
  box(desk, 0.3, 0.28, 0.18, beige, 0, 0.96, -0.36);
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 64;
  screenCanvas.height = 48;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.magFilter = screenTex.minFilter = THREE.NearestFilter;
  screenTex.generateMipmaps = false;
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.27), basic({ map: screenTex }));
  screen.position.set(0, 0.99, 0.125);
  desk.add(screen);
  box(desk, 0.18, 0.4, 0.42, beige, -0.55, 0.21, -0.05); // tower, on the floor under the desk
  box(desk, 0.12, 0.012, 0.004, solid(0x404040), -0.55, 0.33, 0.162);
  box(desk, 0.02, 0.02, 0.004, basic({ color: 0x40ff60 }), -0.59, 0.08, 0.162);
  const keyTex = canvasTexture(24, 8, (g) => {
    g.fillStyle = '#8f8670'; g.fillRect(0, 0, 24, 8);
    for (let y = 1; y < 7; y += 2) for (let x = 1; x < 23; x += 2) px(g, x, y, '#ddd4bc');
    g.fillStyle = '#ddd4bc'; g.fillRect(6, 7, 12, 1);
  });
  const keyboard = box(desk, 0.44, 0.025, 0.15, [beige, beige, lambert({ map: keyTex }), beige, beige, beige], 0, 0.775, 0.22);
  keyboard.rotation.x = 0.05;
  box(desk, 0.06, 0.02, 0.1, beige, 0.33, 0.775, 0.22); // mouse

  // desk clutter: mug, papers, lamp
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 7), solid(0xc23a3a, 0.08));
  mug.position.set(0.45, 0.815, 0.12);
  desk.add(mug);
  const paper = solid(0xeeeeee, 0.03);
  box(desk, 0.21, 0.02, 0.29, paper, -0.32, 0.775, 0.16).rotation.y = 0.2;
  const lampMat = solid(0x2a4a3a, 0.08);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.03, 8), lampMat);
  lampBase.position.set(-0.62, 0.78, 0.0);
  desk.add(lampBase);
  box(desk, 0.025, 0.4, 0.025, lampMat, -0.62, 0.98, 0.0).rotation.x = 0.15;
  const shadeMesh = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.15, 8, 1, true), ps1(new THREE.MeshLambertMaterial({ color: 0x2a4a3a, side: THREE.DoubleSide }), snap));
  shadeMesh.position.set(-0.6, 1.17, 0.06);
  shadeMesh.rotation.x = 0.5;
  desk.add(shadeMesh);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), basic({ color: 0xfff0b0 }));
  bulb.position.set(-0.6, 1.13, 0.08);
  desk.add(bulb);
  const lampHit = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.32), new THREE.MeshBasicMaterial({ visible: false }));
  lampHit.position.set(-0.6, 1.0, 0.03); // tap target around the whole lamp
  desk.add(lampHit);

  // plant
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.28, 7), solid(0xb5633a, 0.1));
  pot.position.set(2.45, 0.14, -2.45);
  scene.add(pot);
  const leafMat = solid(0x2f7a3a, 0.15);
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.55, 4), leafMat);
    const a = (i / 7) * Math.PI * 2;
    leaf.position.set(2.45 + Math.cos(a) * 0.08, 0.5, -2.45 + Math.sin(a) * 0.08);
    leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    scene.add(leaf);
  }

  // office chair
  const fabric = solid(0x30364a, 0.1);
  const metal = solid(0x7a7a80, 0.05);
  const chair = new THREE.Group();
  scene.add(chair);
  box(chair, 0.46, 0.06, 0.46, fabric, 0, 0.39, 0);
  box(chair, 0.42, 0.3, 0.06, fabric, 0, 0.62, 0.24).rotation.x = -0.08;
  box(chair, 0.05, 0.2, 0.05, metal, 0, 0.45, 0.24);
  box(chair, 0.05, 0.32, 0.05, metal, 0, 0.2, 0);
  for (let i = 0; i < 5; i++) {
    const leg = box(chair, 0.3, 0.035, 0.05, metal, 0, 0.05, 0);
    leg.rotation.y = (i / 5) * Math.PI * 2;
    leg.translateX(0.15);
  }

  // --- the guy
  const skin = 0xe0ac88, hair = 0x3a2618;
  const skinMat = solid(skin, 0.05);
  const hairMat = solid(hair, 0.15);
  const faceMat = lambert({ map: canvasTexture(16, 16, (g) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(g, x, y, shade(skin, 0.97 + R() * 0.06));
    g.fillStyle = shade(hair, 1); g.fillRect(0, 0, 16, 3); g.fillRect(0, 3, 3, 2); g.fillRect(11, 3, 5, 1);
    g.fillStyle = shade(hair, 1.2); g.fillRect(3, 5, 3, 1); g.fillRect(10, 5, 3, 1);
    g.fillStyle = '#f4f4f4'; g.fillRect(3, 7, 3, 2); g.fillRect(10, 7, 3, 2);
    g.fillStyle = '#2a1a14'; g.fillRect(4, 7, 2, 2); g.fillRect(10, 7, 2, 2);
    g.fillStyle = shade(skin, 0.78); g.fillRect(7, 8, 2, 3);
    g.fillStyle = '#9a5248'; g.fillRect(6, 12, 4, 1);
    g.fillStyle = shade(skin, 0.85); g.fillRect(5, 15, 6, 1);
  }) });
  const plaid = lambert({ map: canvasTexture(8, 8, (g) => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = (x % 8 < 2 ? 0.65 : 1) * (y % 8 < 2 ? 0.65 : 1) * (x % 8 === 5 || y % 8 === 5 ? 1.35 : 1);
      px(g, x, y, shade(0x9a2e2a, v * (0.95 + R() * 0.1)));
    }
  }, [2, 2]) });
  const jeans = solid(0x3a5282, 0.12);
  const shoe = solid(0x262222, 0.1);

  // He only ever sits at the desk with his back to us, so the legs and upper
  // arms are fixed boxes; just the forearms (typing) and head (glancing) move.
  const guy = new THREE.Group();
  guy.position.set(1.2, 0, -1.61);
  guy.rotation.y = Math.PI; // face the desk
  scene.add(guy);
  chair.position.set(1.2, 0, -1.54);

  const SEAT = 0.505; // hip height
  box(guy, 0.36, 0.16, 0.48, jeans, 0, SEAT + 0.03, 0.2); // lap
  for (const x of [-0.1, 0.1]) {
    box(guy, 0.14, 0.44, 0.15, jeans, x, SEAT - 0.22, 0.45); // shin
    box(guy, 0.14, 0.07, 0.25, shoe, x, 0.035, 0.49); // shoe
  }

  const torso = new THREE.Group(); // leaning in towards the screen
  torso.position.y = SEAT;
  torso.rotation.x = 0.14;
  guy.add(torso);
  box(torso, 0.4, 0.5, 0.22, plaid, 0, 0.32, 0);
  box(torso, 0.1, 0.06, 0.1, skinMat, 0, 0.6, 0);

  const head = new THREE.Group();
  head.position.y = 0.6;
  torso.add(head);
  box(head, 0.22, 0.26, 0.24, [skinMat, skinMat, hairMat, skinMat, faceMat, hairMat], 0, 0.15, 0);
  box(head, 0.24, 0.07, 0.26, hairMat, 0, 0.3, -0.005);
  box(head, 0.24, 0.16, 0.05, hairMat, 0, 0.21, -0.115);

  const forearms = [0.26, -0.26].map((x) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(x, 0.52, 0);
    shoulder.rotation.set(-0.95, 0, -0.12 * Math.sign(x)); // reaching for the keyboard
    torso.add(shoulder);
    box(shoulder, 0.11, 0.29, 0.12, plaid, 0, -0.145, 0);
    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);
    box(elbow, 0.09, 0.25, 0.09, skinMat, 0, -0.125, 0);
    box(elbow, 0.08, 0.08, 0.09, skinMat, 0, -0.29, 0.01);
    return elbow;
  });

  function pose(t) {
    // types in bursts; every so often glances over his shoulder at the viewer
    const burst = Math.sin(t * 1.4) > -0.4 ? 1 : 0.15;
    forearms.forEach((f, i) => { f.rotation.x = -0.95 + 0.09 * Math.sin(t * 19 + i * 2.1) * burst; });
    const glance = bump(t % 15, 11, 12.8, 0.35);
    head.rotation.set(0.12 * (1 - glance), 1.05 * glance, 0);
  }

  // ---------------------------------------------------------------- monitor

  const sg = screenCanvas.getContext('2d');
  const syntax = ['#5cff8a', '#3fd6ff', '#ffd35c', '#ff7ad9', '#cfd8ff'];
  const lineRng = (i) => rng(i * 7919 + 17);
  let lastScreenKey = '';
  function drawScreen(t) {
    const lines = Math.floor(t * 4.5) + 40; // start with a screenful of code
    const blink = Math.floor(t * 2.5) % 2;
    const key = `${lines}:${blink}`;
    if (key === lastScreenKey) return;
    lastScreenKey = key;
    sg.fillStyle = '#04100c';
    sg.fillRect(0, 0, 64, 48);
    const rows = 11;
    for (let r = 0; r < rows; r++) {
      const lr = lineRng(lines - rows + 1 + r);
      let x = 2 + Math.floor(lr() * 4) * 3;
      const end = r === rows - 1 ? x + Math.floor(lr() * 20) : 64;
      const words = 1 + Math.floor(lr() * 5);
      for (let w = 0; w < words && x < Math.min(end, 60); w++) {
        const len = 2 + Math.floor(lr() * 9);
        sg.fillStyle = syntax[Math.floor(lr() * syntax.length)];
        sg.fillRect(x, 2 + r * 4, Math.min(len, 62 - x), 2);
        x += len + 2;
      }
      if (r === rows - 1 && blink) { sg.fillStyle = '#5cff8a'; sg.fillRect(Math.min(x, 60), 2 + r * 4, 2, 3); }
    }
    screenTex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- cats

  const angleLerp = (a, b, k) => a + ((((b - a) % TAU) + TAU * 1.5) % TAU - Math.PI) * k;

  // Floor rectangles cats steer around: [minX, maxX, minZ, maxZ]
  const obstacles = [
    [1.45, 2.1, -2.8, -1.9], // drawer unit
    [-2.3, -1.0, -2.95, -2.4], // bookshelf
    [2.2, 2.7, -2.7, -2.2], // plant
    [0.8, 1.6, -2.15, -1.05], // the guy, his chair and his feet
    [0.5, 0.85, -2.7, -2.05], // PC tower under the desk
  ];
  const blocked = (x, z) => obstacles.some(([a, b, c, d]) => x > a && x < b && z > c && z < d);
  const clearPath = (p, q) => {
    for (let i = 0; i <= 12; i++) if (blocked(lerp(p.x, q.x, i / 12), lerp(p.y, q.y, i / 12))) return false;
    return true;
  };

  const towardCamera = (p) => Math.atan2(-0.5 - p.x, 2.0 - p.y);
  const spot = (r, from, minDist = 0.6) => {
    for (let tries = 0; tries < 40; tries++) {
      const c = new THREE.Vector2(-1.1 + r() * 3.8, -2.45 + r() * 1.75);
      if (!blocked(c.x, c.y) && c.distanceTo(from) > minDist && clearPath(from, c)) return c;
    }
    return null;
  };

  // Each cat's day: a timetable of idles and walks generated ahead from a seeded
  // stream, so any ?t= gives the same frame. A tap cuts it, splices in a reaction,
  // and the timetable carries on from wherever the reaction left the cat.
  function planner(seed, start, firstIdle) {
    const r = rng(seed);
    const segs = [];
    let end = 0;
    let pos = start.clone();
    let heading = towardCamera(pos) + 0.4;
    let cursor = 0;

    const idle = (type, dur, face, extra = {}) => {
      segs.push({ type, t0: end, t1: end + dur, from: pos, heading, face, look: r() * TAU, ...extra });
      end += dur;
      heading = face;
    };
    const move = (to, type, speed, extra = {}) => {
      const dist = pos.distanceTo(to);
      const h = Math.atan2(to.x - pos.x, to.y - pos.y);
      segs.push({ type, t0: end, t1: end + 0.3 + dist / speed, from: pos, to, dist, speed, heading: h, prevHeading: heading, ...extra });
      end += 0.3 + dist / speed;
      pos = to;
      heading = h;
    };
    const extend = (until) => {
      while (end < until) {
        const roll = r();
        const type = firstIdle || (roll < 0.45 ? 'sit' : roll < 0.7 ? 'loaf' : 'stand');
        firstIdle = null;
        // settle facing the viewer about half the time, otherwise somewhere nearby
        const face = r() < 0.55 ? towardCamera(pos) + (r() - 0.5) * 0.8 : heading + (r() - 0.5) * 2;
        idle(type, type === 'loaf' ? 8 + r() * 12 : 2.5 + r() * 6, face);
        const to = spot(r, pos);
        if (!to) continue;
        const run = r() < 0.12;
        move(to, run ? 'run' : 'walk', run ? 1.0 : 0.28 + r() * 0.1);
      }
    };
    extend(600);

    return {
      at(time) {
        if (time > end - 60) extend(time + 600);
        if (segs[cursor].t0 > time) cursor = 0;
        while (segs[cursor].t1 <= time) cursor++;
        return segs[cursor];
      },
      // Drop everything after `now`; the caller then queues a reaction with idle/move.
      cut(now, x, z, h) {
        segs[cursor].t1 = now;
        segs.length = cursor + 1;
        end = now;
        pos = new THREE.Vector2(x, z);
        heading = h;
      },
      idle,
      move,
      resume() { extend(end + 600); },
      get pos() { return pos; },
    };
  }

  const heartTex = canvasTexture(7, 6, (g) => {
    ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'].forEach((row, y) => {
      [...row].forEach((c, x) => { if (c === 'X') px(g, x, y, x === 1 && y === 1 ? '#ffd0dc' : '#ff4f86'); });
    });
  });

  function makeCat({ seed, scale, eyes, start, firstIdle, friendly }) {
    // tuxedo: black coat, white chest/belly, muzzle and socks
    const fur = solid(0x1c1a22, 0.18);
    const white = solid(0xe6e6ea, 0.06);
    const eyeMat = basic({ color: eyes });
    const nose = basic({ color: 0xd87890 });
    // face: black, with a white inverted V running down to the muzzle
    const face = lambert({ map: canvasTexture(8, 8, (g) => {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const bib = y >= 4 && Math.abs(x - 3.5) <= y - 3.5;
        px(g, x, y, bib ? shade(0xe6e6ea, 0.95 + R() * 0.08) : shade(0x1c1a22, 0.85 + R() * 0.3));
      }
    }) });
    const root = new THREE.Group();
    root.scale.setScalar(scale);
    scene.add(root);

    // Body pivots at the hips so sitting tips the chest up (and belly-up rolls over).
    const pivot = new THREE.Group();
    root.add(pivot);
    box(pivot, 0.13, 0.12, 0.3, [fur, fur, fur, white, white, fur], 0, 0.04, 0.12); // white chest + belly
    const head = new THREE.Group();
    head.position.set(0, 0.11, 0.27);
    pivot.add(head);
    box(head, 0.12, 0.1, 0.1, [fur, fur, fur, white, face, fur], 0, 0, 0);
    box(head, 0.06, 0.04, 0.03, white, 0, -0.025, 0.06);
    box(head, 0.014, 0.01, 0.006, nose, 0, -0.008, 0.077);
    for (const x of [-0.038, 0.038]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 4), fur);
      ear.position.set(x, 0.07, -0.01);
      ear.rotation.y = Math.PI / 4;
      head.add(ear);
    }
    const eyeL = box(head, 0.03, 0.022, 0.006, eyeMat, -0.03, 0.012, 0.051);
    const eyeR = box(head, 0.03, 0.022, 0.006, eyeMat, 0.03, 0.012, 0.051);

    const tail = [];
    let parent = pivot;
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i ? 0 : 0.07, i ? -0.1 : -0.02);
      parent.add(seg);
      box(seg, 0.028, 0.028, 0.11, fur, 0, 0, -0.05);
      tail.push(seg);
      parent = seg;
    }

    const leg = (x, z, front) => {
      const g = new THREE.Group();
      g.position.set(x, front ? 0 : 0.13, z);
      (front ? pivot : root).add(g);
      box(g, 0.035, 0.1, 0.04, fur, 0, -0.05, 0);
      box(g, 0.037, 0.035, 0.045, white, 0, -0.1125, 0.002); // white sock
      return g;
    };
    const legs = {
      fl: leg(0.045, 0.23, true), fr: leg(-0.045, 0.23, true),
      bl: leg(0.045, 0, false), br: leg(-0.045, 0, false),
    };

    // Invisible, generous tap target (cats are only a few pixels tall at 240p).
    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.6), new THREE.MeshBasicMaterial({ visible: false }));
    hitbox.position.set(0, 0.18, 0.1);
    root.add(hitbox);

    const hearts = [0, 1].map(() => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false, fog: false }));
      s.scale.set(0.09, 0.08, 1);
      s.visible = false;
      scene.add(s);
      return s;
    });

    const plan = planner(seed, start, firstIdle);
    const now = { t: 0, x: start.x, z: start.y, heading: 0 };

    function update(time) {
      const s = plan.at(time);
      const local = time - s.t0;
      const dur = s.t1 - s.t0;
      const moving = s.type === 'walk' || s.type === 'run';

      let x, z, heading, gait = 0, amp = 0, hop = 0;
      if (moving) {
        const k = clamp01((local - 0.3) * s.speed / s.dist);
        x = lerp(s.from.x, s.to.x, k);
        z = lerp(s.from.y, s.to.y, k);
        heading = angleLerp(s.prevHeading, s.heading, ramp(local, 0, 0.3));
        gait = ((k * s.dist) / (s.type === 'run' ? 0.42 : 0.24)) * TAU;
        amp = (s.type === 'run' ? 0.8 : 0.5) * ramp(local, 0.15, 0.4);
        if (s.flee) hop = Math.sin(Math.PI * clamp01(local / 0.3)) * 0.12; // startled leap
      } else {
        x = s.from.x;
        z = s.from.y;
        heading = angleLerp(s.heading, s.face, ramp(local, 0.1, 0.6));
      }
      const hold = moving ? 0 : (s.cont ? 1 : ramp(local, 0, 0.5)) * (1 - ramp(local, dur - 0.5, dur));
      const sit = s.type === 'sit' ? hold : 0;
      const loaf = s.type === 'loaf' ? hold : 0;
      const belly = s.type === 'belly' ? hold : 0;
      Object.assign(now, { t: time, x, z, heading });

      root.position.set(x, hop, z);
      root.rotation.y = heading;

      const pitch = 0.6 * sit;
      const hipY = lerp(lerp(0.13, 0.05, Math.max(sit, loaf)), 0.1, belly) + 0.01 * Math.abs(Math.cos(gait)) * amp;
      const roll = Math.PI * belly + 0.18 * Math.sin(time * 2.5) * belly; // onto its back, wriggling
      pivot.position.y = hipY;
      pivot.rotation.set(-pitch, 0, roll);

      const sw = Math.sin(gait) * amp;
      const frontLen = (hipY + 0.27 * Math.sin(pitch)) / 0.13;
      for (const [k, dir, i] of [['fl', 1, 0], ['br', 1, 1], ['fr', -1, 2], ['bl', -1, 3]]) {
        const g = legs[k];
        const kick = Math.sin(time * 7 + i * 1.7);
        if (k[0] === 'f') {
          g.rotation.x = lerp(dir * sw + pitch - 1.4 * loaf, -0.9 + 0.35 * kick, belly);
          g.scale.y = lerp(lerp(1, frontLen, sit) * (1 - 0.55 * loaf), 1, belly);
        } else {
          // back legs hang off the root, so mirror them over by hand when rolling
          g.position.set((k === 'bl' ? 0.045 : -0.045) * Math.cos(roll), hipY, 0);
          g.rotation.set(lerp(dir * sw - 1.35 * Math.max(sit, loaf), -0.5 + 0.25 * kick, belly), 0, roll);
        }
      }

      head.rotation.x = pitch * 0.85 + 0.15 * loaf;
      head.rotation.y = moving ? 0 : 0.7 * Math.sin(time * 0.45 + s.look) * hold * (1 - loaf * 0.6) * (1 - belly) * (s.wary ? 0.2 : 1);
      const blink = ((time + seed) % 4.3) < 0.12 ? 0.15 : 1;
      const dozing = loaf > 0.5 && Math.sin(time * 0.3 + seed) > 0;
      eyeL.scale.y = eyeR.scale.y = belly > 0.5 ? 0.3 : dozing ? 0.15 : blink;

      const curl = Math.max(sit, loaf);
      const swish = Math.sin(time * (moving ? 3 : 1.4) + seed);
      tail[0].rotation.x = s.flee ? 1.5 : lerp(lerp(moving ? 1.0 : 0.25, -0.1, curl) + pitch * 0.9, -0.15, belly);
      tail[1].rotation.x = s.flee ? 0 : moving ? -0.35 : 0.05;
      tail[2].rotation.x = s.flee ? 0 : moving ? -0.45 : 0.05;
      tail[0].rotation.y = 0.35 * swish * (s.flee ? 0.2 : 1);
      tail[1].rotation.y = 0.35 * swish + 0.5 * curl;
      tail[2].rotation.y = 0.4 * Math.sin(time * 1.4 + seed + 1) + 0.6 * curl;

      // little hearts float up while it's getting pets
      hearts.forEach((h, i) => {
        const p = (local / 1.1 + i * 0.5) % 1;
        h.visible = belly > 0.8;
        h.position.set(x + Math.sin(p * 6 + i * 2) * 0.05, (0.22 + 0.35 * p) * scale, z);
        h.material.opacity = 1 - p * p;
      });
    }

    // Tap reaction: roll over for pets, or bolt to the far side of the room.
    function poke() {
      const s = plan.at(now.t);
      if (s.flee || s.wary) return; // already spooked
      const moving = s.type === 'walk' || s.type === 'run';
      plan.cut(now.t, now.x, now.z, now.heading);
      if (s.type === 'belly') {
        plan.idle('belly', 3.5, now.heading, { cont: true }); // more pets, stays put
      } else if (Math.random() < friendly - (moving ? 0.35 : 0)) {
        plan.idle('belly', 4.5 + Math.random() * 2, now.heading);
      } else {
        const here = new THREE.Vector2(now.x, now.z);
        let to = null;
        for (let i = 0; i < 12; i++) {
          const c = spot(Math.random, here, 1.2);
          if (c && (!to || c.distanceTo(here) > to.distanceTo(here))) to = c;
        }
        if (to) {
          plan.move(to, 'run', 1.7, { flee: true });
          plan.idle('stand', 1.8, towardCamera(to), { wary: true });
        } else {
          plan.idle('belly', 4.5, now.heading);
        }
      }
      plan.resume();
    }

    return { update, poke, hitbox };
  }

  const cats = [
    makeCat({ seed: 11, scale: 1.0, eyes: 0xd8ff3a, start: new THREE.Vector2(2.35, -1.3), firstIdle: 'sit', friendly: 0.75 }),
    makeCat({ seed: 29, scale: 0.85, eyes: 0x7dffb0, start: new THREE.Vector2(0.15, -0.95), firstIdle: 'loaf', friendly: 0.3 }),
  ];

  // ---------------------------------------------------------------- time of day

  // Lighting per look; `clock` is the time the hands show when the visitor picks it.
  const LOOKS = {
    dawn: { bg: 0x1a1024, sky: 0x9a7aa8, ground: 0x2a1c24, hemi: 1.25, sun: 0xffa888, sunI: 1.6, fill: 0.5, lamp: 1.6, clock: 6.25 },
    day: { bg: 0x241e2a, sky: 0xbac6e4, ground: 0x3a2c26, hemi: 1.7, sun: 0xfff0d6, sunI: 2.4, fill: 0.7, lamp: 0, clock: 12.5 },
    dusk: { bg: 0x180c1c, sky: 0x9a6070, ground: 0x24141c, hemi: 1.2, sun: 0xff8850, sunI: 1.7, fill: 0.5, lamp: 3.0, clock: 18.25 },
    night: { bg: 0x0a0818, sky: 0x5a64a8, ground: 0x1c1424, hemi: 1.1, sun: 0x8fa6ff, sunI: 1.3, fill: 0.6, lamp: 3.2, clock: 23.5 },
  };
  const ORDER = ['dawn', 'day', 'dusk', 'night'];
  const periodOf = (h) => (h < 5 ? 'night' : h < 7.5 ? 'dawn' : h < 17 ? 'day' : h < 19.5 ? 'dusk' : 'night');
  const realHours = () => {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  };

  // `picked` is null while following the real clock. Each tap on the clock steps to
  // the next look; after going all the way round, the next tap goes back to live.
  // ?sky=dawn|day|dusk|night starts on a given look (handy for screenshots).
  let picked = LOOKS[params.get('sky')] ? params.get('sky') : null;
  let taps = 0;
  let look = picked ?? periodOf(realHours());
  const fade = { from: look, start: -Infinity };
  let shownHours = picked ? LOOKS[picked].clock : realHours();
  let spin = null; // the hands racing forward to a newly picked time

  // The lamp follows the time of day until it's tapped; then it stays as the visitor left it.
  let lampSwitch = null;
  let lampAuto = 0;
  let flickAt = -Infinity;
  function tapLamp() {
    lampSwitch = !(lampSwitch ?? lampAuto > 0.5);
    if (lampSwitch) flickAt = performance.now();
  }

  function setLook(next, instant) {
    if (next === look) return;
    fade.from = look;
    fade.start = instant ? -Infinity : performance.now();
    look = next;
  }

  function tapClock(instant) {
    const live = periodOf(realHours());
    if (picked === null) { picked = ORDER[(ORDER.indexOf(live) + 1) % 4]; taps = 1; }
    else if (taps >= 3) picked = null;
    else { picked = ORDER[(ORDER.indexOf(picked) + 1) % 4]; taps++; }
    const target = picked ? LOOKS[picked].clock : realHours();
    let to = target;
    while (to <= shownHours) to += 12; // always spin forwards
    if (instant) shownHours = target;
    else spin = { from: shownHours, to, start: performance.now() };
    setLook(picked ?? live, instant);
  }

  const cA = new THREE.Color();
  const cB = new THREE.Color();
  const mix = (out, a, b, k) => out.lerpColors(cA.set(a), cB.set(b), k);

  function updateDaylight() {
    const now = performance.now();
    if (picked === null) setLook(periodOf(realHours()));
    const k = smooth((now - fade.start) / 1500);
    const A = LOOKS[fade.from];
    const B = LOOKS[look];
    mix(scene.background, A.bg, B.bg, k);
    scene.fog.color.copy(scene.background);
    mix(hemi.color, A.sky, B.sky, k);
    mix(hemi.groundColor, A.ground, B.ground, k);
    hemi.intensity = lerp(A.hemi, B.hemi, k);
    mix(moon.color, A.sun, B.sun, k);
    moon.intensity = lerp(A.sunI, B.sunI, k);
    fill.intensity = lerp(A.fill, B.fill, k);
    lampAuto = lerp(A.lamp, B.lamp, k);
    const flick = now - flickAt; // a couple of quick flickers as the bulb catches
    lamp.intensity = lampSwitch === null ? lampAuto
      : !lampSwitch || (flick < 240 && Math.floor(flick / 60) % 2) ? 0
      : Math.max(lampAuto, 2.6);
    bulb.material.color.set(lamp.intensity > 0.5 ? 0xfff0b0 : 0x7a7460);
    skyBack.material.map = skyTextures[fade.from];
    skyFront.material.map = skyTextures[look];
    skyFront.material.opacity = k;

    if (spin) {
      const s = smooth((now - spin.start) / 1400);
      shownHours = lerp(spin.from, spin.to, s);
      if (s >= 1) { shownHours = spin.to % 24; spin = null; }
    } else if (picked === null) {
      shownHours = realHours();
    }
    hourHand.rotation.z = -((shownHours % 12) / 12) * TAU;
    minuteHand.rotation.z = -(shownHours % 1) * TAU;
    secondHand.rotation.z = -(Math.floor((shownHours * 3600) % 60) / 60) * TAU;
    secondHand.visible = picked === null && !spin; // no ticking while unlocked
  }

  // ---------------------------------------------------------------- camera & loop

  let aspect = 1;
  function resize() {
    aspect = innerWidth / innerHeight;
    const w = Math.max(1, Math.round(BASE_H * aspect));
    renderer.setSize(w, BASE_H, false);
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 68 : 50;
    camera.updateProjectionMatrix();
    snap.value.set(w / 2, BASE_H / 2);
  }

  function frame(t) {
    pose(t);
    for (const cat of cats) cat.update(t);
    drawScreen(t);
    updateDaylight();
    glow.intensity = 1.8 + 0.25 * Math.sin(t * 37) * Math.sin(t * 3);
    // wide screens: push the desk right to leave room for the menu on the left
    const wide = clamp01((aspect - 1) / 0.6);
    const drift = reduceMotion ? 0 : 1;
    camera.position.set(
      lerp(1.5, -0.5, wide) + 0.125 * Math.sin(t * 0.11) * drift,
      1.5 + 0.03 * Math.sin(t * 0.17) * drift,
      lerp(2.4, 2.0, wide),
    );
    camera.lookAt(lerp(1.15, 0.2, wide), 0.95, -1.7);
    renderer.render(scene, camera);
  }

  // ?t=8 starts the routine 8s in; add &freeze to hold that frame (handy for screenshots).
  const offset = Number.parseFloat(params.get('t')) || 0;
  const frozen = params.has('freeze') || reduceMotion;
  const restTime = offset;

  resize();
  addEventListener('resize', () => { resize(); if (frozen) frame(restTime); });

  if (frozen) {
    frame(restTime);
  } else {
    const start = performance.now();
    let last = -Infinity;
    (function loop(now) {
      requestAnimationFrame(loop);
      if (now - last < 1000 / FPS - 1) return;
      last = now;
      frame(offset + (now - start) / 1000);
    })(performance.now());
  }

  // tap (or click) a cat, the clock or the lamp
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitAt = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects([clockHit, lampHit, ...cats.map((c) => c.hitbox)], false)[0]?.object;
    // cats only react while the scene is running
    return hit === clockHit || hit === lampHit || !frozen ? hit : undefined;
  };
  canvas.addEventListener('click', (e) => {
    const hit = hitAt(e);
    if (hit === clockHit || hit === lampHit) {
      if (hit === clockHit) tapClock(frozen);
      else tapLamp();
      if (frozen) frame(restTime);
    } else if (hit) {
      cats.find((c) => c.hitbox === hit).poke();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') canvas.style.cursor = hitAt(e) ? 'pointer' : '';
  });
  // with reduced motion the scene is a still, so redraw now and then to keep the clock right
  if (reduceMotion && !params.has('freeze')) setInterval(() => frame(restTime), 20000);
  return { renderer };
}
