require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/day-wordbook — 그날 단어장 (2026-12-06)
//   [1] ppDayWords — 쉼표로 적힌 단원 모두 · Review 는 0개 · 영역 둘이면 두 줄
//   [2] 여는 곳 — 그날 창 [단어장] · 저장 직후 안내 줄 [단어장 뽑기 · n개] · 단어 테스트 줄 · 대시보드 (0개면 흐리게)
//   [3] 단어장 창 — 교재 줄 · 단원 빼기 · '모두 n개 · A4 약 m장' · 빈 칸 수
//   [4] 인쇄 꼴 — 칸 · 품사 한 글자 · 예문 속 단어 굵게 · 빈 칸은 빈 글자 · 100개 넘으면 9.5pt · 머리 되풀이
//   [5] 바깥 요청 0건  [6] 숙제로 남기기 (같은 날은 한 줄)  [7] 다음 테스트 범위 = 단어장  · 테스트 저장 → done
// 가짜 서버만 쓴다. 이름·교재·단어는 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'wordbook') : path.join(__dirname, 'shots', 'wordbook');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = ymd(new Date());
const shift = (ds, d) => { const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + d); return ymd(x); };
const DOWS = ['일', '월', '화', '수', '목', '금', '토'];
const D1 = shift(today, -1), D2 = shift(today, -2), TOM = shift(today, 1);

// 지어낸 단어
const W = (word, pos, ko, en, ex, more) => Object.assign({ word, pos, ko, en_def: en, example: ex }, more || {});
const DAY1 = [W('plant', 'noun', '식물', 'a living thing that grows in soil', 'She planted three plants in the yard.'),
  W('run', 'verb', '달리다', 'to move fast on foot', 'He ran to the bus stop.', { v2: 'ran', v3: 'run' }),
  W('brave', 'adj', '용감한', '', 'The brave girl spoke first.'),
  W('quickly', 'adv', '빨리', 'in a fast way', ''),
  W('carry', 'verb', '나르다', 'to hold and move something', 'She carries a bag every day.')];
const DAY2 = [W('river', 'noun', '강', 'a large stream of water', 'We swam in the river.'), W('under', 'prep', '아래에', 'below something', 'The cat is under the table.'),
  W('they', 'pron', '그들', 'those people', 'They are friends.'), W('this', 'det', '이', 'the one here', 'This book is mine.'), W('and', 'conj', '그리고', 'also', 'Bread and milk.')];
const G1 = [W('look after', 'phrase', '돌보다', 'to take care of', 'I look after my brother.'), W('happily', '', '행복하게', 'in a happy way', 'They played happily.')];
const BIG = Array.from({ length: 120 }, (_, i) => W('wordx' + (i + 1), 'noun', '뜻' + (i + 1), 'meaning number ' + (i + 1), 'This is wordx' + (i + 1) + ' in a line.'));
const SNAP = {
  students: [{ id: 'wb-s1', name: '나리', grade: '초5', pin: '0101', fee: 0 }, { id: 'wb-s2', name: '다솜', grade: '초5', pin: '0202', fee: 0 }],
  classes: [{ id: 'wb-c1', name: '보기반 라', active: true, days: DOWS.slice(), studentIds: ['wb-s1', 'wb-s2'], crossSkip: false, autoHw: false,
    commonMaterials: { vocab: { book: '보기 단어책', unit: 'Day 1', bookId: 'wb-tb1' } } }],
  global_textbooks: [
    { id: 'wb-tb1', type: 'textbook', title: '보기 단어책', category: '어휘', unitOrder: ['Day 1', 'Day 2', 'Review 1'], units: { 'Day 1': DAY1, 'Day 2': DAY2, 'Review 1': [] } },
    { id: 'wb-tb2', type: 'textbook', title: '보기 문법책', category: '어법', units: { 'Unit 1': G1 } },
    { id: 'wb-tb3', type: 'textbook', title: '보기 큰 단어책', category: '어휘', units: { 'Unit 1': BIG } },
  ],
  lessons: [],
  assignments: [], tests: [], readings: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], textbooks: [], messages: [], counsels: [],
};
const mat12 = { vocab: { book: '보기 단어책', unit: 'Day 1, Day 2, Review 1', bookId: 'wb-tb1' }, grammar: { book: '보기 문법책', unit: 'Unit 1', bookId: 'wb-tb2' } };
['wb-s1', 'wb-s2'].forEach((sid, i) => {
  SNAP.lessons.push({ id: 'wb-l' + i, sid, classId: 'wb-c1', date: today, att: 'normal', materials: JSON.parse(JSON.stringify(mat12)) });
  SNAP.lessons.push({ id: 'wb-z' + i, sid, classId: 'wb-c1', date: D1, att: 'normal', materials: { reading: { book: '보기 없는 리딩책', unit: 'Unit 1' } } });
  SNAP.lessons.push({ id: 'wb-b' + i, sid, classId: 'wb-c1', date: D2, att: 'normal', materials: { vocab: { book: '보기 큰 단어책', unit: 'Unit 1', bookId: 'wb-tb3' } } });
});
const writes = { by: {}, n: 0, bodies: [] };
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    writes.n++; writes.by[t] = (writes.by[t] || 0) + 1;
    try { writes.bodies.push({ t, body: JSON.parse(req.postData() || 'null') }); } catch (e) { }
    return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  }
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = SNAP[tb] || [];
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}
const MEASURE = ({ sel }) => {
  const root = document.querySelector(sel); if (!root) return null;
  const vis = e => { const b = e.getBoundingClientRect(); if (!(b.width > 0 && b.height > 0)) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const all = [root, ...root.querySelectorAll('*')].filter(vis);
  const shadow = all.filter(e => getComputedStyle(e).boxShadow !== 'none').length;
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}]/u;
  const emoji = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && EMO.test(n.textContent))).map(e => e.textContent.trim().slice(0, 12));
  const odd = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !['400', '600'].includes(getComputedStyle(e).fontWeight)).map(e => getComputedStyle(e).fontWeight + ' ' + e.textContent.trim().slice(0, 12));
  // 누름 자리: 단추·고르기·'숙제로 남기기' 줄(label — 체크 상자는 그 안에 있다)
  const small = all.filter(e => (e.tagName === 'BUTTON' || e.tagName === 'SELECT' || e.tagName === 'LABEL') && (e.getBoundingClientRect().height < 32 || (e.tagName === 'BUTTON' && e.getBoundingClientRect().width < 32))).map(e => e.tagName + ' ' + (e.textContent || '').trim().slice(0, 12) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  const side = all.filter(e => { const cs = getComputedStyle(e); const w = ['Left', 'Right', 'Top', 'Bottom'].map(s => cs['border' + s + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + s + 'Width']) || 0); const mx = Math.max(...w); return mx >= 2 && w.filter(x => x === mx).length === 1 && w.filter(x => x > 0).length <= 2; }).map(e => e.className);
  return { shadow, emoji, odd, small, side };
};
const judge = (name, m) => ok(name + ' — 그림자 0 · 그림 문자 0 · 굵기 400·600 · 32px 미만 누름 자리 0 · 한쪽 굵은 선 0',
  m && m.shadow === 0 && !m.emoji.length && !m.odd.length && !m.small.length && !m.side.length,
  m ? ('그림자 ' + m.shadow + ' · 그림 문자 ' + m.emoji.join(',') + ' · 굵기 ' + m.odd.slice(0, 3).join(',') + ' · 작은 ' + m.small.slice(0, 3).join(',') + ' · 한쪽 ' + m.side.slice(0, 3).join(',')) : '없음');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const outside = [];
  const mk = async vp => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1366, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); localStorage.removeItem('pp_wb_hw');
      window.open = () => ({ document: { open() { }, write(h) { window.__wb = (window.__wb || []); window.__wb.push(h); }, close() { } }, print() { window.__wbPrinted = (window.__wbPrinted || 0) + 1; }, focus() { }, close() { } });
    } catch (e) { } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
    await wait(1300);
    return { ctx, page };
  };
  const openCal = page => page.evaluate(async () => {
    swTab('t-class'); await new Promise(r => setTimeout(r, 300));
    openClsDetail('wb-c1'); await new Promise(r => setTimeout(r, 400));
    try { localStorage.setItem('pp_pgView', 'cal'); } catch (e) { }
    _pgCalMonth = ppToday().slice(0, 7); renderClsLessons('wb-c1'); await new Promise(r => setTimeout(r, 600));
  });

  console.log('\n[1] ppDayWords');
  {
    const { ctx, page } = await mk();
    const r = await page.evaluate(() => {
      const l = DB.less().find(x => x.sid === 'wb-s1' && x.date === ppToday());
      const g = ppDayWords(l, _cache.globalTextbooks);
      return g.map(x => ({ area: x.area, book: x.book, units: x.units.map(u => u.unit + ':' + u.words.length), count: x.count }));
    });
    ok("쉼표로 적힌 'Day 1, Day 2, Review 1' — 두 단원 단어가 모두 모이고 Review 는 0개", r[0] && JSON.stringify(r[0].units) === '["Day 1:5","Day 2:5","Review 1:0"]' && r[0].count === 10, JSON.stringify(r[0]));
    ok('영역이 둘이면 두 줄 (어휘 · 어법)', r.length === 2 && r[0].area === 'vocab' && r[1].area === 'grammar' && r[1].count === 2, JSON.stringify(r.map(x => x.area + ':' + x.count)));
    await ctx.close();
  }

  console.log('\n[2]·[3] 그날 창 → 단어장 창');
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const tag = vp.width + 'px';
    const { ctx, page } = await mk(vp);
    ctx.on('request', q => { const u = q.url(); if (!/localhost:5500|supabase\.co\/rest\/v1|^data:|^blob:/.test(u)) outside.push(u); });
    await openCal(page);
    const s = await page.evaluate(async ({ D1 }) => {
      pgDaySheet(ppToday()); await new Promise(r => setTimeout(r, 300));
      const b = document.querySelector('#pg-daysheet .wb-open');
      const out = { has: !!b, txt: b && b.textContent, dis: b && b.disabled };
      pgDaySheetClose();
      pgDaySheet(D1); await new Promise(r => setTimeout(r, 200));
      const z = document.querySelector('#pg-daysheet .wb-open');
      out.zero = { dis: z && z.disabled, msg: (document.querySelector('#pg-daysheet .wb-zero') || {}).textContent || '' };
      pgDaySheetClose();
      pgDaySheet(ppToday()); await new Promise(r => setTimeout(r, 200));
      return out;
    }, { D1 });
    if (vp.width === 1440) ok("그날 창에 [단어장] (수업 기록 옆) · 0개인 날은 흐리게 + '이 날 나간 단원에 단어가 없어요'", s.has && s.txt === '단어장' && !s.dis && s.zero.dis === true && /이 날 나간 단원에 단어가 없어요/.test(s.zero.msg), JSON.stringify(s));
    await page.screenshot({ path: path.join(OUT, 'daysheet_' + tag + '.png') });
    await page.evaluate(() => document.querySelector('#pg-daysheet .wb-open').click());
    await wait(300);
    const m = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#m-wb .wb-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim());
      return { open: getComputedStyle(document.getElementById('m-wb')).display !== 'none', rows, sum: (document.querySelector('#m-wb .wb-sum') || {}).innerText || '', w: Math.round(document.querySelector('#m-wb .wb-mdl').getBoundingClientRect().width), hw: (document.getElementById('wb-hw') || {}).checked, stu: [...document.querySelectorAll('#m-wb .wb-stu option')].map(o => o.textContent) };
    });
    if (vp.width === 1440) {
      ok("단어장 창 — 교재 두 줄 · '모두 12개 · A4 약 1장' · 학생 고르기(전원 2부) · 숙제로 남기기 기본 켬 · 720px", m.open && m.rows.length === 2 && /모두 12개/.test(m.sum) && /A4 약 1장/.test(m.sum) && m.stu[0] === '전원 (2부)' && m.hw === true && m.w === 720, JSON.stringify(m));
      ok("빈 칸 수 — '영어 뜻 없음 1개 · 예문 없음 1개'", /영어 뜻 없음 1개 · 예문 없음 1개/.test(m.sum), m.sum);
    }
    await page.screenshot({ path: path.join(OUT, 'wordbook_' + tag + '.png') });
    judge('단어장 창 (' + tag + ')', await page.evaluate(MEASURE, { sel: '#m-wb .wb-mdl' }));
    ok('가로 넘침 없음 (' + tag + ')', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
    if (vp.width === 1440) {
      // 미리 보기 (12단어 한 장)
      // 이 검사는 인쇄 문서를 본다 — 앱 안 미리 보기 창(feat/paper-edit, verify_paper_edit 가 본다)은 끄고, 미리 보기도 문서로 받는다
      await page.evaluate(() => { ppPaperView = undefined; window.__wb = []; wbPrint(true); });
      await wait(300);
      const h12 = await page.evaluate(() => (window.__wb || []).join(''));
      fs.writeFileSync(path.join(OUT, 'print12.html'), h12);
      // 단원 하나 빼기 → n 이 줄고 인쇄에서도 빠진다
      const r2 = await page.evaluate(async () => {
        document.querySelector('#m-wb .wb-fold').click(); await new Promise(r => setTimeout(r, 100));
        const day2 = [...document.querySelectorAll('#m-wb .wb-u')].find(l => /Day 2/.test(l.textContent));
        day2.querySelector('.pl-cb').click(); await new Promise(r => setTimeout(r, 150));
        const sum = document.querySelector('#m-wb .wb-sum').innerText;
        window.__wb = []; await wbPrint(true); await new Promise(r => setTimeout(r, 200));
        return { sum, html: (window.__wb || []).join('') };
      });
      ok('단원 하나(Day 2)를 빼면 모두 7개 · 인쇄 표에서도 빠진다', /모두 7개/.test(r2.sum) && !/river/.test(r2.html) && /plant/.test(r2.html), r2.sum);
      // 인쇄 꼴 (12단어)
      const P = await page.evaluate(h => {
        const d = new DOMParser().parseFromString(h, 'text/html');
        const th = [...d.querySelectorAll('thead th')].slice(0, 7).map(x => x.textContent.trim());
        const row = w => [...d.querySelectorAll('tbody tr')].find(tr => tr.querySelector('.ww') && tr.querySelector('.ww').textContent === w);
        const cells = w => { const tr = row(w); return tr ? [...tr.children].map(td => td.innerHTML) : null; };
        return { th, sheets: d.querySelectorAll('section.sheet').length, fs: (d.querySelector('section.sheet') || {}).getAttribute && d.querySelector('section.sheet').getAttribute('style'),
          plant: cells('plant'), brave: cells('brave'), run: row('run') && row('run').querySelector('.irr') && row('run').querySelector('.irr').textContent,
          head: ((d.querySelector('.top') || {}).textContent || '') + ' | ' + ((d.querySelector('.who') || {}).textContent || ''), h2: [...d.querySelectorAll('h2')].map(x => x.textContent), quick: cells('quickly'), look: cells('look after'), happily: cells('happily'),
          css: [...d.querySelectorAll('style')].map(s => s.textContent).join('') };
      }, h12);
      // 2026-12-07 feat/paper-brand [1-3] — 표 머리 '외움 · 번호 · 영단어 · 품사 · 뜻 · 영어 뜻 · 예문'
      ok('표 머리 — 외움 · 번호 · 영단어 · 품사 · 뜻 · 영어 뜻 · 예문', JSON.stringify(P.th) === '["외움","번호","영단어","품사","뜻","영어 뜻","예문"]', JSON.stringify(P.th));
      ok("품사 'noun' → '명' · 'phrase' → '구' · 없으면 빈 칸", P.plant && P.plant[3] === '명' && P.look && P.look[3] === '구' && P.happily && P.happily[3] === '', JSON.stringify([P.plant && P.plant[3], P.look && P.look[3], P.happily && P.happily[3]]));
      const carr = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); const tr = [...d.querySelectorAll('tbody tr')].find(t => t.querySelector('.ww') && t.querySelector('.ww').textContent === 'carry'); return tr ? tr.children[6].innerHTML : ''; }, h12);
      ok('예문 속 그 단어(변화형 포함)는 <b> — planted · plants · carries', P.plant && /<b>planted<\/b>/.test(P.plant[6]) && /<b>plants<\/b>/.test(P.plant[6]) && /<b>carries<\/b>/.test(carr), (P.plant && P.plant[6]) + ' / ' + carr);
      ok("en_def 가 빈 단어(brave)는 그 칸이 빈 글자 · 예문 없는 단어(quickly)도 빈 칸 ('—' 없음)", P.brave && P.brave[5] === '' && P.quick && P.quick[6] === '' && !/—/.test(h12.split('</h1>').slice(1).join('')), JSON.stringify([P.brave && P.brave[5], P.quick && P.quick[6]]));
      ok("불규칙 변화 — run 아래 'ran · run'", P.run === 'ran · run', String(P.run));
      ok("머리 — '직결영어' · '단어장' · '○월 ○일 ○요일 수업에서 배운 낱말' · '나리의 단어장' · '…까지 외워 오기' · 단원 제목 '보기 단어책 / Day 1, 5개'", /^직결영어/.test(P.head) && /단어장 \|/.test(P.head) && /\d+월 \d+일 .요일 수업에서 배운 낱말/.test(P.head) && /나리(이)?의 단어장/.test(P.head) && /까지 외워 오기/.test(P.head) && P.h2.includes('보기 단어책Day 1, 5개') && P.sheets === 2, P.head + ' · ' + JSON.stringify(P.h2) + ' · ' + P.sheets);
      ok('12개 → 글자 10.5pt · thead 는 table-header-group · 줄은 쪽에서 안 잘림 · 1px 선', /font-size:10\.5pt/.test(P.fs) && /thead\{display:table-header-group\}/.test(P.css) && /tr\{break-inside:avoid/.test(P.css) && /border-bottom:1px solid var\(--line\)/.test(P.css) && !/box-shadow/.test(P.css), P.fs);
      // ran 굵게는 따로 확인
      const ranB = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); const tr = [...d.querySelectorAll('tbody tr')].find(t => t.querySelector('.ww') && t.querySelector('.ww').textContent === 'run'); return tr ? tr.children[6].innerHTML : ''; }, h12);
      ok("v2 변화형도 굵게 — 'He <b>ran</b> to …'", /<b>ran<\/b>/.test(ranB), ranB);
      // PDF — 12단어 한 장
      const pp = await browser.newPage();
      await pp.setContent(h12.replace(/<section class="sheet" style="[^"]*">/, m0 => m0).split('<section class="sheet"').slice(0, 2).join('<section class="sheet"') + '</body></html>');
      await pp.screenshot({ path: path.join(OUT, 'print12.png'), fullPage: true });
      const pdf12 = await pp.pdf({ format: 'A4', preferCSSPageSize: true });
      fs.writeFileSync(path.join(OUT, 'print12.pdf'), pdf12);
      const pages12 = (pdf12.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
      ok('12단어 한 사람 — A4 한 장', pages12 === 1, pages12 + '장');
      await pp.close();
    }
    await page.evaluate(() => closeM('m-wb'));
    await ctx.close();
  }

  console.log('\n[4] 120단어');
  {
    const { ctx, page } = await mk();
    const h = await page.evaluate(async ({ D2 }) => { ppPaperView = undefined; wbOpen('wb-c1', D2, 'wb-s1'); await new Promise(r => setTimeout(r, 200)); window.__wb = []; await wbPrint(true); await new Promise(r => setTimeout(r, 200)); return (window.__wb || []).join(''); }, { D2 });
    const P = await page.evaluate(h => { const d = new DOMParser().parseFromString(h, 'text/html'); return { fs: d.querySelector('section.sheet').getAttribute('style'), rows: d.querySelectorAll('tbody tr').length }; }, h);
    ok('120단어 — 글자 9.5pt · 120줄', /font-size:9\.5pt/.test(P.fs) && P.rows === 120, JSON.stringify(P));
    fs.writeFileSync(path.join(OUT, 'print120.html'), h);
    const pp = await browser.newPage();
    await pp.setContent(h);
    await pp.screenshot({ path: path.join(OUT, 'print120.png'), fullPage: false });
    const pdf = await pp.pdf({ format: 'A4', preferCSSPageSize: true });
    fs.writeFileSync(path.join(OUT, 'print120.pdf'), pdf);
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    ok('120단어 — A4 여러 장 (표 머리는 쪽마다 되풀이)', pages >= 3, pages + '장');
    await pp.close();
    await ctx.close();
  }

  console.log('\n[6] 숙제로 남기기 · [7] 다음 테스트 범위');
  {
    const { ctx, page } = await mk();
    ctx.on('request', q => { const u = q.url(); if (!/localhost:5500|supabase\.co\/rest\/v1|^data:|^blob:/.test(u)) outside.push(u); });
    writes.n = 0; writes.by = {}; writes.bodies = [];
    const r = await page.evaluate(async ({ TOM }) => {
      wbOpen('wb-c1', ppToday()); await new Promise(r => setTimeout(r, 200));
      const sel = document.querySelector('#m-wb .wb-stu'); sel.value = 'wb-s1'; sel.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 100));
      document.querySelector('#m-wb .wb-fold').click(); await new Promise(r => setTimeout(r, 100));
      const day2 = [...document.querySelectorAll('#m-wb .wb-u')].find(l => /Day 2/.test(l.textContent)); day2.querySelector('.pl-cb').click(); await new Promise(r => setTimeout(r, 100));
      await wbPrint(false); await new Promise(r => setTimeout(r, 300));
      const a = _cache.assignments.filter(x => x.sid === 'wb-s1' && x.wb);
      return { n: a.length, due: a[0] && a[0].due, sch: a[0] && a[0].schedule, wb: a[0] && a[0].wb, title: a[0] && a[0].bookTitle, range: a[0] && a[0].range, type: a[0] && a[0].type, cat: a[0] && a[0].category, printed: window.__wbPrinted || 0 };
    }, { TOM });
    ok("인쇄 + '숙제로 남기기' 켬 → assignments 쓰기 1건 · due = 다음 수업 날 · type textbook · category vocab · wb 칸", writes.by.assignments === 1 && r.n === 1 && r.due === TOM && r.type === 'textbook' && r.cat === 'vocab' && r.wb && r.wb.lessonDate === today && r.wb.count === 7 && r.sch && r.sch.length === 1 && r.sch[0].date === TOM, JSON.stringify({ w: writes.by, r }));
    ok("이름 — '단어장 외우기 · 보기 단어책 Day 1 외 1 · 7개'", r.title === '단어장 외우기' && /Day 1 외 1 · 7개$/.test(r.range || ''), r.range);
    // 같은 날 다시 인쇄 → 줄 수 그대로 · 고른 것이 그대로 (wb 에서 읽는다)
    const r2 = await page.evaluate(async () => {
      closeM('m-wb'); wbOpen('wb-c1', ppToday(), 'wb-s1'); await new Promise(r => setTimeout(r, 200));
      const sum = document.querySelector('#m-wb .wb-sum').innerText;
      await wbPrint(false); await new Promise(r => setTimeout(r, 300));
      return { sum, n: _cache.assignments.filter(x => x.sid === 'wb-s1' && x.wb).length };
    });
    ok('같은 날 다시 열면 지난번 고른 것 그대로(모두 7개) · 다시 인쇄해도 숙제는 한 줄', /모두 7개/.test(r2.sum) && r2.n === 1, JSON.stringify(r2));
    // 끔 → 쓰기 0
    writes.n = 0; writes.by = {};
    await page.evaluate(async () => { const c = document.getElementById('wb-hw'); c.checked = false; c.dispatchEvent(new Event('change')); await wbPrint(false); await new Promise(r => setTimeout(r, 300)); });
    ok("'숙제로 남기기' 끔 → assignments 쓰기 0건 (그 선택을 기억)", !writes.by.assignments && (await page.evaluate(() => localStorage.getItem('pp_wb_hw'))) === '0', JSON.stringify(writes.by));
    // [7] 다음 수업 테스트 범위
    const r3 = await page.evaluate(async ({ TOM }) => {
      const t = ppNextWordTest('wb-s1', TOM);
      const html = wtLineHtml('wb-s1', TOM);
      const parts = JSON.parse(new DOMParser().parseFromString(html, 'text/html').querySelector('.wt-line').dataset.parts);
      // 학생은 체크하지 못한다
      const a = _cache.assignments.find(x => x.sid === 'wb-s1' && x.wb);
      try { await completeSchedDay('wb-s1', a.id, TOM); } catch (e) { }
      const stuDone = !!a.schedule[0].done;
      await wtSave({ sid: 'wb-s1', date: TOM, correct: 5, total: 5, parts, wrong: [] }, '');
      return { label: t && t.label, n: t && t.words.length, parts, stuDone, done: a.schedule[0].done, by: a.schedule[0].doneBy };
    }, { TOM });
    ok('다음 수업 단어 테스트 범위 = 그 단어장의 단원들 (Day 1 · 문법 Unit 1, Day 2 는 빠짐)', r3.n === 7 && /보기 단어책 Day 1/.test(r3.label) && !/Day 2/.test(r3.label) && r3.parts.length === 2, r3.label + ' · ' + r3.n);
    ok('학생은 단어장 숙제를 체크하지 못한다 · 테스트 점수를 저장하면 done (doneBy test)', r3.stuDone === false && r3.done === true && r3.by === 'test', JSON.stringify(r3));
    await ctx.close();
  }

  console.log('\n[2] 저장 직후 안내 줄 · 단어 테스트 줄 · 대시보드');
  {
    const { ctx, page } = await mk({ width: 390, height: 844 });
    const r = await page.evaluate(async ({ D1 }) => {
      const src = String(saveClassLesson);
      wbAfterSaveBar('wb-c1', ppToday()); await new Promise(r => setTimeout(r, 100));
      const b = document.querySelector('#wb-after .wb-open');
      const out = { calls: /wbAfterSaveBar\(classId,date\)/.test(src), txt: b && b.textContent, dis: b && b.disabled };
      const shot = document.getElementById('wb-after').getBoundingClientRect();
      out.inView = shot.right <= window.innerWidth && shot.left >= 0;
      wbAfterSaveBar('wb-c1', D1); await new Promise(r => setTimeout(r, 100));
      const z = document.querySelector('#wb-after .wb-open');
      out.zero = { dis: z && z.disabled, msg: (document.querySelector('#wb-after .wb-zero') || {}).textContent || '' };
      wbAfterSaveBar('wb-c1', ppToday());
      out.wt = !!new DOMParser().parseFromString(wtLineHtml('wb-s1', ppToday()), 'text/html').querySelector('.wt-wb');
      swTab('t-dash'); renderDash(); await new Promise(r => setTimeout(r, 400));
      out.dash = [...document.querySelectorAll('#dash-today .wb-open')].map(x => x.textContent + (x.disabled ? '(흐림)' : ''));
      return out;
    }, { D1 });
    ok("저장 직후 안내 줄 — saveClassLesson 이 부르고 [단어장 뽑기 · 12개]", r.calls && r.txt === '단어장 뽑기 · 12개' && !r.dis && r.inView, JSON.stringify(r));
    ok("단어가 0개인 날은 흐린 단추 + '이 날 나간 단원에 단어가 없어요'", r.zero.dis === true && /이 날 나간 단원에 단어가 없어요/.test(r.zero.msg), JSON.stringify(r.zero));
    ok("수업 기록 창 '단어 테스트' 줄 옆 [단어장] · 대시보드 '오늘 수업'(기록함) 줄에 [단어장]", r.wt && r.dash.length === 1 && r.dash[0] === '단어장', JSON.stringify({ wt: r.wt, dash: r.dash }));
    await page.screenshot({ path: path.join(OUT, 'after_save_390px.png') });
    judge('저장 직후 안내 줄', await page.evaluate(MEASURE, { sel: '#wb-after' }));
    await ctx.close();
  }

  ok('뽑는 동안 가짜 서버 밖으로 나간 요청 0건 (AI·사전·번역 없음)', outside.filter(u => !/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|cdnjs|unpkg/.test(u)).length === 0, outside.slice(0, 3).join(', '));
  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
