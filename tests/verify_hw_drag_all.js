require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/hw-drag-all — 숙제 칩은 무엇이든 끌어서 지난 날 · 앞날로 (2026-12-07). 오늘은 수요일 2026-12-09 로 고정.
// 가짜 서버만 쓴다. 이름 · 책 · 단원은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'hwdragall') : path.join(__dirname, 'shots', 'hwdragall');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const WED = '2026-12-09';
const at = ds => new Date(ds + 'T12:00:00+09:00');
const U = Array.from({ length: 10 }, (_, i) => 'U' + (i + 1));
const book = (id, title) => ({ id, type: 'textbook', title, category: '어휘', unitOrder: U, units: Object.fromEntries(U.map(k => [k, [{ word: 'm' + k, ko: '뜻' }]])) });
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const weekends = (from, to) => { const o = []; for (let d = new Date(from + 'T12:00:00'); d <= new Date(to + 'T12:00:00'); d.setDate(d.getDate() + 1)) if ([0, 6].includes(d.getDay())) o.push(ymd(d)); return o; };
// 교재형 (화 · 목 · 금) — U1 12/4 함 · U2 12/8 안 함 · U3 12/10 …
const A1D = ['2026-12-04', '2026-12-08', '2026-12-10', '2026-12-11', '2026-12-15', '2026-12-17', '2026-12-18', '2026-12-22', '2026-12-24', '2026-12-25'];
const A1S = A1D.map((d, i) => Object.assign({ date: d, book: '지어낸 그림 단어책', unit: U[i] }, i === 0 ? { done: true, doneBy: 'student', doneAt: '2026-12-04T09:00:00.000Z' } : {}));
// 교재형 (화 · 목) — 앞날 12/15 U3 을 미리 체크해 둔 숙제
const A2S = [['2026-12-08', 'U1', 1], ['2026-12-10', 'U2'], ['2026-12-15', 'U3', 1], ['2026-12-17', 'U4'], ['2026-12-22', 'U5'], ['2026-12-24', 'U6']]
  .map(([d, u, dn]) => Object.assign({ date: d, book: '지어낸 별 단어책', unit: u }, dn ? { done: true, doneBy: 'student', doneAt: d + 'T10:00:00.000Z' } : {}));
// 교재형이 아닌 반복 숙제 — 토 · 일
const WK = weekends('2026-11-28', '2026-12-27').map(ds => Object.assign({ date: ds, book: '지어낸 주말 읽기', unit: '' }, ds < '2026-12-05' ? { done: true, doneBy: 'student' } : {}));
// 리딩앤 원서 읽기 — 토 3권 · 일 2권
const RN = weekends('2026-12-12', '2026-12-27').map(ds => ({ date: ds, book: '리딩앤', unit: '', n: new Date(ds + 'T12:00:00').getDay() === 6 ? 3 : 2 }));
const D = {
  students: [{ id: 'dg-s1', name: '지어낸학생', grade: '초4', pin: '0001', fee: 0 }],
  classes: [{ id: 'dg-c1', name: '보기반 끌기', active: true, days: ['월', '수'], studentIds: ['dg-s1'], crossSkip: false, commonMaterials: {} }],
  global_textbooks: [book('dg-tb1', '지어낸 그림 단어책'), book('dg-tb2', '지어낸 별 단어책')],
  assignments: [
    { id: 'dg-a1', sid: 'dg-s1', category: 'recur', type: 'textbook', bookId: 'dg-tb1', bookTitle: '지어낸 그림 단어책', recurRule: 'custom', recurDays: ['화', '목', '금'], auto: true, flex: true, classId: 'dg-c1', date: '2026-12-04', due: '2026-12-25', schedule: A1S },
    { id: 'dg-a2', sid: 'dg-s1', category: 'recur', type: 'textbook', bookId: 'dg-tb2', bookTitle: '지어낸 별 단어책', recurRule: 'custom', recurDays: ['화', '목'], flex: true, classId: 'dg-c1', date: '2026-12-08', due: '2026-12-24', schedule: A2S },
    { id: 'dg-w1', sid: 'dg-s1', category: 'recur', type: 'recur', bookTitle: '지어낸 주말 읽기', recurRule: 'weekend', classId: 'dg-c1', date: '2026-11-28', due: '2026-12-27', schedule: WK },
    { id: 'dg-rn', sid: 'dg-s1', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'weekend', rnCount: 3, classId: 'dg-c1', date: '2026-12-12', due: '2026-12-27', schedule: RN },
    { id: 'dg-b1', sid: 'dg-s1', category: 'recur', type: 'recur', bookTitle: '지어낸 일기 쓰기', recurRule: 'custom', recurDays: ['화'], classId: 'dg-c1', date: '2026-12-15', due: '2026-12-22', schedule: [{ date: '2026-12-15', book: '지어낸 일기 쓰기', unit: '' }, { date: '2026-12-22', book: '지어낸 일기 쓰기', unit: '' }] },
    { id: 'dg-b2', sid: 'dg-s1', category: 'recur', type: 'recur', bookTitle: '지어낸 소리 읽기', recurRule: 'custom', recurDays: ['화'], classId: 'dg-c1', date: '2026-12-15', due: '2026-12-22', schedule: [{ date: '2026-12-15', book: '지어낸 소리 읽기', unit: '' }, { date: '2026-12-22', book: '지어낸 소리 읽기', unit: '' }] },
    { id: 'dg-d1', sid: 'dg-s1', category: 'recur', type: 'recur', bookTitle: '지어낸 받아쓰기', recurRule: 'custom', recurDays: ['수'], classId: 'dg-c1', date: '2026-12-02', due: '2026-12-16', schedule: [{ date: '2026-12-02', book: '지어낸 받아쓰기', unit: '', hwStatus: 'defer', hwDeferTo: '2026-12-16', deferWeek: true }, { date: '2026-12-16', book: '지어낸 받아쓰기', unit: '' }] },
    { id: 'dg-c5', sid: 'dg-s1', category: 'class5', type: 'class5', bookTitle: '클래스5', date: '2026-12-14', due: '2026-12-15', schedule: [{ date: '2026-12-14', book: 'Reading Sketch 3', unit: 'Unit 01' }, { date: '2026-12-15', book: 'Reading Sketch 3', unit: 'Unit 02' }] },
    { id: 'dg-x1', sid: 'dg-s1', category: 'vocab', type: 'textbook', bookTitle: '지어낸 한 장 숙제', range: 'p.3', date: '2026-11-20', due: '2026-12-10' },
    { id: 'dg-x2', sid: 'dg-s1', category: 'vocab', type: 'textbook', bookTitle: '지어낸 닷새 숙제', range: 'p.5', date: '2026-12-07', due: '2026-12-11' },
    { id: 'dg-x3', sid: 'dg-s1', category: 'vocab', type: 'textbook', bookTitle: '지어낸 끝낸 숙제', range: 'p.7', date: '2026-11-02', due: '2026-12-08', completedAt: '2026-12-08T10:00:00.000Z', completedBy: 'student' },
  ],
  lessons: [{ id: 'dg-l1', sid: 'dg-s1', classId: 'dg-c1', date: '2026-12-09', att: 'normal', materials: { grammar: { book: '지어낸 문법책', bookId: '', unit: 'U3' } } }],
  tests: [], readings: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], textbooks: [], messages: [], counsels: [],
};
// ── fix/hw-drag-polish — 둘째 학생 · 반 (앞 검사와 섞이지 않게) ──
const A3D = ['2026-12-10', '2026-12-15', '2026-12-17', '2026-12-22', '2026-12-24', '2026-12-29', '2026-12-31', '2027-01-05'];
const A4D = ['2026-11-04', '2026-11-09', '2026-11-11', '2026-11-16', '2026-11-18', '2026-11-23', '2026-11-25', '2026-11-30', '2026-12-02', '2026-12-07'];
const S2 = {
  students: [{ id: 'dg-s2', name: '지어낸둘째', grade: '초3', pin: '0002', fee: 0 }],
  classes: [{ id: 'dg-c2', name: '보기반 손질', active: true, days: ['월', '수'], studentIds: ['dg-s2'], crossSkip: false, commonMaterials: { vocab: { book: '지어낸 그림 단어책', bookId: 'dg-tb1', unit: 'U1' } } }],
  global_textbooks: [book('dg-tb3', '지어낸 달 단어책'), book('dg-tb4', '지어낸 해 단어책')],
  assignments: [
    { id: 'dg-a3', sid: 'dg-s2', category: 'recur', type: 'textbook', bookId: 'dg-tb3', bookTitle: '지어낸 달 단어책', recurRule: 'custom', recurDays: ['화', '목'], flex: true, classId: 'dg-c2', date: '2026-12-10', due: '2027-01-05', schedule: A3D.map((d, i) => ({ date: d, book: '지어낸 달 단어책', unit: U[i] })) },
    { id: 'dg-a4', sid: 'dg-s2', category: 'recur', type: 'textbook', bookId: 'dg-tb4', bookTitle: '지어낸 해 단어책', recurRule: 'custom', recurDays: ['월', '수'], classId: 'dg-c2', date: '2026-11-04', due: '2026-12-07', schedule: A4D.map((d, i) => ({ date: d, book: '지어낸 해 단어책', unit: U[i], done: true, doneBy: 'student', doneAt: d + 'T10:00:00.000Z' })) },
    { id: 'dg-r1', sid: 'dg-s2', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'weekend', rnCount: 2, classId: 'dg-c2', date: '2026-12-12', due: '2026-12-13', schedule: [{ date: '2026-12-12', book: '리딩앤', unit: '', n: 2 }, { date: '2026-12-13', book: '리딩앤', unit: '', n: 2 }] },
    { id: 'dg-r2', sid: 'dg-s2', category: 'recur', type: 'recur', bookTitle: '리딩앤 주말 원서', recurRule: 'custom', recurDays: ['토'], classId: 'dg-c2', date: '2026-12-12', due: '2026-12-12', schedule: [{ date: '2026-12-12', book: '리딩앤', unit: '', n: 1 }] },
    { id: 'dg-x4', sid: 'dg-s2', category: 'vocab', type: 'textbook', bookTitle: '지어낸 하루 숙제', range: 'p.9', date: '2026-11-19', due: '2026-11-19' },
    { id: 'dg-y1', sid: 'dg-s2', category: 'vocab', type: 'textbook', bookTitle: '지어낸 나눠 숙제', date: '2026-12-14', due: '2026-12-16', schedule: [{ date: '2026-12-14', book: '지어낸 나눠 숙제', unit: 'p.1' }, { date: '2026-12-16', book: '지어낸 나눠 숙제', unit: 'p.2' }] },
  ],
};
Object.keys(S2).forEach(k => { D[k] = D[k].concat(S2[k]); });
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
  const mk = async vp => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', '2026-12'); localStorage.setItem('pp_pgView', 'cal'); localStorage.removeItem('pp_pg_layers'); } catch (e) { } });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(at(WED));
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    page.on('dialog', d => d.dismiss().catch(() => { }));
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
    await wait(1500);
    await page.evaluate(() => {
      window.__a = id => _cache.assignments.find(x => x.id === id);
      window.__ln = (id, src) => (src || __a(id).schedule).map(s => s.date + ' ' + (s.unit || '') + (s.done ? ' ✓' : '') + (s.n != null ? ' n' + s.n : '') + (s.hwStatus ? ' ' + s.hwStatus : ''));
      window.__deep = o => JSON.stringify(JSON.parse(JSON.stringify(o)), (k, v) => (v && typeof v === 'object' && !Array.isArray(v)) ? Object.fromEntries(Object.entries(v).sort()) : v);
      window.__note = () => (document.getElementById('hf-note') || {}).innerText || '';
      window.__btns = () => [...document.querySelectorAll('#hf-note button')].map(b => b.textContent.trim()).filter(t => t && t !== '×');
      window.__read = id => __ln(id, _hwSchedOf(__a(id)) || []);
      window.__same = id => __read(id).join('|') === __ln(id).join('|');
      window.__all = () => __deep(_cache.assignments.filter(a => a.sid === 'dg-s1' && !a._deleted).sort((x, y) => x.id < y.id ? -1 : 1));
      window.__cal = async (ym) => { swTab('t-class'); await new Promise(r => setTimeout(r, 200)); openClsDetail('dg-c1'); await new Promise(r => setTimeout(r, 300)); _pgHwStuId = 'dg-s1'; _pgCalMonth = ym || '2026-12'; renderClsLessons('dg-c1'); await new Promise(r => setTimeout(r, 300)); };
      window.__row = (aid, ds, root) => document.querySelector((root || '.pg-cal-card') + ' .pg-hw-row[data-aid="' + aid + '"][data-ds="' + ds + '"]');
      window.__cell = (ds, root) => document.querySelector((root || '.pg-cal-card') + ' .pg-cell[data-ds="' + ds + '"]');
      // 실제 DragEvent 를 차례로 — 인라인 ondragstart · ondragover · ondrop 이 그대로 돈다
      window.__drag = async (src, dst) => {
        if (!src || !dst) return 'no';
        const dt = new DataTransfer();
        src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
        const over = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt });
        dst.dispatchEvent(over);
        const hl = dst.classList.contains('hw-over');
        dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
        src.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
        await new Promise(r => setTimeout(r, 500));
        return { over: over.defaultPrevented, hl };
      };
      window.__undo = async () => { const b = [...document.querySelectorAll('#hf-note button')].find(x => /되돌리기/.test(x.textContent)); if (b) b.click(); else await hfUndo(); await new Promise(r => setTimeout(r, 500)); };
    });
    return { ctx, page };
  };
  const { page } = await mk();
  ok('오늘이 수요일 2026-12-09 로 고정', (await page.evaluate(() => ppToday())) === WED);
  await page.evaluate(() => __cal('2026-12'));
  const base = await page.evaluate(() => __all());

  console.log('\n[1] 캘린더의 숙제 줄은 모두 끌 수 있다');
  const dr = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.pg-cal-card .pg-hw-row')];
    const kind = r => (r.getAttribute('ondragstart') || '').match(/'(line|done|single|c5|defer)'/);
    const has = (aid, ds) => { const r = __row(aid, ds); return r ? r.getAttribute('draggable') : 'none'; };
    return { n: rows.length, notDrag: rows.filter(r => r.getAttribute('draggable') !== 'true').map(r => r.innerText.slice(0, 20)),
      line: has('dg-w1', '2026-12-19'), done: has('dg-a1', '2026-12-04'), single: has('dg-x1', '2026-12-10'), c5: has('dg-c5', '2026-12-14'), defer: has('dg-d1', '2026-12-02'),
      sug: (() => { const r = document.querySelector('.pg-cal-card .pg-cell[data-ds="2026-12-14"] .pg-hw-row.sug'); return r ? r.getAttribute('draggable') : 'none'; })(),
      kinds: rows.map(r => (kind(r) || [])[1]).filter(Boolean).reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {}),
      c5tip: (__row('dg-c5', '2026-12-14') || {}).title || '' };
  });
  ok('반복 안 한 줄 · 완료한 줄 · 단건 · 제안 · 클래스5 · 연기 흔적 모두 draggable — 끌 수 없는 줄 0',
    dr.n > 10 && !dr.notDrag.length && [dr.line, dr.done, dr.single, dr.c5, dr.defer, dr.sug].every(x => x === 'true'), JSON.stringify(dr));
  ok("클래스5 줄의 title 에 까닭 '클래스5 일정을 따라요'", /클래스5 일정을 따라요/.test(dr.c5tip), dr.c5tip);

  console.log('\n[2] 완료한 줄 — 그 줄의 date 만');
  let b0 = await page.evaluate(() => ({ deep: __deep(__a('dg-a1')), ln: __ln('dg-a1'), read: __read('dg-a1') }));
  resetW();
  let r = await page.evaluate(async () => { const x = await __drag(__row('dg-a1', '2026-12-04'), __cell('2026-12-03')); return { x, ln: __ln('dg-a1'), same: __same('dg-a1'), note: __note(), btns: __btns(), u1: __a('dg-a1').schedule.find(s => s.unit === 'U1') }; });
  const rest = l => l.filter(x => !/ U1( |$)/.test(x));
  ok('완료한 U1 12/4 → 12/3 — 그 줄의 date 만 · done · doneBy · doneAt 그대로 · 다른 줄 전과 같음 · 쓰기 1건',
    r.u1 && r.u1.date === '2026-12-03' && r.u1.done === true && r.u1.doneBy === 'student' && r.u1.doneAt === '2026-12-04T09:00:00.000Z' && rest(r.ln).join('|') === rest(b0.ln).join('|') && writes.by.assignments === 1,
    JSON.stringify({ u1: r.u1, w: writes.by }));
  ok('저장 뒤 _hwSchedOf 결과도 다른 줄이 전과 같다', r.same && rest(await page.evaluate(() => __read('dg-a1'))).join('|') === rest(b0.read).join('|'), '');
  ok("알림 '지어낸 그림 단어책 U1 완료한 줄 12/4 → 12/3' + [되돌리기]", /U1 완료한 줄 12\/4 → 12\/3/.test(r.note) && r.btns[0] === '되돌리기', r.note.replace(/\s+/g, ' '));
  judge('완료한 줄 알림 띠', await page.evaluate(MEASURE, { sel: '#hf-note' }));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 숙제가 전과 한 글자도 다르지 않다', await page.evaluate(d => __deep(__a('dg-a1')) === d, b0.deep), '');
  // 앞날에 미리 체크한 줄 (dayN 으로 다른 줄을 지킨다)
  b0 = await page.evaluate(() => ({ deep: __deep(__a('dg-a2')), read: __read('dg-a2') }));
  resetW();
  r = await page.evaluate(async () => { await hwPlace({ kind: 'done', classId: 'dg-c1', aid: 'dg-a2', ds: '2026-12-15', unit: 'U3' }, '2026-12-16'); await new Promise(r => setTimeout(r, 400)); return { read: __read('dg-a2'), same: __same('dg-a2') }; });
  const restU3 = l => l.filter(x => !/ U3( |$)/.test(x));
  ok('앞날에 미리 체크한 U3 12/15 → 12/16 — U3 만 옮겨지고 다른 줄은 _hwSchedOf 에서도 그대로 · 쓰기 1건',
    r.read.includes('2026-12-16 U3 ✓') && restU3(r.read).join('|') === restU3(b0.read).join('|') && writes.by.assignments === 1, JSON.stringify(r.read));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-a2')) === d, b0.deep), '');

  console.log('\n[3] 단건 숙제 — 마감일 · 시작~마감');
  await page.evaluate(() => __cal('2026-12'));
  b0 = await page.evaluate(() => __deep(__a('dg-x1')));
  resetW();
  r = await page.evaluate(async () => { await __drag(__row('dg-x1', '2026-12-10'), __cell('2026-12-07')); return { a: __a('dg-x1'), note: __note(), btns: __btns() }; });
  ok('하루짜리 단건을 지난 월요일에 → due 12/7 · 낸 날 그대로 · 쓰기 1건', r.a.due === '2026-12-07' && r.a.date === '2026-11-20' && writes.by.assignments === 1, JSON.stringify({ date: r.a.date, due: r.a.due }));
  ok("알림 '마감 12/10 → 12/7' + [되돌리기] [완료로 표시](밀린 숙제)", /마감 12\/10 → 12\/7/.test(r.note) && r.btns.join(',') === '되돌리기,완료로 표시', r.note.replace(/\s+/g, ' '));
  await page.evaluate(() => __undo());
  await page.evaluate(async () => { await __drag(__row('dg-x1', '2026-12-10'), __cell('2026-12-16')); });
  ok('앞날(12/16)로 → due 12/16', await page.evaluate(() => __a('dg-x1').due === '2026-12-16'), '');
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-x1')) === d, b0), '');
  b0 = await page.evaluate(() => __deep(__a('dg-x2')));
  await page.evaluate(async () => { await __drag(__row('dg-x2', '2026-12-09'), __cell('2026-12-11')); });
  r = await page.evaluate(() => ({ date: __a('dg-x2').date, due: __a('dg-x2').due }));
  ok('닷새(12/7~12/11)에 걸친 단건의 셋째 날 줄을 이틀 뒤로 → 시작 12/9 · 마감 12/13', r.date === '2026-12-09' && r.due === '2026-12-13', JSON.stringify(r));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-x2')) === d, b0), '');
  b0 = await page.evaluate(() => __deep(__a('dg-x3')));
  await page.evaluate(async () => { await __drag(__row('dg-x3', '2026-12-08'), __cell('2026-12-10')); });
  r = await page.evaluate(() => ({ due: __a('dg-x3').due, c: __a('dg-x3').completedAt, btns: __btns() }));
  ok('끝낸 단건도 옮겨진다 — due 12/10 · completedAt 그대로 · [완료로 표시] 없음', r.due === '2026-12-10' && r.c === '2026-12-08T10:00:00.000Z' && !r.btns.includes('완료로 표시'), JSON.stringify(r));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-x3')) === d, b0), '');

  console.log('\n[4] 숙제 제안 줄 — 놓은 날을 마감으로 낸다');
  await page.evaluate(() => __cal('2026-12'));
  resetW();
  r = await page.evaluate(async () => {
    const n0 = _cache.assignments.length;
    const s = document.querySelector('.pg-cal-card .pg-cell[data-ds="2026-12-14"] .pg-hw-row.sug');
    await __drag(s, __cell('2026-12-11')); await new Promise(r => setTimeout(r, 300));
    const made = _cache.assignments.filter(a => !a._deleted && a.bookTitle === '지어낸 문법책');
    return { n: _cache.assignments.length - n0, made: made.map(a => a.due + ' ' + a.range), sug: !!document.querySelector('.pg-cal-card .pg-cell[data-ds="2026-12-14"] .pg-hw-row.sug'), note: __note(), confirm: document.getElementById('m-confirm')?.classList.contains('open') };
  });
  ok('제안 줄을 금요일에 → 숙제 1건 · 마감 금요일(12/11) · 확인 창 없음 · 제안 줄은 낸 것으로(사라짐)', r.n === 1 && r.made.join(',') === '2026-12-11 U3' && !r.sug && !r.confirm, JSON.stringify(r));
  ok("알림 '지어낸 문법책 U3 숙제를 냈어요 · 마감 12/11' + [되돌리기]", /지어낸 문법책 U3 숙제를 냈어요 · 마감 12\/11/.test(r.note) && /되돌리기/.test(r.note), r.note.replace(/\s+/g, ' '));
  await page.evaluate(() => __undo());
  r = await page.evaluate(() => ({ live: _cache.assignments.filter(a => a.bookTitle === '지어낸 문법책' && !a._deleted).length, sug: !!document.querySelector('.pg-cal-card .pg-cell[data-ds="2026-12-14"] .pg-hw-row.sug') }));
  const srv = D.assignments.filter(a => a.bookTitle === '지어낸 문법책');
  ok('[되돌리기] → 낸 숙제는 휴지통(서버 _deleted · 화면에서 빠짐) · 제안 줄이 다시 보인다', srv.length === 1 && srv.every(a => a._deleted) && r.live === 0 && r.sug, JSON.stringify({ ...r, srv: srv.map(a => !!a._deleted) }));

  console.log('\n[5] 클래스5 줄 · 연기 흔적 줄 — 쓰지 않고 까닭');
  resetW();
  r = await page.evaluate(async () => { await __drag(__row('dg-c5', '2026-12-14'), __cell('2026-12-16')); return { note: __note(), btns: __btns(), s: __ln('dg-c5') }; });
  ok("클래스5 줄을 놓는다 → 쓰기 0건 · '클래스5 에서 날짜를 바꾸면 밤과 아침 맞춤 때 따라와요' + [지금 맞추기]", !writes.n && /클래스5 숙제는 클래스5 일정을 따라요/.test(r.note) && /밤과 아침 맞춤/.test(r.note) && r.btns.includes('지금 맞추기'), JSON.stringify({ w: writes.by, b: r.btns }));
  judge('클래스5 알림 띠', await page.evaluate(MEASURE, { sel: '#hf-note' }));
  resetW();
  r = await page.evaluate(async () => { await __drag(__row('dg-d1', '2026-12-02'), __cell('2026-12-03')); return { note: __note(), btns: __btns() }; });
  ok("연기 흔적 줄 → 쓰기 0건 · '다른 날로 넘긴 흔적이에요' + [넘어간 줄 보기]", !writes.n && /다른 날로 넘긴 흔적이에요/.test(r.note) && r.btns.includes('넘어간 줄 보기'), JSON.stringify(r.btns));
  r = await page.evaluate(async () => { [...document.querySelectorAll('#hf-note button')].find(b => /넘어간 줄 보기/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 200)); return !!document.querySelector('.pg-cal-card .pg-cell[data-ds="2026-12-16"].hw-flash'); });
  ok('[넘어간 줄 보기] → 넘어간 줄이 있는 12/16 칸이 도드라진다', r, '');

  console.log('\n[6] 숙제 띠 칩 — 지난 날에도');
  await page.evaluate(() => __cal('2026-12'));
  b0 = await page.evaluate(() => ({ deep: __deep(__a('dg-a1')), read: __read('dg-a1') }));
  resetW();
  r = await page.evaluate(async () => { await __drag(document.querySelector('.pg-hws[data-aid="dg-a1"]'), __cell('2026-12-07')); return { read: __read('dg-a1'), note: __note(), btns: __btns() }; });
  const u4 = l => (l.find(x => / U4$/.test(x)) || '').slice(0, 10);
  ok('교재형 띠 칩 → 지난 월요일: 다음 안 한 단원 U3 이 월요일의 안 한 줄 · 뒤가 한 칸씩 당겨짐(U4 12/11 → 더 앞) · 쓰기 1건',
    r.read.includes('2026-12-07 U3') && u4(r.read) && u4(r.read) < u4(b0.read) && writes.by.assignments === 1, JSON.stringify(r.read.slice(0, 6)));
  ok("알림 '… 12/7 에 넣었어요 · 지난 날이라 안 한 숙제로 보여요' + [되돌리기] [완료로 표시]", /12\/7 에 넣었어요 · 지난 날이라 안 한 숙제로 보여요/.test(r.note) && r.btns.join(',') === '되돌리기,완료로 표시', r.note.replace(/\s+/g, ' '));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-a1')) === d, b0.deep), '');
  b0 = await page.evaluate(() => ({ deep: __deep(__a('dg-rn')), n: __a('dg-rn').schedule.length }));
  resetW();
  r = await page.evaluate(async () => { await __drag(document.querySelector('.pg-hws[data-aid="dg-rn"]'), __cell('2026-12-05')); return { l: __a('dg-rn').schedule.filter(s => s.date === '2026-12-05'), n: __a('dg-rn').schedule.length, btns: __btns() }; });
  ok('리딩앤(토 3권 · 일 2권) 띠 칩 → 지난 토요일: 줄 1개가 더해지고 n 3 · [완료로 표시]', r.n === b0.n + 1 && r.l.length === 1 && r.l[0].n === 3 && !r.l[0].done && r.btns.includes('완료로 표시') && writes.by.assignments === 1, JSON.stringify(r));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-rn')) === d, b0.deep), '');
  await page.evaluate(async () => { await __drag(document.querySelector('.pg-hws[data-aid="dg-x1"]'), __cell('2026-12-16')); });
  ok('단건 띠 칩 → 마감일이 그 날(12/16)', await page.evaluate(() => __a('dg-x1').due === '2026-12-16'), '');
  await page.evaluate(() => __undo());
  const stripTip = await page.evaluate(() => ({ r: (document.querySelector('.pg-hws[data-aid="dg-w1"]') || {}).title || '', s: (document.querySelector('.pg-hws[data-aid="dg-x1"]') || {}).title || '' }));
  ok("띠 칩 title — '날짜 칸에 끌어 놓으면 그 날 한 번 더(지난 날도)' · 단건 '날짜 칸에 끌어 놓으면 마감일 바꾸기'", /그 날 한 번 더\(지난 날도\)/.test(stripTip.r) && /날짜 칸에 끌어 놓으면 마감일 바꾸기/.test(stripTip.s), JSON.stringify(stripTip));

  console.log('\n[7] 같은 날에 이미 그 숙제 줄이 있을 때');
  await page.evaluate(() => __cal('2026-12'));
  b0 = await page.evaluate(() => __deep(__a('dg-rn')));
  resetW();
  r = await page.evaluate(async () => { await __drag(__row('dg-rn', '2026-12-12'), __cell('2026-12-13')); return { note: __note(), btns: __btns() }; });
  ok("권수 3 인 토요일 줄을 권수 2 인 일요일 줄 위에 → 쓰기 0건 · '12/13 에 이 숙제가 이미 있어요' · [두 날 맞바꾸기] [합쳐서 5권]", !writes.n && /12\/13 에 이 숙제가 이미 있어요/.test(r.note) && r.btns.join(',') === '두 날 맞바꾸기,합쳐서 5권', JSON.stringify(r.btns));
  judge('겹침 알림 띠', await page.evaluate(MEASURE, { sel: '#hf-note' }));
  await page.evaluate(async () => { [...document.querySelectorAll('#hf-note button')].find(b => /맞바꾸기/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 400)); });
  r = await page.evaluate(() => ({ sat: (__a('dg-rn').schedule.find(s => s.date === '2026-12-12') || {}).n, sun: (__a('dg-rn').schedule.find(s => s.date === '2026-12-13') || {}).n, btns: __btns() }));
  ok('[두 날 맞바꾸기] → 토 2 · 일 3 · [되돌리기]', r.sat === 2 && r.sun === 3 && r.btns.includes('되돌리기'), JSON.stringify(r));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-rn')) === d, b0), '');
  await page.evaluate(async () => { await __drag(__row('dg-rn', '2026-12-12'), __cell('2026-12-13')); [...document.querySelectorAll('#hf-note button')].find(b => /합쳐서/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 400)); });
  r = await page.evaluate(() => ({ sat: __a('dg-rn').schedule.filter(s => s.date === '2026-12-12').length, sun: (__a('dg-rn').schedule.find(s => s.date === '2026-12-13') || {}).n, btns: __btns() }));
  ok('[합쳐서 5권] → 일요일 줄 n 5 · 토요일 줄 없음 · [되돌리기]', r.sat === 0 && r.sun === 5 && r.btns.includes('되돌리기'), JSON.stringify(r));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-rn')) === d, b0), '');
  resetW();
  r = await page.evaluate(async () => { await __drag(__row('dg-w1', '2026-12-19'), __cell('2026-12-20')); return { note: __note(), btns: __btns() }; });
  ok('단원 · 권수 · 상태가 같은 두 줄 → 쓰기 0건 · 단추 없이 글만', !writes.n && /이미 있어요/.test(r.note) && !r.btns.length, JSON.stringify(r.btns));

  console.log('\n[8] 달 넘기기 — 끈 채 ▶ 에 올리기');
  await page.evaluate(() => __cal('2026-12'));
  b0 = await page.evaluate(() => __deep(__a('dg-w1')));
  resetW();
  // 시계를 고정해 두어 Date.now 가 서 있다 — 0.7초 간격은 고정 시각을 0.7초씩 옮겨 흉내 낸다
  await page.evaluate(() => {
    window.__dt = new DataTransfer();
    __row('dg-w1', '2026-12-19').dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: __dt }));
    window.__nx = () => document.querySelector('.pg-cal-card button[ondragover="pgNavDragOver(event,1)"]').dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: __dt }));
  });
  for (let i = 1; i <= 2; i++) { await page.clock.setFixedTime(new Date(at(WED).getTime() + i * 700)); await page.evaluate(() => __nx()); await wait(300); }
  await page.clock.setFixedTime(at(WED));
  r = await page.evaluate(async () => {
    const dt = __dt;
    const month = _pgCalMonth;
    const t = __cell('2027-02-03');
    if (t) { t.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); t.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }
    await new Promise(r => setTimeout(r, 500));
    return { month, cell: !!t, ln: __ln('dg-w1') };
  });
  ok('숙제 줄을 끈 채 ▶ 에 0.7초 간격으로 두 번 → 두 달 뒤(2027-02)가 보이고, 그 달 2/3 칸에 놓으면 그 날짜로 옮겨진다',
    r.month === '2027-02' && r.cell && r.ln.includes('2027-02-03 ') && !r.ln.some(x => x.startsWith('2026-12-19')) && writes.by.assignments === 1, JSON.stringify({ m: r.month, w: writes.by }));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-w1')) === d, b0), '');
  await page.evaluate(() => __cal('2026-12'));
  r = await page.evaluate(async () => { const x = await __drag(__row('dg-w1', '2026-12-19'), __cell('2027-01-02')); return { x, ln: __ln('dg-w1') }; });
  ok('캘린더에 보이는 옆 달 칸(1/2)에도 놓인다 · 끄는 동안 올린 칸에 테두리(hw-over)', r.ln.includes('2027-01-02 ') && r.x.over && r.x.hl, JSON.stringify(r.x));
  await page.evaluate(() => __undo());
  const ov = await page.evaluate(async () => { const s = __row('dg-w1', '2026-12-26'), t = __cell('2026-12-01'); const dt = new DataTransfer(); s.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt })); t.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); const cs = getComputedStyle(t); const o = { w: cs.outlineWidth, st: cs.outlineStyle, sh: cs.boxShadow }; s.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); await new Promise(r => setTimeout(r, 50)); o.after = t.classList.contains('hw-over'); return o; });
  ok('지난 날 칸에도 놓을 수 있고 테두리는 1px 실선 · 채움(그림자) 없음 · 끝나면 지워진다', ov.w === '1px' && ov.st === 'solid' && ov.sh === 'none' && !ov.after, JSON.stringify(ov));

  console.log('\n[9] 고르기 상태 — 줄 메뉴 → 날짜 칸 누르기');
  await page.evaluate(() => __cal('2026-12'));
  b0 = await page.evaluate(() => __deep(__a('dg-w1')));
  r = await page.evaluate(async () => {
    __row('dg-w1', '2026-12-26').click(); await new Promise(r => setTimeout(r, 150));
    const items = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].map(b => b.innerText.split('\n')[0]);
    [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(b => /다른 날로 옮기기/.test(b.innerText)).click(); await new Promise(r => setTimeout(r, 150));
    return { items, note: __note(), btns: __btns(), sel: !!document.querySelector('.pg-cal-card .pg-hw-row.hw-sel[data-aid="dg-w1"][data-ds="2026-12-26"]'), grid: !!document.querySelector('.pg-cal-card .pg-cal-grid.hw-picking') };
  });
  ok("줄 메뉴 '다른 날로 옮기기' → 알림 '지어낸 주말 읽기 — 옮길 날짜 칸을 누르세요' [날짜로 입력] [취소] · 줄이 도드라짐", /지어낸 주말 읽기 — 옮길 날짜 칸을 누르세요/.test(r.note) && r.btns.join(',') === '날짜로 입력,취소' && r.sel && r.grid, JSON.stringify(r));
  judge('고르기 알림 띠', await page.evaluate(MEASURE, { sel: '#hf-note' }));
  await page.screenshot({ path: path.join(OUT, 'pick_1440.png') });
  // ▶ 로 달을 넘겨도 상태가 남는다
  r = await page.evaluate(async () => { pgCalNav(1); await new Promise(r => setTimeout(r, 300)); return { pick: !!_hwPick, grid: !!document.querySelector('.pg-cal-card .pg-cal-grid.hw-picking'), note: /옮길 날짜 칸을 누르세요/.test(__note()) }; });
  ok('▶ 로 달을 넘겨도 고르기 상태와 알림이 남는다', r.pick && r.grid && r.note, JSON.stringify(r));
  resetW();
  r = await page.evaluate(async () => { __cell('2027-01-06').querySelector('.pg-dnum').click(); await new Promise(r => setTimeout(r, 500)); return { ln: __ln('dg-w1'), pick: !!_hwPick, grid: !!document.querySelector('.pg-cal-grid.hw-picking') }; });
  ok('날짜 칸(1/6)을 누르면 옮겨지고 상태가 풀린다 · 쓰기 1건', r.ln.includes('2027-01-06 ') && !r.ln.some(x => x.startsWith('2026-12-26')) && !r.pick && !r.grid && writes.by.assignments === 1, JSON.stringify({ w: writes.by, pick: r.pick }));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-w1')) === d, b0), '');
  await page.evaluate(() => __cal('2026-12'));
  resetW();
  r = await page.evaluate(async () => {
    __row('dg-w1', '2026-12-26').click(); await new Promise(r => setTimeout(r, 150));
    [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(b => /다른 날로 옮기기/.test(b.innerText)).click(); await new Promise(r => setTimeout(r, 150));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise(r => setTimeout(r, 150));
    const a = { pick: !!_hwPick, note: __note() };
    __row('dg-w1', '2026-12-26').click(); await new Promise(r => setTimeout(r, 150));
    [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(b => /다른 날로 옮기기/.test(b.innerText)).click(); await new Promise(r => setTimeout(r, 150));
    __row('dg-w1', '2026-12-26').click(); await new Promise(r => setTimeout(r, 150));   // 같은 줄을 다시 누르면 풀린다
    a.again = !!_hwPick; a.menu = !!document.querySelector('.pg-cell-menu');
    try { pgMenuClose(); } catch (e) { }
    return a;
  });
  ok('Esc → 풀리고 쓰기 0건 · 같은 줄을 다시 누르면 풀린다', !r.pick && !r.note && !r.again && !r.menu && !writes.n, JSON.stringify({ ...r, w: writes.by }));
  // 완료한 줄 · 단건 메뉴에도 '다른 날로 옮기기' · 클래스5 · 연기 흔적은 까닭 한 줄
  r = await page.evaluate(async () => {
    const m = async el => { el.click(); await new Promise(r => setTimeout(r, 150)); const x = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].map(b => b.innerText.split('\n')[0]); pgMenuClose(); return x; };
    return { done: await m(__row('dg-a1', '2026-12-04')), single: await m(__row('dg-x1', '2026-12-10')), c5: await m(__row('dg-c5', '2026-12-14')), defer: await m(__row('dg-d1', '2026-12-02')) };
  });
  ok("메뉴 — 완료한 줄 · 단건에 '다른 날로 옮기기' · 클래스5 · 연기 흔적은 까닭 한 줄(옮기기 없음)",
    r.done.includes('다른 날로 옮기기') && r.single.includes('다른 날로 옮기기') && !r.c5.includes('다른 날로 옮기기') && r.c5.some(x => /클래스5/.test(x)) && !r.defer.includes('다른 날로 옮기기') && r.defer.some(x => /넘긴 흔적/.test(x)), JSON.stringify(r));

  console.log('\n[10] 하루의 숙제를 한꺼번에');
  await page.evaluate(() => __cal('2026-12'));
  const all0 = await page.evaluate(() => __all());
  r = await page.evaluate(async () => {
    const m = async ds => { pgCellActions(null, 'dg-c1', ds); await new Promise(r => setTimeout(r, 150)); const x = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].map(b => b.innerText.split('\n')[0]); return x; };
    const one = await m('2026-12-16'); pgMenuClose();
    const day = await m('2026-12-15');
    return { one, day };
  });
  ok("안 한 반복 줄 셋(교재형 1 · 그 밖 2) · 클래스5 1 · 완료 1 인 12/15 → 메뉴에 '이 날 숙제 모두 다른 날로' · 하나뿐인 12/16 에는 없다", r.day.includes('이 날 숙제 모두 다른 날로') && !r.one.includes('이 날 숙제 모두 다른 날로'), JSON.stringify(r));
  resetW();
  r = await page.evaluate(async () => {
    [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(b => /이 날 숙제 모두 다른 날로/.test(b.innerText)).click(); await new Promise(r => setTimeout(r, 150));
    const pickNote = __note();
    __cell('2026-12-17').querySelector('.pg-dnum').click(); await new Promise(r => setTimeout(r, 1200));
    const at15 = id => __read(id).filter(x => x.startsWith('2026-12-15'));
    return { pickNote, note: __note(), a1: at15('dg-a1'), b1: at15('dg-b1'), b2: at15('dg-b2'), c5: at15('dg-c5'), a2: at15('dg-a2'), b1to: __read('dg-b1').filter(x => x.startsWith('2026-12-17')).length, a1u5: __read('dg-a1').find(x => / U5$/.test(x)) };
  });
  ok('고르고 12/17 을 누르면 세 줄만 옮겨진다 — 클래스5 · 완료 줄은 그대로', !r.a1.length && !r.b1.length && !r.b2.length && r.c5.length === 1 && r.a2.length === 1 && r.b1to === 1 && /^2026-12-17/.test(r.a1u5 || ''), JSON.stringify(r));
  ok("알림 '12/15 숙제 3줄 → 12/17' + [되돌리기]", /12\/15 숙제 3줄 → 12\/17/.test(r.note) && /되돌리기/.test(r.note), r.note.replace(/\s+/g, ' ') + ' / ' + r.pickNote.replace(/\s+/g, ' '));
  await page.evaluate(() => __undo());
  ok('[되돌리기] 한 번에 모두 전과 같다', await page.evaluate(d => __all() === d, all0), '');

  console.log('\n[11] ✕ — 하루치 빼기는 확인 창 없이 · 통째 지우기는 확인 창');
  await page.evaluate(() => __cal('2026-12'));
  b0 = await page.evaluate(() => __deep(__a('dg-w1')));
  resetW();
  r = await page.evaluate(async () => { __row('dg-w1', '2026-12-26').querySelector('.pg-x').click(); await new Promise(r => setTimeout(r, 400)); return { ln: __ln('dg-w1'), note: __note(), conf: document.getElementById('m-confirm').classList.contains('open') }; });
  ok("교재형이 아닌 반복 줄 ✕ → 확인 창 없이 빠짐 · '지어낸 주말 읽기 12/26 를 뺐어요' [되돌리기] · 쓰기 1건", !r.conf && !r.ln.some(x => x.startsWith('2026-12-26')) && /12\/26 를 뺐어요/.test(r.note) && writes.by.assignments === 1, JSON.stringify({ w: writes.by }));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-w1')) === d, b0), '');
  r = await page.evaluate(async () => { __row('dg-x1', '2026-12-10').querySelector('.pg-x').click(); await new Promise(r => setTimeout(r, 300)); const o = document.getElementById('m-confirm').classList.contains('open'); confirmCancel(); return o; });
  ok('단건의 ✕ → 확인 창', r, '');

  console.log('\n[12] 숙제 탭의 숙제 캘린더');
  b0 = await page.evaluate(() => __deep(__a('dg-w1')));
  r = await page.evaluate(async () => {
    swTab('t-assign'); await new Promise(r => setTimeout(r, 300));
    _hwCalStuId = 'dg-s1'; _assignCalOffset = 0; renderAssignCal(); await new Promise(r => setTimeout(r, 200));
    const rows = [...document.querySelectorAll('#assign-cal .pg-hw-row')];
    return { n: rows.length, nd: rows.filter(x => x.getAttribute('draggable') !== 'true').length };
  });
  ok('숙제 캘린더의 줄도 모두 draggable', r.n > 5 && r.nd === 0, JSON.stringify(r));
  resetW();
  r = await page.evaluate(async () => { const x = await __drag(__row('dg-w1', '2026-12-19', '#assign-cal'), __cell('2026-12-24', '#assign-cal')); await new Promise(r => setTimeout(r, 200)); return { x, ln: __ln('dg-w1'), moved: !!__row('dg-w1', '2026-12-24', '#assign-cal') }; });
  ok('숙제 캘린더에서 끌어 12/24 칸에 놓으면 옮겨지고 캘린더가 다시 그려진다 · 쓰기 1건', r.ln.includes('2026-12-24 ') && r.moved && writes.by.assignments === 1, JSON.stringify({ x: r.x, w: writes.by }));
  await page.evaluate(() => __undo());
  ok('[되돌리기] → 전과 같다', await page.evaluate(d => __deep(__a('dg-w1')) === d, b0), '');
  r = await page.evaluate(async () => {
    __row('dg-w1', '2026-12-20', '#assign-cal').click(); await new Promise(r => setTimeout(r, 150));
    const menu = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].map(b => b.innerText.split('\n')[0]); pgMenuClose();
    __cell('2026-12-20', '#assign-cal').querySelector('.pg-dnum').click(); await new Promise(r => setTimeout(r, 200));
    const det = !!document.getElementById('assign-detail-modal'); try { hwDetailClose(); } catch (e) { }
    return { menu, det };
  });
  ok("줄을 누르면 줄 메뉴('다른 날로 옮기기') · 날짜 숫자를 누르면 그날 목록", r.menu.includes('다른 날로 옮기기') && r.det, JSON.stringify(r));
  // 숙제 캘린더의 달 넘기기
  r = await page.evaluate(async () => {
    const dt = new DataTransfer(); const src = __row('dg-w1', '2026-12-26', '#assign-cal');
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    document.querySelector('#assign-cal button[ondragover="hwAssignNavOver(event,1)"]').dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 300));
    const t = __cell('2027-01-09', '#assign-cal');
    if (t) t.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 500));
    return { cell: !!t, ln: __ln('dg-w1') };
  });
  ok('숙제 캘린더도 끈 채 ▶ 에 올리면 다음 달 — 1/9 칸에 놓인다', r.cell && r.ln.includes('2027-01-09 '), JSON.stringify({ cell: r.cell }));
  await page.evaluate(() => __undo());
  await page.evaluate(async () => { _assignCalOffset = 0; renderAssignCal(); swTab('t-class'); await new Promise(r => setTimeout(r, 200)); });

  console.log('\n[13] 체험 모드 — 모든 동작이 쓰기 0건');
  await page.evaluate(() => __cal('2026-12'));
  resetW();
  await page.evaluate(async () => {
    const o = window.ppSandbox; window.ppSandbox = () => true;
    try {
      await hwPlace({ kind: 'done', classId: 'dg-c1', aid: 'dg-a1', ds: '2026-12-04', unit: 'U1' }, '2026-12-03');
      await hwPlace({ kind: 'line', classId: 'dg-c1', aid: 'dg-w1', ds: '2026-12-19', unit: '' }, '2026-12-23');
      await hwPlace({ kind: 'single', classId: 'dg-c1', aid: 'dg-x1', ds: '2026-12-10' }, '2026-12-07');
      await hwPlace({ kind: 'sug', classId: 'dg-c1', ds: '2026-12-14', sug: { subject: 'grammar', book: '지어낸 문법책', bookId: '', unit: 'U3' } }, '2026-12-11');
      await hwPlace({ kind: 'strip', classId: 'dg-c1', aid: 'dg-rn' }, '2026-12-05');
      await hwPlace({ kind: 'strip', classId: 'dg-c1', aid: 'dg-a1' }, '2026-12-07');
      await hwPlace({ multi: true, classId: 'dg-c1', sid: 'dg-s1', ds: '2026-12-15' }, '2026-12-17');
      await hwSwapLines('dg-rn', '2026-12-12', '2026-12-13'); await hwMergeLines('dg-rn', '2026-12-12', '2026-12-13', 0);
      await pgHwDel(null, 'dg-c1', 'dg-w1', '2026-12-26', true);
    } finally { window.ppSandbox = o; }
    await new Promise(r => setTimeout(r, 300));
  });
  ok('체험 모드 — 완료한 줄 · 반복 줄 · 단건 · 제안 · 띠 칩 · 하루 한꺼번에 · 맞바꾸기 · 합치기 · ✕ 모두 쓰기 0건', !writes.n, JSON.stringify(writes.by));
  ok('모든 동작 뒤 숙제가 처음과 같다', await page.evaluate(d => __all() === d, base), '');

  console.log('\n[14] 390px — 그날 창 → 줄 메뉴 → 날짜 칸 누르기');
  {
    const { page: p2 } = await mk({ width: 390, height: 844 });
    await p2.evaluate(() => __cal('2026-12'));
    const b2 = await p2.evaluate(() => __deep(__a('dg-w1')));
    resetW();
    r = await p2.evaluate(async () => {
      __cell('2026-12-19').click(); await new Promise(r => setTimeout(r, 300));
      const sheet = !!document.getElementById('pg-daysheet');
      const row = document.querySelector('#pg-daysheet .pg-hw-row[data-aid="dg-w1"]');
      row.click(); await new Promise(r => setTimeout(r, 150));
      [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(b => /다른 날로 옮기기/.test(b.innerText)).click(); await new Promise(r => setTimeout(r, 200));
      const st = { sheet, closed: !document.getElementById('pg-daysheet'), pick: !!_hwPick, note: __note() };
      __cell('2026-12-30').click(); await new Promise(r => setTimeout(r, 500));
      st.ln = __ln('dg-w1'); st.after = !!_hwPick; st.sheet2 = !!document.getElementById('pg-daysheet');
      return st;
    });
    ok('390px — 그날 창의 줄 메뉴 → 창이 닫히고 고르기 → 날짜 칸을 누르면 옮겨진다 · 쓰기 1건', r.sheet && r.closed && r.pick && /옮길 날짜 칸을 누르세요/.test(r.note) && r.ln.includes('2026-12-30 ') && !r.after && !r.sheet2 && writes.by.assignments === 1, JSON.stringify({ ...r, ln: undefined, w: writes.by }));
    await p2.screenshot({ path: path.join(OUT, 'pick_390_done.png') });
    await p2.evaluate(() => __undo());
    ok('390px [되돌리기] → 전과 같다', await p2.evaluate(d => __deep(__a('dg-w1')) === d, b2), '');
  }

  console.log('\n[15] 달을 넘겨도 끌기가 끊기지 않는다 — 끌던 요소를 화면 밖 자리에 (fix/hw-drag-polish)');
  const { page: p3 } = await mk();
  await p3.evaluate(() => {
    window.__calC = async (cid, sid, ym) => { swTab('t-class'); await new Promise(r => setTimeout(r, 200)); openClsDetail(cid); await new Promise(r => setTimeout(r, 300)); _pgHwStuId = sid; _pgCalMonth = ym; renderClsLessons(cid); await new Promise(r => setTimeout(r, 300)); };
    window.__acal = async (sid, off) => { swTab('t-assign'); await new Promise(r => setTimeout(r, 300)); _hwCalStuId = sid; _assignCalOffset = off || 0; renderAssignCal(); await new Promise(r => setTimeout(r, 200)); };
    // 끌기 시작 → nav() 로 달을 다시 그림 → 새 달 칸에 놓기 → dragend
    window.__navDrag = async (src, nav, cellOf) => {
      if (!src) return { no: 'src' };
      const dt = new DataTransfer();
      src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
      await nav(); await new Promise(r => setTimeout(r, 300));
      const st = { conn: src.isConnected, kept: !!(src.closest && src.closest('#pp-drag-keep')), hw: !!_pgHwDrag, pg: !!_pgDrag };
      const box = document.getElementById('pp-drag-keep'); st.box = box ? { w: box.offsetWidth, pe: getComputedStyle(box).pointerEvents, left: box.getBoundingClientRect().left } : null;
      const cell = cellOf(); if (!cell) return Object.assign(st, { no: 'cell' });
      const over = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }); cell.dispatchEvent(over); st.over = over.defaultPrevented;
      cell.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      await new Promise(r => setTimeout(r, 600));
      st.connAfterDrop = src.isConnected;
      src.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
      await new Promise(r => setTimeout(r, 100));
      st.gone = !src.isConnected && !document.getElementById('pp-drag-keep');
      return st;
    };
  });
  resetW();
  let b3 = await p3.evaluate(() => __deep(__a('dg-y1')));
  r = await p3.evaluate(async () => {
    await __calC('dg-c2', 'dg-s2', '2026-12');
    const st = await __navDrag(__row('dg-y1', '2026-12-16'), () => pgCalNav(1), () => __cell('2027-01-06'));
    st.ln = __ln('dg-y1'); st.month = _pgCalMonth;
    return st;
  });
  ok('진도 캘린더 — 숙제 줄을 끈 채 pgCalNav(1) → 끌던 줄이 문서 안(화면 밖 자리 · 폭 있음 · pointer-events 없음) · 끌기 값 그대로',
    r.conn && r.kept && r.hw && r.box && r.box.w > 0 && r.box.pe === 'none' && r.box.left < -1000, JSON.stringify(r));
  ok('  새 달 칸(1/6)에 놓으면 그 날짜로 · 쓰기 1건 · dragend 뒤 옮겨 둔 요소가 문서에 없다',
    r.over && r.ln.includes('2027-01-06 p.2') && !r.ln.includes('2026-12-16 p.2') && writes.by.assignments === 1 && r.connAfterDrop && r.gone, JSON.stringify({ ln: r.ln, w: writes.by, gone: r.gone }));
  await p3.evaluate(() => __undo());
  ok('  [되돌리기] → 전과 같다', await p3.evaluate(d => __deep(__a('dg-y1')) === d, b3), '');

  resetW();
  r = await p3.evaluate(async () => {
    await __calC('dg-c2', 'dg-s2', '2026-12');
    const chip = document.querySelector('.pg-cal-card .pg-chip.ghost[ondragstart^="pgDragStart"]');
    if (!chip) return { no: 'chip' };
    const m = (chip.getAttribute('ondragstart') || '').match(/pgDragStart\(event,'([^']*)','([^']*)','([^']*)'/);
    const st = await __navDrag(chip, () => pgCalNav(1), () => __cell('2027-01-13'));
    const c = DB.classes().find(x => x.id === 'dg-c2');
    st.pins = JSON.stringify(((c.progressAnchors || {})[m[2]] || {}).pins || []); st.unit = m[3];
    return st;
  });
  ok('진도 칩(수업 예정)도 같은 도우미 — 달을 넘겨도 문서 안 · 1/13 에 놓으면 그 날로 옮겨지고(반 쓰기) dragend 뒤 사라짐',
    r.conn && r.kept && r.pg && r.over && /2027-01-13/.test(r.pins || '') && (writes.by.classes || 0) >= 1 && r.gone, JSON.stringify(r));

  resetW();
  b3 = await p3.evaluate(() => __deep(__a('dg-y1')));
  r = await p3.evaluate(async () => {
    await __acal('dg-s2', 0);
    const st = await __navDrag(__row('dg-y1', '2026-12-16', '#assign-cal'), () => assignCalMonth(1), () => __cell('2027-01-07', '#assign-cal'));
    st.ln = __ln('dg-y1');
    return st;
  });
  ok('숙제 탭 캘린더 — assignCalMonth(1) 뒤에도 끌던 줄이 문서 안 · 1/7 에 놓으면 옮겨지고 dragend 뒤 사라짐 · 쓰기 1건',
    r.conn && r.kept && r.ln.includes('2027-01-07 p.2') && writes.by.assignments === 1 && r.gone, JSON.stringify({ ...r, ln: r.ln }));
  await p3.evaluate(() => __undo());
  ok('  [되돌리기] → 전과 같다', await p3.evaluate(d => __deep(__a('dg-y1')) === d, b3), '');
  ok('mousedown 의 남은 값 지우기는 안전망으로 남아 있다', await p3.evaluate(() => { _pgHwDrag = { kind: 'line' }; document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); return _pgHwDrag === null; }));

  console.log('\n[16] 하루짜리 단건은 옮겨도 하루짜리');
  resetW();
  b3 = await p3.evaluate(() => __deep(__a('dg-x4')));
  r = await p3.evaluate(async () => {
    await hwPlace({ kind: 'single', classId: 'dg-c2', aid: 'dg-x4', ds: '2026-11-19' }, '2026-11-24');
    const a = __a('dg-x4');
    return { days: hwDaysOf(a), date: a.date, date0: a.date0, due: a.due, note: __note() };
  });
  ok('낸 날 = 마감 11/19(20일 전)인 단건을 닷새 뒤 11/24 로 → hwDaysOf 는 그 날 하나 · date0 11/19 · 쓰기 1건',
    JSON.stringify(r.days) === '["2026-11-24"]' && r.date === '2026-11-24' && r.date0 === '2026-11-19' && r.due === '2026-11-24' && writes.by.assignments === 1, JSON.stringify(r));
  await p3.evaluate(() => __undo());
  ok('  [되돌리기] → date · due · date0 전과 같다', await p3.evaluate(d => __deep(__a('dg-x4')) === d, b3), '');
  r = await p3.evaluate(async () => {
    await hwPlace({ kind: 'single', classId: 'dg-c2', aid: 'dg-x4', ds: '2026-11-19' }, '2026-11-24');
    const mid = __deep(__a('dg-x4'));
    await hwPlace({ kind: 'single', classId: 'dg-c2', aid: 'dg-x4', ds: '2026-11-24' }, '2026-11-28');
    const a = __a('dg-x4');
    const st = { days: hwDaysOf(a), date0: a.date0 };
    await __undo();
    st.back = __deep(__a('dg-x4')) === mid;
    return st;
  });
  ok('  다시 옮겨도 date0 그대로(11/19) · 하루짜리 · [되돌리기] 는 바로 앞 상태로', JSON.stringify(r.days) === '["2026-11-28"]' && r.date0 === '2026-11-19' && r.back, JSON.stringify(r));

  console.log('\n[17] 교재형 — 이미 세 단원인 날');
  r = await p3.evaluate(async () => {
    await hwCascade('dg-a3', { kind: 'more', date: '2026-12-17' }); await hwCascade('dg-a3', { kind: 'more', date: '2026-12-17' });
    return __read('dg-a3').filter(x => x.startsWith('2026-12-17')).length;
  });
  ok('준비 — 12/17 에 세 단원', r === 3, String(r));
  resetW();
  r = await p3.evaluate(async () => {
    document.getElementById('hf-note')?.remove();
    const res = await hwPlace({ kind: 'line', classId: 'dg-c2', aid: 'dg-a3', ds: '2026-12-15', unit: 'U2' }, '2026-12-17');
    return { res, note: __note(), btns: __btns() };
  });
  ok("세 단원인 12/17 에 U2 를 놓으면 쓰기 0건 · 알림 '12/17 은 이미 세 단원이에요' + [다음 낼 날에 놓기]",
    !writes.n && /12\/17 은 이미 세 단원이에요/.test(r.note) && r.btns.includes('다음 낼 날에 놓기'), JSON.stringify({ ...r, w: writes.by }));
  r = await p3.evaluate(async () => {
    [...document.querySelectorAll('#hf-note button')].find(b => /다음 낼 날에 놓기/.test(b.textContent)).click();
    await new Promise(r => setTimeout(r, 700));
    return { read: __read('dg-a3'), note: __note() };
  });
  const dOf = (ln, u) => (ln.find(x => x.split(' ')[1] === u) || '').slice(0, 10);
  ok('  [다음 낼 날에 놓기] → 다음 낼 요일(화 12/22)에 U2 · 뒤(U3)가 그 뒤로 이어진다 · 쓰기 1건',
    dOf(r.read, 'U2') === '2026-12-22' && dOf(r.read, 'U3') > '2026-12-22' && writes.by.assignments === 1, JSON.stringify({ read: r.read.slice(0, 6), w: writes.by }));

  console.log('\n[18] 남은 단원이 없는 교재형의 띠 칩을 지난 날에');
  resetW();
  r = await p3.evaluate(async () => {
    document.getElementById('hf-note')?.remove();
    await hwPlace({ kind: 'strip', classId: 'dg-c2', aid: 'dg-a4' }, '2026-12-03');
    return { note: __note(), btns: __btns() };
  });
  ok("알림 띠 '남은 단원이 없어요' + [다음 교재 이어서 내기] · 쓰기 0건", /남은 단원이 없어요/.test(r.note) && r.btns.includes('다음 교재 이어서 내기') && !writes.n, JSON.stringify(r));

  console.log('\n[19] 숙제 캘린더 — 앞 · 뒤 달 날짜 칸 · 묶인 앱 숙제 칩');
  r = await p3.evaluate(async () => {
    await __acal('dg-s2', 0);
    const cells = [...document.querySelectorAll('#assign-cal .pg-cal-grid > .pg-cell')];
    const om = __cell('2026-11-30', '#assign-cal');
    return { n: cells.length, first: cells[0] && cells[0].dataset.ds, last: cells[cells.length - 1] && cells[cells.length - 1].dataset.ds,
      blank: document.querySelectorAll('#assign-cal .pg-cal-grid > div:not(.pg-cell):not(.pg-cal-dow)').length,
      om: om ? { cls: om.classList.contains('om'), lbl: om.querySelector('.pg-dnum').textContent } : null };
  });
  ok("12월 첫 주에 앞 달 칸(11/29 · 11/30 흐린 '11/30') · 마지막 주는 다음 달 칸(1/2)까지 · 빈 자리 0",
    r.first === '2026-11-29' && r.last === '2027-01-02' && r.n % 7 === 0 && !r.blank && r.om && r.om.cls && r.om.lbl === '11/30', JSON.stringify(r));
  resetW();
  b3 = await p3.evaluate(() => __deep(__a('dg-y1')));
  r = await p3.evaluate(async () => { const x = await __drag(__row('dg-y1', '2026-12-14', '#assign-cal'), __cell('2026-11-30', '#assign-cal')); return { x, ln: __ln('dg-y1'), there: !!__row('dg-y1', '2026-11-30', '#assign-cal') }; });
  ok('  앞 달 칸(11/30)에 놓으면 그 날짜로 옮겨지고 그 칸에 보인다 · 쓰기 1건', r.ln.includes('2026-11-30 p.1') && r.there && writes.by.assignments === 1, JSON.stringify({ ...r, w: writes.by }));
  await p3.evaluate(() => __undo());
  ok('  [되돌리기] → 전과 같다', await p3.evaluate(d => __deep(__a('dg-y1')) === d, b3), '');
  const g0 = await p3.evaluate(() => [__deep(__a('dg-r1')), __deep(__a('dg-r2'))]);
  r = await p3.evaluate(async () => {
    await __acal('dg-s2', 0);
    const rows = [...document.querySelectorAll('#assign-cal .pg-cell[data-ds="2026-12-12"] .pg-hw-row')];
    const row = rows.find(x => /hwGroupDragStart/.test(x.getAttribute('ondragstart') || ''));
    if (!row) return { no: 'row', rows: rows.map(x => x.getAttribute('ondragstart')) };
    row.click(); await new Promise(r => setTimeout(r, 150));
    const menu = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].map(b => b.innerText.replace(/\s+/g, ' ')); pgMenuClose();
    return { n: rows.length, menu };
  });
  ok('묶인 칩 한 줄 · 줄 메뉴에 묶인 숙제 이름이 작은 글로', r.n === 1 && r.menu.some(t => /함께 옮겨요/.test(t) && /리딩앤 주말 원서/.test(t)), JSON.stringify(r));
  resetW();
  r = await p3.evaluate(async () => {
    const row = [...document.querySelectorAll('#assign-cal .pg-cell[data-ds="2026-12-12"] .pg-hw-row')][0];
    await __drag(row, __cell('2026-12-19', '#assign-cal'));
    return { r1: __ln('dg-r1'), r2: __ln('dg-r2'), note: __note() };
  });
  ok("묶인 칩을 12/19 로 → 두 숙제의 12/12 줄이 함께 · 알림 '2줄' · 쓰기 2건",
    r.r1.some(x => x.startsWith('2026-12-19')) && !r.r1.some(x => x.startsWith('2026-12-12')) && r.r2.some(x => x.startsWith('2026-12-19')) && /2줄/.test(r.note) && writes.by.assignments === 2, JSON.stringify({ ...r, w: writes.by }));
  await p3.evaluate(() => __undo());
  ok('  [되돌리기] 한 번에 둘 다 전과 같다', await p3.evaluate(g => __deep(__a('dg-r1')) === g[0] && __deep(__a('dg-r2')) === g[1], g0), '');
  resetW();
  r = await p3.evaluate(async () => {
    await __acal('dg-s2', 0);
    const row = [...document.querySelectorAll('#assign-cal .pg-cell[data-ds="2026-12-12"] .pg-hw-row')][0];
    row.click(); await new Promise(r => setTimeout(r, 150));
    [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(b => /다른 날로 옮기기/.test(b.innerText)).click(); await new Promise(r => setTimeout(r, 200));
    const pick = !!_hwPick;
    __cell('2026-12-13', '#assign-cal').click(); await new Promise(r => setTimeout(r, 600));
    return { pick, r1: __ln('dg-r1'), r2: __ln('dg-r2'), note: __note() };
  });
  ok('  고르기(줄 메뉴 → 날짜 칸)도 같은 길 — 12/13 칸은 리딩앤 원서 읽기 줄이 있어 그 숙제는 그대로 · 다른 하나는 옮겨짐',
    r.pick && r.r2.some(x => x.startsWith('2026-12-13')) && /1줄/.test(r.note) && /이미 있어/.test(r.note), JSON.stringify({ ...r, w: writes.by }));
  await p3.evaluate(() => __undo());
  ok('  [되돌리기] → 전과 같다', await p3.evaluate(g => __deep(__a('dg-r1')) === g[0] && __deep(__a('dg-r2')) === g[1], g0), '');

  console.log('\n[20] 일정이 있는 그 밖의 종류 — 그 줄의 날짜만');
  resetW();
  b3 = await p3.evaluate(() => __deep(__a('dg-y1')));
  r = await p3.evaluate(async () => {
    document.getElementById('hf-note')?.remove();
    await hwPlace({ kind: 'line', classId: 'dg-c2', aid: 'dg-y1', ds: '2026-12-14', unit: 'p.1' }, '2026-12-18');
    const a = __a('dg-y1');
    const st = { ln: __ln('dg-y1'), due: a.due, note: __note(), btns: __btns() };
    await __undo();
    await hwPlace({ kind: 'line', classId: 'dg-c2', aid: 'dg-y1', ds: '2026-12-14', unit: 'p.1' }, '2026-12-16');
    st.dup = __note(); st.dupBtns = __btns();
    return st;
  });
  ok("단원 숙제(일정 있음)의 줄 12/14 → 12/18 · 그 줄만 · 마감 12/18 · [되돌리기] · 쓰기 1건 ('숙제 고치기에서' 로 끝나지 않음)",
    r.ln.join('|') === '2026-12-16 p.2|2026-12-18 p.1' && r.due === '2026-12-18' && r.btns.includes('되돌리기') && !r.btns.includes('앞으로 매주 이렇게') && writes.by.assignments === 2, JSON.stringify({ ...r, w: writes.by }));   // 옮기기 1 + 되돌리기 1
  ok('  [되돌리기] → 전과 같다 · 줄이 있는 날(12/16)에 놓으면 겹침 알림', await p3.evaluate(d => __deep(__a('dg-y1')) === d, b3) && /이미 있어요/.test(r.dup) && r.dupBtns.includes('두 날 맞바꾸기'), JSON.stringify({ dup: r.dup, b: r.dupBtns }));

  console.log('\n[21] 진도 칩 고르기 안내 — 알림 띠 + [취소] · Esc');
  resetW();
  r = await p3.evaluate(async () => {
    await __calC('dg-c2', 'dg-s2', '2026-12');
    const pick = () => [...document.querySelectorAll('.pg-cal-card .pg-chip.ghost[ondragstart^="pgDragStart"]')].find(x => (x.closest('.pg-cell') || {}).dataset.ds > '2026-12-09');
    let chip = pick(); if (!chip) return { no: 'chip' };
    const m = (chip.getAttribute('ondragstart') || '').match(/pgDragStart\(event,'([^']*)','([^']*)','([^']*)'/);
    chip.click(); await new Promise(r => setTimeout(r, 450));
    const st = { sel: !!_pgMoveSel, note: __note(), btns: __btns() };
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise(r => setTimeout(r, 50));
    st.esc = !_pgMoveSel && !document.getElementById('hf-note');
    chip = pick(); chip.click(); await new Promise(r => setTimeout(r, 450));
    [...document.querySelectorAll('#hf-note button')].find(b => b.textContent.trim() === '취소').click(); await new Promise(r => setTimeout(r, 50));
    st.cancel = !_pgMoveSel && !document.getElementById('hf-note') && !document.querySelector('.pg-chip.sel');
    chip = pick(); chip.click(); await new Promise(r => setTimeout(r, 450));
    pgCalNav(1); await new Promise(r => setTimeout(r, 200));
    st.nav = !!_pgMoveSel && /옮길 날짜 칸을 누르세요/.test(__note());
    __cell('2027-01-20').click(); await new Promise(r => setTimeout(r, 600));
    const c = DB.classes().find(x => x.id === 'dg-c2');
    st.pins = JSON.stringify(((c.progressAnchors || {})[m[2]] || {}).pins || []);
    st.after = !_pgMoveSel && !document.getElementById('hf-note');
    return st;
  });
  ok("진도 칩을 누르면 알림 띠 '옮길 날짜 칸을 누르세요' · '그 날 수업으로 기록' 한 줄 · [취소]",
    r.sel && /옮길 날짜 칸을 누르세요/.test(r.note) && /그 날 수업으로 기록/.test(r.note) && r.btns.includes('취소'), JSON.stringify(r));
  ok('  Esc 로 풀린다 · [취소] 로 풀린다', r.esc && r.cancel, JSON.stringify(r));
  ok('  달을 넘겨도 고르기가 이어지고 날짜 칸(1/20)을 누르면 지금과 같은 결과(그 날로 옮김) · 띠가 닫힌다',
    r.nav && /2027-01-20/.test(r.pins || '') && r.after && (writes.by.classes || 0) >= 1, JSON.stringify(r));

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
