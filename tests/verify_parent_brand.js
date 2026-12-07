require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/parent-brand — 학부모 화면을 학습 리포트와 같은 말투와 꼴로 (2026-12-07). 오늘은 2026-12-08(화) 로 고정.
// 가짜 서버만 쓴다. 이름 · 책 · 글은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'parentbrand') : path.join(__dirname, 'shots', 'parentbrand');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const TODAY = '2026-12-08';
const pad = n => String(n).padStart(2, '0');
const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}\u{1F000}-\u{1F2FF}]/u;
const days = (a, b) => { const o = []; for (let d = new Date(a + 'T12:00:00'); d <= new Date(b + 'T12:00:00'); d.setDate(d.getDate() + 1)) o.push(d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())); return o; };
const NOTICE = '🎄 12월 25일 금요일은 수업을 쉽니다 ✅ 숙제는 평소처럼 해 주세요 👍';
const D = {
  students: [{ id: 'pq-s1', name: '지어낸하람', grade: '초4', school: '지어낸초', pin: '0001', fee: 0 }],
  classes: [{ id: 'pq-c1', name: '보기반 학부모', active: true, days: ['화', '목'], studentIds: ['pq-s1'], crossSkip: false, commonMaterials: {} }],
  global_textbooks: [],
  assignments: [
    { id: 'pq-a1', sid: 'pq-s1', category: 'recur', type: 'recur', bookTitle: '지어낸 매일 읽기', recurRule: 'daily', classId: 'pq-c1', date: '2026-12-01', due: '2026-12-12',
      schedule: days('2026-12-01', '2026-12-12').map((d, i) => Object.assign({ date: d, book: '지어낸 매일 읽기', unit: 'Day ' + (i + 1) }, d < '2026-12-04' ? { done: true, doneBy: 'student' } : {})) },
  ],
  lessons: [
    { id: 'pq-l1', sid: 'pq-s1', classId: 'pq-c1', date: '2026-12-04', att: 'normal', materials: { reading: { book: '지어낸 읽기 교재', unit: 'Unit 3' } }, cmt: '지어낸 코멘트', polishedCmt: '오늘은 지어낸 이야기를 끝까지 읽었습니다.' },
    { id: 'pq-l2', sid: 'pq-s1', classId: 'pq-c1', date: '2026-12-02', att: 'normal', materials: { reading: { book: '지어낸 읽기 교재', unit: 'Unit 2' } } },
    { id: 'pq-l3', sid: 'pq-s1', classId: 'pq-c1', date: '2026-11-27', att: 'normal', materials: { grammar: { book: '지어낸 문법 교재', unit: 'Unit 1' } } },
  ],
  tests: [{ id: 'pq-t1', sid: 'pq-s1', date: '2026-12-04', vocabCorrect: 18, vocabTotal: 20, grammarCorrect: 0, grammarTotal: 0 }, { id: 'pq-t2', sid: 'pq-s1', date: '2026-11-27', vocabCorrect: 16, vocabTotal: 20, grammarCorrect: 0, grammarTotal: 0 }],
  readings: Array.from({ length: 9 }, (_, i) => ({ id: 'pq-r' + i, sid: 'pq-s1', date: i < 5 ? '2026-12-07' : '2026-12-08', title: '지어낸 그림책 ' + pad(i + 1), via: 'hand' })),
  notices: [{ id: 'pq-n1', active: true, text: NOTICE, date: '2026-12-01' }],
  reports: [{ id: 'pq-rp1', sid: 'pq-s1', month: '2026-11', status: 'sent', final: '이번 달 지어낸 선생님 글입니다.\n\n두 번째 문단입니다.' }],
  logs: [], vocab_cards: [], library: [], homeworks: [], textbooks: [], messages: [], counsels: [],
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
// 화면 한 판 — 그림 문자 · 그림자 · 누름 자리 · 넘침
const SCAN = () => {
  const root = document.getElementById('s-parent');
  const vis = e => { const b = e.getBoundingClientRect(); if (!(b.width > 0 && b.height > 0)) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const all = [...root.querySelectorAll('*')].filter(vis);
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}\u{1F000}-\u{1F2FF}]/u;
  const txt = root.innerText;
  const shadow = all.filter(e => getComputedStyle(e).boxShadow !== 'none').map(e => e.className).slice(0, 4);
  const small = all.filter(e => e.matches('button,a[href],select,summary,[role=button]')).filter(e => { const b = e.getBoundingClientRect(); return b.height < 44 || b.width < 44; })
    .map(e => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 14) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  return { emo: (txt.match(new RegExp(EMO.source, 'gu')) || []).join(''), shadow, small, over: document.documentElement.scrollWidth > window.innerWidth + 1 };
};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, locale: 'ko-KR' });
  await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'parent', sid: 'pq-s1' })); } catch (e) { } });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00+09:00'));
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  page.on('dialog', d => d.dismiss().catch(() => { }));
  await page.route('**/rest/v1/**', serve);
  await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => { try { return document.getElementById('s-parent').classList.contains('active') && document.querySelectorAll('#pp-body .card').length > 0; } catch (e) { return false; } }, null, { timeout: 60000 }).catch(() => { });
  await new Promise(r => setTimeout(r, 1200));
  await page.evaluate(() => { try { showParentNoticeBanner(); } catch (e) { } });
  ok('학부모 화면이 열렸다 (오늘 2026-12-08)', await page.evaluate(() => document.getElementById('s-parent').classList.contains('active') && ppToday() === '2026-12-08'));

  console.log('\n[1] 수업 탭');
  let r = await page.evaluate(() => {
    const fam = e => e ? getComputedStyle(e).fontFamily : '';
    const n = document.querySelector('#s-parent .pp-brand-n'), t = document.querySelector('#s-parent .pp-brand-t');
    const cts = [...document.querySelectorAll('#pp-body .pp-tab[data-pptab="les"] .ct, #pp-body .pp-tab[data-pptab="les"] .pp-sec-t')].filter(e => e.offsetParent);
    return { brand: n && n.textContent, tag: t && t.textContent, bfam: fam(n), bcol: n ? getComputedStyle(n).color : '', line: n ? getComputedStyle(n.parentElement).borderBottomColor : '',
      cts: cts.map(e => e.textContent.trim()), ctFam: cts.map(fam), ctCol: cts.map(e => getComputedStyle(e).color),
      banner: (document.getElementById('parent-notice-text') || {}).textContent || '', notice: (_cache.notices || [])[0].text };
  });
  ok("맨 위 작은 머리 — '직결영어'(명조) · '배운 것이 바로 쓰이는 영어' · 아래 메인 컬러 선", r.brand === '직결영어' && r.tag === '배운 것이 바로 쓰이는 영어' && /Noto Serif KR/.test(r.bfam) && r.bcol === 'rgb(0, 112, 79)' && r.line === 'rgb(0, 112, 79)', JSON.stringify({ f: r.bfam, c: r.bcol, l: r.line }));
  ok('묶음 제목(숙제 · 최근 수업 · 이번 달 현황 · 이전 수업 기록 …)은 명조 · 메인 컬러', r.cts.length >= 4 && r.ctFam.every(f => /Noto Serif KR/.test(f)) && r.ctCol.every(c => c === 'rgb(0, 112, 79)') && r.cts.some(t => /^숙제/.test(t)) && r.cts.some(t => /^이전 수업/.test(t)), JSON.stringify(r.cts));
  ok('공지 — 화면에는 그림 문자 0 · 공지 자료는 그대로', r.banner && !EMO.test(r.banner) && /12월 25일 금요일은 수업을 쉽니다/.test(r.banner) && r.notice === NOTICE, r.banner);
  r = await page.evaluate(() => {
    const s = DB.stus().find(x => x.id === 'pq-s1');
    const les = DB.less().filter(l => l.sid === 'pq-s1');
    const mo = ppToday().slice(0, 7);
    const want = [les.filter(l => l.date && l.date.startsWith(mo) && l.att !== 'absent').length + '회',
      (ppAvgPct(DB.tsts().filter(t => t.sid === 'pq-s1' && ((typeof ppTestKindOf !== 'function') || ppTestKindOf(t) === 'inhouse')), 'vocab')) + '점', DB.allRds('pq-s1').length + '권'];
    const cells = [...document.querySelectorAll('#pp-body .pp-hero2 .pp-nums > div')].map(d => ({ b: d.querySelector('b').textContent, l: d.querySelector('span').textContent, fam: getComputedStyle(d.querySelector('b')).fontFamily, bg: getComputedStyle(d).backgroundColor, bl: getComputedStyle(d).borderLeftWidth }));
    return { want, cells };
  });
  ok("숫자 칸 — '수업 · 평균 점수 · 읽은 책 누적' 값이 같은 계산 그대로 · 숫자는 Libre Caslon Text · 상자 없음 · 세로 가는 선", r.cells.length === 3 && r.cells.map(c => c.b).join('|') === r.want.join('|') && r.cells.map(c => c.l).join(',') === '수업,평균 점수,읽은 책 누적' && r.cells.every(c => /Libre Caslon Text/.test(c.fam) && /rgba\(0, 0, 0, 0\)|transparent/.test(c.bg)) && r.cells[1].bl === '1px', JSON.stringify(r));
  r = await page.evaluate(() => {
    const tx = sel => ((document.querySelector(sel) || {}).innerText || '').replace(/\s+/g, ' ');
    const cards = [...document.querySelectorAll('#pp-body .pp-tab[data-pptab="les"] .card')].map(c => c.innerText.replace(/\s+/g, ' '));
    const hw = cards.find(t => /^숙제/.test(t)) || '';
    const recent = cards.find(t => /^최근 수업/.test(t)) || '';
    const pcmt = document.querySelector('#pp-body .pcmt-txt');
    const pl = tx('#pl-wrap');
    return { hw, recent, pl, pf: pcmt ? getComputedStyle(pcmt).fontFamily : '', plh: pcmt ? parseFloat(getComputedStyle(pcmt).lineHeight) / parseFloat(getComputedStyle(pcmt).fontSize) : 0,
      pbg: pcmt ? getComputedStyle(pcmt.parentElement).backgroundColor : '', pbt: pcmt ? getComputedStyle(pcmt.parentElement).borderTopWidth : '' };
  });
  ok('숙제 줄 · 밀린 숙제 — 자료가 같으면 글이 같다 (지어낸 매일 읽기 · Day 8 · 밀린 숙제 · n일 밀림)', /오늘 숙제 0\/1/.test(r.hw) && /지어낸 매일 읽기/.test(r.hw) && /Day 8/.test(r.hw) && /밀린 숙제/.test(r.hw) && /일 밀림/.test(r.hw), r.hw.slice(0, 160));
  ok("최근 수업 — 교재 · 코멘트 글 그대로 · [확인했습니다] (그림 문자 없이)", /지어낸 읽기 교재/.test(r.recent) && /오늘은 지어낸 이야기를 끝까지 읽었습니다\./.test(r.recent) && /확인했습니다/.test(r.recent), r.recent.slice(0, 160));
  ok('선생님 코멘트는 명조 본문 · 줄 간격 1.8 · 상자 없이 위아래 가는 선', /Noto Serif KR/.test(r.pf) && Math.abs(r.plh - 1.8) < 0.05 && /rgba\(0, 0, 0, 0\)|transparent/.test(r.pbg) && r.pbt === '1px', JSON.stringify({ f: r.pf, lh: r.plh, bg: r.pbg }));
  ok('이전 수업 기록 — 날짜 · 교재 글 그대로', /이전 수업/.test(r.pl) && /지어낸 문법 교재/.test(r.pl) && /2026년 11월/.test(r.pl), r.pl.slice(0, 120));
  r = await page.evaluate(async () => {
    const fold = document.querySelector('#pp-body details.pp-fold'); if (fold) fold.open = true;
    await new Promise(r => setTimeout(r, 100));
    const box = document.querySelector('#pp-body .pp-wk-books'); if (!box) return { no: 1 };
    const b = box.querySelector('.pp-wk-more'); const rest = box.querySelector('.pp-wk-rest');
    const st = { before: box.innerText.replace(/\s+/g, ' '), hidden0: rest.hidden, t0: b.textContent };
    b.click(); st.open = !rest.hidden && /지어낸 그림책 09/.test(box.innerText) && b.textContent === '접기' && b.getAttribute('aria-expanded') === 'true';
    b.click(); st.closed = rest.hidden && b.textContent === st.t0;
    return st;
  });
  ok("'이번 주에 읽은 책' — '외 3권' 을 누르면 나머지 제목이 모두 펼쳐지고, 다시 누르면 접힌다", r.hidden0 && r.t0 === '외 3권' && r.open && r.closed, JSON.stringify(r));
  let sc = await page.evaluate(SCAN);
  ok('수업 탭 — 그림 문자 0 (그림 문자가 든 공지가 있어도) · box-shadow 0 · 390px 가로 넘침 0 · 44px 미만 누름 자리 0', !sc.emo && !sc.shadow.length && !sc.over && !sc.small.length, JSON.stringify(sc));
  await page.screenshot({ path: path.join(OUT, 'parent_les_390.png'), fullPage: true });

  console.log('\n[2] 성장 탭');
  await page.evaluate(() => { const b = document.querySelector('#s-parent [data-ppnav="score"]'); if (b) b.click(); });
  await new Promise(r => setTimeout(r, 400));
  r = await page.evaluate(() => {
    const cts = [...document.querySelectorAll('#pp-body .pp-tab[data-pptab="score"] .ct')].filter(e => e.offsetParent);
    const big = document.querySelector('#pp-body .pp-num-big');
    return { cts: cts.map(e => e.textContent.trim()), fam: cts.map(e => getComputedStyle(e).fontFamily), big: big ? big.textContent : '', bigFam: big ? getComputedStyle(big).fontFamily : '' };
  });
  ok("묶음 제목(최근 테스트 · 성장 기록 …) 명조 · 최근 단어 테스트 숫자 '90%' 는 Libre Caslon Text", r.cts.length >= 1 && r.fam.every(f => /Noto Serif KR/.test(f)) && r.big === '90%' && /Libre Caslon Text/.test(r.bigFam), JSON.stringify(r));
  sc = await page.evaluate(SCAN);
  ok('성장 탭 — 그림 문자 0 · box-shadow 0 · 390px 넘침 0 · 44px 미만 누름 자리 0', !sc.emo && !sc.shadow.length && !sc.over && !sc.small.length, JSON.stringify(sc));
  await page.screenshot({ path: path.join(OUT, 'parent_score_390.png'), fullPage: true });

  console.log('\n[3] 리포트 인쇄 · 공유는 그대로');
  r = await page.evaluate(async () => {
    window.__w = []; window.open = () => { const w = { html: '', prints: 0, document: { open() { }, write(h) { w.html += h; }, close() { } }, focus() { }, print() { w.prints++; } }; window.__w.push(w); return w; };
    await printReport('pq-s1', '2026-11');
    const w = window.__w[0] || {};
    let shared = false, shareErr = ''; try { navigator.share = async () => { shared = true; }; await shareParentUpdate(); } catch (e) { shareErr = String(e && e.message || e); }
    return { len: (w.html || '').length, prints: w.prints || 0, brand: /<div class="brand">직결영어/.test(w.html || ''), editable: /contenteditable/.test(w.html || ''), shared, shareErr };
  });
  ok('[이 달 리포트 인쇄] — 직결영어 리포트 · print 한 번', r.len > 1000 && r.prints === 1 && r.brand && !r.editable, JSON.stringify(r));
  ok('[공유] 가 돈다 (오류 없이)', !r.shareErr, 'navigator.share 불림: ' + r.shared + (r.shareErr ? ' · ' + r.shareErr : ''));
  ok('PP_WHATSNEW 한 줄', await page.evaluate(() => typeof PP_WHATSNEW !== 'undefined' && PP_WHATSNEW.some(x => x.title === '학부모 화면 — 학습 리포트와 같은 직결영어 모양(그림 문자 없이, 선생님 글은 명조로)')), '');

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
