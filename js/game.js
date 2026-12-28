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
  // 해금 탑(un: 그 스테이지를 깨면 열림)
  storm: { n: '번개탑', d: '번개가 첫 적을 때린 뒤 가까운 적에게 차례로 튀어 여러 마리를 맞힙니다. 몰려오는 무리와 하늘의 적에게 강합니다.', air: 1, dt: 'magic', un: 20, lv: [{ c: 130, dmg: 20, r: 6.5, rate: 1.5, ch: 3 }, { c: 180, dmg: 32, r: 7, rate: 1.35, ch: 4 }, { c: 250, dmg: 50, r: 7.6, rate: 1.2, ch: 5 }] },
  ballista: { n: '석궁탑', d: '아주 먼 거리에서 체력이 가장 많은 적을 노려 거대한 화살을 쏩니다. 갑옷을 절반 꿰뚫어 보스와 트롤에게 강합니다.', air: 1, dt: 'phys', pc: .5, un: 35, lv: [{ c: 140, dmg: 120, r: 10, rate: 2.2 }, { c: 190, dmg: 200, r: 11, rate: 2 }, { c: 260, dmg: 320, r: 12, rate: 1.8 }] },
};
const TORDER = ['archer', 'cannon', 'mage', 'frost', 'storm', 'ballista'];
// 열린 탑만 고른다. 해금 탑은 정해진 스테이지를 한 번 깨면 열린다.
const towerOpen = ty => !TOWERS[ty].un || (SV.stars['s' + TOWERS[ty].un] || 0) > 0, openTowers = () => TORDER.filter(towerOpen);
const ENEMIES = {
  goblin: { n: '고블린', hp: 40, sp: 2.4, ar: 0, g: 7, lc: 1, sz: .9, hb: 1.6 },
  wolf: { n: '늑대', hp: 34, sp: 4.2, ar: 0, g: 8, lc: 1, sz: .9, hb: 1.45 },
  orc: { n: '오크 전사', hp: 150, sp: 1.8, ar: .45, g: 18, lc: 1, sz: 1.05, hb: 2.2 },
  bat: { n: '박쥐', hp: 46, sp: 3, ar: 0, g: 10, lc: 1, sz: .9, hb: .7, fly: 1 },
  shaman: { n: '고블린 주술사', hp: 85, sp: 2.1, ar: 0, mr: .5, g: 16, lc: 1, sz: .95, hb: 2, heal: 1 },
  skeleton: { n: '해골 기사', hp: 125, sp: 2.0, ar: .3, g: 15, lc: 1, sz: 1, hb: 2.1 },
  wraith: { n: '망령', hp: 95, sp: 2.6, ar: 0, mr: .55, g: 15, lc: 1, sz: 1, hb: 1.1, fly: 1, fh: 1.7 },
  troll: { n: '트롤', hp: 460, sp: 1.4, ar: .25, g: 45, lc: 2, sz: 1.3, hb: 3, regen: 5 },
  golem: { n: '바위 골렘', hp: 2600, sp: 1.0, ar: .35, g: 250, lc: 8, sz: 1.4, hb: 4.6, boss: 1 },
  lord: { n: '균열의 군주', hp: 5200, sp: .85, ar: .3, mr: .3, g: 500, lc: 20, sz: 1.6, hb: 4.9, boss: 1 },
};
// 일반 웨이브 틀: [적, 수, 간격(초), 시작 지연(초)]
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
];
// 스테이지마다 마지막 웨이브(보스전)
const BOSSW = [
  [['goblin', 12, .6, 0], ['orc', 4, 1.6, 4], ['troll', 1, 0, 10]],
  [['wolf', 12, .5, 0], ['bat', 8, .8, 4], ['troll', 2, 4, 8]],
  [['goblin', 16, .45, 0], ['troll', 2, 4, 5], ['golem', 1, 0, 10]],
  [['orc', 8, 1.2, 0], ['shaman', 4, 2, 3], ['golem', 1, 0, 9]],
  [['skeleton', 10, 1, 0], ['shaman', 5, 1.8, 3], ['golem', 1, 0, 8]],
  [['troll', 3, 3, 0], ['skeleton', 10, .9, 4], ['golem', 1, 0, 10]],
  [['orc', 12, .9, 0], ['troll', 3, 3, 4], ['golem', 2, 8, 10]],
  [['wraith', 10, .8, 0], ['troll', 4, 2.6, 4], ['golem', 2, 7, 9]],
  [['skeleton', 14, .7, 0], ['wraith', 10, .8, 3], ['troll', 4, 2.5, 6], ['golem', 2, 7, 10]],
  [['wraith', 12, .7, 0], ['troll', 5, 2.4, 4], ['golem', 1, 0, 8], ['lord', 1, 0, 18]],
];
const mz = p => p.map(([x, z]) => [x, -z]);
const P_VALE = [[-24, -6], [-17, -6], [-13, -11], [-7, -11], [-4, -4], [-8, 3], [-4, 10], [4, 10], [7, 3], [4, -4], [8, -11], [15, -11], [18, -3], [14, 4], [18, 9], [24, 9]];
const P_CANYON = [[-24, 9], [-16, 9], [-12, 3], [-16, -4], [-10, -11], [-2, -9], [0, -1], [-4, 6], [3, 11], [10, 6], [8, -2], [12, -10], [19, -8], [20, 0], [24, 3]];
const P_PASS = [[-24, -11], [-17, -11], [-12, -5], [-17, 2], [-12, 10], [-3, 10], [1, 3], [-4, -4], [2, -11], [10, -11], [13, -4], [9, 4], [13, 11], [20, 8], [20, -2], [24, -5]];
const P_COAST = [[-24, -2], [-18, -2], [-15, -10], [-8, -10], [-6, 0], [-8, 9], [-1, 10], [2, 2], [1, -6], [6, -11], [12, -8], [13, 0], [10, 8], [16, 11], [21, 6], [24, 3]];
const P_RIDGE = [[-24, 10], [-15, 10], [-10, 4], [-15, -3], [-12, -10], [-3, -10], [1, -3], [-2, 4], [4, 10], [12, 10], [16, 3], [11, -4], [15, -10], [21, -9], [24, -6]];
const P_MARSH = [[-24, -5], [-16, -5], [-12, -11], [-2, -11], [8, -11], [15, -7], [14, 1], [5, 3], [-5, 2], [-11, 7], [-4, 11], [6, 11], [14, 10], [20, 6], [24, 6]];
const STAGES = [
  { id: 's1', n: '초록 골짜기', sub: '왕국 외곽의 평화롭던 골짜기. 균열에서 나온 첫 무리를 막아내십시오.', theme: 'grass', waves: 8, gold: 260, hm: 1, path: P_VALE },
  { id: 's2', n: '푸른 해안', sub: '등대가 지키는 해안 마을. 바다 건너 박쥐 떼가 날아듭니다.', theme: 'beach', waves: 9, gold: 280, hm: 1.05, path: P_COAST },
  { id: 's3', n: '단풍 숲', sub: '붉게 물든 숲길. 늑대 무리가 낙엽을 헤치고 달려옵니다.', theme: 'autumn', waves: 10, gold: 300, hm: 1.09, path: mz(P_CANYON) },
  { id: 's4', n: '붉은 협곡', sub: '모래바람 부는 협곡. 갑옷을 두른 오크 전사들이 진군합니다.', theme: 'desert', waves: 10, gold: 310, hm: 1.11, path: P_CANYON },
  { id: 's5', n: '안개 늪', sub: '독안개가 깔린 늪지. 주술사들이 괴물을 끝없이 치료합니다.', theme: 'swamp', waves: 11, gold: 330, hm: 1.13, path: P_MARSH },
  { id: 's6', n: '바위 산맥', sub: '험준한 산길. 해골 기사들이 녹슨 칼을 들고 올라옵니다.', theme: 'mountain', waves: 11, gold: 370, hm: 1.15, path: P_RIDGE },
  { id: 's7', n: '잿빛 전쟁터', sub: '옛 전쟁의 흔적이 남은 평원. 적의 대군이 다시 몰려옵니다.', theme: 'battle', waves: 12, gold: 410, hm: 1.16, path: mz(P_VALE) },
  { id: 's8', n: '얼음 고개', sub: '눈보라 속 관문. 트롤과 바위 골렘이 성채를 노립니다.', theme: 'snow', waves: 12, gold: 430, hm: 1.19, path: P_PASS },
  { id: 's9', n: '불의 화산', sub: '용암이 흐르는 화산 지대. 망령들이 하늘을 뒤덮습니다.', theme: 'volcano', waves: 13, gold: 460, hm: 1.22, path: mz(P_RIDGE) },
  { id: 's10', n: '어둠의 균열', sub: '모든 괴물이 태어난 곳. 균열의 군주를 쓰러뜨리십시오.', theme: 'rift', waves: 15, gold: 490, hm: 1.5, path: mz(P_MARSH) },
];
// 11~50 스테이지: 10개씩 4개 장(章)을 더한다. 같은 자리(k)의 1장 스테이지를 기준으로 장이 오를수록 적이 단단해지고 웨이브가 늘며, 시작 골드도 늘린다.
const mx = p => p.map(([x, z]) => [-x, z]).reverse();
const PATHS = [P_VALE, P_COAST, P_CANYON, P_MARSH, P_RIDGE, P_PASS].flatMap(p => [p, mz(p), mx(p), mz(mx(p))]);
// 봇 시험에서 길 모양 때문에 유독 어려웠던 스테이지는 길을 바꿔 둔다(스테이지 번호: PATHS 순번).
const PATH_FIX = { 26: 2, 28: 2, 39: 5, 48: 5 };
const CHAPTERS = ['균열의 시작', '돌아온 그림자', '잊힌 왕국', '불타는 대지', '균열의 심장'];
[
  ['grass', '햇살 들판', '봄볕이 가득한 들판에 다시 균열이 열렸습니다.'],
  ['beach', '산호 만', '산호초가 빛나는 만. 바닷바람을 타고 박쥐 떼가 몰려옵니다.'],
  ['autumn', '황금 들녘', '추수를 앞둔 들녘. 늑대 무리가 곡식 사이로 달려듭니다.'],
  ['desert', '모래 폭풍 사막', '앞이 보이지 않는 모래 폭풍 속에서 오크가 진군합니다.'],
  ['swamp', '썩은 갈대밭', '갈대 사이로 주술사들이 숨어 괴물을 치료합니다.'],
  ['mountain', '독수리 봉우리', '독수리가 맴도는 봉우리. 해골 기사들이 절벽을 오릅니다.'],
  ['battle', '무너진 요새', '무너진 요새 터에 적의 깃발이 다시 올랐습니다.'],
  ['snow', '서리 호수', '얼어붙은 호수 위로 트롤이 성큼성큼 건너옵니다.'],
  ['volcano', '재의 계곡', '잿더미가 내리는 계곡. 망령들이 연기 속에서 나타납니다.'],
  ['rift', '보랏빛 심연', '균열의 군주가 다시 깨어났습니다. 심연을 봉인하십시오.'],
  ['beach', '난파선 해변', '부서진 배들이 쌓인 해변. 파도 소리에 적의 발소리가 섞입니다.'],
  ['grass', '풍차 언덕', '풍차가 도는 언덕 마을. 고블린 무리가 밀을 노립니다.'],
  ['mountain', '구름 다리', '구름 위로 이어진 산길. 한 번 뚫리면 마을까지 막을 곳이 없습니다.'],
  ['autumn', '여우 숲', '여우불이 떠도는 숲. 늑대와 박쥐가 함께 몰려옵니다.'],
  ['desert', '태양 신전', '모래에 묻힌 신전. 갑옷 입은 오크들이 신전을 지킵니다.'],
  ['snow', '빙하 입구', '빙하가 갈라진 입구. 차가운 바람 속에서 골렘이 깨어납니다.'],
  ['swamp', '버섯 늪', '독버섯이 자라는 늪. 주술사의 노래가 끊이지 않습니다.'],
  ['battle', '깃발 평원', '수많은 깃발이 꽂힌 평원. 대군이 끝없이 이어집니다.'],
  ['volcano', '용암 강', '용암이 강처럼 흐르는 땅. 하늘에서 망령이 내려옵니다.'],
  ['rift', '뒤틀린 성소', '균열에 삼켜진 옛 성소. 군주의 군대가 성소를 지킵니다.'],
  ['autumn', '낙엽 성터', '낙엽에 덮인 옛 성터. 해골 기사들이 성을 되찾으려 합니다.'],
  ['desert', '오아시스', '사막의 유일한 샘. 적들이 물길을 끊으려 몰려옵니다.'],
  ['grass', '왕의 정원', '왕궁 뒤뜰까지 괴물이 밀려왔습니다. 정원을 지키십시오.'],
  ['swamp', '검은 습지', '빛조차 가라앉는 습지. 트롤이 진흙을 헤치고 다가옵니다.'],
  ['beach', '폭풍 곶', '폭풍이 몰아치는 곶. 박쥐와 망령이 비구름을 타고 옵니다.'],
  ['battle', '피의 능선', '수많은 전투가 벌어진 능선. 적이 가장 많이 모이는 곳입니다.'],
  ['mountain', '거인의 계단', '거인이 깎았다는 계단 길. 골렘 두 마리가 함께 내려옵니다.'],
  ['volcano', '불꽃 요새', '화산 속 적의 요새. 불길 속에서 끝없이 병사가 나옵니다.'],
  ['snow', '눈보라 성벽', '왕국 북쪽 마지막 성벽. 눈보라가 시야를 가립니다.'],
  ['rift', '균열의 문', '균열 너머로 이어진 문이 열렸습니다. 반드시 닫아야 합니다.'],
  ['grass', '마지막 마을', '왕국에 남은 마지막 마을. 사람들이 성채만 바라보고 있습니다.'],
  ['snow', '얼어붙은 왕관', '얼음에 갇힌 옛 왕의 무덤. 망자들이 깨어났습니다.'],
  ['desert', '모래 왕릉', '모래 속 왕릉에서 해골 기사단이 쏟아져 나옵니다.'],
  ['beach', '검은 파도', '바다마저 검게 물들었습니다. 해안선을 끝까지 지키십시오.'],
  ['mountain', '하늘 성채', '구름 위의 성채. 날개 달린 적들이 하늘을 덮습니다.'],
  ['swamp', '망자의 늪', '죽은 자들이 걷는 늪. 쓰러뜨려도 끝없이 다시 옵니다.'],
  ['autumn', '붉은 달 숲', '붉은 달이 뜬 밤의 숲. 괴물들이 가장 사나워지는 때입니다.'],
  ['battle', '최후의 전장', '왕국의 운명이 걸린 마지막 전투가 시작됩니다.'],
  ['volcano', '불타는 왕좌', '군주가 앉아 있던 불의 왕좌. 마지막 수문장이 기다립니다.'],
  ['rift', '균열의 심장', '모든 균열이 시작된 곳. 군주를 쓰러뜨리고 왕국을 구하십시오.'],
].forEach(([theme, n, sub], j) => {
  const i = 10 + j, c = Math.floor(i / 10), k = i % 10, b = STAGES[k];
  STAGES.push({ id: 's' + (i + 1), n, sub, theme, waves: Math.min(15, b.waves + Math.ceil(c / 2)), gold: b.gold + c * 80, hm: +(b.hm * (1 + c * (k === 9 ? .05 : .09))).toFixed(3), d: Math.min(9, k + c), path: PATHS[PATH_FIX[i + 1] ?? (k === 9 ? [7, 14, 6, 15][c - 1] : (k * 5 + c * 7 + 3) % PATHS.length)] });
});
// 스테이지의 웨이브 목록을 만든다. 앞 스테이지는 쉬운 틀까지만 쓰고, 뒤로 갈수록 수가 늘고 새 적이 섞인다.
function stageWaves(si) {
  const N = STAGES[si].waves, d = STAGES[si].d ?? si, maxT = Math.min(11, 5 + d), out = [];
  for (let w = 0; w < N - 1; w++) {
    const ti = Math.min(11, Math.round(w * maxT / Math.max(1, N - 2))), cm = 1 + d * .035 + Math.max(0, w - 10) * .08, grp = [];
    for (const [t, n, gap, dl] of WAVES[ti]) {
      const c = Math.max(1, Math.round(n * cm)), sub = t === 'orc' && d >= 4 ? 'skeleton' : t === 'bat' && d >= 6 ? 'wraith' : null;
      if (sub && c > 1) { grp.push([t, Math.ceil(c / 2), gap * 2, dl], [sub, Math.floor(c / 2), gap * 2, dl + gap]); } else grp.push([t, c, gap, dl]);
    }
    out.push(grp);
  }
  out.push(BOSSW[si % 10]); return out;
}
const THEMES = {
  grass: { g1: '#7cbf4a', g2: '#5e9e38', hill: '#9ab85e', edge: '#6a8a3a', dirt: '#b48c5a', sand: '#e6d39a', deep: '#2f7a8e', water: '#2a9ad0', fog: '#a8dcf2', rock: '#8e8a84', road: '#ffffff', sun: ['#fff2d8', 2.6], hemi: ['#ffffff', '#5a6a40', 1.15], exp: 1, roof: '#3a5ab0' },
  beach: { g1: '#d8d08a', g2: '#b8c470', hill: '#9ab460', edge: '#d0bc84', dirt: '#c0a070', sand: '#f6e8bc', deep: '#127aa8', water: '#16b6dc', fog: '#bfeaf8', rock: '#a8a094', road: '#fff0d8', sun: ['#fff6e2', 2.7], hemi: ['#ffffff', '#7a8a6a', 1.2], exp: 1, roof: '#2a7ac0', hills: .5 },
  autumn: { g1: '#b8a24a', g2: '#a6863c', hill: '#9a7a42', edge: '#8a7038', dirt: '#9a7048', sand: '#dcc890', deep: '#2a6a7a', water: '#3a8ab0', fog: '#f2dab4', rock: '#8a8278', road: '#f4dcbc', sun: ['#ffe2b4', 2.6], hemi: ['#fff0d8', '#6a5030', 1.1], exp: 1, roof: '#a03a2a' },
  desert: { g1: '#e2b874', g2: '#cf9e5e', hill: '#c8804c', edge: '#b88a52', dirt: '#a8734a', sand: '#f0dca4', deep: '#23858e', water: '#28b4c4', fog: '#f2dcb8', rock: '#b4704a', road: '#ecd2b0', sun: ['#fff0d0', 2.8], hemi: ['#fff4e0', '#8a6040', 1.1], exp: 1, roof: '#b0442e' },
  swamp: { g1: '#5e7c38', g2: '#4a6a2e', hill: '#6a7a44', edge: '#4e5a32', dirt: '#6e5c3c', sand: '#7a7a4a', deep: '#1e3a2a', water: '#3e5e40', fog: '#9aae94', rock: '#6a6e64', road: '#c0b090', sun: ['#eef4d8', 2.1], hemi: ['#dcebd2', '#3a4a2a', 1.2], exp: .97, roof: '#4a6a3a', hills: .6 },
  mountain: { g1: '#78a04a', g2: '#5a8a3c', hill: '#8a8a80', edge: '#6a7a48', dirt: '#9a8060', sand: '#c8c0a0', deep: '#2a5a7a', water: '#3a8ac0', fog: '#bad2e6', rock: '#7a7a78', road: '#e4d8c4', sun: ['#fff4e4', 2.6], hemi: ['#ffffff', '#5a6050', 1.15], exp: 1, roof: '#5a4ab0', hills: 2.3, snowcap: 1 },
  battle: { g1: '#7e7c4c', g2: '#6a6642', hill: '#7a6a50', edge: '#5e5440', dirt: '#7a6048', sand: '#a8987a', deep: '#3a4a50', water: '#4a6a78', fog: '#c4bcac', rock: '#6a6460', road: '#ccbca4', sun: ['#ffe8c8', 2.4], hemi: ['#f0e8e0', '#4a4038', 1.1], exp: .98, roof: '#8a2a2a' },
  snow: { g1: '#f2f6fc', g2: '#d6e2f0', hill: '#c6d2e2', edge: '#b4c2d6', dirt: '#97a2b2', sand: '#d4e4f0', deep: '#2a5a80', water: '#3a80b8', fog: '#d4e6f4', rock: '#7e8a98', road: '#c8d2e0', sun: ['#fff6ec', 2.4], hemi: ['#eaf2ff', '#7a8aa0', 1.25], exp: .92, roof: '#2a7a8a' },
  volcano: { g1: '#4e4644', g2: '#3c3634', hill: '#5a4a44', edge: '#2e2826', dirt: '#6e5248', sand: '#2a2220', deep: '#3a1408', water: '#ff5a12', fog: '#4a3028', rock: '#3a3434', road: '#b8968a', sun: ['#ffcca8', 2.3], hemi: ['#ffd8c0', '#5a2010', 1.1], exp: 1, roof: '#3a2a2a', lava: 1, hills: 1.2 },
  rift: { g1: '#4c3c6c', g2: '#3a2e58', hill: '#5a4a7a', edge: '#2e2448', dirt: '#6a5a80', sand: '#2a2040', deep: '#1a0a30', water: '#7a2ad0', fog: '#22163a', rock: '#4a4060', road: '#bcaadc', sun: ['#dccfff', 2.1], hemi: ['#d0c0ff', '#3a2060', 1.2], exp: 1.05, roof: '#5a2a9a', lava: 1 },
};
const HX = 28, HZ = 18, PATH_Y = -.1, PAD_Y = .5;

/* ---------- 저장 ---------- */
const KEY = 'rune-guard-v2', SAVE_KEY = 'rune-guard-save';
let SV = null; try { SV = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
SV = Object.assign({ stars: {}, music: 1, sfx: 1 }, SV || {});
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { } };
const unlocked = i => i === 0 || (SV.stars[STAGES[i - 1].id] || 0) > 0;
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.v === 2 && STAGES[s.si] ? s : null; } catch (e) { return null; } }
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }

/* ---------- 렌더러 ---------- */
const view = $('#view');
const R = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
R.toneMapping = THREE.ACESFilmicToneMapping; R.outputColorSpace = THREE.SRGBColorSpace; view.appendChild(R.domElement);
if (window.__loadProg) window.__loadProg(60);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .5, 400);
const comp = new EffectComposer(R, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
comp.addPass(new RenderPass(scene, cam)); const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .4, .45, .86); comp.addPass(bloom); comp.addPass(new OutputPass());
const ENV = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), .04).texture;
const hemi = new THREE.HemisphereLight('#ffffff', '#556', 1.1), sun = new THREE.DirectionalLight('#fff2d8', 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); { const c = sun.shadow.camera; c.left = -36; c.right = 36; c.top = 28; c.bottom = -28; c.near = 1; c.far = 140; }
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.position.set(-24, 44, 20); scene.add(hemi, sun, sun.target);
const ovc = $('#ov'), ov = ovc.getContext('2d'); let VW = 1, VH = 1;
const resize = () => { VW = view.clientWidth || innerWidth; VH = view.clientHeight || innerHeight; R.setSize(VW, VH); comp.setSize(VW, VH); cam.aspect = VW / VH; cam.updateProjectionMatrix(); setOrient(); const d = Math.min(devicePixelRatio, 2); ovc.width = VW * d; ovc.height = VH * d; ov.setTransform(d, 0, 0, d, 0, 0); fitZoom(); };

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
let PATH = null, TH = null, MAP = null, W = null, PADS = [], padHits = [], castlePos = new V3(), cavePos = new V3(), water = null, flags = [], portalM = null, FIRES = [], FLOATS = [];
const castlePts = []; // 성채 각 부품 모서리의 월드 좌표(카메라 맞춤용)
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
  let h = .22 + (fbm(x * .11, z * .11, 3) - .5) * .35 + Math.max(0, fbm(x * .06 + 11, z * .06 + 5, 4) - .5) * 9 * (TH.hills ?? 1) * sst(3.5, 9, dp);
  h = lerp(h, -3.2, sst(-3.5, 2.5, e));
  const dc = Math.hypot(x - castlePos.x, z - castlePos.z); h = lerp(.2, h, sst(5, 8, dc));
  const dv = Math.hypot(x - cavePos.x, z - cavePos.z); h = lerp(Math.max(h, .2), h, sst(3, 6, dv));
  return lerp(-.12, h, sst(1.5, 2.9, dp));
}
function H(x, z, dp = pathDist(x, z, 2)) { let h = Hraw(x, z, dp); for (const p of PADS) { const d = Math.hypot(x - p.x, z - p.z); if (d < 2.8) h = lerp(.18, h, sst(1.6, 2.8, d)); } return h; }
function colAt(x, z, h, dp, c) {
  const n = fbm(x * .25, z * .25, 3); c.set(TH.g1).lerp(_c.set(TH.g2), sst(.35, .7, n));
  if (h > .7) c.lerp(_c.set(TH.hill), sst(.7, 2.6, h) * .75);
  if (TH.snowcap && h > 2.6) c.lerp(_c.set('#f4f8ff'), sst(2.6, 4.2, h + (n - .5) * 1.2));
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
  MAP = STAGES[mi]; TH = THEMES[MAP.theme]; W = new THREE.Group(); scene.add(W); flags = []; FIRES = []; FLOATS = [];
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
  TX.waterN.repeat.set(40, 40);
  const wmat = TH.lava ? new THREE.MeshStandardMaterial({ color: TH.deep, emissive: TH.water, emissiveIntensity: .9, roughness: .5, normalMap: TX.waterN, normalScale: new THREE.Vector2(1.4, 1.4) })
    : new THREE.MeshStandardMaterial({ color: TH.water, roughness: .12, metalness: .1, normalMap: TX.waterN, normalScale: new THREE.Vector2(.5, .5), envMap: ENV, envMapIntensity: .7, transparent: true, opacity: .86 });
  water = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), wmat);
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
const leafM = () => mat('#ffffff', { vertexColors: true, flatShading: false, roughness: .9 });
const pickC = (r, a) => a[(r * a.length) | 0];
function sGrass(n, seed, cols) { const tf = scatter(n, seed, 1.9, 1.5, -1.5); inst(CONE4, mat('#ffffff'), tf.map(t => ({ x: t.x, y: t.y, z: t.z, s: .12 + t.r * .08, sy: .3 + t.r * .35, ry: t.r * 6, rz: (t.r - .5) * .4, c: pickC(t.r, cols) })), false); }
function sBlobTrees(n, seed, cols, trunk = '#7a5a3a') {
  const trees = scatter(n, seed, 3.6, 3), tk = [], bl = [];
  for (const t of trees) { const s = .36 + t.r * .3, cc = pickC(t.r, cols); tk.push({ x: t.x, y: t.y, z: t.z, s, sy: s }); for (let k = 0; k < 3; k++) { const a = k * 2.1 + t.r * 6; bl.push({ x: t.x + Math.cos(a) * 1.1 * s, y: t.y + (3.4 + (k % 2) * .8) * s, z: t.z + Math.sin(a) * 1.1 * s, s: (1.5 + hash(k, t.x) * .6) * s, ry: a, c: cc }); } bl.push({ x: t.x, y: t.y + 4.6 * s, z: t.z, s: 1.6 * s, c: cc }); }
  const tg = new THREE.CylinderGeometry(.16, .28, 4, 7); tg.translate(0, 2, 0); inst(tg, mat(trunk), tk); inst(BLOBG, leafM(), bl);
}
function sBushes(n, seed, cols, sy = 1) { const bu = scatter(n, seed, 2.3, 2); inst(BLOBG, leafM(), bu.map(t => ({ x: t.x, y: t.y + .25, z: t.z, s: .5 + t.r * .4, sy: (.4 + t.r * .3) * sy, c: pickC(t.r, cols) }))); }
function sDots(n, seed, cols, s = .09, y = .12, m = null) { const fl = scatter(n, seed, 2, 1.6); inst(SPH, m || mat('#ffffff', { flatShading: false }), fl.map(t => ({ x: t.x, y: t.y + y, z: t.z, s, c: m ? null : pickC(t.r, cols) })), false); }
function sPines(n, seed, leaf, snow) {
  const pines = scatter(n, seed, 3.4, 2.8), tk = [], cg = [], cs = [];
  for (const t of pines) { const s = .42 + t.r * .4; tk.push({ x: t.x, y: t.y, z: t.z, s }); for (let k = 0; k < 3; k++) { cg.push({ x: t.x, y: t.y + (1.3 + k * 1.25) * s, z: t.z, s: s * (1.8 - k * .45), sy: s * 1.7, ry: t.r * 6 }); if (snow) cs.push({ x: t.x, y: t.y + (1.62 + k * 1.25) * s, z: t.z, s: s * (1.45 - k * .38), sy: s * 1.1, ry: t.r * 6 + .3 }); } }
  const tg = new THREE.CylinderGeometry(.14, .24, 1.8, 6); tg.translate(0, .9, 0); inst(tg, mat('#5a4030'), tk);
  const cn = new THREE.ConeGeometry(1, 1, 8); cn.translate(0, .5, 0); inst(cn, mat(leaf), cg); if (snow) inst(cn, mat('#f6faff', { roughness: .6 }), cs);
}
function sPalms(n, seed) {
  const pa = scatter(n, seed, 4, 3.5); const tg = new THREE.CylinderGeometry(.11, .17, 3.2, 6); tg.translate(0, 1.6, 0); inst(tg, mat('#8a6a48'), pa.map(t => ({ x: t.x, y: t.y, z: t.z, rz: (t.r - .5) * .3 })));
  const lv = []; pa.forEach(t => { for (let k = 0; k < 6; k++) lv.push({ x: t.x - 3.2 * Math.sin((t.r - .5) * .3), y: t.y + 3.15, z: t.z, ry: k / 6 * 6.283 + t.r, rx: .55, sx: .3, sy: .04, sz: 1.5, c: k % 2 ? '#4a9a3a' : '#5aaa42' }); });
  const lg = new THREE.BoxGeometry(1, 1, 1); lg.translate(0, 0, .5); inst(lg, mat('#ffffff'), lv);
}
function sDeadTrees(n, seed, col) {
  const tr = scatter(n, seed, 3.2, 2.6), tk = [], br = [];
  for (const t of tr) { const s = .5 + t.r * .4; tk.push({ x: t.x, y: t.y, z: t.z, s, rz: (t.r - .5) * .2 }); for (let k = 0; k < 3; k++) { const a = k * 2.1 + t.r * 5; br.push({ x: t.x + Math.cos(a) * .12 * s, y: t.y + (1.6 + k * .45) * s, z: t.z + Math.sin(a) * .12 * s, s: s * .9, ry: Math.PI - a, rz: .9 }); } }
  const tg = new THREE.CylinderGeometry(.08, .2, 3, 5); tg.translate(0, 1.5, 0); inst(tg, mat(col), tk);
  const bg = new THREE.CylinderGeometry(.03, .07, 1.2, 4); bg.translate(0, .6, 0); inst(bg, mat(col), br);
}
function sCrystals(n, seed, col, em, k = .6) { const ic = scatter(n, seed, 3, 2.5); inst(OCT, new THREE.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: k, roughness: .1, envMap: ENV, flatShading: true }), ic.map(t => ({ x: t.x, y: t.y + .5, z: t.z, sx: .35, sy: 1 + t.r, sz: .35, rz: (t.r - .5) * .6, ry: t.r * 6 }))); }
function addFire(list, k) { for (const t of list) FIRES.push({ x: t.x, y: t.y, z: t.z, k }); }
function boat(x, z, ry) {
  const g = new THREE.Group(), wd = mat('#ffffff', { map: TX.wood }); g.position.set(x, -.45, z); g.rotation.y = ry; W.add(g);
  part(g, BOX, wd, 0, .15, 0, .9, .35, 2.2).castShadow = true; part(g, CONE4, wd, 0, .15, 1.3, .45, .5, .45, Math.PI / 2, Math.PI / 4);
  part(g, CYL, mat('#5a4030'), 0, 1.2, 0, .04, 2, .04); part(g, BOX, mat('#f4efe4', { side: THREE.DoubleSide }), 0, 1.35, .25, .02, 1.3, .9).castShadow = true;
  FLOATS.push({ o: g, y0: -.45, ph: Math.random() * 6, amp: .06, roll: .06 });
}
function lighthouse(t) {
  const g = new THREE.Group(); g.position.set(t.x, t.y, t.z); W.add(g); const sh = o => { o.castShadow = o.receiveShadow = true; return o; };
  sh(part(g, CYL, mat('#ffffff', { map: TX.stone, flatShading: false }), 0, .25, 0, 1, .5, 1));
  for (let k = 0; k < 4; k++) sh(part(g, CYL, mat(k % 2 ? '#d8402a' : '#f4f0e8', { flatShading: false }), 0, .5 + k + .5, 0, .72 - k * .07, 1, .72 - k * .07));
  sh(part(g, CYL, mat('#3a3a40'), 0, 4.6, 0, .62, .2, .62)); part(g, SPH, glowM('#fff2b0', 3), 0, 5.05, 0, .32, .36, .32); sh(part(g, CONE, mat('#d8402a'), 0, 5.75, 0, .55, .7, .55));
}
function scenery() {
  const id = MAP.theme, rocks = scatter(45, 21, 2.4, 2, -1.2);
  inst(DOD, mat(TH.rock, { roughness: .9 }), rocks.map(t => ({ x: t.x, y: t.y + .1, z: t.z, s: .35 + t.r * .9, sy: .3 + t.r * .6, ry: t.r * 6, rx: t.r * 2 })));
  if (id === 'grass') {
    sGrass(1600, 22, ['#6aae3a', '#8ac44a', '#5a9a30', '#7ab842']); sBlobTrees(80, 23, ['#4f9a34', '#5eaa3c', '#3f8a2e', '#6ab040']);
    sBushes(45, 24, ['#4a8a30', '#5a9a38']); sDots(320, 25, ['#ffffff', '#ffd84a', '#ff7aa8', '#b88aff', '#ff6a4a']);
  } else if (id === 'beach') {
    sGrass(500, 22, ['#9ab84a', '#b8c060', '#8aa840']); sPalms(26, 36); sBushes(30, 35, ['#6a9a3a', '#7aaa44']); sDots(90, 37, ['#ff8a6a', '#ffd0b0', '#f8f0e0'], .1, .04);
    const lh = scatter(1, 38, 5, 4, -1.2)[0]; if (lh) lighthouse(lh);
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + .3, x = Math.cos(a) * (HX + 4.5), z = Math.sin(a) * (HZ + 4); if (islandD(x, z) > 2) boat(x, z, a + Math.PI / 2 + (hash(k, 3) - .5)); }
  } else if (id === 'autumn') {
    sGrass(1000, 22, ['#c8a040', '#b89038', '#a88a3a', '#d0b050']); sBlobTrees(85, 23, ['#d8682a', '#e89a2a', '#c8442a', '#e8b83a', '#b85a2a'], '#6a4a30'); sBushes(40, 24, ['#c86a2a', '#a8582a', '#d89a3a']);
    const lf = scatter(500, 26, 1.8, 1.4); inst(BOX, mat('#ffffff'), lf.map(t => ({ x: t.x, y: t.y + .03, z: t.z, sx: .18, sy: .02, sz: .12, ry: t.r * 6, c: pickC(t.r, ['#e86a2a', '#f0a030', '#c8402a', '#e8c040']) })), false);
    const pk = scatter(16, 27, 2.6, 2.2); inst(SPH, mat('#e8781a', { flatShading: false }), pk.map(t => ({ x: t.x, y: t.y + .2, z: t.z, s: .3, sy: .22 })));
    const ms = scatter(30, 28, 2.2, 1.8); inst(CYL, mat('#f0e8d8'), ms.map(t => ({ x: t.x, y: t.y + .1, z: t.z, sx: .05, sy: .2, sz: .05 })), false); inst(SPH, mat('#d83a2a', { flatShading: false }), ms.map(t => ({ x: t.x, y: t.y + .22, z: t.z, s: .13, sy: .07 })), false);
  } else if (id === 'desert') {
    sGrass(500, 22, ['#c8a050', '#b89040', '#d8b060']);
    const ca = scatter(50, 33, 3.4, 2.8), cm = mat('#5f9a45'), tr = [], ar = [];
    for (const t of ca) { const s = .45 + t.r * .4; tr.push({ x: t.x, y: t.y + 1.3 * s, z: t.z, sx: .28 * s, sy: 2.6 * s, sz: .28 * s }); for (const sd of [-1, 1]) if (hash(t.x, sd) > .3) { const a = t.r * 6; ar.push({ x: t.x + Math.cos(a) * sd * .5 * s, y: t.y + (1.2 + hash(sd, t.z)) * s, z: t.z + Math.sin(a) * sd * .5 * s, sx: .2 * s, sy: .9 * s, sz: .2 * s, ry: a }); } }
    const cg = new THREE.CapsuleGeometry(1, 1, 4, 8); cg.scale(1, .5, 1); inst(cg, cm, tr); inst(cg, cm, ar);
    const me = scatter(14, 34, 5, 3.5, -3); inst(new THREE.CylinderGeometry(1, 1.25, 1, 7), mat('#c07a4a'), me.map(t => ({ x: t.x, y: t.y + 1, z: t.z, s: 1.2 + t.r * 1.4, sy: 1.6 + t.r * 2.4, ry: t.r * 6 })));
    sBushes(40, 35, ['#9a8a48'], .7); sPalms(10, 36);
  } else if (id === 'swamp') {
    sGrass(900, 22, ['#5a7a32', '#4a6a2a', '#6a8a3a']); sDeadTrees(45, 51, '#3a3228'); sBlobTrees(25, 23, ['#3a5a2a', '#4a6a30'], '#4a3a28');
    const rd = scatter(260, 52, 2, 1.6, -.6); inst(CONE, mat('#6a7a3a'), rd.map(t => ({ x: t.x, y: t.y, z: t.z, sx: .04, sy: .9 + t.r * .6, sz: .04, rz: (t.r - .5) * .3 })), false);
    const gm = scatter(40, 53, 2.2, 1.8); inst(SPH, glowM('#5affc8', 1.6), gm.map(t => ({ x: t.x, y: t.y + .15, z: t.z, s: .1 + t.r * .08, sy: .06 })), false);
    addFire(scatter(7, 54, 3, 2.5), 'gas');
  } else if (id === 'mountain') {
    sGrass(700, 22, ['#6a9a3a', '#7aaa42', '#5a8a32']); sPines(120, 43, '#2a5a3a', false);
    const bd = scatter(30, 61, 3, 2.5); inst(DOD, mat('#8a8a86', { roughness: .9 }), bd.map(t => ({ x: t.x, y: t.y + .4, z: t.z, s: 1 + t.r * 1.4, sy: .8 + t.r, ry: t.r * 6 })));
    sDots(150, 25, ['#ffffff', '#b8a0ff', '#ffd84a']);
  } else if (id === 'battle') {
    sGrass(600, 22, ['#8a8a4a', '#7a7a40', '#9a9050']);
    const crM = new THREE.MeshBasicMaterial({ map: SCORCH, transparent: true, depthWrite: false, opacity: .75, polygonOffset: true, polygonOffsetFactor: -3 });
    for (const t of scatter(18, 71, 2.6, 2.4)) { const m = new THREE.Mesh(BLOBP, crM); m.position.set(t.x, t.y + .03, t.z); m.scale.setScalar(2 + t.r * 2.5); W.add(m); }
    const stk = [], bar = []; for (const t of scatter(14, 72, 3, 2.6)) { const a = t.r * 6; for (let k = -2; k <= 2; k++) stk.push({ x: t.x + Math.cos(a) * k * .4, y: t.y + .5, z: t.z + Math.sin(a) * k * .4, sx: .07, sy: 1.3, sz: .07, rz: .5, ry: a + (k % 2) * .4 }); bar.push({ x: t.x, y: t.y + .45, z: t.z, sx: .05, sy: 2, sz: .05, rz: Math.PI / 2, ry: -a }); }
    inst(CONE, mat('#7a5a3a'), stk); inst(CYL, mat('#6a4a2e'), bar);
    const tn = scatter(6, 73, 4, 3.5); inst(CONE4, mat('#d8c8a0'), tn.map(t => ({ x: t.x, y: t.y + .9, z: t.z, s: 1.3, sy: 1.8, ry: t.r * 6 })));
    inst(CYL, mat('#5a4030'), tn.map(t => ({ x: t.x + 1.4, y: t.y + 1.4, z: t.z, sx: .04, sy: 2.8, sz: .04 }))); inst(BOX, mat('#a82a2a', { side: THREE.DoubleSide }), tn.map(t => ({ x: t.x + 1.75, y: t.y + 2.45, z: t.z, sx: .7, sy: .5, sz: .03 })));
    const sw = scatter(40, 74, 2.2, 1.8), swM = mat('#b8bcc4', { metalness: .7, roughness: .35, envMap: ENV });
    inst(BOX, swM, sw.map(t => ({ x: t.x, y: t.y + .35, z: t.z, sx: .06, sy: .9, sz: .02, rz: (t.r - .5) * .5, ry: t.r * 6 })), false); inst(BOX, mat('#5a3a22'), sw.map(t => ({ x: t.x + Math.sin(-(t.r - .5) * .5) * .45, y: t.y + .78, z: t.z, sx: .3, sy: .05, sz: .05, rz: (t.r - .5) * .5, ry: t.r * 6 })), false);
    const sd = scatter(20, 76, 2.2, 1.8); inst(CYL, mat('#ffffff'), sd.map(t => ({ x: t.x, y: t.y + .05, z: t.z, sx: .35, sy: .05, sz: .35, rx: (t.r - .5) * .3, c: t.r > .5 ? '#8a2a2a' : '#2a4a8a' })), false);
    const cf = scatter(5, 75, 3, 2.5); inst(CYL, mat('#4a3020'), cf.flatMap(t => [0, 1, 2].map(k => ({ x: t.x, y: t.y + .1, z: t.z, sx: .07, sy: .8, sz: .07, rz: Math.PI / 2, ry: k * 1.05 })))); inst(DOD, mat('#6a6460'), cf.flatMap(t => [0, 1, 2, 3, 4, 5].map(k => ({ x: t.x + Math.cos(k) * .45, y: t.y + .05, z: t.z + Math.sin(k) * .45, s: .13 }))));
    addFire(cf, 'fire'); addFire(scatter(3, 77, 3, 2.5), 'smoke');
  } else if (id === 'snow') {
    sPines(110, 43, '#2a5a46', true); sBushes(40, 44, ['#f4f8ff'], .6); sCrystals(18, 45, '#bfefff', '#3ab8ff', .5);
  } else if (id === 'volcano') {
    sGrass(200, 22, ['#4a3a30', '#5a4434']); sDeadTrees(40, 81, '#1e1a18');
    const ob = scatter(40, 82, 2.6, 2.2); inst(OCT, mat('#1a1620', { roughness: .25, metalness: .3, envMap: ENV }), ob.map(t => ({ x: t.x, y: t.y + .4, z: t.z, sx: .3 + t.r * .3, sy: .8 + t.r * 1.4, sz: .3 + t.r * .3, rz: (t.r - .5) * .5, ry: t.r * 6 })));
    const em = scatter(120, 83, 2, 1.6); inst(DOD, glowM('#ff5a10', 1.8), em.map(t => ({ x: t.x, y: t.y + .05, z: t.z, s: .08 + t.r * .1 })), false);
    const lp = scatter(8, 84, 3.2, 3); inst(CYL, glowM('#ff6a1a', 1.4), lp.map(t => ({ x: t.x, y: t.y + .02, z: t.z, sx: .9 + t.r * .8, sy: .05, sz: .7 + t.r * .6 })), false); addFire(lp, 'vent');
  } else if (id === 'rift') {
    sCrystals(60, 91, '#d8b0ff', '#a040ff', .9); sDeadTrees(30, 92, '#241a30'); sDots(150, 25, null, .06, .1, glowM('#b070ff', 1.5));
    for (const t of scatter(12, 93, 3, 2.5)) { const g = new THREE.Group(); part(g, DOD, mat('#4a4060'), 0, 0, 0, .6 + t.r * .6, .5 + t.r * .4, .6 + t.r * .5, t.r * 3, t.r * 2); part(g, OCT, glowM('#c070ff', 2), 0, -.8, 0, .12, .3, .12); g.position.set(t.x, t.y + 2.5 + t.r * 2, t.z); W.add(g); FLOATS.push({ o: g, y0: g.position.y, ph: t.r * 6, amp: .35, spin: .3 }); }
    const rp = scatter(8, 94, 3.5, 3); inst(BOX, mat('#3a3050'), rp.map(t => ({ x: t.x, y: t.y + 1.2, z: t.z, sx: .5, sy: 2.4, sz: .5, ry: t.r * 6 })));
    inst(BOX, glowM('#c070ff', 2.2), rp.flatMap(t => [.7, 1.6].map(h => ({ x: t.x, y: t.y + h, z: t.z, sx: .52, sy: .1, sz: .52, ry: t.r * 6 }))), false); addFire(rp.map(t => ({ x: t.x, y: t.y + 2.4, z: t.z })), 'rift');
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
  g.updateMatrixWorld(true); castlePts.length = 0; g.traverse(m => { if (!m.isMesh) return; const b = (m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox)); for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) castlePts.push(new V3(x, y, z).applyMatrix4(m.matrixWorld)); });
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
// 탑 모형. 종류마다 실루엣을 다르게 했다: 궁수탑은 나무 망루, 대포탑은 낮고 넓은 돌 요새, 마법탑은 가는 첨탑과 떠 있는 수정, 서리탑은 얼음 수정 제단.
const HEX = new THREE.CylinderGeometry(1, 1, 1, 6), TAPER = new THREE.CylinderGeometry(.7, 1, 1, 10), TAPER8 = new THREE.CylinderGeometry(.82, 1, 1, 8), TOR = new THREE.TorusGeometry(1, .06, 6, 32), WHEEL = new THREE.CylinderGeometry(1, 1, 1, 12);
for (const geo of [HEX, TAPER, TAPER8, TOR, WHEEL]) geo.shared = true;
function makeTower(type, lv) {
  const g = new THREE.Group(), gold = mat('#f2c75c', { metalness: .85, roughness: .3, envMap: ENV, flatShading: false }), wood = mat('#ffffff', { map: TX.wood }), dark = mat('#8a6440', { map: TX.wood });
  const sh = o => { o.castShadow = true; o.receiveShadow = true; return o; }, P = (...a) => sh(part(g, ...a));
  let head = null, crystal = null, orbit = null, barrel = null, top = 0, orb = null, orbS = 1;
  if (type === 'archer') {
    const st = mat('#e2d4ba', { map: TX.stone, flatShading: false, roughness: .9 }), H = [1.9, 2.35, 2.85][lv]; top = .26 + H;
    P(CYL, mat('#9a948a', { map: TX.stone, flatShading: false }), 0, .13, 0, 1.05, .26, 1.05);
    if (lv === 0) {
      // 통나무 다리 네 개와 가로대
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) P(CYL, dark, sx * .6, .26 + H / 2, sz * .6, .1, H + .05, .1, sz * .08, 0, -sx * .08);
      for (const y of [.85, 1.55]) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; P(BOX, dark, Math.sin(a) * .63, y, Math.cos(a) * .63, 1.25, .07, .07, 0, a, 0); }
    } else {
      // 돌 아랫단 위에 나무 윗단
      const sH = lv === 1 ? 1.25 : H - .55; P(TAPER8, st, 0, .26 + sH / 2, 0, .8, sH, .8);
      P(CYL, dark, 0, .26 + sH, 0, .78, .1, .78);
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) P(CYL, dark, sx * .5, .26 + sH + (H - sH) / 2, sz * .5, .09, H - sH, .09);
      if (lv === 2) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; P(BOX, mat('#2f7a3a', { side: THREE.DoubleSide }), Math.sin(a) * .7, .26 + sH * .6, Math.cos(a) * .7, .32, .75, .03, 0, a, 0); part(g, BOX, gold, Math.sin(a) * .71, .26 + sH * .6 + .3, Math.cos(a) * .71, .36, .06, .04, 0, a, 0); }
    }
    // 난간 두른 발판
    P(BOX, wood, 0, top, 0, 1.6, .16, 1.6);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; P(BOX, dark, Math.sin(a) * .76, top + .3, Math.cos(a) * .76, 1.56, .07, .07, 0, a, 0); }
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) P(CYL, dark, sx * .74, top + .62, sz * .74, .06, 1.1, .06);
    const rc = ['#b8843a', '#3f8a4a', '#2f62c0'][lv], rh = .95 + lv * .25; P(CONE4, mat(rc, { map: TX.roof }), 0, top + 1.17 + rh / 2, 0, 1.3, rh, 1.3, 0, Math.PI / 4, 0);
    if (lv >= 1) { part(g, CYL, mat('#5a4a3a'), 0, top + 1.25 + rh, 0, .03, .6, .03); part(g, BOX, mat(lv === 2 ? '#e2493a' : '#f2c75c', { side: THREE.DoubleSide }), .25, top + 1.42 + rh, 0, .45, .26, .02); }
    if (lv === 2) part(g, SPH, gold, 0, top + 1.17 + rh, 0, .1, .1, .1);
    head = new THREE.Group(); head.position.set(0, top + .08, 0); g.add(head);
    part(head, CYL, mat('#3f7a3a'), 0, .28, 0, .17, .5, .17); part(head, SPH, mat('#f0c8a0'), 0, .64, 0, .14, .14, .14); part(head, CONE, mat('#2f6a2e'), 0, .78, -.02, .17, .26, .17);
    part(head, new THREE.TorusGeometry(.3, .025, 5, 12, Math.PI), mat('#6a4020'), 0, .42, .22, 1, 1, 1, 0, Math.PI / 2, Math.PI / 2);
  } else if (type === 'cannon') {
    const st = mat('#8e8780', { map: TX.stone, flatShading: false, roughness: .95 }), iron = mat('#2c2e33', { metalness: .75, roughness: .35, envMap: ENV, flatShading: false }), brass = lv === 2 ? gold : mat('#b07a3a', { metalness: .7, roughness: .4, envMap: ENV, flatShading: false });
    const H = [.8, 1, 1.2][lv]; top = .05 + H;
    // 아래가 넓은 둥근 요새와 쇠 띠
    P(TAPER, st, 0, .05 + H / 2, 0, 1.4, H, 1.4);
    part(g, TOR, iron, 0, .05 + H * .3, 0, 1.29, 1.29, 1.6, Math.PI / 2);
    if (lv >= 1) part(g, TOR, iron, 0, .05 + H * .75, 0, 1.11, 1.11, 1.6, Math.PI / 2);
    P(CYL, st, 0, top + .07, 0, 1.06, .14, 1.06);
    if (lv === 0) for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; P(SPH, mat('#8a7652'), Math.cos(a) * .9, top + .2, Math.sin(a) * .9, .24, .14, .17, 0, -a, 0); }
    else for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; P(BOX, st, Math.cos(a) * .92, top + .3, Math.sin(a) * .92, .34, .34 + lv * .06, .3, 0, -a, 0); }
    // 받침대 옆 포탄 더미
    const bx = .95, bz = 1.05; for (const [x, y, z] of [[0, .16, 0], [.3, .16, 0], [.15, .16, .26], [.15, .4, .09]]) part(g, SPH, iron, bx + x, y, bz + z, .15, .15, .15);
    if (lv === 2) { part(g, CYL, gold, 0, top + .15, 0, 1.08, .05, 1.08); part(g, SPH, glowM('#ffb04a', 2.5), -.95, top + .45, -.3, .09, .12, .09); }
    // 돌아가는 포대: 나무 받침, 바퀴, 포신
    head = new THREE.Group(); head.position.set(0, top + .14, 0); g.add(head);
    sh(part(head, BOX, dark, 0, .2, 0, .78, .3, 1)); for (const s of [-1, 1]) for (const z of [-.28, .32]) sh(part(head, WHEEL, dark, s * .45, .22, z, .24, .08, .24, 0, 0, Math.PI / 2));
    barrel = new THREE.Group(); barrel.position.set(0, .52, 0); barrel.rotation.x = -.28; head.add(barrel);
    const r0 = .2 + lv * .03, len = 1.3 + lv * .15;
    for (const x of lv === 2 ? [-.22, .22] : [0]) { sh(part(barrel, CYL, iron, x, 0, .3, r0, len, r0, Math.PI / 2)); part(barrel, CYL, brass, x, 0, .3 + len / 2, r0 + .05, .12, r0 + .05, Math.PI / 2); part(barrel, CYL, brass, x, 0, -.1, r0 + .03, .08, r0 + .03, Math.PI / 2); part(barrel, SPH, iron, x, 0, -.35, r0 + .04, r0 + .04, r0 + .04); }
  } else if (type === 'mage') {
    const st = mat('#c9bfdc', { map: TX.stone, flatShading: false, roughness: .85 }), vio = mat(['#7a4ac8', '#5a34b0', '#3a2490'][lv]), H = [2.3, 2.75, 3.2][lv]; top = .3 + H;
    P(HEX, mat('#9a90a8', { map: TX.stone, flatShading: false }), 0, .15, 0, 1, .3, 1);
    P(TAPER, st, 0, .3 + H / 2, 0, .6, H, .6);
    for (const f of [.28, .72]) P(CYL, vio, 0, .3 + H * f, 0, .6 * (1 - .3 * f) + .05, .12, .6 * (1 - .3 * f) + .05);
    const win = glowM('#e0b8ff', 2.2); for (const a of [0, Math.PI]) part(g, BOX, win, Math.sin(a) * .5, .3 + H * .5, Math.cos(a) * .5, .14, .3, .05, 0, a, 0);
    P(CYL, st, 0, top + .06, 0, .62, .12, .62);
    // 바깥으로 휜 뿔 기둥
    const n = lv === 2 ? 5 : 4, pm = lv === 2 ? gold : vio; for (let k = 0; k < n; k++) { const a = k / n * 6.283; P(CONE, pm, Math.cos(a) * .48, top + .5, Math.sin(a) * .48, .09, .85, .09, Math.sin(a) * .38, 0, -Math.cos(a) * .38); }
    crystal = part(g, OCT, new THREE.MeshStandardMaterial({ color: '#e2c4ff', emissive: '#a050ff', emissiveIntensity: 1.1 + lv * .35, roughness: .15, envMap: ENV, flatShading: true }), 0, top + .85, 0, .28 + lv * .05, .44 + lv * .07, .28 + lv * .05);
    // 수정 둘레의 룬 고리(단계가 오를수록 고리와 빛 알갱이가 늘어난다)
    orbit = new THREE.Group(); orbit.position.set(0, top + .85, 0); g.add(orbit); const rg = glowM('#c890ff', 2);
    part(orbit, TOR, rg, 0, 0, 0, .62, .62, .5, Math.PI / 2 + .3, 0, 0); if (lv === 2) part(orbit, TOR, glowM('#f2c75c', 2), 0, 0, 0, .78, .78, .4, Math.PI / 2 - .35, 0, .4);
    for (let k = 0; k < lv * 2 + 1; k++) { const a = k / (lv * 2 + 1) * 6.283; part(orbit, SPH, glowM('#e8c8ff', 3), Math.cos(a) * .7, Math.sin(a * 2) * .12, Math.sin(a) * .7, .06, .06, .06); }
    head = crystal;
  } else if (type === 'storm') {
    // 번개탑: 푸른 돌 받침 위 쇠 기둥에 구리 코일을 감고, 꼭대기 갈퀴 사이에 번개 구슬을 띄운다.
    const st = mat('#7c8496', { map: TX.stone, flatShading: false, roughness: .9 }), iron = mat('#34373f', { metalness: .7, roughness: .4, envMap: ENV, flatShading: false });
    const cu = lv === 2 ? gold : mat('#c87a3a', { metalness: .85, roughness: .3, envMap: ENV, flatShading: false }), H = [1.75, 2.15, 2.55][lv]; top = .35 + H;
    P(HEX, mat('#5e6676', { map: TX.stone, flatShading: false }), 0, .175, 0, 1.1, .35, 1.1);
    P(TAPER8, st, 0, .65, 0, .8, .6, .8);
    P(CYL, iron, 0, .35 + H / 2, 0, .26, H, .26);
    const nr = 4 + lv * 2; for (let k = 0; k < nr; k++) part(g, TOR, cu, 0, 1.05 + k * (H - .85) / nr, 0, .38 - k * .012, .38 - k * .012, 1.8, Math.PI / 2);
    // 받침 둘레 피뢰 기둥(끝이 빛난다)
    const ph = 1.1 + lv * .2; for (let k = 0; k < 3; k++) { const a = k / 3 * 6.283 + .5; P(CYL, iron, Math.cos(a) * .82, .35 + ph / 2, Math.sin(a) * .82, .06, ph, .06); part(g, SPH, glowM('#ffe36a', 2.4), Math.cos(a) * .82, .35 + ph + .05, Math.sin(a) * .82, .08, .08, .08); }
    if (lv >= 1) part(g, TOR, glowM('#ffd24a', 1), 0, .37, 0, 1.12, 1.12, .6, Math.PI / 2);
    P(CYL, cu, 0, top + .04, 0, .46, .1, .46);
    // 구슬을 감싸는 갈퀴
    const nc = lv === 2 ? 5 : 4; for (let k = 0; k < nc; k++) { const a = k / nc * 6.283; P(CONE, cu, Math.cos(a) * .3, top + .42, Math.sin(a) * .3, .07, .7, .07, Math.sin(a) * .42, 0, -Math.cos(a) * .42); }
    orbS = .24 + lv * .04; orb = part(g, ICO, new THREE.MeshStandardMaterial({ color: '#fff2a8', emissive: '#ffb81a', emissiveIntensity: 1 + lv * .25, roughness: .2, transparent: true, opacity: .92, flatShading: true }), 0, top + .62, 0, orbS, orbS, orbS);
    part(g, SPH, glowM('#fff8d0', 1.6), 0, top + .62, 0, orbS * .45, orbS * .45, orbS * .45);
    orbit = new THREE.Group(); orbit.position.set(0, top + .62, 0); g.add(orbit);
    part(orbit, TOR, glowM('#ffd24a', 2), 0, 0, 0, .5 + lv * .04, .5 + lv * .04, .35, Math.PI / 2 + .45, 0, 0); if (lv === 2) part(orbit, TOR, glowM('#9fd8ff', 2), 0, 0, 0, .62, .62, .3, Math.PI / 2 - .5, 0, .6);
    for (let k = 0; k < lv * 2 + 2; k++) { const a = k / (lv * 2 + 2) * 6.283; part(orbit, SPH, glowM('#fff3b0', 3), Math.cos(a) * .55, Math.sin(a * 2) * .1, Math.sin(a) * .55, .05, .05, .05); }
  } else if (type === 'ballista') {
    // 석궁탑: 네모난 돌 망대 위에서 돌아가는 거대한 쇠뇌. 단계가 오르면 깃발, 쇠 팔, 금 장식이 붙는다.
    const st = mat('#c4b69c', { map: TX.stone, flatShading: false, roughness: .92 }), iron = mat('#3a3c42', { metalness: .75, roughness: .35, envMap: ENV, flatShading: false });
    const H = [1.1, 1.4, 1.7][lv]; top = .1 + H;
    P(BOX, mat('#9a8e78', { map: TX.stone, flatShading: false }), 0, .1 + H * .14, 0, 1.9, H * .28, 1.9);
    P(BOX, st, 0, .1 + H / 2, 0, 1.62, H, 1.62);
    part(g, BOX, iron, 0, .1 + H * .62, 0, 1.66, .08, 1.66);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { P(BOX, st, sx * .66, top + .2, sz * .66, .34, .4, .34); if (lv === 2) part(g, CONE4, gold, sx * .66, top + .5, sz * .66, .26, .22, .26, 0, Math.PI / 4, 0); }
    if (lv >= 1) for (const a of lv === 2 ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : [0, Math.PI]) { part(g, BOX, mat('#b8322a', { side: THREE.DoubleSide }), Math.sin(a) * .82, .1 + H * .45, Math.cos(a) * .82, .5, H * .5, .03, 0, a, 0); part(g, BOX, gold, Math.sin(a) * .83, .1 + H * .7, Math.cos(a) * .83, .54, .06, .04, 0, a, 0); }
    P(CYL, dark, 0, top + .05, 0, .55, .1, .55);
    head = new THREE.Group(); head.position.set(0, top + .1, 0); g.add(head);
    sh(part(head, CYL, iron, 0, .2, 0, .14, .4, .14)); sh(part(head, BOX, dark, 0, .4, -.05, .34, .1, .4));
    barrel = new THREE.Group(); barrel.position.set(0, .6, 0); barrel.rotation.x = -.1; head.add(barrel);
    const armM = lv === 0 ? wood : iron, len = 1.9 + lv * .15;
    sh(part(barrel, BOX, dark, 0, 0, 0, .3, .2, len));
    for (const s of [-1, 1]) {
      // 활 팔: 앞쪽에서 양옆 뒤로 휘어진다
      sh(part(barrel, BOX, armM, s * .58, 0, len / 2 - .28, 1.2, .16, .16, 0, s * .38, 0));
      const tx = s * (.58 + .58 * Math.cos(.38)), tz = len / 2 - .28 - .58 * Math.sin(.38), nz = -.35, dx = tx, dz = tz - nz;
      part(barrel, BOX, mat('#efe6d0'), tx / 2, .02, (tz + nz) / 2, .02, .02, Math.hypot(dx, dz), 0, Math.atan2(dx, dz), 0);
      part(barrel, SPH, lv === 2 ? gold : iron, tx, 0, tz, .1, .1, .1);
    }
    // 걸어 둔 큰 화살
    part(barrel, CYL, mat('#6a4a2a'), 0, .16, .2, .06, len * .9, .06, Math.PI / 2); part(barrel, CONE, mat('#d8dce4', { metalness: .8, roughness: .3, envMap: ENV }), 0, .16, .2 + len * .45 + .15, .13, .36, .13, Math.PI / 2);
    for (const r of [0, 2.1, 4.2]) part(barrel, BOX, mat('#e2493a'), Math.sin(r) * .09, .16 + Math.cos(r) * .09, .2 - len * .4, .02, .16, .3, 0, 0, r);
    for (const s of [-1, 1]) sh(part(barrel, WHEEL, iron, s * .17, -.02, -len / 2 + .2, .14, .06, .14, 0, 0, Math.PI / 2));
    if (lv >= 1) part(barrel, BOX, gold, 0, .09, -len / 2 + .05, .26, .04, .1);
  } else {
    const ice = new THREE.MeshStandardMaterial({ color: '#c8f2ff', emissive: '#2a90e0', emissiveIntensity: .32 + lv * .14, roughness: .12, metalness: .1, envMap: ENV, flatShading: true });
    const pale = mat('#9fb6cc', { map: TX.stone, flatShading: false }), snow = mat('#e6eef6', { roughness: .95, flatShading: false });
    // 계단식 육각 제단과 눈 더미
    P(HEX, pale, 0, .18, 0, 1.12, .36, 1.12); P(HEX, pale, 0, .45, 0, .85, .2, .85, 0, Math.PI / 6, 0);
    for (let k = 0; k < 3; k++) { const a = k / 3 * 6.283 + .5; part(g, SPH, snow, Math.cos(a) * .85, .37, Math.sin(a) * .85, .32, .09, .26, 0, -a, 0); }
    if (lv >= 1) part(g, TOR, glowM('#7fd0ff', .9), 0, .38, 0, 1.18, 1.18, .6, Math.PI / 2);
    const mh = .95 + lv * .35; top = .55 + mh;
    crystal = new THREE.Group(); crystal.position.set(0, .55, 0); g.add(crystal);
    part(crystal, OCT, ice, 0, mh, 0, .36, mh, .36);
    const n = 4 + lv * 2; for (let k = 0; k < n; k++) { const a = k / n * 6.283, r = .38 + (k % 2) * .1, h = (.4 + ((k * 37) % 10) / 25) * (1 + lv * .2); part(crystal, OCT, ice, Math.cos(a) * r, h, Math.sin(a) * r, .13, h, .13, Math.sin(a) * .45, 0, -Math.cos(a) * .45); }
    // 둘레를 도는 얼음 조각
    orbit = new THREE.Group(); orbit.position.set(0, .55 + mh * 1.1, 0); g.add(orbit);
    for (let k = 0; k < 2 + lv * 2; k++) { const a = k / (2 + lv * 2) * 6.283; part(orbit, OCT, ice, Math.cos(a) * .95, Math.sin(a * 3) * .15, Math.sin(a) * .95, .08, .2, .08); }
    head = crystal;
  }
  return { g, head, crystal, orbit, barrel, top, orb, orbS };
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
    case 'skeleton': { const bn = mat('#e6dfcc'), am = mat('#5c6270', { metalness: .6, roughness: .4, envMap: ENV }), st = mat('#c8ccd4', { metalness: .8, roughness: .3, envMap: ENV });
      part(b, BOX, am, 0, 1.08, 0, .5, .5, .32); part(b, CYL, bn, 0, .76, 0, .06, .3, .06); part(b, BOX, bn, 0, .6, 0, .34, .1, .2);
      part(b, SPH, bn, 0, 1.55, .02, .24, .26, .24); part(b, BOX, bn, 0, 1.4, .09, .16, .09, .14); part(b, SPH, am, 0, 1.64, 0, .27, .2, .27);
      for (const s of [-1, 1]) { part(b, SPH, eye('#ff3a2a'), s * .08, 1.56, .2, .045, .045, .03); legs.push(limb(b, s * .13, .56, 0, .09, .52, .09, bn)); part(b, SPH, am, s * .32, 1.28, 0, .14, .12, .14); }
      const a = limb(b, .34, 1.25, 0, .08, .5, .08, bn); part(a, BOX, st, 0, -.5, .4, .06, .05, .9); part(a, BOX, mat('#5a3a22'), 0, -.5, 0, .22, .05, .05);
      const sa = limb(b, -.34, 1.25, 0, .08, .48, .08, bn); part(sa, CYL, mat('#6a3a2a'), 0, -.36, .14, .3, .05, .3, Math.PI / 2); part(sa, SPH, am, 0, -.36, .18, .08, .08, .04); arms.push(a, sa); break; }
    case 'wraith': { const cl = mat('#2e2a44'), dk = mat('#14121e'), gl = glowM('#5af0ff', 2.6);
      part(b, CONE, cl, 0, 0, 0, .42, 1.3, .42, Math.PI); part(b, SPH, cl, 0, .62, 0, .3, .3, .3); part(b, SPH, dk, 0, .6, .12, .21, .21, .16);
      for (const s of [-1, 1]) { part(b, SPH, gl, s * .07, .64, .26, .045, .03, .02); arms.push(limb(b, s * .34, .45, .05, .08, .55, .08, cl)); }
      part(b, CONE, cl, 0, -.85, -.15, .15, .6, .15, Math.PI + .3); break; }
    case 'golem': case 'lord': { const L = type === 'lord', rk = mat(L ? '#2c2438' : '#857d76', { roughness: L ? .5 : .95, metalness: L ? .3 : 0 }), co = glowM(L ? '#b44aff' : '#ff7a1a', 2.6);
      part(b, DOD, rk, 0, 2.3, 0, 1.25, 1.1, 1); part(b, ICO, co, 0, 2.35, .72, .32, .32, .32); part(b, DOD, rk, 0, 3.55, .15, .55, .5, .5);
      for (const s of [-1, 1]) { part(b, SPH, eye(L ? '#e8b0ff' : '#ffb04a'), s * .2, 3.6, .58, .08, .06, .04); const a = limb(b, s * 1.35, 3, 0, .5, 1.5, .5, rk); part(a, DOD, rk, 0, -1.65, .1, .6, .6, .6); arms.push(a); legs.push(limb(b, s * .5, 1.35, 0, .55, 1.3, .6, rk)); }
      if (L) { for (let k = 0; k < 5; k++) part(b, CONE, glowM('#c870ff', 2), (k - 2) * .2, 4.15 - Math.abs(k - 2) * .08, .1, .07, .45, .07); for (const s of [-1, 1]) { part(b, CONE, rk, s * .45, 3.9, 0, .12, .7, .12, 0, 0, -s * .6); part(b, OCT, co, s * 1.15, 3.55, 0, .25, .5, .25); } }
      break; }
  }
  b.traverse(o => { if (o.isMesh) o.castShadow = false; });
  const big = T.boss ? 1 : type === 'troll' ? .5 : 0;
  const bl = new THREE.Mesh(BLOBP, BLOBM); bl.scale.setScalar(big === 1 ? 3.2 : big ? 2.2 : 1.4); bl.position.y = .03; g.add(bl);
  const ice = new THREE.Mesh(ICEG, ICEM); ice.position.y = .05; ice.visible = false; ice.scale.setScalar(big === 1 ? 2.6 : big ? 1.8 : 1); g.add(ice);
  g.scale.setScalar(T.sz); return { g, b, legs, arms, wings, ice, blob: bl };
}

/* ---------- 게임 상태 ---------- */
let state = 'load', G = null, sel = null, armed = null, spellMode = null, hover = null;
const FX = [];
function newGame(mi) {
  for (const e of (G ? G.enemies : [])) W.remove(e.m.g);
  buildWorld(mi); spark.clear(); smoke.clear(); FX.forEach(f => f.kill && f.kill()); FX.length = 0;
  G = { mi, gold: MAP.gold, lives: 20, wave: 0, waves: stageWaves(mi), q: [], waveT: 0, nextIn: 0, phase: 'ready', speed: 1, paused: false, enemies: [], towers: [], projs: [], floats: [], kills: 0, cd: { meteor: 0, bolt: 0 }, hurt: 0, shake: 0, built: 0, over: false, bossOn: false };
  sel = null; armed = null; spellMode = null; renderRadial();
}
const CDMAX = { meteor: 50, bolt: 30 };
function waveText(wi) { const cnt = {}; for (const [t, n] of G.waves[wi]) cnt[t] = (cnt[t] || 0) + n; return Object.entries(cnt).map(([t, n]) => ENEMIES[t].n + ' ' + n).join(', '); }
function startWave() {
  if (!G || G.wave >= G.waves.length || G.phase === 'wave' || G.over) return;
  if (G.phase === 'wait' && G.nextIn > 1) { const b = Math.ceil(G.nextIn); G.gold += b; floatText(castlePos.x, 4, castlePos.z, '+' + b + ' 조기 호출', '#f2c75c'); }
  if (G.wave > 0) { const wb = 20 + G.wave * 4; G.gold += wb; floatText(castlePos.x, 5, castlePos.z, '+' + wb + ' 웨이브 보상', '#f2c75c'); }
  const tpl = G.waves[G.wave]; G.wave++; G.q = []; for (const [t, n, gap, dl] of tpl) for (let i = 0; i < n; i++) G.q.push({ t: dl + i * gap, type: t }); G.q.sort((a, b) => a.t - b.t);
  G.waveT = 0; G.phase = 'wave'; const boss = tpl.filter(x => ENEMIES[x[0]].boss).map(x => ENEMIES[x[0]].n); banner('웨이브 ' + G.wave, boss.length ? '보스 출현: ' + [...new Set(boss)].join(', ') : waveText(G.wave - 1)); sfx('horn');
}
function spawn(type, o) {
  const T = ENEMIES[type], hp = T.hp * (T.boss ? 1 + (MAP.hm - 1) * .6 : (1 + (G.wave - 1) * .085) * MAP.hm), m = makeEnemy(type); W.add(m.g);
  const e = { type, T, hp, max: hp, d: 0, off: T.boss ? 0 : rnd(-.75, .75), slowT: 0, slowF: 0, m, alive: true, dead: 0, ph: rnd(0, 6), healT: 2 + rnd(0, 1), pos: new V3(), yaw: 0, hitT: 0, stompT: 2 };
  if (o) { e.hp = o.hp; e.max = o.max; e.d = o.d; e.off = o.off; e.slowT = o.slowT || 0; e.slowF = o.slowF || 0; }
  e.yaw = pathAt(e.d, e.off, e.pos); m.g.position.copy(e.pos); m.g.rotation.y = e.yaw; G.enemies.push(e);
  if (o) return;
  if (T.boss) { G.shake = .5; sfx('roar'); }
  _v.copy(e.pos).setY(1.2); burst(_v, 8, '#c070ff', 2, .35, .5, 0, 1);
}
function damage(e, amt, dt, pc = 0) {
  if (!e.alive) return; if (dt === 'phys') amt *= 1 - e.T.ar * (1 - pc); else amt *= 1 - (e.T.mr || 0);
  e.hp -= amt; e.hitT = .12; if (e.hp <= 0) kill(e);
}
function kill(e) {
  e.alive = false; e.dead = .4; G.gold += e.T.g; G.kills++; const p = _v.copy(e.pos).setY(e.pos.y + (e.T.fly ? 2.2 : 1) * e.T.sz);
  floatText(p.x, p.y + .8, p.z, '+' + e.T.g, '#ffd84a'); burst(p, 14, e.T.boss ? '#ff8a2a' : '#ffe08a', 3, .35, .6); puff(p, 6, e.T.boss ? '#8a8078' : '#d8d0c4', .9, .8);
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
  const yaw = pathAt(e.d, e.off, e.pos); if (T.fly) e.pos.y = (T.fh || 2.1) + Math.sin(e.ph * 2) * .2;
  e.yaw += angD(yaw, e.yaw) * Math.min(1, dt * 8); m.g.position.copy(e.pos); m.g.rotation.y = e.yaw;
  if (T.fly) { m.blob.position.y = (PATH_Y - e.pos.y + .05) / T.sz; m.blob.material.opacity = .5; }
  e.ph += dt * sp * (T.fly ? 3.5 : 3.2); const s = Math.sin(e.ph * 2);
  m.legs.forEach((l, i) => l.rotation.x = s * .7 * (i % 2 ? -1 : 1) * (e.type === 'wolf' && i > 1 ? -1 : 1));
  m.arms.forEach((a, i) => a.rotation.x = -s * .5 * (i % 2 ? -1 : 1));
  m.wings.forEach((w, i) => w.rotation.z = Math.sin(e.ph * 4) * .8 * (i ? -1 : 1));
  m.b.position.y = Math.abs(Math.sin(e.ph * 2)) * (T.boss ? .12 : .08);
  if (e.type === 'shaman' || e.type === 'wraith') m.b.rotation.z = s * .06;
  if (T.boss) { e.stompT -= dt; if (e.stompT <= 0) { e.stompT = 1.6; G.shake = Math.max(G.shake, .18); puff(e.pos, 6, '#b8a890', 1.4, .9, 2); } }
  if (e.hitT > 0) e.hitT -= dt; m.b.scale.setScalar(1 + Math.max(0, e.hitT) * 1.2);
  return true;
}
function predict(e, t, out) { const sp = e.T.sp * (1 - e.slowF); pathAt(e.d + sp * t, e.off, out); if (e.T.fly) out.y = e.T.fh || 2.1; return out; }

/* ---------- 탑 ---------- */
function build(pad, type) {
  const c = TOWERS[type].lv[0].c; if (G.gold < c) { sfx('no'); return; } G.gold -= c;
  const t = { type, lv: 0, pad, spent: c, cd: .3, rot: 0, recoil: 0 }; pad.tower = t; pad.flag.visible = false; setTowerModel(t); G.towers.push(t); G.built++; sfx('build'); armed = null; renderRadial();
}
function setTowerModel(t) {
  if (t.m) W.remove(t.m.g); t.m = makeTower(t.type, t.lv); t.m.g.position.set(t.pad.x, PAD_Y, t.pad.z); t.m.g.scale.setScalar(.3); t.pop = 0; W.add(t.m.g);
  if (t.m.head && (t.type === 'archer' || t.type === 'cannon' || t.type === 'ballista')) t.m.head.rotation.y = t.rot;
  _v.set(t.pad.x, .8, t.pad.z); puff(_v, 16, '#d8cbb0', 1.4, 1, 2.4); burst(_v.setY(2), 14, '#f2c75c', 3, .3, .6);
  R.shadowMap.needsUpdate = true;
}
function upgrade(t) { if (t.lv >= 2) return; const c = TOWERS[t.type].lv[t.lv + 1].c; if (G.gold < c) { sfx('no'); return; } G.gold -= c; t.spent += c; t.lv++; setTowerModel(t); sfx('build'); armed = null; renderRadial(); }
function sell(t) { const v = Math.floor(t.spent * .7); G.gold += v; floatText(t.pad.x, 3, t.pad.z, '+' + v, '#ffd84a'); W.remove(t.m.g); t.pad.tower = null; t.pad.flag.visible = true; G.towers.splice(G.towers.indexOf(t), 1); _v.set(t.pad.x, .8, t.pad.z); puff(_v, 14, '#d8cbb0', 1.2, .9, 2); sfx('sell'); sel = null; armed = null; renderRadial(); R.shadowMap.needsUpdate = true; }
function findTarget(t, s) {
  let best = null, bd = -1; const r2 = s.r * s.r, air = TOWERS[t.type].air;
  const strong = t.type === 'ballista'; // 석궁탑은 가장 앞선 적 대신 체력이 가장 많은 적을 노린다
  for (const e of G.enemies) { if (!e.alive || (!air && e.T.fly)) continue; const dx = e.pos.x - t.pad.x, dz = e.pos.z - t.pad.z; if (dx * dx + dz * dz > r2) continue; const v = strong ? e.hp : e.d; if (v > bd) { bd = v; best = e; } }
  return best;
}
function towerUpdate(t, dt) {
  const m = t.m; if (t.pop < 1) { t.pop = Math.min(1, t.pop + dt * 3.5); const k = t.pop, s = 1 + Math.sin(k * Math.PI) * .18 * (1 - k * .5); m.g.scale.setScalar(lerp(.3, 1, sst(0, .6, k)) * s); }
  if (m.crystal) { m.crystal.rotation.y += dt * (t.type === 'frost' ? .6 : 1.6); if (t.type === 'mage') m.crystal.position.y = m.top + .85 + Math.sin(performance.now() / 500) * .08; }
  if (m.orbit) m.orbit.rotation.y -= dt * 2.4;
  if (t.recoil > 0) { t.recoil -= dt * 3; }
  const s = TOWERS[t.type].lv[t.lv]; t.cd -= dt;
  const tg = findTarget(t, s);
  if (tg && (t.type === 'archer' || t.type === 'cannon' || t.type === 'ballista')) { const want = Math.atan2(tg.pos.x - t.pad.x, tg.pos.z - t.pad.z); t.rot += angD(want, t.rot) * Math.min(1, dt * 10); m.head.rotation.y = t.rot; }
  if (m.barrel) m.barrel.position.z = -Math.max(0, t.recoil) * (t.type === 'ballista' ? .45 : .28);
  if (m.orb) m.orb.scale.setScalar(m.orbS * (1 + Math.max(0, t.recoil) * .45 + Math.sin(performance.now() / 90 + t.pad.x) * .04));
  if (t.cd > 0 || !tg) return;
  t.cd = s.rate; const o = new V3(t.pad.x, PAD_Y + m.top + .8, t.pad.z);
  if (t.type === 'archer') { o.y = PAD_Y + m.top + .7; fire({ k: 'arrow', from: o, tgt: tg, dmg: s.dmg, dt: 'phys' }); sfx('arrow'); }
  else if (t.type === 'cannon') { o.set(t.pad.x + Math.sin(t.rot) * 1.1, PAD_Y + m.top + .9, t.pad.z + Math.cos(t.rot) * 1.1); const T = .9, to = predict(tg, T, new V3()); fire({ k: 'ball', from: o, to, T, dmg: s.dmg, sp: s.sp }); t.recoil = 1; puff(o, 8, '#cfc8c0', .9, .7, 1.5); burst(o, 8, '#ffb04a', 2, .3, .25, 0); sfx('cannon'); }
  else if (t.type === 'mage') { o.y = PAD_Y + m.top + .85; fire({ k: 'orb', from: o, tgt: tg, dmg: s.dmg, dt: 'magic' }); sfx('magic'); }
  else if (t.type === 'storm') {
    // 번개: 첫 적에서 3.4 안의 가장 가까운 다른 적으로 차례로 튄다. 튈 때마다 피해가 20%씩 줄어든다.
    const hit = [tg]; for (let i = 1; i < s.ch; i++) { const c = hit[i - 1]; let nb = null, nd = 3.4 * 3.4; for (const e of G.enemies) { if (!e.alive || hit.includes(e)) continue; const dx = e.pos.x - c.pos.x, dz = e.pos.z - c.pos.z, d = dx * dx + dz * dz; if (d < nd) { nd = d; nb = e; } } if (!nb) break; hit.push(nb); }
    o.y = PAD_Y + m.top + .55; let a = o;
    hit.forEach((e, i) => { const b = e.pos.clone(); b.y += (e.T.fly ? 0 : .9) * e.T.sz; zap(a, b, i ? .08 : .12); flash(b.x, b.y, b.z, 2.2, '#ffe36a'); damage(e, s.dmg * Math.pow(.8, i), 'magic'); burst(b, 8, '#fff3a0', 2.2, .25, .3, 0); a = b; });
    flash(o.x, o.y, o.z, 3, '#ffe36a'); t.recoil = 1; sfx('zap');
  }
  else if (t.type === 'ballista') { o.set(t.pad.x + Math.sin(t.rot) * .9, PAD_Y + m.top + .55, t.pad.z + Math.cos(t.rot) * .9); fire({ k: 'spear', from: o, tgt: tg, dmg: s.dmg, pc: TOWERS.ballista.pc }); t.recoil = 1; sfx('twang'); }
  else { let n = 0; for (const e of G.enemies) { if (!e.alive) continue; const dx = e.pos.x - t.pad.x, dz = e.pos.z - t.pad.z; if (dx * dx + dz * dz <= s.r * s.r) { e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, s.slow); e.slowT = 1.7; damage(e, s.dmg, 'magic'); n++; } } if (n) { ringFx(t.pad.x, .15, t.pad.z, s.r, '#8fe4ff', .55); _v.set(t.pad.x, PAD_Y + m.top + 1, t.pad.z); burst(_v, 16, '#bff0ff', 3, .3, .6, 2); sfx('frost'); } }
}

/* ---------- 투사체, 효과 ---------- */
const ARROWG = (() => { const g = new THREE.CylinderGeometry(.025, .025, .8, 5); g.rotateX(Math.PI / 2); g.shared = true; return g; })();
const SPEARG = (() => { const g = new THREE.CylinderGeometry(.045, .045, 1.5, 6); g.rotateX(Math.PI / 2); g.shared = true; return g; })();
const projM = { spear: mat('#4a3420'), tipM: mat('#c8ccd4', { metalness: .8, roughness: .3 }), arrow: mat('#6a4a2a'), ball: mat('#202226', { metalness: .6, roughness: .4 }), orb: glowM('#c070ff', 4) };
function fire(p) {
  p.pos = p.from.clone(); p.t = 0; p.last = new V3();
  if (p.k === 'arrow') { p.mesh = new THREE.Mesh(ARROWG, projM.arrow); p.to = new V3(); p.T = p.from.distanceTo(p.tgt.pos) / 22 + .08; }
  else if (p.k === 'spear') { p.mesh = new THREE.Group(); p.mesh.add(new THREE.Mesh(SPEARG, projM.spear)); part(p.mesh, CONE, projM.tipM, 0, 0, .85, .09, .3, .09, Math.PI / 2); for (const r of [0, 2.1, 4.2]) part(p.mesh, BOX, mat('#e2493a'), Math.sin(r) * .07, Math.cos(r) * .07, -.62, .02, .14, .22, 0, 0, r); p.to = new V3(); p.T = p.from.distanceTo(p.tgt.pos) / 38 + .05; }
  else if (p.k === 'ball') { p.mesh = part(new THREE.Group(), SPH, projM.ball, 0, 0, 0, .22, .22, .22).parent; }
  else { p.mesh = part(new THREE.Group(), SPH, projM.orb, 0, 0, 0, .2, .2, .2).parent; p.lastT = new V3(); }
  p.mesh.position.copy(p.pos); W.add(p.mesh); G.projs.push(p);
}
function projUpdate(p, dt) {
  p.t += dt;
  if (p.k === 'arrow' || p.k === 'spear') { const sp = p.k === 'spear'; if (p.tgt.alive) { p.to.copy(p.tgt.pos); p.to.y += (p.tgt.T.fly ? 0 : .8) * p.tgt.T.sz; } const u = Math.min(1, p.t / p.T); p.last.copy(p.pos); p.pos.lerpVectors(p.from, p.to, u); p.pos.y += Math.sin(u * Math.PI) * p.from.distanceTo(p.to) * (sp ? .03 : .12); p.mesh.position.copy(p.pos); _v.copy(p.pos).sub(p.last); if (_v.lengthSq() > 1e-6) p.mesh.lookAt(_v.add(p.pos));
    if (sp && Math.random() < .6) { _c.set('#e8e0d0'); smoke.emit(p.pos.x, p.pos.y, p.pos.z, 0, .1, 0, .25, _c, .25, .4); }
    if (u >= 1) { if (p.tgt.alive) { damage(p.tgt, p.dmg, 'phys', p.pc || 0); burst(p.pos, sp ? 14 : 4, sp ? '#ffd0a0' : '#fff0c0', sp ? 3 : 1.5, .2, .3, 2); if (sp) { flash(p.pos.x, p.pos.y, p.pos.z, 2.4, '#ffc080'); sfx('thud'); } } return false; } return true; }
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
// 번개탑의 번개 줄기: 노란빛, 짧게 번쩍인다.
const ZAPM = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.6, 1.6) });
function zap(a, b, w) {
  const pts = [a.clone()], n = Math.max(3, Math.round(a.distanceTo(b) / .9)); for (let i = 1; i < n; i++) pts.push(new V3().lerpVectors(a, b, i / n).add(new V3(rnd(-.35, .35), rnd(-.25, .25), rnd(-.35, .35)))); pts.push(b.clone());
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'chordal', 0), n * 3, w, 4, false), ZAPM.clone()); m.material.transparent = true; W.add(m);
  FX.push({ t: 0, up(dt) { this.t += dt; m.material.opacity = 1 - this.t / .3; return this.t < .3; }, kill() { W.remove(m); m.geometry.dispose(); m.material.dispose(); } });
}
const spellRing = new THREE.Mesh(RINGG, new THREE.MeshBasicMaterial({ color: '#ffb060', transparent: true, opacity: .9, depthWrite: false })); spellRing.visible = false; scene.add(spellRing);
// 사거리 표시: 가장자리만 은은하게 밝고 안쪽은 거의 투명한 원판. 탑 종류마다 색이 다르다.
const RANGE_TX = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.6, 'rgba(255,255,255,.02)'); g.addColorStop(.9, 'rgba(255,255,255,.1)'); g.addColorStop(.955, 'rgba(255,255,255,.6)'); g.addColorStop(.975, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const RANGE_COL = { archer: '#bff58a', cannon: '#ffc070', mage: '#d8a8ff', frost: '#9fe6ff', storm: '#ffe36a', ballista: '#ffb49a' };
const rangeG = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: RANGE_TX, color: '#ffffff', transparent: true, opacity: .75, depthWrite: false, depthTest: false }));
rangeG.rotation.x = -Math.PI / 2; rangeG.renderOrder = 2; rangeG.visible = false; scene.add(rangeG);
function showRange(pad, r, type) { if (!pad || !r) { rangeG.visible = false; return; } rangeG.visible = true; rangeG.position.set(pad.x, .2, pad.z); rangeG.scale.set(r, r, 1); rangeG.material.color.set(RANGE_COL[type] || '#ffffff'); }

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
  if (G.over) return; G.over = true; const s = stars(), id = MAP.id; G.newTower = !SV.stars[id] ? TORDER.find(ty => TOWERS[ty].un === G.mi + 1) : null; G.newUnlock = G.mi + 1 < STAGES.length && !unlocked(G.mi + 1); if ((SV.stars[id] || 0) < s) SV.stars[id] = s; persist(); sfx('win');
  const sv = loadSave(); if (sv && sv.si === G.mi) clearSave();
  for (let i = 0; i < 6; i++) setTimeout(() => { _v.set(castlePos.x + rnd(-4, 4), rnd(6, 10), castlePos.z + rnd(-4, 4)); _c.setHSL(Math.random(), .9, .6); burst(_v, 40, '#' + _c.getHexString(), 6, .45, 1.4, 4); sfx('pop'); }, i * 250);
  setTimeout(() => showResult(true), 1600);
}
function lose() { if (G.over) return; G.over = true; sfx('lose'); setTimeout(() => showResult(false), 1200); }

/* ---------- 카메라, 입력 ---------- */
const camT = new V3(), OFF = new V3(0, 30, 21); let zoom = 1, zoomMax = 1.3, zoomMin = .5;
// 세로 화면에서는 카메라를 섬의 옆(+x)으로 돌려, 긴 섬이 세로로 서게 한다(동굴이 위, 성채가 아래).
// SR: 화면 오른쪽이 가리키는 땅 방향, SD: 화면 아래쪽이 가리키는 땅 방향, EXT: 화면 위아래로 놓이는 섬 반길이.
const SR = new V3(1, 0, 0), SD = new V3(0, 0, 1); let PORT = false, EXT = HZ;
function setOrient() { const was = PORT; PORT = VH > VW * 1.05; if (was !== PORT) { zoom = 99; camT.set(0, 0, 0); } SR.set(PORT ? 0 : 1, 0, PORT ? -1 : 0); SD.set(PORT ? 1 : 0, 0, PORT ? 0 : 1); EXT = PORT ? HX : HZ; OFF.copy(SD).multiplyScalar(21).setY(30); document.body.classList.toggle('port', PORT); }
// 섬 전체(가로 약 56, 세로 약 36)가 위쪽 HUD 아래 남은 공간에 들어오도록 가장 먼 확대 배율을 정한다.
const hudBot = () => PORT ? 100 : 20;
// 성채와 섬 모서리를 실제로 화면에 투영해, 좌우가 잘리지 않는 확대 배율을 찾는다(원근 때문에 앞쪽과 높은 성채가 더 넓게 보인다).
function fitWidth() {
  const pts = [new V3(cavePos.x - 3, 3, cavePos.z)]; for (let x = -HX; x <= HX; x += 1) for (let z = -HZ; z <= HZ; z += 1) { const d = islandD(x, z); if (d <= 0 && d > -1.2) pts.push(new V3(x, 0, z)); }
  pts.push(...castlePts);
  const vo = cam.view && cam.view.enabled; if (vo) cam.clearViewOffset();
  // 좌우 끝의 가운데를 화면 가운데로 옮길 양(cam._hx)도 함께 구한다.
  const fv = Math.max(.4, (VH - hudTop(true) - hudBot()) / VH);
  let z = 1.5, mn = 0, mx = 0, my = 0, ny = 0; const meas = () => { cam.position.copy(OFF).multiplyScalar(z); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); mn = ny = 1e9; mx = my = -1e9; for (const p of pts) { _sp.copy(p).project(cam); mn = Math.min(mn, _sp.x); mx = Math.max(mx, _sp.x); ny = Math.min(ny, _sp.y); my = Math.max(my, _sp.y); } };
  for (let it = 0; it < 6; it++) { meas(); z *= Math.max((mx - mn) / 2 / .95, PORT ? (my - ny) / 2 / (.96 * fv) : 0); } meas(); cam._hx = (mx + mn) / 2;
  cam._vk = null; return z;
}
function fitZoom() { const k = 2 * Math.tan(20 * Math.PI / 180) * OFF.length(), frac = Math.max(.4, (VH - hudTop(true) - hudBot()) / VH), need = fitWidth(), needV = 36 / (k * 1.1 * frac); zoomMax = clamp(Math.max(1.4, need, PORT ? 0 : needV * 1.06), 1.4, 5); zoom = clamp(Math.max(zoom, Math.min(need, zoomMax)), zoomMin, zoomMax); }
// 게임 중에는 화면 중심을 HUD 아래 남은 공간의 중심으로 옮긴다(투영만 옮기므로 클릭 판정도 그대로 맞는다).
function viewShift() {
  if (state !== 'play') { if (cam.view && cam.view.enabled) cam.clearViewOffset(); return; }
  // 카메라 중심 기준으로 섬 앞뒤 끝이 화면 어디에 오는지 재고, 그 가운데가 HUD 아래 남은 공간의 가운데에 오게 한다(이동해도 값이 같아 화면 끌기와 다투지 않는다).
  cam.updateMatrixWorld(); const cur = cam.view && cam.view.enabled ? -cam.view.offsetY : 0;
  const yT = _sp.copy(camT).addScaledVector(SD, -EXT).project(cam).y, yB = _sp.copy(camT).addScaledVector(SD, EXT).project(cam).y;
  const mid = (1 - (yT + yB) / 2) / 2 * VH - cur, vo = Math.round((hudTop() + VH - hudBot()) / 2 - mid), key = VW + '/' + VH;
  const hx = Math.round((cam._hx || 0) * VW / 2); if (vo !== cur || cam._vk !== key + hx) { cam._vk = key + hx; cam.setViewOffset(VW, VH, hx, -vo, VW, VH); }
}
function camUpdate(dt, t) {
  if (state !== 'play') viewShift();
  const scv = R.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360)); spark.mat.uniforms.sc.value = smoke.mat.uniforms.sc.value = scv;
  if (state === 'title') { const a = t * .00005, r = cam.aspect < 1 ? 52 : 40; cam.position.set(Math.sin(a) * r, r * .72, Math.cos(a) * r); cam.lookAt(0, -3, 0); return; }
  const lim = (zoomMax - zoom) / (zoomMax - zoomMin); camT.x = clamp(camT.x, -14 * lim - 2, 14 * lim + 2); camT.z = clamp(camT.z, -9 * lim - 1, 9 * lim + 1);
  cam.position.copy(camT).addScaledVector(OFF, state === 'title' ? .85 : zoom);
  if (G && G.shake > 0) { cam.position.x += rnd(-1, 1) * G.shake * .4; cam.position.y += rnd(-1, 1) * G.shake * .4; G.shake = Math.max(0, G.shake - dt * 1.6); }
  // 세로 화면처럼 멀리서 볼 때도 안개에 묻히지 않게, 안개 거리를 카메라 거리에 맞춘다.
  if (scene.fog) { const dd = cam.position.distanceTo(camT); scene.fog.near = Math.max(75, dd + 12); scene.fog.far = Math.max(170, dd + 110); }
  cam.lookAt(camT); viewShift();
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), gplane = new THREE.Plane(new V3(0, 1, 0), 0);
// 폰에서는 빈 터가 손가락보다 작게 보이므로, 정확히 맞지 않아도 화면에서 가까운(TAP_R 픽셀 안) 빈 터를 고른다.
const TAP_R = 30, _pk = new V3();
function pick(x, y) {
  ndc.set(x / VW * 2 - 1, -y / VH * 2 + 1); ray.setFromCamera(ndc, cam); const h = ray.intersectObjects(padHits, false)[0]; const g = new V3(); ray.ray.intersectPlane(gplane, g);
  let pad = h ? h.object.userData.pad : null;
  if (!pad) { let bd = TAP_R; for (const pd of PADS) { const s = toScreen(_pk.set(pd.x, PAD_Y, pd.z)), d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; pad = pd; } } }
  return { pad, ground: g };
}
const ptrs = new Map(); let drag = null, pinch = 0;
R.domElement.addEventListener('pointerdown', e => { au(); R.domElement.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; else { drag = null; const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
R.domElement.addEventListener('pointermove', e => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom = clamp(zoom * pinch / d, zoomMin, zoomMax); pinch = d; return; }
  if (drag && state === 'play') { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true; if (drag.moved) { const wpp = 2 * Math.tan(20 * Math.PI / 180) * OFF.length() * zoom / VH; camT.addScaledVector(SR, -dx * wpp).addScaledVector(SD, -dy * wpp * 1.3); } drag.x = e.clientX; drag.y = e.clientY; }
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
  if (sel && !sel.tower && /^Digit[1-6]$/.test(k) && towerOpen(TORDER[+k[5] - 1])) build(sel, TORDER[+k[5] - 1]);
  if (sel && sel.tower && k === 'KeyU') upgrade(sel.tower);
});

/* ---------- 탑 메뉴 ---------- */
const radial = $('#radial'), tip = $('#tip'); const THUMB = {};
const LOCK_SVG = '<svg class="lk" viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2" fill="#f2c75c" stroke="#6a4a12" stroke-width="1.6"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="#f2c75c" stroke-width="2.4"/><circle cx="12" cy="15" r="1.7" fill="#6a4a12"/></svg>';
const SELL_SVG = '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="#f2c75c" stroke="#8a5a12" stroke-width="2.5"/><path d="M13 12h6M13 20h6M16 10v12" stroke="#8a5a12" stroke-width="2.2" stroke-linecap="round"/></svg>';
function towerTip(type, lv, extra = '') { const T = TOWERS[type], s = T.lv[lv]; return `<h3>${T.n} ${['I', 'II', 'III'][lv]}</h3><p>${T.d}</p><div class="st"><span>피해<b>${s.dmg}</b></span><span>사거리<b>${s.r}</b></span><span>공격 간격<b>${s.rate}초</b></span>${s.sp ? `<span>폭발 반경<b>${s.sp}</b></span>` : ''}${s.slow ? `<span>감속<b>${Math.round(s.slow * 100)}%</b></span>` : ''}${s.ch ? `<span>연쇄<b>${s.ch}마리</b></span>` : ''}${T.pc ? `<span>방어 관통<b>${T.pc * 100}%</b></span>` : ''}<span>대공<b>${T.air ? '가능' : '불가'}</b></span><span>${T.dt === 'magic' ? '방어 무시' : '물리 피해'}</span></div>${extra}`; }
function renderRadial() {
  if (!sel || !G || G.over) { radial.classList.remove('on'); radial.innerHTML = ''; tip.classList.remove('on'); showRange(null); return; }
  const t = sel.tower, opts = [];
  // 빈 터: 탑 6종을 선택한 터 둘레(반지름 70px)에 놓는다. 아직 안 열린 탑은 자물쇠와 해금 스테이지를 보여 준다.
  if (!t) TORDER.forEach((ty, i) => { const a = (-150 + i * 60) * Math.PI / 180, c = TOWERS[ty].lv[0].c, lk = !towerOpen(ty); opts.push(`<button class="ro${lk ? ' lock' : G.gold < c ? ' no' : ''}${armed === 'b:' + ty ? ' arm' : ''}" data-act="b:${ty}" style="left:${Math.round(Math.cos(a) * 70)}px;top:${Math.round(Math.sin(a) * 70)}px;animation-delay:${i * 25}ms"><img alt="" src="${THUMB[ty + 0]}">${lk ? LOCK_SVG : ''}<span class="c">${lk ? TOWERS[ty].un + '스테이지' : c}</span></button>`); });
  else { const T = TOWERS[t.type]; if (t.lv < 2) { const c = T.lv[t.lv + 1].c; opts.push(`<button class="ro${G.gold < c ? ' no' : ''}${armed === 'up' ? ' arm' : ''}" data-act="up" style="left:0;top:-60px"><img alt="" src="${THUMB[t.type + (t.lv + 1)]}"><span class="c">강화 ${c}</span></button>`); } else opts.push(`<button class="ro max" style="left:0;top:-60px"><img alt="" src="${THUMB[t.type + 2]}"><span class="c">최대</span></button>`);
    opts.push(`<button class="ro sell${armed === 'sell' ? ' arm' : ''}" data-act="sell" style="left:0;top:56px">${SELL_SVG}<span class="c">판매 ${Math.floor(t.spent * .7)}</span></button>`); }
  radial.innerHTML = `<div class="ring${t ? '' : ' r6'}"></div>` + opts.join(''); radial.classList.add('on'); radial._gold = G.gold; updTip();
}
function updTip() {
  if (!sel) return; const t = sel.tower; let html = '', r = 0;
  if (armed && armed.startsWith('b:')) { const ty = armed.slice(2); html = towerTip(ty, 0, towerOpen(ty) ? `<div class="hint">한 번 더 누르면 건설합니다.</div>` : `<div class="hint lock">스테이지 ${TOWERS[ty].un}를 클리어하면 열립니다.</div>`); r = TOWERS[ty].lv[0].r; }
  else if (t && armed === 'up' && t.lv < 2) { html = towerTip(t.type, t.lv + 1, `<div class="hint">한 번 더 누르면 강화합니다.</div>`); r = TOWERS[t.type].lv[t.lv + 1].r; }
  else if (t && armed === 'sell') { html = `<h3>탑 판매</h3><p>사용한 금액의 70%인 ${Math.floor(t.spent * .7)}골드를 돌려받습니다. 한 번 더 누르면 판매합니다.</p>`; r = TOWERS[t.type].lv[t.lv].r; }
  else if (t) { html = towerTip(t.type, t.lv); r = TOWERS[t.type].lv[t.lv].r; }
  // 빈 터만 고른 상태에서는 설명을 띄우지 않는다(버튼을 고르면 그 탑 설명이 나온다).
  if (!html) { tip.classList.remove('on'); showRange(null); return; }
  tip.innerHTML = html; tip.classList.add('on'); showRange(sel, r, armed && armed.startsWith('b:') ? armed.slice(2) : t ? t.type : null); placeTip();
}
// 메뉴 중심을 화면 안(위쪽 HUD 아래)으로 잡고, 설명 창은 메뉴 옆 빈 쪽에 붙인다.
function radialPos() { const p = toScreen(_v.set(sel.x, 1.4, sel.z)), m = sel.tower ? 72 : 100, top = hudTop() + m - 6; return { x: clamp(p.x, m, VW - m), y: clamp(p.y, top, VH - m) }; }
function placeTip() {
  if (!sel || !tip.classList.contains('on')) return; const p = radialPos(), w = tip.offsetWidth, h = tip.offsetHeight, gap = sel.tower ? 84 : 100, vg = sel.tower ? 92 : 112, top = hudTop() + 6; // 빈 터의 탑 6칸 메뉴는 더 넓다
  let x, y;
  if (p.x + gap + w <= VW - 8 || p.x - gap - w >= 8) { x = p.x + gap + w <= VW - 8 && (p.x < VW / 2 || p.x - gap - w < 8) ? p.x + gap : p.x - gap - w; y = p.y - h / 2; }
  else { x = p.x - w / 2; y = p.y + vg + h <= VH - hudBot() ? p.y + vg : p.y - vg - h; } // 좁은 세로 화면: 옆에 자리가 없으면 메뉴 위나 아래에 둔다
  tip.style.transform = `translate(${Math.round(clamp(x, 8, VW - w - 8))}px,${Math.round(clamp(y, top, VH - h - (PORT ? hudBot() : 8)))}px)`;
}
radial.addEventListener('pointerover', e => { const b = e.target.closest('[data-act]'); if (b && e.pointerType === 'mouse' && armed !== b.dataset.act) { armed = b.dataset.act; radial.querySelectorAll('.ro').forEach(x => x.classList.toggle('arm', x === b)); updTip(); } });
radial.addEventListener('pointerout', e => { const b = e.target.closest('[data-act]'); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget)) { armed = null; b.classList.remove('arm'); updTip(); } });
radial.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || !sel) return; const a = b.dataset.act; au();
  if (armed !== a) { armed = a; radial.querySelectorAll('.ro').forEach(x => x.classList.toggle('arm', x === b)); updTip(); sfx('tick'); return; }
  if (a.startsWith('b:')) { if (towerOpen(a.slice(2))) build(sel, a.slice(2)); else sfx('no'); } else if (a === 'up') upgrade(sel.tower); else if (a === 'sell') sell(sel.tower); });

/* ---------- HUD ---------- */
const H$ = { sn: $('#sn'), lives: $('#lives'), gold: $('#gold'), wn: $('#wn'), wt: $('#wt'), next: $('#nextW'), prev: $('#wprev'), spd: $('#spdB'), banner: $('#banner'), hint: $('#hint') };
const setT = (el, s) => { if (el._s !== s) { el._s = s; el.innerHTML = s; } };
// 위쪽 HUD(생명, 골드, 웨이브, 버튼)가 차지하는 높이. 화면 배치와 카메라 맞춤에 쓴다.
let _hudTop = 0, _hudT = -1e9;
function hudTop(force) { const now = performance.now(); if (force || now - _hudT > 500) { _hudT = now; _hudTop = $('#hud').classList.contains('hide') ? 0 : Math.max(...['#tl', '#tc', '#tr'].map(s => $(s).getBoundingClientRect().bottom)); } return _hudTop; }
let bannerT = 0;
function banner(a, b = '') { H$.banner.innerHTML = a + (b ? `<small>${b}</small>` : ''); H$.banner.classList.add('on'); bannerT = 2.4; }
function hudUpdate(dt) {
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) H$.banner.classList.remove('on'); }
  if (state !== 'play' || !G) return;
  setT(H$.lives, String(G.lives)); setT(H$.gold, String(Math.floor(G.gold))); setT(H$.wn, String(G.wave)); setT(H$.wt, String(G.waves.length)); setT(H$.sn, '스테이지 ' + (G.mi + 1));
  const n = H$.next; if (G.phase === 'ready') { setT(n, '전투 시작'); n.classList.remove('hide'); setT(H$.prev, '첫 웨이브: ' + waveText(0)); }
  else if (G.phase === 'wait') { setT(n, `다음 웨이브 ${Math.ceil(G.nextIn)}초<small>지금 부르면 +${Math.ceil(G.nextIn)}골드</small>`); n.classList.remove('hide'); setT(H$.prev, '다음: ' + waveText(G.wave)); }
  else { n.classList.add('hide'); setT(H$.prev, G.phase === 'done' ? '남은 적을 모두 물리치십시오' : ''); }
  H$.prev.classList.toggle('hide', !H$.prev._s);
  if (sel && radial._gold !== Math.floor(G.gold)) { radial._gold = Math.floor(G.gold); const t = sel.tower; radial.querySelectorAll('.ro[data-act]:not(.lock)').forEach(b => { const a = b.dataset.act; const c = a.startsWith('b:') ? TOWERS[a.slice(2)].lv[0].c : a === 'up' && t && t.lv < 2 ? TOWERS[t.type].lv[t.lv + 1].c : 0; b.classList.toggle('no', G.gold < c); }); }
  if (sel) { const p = radialPos(); radial.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px)`; placeTip(); }
  updSpellBtns();
  H$.hint.classList.toggle('on', G.built === 0 && G.phase === 'ready' && !sel); if (G.built === 0) setT(H$.hint, '길 옆의 빈 터를 눌러 탑을 세우세요');
}
function updSpellBtns() { if (!G) return; document.querySelectorAll('.spell').forEach(b => { const k = b.dataset.s, c = G.cd[k]; b.style.setProperty('--p', (c / CDMAX[k] * 100) + '%'); b.querySelector('.t').textContent = c > 0 ? Math.ceil(c) : ''; b.classList.toggle('act', spellMode === k); }); }
function toggleSpell(k) { if (!G || G.cd[k] > 0) { sfx('no'); return; } spellMode = spellMode === k ? null : k; sel = null; renderRadial(); spellRing.visible = false; if (spellMode) { spellRing.material.color.set(k === 'meteor' ? '#ffb060' : '#8fd8ff'); spellRing.scale.setScalar(k === 'meteor' ? 3.6 : 5); } updSpellBtns(); }
function toggleSpeed() { G.speed = G.speed === 1 ? 2 : 1; H$.spd.textContent = G.speed + 'x'; H$.spd.classList.toggle('on', G.speed > 1); }
function toggleMute() { const on = !(SV.music || SV.sfx); SV.music = SV.sfx = on ? 1 : 0; persist(); applyVol(); }
function applyVol() { if (A) { A.mus.gain.setTargetAtTime(SV.music ? MUS_VOL : 0, A.ctx.currentTime, .05); A.sfx.gain.setTargetAtTime(SV.sfx ? SFX_VOL : 0, A.ctx.currentTime, .05); } $('#mw').style.opacity = SV.music || SV.sfx ? 1 : .2; }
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
// 모든 소리는 WebAudio로 합성한다(음원 파일 없음). A는 지금 쓰는 오디오 그래프이고, 테스트 때는 오프라인 그래프로 바꿔 끼운다.
const MUS_VOL = .34, SFX_VOL = .6;
let A = null; const lastS = {};
function makeAudio(ctx) {
  const a = { ctx, master: ctx.createGain(), sfx: ctx.createGain(), mus: ctx.createGain(), comp: ctx.createDynamicsCompressor(), revIn: ctx.createGain(), rev: ctx.createConvolver() };
  a.comp.threshold.value = -12; a.comp.ratio.value = 4; a.comp.attack.value = .004; a.comp.release.value = .2;
  a.master.gain.value = 2.2; a.master.connect(a.comp); a.comp.connect(ctx.destination);
  a.sfx.gain.value = SV.sfx ? SFX_VOL : 0; a.mus.gain.value = SV.music ? MUS_VOL : 0; a.sfx.connect(a.master); a.mus.connect(a.master);
  a.nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = a.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const len = ctx.sampleRate * 2.4 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); for (let i = 0; i < len; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  a.rev.buffer = ir; a.revIn.gain.value = .3; a.revIn.connect(a.rev); a.rev.connect(a.mus);
  return a;
}
function au() { if (A) { if (A.ctx.state !== 'running') A.ctx.resume().catch(() => { }); return; } try { A = makeAudio(new (window.AudioContext || window.webkitAudioContext)()); } catch (e) { A = null; } }
function tone(f0, f1, d, type = 'sine', v = .15, dl = 0, out = A.sfx) { const c = A.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + dl; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .02); }
function noiseAt(t, d, f, type = 'lowpass', v = .3, out = A.sfx, q = 1) { const c = A.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.nb; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * .5); s.stop(t + d + .02); }
function noise(d, f, type = 'lowpass', v = .3, dl = 0, q = 1) { noiseAt(A.ctx.currentTime + dl, d, f, type, v, A.sfx, q); }
function sfx(k) {
  if (!A || !SV.sfx) return; const now = A.ctx.currentTime; if (lastS[k] && now - lastS[k] < .05) return; lastS[k] = now;
  switch (k) {
    case 'arrow': noise(.08, 2600, 'bandpass', .3, 0, 1.5); tone(900, 500, .07, 'triangle', .06); break;
    case 'cannon': noise(.45, 320, 'lowpass', .5); tone(110, 40, .35, 'sine', .35); break;
    case 'magic': tone(500, 1300, .22, 'triangle', .1); tone(750, 1800, .18, 'sine', .06, .03); break;
    case 'zap': noise(.18, 4200, 'highpass', .28); tone(1400, 300, .16, 'sawtooth', .05); break;
    case 'twang': tone(180, 90, .22, 'triangle', .14); noise(.14, 1600, 'bandpass', .25, 0, 2); break;
    case 'thud': noise(.16, 500, 'lowpass', .3); tone(140, 70, .12, 'sine', .14); break;
    case 'frost': tone(1700, 2300, .3, 'sine', .04); tone(2550, 3000, .25, 'triangle', .025, .05); noise(.25, 6000, 'highpass', .05); break;
    case 'boom': noise(.6, 220, 'lowpass', .45); tone(80, 30, .5, 'sine', .3); break;
    case 'meteor': noise(1.4, 180, 'lowpass', .9); tone(70, 22, 1.2, 'sine', .55); noise(.5, 1200, 'bandpass', .3); break;
    case 'whoosh': noise(.7, 900, 'bandpass', .25, 0, .7); break;
    case 'bolt': noise(.35, 3000, 'highpass', .45); tone(180, 60, .3, 'sawtooth', .12); break;
    case 'pop': noise(.12, 900, 'bandpass', .35); tone(1300, 1800, .07, 'square', .05, .02); break;
    case 'build': noise(.3, 500, 'lowpass', .35); tone(400, 600, .15, 'triangle', .1, .08); tone(800, 800, .12, 'triangle', .08, .2); break;
    case 'sell': tone(1200, 1200, .08, 'square', .05); tone(1600, 1600, .12, 'square', .05, .08); break;
    case 'leak': tone(300, 200, .25, 'square', .1); tone(300, 200, .25, 'square', .1, .28); break;
    case 'horn': tone(220, 220, .5, 'sawtooth', .07); tone(330, 330, .8, 'sawtooth', .07, .45); noise(.9, 600, 'lowpass', .05); break;
    case 'roar': noise(1.2, 260, 'lowpass', .5); tone(90, 45, 1.1, 'sawtooth', .16); tone(60, 35, 1.2, 'sine', .3); break;
    case 'tick': tone(1200, 900, .05, 'triangle', .14); break;
    case 'no': tone(200, 150, .18, 'square', .1); break;
    case 'save': tone(880, 880, .12, 'triangle', .08); tone(1320, 1320, .25, 'triangle', .08, .1); break;
    case 'start': tone(392, 392, .2, 'triangle', .09); tone(523, 523, .2, 'triangle', .09, .1); tone(784, 784, .45, 'triangle', .1, .2); noise(.5, 3000, 'highpass', .06, .2); break;
    case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, .35, 'triangle', .1, i * .12)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, f * .97, .45, 'sawtooth', .07, i * .25)); break;
  }
}
const SFX_LIST = ['arrow', 'cannon', 'magic', 'frost', 'boom', 'meteor', 'whoosh', 'bolt', 'pop', 'build', 'sell', 'leak', 'horn', 'roar', 'tick', 'no', 'save', 'start', 'win', 'lose'];

/* 배경음악: 16분음표 단위로 미리 예약하는 시퀀서 */
const mtof = n => 440 * Math.pow(2, (n - 69) / 12);
function vox(type, f, t, dur, v, out, o = {}) {
  const c = A.ctx, os = c.createOscillator(), g = c.createGain(); os.type = type; os.frequency.value = f; if (o.det) os.detune.value = o.det;
  let n = os; if (o.cut) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.cut; fl.Q.value = o.q || .7; os.connect(fl); n = fl; }
  n.connect(g); g.connect(out); const a = o.a ?? .005;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
  if (o.pad) { g.gain.setValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + o.pad); os.start(t); os.stop(t + dur + o.pad + .05); }
  else { g.gain.setTargetAtTime(0, t + a, dur / 3); os.start(t); os.stop(t + dur * 1.6 + .05); }
}
function kick(t, v, out) { const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .13); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .34); o.connect(g); g.connect(out); o.start(t); o.stop(t + .36); }
function snare(t, v, out) { noiseAt(t, .17, 1900, 'bandpass', v, out, .7); const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(120, t + .08); g.gain.setValueAtTime(v * .5, t); g.gain.exponentialRampToValueAtTime(.001, t + .1); o.connect(g); g.connect(out); o.start(t); o.stop(t + .12); }
const hat = (t, v, out, d = .035) => noiseAt(t, d, 8000, 'highpass', v, out);
const tom = (t, f, v, out) => { const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .6, t + .2); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .28); o.connect(g); g.connect(out); o.start(t); o.stop(t + .3); };
// 멜로디: 마디별 [16분음표 위치, 조성 기준 반음]
const MEL = {
  menu: [[[0, 7], [6, 5], [8, 3], [12, 7]], [[0, 8], [8, 7]], [[0, 3], [6, 2], [8, 0], [12, 3]], [[0, 2], [8, -2]], [[0, 7], [6, 8], [8, 10], [12, 12]], [[0, 10], [8, 7]], [[0, 3], [4, 5], [8, 7], [12, 2]], [[0, -2], [8, 2]]],
  battle: [[[0, 0], [3, 3], [6, 7], [8, 12], [12, 7]], [[0, 5], [4, 3], [6, 5], [8, 8], [12, 5]], [[0, 7], [3, 5], [6, 3], [8, 2], [12, 3]], [[0, 2], [4, 0], [8, -5]], [[0, 12], [3, 10], [6, 7], [8, 12], [10, 14], [12, 15]], [[0, 17], [4, 15], [8, 12], [12, 8]], [[0, 10], [4, 12], [8, 14], [12, 10]], [[0, 14], [6, 12], [8, 7], [12, 2]]],
  boss: [[[0, 12], [2, 12], [4, 15], [6, 12], [8, 17], [12, 15]], [[0, 15], [4, 19], [8, 15], [12, 12]], [[0, 14], [4, 17], [8, 19], [12, 17]], [[0, 11], [4, 14], [8, 19], [12, 14]]],
};
// 코드: [근음 반음, 장조 1 / 단조 0]
const TRACKS = {
  menu: { bpm: 76, key: 57, prog: [[0, 0], [-4, 1], [3, 1], [-2, 1]] },
  battle: { bpm: 120, key: 50, prog: [[0, 0], [-4, 1], [-2, 1], [7, 0]] },
  boss: { bpm: 138, key: 52, prog: [[0, 0], [-4, 1], [-2, 1], [-5, 1]] },
};
function playStep(name, i, t, out, sd) {
  const tr = TRACKS[name], bar = (i / 16) | 0, s = i % 16, ch = tr.prog[bar % tr.prog.length], root = tr.key + ch[0], tn = ch[1] ? [0, 4, 7] : [0, 3, 7];
  const mel = MEL[name][bar % MEL[name].length];
  if (name === 'menu') {
    if (s === 0) for (const k of tn) { vox('sawtooth', mtof(root + k), t, sd * 15, .022, out, { a: .7, pad: 1.2, cut: 900, det: -6 }); vox('sawtooth', mtof(root + k), t, sd * 15, .022, out, { a: .7, pad: 1.2, cut: 900, det: 7 }); }
    if (s % 2 === 0) { const ar = [0, 1, 2, 1, 2, 3, 2, 1][s / 2], n = root + 12 + (ar === 3 ? 12 : tn[ar]); vox('triangle', mtof(n), t, sd * 2.4, .045, out); }
    if (s === 0 || s === 8) vox('sine', mtof(root - 12), t, sd * 7, .14, out, { a: .02 });
    for (const [p, n] of mel) if (p === s) { vox('sine', mtof(tr.key + 12 + n), t, sd * 5, .07, out, { a: .01 }); vox('triangle', mtof(tr.key + 24 + n), t, sd * 3, .02, out); }
  } else if (name === 'battle') {
    if (s === 0 || s === 8 || s === 10) kick(t, .5, out); if (s === 4 || s === 12) snare(t, .22, out); if (s % 2 === 0) hat(t, s % 4 === 2 ? .07 : .04, out);
    if (s === 0 && bar % 4 === 0) noiseAt(t, 1.2, 5000, 'highpass', .08, out);
    if (s % 2 === 0) vox('sawtooth', mtof(root - 12 + (s % 4 === 2 ? 12 : 0)), t, sd * 1.4, .07, out, { cut: 500 });
    vox('square', mtof(root + 12 + tn[[0, 1, 2, 1][s % 4]]), t, sd * .8, .018, out, { cut: 1800 });
    if (s === 0) for (const k of tn) vox('sawtooth', mtof(root + k), t, sd * 15, .014, out, { a: .3, pad: .4, cut: 1200 });
    for (const [p, n] of mel) if (p === s) { vox('sawtooth', mtof(tr.key + 12 + n), t, sd * 2.6, .05, out, { cut: 2400, a: .02 }); vox('square', mtof(tr.key + 12 + n), t, sd * 2.6, .02, out, { cut: 1600, det: 8 }); }
  } else {
    if (s === 0 || s === 3 || s === 8 || s === 10) kick(t, .55, out); if (s === 4 || s === 12) snare(t, .26, out); hat(t, s % 2 ? .025 : .05, out);
    if (bar % 4 === 3 && s >= 12) tom(t, [220, 180, 150, 120][s - 12], .3, out);
    if (s === 0 && bar % 2 === 0) noiseAt(t, 1.4, 4000, 'highpass', .1, out);
    vox('sawtooth', mtof(root - 12), t, sd * .9, s % 4 === 0 ? .09 : .06, out, { cut: 380, q: 3 });
    if ([0, 3, 6, 10].includes(s)) for (const k of tn) vox('sawtooth', mtof(root + 12 + k), t, sd * 1.5, .016, out, { cut: 2200 });
    for (const [p, n] of mel) if (p === s) { vox('square', mtof(tr.key + 12 + n), t, sd * 2.2, .03, out, { cut: 2600 }); vox('sawtooth', mtof(tr.key + n), t, sd * 2.2, .03, out, { cut: 1400 }); }
  }
}
const MUS = { name: null, want: null, g: null, i: 0, t: 0 };
function setMusic(n) { MUS.want = n; }
function musTick() {
  if (!A) return; const c = A.ctx;
  if (MUS.want !== MUS.name) {
    if (MUS.g) { const g = MUS.g; g.gain.setTargetAtTime(0, c.currentTime, .3); setTimeout(() => g.disconnect(), 2500); }
    MUS.name = MUS.want; MUS.g = null;
    if (MUS.name) { MUS.g = c.createGain(); MUS.g.connect(A.mus); MUS.g.connect(A.revIn); MUS.i = 0; MUS.t = c.currentTime + .1; }
  }
  if (!MUS.name || c.state !== 'running') return;
  const sd = 60 / TRACKS[MUS.name].bpm / 4;
  if (MUS.t < c.currentTime) MUS.t = c.currentTime + .05;
  while (MUS.t < c.currentTime + .3) { playStep(MUS.name, MUS.i, MUS.t, MUS.g, sd); MUS.i++; MUS.t += sd; }
}
setInterval(musTick, 60);
// 테스트용: 오프라인으로 렌더해 최대값과 RMS(평균 음량)를 잰다.
async function audioProbe(kind, name, secs) {
  const sr = 22050, off = new OfflineAudioContext(2, sr * secs | 0, sr), keep = A; A = makeAudio(off); A.sfx.gain.value = SFX_VOL; A.mus.gain.value = MUS_VOL;
  try {
    if (kind === 'music') { const g = off.createGain(); g.connect(A.mus); g.connect(A.revIn); const sd = 60 / TRACKS[name].bpm / 4; for (let i = 0, t = .05; t < secs - .5; i++, t += sd) playStep(name, i, t, g, sd); }
    else { const k = SV.sfx; SV.sfx = 1; lastS[name] = -1; sfx(name); SV.sfx = k; }
  } finally { A = keep; }
  const buf = await off.startRendering(), d = buf.getChannelData(0); let pk = 0, ss = 0; for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > pk) pk = x; ss += x * x; }
  return { name, peak: +pk.toFixed(3), rms: +Math.sqrt(ss / d.length).toFixed(4), nan: d.some(Number.isNaN) };
}

/* ---------- 메뉴 ---------- */
const menu = $('#menu');
let backTo = 'main';
function showMenu(html) { menu.innerHTML = html; menu.classList.add('on'); }
function hideMenu() { menu.classList.remove('on'); menu.innerHTML = ''; }
const STAR = on => `<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" fill="${on ? '#f2c75c' : 'rgba(255,255,255,.15)'}" stroke="${on ? '#8a5a12' : 'rgba(255,255,255,.3)'}" stroke-width="1.4"/></svg>`;
const starRow = n => `<div class="stars">${[0, 1, 2].map(i => STAR(i < n)).join('')}</div>`;
const LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2" fill="#d8cdb0"/><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="#d8cdb0" stroke-width="2.4" fill="none"/></svg>';
const SOUND_SVG = on => `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#fff"/>${on ? '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>' : '<path d="M16 9l6 6M22 9l-6 6" stroke="#fff" stroke-width="2" stroke-linecap="round"/>'}</svg>`;
const CREST = `<svg viewBox="0 0 200 200" class="rr"><circle cx="100" cy="100" r="92" fill="none" stroke="rgba(242,199,92,.55)" stroke-width="2" stroke-dasharray="3 7"/><circle cx="100" cy="100" r="80" fill="none" stroke="rgba(242,199,92,.35)" stroke-width="1.5"/>${Array.from({ length: 12 }, (_, k) => { const a = k / 12 * 6.283, x = 100 + Math.cos(a) * 86, y = 100 + Math.sin(a) * 86; return `<path d="M${x - 4} ${y - 5}L${x} ${y + 5}L${x + 4} ${y - 5}" transform="rotate(${k * 30 + 90} ${x} ${y})" stroke="#f2c75c" stroke-width="1.6" fill="none"/>`; }).join('')}</svg>
  <svg viewBox="0 0 200 200" class="rr rr2"><circle cx="100" cy="100" r="70" fill="none" stroke="rgba(190,140,255,.5)" stroke-width="1.5" stroke-dasharray="20 8 4 8"/></svg>`;
const MAPIMG = {}, BLANK_IMG = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
function mapThumb(mi) {
  if (MAPIMG[mi]) return MAPIMG[mi]; const M = STAGES[mi], T = THEMES[M.theme], c = document.createElement('canvas'); c.width = 320; c.height = 200; const x = c.getContext('2d'), s = 5, cx = 160, cy = 100;
  const g = x.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, T.water); g.addColorStop(1, T.lava ? T.water : T.deep); x.fillStyle = g; x.fillRect(0, 0, 320, 200);
  x.fillStyle = T.sand; x.beginPath(); x.roundRect(cx - (HX - 1) * s, cy - (HZ - 1) * s, (HX - 1) * 2 * s, (HZ - 1) * 2 * s, 40); x.fill(); x.fillStyle = T.g1; x.beginPath(); x.roundRect(cx - (HX - 2.5) * s, cy - (HZ - 2.5) * s, (HX - 2.5) * 2 * s, (HZ - 2.5) * 2 * s, 34); x.fill();
  const r = rng(mi + 3); for (let i = 0; i < 200; i++) { x.fillStyle = r() < .5 ? T.g2 : T.hill; x.beginPath(); x.arc(cx + (r() - .5) * 2 * (HX - 4) * s, cy + (r() - .5) * 2 * (HZ - 4) * s, 2 + r() * 6, 0, 7); x.fill(); }
  const P = buildPath(M.path); x.lineJoin = x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= P.n; i += 4) { const px = cx + P.x[i] * s, pz = cy + P.z[i] * s; i ? x.lineTo(px, pz) : x.moveTo(px, pz); } x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 17; x.stroke(); x.strokeStyle = T.dirt; x.lineWidth = 13; x.stroke();
  const e = M.path[M.path.length - 1], b = M.path[0]; x.fillStyle = '#c8c0b0'; x.fillRect(cx + e[0] * s - 8, cy + e[1] * s - 8, 16, 16); x.fillStyle = T.roof; x.beginPath(); x.moveTo(cx + e[0] * s - 10, cy + e[1] * s - 7); x.lineTo(cx + e[0] * s, cy + e[1] * s - 19); x.lineTo(cx + e[0] * s + 10, cy + e[1] * s - 7); x.fill();
  const rg = x.createRadialGradient(cx + b[0] * s, cy + b[1] * s, 2, cx + b[0] * s, cy + b[1] * s, 14); rg.addColorStop(0, '#f0a0ff'); rg.addColorStop(1, 'rgba(120,20,180,0)'); x.fillStyle = rg; x.beginPath(); x.arc(cx + b[0] * s, cy + b[1] * s, 14, 0, 7); x.fill();
  return MAPIMG[mi] = c.toDataURL();
}
function toTitleWorld() {
  state = 'title'; $('#hud').classList.add('hide'); sel = null; spellMode = null; spellRing.visible = false; renderRadial(); ov.clearRect(0, 0, VW, VH); H$.hint.classList.remove('on'); H$.banner.classList.remove('on');
  let hi = 0; while (hi + 1 < STAGES.length && unlocked(hi + 1)) hi++;
  if (!G || G.mi !== hi || G.towers.length || G.enemies.length || G.over) newGame(hi);
  setMusic('menu');
}
function showMain() {
  toTitleWorld(); const sv = loadSave();
  showMenu(`<div class="home"><button class="ib snd" data-a="mute" title="소리">${SOUND_SVG(SV.music || SV.sfx)}</button>
  <div class="lw"><div class="crest">${CREST}</div><h1 class="logo big">룬 가드</h1></div><div class="en">RUNE GUARD</div><div class="tag">마지막 성채를 지켜라</div>
  <div class="home-btns">${sv ? `<button class="btn" data-a="continue">이어하기<small>스테이지 ${sv.si + 1} ${STAGES[sv.si].n}, 웨이브 ${sv.wave}/${STAGES[sv.si].waves}</small></button>` : ''}
  <button class="btn${sv ? ' alt' : ''}" data-a="stages">게임 시작</button><button class="btn alt" data-a="help">플레이 방법</button><button class="btn alt" data-a="settings">설정</button></div>
  ${IOS_TIP ? '<p class="ios-tip">아이폰은 Safari의 <b>공유</b> 버튼에서 <b>홈 화면에 추가</b>를 누르면 앱처럼 전체 화면으로 즐길 수 있습니다.</p>' : ''}
  <div class="credit">made by <b>Arizin</b></div></div>`);
}
function showStages() {
  toTitleWorld(); const total = STAGES.reduce((a, s) => a + (SV.stars[s.id] || 0), 0);
  let cur = 0; while (cur + 1 < STAGES.length && unlocked(cur + 1)) cur++;
  const cards = STAGES.map((m, i) => { const lk = !unlocked(i), st = SV.stars[m.id] || 0; return `<div class="node${i === cur && !st ? ' cur' : ''}"><button class="sc${lk ? ' lock' : ''}" data-a="${lk ? 'locked' : 'map'}" data-v="${i}"><img alt="" data-mi="${i}" src="${MAPIMG[i] || BLANK_IMG}"><span class="no">${i + 1}</span>${lk ? `<span class="lk">${LOCK}<small>스테이지 ${i} 클리어 시 열림</small></span>` : ''}${i === cur && !st ? '<span class="go">도전</span>' : ''}<div class="in"><b>${m.n}</b><span class="wv">웨이브 ${m.waves}</span>${starRow(st)}</div></button></div>`; }).join('');
  showMenu(`<div class="scr stgs"><div class="stg-head"><button class="btn alt sm" data-a="main">메인으로</button><h2>스테이지 선택</h2><div class="tot">${STAR(1)}<b>${total}</b>/${STAGES.length * 3}</div></div>
  <p class="story">스테이지 1부터 차례로 깨야 다음 스테이지가 열립니다. 옆으로 밀어 모든 스테이지를 볼 수 있습니다.</p>
  <div class="trk-wrap"><button class="nav l" data-a="scroll" data-v="-1" aria-label="이전">&lsaquo;</button><div class="stg">${cards}</div><button class="nav r" data-a="scroll" data-v="1" aria-label="다음">&rsaquo;</button></div>
  <div class="chaps">${CHAPTERS.map((t, c) => `<button class="chap${unlocked(c * 10) ? "" : " lock"}" data-a="chap" data-v="${c}"><b>${c + 1}장</b><span>${t}</span></button>`).join("")}</div></div>`);
  const trk = menu.querySelector('.stg');
  // 휠은 가로로 넘기고, 마우스로 끌어도 넘어가게 한다(끈 뒤에는 클릭으로 치지 않는다).
  trk.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { trk.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  if (window.__stgAC) __stgAC.abort(); const ac = window.__stgAC = new AbortController(), sig = { signal: ac.signal };
  let dx = null, sl = 0, moved = 0;
  trk.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; dx = e.clientX; sl = trk.scrollLeft; moved = 0; });
  addEventListener('pointermove', e => { if (dx === null) return; moved = Math.max(moved, Math.abs(e.clientX - dx)); if (moved > 6) { trk.scrollLeft = sl - (e.clientX - dx); trk.classList.add('drag'); } }, sig);
  addEventListener('pointerup', () => { dx = null; setTimeout(() => trk.classList.remove('drag'), 0); }, sig);
  trk.addEventListener('click', e => { if (moved > 6) { e.stopPropagation(); moved = 0; } }, true);
  const upd = () => { const max = trk.scrollWidth - trk.clientWidth, ci = Math.min(CHAPTERS.length - 1, Math.floor((trk.scrollLeft + trk.clientWidth / 2) / trk.scrollWidth * STAGES.length / 10)); menu.querySelectorAll(".chap").forEach((e, j) => e.classList.toggle("on", j === ci)); menu.querySelector('.nav.l').classList.toggle('off', trk.scrollLeft < 4); menu.querySelector('.nav.r').classList.toggle('off', trk.scrollLeft > max - 4); };
  trk.addEventListener('scroll', upd);
  // 스테이지가 50개라 지도 그림은 화면에 들어올 때 그린다.
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { const im = e.target; im.src = mapThumb(+im.dataset.mi); io.unobserve(im); } }, { root: trk, rootMargin: '0px 600px' });
  trk.querySelectorAll('img[data-mi]').forEach(im => { if (!MAPIMG[+im.dataset.mi]) io.observe(im); }); ac.signal.addEventListener('abort', () => io.disconnect());
  const c = trk.children[cur]; trk.scrollLeft = Math.max(0, c.offsetLeft - (trk.clientWidth - c.offsetWidth) / 2); upd();
}
function showHelp() {
  showMenu(`<div class="panel"><h2>플레이 방법</h2><div class="help">
  <div><img alt="" src="${THUMB.archer0}"><span><b>탑 세우기</b> 길 옆의 빈 터를 누르면 탑 메뉴가 나옵니다. 처음엔 4종을 쓸 수 있고, 스테이지 20을 깨면 번개탑, 35를 깨면 석궁탑이 열립니다. 탑을 다시 누르면 강화(최대 3단계)하거나 판매할 수 있습니다.</span></div>
  <div><img alt="" src="${THUMB.mage1}"><span><b>상성</b> 대포탑은 무리에, 마법탑은 갑옷 입은 적에, 서리탑은 빠른 적에 강합니다. 대포탑은 박쥐와 망령을 못 맞힙니다.</span></div>
  <div><img alt="" src="${THUMB.frost2}"><span><b>마법</b> 왼쪽 아래 운석과 번개 버튼을 누른 뒤 땅을 고르면 강력한 마법이 떨어집니다. 쓰고 나면 재사용 대기 시간이 있습니다.</span></div>
  <div><img alt="" src="${THUMB.cannon2}"><span><b>스테이지</b> 5개 장, 모두 50개 스테이지가 있고, 마지막 웨이브에는 보스가 나옵니다. 다음 웨이브를 일찍 부르면 골드를 더 받습니다.</span></div>
  <div><img alt="" src="${THUMB.archer2}"><span><b>저장</b> 일시정지 메뉴의 저장하고 나가기를 누르면 메인 화면의 이어하기로 이어서 할 수 있습니다. 앱을 닫거나 다른 앱으로 넘어가도 자동 저장됩니다.</span></div>
  <div><img alt="" src="${THUMB.mage2}"><span><b>조작</b> 화면을 끌어서 이동하고, 두 손가락으로 벌리거나 오므려 확대, 축소합니다. 오른쪽 위 버튼으로 배속, 소리, 일시정지를 바꿉니다.</span></div>
  </div><button class="btn" data-a="${backTo}">돌아가기</button></div>`);
}
function showSettings() {
  showMenu(`<div class="panel"><h2>설정</h2>
  <div class="opt"><span>배경음악</span><button class="tg${SV.music ? ' on' : ''}" data-a="tgl" data-v="music" aria-label="배경음악"></button></div>
  <div class="opt"><span>효과음</span><button class="tg${SV.sfx ? ' on' : ''}" data-a="tgl" data-v="sfx" aria-label="효과음"></button></div>
  <div class="opt"><span>별 기록 초기화</span><button class="btn alt sm" data-a="reset">초기화</button></div>
  <button class="btn" data-a="${backTo}" style="margin-top:18px">돌아가기</button></div>`);
}
function startMap(i) {
  hideMenu(); newGame(i); state = 'play'; $('#hud').classList.remove('hide'); camT.set(0, 0, 0); zoom = zoomMax; fitZoom(); H$.spd.textContent = '1x'; H$.spd.classList.remove('on');
  banner('스테이지 ' + (i + 1), MAP.n); setMusic('battle'); sfx('start');
}
function snapshot() {
  return { v: 2, si: G.mi, gold: G.gold, lives: G.lives, wave: G.wave, phase: G.phase, nextIn: G.nextIn, waveT: G.waveT, q: G.q, kills: G.kills, built: G.built, cd: G.cd,
    towers: G.towers.map(t => ({ p: PADS.indexOf(t.pad), type: t.type, lv: t.lv, spent: t.spent, rot: t.rot })),
    enemies: G.enemies.filter(e => e.alive).map(e => ({ type: e.type, d: e.d, off: e.off, hp: e.hp, max: e.max, slowT: e.slowT, slowF: e.slowF })), at: Date.now() };
}
function saveGame() { if (!G || G.over || state !== 'play') return false; try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); return true; } catch (e) { return false; } }
function continueGame() {
  const s = loadSave(); if (!s) { showMain(); return; }
  startMap(s.si); Object.assign(G, { gold: s.gold, lives: s.lives, wave: s.wave, phase: s.phase, nextIn: s.nextIn, waveT: s.waveT, q: s.q, kills: s.kills, built: s.built, cd: s.cd });
  for (const o of s.towers) { const pad = PADS[o.p]; if (!pad) continue; const t = { type: o.type, lv: o.lv, pad, spent: o.spent, cd: .5, rot: o.rot || 0, recoil: 0 }; pad.tower = t; pad.flag.visible = false; setTowerModel(t); t.pop = 1; t.m.g.scale.setScalar(1); G.towers.push(t); }
  for (const o of s.enemies) spawn(o.type, o);
  spark.clear(); smoke.clear(); banner('이어하기', `스테이지 ${s.si + 1}, 웨이브 ${s.wave}/${G.waves.length}`);
}
function togglePause() {
  if (state !== 'play' || G.over) return; G.paused = !G.paused; backTo = 'pause';
  if (G.paused) { sel = null; renderRadial(); showPause(); } else hideMenu();
}
function showPause() { showMenu(`<div class="panel"><h2>일시정지</h2><p>스테이지 ${G.mi + 1} ${MAP.n}, 웨이브 ${G.wave}/${G.waves.length}</p><div class="col">
  <button class="btn" data-a="resume">계속하기</button><button class="btn alt" data-a="savequit">저장하고 나가기</button><button class="btn alt" data-a="retry">처음부터 다시</button><button class="btn alt" data-a="settings">설정</button><button class="btn alt" data-a="quit">저장하지 않고 나가기</button></div></div>`); }
function showResult(ok) {
  sel = null; renderRadial(); setMusic(null); const s = ok ? stars() : 0, next = G.mi + 1 < STAGES.length, last = ok && !next;
  showMenu(`<div class="panel"><h2>${last ? '모든 스테이지 클리어' : ok ? `스테이지 ${G.mi + 1} 클리어` : '성채 함락'}</h2><p>${last ? '균열의 군주가 쓰러지고 왕국에 평화가 돌아왔습니다. 끝까지 지켜 주셔서 고맙습니다.' : ok ? MAP.n + '을(를) 지켜냈습니다.' + (G.newUnlock ? ` 스테이지 ${G.mi + 2} ${STAGES[G.mi + 1].n}이(가) 열렸습니다.` : '') : '괴물들이 성문을 넘었습니다. 탑 배치를 바꿔 다시 도전하십시오.'}</p>${ok ? starRow(s) : ''}${ok && G.newTower ? `<div class="newtw"><img alt="" src="${THUMB[G.newTower + 2]}"><span><b>새 탑 ${TOWERS[G.newTower].n}</b>이(가) 열렸습니다. ${TOWERS[G.newTower].d}</span></div>` : ''}
  <div class="res"><div><b>${G.wave}/${G.waves.length}</b>웨이브</div><div><b>${G.kills}</b>처치</div><div><b>${G.lives}</b>남은 생명</div></div>
  <div class="col">${ok && next ? '<button class="btn" data-a="next">다음 스테이지</button>' : ''}<button class="btn${ok && next ? ' alt' : ''}" data-a="retry">다시 하기</button><button class="btn alt" data-a="stages">스테이지 선택</button></div>${last ? '<div class="credit in">made by <b>Arizin</b></div>' : ''}</div>`);
}
menu.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; au(); const a = b.dataset.a; if (a !== 'locked') sfx('tick');
  if (a === 'main') { backTo = 'main'; showMain(); }
  else if (a === 'stages') showStages();
  else if (a === 'map') startMap(+b.dataset.v);
  else if (a === 'chap') {
    // 장의 첫 스테이지가 왼쪽 화살표 바로 옆에 오게 한다. 맞춤(snap)은 사용자가 다시 넘길 때 되살린다.
    const trk = menu.querySelector('.stg'), c = trk.children[+b.dataset.v * 10], back = () => { trk.style.scrollSnapType = ''; };
    trk.style.scrollSnapType = 'none'; trk.scrollLeft = Math.max(0, c.offsetLeft - 56);
    for (const ev of ['pointerdown', 'wheel', 'touchstart']) trk.addEventListener(ev, back, { once: true, passive: true });
  }
  else if (a === 'scroll') {
    // 브라우저마다 부드러운 스크롤 지원이 달라서 직접 움직인다.
    const trk = menu.querySelector('.stg'), s0 = trk.scrollLeft, s1 = clamp(s0 + +b.dataset.v * trk.clientWidth * .8, 0, trk.scrollWidth - trk.clientWidth), t0 = performance.now();
    trk.style.scrollSnapType = 'none';
    const step = now => { const u = Math.min(1, (now - t0) / 380), e = 1 - Math.pow(1 - u, 3); trk.scrollLeft = s0 + (s1 - s0) * e; if (u < 1) requestAnimationFrame(step); else trk.style.scrollSnapType = ''; };
    requestAnimationFrame(step);
  }
  else if (a === 'locked') { sfx('no'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
  else if (a === 'continue') continueGame();
  else if (a === 'help') { if (state !== 'play') backTo = 'main'; showHelp(); }
  else if (a === 'settings') { if (state !== 'play') backTo = 'main'; showSettings(); }
  else if (a === 'pause') showPause();
  else if (a === 'mute') { toggleMute(); b.innerHTML = SOUND_SVG(SV.music || SV.sfx); }
  else if (a === 'tgl') { const k = b.dataset.v; SV[k] = SV[k] ? 0 : 1; persist(); applyVol(); b.classList.toggle('on', !!SV[k]); }
  else if (a === 'reset') { if (confirm('별 기록과 열린 스테이지를 모두 초기화할까요?')) { SV.stars = {}; persist(); b.textContent = '완료'; } }
  else if (a === 'resume') togglePause();
  else if (a === 'savequit') { if (G) G.paused = false; const ok = saveGame(); sfx('save'); backTo = 'main'; showMain(); if (ok) banner('저장했습니다', '이어하기로 계속할 수 있습니다'); }
  else if (a === 'quit') { if (G) G.paused = false; backTo = 'main'; showMain(); }
  else if (a === 'retry') { backTo = 'main'; startMap(G.mi); }
  else if (a === 'next') { backTo = 'main'; startMap(G.mi + 1); }
});
// 아이폰 대응: 소리는 손을 뗄 때(touchend) 열어야 확실히 켜지고, 앱 전환 뒤에는 'interrupted' 상태가 되므로 다시 깨운다.
addEventListener('touchend', au, { passive: true });
// 앱 목록에서 밀어 닫을 때도 저장한다.
addEventListener('pagehide', () => { if (state === 'play' && G && !G.over) saveGame(); });
// 사파리의 두 손가락 확대(페이지 확대)를 막는다. 게임 안 확대는 따로 처리한다.
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, e => e.preventDefault());
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IOS_TIP = IS_IOS && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (state === 'play' && G && !G.over) { saveGame(); if (!G.paused) togglePause(); } if (A && A.ctx.state === 'running') A.ctx.suspend().catch(() => { }); }
  else if (A) A.ctx.resume().catch(() => { });
});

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
  const ts = t / 1000;
  for (const f of FLOATS) { f.o.position.y = f.y0 + Math.sin(ts * 1.3 + f.ph) * f.amp; if (f.spin) f.o.rotation.y += f.spin * dt; if (f.roll) f.o.rotation.z = Math.sin(ts * 1.1 + f.ph) * f.roll; }
  for (const f of FIRES) {
    if (f.k === 'fire') { if (Math.random() < dt * 30) { _c.set(Math.random() < .5 ? '#ff8a2a' : '#ffd04a'); spark.emit(f.x + rnd(-.2, .2), f.y + .2, f.z + rnd(-.2, .2), rnd(-.2, .2), rnd(1, 2), rnd(-.2, .2), .5, _c, .4, -.4); } if (Math.random() < dt * 5) { _c.set('#5a5048'); smoke.emit(f.x, f.y + .8, f.z, rnd(-.2, .2), rnd(.8, 1.4), rnd(-.2, .2), 2.2, _c, .5, .9); } }
    else if (f.k === 'smoke') { if (Math.random() < dt * 4) { _c.set('#4a4440'); smoke.emit(f.x + rnd(-.3, .3), f.y + .3, f.z + rnd(-.3, .3), rnd(-.2, .2), rnd(1, 1.6), rnd(-.2, .2), 3.5, _c, .9, 1.2); } }
    else if (f.k === 'gas') { if (Math.random() < dt * 3) { _c.set('#9ac880'); smoke.emit(f.x + rnd(-.4, .4), f.y + .1, f.z + rnd(-.4, .4), 0, rnd(.3, .6), 0, 2.5, _c, .5, .6); } }
    else if (f.k === 'vent') { if (Math.random() < dt * 4) { _c.set('#3a3230'); smoke.emit(f.x, f.y + .3, f.z, rnd(-.2, .2), rnd(1.2, 2), rnd(-.2, .2), 3, _c, .8, 1.3); } if (Math.random() < dt * 8) { _c.set('#ff7a2a'); spark.emit(f.x + rnd(-.5, .5), f.y + .1, f.z + rnd(-.5, .5), rnd(-.5, .5), rnd(2, 4), rnd(-.5, .5), .8, _c, .3, 0, 4); } }
    else if (f.k === 'rift') { if (Math.random() < dt * 6) { _c.set('#c070ff'); spark.emit(f.x + rnd(-.3, .3), f.y, f.z + rnd(-.3, .3), rnd(-.2, .2), rnd(.6, 1.4), rnd(-.2, .2), 1.4, _c, .3, -.1); } }
  }
  if (state === 'play' && G && !G.paused) { if (hover && !sel && !hover.tower) { hover.g.scale.setScalar(1.04); } PADS.forEach(p => { if (p !== hover || sel) p.g.scale.setScalar(p === sel ? 1.06 : 1); }); for (const p of PADS) if (p.flag.visible) p.flag.rotation.y = Math.sin(t / 600 + p.x) * .3; }
}
function loop(t) {
  const rdt = Math.min(.05, (t - last) / 1000); last = t;
  if (state === 'play' && G && !G.paused) { let dt = rdt * G.speed; while (dt > 1e-4) { const s = Math.min(dt, .034); sim(s); dt -= s; } }
  else if (state === 'title' && G) { spark.update(rdt); smoke.update(rdt); }
  if (state === 'play' && G) setMusic(G.over ? null : G.enemies.some(e => e.alive && e.T.boss) ? 'boss' : 'battle');
  animWorld(rdt, t); camUpdate(rdt, t); comp.render(); drawOverlay(); hudUpdate(rdt); requestAnimationFrame(loop);
}

/* ---------- 시작 ---------- */
try {
  thumbs(); new ResizeObserver(resize).observe(view); resize();
  showMain(); applyVol();
  addEventListener('pointerdown', au, { capture: true });
  requestAnimationFrame(loop);
  // 로딩 화면은 막대를 다 채운 뒤 걷는다. 너무 빨리 끝나도 깜빡이지 않게 최소 1.6초는 보여 준다.
  if (window.__loadProg) window.__loadProg(100); $('#lmsg').textContent = '준비 완료';
  setTimeout(() => $('#load').classList.add('fade'), Math.max(450, 1600 - (performance.now() - (window.__loadT0 || 0))));
} catch (err) { console.error(err); window.__loadErr = 1; $('#lmsg').textContent = '불러오기에 실패했습니다. 새로고침해 주세요.'; }
