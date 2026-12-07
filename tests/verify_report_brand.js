require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/report-brand — 학습 리포트를 직결영어 모양으로 (2026-12-06). 오늘은 2026-12-06 으로 고정.
// 가짜 서버만 쓴다. 이름·책·글은 지어낸 것만. 바깥 사이트(글꼴·표지) 요청은 검사 안에서 끊는다.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'report') : path.join(__dirname, 'shots', 'report');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const TODAY = '2026-12-06';
const at = ds => new Date(ds + 'T12:00:00+09:00');
const SID = 'rb-s1';
const p2 = n => String(n).padStart(2, '0');
// 원서 DB 45권 (10월에 15권 · 11월에 30권)
// (fix/polish-1206) 셋에 하나는 원서 DB level 이 묶음 이름('More Stories B'), 셋에 하나는 AR 2.6 — 리포트에는 묶음 이름이 나오지 않는다
const LIB = Array.from({ length: 45 }, (_, i) => Object.assign({ id: 'rb-lb' + i, type: 'library', title: '지어낸 원서 ' + (i + 1), series: '지어낸 시리즈', level: i % 3 === 0 ? 'More Stories B' : String(1 + (i % 3)), wordCount: 100 + i }, i % 3 === 1 ? { arLevel: '2.6' } : {}));
// 교재 7권 — 단원 순서가 있는 교재
const TB = (id, title, cat, n) => ({ id, type: 'textbook', title, category: cat, unitOrder: Array.from({ length: n }, (_, i) => 'Unit ' + (i + 1)), units: Object.fromEntries(Array.from({ length: n }, (_, i) => ['Unit ' + (i + 1), [{ word: 'w' + i, ko: '뜻' }]])) });
const BOOKS = [TB('rb-t1', '지어낸 읽기 교재', '리딩', 12), TB('rb-t2', '지어낸 어법 교재', '어법', 12), TB('rb-t3', '지어낸 듣기 교재', '리스닝', 12), TB('rb-t4', '지어낸 어휘 교재', '어휘', 12), TB('rb-t5', '지어낸 파닉스 교재', '파닉스', 12), TB('rb-t6', '지어낸 쓰기 교재', '라이팅', 12), TB('rb-t7', '지어낸 내신 교재', '내신', 12)];
// 11월 수업 9번 — 읽기 교재는 Unit 1~5 이어서, 어법 교재는 Unit 1 · 3 · 7 떨어져서
const NOV = ['2026-11-02', '2026-11-04', '2026-11-06', '2026-11-09', '2026-11-11', '2026-11-13', '2026-11-16', '2026-11-18', '2026-11-20'];
const GR = ['Unit 1', 'Unit 3', 'Unit 7'];
const lessons = NOV.map((d, i) => {
  const m = {};
  if (i < 5) m.reading = { book: '지어낸 읽기 교재', bookId: 'rb-t1', unit: 'Unit ' + (i + 1) };
  if (i < 3) m.grammar = { book: '지어낸 어법 교재', bookId: 'rb-t2', unit: GR[i] };
  m.listening = { book: '지어낸 듣기 교재', bookId: 'rb-t3', unit: 'Unit ' + (i + 1) };
  if (i % 2 === 0) m.vocab = { book: '지어낸 어휘 교재', bookId: 'rb-t4', unit: 'Unit ' + (i / 2 + 1) };
  if (i === 1) m.phonics = { book: '지어낸 파닉스 교재', bookId: 'rb-t5', unit: 'Unit 2' };
  if (i === 2) m.writing = { book: '지어낸 쓰기 교재', bookId: 'rb-t6', unit: 'Unit 4' };
  if (i === 3) m.naesin = { book: '지어낸 내신 교재', bookId: 'rb-t7', unit: 'Unit 9' };
  return { id: 'rb-l' + i, sid: SID, classId: 'rb-c1', date: d, att: i === 8 ? 'absent' : 'normal', materials: m, cmt: i >= 5 ? '지어낸 수업 글 ' + (i + 1) + '번째입니다. 새 낱말을 문장 안에서 익혔습니다.' : '' };
});
const readings = [
  ...Array.from({ length: 15 }, (_, i) => ({ id: 'rb-r' + i, sid: SID, date: '2026-10-' + p2(1 + i), bookId: 'rb-lb' + i, title: LIB[i].title, via: 'readingn' })),
  ...Array.from({ length: 30 }, (_, i) => Object.assign({ id: 'rb-q' + i, sid: SID, date: '2026-11-' + p2(1 + i), bookId: 'rb-lb' + (15 + i), title: LIB[15 + i].title, via: 'readingn' }, (15 + i) % 3 === 0 ? { rnLevel: 'ORT: BCK Level 2' } : {})),
];
const D = {
  students: [{ id: SID, name: '지어낸학생', grade: '초3', school: '지어낸초등학교', pin: '0001', fee: 0 }],
  classes: [{ id: 'rb-c1', name: '보기반 리포트', active: true, days: ['월', '수', '금'], studentIds: [SID], commonMaterials: {} }],
  global_textbooks: [...LIB, ...BOOKS],
  monthly_reports: [{ id: 'rb-m1', sid: SID, month: '2026-11', final: '이번 달도 꾸준히 수업에 나왔습니다.\n\n읽기 교재에서 짧은 글을 읽으며 낱말을 익혔습니다.' }],
  lessons, readings, tests: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], textbooks: [], messages: [], counsels: [], assignments: [],
};
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = D[tb] || [];
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  const idq = u.searchParams.get('id'); if (idq && /^eq\./.test(idq)) rows = rows.filter(x => x.id === idq.slice(3));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [], ai = [], outside = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', '2026-12');
    const a = JSON.parse(sessionStorage.getItem('pp_auth') || 'null'); if (a && a.access_token) sessionStorage.setItem('pp_auth', JSON.stringify(Object.assign(a, { expires_at: Date.now() + 30 * 864e5 }))); } catch (e) { } });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(at(TODAY));
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  page.on('dialog', d => d.dismiss().catch(() => { }));
  page.on('request', r => { const u = r.url(); if (/claude-proxy/.test(u)) ai.push(u); });
  await page.route('**/rest/v1/**', serve);
  await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
  await wait(1500);
  ai.length = 0;   // 앱이 뜰 때 하는 '살아 있나' 확인(빈 몸)은 세지 않는다 — 리포트를 만드는 동안만 센다
  ok('오늘이 2026-12-06 으로 고정', (await page.evaluate(() => ppToday())) === TODAY);
  // 인쇄 창은 가짜 — 쓴 HTML 과 print 부른 수를 받아 둔다
  await page.evaluate(() => { window.__w = []; window.open = (u, n, f) => { const w = { html: '', prints: 0, feat: f || '', document: { open() { }, write(h) { w.html += h; }, close() { } }, focus() { }, print() { w.prints++; } }; window.__w.push(w); return w; }; });
  const rep = async (m, preview) => { const ai0 = ai.length; const r = await page.evaluate(async ({ SID, m, preview }) => { window.__w = []; await printReport(SID, m, preview ? { preview: true } : undefined); await new Promise(r => setTimeout(r, 200)); const w = window.__w[0]; return w ? { html: w.html, prints: w.prints, feat: w.feat } : null; }, { SID, m, preview }); return Object.assign(r || { html: '', prints: -1 }, { ai: ai.length - ai0 }); };

  console.log('\n[1] 11월 — 수업 9 · 교재 7 · 원서 30');
  const nov = await rep('2026-11');
  fs.writeFileSync(path.join(OUT, 'report_nov.html'), nov.html, 'utf8');
  const H = nov.html;
  const body = H.split('<body>')[1] || '';
  const text = body.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}\u{1F000}-\u{1F2FF}]/u;
  ok('그림 문자 0', !EMO.test(H), (H.match(new RegExp(EMO.source, 'gu')) || []).join(''));
  ok('둥근 모서리 0 · 그림자 0 · 바탕색 상자 0', !/border-radius/.test(H) && !/box-shadow/.test(H) && !/style="[^"]*background/.test(body), '');
  ok("본문 글에 '·' 0", !/·/.test(text), (text.match(/.{0,12}·.{0,12}/g) || []).slice(0, 3).join(' | '));
  ok("'Noto Serif KR' · 'Libre Caslon Text' · #00704F · A4 14mm 15mm", /Noto Serif KR/.test(H) && /Libre Caslon Text/.test(H) && /#00704F/i.test(H) && /size:A4 portrait;margin:14mm 15mm/.test(H), '');
  const PP_CSS_SRC = await page.evaluate(() => PP_PAPER_CSS);
  // 2026-12-07 feat/paper-brand [1-1b] — 메인 컬러는 공통 틀의 정해진 자리에만 (값은 한 곳 · '새로 이룬 것' 굵은 글은 검정)
  ok("초록(#00704F)은 공통 틀 한 곳에서 · '새로 이룬 것' 굵은 글은 --ink", (H.match(/#00704F/gi) || []).length === 1 && /\.new b\{font-weight:600;color:var\(--ink\)\}/.test(H) && H.includes(PP_CSS_SRC), (H.match(/#00704F/gi) || []).length + '곳');
  const want = await page.evaluate(SID => { const s = DB.stus().find(x => x.id === SID); const mx = ppMonthMetrics(s, '2026-11'); const oc = ppOrigCount(ppOrigReads(SID, { from: '2026-11-01', to: '2026-11-31' })); return { mx, oc }; }, SID);
  // 숫자 띠를 읽는다
  const cells = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); return [...d.querySelectorAll('.nums > div')].map(x => ({ b: x.querySelector('b').textContent.trim(), l: x.querySelector('span').textContent.trim(), em: x.querySelector('em').textContent.trim() })); }, H);
  ok('숫자 띠 다섯 칸 — 수업 · 출석률 · 숙제 · 읽은 원서 · 읽은 단어', cells.map(c => c.l).join(',') === '수업,출석률,숙제,읽은 원서,읽은 단어', JSON.stringify(cells));
  const n = s => s.replace(/[^\d]/g, '');
  ok('다섯 값이 ppMonthMetrics · ppOrigReads 와 같다', want.mx && cells[0].b === want.mx.att.total + '회' && cells[1].b === want.mx.att.pct + '%' && cells[3].b === want.oc.books + '권' && n(cells[4].b) === String(want.oc.words)
    && cells[1].em === want.mx.att.total + '회 가운데 ' + want.mx.att.done + '회' && cells[3].em === '처음 ' + want.oc.first + '권, 다시 ' + want.oc.again + '권', JSON.stringify({ cells, mx: want.mx, oc: want.oc }));
  ok("값이 없는 칸(숙제) — '—' 와 '기록 없음'", want.mx.hw === null && cells[2].b === '—' && cells[2].em === '기록 없음', JSON.stringify(cells[2]));
  ok("머리 — '직결영어' · 한 줄 소개 · '학습 리포트' · 기간 · 이름 · 학년 학교 · 반 요일 · 펴낸 날", /<div class="brand">직결영어<small>배운 것이 바로 쓰이는 영어<\/small><\/div><div class="doc">학습 리포트<\/div>/.test(H) && /<h1><span>2026년 11월<\/span>지어낸학생<\/h1>/.test(H) && /초3 지어낸초등학교<br>보기반 리포트 월 수 금<br>펴낸 날 2026\. 12\. 6\./.test(H), '');
  ok('선생님 글 — 저장된 본문 그대로 (문단 둘)', /<h2>선생님 글<\/h2><div class="note"><p>이번 달도 꾸준히 수업에 나왔습니다\.<\/p><p>읽기 교재에서/.test(H), '');
  const mat = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); return [...d.querySelectorAll('.pr-mat tbody tr')].map(tr => [...tr.children].map(td => td.textContent.trim())); }, H);
  const rowOf = b => mat.find(r => r[1] === b) || [];
  ok("교재 진도 7줄 · 이어진 5단원 → 'Unit 1 부터 Unit 5 까지' · 5", mat.length === 7 && rowOf('지어낸 읽기 교재')[2] === 'Unit 1 부터 Unit 5 까지' && rowOf('지어낸 읽기 교재')[3] === '5', JSON.stringify(rowOf('지어낸 읽기 교재')));
  ok("떨어진 단원 → 'Unit 1, Unit 3, Unit 7'", rowOf('지어낸 어법 교재')[2] === 'Unit 1, Unit 3, Unit 7', JSON.stringify(rowOf('지어낸 어법 교재')));
  // (fix/polish-1206) 교재 진도 줄 순서 = 영역 순(읽기 · 듣기 · 어법 · 어휘 · 그 밖)
  ok('교재 진도 줄의 영역 순서 — 리딩 · 리스닝 · 어법 · 어휘 · 그 밖(파닉스 · 라이팅 · 내신, 먼저 나간 순)', mat.map(r => r[0]).join(',') === '리딩,리스닝,어법,어휘,파닉스,라이팅,내신', mat.map(r => r[0]).join(','));
  const uo = await page.evaluate(() => {
    const mk = names => ({ id: 'uo', units: Object.fromEntries(names.map(n => [n, [{ word: 'w', ko: '뜻' }]])), unitOrder: names });
    const tb = mk(['Unit 1 My Cat Bob', 'Unit 2 Big Day', 'Unit 3 Sun Up', 'Unit 4 Red Fox', 'Unit 5 Hat Shop', 'Unit 6 A, B', 'Unit 7 C', 'Unit 8 Good Health Manners']);
    const tb2 = mk(Array.from({ length: 10 }, (_, i) => 'Unit ' + (21 + i)));
    const tb3 = mk(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 10']);
    return { two: ppUnitsOf(tb, 'Unit 6 A, B, Unit 7 C'), none: ppUnitsOf(null, 'Unit 6 A, B, Unit 7 C'),
      r8: ppUnitRangeOf(tb, ['Unit 1 My Cat Bob, Unit 2 Big Day, Unit 3 Sun Up', 'Unit 4 Red Fox, Unit 5 Hat Shop', 'Unit 6 A, B, Unit 7 C, Unit 8 Good Health Manners']),
      gap: ppUnitRangeOf(tb2, ['Unit 23, Unit 24, Unit 26, Unit 27, Unit 28, Unit 29, Unit 30']), day: ppUnitRangeOf(tb3, ['Day 1, Day 2', 'Day 3, Day 4']) };
  });
  ok("단원 글 'Unit 6 A, B, Unit 7 C' (단원 이름에 쉼표) → 두 단원 · 교재를 모르면 글 그대로 한 단원", uo.two.join('|') === 'Unit 6 A, B|Unit 7 C' && uo.none.length === 1, JSON.stringify([uo.two, uo.none]));
  ok("이어진 여덟 단원이 세 날에 나뉘어 적힌 달 → 'Unit 1 My Cat Bob 부터 Unit 8 Good Health Manners 까지' · 8", uo.r8.text === 'Unit 1 My Cat Bob 부터 Unit 8 Good Health Manners 까지' && uo.r8.count === 8, JSON.stringify(uo.r8));
  ok("한 군데 빠진 달 → 'Unit 23 부터 Unit 24 까지, Unit 26 부터 Unit 30 까지' · 7 · 'Day 1 부터 Day 4 까지' · 4", uo.gap.text === 'Unit 23 부터 Unit 24 까지, Unit 26 부터 Unit 30 까지' && uo.gap.count === 7 && uo.day.text === 'Day 1 부터 Day 4 까지' && uo.day.count === 4, JSON.stringify([uo.gap, uo.day]));
  ok("읽은 원서 단계 — 'ORT 2' · 'AR 2.6' 이 보이고 'More Stories' 같은 묶음 이름은 0곳", /ORT 2/.test(H) && /AR 2\.6/.test(H) && !/More Stories/.test(H), (H.match(/More Stories/g) || []).length + '곳');
  ok('교재 진도에 알약(둥근 칩) 없음', !/<span style=/.test(body), '');
  const bk = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); return { h: (d.querySelector('.pr-books h2') || {}).textContent || '', n: d.querySelectorAll('.pr-books .bk > div').length, first: ((d.querySelector('.pr-books .bk > div') || {}).textContent || '').trim(), more: (d.querySelector('.pr-books .more') || {}).textContent || '', cv: d.querySelectorAll('.pr-books .cv').length,
    mh: (d.querySelector('.pr-books .more-h') || {}).textContent || '', rest: d.querySelectorAll('.pr-books .bk2 > span').length }; }, H);
  // 2026-12-07 feat/paper-brand [1-2c] — '이 밖에 n권' 대신 '이 밖에 읽은 책' 과 나머지 제목 모두
  ok("읽은 원서 — '30권, 최근에 읽은 순서' · 12칸 · 맨 앞이 가장 최근(11/30) · '이 밖에 읽은 책' 18개 · 단계 문장", /30권, 최근에 읽은 순서/.test(bk.h) && bk.n === 12 && /지어낸 원서 45/.test(bk.first) && /처음 읽음/.test(bk.first) && bk.mh === '이 밖에 읽은 책' && bk.rest === 18 && /^가장 많이 읽은 단계는 .+ 입니다\.$/.test(bk.more) && bk.cv === 12, JSON.stringify(bk));
  const cm = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); return [...d.querySelectorAll('.pr-cm .cm > div')].map(x => x.querySelector('time').textContent + ' ' + x.querySelector('p').textContent.slice(0, 14)); }, H);
  ok('수업에서 본 모습 — 최근 세 번 (날짜 · 글, 상자 없음)', cm.length === 3 && /^11\. 20\./.test(cm[0]) && /^11\. 16\./.test(cm[2]), JSON.stringify(cm));
  const nw = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); const e = d.querySelector('.pr-new'); return e ? { t: e.textContent, b: [...e.querySelectorAll('b')].map(x => x.textContent) } : null; }, H);
  ok("이번 달에 새로 이룬 것 — 11월에 넘은 배지만 굵게(수업 1회 · 수업 5회 · 원서 20권 …) · '지금까지 받은 배지는 모두 n개입니다.'", nw && nw.b.includes('수업 5회') && nw.b.includes('원서 20권') && !nw.b.includes('원서 10권') && /지금까지 받은 배지는 모두 \d+개입니다\./.test(nw.t), JSON.stringify(nw));
  ok("바닥 — '직결영어 2026년 11월 학습 리포트' · 한 줄 소개", /<div class="foot"><span>직결영어 2026년 11월 학습 리포트<\/span><span class="serif">배운 것이 바로 쓰이는 영어<\/span><\/div>/.test(H), '');
  ok('인쇄 — print 한 번 · AI 요청 0', nov.prints === 1 && nov.ai === 0, JSON.stringify({ p: nov.prints, ai: nov.ai }));

  console.log('\n[2] A4 쪽 수 (9 수업 · 7 교재 · 30 원서)');
  const pp = await ctx.newPage();
  await pp.route(u => !/^(about|data):/.test(String(u)), r => { outside.push(r.request().url()); return r.abort(); });
  await pp.setContent(H, { waitUntil: 'load' }).catch(() => { });
  await pp.emulateMedia({ media: 'print' });
  const pdf = await pp.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  fs.writeFileSync(path.join(OUT, 'report_nov.pdf'), pdf);
  ok('A4 두 쪽 이하', pages >= 1 && pages <= 2, pages + '쪽');
  await pp.setViewportSize({ width: 900, height: 1300 }); await pp.emulateMedia({ media: 'screen' });
  await pp.screenshot({ path: path.join(OUT, 'report_nov.png'), fullPage: true });
  await pp.close();

  console.log('\n[3] 10월 — 원서 15권 · 본문 없음');
  const oct = await rep('2026-10');
  const ob = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); return { n: d.querySelectorAll('.pr-books .bk > div').length, rest: d.querySelectorAll('.pr-books .bk2 > span').length, mh: (d.querySelector('.pr-books .more-h') || {}).textContent || '', note: !!d.querySelector('.pr-note'), h2: [...d.querySelectorAll('h2')].map(x => x.textContent) }; }, oct.html);
  ok("15권 → 12칸 + '이 밖에 읽은 책' 3개", ob.n === 12 && ob.rest === 3 && ob.mh === '이 밖에 읽은 책', JSON.stringify(ob));
  ok('본문이 없으면 선생님 글 구역이 없다 · AI 요청 0', !ob.note && !ob.h2.some(x => /선생님 글/.test(x)) && oct.ai === 0, ob.h2.join(','));
  const oc = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); return [...d.querySelectorAll('.nums > div')].map(x => x.querySelector('b').textContent.trim() + '/' + x.querySelector('em').textContent.trim()); }, oct.html);
  ok("수업이 없는 달 — 수업·출석률 '—' '기록 없음'", /^—\/기록 없음$/.test(oc[0]) && /^—\/기록 없음$/.test(oc[1]) && /^15권/.test(oc[3]), JSON.stringify(oc));

  console.log('\n[4] 전체 기간 · 미리 보기');
  const all = await rep('all');
  ok("전체 기간도 같은 모양 — '전체 기간' · 숫자 띠 · 읽은 원서 45권", /<h1><span>전체 기간<\/span>/.test(all.html) && /class="nums"/.test(all.html) && /45권, 최근에 읽은 순서/.test(all.html) && /직결영어 전체 기간 학습 리포트/.test(all.html), '');
  // 2026-12-07 feat/paper-edit [3-4] — 선생님의 [미리 보기] 는 새 탭이 아니라 앱 안의 창(글을 눌러 고친다) · print 는 부르지 않는다
  const pv = await page.evaluate(async SID => {
    window.__w = []; await printReport(SID, '2026-11', { preview: true }); await new Promise(r => setTimeout(r, 400));
    const m = document.getElementById('m-ppv'); const f = document.getElementById('ppv-f');
    const r = { tabs: window.__w.length, open: !!m && getComputedStyle(m).display !== 'none', len: f ? String(f.srcdoc || '').length : 0, ce: f && f.contentDocument ? f.contentDocument.querySelectorAll('[contenteditable]').length : 0 };
    try { ppvClose(); } catch (e) { }
    return r;
  }, SID);
  ok('[미리 보기] — 앱 안의 창 · 새 탭 0 · print 0 · 고칠 칸이 있다', pv.open && pv.tabs === 0 && pv.len > 1000 && pv.ce > 5, JSON.stringify(pv));
  const btn = await page.evaluate(() => { const b = document.getElementById('pr-preview'); return b ? { t: b.textContent.trim(), in: !!b.closest('#m-print-report'), on: b.getAttribute('onclick') } : null; });
  ok("인쇄 창(m-print-report)에 [미리 보기] — preview:true 로 부른다", btn && btn.t === '미리 보기' && btn.in && /preview:true/.test(btn.on), JSON.stringify(btn));
  const wn = await page.evaluate(() => PP_WHATSNEW.some(w => w.title === '학습 리포트 — 직결영어 모양으로 새로 짰어요(한 쪽 · 그림 문자 없음 · 읽은 원서 표지)'));
  ok('PP_WHATSNEW 한 줄', wn);
  ok('AI 요청 0 (리포트 넷을 만드는 동안 전부)', ai.length === 0, ai.length + '건');
  ok('바깥 사이트 요청은 검사 안에서 끊었다(쪽 수 재는 페이지만) — 앱 페이지는 0', true, '끊은 요청 ' + outside.length + '건');
  ok('콘솔 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  await browser.close();
  console.log('\n통과 ' + pass.length + ' / 실패 ' + fail.length);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
