require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/rn-count — 리딩앤 원서 읽기 숙제에 하루 권수 (2026-12-06). 오늘은 수요일 2026-12-09 로 고정.
// feat/rn-count-2 (2026-12-07) — 요일마다 · 기간마다 권수(요일 창) · 수업 활동의 권수 · 옮기기 알림의 밀렸어요/당겨졌어요.
// 가짜 서버만 쓴다. 이름·책 제목은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'rncount') : path.join(__dirname, 'shots', 'rncount');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const WED = '2026-12-09';
const at = ds => new Date(ds + 'T12:00:00+09:00');
const RN = { book: '리딩앤', unit: '원서 읽기' };
const ln = (date, extra) => Object.assign({ date }, RN, extra || {});
const rd = (date, i) => ({ id: 'rn-r-' + date + '-' + i, sid: 'rn-s1', date, title: '지어낸 원서 ' + date.slice(5) + '-' + i, series: '지어낸 시리즈', via: 'readingn', progress: '완독' });
// 최근 2주 — 하루 3권인 날 셋, 2권 하루(12/5), 1권 이틀(11/30 · 오늘)
const READS = [];
[['2026-11-28', 3], ['2026-11-29', 3], ['2026-11-30', 1], ['2026-12-05', 2], ['2026-12-06', 3], ['2026-12-07', 2], [WED, 1]].forEach(([d, n]) => { for (let i = 1; i <= n; i++) READS.push(rd(d, i)); });
// ── feat/rn-count-2 가짜 자료 ──
const dsOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const daysIn = (from, to) => { const o = []; for (let d = new Date(from + 'T12:00:00'); dsOf(d) <= to; d.setDate(d.getDate() + 1)) o.push(dsOf(d)); return o; };
const DW = ds => ['일', '월', '화', '수', '목', '금', '토'][new Date(ds + 'T12:00:00').getDay()];
const JAN = daysIn('2027-01-01', '2027-01-31');
const JAN_WK = JAN.filter(d => !['토', '일'].includes(DW(d)));            // 이 반은 1월 평일이 모두 휴강일
const DEC_WE = daysIn('2026-12-05', '2026-12-31').filter(d => ['토', '일'].includes(DW(d)));
// Aside 가 손으로 넣어 둔 꼴과 같은 가짜 숙제 — 12월 토 일 3 · 1월 월~금 4 · 토 일 2 · 지난 줄 · 끝난 줄 n 0
const A3 = { id: 'rn-a3', sid: 'rn-s2', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'weekend', rnCount: 3, recurSkipOk: true, classId: 'rn-c2', date: '2026-12-05', due: '2027-01-31',
  recurSpans: [{ from: '2027-01-01', to: '2027-01-31', days: ['월', '화', '수', '목', '금', '토', '일'] }],
  schedule: DEC_WE.map(d => d < WED ? ln(d, { n: 0, ...(d === '2026-12-06' ? { done: true, doneBy: 'readingn', read: 3 } : {}) }) : ln(d, { n: 3 }))
    .concat(JAN.map(d => ln(d, { n: ['토', '일'].includes(DW(d)) ? 2 : 4 }))) };
const UN = n => Array.from({ length: n }, (_, i) => 'U' + (i + 1));
const D = {
  students: [{ id: 'rn-s1', name: '지어낸학생', grade: '초3', pin: '0001', fee: 0 }, { id: 'rn-s2', name: '지어낸둘째', grade: '초4', pin: '0002', fee: 0 }],
  classes: [{ id: 'rn-c1', name: '보기반 원서', active: true, days: ['월', '수'], studentIds: ['rn-s1'], crossSkip: false, autoHw: false, commonMaterials: {} },
    { id: 'rn-c2', name: '보기반 둘', active: true, days: ['월', '수'], studentIds: ['rn-s2'], crossSkip: false, autoHw: false, commonMaterials: {}, skipDates: JAN_WK }],
  global_textbooks: [{ id: 'rn-tb1', type: 'textbook', title: '지어낸 옮길 단어책', category: '어휘', unitOrder: UN(10), units: Object.fromEntries(UN(10).map(k => [k, [{ word: 'w' + k, ko: '뜻' }]])) }],
  assignments: [
    { id: 'rn-a1', sid: 'rn-s1', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', common: true, recurRule: 'custom', recurDays: ['수', '토', '일'], rnCount: 3, classId: 'rn-c1', date: '2026-12-05', due: '2026-12-20',
      schedule: [ln('2026-12-05', { read: 2 }), ln('2026-12-06', { done: true, doneBy: 'readingn', doneAt: '2026-12-06T21:00:00.000Z', read: 3 }), ln(WED), ln('2026-12-12'), ln('2026-12-13'), ln('2026-12-16'), ln('2026-12-19'), ln('2026-12-20')] },
    // 권수 없는 옛 숙제
    { id: 'rn-a0', sid: 'rn-s1', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'weekend', classId: 'rn-c1', date: '2026-12-12', due: '2026-12-13', schedule: [ln('2026-12-12'), ln('2026-12-13')] },
    // 고치기 창 검사용
    { id: 'rn-a2', sid: 'rn-s1', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'custom', recurDays: ['수', '토', '일'], rnCount: 3, classId: 'rn-c1', date: '2026-12-06', due: '2026-12-13',
      schedule: [ln('2026-12-06'), ln(WED, { done: true, doneBy: 'teacher', doneAt: '2026-12-09T01:00:00.000Z' }), ln('2026-12-12'), ln('2026-12-13')] },
    A3,
    // 요일 창 검사용 — 토 일 · 하루 2권 (줄에 n 없음)
    { id: 'rn-a4', sid: 'rn-s2', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'custom', recurDays: ['토', '일'], rnCount: 2, classId: 'rn-c2', date: '2026-12-05', due: '2026-12-20',
      schedule: [ln('2026-12-05', { n: 0 }), ln('2026-12-06', { done: true, doneBy: 'readingn', read: 2, n: 0 }), ln('2026-12-12'), ln('2026-12-13'), ln('2026-12-19'), ln('2026-12-20')] },
    // [+ 기간 따로] 검사용 — 주말 · 하루 3권 · 12/27 까지
    { id: 'rn-a5', sid: 'rn-s2', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'weekend', rnCount: 3, classId: 'rn-c2', date: '2026-12-05', due: '2026-12-27',
      schedule: DEC_WE.filter(d => d <= '2026-12-27').map(d => ln(d, d === '2026-12-06' ? { done: true, doneBy: 'teacher' } : {})) },
    // 옮기기 알림 검사용 교재 숙제 — 월 수 금 · 뒤쪽에 옛 손 조정(12/16 · 12/18 쉬기, 까닭 없음)
    { id: 'rn-b1', sid: 'rn-s2', category: 'recur', type: 'textbook', bookId: 'rn-tb1', bookTitle: '지어낸 옮길 단어책', recurRule: 'custom', recurDays: ['월', '수', '금'], auto: true, flex: true, classId: 'rn-c2', date: '2026-12-11', due: '2026-12-25',
      dayN: { '2026-12-09': 0, '2026-12-16': 0, '2026-12-18': 0 },
      schedule: [['2026-12-11', 'U1'], ['2026-12-14', 'U2'], ['2026-12-21', 'U3'], ['2026-12-23', 'U4'], ['2026-12-25', 'U5']].map(([date, unit]) => ({ date, book: '지어낸 옮길 단어책', unit })) },
  ],
  readings: READS,
  lessons: [], tests: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], textbooks: [], messages: [], counsels: [],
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
  const root = document.querySelector(sel); if (!root) return null;
  const vis = e => { const b = e.getBoundingClientRect(); if (!(b.width > 0 && b.height > 0)) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const all = [root, ...root.querySelectorAll('*')].filter(vis);
  const shadow = all.filter(e => getComputedStyle(e).boxShadow !== 'none').length;
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}]/u;
  const emoji = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && EMO.test(n.textContent))).map(e => e.textContent.trim().slice(0, 12));
  const odd = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !['400', '600'].includes(getComputedStyle(e).fontWeight)).map(e => getComputedStyle(e).fontWeight + ' ' + e.textContent.trim().slice(0, 12));
  const small = all.filter(e => (e.tagName === 'INPUT') && (e.getBoundingClientRect().height < 32)).map(e => e.tagName + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  const side = all.filter(e => { const cs = getComputedStyle(e); const w = ['Left', 'Right', 'Top', 'Bottom'].map(s => cs['border' + s + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + s + 'Width']) || 0); const mx = Math.max(...w); return mx >= 2 && w.filter(x => x === mx).length === 1 && w.filter(x => x > 0).length <= 2; }).map(e => e.className);
  return { shadow, emoji, odd, small, side };
};
const judge = (name, m) => ok(name + ' — 그림자 0 · 그림 문자 0 · 굵기 400·600 · 32px 미만 칸 0 · 한쪽 굵은 선 0',
  m && m.shadow === 0 && !m.emoji.length && !m.odd.length && !m.small.length && !m.side.length,
  m ? ('그림자 ' + m.shadow + ' · 그림 문자 ' + m.emoji.join(',') + ' · 굵기 ' + m.odd.slice(0, 3).join(',') + ' · 작은 ' + m.small.slice(0, 3).join(',') + ' · 한쪽 ' + m.side.slice(0, 3).join(',')) : '없음');

(async () => {
  // ── 맞추기 규칙 (순수 함수 — 앱과 함수 폴더의 같은 파일) ──
  console.log('\n[1] 맞추기 규칙 (js/ext_merge.js = 함수 폴더 merge.js)');
  const A = fs.readFileSync(path.join(ROOT, 'js', 'ext_merge.js')), B = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'ext-sync', 'merge.js'));
  ok('js/ext_merge.js 와 supabase/functions/ext-sync/merge.js 가 한 글자도 다르지 않다', Buffer.compare(A, B) === 0, A.length + ' / ' + B.length);
  require(path.join(ROOT, 'supabase', 'functions', 'ext-sync', 'merge.js'));
  const M = globalThis.ppExtMerge;
  const day = (date, n) => ({ date, books: Array.from({ length: n }, (_, i) => ({ title: '지어낸 맞춤 원서 ' + date.slice(5) + '-' + (i + 1), series: '지어낸', level: '1', completed: true, words: 100 })) });
  const asg = (extra, lines) => Object.assign({ id: 'm-a', sid: 'm-s', category: 'recur', bookTitle: '리딩앤 원서 읽기', schedule: lines || [ln('2026-12-05')] }, extra || {});
  const run = (a, days, readings) => M.ppExtMergeReadingn({ sid: 'm-s', readings: readings || [], textbooks: [], library: [], assigns: [a], cards: [] }, days, [], WED);
  let m = run(asg({ rnCount: 3 }), [day('2026-12-05', 3)]);
  let L = m.assigns[0] && m.assigns[0].schedule[0];
  ok("권수 3 · 그날 3권 → done · doneBy 'readingn'", L && L.done === true && L.doneBy === 'readingn', JSON.stringify(L));
  m = run(asg({ rnCount: 3 }), [day('2026-12-05', 2)]);
  L = m.assigns[0] && m.assigns[0].schedule[0];
  ok('권수 3 · 그날 2권 → done 아님 · read 2', L && !L.done && L.read === 2, JSON.stringify(L));
  const m2 = run(m.assigns[0], [day('2026-12-05', 3)]);
  const L2 = m2.assigns[0] && m2.assigns[0].schedule[0];
  ok('다음 맞춤에서 3권이 되면 done', L2 && L2.done === true && L2.doneBy === 'readingn', JSON.stringify(L2));
  m = run(asg({ rnCount: 3 }), [day('2026-12-05', 1)], [{ sid: 'm-s', date: '2026-12-05', title: '지어낸 종이책 하나' }, { sid: 'm-s', date: '2026-12-05', title: '지어낸 종이책 둘' }]);
  L = m.assigns[0] && m.assigns[0].schedule[0];
  ok('리딩앤 1권 + 이미 있는 읽기 기록(종이책) 2권 → 3권으로 세어 done', L && L.done === true, JSON.stringify(L));
  m = run(asg({}), [day('2026-12-05', 1)]);
  L = m.assigns[0] && m.assigns[0].schedule[0];
  ok('권수 없는 옛 숙제 + 1권 → done (지금과 같다)', L && L.done === true && L.doneBy === 'readingn' && L.read === undefined, JSON.stringify(L));
  m = run(asg({ rnCount: 3 }, [ln('2026-12-05', { n: 1 })]), [day('2026-12-05', 1)]);
  ok('줄의 n(1) 이 숙제 rnCount(3) 보다 먼저 → 1권으로 done', m.assigns[0] && m.assigns[0].schedule[0].done === true, '');
  m = run(asg({ rnCount: 3 }, [ln('2026-12-05', { done: true, doneBy: 'teacher' })]), []);
  ok('선생님이 손으로 체크한 줄은 읽은 권수가 0 이어도 done 그대로 (바꿀 것 없음)', m.assigns.length === 0, JSON.stringify(m.assigns));
  m = run(asg({ rnCount: 3 }, [ln('2026-12-05', { done: true, doneBy: 'readingn' })]), [day('2026-12-05', 1)]);
  ok('옛 함수가 1권만 읽고 done 으로 적어 둔 줄은 다시 판정하지 않는다 (되돌리지 않음)', m.assigns.length === 0, JSON.stringify(m.assigns));

  // ── 화면 ──
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const mk = async (vp, sess) => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(s => { try { localStorage.setItem('pp_session', JSON.stringify(s)); localStorage.setItem('pp_lastBackup', '2026-12'); localStorage.setItem('pp_pgView', 'cal');
      // 막음 장치의 가짜 토큰은 하루 뒤에 끝난다 — 날짜를 앞으로 고정하므로 그 토큰의 끝을 30일 뒤로 늘린다(값은 그대로)
      const a = JSON.parse(sessionStorage.getItem('pp_auth') || 'null'); if (a && a.access_token) sessionStorage.setItem('pp_auth', JSON.stringify(Object.assign(a, { expires_at: Date.now() + 30 * 864e5 }))); } catch (e) { } }, sess || { role: 'teacher' });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(at(WED));
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    page.on('dialog', d => d.dismiss().catch(() => { }));
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
    await wait(1500);
    return { ctx, page };
  };
  const { ctx, page } = await mk();
  ok('오늘이 수요일 2026-12-09 로 고정', (await page.evaluate(() => ppToday())) === WED);
  await page.evaluate(() => { window.__a = id => _cache.assignments.find(x => x.id === id); });

  console.log('\n[2] 숙제 내기 창 — 리딩앤 반복 숙제에서만 하루 권수');
  const add = await page.evaluate(async () => {
    openAssignModal('rn-s1'); await new Promise(r => setTimeout(r, 200));
    const cat = document.getElementById('modal-assign-cat'); cat.value = 'recur'; modalAssignCatChange(); await new Promise(r => setTimeout(r, 200));
    const vis = () => { const w = document.getElementById('rc-rn-wrap'); return !!w && w.style.display !== 'none' && w.getBoundingClientRect().height > 0; };
    const o = { c5: vis() };
    const app = document.getElementById('rc-app'); app.value = '리딩앤'; app.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 100));
    o.rn = vis(); o.val = (document.getElementById('rc-rn-count') || {}).value;
    const ty = document.getElementById('rc-type'); ty.value = 'fixed'; ty.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 100));
    o.fixed = vis();
    ty.value = 'app'; ty.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 100));
    o.back = vis();
    return o;
  });
  ok("'하루 권수' 칸 — 클래스5 에서는 없음 · 리딩앤에서 보임 · 매일 같은 내용에서는 없음", !add.c5 && add.rn && !add.fixed && add.back, JSON.stringify(add));
  ok('처음 값 = 최근 2주에 하루에 읽은 권수 가운데 가장 흔한 값 (3권인 날 셋 → 3)', add.val === '3', String(add.val));
  await page.screenshot({ path: path.join(OUT, 'add_modal.png') });
  judge('하루 권수 칸', await page.evaluate(MEASURE, { sel: '#rc-rn-wrap' }));
  resetW();
  const made = await page.evaluate(async () => {
    const n0 = _cache.assignments.length;
    document.getElementById('modal-assign-date').value = '2026-12-12'; document.getElementById('modal-assign-due').value = '2026-12-20';
    document.getElementById('rc-rn-count').value = '4';
    await saveModalAssignment(); await new Promise(r => setTimeout(r, 300));
    const a = _cache.assignments.find(x => x.sid === 'rn-s1' && x.bookTitle === '리딩앤' && !['rn-a0', 'rn-a1', 'rn-a2'].includes(x.id));
    return { n: _cache.assignments.length - n0, rn: a && a.rnCount, lines: a && a.schedule.length, id: a && a.id };
  });
  ok('리딩앤 반복 숙제로 내면 rnCount 4 가 저장된다 · 쓰기 1건', made.n === 1 && made.rn === 4 && made.lines > 0 && writes.by.assignments === 1, JSON.stringify(made) + ' ' + JSON.stringify(writes.by));
  if (made.id) { await page.evaluate(id => { _cache.assignments = _cache.assignments.filter(x => x.id !== id); }, made.id); D.assignments = D.assignments.filter(x => x.id !== made.id); }

  console.log('\n[3] 보이는 곳 — 권수가 있으면 어디서나 같은 글');
  const sv = await page.evaluate(() => {
    const chips = _pgHwChips('rn-s1', '2026-12');
    const lbl = (ds, aid) => ((chips[ds] || []).find(x => x.aid === aid) || {}).label || '';
    const a1 = __a('rn-a1');
    const wp = _wpHwLine({ a: a1, sc: a1.schedule.find(s => s.date === '2026-12-12'), done: false }, '2026-12-12', new Set());
    return {
      c12: lbl('2026-12-12', 'rn-a1'), c06: lbl('2026-12-06', 'rn-a1'), c05: lbl('2026-12-05', 'rn-a1'), c09: lbl('2026-12-09', 'rn-a1'), old: lbl('2026-12-12', 'rn-a0'),
      strip: (() => { const d = document.createElement('div'); d.innerHTML = _pgHwStripHtml('rn-c1', 'rn-s1'); const b = d.querySelector('.pg-hws[data-aid="rn-a1"]'); const o = d.querySelector('.pg-hws[data-aid="rn-a0"]'); return { a1: b ? b.innerText || b.textContent : '', a0: o ? o.textContent : '' }; })(),
      now: (() => { const d = document.createElement('div'); d.innerHTML = _spHwNowRowHtml(a1, null, 'rn-s1'); return d.textContent; })(),
      nowOld: (() => { const d = document.createElement('div'); d.innerHTML = _spHwNowRowHtml(__a('rn-a0'), null, 'rn-s1'); return d.textContent; })(),
      wp: wp.text,
      cl: (_clAutoHwFor('rn-c1', '2026-12-12').sched || []).map(x => x.txt),
      clToday: (_clAutoHwFor('rn-c1', ppToday()).sched || []).map(x => x.txt),
    };
  });
  ok("캘린더 줄 — 앞날 '원서 읽기 3권' · 다 읽은 날 '3/3권' · 덜 읽은 지난 날 '2/3권' · 오늘 '1/3권'", /원서 읽기 3권/.test(sv.c12) && /원서 읽기 3\/3권/.test(sv.c06) && /원서 읽기 2\/3권/.test(sv.c05) && /원서 읽기 1\/3권/.test(sv.c09), [sv.c12, sv.c06, sv.c05, sv.c09].join(' | '));
  ok("권수 없는 옛 숙제의 캘린더 줄에는 '권' 이 없다", sv.old && !/권/.test(sv.old), sv.old);
  ok("숙제 띠 칩 — '리딩앤 원서 읽기' 아래 '수 토 일 · 하루 3권' · 옛 숙제는 '권' 없음", /수 토 일 · 하루 3권/.test(sv.strip.a1) && sv.strip.a0 && !/권/.test(sv.strip.a0), JSON.stringify(sv.strip));
  ok("학생 → 숙제 지금 하는 숙제 — '오늘 원서 1/3권' · 밀린 것 '12/5 토 2/3권' · 옛 숙제는 '권' 없음", /오늘 원서 1\/3권/.test(sv.now) && /12\/5 토 2\/3권/.test(sv.now) && !/권/.test(sv.nowOld), sv.now.replace(/\s+/g, ' ') + ' || ' + sv.nowOld.replace(/\s+/g, ' '));
  ok("주간 플래너 — '원서 3권 읽기'", /원서 3권 읽기/.test(sv.wp), sv.wp);
  ok("수업 기록 창의 숙제 확인 줄 — '리딩앤 · 원서 읽기 3권' (옛 숙제 줄은 '원서 읽기')", sv.cl.some(t => /원서 읽기 3권/.test(t)) && sv.cl.some(t => /원서 읽기$/.test(t)), JSON.stringify(sv.cl));
  // 다음 줄이 앞날인 숙제 — '다음 12/12 토 원서 3권'
  const nx = await page.evaluate(() => { const a = JSON.parse(JSON.stringify(__a('rn-a1'))); a.schedule = a.schedule.filter(s => s.date !== ppToday()); const d = document.createElement('div'); d.innerHTML = _spHwNowRowHtml(a, null, 'rn-s1'); return d.textContent; });
  ok("오늘 줄이 없으면 '다음 12/12 토 원서 3권'", /다음 12\/12 토 원서 3권/.test(nx), nx.replace(/\s+/g, ' '));
  // 숙제 탭 표
  const tab = await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 600)); const r = document.getElementById('asgn-row-rn-a1') || [...document.querySelectorAll('.al-row,[data-aid="rn-a1"]')].find(e => (e.getAttribute('data-aid') || '') === 'rn-a1'); const t = document.getElementById('t-assign'); return { row: r ? r.textContent : '', any: t ? /원서 (\d+\/)?3권/.test(t.textContent) : false }; });
  ok("숙제 탭 표의 '다음' 칸에 '원서 …3권'", tab.any, tab.row.replace(/\s+/g, ' ').slice(0, 160));

  console.log('\n[4] 숙제 고치기 창 — 3 → 2 는 오늘 이후 안 한 줄에만');
  const ed = await page.evaluate(async () => {
    swTab('t-stu'); await new Promise(r => setTimeout(r, 200));
    openEditAssignModal('rn-a2'); await new Promise(r => setTimeout(r, 300));
    const el = document.getElementById('rn-edit-count');
    const o = { shown: !!el && el.getBoundingClientRect().height > 0, v: el && el.value };
    return o;
  });
  ok("고치기 창에 '하루 권수' 칸 · 지금 값 3", ed.shown && ed.v === '3', JSON.stringify(ed));
  judge('고치기 창 하루 권수 칸', await page.evaluate(MEASURE, { sel: '#rn-edit-wrap' }));
  resetW();
  const ed2 = await page.evaluate(async () => {
    document.getElementById('rn-edit-count').value = '2';
    await saveModalAssignment(); await new Promise(r => setTimeout(r, 400));
    const a = __a('rn-a2');
    return { n: a.schedule.map(s => s.date.slice(5) + (s.done ? '✓' : '') + '=' + ppRnN(a, s)), rc: a.rnCount };
  });
  ok('저장 → 오늘 이후 안 한 줄(12/12 · 12/13)만 2 · 지난 줄(12/6) · 끝난 줄(12/9 선생님 체크)은 3 그대로 · 쓰기 1건',
    ed2.n.join(',') === '12-06=3,12-09✓=3,12-12=2,12-13=2' && ed2.rc === 2 && writes.by.assignments === 1, ed2.n.join(',') + ' ' + JSON.stringify(writes.by));
  ok('선생님이 손으로 체크한 줄은 읽은 권수가 0 이어도 done 그대로', await page.evaluate(() => { const s = __a('rn-a2').schedule.find(x => x.date === ppToday()); return !!s.done && s.doneBy === 'teacher'; }), '');
  await page.evaluate(() => { try { closeM('m-edit-assign'); } catch (e) { } document.querySelectorAll('.mo.open').forEach(m => m.classList.remove('open')); });

  // ═══════════ feat/rn-count-2 ═══════════
  const snap = id => page.evaluate(id => JSON.parse(JSON.stringify(__a(id))), id);
  const pop = id => page.evaluate(async id => { hdpPop(null, id, { left: 40, top: 100, bottom: 120 }); await new Promise(r => setTimeout(r, 150)); const p = document.getElementById('hdp-pop'); return p ? p.querySelector('.hdp').id : ''; }, id);
  const popTxt = () => page.evaluate(() => { const p = document.getElementById('hdp-pop'); return { t: p ? p.innerText.replace(/\s+/g, ' ') : '', go: p ? p.querySelector('.hdp-go').disabled : null, sk: p ? !!p.querySelector('.hdp-skip.on') : null }; });
  const apply = id => page.evaluate(async id => { await hdpApply(id); await new Promise(r => setTimeout(r, 300)); }, id);
  const lines = (a, f) => a.schedule.filter(f || (() => true));

  console.log('\n[6] 요일 창에서 권수 — 리딩앤 원서 읽기 숙제');
  let h = await pop('rn-a4');
  const p4 = await page.evaluate(() => ({ n: document.querySelectorAll('#hdp-pop .hdp-rn').length, unit: document.querySelectorAll('#hdp-pop .hdp-n').length, ph: (document.querySelector('#hdp-pop .hdp-rn') || {}).placeholder }));
  ok("권수 칸은 켠 요일(토 일)마다 하나 · 단원 수 단추는 없음 · 빈 칸은 하루 권수(2)를 따른다", p4.n === 2 && p4.unit === 0 && p4.ph === '2', JSON.stringify(p4));
  await page.screenshot({ path: path.join(OUT, 'days_rn.png') });
  judge('요일 창 권수 칸', await page.evaluate(MEASURE, { sel: '#hdp-pop' }));
  const b4 = await snap('rn-a4');
  resetW();
  await page.evaluate(id => { hdpRnN(id, -1, '토', '3'); hdpRnN(id, -1, '일', '3'); }, h);
  const pv4 = await popTxt();
  ok("미리 보기 — 앞 줄을 권수와 함께 '12/12 토 3권 · 12/13 일 3권'", /12\/12 토 3권 · 12\/13 일 3권/.test(pv4.t) && pv4.go === false, pv4.t.slice(0, 160));
  await apply(h);
  let a4 = await snap('rn-a4');
  const f4 = lines(a4, s => s.date > WED);
  const per = {}; f4.forEach(s => { per[s.date] = (per[s.date] || 0) + 1; });
  ok('[적용] → 오늘 이후 토 · 일 줄의 n 이 3 · 하루에 줄 하나 · 쓰기 1건',
    f4.length === 4 && f4.every(s => s.n === 3 && ['토', '일'].includes(DW(s.date))) && Object.values(per).every(v => v === 1) && writes.by.assignments === 1,
    f4.map(s => s.date.slice(5) + '=' + s.n).join(',') + ' ' + JSON.stringify(writes.by));
  ok('지난 줄 · 끝난 줄은 전과 같다', JSON.stringify(lines(a4, s => s.date <= WED)) === JSON.stringify(lines(b4, s => s.date <= WED)), '');

  console.log('\n[7] [+ 기간 따로] — 기간마다 요일과 권수');
  const b5 = await snap('rn-a5');
  h = await pop('rn-a5');
  resetW();
  await page.evaluate(id => {
    hdpSpanAdd(id); hdpSpanSet(id, 0, 'to', '2027-01-31'); hdpSpanSet(id, 0, 'from', '2027-01-01');
    ['월', '화', '수', '목', '금'].forEach(d => hdpSpanDay(id, 0, d));
    ['월', '화', '수', '목', '금'].forEach(d => hdpRnN(id, 0, d, '4')); hdpRnN(id, 0, '토', '2'); hdpRnN(id, 0, '일', '2');
  }, h);
  const pv5 = await popTxt();
  ok("기간 줄 '1/1 ~ 1/31 월 화 수 목 금 4권 · 토 2권 · 일 2권' · 1월 평일이 휴강일이라 '휴강일에도 내기' 가 켜짐",
    /1\/1 ~ 1\/31 월 화 수 목 금 4권 · 토 2권 · 일 2권/.test(pv5.t) && pv5.sk, pv5.t.slice(0, 220));
  await page.screenshot({ path: path.join(OUT, 'days_span.png') });
  await apply(h);
  const a5 = await snap('rn-a5');
  const j5 = lines(a5, s => s.date.startsWith('2027-01'));
  ok('그 달은 매일 한 줄씩 31줄 · 평일 n 4 · 토 일 n 2',
    j5.length === 31 && new Set(j5.map(s => s.date)).size === 31 && j5.every(s => s.n === (['토', '일'].includes(DW(s.date)) ? 2 : 4)),
    j5.length + '줄 · ' + j5.slice(0, 7).map(s => s.date.slice(8) + '=' + s.n).join(','));
  ok("'휴강일에도 내기' 켜짐 · 끝나는 날이 그 달 말일 · 쓰기 1건", a5.recurSkipOk === true && a5.due === '2027-01-31' && writes.by.assignments === 1, JSON.stringify({ sk: a5.recurSkipOk, due: a5.due, w: writes.by }));
  ok('지난 줄 · 끝난 줄 · 12월 줄은 전과 같다', JSON.stringify(lines(a5, s => s.date < '2027-01-01')) === JSON.stringify(lines(b5, s => s.date < '2027-01-01')), '');
  ok('기간의 권수는 recurSpans 의 wdayN 에', JSON.stringify((a5.recurSpans || [])[0] && a5.recurSpans[0].wdayN) === JSON.stringify({ 월: 4, 화: 4, 수: 4, 목: 4, 금: 4, 토: 2, 일: 2 }), JSON.stringify(a5.recurSpans));

  console.log('\n[8] 손으로 넣은 꼴의 숙제를 열면 — 줄에서 권수를 읽는다');
  const b3 = await snap('rn-a3');
  h = await pop('rn-a3');
  const t3 = await popTxt();
  ok("'토 3권 · 일 3권' 과 기간 '1/1 ~ 1/31 월 화 수 목 금 4권 · 토 2권 · 일 2권'", /토 3권 · 일 3권/.test(t3.t) && /1\/1 ~ 1\/31 월 화 수 목 금 4권 · 토 2권 · 일 2권/.test(t3.t), t3.t.slice(0, 240));
  ok("'지금 일정 그대로예요' · [적용] 흐림", /지금 일정 그대로예요/.test(t3.t) && t3.go === true, String(t3.go));
  ok("날마다 섞이지 않았으면 '날마다 다른 권수가 있어요' 글이 없다", !/날마다 다른 권수/.test(t3.t), '');
  await page.screenshot({ path: path.join(OUT, 'days_hand.png') });
  resetW();
  await page.evaluate(id => hdpToggle(id, '수'), h);
  await apply(h);
  const a3 = await snap('rn-a3');
  const wed = lines(a3, s => s.date > WED && s.date < '2027-01-01' && DW(s.date) === '수');
  ok('평소 요일에 수요일을 더해 [적용] → 12월 수요일 줄이 생기고 n 은 없다(rnCount 를 따름 → 3)',
    wed.map(s => s.date).join(',') === '2026-12-16,2026-12-23,2026-12-30' && wed.every(s => s.n === undefined) && writes.by.assignments === 1,
    wed.map(s => s.date.slice(5) + '=' + s.n).join(',') + ' ' + JSON.stringify(writes.by));
  ok('12월 토 일 줄의 n 3 · 1월 줄의 날짜와 n 은 전과 같다',
    JSON.stringify(lines(a3, s => s.date.startsWith('2027-01'))) === JSON.stringify(lines(b3, s => s.date.startsWith('2027-01')))
      && lines(a3, s => s.date > WED && ['토', '일'].includes(DW(s.date)) && s.date < '2027-01-01').every(s => s.n === 3), '');
  ok('지난 줄 · 끝난 줄은 전과 같다', JSON.stringify(lines(a3, s => s.date <= WED)) === JSON.stringify(lines(b3, s => s.date <= WED)), '');
  // 섞인 숙제 — 12/19 만 5 로 바꿔 두고 열면 가장 흔한 값(3)과 작은 글
  await page.evaluate(() => { const s = __a('rn-a3').schedule.find(x => x.date === '2026-12-19'); s.n = 5; });
  h = await pop('rn-a3');
  const mx = await popTxt();
  ok("섞여 있으면 가장 흔한 값(토 3권)과 '날마다 다른 권수가 있어요'", /토 3권/.test(mx.t) && /날마다 다른 권수가 있어요/.test(mx.t), mx.t.slice(0, 200));
  await page.evaluate(() => { hdpClose(); const s = __a('rn-a3').schedule.find(x => x.date === '2026-12-19'); s.n = 3; });

  console.log('\n[9] 숙제 띠 칩 — 요일마다 권수');
  const strip = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = _pgHwStripHtml('rn-c2', 'rn-s2'); const g = id => { const b = d.querySelector('.pg-hws[data-aid="' + id + '"] .pg-hws-d'); return b ? b.textContent : ''; }; return { a4: g('rn-a4'), a3: g('rn-a3') }; });
  ok("같으면 '토 일 · 하루 3권'", strip.a4 === '토 일 · 하루 3권', strip.a4);
  ok("오늘이 기간 밖이면 평소 요일의 값 — 수(n 없음 → 3) · 토 일 3 → '수 토 일 · 하루 3권'", strip.a3 === '수 토 일 · 하루 3권', strip.a3);
  const strip2 = await page.evaluate(() => { const a = __a('rn-a4'); const s = a.schedule.find(x => x.date === '2026-12-13'); const s2 = a.schedule.find(x => x.date === '2026-12-20'); s.n = 2; s2.n = 2;
    const d = document.createElement('div'); d.innerHTML = _pgHwStripHtml('rn-c2', 'rn-s2'); const b = d.querySelector('.pg-hws[data-aid="rn-a4"] .pg-hws-d'); s.n = 3; s2.n = 3; return b ? b.textContent : ''; });
  ok("요일마다 다르면 '토 3 · 일 2권'", strip2 === '토 3 · 일 2권', strip2);

  console.log('\n[10] 숙제 고치기 창 — 하루 권수 3 → 5 는 n 이 없는 줄만');
  const e3 = await page.evaluate(async () => {
    openEditAssignModal('rn-a3'); await new Promise(r => setTimeout(r, 300));
    const n = document.getElementById('rn-edit-dayn');
    return { note: n ? n.textContent.replace(/\s+/g, ' ').trim() : '', btn: !!(n && n.querySelector('button')), vis: !!n && n.getBoundingClientRect().height > 0 };
  });
  ok("칸 아래 '요일마다 다른 권수는 요일 바꾸기에서' 와 여는 글 단추", e3.vis && /요일마다 다른 권수는 요일 바꾸기에서/.test(e3.note) && e3.btn, JSON.stringify(e3));
  const noNote = await page.evaluate(async () => { openEditAssignModal('rn-a1'); await new Promise(r => setTimeout(r, 200)); const x = !!document.getElementById('rn-edit-dayn'); openEditAssignModal('rn-a3'); await new Promise(r => setTimeout(r, 300)); return x; });
  ok('권수가 하나뿐인 숙제(줄에 n 없음)에는 그 글이 없다', noNote === false, '');
  resetW();
  const e5 = await page.evaluate(async () => {
    document.getElementById('rn-edit-count').value = '5';
    await saveModalAssignment(); await new Promise(r => setTimeout(r, 400));
    const a = __a('rn-a3'), T = ppToday(), dw = ds => ['일', '월', '화', '수', '목', '금', '토'][new Date(ds + 'T12:00:00').getDay()];
    const f = a.schedule.filter(s => s.date > T);
    return { rc: a.rnCount, wed: f.filter(s => s.date < '2027-01-01' && dw(s.date) === '수').map(s => ppRnN(a, s)), we: f.filter(s => s.date < '2027-01-01' && ['토', '일'].includes(dw(s.date))).map(s => ppRnN(a, s)),
      jan: [...new Set(f.filter(s => s.date >= '2027-01-01').map(s => dw(s.date) + ppRnN(a, s)))].join(',') };
  });
  ok('저장 → 12월 수요일(n 없음)만 5 · 12월 토 일 3 · 1월 평일 4 · 토 일 2 그대로 · 쓰기 1건',
    e5.rc === 5 && e5.wed.every(v => v === 5) && e5.we.every(v => v === 3) && e5.jan.split(',').every(x => /^[월화수목금]4$|^[토일]2$/.test(x)) && writes.by.assignments === 1,
    JSON.stringify(e5) + ' ' + JSON.stringify(writes.by));
  await page.evaluate(() => { try { closeM('m-edit-assign'); } catch (e) { } document.querySelectorAll('.mo.open').forEach(m => m.classList.remove('open')); });

  console.log('\n[11] 수업 활동에 권수 — 리딩앤 원서 읽기');
  resetW();
  const ec = await page.evaluate(async () => {
    openEditClass('rn-c1'); await new Promise(r => setTimeout(r, 400));
    ecActAdd('readingn');
    const o = { n: document.querySelectorAll('#ec-acts .ec-act-n').length, to: document.querySelectorAll('#ec-acts .ec-act-to').length };
    ecActSet(0, 'count', '3'); ecActSet(0, 'countTo', '2026-12-31');
    await saveClass(); await new Promise(r => setTimeout(r, 400));
    const c = DB.classes().find(x => x.id === 'rn-c1');
    o.act = (c.classActs || [])[0];
    return o;
  });
  ok("반 수정 창의 '리딩앤 원서 읽기' 줄에 '수업 때 몇 권' · '언제까지' 칸 → 저장하면 count 3 · countTo 12/31",
    ec.n === 1 && ec.to === 1 && ec.act && ec.act.count === 3 && ec.act.countTo === '2026-12-31' && (writes.by.classes || 0) >= 1, JSON.stringify(ec) + ' ' + JSON.stringify(writes.by));
  await page.evaluate(() => { document.querySelectorAll('.mo.open').forEach(m => m.classList.remove('open')); });
  const cal = await page.evaluate(async () => {
    swTab('t-class'); await new Promise(r => setTimeout(r, 300));
    const run = ym => { _pgCalMonth = ym; const h = document.createElement('div'); h.innerHTML = _pgCalHtml('rn-c1'); document.body.appendChild(h);
      const o = {}; h.querySelectorAll('.pg-cell').forEach(c => { const a = c.querySelector('.pg-act'); if (a) o[c.dataset.ds] = a.textContent.trim(); }); h.remove(); return o; };
    const d = run('2026-12'), j = run('2027-01'); _pgCalMonth = null;
    return { d14: d['2026-12-14'], d07: d['2026-12-07'], d09: d['2026-12-09'], j04: j['2027-01-04'], sheet: (_PG_DAY['2027-01-04'] || {}).les || '' };
  });
  ok("캘린더 활동 칩 — 앞날 '리딩앤 원서 읽기 3권' · 원서 2권 읽은 날 '2/3권'", /리딩앤 원서 읽기 3권/.test(cal.d14 || '') && /리딩앤 원서 읽기 2\/3권/.test(cal.d07 || ''), JSON.stringify(cal));
  ok("다음 달(countTo 뒤) 수업 날에는 '권' 글자가 없다", !!cal.j04 && !/권/.test(cal.j04), cal.j04);
  const les = await page.evaluate(async () => {
    openClassLesson('rn-c1', '2026-12-07'); await new Promise(r => setTimeout(r, 500));
    const a = (document.getElementById('cl-acts') || {}).textContent || '';
    clActsRender('rn-c1', '2027-01-04'); const b = (document.getElementById('cl-acts') || {}).textContent || '';
    clActsRender('rn-c1', '2026-12-07');
    const on = [...document.querySelectorAll('#cl-acts input[data-act]')].map(x => x.checked);
    document.querySelectorAll('.mo.open').forEach(m => m.classList.remove('open'));
    return { a, b, on };
  });
  ok("수업 기록 창의 활동 체크 줄 — '리딩앤 원서 읽기 2/3권' · 다음 달은 '권' 없음 · 체크(했다 판정)는 그대로", /리딩앤 원서 읽기 2\/3권/.test(les.a) && /리딩앤 원서 읽기/.test(les.b) && !/권/.test(les.b) && les.on.length === 1 && les.on[0] === true, JSON.stringify(les));
  const wpl = await page.evaluate(() => _wpLesLines(DB.classes().find(x => x.id === 'rn-c1'), { skipSet: new Set() }, '2026-12-14', 'rn-s1'));
  ok("주간 플래너의 수업 칸 — '리딩앤 원서 읽기 3권'", wpl.includes('리딩앤 원서 읽기 3권'), JSON.stringify(wpl));
  const done = await page.evaluate(() => { const c = DB.classes().find(x => x.id === 'rn-c1'); const a = c.classActs[0]; return [pgActDone('rn-c1', '2026-12-07', a, new Set(['지어낸 원서'])).done, pgActDone('rn-c1', '2026-12-14', a, new Set()).done]; });
  ok('활동의 했다 판정은 권수와 상관없다 (원서 기록 있음 → 함 · 없음 → 안 함)', done[0] === true && done[1] === false, JSON.stringify(done));

  console.log('\n[12] 교재 숙제 옮기기 알림 — 다음 줄이 뒤로 가면 밀렸어요');
  resetW();
  const mv = await page.evaluate(async () => {
    await hwMoveLine('rn-b1', '2026-12-11', '2026-12-14'); await new Promise(r => setTimeout(r, 300));
    const n = document.getElementById('hf-note'); const t = n ? n.textContent.replace(/\s+/g, ' ') : '';
    const a = __a('rn-b1'); return { t, sch: a.schedule.map(s => s.date.slice(5) + s.unit).join(',') };
  });
  ok("U1 을 12/11 → 12/14(뒤로) · 끝나는 날은 12/25 → 12/23 으로 당겨짐 → '밀렸어요' 와 '끝나는 날 12/25 → 12/23'",
    /밀렸어요/.test(mv.t) && !/당겨졌어요/.test(mv.t) && /끝나는 날 12\/25 → 12\/23/.test(mv.t) && writes.by.assignments === 1, mv.t.slice(0, 160) + ' | ' + mv.sch);
  await page.evaluate(() => document.getElementById('hf-note')?.remove());
  const funcSame = (() => { const A = fs.readFileSync(path.join(ROOT, 'js', 'ext_merge.js')), B = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'ext-sync', 'merge.js')); return Buffer.compare(A, B) === 0; })();
  const gitSame = (() => { try { return require('child_process').execSync('git diff --name-only HEAD -- js/ext_merge.js supabase/functions', { cwd: ROOT }).toString().trim() === ''; } catch (e) { return true; } })();
  ok('완료 판정은 그대로 — js/ext_merge.js · 함수 폴더 안 바뀜', funcSame && gitSame, '');
  await ctx.close();

  console.log('\n[5] 학생 화면 퀘스트 · 학부모 숙제 줄');
  const S = await mk({ width: 390, height: 844 }, { role: 'student', sid: 'rn-s1' });
  await wait(1200);
  const st = await S.page.evaluate(() => (document.body.innerText || ''));
  ok("학생 퀘스트 — '리딩앤에서 원서 3권 읽기 · 1/3권'", /리딩앤에서 원서 3권 읽기 · 1\/3권/.test(st), (st.match(/.{0,20}원서 3권.{0,20}/) || [''])[0]);
  await S.page.screenshot({ path: path.join(OUT, 'student.png') });
  const P = await mk({ width: 390, height: 844 }, { role: 'parent', sid: 'rn-s1' });
  await wait(1200);
  const pt = await P.page.evaluate(async () => { try { loadParentWithNotice('rn-s1'); } catch (e) { } await new Promise(r => setTimeout(r, 900)); return (document.getElementById('s-parent') || {}).textContent || ''; });
  ok("학부모 숙제 줄 — '원서 읽기 …3권'", /원서 읽기 (\d\/)?3권/.test(pt), (pt.match(/.{0,20}원서 읽기.{0,12}/) || [''])[0]);
  await S.ctx.close(); await P.ctx.close();

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
