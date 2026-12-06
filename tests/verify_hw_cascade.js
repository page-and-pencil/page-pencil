require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/hw-cascade — 교재형 숙제는 한 줄을 옮기면 뒤 일정도 낸 요일대로 함께 (2026-12-06). 오늘은 수요일 2026-12-09 로 고정.
// 가짜 서버만 쓴다. 이름·책·단원은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'hwcascade') : path.join(__dirname, 'shots', 'hwcascade');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const WED = '2026-12-09';
const at = ds => new Date(ds + 'T12:00:00+09:00');
const UN = n => Array.from({ length: n }, (_, i) => 'U' + (i + 1));
const book = (id, title, n) => ({ id, type: 'textbook', title, category: '어휘', unitOrder: UN(n), units: Object.fromEntries(UN(n).map(k => [k, [{ word: 'w' + k, ko: '뜻' }]])) });
const MWSS = ['월', '수', '토', '일'];
const ALL7 = ['월', '화', '수', '목', '금', '토', '일'];
// 앞날 줄은 자리만 잡아 두고(날짜는 아무렇게나) 페이지 안에서 ppHwRelay 로 고른다
const futSeed = (bk, from, to) => UN(to).slice(from - 1).map((u, i) => ({ date: '2027-06-' + String(1 + (i % 28)).padStart(2, '0'), book: bk, unit: u }));
const D = {
  students: [{ id: 'cs-s1', name: '지어낸학생', grade: '초4', pin: '0001', fee: 0 }],
  classes: [{ id: 'cs-c1', name: '보기반 잇기', active: true, days: ['월', '수'], studentIds: ['cs-s1'], crossSkip: false, autoHw: false, commonMaterials: {} }],
  global_textbooks: [book('cs-tb1', '지어낸 잇기 단어책', 30), book('cs-tb2', '지어낸 핀 많은 책', 60), book('cs-tb3', '지어낸 다시 깔 책', 30), book('cs-tb4', '지어낸 기간 책', 80), book('cs-tb5', '지어낸 순서 책', 10)],
  assignments: [
    { id: 'cs-a1', sid: 'cs-s1', category: 'recur', type: 'textbook', bookId: 'cs-tb1', bookTitle: '지어낸 잇기 단어책', recurRule: 'custom', recurDays: MWSS, auto: true, flex: true, classId: 'cs-c1', date: '2026-11-29',
      dayN: { '2026-12-12': 0 }, dayHow: { '2026-12-12': 'rest' },
      schedule: [{ date: '2026-11-29', book: '지어낸 잇기 단어책', unit: 'U1', done: true, doneBy: 'student' }, { date: '2026-11-30', book: '지어낸 잇기 단어책', unit: 'U2', done: true, doneBy: 'student' },
        { date: '2026-12-02', book: '지어낸 잇기 단어책', unit: 'U3', done: true, doneBy: 'student' }, { date: '2026-12-05', book: '지어낸 잇기 단어책', unit: 'U4' }].concat(futSeed('지어낸 잇기 단어책', 5, 30)) },
    { id: 'cs-a2', sid: 'cs-s1', category: 'recur', type: 'textbook', bookId: 'cs-tb2', bookTitle: '지어낸 핀 많은 책', recurRule: 'custom', recurDays: MWSS, auto: true, flex: true, classId: 'cs-c1', date: '2026-12-05',
      recurSpans: [{ from: '2026-12-27', to: '2027-01-31', days: ALL7 }],
      dayN: Object.fromEntries(['2026-12-10', '2026-12-11', '2026-12-15', '2026-12-17', '2026-12-18', '2026-12-22', '2026-12-24', '2026-12-25', '2027-02-02', '2027-02-04', '2027-02-05', '2027-02-09', '2027-02-11', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].map(d => [d, 0])),
      schedule: [{ date: '2026-12-05', book: '지어낸 핀 많은 책', unit: 'U1' }].concat(futSeed('지어낸 핀 많은 책', 2, 60)) },
    { id: 'cs-a3', sid: 'cs-s1', category: 'recur', type: 'textbook', bookId: 'cs-tb3', bookTitle: '지어낸 다시 깔 책', recurRule: 'custom', recurDays: MWSS, auto: true, flex: true, classId: 'cs-c1', date: '2026-12-07',
      dayN: { '2026-12-16': 2, '2026-12-19': 0, '2026-12-21': 0, '2026-12-26': 2 }, dayHow: { '2026-12-16': 'more', '2026-12-19': 'rest', '2026-12-26': 'move' }, pins: { '2026-12-23': 'U20' },
      schedule: [{ date: '2026-12-07', book: '지어낸 다시 깔 책', unit: 'U4', done: true, doneBy: 'student' }].concat(futSeed('지어낸 다시 깔 책', 5, 30)) },
    { id: 'cs-a4', sid: 'cs-s1', category: 'recur', type: 'textbook', bookId: 'cs-tb4', bookTitle: '지어낸 기간 책', recurRule: 'custom', recurDays: MWSS, auto: true, flex: true, classId: 'cs-c1', date: '2026-12-09',
      recurSpans: [{ from: '2026-12-27', to: '2027-01-31', days: ALL7 }, { from: '2027-02-01', to: '2027-02-28', days: ['수'], keep: ['2027-02-03', '2027-02-10', '2027-02-17'] }],
      schedule: futSeed('지어낸 기간 책', 1, 80) },
    // 교재형이 아닌 반복 숙제 — 옮기기는 지금과 같다
    { id: 'cs-w1', sid: 'cs-s1', category: 'recur', type: 'recur', bookTitle: '지어낸 주말 읽기', recurRule: 'weekend', classId: 'cs-c1', date: '2026-12-12', due: '2026-12-20',
      schedule: ['2026-12-12', '2026-12-13', '2026-12-19', '2026-12-20'].map(d => ({ date: d, book: '지어낸 주말 읽기', unit: '' })) },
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
  const root = document.querySelector(sel); if (!root) return null;
  const vis = e => { const b = e.getBoundingClientRect(); if (!(b.width > 0 && b.height > 0)) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const all = [root, ...root.querySelectorAll('*')].filter(vis);
  const shadow = all.filter(e => getComputedStyle(e).boxShadow !== 'none').length;
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}]/u;
  const emoji = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && EMO.test(n.textContent))).map(e => e.textContent.trim().slice(0, 12));
  const odd = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !['400', '600'].includes(getComputedStyle(e).fontWeight)).map(e => getComputedStyle(e).fontWeight + ' ' + e.textContent.trim().slice(0, 12));
  const small = all.filter(e => (e.tagName === 'BUTTON' || e.tagName === 'SELECT') && (e.getBoundingClientRect().height < 32 || e.getBoundingClientRect().width < 32)).map(e => e.tagName + ' ' + (e.textContent || '').trim().slice(0, 12) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  const side = all.filter(e => { const cs = getComputedStyle(e); const w = ['Left', 'Right', 'Top', 'Bottom'].map(s => cs['border' + s + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + s + 'Width']) || 0); const mx = Math.max(...w); return mx >= 2 && w.filter(x => x === mx).length === 1 && w.filter(x => x > 0).length <= 2; }).map(e => e.className);
  const over = document.documentElement.scrollWidth > window.innerWidth + 1;
  return { shadow, emoji, odd, small, side, over };
};
const judge = (name, m) => ok(name + ' — 그림자 0 · 그림 문자 0 · 굵기 400·600 · 32px 미만 누름 자리 0 · 한쪽 굵은 선 0 · 가로 넘침 0',
  m && m.shadow === 0 && !m.emoji.length && !m.odd.length && !m.small.length && !m.side.length && !m.over,
  m ? ('그림자 ' + m.shadow + ' · 그림 문자 ' + m.emoji.join(',') + ' · 굵기 ' + m.odd.slice(0, 3).join(',') + ' · 작은 ' + m.small.slice(0, 3).join(',') + ' · 한쪽 ' + m.side.slice(0, 3).join(',') + ' · 넘침 ' + m.over) : '없음');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', '2026-12'); localStorage.setItem('pp_pgView', 'cal'); } catch (e) { } });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(at(WED));
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  page.on('dialog', d => d.dismiss().catch(() => { }));
  await page.route('**/rest/v1/**', serve);
  await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
  await wait(1500);
  ok('오늘이 수요일 2026-12-09 로 고정', (await page.evaluate(() => ppToday())) === WED);
  // 도우미
  await page.evaluate(() => {
    window.__a = id => _cache.assignments.find(x => x.id === id);
    window.__ln = (id, src) => (src || __a(id).schedule).map(s => s.date + ' ' + (s.unit || '') + (s.done ? ' ✓' : '') + (s.hwStatus ? ' ' + s.hwStatus : ''));
    window.__deep = o => JSON.stringify(JSON.parse(JSON.stringify(o)), (k, v) => (v && typeof v === 'object' && !Array.isArray(v)) ? Object.fromEntries(Object.entries(v).sort()) : v);
    window.__note = () => (document.getElementById('hf-note') || {}).innerText || '';
    window.__read = id => __ln(id, _hwSchedOf(__a(id)) || []);
    window.__same = id => __read(id).join('|') === __ln(id).join('|');
    window.__fut = (id, from) => (_hwSchedOf(__a(id)) || []).filter(s => s.date >= (from || ppToday()) && !s.done && !ppIsFlexDefer(s));
    window.__dateOf = (id, u) => { const s = (_hwSchedOf(__a(id)) || []).find(x => x.unit === u && !x.done && !ppIsFlexDefer(x)); return s ? s.date : ''; };
    window.__inOrder = id => { const f = __fut(id).map(s => +String(s.unit).slice(1)); return f.every((v, i) => !i || v > f[i - 1]); };
    window.__rev = list => { const f = list.map(s => +String(s.unit).slice(1)); let n = 0; f.forEach((v, i) => { if (i && v < f[i - 1]) n++; }); return n; };
  });
  // 앞날 자리를 ppHwRelay 로 고른다 (핀 많은 숙제는 고른 뒤 앞 14줄을 핀으로) — 가짜 서버에도 같은 값
  const norm = await page.evaluate(() => {
    const out = {};
    for (const id of ['cs-a1', 'cs-a2', 'cs-a3', 'cs-a4']) {
      const a = __a(id); const r = ppHwRelay(a, { cutoff: ppToday(), defer: false });
      a.schedule = r.schedule; a.due = r.schedule[r.schedule.length - 1].date;
      if (id === 'cs-a2') { a.pins = {}; r.schedule.filter(s => s.date >= ppToday()).slice(0, 14).forEach(s => { a.pins[s.date] = s.unit; }); }
      out[id] = JSON.parse(JSON.stringify(a));
    }
    return out;
  });
  Object.entries(norm).forEach(([id, a]) => { const i = D.assignments.findIndex(x => x.id === id); D.assignments[i] = a; });
  const st0 = await page.evaluate(() => ({ a1: __ln('cs-a1'), same: ['cs-a1', 'cs-a2', 'cs-a3', 'cs-a4'].every(__same), pins2: Object.keys(__a('cs-a2').pins).length, dn2: Object.values(__a('cs-a2').dayN).filter(v => v === 0).length }));
  ok('처음 — U5 12/9 · (12/12 쉬기) · U6 12/13 · U7 12/14 · U8 12/16 · U9 12/19, 저장 = 읽기, 핀 많은 숙제 핀 14 · 0 몫 17',
    st0.a1.slice(4, 9).join('|') === '2026-12-09 U5|2026-12-13 U6|2026-12-14 U7|2026-12-16 U8|2026-12-19 U9' && st0.same && st0.pins2 === 14 && st0.dn2 === 17, JSON.stringify(st0.a1.slice(3, 9)) + ' ' + st0.pins2 + '/' + st0.dn2);
  const deep = id => page.evaluate(id => __deep(__a(id)), id);
  const move = (aid, from, to, o) => page.evaluate(async ({ aid, from, to, o }) => { await hwMoveLine(aid, from, to, o); await new Promise(r => setTimeout(r, 250)); }, { aid, from, to, o });
  const undo = () => page.evaluate(async () => { await hfUndo(); await new Promise(r => setTimeout(r, 250)); });
  const days12 = async (id, want) => { let okd = true; for (const d of ['2026-12-10', '2026-12-11']) { await page.clock.setFixedTime(at(d)); okd = okd && await page.evaluate(({ id, want }) => want.every(([u, ds]) => __dateOf(id, u) === ds), { id, want }); } await page.clock.setFixedTime(at(WED)); return okd; };

  console.log('\n[1] 다음 월요일 U7 → 그 주 토요일 (뒤가 낸 요일대로 함께)');
  const b1 = await deep('cs-a1');
  const before1 = await page.evaluate(() => __ln('cs-a1'));
  resetW();
  await move('cs-a1', '2026-12-14', '2026-12-19');
  let s = await page.evaluate(() => ({ w: ['U5', 'U6', 'U7', 'U8', 'U9', 'U10'].map(u => __dateOf('cs-a1', u)), mon: __fut('cs-a1').filter(x => x.date === '2026-12-14' || x.date === '2026-12-16').length,
    same: __same('cs-a1'), order: __inOrder('cs-a1'), note: __note(), rest: __a('cs-a1').dayHow && __a('cs-a1').dayHow['2026-12-12'], due: __a('cs-a1').due }));
  ok('U7 토 12/19 · U8 일 12/20 · U9 월 12/21 · U10 수 12/23 · U5 · U6 은 그대로 · 사이의 월 · 수(12/14 · 12/16)에 줄 0 · 쓰기 1건',
    s.w.join(',') === '2026-12-09,2026-12-13,2026-12-19,2026-12-20,2026-12-21,2026-12-23' && s.mon === 0 && writes.by.assignments === 1, s.w.join(',') + ' 사이 ' + s.mon + ' ' + JSON.stringify(writes.by));
  ok('저장 = 읽기 · 앞날 단원 순서 = 교재 순서 · 12/12 쉬기는 그대로', s.same && s.order && s.rest === 'rest', JSON.stringify({ same: s.same, order: s.order, rest: s.rest }));
  ok("알림 띠 'U7 12/14 → 12/19 · 뒤 n줄도 요일대로 밀렸어요 · 끝나는 날 … → …' · [되돌리기] · [이 줄만 옮기기]",
    /U7 12\/14 → 12\/19 · 뒤 \d+줄도 요일대로 밀렸어요 · 끝나는 날 \d+\/\d+ → \d+\/\d+/.test(s.note) && /되돌리기/.test(s.note) && /이 줄만 옮기기/.test(s.note), s.note.replace(/\s+/g, ' '));
  await page.screenshot({ path: path.join(OUT, 'note_move.png') });
  judge('알림 띠 (1440)', await page.evaluate(MEASURE, { sel: '#hf-note' }));
  ok('오늘이 12/10 · 12/11 이어도 같은 날짜', await days12('cs-a1', [['U7', '2026-12-19'], ['U8', '2026-12-20'], ['U9', '2026-12-21']]), '');
  await page.evaluate(async () => { const rows = await supaFetchBySid('assignments', 'cs-s1'); _cache.assignments = _cache.assignments.filter(x => x.sid !== 'cs-s1').concat(rows); });
  ok('자료를 다시 받아도 같다', await page.evaluate(() => __same('cs-a1') && __dateOf('cs-a1', 'U7') === '2026-12-19'), '');
  // 주간 플래너 — 그 주 표의 날짜 칸
  const wp = await page.evaluate(async () => { wpOpen('cs-c1'); _wpSet('from', '2026-12-14'); await new Promise(r => setTimeout(r, 200));
    const tx = ds => { const tr = document.querySelector('#wp-view tr[data-ds="' + ds + '"]'); return tr ? tr.innerText.replace(/\s+/g, ' ') : ''; };
    const o = { mon: tx('2026-12-14'), sat: tx('2026-12-19'), sun: tx('2026-12-20') }; closeM('m-wp'); return o; });
  ok('주간 플래너 — 12/14 에 잇기 단어책 줄 없음 · 12/19 에 U7 · 12/20 에 U8', !/잇기 단어책/.test(wp.mon) && /U7/.test(wp.sat) && /U8/.test(wp.sun), JSON.stringify(wp));
  // [이 줄만 옮기기]
  resetW();
  await page.evaluate(async () => { const b = [...document.querySelectorAll('#hf-note button')].find(x => /이 줄만 옮기기/.test(x.textContent)); if (b) b.click(); await new Promise(r => setTimeout(r, 400)); });
  s = await page.evaluate(() => ({ ln: __read('cs-a1'), same: __same('cs-a1'), u7: __dateOf('cs-a1', 'U7') }));
  const rest = l => l.filter(x => !/ U7$/.test(x));
  ok('[이 줄만 옮기기] → U7 만 토 12/19 · U8 부터는 옮기기 전 날짜와 같다 · 저장 = 읽기',
    s.u7 === '2026-12-19' && rest(s.ln).join('|') === rest(before1).join('|') && s.same, s.ln.slice(4, 10).join(','));
  await undo();
  ok('[되돌리기] → 숙제가 옮기기 전과 한 글자도 다르지 않다', (await deep('cs-a1')) === b1, '');

  console.log('\n[2] U8 을 오늘에 (앞 단원 U6 · U7 이 뒤에 있음)');
  resetW();
  await move('cs-a1', '2026-12-16', WED);
  s = await page.evaluate(() => ({ note: __note(), u8: __dateOf('cs-a1', 'U8') }));
  ok("쓰기 0건 · 알림 띠 '앞 단원 U6(12/13)보다 앞에는 놓을 수 없어요' + [U6부터 함께 옮기기]", !writes.n && /앞 단원 U6\(12\/13\)보다 앞에는 놓을 수 없어요/.test(s.note) && /U6부터 함께 옮기기/.test(s.note) && s.u8 === '2026-12-16', s.note.replace(/\s+/g, ' ') + ' ' + JSON.stringify(writes.by));
  await page.evaluate(async () => { const b = [...document.querySelectorAll('#hf-note button')].find(x => /함께 옮기기/.test(x.textContent)); if (b) b.click(); await new Promise(r => setTimeout(r, 400)); });
  s = await page.evaluate(() => ({ w: ['U5', 'U6', 'U7', 'U8'].map(u => __dateOf('cs-a1', u)), order: __inOrder('cs-a1'), same: __same('cs-a1') }));
  ok('누르면 U6 오늘 (U5 와 같은 날) · U7 12/13 · U8 12/14 차례로 · 쓰기 1건', s.w.join(',') === '2026-12-09,2026-12-09,2026-12-13,2026-12-14' && s.order && s.same && writes.by.assignments === 1, s.w.join(',') + ' ' + JSON.stringify(writes.by));
  await undo();
  ok('[되돌리기] → 한 글자도 다르지 않다', (await deep('cs-a1')) === b1, '');

  console.log('\n[3] 지난 토요일 안 한 줄 U4 → 오늘');
  resetW();
  await move('cs-a1', '2026-12-05', WED);
  s = await page.evaluate(() => ({ past: __read('cs-a1').filter(x => x.slice(0, 10) < ppToday()), w: ['U4', 'U5', 'U6', 'U7'].map(u => __dateOf('cs-a1', u)), today: __fut('cs-a1').filter(x => x.date === ppToday()).map(x => x.unit), same: __same('cs-a1'), order: __inOrder('cs-a1'), note: __note() }));
  ok('지난 줄에 U4 0 · 연기 흔적 0 · 오늘 U4 한 줄 · U5 12/13 · U6 12/14 · U7 12/16 (한 칸씩) · 쓰기 1건',
    !s.past.some(x => / U4/.test(x)) && !s.past.some(x => /defer/.test(x)) && s.today.join() === 'U4' && s.w.join(',') === '2026-12-09,2026-12-13,2026-12-14,2026-12-16' && writes.by.assignments === 1, JSON.stringify(s));
  ok('저장 = 읽기 · 순서 = 교재 순서', s.same && s.order, '');
  ok('오늘이 12/10 · 12/11 이어도 같은 날짜', await days12('cs-a1', [['U5', '2026-12-13'], ['U6', '2026-12-14']]), '');
  // 수업 기록이 U6 까지 확인된 상태
  await page.evaluate(() => { _cache.lessons.push({ id: 'cs-l1', sid: 'cs-s1', classId: 'cs-c1', date: '2026-12-07', att: 'normal', materials: { vocab: { book: '지어낸 잇기 단어책', bookId: 'cs-tb1', unit: 'U6' } } }); });
  s = await page.evaluate(() => ({ u4: __dateOf('cs-a1', 'U4'), order: __inOrder('cs-a1') }));
  ok('수업 기록이 U6 까지 확인된 상태에서도 U4 가 오늘에 남는다', s.u4 === WED && s.order, JSON.stringify(s));
  // 수업 저장으로 다시 깔기 (ppHwRelay · defer) — 순서가 뒤집히지 않는다
  s = await page.evaluate(() => { const a = __a('cs-a1'); const r = ppHwRelay(a, { cutoff: '2026-12-10', picked: ['U4'], defer: true }); return { rev: __rev(r.schedule.filter(x => x.date >= '2026-12-10' && !x.done && !ppIsFlexDefer(x))), n: r.schedule.length }; });
  ok('수업 저장의 다시 깔기(ppHwRelay)로도 앞날 줄 순서가 뒤집히지 않는다', s.rev === 0, JSON.stringify(s));
  await page.evaluate(() => { _cache.lessons = _cache.lessons.filter(l => l.id !== 'cs-l1'); });
  await undo();
  ok('[되돌리기] → 한 글자도 다르지 않다', (await deep('cs-a1')) === b1, '');
  ok('학생 → 숙제 — 밀린 줄 옆에 [오늘부터 이어서]', await page.evaluate(() => /오늘부터 이어서/.test(_spHwNowRowHtml(__a('cs-a1'), null, 'cs-s1'))), '');

  console.log('\n[4] 앞날 줄 U6 → 지난 월요일');
  resetW();
  await move('cs-a1', '2026-12-13', '2026-12-07');
  s = await page.evaluate(() => ({ mon: __read('cs-a1').filter(x => x.startsWith('2026-12-07')), w: ['U7', 'U8', 'U9'].map(u => __dateOf('cs-a1', u)), same: __same('cs-a1'), order: __inOrder('cs-a1'), note: __note() }));
  ok('월요일에 U6 안 한 줄 · U7 이 U6 이 있던 12/13 · U8 12/14 · U9 12/16 (한 칸씩 당겨짐) · 쓰기 1건',
    s.mon.join() === '2026-12-07 U6' && s.w.join(',') === '2026-12-13,2026-12-14,2026-12-16' && s.same && s.order && writes.by.assignments === 1, JSON.stringify(s));
  ok('알림 띠에 당겨졌어요 · [완료로 표시]', /당겨졌어요/.test(s.note) && /완료로 표시/.test(s.note), s.note.replace(/\s+/g, ' '));
  await undo();
  ok('[되돌리기] → 한 글자도 다르지 않다', (await deep('cs-a1')) === b1, '');

  console.log('\n[5] 핀 14 · 0 몫 17 인 숙제 — 둘째 줄 쉬기');
  const b2 = await deep('cs-a2');
  s = await page.evaluate(() => {
    const f = __fut('cs-a2'); const d2 = f[1].date, u2 = f[1].unit;
    // 지금 방식(그 날 dayN 0 · 핀만 지움)이었다면
    const a = JSON.parse(JSON.stringify(__a('cs-a2'))); a.dayN[d2] = 0; delete a.pins[d2];
    const old = ppHwRelay(a, { cutoff: ppToday(), defer: false }).schedule.filter(x => x.date >= ppToday() && !x.done);
    return { d2, u2, oldRev: __rev(old) };
  });
  ok('(사실 확인) 지금 방식이면 앞날 단원 순서가 뒤집힌다', s.oldRev > 0, '뒤집힘 ' + s.oldRev);
  resetW();
  await page.evaluate(async d => { await hwCascade('cs-a2', { kind: 'rest', date: d }); await new Promise(r => setTimeout(r, 250)); }, s.d2);
  const r5 = await page.evaluate(({ u2 }) => { const f = __fut('cs-a2'); return { rev: __rev(f), u2d: __dateOf('cs-a2', u2), third: f[1] && f[1].date, same: __same('cs-a2') }; }, s);
  ok('쉬기 뒤 앞날 줄의 단원 순서 = 교재 순서 (뒤집힘 0) · 둘째 단원은 다음 낼 요일 · 저장 = 읽기 · 쓰기 1건', r5.rev === 0 && r5.u2d === '2026-12-13' && r5.same && writes.by.assignments === 1, JSON.stringify(r5));
  await undo();
  ok('[되돌리기] → 한 글자도 다르지 않다', (await deep('cs-a2')) === b2, '');

  console.log('\n[6] 여기부터 요일대로 다시 깔기 (쉬기 · 한 단원 더는 남긴다)');
  const b3 = await deep('cs-a3');
  const pre6 = await page.evaluate(() => ({ pinU20: __dateOf('cs-a3', 'U20'), d23: __fut('cs-a3').filter(x => x.date === '2026-12-23').map(x => x.unit) }));
  resetW();
  await page.evaluate(async () => { await hwRelayFrom('cs-a3', '2026-12-13'); await new Promise(r => setTimeout(r, 250)); });
  s = await page.evaluate(() => { const a = __a('cs-a3'); const F = '2026-12-13';
    return { pins: Object.keys(a.pins || {}).filter(d => d >= F).length, mv: Object.keys(a.dayN || {}).filter(d => d >= F && !['rest', 'more'].includes((a.dayHow || {})[d])),
      d19: __fut('cs-a3').filter(x => x.date === '2026-12-19').length, d16: __fut('cs-a3').filter(x => x.date === '2026-12-16').length, order: __inOrder('cs-a3'), same: __same('cs-a3'), note: __note() }; });
  ok("그 날 뒤 pins 0 · 옮기기 흔적 dayN 0 · 'rest' 날(12/19) 줄 0 · 'more' 날(12/16) 두 줄", s.pins === 0 && !s.mv.length && s.d19 === 0 && s.d16 === 2, JSON.stringify(s) + ' 전 ' + JSON.stringify(pre6));
  ok('순서 = 교재 순서 · 저장 = 읽기 · 알림 띠에 바뀐 줄 수 · [되돌리기] · 쓰기 1건', s.order && s.same && /다시 깔았어요 · \d+줄 바뀜/.test(s.note) && /되돌리기/.test(s.note) && writes.by.assignments === 1, s.note.replace(/\s+/g, ' '));
  await undo();
  ok('[되돌리기] → 한 글자도 다르지 않다', (await deep('cs-a3')) === b3, '');

  console.log('\n[7] 기간 규칙 — 12/27~1/31 매일 · 2월은 keep 날짜만');
  const b4 = await deep('cs-a4');
  resetW();
  await move('cs-a4', WED, '2026-12-12');
  s = await page.evaluate(() => { const f = __fut('cs-a4');
    const dec = f.filter(x => x.date >= '2026-12-27' && x.date <= '2027-01-31').map(x => x.date);
    const feb = f.filter(x => x.date >= '2027-02-01' && x.date <= '2027-02-28').map(x => x.date);
    return { decN: dec.length, decUniq: new Set(dec).size, feb: [...new Set(feb)], u1: __dateOf('cs-a4', 'U1'), order: __inOrder('cs-a4'), same: __same('cs-a4'), today: f.filter(x => x.date === ppToday()).length }; });
  ok('밀린 줄이 기간 안에서는 매일 한 줄씩(36일 36줄) · 2월은 keep 날짜(2/3 · 2/10 · 2/17)에만 · 순서 그대로',
    s.u1 === '2026-12-12' && s.today === 0 && s.decN === 36 && s.decUniq === 36 && s.feb.join(',') === '2027-02-03,2027-02-10,2027-02-17' && s.order && s.same, JSON.stringify(s));
  await undo();
  ok('[되돌리기] → 한 글자도 다르지 않다', (await deep('cs-a4')) === b4, '');

  console.log('\n[8] 앞날 줄 미리 완료 → [뒤 일정 한 칸씩 당기기]');
  resetW();
  await page.evaluate(async () => { await pgHwToggle('cs-c1', 'cs-a1', '2026-12-13', true); await new Promise(r => setTimeout(r, 250)); });
  s = await page.evaluate(() => ({ note: __note(), w: ['U7', 'U8'].map(u => __dateOf('cs-a1', u)), done: (__a('cs-a1').schedule.find(x => x.unit === 'U6') || {}).done }));
  ok("미리 완료 → 쓰기는 완료 1건뿐 · 다른 줄 그대로 · 알림 띠 'U6 미리 완료' + [뒤 일정 한 칸씩 당기기]",
    writes.n === 1 && s.done && s.w.join(',') === '2026-12-14,2026-12-16' && /U6 미리 완료/.test(s.note) && /뒤 일정 한 칸씩 당기기/.test(s.note), JSON.stringify(s) + ' ' + JSON.stringify(writes.by));
  const b8 = await deep('cs-a1');
  resetW();
  await page.evaluate(async () => { const b = [...document.querySelectorAll('#hf-note button')].find(x => /당기기/.test(x.textContent)); if (b) b.click(); await new Promise(r => setTimeout(r, 400)); });
  s = await page.evaluate(() => ({ w: ['U7', 'U8', 'U9'].map(u => __dateOf('cs-a1', u)), d13: __read('cs-a1').filter(x => x.startsWith('2026-12-13')), same: __same('cs-a1'), order: __inOrder('cs-a1') }));
  ok('누르면 U7 이 12/13(U6 완료와 같은 날) · U8 12/14 · U9 12/16 · 쓰기 1건', s.w.join(',') === '2026-12-13,2026-12-14,2026-12-16' && s.d13.length === 2 && s.same && s.order && writes.by.assignments === 1, JSON.stringify(s));
  await undo();
  ok('[되돌리기] → 미리 완료한 상태와 한 글자도 다르지 않다', (await deep('cs-a1')) === b8, '');
  await page.evaluate(async () => { await pgHwToggle('cs-c1', 'cs-a1', '2026-12-13', true); await new Promise(r => setTimeout(r, 200)); });   // 완료 취소
  ok('완료 취소 뒤 처음과 같은 일정', await page.evaluate(() => ['U6', 'U7'].map(u => __dateOf('cs-a1', u)).join(',')) === '2026-12-13,2026-12-14', '');

  console.log('\n[9] 줄 메뉴 · 쓰지 않는 길');
  const menu = async ds => page.evaluate(ds => { pgHwRowMenu(null, 'cs-c1', 'cs-a1', ds); const m = document.querySelector('.pg-cell-menu'); const t = m ? m.innerText : ''; pgMenuClose(); return t; }, ds);
  const mPast = await menu('2026-12-05'), mFut = await menu('2026-12-16');
  ok("지난 줄 메뉴에 '오늘부터 이어서'(이 단원을 오늘에 놓고 뒤를 한 칸씩 밀어요)", /오늘부터 이어서/.test(mPast) && /이 단원을 오늘에 놓고 뒤를 한 칸씩 밀어요/.test(mPast) && !/여기부터 요일대로/.test(mPast), mPast.replace(/\s+/g, ' '));
  ok("오늘 이후 줄 메뉴에 '여기부터 요일대로 다시 깔기'(이 줄 뒤의 손으로 옮긴 날짜를 풀어요)", /여기부터 요일대로 다시 깔기/.test(mFut) && /이 줄 뒤의 손으로 옮긴 날짜를 풀어요/.test(mFut) && !/오늘부터 이어서/.test(mFut), mFut.replace(/\s+/g, ' '));
  // 교재형이 아닌 반복 숙제 — 그 줄 날짜만 (지금과 같다)
  const w0 = await page.evaluate(() => __ln('cs-w1'));
  await move('cs-w1', '2026-12-13', '2026-12-14');
  s = await page.evaluate(() => ({ ln: __ln('cs-w1'), note: __note() }));
  ok('교재형이 아닌 반복 숙제 — 그 줄 날짜만 바뀌고 다른 줄 그대로 (이 줄만 옮기기 단추 없음)', s.ln.join('|') === w0.join('|').replace('2026-12-13 ', '2026-12-14 ') && !/이 줄만 옮기기/.test(s.note), s.ln.join(','));
  await undo();
  // 체험 모드
  resetW();
  await page.evaluate(async () => { const o = window.ppSandbox; window.ppSandbox = () => true; try {
    await hwMoveLine('cs-a1', '2026-12-14', '2026-12-19'); await hwMoveLine('cs-a1', '2026-12-05', ppToday()); await hwCascade('cs-a1', { kind: 'rest', date: '2026-12-13' }); await hwRelayFrom('cs-a1', '2026-12-13'); await hwCascade('cs-a1', { kind: 'more', date: '2026-12-13' });
  } finally { window.ppSandbox = o; } await new Promise(r => setTimeout(r, 200)); });
  ok('체험 모드에서는 모든 조정이 쓰기 0건', !writes.n, JSON.stringify(writes.by));
  ok('여기까지 숙제 cs-a1 이 처음과 한 글자도 다르지 않다', (await deep('cs-a1')) === b1, '');
  // 390 에서 알림 띠
  await page.setViewportSize({ width: 390, height: 800 });
  await move('cs-a1', '2026-12-14', '2026-12-19');
  await page.screenshot({ path: path.join(OUT, 'note_390.png') });
  judge('알림 띠 (390)', await page.evaluate(MEASURE, { sel: '#hf-note' }));
  await undo();
  await page.setViewportSize({ width: 320, height: 700 });
  await move('cs-a1', '2026-12-14', '2026-12-19');
  judge('알림 띠 (320)', await page.evaluate(MEASURE, { sel: '#hf-note' }));
  await undo();

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
