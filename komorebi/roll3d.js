// Komorebi — "Componi il tuo roll" 3D preview
// Uramaki pieces standing on a white ceramic plate, cut face toward the camera.
import * as THREE from "three";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

const R = 1;          // piece radius
const L = 0.92;       // piece length (thickness of the slice)
const FRONT = L / 2;  // z of the cut face
const NORI_R = 0.64;   // nori ring radius on the cut face

/* ---------------- deterministic random + noise ---------------- */
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function makeNoise(seed) {
  const r = mulberry(seed), p = new Float32Array(512);
  for (let i = 0; i < 512; i++) p[i] = r();
  const h = (x, y) => p[((x * 73856093) ^ (y * 19349663)) & 511];
  const sm = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    const u = sm(xf), v = sm(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function fbm(n, x, y, oct = 4) { let s = 0, a = .5, f = 1; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); f *= 2; a *= .5; } return s; }

/* ---------------- canvas textures (fish & veg cut faces) ---------------- */
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function pixels(w, h, fn) {
  return canvasTex(w, h, (g) => {
    const img = g.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [r, gg, b] = fn(x / w, y / h); const i = (y * w + x) * 4;
      d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}
const mix = (a, b, t) => a + (b - a) * t;
const mixc = (c1, c2, t) => [mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t)];
const clamp01 = v => Math.max(0, Math.min(1, v));

// salmon: orange flesh with white fat lines curving across (myocommata)
function texSalmon() {
  const n = makeNoise(3);
  return pixels(512, 320, (u, v) => {
    const bend = Math.sin(v * 3.1 + 0.6) * 0.11 + fbm(n, u * 3, v * 3) * 0.06;
    const band = Math.abs(Math.sin((u + bend) * Math.PI * 6.5));
    const fat = Math.pow(1 - band, 6) * 0.8;
    let base = mixc([228, 98, 46], [248, 136, 78], fbm(n, u * 6, v * 6));
    base = mixc(base, [250, 176, 130], clamp01((v - .78) / .22) * .6);
    const c = mixc(base, [252, 214, 188], fat);
    const k = 0.92 + fbm(n, u * 40, v * 40, 2) * 0.16;
    return [c[0] * k, c[1] * k, c[2] * k];
  });
}
// tuna akami: deep red, subtle concentric connective tissue
function texTuna() {
  const n = makeNoise(7);
  return pixels(512, 320, (u, v) => {
    const r = Math.hypot((u - .2) * 1.4, (v - 1.1));
    const ring = Math.pow(1 - Math.abs(Math.sin((r + fbm(n, u * 3, v * 3) * .15) * Math.PI * 9)), 14) * .35;
    const base = mixc([98, 20, 12], [128, 32, 18], fbm(n, u * 5, v * 5));
    const c = mixc(base, [160, 76, 72], ring);
    const k = 0.9 + fbm(n, u * 50, v * 50, 2) * 0.2;
    return [c[0] * k, c[1] * k, c[2] * k];
  });
}
// ricciola (amberjack): pale pink-cream with a dark red blood line near one edge
function texRicciola() {
  const n = makeNoise(11);
  return pixels(512, 320, (u, v) => {
    const band = Math.abs(Math.sin((u + Math.sin(v * 2.4) * .06) * Math.PI * 6));
    const line = Math.pow(1 - band, 10) * .45;
    let c = mixc([236, 206, 192], [244, 222, 210], fbm(n, u * 6, v * 6));
    c = mixc(c, [252, 240, 232], line);
    const blood = clamp01(1 - Math.abs(v - .82 - fbm(n, u * 4, 0) * .06) / .07);
    c = mixc(c, [168, 60, 66], blood * .85);
    const k = 0.93 + fbm(n, u * 50, v * 50, 2) * 0.14;
    return [c[0] * k, c[1] * k, c[2] * k];
  });
}
// avocado slice: pale yellow centre -> green -> thin dark skin along the outer edge (v=0)
function texAvocado() {
  const n = makeNoise(5);
  return pixels(256, 256, (u, v) => {
    let c;
    if (v < .07) c = [40, 62, 24];
    else if (v < .11) c = [92, 132, 42];
    else c = mixc([150, 186, 70], [228, 230, 150], clamp01((v - .11) / .7));
    const k = 0.95 + fbm(n, u * 30, v * 30, 2) * 0.1;
    return [c[0] * k, c[1] * k, c[2] * k];
  });
}
// cucumber baton: skin on one side, pale flesh, a few seeds
function texCucumber() {
  const n = makeNoise(9);
  return pixels(256, 256, (u, v) => {
    let c;
    if (v > .86) c = mixc([28, 64, 30], [44, 88, 40], fbm(n, u * 20, v * 20));
    else if (v > .8) c = [120, 166, 92];
    else c = mixc([206, 224, 170], [228, 238, 198], fbm(n, u * 8, v * 8));
    const seed = (Math.abs(((u * 4) % 1) - .5) < .12 && v > .15 && v < .4) ? .55 : 0;
    c = mixc(c, [244, 246, 226], seed);
    return c;
  });
}
function texAsparagus() {
  const n = makeNoise(13);
  return pixels(256, 256, (u, v) => {
    const r = Math.hypot(u - .5, v - .5) * 2;
    let c = r > .9 ? [62, 104, 38] : r > .8 ? [110, 156, 64] : mixc([214, 228, 160], [150, 190, 92], r);
    const k = 0.94 + fbm(n, u * 30, v * 30, 2) * 0.12;
    return [c[0] * k, c[1] * k, c[2] * k];
  });
}
function texMango() {
  const n = makeNoise(17);
  return pixels(256, 256, (u, v) => {
    const fib = Math.pow(Math.abs(Math.sin((v + fbm(n, u * 2, v * 2) * .1) * Math.PI * 14)), 6) * .25;
    const c = mixc([250, 176, 40], [255, 206, 92], fbm(n, u * 4, v * 4) * .8 + fib);
    return c;
  });
}
// ceramic glaze bump: fine hammered dimples like the restaurant's plates
function texPlateBump() {
  const n = makeNoise(21);
  return pixels(512, 512, (u, v) => { const t = fbm(n, u * 22, v * 22, 4) * 255; return [t, t, t]; });
}

/* ---------------- shapes ---------------- */
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
function handCut(w, h, seed) {
  const r = mulberry(seed), s = new THREE.Shape(), x0 = -w / 2, y0 = -h / 2, j = () => (r() - .5) * .018;
  const c = [[x0 + j(), y0 + j()], [x0 + w + j(), y0 + j() * .5], [x0 + w + j(), y0 + h + j()], [x0 + j(), y0 + h + j() * .5]];
  const rr = .028;
  s.moveTo(c[0][0] + rr, c[0][1]);
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], n = c[(i + 2) % 4];
    const dx = b[0] - a[0], dy = b[1] - a[1], L1 = Math.hypot(dx, dy); const ex = b[0] - dx / L1 * rr, ey = b[1] - dy / L1 * rr;
    // slightly bowed edge
    const mx = (a[0] + b[0]) / 2 + (-dy / L1) * (r() - .5) * .01, my = (a[1] + b[1]) / 2 + (dx / L1) * (r() - .5) * .01;
    s.quadraticCurveTo(mx, my, ex, ey);
    const dx2 = n[0] - b[0], dy2 = n[1] - b[1], L2 = Math.hypot(dx2, dy2);
    s.quadraticCurveTo(b[0], b[1], b[0] + dx2 / L2 * rr, b[1] + dy2 / L2 * rr);
  }
  return s;
}
function crescent(len, thick) { // avocado slice seen end-on: outer arc with skin, inner flatter arc
  const s = new THREE.Shape(), a = len / 2;
  s.moveTo(-a, 0);
  s.quadraticCurveTo(0, thick * 2.0, a, 0);
  s.quadraticCurveTo(0, thick * 0.55, -a, 0);
  return s;
}
// map a shape's bounding box to UV 0..1 so textures sit correctly
function fitUV(geo, flipV = false) {
  geo.computeBoundingBox(); const b = geo.boundingBox, uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const u = (pos.getX(i) - b.min.x) / (b.max.x - b.min.x), v = (pos.getY(i) - b.min.y) / (b.max.y - b.min.y);
    uv.setXY(i, u, flipV ? 1 - v : v);
  }
  uv.needsUpdate = true; return geo;
}
function cutPiece(shape, depth, mat, bevel = .012) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * .8, bevelSegments: 3, curveSegments: 24 });
  fitUV(g);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}

/* ---------------- the scene ---------------- */
export function createRollScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.75 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y";

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d0a07);
  scene.fog = new THREE.Fog(0x0d0a07, 17, 30);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  const target = new THREE.Vector3(0, 0.9, 0);
  let az = -0.22, el = 0.28, dist = 15, tAz = az, tEl = el, tDist = dist;

  // lights: warm low sun from the left like the window light in the photos
  const hemi = new THREE.HemisphereLight(0xfff1dc, 0x2a1a10, 0.35); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd6a4, 2.4);
  sun.position.set(-6, 7.5, 4.5); sun.castShadow = false;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -6; sun.shadow.camera.right = 6; sun.shadow.camera.top = 6; sun.shadow.camera.bottom = -6;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 25; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xbfd4ff, 0.6); rim.position.set(5, 4, -6); scene.add(rim);
  const front = new THREE.PointLight(0xffe6c8, 5, 14, 2); front.position.set(1.5, 3.2, 6); scene.add(front);
  // overhead spot: a soft pool of light on the plate, like a restaurant pendant
  const spot = new THREE.SpotLight(0xffe2b8, 120, 18, .42, .95, 1.6); spot.position.set(-2.2, 9, 4.2); spot.target.position.set(0, .5, 0); scene.add(spot, spot.target);
  spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.camera.near = 3; spot.shadow.camera.far = 16; spot.shadow.bias = -0.00025; spot.shadow.normalBias = .015; spot.shadow.radius = 5;
  // low kicker from behind-right gives the rice its sparkle and edges the fish
  const kick = new THREE.SpotLight(0xfff2e0, 40, 14, .5, .8, 1.5); kick.position.set(5, 2.4, -5); kick.target.position.set(0, .8, 0); scene.add(kick, kick.target);

  const loader = new THREE.TextureLoader();
  const load = (url, repeat) => { const t = loader.load(url, () => requestRender()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t; };

  // table
  const wood = load("img/tex-wood.jpg", true); wood.repeat.set(1.6, 1.1); wood.offset.set(.25, 0); wood.rotation = Math.PI / 2;
  const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: wood, color: 0x8a6a4e, roughness: .42, metalness: 0 }));
  table.rotation.x = -Math.PI / 2; table.position.y = -0.17; table.receiveShadow = true; scene.add(table);

  // plate: organic white stoneware with raised rim and hammered glaze
  const prof = [];
  const PR = 5.2;
  prof.push(new THREE.Vector2(0, 0));
  for (let i = 0; i <= 20; i++) { const t = i / 20, r = t * PR * .86; prof.push(new THREE.Vector2(r, 0.0)); }
  for (let i = 1; i <= 14; i++) { const t = i / 14, r = PR * .86 + t * PR * .14; prof.push(new THREE.Vector2(r, Math.pow(t, 1.6) * .28)); }
  prof.push(new THREE.Vector2(PR + .02, .2)); prof.push(new THREE.Vector2(PR - .03, -.16)); prof.push(new THREE.Vector2(PR * .8, -.17));
  const plateGeo = new THREE.LatheGeometry(prof, 160);
  { // irregular hand-made rim
    const n = makeNoise(4), p = plateGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < .01) continue; const a = Math.atan2(z, x);
      const k = 1 + (fbm(n, Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, 3) - .5) * .07 * Math.pow(r / PR, 3);
      p.setX(i, x * k); p.setZ(i, z * k); }
    plateGeo.computeVertexNormals();
  }
  const bump = texPlateBump(); bump.colorSpace = THREE.NoColorSpace; bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(3, 3);
  const speck = (() => { const n = makeNoise(33); const r = mulberry(5); return canvasTex(1024, 1024, (g, w, h) => {
      g.fillStyle = "#f1ede5"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h, s2 = .4 + r() * 1.6; g.fillStyle = `rgba(${60 + r() * 40},${48 + r() * 30},${40 + r() * 20},${.25 + r() * .5})`; g.beginPath(); g.arc(x, y, s2, 0, 7); g.fill(); }
      const gr = g.createRadialGradient(w / 2, h / 2, w * .1, w / 2, h / 2, w * .5); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(200,190,175,.25)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); }); })();
  const plateMat = new THREE.MeshPhysicalMaterial({ map: speck, color: 0xe8e3da, roughness: .34, clearcoat: .55, clearcoatRoughness: .25, bumpMap: bump, bumpScale: 1.2, side: THREE.DoubleSide });
  const plate = new THREE.Mesh(plateGeo, plateMat); plate.receiveShadow = true; plate.castShadow = true; scene.add(plate);
  // planar UVs for the bump on the lathe
  { const p = plateGeo.attributes.position, uv = plateGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 10 + .5, p.getZ(i) / 10 + .5); uv.needsUpdate = true; }

  /* ---- table props ---- */
  {
    const lacquer = new THREE.MeshPhysicalMaterial({ color: 0x141110, roughness: .25, clearcoat: 1, clearcoatRoughness: .1 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a35e, roughness: .28, metalness: 1 });
    const props = new THREE.Group(); props.position.set(3.4, 0, 4.4); props.rotation.y = -.55; scene.add(props);
    const rest = new THREE.Mesh(new THREE.BoxGeometry(.5, .16, .22, 1, 1, 1), brass); rest.position.set(.9, -.09, 0); rest.castShadow = rest.receiveShadow = true; props.add(rest);
    [-.11, .11].forEach((z, i) => {
      const g = new THREE.CylinderGeometry(.028, .055, 4.6, 16); g.rotateZ(Math.PI / 2);
      const c = new THREE.Mesh(g, lacquer); c.position.set(-.9 + i * .05, .04, z); c.rotation.y = i ? .035 : -.02; c.rotation.z = .045; c.castShadow = c.receiveShadow = true; props.add(c);
    });
    // soy dish, back right, catching a highlight
    const dishMat = new THREE.MeshPhysicalMaterial({ color: 0x0f0e0d, roughness: .35, clearcoat: .8 });
    const dp = [new THREE.Vector2(0, -.17), new THREE.Vector2(.55, -.17), new THREE.Vector2(.82, .02), new THREE.Vector2(.86, .1), new THREE.Vector2(.8, .1), new THREE.Vector2(.7, -.02), new THREE.Vector2(0, -.06)];
    const dish = new THREE.Mesh(new THREE.LatheGeometry(dp, 64), dishMat); dish.position.set(4.6, 0, -3.6); dish.castShadow = dish.receiveShadow = true; scene.add(dish);
    const soy = new THREE.Mesh(new THREE.CircleGeometry(.7, 48), new THREE.MeshPhysicalMaterial({ color: 0x1a0702, roughness: .02, clearcoat: 1, clearcoatRoughness: 0 }));
    soy.rotation.x = -Math.PI / 2; soy.position.set(4.6, -.02, -3.6); scene.add(soy);
  }

  /* ---- materials ---- */
  const RICE = {
    bianco: { grain: 0xf2ede3, body: 0xc9bfae, rough: .24 },
    venere: { grain: 0x2e1f2d, body: 0x150d14, rough: .3 },
    integrale: { grain: 0xc9ad7d, body: 0x9c7f55, rough: .34 },
  };
  const grainMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .26, clearcoat: .6, clearcoatRoughness: .22, sheen: .35, sheenRoughness: .5, sheenColor: new THREE.Color(0xfff4e2), envMapIntensity: 1.3 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe9e2d4, roughness: .8 });
  const noriTex = (() => { const n = makeNoise(25); return pixels(512, 512, (u, v) => {
      const f = fbm(n, u * 40, v * 40, 3), sp = fbm(n, u * 140, v * 140, 2) > .72 ? .5 : 0;
      const c = mixc([10, 16, 12], [26, 38, 26], f); return mixc(c, [48, 66, 42], sp * .6); }); })();
  noriTex.wrapS = noriTex.wrapT = THREE.RepeatWrapping;
  const noriMats = {
    nori: new THREE.MeshPhysicalMaterial({ map: noriTex, bumpMap: noriTex, bumpScale: 2, roughness: .48, sheen: .5, sheenColor: new THREE.Color(0x48604a), clearcoat: .2 }),
    soia: new THREE.MeshStandardMaterial({ color: 0xe6a7ae, roughness: .5 }),
    oro: new THREE.MeshStandardMaterial({ color: 0xe1bb4f, roughness: .45 }),
  };
  const glossy = (map, extra = {}) => new THREE.MeshPhysicalMaterial({ map, bumpMap: map, bumpScale: .5, roughness: .3, clearcoat: .75, clearcoatRoughness: .14, sheen: .3, sheenRoughness: .35, sheenColor: new THREE.Color(0xffe6d8), envMapIntensity: 1.5, ...extra });
  const FISH = {
    tonno: glossy(texTuna(), { sheenColor: new THREE.Color(0xd08a70), sheen: .2 }),
    salmone: glossy(texSalmon()),
    ricciola: glossy(texRicciola()),
    wagyu: glossy(load("img/tex-wagyu.jpg"), { roughness: .4, clearcoat: .4 }),
    scottato: glossy(load("img/tex-seared.jpg"), { roughness: .45, clearcoat: .35 }),
  };
  const VEG = {
    avocado: glossy(texAvocado(), { roughness: .28 }),
    cetriolo: glossy(texCucumber(), { roughness: .3 }),
    asparago: glossy(texAsparagus(), { roughness: .35 }),
    mango: glossy(texMango(), { roughness: .22, clearcoat: .9 }),
  };
  // the cut face of fish is also the side of the extrusion: a darker solid of the same hue
  const sideOf = { tonno: 0x5a0f12, salmone: 0xd9693a, ricciola: 0xd9b4a4, wagyu: 0xc55a5a, scottato: 0xd9864f, avocado: 0x9fc05a, cetriolo: 0xcfe0a8, asparago: 0x8db357, mango: 0xf2a630 };

  /* ---- grains (instanced) ---- */
  const grainGeo = new THREE.CapsuleGeometry(1, 1.4, 3, 8); grainGeo.rotateZ(Math.PI / 2);
  const tmpM = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3();
  function grainMatrix(pos, normal, tangentAngle, rnd) {
    const up = Math.abs(normal.y) < .9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const t1 = new THREE.Vector3().crossVectors(up, normal).normalize(), t2 = new THREE.Vector3().crossVectors(normal, t1);
    X.copy(t1).multiplyScalar(Math.cos(tangentAngle)).addScaledVector(t2, Math.sin(tangentAngle)).normalize();
    Z.crossVectors(X, normal).normalize(); Y.copy(normal);
    // capsule is 3.4 long, 2 wide: scale to a short-grain Japanese rice grain
    const len = .041 + rnd() * .009, w = .03 + rnd() * .005, h = .024 + rnd() * .005;
    tmpM.makeBasis(X.multiplyScalar(len), Y.multiplyScalar(h), Z.multiplyScalar(w)); tmpM.setPosition(pos); return tmpM.clone();
  }
  function buildGrains(seed, filled) {
    const rnd = mulberry(seed), mats = [], ao = [];
    const tilt = () => (rnd() - .5) * .7;
    // outer wall: two layers, the lower one darker (light can't reach the crevices)
    for (let i = 0; i < 1650; i++) {
      const a = rnd() * Math.PI * 2, z = (rnd() - .5) * L * .985, d = rnd(), r = R - .012 + d * .045;
      P.set(Math.cos(a) * r, Math.sin(a) * r, z);
      const n = new THREE.Vector3(Math.cos(a), Math.sin(a), tilt() * .5).normalize();
      mats.push(grainMatrix(P.clone(), n, rnd() * Math.PI, rnd));
      const edge = 1 - Math.pow(Math.abs(z) / (L / 2), 8) * .25; // slightly darker at the cut edges
      ao.push((.5 + .5 * Math.pow(d, .7)) * edge);
    }
    // cut face, outside the nori
    for (let i = 0; i < 720; i++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(mix((NORI_R + .075) ** 2, (R + .012) ** 2, rnd())), d = rnd();
      P.set(Math.cos(a) * rr, Math.sin(a) * rr, FRONT + .004 + d * .026);
      const n = new THREE.Vector3(tilt() * .4, tilt() * .4, 1).normalize();
      mats.push(grainMatrix(P.clone(), n, rnd() * Math.PI, rnd));
      const nearNori = clamp01((rr - NORI_R - .06) / .1);
      ao.push((.52 + .48 * d) * (.78 + .22 * nearNori));
    }
    // inside the nori, skipping the fillings; darker where they meet
    for (let i = 0; i < 1000 && mats.length < 3600; i++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * (NORI_R - .065), d = rnd();
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (filled && filled(x, y)) continue;
      P.set(x, y, FRONT + .004 + d * .022);
      const n = new THREE.Vector3(tilt() * .4, tilt() * .4, 1).normalize();
      mats.push(grainMatrix(P.clone(), n, rnd() * Math.PI, rnd));
      let occ = 1; if (filled) { for (const [ox, oy] of [[.06, 0], [-.06, 0], [0, .06], [0, -.06]]) if (filled(x + ox, y + oy)) occ -= .1; }
      const nearNori = clamp01((NORI_R - .06 - rr) / .1);
      ao.push((.52 + .48 * d) * occ * (.8 + .2 * nearNori));
    }
    const im = new THREE.InstancedMesh(grainGeo, grainMat, mats.length);
    const col = new THREE.Color();
    mats.forEach((m, i) => { im.setMatrixAt(i, m); const k = ao[i] * (.92 + rnd() * .08); im.setColorAt(i, col.setRGB(k, k * .995, k * .975)); });
    im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true;
    return im;
  }

  /* ---- pieces ---- */
  const PIECES = [ // position on the plate + slight rotation, like a plated row
    { x: -2.1, z: .62, ry: .3, s: 1 },
    { x: 0, z: 0, ry: .1, s: 1 },
    { x: 2.08, z: -.6, ry: -.06, s: 1 },
  ];
  const contactTex = canvasTex(256, 256, (g2, w, h) => { const gr = g2.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, "rgba(0,0,0,.75)"); gr.addColorStop(.45, "rgba(0,0,0,.35)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g2.fillStyle = gr; g2.fillRect(0, 0, w, h); });
  const contactMat = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false });
  const piecesGroup = new THREE.Group(); scene.add(piecesGroup);
  const plateDeco = new THREE.Group(); scene.add(plateDeco);
  const pieceObjs = PIECES.map((p, i) => {
    const g = new THREE.Group(); g.position.set(p.x, R + .005, p.z); g.rotation.y = p.ry; g.userData.seed = 100 + i * 17;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R * .975, R * .975, L, 48, 1), bodyMat); body.rotation.x = Math.PI / 2; body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    const slots = { grains: new THREE.Group(), nori: new THREE.Group(), fill: new THREE.Group(), top: new THREE.Group(), sauce: new THREE.Group() };
    Object.values(slots).forEach(s => g.add(s)); g.userData.slots = slots;
    const cs = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), contactMat); cs.rotation.x = -Math.PI / 2; cs.position.set(.05, -R + .004, 0); g.add(cs);
    g.visible = false; piecesGroup.add(g); return g;
  });

  /* ---- filling layout on the cut face ---- */
  const FISH_SHAPE = { w: .96, h: .46, r: .035, x: 0, y: .15 };
  function vegLayout(list) {
    if (list.length === 1) return [{ id: list[0], x: 0, y: -.27 }];
    return list.map((id, i) => ({ id, x: i ? .25 : -.25, y: -.27 }));
  }
  function vegMesh(id) {
    const side = new THREE.MeshStandardMaterial({ color: sideOf[id], roughness: .4 });
    let m;
    if (id === "avocado") { m = cutPiece(crescent(.54, .26), .03, [VEG.avocado, side]); m.position.y -= .03; m.rotation.z = 0; m.position.y -= .06; }
    else if (id === "cetriolo") { const g = new THREE.Group(); [-.07, .07].forEach((x, k) => { const b = cutPiece(handCut(.21, .21, 40 + k), .03, [VEG.cetriolo, side]); b.position.x = x * 1.6; b.rotation.z = k ? .08 : -.05; g.add(b); }); m = g; }
    else if (id === "asparago") { const s = new THREE.Shape(); s.absarc(0, 0, .15, 0, Math.PI * 2, false); m = cutPiece(s, .03, [VEG.asparago, side]); }
    else { m = cutPiece(handCut(.46, .22, 61), .03, [VEG.mango, side]); }
    return m;
  }
  function filledTest(sel) {
    const veg = vegLayout(sel.verdure || []);
    return (x, y) => {
      if (sel.cuore && Math.abs(x - FISH_SHAPE.x) < FISH_SHAPE.w / 2 + .045 && Math.abs(y - FISH_SHAPE.y) < FISH_SHAPE.h / 2 + .045) return true;
      for (const v of veg) if (Math.abs(x - v.x) < .27 && Math.abs(y - v.y) < .17) return true;
      return false;
    };
  }

  /* ---- toppings over the outer surface ---- */
  function drapeGeometry(seed, thickness = .07, spread = 1.05) {
    // a slice laid over the top of the roll: straight knife-cut edges, gentle sag at the sides
    const rnd = mulberry(seed), nu = 40, nv = 16, a0 = Math.PI / 2 - spread, a1 = Math.PI / 2 + spread;
    const z0 = -L / 2 - .04, z1 = L / 2 + .07;
    const pos = [], uv = [], idx = [];
    const shell = (rOff, flip) => {
      const base = pos.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, a = mix(a0, a1, u), z = mix(z0, z1, v);
        const centre = Math.sin(u * Math.PI);
        const t = thickness * (.35 + .65 * centre) * (rOff ? 1 : 0);
        const r = R + .045 + t + (rnd() - .5) * .004;
        pos.push(Math.cos(a) * r, Math.sin(a) * r - (1 - centre) * .03, z);
        uv.push(u, v);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
      }
    };
    shell(1, false); shell(0, true);
    // front edge strip (z1) joining outer and inner so the slice shows its thickness
    const stride = (nu + 1) * (nv + 1);
    for (let i = 0; i < nu; i++) {
      const o = nv * (nu + 1) + i, inn = stride + nv * (nu + 1) + i;
      idx.push(o, inn, o + 1, o + 1, inn, inn + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function scatterOnTop(count, seed, make, spreadA = .95) {
    const rnd = mulberry(seed), out = [];
    for (let i = 0; i < count; i++) {
      const a = Math.PI / 2 + (rnd() - .5) * 2 * spreadA * Math.pow(rnd(), .6), z = (rnd() - .5) * L * .95;
      const r = R + .03;
      out.push({ p: new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z), n: new THREE.Vector3(Math.cos(a), Math.sin(a), 0), rnd });
    }
    return out;
  }
  const leafShape = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(.05, .02, .07, .09, 0, .14); s.bezierCurveTo(-.07, .09, -.05, .02, 0, 0); return s; })();
  const leafGeo = fitUV(new THREE.ShapeGeometry(leafShape, 8));
  const leafTex = pixels(128, 192, (u, v) => { const mid = Math.pow(1 - Math.min(1, Math.abs(u - .5) * 14), 3) * .5; const edge = Math.pow(Math.abs(u - .5) * 2, 4) * .4;
    return mixc(mixc([104, 158, 70], [70, 120, 50], v * .6 + edge), [180, 214, 140], mid); });
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, color: 0xffffff, roughness: .4, side: THREE.DoubleSide });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x8a2f3a, roughness: .5 });
  const flakeGeo = new THREE.IcosahedronGeometry(1, 1);
  const truffleTex = (() => { const n = makeNoise(41); return pixels(256, 256, (u, v) => { const vein = Math.pow(1 - Math.abs(Math.sin((fbm(n, u * 6, v * 6) * 3 + u * 4) * Math.PI)), 12);
      return mixc(mixc([34, 24, 18], [58, 42, 30], fbm(n, u * 20, v * 20)), [196, 176, 150], vein * .8); }); })();
  const truffleMat = new THREE.MeshStandardMaterial({ map: truffleTex, bumpMap: truffleTex, bumpScale: 1.5, roughness: .75 });
  const sesameGeo = new THREE.SphereGeometry(1, 8, 6);
  const sesameMatW = new THREE.MeshStandardMaterial({ color: 0xf1e4c4, roughness: .5 });
  const sesameMatB = new THREE.MeshStandardMaterial({ color: 0x1b1813, roughness: .45 });

  function buildTopping(kind, seed) {
    const g = new THREE.Group();
    if (kind === "scottato" || kind === "tonno") {
      const tex = kind === "tonno" ? FISH.tonno.map : FISH.scottato.map;
      const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: kind === "tonno" ? .3 : .45, clearcoat: .6, clearcoatRoughness: .2, side: THREE.DoubleSide });
      const m = new THREE.Mesh(drapeGeometry(seed), mat); m.castShadow = true; m.receiveShadow = true; g.add(m);
      if (false) { // torch marks (texture already has them)
        const rnd = mulberry(seed + 1), burn = new THREE.MeshStandardMaterial({ color: 0x3a1806, roughness: .9, transparent: true, opacity: .55 });
        for (let i = 0; i < 14; i++) { const a = Math.PI / 2 + (rnd() - .5) * 1.4, z = (rnd() - .5) * L * .8, r = R + .125;
          const d = new THREE.Mesh(new THREE.CircleGeometry(.03 + rnd() * .04, 10), burn); d.position.set(Math.cos(a) * r, Math.sin(a) * r, z); d.lookAt(d.position.clone().multiplyScalar(2)); g.add(d); }
      }
    } else if (kind === "tartufo") {
      const items = scatterOnTop(260, seed, null, .75), im = new THREE.InstancedMesh(flakeGeo, truffleMat, items.length), col = new THREE.Color();
      items.forEach((it, i) => { const r = it.rnd; const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3));
        const h = .02 + Math.pow(r(), 2) * .1; const p = it.p.clone().addScaledVector(it.n, h);
        tmpM.compose(p, q, new THREE.Vector3(.045 + r() * .045, .0045 + r() * .004, .03 + r() * .035)); im.setMatrixAt(i, tmpM);
        const k = .75 + r() * .5; im.setColorAt(i, col.setRGB(k, k, k)); });
      im.castShadow = true; g.add(im);
    } else if (kind === "germogli") {
      const rnd = mulberry(seed), leaves = new THREE.InstancedMesh(leafGeo, leafMat, 64), stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.005, .006, 1, 5), stemMat, 32), col = new THREE.Color();
      for (let i = 0; i < 32; i++) {
        const base = new THREE.Vector3((rnd() - .5) * .7, R + .01, (rnd() - .5) * .6);
        const dir = new THREE.Vector3((rnd() - .5) * 1.6, 1, (rnd() - .5) * 1.4).normalize(), len = .14 + rnd() * .2;
        const tip = base.clone().addScaledVector(dir, len);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        tmpM.compose(base.clone().addScaledVector(dir, len / 2), q, new THREE.Vector3(1, len, 1)); stems.setMatrixAt(i, tmpM);
        for (let k = 0; k < 2; k++) {
          const lq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.6 - rnd() * .6, (k ? 1 : -1) * (.6 + rnd()), rnd() * .4));
          const sc = .9 + rnd() * .7; tmpM.compose(tip, lq, new THREE.Vector3(sc, sc, sc)); leaves.setMatrixAt(i * 2 + k, tmpM);
          const t = .8 + rnd() * .3; leaves.setColorAt(i * 2 + k, col.setRGB(t, t, t));
        }
      }
      leaves.castShadow = stems.castShadow = true; g.add(stems, leaves);
    } else if (kind === "sesamo") {
      const items = scatterOnTop(220, seed, null, 1.25), w = new THREE.InstancedMesh(sesameGeo, sesameMatW, items.length), b = new THREE.InstancedMesh(sesameGeo, sesameMatB, items.length);
      let nw = 0, nb = 0;
      items.forEach(it => { const r = it.rnd; const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), it.n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6));
        tmpM.compose(it.p.clone().addScaledVector(it.n, .02), q, new THREE.Vector3(.032, .011, .02));
        if (r() > .45) w.setMatrixAt(nw++, tmpM); else b.setMatrixAt(nb++, tmpM); });
      w.count = nw; b.count = nb; w.castShadow = b.castShadow = true; g.add(w, b);
    }
    return g;
  }

  /* ---- sauces ---- */
  const sauceMat = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .12, clearcoat: 1, clearcoatRoughness: .05 });
  const beadGeo = new THREE.SphereGeometry(1, 14, 10);
  const kissGeo = (() => { const pr = []; for (let i = 0; i <= 24; i++) { const t = i / 24; const r = .085 * Math.sin(Math.min(1, t * 1.15) * Math.PI / 2) * (1 - Math.pow(t, 3) * .0); const y = .1 * (1 - t) + .02 * Math.pow(1 - t, 6); pr.push(new THREE.Vector2(.085 * Math.pow(t, .55), .11 * Math.pow(1 - t, 1.6) + (t > .97 ? 0 : 0))); } return new THREE.LatheGeometry(pr, 32); })();
  function buildPieceSauce(kind, seed, lift) {
    const g = new THREE.Group(), rnd = mulberry(seed); g.userData.lift = lift;
    if (kind === "kabayaki" || kind === "spicy") {
      const topR = R + (g.userData.lift || .07);
      const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, a = Math.PI / 2 + (t - .5) * 2.3; const z = Math.sin(t * Math.PI * 3.2 + seed) * .3; pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), z)); }
      const curve = new THREE.CatmullRomCurve3(pts), N = 260, base = kind === "spicy" ? .034 : .03;
      const im = new THREE.InstancedMesh(beadGeo, sauceMat(kind === "spicy" ? 0xd9682f : 0x341505), N), nz = makeNoise(seed);
      for (let i = 0; i < N; i++) { const t = i / (N - 1), p = curve.getPoint(t); const a = Math.atan2(p.y, p.x);
        const taper = Math.min(1, t * 9, (1 - t) * 9), rad = base * (.55 + .45 * taper) * (.85 + fbm(nz, t * 12, 0) * .3);
        const pos = new THREE.Vector3(Math.cos(a) * (topR + rad * .35), Math.sin(a) * (topR + rad * .35), p.z);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
        tmpM.compose(pos, q, new THREE.Vector3(rad, rad * .55, rad)); im.setMatrixAt(i, tmpM); }
      im.castShadow = true; g.add(im);
    } else if (kind === "tartufo") {
      // piped dots with the little peak a pastry bag leaves
      for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + (i - 1) * .55, r = R + (g.userData.lift || .07); const d = new THREE.Mesh(kissGeo, sauceMat(0xf0e4c8));
        d.position.set(Math.cos(a) * r, Math.sin(a) * r, (rnd() - .5) * .3); d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a), Math.sin(a), 0)); d.rotateY(rnd() * 6); d.castShadow = true; g.add(d); }
    }
    return g;
  }
  function buildPlateSauce(kind) {
    const g = new THREE.Group(), rnd = mulberry(77);
    if (kind === "verde") {
      const oil = new THREE.MeshPhysicalMaterial({ color: 0x7f8f2c, roughness: .04, clearcoat: 1, transparent: true, opacity: .55, depthWrite: false });
      const nz = makeNoise(31);
      [[-2.9, 1.5, .2, .3], [3.1, .7, .18, .9], [-.9, -1.75, .17, -.4]].forEach(([x, z, s, rot], j) => {
        const pts = []; const n = 64; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = s * (1 + (fbm(nz, Math.cos(a) * 1.2 + j * 3, Math.sin(a) * 1.2) - .5) * .5); pts.push(new THREE.Vector2(Math.cos(a) * k * 2.6, Math.sin(a) * k)); }
        const sh = new THREE.Shape(pts); const m = new THREE.Mesh(new THREE.ShapeGeometry(sh, 4), oil); m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, .004, z); m.receiveShadow = true; g.add(m);
      });
      for (let i = 0; i < 16; i++) { const a = rnd() * Math.PI * 2, r = 2.4 + rnd() * 1.4; const d = new THREE.Mesh(beadGeo, sauceMat(0x3a0d07)); const rs = .035 + rnd() * .05; d.scale.set(rs * (1 + rnd() * .3), rs * .22, rs); d.position.set(Math.cos(a) * r * 1.05, .01, Math.sin(a) * r * .72); g.add(d); }
    } else if (kind === "kabayaki" || kind === "spicy") {
      const c = kind === "spicy" ? 0xe0743c : 0x3d1a08;
      for (let i = 0; i < 7; i++) { const a = rnd() * Math.PI * 2, r = 2.6 + rnd() * 1.2; const d = new THREE.Mesh(new THREE.SphereGeometry(.05 + rnd() * .06, 18, 10), sauceMat(c)); d.scale.y = .35; d.position.set(Math.cos(a) * r * 1.05, .01, Math.sin(a) * r * .72); g.add(d); }
    }
    return g;
  }

  /* ---------------- build from selection ---------------- */
  let last = {};
  const anims = [];
  function popIn(obj, delay = 0) { obj.scale.setScalar(.001); anims.push({ obj, t0: performance.now() + delay, dur: 820 }); }
  function clear(g) { while (g.children.length) { const c = g.children.pop(); c.traverse(o => { if (o.geometry && o.geometry !== grainGeo && o.geometry !== leafGeo && o.geometry !== flakeGeo && o.geometry !== sesameGeo && o.geometry !== beadGeo && o.geometry !== kissGeo) o.geometry.dispose(); }); } }

  function update(sel) {
    const key = k => JSON.stringify(sel[k] || null), changed = k => key(k) !== last[k];
    const has = !!sel.riso;
    pieceObjs.forEach((g, i) => { if (has && !g.visible) { g.visible = true; popIn(g, i * 120); } if (!has) g.visible = false; });
    if (!has) { last = {}; requestRender(); return; }
    const rice = RICE[sel.riso];
    grainMat.color.setHex(rice.grain); grainMat.roughness = rice.rough; bodyMat.color.setHex(rice.body);

    const fillChanged = changed("cuore") || changed("verdure") || changed("riso") || last.grains === undefined;
    pieceObjs.forEach((g, i) => {
      const s = g.userData.slots, seed = g.userData.seed;
      if (fillChanged) { clear(s.grains); s.grains.add(buildGrains(seed, filledTest(sel))); }
      if (changed("alga")) {
        clear(s.nori);
        if (sel.alga) { const ring = new THREE.Mesh(new THREE.RingGeometry(NORI_R - .03, NORI_R + .035, 128, 1), noriMats[sel.alga]); ring.position.z = FRONT + .004; ring.receiveShadow = true;
          // nori sheet edge visible inside the cut: thin tube with slight waviness
          const pts = []; const rr = mulberry(seed); for (let k = 0; k <= 64; k++) { const a = k / 64 * Math.PI * 2, r = NORI_R + Math.sin(a * 5 + seed) * .012 + (rr() - .5) * .01; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, FRONT + .022)); }
          const edge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, .016, 6, true), noriMats[sel.alga]);
          s.nori.add(ring, edge); popIn(s.nori); }
      }
      if (changed("cuore") || changed("verdure")) {
        clear(s.fill);
        if (sel.cuore) { const side = new THREE.MeshStandardMaterial({ color: sideOf[sel.cuore], roughness: .4 });
          const f = cutPiece(handCut(FISH_SHAPE.w, FISH_SHAPE.h, seed + 9), .03, [FISH[sel.cuore], side], .014);
          f.position.set(FISH_SHAPE.x, FISH_SHAPE.y, FRONT - .002); f.rotation.z = (mulberry(seed)() - .5) * .08; s.fill.add(f); if (changed("cuore")) popIn(f, i * 90); }
        vegLayout(sel.verdure || []).forEach(v => { const m = vegMesh(v.id); m.position.x += v.x; m.position.y += v.y; m.position.z = FRONT - .002; s.fill.add(m); });
      }
      if (changed("copertura")) { clear(s.top); if (sel.copertura) { const t = buildTopping(sel.copertura, seed + 3); s.top.add(t); popIn(t, i * 110); } }
      if (changed("salsa") || changed("copertura")) { clear(s.sauce); if (sel.salsa) { const t = buildPieceSauce(sel.salsa, seed + 5, (sel.copertura === "scottato" || sel.copertura === "tonno") ? .135 : sel.copertura === "sesamo" ? .05 : .035); s.sauce.add(t); popIn(t, i * 110); } }
    });
    if (changed("salsa")) { clear(plateDeco); if (sel.salsa) { const p = buildPlateSauce(sel.salsa); plateDeco.add(p); popIn(p, 200); } }
    ["riso", "alga", "cuore", "verdure", "copertura", "salsa"].forEach(k => last[k] = key(k)); last.grains = true;
    // gently turn the camera toward what changed
    requestRender();
  }

  /* ---------------- camera, input, loop ---------------- */
  let dragging = false, px = 0, py = 0, lastInput = 0;
  const el0 = renderer.domElement;
  el0.addEventListener("pointerdown", e => { dragging = true; px = e.clientX; py = e.clientY; lastInput = performance.now(); el0.setPointerCapture(e.pointerId); });
  el0.addEventListener("pointermove", e => { if (!dragging) return; const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY;
    tAz = Math.max(-.9, Math.min(.9, tAz - dx * .006)); tEl = Math.max(.12, Math.min(.95, tEl + dy * .004)); lastInput = performance.now(); requestRender(); });
  const up = () => { dragging = false; lastInput = performance.now(); };
  el0.addEventListener("pointerup", up); el0.addEventListener("pointercancel", up);

  let needs = true, running = true, serving = false;
  function requestRender() { needs = true; }
  function resize() { const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h;
    tDist = w / h < .9 ? 18 : (w < 520 ? 15.6 : 14.6); camera.updateProjectionMatrix(); requestRender(); }
  new ResizeObserver(resize).observe(container); resize();

  const clock = new THREE.Clock();
  function frame() {
    if (!running) return;
    const now = performance.now(), dt = Math.min(clock.getDelta(), .05);
    // idle sway when untouched
    if (!dragging && now - lastInput > 2500 && !serving) { tAz = -.22 + Math.sin(now / 6500) * .16; tEl = .28 + Math.sin(now / 9000) * .03; needs = true; }
    const k = 1 - Math.pow(.012, dt);
    az += (tAz - az) * k; el += (tEl - el) * k; dist += (tDist - dist) * k;
    if (Math.abs(tAz - az) > 1e-4 || Math.abs(tEl - el) > 1e-4 || Math.abs(tDist - dist) > 1e-3) needs = true;
    for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i], t = (now - a.t0) / a.dur; if (t < 0) { needs = true; continue; }
      const c1 = 1.15, c3 = c1 + 1, e = t >= 1 ? 1 : 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); a.obj.scale.setScalar(Math.max(.001, e)); if (t >= 1) anims.splice(i, 1); needs = true; }
    const idle = !dragging && !anims.length && Math.abs(tDist - dist) < .01;
    if (needs) { frame.lastDraw = now;
      camera.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist);
      camera.lookAt(target); renderer.render(scene, camera); needs = false;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // pause when off-screen to save battery
  new IntersectionObserver(es => es.forEach(e => { const was = running; running = e.isIntersecting; if (running && !was) { clock.getDelta(); requestAnimationFrame(frame); } })).observe(container);

  function serve() { serving = true; tAz = 0; tEl = .5; tDist = tDist * .82; requestRender(); }
  function reset() { serving = false; tEl = .3; resize(); }
  return { update, serve, reset, renderer };
}
