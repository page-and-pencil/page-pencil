require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// fix/pg-adjust — 진도 캘린더 조정 (2026-12-03)
//   [1] 리딩도 '이 날에서 빼기'(✕)가 먹는다 — 전엔 리딩 체인만 slotSkip 을 안 봐서 빼도 하나씩 들어왔다
//   [2] 한 과 더·덜 (c.dayUnits) — 숙제를 더(덜) 해 온 날 그 교재 과 수를 바꾸면 뒤 진도가 당겨지거나 밀린다
//   [3] 이 날 이 영역 수업 없음 (c.subjOff) — 그 영역 진도만 다음 수업일로, 다른 영역은 그대로
//   [4] 뒤 과를 앞당겨 고정하면 앞 과가 그 뒤로 밀리지 않는다 (같은 날에 함께)
//   [5] 목록 보기 — 앞으로 수업 10번을 줄로, −/+ 와 '수업 없음' 단추
// 가짜 서버만 쓴다. 실제 서버로는 한 건도 나가지 않는다. 이름·교재는 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'pgadjust') : path.join(__dirname, 'shots', 'pgadjust');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };

const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = ymd(new Date());
const shift = (ds, d) => { const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + d); return ymd(x); };
const DOWS = ['일', '월', '화', '수', '목', '금', '토'];
const U = n => Array.from({ length: n }, (_, i) => 'Unit ' + (i + 1));
const units = n => Object.fromEntries(U(n).map(u => [u, [{ word: 'barn', ko: '헛간' }]]));

const SNAP = {
  students: [{ id: 'pa-s1', name: '나봄', grade: '초4', cls: 'pa-c1', pin: '0001', fee: 0 }],
  classes: [{
    id: 'pa-c1', name: '보기반 다', active: true, days: DOWS.slice(), studentIds: ['pa-s1'], crossSkip: false, autoHw: false,
    commonMaterials: {
      reading: { book: '보기 리딩 2', unit: 'Unit 1', bookId: 'pa-tbR' },
      listening: { book: '보기 리스닝 2', unit: 'Unit 1', bookId: 'pa-tbL' },
    },
  }],
  global_textbooks: [
    { id: 'pa-tbR', type: 'textbook', title: '보기 리딩 2', category: '리딩', units: units(20) },
    { id: 'pa-tbL', type: 'textbook', title: '보기 리스닝 2', category: '리스닝', units: units(20) },
  ],
  lessons: [], assignments: [], tests: [], readings: [], logs: [], vocab_cards: [], library: [],
  notices: [], homeworks: [], textbooks: [], messages: [], counsels: [],
};
const writes = { by: {}, n: 0 };
function serve(route) {
  const req = route.request();
  const t = (new URL(req.url()).pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    writes.n++; writes.by[t] = (writes.by[t] || 0) + 1;
    return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  }
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  const rows = SNAP[tb] || [];
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00.000Z' }))) });
}
const MEASURE = ({ sel }) => {
  const root = document.querySelector(sel); if (!root) return null;
  const vis = e => { const b = e.getBoundingClientRect(); if (!(b.width > 0 && b.height > 0)) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const all = [root, ...root.querySelectorAll('*')].filter(vis);
  const shadow = all.filter(e => getComputedStyle(e).boxShadow !== 'none').length;
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}]/u;
  const emoji = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && EMO.test(n.textContent))).map(e => e.textContent.trim().slice(0, 12));
  const odd = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !['400', '600'].includes(getComputedStyle(e).fontWeight)).map(e => getComputedStyle(e).fontWeight + ' ' + e.textContent.trim().slice(0, 12));
  const small = all.filter(e => (e.tagName === 'BUTTON' || e.getAttribute('onclick') || e.tagName === 'SELECT') && (e.getBoundingClientRect().height < 32 || (e.tagName === 'BUTTON' && e.getBoundingClientRect().width < 32))).map(e => e.tagName + ' ' + (e.textContent || '').trim().slice(0, 12) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  const side = all.filter(e => { const cs = getComputedStyle(e); const w = ['Left', 'Right', 'Top', 'Bottom'].map(s => cs['border' + s + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + s + 'Width']) || 0); const mx = Math.max(...w); return mx >= 2 && w.filter(x => x === mx).length === 1 && w.filter(x => x > 0).length <= 2; }).map(e => e.className);
  return { shadow, emoji, odd, small, side };
};
const judge = (name, m) => ok(name + ' — 그림자 0 · 그림 문자 0 · 굵기 400·600 · 32px 미만 누름 자리 0 · 한쪽 굵은 선 0',
  m && m.shadow === 0 && !m.emoji.length && !m.odd.length && !m.small.length && !m.side.length,
  m ? ('그림자 ' + m.shadow + ' · 그림 문자 ' + m.emoji.join(',') + ' · 굵기 ' + m.odd.slice(0, 3).join(',') + ' · 작은 ' + m.small.slice(0, 3).join(',') + ' · 한쪽 ' + m.side.slice(0, 3).join(',')) : '없음');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const mk = async vp => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); } catch (e) { } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
    await wait(1300);
    return { ctx, page };
  };
  const D0 = today, D1 = shift(today, 1), D2 = shift(today, 2), D3 = shift(today, 3);

  console.log('\n[예정 계산 — 뺀 날 · 한 과 더 · 영역 쉬기 · 앞당김]');
  {
    const { ctx, page } = await mk();
    const r = await page.evaluate(({ D0, D1, D2, D3 }) => {
      const base = JSON.parse(JSON.stringify(DB.classes().find(x => x.id === 'pa-c1')));
      const at = (c, ds, tbId) => (_pgComposePlan('pa-c1', c, ds > D3 ? ds : D3).ghostBy[ds] || []).filter(g => g.tbId === tbId).map(g => g.unit.replace('Unit ', 'U'));
      const row = (c, tbId) => [D0, D1, D2, D3].map(d => at(c, d, tbId).join('+') || '-').join(' ');
      const out = {};
      out.base = { R: row(base, 'pa-tbR'), L: row(base, 'pa-tbL') };
      const sk = JSON.parse(JSON.stringify(base)); sk.slotSkip = { 'pa-tbR': [D1] };
      out.skipR = row(sk, 'pa-tbR');
      const du = JSON.parse(JSON.stringify(base)); du.dayUnits = { 'pa-tbR': { [D1]: 2 }, 'pa-tbL': { [D0]: 3 } };
      out.moreR = row(du, 'pa-tbR'); out.moreL = row(du, 'pa-tbL');
      const off = JSON.parse(JSON.stringify(base)); off.subjOff = { reading: [D1] };
      out.offR = row(off, 'pa-tbR'); out.offRL = row(off, 'pa-tbL');
      const offL = JSON.parse(JSON.stringify(base)); offL.subjOff = { listening: [D0] };
      out.offL = row(offL, 'pa-tbL'); out.offLR = row(offL, 'pa-tbR');
      const pin = JSON.parse(JSON.stringify(base)); pin.progressAnchors = { 'pa-tbR': { pins: [{ unit: 'Unit 3', date: D1 }] }, 'pa-tbL': { pins: [{ unit: 'Unit 3', date: D1 }] } };
      out.pinR = row(pin, 'pa-tbR'); out.pinL = row(pin, 'pa-tbL');
      const dn = { d0: _pgDayN(du, 'pa-tbR', D0), d1: _pgDayN(du, 'pa-tbR', D1), sk: _pgDayN(sk, 'pa-tbR', D1) };
      out.dn = dn;
      return out;
    }, { D0, D1, D2, D3 });
    ok('기본 — 리딩·리스닝 매 수업 1과', r.base.R === 'U1 U2 U3 U4' && r.base.L === 'U1 U2 U3 U4', JSON.stringify(r.base));
    ok("[1] 리딩도 '이 날에서 빼기'가 먹는다 — 그 날 비고 뒤가 한 칸씩 밀린다", r.skipR === 'U1 - U2 U3', r.skipR);
    ok('[2] 한 과 더 — 리딩 그 날 2과 · 뒤가 당겨진다', r.moreR === 'U1 U2+U3 U4 U5', r.moreR);
    ok('[2] 한 과 더 — 리스닝(일반 교재)도 그 날 3과', r.moreL === 'U1+U2+U3 U4 U5 U6', r.moreL);
    ok('[2] 과 수 읽기 — 기본 1 · 늘린 날 2 · 뺀 날 0', r.dn.d0 === 1 && r.dn.d1 === 2 && r.dn.sk === 0, JSON.stringify(r.dn));
    ok('[3] 이 날 리딩 수업 없음 — 리딩만 밀리고 리스닝은 그대로', r.offR === 'U1 - U2 U3' && r.offRL === 'U1 U2 U3 U4', r.offR + ' / ' + r.offRL);
    ok('[3] 이 날 리스닝 수업 없음 — 리스닝만 밀리고 리딩은 그대로', r.offL === '- U1 U2 U3' && r.offLR === 'U1 U2 U3 U4', r.offL + ' / ' + r.offLR);
    ok('[4] 뒤 과(U3)를 앞당겨 고정 — 앞 과(U2)가 뒤로 밀리지 않고 같은 날에 (리딩)', r.pinR === 'U1 U2+U3 U4 U5', r.pinR);
    ok('[4] 같은 규칙 — 리스닝(일반 교재)', r.pinL === 'U1 U2+U3 U4 U5', r.pinL);
    await ctx.close();
  }

  console.log('\n[화면 — 칩 메뉴 · 예정 편집 창 · 목록 보기]');
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    const tag = vp.width + 'px';
    const { ctx, page } = await mk(vp);
    writes.n = 0; writes.by = {};
    await page.evaluate(async () => {
      try { localStorage.setItem('pp_pgView', 'cal'); } catch (e) { }
      swTab('t-class'); await new Promise(r => setTimeout(r, 400));
      openClsDetail('pa-c1'); await new Promise(r => setTimeout(r, 500));
      _pgCalMonth = ppToday().slice(0, 7); renderClsLessons('pa-c1'); await new Promise(r => setTimeout(r, 600));
    });
    if (vp.width === 1440) {
      const menu = await page.evaluate(async (D1) => {
        const chip = [...document.querySelectorAll('.pg-cell[data-ds="' + D1 + '"] .pg-chip.ghost')].find(x => /U|Unit/.test(x.textContent) && x.getAttribute('oncontextmenu') && x.getAttribute('oncontextmenu').indexOf('pa-tbR') >= 0);
        if (!chip) return null;
        chip.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 }));
        await new Promise(r => setTimeout(r, 150));
        const items = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].map(b => b.textContent.replace(/\s+/g, ' ').trim());
        const plus = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(b => /한 과 더/.test(b.textContent));
        if (plus) plus.click();
        await new Promise(r => setTimeout(r, 600));
        const c = DB.classes().find(x => x.id === 'pa-c1');
        return { items, du: c.dayUnits, d1: [...document.querySelectorAll('.pg-cell[data-ds="' + D1 + '"] .pg-chip.ghost')].map(x => x.textContent.trim()) };
      }, D1);
      ok("칩 우클릭 메뉴 — '한 과 더' · '이 날 리딩 수업 없음' · '이 날 진도 조정'", menu && menu.items.some(t => /한 과 더/.test(t)) && menu.items.some(t => /이 날 리딩 수업 없음/.test(t)) && menu.items.some(t => /이 날 진도 조정/.test(t)), JSON.stringify(menu && menu.items));
      ok("'한 과 더' 를 누르면 그 날 리딩 2과로 저장 · 달력에 두 칩 · classes 쓰기 1건", menu && menu.du && menu.du['pa-tbR'] && menu.du['pa-tbR'][D1] === 2 && menu.d1.filter(t => /Unit 2|Unit 3/.test(t)).length >= 2 && writes.by.classes === 1, JSON.stringify({ du: menu && menu.du, d1: menu && menu.d1, w: writes.by }));
      // 예정 편집 창 — 이 날 진도 조정
      const plan = await page.evaluate(async (D1) => {
        openPgPlan('pa-c1', D1); await new Promise(r => setTimeout(r, 300));
        const el = document.querySelector('#pg-plan-cur .pg-adj');
        const n = el ? [...el.querySelectorAll('.pg-step-n')].map(x => x.textContent) : [];
        const offs = el ? [...el.querySelectorAll('.pg-off')].map(x => x.textContent) : [];
        // 리딩 − → 1과로
        const minus = el && [...el.querySelectorAll('.pg-adj-row')].find(rw => /리딩|보기 리딩/.test(rw.textContent));
        if (minus) minus.querySelector('.pg-step-b').click();
        await new Promise(r => setTimeout(r, 600));
        const c = DB.classes().find(x => x.id === 'pa-c1');
        const n2 = [...document.querySelectorAll('#pg-plan-cur .pg-adj .pg-step-n')].map(x => x.textContent);
        return { has: !!el, n, offs, after: c.dayUnits, n2 };
      }, D1);
      ok("예정 편집 창 맨 위 '이 날 진도 조정' — 교재별 −/+ 와 영역 '수업 있음' 단추", plan.has && plan.n.includes('2과') && plan.offs.some(t => /리딩/.test(t)) && plan.offs.some(t => /리스닝/.test(t)), JSON.stringify(plan));
      ok('− 를 누르면 2과 → 1과 (저장 값에서 지운다) · 창이 다시 그려진다', !(plan.after && plan.after['pa-tbR']) && plan.n2.includes('1과') && !plan.n2.includes('2과'), JSON.stringify(plan));
      await page.screenshot({ path: path.join(OUT, 'plan_' + tag + '.png') });
      judge('예정 편집 창 — 이 날 진도 조정', await page.evaluate(MEASURE, { sel: '#pg-plan-cur .pg-adj' }));
      await page.evaluate(() => closeM('m-pg-plan'));
    }
    // 목록 보기
    const L = await page.evaluate(async () => {
      pgViewSet('list', 'pa-c1'); await new Promise(r => setTimeout(r, 500));
      const card = document.querySelector('.pg-list-card');
      const rows = card ? [...card.querySelectorAll('.pg-li')] : [];
      return { card: !!card, rows: rows.length, first: rows[0] ? rows[0].innerText.replace(/\s+/g, ' ') : '', steps: card ? card.querySelectorAll('.pg-step').length : 0, sw: !!document.querySelector('.pg-list-card .pg-viewsw .pg-vw.on') };
    });
    if (vp.width === 1440) {
      ok("[5] 목록 보기 — 앞으로 수업 10번 · 날마다 교재 −/+ · '오늘' 표시 · 보기 전환 단추", L.card && L.rows === 10 && L.steps >= 20 && /오늘/.test(L.first) && L.sw, JSON.stringify(L).slice(0, 220));
      writes.n = 0; writes.by = {};
      const r = await page.evaluate(async () => {
        const row = document.querySelectorAll('.pg-list-card .pg-li')[1];
        const off = [...row.querySelectorAll('.pg-off')].find(b => /리딩/.test(b.textContent));
        off.click(); await new Promise(r => setTimeout(r, 600));
        const c = DB.classes().find(x => x.id === 'pa-c1');
        const row2 = document.querySelectorAll('.pg-list-card .pg-li')[1];
        return { so: c.subjOff, txt: row2.innerText.replace(/\s+/g, ' ') };
      });
      ok("[5] 목록에서 '리딩 수업 있음' → '수업 없음' — 저장되고 그 줄의 리딩이 '쉬어요'", r.so && r.so.reading && r.so.reading.length === 1 && /리딩 수업 없음/.test(r.txt) && writes.by.classes === 1, JSON.stringify(r).slice(0, 260));
    } else {
      ok('[5] 목록 보기 (' + tag + ')', L.card && L.rows === 10, JSON.stringify(L).slice(0, 160));
    }
    await page.evaluate(() => { const c = document.querySelector('.pg-list-card'); if (c) c.scrollIntoView(); });
    await page.screenshot({ path: path.join(OUT, 'list_' + tag + '.png') });
    judge('목록 보기 (' + tag + ')', await page.evaluate(MEASURE, { sel: '.pg-list-card .pg-list' }));
    judge('보기 전환 단추 (' + tag + ')', await page.evaluate(MEASURE, { sel: '.pg-list-card .pg-viewsw' }));
    ok('가로 넘침 없음 (' + tag + ')', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
    await page.evaluate(() => { try { localStorage.setItem('pp_pgView', 'cal'); } catch (e) { } });
    await ctx.close();
  }

  console.log('\n[진도 정돈 — 지난 조정 정리]');
  {
    const { ctx, page } = await mk();
    const r = await page.evaluate(() => {
      const c = JSON.parse(JSON.stringify(DB.classes().find(x => x.id === 'pa-c1')));
      const past = '2026-01-05', fut = '2099-01-05';
      c.dayUnits = { 'pa-tbR': { [past]: 2, [fut]: 3 } };
      c.subjOff = { reading: [past, fut] };
      const t = _pgTidyPlan(c);
      return { du: t.du, so: t.so, rm: t.rm };
    });
    ok("'진도 정돈' 이 지난 날짜의 과 수·영역 쉬기를 정리하고 앞날 것은 남긴다", JSON.stringify(r.du) === '{"pa-tbR":{"2099-01-05":3}}' && JSON.stringify(r.so) === '{"reading":["2099-01-05"]}' && r.rm.length === 2, JSON.stringify(r));
    await ctx.close();
  }

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
