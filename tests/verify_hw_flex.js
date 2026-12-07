require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/hw-flex — 숙제로 도는 교재: '여기까지' 띠 · 한 번에 맞추기 · 되돌리기 · 손 조정 (2026-12-06)
// 가짜 서버만 쓴다. 이름·교재는 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'hwflex') : path.join(__dirname, 'shots', 'hwflex');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const T = ymd(new Date());
const sh = (ds, d) => { const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + d); return ymd(x); };
const DOWS = ['일', '월', '화', '수', '목', '금', '토'];
const dow = ds => DOWS[new Date(ds + 'T12:00:00').getDay()];
// 수업일: T-3 · T · T+4 · T+7 · … (요일 둘)
const DAYS = [dow(T), dow(sh(T, -3))];
const isCls = ds => DAYS.includes(dow(ds));
// 단원 — Day 1~10 · Review 1 · Day 11~20
const KEYS = [...Array.from({ length: 10 }, (_, i) => 'Day ' + (i + 1)), 'Review 1', ...Array.from({ length: 10 }, (_, i) => 'Day ' + (i + 11))];
const units = Object.fromEntries(KEYS.map(k => [k, /Review/.test(k) ? [] : [{ word: 'w' + k.replace(/\D/g, ''), ko: '뜻' }]]));
// 숙제 — T-2 부터 수업 없는 날마다 Day 6 … 끝까지
const SCHED = []; { let ds = sh(T, -2), i = KEYS.indexOf('Day 6'); while (i < KEYS.length) { if (!isCls(ds)) { SCHED.push({ date: ds, book: '보기 숙제 단어책', unit: KEYS[i] }); i++; } ds = sh(ds, 1); } }
const SNAP = {
  students: [{ id: 'hf-s1', name: '보람', grade: '초4', pin: '0101', fee: 0 }],
  classes: [{ id: 'hf-c1', name: '보기반 마', active: true, days: DAYS.slice(), studentIds: ['hf-s1'], crossSkip: false, autoHw: false,
    commonMaterials: { vocab: { book: '보기 숙제 단어책', unit: 'Day 1', bookId: 'hf-tb1', run: 'hw' }, grammar: { book: '보기 어법 3', unit: 'Unit 1', bookId: 'hf-tb2' } } }],
  global_textbooks: [
    { id: 'hf-tb1', type: 'textbook', title: '보기 숙제 단어책', category: '어휘', unitOrder: KEYS, units },
    { id: 'hf-tb2', type: 'textbook', title: '보기 어법 3', category: '어법', units: Object.fromEntries(Array.from({ length: 10 }, (_, i) => ['Unit ' + (i + 1), [{ word: 'g' + i, ko: '어' }]])) },
  ],
  lessons: [{ id: 'hf-l0', sid: 'hf-s1', classId: 'hf-c1', date: sh(T, -3), att: 'normal', cmt: '',
    materials: { vocab: { book: '보기 숙제 단어책', unit: 'Day 1, Day 2, Day 3, Day 4, Day 5', bookId: 'hf-tb1' }, grammar: { book: '보기 어법 3', unit: 'Unit 1', bookId: 'hf-tb2' } } }],
  assignments: [{ id: 'hf-a1', sid: 'hf-s1', category: 'recur', type: 'textbook', bookId: 'hf-tb1', bookTitle: '보기 숙제 단어책', recurRule: 'noclass', auto: false,
    classId: 'hf-c1', date: SCHED[0].date, due: SCHED[SCHED.length - 1].date, schedule: SCHED }],
  tests: [], readings: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], textbooks: [], messages: [], counsels: [],
};
const writes = { by: {}, n: 0, bodies: [] };
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    writes.n++; writes.by[t] = (writes.by[t] || 0) + 1;
    try { const b = JSON.parse(req.postData() || 'null'); writes.bodies.push({ t, body: Array.isArray(b) ? b[0] : b }); } catch (e) { }
    return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  }
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = SNAP[tb] || [];
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}
const resetW = () => { writes.n = 0; writes.by = {}; writes.bodies = []; };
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
  const mk = async (vp, sess) => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(s => { try { localStorage.setItem('pp_session', JSON.stringify(s)); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); localStorage.setItem('pp_pgView', 'cal'); } catch (e) { } }, sess || { role: 'teacher' });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    page.on('dialog', d => d.dismiss().catch(() => { }));
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
    await wait(1500);
    return { ctx, page };
  };
  // 수업 기록 창을 오늘로 열고 숙제 교재 줄의 띠를 돌려준다
  const openPane = page => page.evaluate(async () => {
    swTab('t-class'); await new Promise(r => setTimeout(r, 300));
    openClsDetail('hf-c1'); await new Promise(r => setTimeout(r, 400));
    openClassLesson('hf-c1', ppToday()); await new Promise(r => setTimeout(r, 900));
    const sr = [...document.querySelectorAll('#cl-subj-rows .sr')].find(r => r.dataset.hs);
    try { if (typeof closeNotifyParents === 'function') closeNotifyParents(); } catch (e) { }
    return sr ? sr.dataset.hs : '';
  });
  const strip = (page, id) => page.evaluate(id => {
    const el = document.querySelector('.hx[data-hs="' + id + '"]');
    const st = _HS[id];
    return { chips: [...el.querySelectorAll('.hx-chip')].slice(0, 6).map(b => b.textContent + (b.classList.contains('on') ? '*' : '') + (b.classList.contains('due') ? '~' : '')),
      picked: [...st.picked].join(','), sum: (el.querySelector('.hx-sum') || {}).textContent || '', next: (el.querySelector('.hx-next') || {}).textContent || '',
      unit: (el.closest('.sr') && el.closest('.sr').querySelector('[data-f="unit"]') || {}).value };
  }, id);
  const clickChip = (page, id, label) => page.evaluate(({ id, label }) => { const b = [...document.querySelectorAll('.hx[data-hs="' + id + '"] .hx-chip')].find(x => x.textContent === label); b.click(); }, { id, label });
  const futOf = a => a.schedule.filter(s => s.date > T && !s.hwStatus).map(s => s.date + ' ' + s.unit);
  const save = page => page.evaluate(async () => { await saveClassLesson(); await new Promise(r => setTimeout(r, 800)); try { closeM('m-notify'); } catch (e) { } });
  const hwNow = page => page.evaluate(() => JSON.parse(JSON.stringify(_cache.assignments.find(a => a.id === 'hf-a1'))));
  const origFut = SCHED.filter(s => s.date > T).map(s => s.date);

  console.log('\n[1] 수업 기록 창의 띠 — 예정대로 · 더');
  {
    const { ctx, page } = await mk();
    const id = await openPane(page);
    const s0 = await strip(page, id);
    ok("띠 처음 값은 예정 — Day 6·7 (점선 칩) · '예정대로'", id && s0.picked === 'Day 6,Day 7' && s0.chips[0] === 'Day 6*~' && s0.chips[1] === 'Day 7*~' && /예정대로/.test(s0.sum) && s0.unit === 'Day 6, Day 7', JSON.stringify(s0));
    ok("띠 아래 '다음 수업 ○/○까지: … ' 줄", /다음 수업 \d+\/\d+\(.\)까지/.test(s0.next) && /Day 8/.test(s0.next), s0.next);
    await page.evaluate(() => { const c = document.getElementById('cls-record-col'); c && c.scrollIntoView(); });
    await page.screenshot({ path: path.join(OUT, 'pane_plan.png') });
    await clickChip(page, id, 'Day 8');
    const s1 = await strip(page, id);
    ok("Day 8 칩을 누르면 6·7·8 · '한 단원 더' · 단원 칸에 'Day 6, Day 7, Day 8'", s1.picked === 'Day 6,Day 7,Day 8' && /예정 Day 6~7 → 오늘 Day 6~8 · 한 단원 더/.test(s1.sum) && s1.unit === 'Day 6, Day 7, Day 8', JSON.stringify(s1));
    await page.screenshot({ path: path.join(OUT, 'pane_more.png') });
    judge('수업 기록 창의 띠', await page.evaluate(MEASURE, { sel: '#cl-subj-rows .hx' }));
    // 키보드 ← → · 끝 칩 다시 누르기
    const k = await page.evaluate(async id => {
      const el = document.querySelector('.hx[data-hs="' + id + '"]'); el.focus();
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); const a = [..._HS[id].picked].join(',');
      document.querySelector('.hx[data-hs="' + id + '"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); const b = [..._HS[id].picked].join(',');
      [...document.querySelectorAll('.hx[data-hs="' + id + '"] .hx-chip')].find(x => x.textContent === 'Day 8').click(); const c = [..._HS[id].picked].join(',');
      [...document.querySelectorAll('.hx[data-hs="' + id + '"] .hx-chip')].find(x => x.textContent === 'Day 8').click();
      return { a, b, c, d: [..._HS[id].picked].join(',') };
    }, id);
    ok('키보드 → 한 단원 더 · ← 한 단원 덜 · 고른 맨 끝 칩을 다시 누르면 하나 줄어든다', k.a === 'Day 6,Day 7,Day 8,Day 9' && k.b === 'Day 6,Day 7,Day 8' && k.c === 'Day 6,Day 7' && k.d === 'Day 6,Day 7,Day 8', JSON.stringify(k));
    resetW();
    await save(page);
    const a = await hwNow(page);
    const lw = writes.bodies.filter(w => w.t === 'lessons').map(w => (w.body.data || w.body).materials);
    ok("저장 → lessons 쓰기 1건(어휘 'Day 6, Day 7, Day 8') · 숙제 쓰기 1건", writes.by.lessons === 1 && writes.by.assignments === 1 && lw[0] && lw[0].vocab && lw[0].vocab.unit === 'Day 6, Day 7, Day 8', JSON.stringify({ w: writes.by, mat: lw[0] }));
    const fut = futOf(a);
    ok('앞날 줄은 Day 9 부터 · 날짜는 전과 같다 · Day 8 이 앞날에 다시 나오지 않는다', fut[0] === origFut[0] + ' Day 9' && a.schedule.filter(s => s.date > T).every((s, i) => s.date === origFut[i]) && !fut.some(x => / Day 8$/.test(x)), fut.slice(0, 4).join(' | '));
    ok('지난 줄 Day 6·7 은 수업 처리로 완료 (doneBy lesson) · 숙제에 flex', a.schedule.filter(s => s.date < T).every(s => s.done && s.doneBy === 'lesson') && a.flex === true, JSON.stringify(a.schedule.filter(s => s.date < T)));
    const note = await page.evaluate(() => (document.getElementById('hf-note') || {}).innerText || '');
    ok("알림 '… 숙제를 Day 9 부터 다시 깔았어요 — ○/○ Day 9 · … [되돌리기]'", /Day 9 부터 다시 깔았어요/.test(note) && /되돌리기/.test(note), note.replace(/\s+/g, ' '));
    await page.screenshot({ path: path.join(OUT, 'notice.png') });
    judge('알림 줄', await page.evaluate(MEASURE, { sel: '#hf-note' }));
    const chk = await page.evaluate(() => _pgFlowChecks('hf-c1').filter(c => c.kind === '자동 맞춤').length);
    ok("이 저장 뒤 '손봐야 할 진도' 에 자동 맞춤 줄 0개", chk === 0, String(chk));
    // 되돌리기
    resetW();
    const u = await page.evaluate(async () => { await hfUndo(); await new Promise(r => setTimeout(r, 400));
      const a = _cache.assignments.find(x => x.id === 'hf-a1'); const l = _cache.lessons.find(x => x.date === ppToday() && x.sid === 'hf-s1');
      return { sch: a.schedule.map(s => s.date + ' ' + s.unit + (s.done ? '+' : '')).join('|'), flex: !!a.flex, vocab: l && l.materials && l.materials.vocab, grammar: l && l.materials && l.materials.grammar && l.materials.grammar.unit };
    });
    ok('[되돌리기] → 숙제 줄이 저장 전과 같다 · 수업 기록의 그 교재 줄도 저장 전(없음)으로 · 다른 영역 줄은 그대로', u.sch === SCHED.map(s => s.date + ' ' + s.unit).join('|') && !u.flex && !u.vocab && !!u.grammar, JSON.stringify({ flex: u.flex, vocab: u.vocab, grammar: u.grammar, w: writes.by }));
    await ctx.close();
  }

  console.log('\n[2] 덜 · 하나씩');
  {
    const { ctx, page } = await mk();
    const id = await openPane(page);
    await clickChip(page, id, 'Day 7');   // 고른 맨 끝(Day 7)을 다시 누르면 Day 6 만
    const s = await strip(page, id);
    ok("Day 6 만 — '한 단원 덜'", s.picked === 'Day 6' && /한 단원 덜/.test(s.sum), JSON.stringify(s));
    await page.screenshot({ path: path.join(OUT, 'pane_less.png') });
    await save(page);
    const a = await hwNow(page);
    const d7 = a.schedule.find(s => s.date < T && s.unit === 'Day 7');
    const fut = futOf(a);
    ok("Day 7 의 지난 줄은 지우지 않고 hwStatus 'defer' · hwDeferTo = 다음 숙제 날 · 그 날에 Day 7", d7 && d7.hwStatus === 'defer' && d7.hwDeferTo === origFut[0] && fut[0] === origFut[0] + ' Day 7', JSON.stringify({ d7, fut: fut.slice(0, 2) }));
    const n = await page.evaluate(async () => {
      swTab('t-assign'); await new Promise(r => setTimeout(r, 500));
      const late = +((document.querySelector('#t-assign .pl-stat[data-k="late"] .pl-num') || {}).textContent || -1);
      const a = _cache.assignments.find(x => x.id === 'hf-a1');
      const st = hwState(a);
      swTab('t-dash'); renderDash(); await new Promise(r => setTimeout(r, 400));
      const dashLate = /밀림/.test((document.getElementById('dash-weekheat') || {}).textContent || '') ? 1 : 0;
      return { late, od: hwOverdueDays(a, null, 14), st: st.overdueRows14, dashLate };
    });
    ok('선생님 숙제 탭·대시보드의 밀림 0 · hwOverdueDays 0', n.late === 0 && n.od === 0 && n.st === 0 && n.dashLate === 0, JSON.stringify(n));
    await ctx.close();
    // 학부모 — 같은 저장 결과를 서버가 돌려준다고 치고 본다
    const saved = a;
    const keep = SNAP.assignments; SNAP.assignments = [saved];
    const keepL = SNAP.lessons; SNAP.lessons = keepL.concat([{ id: 'hf-lT', sid: 'hf-s1', classId: 'hf-c1', date: T, att: 'normal', materials: { vocab: { book: '보기 숙제 단어책', unit: 'Day 6', bookId: 'hf-tb1' } } }]);
    const P = await mk({ width: 390, height: 844 }, { role: 'parent', sid: 'hf-s1' });
    await wait(1200);
    const pt = await P.page.evaluate(async () => { try { loadParentWithNotice('hf-s1'); } catch (e) { } await new Promise(r => setTimeout(r, 900)); return (document.getElementById('s-parent') || {}).textContent || ''; });
    ok("학부모 화면에도 '밀림' 이 없다 (연기 줄은 밀린 숙제가 아니다)", !/\d+일 밀림/.test(pt), (pt.match(/[^ ]{0,10}밀림[^ ]{0,10}/) || [''])[0]);
    const S = await mk({ width: 390, height: 844 }, { role: 'student', sid: 'hf-s1' });
    await wait(1200);
    const sn = await S.page.evaluate(() => { const a = _cache.assignments.find(x => x.id === 'hf-a1'); return { od: a ? hwOverdueDays(a, null, 14) : -1 }; });
    ok('학생 화면의 밀린 숙제에도 연기 줄이 들어가지 않는다', sn.od === 0, JSON.stringify(sn));
    await P.ctx.close(); await S.ctx.close();
    SNAP.assignments = keep; SNAP.lessons = keepL;
  }
  {
    const { ctx, page } = await mk();
    const id = await openPane(page);
    await page.evaluate(id => { document.querySelector('.hx[data-hs="' + id + '"] .hx-one').click(); }, id);
    await clickChip(page, id, 'Day 7'); await clickChip(page, id, 'Day 8');
    const s = await strip(page, id);
    ok('[하나씩] — Day 6·8 만 낱개로', s.picked === 'Day 6,Day 8' && s.unit === 'Day 6, Day 8', JSON.stringify(s));
    resetW();
    await save(page);
    const a = await hwNow(page);
    const lw = writes.bodies.filter(w => w.t === 'lessons').map(w => (w.body.data || w.body).materials)[0];
    const fut = futOf(a);
    ok("저장 → 수업 기록 'Day 6, Day 8' · 다음 숙제는 Day 7 부터, Day 8 은 건너뛴다", lw && lw.vocab.unit === 'Day 6, Day 8' && fut[0] === origFut[0] + ' Day 7' && fut[1] === origFut[1] + ' Day 9' && !fut.some(x => / Day 8$/.test(x)), fut.slice(0, 3).join(' | '));
    await ctx.close();
  }

  console.log('\n[3] 손 조정 — dayN · pins (숙제 줄 메뉴)');
  {
    const { ctx, page } = await mk();
    await page.evaluate(async () => { swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClsDetail('hf-c1'); await new Promise(r => setTimeout(r, 400)); _pgCalMonth = ppToday().slice(0, 7); renderClsLessons('hf-c1'); await new Promise(r => setTimeout(r, 500)); });
    const menuRun = (ds, label) => page.evaluate(async ({ ds, label }) => {
      pgHwRowMenu(null, 'hf-c1', 'hf-a1', ds); await new Promise(r => setTimeout(r, 100));
      const items = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].map(b => b.textContent.replace(/\s+/g, ' ').trim());
      const b = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(x => x.textContent.indexOf(label) >= 0);
      if (b) b.click(); await new Promise(r => setTimeout(r, 500));
      return items;
    }, { ds, label });
    const D1 = origFut[1], D3 = origFut[3];
    // 캡처 — 캘린더의 숙제 줄을 눌러 연 메뉴
    await page.evaluate(async d => { const row = [...document.querySelectorAll('.pg-cell[data-ds="' + d + '"] .pg-hw-row.has-menu')][0]; if (row) { row.scrollIntoView({ block: 'center' }); row.click(); } else pgHwRowMenu(null, 'hf-c1', 'hf-a1', d); await new Promise(r => setTimeout(r, 200)); }, D1);
    const viaRow = await page.evaluate(() => !!document.querySelector('.pg-cell-menu'));
    ok('캘린더 숙제 줄을 누르면 메뉴가 열린다 (체크 네모는 완료만)', viaRow);
    await page.screenshot({ path: path.join(OUT, 'row_menu.png') });
    judge('숙제 줄 메뉴', await page.evaluate(MEASURE, { sel: '.pg-cell-menu' }));
    await page.evaluate(() => { try { pgMenuClose(); } catch (e) { } });
    resetW();
    const items = await menuRun(D1, '이 날 한 단원 더');
    let a = await hwNow(page);
    ok('숙제 줄 메뉴 — 완료 · 여기까지 다 했어요 · 이 날 한 단원 더 · 이 날 쉬기 · 이 날 단원 바꾸기 · 다른 날로 옮기기', ['완료', '여기까지 다 했어요', '이 날 한 단원 더', '이 날 쉬기', '이 날 단원 바꾸기', '다른 날로 옮기기'].every(t => items.some(x => x.indexOf(t) === 0)), JSON.stringify(items));
    const on1 = a.schedule.filter(s => s.date === D1).map(s => s.unit);
    // 오늘 기록이 없어 Day 6·7 은 밀린 숙제로 남고, 앞날은 Day 8 부터 — 둘째 숙제 날이 Day 9·10, 그다음 날은 Review 1
    ok('이 날 한 단원 더 → 그날 두 줄 · 뒤 일정이 한 칸씩 당겨진다 · 쓰기 1건', on1.length === 2 && on1.join(',') === 'Day 9,Day 10' && a.schedule.find(s => s.date === origFut[2]).unit === 'Review 1' && writes.by.assignments === 1 && a.dayN[D1] === 2, JSON.stringify({ on1, next: a.schedule.find(s => s.date === origFut[2]), w: writes.by }));
    await page.screenshot({ path: path.join(OUT, 'row_menu_after.png') });
    resetW();
    await menuRun(D3, '이 날 쉬기');
    a = await hwNow(page);
    ok('이 날 쉬기(0과) → 그날 줄 없음 · 쓰기 1건', !a.schedule.some(s => s.date === D3) && writes.by.assignments === 1, JSON.stringify(writes.by));
    // 단원 바꾸기 (pins) — Review 1
    resetW();
    const D4 = origFut[4];
    await page.evaluate(async ds => {
      pgHwRowMenu(null, 'hf-c1', 'hf-a1', ds); await new Promise(r => setTimeout(r, 100));
      [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(x => x.textContent.indexOf('이 날 단원 바꾸기') === 0).click();
      await new Promise(r => setTimeout(r, 150));
      [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(x => x.textContent.trim() === 'Review 1').click();
      await new Promise(r => setTimeout(r, 500));
    }, D4);
    a = await hwNow(page);
    // 2026-12-06 feat/hw-cascade — 단원 바꾸기도 순서를 뒤집지 않는다: 고른 단원을 그 날로 옮기고 뒤는 함께 (핀으로 묶지 않음)
    const futU = a.schedule.filter(s => s.date > T && !s.done).map(s => KEYS.indexOf(s.unit));
    ok('이 날 단원 바꾸기 → 그날은 Review 1 · 앞날 단원 순서 그대로 · 쓰기 1건', a.schedule.find(s => s.date === D4).unit === 'Review 1' && writes.by.assignments === 1 && futU.every((v, i) => !i || v >= futU[i - 1]), JSON.stringify({ w: writes.by, fut: a.schedule.filter(s => s.date > T).slice(0, 6).map(s => s.date.slice(5) + ' ' + s.unit) }));
    // 띠를 저장해도 손 조정은 그대로
    const id = await openPane(page);
    await save(page);
    a = await hwNow(page);
    ok('그 뒤 띠를 저장해도 — 두 줄 날은 두 줄 · 쉰 날은 없음 · 고정한 날은 Review 1', a.schedule.filter(s => s.date === D1).length === 2 && !a.schedule.some(s => s.date === D3) && a.schedule.find(s => s.date === D4).unit === 'Review 1', JSON.stringify(a.schedule.filter(s => s.date > T).slice(0, 6).map(s => s.date.slice(5) + ' ' + s.unit)));
    // 옮기기 · 완료 · 여기까지
    resetW();
    const D5 = origFut[5], ND = sh(origFut[6], 1);
    await page.evaluate(async ({ ds, nd }) => {
      pgHwRowMenu(null, 'hf-c1', 'hf-a1', ds); await new Promise(r => setTimeout(r, 100));
      [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(x => x.textContent.indexOf('다른 날로 옮기기') === 0).click();
      await new Promise(r => setTimeout(r, 150));
      // 2026-12-07 feat/hw-drag-all — '다른 날로 옮기기' 는 날짜 칸 고르기로. 날짜 입력 창은 알림 띠의 [날짜로 입력]
      [...document.querySelectorAll('#hf-note button')].find(b => /날짜로 입력/.test(b.textContent)).click();
      await new Promise(r => setTimeout(r, 150));
      document.getElementById('hf-move-d').value = nd; document.getElementById('hf-move-go').click(); await new Promise(r => setTimeout(r, 500));
    }, { ds: D5, nd: ND });
    const mvU = (await hwNow(page)).schedule.find(s => s.date === ND);
    ok('다른 날로 옮기기 → 그 단원이 고른 날로 · 쓰기 1건', mvU && writes.by.assignments === 1, JSON.stringify({ mv: mvU, w: writes.by }));
    resetW();
    await menuRun((await hwNow(page)).schedule.find(s => s.date > T && !s.done).date, '완료');   // 단원 바꾸기로 비은 날이 있어 첫 앞날 줄로
    ok('완료 → 쓰기 1건', writes.by.assignments === 1, JSON.stringify(writes.by));
    resetW();
    await menuRun(origFut[4], '여기까지 다 했어요');
    a = await hwNow(page);
    ok('여기까지 다 했어요 → 그 앞의 안 한 줄까지 완료 · 쓰기 1건', a.schedule.filter(s => s.date > T && s.date <= origFut[4]).every(s => s.done) && writes.by.assignments === 1, JSON.stringify(a.schedule.filter(s => s.date > T && s.date <= origFut[4]).map(s => s.unit + (s.done ? '+' : ''))));
    await ctx.close();
  }

  console.log('\n[4] 옛 숙제 · 캘린더 작은 창 · 예정 창');
  {
    const { ctx, page } = await mk();
    resetW();
    await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 600)); swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClsDetail('hf-c1'); await new Promise(r => setTimeout(r, 600)); });
    const a = await hwNow(page);
    ok('auto:false 옛 숙제를 열기만 하면 assignments 쓰기 0건 · 앞날 일정 그대로', !writes.by.assignments && a.schedule.map(s => s.date + s.unit).join() === SCHED.map(s => s.date + s.unit).join(), JSON.stringify(writes.by));
    // 캘린더 '확인' 알약
    await page.evaluate(async () => { _pgCalMonth = ppToday().slice(0, 7); renderClsLessons('hf-c1'); await new Promise(r => setTimeout(r, 500));
      _cache.lessons.unshift({ id: 'hf-lG', sid: 'hf-s1', classId: 'hf-c1', date: ppToday(), att: 'normal', cmt: '보기 코멘트', materials: { grammar: { book: '보기 어법 3', unit: 'Unit 2', bookId: 'hf-tb2' } } });
      renderClsLessons('hf-c1'); await new Promise(r => setTimeout(r, 400)); });
    await page.evaluate(() => { const el = document.querySelector('.pg-cell[data-ds="' + ppToday() + '"] .pg-hwcheck'); el.scrollIntoView({ block: 'center' }); el.click(); });
    await wait(600);
    const pop = await page.evaluate(() => ({ pop: !!document.getElementById('hx-pop'), rec: !!document.querySelector('#cls-record-col.open'), btn: (document.getElementById('hx-pop-save') || {}).textContent }));
    ok("'확인' 알약 클릭 → 작은 창 (띠 + [기록] + [수업 기록 열기]) · 수업 기록 창은 열리지 않는다", pop.pop && !pop.rec && pop.btn === '기록', JSON.stringify(pop));
    await page.screenshot({ path: path.join(OUT, 'cal_pop.png') });
    judge('캘린더 작은 창', await page.evaluate(MEASURE, { sel: '#hx-pop' }));
    resetW();
    await page.evaluate(async () => { document.getElementById('hx-pop-save').click(); await new Promise(r => setTimeout(r, 700)); });
    const lw = writes.bodies.filter(w => w.t === 'lessons').map(w => (w.body.data || w.body));
    ok('[기록] → 그 날 기록의 어휘 줄만 만들고 다른 영역 줄·코멘트는 그대로 · 숙제도 한 번에', lw.length === 1 && lw[0].materials.vocab && lw[0].materials.vocab.unit === 'Day 6, Day 7' && lw[0].materials.grammar.unit === 'Unit 2' && lw[0].cmt === '보기 코멘트' && writes.by.assignments === 1, JSON.stringify({ w: writes.by, mat: lw[0] && lw[0].materials }));
    await ctx.close();
  }
  {
    const { ctx, page } = await mk();
    await page.evaluate(async () => { swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClsDetail('hf-c1'); await new Promise(r => setTimeout(r, 400)); _pgCalMonth = ppToday().slice(0, 7); renderClsLessons('hf-c1'); await new Promise(r => setTimeout(r, 500)); });
    resetW();
    await page.evaluate(async () => { const el = document.querySelector('.pg-cell[data-ds="' + ppToday() + '"] .pg-hwcheck'); el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await new Promise(r => setTimeout(r, 400)); confirmOk(); await new Promise(r => setTimeout(r, 900)); });
    const pop = await page.evaluate(() => !!document.getElementById('hx-pop'));
    ok('더블클릭은 전처럼 예정대로 기록 (작은 창 없이 lessons 쓰기)', (writes.by.lessons || 0) >= 1 && !pop, JSON.stringify({ w: writes.by, pop }));
    await ctx.close();
  }
  {
    const { ctx, page } = await mk();
    const PD = origFut.find(d => false) || (() => { let d = sh(T, 1); while (!isCls(d)) d = sh(d, 1); return d; })();
    const r = await page.evaluate(async pd => {
      swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClsDetail('hf-c1'); await new Promise(r => setTimeout(r, 400));
      openPgPlan('hf-c1', pd); await new Promise(r => setTimeout(r, 400));
      const row = [...document.querySelectorAll('#pg-plan-cur .pg-adj-row')].find(x => /숙제 확인/.test(x.textContent));
      const hid = Object.values(_pgPlanHs)[0];
      const before = { n: row && row.querySelector('.pg-step-n').textContent, chips: _HS[hid] ? _HS[hid].picked.size : -1 };
      row.querySelectorAll('.pg-step-b')[1].click(); await new Promise(r => setTimeout(r, 200));
      const row2 = [...document.querySelectorAll('#pg-plan-cur .pg-adj-row')].find(x => /숙제 확인/.test(x.textContent));
      const on = document.querySelectorAll('#pg-plan-cur .hx .hx-chip.on').length;
      return { before, after: row2.querySelector('.pg-step-n').textContent, picked: _HS[hid].picked.size, on, strip: !!document.querySelector('#pg-plan-cur .hx'), save: [...document.querySelectorAll('#pg-plan-cur .hx-plan .btn')].map(b => b.textContent) };
    }, PD);
    ok("'이 날 수업 예정' 창 — 숙제 교재가 과 수 줄에 나오고 [+] 를 누르면 띠의 고른 칩이 하나 는다 · 단원 고르기는 띠 · [예정으로 저장]", r.strip && parseInt(r.after) === parseInt(r.before.n) + 1 && r.picked === r.before.chips + 1 && r.on === r.picked && r.save[0] === '예정으로 저장', JSON.stringify(r));
    await page.screenshot({ path: path.join(OUT, 'plan.png') });
    judge("'이 날 수업 예정' 창 — 진도 조정 줄", await page.evaluate(MEASURE, { sel: '#pg-plan-cur .pg-adj' }));
    judge("'이 날 수업 예정' 창 — 띠", await page.evaluate(MEASURE, { sel: '#pg-plan-cur .hx-plan' }));
    await ctx.close();
  }

  console.log('\n[5] 390px');
  {
    const { ctx, page } = await mk({ width: 390, height: 844 });
    const id = await openPane(page);
    const r = await page.evaluate(id => { const c = document.querySelector('.hx[data-hs="' + id + '"] .hx-chips'); return { sw: c.scrollWidth, cw: c.clientWidth, ov: document.documentElement.scrollWidth > window.innerWidth + 1, ox: getComputedStyle(c).overflowX }; }, id);
    ok('390px — 띠는 가로로 밀리고(overflow-x) 화면은 넘치지 않는다', r.ox === 'auto' && !r.ov && r.sw >= r.cw, JSON.stringify(r));
    await page.evaluate(id => document.querySelector('.hx[data-hs="' + id + '"]').scrollIntoView({ block: 'center' }), id);
    await page.screenshot({ path: path.join(OUT, 'pane_390.png') });
    judge('390px 띠', await page.evaluate(MEASURE, { sel: '#cl-subj-rows .hx' }));
    await ctx.close();
  }

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
