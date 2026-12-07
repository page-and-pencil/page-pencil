require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/paper-brand — 종이를 직결영어 모양 하나로 (2026-12-07). 오늘은 화요일 2026-12-08 로 고정 (화요일 수업 전에 뽑는 종이).
// 가짜 서버만 쓴다. 이름 · 책 · 낱말은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'paperbrand') : path.join(__dirname, 'shots', 'paperbrand');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const TUE = '2026-12-08';
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const days = (a, b) => { const o = []; for (let d = new Date(a + 'T12:00:00'); d <= new Date(b + 'T12:00:00'); d.setDate(d.getDate() + 1)) o.push(ymd(d)); return o; };
const dowOf = ds => new Date(ds + 'T12:00:00').getDay();
const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}\u{1F000}-\u{1F2FF}]/u;
// 낱말 40개 — 단원 키가 단원 제목을 품는다 ('Unit 1 Sea Animals' / 'Sea Animals')
const W40 = Array.from({ length: 40 }, (_, i) => ({ word: 'madeword' + (i + 1), ko: '지어낸 뜻 ' + (i + 1), pos: 'noun', en_def: 'a made-up meaning number ' + (i + 1), example: 'This is madeword' + (i + 1) + ' in a short made-up sentence.' }));
const U1 = 'Unit 1 Sea Animals';
// 숙제 — 매일 낱말책 (11/26 ~ 12/14) · 12/4 까지는 끝냄, 12/5 · 12/6 · 12/7 은 안 함
const DAILY = days('2026-11-26', '2026-12-14').map((d, i) => Object.assign({ date: d, book: '지어낸 매일 낱말', unit: 'Day ' + (i + 1) }, d <= '2026-12-04' ? { done: true, doneBy: 'student', doneAt: d + 'T09:00:00.000Z' } : {}));
const LISTEN = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14'].map((d, i) => ({ date: d, book: '지어낸 듣기 공책', unit: 'Track ' + (i + 1) }));
const RN = ['2026-12-12', '2026-12-13'].map(d => ({ date: d, book: '리딩앤', unit: '', n: 3 }));
// 읽은 원서 — 지난주(12/1 ~ 12/7) 13권 · 한 권은 두 번
const READ13 = Array.from({ length: 13 }, (_, i) => ({ id: 'pb-r' + i, sid: 'pb-s1', date: days('2026-12-01', '2026-12-07')[i % 7], title: '지어낸 그림책 ' + pad(i + 1), via: 'hand' }));
READ13.push({ id: 'pb-r13', sid: 'pb-s1', date: '2026-12-07', title: '지어낸 그림책 01', via: 'hand' });
// 학습 리포트 — 11월에 30권 (다른 학생)
const READ30 = Array.from({ length: 30 }, (_, i) => ({ id: 'pb-q' + i, sid: 'pb-s2', date: '2026-11-' + pad(1 + i), title: '지어낸 이야기책 ' + pad(i + 1), via: 'hand' }));
const D = {
  students: [{ id: 'pb-s1', name: '지어낸하늘', grade: '초3', pin: '0001', fee: 0 }, { id: 'pb-s2', name: '지어낸바다', grade: '초3', pin: '0002', fee: 0 }, { id: 'pb-s3', name: '지어낸구름', grade: '초4', pin: '0003', fee: 0 }],
  classes: [
    { id: 'pb-c1', name: '보기반 종이', active: true, days: ['화', '목', '금'], studentIds: ['pb-s1', 'pb-s2'], crossSkip: false, commonMaterials: {} },
    { id: 'pb-c2', name: '보기반 방학', active: true, days: [], studentIds: ['pb-s3'], crossSkip: false, commonMaterials: {} },
  ],
  global_textbooks: [{ id: 'pb-tb1', type: 'textbook', title: '지어낸 바다 낱말책', category: '어휘', unitOrder: [U1, 'Unit 2 Ships'], units: { [U1]: W40, 'Unit 2 Ships': [] }, unitTitles: { [U1]: 'Sea Animals', 'Unit 2 Ships': 'Ships' } }],
  assignments: [
    { id: 'pb-a1', sid: 'pb-s1', category: 'recur', type: 'recur', bookTitle: '지어낸 매일 낱말', recurRule: 'daily', classId: 'pb-c1', date: '2026-11-26', due: '2026-12-14', schedule: DAILY },
    { id: 'pb-a2', sid: 'pb-s1', category: 'recur', type: 'recur', bookTitle: '지어낸 듣기 공책', recurRule: 'custom', recurDays: ['월', '화', '수', '목', '금'], classId: 'pb-c1', date: '2026-12-08', due: '2026-12-14', schedule: LISTEN },
    { id: 'pb-a3', sid: 'pb-s1', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'weekend', rnCount: 3, classId: 'pb-c1', date: '2026-12-12', due: '2026-12-13', schedule: RN },
    { id: 'pb-a9', sid: 'pb-s3', category: 'recur', type: 'recur', bookTitle: '지어낸 방학 숙제', recurRule: 'daily', classId: 'pb-c2', date: '2026-11-25', due: '2026-12-10', schedule: days('2026-11-25', '2026-12-10').map(d => ({ date: d, book: '지어낸 방학 숙제', unit: '' })) },
  ],
  lessons: [{ id: 'pb-l1', sid: 'pb-s1', classId: 'pb-c1', date: '2026-12-04', att: 'normal', materials: { vocab: { book: '지어낸 바다 낱말책', bookId: 'pb-tb1', unit: U1 } } },
    { id: 'pb-l2', sid: 'pb-s2', classId: 'pb-c1', date: '2026-11-20', att: 'normal', materials: {} }],
  readings: READ13.concat(READ30),
  notices: [{ id: 'pb-n1', active: true, text: '🎄 12월 25일 금요일은 수업을 쉽니다 ✅ 숙제는 평소처럼 👍', date: '2026-12-01' }],
  tests: [], logs: [], vocab_cards: [], library: [], homeworks: [], textbooks: [], messages: [], counsels: [], reports: [],
};
const NOTICE0 = D.notices[0].text;
const writes = { by: {}, n: 0 };
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    try { const b = JSON.parse(req.postData() || 'null'); if (b) { writes.n++; writes.by[t] = (writes.by[t] || 0) + 1; } } catch (e) { }
    return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  }
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = D[tb] || [];
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  const idq = u.searchParams.get('id'); if (idq && /^eq\./.test(idq)) rows = rows.filter(x => x.id === idq.slice(3));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}
// 한 문서의 모양 검사 — 머리 · 꼬리 · 글꼴 · 그림 문자 · 그림자 · 색 바탕 · 공통 틀
function brandCheck(name, H, CSS) {
  const head = /<div class="top"><div class="brand">직결영어<small>배운 것이 바로 쓰이는 영어<\/small><\/div>/.test(H);
  const foot = /<div class="foot"><span>[^<]*<\/span><span class="serif">배운 것이 바로 쓰이는 영어<\/span><\/div>/.test(H);
  const bodyTxt = H.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  const bgs = [...H.matchAll(/background(?:-color)?\s*:\s*([^;}"']+)/g)].map(m => m[1].trim().toLowerCase())
    .filter(v => !['#fff', '#ffffff', 'white', 'none', 'transparent', 'var(--paper)', '#f1efea'].includes(v));
  const radius = [...H.matchAll(/([^{}]*)\{[^{}]*border-radius[^{}]*\}/g)].map(m => m[1].trim()).filter(sel => !/wp-cd/.test(sel));
  // 메인 컬러를 쓰는 규칙의 자리 — [1-1b] 의 자리만
  const ALLOW = /\.brand|\.top\b|\.foot|h2|\bth\b|last-child td|\.nums b|\.who p b|wp-dw|wp-cd|wp-sign|wp-grp-h/;
  const cRules = [...H.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => /var\(--c\)/.test(m[2])).map(m => m[1].trim());
  const badC = cRules.filter(sel => !ALLOW.test(sel));
  ok(name + " — 머리 · 꼬리에 '직결영어' · '배운 것이 바로 쓰이는 영어' · 'Noto Serif KR' · 공통 틀(PP_PAPER_CSS) 한 곳",
    head && foot && /Noto Serif KR/.test(H) && H.includes(CSS), JSON.stringify({ head, foot, serif: /Noto Serif KR/.test(H), css: H.includes(CSS) }));
  ok(name + ' — 그림 문자 0 · box-shadow 0 · 색 바탕 0 · 둥근 상자 0', !EMO.test(bodyTxt) && !/box-shadow/.test(H) && !bgs.length && !radius.length,
    JSON.stringify({ emo: (bodyTxt.match(new RegExp(EMO.source, 'gu')) || []).join(''), bgs, radius: radius.slice(0, 3) }));
  ok(name + ' — #00704F 는 공통 틀 한 곳 · 메인 컬러는 [1-1b] 자리에만', (H.match(/#00704F/gi) || []).length === 1 && !badC.length, JSON.stringify({ n: (H.match(/#00704F/gi) || []).length, badC: badC.slice(0, 4) }));
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', '2026-12'); localStorage.setItem('pp_pgView', 'cal'); localStorage.setItem('pp_wb_hw', '0'); } catch (e) { } });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(TUE + 'T10:00:00+09:00'));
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
    // 이 검사는 인쇄 문서를 본다 — 앱 안 미리 보기 창(feat/paper-edit, verify_paper_edit 가 본다)은 끈다
    ppPaperView = undefined;
  });
  ok('오늘이 화요일 2026-12-08 로 고정', (await page.evaluate(() => ppToday())) === TUE);
  const CSS = await page.evaluate(() => PP_PAPER_CSS);
  // A4 쪽 수 — 바깥 글꼴 요청은 끊고 잰다
  const pagesOf = async html => {
    const pp = await ctx.newPage();
    await pp.route(u => !/^(about|data):/.test(String(u)), r => r.abort());
    await pp.setContent(html, { waitUntil: 'load' }).catch(() => { });
    await pp.emulateMedia({ media: 'print' });
    const pdf = await pp.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true });
    await pp.close();
    return (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  };

  console.log('\n[1] 주간 플래너 — 앞 · 뒤 (12/8 화요일에 뽑는 종이)');
  const hwBefore = await page.evaluate(() => ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'].map(d => { const c = hwDayCount('pb-s1', d); return c.total + '/' + c.done; }).join(','));
  let r = await page.evaluate(async () => {
    swTab('t-dash'); await new Promise(r => setTimeout(r, 200));
    wpOpen('pb-c1', 'pb-s1'); _wpSet('from', '2026-12-08'); await new Promise(r => setTimeout(r, 200));
    const m = _wpModel('pb-s1'); const R = _wpHwRange(_wpCls(), '2026-12-08');
    const R2 = _wpHwRange(_wpCls(), '2026-12-15');
    const fri = _wpHwRange(Object.assign({}, _wpCls(), { skipDates: ['2026-12-04'] }), '2026-12-08');
    const vac = _wpHwRange(DB.classes().find(c => c.id === 'pb-c2'), '2026-12-08');
    await wpPrint(); await new Promise(r => setTimeout(r, 300));
    return { R, R2, fri, vac, nums: m.back.nums, rows: m.back.hwRows.map(x => x.cnt + ' ' + x.text), books: m.back.books.map(x => x.title + (x.n > 1 ? ' ' + x.n + '회' : '')), html: __last(), fit: _wpFit(m), hwN: m.days.reduce((n, d) => n + d.hw.length, 0), clsDays: m.days.filter(d => d.isDay).length };
  });
  const PH = r.html;
  fs.writeFileSync(path.join(OUT, 'planner.html'), PH);
  ok("뒷면 숙제 기간 — 화 · 목 · 금 수업 반, 12/8 에 뽑는 종이 → 11/28 ~ 12/4", r.R.from === '2026-11-28' && r.R.to === '2026-12-04' && !r.R.vac && r.R.next === '2026-12-08', JSON.stringify(r.R));
  ok('다음 주(12/15)에 뽑으면 12/5 ~ 12/11 — 빠지는 날도 겹치는 날도 없다', r.R2.from === '2026-12-05' && r.R2.to === '2026-12-11', JSON.stringify(r.R2));
  ok('금요일이 휴강일이면 끝 날이 목요일(12/3)', r.fri.to === '2026-12-03', JSON.stringify(r.fri));
  ok('지난주에 수업 날이 없는 반 → 앞 7일 모두 (12/1 ~ 12/7)', r.vac.vac && r.vac.from === '2026-12-01' && r.vac.to === '2026-12-07', JSON.stringify(r.vac));
  const hwNum = r.nums.find(n => n.l === '숙제');
  ok("숫자 띠 숙제 '7 / 7' · '12월 4일 금요일까지 확인한 것' (11/28 ~ 12/4 의 줄만)", hwNum.v === '7' && hwNum.u === '/ 7' && hwNum.s === '12월 4일 금요일까지 확인한 것', JSON.stringify(hwNum));
  const backTxt = PH.split('wp-back')[1] || '';
  ok("12/5 · 12/6 의 안 한 줄이 있어도 종이에 '못' 0 · '다음 주 종이에 싣습니다' 한 줄 · 숙제 묶음 머리 '11월 28일 토요일부터 12월 4일 금요일까지, 끝낸 수와 낸 수'",
    !/못/.test(backTxt.replace(/<[^>]+>/g, '')) && /12월 5일부터의 숙제는 화요일 수업에서 확인한 뒤 다음 주 종이에 싣습니다\./.test(backTxt) && /11월 28일 토요일부터 12월 4일 금요일까지, 끝낸 수와 낸 수/.test(backTxt), JSON.stringify(r.rows));
  const hwAfter = await page.evaluate(() => ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'].map(d => { const c = hwDayCount('pb-s1', d); return c.total + '/' + c.done; }).join(','));
  ok('대시보드 · 진도 캘린더의 숙제 수(hwDayCount)는 그대로 — 뒷면만 바뀐다', hwBefore === hwAfter, hwBefore + ' → ' + hwAfter);
  ok("읽은 원서 13권 → 뒷면에 제목 13개 모두 · '외' 0 · 같은 책 두 번 → '2회' · 숫자 칸 '처음 n권, 다시 n권'",
    r.books.length === 13 && r.books.includes('지어낸 그림책 01 2회') && !/ 외 /.test(backTxt.replace(/<[^>]+>/g, ' ')) && /<small>2회<\/small>/.test(backTxt) && /처음 \d+권, 다시 \d+권/.test(backTxt), JSON.stringify(r.books.slice(0, 3)));
  ok("종이에 '앞면' · '뒷면' · '드리는 면' · '이번 주 없음' 0 · 단어 테스트가 없으면 '지난주 없음'", !/앞면|뒷면|드리는 면|이번 주 없음/.test(PH.replace(/<style>[\s\S]*?<\/style>/g, '')) && /지난주 없음/.test(PH), '');
  ok("꼬리 글은 두 쪽 모두 '직결영어 주간 플래너 12월 8일 ~ 12월 14일'", (PH.match(/<span>직결영어 주간 플래너 12월 8일 ~ 12월 14일<\/span>/g) || []).length === 2, '');
  ok("수업 없는 날 칸에 '수업 없는 날' · 리딩앤 줄은 '원서 3권 읽기'", /wp-no">수업 없는 날/.test(PH) && /<b>원서 3권 읽기<\/b>/.test(PH), '');
  const noticeNow = await page.evaluate(() => (_cache.notices || []).find(n => n.id === 'pb-n1').text);
  ok('그림 문자가 든 공지 → 종이에는 그림 문자 0 · 공지 자료는 그대로', /12월 25일 금요일은 수업을 쉽니다/.test(PH) && noticeNow === NOTICE0, noticeNow);
  ok("앞면 큰 제목 '하늘이의 한 주' · 오른쪽 반 이름과 '숙제 n개' · 뒷면 '하늘이의 지난주'", /하늘이의 한 주<\/h1>/.test(PH) && /보기반 종이<b>숙제 \d+개<\/b>/.test(PH) && /하늘이의 지난주<\/h1>/.test(PH), '');
  ok('수업 3일 · 숙제 줄 14개인 주 → 앞면 한 쪽 · 뒷면 한 쪽', r.clsDays === 3 && r.hwN === 14 && !r.fit.front.split && !r.fit.front.over && !r.fit.back.over, JSON.stringify({ cls: r.clsDays, hw: r.hwN, fit: r.fit }));
  ok('인쇄 문서 A4 두 쪽(앞 · 뒤)', (await pagesOf(PH)) === 2, '');
  ok('체크 네모의 테두리는 --ink', /\.wp-box\{[^}]*border:1\.2px solid var\(--ink\)/.test(PH) && /\.bx\{[^}]*border:1\.2px solid var\(--ink\)/.test(PH), '');
  ok("logs planner 줄에 back.hwFrom · hwTo", await page.evaluate(() => { const l = (_cache.logs || []).find(x => x.type === 'planner' && x.sid === 'pb-s1'); return !!(l && l.back && l.back.hwFrom === '2026-11-28' && l.back.hwTo === '2026-12-04'); }), '');
  brandCheck('주간 플래너', PH, CSS);
  const prev = await page.evaluate(() => { const v = document.getElementById('wp-view'); return { css: !!document.getElementById('pp-paper-css'), cls: !!v.querySelector('.wp-sheet.pp-paper .top .brand') }; });
  ok('화면 미리 보기도 같은 공통 틀(pp-paper-css)을 쓴다', prev.css && prev.cls, JSON.stringify(prev));
  await page.screenshot({ path: path.join(OUT, 'planner_preview.png') });
  await page.evaluate(() => closeM('m-wp'));

  console.log('\n[2] 그날 단어장 — 낱말 40개');
  r = await page.evaluate(async () => {
    wbOpen('pb-c1', '2026-12-04', 'pb-s1'); await new Promise(r => setTimeout(r, 200));
    await wbPrint(true); await new Promise(r => setTimeout(r, 200));
    const html = __last(); closeM('m-wb'); return { html };
  });
  const WH = r.html;
  fs.writeFileSync(path.join(OUT, 'wordbook.html'), WH);
  brandCheck('그날 단어장', WH, CSS);
  const wb = await (async () => {
    const pp = await ctx.newPage();
    await pp.route(u => !/^(about|data):/.test(String(u)), r => r.abort());
    await pp.setContent(WH, { waitUntil: 'load' }).catch(() => { });
    await pp.emulateMedia({ media: 'print' });
    const o = await pp.evaluate(() => {
      const th = [...document.querySelectorAll('table.wb thead th')].slice(0, 7);
      const h = th.map(x => x.getBoundingClientRect().height); const one = Math.max(...h);
      const lh = parseFloat(getComputedStyle(th[0]).lineHeight) || 14;
      return { th: th.map(x => x.textContent), hmax: one, lh, unit: [...document.querySelectorAll('h2.unit')].map(x => x.textContent), no: [...document.querySelectorAll('td.n')].map(x => +x.textContent),
        who: (document.querySelector('.who') || {}).textContent || '', tip: (document.querySelector('.tip') || {}).textContent || '', unitCss: [...document.querySelectorAll('style')].map(s => s.textContent).join('') };
    });
    await pp.screenshot({ path: path.join(OUT, 'wordbook.png'), fullPage: true });
    await pp.close();
    return o;
  })();
  ok("표 머리 '외움 · 번호 · 영단어 · 품사 · 뜻 · 영어 뜻 · 예문' 이 한 줄 (높이)", wb.th.join(',') === '외움,번호,영단어,품사,뜻,영어 뜻,예문' && wb.hmax < 30, JSON.stringify({ th: wb.th, h: wb.hmax }));
  ok("단원 제목 — 'Sea Animals' 가 두 번 나오지 않는다 · '지어낸 바다 낱말책 / Unit 1 Sea Animals, 40개'", wb.unit.length === 1 && wb.unit[0] === '지어낸 바다 낱말책Unit 1 Sea Animals, 40개', JSON.stringify(wb.unit));
  ok('번호가 1 부터 40 까지 이어진다', wb.no.length === 40 && wb.no.every((n, i) => n === i + 1), wb.no.slice(-3).join(','));
  ok("이름 줄 — '12월 4일 금요일 수업에서 배운 낱말' · '하늘이의 단어장' · '낱말 40개' · '12월 8일 화요일까지 외워 오기'", /12월 4일 금요일 수업에서 배운 낱말/.test(wb.who) && /하늘이의 단어장/.test(wb.who) && /낱말 40개/.test(wb.who) && /12월 8일 화요일까지 외워 오기/.test(wb.who), wb.who);
  ok('표 아래 안내 한 줄 · 단원 제목 바로 뒤에서 쪽이 나뉘지 않게 (break-after:avoid)', /뜻 칸을 손으로 가리고/.test(wb.tip) && /h2\.unit\{break-after:avoid/.test(wb.unitCss), '');
  const wp40 = await pagesOf(WH);
  ok('낱말 40개 → A4 두 쪽 안', wp40 >= 1 && wp40 <= 2, wp40 + '쪽');

  console.log('\n[3] 단어장을 뽑는 자리 셋 — 같은 창 · 같은 단어 수');
  r = await page.evaluate(async () => {
    const out = {};
    swTab('t-class'); await new Promise(r => setTimeout(r, 200)); openClsDetail('pb-c1'); await new Promise(r => setTimeout(r, 300));
    _pgCalMonth = '2026-12'; renderClsLessons('pb-c1'); await new Promise(r => setTimeout(r, 300));
    const sum = () => ((document.querySelector('#m-wb .wb-sum') || {}).textContent || '').match(/모두 (\d+)개/);
    // ① 날 칸 메뉴 (수업 기록이 있는 날)
    pgCellActions({ stopPropagation() { }, currentTarget: document.querySelector('.pg-cell[data-ds="2026-12-04"]') }, 'pb-c1', '2026-12-04');
    const items = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')];
    out.menu = items.map(b => (b.querySelector('div > div') || {}).textContent || '');
    const it = items.find(b => /단어장 뽑기/.test(b.innerText)); if (it) it.click(); await new Promise(r => setTimeout(r, 300));
    out.a = sum() ? +sum()[1] : -1; out.aOpen = document.getElementById('m-wb').classList.contains('open'); closeM('m-wb');
    // 단어가 없는 날 — 흐린 항목 + 까닭
    pgCellActions({ stopPropagation() { }, currentTarget: document.querySelector('.pg-cell[data-ds="2026-12-03"]') }, 'pb-c1', '2026-12-03');
    const z = [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].find(b => /단어장 뽑기/.test(b.innerText));
    out.zero = z ? { dis: z.disabled, t: z.innerText } : null; pgMenuClose();
    // ② 수업 기록 창 아래
    openClassLessonEdit('pb-c1', '2026-12-04'); await new Promise(r => setTimeout(r, 400));
    const b = document.querySelector('#cl-wb-slot button'); out.bTxt = b ? b.textContent : ''; if (b) b.click(); await new Promise(r => setTimeout(r, 300));
    out.b = sum() ? +sum()[1] : -1; closeM('m-wb');
    document.getElementById('cl-date').value = '2026-12-03'; clUpdateDaySub(); await new Promise(r => setTimeout(r, 100));
    const b0 = document.querySelector('#cl-wb-slot button'); out.bZero = { dis: !!(b0 && b0.disabled), why: (document.querySelector('#cl-wb-slot .wb-zero') || {}).textContent || '' };
    closeM('m-class-lesson'); try { document.querySelectorAll('.mo.open').forEach(m => m.classList.remove('open')); } catch (e) { }
    // ③ 진도 캘린더 머리 [단어장] → 가장 최근 수업 날(오늘 12/8) · ◀ 로 앞 수업 날(12/4)
    renderClsLessons('pb-c1'); await new Promise(r => setTimeout(r, 300));
    const hb = document.querySelector('.pg-wb-btn'); out.hb = !!hb; if (hb) hb.click(); await new Promise(r => setTimeout(r, 300));
    out.cDate = _wb && _wb.date;
    wbShift(-1); await new Promise(r => setTimeout(r, 300));
    out.cDate2 = _wb && _wb.date; out.c = sum() ? +sum()[1] : -1; closeM('m-wb');
    return out;
  });
  ok("날 칸 메뉴 — [수업 기록 열기] 와 '단어장 뽑기 · 40개' → 단어장 창 (40개)", r.menu[0] === '수업 기록 열기' && r.menu.some(t => t === '단어장 뽑기 · 40개') && r.aOpen && r.a === 40, JSON.stringify(r));
  ok("수업 기록 창 맨 아래 [단어장 뽑기 · 40개] → 같은 창 (40개)", r.bTxt === '단어장 뽑기 · 40개' && r.b === 40, JSON.stringify({ t: r.bTxt, b: r.b }));
  ok("진도 캘린더 머리 [단어장] → 가장 최근 수업 날(12/8) · ◀ 로 앞 수업 날(12/4) → 40개", r.hb && r.cDate === '2026-12-08' && r.cDate2 === '2026-12-04' && r.c === 40, JSON.stringify({ hb: r.hb, d: r.cDate, d2: r.cDate2, c: r.c }));
  ok("단어가 없는 날 — 흐린 메뉴 항목 · 흐린 단추와 '이 날 나간 단원에 단어가 없어요'", r.zero && r.zero.dis && /이 날 나간 단원에 단어가 없어요/.test(r.zero.t) && r.bZero.dis && /이 날 나간 단원에 단어가 없어요/.test(r.bZero.why), JSON.stringify({ z: r.zero, b: r.bZero }));

  console.log('\n[4] 학습 리포트 — 11월 30권');
  const RH = await page.evaluate(async () => { await printReport('pb-s2', '2026-11', { preview: true }); return __last(); });
  fs.writeFileSync(path.join(OUT, 'report.html'), RH);
  brandCheck('학습 리포트', RH, CSS);
  const rb = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); return { cov: d.querySelectorAll('.bk > div').length, rest: [...d.querySelectorAll('.bk2 > span')].map(x => x.textContent), mh: (d.querySelector('.more-h') || {}).textContent || '' }; }, RH);
  ok("표지 12권 + '이 밖에 읽은 책' 나머지 제목 18개 모두 (쉼표로 잇지 않는다)", rb.cov === 12 && rb.rest.length === 18 && rb.mh === '이 밖에 읽은 책' && rb.rest.every(t => /^지어낸 이야기책 \d+$/.test(t)), JSON.stringify(rb).slice(0, 200));
  const rp = await pagesOf(RH);
  ok('30권인 달의 학습 리포트 — 두 쪽을 넘지 않는다', rp >= 1 && rp <= 2, rp + '쪽');

  console.log('\n[5] 그 밖의 종이 — 단어 시험지 · 시험지 · 워크북 · 문장 분석');
  const VH = await page.evaluate(async () => {
    const o = window.ppPaperPick;
    window.ppPaperPick = () => ({ items: Array.from({ length: 8 }, (_, i) => ({ word: 'madeword' + (i + 1), ko: '지어낸 뜻 ' + (i + 1), en_def: 'a made-up meaning ' + (i + 1), example: 'This is madeword' + (i + 1) + ' here.', from: 'new' })) });
    try {
      const sel = document.getElementById('vp-stu'); if (sel) { sel.innerHTML = '<option value="pb-s1">지어낸하늘</option>'; sel.value = 'pb-s1'; }
      await makeVocabPaper();
    } finally { window.ppPaperPick = o; }
    return __last();
  });
  brandCheck('단어 시험지', VH, CSS);
  ok("단어 시험지 — 머리 오른쪽 '단어 테스트' · 적는 칸 '이름 · 날짜 · 점수' 그대로 · 정답지도 같은 틀", /<div class="doc">단어 테스트<\/div>/.test(VH) && /이름 ________/.test(VH) && /점수 ____ \/ 8/.test(VH) && /<div class="doc">단어 테스트 정답<\/div>/.test(VH), '');
  const PBH = await page.evaluate(() => {
    const out = {};
    _pbPaper = { id: 'pb-p1', title: '지어낸 시험지', header: { school: '지어낸 학교', date: '2026-12-08', exam: '지어낸 모의' } };
    ['suneung', 'naesin', 'worksheet', 'mini'].forEach(f => { _pbPaper.format = f; _pbOpenPrint('지어낸 시험지', _pbCss(f), _pbHeadHtml(f) + '<div class="wrap"><div class="q"><div class="qs"><b>1.</b> 지어낸 문제</div><ol class="qc"><li class="ok">① 하나</li><li>② 둘</li></ol></div></div>', '시험지'); out[f] = __last(); });
    return out;
  });
  for (const f of ['suneung', 'naesin', 'worksheet', 'mini']) brandCheck('시험지 (' + f + ')', PBH[f], CSS);
  ok("시험지 — 적는 칸(성명 · 수험 번호 / 학년 · 반 · 번호 · 이름 / 이름) 그대로 · 정답 표시는 굵기와 밑줄", /성명 <span class="ul"><\/span> 수험 번호/.test(PBH.suneung) && /번호·이름/.test(PBH.naesin) && /이름 ______________/.test(PBH.worksheet) && /\.qc li\.ok\{font-weight:600;text-decoration:underline/.test(PBH.worksheet), '');
  const IH = await page.evaluate(() => {
    _isoItems = [{ stem: '지어낸 문제입니다.', passage: 'A made-up passage.', choices: ['하나', '둘', '셋'], answer: 1, explain: '지어낸 해설' }];
    _isoTitle = '지어낸 워크북';
    isoPrint('q'); const q = __last(); isoPrint('a'); const a = __last(); return { q, a };
  });
  brandCheck('워크북', IH.q, CSS);
  brandCheck('워크북 정답 · 해설', IH.a, CSS);
  const WSH = await page.evaluate(async () => { await _wsOpenSheet('지어낸 글', 'The made-up cat sat on the mat. It was happy.'); await new Promise(r => setTimeout(r, 300)); return __last(); });
  brandCheck('문장 분석', WSH.slice(WSH.lastIndexOf('<!DOCTYPE')), CSS);
  ok("문장 분석 — 머리 오른쪽 '문장 분석' · 적는 칸 '이름 · 날짜'", /<div class="doc">문장 분석<\/div>/.test(WSH) && /이름 ______________/.test(WSH), '');
  ok('PP_WHATSNEW 두 줄', await page.evaluate(() => PP_WHATSNEW.some(x => /주간 플래너 · 단어장 · 시험지가 학습 리포트와 같은 직결영어 모양/.test(x.title)) && PP_WHATSNEW.some(x => /진도 캘린더의 날 칸 메뉴와 수업 기록 창 아래에서도 뽑아요/.test(x.title))), '');

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
