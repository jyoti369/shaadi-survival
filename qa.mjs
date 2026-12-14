// Browser QA. Serve dist/ first and set URL=... (default http://localhost:8781/). Run: PW=<playwright path> node qa.mjs
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PW || 'playwright');
const URL = process.env.URL || 'http://localhost:8781/'; mkdirSync('qa-shots', { recursive: true });
const errors = []; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const b = await chromium.launch();

async function open(opts, tag, path = '', init) {
  const ctx = await b.newContext(opts); if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  p.on('console', m => m.type() === 'error' && errors.push(tag + ': ' + m.text()));
  p.on('pageerror', e => errors.push(tag + ': ' + e.message));
  p.on('request', r => { if (r.url().includes('abacus')) errors.push(tag + ': bot hit the counter ' + r.url()); });
  await p.goto(URL + path); await p.waitForTimeout(150);
  return { ctx, p };
}
const noHScroll = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const bad = p => p.evaluate(() => /NaN|undefined|Infinity|null|\{who\}|\{s\}|\{n\}/.test(document.body.innerText));
// visible controls at least 44px tall and wide (apple hig)
const smallTargets = p => p.evaluate(() => [...document.querySelectorAll('button, .btn, summary, a, label')].filter(e => e.offsetParent && (e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44)).map(e => e.id || e.textContent.trim().slice(0, 20)));
const seedOf = p => new globalThis.URL(p.url()).searchParams.get('r');
const plan = (p, seed) => p.evaluate(s => buildRun(parseSeed(s)).map(x => ({ id: x.id, type: x.type, right: x.right, who: TYPES[x.type].who })), seed);
const waitAsk = (p, i, timeout = 15000) => p.waitForFunction(i => document.querySelector('#rel').dataset.i === String(i) && !document.querySelector('#dodges button').disabled, i, { timeout });
const qid = p => p.getAttribute('#rel', 'data-qid');
const visible = (p, s) => p.isVisible(s);
// plays a whole run: choose(i, item) returns the dodge index to tap, 'key' to press it, or null to let the timer run out
async function play(p, choose, { key = false, from = 0 } = {}) {
  const pl = await plan(p, seedOf(p)); let match = true;
  for (let i = from; i < 12; i++) {
    await waitAsk(p, i);
    if (await qid(p) !== pl[i].id) match = false;
    const k = choose(i, pl[i]);
    if (k === null) continue;
    if (key) await p.keyboard.press(String(k + 1)); else await p.locator('#dodges button').nth(k).click();
  }
  await p.waitForSelector('#end:not([hidden])', { timeout: 70000 });
  return { pl, match };
}
const right = (i, x) => x.right;

const DEVICES = [
  [{ viewport: { width: 1280, height: 800 } }, 'desktop'],
  [{ ...devices['Pixel 7'] }, 'pixel7'],
  [{ ...devices['iPhone 13'] }, 'iphone13'],
  [{ ...devices['iPhone SE'], viewport: { width: 375, height: 667 } }, 'iphoneSE'],
  [{ ...devices['iPhone SE'], viewport: { width: 320, height: 568 } }, 'phone320'],
];
for (const [opts, tag] of DEVICES) {
  // title
  const { ctx, p } = await open(opts, tag);
  ok(await p.textContent('h1') === 'shaadi survival' && (await p.textContent('#hook')).startsWith("you're at a family wedding"), `${tag}: title and hook`);
  ok(await visible(p, '#start') && !(await visible(p, '#challenge')), `${tag}: start button, no challenge without params`);
  ok(await noHScroll(p), `${tag}: title, no horizontal scroll`);
  { const st = await smallTargets(p); ok(st.length === 0, `${tag}: title tap targets >= 44px (${st.join(', ')})`); }
  await p.click('summary');
  ok(await p.locator('#sheet li').count() === 8, `${tag}: cheat sheet lists 8 relatives`);
  await p.screenshot({ path: `qa-shots/${tag}-1-title.png`, fullPage: true });

  // play: the right-dodge bot (desktop uses the keyboard)
  await p.click('#start');
  ok(/^[0-9a-z]{1,7}$/.test(seedOf(p) || ''), `${tag}: start puts the seed in the url (${seedOf(p)})`);
  await waitAsk(p, 0);
  ok(await noHScroll(p), `${tag}: play, no horizontal scroll`);
  { const st = await smallTargets(p); ok(st.length === 0, `${tag}: play tap targets >= 44px (${st.join(', ')})`); }
  { const r = await p.evaluate(() => [document.querySelector('#dodges button:last-child').getBoundingClientRect().bottom, innerHeight]); ok(r[0] <= r[1], `${tag}: all 3 dodges fit on one screen (bottom ${Math.round(r[0])} of ${r[1]})`); }
  ok(await p.getAttribute('#avatar', 'aria-label') !== null && (await p.textContent('#relName')).length > 2, `${tag}: relative has a tell with an accessible label`);
  await p.screenshot({ path: `qa-shots/${tag}-2-play.png` });
  const firstSeed = seedOf(p);
  const r1 = await play(p, right, { key: tag === 'desktop' });
  ok(r1.match, `${tag}: page shows the same 12 relatives as buildRun(seed)`);
  ok(await p.textContent('#tier') === 'Certified Rishta Escaper' && await p.textContent('#score') === '12/12' && await p.textContent('#gotme') === 'nobody got me', `${tag}: right-dodge bot gets 12/12 (${await p.textContent('#score')}${tag === 'desktop' ? ', keyboard' : ''})`);
  ok(await p.locator('#bLines li').count() === 8, `${tag}: buffet has a line from every relative`);
  { const x = new globalThis.URL(await p.getAttribute('#xpost', 'href')), u = new globalThis.URL(x.searchParams.get('url'));
    ok(x.origin + x.pathname === 'https://x.com/intent/post' && x.searchParams.get('via') === 'debojyoti_0_o' && x.searchParams.get('related') === 'debojyoti_0_o', `${tag}: share link has via=debojyoti_0_o`);
    ok(u.searchParams.get('r') === firstSeed && u.searchParams.get('s') === '12' && !u.searchParams.has('by') && x.searchParams.get('text').includes('nobody got me'), `${tag}: share url carries the run (${u.search})`); }
  ok(await noHScroll(p) && !(await bad(p)), `${tag}: end screen, no horizontal scroll, no NaN/undefined`);
  { const st = await smallTargets(p); ok(st.length === 0, `${tag}: end tap targets >= 44px (${st.join(', ')})`); }
  await p.screenshot({ path: `qa-shots/${tag}-3-end.png`, fullPage: true });

  // same run again, then a new run
  await p.click('#again'); await waitAsk(p, 0);
  ok(seedOf(p) === firstSeed && await qid(p) === r1.pl[0].id, `${tag}: same run again keeps the seed`);
  await p.reload(); await p.waitForTimeout(150);
  ok(await visible(p, '#start') && seedOf(p) === firstSeed && (await p.textContent('#best')) === 'your best: 12/12', `${tag}: reload mid-run goes back to the start screen with the same seed and best score`);
  await p.click('#start'); await waitAsk(p, 0);
  ok(await qid(p) === r1.pl[0].id, `${tag}: after reload the run starts again from the same first relative`);
  { const a = await p.evaluate(() => [document.querySelector('#say').textContent, document.querySelector('#q').textContent, document.activeElement === document.querySelector('#dodges button'), document.querySelector('#say').getAttribute('aria-live'), document.querySelector('#fb').getAttribute('aria-live')]);
    ok(a[0].includes(' asks: ') && a[0].endsWith(a[1]) && a[2] && a[3] === 'polite' && a[4] === null, `${tag}: screen reader hears the question ("${a[0]}"), focus on the first dodge`); }
  // wrong-pick bot: the kind line and the tip must stay on screen for every relative
  let worst = -1e9;
  for (let i = 0; i < 12; i++) {
    await waitAsk(p, i);
    await p.locator('#dodges button').nth((r1.pl[i].right + 1) % 3).click();
    await p.waitForSelector('#fb .no');
    const r = await p.evaluate(() => [document.querySelector('#fb').getBoundingClientRect().bottom - innerHeight, document.querySelector('#say').textContent, document.querySelector('#fb').textContent]);
    worst = Math.max(worst, r[0]);
    if (i === 0) { ok(r[1] === `${r1.pl[0].who} caught you.` && r[2].includes('tip:'), `${tag}: wrong pick announces only the short head line ("${r[1]}")`); await p.screenshot({ path: `qa-shots/${tag}-2b-wrong.png` }); }
  }
  ok(worst <= 0, `${tag}: wrong-pick feedback fits on screen for all 12 relatives (worst overflow ${Math.round(worst)}px)`);
  await p.waitForSelector('#end:not([hidden])', { timeout: 15000 });
  ok(await p.textContent('#score') === '0/12' && await p.evaluate(() => document.activeElement.id) === 'tier', `${tag}: end screen takes focus on the result (${await p.evaluate(() => document.activeElement.id)})`);
  await p.click('#newRun'); await waitAsk(p, 0);
  ok(seedOf(p) !== firstSeed, `${tag}: new run gets a new seed (${firstSeed} -> ${seedOf(p)})`);
  ok(errors.length === 0, `${tag}: no console errors so far` + (errors.length ? ': ' + errors.join(' | ') : ''));
  await ctx.close();

  // challenge link: same seed, same first relative, challenge text
  const a = await open(opts, tag + '-link', '?r=abc12&s=7&by=foodie');
  ok(await a.p.textContent('#challenge') === 'your cousin got caught by Fufa ji at 7/12. same run, beat it.', `${tag}: challenge line from ?r=&s=&by=`);
  await a.p.click('#start'); await waitAsk(a.p, 0);
  const want = await a.p.evaluate(() => buildRun(parseSeed('abc12'))[0].id);
  const bb = await open(opts, tag + '-link2', '?r=abc12');
  await bb.p.click('#start'); await waitAsk(bb.p, 0);
  ok(await qid(a.p) === want && await qid(bb.p) === want, `${tag}: ?r seed link reproduces the same first relative (${want})`);
  await a.ctx.close(); await bb.ctx.close();

  // a score with no valid seed is not a challenge, and the stale s/by leave the url on start
  for (const q of ['?s=7&by=foodie', '?r=zzzzzzzz&s=7&by=foodie', '?r=1z141z4&s=3.5&by=tech']) {
    const c = await open(opts, tag + '-noseed', q);
    const hid = await c.p.evaluate(() => document.querySelector('#challenge').hidden);
    await c.p.click('#start'); await waitAsk(c.p, 0);
    const u = new globalThis.URL(c.p.url());
    ok(hid && !u.searchParams.has('s') && !u.searchParams.has('by') && /^[0-9a-z]{1,7}$/.test(u.searchParams.get('r')), `${tag}: ${q} shows no "same run" promise and plays a clean new seed (${u.search})`);
    await c.ctx.close();
  }

  // garbage url
  const g = await open(opts, tag + '-garbage', '?r=%%%&s=NaN&by=%3Cscript%3Ealert(1)%3C/script%3E&r=zzzzzzzzzz&s=1e999&by=__proto__&' + 'x'.repeat(2000));
  ok(!(await bad(g.p)) && await noHScroll(g.p), `${tag}: garbage url renders without NaN/undefined`);
  { const c = await g.p.evaluate(() => [document.querySelector('#challenge').hidden, document.querySelector('#challenge').textContent]); ok(c[0] || c[1] === 'your cousin got 0/12. same run, beat it.', `${tag}: garbage challenge is hidden or clamped (${c[1]})`); }
  await g.p.click('#start'); await waitAsk(g.p, 0);
  ok(/^[0-9a-z]{1,7}$/.test(seedOf(g.p)) && !(await bad(g.p)), `${tag}: garbage url still plays with a fresh seed (${seedOf(g.p)})`);
  await g.p.screenshot({ path: `qa-shots/${tag}-4-garbage.png` });
  await g.ctx.close();
}

// desktop extras: a wrong pick names who got you, timer, timeout bot, reduced motion, share and copy
{
  const shared = () => { window.__shared = null; navigator.canShare = () => true; navigator.share = async d => { window.__shared = { n: d.files.length, name: d.files[0].name, type: d.files[0].type, size: d.files[0].size, url: d.url, text: d.text }; }; };
  const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } }, 'desktop-share', '?r=k9', shared);
  await p.click('#start');
  const { pl } = await play(p, (i, x) => i === 3 ? (x.right + 1) % 3 : x.right);
  const who = pl[3].who;
  ok(await p.textContent('#gotme') === `${who} got me at 11/12` && await p.textContent('#tier') === 'Buffet Ninja', `desktop: one wrong pick shows "${await p.textContent('#gotme')}"`);
  { const u = new globalThis.URL(new globalThis.URL(await p.getAttribute('#xpost', 'href')).searchParams.get('url')); ok(u.search === `?r=k9&s=11&by=${pl[3].type}`, `desktop: run link names the relative (${u.search})`); }
  await p.click('#shareCard'); await p.waitForFunction(() => window.__shared, null, { timeout: 5000 }).catch(() => {});
  const s = await p.evaluate(() => window.__shared);
  ok(s && s.n === 1 && s.type === 'image/png' && s.size > 20000 && s.url.includes('?r=k9&s=11'), `desktop: share button hands a PNG to navigator.share (${JSON.stringify(s)})`);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.click('#copy'); await p.waitForTimeout(150);
  ok((await p.textContent('#msg')).startsWith('link copied') && (await p.evaluate(() => navigator.clipboard.readText())).endsWith(`?r=k9&s=11&by=${pl[3].type}`), `desktop: send this run to a cousin copies the link`);
  await ctx.close();
}
{
  // no navigator.share: the card downloads as a 1080x1350 PNG
  const { ctx, p } = await open({ ...devices['Pixel 7'], acceptDownloads: true }, 'pixel7-download', '?r=k9', () => { delete Navigator.prototype.share; delete Navigator.prototype.canShare; });
  await p.click('#start'); await play(p, right);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.click('#shareCard')]);
  await dl.saveAs('qa-shots/card.png');
  const png = readFileSync('qa-shots/card.png');
  ok(dl.suggestedFilename() === 'shaadi-survival.png' && png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1350, `pixel7: share card downloads as a 1080x1350 PNG (${png.readUInt32BE(16)}x${png.readUInt32BE(20)}, ${png.length} bytes)`);
  await ctx.close();
}
{
  // timeout bot: never taps, timer runs out 12 times
  const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } }, 'desktop-timeout', '?r=t1');
  await p.click('#start'); await waitAsk(p, 0);
  const sx = () => p.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('#bar')).transform).a);
  await p.waitForTimeout(300); const s1 = await sx(); await p.waitForTimeout(1200); const s2 = await sx();
  ok(s1 > 0.75 && s1 < 1 && s2 < s1 - 0.25 && s2 > 0.2, `desktop: timer bar shrinks over 4s (${s1.toFixed(2)} -> ${s2.toFixed(2)})`);
  await p.waitForFunction(() => document.querySelector('#fb').textContent.startsWith('too slow'), null, { timeout: 4000 });
  ok((await p.textContent('#fb')).includes('tip:'), `desktop: timeout shows a kind line and a tip (${await p.textContent('#fb')})`);
  const t0 = Date.now(); const { pl } = await play(p, () => null, { from: 1 });
  ok(await p.textContent('#score') === '0/12' && await p.textContent('#gotme') === `${pl[0].who} got me at 0/12` && await p.textContent('#tier') === 'Will be engaged by dessert', `desktop: timeout bot ends at 0/12, caught by ${pl[0].who} (${Math.round((Date.now() - t0) / 1000) + 4}s run)`);
  await p.screenshot({ path: 'qa-shots/desktop-5-timeout-end.png', fullPage: true });
  await ctx.close();
}
{
  // more time: 8 s per relative, remembered across reloads
  const { ctx, p } = await open({ viewport: { width: 1280, height: 800 } }, 'desktop-slow', '?r=t1');
  await p.check('#slow'); await p.click('#start'); await waitAsk(p, 0);
  await p.waitForTimeout(5000);
  const still = await p.evaluate(() => [document.querySelector('#fb').textContent, new DOMMatrix(getComputedStyle(document.querySelector('#bar')).transform).a]);
  ok(still[0] === '' && still[1] > 0.2 && still[1] < 0.5, `desktop: more time keeps the relative waiting past 5 s (bar ${still[1].toFixed(2)})`);
  await p.reload(); await p.waitForTimeout(150);
  ok(await p.isChecked('#slow'), 'desktop: more time setting survives a reload');
  await ctx.close();
}
{
  const anim = p => p.evaluate(() => [getComputedStyle(document.querySelector('.lights i')).animationName, getComputedStyle(document.querySelector('#rel')).animationName]);
  const m = await open({ ...devices['iPhone 13'] }, 'motion');
  await m.p.click('#start'); await waitAsk(m.p, 0);
  const on = await anim(m.p); await m.ctx.close();
  const r = await open({ ...devices['iPhone 13'], reducedMotion: 'reduce' }, 'reduced');
  await r.p.click('#start'); await waitAsk(r.p, 0);
  const off = await anim(r.p);
  ok(on[0] === 'tw' && on[1] === 'pop' && off[0] === 'none' && off[1] === 'none', `prefers-reduced-motion stops the lights and card animations (${on} vs ${off})`);
  await r.ctx.close();
}
ok(errors.length === 0, 'no console errors / counter not hit by the bot' + (errors.length ? ': ' + errors.join(' | ') : ''));

// social card
{ const ctx = await b.newContext({ viewport: { width: 1200, height: 630 } }); const p = await ctx.newPage(); await p.goto(URL + '#og'); await p.waitForTimeout(300); await p.screenshot({ path: 'og.png' }); await ctx.close(); console.log('wrote og.png'); }
await b.close();
