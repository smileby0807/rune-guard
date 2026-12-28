// 난이도 시험용 자동 플레이. 배포본에는 들어가지 않는다(copy-web.mjs의 FILES 밖).
// 쓰는 법: scripts/serve.ps1로 연 게임의 브라우저 콘솔에서
//   const T = await (await import('/scripts/balance-test.js')).load(); T.table([1, 8, 10], 20)
// js/game.js를 그대로 읽어 화면과 소리만 빼고 돌린다. 저장 기록은 건드리지 않는다.
const STUB = ['burst', 'puff', 'ringFx', 'flash', 'scorch', 'bolt', 'zap', 'sfx', 'banner', 'floatText', 'renderRadial', 'updSpellBtns', 'showResult', 'makeTower', 'makeEnemy'];
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('game.js 구조가 바뀜: ' + a); return s.replace(a, () => b); };

export async function load(edit = s => s) {
  let s = edit(await (await fetch('/js/game.js')).text());
  s = s.slice(0, s.indexOf('/* ---------- 시작 ---------- */'));
  for (const f of STUB) s = swap(s, `function ${f}(`, `function _${f}(`);
  s = swap(s, 'const persist = () => {', 'const persist = () => { return;');
  s = swap(s, '  if (W) { disposeObj(W); scene.remove(W); }\n', '');
  const a = s.indexOf('  // 지형\n'), b = s.indexOf('  R.shadowMap.needsUpdate = true;\n}', a);
  if (a < 0 || b < 0) throw new Error('game.js 구조가 바뀜: buildWorld');
  s = s.slice(0, a) + '  scene.remove(W); W = NOW; for (const p of PADS) { p.flag = {}; p.g = {}; }\n' + s.slice(b);
  s = swap(s, "const $ = s =>", `const NOW = { add() { }, remove() { } }, setTimeout = f => f();\nconst $ = s =>`);
  s = s.replace(/from '\.\//g, `from '${location.origin}/js/`) + `
${STUB.slice(0, -2).map(f => `function ${f}() { }`).join('\n')}
const OBJ = () => ({ position: { set() { }, copy() { }, y: 0, z: 0 }, rotation: {}, scale: { setScalar() { } }, material: {} });
function makeTower() { return { g: OBJ(), head: OBJ(), top: 1.6 }; }
function makeEnemy() { return { g: OBJ(), b: OBJ(), ice: {}, blob: OBJ(), legs: [], arms: [], wings: [] }; }
spark.emit = smoke.emit = spark.update = smoke.update = () => { };
(${bot})();`;
  const u = URL.createObjectURL(new Blob([s], { type: 'text/javascript' }));
  await import(u); URL.revokeObjectURL(u); return window.__BT;
}

// 아래 함수는 문자열로 바뀌어 game.js 안에서 실행된다.
function bot() {
  // every: 판단 간격(초), top: 자리 상위 몇 %에서 고르는지, spell: 마법을 쓸 확률, up: 강화를 고를 확률
  const SKILL = {
    good: { every: 1.5, top: .15, spell: 1, up: .55, mix: ['archer', 'mage', 'cannon', 'frost', 'archer', 'mage', 'cannon', 'mage', 'archer', 'cannon', 'frost', 'mage'] },
    normal: { every: 4, top: .5, spell: .5, up: .45 },
    casual: { every: 7, top: 1, spell: .2, up: .3 },
  };
  const rs = Math.random;
  function play(st, skill, seed) {
    const K = SKILL[skill], r = rng(seed * 7919 + st * 131), log = { leak: {} }; Math.random = rng(seed * 104729 + st);
    try {
      newGame(st - 1); state = 'play';
      const cover = (p, R) => { let n = 0; for (let i = 0; i <= PATH.n; i += 2) if (Math.hypot(PATH.x[i] - p.x, PATH.z[i] - p.z) < R) n++; return n; };
      const order = PADS.map(p => [p, cover(p, 7)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
      const types = openTowers(); let want = null, t = 0, next = 0, lives = 20;
      const pick = () => {
        const free = order.filter(p => !p.tower), ups = G.towers.filter(x => x.lv < 2);
        if (ups.length && (!free.length || (G.towers.length >= 4 && r() < K.up))) { const u = skill === 'good' ? ups.sort((a, b) => order.indexOf(a.pad) - order.indexOf(b.pad))[0] : ups[(r() * ups.length) | 0]; return { u, c: TOWERS[u.type].lv[u.lv + 1].c }; }
        if (!free.length) return null;
        const ty = K.mix ? K.mix[G.towers.length % K.mix.length] : G.towers.length === 0 ? 'archer' : types[(r() * types.length) | 0];
        return { p: free[(r() * Math.max(1, Math.ceil(free.length * K.top))) | 0], ty, c: TOWERS[ty].lv[0].c };
      };
      while (!G.over && t < 3000) {
        if (t >= next) {
          next = t + K.every;
          for (let k = 0; k < (G.phase === 'ready' ? 20 : 1); k++) { want = want || pick(); if (!want || G.gold < want.c) break; if (want.u) upgrade(want.u); else build(want.p, want.ty); want = null; }
          if (G.phase === 'ready') startWave();
          for (const s of ['meteor', 'bolt']) if (G.cd[s] <= 0 && r() < K.spell) {
            const R = s === 'meteor' ? 3.6 : 5; let best = null, bv = 0;
            for (const e of G.enemies) { if (!e.alive || e.d < 8) continue; let v = 0; for (const o of G.enemies) if (o.alive && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < R) v += Math.min(o.hp, 300); v *= 1 + e.d / PATH.len; if (v > bv) { bv = v; best = e; } }
            if (best && bv > 350) castSpell(s, best.pos.clone().setY(0));
          }
        }
        sim(.034); t += .034;
        if (G.lives < lives) { log.leak[G.wave] = (log.leak[G.wave] || 0) + lives - G.lives; lives = G.lives; }
      }
      return { win: G.lives > 0 && G.over, lives: G.lives, wave: G.wave, of: G.waves.length, t: Math.round(t), towers: G.towers.length, ...log };
    } finally { Math.random = rs; }
  }
  function stat(st, skill, n) {
    const a = Array.from({ length: n }, (_, i) => play(st, skill, i + 1)), w = a.filter(x => x.win), leak = {};
    for (const x of a) for (const k in x.leak) leak[k] = (leak[k] || 0) + x.leak[k];
    const worst = Object.entries(leak).sort((p, q) => q[1] - p[1])[0];
    return { win: Math.round(w.length / n * 100), lives: +(a.reduce((s, x) => s + x.lives, 0) / n).toFixed(1), worst: worst ? 'w' + worst[0] + '/' + a[0].of : '-' };
  }
  // 스테이지별로 "승률%/평균 남은 생명/가장 많이 샌 웨이브"를 낸다.
  const table = (list, n = 20, skills = Object.keys(SKILL)) => list.map(st => st + ' | ' + skills.map(k => { const s = stat(st, k, n); return `${k} ${s.win}%/${s.lives}/${s.worst}`; }).join(' | ')).join('\n');
  window.__BT = { play, stat, table, STAGES, TOWERS, ENEMIES, WAVES, BOSSW, stars: () => SV.stars };
}
