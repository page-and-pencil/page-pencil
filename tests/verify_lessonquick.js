require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/lesson-quick — 수업 기록 말로 적기 (2026-12-30). 오늘은 2026-12-30(수) 로 고정.
// 가짜 서버만 쓴다 · callClaudeProxy 는 검사 안에서 가짜로 바꾼다. 이름 · 교재는 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'lessonquick') : path.join(__dirname, 'shots', 'lessonquick');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const TODAY = '2026-12-30';
const pad = n => String(n).padStart(2, '0');
const U24 = Array.from({ length: 24 }, (_, i) => 'Unit ' + (i + 1));
const U20 = Array.from({ length: 20 }, (_, i) => 'Unit ' + pad(i + 1));
const W = ['prey', 'habitat', 'forest', 'river'].map(w => ({ word: w, ko: '뜻', pos: 'noun' }));
const D = {
  students: [{ id: 'lq-s1', name: '나하늘', grade: '초4', pin: '0001', fee: 0 }, { id: 'lq-s2', name: '나바다', grade: '초4', pin: '0002', fee: 0 }],   // 지어낸 이름 (부르는 이름 '하늘' · '바다')
  classes: [{ id: 'lq-c1', name: '보기반 말로', active: true, days: ['화', '수', '금'], studentIds: ['lq-s1', 'lq-s2'], crossSkip: false,
    commonMaterials: { grammar: { book: '지어낸 천문 STARTER 1', bookId: 'lq-tb1', unit: 'Unit 11' }, reading: { book: '지어낸 리딩그림 1', bookId: 'lq-tb2', unit: 'Unit 07' }, vocab: { book: '지어낸 낱말책', bookId: 'lq-tb3', unit: 'Day 1' } },
    classActs: [{ id: 'act1', label: '소리 내어 읽기' }] }],
  global_textbooks: [
    { id: 'lq-tb1', type: 'textbook', title: '지어낸 천문 STARTER 1', category: '어법', unitOrder: U24, units: Object.fromEntries(U24.map(k => [k, []])) },
    { id: 'lq-tb2', type: 'textbook', title: '지어낸 리딩그림 1', category: '리딩', unitOrder: U20, units: Object.fromEntries(U20.map(k => [k, []])), unitPages: { 'Unit 05': [20, 23], 'Unit 06': [24, 27] } },
    { id: 'lq-tb3', type: 'textbook', title: '지어낸 낱말책', category: '어휘', unitOrder: ['Day 1'], units: { 'Day 1': W } },
    // 반에 없는 책 — 같은 이름의 다른 권 (온이름으로 적었을 때만 이 책)
    { id: 'lq-tb4', type: 'textbook', title: '지어낸 천문 STARTER 2', category: '어법', unitOrder: U24, units: Object.fromEntries(U24.map(k => [k, []])) },
    // 반에 없고 단원도 아직 없는 두 권 — 권 번호 없이 적으면 어느 권인지 고르게 한다
    { id: 'lq-tb5', type: 'textbook', title: '별빛문 STARTER 1', category: '어법', units: {} },
    { id: 'lq-tb6', type: 'textbook', title: '별빛문 STARTER 2', category: '어법', units: {} },
  ],
  assignments: [{ id: 'lq-a1', sid: 'lq-s1', category: 'textbook', type: 'textbook', bookTitle: '지어낸 숙제책', range: 'p.3', date: '2026-12-26', due: '2026-12-30' }],
  lessons: [{ id: 'lq-l0', sid: 'lq-s1', classId: 'lq-c1', date: '2026-12-26', att: 'normal', materials: { vocab: { book: '지어낸 낱말책', bookId: 'lq-tb3', unit: 'Day 1' } } },
    { id: 'lq-l0b', sid: 'lq-s2', classId: 'lq-c1', date: '2026-12-26', att: 'normal', materials: { vocab: { book: '지어낸 낱말책', bookId: 'lq-tb3', unit: 'Day 1' } } }],
  settings: [], tests: [], readings: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], textbooks: [], messages: [], counsels: [],
};
const writes = { by: {}, n: 0, list: [] };
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') { writes.n++; writes.by[t] = (writes.by[t] || 0) + 1; return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' }); }
  if (t === 'settings') return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = D[tb] || [];
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}
const resetW = () => { writes.n = 0; writes.by = {}; };
const EX = '천문 Unit 12 끝. 리딩그림 08에서 10까지. 단어 18/20, prey 와 habitat 틀림. 소리 내어 읽기 잘했고 집중 좋았음. 숙제는 천문 워크북 Unit 12.';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [], fnCalls = [];
  const open = async vp => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', '2026-12'); } catch (e) { } });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(TODAY + 'T17:00:00+09:00'));
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    page.on('dialog', d => d.dismiss().catch(() => { }));
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', r => { fnCalls.push(r.request().url()); return r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }); });
    await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(() => {
      // 창 상태 — 칸들의 HTML 과 입력 값 (되돌리기 확인)
      window.__state = () => ['cl-subj-rows', 'cl-acts', 'cl-students', 'cl-hw-common-rows'].map(id => { const el = document.getElementById(id); return id + ':' + (el ? el.innerHTML + '|' + [...el.querySelectorAll('input,select,textarea')].map(f => f.value + (f.checked ? '*' : '')).join('¦') : ''); }).join('\n')
        + '\nchips:' + [...document.querySelectorAll('#cl-subj-chips .chip.active')].map(x => x.dataset.s).join(',');
      window.__open = async () => { swTab('t-class'); await new Promise(r => setTimeout(r, 200)); try { openClsDetail('lq-c1'); } catch (e) { } await new Promise(r => setTimeout(r, 300)); openClassLesson('lq-c1', '2026-12-30'); await new Promise(r => setTimeout(r, 600)); };
      window.__go = async t => { document.getElementById('lq-text').value = t; await lqApply(); await new Promise(r => setTimeout(r, 300)); };
      window.__out = () => (document.getElementById('lq-out') || {}).innerText || '';
    });
    return { ctx, page };
  };
  const { ctx, page } = await open();
  ok('오늘이 2026-12-30 으로 고정', (await page.evaluate(() => ppToday())) === TODAY);

  console.log('\n[1] 글 상자를 쓰지 않으면 지금과 같다');
  let r = await page.evaluate(async () => { await __open(); return { box: !!document.getElementById('lq-text'), undo: document.getElementById('lq-undo').disabled, out: __out(), marks: document.querySelectorAll('.lq-fill').length }; });
  ok('수업 기록 창 맨 위에 글 상자 · [칸에 넣기] · [되돌리기](처음엔 꺼짐) · 표시 0', r.box && r.undo && !r.out && !r.marks, JSON.stringify(r));

  console.log('\n[2] 예문 — 코드만으로 읽기');
  resetW(); fnCalls.length = 0;
  r = await page.evaluate(async EX => {
    let aiCalls = 0; const o = window.callClaudeProxy; window.callClaudeProxy = async () => { aiCalls++; return { content: [{ text: '{"items":[]}' }] }; };
    const before = __state();
    try { await __go(EX); } finally { window.callClaudeProxy = o; }
    const row = t => [...document.querySelectorAll('#cl-subj-rows .sr')].find(r => (r.querySelector('[data-f="book"]') || {}).value === t);
    const units = t => { const r = row(t); return r ? [...r.querySelectorAll('input[data-f="unit"]')].map(x => x.value).join(', ') : null; };
    const s1 = document.querySelector('#cl-students .cl-stu-row[data-sid="lq-s1"]');
    const hw = [...document.querySelectorAll('#cl-hw-common-rows .cl-hw-row')].find(x => (x.querySelector('.cl-hw-range') || {}).value === 'Unit 12');   // 말로 적기가 더한 줄 (창이 미리 만든 줄과 따로)
    return { aiCalls, before, after: __state(), u1: units('지어낸 천문 STARTER 1'), u2: units('지어낸 리딩그림 1'),
      wc: s1.querySelector('.wt-c').value, wt: s1.querySelector('.wt-t').value, wrong: s1.querySelector('.wt-line').dataset.wrong,
      act: (document.querySelector('#cl-acts input[data-act="act1"]') || {}).checked, cmt: s1.querySelector('.cl-ind-cmt').value,
      hw: hw ? { book: hw.querySelector('.cl-hw-book').value, range: hw.querySelector('.cl-hw-range').value, cat: hw.querySelector('.cl-hw-cat').value } : null,
      marks: document.querySelectorAll('.lq-fill').length, dots: document.querySelectorAll('.lq-dot').length, out: __out(), dirty: document.getElementById('cl-dirty').classList.contains('on') };
  }, EX);
  fs.writeFileSync(path.join(OUT, 'example_out.txt'), r.out);
  ok("교재 줄 — '천문 Unit 12' · '리딩그림 08에서 10까지' → Unit 08, Unit 09, Unit 10", r.u1 === 'Unit 12' && r.u2 === 'Unit 08, Unit 09, Unit 10', JSON.stringify({ u1: r.u1, u2: r.u2 }));
  ok("단어 테스트 18/20 · 틀린 낱말 prey · habitat (범위 낱말과 맞춤)", r.wc === '18' && r.wt === '20' && /prey/.test(r.wrong) && /habitat/.test(r.wrong), JSON.stringify({ c: r.wc, t: r.wt, w: r.wrong }));
  ok("수업 활동 '소리 내어 읽기' 체크 · 관찰은 코멘트에 적은 말 그대로", r.act && /소리 내어 읽기 잘했고 집중 좋았음/.test(r.cmt), r.cmt);
  ok("다음 숙제 — 공통 줄 · 구분 어법 · 교재 · 범위 Unit 12", r.hw && r.hw.cat === 'grammar' && /천문/.test(r.hw.book) && /워크북/.test(r.hw.book) && r.hw.range === 'Unit 12', JSON.stringify(r.hw));
  ok("코드가 다 읽어 AI 0번 · 서버 요청(쓰기 · 함수) 0건", r.aiCalls === 0 && !writes.n && !fnCalls.length, JSON.stringify({ ai: r.aiCalls, w: writes.by, f: fnCalls.length }));
  ok("채운 칸 표시(옅은 바탕 + 점) · '넣은 것' 줄 · '저장 전' 알림이 돈다", r.marks >= 6 && r.dots >= 6 && /넣은 것/.test(r.out) && /어법, 지어낸 천문 STARTER 1, Unit 12/.test(r.out) && r.dirty, JSON.stringify({ m: r.marks, d: r.dots }));
  r = await page.evaluate(async before => { lqUndo(); await new Promise(r => setTimeout(r, 100)); const now = __state(); const a = before.split('\n'), b = now.split('\n'); return { same: now === before, diff: a.map((x, i) => { if (x === b[i]) return ''; const y = b[i] || ''; let k = 0; while (k < x.length && x[k] === y[k]) k++; return x.slice(Math.max(0, k - 60), k + 80) + ' ≠ ' + y.slice(Math.max(0, k - 60), k + 80); }).filter(Boolean), out: __out(), undo: document.getElementById('lq-undo').disabled, marks: document.querySelectorAll('.lq-fill').length }; }, r.before);
  ok('[되돌리기] → [칸에 넣기] 를 누르기 전의 창과 같다', r.same && !r.out && r.undo && !r.marks, JSON.stringify(r));

  console.log('\n[3] 못 읽은 말 · 숙제 다 해 옴 · 쪽 · 바꿀까요');
  resetW();
  r = await page.evaluate(async () => {
    const o = window.callClaudeProxy; window.callClaudeProxy = async () => { throw new Error('막힘'); };
    const rows0 = document.querySelectorAll('#cl-subj-rows .sr').length;
    try { await __go('없는교재 3과 했음. 하늘이 숙제 다 해 옴. 리딩그림 24~27쪽. 천문 66~69쪽.'); } finally { window.callClaudeProxy = o; }
    const st = { rows0, rows1: document.querySelectorAll('#cl-subj-rows .sr').length, out: __out(), sug: document.querySelectorAll('.lq-sug').length,
      stVal: [...document.querySelectorAll('.cl-hw-st')].map(s => s.value),
      u2: [...document.querySelectorAll('#cl-subj-rows .sr')].map(r => (r.querySelector('[data-f="book"]') || {}).value + '=' + [...r.querySelectorAll('input[data-f="unit"]')].map(x => x.value).join(',')) };
    return st;
  });
  ok("반에 없는 교재 이름 → 교재 줄을 만들지 않고 '못 읽은 말' · [코멘트에 넣기]", /못 읽은 말/.test(r.out) && /없는교재 3과 했음/.test(r.out) && /코멘트에 넣기/.test(r.out) && !r.u2.some(x => /없는교재/.test(x)), JSON.stringify(r.u2));
  ok("'숙제 다 해 옴' → 숙제 상태는 그대로 · 그 숙제 줄 옆에 [완료로 바꾸기] 제안 단추만 · 쓰기 0건", r.sug >= 1 && r.stVal.every(v => v !== 'done') && !writes.n, JSON.stringify({ sug: r.sug, st: r.stVal, w: writes.by }));
  ok("쪽 — 쪽 정보가 있는 교재(리딩그림 24~27쪽 → Unit 06) · 없는 교재(천문 66~69쪽)는 단원 칸을 비우고 '쪽으로는 단원을 찾지 못했어요' + 단원 고르기", r.u2.some(x => /^지어낸 리딩그림 1=Unit 06$/.test(x)) && /쪽으로는 단원을 찾지 못했어요/.test(r.out) && r.u2.some(x => /^지어낸 천문 STARTER 1=$/.test(x)), JSON.stringify(r.u2));
  ok("AI 가 막히면 코드로 읽은 것만 — '코드로 읽은 것만 넣었어요'", /코드로 읽은 것만 넣었어요/.test(r.out), r.out.slice(0, 120));
  r = await page.evaluate(async () => {
    const sel = document.querySelector('.lq-unit'); sel.value = 'Unit 15'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    const u = [...document.querySelectorAll('#cl-subj-rows .sr')].find(r => (r.querySelector('[data-f="book"]') || {}).value === '지어낸 천문 STARTER 1').querySelector('input[data-f="unit"]').value;
    const b = [...document.querySelectorAll('#lq-out .lq-left button')][0]; const t = b.dataset.t; b.click();
    const c1 = document.querySelector('#cl-students .cl-stu-row[data-sid="lq-s1"] .cl-ind-cmt').value;
    lqUndo(); return { u, t, c1 };
  });
  ok('단원 고르기로 그 교재 줄에 단원 · 못 읽은 말 [코멘트에 넣기] → 코멘트로', r.u === 'Unit 15' && r.c1.indexOf(r.t) >= 0, JSON.stringify(r));
  r = await page.evaluate(async () => {
    const row = [...document.querySelectorAll('#cl-subj-rows .sr')].find(r => (r.querySelector('[data-f="book"]') || {}).value === '지어낸 천문 STARTER 1');
    const ui = row.querySelector('input[data-f="unit"]'); ui.value = 'Unit 9'; ui.dispatchEvent(new Event('input', { bubbles: true }));   // 손으로 적은 값
    const att = document.querySelector('#cl-students .cl-stu-row[data-sid="lq-s1"] .cl-att'); att.value = 'late'; att.dispatchEvent(new Event('change', { bubbles: true }));   // 손으로 고른 출석
    await __go('천문 Unit 12. 하늘이 결석');
    const st = { unit: ui.value, att: att.value, out: __out(), conf: document.querySelectorAll('#lq-out .lq-conf').length };
    document.querySelectorAll('#lq-out .lq-conf input').forEach(x => { if (/단원/.test(x.parentElement.textContent)) x.checked = true; });
    lqConfApply();
    st.unit2 = ui.value; st.att2 = att.value;
    lqUndo(); return st;
  });
  ok("손으로 적은 칸과 값이 다르면 덮지 않고 '바꿀까요' 목록 · 고른 것만 바꾼다 (단원은 바꾸고 출석은 그대로)", r.unit === 'Unit 9' && r.att === 'late' && /바꿀까요/.test(r.out) && r.conf === 2 && r.unit2 === 'Unit 12' && r.att2 === 'late', JSON.stringify(r));

  console.log('\n[4] 남은 말만 AI — 돌아온 값 다시 확인');
  resetW(); fnCalls.length = 0;
  r = await page.evaluate(async () => {
    let sent = null;
    await __open();
    const o = window.callClaudeProxy, oa = DB.api;
    DB.api = () => 'proxy';
    window.callClaudeProxy = async body => { sent = body.messages[0].content; return { content: [{ text: JSON.stringify({ items: [
      { field: 'unit', student: null, bookId: 'lq-tb1', value: 'Unit 5', src: '오늘은 천문 다섯 번째 과' },
      { field: 'unit', student: null, bookId: 'nope-tb', value: 'Unit 1', src: '오늘은 천문 다섯 번째 과' },
      { field: 'unit', student: null, bookId: 'lq-tb1', value: 'Unit 99', src: '오늘은 천문 다섯 번째 과' },
      { field: 'word_score', student: '학생1', value: { correct: 21, total: 20 }, src: '학생1 스물에 열여덟' },
      { field: 'comment', student: '학생1', value: '집중 좋음', src: '글에 없는 말' },
      { field: 'attendance', student: '학생1', value: 'late', src: '학생1이 늦게 옴' } ] }) }] }; };
    try { await __go('오늘은 천문 다섯 번째 과. 하늘이 스물에 열여덟. 하늘이 늦게 옴'); } finally { window.callClaudeProxy = o; DB.api = oa; }
    const row = [...document.querySelectorAll('#cl-subj-rows .sr')].find(r => (r.querySelector('[data-f="book"]') || {}).value === '지어낸 천문 STARTER 1');
    const s1 = document.querySelector('#cl-students .cl-stu-row[data-sid="lq-s1"]');
    const st = { sent, unit: row ? row.querySelector('input[data-f="unit"]').value : '', att: s1.querySelector('.cl-att').value, wc: s1.querySelector('.wt-c').value, out: __out() };
    lqUndo(); return st;
  });
  ok("AI 에는 남은 말과 교재 id · 단원 목록만 — 학생 이름은 '학생1' 로", r.sent && !/나하늘|하늘/.test(r.sent) && /학생1/.test(r.sent) && /lq-tb1/.test(r.sent) && /Unit 24/.test(r.sent), (r.sent || '').slice(0, 200));
  ok("돌아온 값 다시 확인 — 목록 밖 교재 id · 목록 밖 단원 · 맞은 수 > 전체 · 글에 없는 src 는 버리고, 맞는 것(Unit 5 · 지각)만 넣는다", r.unit === 'Unit 5' && r.att === 'late' && r.wc === '' && /맞지 않아 넣지 않았어요/.test(r.out), JSON.stringify({ u: r.unit, a: r.att, wc: r.wc, out: r.out.slice(0, 160) }));
  ok('AI 를 불러도 서버 쓰기 0건 (가짜 callClaudeProxy 밖으로 요청 0)', !writes.n && !fnCalls.length, JSON.stringify({ w: writes.by, f: fnCalls.length }));

  console.log('\n[5] 교재 탭 — 단원 쪽 (unitPages)');
  resetW();
  r = await page.evaluate(async () => {
    openTbookUnits('lq-tb1'); await new Promise(r => setTimeout(r, 300));
    _tuRenamingUnit = 'Unit 12'; tuPopulateUnitSel('lq-tb1'); await new Promise(r => setTimeout(r, 100));
    const has = !!document.getElementById('tu-rename-p1');
    document.getElementById('tu-rename-p1').value = '66'; document.getElementById('tu-rename-p2').value = '69';
    await tuRenameUnitSave('lq-tb1', 'Unit 12'); await new Promise(r => setTimeout(r, 300));
    const tb = _cache.globalTextbooks.find(b => b.id === 'lq-tb1');
    const shown = /p\.66~69/.test((document.getElementById('tu-unit-list') || {}).textContent || '');
    closeM('m-tbook-detail');
    return { has, pages: JSON.stringify(tb.unitPages), shown };
  });
  ok("단원 고치기 창에 '쪽' 두 칸 — 저장하면 unitPages {'Unit 12':[66,69]} · 단원 목록에 p.66~69", r.has && r.pages === '{"Unit 12":[66,69]}' && r.shown && writes.by.global_textbooks === 1, JSON.stringify({ ...r, w: writes.by }));
  r = await page.evaluate(async () => { await __open(); await __go('천문 66~69쪽'); const u = [...document.querySelectorAll('#cl-subj-rows .sr')].find(r => (r.querySelector('[data-f="book"]') || {}).value === '지어낸 천문 STARTER 1').querySelector('input[data-f="unit"]').value; lqUndo(); return u; });
  ok("쪽을 적어 두면 '천문 66~69쪽' → Unit 12", r === 'Unit 12', r);

  console.log('\n[5b] 진도만 적어도 — 쉼표 목록 · 권 번호 · 반에 없는 책 (2026-12-30)');
  resetW(); fnCalls.length = 0;
  r = await page.evaluate(async () => {
    await __open();
    const ctx = _lqCtx();
    const P = t => { const x = ppLessonQuickParse(t, ctx); return x.items.map(i => i.f + ':' + i.bookId + ':' + (i.units || []).join('|')).join(';') + (x.left.length ? ' left' : ''); };
    const cases = {
      a: P('천문 Starter UNIT 15, 16'), b: P('천문 STARTER 1 Unit 15, Unit 16'), c: P('천문 Starter 15, 16'), d: P('천문 15과 16과'),
      e: P('천문 Unit 3~5, 7'), f: P('지어낸 천문 STARTER 2 Unit 4'), g: P('천문 Starter 2 Unit 4'), h: P('천문 Unit 3 20분'),
    };
    await __go('천문 Starter UNIT 15, 16');
    const row = [...document.querySelectorAll('#cl-subj-rows .sr')].find(r => (r.querySelector('[data-f="book"]') || {}).value === '지어낸 천문 STARTER 1');
    const st = { cases, unit: row ? [...row.querySelectorAll('input[data-f="unit"]')].map(x => x.value).join(' / ') : '', out: __out() };
    lqUndo(); return st;
  });
  const C = r.cases;
  ok("'천문 Starter UNIT 15, 16' → 교재 줄 단원 'Unit 15, Unit 16' · 서버 쓰기 0 · AI 0", r.unit === 'Unit 15, Unit 16' && !writes.n && !fnCalls.length, JSON.stringify({ u: r.unit, w: writes.by, f: fnCalls.length }));
  ok("쉼표·'과'·범위 섞기 — 'Unit 15, Unit 16' · 'Starter 15, 16' · '15과 16과' → 15|16, 'Unit 3~5, 7' → 3|4|5|7",
    [C.a, C.b, C.c, C.d].every(x => x === 'book:lq-tb1:Unit 15|Unit 16') && C.e === 'book:lq-tb1:Unit 3|Unit 4|Unit 5|Unit 7', JSON.stringify(C));
  ok("다른 권 — 온이름 'STARTER 2' 는 반에 없는 그 책 · 줄인 이름 'Starter 2' 는 반의 1권으로 짐작하지 않는다 · '20분' 은 단원 아님",
    C.f === 'book:lq-tb4:Unit 4' && C.g !== 'book:lq-tb1:Unit 4' && C.h === 'book:lq-tb1:Unit 3', JSON.stringify({ f: C.f, g: C.g, h: C.h }));

  // 반에 없고 단원도 없는 책 — 권 번호를 적으면 그 책 · 적은 번호 그대로 'Unit 15, Unit 16' · 권 번호가 없으면 [권 고르기]
  resetW(); fnCalls.length = 0;
  r = await page.evaluate(async () => {
    await __open();
    const ctx = _lqCtx();
    const one = ppLessonQuickParse('별빛문 STARTER 1 UNIT 15, 16', ctx).items.map(i => i.f + ':' + i.bookId + ':' + (i.units || []).join('|')).join(';');
    await __go('별빛문 Starter UNIT 15, 16');
    const pick = document.querySelector('#lq-out .lq-book');
    const opts = pick ? [...pick.options].map(o => o.value).filter(Boolean) : [];
    if (pick) { pick.value = 'lq-tb5'; pick.dispatchEvent(new Event('change', { bubbles: true })); }
    const confTxt = [...document.querySelectorAll('#lq-out .lq-conf')].map(x => x.textContent).join(' | ');
    document.querySelectorAll('#lq-out .lq-conf input').forEach(x => { if (/별빛문/.test(x.parentElement.textContent)) x.checked = true; });
    lqConfApply();
    const row = [...document.querySelectorAll('#cl-subj-rows .sr')].find(r => (r.querySelector('[data-f="book"]') || {}).value === '별빛문 STARTER 1');
    const st = { one, opts, confTxt, book: !!row, unit: row ? row.querySelector('input[data-f="unit"]').value : '', left: !!document.querySelector('#lq-out .lq-book') };
    lqUndo();
    st.back = [...document.querySelectorAll('#cl-subj-rows .sr [data-f="book"]')].some(s => s.value === '지어낸 천문 STARTER 1');
    return st;
  });
  ok("단원이 없는 책 — '별빛문 STARTER 1 UNIT 15, 16' → 그 책 · 적은 번호 그대로 Unit 15|Unit 16", r.one === 'book:lq-tb5:Unit 15|Unit 16', r.one);
  ok("권 번호 없이 '별빛문 Starter UNIT 15, 16' → [권 고르기] 두 권 · 1권을 고르면 '바꿀까요'(지금 책 → 별빛문 STARTER 1 Unit 15, Unit 16) · 고른 뒤 교재 줄에 그 책(우리 교재 목록 밖) · 되돌리기 → 원래 책 · 서버 쓰기 0 · AI 0",
    r.opts.join(',') === 'lq-tb5,lq-tb6' && /→ 「별빛문 STARTER 1」 Unit 15, Unit 16/.test(r.confTxt) && r.book && r.unit === 'Unit 15, Unit 16' && !r.left && r.back && !writes.n && !fnCalls.length,
    JSON.stringify({ ...r, w: writes.by, f: fnCalls.length }));

  console.log('\n[6] 화면 — 320 · 390 · 1440px');
  for (const w of [320, 390, 1440]) {
    const { ctx: c2, page: p2 } = await open({ width: w, height: 800 });
    const s = await p2.evaluate(async EX => {
      await __open(); await __go(EX);
      const box = document.getElementById('lq-box');
      box.scrollIntoView(); const bb = box.getBoundingClientRect();
      return { vis: !!box.offsetParent && bb.width > 200, over: document.documentElement.scrollWidth > window.innerWidth + 1, boxOver: box.scrollWidth > box.clientWidth + 1, out: !!__out(),
        small: [...box.querySelectorAll('button')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 32).map(b => b.textContent.trim()) };
    }, EX);
    await p2.screenshot({ path: path.join(OUT, 'record_' + w + '.png') });
    ok(w + 'px — 수업 기록 창 · 글 상자가 보이고 가로 넘침 0 · 넣은 것이 보인다 · 32px 미만 단추 0', s.vis && !s.over && !s.boxOver && s.out && !s.small.length, JSON.stringify(s));
    await c2.close();
  }

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
