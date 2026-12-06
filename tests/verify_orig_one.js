require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/orig-one — 읽은 원서를 한 함수(ppOrigReads)로: 리딩앤 · 종이책 · 수업 · 끝낸 원서 (2026-12-06)
// 가짜 서버만 쓴다. 이름·책은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'origone') : path.join(__dirname, 'shots', 'origone');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const T = ymd(new Date());
const sh = (ds, n) => { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const monOf = ds => { const d = new Date(ds + 'T12:00:00'); return sh(ds, -((d.getDay() + 6) % 7)); };
const MON = monOf(T), SUN = sh(MON, 6);
const L = (id, title, level) => ({ id, type: 'library', title, series: '지어낸 시리즈', level });
const SID = 'oo-s1';
// 10월: 리딩앤 6줄(A 두 날 · B · C · F(9월에도)) · 손으로 4줄(B 같은 날 · G · H · I) · 끝낸 원서만 J · 수업 _book K
// 11월: 다시 읽은 A 만 · 이번 주: 리딩앤 W1 · 손으로 W2
const rd = (id, date, title, bookId, via, extra) => Object.assign({ id, sid: SID, date, title, bookId }, via ? { via, rnLevel: '지어낸 시리즈 L2' } : {}, extra || {});
const D = {
  students: [{ id: SID, name: '지어낸원서', grade: '초4', pin: '0001', fee: 0 }],
  classes: [{ id: 'oo-c1', name: '보기반 원서', active: true, days: ['월', '수'], studentIds: [SID], ortPlan: false, commonMaterials: {} }],
  global_textbooks: [
    L('oo-lA', '지어낸 여우 원서', 'L2'), L('oo-lB', '지어낸 곰 원서', 'L2'), L('oo-lC', '지어낸 새 원서', 'L3'), L('oo-lF', '지어낸 달 원서', 'L1'),
    L('oo-lG', '지어낸 종이 원서', 'L2'), L('oo-lH', '지어낸 바다 원서', 'L2'), L('oo-lI', '지어낸 숲 원서', 'L3'), L('oo-lJ', '지어낸 끝낸 원서', 'L4'), L('oo-lK', '지어낸 수업 원서', 'L1'),
    L('oo-lW1', '지어낸 이번주 원서 하나', 'L2'), L('oo-lW2', '지어낸 이번주 원서 둘', 'L2'),
  ],
  readings: [
    rd('r1', '2026-10-01', '지어낸 여우 원서', 'oo-lA', 'readingn', { words: 300, stagesDone: 5 }),
    rd('r2', '2026-10-10', '지어낸 여우 원서', 'oo-lA', 'readingn', { words: 300, stagesDone: 5 }),
    rd('r3', '2026-10-02', '지어낸 곰 원서', 'oo-lB', 'readingn', { words: 200 }),
    rd('r4', '2026-10-03', '지어낸 새 원서', 'oo-lC', 'readingn', { words: 100 }),
    rd('r5', '2026-09-20', '지어낸 달 원서', 'oo-lF', 'readingn'),
    rd('r6', '2026-10-12', '지어낸 달 원서', 'oo-lF', 'readingn'),
    rd('h1', '2026-10-02', '지어낸 곰 원서!', ''),                 // 같은 날 같은 책 — 손으로 (제목 구두점만 다름)
    rd('h2', '2026-10-06', '지어낸 종이 원서', 'oo-lG'), rd('h3', '2026-10-07', '지어낸 바다 원서', 'oo-lH'), rd('h4', '2026-10-08', '지어낸 숲 원서', 'oo-lI'),
    rd('r7', '2027-02-05', '지어낸 여우 원서', 'oo-lA', 'readingn'),
    rd('w1', T, '지어낸 이번주 원서 하나', 'oo-lW1', 'readingn', { words: 150 }), rd('w2', MON, '지어낸 이번주 원서 둘', 'oo-lW2'),
  ],
  textbooks: [{ id: 'tbJ', sid: SID, title: '지어낸 끝낸 원서', type: '원서', bookId: 'oo-lJ', completed: true, completedDate: '2026-10-09' },
    { id: 'tbA', sid: SID, title: '지어낸 여우 원서', type: '원서', bookId: 'oo-lA', completed: true, completedDate: '2026-10-15' }],
  lessons: [{ id: 'oo-l1', sid: SID, classId: 'oo-c1', date: '2026-10-11', att: 'normal', materials: { _book: { book: '지어낸 수업 원서', bookId: 'oo-lK', unit: '' } } }],
  logs: [{ id: 'oo-g1', sid: SID, date: '2026-10-06', bookTitle: '지어낸 종이 원서', photoUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }],
  assignments: [], tests: [], vocab_cards: [], library: [], notices: [], homeworks: [], messages: [], counsels: [],
};
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = D[tb] || [];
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
  await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); } catch (e) { } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await page.route('**/rest/v1/**', serve);
  await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
  await wait(1500);
  await page.evaluate(() => { window.__printed = []; window.open = () => ({ document: { open() { }, write(h) { window.__printed.push(h); }, close() { } }, focus() { }, print() { } }); });

  console.log('\n[1] ppOrigReads');
  const r1 = await page.evaluate(SID => {
    const rows = ppOrigReads(SID, { from: '2026-10-01', to: '2026-10-31' });
    const c = ppOrigCount(rows);
    const b = rows.filter(r => r.date === '2026-10-02');
    const f = rows.find(r => r.title === '지어낸 달 원서'), a = rows.find(r => r.title === '지어낸 여우 원서');
    const lib = _cache.library.find(x => x.id === 'oo-lC'); const old = lib.title; lib.title = '지어낸 새 원서 고친 이름';
    const renamed = ppOrigReads(SID, { from: '2026-10-03', to: '2026-10-03' })[0].title; lib.title = old;
    return { reads: c.reads, books: c.books, first: c.first, again: c.again, b: b.length, bSrc: b[0] && [...b[0].srcs].sort().join(','), fFirst: f && f.first, aTimes: a && a.times, aFirst: a && a.first,
      srcs: [...new Set(rows.map(r => r.src))].sort().join(','), renamed, j: !!rows.find(r => r.title === '지어낸 끝낸 원서' && r.src === 'done'), k: !!rows.find(r => r.title === '지어낸 수업 원서' && r.src === 'lesson'),
      nov: ppOrigCount(ppOrigReads(SID, { from: '2027-02-01', to: '2027-02-28' })) };
  }, SID);
  ok('10월: 10회 · 9권 (손으로 센 값) · 처음 8권 · 다시 1권(9월에 읽은 책)', r1.reads === 10 && r1.books === 9 && r1.first === 8 && r1.again === 1, JSON.stringify(r1));
  ok('같은 날 같은 책(리딩앤 + 손으로, 제목 구두점만 다름)은 한 줄 — 두 출처', r1.b === 1 && r1.bSrc === 'hand,readingn', r1.bSrc);
  ok('같은 책을 두 날에 → 2회 · first 가 맞다 (여우 처음 · 달 다시)', r1.aTimes === 2 && r1.aFirst === true && r1.fFirst === false, '');
  ok("출처 넷 — 리딩앤 · 손 · 수업(_book) · 끝낸 원서만", r1.srcs === 'done,hand,lesson,readingn' && r1.j && r1.k, r1.srcs);
  ok('원서 DB 줄의 제목을 바꾸면 돌려주는 제목이 바뀐다', r1.renamed === '지어낸 새 원서 고친 이름', r1.renamed);
  ok('다시 읽은 책만 있는 달(2027-02)도 0권이 아니다', r1.nov.books === 1 && r1.nov.again === 1, JSON.stringify(r1.nov));

  console.log('\n[2] 학생 패널 — 요약 · 리딩로그 · 책 탭');
  await page.evaluate(async SID => { swTab('t-stu'); await new Promise(r => setTimeout(r, 300)); selStu(SID, document.querySelector('#stu-grid .sc')); await new Promise(r => setTimeout(r, 700)); }, SID);
  const sum = await page.evaluate(SID => {
    renderSpSummary(SID, 'custom', '2026-10-01', '2026-10-31');
    const el = document.getElementById('sp-summary');
    const stat = [...el.querySelectorAll('.pl-stat')].find(x => /원서/.test(x.querySelector('.pl-stat-l').textContent));
    const sec = [...el.querySelectorAll('.pl-sec')].find(x => /원서 진도/.test(x.querySelector('.pl-sec-t').textContent));
    return { stat: stat && stat.querySelector('.pl-num').textContent, rows: sec ? sec.querySelectorAll('.sp-orig-row').length : 0, txt: sec ? sec.innerText : '', aux: sec ? sec.querySelector('.pl-sec-aux').textContent : '' };
  }, SID);
  ok("요약의 원서 진도 — 손으로 넣은 책과 리딩앤 책이 한 목록 · '원서 진도 기록 없음' 없음 · 숫자 띠 권 수 = 목록의 책 수", sum.stat === '9' && sum.rows === 9 && /지어낸 종이 원서/.test(sum.txt) && /지어낸 새 원서/.test(sum.txt) && !/원서 진도 기록 없음/.test(sum.txt) && /9권 · 10회/.test(sum.aux) && /2회/.test(sum.txt), JSON.stringify({ stat: sum.stat, rows: sum.rows, aux: sum.aux }));
  const secEl = await page.$('#sp-summary'); if (secEl) await secEl.screenshot({ path: path.join(OUT, 'summary.png') });
  judge('요약의 원서 진도', await page.evaluate(MEASURE, { sel: '#sp-summary .sp-sec:has(.sp-orig-row)' }));
  const rl = await page.evaluate(async () => { swSpTab('sp-rdlog-tab'); await new Promise(r => setTimeout(r, 300)); const el = document.getElementById('sp-rdlog');
    const rows = [...el.querySelectorAll('.sp-rn-row')].map(r => ({ d: r.querySelector('.sp-rn-d').textContent, src: (r.querySelector('.sp-rn-src') || {}).textContent, ph: !!r.querySelector('.sp-rn-ph') }));
    return { bad: /리딩앤 기록/.test(el.innerText), head: (el.querySelector('.sp-rn .pl-sec-t') || {}).textContent, srcs: [...new Set(rows.map(r => r.src))], n: rows.length, ph: rows.filter(r => r.ph).length }; });
  ok("리딩로그 탭 — '리딩앤 기록' 글자 0 · '읽은 원서' 묶음에 두 출처의 줄이 섞여 · 사진 단추", !rl.bad && rl.head === '읽은 원서' && rl.srcs.includes('리딩앤') && rl.srcs.includes('종이책') && rl.n >= 12 && rl.ph >= 1, JSON.stringify(rl));
  const rlOrder = await page.evaluate(() => { const rows = ppOrigReads('oo-s1'); return rows.every((r, i) => !i || String(rows[i - 1].date) >= String(r.date)); });
  ok('읽은 원서 줄은 날짜순(최근 위)으로 출처가 섞여 있다', rlOrder, '');
  judge('리딩로그 탭 읽은 원서', await page.evaluate(MEASURE, { sel: '#sp-rdlog .sp-rn' }));
  const bk = await page.evaluate(async () => { swSpTab('sp-reading'); await new Promise(r => setTimeout(r, 300)); const el = document.getElementById('sp-books');
    const heads = [...el.querySelectorAll('.pl-sec-t')].map(h => h.textContent);
    const tbl = el.querySelector('.sp-orig-tbl');
    const lv = tbl ? [...tbl.querySelectorAll('tbody tr')].map(tr => tr.children[2].textContent) : [];
    return { heads, lv, n: lv.length }; });
  ok("책 탭 — '끝낸 원서' 표가 따로 없고 '읽은 원서' 한 표 · 레벨 칸이 채워져 있다", !bk.heads.includes('끝낸 원서') && bk.heads.includes('읽은 원서') && bk.n === 11 && bk.lv.every(x => x), JSON.stringify(bk));
  const bkEl = await page.$('#sp-books'); if (bkEl) await bkEl.screenshot({ path: path.join(OUT, 'books.png') });
  judge('책 탭 읽은 원서 표', await page.evaluate(MEASURE, { sel: '#sp-books .sp-orig-tbl' }));

  console.log('\n[3] 화면마다 같은 수');
  const rep = async m => { await page.evaluate(async ({ SID, m }) => { window.__printed = []; await printReport(SID, m); await new Promise(r => setTimeout(r, 300)); }, { SID, m }); return page.evaluate(() => window.__printed[0] || ''); };
  const oct = await rep('2026-10'), nov = await rep('2027-02');
  // 학습 리포트 숫자 띠 '읽은 원서' 칸 (2026-12-06 feat/report-brand 뒤 모양)
  const nOf = h => { const m = /<b>(\d+)<small>권<\/small><\/b><span>읽은 원서<\/span>/.exec(h); return m ? +m[1] : -1; };
  ok("학습 리포트 '읽은 원서' — 10월 9 · 처음 8권, 다시 1권 / 2027년 2월(다시 읽은 책만) 1", nOf(oct) === 9 && /처음 8권, 다시 1권/.test(oct) && nOf(nov) === 1, nOf(oct) + ' / ' + nOf(nov));
  const sumN = async (a, b) => page.evaluate(({ SID, a, b }) => { renderSpSummary(SID, 'custom', a, b); const st = [...document.querySelectorAll('#sp-summary .pl-stat')].find(x => /원서/.test(x.querySelector('.pl-stat-l').textContent)); return +st.querySelector('.pl-num').textContent; }, { SID, a, b });
  const wp = await page.evaluate(async () => { wpOpen('oo-c1'); _wpSet('from', '2026-10-08'); _WP.tab = 'back'; wpPaint(); await new Promise(r => setTimeout(r, 200)); const v = document.getElementById('wp-view').innerText; closeM('m-wp'); const m = /읽은 원서\s*(\d+)권/.exec(v); return m ? +m[1] : -1; });
  const sWeek = await sumN('2026-10-01', '2026-10-07');
  const par = await page.evaluate(async SID => { const h = ppParentWeekBooks(SID); return h; }, SID);
  const sThis = await sumN(MON, SUN);
  const parN = (par.match(/지어낸 이번주 원서/g) || []).length;
  ok('같은 기간이면 네 곳의 수가 같다 — 리포트(10월) = 요약(10월) · 플래너 뒷면(10/1~7) = 요약(10/1~7) · 학부모 이번 주 = 요약(이번 주)',
    nOf(oct) === await sumN('2026-10-01', '2026-10-31') && wp === sWeek && wp === 5 && parN === sThis && sThis === 2, JSON.stringify({ rep: nOf(oct), wp, sWeek, parN, sThis }));

  // (fix/polish-1206) 단계 하나 — ppOrigStage
  const stg = await page.evaluate(() => {
    const o = { ort: ppOrigStage({ rnLevel: 'ORT: BCK Level 2' }), ortp: ppOrigStage({ rnLevel: 'ORT: BCK Level 1+' }), ar: ppOrigStage({ arLevel: '2.6', level: 'More Stories B' }), grp: ppOrigStage({ level: 'First Sentences', series: 'Made Up' }), num: ppOrigStage({ level: '3', series: 'Oxford Reading Tree' }) };
    // 같은 책의 다른 날 기록에 리딩앤 단계가 있으면 그것을 쓴다
    const keep = _cache.readings; _cache.readings = keep.concat([{ id: 'st-1', sid: 'st-zz', date: '2026-10-02', title: 'Fake Stage Book' }, { id: 'st-2', sid: 'st-zz', date: '2026-10-05', title: 'Fake Stage Book', via: 'readingn', rnLevel: 'ORT: BCK Level 2' }]);
    o.both = ppOrigReads('st-zz').map(r => r.stage); _cache.readings = keep;
    return o;
  });
  ok("단계 — 'ORT: BCK Level 2' → 'ORT 2' · '1+' → 'ORT 1+' · AR 2.6 → 'AR 2.6' · 묶음 이름만 있으면 빈 글 · 숫자 level 은 시리즈 머리글자 'ORT 3'",
    stg.ort === 'ORT 2' && stg.ortp === 'ORT 1+' && stg.ar === 'AR 2.6' && stg.grp === '' && stg.num === 'ORT 3', JSON.stringify(stg));
  ok('리딩앤 단계가 없는 날의 줄도 같은 책 다른 날의 리딩앤 단계를 쓴다', stg.both.length === 2 && stg.both.every(x => x === 'ORT 2'), JSON.stringify(stg.both));

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
