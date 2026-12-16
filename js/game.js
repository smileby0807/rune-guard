// 룬 가드: 3D 타워 디펜스
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = s => document.querySelector(s), V3 = THREE.Vector3;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + Math.random() * (b - a);
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angD = (a, b) => { let d = a - b; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; return d; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vn(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, y, o = 4) { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { s += a * vn(x * f, y * f); f *= 2; a *= .5; } return s / (1 - Math.pow(.5, o)); }

/* ---------- 데이터 ---------- */
const TOWERS = {
  archer: { n: '궁수탑', d: '빠른 연사로 땅과 하늘의 적을 모두 노립니다. 어디에 세워도 무난합니다.', air: 1, dt: 'phys', lv: [{ c: 70, dmg: 9, r: 7, rate: .7 }, { c: 110, dmg: 16, r: 7.8, rate: .55 }, { c: 160, dmg: 26, r: 8.6, rate: .42 }] },
  cannon: { n: '대포탑', d: '포탄이 터지며 주변 지상 적에게 큰 피해를 줍니다. 날아다니는 적은 맞히지 못합니다.', air: 0, dt: 'phys', lv: [{ c: 120, dmg: 26, r: 6.5, rate: 2.1, sp: 2.2 }, { c: 170, dmg: 46, r: 7.1, rate: 1.9, sp: 2.5 }, { c: 240, dmg: 78, r: 7.7, rate: 1.7, sp: 2.9 }] },
  mage: { n: '마법탑', d: '방어구를 무시하는 마력탄을 쏩니다. 갑옷 입은 오크와 트롤에게 강합니다.', air: 1, dt: 'magic', lv: [{ c: 100, dmg: 30, r: 6.5, rate: 1.4 }, { c: 150, dmg: 52, r: 7.1, rate: 1.25 }, { c: 220, dmg: 86, r: 7.7, rate: 1.1 }] },
  frost: { n: '서리탑', d: '주변의 모든 적을 얼려 느리게 만듭니다. 다른 탑 옆에 세우면 효과가 커집니다.', air: 1, dt: 'magic', lv: [{ c: 90, dmg: 4, r: 5, rate: 1.2, slow: .35 }, { c: 130, dmg: 8, r: 5.6, rate: 1.15, slow: .45 }, { c: 190, dmg: 13, r: 6.2, rate: 1.1, slow: .55 }] },
};
const TORDER = ['archer', 'cannon', 'mage', 'frost'];
const ENEMIES = {
  goblin: { n: '고블린', hp: 40, sp: 2.4, ar: 0, g: 7, lc: 1, sz: .9, hb: 1.6 },
  wolf: { n: '늑대', hp: 34, sp: 4.2, ar: 0, g: 8, lc: 1, sz: .9, hb: 1.45 },
  orc: { n: '오크 전사', hp: 150, sp: 1.8, ar: .45, g: 18, lc: 1, sz: 1.05, hb: 2.2 },
  bat: { n: '박쥐', hp: 46, sp: 3, ar: 0, g: 10, lc: 1, sz: .9, hb: .7, fly: 1 },
  shaman: { n: '고블린 주술사', hp: 85, sp: 2.1, ar: 0, mr: .5, g: 16, lc: 1, sz: .95, hb: 2, heal: 1 },
  troll: { n: '트롤', hp: 460, sp: 1.4, ar: .25, g: 45, lc: 2, sz: 1.3, hb: 3, regen: 5 },
  golem: { n: '바위 골렘', hp: 2600, sp: 1.0, ar: .35, g: 250, lc: 8, sz: 1.4, hb: 4.6, boss: 1 },
};
const WAVES = [
  [['goblin', 8, 1.1, 0]],
  [['goblin', 10, .9, 0], ['wolf', 4, 1.2, 6]],
  [['goblin', 8, .9, 0], ['orc', 3, 2.4, 4]],
  [['bat', 6, 1.2, 0], ['goblin', 8, .8, 3]],
  [['wolf', 10, .6, 0], ['orc', 4, 2, 5]],
  [['goblin', 10, .7, 0], ['orc', 5, 1.8, 3], ['shaman', 3, 2.5, 6]],
  [['bat', 10, .9, 0], ['wolf', 8, .6, 4]],
  [['orc', 6, 1.6, 0], ['troll', 1, 0, 8]],
  [['orc', 6, 1.5, 0], ['shaman', 5, 2, 2], ['bat', 8, .9, 6]],
  [['goblin', 15, .5, 0], ['wolf', 12, .5, 4], ['troll', 2, 4, 8]],
  [['orc', 10, 1.2, 0], ['shaman', 6, 1.6, 3], ['bat', 10, .7, 6]],
  [['troll', 3, 3.5, 0], ['wolf', 14, .45, 3], ['orc', 8, 1.2, 8]],
  [['goblin', 20, .4, 0], ['troll', 2, 4, 5], ['golem', 1, 0, 10]],
];
const MAPS = [
  { id: 'vale', n: '초록 골짜기', sub: '왕국 외곽의 평화롭던 골짜기. 균열에서 나온 첫 무리를 막아내십시오.', theme: 'grass', hm: 1, gold: 280, waves: [0, 1, 2, 3, 4, 5, 6, 7, 8, 12],
    path: [[-24, -6], [-17, -6], [-13, -11], [-7, -11], [-4, -4], [-8, 3], [-4, 10], [4, 10], [7, 3], [4, -4], [8, -11], [15, -11], [18, -3], [14, 4], [18, 9], [24, 9]] },
  { id: 'canyon', n: '붉은 협곡', sub: '모래바람 부는 협곡 길. 빠른 늑대 떼와 박쥐 무리가 몰려옵니다.', theme: 'desert', hm: 1.25, gold: 320, waves: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12],
    path: [[-24, 9], [-16, 9], [-12, 3], [-16, -4], [-10, -11], [-2, -9], [0, -1], [-4, 6], [3, 11], [10, 6], [8, -2], [12, -10], [19, -8], [20, 0], [24, 3]] },
  { id: 'pass', n: '얼음 고개', sub: '눈보라 속 마지막 관문. 트롤과 바위 골렘이 성채를 노립니다.', theme: 'snow', hm: 1.55, gold: 360, waves: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    path: [[-24, -11], [-17, -11], [-12, -5], [-17, 2], [-12, 10], [-3, 10], [1, 3], [-4, -4], [2, -11], [10, -11], [13, -4], [9, 4], [13, 11], [20, 8], [20, -2], [24, -5]] },
];
const THEMES = {
  grass: { g1: '#7cbf4a', g2: '#5e9e38', hill: '#9ab85e', edge: '#6a8a3a', dirt: '#b48c5a', sand: '#e6d39a', deep: '#2f7a8e', water: '#2a9ad0', fog: '#a8dcf2', rock: '#8e8a84', road: '#ffffff', sun: ['#fff2d8', 2.6], hemi: ['#ffffff', '#5a6a40', 1.15], exp: 1, roof: '#3a5ab0' },
  desert: { g1: '#e2b874', g2: '#cf9e5e', hill: '#c8804c', edge: '#b88a52', dirt: '#a8734a', sand: '#f0dca4', deep: '#23858e', water: '#28b4c4', fog: '#f2dcb8', rock: '#b4704a', road: '#ecd2b0', sun: ['#fff0d0', 2.8], hemi: ['#fff4e0', '#8a6040', 1.1], exp: 1, roof: '#b0442e' },
  snow: { g1: '#f2f6fc', g2: '#d6e2f0', hill: '#c6d2e2', edge: '#b4c2d6', dirt: '#97a2b2', sand: '#d4e4f0', deep: '#2a5a80', water: '#3a80b8', fog: '#d4e6f4', rock: '#7e8a98', road: '#c8d2e0', sun: ['#fff6ec', 2.4], hemi: ['#eaf2ff', '#7a8aa0', 1.25], exp: .92, roof: '#2a7a8a' },
};
const HX = 28, HZ = 18, PATH_Y = -.1, PAD_Y = .5;

/* ---------- 저장 ---------- */
const KEY = 'rune-guard-v1';
let SV = null; try { SV = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
SV = Object.assign({ stars: {}, mute: 0 }, SV || {});
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { } };

/* ---------- 렌더러 ---------- */
const view = $('#view');
const R = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
R.toneMapping = THREE.ACESFilmicToneMapping; R.outputColorSpace = THREE.SRGBColorSpace; view.appendChild(R.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .5, 400);
const comp = new EffectComposer(R, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
comp.addPass(new RenderPass(scene, cam)); const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .4, .45, .86); comp.addPass(bloom); comp.addPass(new OutputPass());
const ENV = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), .04).texture;
const hemi = new THREE.HemisphereLight('#ffffff', '#556', 1.1), sun = new THREE.DirectionalLight('#fff2d8', 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); { const c = sun.shadow.camera; c.left = -36; c.right = 36; c.top = 28; c.bottom = -28; c.near = 1; c.far = 140; }
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.position.set(-24, 44, 20); scene.add(hemi, sun, sun.target);
const ovc = $('#ov'), ov = ovc.getContext('2d'); let VW = 1, VH = 1;
const resize = () => { VW = view.clientWidth || innerWidth; VH = view.clientHeight || innerHeight; R.setSize(VW, VH); comp.setSize(VW, VH); cam.aspect = VW / VH; cam.updateProjectionMatrix(); const d = Math.min(devicePixelRatio, 2); ovc.width = VW * d; ovc.height = VH * d; ov.setTransform(d, 0, 0, d, 0, 0); fitZoom(); };

/* ---------- 텍스처 ---------- */
function ctex(w, h, draw, rep = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function speck(x, w, h, n, amt) { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * amt})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } }
const TX = {};
TX.stone = ctex(128, 128, (x, w, h) => { x.fillStyle = '#6e6a64'; x.fillRect(0, 0, w, h); const rows = 6, rh = h / rows; for (let j = 0; j < rows; j++) for (let i = -1; i < 5; i++) { const bx = i * 32 + (j % 2) * 16, v = 175 + Math.random() * 55 | 0; x.fillStyle = `rgb(${v},${v - 4},${v - 10})`; x.beginPath(); x.roundRect(bx + 2, j * rh + 2, 28, rh - 4, 3); x.fill(); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(bx + 3, j * rh + 3, 26, 2); } speck(x, w, h, 1500, .15); });
TX.roof = ctex(64, 64, (x, w, h) => { x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, w, h); for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { const cx = i * 16 + (j % 2) * 8 + 8, cy = j * 8; const v = 190 + Math.random() * 50 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.moveTo(cx - 8, cy); x.lineTo(cx + 8, cy); x.lineTo(cx + 8, cy + 5); x.quadraticCurveTo(cx, cy + 10, cx - 8, cy + 5); x.fill(); } });
TX.wood = ctex(64, 64, (x, w, h) => { for (let i = 0; i < 4; i++) { const v = 150 + Math.random() * 50 | 0; x.fillStyle = `rgb(${v},${v * .8 | 0},${v * .6 | 0})`; x.fillRect(i * 16, 0, 15, h); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(i * 16 + 15, 0, 1, h); } speck(x, w, h, 300, .2); });
TX.road = ctex(128, 256, (x, w, h) => { x.fillStyle = '#b8925e'; x.fillRect(0, 0, w, h); const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(70,45,20,.45)'); g.addColorStop(.12, 'rgba(70,45,20,0)'); g.addColorStop(.88, 'rgba(70,45,20,0)'); g.addColorStop(1, 'rgba(70,45,20,.45)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(80,55,30,.18)'; x.fillRect(w * .26, 0, 14, h); x.fillRect(w * .62, 0, 14, h); speck(x, w, h, 4000, .18); for (let i = 0; i < 70; i++) { const v = 150 + Math.random() * 60 | 0; x.fillStyle = `rgb(${v},${v * .9 | 0},${v * .75 | 0})`; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 3, 1.2 + Math.random() * 2, Math.random() * 3, 0, 7); x.fill(); } });
TX.detail = ctex(256, 256, (x, w, h) => { x.fillStyle = '#d0d0d0'; x.fillRect(0, 0, w, h); speck(x, w, h, 16000, .2); });
TX.waterN = (() => { const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), id = x.createImageData(S, S), hf = (i, j) => fbm(i / S * 8, j / S * 8, 3) + .5 * Math.sin((i + j) / S * 6.283 * 3);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const dx = hf((i + 1) % S, j) - hf((i - 1 + S) % S, j), dz = hf(i, (j + 1) % S) - hf(i, (j - 1 + S) % S), v = new V3(-dx * 4, -dz * 4, 1).normalize(), k = (j * S + i) * 4; id.data[k] = (v.x * .5 + .5) * 255; id.data[k + 1] = (v.y * .5 + .5) * 255; id.data[k + 2] = (v.z * .5 + .5) * 255; id.data[k + 3] = 255; }
  x.putImageData(id, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
const GLOW = ctex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }, false);
const BLOB = ctex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }, false);
const SCORCH = ctex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(10,6,4,.95)'); g.addColorStop(.6, 'rgba(30,18,10,.6)'); g.addColorStop(1, 'rgba(30,18,10,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }, false);

/* ---------- 재질, 형상 캐시 ---------- */
const MC = {};
const mat = (col, o = {}) => { const k = col + JSON.stringify(o, (k, v) => v && v.isTexture ? v.uuid : v); return MC[k] || (MC[k] = new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: .8, flatShading: true }, o))); };
const glowM = (col, i = 2) => mat('#000000', { emissive: col, emissiveIntensity: i, flatShading: false });
const SPH = new THREE.SphereGeometry(1, 14, 10), BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 10), CONE = new THREE.ConeGeometry(1, 1, 8), DOD = new THREE.DodecahedronGeometry(1, 0), OCT = new THREE.OctahedronGeometry(1, 0), ICO = new THREE.IcosahedronGeometry(1, 0);
const CONE4 = new THREE.ConeGeometry(1, 1, 4);
function part(par, g, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); par.add(o); return o; }
function limb(par, x, y, z, w, h, d, m) { const p = new THREE.Group(); p.position.set(x, y, z); par.add(p); part(p, BOX, m, 0, -h / 2, 0, w, h, d); return p; }
function blobGeo() { let g = new THREE.IcosahedronGeometry(1, 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = fbm(x * 1.7 + 4, y * 1.7 + z * 1.3 + 2, 3), s = .8 + n * .42; p.setXYZ(i, x * s, y * s * .92, z * s); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = .55 + .45 * clamp((y + 1) / 2, 0, 1) + (n - .5) * .3; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g; }
const BLOBG = blobGeo();

/* ---------- 파티클 ---------- */
class Parts {
  constructor(max, additive) {
    this.max = max; this.i = 0; this.add = additive; const g = new THREE.BufferGeometry();
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 3); this.s = new Float32Array(max); this.a = new Float32Array(max); this.v = new Float32Array(max * 3); this.l = new Float32Array(max); this.l0 = new Float32Array(max); this.gr = new Float32Array(max); this.gv = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('pc', new THREE.BufferAttribute(this.c, 3)); g.setAttribute('ps', new THREE.BufferAttribute(this.s, 1)); g.setAttribute('pa', new THREE.BufferAttribute(this.a, 1));
    this.mat = new THREE.ShaderMaterial({ uniforms: { sc: { value: 400 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec3 pc;attribute float ps,pa;uniform float sc;varying vec3 vc;varying float va;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=ps*sc/-mv.z;vc=pc;va=pa;}',
      fragmentShader: additive ? 'varying vec3 vc;varying float va;void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;float a=smoothstep(.5,0.,r)*va;gl_FragColor=vec4(vc*a*1.6,a);}' : 'varying vec3 vc;varying float va;void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;float a=smoothstep(.5,.1,r)*va;gl_FragColor=vec4(vc,a);}' });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; this.g = g; scene.add(this.pts);
  }
  emit(x, y, z, vx, vy, vz, life, col, size, grow = 0, grav = 0) { const i = this.i; this.i = (i + 1) % this.max; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.l[i] = this.l0[i] = life; this.c.set([col.r, col.g, col.b], i * 3); this.s[i] = size; this.gr[i] = grow; this.gv[i] = grav; }
  update(dt) {
    for (let i = 0; i < this.max; i++) { if (this.l[i] <= 0) { this.a[i] = 0; continue; } this.l[i] -= dt; const k = i * 3; this.v[k + 1] -= this.gv[i] * dt; const dr = Math.exp(-dt * 1.6); this.v[k] *= dr; this.v[k + 2] *= dr; this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt; this.s[i] = Math.max(0, this.s[i] + this.gr[i] * dt); const f = Math.max(0, this.l[i] / this.l0[i]); this.a[i] = this.add ? f : f * .6; }
    const at = this.g.attributes; at.position.needsUpdate = at.pc.needsUpdate = at.ps.needsUpdate = at.pa.needsUpdate = true;
  }
  clear() { this.l.fill(0); this.a.fill(0); }
}
const spark = new Parts(3000, true), smoke = new Parts(1500, false);
const _c = new THREE.Color(), _v = new V3(), _v2 = new V3();
function burst(p, n, col, spd, size, life, grav = 6, up = 3) { _c.set(col); for (let i = 0; i < n; i++) spark.emit(p.x, p.y, p.z, rnd(-spd, spd), rnd(0, up) + rnd(0, spd) * .5, rnd(-spd, spd), rnd(life * .5, life), _c, size * rnd(.6, 1.2), 0, grav); }
function puff(p, n, col, size, life, spd = 1.2) { _c.set(col); for (let i = 0; i < n; i++) smoke.emit(p.x + rnd(-.3, .3), p.y + rnd(0, .3), p.z + rnd(-.3, .3), rnd(-spd, spd), rnd(.4, 1.6), rnd(-spd, spd), rnd(life * .6, life), _c, size * rnd(.7, 1.2), size * 1.2, -.2); }

/* ---------- 길, 지형 ---------- */
let PATH = null, TH = null, MAP = null, W = null, PADS = [], padHits = [], castlePos = new V3(), cavePos = new V3(), water = null, flags = [], portalM = null;
function buildPath(pts) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], 0, p[1])), false, 'centripetal'), len = c.getLength(), n = Math.ceil(len / .25), sp = c.getSpacedPoints(n);
  const P = { n, len, step: len / n, x: new Float32Array(n + 1), z: new Float32Array(n + 1), tx: new Float32Array(n + 1), tz: new Float32Array(n + 1) };
  for (let i = 0; i <= n; i++) { P.x[i] = sp[i].x; P.z[i] = sp[i].z; }
  for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1), dx = P.x[b] - P.x[a], dz = P.z[b] - P.z[a], l = Math.hypot(dx, dz) || 1; P.tx[i] = dx / l; P.tz[i] = dz / l; }
  return P;
}
function pathAt(d, off, out) { const P = PATH; let f = clamp(d / P.step, 0, P.n - .0001); const i = f | 0; f -= i; const tx = lerp(P.tx[i], P.tx[i + 1], f), tz = lerp(P.tz[i], P.tz[i + 1], f), l = Math.hypot(tx, tz) || 1; out.set(lerp(P.x[i], P.x[i + 1], f) + tz / l * off, PATH_Y, lerp(P.z[i], P.z[i + 1], f) - tx / l * off); return Math.atan2(tx, tz); }
function pathDist(x, z, stride = 1) { let b = 1e9; const P = PATH; for (let i = 0; i <= P.n; i += stride) { const dx = P.x[i] - x, dz = P.z[i] - z, d = dx * dx + dz * dz; if (d < b) b = d; } return Math.sqrt(b); }
function islandD(x, z) { const a = HX - 6, b = HZ - 6, qx = Math.abs(x) - a, qz = Math.abs(z) - b; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 6; }
function Hraw(x, z, dp) {
  const e = islandD(x, z) + (fbm(x * .09 + 7, z * .09, 3) - .5) * 3.2;
  let h = .22 + (fbm(x * .11, z * .11, 3) - .5) * .35 + Math.max(0, fbm(x * .06 + 11, z * .06 + 5, 4) - .5) * 9 * sst(3.5, 9, dp);
  h = lerp(h, -3.2, sst(-3.5, 2.5, e));
  const dc = Math.hypot(x - castlePos.x, z - castlePos.z); h = lerp(.2, h, sst(5, 8, dc));
  const dv = Math.hypot(x - cavePos.x, z - cavePos.z); h = lerp(Math.max(h, .2), h, sst(3, 6, dv));
  return lerp(-.12, h, sst(1.5, 2.9, dp));
}
function H(x, z, dp = pathDist(x, z, 2)) { let h = Hraw(x, z, dp); for (const p of PADS) { const d = Math.hypot(x - p.x, z - p.z); if (d < 2.8) h = lerp(.18, h, sst(1.6, 2.8, d)); } return h; }
function colAt(x, z, h, dp, c) {
  const n = fbm(x * .25, z * .25, 3); c.set(TH.g1).lerp(_c.set(TH.g2), sst(.35, .7, n));
  if (h > .7) c.lerp(_c.set(TH.hill), sst(.7, 2.6, h) * .75);
  if (dp < 2.8) c.lerp(_c.set(TH.edge), (1 - sst(1.7, 2.8, dp)) * .6);
  if (dp < 1.75) c.set(TH.dirt);
  if (h < -.15) c.lerp(_c.set(TH.sand), sst(-.15, -.45, h));
  if (h < -1.1) c.lerp(_c.set(TH.deep), sst(-1.1, -2.6, h) * .8);
}
function scatter(n, seed, minPath = 2.6, minPad = 2.2, edge = -2.5) {
  const r = rng(seed), out = []; let tries = 0;
  while (out.length < n && tries++ < n * 30) { const x = rnd(-HX, HX), z = rnd(-HZ, HZ); r(); if (islandD(x, z) + (fbm(x * .09 + 7, z * .09, 3) - .5) * 3.2 > edge) continue; const dp = pathDist(x, z, 4); if (dp < minPath) continue; if (PADS.some(p => Math.hypot(p.x - x, p.z - z) < minPad)) continue; if (Math.hypot(x - castlePos.x, z - castlePos.z) < 7 || Math.hypot(x - cavePos.x, z - cavePos.z) < 4.5) continue; out.push({ x, z, y: H(x, z, dp), r: Math.random() }); }
  return out;
}
function inst(geo, m, list, cast = true) {
  const im = new THREE.InstancedMesh(geo, m, Math.max(1, list.length)), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new V3(), p = new V3(), c = new THREE.Color();
  list.forEach((o, i) => { p.set(o.x, o.y || 0, o.z); e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e); s.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1); m4.compose(p, q, s); im.setMatrixAt(i, m4); if (o.c) im.setColorAt(i, c.set(o.c)); });
  im.count = list.length; im.castShadow = cast; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; W.add(im); return im;
}
function disposeObj(o) { o.traverse(m => { if (m.geometry && !m.geometry.shared) m.geometry.dispose(); }); }
[SPH, BOX, CYL, CONE, DOD, OCT, ICO, CONE4, BLOBG].forEach(g => g.shared = true);

function buildWorld(mi) {
  if (W) { disposeObj(W); scene.remove(W); }
  MAP = MAPS[mi]; TH = THEMES[MAP.theme]; W = new THREE.Group(); scene.add(W); flags = [];
  PATH = buildPath(MAP.path);
  { const p = new V3(); pathAt(PATH.len, 0, p); const t = [PATH.tx[PATH.n], PATH.tz[PATH.n]]; castlePos.set(p.x + t[0] * 2.6, 0, p.z + t[1] * 2.6); pathAt(0, 0, p); cavePos.set(p.x - PATH.tx[0] * .8, 0, p.z - PATH.tz[0] * .8); }
  scene.background = new THREE.Color(TH.fog); scene.fog = new THREE.Fog(TH.fog, 75, 170);
  hemi.color.set(TH.hemi[0]); hemi.groundColor.set(TH.hemi[1]); hemi.intensity = TH.hemi[2]; sun.color.set(TH.sun[0]); sun.intensity = TH.sun[1]; R.toneMappingExposure = TH.exp;
  // 탑 터
  PADS = []; padHits = []; let side = 1; const p = new V3();
  for (let d = 6; d < PATH.len - 5 && PADS.length < 22; d += 2.6) { pathAt(d, 0, p); const i = Math.round(d / PATH.step), tx = PATH.tx[i], tz = PATH.tz[i];
    for (const s of [side, -side]) { const x = p.x + tz * s * 3.5, z = p.z - tx * s * 3.5; if (Math.abs(x) > HX - 4 || Math.abs(z) > HZ - 3.5) continue; if (islandD(x, z) > -3) continue; if (pathDist(x, z) < 3.05) continue; if (PADS.some(o => Math.hypot(o.x - x, o.z - z) < 3.9)) continue; if (Math.hypot(x - castlePos.x, z - castlePos.z) < 6.5 || Math.hypot(x - cavePos.x, z - cavePos.z) < 4) continue; PADS.push({ x, z, tower: null }); break; }
    side = -side; }
  // 지형
  const SX = HX * 2 + 34, SZ = HZ * 2 + 34, g = new THREE.PlaneGeometry(SX, SZ, 172, 132); g.rotateX(-Math.PI / 2);
  const pa = g.attributes.position, col = new Float32Array(pa.count * 3), c = new THREE.Color();
  for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i), dp = pathDist(x, z, 2), h = H(x, z, dp); pa.setY(i, h); colAt(x, z, h, dp, c); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); TX.detail.repeat.set(SX / 6, SZ / 6);
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: TX.detail, roughness: .95 })); ground.receiveShadow = true; W.add(ground);
  // 물
  TX.waterN.repeat.set(40, 40); water = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: TH.water, roughness: .12, metalness: .1, normalMap: TX.waterN, normalScale: new THREE.Vector2(.5, .5), envMap: ENV, envMapIntensity: .7, transparent: true, opacity: .86 }));
  water.rotation.x = -Math.PI / 2; water.position.y = -.55; W.add(water);
  // 길
  { const N = PATH.n, hw = 1.45, pos = [], uv = [], idx = []; for (let i = 0; i <= N; i++) { const x = PATH.x[i], z = PATH.z[i], lx = PATH.tz[i], lz = -PATH.tx[i]; pos.push(x - lx * hw, -.07, z - lz * hw, x + lx * hw, -.07, z + lz * hw); const v = i * PATH.step / 5; uv.push(0, v, 1, v); if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); rg.computeVertexNormals();
    const rm = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: TH.road, map: TX.road, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); rm.receiveShadow = true; W.add(rm);
    const st = []; for (let i = 0; i <= N; i += 3) for (const s of [-1, 1]) { const h = hash(i, s); st.push({ x: PATH.x[i] + PATH.tz[i] * s * (hw + .15 + h * .2), y: -.08, z: PATH.z[i] - PATH.tx[i] * s * (hw + .15 + h * .2), s: .16 + h * .16, sy: .1 + h * .1, ry: h * 6, c: h > .5 ? TH.rock : '#a8a49c' }); }
    inst(DOD, mat('#ffffff', { roughness: .9 }), st, false); }
  // 탑 터 모형
  const padM = mat('#ffffff', { map: TX.stone, flatShading: false, roughness: .9 }), padTop = mat('#8a8274', { roughness: .95 }), flagM = mat('#d8b04a', { side: THREE.DoubleSide });
  for (const pd of PADS) { const gp = new THREE.Group(); gp.position.set(pd.x, .18, pd.z); W.add(gp); const b = part(gp, CYL, padM, 0, .16, 0, 1.3, .32, 1.3); b.castShadow = b.receiveShadow = true; part(gp, CYL, padTop, 0, .33, 0, 1.12, .04, 1.12).receiveShadow = true;
    const fl = new THREE.Group(); fl.position.set(.55, .35, .55); gp.add(fl); part(fl, CYL, mat('#6a4a2a'), 0, .5, 0, .035, 1, .035); part(fl, BOX, flagM, .2, .85, 0, .4, .26, .02); pd.flag = fl; pd.g = gp;
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 4, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(pd.x, 1.8, pd.z); hit.userData.pad = pd; W.add(hit); padHits.push(hit); }
  scenery(); buildCastle(); buildCave();
  R.shadowMap.needsUpdate = true;
}
function scenery() {
  const id = MAP.theme, rocks = scatter(45, 21, 2.4, 2, -1.2);
  inst(DOD, mat(TH.rock, { roughness: .9 }), rocks.map(t => ({ x: t.x, y: t.y + .1, z: t.z, s: .35 + t.r * .9, sy: .3 + t.r * .6, ry: t.r * 6, rx: t.r * 2 })));
  if (id === 'grass' || id === 'desert') { const tf = scatter(id === 'grass' ? 1600 : 500, 22, 1.9, 1.5, -1.5); const cols = id === 'grass' ? ['#6aae3a', '#8ac44a', '#5a9a30', '#7ab842'] : ['#c8a050', '#b89040', '#d8b060'];
    inst(CONE4, mat('#ffffff'), tf.map(t => ({ x: t.x, y: t.y, z: t.z, s: .12 + t.r * .08, sy: .3 + t.r * .35, ry: t.r * 6, rz: (t.r - .5) * .4, c: cols[(t.r * cols.length) | 0] })), false); }
  if (id === 'grass') {
    const trees = scatter(80, 23, 3.6, 3), tk = [], bl = [];
    for (const t of trees) { const s = .36 + t.r * .3, cc = ['#4f9a34', '#5eaa3c', '#3f8a2e', '#6ab040'][(t.r * 4) | 0]; tk.push({ x: t.x, y: t.y, z: t.z, s, sy: s }); for (let k = 0; k < 3; k++) { const a = k * 2.1 + t.r * 6; bl.push({ x: t.x + Math.cos(a) * 1.1 * s, y: t.y + (3.4 + (k % 2) * .8) * s, z: t.z + Math.sin(a) * 1.1 * s, s: (1.5 + hash(k, t.x) * .6) * s, ry: a, c: cc }); } bl.push({ x: t.x, y: t.y + 4.6 * s, z: t.z, s: 1.6 * s, c: cc }); }
    const tg = new THREE.CylinderGeometry(.16, .28, 4, 7); tg.translate(0, 2, 0); inst(tg, mat('#7a5a3a'), tk); inst(BLOBG, mat('#ffffff', { vertexColors: true, flatShading: false, roughness: .9 }), bl);
    const bu = scatter(45, 24, 2.3, 2); inst(BLOBG, mat('#ffffff', { vertexColors: true, flatShading: false, roughness: .9 }), bu.map(t => ({ x: t.x, y: t.y + .3, z: t.z, s: .5 + t.r * .4, sy: .4 + t.r * .3, c: t.r > .5 ? '#4a8a30' : '#5a9a38' })));
    const fl = scatter(320, 25, 2, 1.6); inst(SPH, mat('#ffffff', { flatShading: false }), fl.map(t => ({ x: t.x, y: t.y + .12, z: t.z, s: .09, c: ['#ffffff', '#ffd84a', '#ff7aa8', '#b88aff', '#ff6a4a'][(t.r * 5) | 0] })), false);
  } else if (id === 'desert') {
    const ca = scatter(50, 33, 3.4, 2.8), cm = mat('#5f9a45'), tr = [], ar = [];
    for (const t of ca) { const s = .45 + t.r * .4; tr.push({ x: t.x, y: t.y + 1.3 * s, z: t.z, sx: .28 * s, sy: 2.6 * s, sz: .28 * s }); for (const sd of [-1, 1]) if (hash(t.x, sd) > .3) { const a = t.r * 6; ar.push({ x: t.x + Math.cos(a) * sd * .5 * s, y: t.y + (1.2 + hash(sd, t.z)) * s, z: t.z + Math.sin(a) * sd * .5 * s, sx: .2 * s, sy: .9 * s, sz: .2 * s, ry: a }); } }
    const cg = new THREE.CapsuleGeometry(1, 1, 4, 8); cg.scale(1, .5, 1); inst(cg, cm, tr); inst(cg, cm, ar);
    const me = scatter(14, 34, 5, 3.5, -3); inst(new THREE.CylinderGeometry(1, 1.25, 1, 7), mat('#c07a4a'), me.map(t => ({ x: t.x, y: t.y + 1, z: t.z, s: 1.2 + t.r * 1.4, sy: 1.6 + t.r * 2.4, ry: t.r * 6 })));
    const bu = scatter(40, 35, 2.3, 2); inst(BLOBG, mat('#ffffff', { vertexColors: true, flatShading: false }), bu.map(t => ({ x: t.x, y: t.y + .2, z: t.z, s: .4 + t.r * .3, sy: .3, c: '#9a8a48' })));
    const pa = scatter(10, 36, 4, 3.5); const tg = new THREE.CylinderGeometry(.11, .17, 3.2, 6); tg.translate(0, 1.6, 0); inst(tg, mat('#8a6a48'), pa.map(t => ({ x: t.x, y: t.y, z: t.z, rz: (t.r - .5) * .3 })));
    const lv = []; pa.forEach(t => { for (let k = 0; k < 6; k++) lv.push({ x: t.x - 3.2 * Math.sin((t.r - .5) * .3), y: t.y + 3.15, z: t.z, ry: k / 6 * 6.283 + t.r, rx: .55, s: 1, sx: .3, sy: .04, sz: 1.5, c: k % 2 ? '#4a9a3a' : '#5aaa42' }); });
    const lg = new THREE.BoxGeometry(1, 1, 1); lg.translate(0, 0, .5); inst(lg, mat('#ffffff'), lv);
  } else {
    const pines = scatter(110, 43, 3.4, 2.8), tk = [], cg = [], cs = [];
    for (const t of pines) { const s = .42 + t.r * .4; tk.push({ x: t.x, y: t.y, z: t.z, s }); for (let k = 0; k < 3; k++) { cg.push({ x: t.x, y: t.y + (1.3 + k * 1.25) * s, z: t.z, s: s * (1.8 - k * .45), sy: s * 1.7, ry: t.r * 6 }); cs.push({ x: t.x, y: t.y + (1.62 + k * 1.25) * s, z: t.z, s: s * (1.45 - k * .38), sy: s * 1.1, ry: t.r * 6 + .3 }); } }
    const tg = new THREE.CylinderGeometry(.14, .24, 1.8, 6); tg.translate(0, .9, 0); inst(tg, mat('#5a4030'), tk);
    const cn = new THREE.ConeGeometry(1, 1, 8); cn.translate(0, .5, 0); inst(cn, mat('#2a5a46'), cg); inst(cn, mat('#f6faff', { roughness: .6 }), cs);
    const mo = scatter(40, 44, 2.3, 2); inst(BLOBG, mat('#ffffff', { vertexColors: true, flatShading: false, roughness: .6 }), mo.map(t => ({ x: t.x, y: t.y, z: t.z, s: .7 + t.r * .7, sy: .35 + t.r * .3, c: '#f4f8ff' })));
    const ic = scatter(18, 45, 3, 2.5); inst(OCT, new THREE.MeshStandardMaterial({ color: '#bfefff', emissive: '#3ab8ff', emissiveIntensity: .5, roughness: .1, envMap: ENV, flatShading: true }), ic.map(t => ({ x: t.x, y: t.y + .5, z: t.z, sx: .35, sy: 1 + t.r, sz: .35, rz: (t.r - .5) * .6, ry: t.r * 6 })));
  }
}
function buildCastle() {
  const g = new THREE.Group(), t = [PATH.tx[PATH.n], PATH.tz[PATH.n]]; g.position.set(castlePos.x, .15, castlePos.z); g.rotation.y = Math.atan2(t[0], t[1]); W.add(g);
  const st = mat('#ffffff', { map: TX.stone, flatShading: false, roughness: .9 }), roof = mat(TH.roof, { map: TX.roof, roughness: .7 }), dk = mat('#1a1410'), gold = mat('#f2c75c', { metalness: .8, roughness: .3, envMap: ENV });
  const sh = o => { o.castShadow = o.receiveShadow = true; return o; };
  sh(part(g, BOX, st, 0, 1.4, 0, 8, 2.8, 1.2)); for (let i = -3.5; i <= 3.5; i += 1) sh(part(g, BOX, st, i, 3.0, -.4, .5, .5, .4));
  sh(part(g, BOX, dk, 0, .95, -.62, 1.8, 1.9, .1)); sh(part(g, CYL, dk, 0, 1.9, -.62, .9, .1, .9, Math.PI / 2));
  for (const s of [-1, 1]) { sh(part(g, CYL, st, s * 4.2, 2.3, 0, 1.25, 4.6, 1.25)); sh(part(g, CONE, roof, s * 4.2, 5.5, 0, 1.6, 1.9, 1.6)); part(g, SPH, gold, s * 4.2, 6.55, 0, .14, .14, .14); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; sh(part(g, BOX, st, s * 4.2 + Math.cos(a) * 1.15, 4.75, Math.sin(a) * 1.15, .4, .45, .4, 0, -a)); } }
  sh(part(g, BOX, st, 0, 3, 3, 4.5, 6, 4)); sh(part(g, CONE4, roof, 0, 7.1, 3, 3.6, 2.4, 3.6, 0, Math.PI / 4));
  for (const [x, z] of [[-1.9, 1.2], [1.9, 1.2], [-1.9, 4.8], [1.9, 4.8]]) { sh(part(g, CYL, st, x, 4.2, z, .55, 8.4, .55)); sh(part(g, CONE, roof, x, 9.1, z, .8, 1.6, .8)); }
  const wm = glowM('#ffd27a', 1.4); for (const x of [-1, 1]) part(g, BOX, wm, x, 4.2, .98, .35, .6, .05);
  for (const [x, y, z, c] of [[-4.2, 7.7, 0, '#e2493a'], [4.2, 7.7, 0, '#e2493a'], [0, 9.3, 3, '#f2c75c']]) { part(g, CYL, mat('#5a4a3a'), x, y - .4, z, .04, 1.6, .04); const fg = new THREE.PlaneGeometry(1.1, .6, 8, 1); fg.translate(.55, 0, 0); const f = new THREE.Mesh(fg, mat(c, { side: THREE.DoubleSide, flatShading: false })); f.position.set(x, y + .1, z); g.add(f); flags.push(f); }
}
function buildCave() {
  const g = new THREE.Group(); g.position.set(cavePos.x, 0, cavePos.z); g.rotation.y = Math.atan2(PATH.tx[0], PATH.tz[0]); W.add(g);
  const rm = mat(TH.rock, { roughness: .95 }); for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI, r = 2.6; const o = part(g, DOD, rm, Math.cos(a) * r, Math.sin(a) * r * 1.05, -.4, .9 + hash(k, 1) * .5, .9 + hash(k, 2) * .5, 1.1, hash(k, 3) * 3, hash(k, 4) * 3); o.castShadow = true; }
  for (const s of [-1, 1]) part(g, DOD, rm, s * 3.6, .6, -1, 1.6, 1.3, 1.8, 1, 2).castShadow = true;
  part(g, DOD, rm, 0, 3.2, -1.4, 2.6, 1.4, 2.2).castShadow = true;
  portalM = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float t;varying vec2 vUv;void main(){vec2 p=vUv-.5;float r=length(p)*2.;float a=atan(p.y,p.x);float s=sin(a*5.+t*2.-r*9.)*.5+.5;vec3 c=mix(vec3(.05,0.,.12),vec3(.75,.2,1.3),s*(1.-r)*1.2)+vec3(1.,.4,1.4)*pow(1.-r,4.)*.9;gl_FragColor=vec4(c,smoothstep(1.,.85,r));}' });
  const pm = new THREE.Mesh(new THREE.CircleGeometry(2.3, 40), portalM); pm.position.set(0, 1.5, -.5); pm.scale.y = 1.05; g.add(pm);
}

/* ---------- 탑 모형 ---------- */
const TINT = { archer: '#efe2cc', cannon: '#cfc8c0', mage: '#ddd2ee', frost: '#dce9fa' };
function makeTower(type, lv) {
  const g = new THREE.Group(), st = mat(TINT[type], { map: TX.stone, flatShading: false, roughness: .9 }), wood = mat('#ffffff', { map: TX.wood }), gold = mat('#f2c75c', { metalness: .85, roughness: .3, envMap: ENV, flatShading: false });
  const sh = o => { o.castShadow = true; o.receiveShadow = true; return o; }; let head = null, crystal = null, orbit = null, top = 0;
  sh(part(g, CYL, mat('#9a948a', { map: TX.stone, flatShading: false }), 0, .14, 0, 1.2, .28, 1.2));
  const crenel = (y, r, n, s = .3) => { for (let k = 0; k < n; k++) { const a = k / n * 6.283; sh(part(g, BOX, st, Math.cos(a) * r, y, Math.sin(a) * r, s, .3, s, 0, -a)); } };
  if (type === 'archer') {
    const h = 1.7 + lv * .5; sh(part(g, CYL, st, 0, .28 + h / 2, 0, .8, h, .8)).scale.set(.8, h, .8); top = .28 + h; sh(part(g, CYL, wood, 0, top + .1, 0, 1.02, .2, 1.02));
    if (lv >= 1) crenel(top + .34, .9, 8, .28);
    for (let k = 0; k < 4; k++) { const a = k / 4 * 6.283 + .78; sh(part(g, CYL, wood, Math.cos(a) * .72, top + .75, Math.sin(a) * .72, .07, 1.1, .07)); }
    const rc = ['#c8452e', '#2f6ac8', '#7a2ab8'][lv]; sh(part(g, CONE, mat(rc, { map: TX.roof }), 0, top + 1.3 + (lv === 2 ? .15 : 0), 0, 1.3, 1.05 + lv * .25, 1.3));
    if (lv === 2) { part(g, SPH, gold, 0, top + 2.15, 0, .13, .13, .13); part(g, BOX, mat('#e2493a', { side: THREE.DoubleSide }), .35, top + 2.3, 0, .55, .3, .02); part(g, CYL, mat('#5a4a3a'), 0, top + 2.2, 0, .03, .7, .03); }
    head = new THREE.Group(); head.position.set(0, top + .2, 0); g.add(head);
    part(head, CYL, mat('#3f7a3a'), 0, .28, 0, .17, .5, .17); part(head, SPH, mat('#f0c8a0'), 0, .64, 0, .14, .14, .14); part(head, CONE, mat('#2f6a2e'), 0, .78, -.02, .17, .26, .17);
    part(head, new THREE.TorusGeometry(.3, .025, 5, 12, Math.PI), mat('#6a4020'), 0, .42, .22, 1, 1, 1, 0, Math.PI / 2, Math.PI / 2);
  } else if (type === 'cannon') {
    const h = 1.1 + lv * .35; sh(part(g, CYL, st, 0, .28 + h / 2, 0, 1.08, h, 1.08)); top = .28 + h; sh(part(g, CYL, st, 0, top + .1, 0, 1.16, .2, 1.16)); crenel(top + .35, 1.02, 10, .3);
    head = new THREE.Group(); head.position.set(0, top + .2, 0); g.add(head);
    sh(part(head, CYL, wood, 0, .15, 0, .62, .3, .62)); const metal = mat('#2c2e33', { metalness: .7, roughness: .35, envMap: ENV, flatShading: false });
    const bs = lv === 2 ? [-.24, .24] : [0]; for (const bx of bs) { const br = new THREE.Group(); br.position.set(bx, .55, 0); br.rotation.x = -.28; head.add(br); sh(part(br, CYL, metal, 0, 0, .35, .22 + lv * .03, 1.4 + lv * .15, .22 + lv * .03, Math.PI / 2)); sh(part(br, CYL, metal, 0, 0, 1.05 + lv * .07, .28 + lv * .03, .14, .28 + lv * .03, Math.PI / 2)); if (lv >= 1) part(br, CYL, gold, 0, 0, .1, .26 + lv * .03, .08, .26 + lv * .03, Math.PI / 2); part(br, SPH, metal, 0, 0, -.38, .27, .27, .27); }
    for (const s of [-1, 1]) sh(part(head, CYL, wood, s * .5, .32, 0, .26, .1, .26, 0, 0, Math.PI / 2));
  } else if (type === 'mage') {
    const h = 2.1 + lv * .55; sh(part(g, CYL, st, 0, .28 + h / 2, 0, .66, h, .66)); top = .28 + h; sh(part(g, CYL, st, 0, top + .1, 0, .95, .2, .95));
    for (let k = 0; k < 4; k++) { const a = k / 4 * 6.283 + .78; sh(part(g, CYL, gold, Math.cos(a) * .7, top + .8, Math.sin(a) * .7, .06, 1.3, .06)); }
    const rc = ['#6a3ab0', '#4a2aa0', '#2a1a70'][lv]; sh(part(g, CONE, mat(rc, { map: TX.roof }), 0, top + 2.05 + lv * .15, 0, 1.05, 1.5 + lv * .3, 1.05)); part(g, SPH, gold, 0, top + 2.85 + lv * .3, 0, .12, .12, .12);
    crystal = part(g, OCT, new THREE.MeshStandardMaterial({ color: '#d8b0ff', emissive: '#a050ff', emissiveIntensity: 1.6 + lv * .5, roughness: .15, envMap: ENV, flatShading: true }), 0, top + .85, 0, .3 + lv * .05, .45 + lv * .07, .3 + lv * .05);
    if (lv >= 1) { orbit = new THREE.Group(); orbit.position.set(0, top + .85, 0); g.add(orbit); for (let k = 0; k < 1 + lv * 2; k++) { const a = k / (1 + lv * 2) * 6.283; part(orbit, SPH, glowM('#c890ff', 2.5), Math.cos(a) * .55, 0, Math.sin(a) * .55, .07, .07, .07); } }
    head = crystal;
  } else {
    const h = 1.6 + lv * .45; sh(part(g, CYL, st, 0, .28 + h / 2, 0, .84, h, .84)); top = .28 + h; sh(part(g, CYL, st, 0, top + .1, 0, 1, .2, 1)); crenel(top + .32, .9, 8, .26);
    const ice = new THREE.MeshStandardMaterial({ color: '#c8f2ff', emissive: '#38b8ff', emissiveIntensity: .7 + lv * .3, roughness: .08, metalness: .1, envMap: ENV, flatShading: true });
    crystal = new THREE.Group(); crystal.position.set(0, top + .2, 0); g.add(crystal); part(crystal, OCT, ice, 0, .9 + lv * .15, 0, .32, .9 + lv * .15, .32);
    const n = 4 + lv * 2; for (let k = 0; k < n; k++) { const a = k / n * 6.283, r = .42; part(crystal, OCT, ice, Math.cos(a) * r, .45, Math.sin(a) * r, .14, .45 + hash(k, lv) * .3, .14, Math.sin(a) * .5, 0, -Math.cos(a) * .5); }
    head = crystal;
  }
  return { g, head, crystal, orbit, top };
}

/* ---------- 적 모형 ---------- */
const ICEM = new THREE.MeshBasicMaterial({ color: '#8fe4ff', transparent: true, opacity: .55, depthWrite: false }), ICEG = new THREE.RingGeometry(.45, .75, 24); ICEG.rotateX(-Math.PI / 2); ICEG.shared = true;
const BLOBM = new THREE.MeshBasicMaterial({ map: BLOB, transparent: true, depthWrite: false }), BLOBP = new THREE.PlaneGeometry(1, 1); BLOBP.rotateX(-Math.PI / 2); BLOBP.shared = true;
let WINGG = null;
function makeEnemy(type) {
  const T = ENEMIES[type], g = new THREE.Group(), b = new THREE.Group(); g.add(b); const legs = [], arms = [], wings = [];
  const eye = c => glowM(c, 1.6);
  switch (type) {
    case 'goblin': { const sk = mat('#74b843'), cl = mat('#7a5232');
      part(b, SPH, sk, 0, .74, 0, .34, .36, .3); part(b, CYL, cl, 0, .5, 0, .33, .22, .3); part(b, SPH, sk, 0, 1.15, .02, .3, .27, .27);
      for (const s of [-1, 1]) { part(b, CONE, sk, s * .33, 1.2, -.02, .09, .34, .06, 0, 0, -s * 1.25); part(b, SPH, eye('#ffd400'), s * .1, 1.17, .24, .05, .055, .04); legs.push(limb(b, s * .14, .42, 0, .13, .38, .15, cl)); }
      const a = limb(b, .38, .88, 0, .1, .36, .1, sk); part(a, CYL, mat('#8a5a32'), 0, -.42, .16, .06, .5, .06, 1.1); arms.push(a, limb(b, -.38, .88, 0, .1, .34, .1, sk)); break; }
    case 'wolf': { const f = mat('#7d828c'), d = mat('#4a4e56');
      part(b, SPH, f, 0, .78, 0, .38, .36, .72); part(b, SPH, f, 0, .98, .66, .28, .26, .28); part(b, BOX, d, 0, .9, .95, .17, .15, .32); part(b, SPH, mat('#1a1a1a'), 0, .93, 1.11, .05, .05, .05);
      for (const s of [-1, 1]) { part(b, CONE4, d, s * .13, 1.24, .6, .08, .22, .06); part(b, SPH, eye('#ff3a2a'), s * .11, 1.03, .88, .04, .04, .03); for (const z of [-.42, .42]) legs.push(limb(b, s * .2, .62, z, .13, .58, .13, d)); }
      part(b, CONE, f, 0, .9, -.82, .1, .62, .1, -1.9); break; }
    case 'orc': { const sk = mat('#4f7f3a'), mt = mat('#7d8088', { metalness: .6, roughness: .45, envMap: ENV }), lt = mat('#5a3a22');
      part(b, SPH, sk, 0, 1.05, 0, .52, .55, .45); part(b, BOX, mt, 0, 1.1, .08, .8, .55, .55); part(b, CYL, lt, 0, .62, 0, .45, .25, .4); part(b, SPH, sk, 0, 1.68, .05, .3, .28, .29); part(b, SPH, mt, 0, 1.76, .02, .33, .22, .33);
      for (const s of [-1, 1]) { part(b, SPH, mt, s * .56, 1.36, 0, .22, .2, .22); part(b, CONE, mat('#e8e0c8'), s * .22, 1.95, 0, .05, .25, .05, 0, 0, -s * .5); part(b, SPH, eye('#ff4a1a'), s * .1, 1.7, .27, .045, .045, .03); legs.push(limb(b, s * .22, .55, 0, .22, .52, .24, lt)); }
      const a = limb(b, .66, 1.3, 0, .17, .55, .17, sk); part(a, CYL, mat('#5a3a22'), 0, -.6, .3, .05, 1.1, .05, 1.2); part(a, BOX, mt, 0, -.4, .78, .06, .45, .32, 1.2); arms.push(a, limb(b, -.66, 1.3, 0, .17, .5, .17, sk)); break; }
    case 'bat': { const f = mat('#5a3a7a'), wm = mat('#3a2450', { side: THREE.DoubleSide });
      if (!WINGG) { const s = new THREE.Shape(); s.moveTo(0, .12); s.lineTo(.5, .36); s.lineTo(1, .22); s.lineTo(.86, -.14); s.lineTo(.66, 0); s.lineTo(.46, -.2); s.lineTo(.26, -.04); s.lineTo(0, -.12); WINGG = new THREE.ShapeGeometry(s); WINGG.rotateX(-Math.PI / 2); WINGG.shared = true; }
      part(b, SPH, f, 0, 0, 0, .28, .3, .3); for (const s of [-1, 1]) { part(b, CONE4, f, s * .13, .34, 0, .07, .2, .06); part(b, SPH, eye('#ffe04a'), s * .1, .08, .25, .045, .045, .03); const w = new THREE.Group(); w.position.set(s * .2, .02, 0); b.add(w); part(w, WINGG, wm, 0, 0, 0, s * 1.05, 1, 1.1); wings.push(w); } break; }
    case 'shaman': { const sk = mat('#74b843'), rb = mat('#6a3a9a');
      part(b, CONE, rb, 0, .58, 0, .46, 1.15, .46); part(b, SPH, sk, 0, 1.28, .03, .27, .25, .25); part(b, CONE, mat('#4a2a7a'), 0, 1.52, -.02, .32, .55, .32);
      for (const s of [-1, 1]) { part(b, CONE, sk, s * .3, 1.3, -.02, .08, .3, .05, 0, 0, -s * 1.25); part(b, SPH, eye('#7aff4a'), s * .09, 1.3, .22, .045, .05, .03); }
      const a = limb(b, .4, 1.05, 0, .1, .3, .1, rb); part(a, CYL, mat('#6a4a2a'), 0, -.1, .1, .035, 1.6, .035); part(a, SPH, glowM('#6aff5a', 2.4), 0, .72, .1, .13, .13, .13); arms.push(a); break; }
    case 'troll': { const sk = mat('#6f8fa3'), lt = mat('#5a4030');
      part(b, SPH, sk, 0, 1.45, 0, .78, .78, .66); part(b, SPH, mat('#8aa6b6'), 0, 1.3, .3, .55, .55, .45); part(b, CYL, lt, 0, .86, 0, .62, .32, .55); part(b, SPH, sk, 0, 2.15, .32, .34, .3, .32);
      for (const s of [-1, 1]) { part(b, CONE, mat('#f0e8d0'), s * .12, 2.02, .6, .05, .2, .05, -.4); part(b, SPH, eye('#ffaa1a'), s * .12, 2.2, .6, .05, .05, .03); legs.push(limb(b, s * .32, .78, 0, .3, .62, .34, sk)); }
      const a = limb(b, .92, 1.85, .1, .26, 1.05, .26, sk); part(a, CYL, lt, 0, -1.1, .3, .14, 1.3, .14, 1.0); arms.push(a, limb(b, -.92, 1.85, .1, .26, 1, .26, sk)); break; }
    case 'golem': { const rk = mat('#857d76', { roughness: .95 }), co = glowM('#ff7a1a', 2.6);
      part(b, DOD, rk, 0, 2.3, 0, 1.25, 1.1, 1); part(b, ICO, co, 0, 2.35, .72, .32, .32, .32); part(b, DOD, rk, 0, 3.55, .15, .55, .5, .5);
      for (const s of [-1, 1]) { part(b, SPH, eye('#ffb04a'), s * .2, 3.6, .58, .08, .06, .04); const a = limb(b, s * 1.35, 3, 0, .5, 1.5, .5, rk); part(a, DOD, rk, 0, -1.65, .1, .6, .6, .6); arms.push(a); legs.push(limb(b, s * .5, 1.35, 0, .55, 1.3, .6, rk)); }
      break; }
  }
  b.traverse(o => { if (o.isMesh) o.castShadow = false; });
  const bl = new THREE.Mesh(BLOBP, BLOBM); bl.scale.setScalar(type === 'golem' ? 3.2 : type === 'troll' ? 2.2 : 1.4); bl.position.y = .03; g.add(bl);
  const ice = new THREE.Mesh(ICEG, ICEM); ice.position.y = .05; ice.visible = false; ice.scale.setScalar(type === 'golem' ? 2.6 : type === 'troll' ? 1.8 : 1); g.add(ice);
  g.scale.setScalar(T.sz); return { g, b, legs, arms, wings, ice, blob: bl };
}

/* ---------- 게임 상태 ---------- */
let state = 'load', G = null, sel = null, armed = null, spellMode = null, hover = null;
const FX = [];
function newGame(mi) {
  for (const e of (G ? G.enemies : [])) W.remove(e.m.g);
  buildWorld(mi); spark.clear(); smoke.clear(); FX.forEach(f => f.kill && f.kill()); FX.length = 0;
  G = { mi, gold: MAP.gold, lives: 20, wave: 0, waves: MAP.waves, q: [], waveT: 0, nextIn: 0, phase: 'ready', speed: 1, paused: false, enemies: [], towers: [], projs: [], floats: [], kills: 0, cd: { meteor: 0, bolt: 0 }, hurt: 0, shake: 0, built: 0, over: false, bossOn: false };
  sel = null; armed = null; spellMode = null; renderRadial();
}
const CDMAX = { meteor: 50, bolt: 30 };
function waveText(wi) { const cnt = {}; for (const [t, n] of WAVES[G.waves[wi]]) cnt[t] = (cnt[t] || 0) + n; return Object.entries(cnt).map(([t, n]) => ENEMIES[t].n + ' ' + n).join(', '); }
function startWave() {
  if (!G || G.wave >= G.waves.length || G.phase === 'wave' || G.over) return;
  if (G.phase === 'wait' && G.nextIn > 1) { const b = Math.ceil(G.nextIn); G.gold += b; floatText(castlePos.x, 4, castlePos.z, '+' + b + ' 조기 호출', '#f2c75c'); }
  if (G.wave > 0) { const wb = 20 + G.wave * 4; G.gold += wb; floatText(castlePos.x, 5, castlePos.z, '+' + wb + ' 웨이브 보상', '#f2c75c'); }
  const tpl = WAVES[G.waves[G.wave]]; G.wave++; G.q = []; for (const [t, n, gap, dl] of tpl) for (let i = 0; i < n; i++) G.q.push({ t: dl + i * gap, type: t }); G.q.sort((a, b) => a.t - b.t);
  G.waveT = 0; G.phase = 'wave'; const boss = tpl.some(x => x[0] === 'golem'); banner('웨이브 ' + G.wave, boss ? '보스 출현: 바위 골렘' : G.wave === G.waves.length ? '마지막 웨이브' : waveText(G.wave - 1)); sfx('horn');
}
function spawn(type) {
  const T = ENEMIES[type], hp = T.hp * (T.boss ? 1 : 1 + (G.wave - 1) * .085) * MAP.hm, m = makeEnemy(type); W.add(m.g);
  const e = { type, T, hp, max: hp, d: 0, off: T.boss ? 0 : rnd(-.75, .75), slowT: 0, slowF: 0, m, alive: true, dead: 0, ph: rnd(0, 6), healT: 2 + rnd(0, 1), pos: new V3(), yaw: 0, hitT: 0, stompT: 2 };
  e.yaw = pathAt(0, e.off, e.pos); m.g.position.copy(e.pos); m.g.rotation.y = e.yaw; G.enemies.push(e);
  if (T.boss) { G.bossOn = true; G.shake = .5; sfx('boom'); }
  _v.copy(e.pos).setY(1.2); burst(_v, 8, '#c070ff', 2, .35, .5, 0, 1);
}
function damage(e, amt, dt) {
  if (!e.alive) return; if (dt === 'phys') amt *= 1 - e.T.ar; else amt *= 1 - (e.T.mr || 0);
  e.hp -= amt; e.hitT = .12; if (e.hp <= 0) kill(e);
}
function kill(e) {
  e.alive = false; e.dead = .4; G.gold += e.T.g; G.kills++; const p = _v.copy(e.pos).setY(e.pos.y + (e.T.fly ? 2.2 : 1) * e.T.sz);
  floatText(p.x, p.y + .8, p.z, '+' + e.T.g, '#ffd84a'); burst(p, 14, e.type === 'golem' ? '#ff8a2a' : '#ffe08a', 3, .35, .6); puff(p, 6, e.type === 'golem' ? '#8a8078' : '#d8d0c4', .9, .8);
  sfx(e.T.boss ? 'boom' : 'pop'); if (e.T.boss) { G.shake = 1; burst(p, 80, '#ffb04a', 7, .5, 1.4); }
}
function enemyUpdate(e, dt) {
  const T = e.T, m = e.m;
  if (!e.alive) { e.dead -= dt; m.g.scale.setScalar(T.sz * Math.max(0, e.dead / .4)); m.g.position.y -= dt * .8; return e.dead > 0; }
  if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowF = 0; } m.ice.visible = e.slowT > 0;
  if (T.regen && e.hp < e.max) e.hp = Math.min(e.max, e.hp + T.regen * dt);
  if (T.heal) { e.healT -= dt; if (e.healT <= 0) { e.healT = 3; let any = false; for (const o of G.enemies) if (o.alive && o !== e && o.pos.distanceToSquared(e.pos) < 10 && o.hp < o.max) { o.hp = Math.min(o.max, o.hp + o.max * .12); any = true; _v.copy(o.pos).setY(1.4); burst(_v, 6, '#6aff5a', 1, .3, .6, -1, 1); } if (any) { _v.copy(e.pos).setY(1.8); burst(_v, 10, '#6aff5a', 1.5, .4, .7, -1, 1); } } }
  const sp = T.sp * (1 - e.slowF); e.d += sp * dt;
  if (e.d >= PATH.len) { G.lives = Math.max(0, G.lives - T.lc); G.hurt = 1; G.shake = Math.max(G.shake, .4); sfx('leak'); W.remove(m.g); if (G.lives <= 0) lose(); return false; }
  const yaw = pathAt(e.d, e.off, e.pos); if (T.fly) e.pos.y = 2.1 + Math.sin(e.ph * 2) * .2;
  e.yaw += angD(yaw, e.yaw) * Math.min(1, dt * 8); m.g.position.copy(e.pos); m.g.rotation.y = e.yaw;
  if (T.fly) { m.blob.position.y = (PATH_Y - e.pos.y + .05) / T.sz; m.blob.material.opacity = .5; }
  e.ph += dt * sp * (T.fly ? 3.5 : 3.2); const s = Math.sin(e.ph * 2);
  m.legs.forEach((l, i) => l.rotation.x = s * .7 * (i % 2 ? -1 : 1) * (e.type === 'wolf' && i > 1 ? -1 : 1));
  m.arms.forEach((a, i) => a.rotation.x = -s * .5 * (i % 2 ? -1 : 1));
  m.wings.forEach((w, i) => w.rotation.z = Math.sin(e.ph * 4) * .8 * (i ? -1 : 1));
  m.b.position.y = Math.abs(Math.sin(e.ph * 2)) * (e.type === 'golem' ? .12 : .08);
  if (e.type === 'shaman') m.b.rotation.z = s * .05;
  if (T.boss) { e.stompT -= dt; if (e.stompT <= 0) { e.stompT = 1.6; G.shake = Math.max(G.shake, .18); puff(e.pos, 6, '#b8a890', 1.4, .9, 2); } }
  if (e.hitT > 0) e.hitT -= dt; m.b.scale.setScalar(1 + Math.max(0, e.hitT) * 1.2);
  return true;
}
function predict(e, t, out) { const sp = e.T.sp * (1 - e.slowF); pathAt(e.d + sp * t, e.off, out); if (e.T.fly) out.y = 2.1; return out; }

/* ---------- 탑 ---------- */
function build(pad, type) {
  const c = TOWERS[type].lv[0].c; if (G.gold < c) { sfx('no'); return; } G.gold -= c;
  const t = { type, lv: 0, pad, spent: c, cd: .3, rot: 0, recoil: 0 }; pad.tower = t; pad.flag.visible = false; setTowerModel(t); G.towers.push(t); G.built++; sfx('build'); armed = null; renderRadial();
}
function setTowerModel(t) {
  if (t.m) W.remove(t.m.g); t.m = makeTower(t.type, t.lv); t.m.g.position.set(t.pad.x, PAD_Y, t.pad.z); t.m.g.scale.setScalar(.3); t.pop = 0; W.add(t.m.g);
  if (t.m.head && t.type !== 'mage' && t.type !== 'frost') t.m.head.rotation.y = t.rot;
  _v.set(t.pad.x, .8, t.pad.z); puff(_v, 16, '#d8cbb0', 1.4, 1, 2.4); burst(_v.setY(2), 14, '#f2c75c', 3, .3, .6);
  R.shadowMap.needsUpdate = true;
}
function upgrade(t) { if (t.lv >= 2) return; const c = TOWERS[t.type].lv[t.lv + 1].c; if (G.gold < c) { sfx('no'); return; } G.gold -= c; t.spent += c; t.lv++; setTowerModel(t); sfx('build'); armed = null; renderRadial(); }
function sell(t) { const v = Math.floor(t.spent * .7); G.gold += v; floatText(t.pad.x, 3, t.pad.z, '+' + v, '#ffd84a'); W.remove(t.m.g); t.pad.tower = null; t.pad.flag.visible = true; G.towers.splice(G.towers.indexOf(t), 1); _v.set(t.pad.x, .8, t.pad.z); puff(_v, 14, '#d8cbb0', 1.2, .9, 2); sfx('sell'); sel = null; armed = null; renderRadial(); R.shadowMap.needsUpdate = true; }
function findTarget(t, s) {
  let best = null, bd = -1; const r2 = s.r * s.r, air = TOWERS[t.type].air;
  for (const e of G.enemies) { if (!e.alive || (!air && e.T.fly)) continue; const dx = e.pos.x - t.pad.x, dz = e.pos.z - t.pad.z; if (dx * dx + dz * dz > r2) continue; if (e.d > bd) { bd = e.d; best = e; } }
  return best;
}
function towerUpdate(t, dt) {
  const m = t.m; if (t.pop < 1) { t.pop = Math.min(1, t.pop + dt * 3.5); const k = t.pop, s = 1 + Math.sin(k * Math.PI) * .18 * (1 - k * .5); m.g.scale.setScalar(lerp(.3, 1, sst(0, .6, k)) * s); }
  if (m.crystal) { m.crystal.rotation.y += dt * (t.type === 'frost' ? .6 : 1.6); if (t.type === 'mage') m.crystal.position.y = m.top + .85 + Math.sin(performance.now() / 500) * .08; }
  if (m.orbit) m.orbit.rotation.y -= dt * 2.4;
  if (t.recoil > 0) { t.recoil -= dt * 3; }
  const s = TOWERS[t.type].lv[t.lv]; t.cd -= dt;
  const tg = findTarget(t, s);
  if (tg && (t.type === 'archer' || t.type === 'cannon')) { const want = Math.atan2(tg.pos.x - t.pad.x, tg.pos.z - t.pad.z); t.rot += angD(want, t.rot) * Math.min(1, dt * 10); m.head.rotation.y = t.rot; }
  if (t.type === 'cannon' && m.head) m.head.position.z = 0;
  if (t.cd > 0 || !tg) return;
  t.cd = s.rate; const o = new V3(t.pad.x, PAD_Y + m.top + .8, t.pad.z);
  if (t.type === 'archer') { o.y = PAD_Y + m.top + .7; fire({ k: 'arrow', from: o, tgt: tg, dmg: s.dmg, dt: 'phys' }); sfx('arrow'); }
  else if (t.type === 'cannon') { o.set(t.pad.x + Math.sin(t.rot) * 1.1, PAD_Y + m.top + .9, t.pad.z + Math.cos(t.rot) * 1.1); const T = .9, to = predict(tg, T, new V3()); fire({ k: 'ball', from: o, to, T, dmg: s.dmg, sp: s.sp }); t.recoil = 1; puff(o, 8, '#cfc8c0', .9, .7, 1.5); burst(o, 8, '#ffb04a', 2, .3, .25, 0); sfx('cannon'); }
  else if (t.type === 'mage') { o.y = PAD_Y + m.top + .85; fire({ k: 'orb', from: o, tgt: tg, dmg: s.dmg, dt: 'magic' }); sfx('magic'); }
  else { let n = 0; for (const e of G.enemies) { if (!e.alive) continue; const dx = e.pos.x - t.pad.x, dz = e.pos.z - t.pad.z; if (dx * dx + dz * dz <= s.r * s.r) { e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, s.slow); e.slowT = 1.7; damage(e, s.dmg, 'magic'); n++; } } if (n) { ringFx(t.pad.x, .15, t.pad.z, s.r, '#8fe4ff', .55); _v.set(t.pad.x, PAD_Y + m.top + 1, t.pad.z); burst(_v, 16, '#bff0ff', 3, .3, .6, 2); sfx('frost'); } }
}

/* ---------- 투사체, 효과 ---------- */
const ARROWG = (() => { const g = new THREE.CylinderGeometry(.025, .025, .8, 5); g.rotateX(Math.PI / 2); g.shared = true; return g; })();
const projM = { arrow: mat('#6a4a2a'), ball: mat('#202226', { metalness: .6, roughness: .4 }), orb: glowM('#c070ff', 4) };
function fire(p) {
  p.pos = p.from.clone(); p.t = 0; p.last = new V3();
  if (p.k === 'arrow') { p.mesh = new THREE.Mesh(ARROWG, projM.arrow); p.to = new V3(); p.T = p.from.distanceTo(p.tgt.pos) / 22 + .08; }
  else if (p.k === 'ball') { p.mesh = part(new THREE.Group(), SPH, projM.ball, 0, 0, 0, .22, .22, .22).parent; }
  else { p.mesh = part(new THREE.Group(), SPH, projM.orb, 0, 0, 0, .2, .2, .2).parent; p.lastT = new V3(); }
  p.mesh.position.copy(p.pos); W.add(p.mesh); G.projs.push(p);
}
function projUpdate(p, dt) {
  p.t += dt;
  if (p.k === 'arrow') { if (p.tgt.alive) { p.to.copy(p.tgt.pos); p.to.y += (p.tgt.T.fly ? 0 : .8) * p.tgt.T.sz; } const u = Math.min(1, p.t / p.T); p.last.copy(p.pos); p.pos.lerpVectors(p.from, p.to, u); p.pos.y += Math.sin(u * Math.PI) * p.from.distanceTo(p.to) * .12; p.mesh.position.copy(p.pos); _v.copy(p.pos).sub(p.last); if (_v.lengthSq() > 1e-6) p.mesh.lookAt(_v.add(p.pos));
    if (u >= 1) { if (p.tgt.alive) { damage(p.tgt, p.dmg, 'phys'); burst(p.pos, 4, '#fff0c0', 1.5, .2, .25, 2); } return false; } return true; }
  if (p.k === 'ball') { const u = Math.min(1, p.t / p.T); p.pos.lerpVectors(p.from, p.to, u); p.pos.y += Math.sin(u * Math.PI) * 3.2; p.mesh.position.copy(p.pos); if (Math.random() < .5) { _c.set('#9a948a'); smoke.emit(p.pos.x, p.pos.y, p.pos.z, 0, .3, 0, .5, _c, .45, .8); }
    if (u >= 1) { explode(p.to, p.sp, p.dmg, 'phys', false); return false; } return true; }
  // 마력탄: 추적
  if (p.tgt.alive) { p.lastT.copy(p.tgt.pos); p.lastT.y += (p.tgt.T.fly ? 0 : .9) * p.tgt.T.sz; }
  _v.copy(p.lastT).sub(p.pos); const d = _v.length(), step = 15 * dt;
  _c.set('#c070ff'); spark.emit(p.pos.x, p.pos.y, p.pos.z, rnd(-.4, .4), rnd(-.4, .4), rnd(-.4, .4), .35, _c, .35, -.6);
  if (d <= step + .2) { if (p.tgt.alive) damage(p.tgt, p.dmg, 'magic'); burst(p.pos, 12, '#d8a0ff', 2.5, .3, .4, 0); return false; }
  p.pos.addScaledVector(_v, step / d); p.mesh.position.copy(p.pos); return p.t < 4;
}
function explode(at, r, dmg, dt, air) {
  for (const e of G.enemies) { if (!e.alive || (!air && e.T.fly)) continue; const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z); if (d <= r) damage(e, dmg * lerp(1, .5, d / r), dt); }
  _v.set(at.x, .5, at.z); burst(_v, 22, '#ffb04a', 4, .4, .5, 6); burst(_v, 10, '#fff0b0', 2, .5, .25, 0); puff(_v, 12, '#8a8278', 1.4, 1.2, 2.2); ringFx(at.x, .1, at.z, r, '#ffc070', .4); flash(at.x, 1, at.z, r * 1.6, '#ffb060');
  G.shake = Math.max(G.shake, .15); sfx('boom');
}
const RINGG = new THREE.RingGeometry(.9, 1, 48); RINGG.rotateX(-Math.PI / 2); RINGG.shared = true;
function ringFx(x, y, z, r, col, life) { const m = new THREE.Mesh(RINGG, new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(x, y, z); W.add(m); FX.push({ t: 0, life, up(dt) { this.t += dt; const k = this.t / life; m.scale.setScalar(lerp(.2, r, Math.sqrt(k))); m.material.opacity = 1 - k; return k < 1; }, kill() { W.remove(m); m.material.dispose(); } }); }
function flash(x, y, z, s, col) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.position.set(x, y, z); W.add(sp); FX.push({ t: 0, up(dt) { this.t += dt; const k = this.t / .3; sp.scale.setScalar(s * (.5 + k)); sp.material.opacity = 1 - k; return k < 1; }, kill() { W.remove(sp); sp.material.dispose(); } }); }
function scorch(x, z, s) { const m = new THREE.Mesh(BLOBP, new THREE.MeshBasicMaterial({ map: SCORCH, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.position.set(x, -.04, z); m.scale.setScalar(s); W.add(m); FX.push({ t: 0, up(dt) { this.t += dt; m.material.opacity = 1 - sst(5, 9, this.t); return this.t < 9; }, kill() { W.remove(m); m.material.dispose(); } }); }

/* ---------- 마법 ---------- */
function castSpell(k, at) {
  if (G.cd[k] > 0) return; G.cd[k] = CDMAX[k]; spellMode = null; spellRing.visible = false; updSpellBtns();
  if (k === 'meteor') {
    const rock = new THREE.Group(); part(rock, DOD, mat('#4a2a1a'), 0, 0, 0, .9, .9, .9); part(rock, ICO, glowM('#ff7a1a', 3), 0, 0, 0, .7, .7, .7); const from = new V3(at.x - 12, 30, at.z - 9); rock.position.copy(from); W.add(rock); sfx('whoosh');
    FX.push({ t: 0, up(dt) { this.t += dt; const u = Math.min(1, this.t / .75); rock.position.lerpVectors(from, at, u * u); rock.rotation.x += dt * 6; _c.set('#ff8a2a'); for (let i = 0; i < 4; i++) spark.emit(rock.position.x + rnd(-.4, .4), rock.position.y, rock.position.z + rnd(-.4, .4), rnd(-1, 1), rnd(0, 1), rnd(-1, 1), .5, _c, .9, -.5); _c.set('#5a4a40'); smoke.emit(rock.position.x, rock.position.y, rock.position.z, 0, 0, 0, 1, _c, 1.2, 1.5);
      if (u >= 1) { const dmg = 170 + G.wave * 18; for (const e of G.enemies) { if (!e.alive) continue; const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z); if (d <= 3.6) damage(e, dmg * lerp(1, .6, d / 3.6), 'phys'); }
        _v.set(at.x, .6, at.z); burst(_v, 70, '#ff9a3a', 8, .6, .9, 8, 6); burst(_v, 30, '#fff0b0', 4, .7, .4, 0); puff(_v, 26, '#5a4e46', 2.2, 1.8, 3); ringFx(at.x, .1, at.z, 5, '#ffb060', .6); ringFx(at.x, .1, at.z, 3.6, '#ffffff', .35); flash(at.x, 1.5, at.z, 12, '#ffa040'); scorch(at.x, at.z, 6.5); G.shake = .8; sfx('meteor'); return false; } return true; },
      kill() { W.remove(rock); } });
  } else {
    const tg = G.enemies.filter(e => e.alive && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) < 5).sort((a, b) => Math.hypot(a.pos.x - at.x, a.pos.z - at.z) - Math.hypot(b.pos.x - at.x, b.pos.z - at.z)).slice(0, 7);
    const pts = tg.length ? tg.map(e => e.pos.clone().setY(e.pos.y + (e.T.fly ? 0 : 1) * e.T.sz)) : [at.clone().setY(0)];
    pts.forEach((p, i) => setTimeout(() => { if (!G) return; bolt(new V3(p.x + rnd(-3, 3), 26, p.z + rnd(-3, 3)), p); if (tg[i]) damage(tg[i], 100 + G.wave * 10, 'magic'); burst(p, 16, '#bfe8ff', 4, .3, .4, 2); flash(p.x, p.y, p.z, 4, '#9fd8ff'); }, i * 70 / G.speed));
    G.shake = .3; sfx('bolt');
  }
}
function bolt(a, b) {
  const cp = new THREE.CurvePath(); let prev = a.clone(); const n = 9; for (let i = 1; i <= n; i++) { const p = new V3().lerpVectors(a, b, i / n); if (i < n) p.add(new V3(rnd(-.8, .8), rnd(-.4, .4), rnd(-.8, .8))); cp.add(new THREE.LineCurve3(prev, p)); prev = p; }
  const m = new THREE.Mesh(new THREE.TubeGeometry(cp, 36, .07, 4, false), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.6, 4.2), transparent: true })); W.add(m);
  FX.push({ t: 0, up(dt) { this.t += dt; m.material.opacity = 1 - this.t / .3; return this.t < .3; }, kill() { W.remove(m); m.geometry.dispose(); m.material.dispose(); } });
}
const spellRing = new THREE.Mesh(RINGG, new THREE.MeshBasicMaterial({ color: '#ffb060', transparent: true, opacity: .9, depthWrite: false })); spellRing.visible = false; scene.add(spellRing);
const rangeG = new THREE.Group(); { part(rangeG, RINGG, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .8, depthWrite: false })); const d = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .1, depthWrite: false })); d.rotation.x = -Math.PI / 2; rangeG.add(d); } rangeG.visible = false; scene.add(rangeG);
function showRange(pad, r) { if (!pad || !r) { rangeG.visible = false; return; } rangeG.visible = true; rangeG.position.set(pad.x, .12, pad.z); rangeG.scale.setScalar(r); }

/* ---------- 흐름 ---------- */
function sim(dt) {
  if (G.over) { G.enemies = G.enemies.filter(e => enemyUpdate(e, dt)); spark.update(dt); smoke.update(dt); return; }
  for (const k in G.cd) if (G.cd[k] > 0) G.cd[k] = Math.max(0, G.cd[k] - dt);
  if (G.phase === 'wave') { G.waveT += dt; while (G.q.length && G.q[0].t <= G.waveT) spawn(G.q.shift().type); if (!G.q.length) { if (G.wave < G.waves.length) { G.phase = 'wait'; G.nextIn = 22; } else G.phase = 'done'; } }
  else if (G.phase === 'wait') { G.nextIn -= dt; if (G.nextIn <= 0) startWave(); }
  G.enemies = G.enemies.filter(e => enemyUpdate(e, dt));
  if (G.over) return;
  for (const t of G.towers) towerUpdate(t, dt);
  G.projs = G.projs.filter(p => { const ok = projUpdate(p, dt); if (!ok) W.remove(p.mesh); return ok; });
  for (let i = FX.length - 1; i >= 0; i--) if (!FX[i].up(dt)) { FX[i].kill(); FX.splice(i, 1); }
  spark.update(dt); smoke.update(dt);
  for (const f of G.floats) { f.t += dt; f.y += dt * 1.2; } G.floats = G.floats.filter(f => f.t < 1.1);
  if (G.phase === 'done' && !G.enemies.length) win();
}
function floatText(x, y, z, s, col) { if (G) G.floats.push({ x, y, z, s, col, t: 0 }); }
function stars() { return G.lives >= 18 ? 3 : G.lives >= 10 ? 2 : 1; }
function win() {
  if (G.over) return; G.over = true; const s = stars(), id = MAP.id; if ((SV.stars[id] || 0) < s) SV.stars[id] = s; persist(); sfx('win');
  for (let i = 0; i < 6; i++) setTimeout(() => { _v.set(castlePos.x + rnd(-4, 4), rnd(6, 10), castlePos.z + rnd(-4, 4)); _c.setHSL(Math.random(), .9, .6); burst(_v, 40, '#' + _c.getHexString(), 6, .45, 1.4, 4); sfx('pop'); }, i * 250);
  setTimeout(() => showResult(true), 1600);
}
function lose() { if (G.over) return; G.over = true; sfx('lose'); setTimeout(() => showResult(false), 1200); }

/* ---------- 카메라, 입력 ---------- */
const camT = new V3(), OFF = new V3(0, 30, 21); let zoom = 1, zoomMax = 1.3, zoomMin = .5;
function fitZoom() { const need = 50 / (2 * Math.tan(20 * Math.PI / 180) * OFF.length() * cam.aspect), needV = 36 / (2 * Math.tan(20 * Math.PI / 180) * OFF.length() * 1.25); zoomMax = clamp(Math.max(1.4, need * 1.25, needV * 1.15), 1.4, 2.8); zoom = clamp(Math.max(zoom, Math.min(need, zoomMax)), zoomMin, zoomMax); }
function camUpdate(dt, t) {
  if (state === 'title') { camT.set(Math.sin(t * .00006) * 8, 0, Math.cos(t * .00004) * 3); }
  const lim = (zoomMax - zoom) / (zoomMax - zoomMin); camT.x = clamp(camT.x, -14 * lim - 2, 14 * lim + 2); camT.z = clamp(camT.z, -9 * lim - 1, 9 * lim + 1);
  cam.position.copy(camT).addScaledVector(OFF, state === 'title' ? .85 : zoom);
  if (G && G.shake > 0) { cam.position.x += rnd(-1, 1) * G.shake * .4; cam.position.y += rnd(-1, 1) * G.shake * .4; G.shake = Math.max(0, G.shake - dt * 1.6); }
  cam.lookAt(camT);
  const scv = R.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360)); spark.mat.uniforms.sc.value = smoke.mat.uniforms.sc.value = scv;
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), gplane = new THREE.Plane(new V3(0, 1, 0), 0);
function pick(x, y) { ndc.set(x / VW * 2 - 1, -y / VH * 2 + 1); ray.setFromCamera(ndc, cam); const h = ray.intersectObjects(padHits, false)[0]; const g = new V3(); ray.ray.intersectPlane(gplane, g); return { pad: h ? h.object.userData.pad : null, ground: g }; }
const ptrs = new Map(); let drag = null, pinch = 0;
R.domElement.addEventListener('pointerdown', e => { au(); R.domElement.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; else { drag = null; const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
R.domElement.addEventListener('pointermove', e => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom = clamp(zoom * pinch / d, zoomMin, zoomMax); pinch = d; return; }
  if (drag && state === 'play') { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true; if (drag.moved) { const wpp = 2 * Math.tan(20 * Math.PI / 180) * OFF.length() * zoom / VH; camT.x -= dx * wpp; camT.z -= dy * wpp * 1.3; } drag.x = e.clientX; drag.y = e.clientY; }
  if (state === 'play' && spellMode) { const { ground } = pick(e.clientX, e.clientY); spellRing.position.set(ground.x, .15, ground.z); spellRing.visible = true; }
  if (state === 'play' && e.pointerType === 'mouse' && !drag) { const { pad } = pick(e.clientX, e.clientY); hover = pad; R.domElement.style.cursor = pad || spellMode ? 'pointer' : 'default'; }
});
const endPtr = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; if (drag && !drag.moved && state === 'play' && ptrs.size === 0) click(e.clientX, e.clientY); if (ptrs.size === 0) drag = null; };
R.domElement.addEventListener('pointerup', endPtr); R.domElement.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); drag = null; });
R.domElement.addEventListener('wheel', e => { e.preventDefault(); if (state === 'play') zoom = clamp(zoom * (e.deltaY > 0 ? 1.1 : .91), zoomMin, zoomMax); }, { passive: false });
R.domElement.addEventListener('contextmenu', e => { e.preventDefault(); spellMode = null; spellRing.visible = false; sel = null; renderRadial(); updSpellBtns(); });
function click(x, y) {
  if (G.over || G.paused) return; const { pad, ground } = pick(x, y);
  if (spellMode) { if (islandD(ground.x, ground.z) < 0) castSpell(spellMode, ground); return; }
  if (pad) { sel = sel === pad ? null : pad; armed = null; sfx('tick'); } else sel = null; renderRadial();
}
addEventListener('keydown', e => {
  au(); if (state !== 'play' || !G) return; const k = e.code;
  if (k === 'Escape') { if (spellMode || sel) { spellMode = null; spellRing.visible = false; sel = null; renderRadial(); updSpellBtns(); } else togglePause(); }
  if (G.paused || G.over) return;
  if (k === 'Space') { e.preventDefault(); startWave(); }
  if (k === 'KeyF') toggleSpeed();
  if (k === 'KeyM') toggleMute();
  if (k === 'KeyQ') toggleSpell('meteor'); if (k === 'KeyW') toggleSpell('bolt');
  if (sel && !sel.tower && /^Digit[1-4]$/.test(k)) build(sel, TORDER[+k[5] - 1]);
  if (sel && sel.tower && k === 'KeyU') upgrade(sel.tower);
});

/* ---------- 탑 메뉴 ---------- */
const radial = $('#radial'), tip = $('#tip'); const THUMB = {};
const SELL_SVG = '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="#f2c75c" stroke="#8a5a12" stroke-width="2.5"/><path d="M13 12h6M13 20h6M16 10v12" stroke="#8a5a12" stroke-width="2.2" stroke-linecap="round"/></svg>';
function towerTip(type, lv, extra = '') { const T = TOWERS[type], s = T.lv[lv]; return `<h3>${T.n} ${['I', 'II', 'III'][lv]}</h3><p>${T.d}</p><div class="st"><span>피해<b>${s.dmg}</b></span><span>사거리<b>${s.r}</b></span><span>공격 간격<b>${s.rate}초</b></span>${s.sp ? `<span>폭발 반경<b>${s.sp}</b></span>` : ''}${s.slow ? `<span>감속<b>${Math.round(s.slow * 100)}%</b></span>` : ''}<span>대공<b>${T.air ? '가능' : '불가'}</b></span><span>${T.dt === 'magic' ? '방어 무시' : '물리 피해'}</span></div>${extra}`; }
function renderRadial() {
  if (!sel || !G || G.over) { radial.classList.remove('on'); radial.innerHTML = ''; tip.classList.remove('on'); showRange(null); return; }
  const t = sel.tower, opts = [];
  if (!t) TORDER.forEach((ty, i) => { const a = [-135, -45, 45, 135][i] * Math.PI / 180, c = TOWERS[ty].lv[0].c; opts.push(`<button class="ro${G.gold < c ? ' no' : ''}${armed === 'b:' + ty ? ' arm' : ''}" data-act="b:${ty}" style="left:${Math.cos(a) * 82}px;top:${Math.sin(a) * 82}px"><img alt="" src="${THUMB[ty + 0]}"><span class="c">${c}</span></button>`); });
  else { const T = TOWERS[t.type]; if (t.lv < 2) { const c = T.lv[t.lv + 1].c; opts.push(`<button class="ro${G.gold < c ? ' no' : ''}${armed === 'up' ? ' arm' : ''}" data-act="up" style="left:0;top:-88px"><img alt="" src="${THUMB[t.type + (t.lv + 1)]}"><span class="c">강화 ${c}</span></button>`); } else opts.push(`<button class="ro max" style="left:0;top:-88px"><img alt="" src="${THUMB[t.type + 2]}"><span class="c">최대 단계</span></button>`);
    opts.push(`<button class="ro sell${armed === 'sell' ? ' arm' : ''}" data-act="sell" style="left:0;top:86px">${SELL_SVG}<span class="c">판매 ${Math.floor(t.spent * .7)}</span></button>`); }
  radial.innerHTML = '<div class="ring"></div>' + opts.join(''); radial.classList.add('on'); radial._gold = G.gold; updTip();
}
function updTip() {
  if (!sel) return; const t = sel.tower; let html = '', r = 0;
  if (armed && armed.startsWith('b:')) { const ty = armed.slice(2); html = towerTip(ty, 0, `<div class="hint">${isTouchDev ? '한 번 더 누르면 건설합니다.' : '클릭하면 건설합니다. 숫자키 1~4로도 지을 수 있습니다.'}</div>`); r = TOWERS[ty].lv[0].r; }
  else if (t && armed === 'up' && t.lv < 2) { html = towerTip(t.type, t.lv + 1, `<div class="hint">${isTouchDev ? '한 번 더 누르면 강화합니다.' : '클릭하면 강화합니다. U 키로도 됩니다.'}</div>`); r = TOWERS[t.type].lv[t.lv + 1].r; }
  else if (t && armed === 'sell') { html = `<h3>탑 판매</h3><p>사용한 금액의 70%인 ${Math.floor(t.spent * .7)}골드를 돌려받습니다.${isTouchDev ? ' 한 번 더 누르면 판매합니다.' : ''}</p>`; r = TOWERS[t.type].lv[t.lv].r; }
  else if (t) { html = towerTip(t.type, t.lv); r = TOWERS[t.type].lv[t.lv].r; }
  else html = '<h3>빈 터</h3><p>세울 탑을 고르십시오. 궁수탑은 무난하고, 대포탑은 무리에, 마법탑은 갑옷에, 서리탑은 빠른 적에 강합니다.</p>';
  tip.innerHTML = html; tip.classList.add('on'); showRange(sel, r);
}
const isTouchDev = matchMedia('(pointer:coarse)').matches;
radial.addEventListener('pointerover', e => { const b = e.target.closest('[data-act]'); if (b && e.pointerType === 'mouse' && armed !== b.dataset.act) { armed = b.dataset.act; radial.querySelectorAll('.ro').forEach(x => x.classList.toggle('arm', x === b)); updTip(); } });
radial.addEventListener('pointerout', e => { const b = e.target.closest('[data-act]'); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget)) { armed = null; b.classList.remove('arm'); updTip(); } });
radial.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || !sel) return; const a = b.dataset.act; au();
  if (armed !== a) { armed = a; radial.querySelectorAll('.ro').forEach(x => x.classList.toggle('arm', x === b)); updTip(); sfx('tick'); return; }
  if (a.startsWith('b:')) build(sel, a.slice(2)); else if (a === 'up') upgrade(sel.tower); else if (a === 'sell') sell(sel.tower); });

/* ---------- HUD ---------- */
const H$ = { lives: $('#lives'), gold: $('#gold'), wn: $('#wn'), wt: $('#wt'), next: $('#nextW'), prev: $('#wprev'), spd: $('#spdB'), banner: $('#banner'), hint: $('#hint') };
const setT = (el, s) => { if (el._s !== s) { el._s = s; el.innerHTML = s; } };
let bannerT = 0;
function banner(a, b = '') { H$.banner.innerHTML = a + (b ? `<small>${b}</small>` : ''); H$.banner.classList.add('on'); bannerT = 2.4; }
function hudUpdate(dt) {
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) H$.banner.classList.remove('on'); }
  if (state !== 'play' || !G) return;
  setT(H$.lives, String(G.lives)); setT(H$.gold, String(Math.floor(G.gold))); setT(H$.wn, String(G.wave)); setT(H$.wt, String(G.waves.length));
  const n = H$.next; if (G.phase === 'ready') { setT(n, '전투 시작<small>Space</small>'); n.classList.remove('hide'); setT(H$.prev, '첫 웨이브: ' + waveText(0)); }
  else if (G.phase === 'wait') { setT(n, `다음 웨이브 ${Math.ceil(G.nextIn)}초<small>지금 부르면 +${Math.ceil(G.nextIn)}골드</small>`); n.classList.remove('hide'); setT(H$.prev, '다음: ' + waveText(G.wave)); }
  else { n.classList.add('hide'); setT(H$.prev, G.phase === 'done' ? '남은 적을 모두 물리치십시오' : ''); }
  H$.prev.classList.toggle('hide', !H$.prev._s);
  if (sel && radial._gold !== Math.floor(G.gold)) { radial._gold = Math.floor(G.gold); const t = sel.tower; radial.querySelectorAll('.ro[data-act]').forEach(b => { const a = b.dataset.act; const c = a.startsWith('b:') ? TOWERS[a.slice(2)].lv[0].c : a === 'up' && t && t.lv < 2 ? TOWERS[t.type].lv[t.lv + 1].c : 0; b.classList.toggle('no', G.gold < c); }); }
  if (sel) { const p = toScreen(_v.set(sel.x, 1.4, sel.z)); radial.style.transform = `translate(${p.x}px,${p.y}px)`; }
  updSpellBtns();
  H$.hint.classList.toggle('on', G.built === 0 && G.phase === 'ready' && !sel); if (G.built === 0) setT(H$.hint, isTouchDev ? '길 옆의 빈 터를 눌러 탑을 세우세요' : '길 옆의 빈 터를 클릭해 탑을 세우세요. 드래그로 화면 이동, 휠로 확대');
}
function updSpellBtns() { if (!G) return; document.querySelectorAll('.spell').forEach(b => { const k = b.dataset.s, c = G.cd[k]; b.style.setProperty('--p', (c / CDMAX[k] * 100) + '%'); b.querySelector('.t').textContent = c > 0 ? Math.ceil(c) : ''; b.classList.toggle('act', spellMode === k); }); }
function toggleSpell(k) { if (!G || G.cd[k] > 0) { sfx('no'); return; } spellMode = spellMode === k ? null : k; sel = null; renderRadial(); spellRing.visible = false; if (spellMode) { spellRing.material.color.set(k === 'meteor' ? '#ffb060' : '#8fd8ff'); spellRing.scale.setScalar(k === 'meteor' ? 3.6 : 5); } updSpellBtns(); }
function toggleSpeed() { G.speed = G.speed === 1 ? 2 : 1; H$.spd.textContent = G.speed + 'x'; H$.spd.classList.toggle('on', G.speed > 1); }
function toggleMute() { SV.mute = SV.mute ? 0 : 1; persist(); if (MG) MG.gain.value = SV.mute ? 0 : .5; $('#mw').style.opacity = SV.mute ? .2 : 1; }
document.querySelectorAll('.spell').forEach(b => b.addEventListener('click', () => { au(); if (state === 'play' && !G.paused && !G.over) toggleSpell(b.dataset.s); }));
H$.next.addEventListener('click', () => { au(); startWave(); }); H$.spd.addEventListener('click', toggleSpeed); $('#muteB').addEventListener('click', () => { au(); toggleMute(); }); $('#pauseB').addEventListener('click', () => togglePause());
const _sp = new V3();
function toScreen(v) { _sp.copy(v).project(cam); return { x: (_sp.x + 1) / 2 * VW, y: (1 - _sp.y) / 2 * VH, z: _sp.z }; }
function drawOverlay() {
  ov.clearRect(0, 0, VW, VH); if (state !== 'play' || !G) return;
  for (const e of G.enemies) { if (!e.alive || (e.hp >= e.max && !e.T.boss)) continue; const p = toScreen(_v.copy(e.pos).setY(e.pos.y + e.T.hb * e.T.sz)); if (p.z > 1) continue; const w = e.T.boss ? 90 : 30 + e.T.sz * 8, h = e.T.boss ? 9 : 5, k = Math.max(0, e.hp / e.max);
    ov.fillStyle = 'rgba(0,0,0,.65)'; ov.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, h + 2); ov.fillStyle = k > .5 ? '#5fd84a' : k > .25 ? '#f2c75c' : '#e2493a'; ov.fillRect(p.x - w / 2, p.y, w * k, h); if (e.slowT > 0) { ov.fillStyle = '#8fe4ff'; ov.fillRect(p.x - w / 2, p.y + h - 1.5, w * k, 1.5); } }
  ov.textAlign = 'center'; ov.font = "900 17px 'Noto Sans KR'"; ov.lineWidth = 4; ov.strokeStyle = 'rgba(40,20,0,.85)';
  for (const f of G.floats) { const p = toScreen(_v.set(f.x, f.y, f.z)); ov.globalAlpha = 1 - sst(.6, 1.1, f.t); ov.strokeText(f.s, p.x, p.y); ov.fillStyle = f.col; ov.fillText(f.s, p.x, p.y); } ov.globalAlpha = 1;
  if (G.hurt > 0) { const g = ov.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * .3, VW / 2, VH / 2, Math.max(VW, VH) * .7); g.addColorStop(0, 'rgba(200,0,0,0)'); g.addColorStop(1, `rgba(200,20,10,${G.hurt * .45})`); ov.fillStyle = g; ov.fillRect(0, 0, VW, VH); }
}

/* ---------- 소리 ---------- */
let AC = null, MG = null, NB = null; const lastS = {};
function au() { if (AC) { if (AC.state === 'suspended') AC.resume().catch(() => { }); return; } try { AC = new (window.AudioContext || window.webkitAudioContext)(); MG = AC.createGain(); MG.gain.value = SV.mute ? 0 : .5; MG.connect(AC.destination); NB = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (e) { AC = null; } }
function tone(f0, f1, d, type = 'sine', v = .15, dl = 0) { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + dl; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(MG); o.start(t); o.stop(t + d + .02); }
function noise(d, f, type = 'lowpass', v = .3, dl = 0, q = 1) { const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain(), t = AC.currentTime + dl; s.buffer = NB; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(fl); fl.connect(g); g.connect(MG); s.start(t, Math.random() * .5); s.stop(t + d + .02); }
function sfx(k) {
  if (!AC || SV.mute) return; const now = AC.currentTime; if (lastS[k] && now - lastS[k] < .05) return; lastS[k] = now;
  switch (k) {
    case 'arrow': noise(.07, 2800, 'bandpass', .12, 0, 2); tone(900, 500, .07, 'triangle', .04); break;
    case 'cannon': noise(.45, 320, 'lowpass', .5); tone(110, 40, .35, 'sine', .35); break;
    case 'magic': tone(500, 1300, .22, 'triangle', .07); tone(750, 1800, .18, 'sine', .04, .03); break;
    case 'frost': tone(1700, 2300, .3, 'sine', .04); tone(2550, 3000, .25, 'triangle', .025, .05); noise(.25, 6000, 'highpass', .05); break;
    case 'boom': noise(.6, 220, 'lowpass', .45); tone(80, 30, .5, 'sine', .3); break;
    case 'meteor': noise(1.4, 180, 'lowpass', .9); tone(70, 22, 1.2, 'sine', .55); noise(.5, 1200, 'bandpass', .3); break;
    case 'whoosh': noise(.7, 900, 'bandpass', .25, 0, .7); break;
    case 'bolt': noise(.35, 3000, 'highpass', .45); tone(180, 60, .3, 'sawtooth', .12); break;
    case 'pop': noise(.12, 900, 'bandpass', .18); tone(1300, 1800, .07, 'square', .03, .02); break;
    case 'build': noise(.3, 500, 'lowpass', .35); tone(400, 600, .15, 'triangle', .1, .08); tone(800, 800, .12, 'triangle', .08, .2); break;
    case 'sell': tone(1200, 1200, .08, 'square', .05); tone(1600, 1600, .12, 'square', .05, .08); break;
    case 'leak': tone(300, 200, .25, 'square', .1); tone(300, 200, .25, 'square', .1, .28); break;
    case 'horn': tone(220, 220, .5, 'sawtooth', .07); tone(330, 330, .8, 'sawtooth', .07, .45); noise(.9, 600, 'lowpass', .05); break;
    case 'tick': tone(1000, 1000, .04, 'triangle', .05); break;
    case 'no': tone(200, 150, .15, 'square', .06); break;
    case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, .35, 'triangle', .1, i * .12)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, f * .97, .45, 'sawtooth', .07, i * .25)); break;
  }
}

/* ---------- 메뉴 ---------- */
const menu = $('#menu');
function showMenu(html) { menu.innerHTML = html; menu.classList.add('on'); }
function hideMenu() { menu.classList.remove('on'); menu.innerHTML = ''; }
const STAR = on => `<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" fill="${on ? '#f2c75c' : 'rgba(255,255,255,.15)'}" stroke="${on ? '#8a5a12' : 'rgba(255,255,255,.3)'}" stroke-width="1.4"/></svg>`;
const starRow = n => `<div class="stars">${[0, 1, 2].map(i => STAR(i < n)).join('')}</div>`;
const MAPIMG = {};
function mapThumb(mi) {
  if (MAPIMG[mi]) return MAPIMG[mi]; const M = MAPS[mi], T = THEMES[M.theme], c = document.createElement('canvas'); c.width = 480; c.height = 300; const x = c.getContext('2d'), s = 7.6, cx = 240, cy = 150;
  const g = x.createLinearGradient(0, 0, 0, 300); g.addColorStop(0, T.water); g.addColorStop(1, T.deep); x.fillStyle = g; x.fillRect(0, 0, 480, 300);
  x.fillStyle = T.sand; x.beginPath(); x.roundRect(cx - (HX - 1) * s, cy - (HZ - 1) * s, (HX - 1) * 2 * s, (HZ - 1) * 2 * s, 60); x.fill(); x.fillStyle = T.g1; x.beginPath(); x.roundRect(cx - (HX - 2.5) * s, cy - (HZ - 2.5) * s, (HX - 2.5) * 2 * s, (HZ - 2.5) * 2 * s, 50); x.fill();
  const r = rng(mi + 3); for (let i = 0; i < 220; i++) { x.fillStyle = r() < .5 ? T.g2 : T.hill; x.beginPath(); x.arc(cx + (r() - .5) * 2 * (HX - 4) * s, cy + (r() - .5) * 2 * (HZ - 4) * s, 3 + r() * 8, 0, 7); x.fill(); }
  const P = buildPath(M.path); x.lineJoin = x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= P.n; i += 4) { const px = cx + P.x[i] * s, pz = cy + P.z[i] * s; i ? x.lineTo(px, pz) : x.moveTo(px, pz); } x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 26; x.stroke(); x.strokeStyle = T.dirt; x.lineWidth = 20; x.stroke();
  const e = M.path[M.path.length - 1], b = M.path[0]; x.fillStyle = '#c8c0b0'; x.fillRect(cx + e[0] * s - 12, cy + e[1] * s - 12, 24, 24); x.fillStyle = T.roof; x.beginPath(); x.moveTo(cx + e[0] * s - 14, cy + e[1] * s - 10); x.lineTo(cx + e[0] * s, cy + e[1] * s - 28); x.lineTo(cx + e[0] * s + 14, cy + e[1] * s - 10); x.fill();
  const rg = x.createRadialGradient(cx + b[0] * s, cy + b[1] * s, 2, cx + b[0] * s, cy + b[1] * s, 20); rg.addColorStop(0, '#f0a0ff'); rg.addColorStop(1, 'rgba(120,20,180,0)'); x.fillStyle = rg; x.beginPath(); x.arc(cx + b[0] * s, cy + b[1] * s, 20, 0, 7); x.fill();
  return MAPIMG[mi] = c.toDataURL();
}
function showTitle() {
  state = 'title'; $('#hud').classList.add('hide'); sel = null; renderRadial(); ov.clearRect(0, 0, VW, VH); H$.hint.classList.remove('on');
  const cards = MAPS.map((m, i) => `<button class="mc" data-a="map" data-v="${i}"><img alt="" src="${mapThumb(i)}"><span class="lv">지역 ${i + 1}</span><div class="in"><b>${m.n}</b><span>${m.sub}</span>${starRow(SV.stars[m.id] || 0)}</div></button>`).join('');
  showMenu(`<div class="scr"><h1 class="logo">룬 가드</h1><div class="sub">마지막 성채를 지켜라</div>
  <p class="story">어둠의 균열이 열리고, 괴물들이 왕국의 마지막 성채를 향해 진군합니다. 성채에 남은 수호자는 당신뿐입니다. 길목마다 탑을 세우고 고대 룬의 마법으로 적을 막아내십시오.</p>
  <div class="maps">${cards}</div><button class="btn alt" data-a="help">플레이 방법</button></div>`);
}
function showHelp() {
  showMenu(`<div class="panel"><h2>플레이 방법</h2><div class="help">
  <div><img alt="" src="${THUMB.archer0}"><span><b>탑 세우기</b> 길 옆의 빈 터를 누르면 탑 4종이 나옵니다. 탑을 다시 누르면 강화(최대 3단계)하거나 판매할 수 있습니다.</span></div>
  <div><img alt="" src="${THUMB.mage1}"><span><b>상성</b> 대포탑은 무리에, 마법탑은 갑옷 입은 적에, 서리탑은 빠른 늑대에 강합니다. 대포탑은 박쥐를 못 맞힙니다.</span></div>
  <div><img alt="" src="${THUMB.frost2}"><span><b>마법</b> 왼쪽 아래 운석(Q)과 번개(W)를 누른 뒤 땅을 고르면 강력한 마법이 떨어집니다. 쓰고 나면 재사용 대기 시간이 있습니다.</span></div>
  <div><img alt="" src="${THUMB.cannon2}"><span><b>웨이브</b> 다음 웨이브를 일찍 부르면 남은 시간만큼 골드를 더 받습니다. 적이 성채에 닿으면 생명이 줄고, 남은 생명에 따라 별 1~3개를 받습니다.</span></div>
  <div><img alt="" src="${THUMB.archer2}"><span><b>조작</b> 드래그로 화면 이동, 휠 또는 두 손가락으로 확대. Space 다음 웨이브, F 배속, Esc 일시정지, 1~4 빠른 건설, U 강화.</span></div>
  </div><button class="btn" data-a="title">돌아가기</button></div>`);
}
function startMap(i) { hideMenu(); newGame(i); state = 'play'; $('#hud').classList.remove('hide'); camT.set(0, 0, 0); zoom = zoomMax; fitZoom(); H$.spd.textContent = '1x'; H$.spd.classList.remove('on'); banner(MAP.n, '탑을 세우고 전투를 시작하십시오'); }
function togglePause() { if (state !== 'play' || G.over) return; G.paused = !G.paused; if (G.paused) showMenu(`<div class="panel"><h2>일시정지</h2><p>${MAP.n}, 웨이브 ${G.wave}/${G.waves.length}</p><div style="margin-top:18px"><button class="btn" data-a="resume">계속하기</button><button class="btn alt" data-a="retry">다시 시작</button><button class="btn alt" data-a="title">지역 선택</button></div></div>`); else hideMenu(); }
function showResult(ok) {
  sel = null; renderRadial(); const s = ok ? stars() : 0, next = G.mi + 1 < MAPS.length;
  showMenu(`<div class="panel"><h2>${ok ? '승리' : '성채 함락'}</h2><p>${ok ? MAP.n + '을(를) 지켜냈습니다.' : '괴물들이 성문을 넘었습니다. 탑 배치를 바꿔 다시 도전하십시오.'}</p>${ok ? starRow(s) : ''}
  <div class="res"><div><b>${G.wave}/${G.waves.length}</b>웨이브</div><div><b>${G.kills}</b>처치</div><div><b>${G.lives}</b>남은 생명</div></div>
  <div>${ok && next ? '<button class="btn" data-a="next">다음 지역</button>' : ''}<button class="btn${ok && next ? ' alt' : ''}" data-a="retry">다시 하기</button><button class="btn alt" data-a="title">지역 선택</button></div></div>`);
}
menu.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; au(); sfx('tick'); const a = b.dataset.a;
  if (a === 'map') startMap(+b.dataset.v); else if (a === 'help') showHelp(); else if (a === 'title') { if (G) G.paused = false; hideMenu(); newGame(G ? G.mi : 0); showTitle(); }
  else if (a === 'resume') togglePause(); else if (a === 'retry') startMap(G.mi); else if (a === 'next') startMap(G.mi + 1); });

/* ---------- 썸네일 ---------- */
function thumbs() {
  const rr = R; rr.setSize(160, 160, false); rr.setClearColor(0x000000, 0);
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#ffffff', '#6a6050', 1.5)); const d = new THREE.DirectionalLight('#fff4e0', 2.4); d.position.set(-3, 6, 4); sc.add(d);
  const c = new THREE.PerspectiveCamera(30, 1, .1, 50);
  for (const ty of TORDER) for (let lv = 0; lv < 3; lv++) { const m = makeTower(ty, lv), hgt = m.top + (ty === 'mage' ? 3 : 2); c.position.set(4.6, hgt * .6 + 3.2, 6.4); c.lookAt(0, hgt * .45, 0); const k = (hgt + 1) / 5.2; c.position.multiplyScalar(Math.max(1, k)); c.lookAt(0, hgt * .45, 0); sc.add(m.g); rr.render(sc, c); THUMB[ty + lv] = rr.domElement.toDataURL(); sc.remove(m.g); }
}

/* ---------- 루프 ---------- */
let last = performance.now();
function animWorld(dt, t) {
  if (water) { water.material.normalMap.offset.x = t * .00002; water.material.normalMap.offset.y = t * .000013; }
  if (portalM) portalM.uniforms.t.value = t / 1000;
  for (const f of flags) { const p = f.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 5 - t / 180) * .1 * x); } p.needsUpdate = true; }
  if (G && G.hurt > 0) G.hurt = Math.max(0, G.hurt - dt * 1.5);
  if (state === 'play' && G && !G.paused) { if (hover && !sel && !hover.tower) { hover.g.scale.setScalar(1.04); } PADS.forEach(p => { if (p !== hover || sel) p.g.scale.setScalar(p === sel ? 1.06 : 1); }); for (const p of PADS) if (p.flag.visible) p.flag.rotation.y = Math.sin(t / 600 + p.x) * .3; }
}
function loop(t) {
  const rdt = Math.min(.05, (t - last) / 1000); last = t;
  if (state === 'play' && G && !G.paused) { let dt = rdt * G.speed; while (dt > 1e-4) { const s = Math.min(dt, .034); sim(s); dt -= s; } }
  else if (state === 'title' && G) { spark.update(rdt); smoke.update(rdt); }
  animWorld(rdt, t); camUpdate(rdt, t); comp.render(); drawOverlay(); hudUpdate(rdt); requestAnimationFrame(loop);
}

/* ---------- 시작 ---------- */
try {
  thumbs(); new ResizeObserver(resize).observe(view); resize();
  newGame(0); showTitle(); $('#mw').style.opacity = SV.mute ? .2 : 1;
  $('#load').classList.add('fade'); requestAnimationFrame(loop);
} catch (err) { console.error(err); $('#load').textContent = '불러오기에 실패했습니다. 새로고침해 주세요.'; }
