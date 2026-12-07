require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// fix/hw-move-past — 숙제 줄을 지난 날로도 옮기기 (2026-12-06). 오늘은 수요일 2026-12-09 로 고정.
// 가짜 서버만 쓴다. 이름·책·단원은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'hwmove') : path.join(__dirname, 'shots', 'hwmove');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const WED = '2026-12-09';
const at = ds => new Date(ds + 'T12:00:00+09:00');
const U = Array.from({ length: 10 }, (_, i) => 'U' + (i + 1));
// 교재형 — 화·목·금, U1(12/4 금, 함) · U2(12/8 화, 안 함) · U3(12/10 목) …
const DATES = ['2026-12-04', '2026-12-08', '2026-12-10', '2026-12-11', '2026-12-15', '2026-12-17', '2026-12-18', '2026-12-22', '2026-12-24', '2026-12-25'];
const A1S = DATES.map((d, i) => Object.assign({ date: d, book: '지어낸 이동 단어책', unit: U[i] }, i === 0 ? { done: true, doneBy: 'student' } : {}));
// 하루 세 단원인 지난 날(12/7)이 있는 교재형
const A2S = [{ date: '2026-12-07', book: '지어낸 꽉찬 책', unit: 'U1' }, { date: '2026-12-07', book: '지어낸 꽉찬 책', unit: 'U2' }, { date: '2026-12-07', book: '지어낸 꽉찬 책', unit: 'U3' }, { date: '2026-12-10', book: '지어낸 꽉찬 책', unit: 'U4' }];
// 교재형이 아닌 반복 숙제 — 토·일 (11/28 ~ 12/27), 지난 안 한 줄 12/5 · 12/6
const WK = []; for (let d = new Date('2026-11-28T12:00:00'); d <= new Date('2026-12-27T12:00:00'); d.setDate(d.getDate() + 1)) { if ([0, 6].includes(d.getDay())) { const ds = d.toISOString().slice(0, 10); WK.push(Object.assign({ date: ds, book: '지어낸 주말 읽기', unit: '' }, ds < '2026-12-05' ? { done: true, doneBy: 'student' } : {})); } }
const book = (id, title) => ({ id, type: 'textbook', title, category: '어휘', unitOrder: U, units: Object.fromEntries(U.map(k => [k, [{ word: 'm' + k, ko: '뜻' }]])) });
const D = {
  students: [{ id: 'mv-s1', name: '지어낸학생', grade: '초4', pin: '0001', fee: 0 }],
  classes: [{ id: 'mv-c1', name: '보기반 옮기기', active: true, days: ['월', '수'], studentIds: ['mv-s1'], crossSkip: false, autoHw: false, commonMaterials: {} }],
  global_textbooks: [book('mv-tb1', '지어낸 이동 단어책'), book('mv-tb2', '지어낸 꽉찬 책'), book('mv-tb3', '지어낸 자동 단어책')],
  assignments: [
    { id: 'mv-a1', sid: 'mv-s1', category: 'recur', type: 'textbook', bookId: 'mv-tb1', bookTitle: '지어낸 이동 단어책', recurRule: 'custom', recurDays: ['화', '목', '금'], auto: true, flex: true, classId: 'mv-c1', date: '2026-12-04', due: '2026-12-25', schedule: A1S },   // 라이브처럼 flex · auto 둘 다
    { id: 'mv-a3', sid: 'mv-s1', category: 'recur', type: 'textbook', bookId: 'mv-tb3', bookTitle: '지어낸 자동 단어책', recurRule: 'custom', recurDays: ['화', '목', '금'], auto: true, classId: 'mv-c1', date: '2026-12-04', due: '2026-12-25', schedule: A1S.map(x => ({ ...x, book: '지어낸 자동 단어책' })) },   // auto 이고 flex 아님
    { id: 'mv-a2', sid: 'mv-s1', category: 'recur', type: 'textbook', bookId: 'mv-tb2', bookTitle: '지어낸 꽉찬 책', recurRule: 'custom', recurDays: ['월', '목'], auto: false, flex: true, classId: 'mv-c1', date: '2026-12-07', due: '2026-12-10', schedule: A2S },
    { id: 'mv-w1', sid: 'mv-s1', category: 'recur', type: 'recur', bookTitle: '지어낸 주말 읽기', recurRule: 'weekend', classId: 'mv-c1', date: '2026-11-28', due: '2026-12-27', schedule: WK },
    { id: 'mv-w2', sid: 'mv-s1', category: 'recur', type: 'recur', bookTitle: '지어낸 자동 주말', recurRule: 'weekend', auto: true, classId: 'mv-c1', date: '2026-11-28', due: '2026-12-27', schedule: WK.map(s => ({ date: s.date, book: '지어낸 자동 주말', unit: '' })) },   // 끝낸 줄이 없는 자동 진행 숙제
    { id: 'mv-c5', sid: 'mv-s1', category: 'class5', type: 'class5', bookTitle: '클래스5', date: '2026-12-07', due: '2026-12-20', schedule: [{ date: '2026-12-07', book: 'Reading Sketch 3', unit: 'Unit 01' }, { date: '2026-12-14', book: 'Reading Sketch 3', unit: 'Unit 02' }] },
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
  return { shadow, emoji, odd, small, side };
};
const judge = (name, m) => ok(name + ' — 그림자 0 · 그림 문자 0 · 굵기 400·600 · 32px 미만 누름 자리 0 · 한쪽 굵은 선 0',
  m && m.shadow === 0 && !m.emoji.length && !m.odd.length && !m.small.length && !m.side.length,
  m ? ('그림자 ' + m.shadow + ' · 그림 문자 ' + m.emoji.join(',') + ' · 굵기 ' + m.odd.slice(0, 3).join(',') + ' · 작은 ' + m.small.slice(0, 3).join(',') + ' · 한쪽 ' + m.side.slice(0, 3).join(',')) : '없음');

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
    window.__key = o => JSON.stringify(o, Object.keys(o).sort());
    window.__deep = o => JSON.stringify(JSON.parse(JSON.stringify(o)), (k, v) => (v && typeof v === 'object' && !Array.isArray(v)) ? Object.fromEntries(Object.entries(v).sort()) : v);
    window.__note = () => (document.getElementById('hf-note') || {}).innerText || '';
    window.__read = id => __ln(id, _hwSchedOf(__a(id)) || []);
    window.__same = id => __read(id).join('|') === __ln(id).join('|');
  });
  // 2026-12-06 feat/hw-cascade — 교재형의 기본 옮기기가 '뒤도 함께' 로 바뀌어, 이 검사는 [이 줄만 옮기기] 길({only:true})로 뜻을 지킨다
const move = (aid, from, to) => page.evaluate(async ({ aid, from, to }) => { await hwMoveLine(aid, from, to, { only: true }); await new Promise(r => setTimeout(r, 300)); }, { aid, from, to });
  const undo = () => page.evaluate(async () => { await hfUndo(); await new Promise(r => setTimeout(r, 300)); });
  const fut = (l, from) => l.filter(x => x.slice(0, 10) >= from);

  console.log('\n[1] 교재형 — 앞날(목 U3) → 지난 월요일');
  const b0 = await page.evaluate(() => ({ deep: __deep(__a('mv-a1')), ln: __ln('mv-a1') }));
  resetW();
  await move('mv-a1', '2026-12-10', '2026-12-07');
  let s = await page.evaluate(() => ({ ln: __ln('mv-a1'), same: __same('mv-a1'), note: __note() }));
  ok('월요일에 U3 안 한 줄 1개 · 목요일 줄 0개 · 금요일부터 날짜·단원이 전과 같다 · U3 은 앞날에 없다 · 쓰기 1건',
    s.ln.filter(x => x === '2026-12-07 U3').length === 1 && !s.ln.some(x => x.startsWith('2026-12-10')) && fut(s.ln, '2026-12-11').join('|') === fut(b0.ln, '2026-12-11').join('|') && !fut(s.ln, WED).some(x => / U3$/.test(x)) && writes.by.assignments === 1,
    JSON.stringify({ ln: s.ln.slice(0, 6), w: writes.by }));
  ok('저장 뒤 _hwSchedOf 결과가 저장한 일정과 같다', s.same, '');
  ok("알림 '… 12/10 → 12/7 · 지난 날이라 안 한 숙제로 보여요' · [되돌리기] · [완료로 표시] · [앞으로 매주 이렇게] 없음", /12\/10 → 12\/7 · 지난 날이라 안 한 숙제로 보여요/.test(s.note) && /되돌리기/.test(s.note) && /완료로 표시/.test(s.note) && !/앞으로 매주/.test(s.note), s.note.replace(/\s+/g, ' '));
  await page.screenshot({ path: path.join(OUT, 'note_past.png') });
  judge('지난 날로 옮긴 뒤 알림 띠', await page.evaluate(MEASURE, { sel: '#hf-note' }));
  // 다시 받아도 · 오늘이 하루·이틀 지나도
  await page.evaluate(async () => { const rows = await supaFetchBySid('assignments', 'mv-s1'); _cache.assignments = _cache.assignments.filter(x => x.sid !== 'mv-s1').concat(rows); });
  ok('자료를 다시 받아도 같다', await page.evaluate(() => __same('mv-a1') && __ln('mv-a1').includes('2026-12-07 U3')), '');
  // 주간 플래너 — 그 주 표의 놓은 날짜 칸
  const wp = await page.evaluate(async () => { wpOpen('mv-c1'); _wpSet('from', '2026-12-07'); await new Promise(r => setTimeout(r, 200)); const tr = document.querySelector('#wp-view tr[data-ds="2026-12-07"]'); const t = tr ? tr.innerText : ''; closeM('m-wp'); return t; });
  ok('주간 플래너 — 옮긴 줄이 그 주 표의 놓은 날짜(12/7)에 나온다', /지어낸 이동 단어책[\s\S]*U3/.test(wp), wp.replace(/\s+/g, ' '));
  for (const d of ['2026-12-10', '2026-12-11']) {
    await page.clock.setFixedTime(at(d));
    const r = await page.evaluate(() => ({ t: ppToday(), has: __read('mv-a1').includes('2026-12-07 U3') }));
    ok('오늘이 ' + d.slice(5) + ' 이어도 옮긴 줄이 그 날짜에 있다', r.t === d && r.has, JSON.stringify(r));
  }
  await page.clock.setFixedTime(at(WED));
  await undo();
  ok('[되돌리기] → 숙제가 옮기기 전과 한 글자도 다르지 않다', await page.evaluate(d => __deep(__a('mv-a1')) === d, b0.deep), '');

  console.log('\n[2] 교재형 — 지난 화요일 U2 → 금요일');
  resetW();
  await move('mv-a1', '2026-12-08', '2026-12-11');
  s = await page.evaluate(() => ({ ln: __ln('mv-a1'), same: __same('mv-a1') }));
  const others = l => l.filter(x => !x.startsWith('2026-12-08') && !x.startsWith('2026-12-11'));
  ok('화요일에 U2 줄 0개(연기 흔적 0) · 금요일에 원래 단원(U4)과 U2 두 줄 · 다른 줄은 전과 같다 · 쓰기 1건',
    !s.ln.some(x => x.startsWith('2026-12-08')) && s.ln.filter(x => x.startsWith('2026-12-11')).sort().join(',') === '2026-12-11 U2,2026-12-11 U4' && others(s.ln).join('|') === others(b0.ln).join('|') && writes.by.assignments === 1,
    JSON.stringify(s.ln.slice(0, 6)));
  ok('저장 뒤 _hwSchedOf 결과가 저장한 일정과 같다 · 오늘이 하루·이틀 지나도 U2 가 금요일에', s.same && await (async () => { let okd = true; for (const d of ['2026-12-10', '2026-12-11']) { await page.clock.setFixedTime(at(d)); okd = okd && await page.evaluate(() => __read('mv-a1').includes('2026-12-11 U2')); } await page.clock.setFixedTime(at(WED)); return okd; })(), '');
  await undo();
  console.log('\n[3] 수업 기록이 U5 까지 확인된 상태에서 — U2 → 금요일');
  await page.evaluate(() => { _cache.lessons.push({ id: 'mv-l1', sid: 'mv-s1', classId: 'mv-c1', date: '2026-12-07', att: 'normal', materials: { vocab: { book: '지어낸 이동 단어책', bookId: 'mv-tb1', unit: 'U5' } } }); });
  await move('mv-a1', '2026-12-08', '2026-12-11');
  s = await page.evaluate(() => ({ ln: __ln('mv-a1'), read: __read('mv-a1') }));
  ok('U2 가 금요일에 남는다 (저장 · 읽기 모두)', s.ln.includes('2026-12-11 U2') && s.read.includes('2026-12-11 U2'), JSON.stringify(s.read.slice(0, 5)));
  await undo();
  await page.evaluate(() => { _cache.lessons = _cache.lessons.filter(l => l.id !== 'mv-l1'); });
  ok('되돌린 뒤 전과 같다', await page.evaluate(d => __deep(__a('mv-a1')) === d, b0.deep), '');

  console.log('\n[4] 교재형 — 지난 화요일 U2 → 지난 월요일');
  await move('mv-a1', '2026-12-08', '2026-12-07');
  s = await page.evaluate(() => ({ ln: __ln('mv-a1'), same: __same('mv-a1') }));
  ok('그 줄의 날짜만 바뀐다 · 앞날 줄은 전과 같다', s.ln.includes('2026-12-07 U2') && !s.ln.some(x => x.startsWith('2026-12-08')) && fut(s.ln, WED).join('|') === fut(b0.ln, WED).join('|') && s.same, JSON.stringify(s.ln.slice(0, 4)));
  await undo();
  resetW();
  await move('mv-a2', '2026-12-10', '2026-12-07');
  ok("하루에 이미 세 단원인 날에 놓으면 쓰기 0건", !writes.n, JSON.stringify(writes.by));

  console.log('\n[5] 교재형이 아닌 반복 숙제 (토·일)');
  const w0 = await page.evaluate(() => __ln('mv-w1'));
  resetW();
  await move('mv-w1', '2026-12-12', '2026-12-02');
  let w = await page.evaluate(() => ({ ln: __ln('mv-w1'), due: __a('mv-w1').due, note: __note() }));
  ok('앞날 토요일 줄을 지난 수요일에 → 줄 수는 같고 그 줄의 날짜만 바뀐다 · 쓰기 1건', w.ln.length === w0.length && w.ln.includes('2026-12-02 ') && !w.ln.some(x => x.startsWith('2026-12-12')) && writes.by.assignments === 1 && w.due === '2026-12-27', JSON.stringify({ n: w.ln.length, due: w.due }));
  // [완료로 표시]
  const od0 = await page.evaluate(() => hwOverdueDays(__a('mv-w1'), ppToday()));
  await page.evaluate(async () => { [...document.querySelectorAll('#hf-note button')].find(b => /완료로 표시/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 300)); });
  w = await page.evaluate(() => { const l = __a('mv-w1').schedule.find(x => x.date === '2026-12-02'); return { done: l && l.done, by: l && l.doneBy, od: hwOverdueDays(__a('mv-w1'), ppToday()) }; });
  ok("[완료로 표시] → 그 줄 done · doneBy 'teacher' · hwOverdueDays 가 옮기기 전보다 늘지 않는다", w.done && w.by === 'teacher' && w.od <= od0, JSON.stringify({ ...w, od0 }));
  resetW();
  await move('mv-w1', '2026-12-19', '2026-12-13');
  ok('줄이 이미 있는 날에 놓으면 쓰기 0건', !writes.n, '');
  resetW();
  await move('mv-w1', '2026-12-05', '2026-12-15');
  w = await page.evaluate(() => __ln('mv-w1'));
  ok('지난 안 한 줄을 앞날 화요일에 → 날짜만 바뀐다', w.includes('2026-12-15 ') && !w.some(x => x.startsWith('2026-12-05')) && w.length === w0.length && writes.by.assignments === 1, '');
  // 시작일보다 앞
  await move('mv-w1', '2026-12-06', '2026-11-25');
  const cal = await page.evaluate(async () => {
    swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClsDetail('mv-c1'); await new Promise(r => setTimeout(r, 400));
    _pgHwStuId = 'mv-s1'; _pgCalMonth = '2026-11'; renderClsLessons('mv-c1'); await new Promise(r => setTimeout(r, 300));
    const c = document.querySelector('.pg-cal-card .pg-cell[data-ds="2026-11-25"]');
    return { cal: c ? [...c.querySelectorAll('.pg-hwc')].some(e => /주말 읽기/.test(e.getAttribute('title') || '') || /주말/.test(e.textContent)) : false, items: hwDayItems('mv-s1', '2026-11-25').length };
  });
  ok('줄이 숙제 시작일(11/28)보다 앞(11/25)으로 가도 캘린더 · 그날 숙제에 보인다', cal.cal && cal.items >= 1, JSON.stringify(cal));
  await page.evaluate(() => { _pgCalMonth = '2026-12'; renderClsLessons('mv-c1'); });

  console.log('\n[6] auto 이고 flex 가 아닌 반복 숙제 — 읽어도 그대로');
  await move('mv-w2', '2026-12-12', '2026-12-16');
  const w2 = await page.evaluate(() => ({ read: __read('mv-w2'), auto: __a('mv-w2').auto }));
  ok('옮긴 뒤 _hwSchedOf 로 읽어도 옮긴 날짜(12/16) 그대로 · 12/12 없음 (자동 진행 꺼짐)', w2.read.includes('2026-12-16 ') && !w2.read.some(x => x.startsWith('2026-12-12')) && w2.auto === false, JSON.stringify({ auto: w2.auto }));
  const a1auto = await page.evaluate(async () => { await hwMoveLine('mv-a3', '2026-12-10', '2026-12-16', { only: true }); await new Promise(r => setTimeout(r, 300)); const r = { read: __read('mv-a3').includes('2026-12-16 U3'), flex: __a('mv-a3').flex }; await hwMoveLine('mv-a3', '2026-12-11', '2026-12-07', { only: true }); await new Promise(r => setTimeout(r, 300)); r.past = __read('mv-a3').includes('2026-12-07 U4'); return r; });
  ok('교재형 auto 숙제(flex 아님)도 옮긴 뒤 읽어도 그대로 — 앞날·지난 날 모두 (flex 로 들어가 recurRebase 를 타지 않는다)', a1auto.read && a1auto.past && a1auto.flex === true, JSON.stringify(a1auto));

  console.log('\n[7] 완료한 줄 · 클래스5 줄 · 지난 줄 메뉴 · 끌기');
  const r7 = await page.evaluate(async () => {
    _pgHwStuId = 'mv-s1'; _pgCalMonth = '2026-12'; renderClsLessons('mv-c1'); await new Promise(r => setTimeout(r, 300));
    const chip = (ds, aid) => [...document.querySelectorAll('.pg-cal-card .pg-cell[data-ds="' + ds + '"] .pg-hwc')].find(e => (e.getAttribute('onclick') || '').includes(aid));
    const menuOf = async el => { el.click(); await new Promise(r => setTimeout(r, 150)); const m = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].map(b => b.innerText.split('\n')[0]); pgMenuClose(); return m; };
    const done = chip('2026-12-04', 'mv-a1'), c5 = chip('2026-12-14', 'mv-c5'), past = chip('2026-12-08', 'mv-a1');
    return { doneDrag: done && done.getAttribute('draggable'), c5Drag: c5 && c5.getAttribute('draggable'), pastDrag: past && past.getAttribute('draggable'), pastTip: past && past.getAttribute('title'),
      doneMenu: done ? await menuOf(done) : null, c5Menu: c5 ? await menuOf(c5) : null, pastMenu: past ? await menuOf(past) : null };
  });
  // 2026-12-07 feat/hw-drag-all — 완료한 줄도 끌고 메뉴로 옮긴다 · 클래스5 줄은 끌 수 있게 보이되 메뉴엔 까닭 한 줄 (전에는 둘 다 draggable 아님)
  ok('완료한 줄은 draggable · 메뉴에 \'다른 날로 옮기기\' — 클래스5 줄은 draggable · 메뉴엔 \'다른 날로 옮기기\' 대신 까닭', r7.doneDrag === 'true' && r7.c5Drag === 'true' && r7.doneMenu && r7.doneMenu.includes('다른 날로 옮기기') && r7.c5Menu && !r7.c5Menu.includes('다른 날로 옮기기') && r7.c5Menu.some(x => /클래스5/.test(x)), JSON.stringify(r7));
  ok("지난 날의 안 한 줄은 끌 수 있고 title 에 '끌어서 다른 날로' · 메뉴에 '다른 날로 옮기기'", r7.pastDrag === 'true' && /끌어서 다른 날로/.test(r7.pastTip || '') && r7.pastMenu && r7.pastMenu.includes('다른 날로 옮기기') && !r7.pastMenu.includes('이 날 쉬기'), JSON.stringify(r7.pastMenu));
  resetW();
  await move('mv-a1', '2026-12-04', '2026-12-07');
  await move('mv-c5', '2026-12-14', '2026-12-08');
  ok('hwMoveLine 을 바로 불러도 완료한 줄 · 클래스5 줄은 쓰기 0건', !writes.n, JSON.stringify(writes.by));
  // 날짜 고르기 창
  const mp = await page.evaluate(async () => {
    const el = [...document.querySelectorAll('.pg-cal-card .pg-cell[data-ds="2026-12-08"] .pg-hwc')].find(e => (e.getAttribute('onclick') || '').includes('mv-a1'));
    el.click(); await new Promise(r => setTimeout(r, 150));
    [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(b => /다른 날로 옮기기/.test(b.innerText)).click(); await new Promise(r => setTimeout(r, 200));
    // 2026-12-07 feat/hw-drag-all — '다른 날로 옮기기' 는 날짜 칸 고르기 상태로. 날짜 입력 창은 알림 띠의 [날짜로 입력]
    const note = __note();
    [...document.querySelectorAll('#hf-note button')].find(b => /날짜로 입력/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 200));
    const i = document.getElementById('hf-move-d'); return { note, min: i && i.getAttribute('min'), value: i && i.value };
  });
  ok("지난 줄의 날짜 고르기 — 알림 '옮길 날짜 칸을 누르세요' → [날짜로 입력] 창 min 없음 · 처음 값이 오늘", /옮길 날짜 칸을 누르세요/.test(mp.note) && mp.min === null && mp.value === WED, JSON.stringify(mp));
  const pop = await page.$('#hx-pop'); if (pop) await pop.screenshot({ path: path.join(OUT, 'move_pop.png') });
  judge('날짜 고르기 창', await page.evaluate(MEASURE, { sel: '#hx-pop' }));
  // 창으로 달을 넘겨 지난 달로
  resetW();
  await page.evaluate(async () => { document.getElementById('hf-move-d').value = '2026-11-30'; document.getElementById('hf-move-go').click(); await new Promise(r => setTimeout(r, 400)); });
  ok('날짜 고르기 창으로 지난 달(11/30)에 옮긴다 (터치 기기의 길) · 쓰기 1건', await page.evaluate(() => __ln('mv-a1').includes('2026-11-30 U2')) && writes.by.assignments === 1, '');
  await undo();
  // 지난 날 줄을 끌어 앞날에 (DragEvent)
  resetW();
  const dragged = await page.evaluate(async () => {
    renderClsLessons('mv-c1'); await new Promise(r => setTimeout(r, 200));
    const s = [...document.querySelectorAll('.pg-cal-card .pg-cell[data-ds="2026-12-08"] .pg-hwc')].find(e => (e.getAttribute('onclick') || '').includes('mv-a1'));
    const t = document.querySelector('.pg-cal-card .pg-cell[data-ds="2026-12-11"]');
    const dt = new DataTransfer();
    s.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    t.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    t.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    s.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 500));
    return __ln('mv-a1').includes('2026-12-11 U2');
  });
  ok('지난 날 줄을 끌어 앞날 칸에 놓으면 옮겨진다', dragged && writes.by.assignments === 1, '');
  await undo();
  // 숙제 띠 칩을 지난 날 칸에
  resetW();
  const strip = await page.evaluate(async () => {
    const s = document.querySelector('.pg-hws[data-aid="mv-w1"]'); const t = document.querySelector('.pg-cal-card .pg-cell[data-ds="2026-12-02"]');
    if (!s || !t) return 'no';
    const dt = new DataTransfer();
    s.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    t.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 300));
    return 'ok';
  });
  // 2026-12-07 feat/hw-drag-all — 띠 칩은 지난 날에도 놓인다. 이 날(12/2)엔 앞서 옮긴 줄이 있어 [3] 겹침 알림 — 쓰기 0건 (전에는 '지난 날이면 쓰기 0건')
  ok("지난 날 칸에 숙제 띠 칩 — 그 날에 줄이 이미 있으면 쓰기 0건 · 알림 '이 숙제가 이미 있어요'", strip === 'ok' && !writes.n && await page.evaluate(() => /12\/2 에 이 숙제가 이미 있어요/.test(__note())), strip + ' ' + JSON.stringify(writes.by));
  // 체험 모드
  resetW();
  await page.evaluate(async () => { const o = window.ppSandbox; window.ppSandbox = () => true; try { await hwMoveLine('mv-a1', '2026-12-08', '2026-12-07'); await hwMoveLine('mv-a1', '2026-12-10', '2026-12-07'); await hwMoveLine('mv-w1', '2026-12-13', '2026-12-03'); } finally { window.ppSandbox = o; } await new Promise(r => setTimeout(r, 200)); });
  ok('체험 모드에서는 모든 옮기기가 쓰기 0건', !writes.n, JSON.stringify(writes.by));

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
