require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/day-sheet — 단어 학습지 뽑기 (2026-12-30). 오늘은 2026-12-30(수) 로 고정.
// 가짜 서버만 쓴다. 이름 · 교재 · 낱말 · 예문 · 예문 뜻은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'daysheet') : path.join(__dirname, 'shots', 'daysheet');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const TODAY = '2026-12-30';
const pad = n => String(n).padStart(2, '0');
// Unit 3 — 20 낱말. 1 · 2 는 꼴이 바뀌는 예문(played · puppies). 짝수 번호만 예문 뜻이 있다
const W = i => 'made' + String.fromCharCode(96 + i) + 'word';   // 글자만 — 낱말 꼴(빈칸 · 굵게)은 글자 낱말만 잡는다
const mk = (i, extra) => Object.assign({ word: W(i), ko: '지어낸 뜻 ' + i, pos: 'noun', en_def: 'made meaning ' + i, example: 'This is ' + W(i) + ' in a line.' }, i % 2 === 0 ? { example_ko: '이것은 지어낸 문장 ' + i + '입니다.' } : {}, extra || {});
const U3 = [mk(1, { word: 'play', pos: 'verb', example: 'They played soccer and played tag.', example_ko: '그들은 축구를 하고 술래잡기를 했다.' }), mk(2, { word: 'puppy', example: 'Two puppies ran home.', example_ko: '강아지 두 마리가 집으로 뛰어갔다.' })]
  .concat(Array.from({ length: 18 }, (_, i) => mk(i + 3)));
const UP = n => Array.from({ length: 4 }, (_, i) => ({ word: 'oldword' + n + '_' + i, ko: '지난 뜻 ' + n + '-' + i, pos: 'noun' }));
const NOKO = Array.from({ length: 4 }, (_, i) => ({ word: 'plainword' + i, ko: '예문만 ' + i, pos: 'noun', example: 'A plainword' + i + ' is here.' }));
const units = { 'Unit 3': U3, 'Unit 9': NOKO };
for (let n = 1; n <= 8; n++) units['Old ' + n] = UP(n);
const pastDates = ['2026-12-24', '2026-12-22', '2026-12-18', '2026-12-17', '2026-12-15', '2026-12-11', '2026-12-10', '2026-12-08'];
const D = {
  students: [{ id: 'ds-s1', name: '지어낸하늘', grade: '초3', pin: '0001', fee: 0 }, { id: 'ds-s2', name: '지어낸바다', grade: '초3', pin: '0002', fee: 0 }],
  classes: [{ id: 'ds-c1', name: '보기반 학습지', active: true, days: ['화', '목', '금'], studentIds: ['ds-s1', 'ds-s2'], crossSkip: false, commonMaterials: {} }],
  global_textbooks: [{ id: 'ds-tb1', type: 'textbook', title: '지어낸 낱말책', category: '어휘', unitOrder: Object.keys(units), units }],
  assignments: [],
  lessons: [
    { id: 'ds-l1', sid: 'ds-s1', classId: 'ds-c1', date: '2026-12-29', att: 'normal', materials: { vocab: { book: '지어낸 낱말책', bookId: 'ds-tb1', unit: 'Unit 3' } } },
    { id: 'ds-l2', sid: 'ds-s2', classId: 'ds-c1', date: '2026-12-29', att: 'normal', materials: { vocab: { book: '지어낸 낱말책', bookId: 'ds-tb1', unit: 'Unit 3' } } },
    { id: 'ds-l3', sid: 'ds-s1', classId: 'ds-c1', date: '2026-12-30', att: 'normal', materials: { vocab: { book: '지어낸 낱말책', bookId: 'ds-tb1', unit: 'Unit 9' } } },
    { id: 'ds-g1', sid: 'ds-s1', classId: 'ds-c1', date: '2026-12-23', att: 'normal', materials: { grammar: { book: '지어낸 문법책', unit: 'Unit 1' } } },   // 낱말이 없는 수업 — 세지 않는다
  ].concat(pastDates.map((d, i) => ({ id: 'ds-p' + i, sid: 'ds-s1', classId: 'ds-c1', date: d, att: 'normal', materials: { vocab: { book: '지어낸 낱말책', bookId: 'ds-tb1', unit: 'Old ' + (i + 1) } } })))
    .concat([{ id: 'ds-q0', sid: 'ds-s2', classId: 'ds-c1', date: '2026-12-24', att: 'normal', materials: { vocab: { book: '지어낸 낱말책', bookId: 'ds-tb1', unit: 'Old 8' } } }]),
  tests: [{ id: 'ds-t1', sid: 'ds-s1', date: '2026-12-29', vocabCorrect: 8, vocabTotal: 10, wrongWords: [W(7), 'oldword3_2'] }, { id: 'ds-t2', sid: 'ds-s2', date: '2026-12-29', vocabCorrect: 9, vocabTotal: 10, wrongWords: [W(12)] }],
  settings: [], readings: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], textbooks: [], messages: [], counsels: [],
};
const writes = { by: {}, n: 0 };
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    try { const b = JSON.parse(req.postData() || 'null'); if (b) { writes.n++; writes.by[t] = (writes.by[t] || 0) + 1;
      (Array.isArray(b) ? b : [b]).forEach(row => { const c = row && (row.data || row); if (!c || !c.id || !D[t]) return; const i = D[t].findIndex(x => x.id === c.id); if (i >= 0) D[t][i] = JSON.parse(JSON.stringify(c)); else D[t].push(JSON.parse(JSON.stringify(c))); }); } } catch (e) { }
    return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  }
  if (t === 'settings') return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = D[tb] || [];
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  const idq = u.searchParams.get('id'); if (idq && /^eq\./.test(idq)) rows = rows.filter(x => x.id === idq.slice(3));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}
const resetW = () => { writes.n = 0; writes.by = {}; };

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const open = async vp => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', '2026-12'); localStorage.setItem('pp_wb_hw', '0'); } catch (e) { } });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(TODAY + 'T15:00:00+09:00'));
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    page.on('dialog', d => d.dismiss().catch(() => { }));
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(() => {
      window.__w = [];
      window.open = () => { const w = { html: '', prints: 0, document: { open() { }, write(h) { w.html += h; }, close() { } }, focus() { }, print() { w.prints++; }, close() { } }; window.__w.push(w); return w; };
      window.__last = () => (window.__w[window.__w.length - 1] || {}).html || '';
    });
    return { ctx, page };
  };
  const pagesOf = async (ctx, html) => {
    const pp = await ctx.newPage();
    await pp.route(u => !/^(about|data):/.test(String(u)), r => r.abort());
    await pp.setContent(html, { waitUntil: 'load' }).catch(() => { });
    await pp.emulateMedia({ media: 'print' });
    const pdf = await pp.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true });
    await pp.close();
    return (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  };
  const { ctx, page } = await open();
  ok('오늘이 2026-12-30 으로 고정', (await page.evaluate(() => ppToday())) === TODAY);

  console.log('\n[1] 단어장 창 — 종이 고르기 · 낱말 고르기');
  let r = await page.evaluate(async () => {
    wbOpen('ds-c1', '2026-12-29', 'ds-s1'); await new Promise(r => setTimeout(r, 200));
    const st = { kinds: [...document.querySelectorAll('#m-wb .wb-kind-b')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')), pick0: !!document.querySelector('#m-wb .ds-pick') };
    wbKindSet('sheet'); await new Promise(r => setTimeout(r, 100));
    const rows = [...document.querySelectorAll('#m-wb .ds-pk-row')];
    st.n = rows.length;
    st.on = rows.map(r => r.querySelector('.ds-pk-w').firstChild.textContent + ':' + (r.querySelector('.ds-pk-b.on') || {}).textContent);
    st.head = (document.querySelector('#m-wb .ds-pick-h') || {}).textContent || '';
    st.note = [...document.querySelectorAll('#m-wb .ds-pick-n')].map(x => x.textContent).join(' | ');
    st.miss = (document.querySelector('#m-wb .wb-miss') || {}).textContent || '';
    return st;
  });
  ok("종이 고르기 [단어장] [학습지] — 기본은 단어장 · 단어장일 때 낱말 고르기 없음", r.kinds.join(',') === '단어장*,학습지' && !r.pick0, JSON.stringify(r.kinds));
  const wrongFirst = r.on.find(x => x.startsWith(W(7) + ':')) === W(7) + ':쓰기';
  const cnt = k => r.on.filter(x => x.endsWith(':' + k)).length;
  ok("[학습지] — 낱말 20개 · 쓰기 10 · 눈으로 6 · 빼기 4 · 최근 틀린 낱말(7번)이 쓰기 · '남은 낱말 4개는 이번 종이에 넣지 않았어요'", r.n === 20 && cnt('쓰기') === 10 && cnt('눈으로') === 6 && cnt('빼기') === 4 && wrongFirst && /남은 낱말 4개는 이번 종이에 넣지 않았어요/.test(r.note), JSON.stringify({ head: r.head, note: r.note }));
  ok("학습지일 때만 '예문 뜻 없음 N개'", /예문 뜻 없음 9개/.test(r.miss), r.miss);
  r = await page.evaluate(async () => {
    const w20 = 'madetword';
    const rowOf = () => [...document.querySelectorAll('#m-wb .ds-pk-row')].find(x => x.querySelector('.ds-pk-w').firstChild.textContent === w20);
    window.__toasts = []; const _t = window.toast; window.toast = m => window.__toasts.push(m);
    const before = (rowOf().querySelector('.ds-pk-b.on') || {}).textContent;
    [...rowOf().querySelectorAll('.ds-pk-b')].find(b => b.textContent === '눈으로').click(); await new Promise(r => setTimeout(r, 100));
    [...rowOf().querySelectorAll('.ds-pk-b')].find(b => b.textContent === '쓰기').click(); await new Promise(r => setTimeout(r, 100));
    window.toast = _t;
    return { before, after: (rowOf().querySelector('.ds-pk-b.on') || {}).textContent, toasts: window.__toasts };
  });
  ok('낱말마다 쓰기 · 눈으로 · 빼기 — 눈으로가 6개로 찼으면 더 넣지 않는다 · 쓰기가 10개로 찼으면 더 넣지 않는다(까닭 알림)', r.before === '빼기' && r.after === '빼기' && r.toasts.some(t => /눈으로는 6개까지/.test(t)) && r.toasts.some(t => /쓰기는 10개까지/.test(t)), JSON.stringify(r));
  await page.evaluate(() => wbPickReset());

  console.log('\n[2] 학습지 종이 — 앞면 · 뒷면 · 답지');
  resetW();
  r = await page.evaluate(async () => { __w = []; await wbPrint(false); await new Promise(r => setTimeout(r, 200)); const h = __last(); __w = []; await wbPrint(false); await new Promise(r => setTimeout(r, 200)); return { h, h2: __last() }; });
  const H = r.h;
  fs.writeFileSync(path.join(OUT, 'sheet_one.html'), H);
  ok('같은 날 다시 뽑으면 같은 종이 (고정 난수) · 인쇄만으로 쓰기 0건(숙제로 남기기 끔)', H.length > 3000 && H === r.h2 && !writes.n, JSON.stringify(writes.by));
  const P1 = await page.evaluate(h => {
    const d = new DOMParser().parseFromString(h, 'text/html');
    const secs = [...d.querySelectorAll('section.sheet')].map(s => s.className.replace('sheet', '').trim());
    const steps = [...d.querySelectorAll('.ds-n')].map(x => x.textContent);
    const back = d.querySelector('section.ds-back');
    const fill = [...back.querySelectorAll('.ds-fill li')].map(li => ({ en: li.querySelector('.en').textContent, ko: li.querySelector('.ko').textContent }));
    return { secs, steps, write: [...d.querySelectorAll('.ds-front .ds-w tbody tr .w > b')].map(b => b.textContent), skim: d.querySelectorAll('.ds-front .ds-skim > div').length,
      gray: d.querySelectorAll('.ds-front .ds-w td.t .gray').length, boxes: d.querySelectorAll('.ds-front .ds-w td.c .bx').length, fold: /\.ds-w \.k\{border-left:1\.2px dashed/.test(h),
      s3: back.querySelectorAll('ol.ds-q')[0] ? back.querySelectorAll('ol.ds-q')[0].children.length : 0, fill, past: (back.querySelectorAll('ol.ds-q')[2] || { children: [] }).children.length,
      lines: back.querySelectorAll('.ds-lines i').length, retry: back.querySelectorAll('.ds-retry-r i').length, score: (back.querySelector('.ds-score b') || {}).textContent || '',
      ans: [...d.querySelectorAll('section.ds-ans ol.ds-q')].map(o => [...o.children].map(li => li.textContent)), exBold: /<b>play<\/b>|<b>played<\/b>/.test(h), ce: /contenteditable|data-pw|pp-tb-fix/.test(h),
      head: (d.querySelector('.ds-front .top') || {}).textContent || '', title: (d.querySelector('.ds-front .who h1') || {}).textContent || '' };
  }, H);
  ok('한 학생 → 앞면 · 뒷면 · 답지 세 쪽 (차례대로)', JSON.stringify(P1.secs) === '["ds-front","ds-brk ds-back","ds-brk ds-ans"]', JSON.stringify(P1.secs));
  ok("머리 '직결영어 … 단어 학습지' · 큰 제목 '하늘이의 단어 학습지' · '12월 29일 화요일 수업에서 배운 낱말'", /^직결영어.*단어 학습지$/.test(P1.head) && /12월 29일 화요일 수업에서 배운 낱말/.test(P1.title) && /하늘이의 단어 학습지$/.test(P1.title), P1.head + ' / ' + P1.title);
  ok('앞면 STEP 1 · 2 — 쓰기 낱말 10줄(최근 틀린 7번 포함) · 회색 따라 쓰기 · 외움 네모 셋 · 뜻 칸 왼쪽 접는 점선 · 예문 속 낱말 굵게 · 눈으로 익히기 6개', P1.write.length === 10 && P1.write.includes(W(7)) && P1.gray === 10 && P1.boxes === 30 && P1.fold && P1.exBold && P1.skim === 6 && P1.steps[0] === 'STEP 1' && P1.steps[1] === 'STEP 2', JSON.stringify({ w: P1.write, s: P1.skim }));
  const fillPlay = P1.fill.find(f => /They p_____ soccer and p_____ tag\./.test(f.en)), fillPup = P1.fill.find(f => /Two ______ ran home\./.test(f.en));
  ok("STEP 4 — 빈칸 문장 아래 우리말 뜻 · played(둘이면 첫 글자) · puppies 도 잡는다 · 뜻 없는 문장(홀수 번호)은 빠진다", fillPlay && /술래잡기/.test(fillPlay.ko) && fillPup && /강아지/.test(fillPup.ko) && P1.fill.every(f => f.ko.trim()) && !P1.fill.some(f => /madeword(3|5|9|11|13|15|17|19)\b/.test(f.en)), JSON.stringify(P1.fill.slice(0, 3)));
  ok('뒷면 STEP 3(10문항) · STEP 4 · STEP 5 지난 낱말 6개 · STEP 6 두 줄 · 틀린 낱말 세 번 쓰기 · 점수 칸', P1.s3 === 10 && P1.fill.length >= 3 && P1.past === 6 && P1.lines === 2 && P1.retry === 12 && new RegExp('/ ' + (10 + P1.fill.length + 6) + '$').test(P1.score.trim()) && JSON.stringify(P1.steps.slice(0, 6)) === '["STEP 1","STEP 2","STEP 3","STEP 4","STEP 5","STEP 6"]', JSON.stringify({ steps: P1.steps, score: P1.score }));
  ok('답지 — STEP 3 · 4 · 5 의 답 (STEP 3 답은 쓰기 낱말 · STEP 4 는 played, played 처럼 · STEP 5 는 지난 낱말)', P1.ans.length === 3 && P1.ans[0].length === 10 && P1.ans[1].some(t => t === 'played, played') && P1.ans[2].every(t => /^oldword/.test(t)), JSON.stringify(P1.ans.map(a => a.slice(0, 3))));
  const pastWords = P1.ans[2];
  ok("STEP 5 — 최근 틀린 지난 낱말(oldword3_2)을 먼저 · 낱말이 없는 수업(문법만 한 날)은 세지 않는다(직전 · 세 번째 · 일곱 번째 = Old 1 · Old 3 · Old 7)", pastWords.includes('oldword3_2') && pastWords.every(w => /^oldword[137]_/.test(w)), JSON.stringify(pastWords));
  ok('인쇄 문서에 고치기 칸 · 단추 없음', !P1.ce, '');
  const pg1 = await pagesOf(ctx, H);
  ok('쓰기 10 · 눈으로 6 → 앞면 · 뒷면 · 답지가 각각 A4 한 쪽 (모두 3쪽)', pg1 === 3, pg1 + '쪽');
  {
    const pp = await ctx.newPage(); await pp.route(u => !/^(about|data):/.test(String(u)), rr => rr.abort()); await pp.setViewportSize({ width: 900, height: 1300 });
    await pp.setContent(H, { waitUntil: 'load' }).catch(() => { });
    const secs = await pp.$$('section.sheet');
    for (let i = 0; i < secs.length; i++) await secs[i].screenshot({ path: path.join(OUT, ['front', 'back', 'answers'][i] + '.png') });
    await pp.close();
  }

  console.log('\n[3] 여러 부 · 적은 낱말 · STEP 4 가 빠질 때');
  r = await page.evaluate(async () => {
    closeM('m-wb'); wbOpen('ds-c1', '2026-12-29', ''); await new Promise(r => setTimeout(r, 200)); wbKindSet('sheet');
    __w = []; await wbPrint(false); await new Promise(r => setTimeout(r, 200)); return __last();
  });
  const PM = await page.evaluate(h => {
    const d = new DOMParser().parseFromString(h, 'text/html');
    const fr = [...d.querySelectorAll('section.ds-front')].map(s => ({ sid: s.dataset.sid, w: [...s.querySelectorAll('.ds-w .w b')].map(b => b.textContent) }));
    const ans = [...d.querySelectorAll('section.ds-ans')].map(s => ({ sid: s.dataset.sid, last: [...s.querySelectorAll('ol.ds-q')].slice(-1)[0] ? [...[...s.querySelectorAll('ol.ds-q')].slice(-1)[0].children].map(li => li.textContent) : [] }));
    return { order: [...d.querySelectorAll('section.sheet')].map(s => s.className.replace(/sheet|ds-brk/g, '').trim() + ':' + s.dataset.sid), fr, ans };
  }, r);
  ok('전원 두 부 — 학생마다 앞면 · 뒷면, 답지는 맨 뒤에 모아서(양면 인쇄에서 학생 종이와 따로)', JSON.stringify(PM.order) === '["ds-front:ds-s1","ds-back:ds-s1","ds-front:ds-s2","ds-back:ds-s2","ds-ans:ds-s1","ds-ans:ds-s2"]', JSON.stringify(PM.order));
  ok('학생마다 틀린 낱말이 따로 — 하늘(7번) · 바다(12번)가 각자의 쓰기에 · 지난 낱말도 따로(바다는 Old 8 에서 2개)', PM.fr[0].w.includes(W(7)) && PM.fr[1].w.includes(W(12)) && JSON.stringify(PM.ans[1].last.filter(w => /^oldword/.test(w)).map(w => w.split('_')[0])) === '["oldword8","oldword8"]', JSON.stringify({ a: PM.ans.map(x => x.last.slice(0, 2)) }));
  r = await page.evaluate(async () => {
    closeM('m-wb'); wbOpen('ds-c1', '2026-12-29', 'ds-s1'); await new Promise(r => setTimeout(r, 200)); wbKindSet('sheet');
    const keys = _dsWordsOf(_wbPicked()).map(w => w.key);
    keys.forEach((k, i) => { _wb.manual[k] = i < 3 ? 'w' : 'x'; }); wbPaint();
    __w = []; await wbPrint(false); await new Promise(r => setTimeout(r, 200)); return __last();
  });
  const few = r;
  const pgFew = await pagesOf(ctx, few);
  const fewH = await (async () => { const pp = await ctx.newPage(); await pp.route(u => !/^(about|data):/.test(String(u)), rr => rr.abort()); await pp.setContent(few, { waitUntil: 'load' }).catch(() => { }); await pp.emulateMedia({ media: 'print' });
    const o = await pp.evaluate(() => { const t = document.querySelector('.ds-front .ds-w'); const s = document.querySelector('section.ds-front'); return { t: t.getBoundingClientRect().height, roomy: t.classList.contains('ds-roomy'), cols: t.querySelectorAll('thead th').length }; });
    await pp.screenshot({ path: path.join(OUT, 'few_front.png'), clip: { x: 0, y: 0, width: 800, height: 1120 } }); await pp.close(); return o; })();
  ok('쓰기 3개 — 칸이 높아지고 [한 번 더] 칸이 하나 더 (빈 종이처럼 보이지 않게) · 세 쪽', fewH.roomy && fewH.cols === 7 && fewH.t > 250 && pgFew === 3, JSON.stringify({ ...fewH, pg: pgFew }));
  r = await page.evaluate(async () => {
    closeM('m-wb'); wbOpen('ds-c1', '2026-12-30', 'ds-s1'); await new Promise(r => setTimeout(r, 200)); wbKindSet('sheet');
    __w = []; await wbPrint(false); await new Promise(r => setTimeout(r, 200)); return __last();
  });
  const PN = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); return { steps: [...d.querySelectorAll('section.ds-front .ds-n, section.ds-back .ds-n')].map(x => x.textContent + ' ' + (x.parentElement.textContent.replace(x.textContent, '').trim().slice(0, 6))), fill: d.querySelectorAll('.ds-fill li').length }; }, r);
  ok("예문 뜻이 없는 낱말만 → STEP 4(문장 채우기)가 빠지고 번호가 당겨진다 (지난 낱말이 STEP 4, 내 문장이 STEP 5)", PN.fill === 0 && PN.steps.length === 5 && /^STEP 4 지난 낱말/.test(PN.steps[3]) && /^STEP 5 내 문장/.test(PN.steps[4]) && !PN.steps.some(s => /문장 채우기/.test(s)), JSON.stringify(PN.steps));

  console.log('\n[4] 단어장 종이는 그대로 · 숙제 한 줄');
  r = await page.evaluate(async () => {
    closeM('m-wb'); wbOpen('ds-c1', '2026-12-29', 'ds-s1'); await new Promise(r => setTimeout(r, 200));
    __w = []; await wbPrint(false); await new Promise(r => setTimeout(r, 200)); const book = __last();
    const c = DB.classes().find(x => x.id === 'ds-c1');
    const g = _wbGroupsFor(c, 'ds-s1', '2026-12-29').groups;
    const direct = _wbPrintHtml([{ sid: 'ds-s1', name: '지어낸하늘', date: '2026-12-29', due: _wbNextDay(c, '2026-12-29'), groups: g, txt: _wbTxtLoad('ds-s1', '2026-12-29') }]);
    return { same: book === direct, ds: /ds-front|STEP 1|단어 학습지/.test(book), wb: /<table class="wb">/.test(book) };
  });
  ok('[단어장] 으로 뽑으면 지금의 단어장 문서 그대로 (_wbPrintHtml 와 한 글자도 같다 · 학습지 꼴 없음)', r.same && !r.ds && r.wb, JSON.stringify(r));
  resetW();
  r = await page.evaluate(async () => {
    wbKindSet('sheet'); const cb = document.getElementById('wb-hw'); if (cb) cb.checked = true;
    __w = []; await wbPrint(false); await new Promise(r => setTimeout(r, 400));
    __w = []; await wbPrint(false); await new Promise(r => setTimeout(r, 400));
    const rows = _cache.assignments.filter(a => !a._deleted && a.sid === 'ds-s1' && a.wb && a.wb.lessonDate === '2026-12-29');
    const a = rows[0] || {};
    closeM('m-wb'); wbOpen('ds-c1', '2026-12-29', 'ds-s1'); await new Promise(r => setTimeout(r, 200));
    return { n: rows.length, kind: a.wb && a.wb.kind, write: a.wb && (a.wb.write || []).length, skim: a.wb && (a.wb.skim || []).length, title: a.bookTitle, items: a.wb && a.wb.items, reKind: _wb.kind,
      reOn: [...document.querySelectorAll('#m-wb .ds-pk-row')].filter(x => (x.querySelector('.ds-pk-b.on') || {}).textContent === '쓰기').length };
  });
  ok("숙제로 남기기 — 두 번 뽑아도 그 날 숙제 한 줄 · wb.kind 'sheet' · write 10 · skim 6 · 이름은 '단어장 외우기' 그대로", r.n === 1 && r.kind === 'sheet' && r.write === 10 && r.skim === 6 && r.title === '단어장 외우기' && Array.isArray(r.items) && writes.by.assignments === 2, JSON.stringify({ ...r, w: writes.by }));
  ok('다시 열면 학습지로 열리고 그때 고른 낱말(쓰기 10)이 되살아난다', r.reKind === 'sheet' && r.reOn === 10, JSON.stringify(r));
  r = await page.evaluate(async () => {
    wbKindSet('book'); const cb = document.getElementById('wb-hw'); if (cb) cb.checked = true;
    __w = []; await wbPrint(false); await new Promise(r => setTimeout(r, 400));
    const a = _cache.assignments.find(x => !x._deleted && x.sid === 'ds-s1' && x.wb && x.wb.lessonDate === '2026-12-29');
    return { kind: a.wb.kind, write: a.wb.write };
  });
  ok('단어장으로 다시 뽑으면 같은 줄이 단어장으로 (kind · write 없음 — 옛 줄과 같은 꼴)', r.kind === undefined && r.write === undefined, JSON.stringify(r));

  console.log('\n[5] 예문 뜻 — 미리 보기에서 적기 · 교재에도 고치기 · 교재 탭 · CSV');
  resetW();
  r = await page.evaluate(async () => {
    const cb = document.getElementById('wb-hw'); if (cb) cb.checked = false;
    wbKindSet('sheet'); const keys = _dsWordsOf(_wbPicked()).map(w => w.key); keys.forEach((k, i) => { _wb.manual[k] = i < 10 ? 'w' : (i < 16 ? 's' : 'x'); }); wbPaint();
    await wbPrint(true); for (let i = 0; i < 30; i++) { const d = document.getElementById('ppv-f').contentDocument; if (d && d.documentElement.getAttribute('data-ppv') === '1') break; await new Promise(r => setTimeout(r, 100)); }
    const d = document.getElementById('ppv-f').contentDocument;
    const need = [...d.querySelectorAll('.ds-need-r')];
    const st = { view: getComputedStyle(document.getElementById('m-ppv')).display !== 'none', need: need.length, fill0: d.querySelectorAll('.ds-fill li').length };
    const el = need[0].querySelector('[data-pw]');
    el.focus(); el.innerText = '지어낸 예문 뜻을 적었다.'; el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    // 미리 보기는 다시 그려진다(iframe 을 새로 쓴다) — 새 문서에 고친 글이 보일 때까지 기다린다
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); const dd = document.getElementById('ppv-f').contentDocument; if (dd && dd.documentElement.getAttribute('data-ppv') === '1' && dd.querySelector('.ds-fill .pp-tb-fix')) break; }
    const d2 = document.getElementById('ppv-f').contentDocument;
    st.fill1 = d2.querySelectorAll('.ds-fill li').length; st.shown = /지어낸 예문 뜻을 적었다/.test(d2.querySelector('.ds-fill').textContent); st.fix = !!d2.querySelector('.ds-fill .pp-tb-fix');
    st.tb = JSON.stringify(_cache.globalTextbooks[0].units['Unit 3'].map(w => w.example_ko || '').filter(x => /적었다/.test(x)));
    if (!d2.querySelector('.ds-fill .pp-tb-fix')) { st.dbg = { key: el.dataset.pw, txt: JSON.stringify(Object.keys(localStorage).filter(k => /pdraft/.test(k)).map(k => localStorage.getItem(k))).slice(0, 300), fill: (d2.querySelector('.ds-fill') || {}).innerHTML ? d2.querySelector('.ds-fill').innerHTML.slice(0, 300) : 'none' }; return st; }
    d2.querySelector('.ds-fill .pp-tb-fix').click(); await new Promise(r => setTimeout(r, 500));
    st.tbOpen = document.getElementById('m-tbook-detail').classList.contains('open') && document.getElementById('tu-tb-id').value === 'ds-tb1' && _tuCurUnit === 'Unit 3';
    return st;
  });
  ok('미리 보기(앱 안 창) — 예문 뜻이 없어 빠진 문장이 적을 칸으로 보이고, 적으면 STEP 4 에 들어간다 · 교재는 그대로 · 서버 쓰기 0건', r.view && r.need >= 1 && r.fill1 === r.fill0 + 1 && r.shown && r.tb === '[]' && !writes.n, JSON.stringify({ ...r, w: writes.by }));
  ok('[교재에도 고치기] → 그 교재 단원의 낱말을 고치는 지금의 창', r.fix && r.tbOpen, '');
  resetW();
  r = await page.evaluate(async () => {
    tuRenderWords('ds-tb1', 'Unit 3'); await new Promise(r => setTimeout(r, 100));
    await tuEditInline('ds-tb1', 'Unit 3', 2); await new Promise(r => setTimeout(r, 100));
    const inp = document.getElementById('tu-ie-exko'); const st = { has: !!inp, v0: inp && inp.value };
    inp.value = '지어낸 손으로 적은 예문 뜻'; await tuSaveInline('ds-tb1', 'Unit 3', 2); await new Promise(r => setTimeout(r, 300));
    const w = _cache.globalTextbooks[0].units['Unit 3'][2]; st.saved = w.example_ko; st.keep = w.en_def;
    st.cell = /지어낸 손으로 적은 예문 뜻/.test((document.getElementById('tu-word-tbody') || {}).textContent || '');
    closeM('m-tbook-detail'); return st;
  });
  ok("교재 탭 낱말 편집에 '예문 뜻' 칸 — 저장하면 example_ko · 다른 칸은 그대로 · 낱말 표에 작은 글", r.has && r.v0 === '' && r.saved === '지어낸 손으로 적은 예문 뜻' && r.keep === 'made meaning 3' && r.cell && writes.by.global_textbooks === 1, JSON.stringify({ ...r, w: writes.by }));
  resetW();
  r = await page.evaluate(async () => {
    const oc = askConfirm; let msg = ''; askConfirm = (t, m, l, c, fn) => { msg = m; fn(); };
    try {
      openTbookUnits('ds-tb1'); await new Promise(r => setTimeout(r, 200));
      const csv = 'unit,word,ko,pos,example_ko\nUnit 3,newmadeword,새 뜻,noun,새 낱말의 예문 뜻\nUnit 3,madeeword,지어낸 뜻 5,noun,채운 예문 뜻 5\nUnit 3,madedword,지어낸 뜻 4,noun,덮으면 안 되는 글\n';
      const f = new File([csv], 'w.csv', { type: 'text/csv' });
      await tuImportCsvRaw({ target: { files: [f], value: '' } }); await new Promise(r => setTimeout(r, 800));
    } finally { askConfirm = oc; }
    const ws = _cache.globalTextbooks[0].units['Unit 3']; const g = w => ws.find(x => x.word === w) || {};
    closeM('m-tbook-detail');
    return { msg, nw: g('newmadeword').example_ko, m5: g('madeeword').example_ko, m4: g('madedword').example_ko };
  });
  ok("CSV 그대로 — example_ko 열: 새 낱말에 넣고 · 이미 있는 낱말은 예문 뜻이 빈 것만 채운다(5번) · 있는 글은 덮지 않는다(4번)", r.nw === '새 낱말의 예문 뜻' && r.m5 === '채운 예문 뜻 5' && /^이것은 지어낸 문장 4입니다\.$/.test(r.m4) && /예문 뜻 1개 채움/.test(r.msg) && writes.by.global_textbooks === 1, JSON.stringify({ ...r, w: writes.by }));
  ok('PP_PAPER_TEXT 에 ds.* 글 자리 (기본 글 — 단어 학습지 · STEP 1~6)', await page.evaluate(() => PP_PAPER_TEXT['ds.doc'].d === '단어 학습지' && PP_PAPER_TEXT['ds.title'].d === '{이름}의 단어 학습지' && /^읽고 쓰기\./.test(PP_PAPER_TEXT['ds.s1'].d) && /^내 문장\./.test(PP_PAPER_TEXT['ds.s6'].d)), '');

  console.log('\n[6] 화면 — 320 · 390 · 1440px');
  for (const w of [320, 390, 1440]) {
    const { ctx: c2, page: p2 } = await open({ width: w, height: 800 });
    const s = await p2.evaluate(async () => {
      wbOpen('ds-c1', '2026-12-29', 'ds-s1'); await new Promise(r => setTimeout(r, 200)); wbKindSet('sheet'); await new Promise(r => setTimeout(r, 100));
      const m = document.querySelector('#m-wb .mdl'); const small = [...document.querySelectorAll('#m-wb button')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 32).map(b => b.textContent.trim().slice(0, 8));
      return { over: document.documentElement.scrollWidth > window.innerWidth + 1, mOver: m.scrollWidth > m.clientWidth + 1, rows: document.querySelectorAll('#m-wb .ds-pk-row').length, small };
    });
    await p2.screenshot({ path: path.join(OUT, 'window_' + w + '.png') });
    ok(w + 'px — 단어장 창(학습지) 가로 넘침 0 · 낱말 목록이 보인다 · 32px 미만 단추 0', !s.over && !s.mOver && s.rows >= 20 && !s.small.length, JSON.stringify(s));
    await c2.close();
  }

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
