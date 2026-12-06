require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/rn-count — 리딩앤 원서 읽기 숙제에 하루 권수 (2026-12-06). 오늘은 수요일 2026-12-09 로 고정.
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
[['2026-11-28', 3], ['2026-11-29', 3], ['2026-11-30', 1], ['2026-12-05', 2], ['2026-12-06', 3], [WED, 1]].forEach(([d, n]) => { for (let i = 1; i <= n; i++) READS.push(rd(d, i)); });
const D = {
  students: [{ id: 'rn-s1', name: '지어낸학생', grade: '초3', pin: '0001', fee: 0 }],
  classes: [{ id: 'rn-c1', name: '보기반 원서', active: true, days: ['월', '수'], studentIds: ['rn-s1'], crossSkip: false, autoHw: false, commonMaterials: {} }],
  global_textbooks: [],
  assignments: [
    { id: 'rn-a1', sid: 'rn-s1', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', common: true, recurRule: 'custom', recurDays: ['수', '토', '일'], rnCount: 3, classId: 'rn-c1', date: '2026-12-05', due: '2026-12-20',
      schedule: [ln('2026-12-05', { read: 2 }), ln('2026-12-06', { done: true, doneBy: 'readingn', doneAt: '2026-12-06T21:00:00.000Z', read: 3 }), ln(WED), ln('2026-12-12'), ln('2026-12-13'), ln('2026-12-16'), ln('2026-12-19'), ln('2026-12-20')] },
    // 권수 없는 옛 숙제
    { id: 'rn-a0', sid: 'rn-s1', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'weekend', classId: 'rn-c1', date: '2026-12-12', due: '2026-12-13', schedule: [ln('2026-12-12'), ln('2026-12-13')] },
    // 고치기 창 검사용
    { id: 'rn-a2', sid: 'rn-s1', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'custom', recurDays: ['수', '토', '일'], rnCount: 3, classId: 'rn-c1', date: '2026-12-06', due: '2026-12-13',
      schedule: [ln('2026-12-06'), ln(WED, { done: true, doneBy: 'teacher', doneAt: '2026-12-09T01:00:00.000Z' }), ln('2026-12-12'), ln('2026-12-13')] },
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
