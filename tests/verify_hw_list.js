require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/hw-list — 학생 → 숙제: 지금 하는 숙제가 위, 끝난 숙제는 접힘 (2026-12-06). 오늘은 수요일 2026-12-09 로 고정.
// 가짜 서버만 쓴다. 이름·책은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'hwlist') : path.join(__dirname, 'shots', 'hwlist');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const WED = '2026-12-09';
const at = ds => new Date(ds + 'T12:00:00+09:00');
const ln = (book, list) => list.map(([d, done]) => Object.assign({ date: d, book, unit: '' }, done ? { done: true, doneBy: 'student' } : {}));
const SID = 'hl-s1';
const rec = (id, title, lines) => ({ id, sid: SID, category: 'recur', type: 'recur', bookTitle: title, recurRule: 'custom', classId: 'hl-c1', date: lines[0][0], due: lines[lines.length - 1][0], schedule: ln(title, lines) });
const one = (id, title, date, due, done) => Object.assign({ id, sid: SID, category: 'other', type: 'other', bookTitle: title, range: 'p.1', date, due }, done ? { completedAt: done + 'T09:00:00.000Z' } : {});
const D = {
  students: [{ id: SID, name: '지어낸학생', grade: '초4', pin: '0001', fee: 0 }],
  classes: [{ id: 'hl-c1', name: '보기반 목록', active: true, days: ['월', '수', '금'], studentIds: [SID], crossSkip: false, autoHw: false, commonMaterials: {} }],
  global_textbooks: [],
  assignments: [
    // 지금 하는 숙제 셋 — 오늘 줄이 있는 것 · 밀린 줄이 있는 것 · 단건
    rec('hl-a1', '지어낸 매일 읽기', [['2026-12-02', 1], ['2026-12-04', 1], ['2026-12-07', 1], ['2026-12-09'], ['2026-12-11'], ['2026-12-14'], ['2026-12-16']]),
    rec('hl-a2', '지어낸 주말 듣기', [['2026-11-28', 1], ['2026-11-29', 1], ['2026-12-05'], ['2026-12-06', 1], ['2026-12-12'], ['2026-12-13']]),
    one('hl-a3', '지어낸 프린트', '2026-12-08', '2026-12-11'),
    // 끝난 단건 셋
    one('hl-f1', '지어낸 끝난 하나', '2026-11-15', '2026-11-20', '2026-11-20'),
    one('hl-f2', '지어낸 끝난 둘', '2026-11-28', '2026-12-01', '2026-12-01'),
    one('hl-f3', '지어낸 끝난 셋', '2026-11-20', '2026-11-25', '2026-11-25'),
    // 줄을 다 끝낸 반복 숙제 둘
    rec('hl-r1', '지어낸 끝난 반복', [['2026-11-30', 1], ['2026-12-03', 1]]),
    rec('hl-r2', '지어낸 오래된 반복', [['2026-11-03', 1], ['2026-11-10', 1]]),
  ],
  lessons: [], tests: [], readings: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], textbooks: [], messages: [], counsels: [],
};
const writes = { by: {}, n: 0 };
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    try { const b = JSON.parse(req.postData() || 'null'); if (b) { writes.n++; writes.by[t] = (writes.by[t] || 0) + 1;
      (Array.isArray(b) ? b : [b]).forEach(row => { const c = row && (row.data || row); if (!c || !c.id || !D[t]) return; const i = D[t].findIndex(x => x.id === c.id); if (i >= 0) D[t][i] = JSON.parse(JSON.stringify(c)); else D[t].push(c); }); } } catch (e) { }
    return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  }
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = D[tb] || [];
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  const idq = u.searchParams.get('id'); if (idq && /^eq\./.test(idq)) rows = rows.filter(x => x.id === idq.slice(3));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}
const resetW = () => { writes.n = 0; writes.by = {}; };
const MEASURE = ({ sel }) => {
  const roots = [...document.querySelectorAll(sel)]; if (!roots.length) return null;
  const vis = e => { const b = e.getBoundingClientRect(); if (!(b.width > 0 && b.height > 0)) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const all = roots.flatMap(root => [root, ...root.querySelectorAll('*')]).filter(vis);
  const shadow = all.filter(e => getComputedStyle(e).boxShadow !== 'none').length;
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}]/u;
  const emoji = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && EMO.test(n.textContent))).map(e => e.textContent.trim().slice(0, 12));
  const odd = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !['400', '600'].includes(getComputedStyle(e).fontWeight)).map(e => getComputedStyle(e).fontWeight + ' ' + e.textContent.trim().slice(0, 12));
  const small = all.filter(e => (e.tagName === 'BUTTON' || e.tagName === 'SELECT') && (e.getBoundingClientRect().height < 32 || e.getBoundingClientRect().width < 32)).map(e => e.tagName + ' ' + (e.textContent || '').trim().slice(0, 12) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  const side = all.filter(e => { const cs = getComputedStyle(e); const w = ['Left', 'Right', 'Top', 'Bottom'].map(s => cs['border' + s + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + s + 'Width']) || 0); const mx = Math.max(...w); return mx >= 2 && w.filter(x => x === mx).length === 1 && w.filter(x => x > 0).length <= 2; }).map(e => e.className);
  return { shadow, emoji, odd, small, side };
};
const judge = (name, m) => ok(name + ' — 그림자 0 · 그림 문자 0 · 굵기 400·600 · 32px 미만 누름 자리 0 · 한쪽 굵은 선 0',
  m && m.shadow === 0 && !m.emoji.length && !m.odd.length && !m.small.length && !m.side.length,
  m ? ('그림자 ' + m.shadow + ' · 그림 문자 ' + m.emoji.join(',') + ' · 굵기 ' + m.odd.slice(0, 3).join(',') + ' · 작은 ' + m.small.slice(0, 3).join(',') + ' · 한쪽 ' + m.side.slice(0, 3).join(',')) : '없음');

async function mk(browser, vp, errs) {
  const ctx = await browser.newContext({ viewport: vp, locale: 'ko-KR' });
  await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', '2026-12');
    // 막음 장치의 가짜 토큰은 하루 뒤에 끝난다 — 날짜를 앞으로 고정하므로 그 토큰의 끝을 30일 뒤로 늘린다(값은 그대로)
    const a = JSON.parse(sessionStorage.getItem('pp_auth') || 'null'); if (a && a.access_token) sessionStorage.setItem('pp_auth', JSON.stringify(Object.assign(a, { expires_at: Date.now() + 30 * 864e5 }))); } catch (e) { } });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(at(WED));
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  page.on('dialog', d => d.dismiss().catch(() => { }));
  await page.route('**/rest/v1/**', serve);
  await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
  await page.waitForFunction(() => { const e = document.getElementById('s-teacher'); return e && getComputedStyle(e).display !== 'none'; }, null, { timeout: 30000 }).catch(() => { });
  await wait(1500);
  return { ctx, page };
}
const openHw = page => page.evaluate(async sid => { openStuPanelTab(sid, 'sp-hw'); await new Promise(r => setTimeout(r, 700)); swSpTab('sp-hw'); await new Promise(r => setTimeout(r, 300)); }, SID);
const nowIds = page => page.evaluate(() => [...document.querySelectorAll('#sp-hw .sp-hw-now .sp-hw-now-row')].map(r => r.id.replace('asgn-row-', '')));

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const { ctx, page } = await mk(browser, { width: 1440, height: 1000 }, errs);
  ok('오늘이 수요일 2026-12-09 로 고정', (await page.evaluate(() => ppToday())) === WED);
  await openHw(page);

  console.log('\n[1] 순서와 나눔');
  const s1 = await page.evaluate(() => {
    const secs = [...document.querySelectorAll('#sp-hw > section, #sp-hw > div')].filter(e => e.getBoundingClientRect().height > 0 || e.tagName === 'SECTION');
    const order = secs.map(e => e.classList.contains('sp-hw-now') ? 'now' : e.classList.contains('sp-hw-addrow') ? 'add' : e.classList.contains('sp-asgn-form') ? 'form' : e.classList.contains('sp-hw-fin') ? 'fin' : /도장/.test(e.textContent) ? 'chal' : (e.id || e.className || '?'));
    const fin = document.querySelector('#sp-hw .sp-hw-fin');
    return { order, head: (document.querySelector('#sp-hw .sp-hw-now .pl-sec-aux') || {}).textContent || '',
      finHead: fin ? fin.querySelector('.pl-fold-btn').textContent.replace(/\s+/g, ' ').trim() : '', finHidden: fin ? fin.querySelector('.sp-hw-fin-b').getBoundingClientRect().height === 0 : null,
      form: getComputedStyle(document.querySelector('#sp-hw .sp-asgn-form')).display };
  });
  const ids0 = await nowIds(page);
  ok("'지금 하는 숙제' 3줄 (끝난 5건은 들어오지 않는다)", ids0.length === 3 && ids0.every(i => /^hl-a/.test(i)), ids0.join(','));
  ok("머리 오른쪽 '3개 · 오늘 할 것 1 · 밀린 것 1'", s1.head.trim() === '3개 · 오늘 할 것 1 · 밀린 것 1', s1.head);
  ok("차례 — 지금 하는 숙제 → [+ 숙제 내기] → (입력 칸) → 숙제 도장 챌린지 → 끝난 숙제", (() => { const o = s1.order.filter(x => ['now', 'add', 'form', 'chal', 'fin'].includes(x)); return o.join(',') === 'now,add,form,chal,fin' || o.join(',') === 'now,add,form,fin'; })(), s1.order.join(','));
  ok("입력 칸은 처음에 접혀 있다", s1.form === 'none', s1.form);
  ok("'끝난 숙제 5건' — 접혀 있다", /끝난 숙제\s*5건/.test(s1.finHead) && s1.finHidden === true, s1.finHead + ' / ' + s1.finHidden);
  ok('밀린 숙제(12/5 안 함)가 맨 위 → 오늘 줄 숙제 → 다음 줄이 가까운 숙제', ids0.join(',') === 'hl-a2,hl-a1,hl-a3', ids0.join(','));
  const r2 = await page.evaluate(() => { const r = document.getElementById('asgn-row-hl-a2'); return { t: r.innerText.replace(/\s+/g, ' '), cb: !!r.querySelector('.pl-cb') }; });
  ok("밀린 숙제 줄에 '밀린 것 1 — 12/5 토' · '다음 12/12 토' · '3/6' · 네모 없음", /밀린 것 1 — 12\/5 토/.test(r2.t) && /다음 12\/12 토/.test(r2.t) && /3\/6/.test(r2.t) && !r2.cb, r2.t);
  const r1 = await page.evaluate(() => { const r = document.getElementById('asgn-row-hl-a1'); const cb = r.querySelector('.pl-cb'); return { t: r.innerText.replace(/\s+/g, ' '), cb: cb ? cb.getAttribute('aria-label') : '', dots: !!r.querySelector('.hdp-dots'), bar: !!r.querySelector('.pl-bar'), edit: /수정/.test(r.textContent), more: !!r.querySelector('.pl-more') }; });
  ok("오늘 줄이 있는 숙제 — '오늘' · '3/7' · 요일 점 · 진행 막대 · 네모 '오늘 줄 완료' · [수정] · ⋯", /오늘/.test(r1.t) && /3\/7/.test(r1.t) && r1.dots && r1.bar && r1.cb === '오늘 줄 완료' && r1.edit && r1.more, JSON.stringify(r1));
  const r3 = await page.evaluate(() => { const r = document.getElementById('asgn-row-hl-a3'); return { t: r.innerText.replace(/\s+/g, ' '), cb: !!r.querySelector('.pl-cb') }; });
  ok('단건 숙제는 완료 네모를 그대로 둔다', r3.cb && /0\/1/.test(r3.t), r3.t);

  console.log('\n[2] 끝난 숙제 — 펼치면 끝난 날 최근 순');
  await page.evaluate(async () => { document.querySelector('#sp-hw .sp-hw-fin .pl-fold-btn').click(); await new Promise(r => setTimeout(r, 400)); });
  const fin = await page.evaluate(() => [...document.querySelectorAll('#sp-hw .sp-asg-done')].map(r => ({ id: r.id.replace('asgn-row-', ''), t: r.innerText.replace(/\s+/g, ' ').trim() })));
  ok('5줄 · 끝난 날 최근 순 (12/3 반복 → 12/1 → 11/25 → 11/20 → 11/10 반복)', fin.map(x => x.id).join(',') === 'hl-r1,hl-f2,hl-f3,hl-f1,hl-r2', fin.map(x => x.id).join(','));
  ok("한 줄 — 이름 · 기간 · '2/2' · 끝난 날", /지어낸 끝난 반복 · 11\/30 ~ 12\/3 · 2\/2 · 끝난 날 12\/3/.test((fin[0] || {}).t || ''), (fin[0] || {}).t);
  const hov = await page.evaluate(() => { const r = document.querySelector('#sp-hw .sp-asg-done .sp-done-act'); return getComputedStyle(r).opacity; });
  await page.hover('#asgn-row-hl-f2'); await wait(200);
  const hov2 = await page.evaluate(() => getComputedStyle(document.querySelector('#asgn-row-hl-f2 .sp-done-act')).opacity);
  ok('[수정] · ⋯ 는 줄에 올렸을 때 보인다', hov === '0' && hov2 === '1', hov + ' → ' + hov2);
  await page.screenshot({ path: path.join(OUT, 'hw_1440.png') });
  judge("'지금 하는 숙제' · [+ 숙제 내기] · '끝난 숙제'", await page.evaluate(MEASURE, { sel: '#sp-hw .sp-hw-now, #sp-hw .sp-hw-addrow, #sp-hw .sp-hw-fin' }));

  console.log('\n[3] 오늘 줄 완료 네모');
  const before = await page.evaluate(() => JSON.stringify(_cache.assignments.find(x => x.id === 'hl-a1').schedule.filter(s => s.date !== '2026-12-09')));
  resetW();
  await page.click('#asgn-row-hl-a1 .pl-cb'); await wait(800);
  const after = await page.evaluate(() => { const a = _cache.assignments.find(x => x.id === 'hl-a1'); return { today: !!(a.schedule.find(s => s.date === '2026-12-09') || {}).done, rest: JSON.stringify(a.schedule.filter(s => s.date !== '2026-12-09')) }; });
  ok('오늘 줄만 완료 · 다른 줄은 그대로 · 쓰기 1건', after.today && after.rest === before && writes.n === 1 && writes.by.assignments === 1, JSON.stringify(writes.by));
  await openHw(page);
  const noCb = await page.evaluate(() => !document.querySelector('#asgn-row-hl-a2 .pl-cb'));
  ok('오늘 줄이 없는 숙제엔 네모가 없다', noCb);

  console.log('\n[4] 1440×1000 — 지금 하는 숙제가 스크롤 없이 다 보인다');
  await page.evaluate(() => { const p = document.getElementById('sp-hw'); let e = p; while (e) { if (e.scrollTop) e.scrollTop = 0; e = e.parentElement; } window.scrollTo(0, 0); });
  const vis = await page.evaluate(() => [...document.querySelectorAll('#sp-hw .sp-hw-now .sp-hw-now-row')].map(r => {
    const b = r.getBoundingClientRect(); let e = r.parentElement, lo = 0, hi = innerHeight;
    while (e && e !== document.body) { const cs = getComputedStyle(e); if (/(auto|scroll|hidden)/.test(cs.overflowY)) { const pb = e.getBoundingClientRect(); lo = Math.max(lo, pb.top); hi = Math.min(hi, pb.bottom); } e = e.parentElement; }
    return { id: r.id, top: Math.round(b.top), bottom: Math.round(b.bottom), lo: Math.round(lo), hi: Math.round(hi), ok: b.top >= lo - 1 && b.bottom <= hi + 1 && b.height > 0 };
  }));
  ok('세 줄 모두 화면 안', vis.length === 3 && vis.every(v => v.ok), JSON.stringify(vis));

  console.log('\n[5] 밀린 것 → 진도 캘린더의 그 날');
  await page.evaluate(async () => { document.querySelector('#asgn-row-hl-a2 .sp-hw-late').click(); await new Promise(r => setTimeout(r, 1200)); });
  const day = await page.evaluate(() => ({ sheet: (document.getElementById('pg-daysheet') || {}).innerText || '', tab: (document.querySelector('.tab-pane.active, .tp.active') || {}).id || '' }));
  ok("'밀린 것' 을 누르면 그 날(12/5) 창이 열린다", /12/.test(day.sheet) && /5/.test(day.sheet), day.sheet.replace(/\s+/g, ' ').slice(0, 80));
  await page.evaluate(() => { try { pgDaySheetClose(); } catch (e) { } });

  console.log('\n[6] [+ 숙제 내기]');
  await openHw(page);
  await page.click('#sp-hw-add-' + SID); await wait(300);
  const fo = await page.evaluate(sid => ({ d: getComputedStyle(document.getElementById('sp-hw-form-' + sid)).display, ex: document.getElementById('sp-hw-add-' + sid).getAttribute('aria-expanded') }), SID);
  ok('누르면 입력 칸이 펼쳐진다', fo.d !== 'none' && fo.ex === 'true', JSON.stringify(fo));
  await page.fill('#asgn-book-' + SID, '지어낸 새 숙제'); await page.fill('#asgn-range-' + SID, 'p.3-4');
  resetW();
  await page.evaluate(async sid => { await saveStudentAssign(sid); await new Promise(r => setTimeout(r, 600)); }, SID);
  const ids1 = await nowIds(page);
  const nw = await page.evaluate(() => (_cache.assignments.find(x => x.bookTitle === '지어낸 새 숙제') || {}).id || '');
  ok("새 숙제가 '지금 하는 숙제' 에 보인다 · 쓰기 1건 · 입력 칸은 다시 접힌다", nw && ids1.includes(nw) && writes.by.assignments === 1 && await page.evaluate(sid => getComputedStyle(document.getElementById('sp-hw-form-' + sid)).display === 'none', SID), ids1.join(','));

  console.log('\n[7] 숙제 탭 표 — 같은 순서 함수');
  const tab = await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 900)); renderAssignLive(); return [...document.querySelectorAll('#assign-live .al-row:not(.al-head)')].map(r => (/alFocus\('([^']+)'\)/.exec(r.getAttribute('onclick') || '') || [])[1]).filter(Boolean); });
  const ord = await page.evaluate(() => ppHwListOrder(DB.assigns().filter(a => !hwState(a).finished)).map(a => a.id));
  ok('숙제 탭 표의 진행 중 줄 = ppHwListOrder 순서 (밀린 것 맨 위)', tab.length >= 4 && tab.slice(0, ord.length).join(',') === ord.join(',') && tab[0] === 'hl-a2', tab.join(',') + ' / ' + ord.join(','));
  const wn = await page.evaluate(() => PP_WHATSNEW.some(w => w.title === '학생 → 숙제 — 지금 하는 숙제가 위에, 끝난 숙제는 접어 두었어요'));
  ok('PP_WHATSNEW 한 줄', wn);
  await ctx.close();

  console.log('\n[8] 390px');
  const m = await mk(browser, { width: 390, height: 844 }, errs);
  await openHw(m.page);
  await m.page.evaluate(async () => { const b = document.querySelector('#sp-hw .sp-hw-fin .pl-fold-btn'); if (b) b.click(); await new Promise(r => setTimeout(r, 400)); });
  const ov = await m.page.evaluate(() => { const hw = document.getElementById('sp-hw'); const rows = [...hw.querySelectorAll('.sp-hw-now-row, .sp-asg-done')].filter(r => r.getBoundingClientRect().right > innerWidth + 1).map(r => r.id);
    const R = hw.getBoundingClientRect().right; const wide = [...hw.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > R + 1 && e.getBoundingClientRect().width > 0).slice(0, 4).map(e => (e.className || e.tagName) + ':' + Math.round(e.getBoundingClientRect().right - R));
    return { doc: document.documentElement.scrollWidth, hw: hw.scrollWidth - hw.clientWidth, rows, wide, n: hw.querySelectorAll('.sp-hw-now-row').length }; });
  ok('390px — 옆으로 넘치지 않는다', ov.doc <= 390 && ov.hw <= 1 && !ov.rows.length && ov.n >= 3, JSON.stringify(ov));
  await m.page.screenshot({ path: path.join(OUT, 'hw_390.png'), fullPage: false });
  judge('390px 학생 → 숙제', await m.page.evaluate(MEASURE, { sel: '#sp-hw .sp-hw-now, #sp-hw .sp-hw-addrow, #sp-hw .sp-hw-fin' }));
  await m.ctx.close();

  ok('콘솔 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  await browser.close();
  console.log('\n통과 ' + pass.length + ' / 실패 ' + fail.length);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
