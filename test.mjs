// Run: node test.mjs
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html = readFileSync(new URL('./game.html', import.meta.url), 'utf8');
const src = html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
assert.ok(!/document|window|location|localStorage|navigator/.test(src), 'logic script has no DOM access');
const G = {};
vm.runInNewContext(src + '\nObject.assign(G,{C,N,TIME,SLOW_TIME,TYPES,mulberry32,seedStr,parseSeed,buildRun,scoreRun,clampScore,tierFor,parseParams,challengeText,gotMeLine,runLink,shareText,xIntent});', { G, URLSearchParams });
const { C, N, TIME, SLOW_TIME, TYPES, mulberry32, seedStr, parseSeed, buildRun, scoreRun, clampScore, tierFor, parseParams, challengeText, gotMeLine, runLink, shareText, xIntent } = G;
const plain = x => JSON.parse(JSON.stringify(x)); // vm objects have another realm's prototypes
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const SEEDS = Array.from({ length: 3000 }, (_, i) => (Math.imul(i + 1, 2654435761) >>> 0));
const ids = run => run.map(x => x.id).join(',');
const WINS = new Set(C.types.map(x => x.win));

t('game constants: 12 relatives, 3 seconds, more-time mode', () => { assert.equal(N, 12); assert.equal(TIME, 3000); assert.ok(SLOW_TIME >= 2 * TIME); });

t('pool: >= 36 questions, every type has questions, ids unique', () => {
  assert.ok(C.questions.length >= 36, 'pool size ' + C.questions.length);
  assert.ok(C.types.length >= 6 && C.types.length <= 8);
  for (const ty of C.types) assert.ok(C.questions.filter(q => q.type === ty.id).length >= 3, ty.id + ' has few questions');
  assert.equal(new Set(C.questions.map(q => q.id)).size, C.questions.length);
  assert.equal(new Set(C.types.map(x => x.id)).size, C.types.length);
  assert.equal(WINS.size, C.types.length, 'each type wins with its own category');
});

t('every question has exactly one right dodge for its type, 3 different categories', () => {
  for (const q of C.questions) {
    assert.ok(TYPES[q.type], q.id + ': unknown type');
    assert.equal(q.dodges.length, 3, q.id);
    assert.equal(new Set(q.dodges.map(d => d.cat)).size, 3, q.id + ': repeated category');
    assert.equal(q.dodges.filter(d => d.cat === TYPES[q.type].win).length, 1, q.id + ': not exactly one right dodge');
    for (const d of q.dodges) assert.ok(WINS.has(d.cat), q.id + ': unknown category ' + d.cat);
    assert.ok(q.q && q.caught && q.dodges.every(d => d.text), q.id + ': empty text');
  }
});

t('dodge length is no tell: the right one is the longest or the shortest about a third of the time', () => {
  const where = { longest: 0, shortest: 0 }, perType = {};
  for (const q of C.questions) {
    const lens = q.dodges.map(d => d.text.length), r = lens[q.dodges.findIndex(d => d.cat === TYPES[q.type].win)];
    if (r === Math.max(...lens)) { where.longest++; perType[q.type] = (perType[q.type] || 0) + 1; }
    if (r === Math.min(...lens)) where.shortest++;
  }
  const lo = Math.floor(C.questions.length / 4), hi = Math.ceil(C.questions.length * 0.42);
  for (const [k, v] of Object.entries(where)) assert.ok(v >= lo && v <= hi, `right dodge is the ${k} in ${v} of ${C.questions.length}`);
  for (const [k, v] of Object.entries(perType)) assert.ok(v <= 3, `${k}: right dodge is the longest in ${v} questions`);
  // a bot that always taps the longest dodge should do no better than guessing
  let tot = 0; for (const s of SEEDS.slice(0, 1000)) for (const it of buildRun(s)) { const l = it.dodges.map(d => d.text.length); tot += l.indexOf(Math.max(...l)) === it.right; }
  assert.ok(tot / 1000 < 5.5, 'longest-dodge bot averages ' + (tot / 1000).toFixed(2) + '/12');
});

t('dodges never name a relative (the tell is the only clue)', () => {
  const titles = [...new Set(C.types.flatMap(x => [x.who.toLowerCase(), x.who.toLowerCase().split(' ')[0]]))].filter(w => !['neighbour'].includes(w));
  for (const q of C.questions) for (const d of q.dodges) for (const w of titles) assert.ok(!new RegExp('\\b' + w + '\\b', 'i').test(d.text), `${q.id}: dodge "${d.text}" names ${w}`);
});

t('types: tell, label, happy line, buffet line; uncles at least as many as aunties', () => {
  for (const ty of C.types) {
    assert.ok(ty.who && ty.label && ty.winHint && ty.happy && ty.tell.emoji && ty.tell.prop && ty.tell.aria, ty.id);
    assert.ok(['uncle', 'aunty'].includes(ty.side), ty.id + ' side');
    assert.ok(C.buffet.lines[ty.id], ty.id + ' has no buffet line');
  }
  assert.ok(C.types.filter(x => x.side === 'uncle').length >= C.types.filter(x => x.side === 'aunty').length);
});

t('mulberry32 is deterministic and in [0, 1)', () => {
  const a = mulberry32(42), b = mulberry32(42), xs = Array.from({ length: 1000 }, () => a());
  assert.deepEqual(xs, Array.from({ length: 1000 }, () => b()));
  assert.ok(xs.every(x => x >= 0 && x < 1));
  assert.notEqual(mulberry32(1)(), mulberry32(2)());
});

t('same seed gives the same run, different seeds differ', () => {
  for (const s of [0, 1, 42, 0xffffffff, 123456789]) assert.deepEqual(plain(buildRun(s)), plain(buildRun(s)));
  const seen = new Set(SEEDS.slice(0, 500).map(s => ids(buildRun(s))));
  assert.ok(seen.size >= 495, 'distinct runs from 500 seeds: ' + seen.size);
  assert.notEqual(ids(buildRun(1)), ids(buildRun(2)));
  // dodge order is seeded too
  const firstRight = SEEDS.slice(0, 300).map(s => buildRun(s)[0].right);
  for (const k of [0, 1, 2]) assert.ok(firstRight.filter(x => x === k).length > 60, 'right answer slot ' + k + ' is rare');
});

t('every run: 12 relatives, all types appear, no repeats, uncles >= aunties, no type twice in a row', () => {
  for (const s of SEEDS) {
    const run = buildRun(s);
    assert.equal(run.length, N);
    assert.equal(new Set(run.map(x => x.id)).size, N, 'repeated question, seed ' + s);
    assert.equal(new Set(run.map(x => x.type)).size, C.types.length, 'missing type, seed ' + s);
    const u = run.filter(x => TYPES[x.type].side === 'uncle').length;
    assert.ok(u >= N - u, `seed ${s}: ${u} uncles vs ${N - u} aunties`);
    for (let i = 1; i < N; i++) assert.notEqual(run[i].type, run[i - 1].type, `seed ${s}: same type twice in a row at ${i}`);
    for (const it of run) {
      assert.equal(it.dodges[it.right].cat, TYPES[it.type].win, `seed ${s}: right index points at the wrong dodge`);
      assert.equal(new Set(it.dodges.map(d => d.text)).size, 3);
    }
  }
});

t('scoring: right picks, timeouts, first relative who caught you', () => {
  const run = buildRun(7), all = run.map(x => x.right);
  assert.deepEqual(plain(scoreRun(run, all)), { score: 12, by: null });
  assert.deepEqual(plain(scoreRun(run, run.map(() => -1))), { score: 0, by: run[0].type });
  const p = all.slice(); p[4] = (p[4] + 1) % 3; p[9] = -1;
  assert.deepEqual(plain(scoreRun(run, p)), { score: 10, by: run[4].type });
  assert.equal(scoreRun(run, []).score, 0, 'missing picks count as caught');
});

t('tiers: boundaries cover 0..12 with no gaps, kind titles', () => {
  const want = { 0: 'Will be engaged by dessert', 4: 'Will be engaged by dessert', 5: 'Sangeet Survivor', 8: 'Sangeet Survivor', 9: 'Buffet Ninja', 11: 'Buffet Ninja', 12: 'Certified Rishta Escaper' };
  for (const [s, title] of Object.entries(want)) assert.equal(tierFor(+s).title, title, 'score ' + s);
  for (let s = 0; s <= N; s++) assert.equal(C.tiers.filter(x => s >= x.min && s <= x.max).length, 1, 'score ' + s + ' in exactly one tier');
  for (const junk of [-3, 99, NaN, 'abc', null, undefined, 4.6]) assert.ok(tierFor(junk).title, 'tier for ' + junk);
  assert.equal(tierFor(4.6).title, 'Sangeet Survivor');
  assert.equal(tierFor(99).title, 'Certified Rishta Escaper');
});

t('seed strings round trip and reject garbage', () => {
  for (const s of [0, 1, 35, 36, 999999, 0xffffffff]) assert.equal(parseSeed(seedStr(s)), s);
  assert.equal(seedStr(0xffffffff), '1z141z3');
  for (const bad of [null, undefined, '', '-1', '1.5', 'zzzzzzzz', '1z141z4', '<script>', ' 12', '12 ', 'é', '1_0', 12]) assert.equal(parseSeed(bad), null, 'parseSeed(' + bad + ')');
  assert.equal(parseSeed('ABC'), parseSeed('abc'));
});

t('url params: clamped, validated, never NaN', () => {
  assert.deepEqual(plain(parseParams('?r=abc&s=7&by=foodie')), { seed: parseInt('abc', 36), s: 7, by: 'foodie' });
  assert.deepEqual(plain(parseParams('')), { seed: null, s: null, by: null });
  assert.deepEqual(plain(parseParams('?r=abc&s=99&by=tech')), { seed: parseInt('abc', 36), s: 12, by: null }, '12/12 means nobody caught you');
  assert.deepEqual(plain(parseParams('?r=5&s=-4&by=TECH')), { seed: 5, s: 0, by: 'tech' });
  assert.deepEqual(plain(parseParams('?r=5&s=3.6&by=fufa')), { seed: 5, s: 4, by: null });
  // no valid seed means no "same run": the score and relative are dropped so no challenge shows
  for (const q of ['?s=5&by=foodie', '?r=zzzzzzzz&s=7&by=foodie', '?r=1z141z4&s=3.5&by=tech', '?r=&s=7', '?r=%%%&s=2&by=tech']) {
    assert.deepEqual(plain(parseParams(q)), { seed: null, s: null, by: null }, q);
    assert.equal(challengeText(parseParams(q)), '', q);
  }
  for (const q of ['?r=%%%&s=NaN&by=<script>', '?s=Infinity', '?s=1e999', '?s=&by=', '?r=' + 'z'.repeat(5000), '?by=__proto__&s=3', '?by=constructor&s=2', '?s=0x10', '%E0%A4%A&&==', '?r[]=1&s[]=2']) {
    const p = plain(parseParams(q));
    assert.ok(p.seed === null || Number.isInteger(p.seed), q);
    assert.ok(p.s === null || (Number.isInteger(p.s) && p.s >= 0 && p.s <= 12), q + ' s=' + p.s);
    assert.ok(p.by === null || TYPES[p.by], q);
    const ch = challengeText(p);
    assert.ok(!/NaN|undefined|null|\{/.test(ch), q + ': ' + ch);
  }
  assert.equal(parseParams('?r=5&by=__proto__&s=3').by, null);
});

t('challenge text', () => {
  assert.equal(challengeText({ s: 7, by: 'foodie' }), 'your cousin got caught by Fufa ji at 7/12. same run, beat it.');
  assert.equal(challengeText({ s: 3, by: null }), 'your cousin got 3/12. same run, beat it.');
  assert.equal(challengeText({ s: 12, by: null }), 'your cousin dodged all 12. same run, match it.');
  assert.equal(challengeText({ s: null, by: 'tech' }), '');
});

t('share text, got-me line, run link, X intent', () => {
  assert.equal(gotMeLine(9, 'foodie'), 'Fufa ji got me at 9/12');
  assert.equal(gotMeLine(12, null), 'nobody got me');
  assert.equal(shareText(9, 'foodie'), 'Buffet Ninja. Fufa ji got me at 9/12. can you survive the shaadi?');
  assert.equal(shareText(12, null), 'Certified Rishta Escaper. nobody got me. can you survive the shaadi?');
  assert.equal(shareText(2, 'planner'), 'Will be engaged by dessert. Tauji got me at 2/12. can you survive the shaadi?');
  const link = runLink('https://jyoti369.github.io/shaadi-survival/', 1234567, 9, 'foodie');
  assert.equal(link, 'https://jyoti369.github.io/shaadi-survival/?r=qglj&s=9&by=foodie');
  assert.deepEqual(plain(parseParams(new URL(link).search)), { seed: 1234567, s: 9, by: 'foodie' }, 'link round trips');
  assert.equal(runLink('https://x.test/', 5, 12, null), 'https://x.test/?r=5&s=12');
  const x = new URL(xIntent(shareText(9, 'foodie'), link));
  assert.equal(x.origin + x.pathname, 'https://x.com/intent/post');
  assert.equal(x.searchParams.get('text'), shareText(9, 'foodie'));
  assert.equal(x.searchParams.get('url'), link);
  assert.equal(x.searchParams.get('via'), 'debojyoti_0_o');
  assert.equal(x.searchParams.get('related'), 'debojyoti_0_o');
  for (let s = 0; s <= 12; s++) for (const by of [null, ...C.types.map(y => y.id)]) assert.ok(!/NaN|undefined|null/.test(shareText(s, by)));
});

t('copy rules on the shipped page', () => {
  for (const f of ['game.html', 'README.md', 'test.mjs', 'qa.mjs', 'build.sh', 'LICENSE']) {
    const s = readFileSync(new URL('./' + f, import.meta.url), 'utf8');
    assert.ok(!/[\u2013\u2014]/.test(s), f + ': no en/em dashes');
    assert.ok(!/\/Users\/|[\w.+-]+@[\w-]+\.(com|in|org)/i.test(s), f + ': no local path or email');
  }
  assert.ok(!/https?:\/\/(?!x\.com|github\.com|jyoti369\.github\.io|abacus\.jasoncameron\.dev)/.test(html.replace(/__SITE__/g, '')), 'no external hosts (fonts, cdns)');
  assert.ok(html.includes('via=debojyoti_0_o&related=debojyoti_0_o') && html.includes('https://github.com/jyoti369/shaadi-survival') && html.includes('https://x.com/debojyoti_0_o'));
  assert.ok(html.includes('jyoti369-shaadi-survival/runs') && html.includes('/github\\.io$/.test(location.hostname) && !navigator.webdriver'));
  assert.ok(html.includes('__SITE__og.png') && html.includes('summary_large_image'));
  assert.deepEqual(html.match(/\b(acha|acchi|achi)\b/gi) || [], [], 'one spelling: achha / achhi');
});
console.log(`all ${n} test groups passed`);
if (existsSync(new URL('./local-checks.mjs', import.meta.url))) await import('./local-checks.mjs');
