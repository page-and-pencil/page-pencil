require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/week-planner — 주간 플래너: 앞면 이번 주 할 일 · 뒷면 지난주 돌아보기 · 고치기 · 한 쪽 맞춤 · 체크 입력 (2026-12-06)
// 가짜 서버만 쓴다. 이름·교재는 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'planner') : path.join(__dirname, 'shots', 'planner');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const T = ymd(new Date());
const sh = (ds, d) => { const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + d); return ymd(x); };
const DOWS = ['일', '월', '화', '수', '목', '금', '토'];
const dow = ds => DOWS[new Date(ds + 'T12:00:00').getDay()];
// 반 가 — 수업일 셋(T+2·T+4·T+5 의 요일). 지난주의 수업일은 T-5·T-3·T-2
const DAYS = [dow(sh(T, 2)), dow(sh(T, 4)), dow(sh(T, 5))];
const isCls = ds => DAYS.includes(dow(ds));
const KEYS = Array.from({ length: 40 }, (_, i) => 'Day ' + (i + 1));
const words = k => [{ word: 'w' + k.replace(/\D/g, ''), ko: '뜻' }];
// 숙제로 도는 단어책 — T-6 부터 수업 없는 날마다 Day 6 …
const VSCHED = []; { let ds = sh(T, -6), i = 5; while (ds <= sh(T, 20)) { if (!isCls(ds)) { VSCHED.push({ date: ds, book: '보기 숙제 단어책', unit: KEYS[i] }); i++; } ds = sh(ds, 1); } }
// 클래스5 — 이틀마다 (지난 줄은 클래스5 가 끝냄)
const C5 = []; for (let d = -6; d <= 10; d += 2) { const ds = sh(T, d); C5.push(Object.assign({ date: ds, book: 'Reading Sketch 3', unit: 'Unit ' + pad(9 + (d + 6) / 2) + ' Help Me, Doctor!' }, ds < T ? { done: true, doneBy: 'class5' } : {})); }
const GU = Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['Unit ' + (i + 1), [{ word: 'g' + i, ko: '어' }]]));
const mkBook = (id, title, cat) => ({ id, type: 'textbook', title, category: cat, units: GU });
// 반 다 — 날마다 수업(네 권) · 숙제 네 줄 (한 쪽 맞춤 검사)
const ALL = DOWS.slice();
const FSCHED = n => Array.from({ length: 16 }, (_, i) => ({ date: sh(T, i + 1), book: n === 1 ? 'Reading Sketch 3' : '보기 꽉찬 책 ' + n, unit: 'Unit ' + pad(i + 1) + (n === 1 ? ' Help Me, Doctor!' : '') }));
const SNAP = {
  students: [{ id: 'wp-s1', name: '김하람', grade: '초3', pin: '0101', fee: 0 }, { id: 'wp-s2', name: '이도윤', grade: '초3', pin: '0102', fee: 0 }, { id: 'wp-s3', name: '박서아', grade: '초3', pin: '0103', fee: 0 }, { id: 'wp-s4', name: '최리안', grade: '초2', pin: '0104', fee: 0 }],
  classes: [
    { id: 'wp-c1', name: '보기반 가', active: true, days: DAYS.slice(), timeStart: '17:10', studentIds: ['wp-s1'], crossSkip: false, autoHw: false,
      commonMaterials: { vocab: { book: '보기 숙제 단어책', unit: 'Day 1', bookId: 'wp-tb1', run: 'hw' }, grammar: { book: '보기 어법 1', unit: 'Unit 1', bookId: 'wp-tb2' } } },
    { id: 'wp-c2', name: '보기반 나', active: true, days: DAYS.slice(), timeStart: '16:00', studentIds: ['wp-s2', 'wp-s3'], crossSkip: false, autoHw: false,
      commonMaterials: { grammar: { book: '보기 어법 1', unit: 'Unit 1', bookId: 'wp-tb2' } } },
    { id: 'wp-c3', name: '보기반 다', active: true, days: ALL, timeStart: '15:00', studentIds: ['wp-s4'], crossSkip: false, autoHw: false,
      commonMaterials: { vocab: { book: '보기 꽉찬 어휘', unit: 'Unit 1', bookId: 'wp-tf1' }, grammar: { book: '보기 꽉찬 어법', unit: 'Unit 1', bookId: 'wp-tf2' }, reading: { book: '보기 꽉찬 리딩', unit: 'Unit 1', bookId: 'wp-tf3' }, writing: { book: '보기 꽉찬 라이팅', unit: 'Unit 1', bookId: 'wp-tf4' }, listening: { book: '보기 꽉찬 리스닝', unit: 'Unit 1', bookId: 'wp-tf5' } } },
  ],
  global_textbooks: [
    { id: 'wp-tb1', type: 'textbook', title: '보기 숙제 단어책', category: '어휘', unitOrder: KEYS, units: Object.fromEntries(KEYS.map(k => [k, words(k)])) },
    mkBook('wp-tb2', '보기 어법 1', '어법'),
    mkBook('wp-tf1', '보기 꽉찬 어휘', '어휘'), mkBook('wp-tf2', '보기 꽉찬 어법', '어법'), mkBook('wp-tf3', '보기 꽉찬 리딩', '리딩'), mkBook('wp-tf4', '보기 꽉찬 라이팅', '라이팅'), mkBook('wp-tf5', '보기 꽉찬 리스닝', '리스닝'),
  ],
  lessons: [
    { id: 'wp-l1', sid: 'wp-s1', classId: 'wp-c1', date: sh(T, -5), att: 'normal', cmt: '', materials: { grammar: { book: '보기 어법 1', unit: 'Unit 1, Unit 2', bookId: 'wp-tb2' } } },
    { id: 'wp-l2', sid: 'wp-s1', classId: 'wp-c1', date: sh(T, -3), att: 'normal', cmt: '', materials: { grammar: { book: '보기 어법 1', unit: 'Unit 3', bookId: 'wp-tb2' } } },
  ],
  assignments: [
    { id: 'wp-a1', sid: 'wp-s1', category: 'recur', type: 'textbook', bookId: 'wp-tb1', bookTitle: '보기 숙제 단어책', recurRule: 'noclass', auto: false,
      classId: 'wp-c1', date: VSCHED[0].date, due: VSCHED[VSCHED.length - 1].date, schedule: VSCHED },
    { id: 'wp-a2', sid: 'wp-s1', category: 'class5', type: 'textbook', bookTitle: '클래스5', classId: 'wp-c1', date: C5[0].date, due: C5[C5.length - 1].date, schedule: C5 },
    ...[1, 2, 3, 4].map(n => ({ id: 'wp-f' + n, sid: 'wp-s4', category: 'recur', type: 'textbook', bookTitle: '보기 꽉찬 책 ' + n, auto: false, classId: 'wp-c3', date: sh(T, 1), due: sh(T, 16), schedule: FSCHED(n) })),
  ],
  readings: [{ id: 'wp-r1', sid: 'wp-s1', date: sh(T, -4), title: 'A Made-up Reader' }],
  tests: [], logs: [], vocab_cards: [], library: [], notices: [{ id: 'n-wp1', text: '보기 휴강 안내 — 지어낸 공지', date: T, active: true, from: sh(T, 3), until: sh(T, 10) }],
  homeworks: [], textbooks: [], messages: [], counsels: [],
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
  const outside = [];
  const mk = async (vp) => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); localStorage.setItem('pp_pgView', 'cal'); } catch (e) { } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    page.on('dialog', d => d.dismiss().catch(() => { }));
    page.on('request', r => { const u = r.url(); if (page.__watch && !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u) && !/\/rest\/v1\//.test(u) && !/^data:|^blob:/.test(u)) outside.push(u); });
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
    await wait(1500);
    // 인쇄 창은 가짜 — 쓴 HTML 을 받아 둔다
    await page.evaluate(() => { window.__printed = []; window.open = () => ({ document: { open() { }, write(h) { window.__printed.push(h); }, close() { } }, focus() { }, print() { } }); });
    return { ctx, page };
  };
  const open = (page, cid, sid) => page.evaluate(async ({ cid, sid }) => { swTab('t-dash'); wpOpen(cid, sid); await new Promise(r => setTimeout(r, 400)); }, { cid, sid });
  const printed = page => page.evaluate(() => window.__printed[window.__printed.length - 1] || '');

  console.log('\n[1] 처음 값 — 내일부터 7일 · 수업 줄은 진도 캘린더의 그날 창과 같다 · 숙제 줄은 hwDayItems 와 같다');
  {
    const { ctx, page } = await mk();
    await open(page, 'wp-c1');
    const r = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#wp-view tr.wp-day')];
      return { from: _WP.from, n: rows.length, rows: rows.map(tr => ({ ds: tr.dataset.ds, tm: (tr.querySelector('.wp-tm') || {}).textContent || '', les: tr.querySelectorAll('.wp-c2 .wp-ln:not(.wp-mute)').length,
        hw: tr.querySelectorAll('.wp-c3 .wp-hwl[data-kind="hw"]').length, text: tr.innerText.replace(/\s+/g, ' ').slice(0, 160) })) };
    });
    ok('처음 값: 시작이 내일 · 7줄', r.from === sh(T, 1) && r.n === 7, r.from + ' · ' + r.n);
    // 진도 캘린더 그날 창
    const cal = await page.evaluate(async dates => {
      swTab('t-class'); await new Promise(r => setTimeout(r, 300));
      openClsDetail('wp-c1'); await new Promise(r => setTimeout(r, 500));
      const out = {};
      for (const ym of [...new Set(dates.map(d => d.slice(0, 7)))]) {
        _pgCalMonth = ym; renderClsLessons('wp-c1'); await new Promise(r => setTimeout(r, 300));
        dates.filter(d => d.slice(0, 7) === ym).forEach(d => { const x = _PG_DAY[d]; out[d] = x ? (String(x.les).match(/class="pg-chip/g) || []).length : -1; });
      }
      const hw = {}; dates.forEach(d => { hw[d] = hwDayItems('wp-s1', d).length; });
      return { out, hw };
    }, r.rows.map(x => x.ds));
    const clsRows = r.rows.filter(x => isCls(x.ds));
    ok("수업일 줄에 '수업 17:10'", clsRows.length === 3 && clsRows.every(x => x.tm === '수업 17:10') && r.rows.filter(x => !isCls(x.ds)).every(x => !x.tm), JSON.stringify(clsRows.map(x => x.ds + ' ' + x.tm)));
    ok('그날 예정 줄 수 = 진도 캘린더 그날 창의 칩 수', clsRows.every(x => x.les === cal.out[x.ds]) && clsRows.some(x => x.les > 0), JSON.stringify(clsRows.map(x => x.ds + ' ' + x.les + '/' + cal.out[x.ds])));
    ok('숙제 줄 수 = 날마다 hwDayItems', r.rows.every(x => x.hw === cal.hw[x.ds]) && r.rows.some(x => x.hw > 1), JSON.stringify(r.rows.map(x => x.hw + '/' + cal.hw[x.ds])));
    // 2026-12-07 feat/paper-brand — 직결영어 공통 머리 · 큰 제목 '(이름)의 한 주' · 작은 글 '○월 ○일 ○요일부터 … 까지'
    const head = await page.evaluate(() => { swTab('t-dash'); wpOpen('wp-c1'); const h1 = document.querySelector('#wp-view .wp-h1'); return { h: h1.lastChild.textContent, per: document.querySelector('#wp-view .wp-per').textContent, may: document.querySelectorAll('#wp-view .wp-may').length, brand: (document.querySelector('#wp-view .brand') || {}).textContent || '' }; });
    ok("머리 '직결영어' · 큰 제목 '하람이의 한 주' · '○월 ○일 ○요일부터 ○월 ○일 ○요일까지' · '바뀔 수 있어요' 한 번", head.h === '하람이의 한 주' && /^\d+월 \d+일 .요일부터 \d+월 \d+일 .요일까지$/.test(head.per) && head.may === 1 && /^직결영어/.test(head.brand), JSON.stringify(head));
    await page.screenshot({ path: path.join(OUT, 'window_1440.png') });
    judge('주간 플래너 창 (1440)', await page.evaluate(MEASURE, { sel: '#m-wp .wp-mdl' }));
    const c5 = await page.evaluate(() => [...document.querySelectorAll('#wp-view .wp-hwl')].map(e => e.innerText.replace(/\s+/g, ' ')).find(t => /Reading Sketch 3/.test(t)) || '');
    ok("클래스5 줄은 '클래스5 Reading Sketch 3 · Unit …' 로 줄바꿈(말줄임 없음)", /클래스5 Reading Sketch 3 · Unit \d+ Help Me, Doctor!/.test(c5), c5);

    console.log('\n[2] 숙제로 도는 교재 — 순서 체크');
    const vocabN = await page.evaluate(dates => dates.reduce((n, d) => n + hwDayItems('wp-s1', d).filter(x => x.a.id === 'wp-a1').length, 0), r.rows.map(x => x.ds));
    await page.evaluate(() => _wpSet('hwMode', 'seq'));
    const s = await page.evaluate(() => ({ inDays: [...document.querySelectorAll('#wp-view tr.wp-day .wp-hwl')].filter(e => /보기 숙제 단어책/.test(e.textContent)).length,
      chips: [...document.querySelectorAll('#wp-view .wp-seqg .wp-chip')].map(e => e.textContent.replace('×', '').trim()), grp: (document.querySelector('#wp-view .wp-seqg .wp-grp-h') || {}).textContent || '' }));
    ok('순서 체크 — 날짜 칸에서 그 교재 줄이 사라지고 맨 위 묶음에 단원 칩이 그 수만큼', s.inDays === 0 && s.chips.length === vocabN && vocabN > 0 && /^Day \d+$/.test(s.chips[0]) && /보기 숙제 단어책/.test(s.grp), JSON.stringify(s) + ' · ' + vocabN);
    await page.screenshot({ path: path.join(OUT, 'seq.png') });
    await page.evaluate(() => _wpSet('hwMode', 'date'));

    console.log('\n[3] 뒷면 — 숫자 · 한마디 · 알림');
    const b = await page.evaluate(() => {
      _WP.tab = 'back'; wpPaint();
      const bf = sh => ppShiftDate(_WP.from, sh);
      // 2026-12-07 feat/paper-brand [1-2b] — 숙제는 앞 종이의 마지막 수업 날 다음 날부터 지난주의 마지막 수업 날까지
      const R = _wpHwRange(_wpCls(), _WP.from);
      let t = 0, d = 0; for (let x = R.from; x <= R.to; x = ppShiftDate(x, 1)) { const c = hwDayCount('wp-s1', x); t += c.total; d += c.done; }
      // 숙제 탭(학생 패널 낸 숙제)이 같은 기간에 보이는 값 — 같은 공용 함수로 센다
      const nums = [...document.querySelectorAll('#wp-view .wp-num')].map(e => e.querySelector('.wp-num-l').textContent + '=' + e.querySelector('.wp-num-v').textContent + (e.querySelector('.wp-num-s') ? '|' + e.querySelector('.wp-num-s').textContent : ''));
      return { nums, want: t ? d + '/ ' + t : '—', learn: [...document.querySelectorAll('#wp-view .wp-sec')].map(e => e.innerText.replace(/\s+/g, ' ').slice(0, 120)) };
    });
    ok("숫자 줄: 숙제 '끝낸 수 / 낸 수' = 그 기간 hwDayCount 합 (대시보드·진도 캘린더와 같은 수)", b.nums.some(x => x.split('|')[0] === '숙제=' + b.want), JSON.stringify(b.nums) + ' · ' + b.want);
    ok("단어 테스트가 없으면 '—' · '지난주 없음' · 수업 2회 · 원서 1권", b.nums.includes('단어 테스트=—|지난주 없음') && b.nums.some(x => x.startsWith('수업=2회')) && b.nums.some(x => x.startsWith('읽은 원서=1권')), JSON.stringify(b.nums));
    ok("배운 것: 잇닿은 단원은 '~' ('Unit 1~2') · 알림에 기간 공지", b.learn.some(x => /보기 어법 1 Unit 1~2/.test(x)) && b.learn.some(x => /지어낸 공지/.test(x)), JSON.stringify(b.learn));
    await page.screenshot({ path: path.join(OUT, 'window_back.png') });
    await page.evaluate(() => { _WP.tab = 'front'; wpPaint(); });

    console.log('\n[4] 그 자리에서 고치기 → 인쇄');
    const firstDay = r.rows.find(x => isCls(x.ds)).ds;
    await page.evaluate(({ ds }) => {
      const t = document.querySelector('#wp-view tr[data-ds="' + ds + '"] .wp-c2 [data-k]'); t.focus(); t.innerText = '받아쓰기 연습 고침'; t.dispatchEvent(new Event('input', { bubbles: true })); t.blur();
    }, { ds: firstDay });
    await wait(100);
    await page.evaluate(({ ds }) => { document.querySelector('#wp-view [data-add="' + ds + '"]').click(); }, { ds: firstDay });
    await wait(100);
    await page.evaluate(() => { const t = document.activeElement; t.innerText = '받아쓰기 준비'; t.dispatchEvent(new Event('input', { bubbles: true })); t.blur(); });
    await wait(150);
    resetW(); outside.length = 0; page.__watch = true;
    await page.evaluate(async () => { await wpPrint(); });
    page.__watch = false;
    const html = await printed(page);
    ok('인쇄 HTML 에 고친 글과 더한 줄이 그대로', html.includes('받아쓰기 연습 고침') && html.includes('받아쓰기 준비'), String(html.length));
    ok('assignments 쓰기 0건 · logs 쓰기 1건', !writes.by.assignments && writes.by.logs === 1, JSON.stringify(writes.by));
    const lg = writes.bodies.find(w => w.t === 'logs'); const row = lg && (lg.body.data || lg.body);
    ok("logs 줄: type 'planner' · sid · from · to · printedAt · 줄 목록(숙제면 {숙제 id·날짜·단원}, 손으로 더한 줄 표시)", row && row.type === 'planner' && row.sid === 'wp-s1' && row.from === sh(T, 1) && row.to === sh(T, 7) && row.printedAt
      && row.lines.some(x => x.hw && x.hw.aid === 'wp-a1' && x.hw.date && x.hw.unit) && row.lines.some(x => x.added && x.text === '받아쓰기 준비'), row ? JSON.stringify(row.lines.slice(0, 2)) : '없음');
    ok('뽑는 동안 가짜 서버 밖 요청 0건 · AI 0', outside.length === 0, outside.slice(0, 3).join(' '));
    ok("한마디가 비면 '선생님 한마디' 칸이 인쇄 HTML 에 없다", !html.includes('선생님 한마디'), '');
    // 인쇄 미리 보기 PNG·PDF
    {
      const p2 = await ctx.newPage(); await p2.setViewportSize({ width: 900, height: 1200 });
      await p2.setContent(html, { waitUntil: 'load' });
      const secs = await p2.$$('section.wp-sheet');
      if (secs[0]) await secs[0].screenshot({ path: path.join(OUT, 'print_front.png') });
      if (secs[1]) await secs[1].screenshot({ path: path.join(OUT, 'print_back.png') });
      await p2.emulateMedia({ media: 'print' });
      await p2.pdf({ path: path.join(OUT, 'print.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
      const pages = await p2.evaluate(() => document.querySelectorAll('section.wp-sheet').length);
      ok('인쇄 HTML — 앞면 한 쪽 + 뒷면 한 쪽', pages === 2, String(pages));
      await p2.close();
    }
    // 같은 기간을 다시 열면 고친 글이 남아 있다 · [처음 값으로] 뒤에는 없다
    const again = await page.evaluate(async () => { closeM('m-wp'); _cache.logs = _cache.logs || []; wpOpen('wp-c1'); await new Promise(r => setTimeout(r, 300)); return document.getElementById('wp-view').innerText; });
    ok('같은 기간을 다시 열면 고친 글이 남아 있다', /받아쓰기 연습 고침/.test(again) && /받아쓰기 준비/.test(again), '');
    const reset = await page.evaluate(() => { wpReset(); return document.getElementById('wp-view').innerText; });
    ok('[처음 값으로] 뒤에는 없다', !/받아쓰기 연습 고침/.test(reset) && !/받아쓰기 준비/.test(reset), '');

    console.log('\n[5] 체크 입력 — 지난주 플래너');
    // 지난 7일 플래너를 뽑아 둔다 (T-6 ~ T)
    await page.evaluate(async from => { _wpSet('from', from); await wpPrint(); closeM('m-wp'); }, sh(T, -6));
    const before = await page.evaluate(() => hwOverdueDays(_cache.assignments.find(a => a.id === 'wp-a1'), ppToday()));
    await page.evaluate(() => { swTab('t-dash'); renderDash(); });
    await wait(300);
    const alert = await page.evaluate(() => [...document.querySelectorAll('#dash-actions .pl-row')].map(e => e.innerText.replace(/\s+/g, ' ')).find(t => /지난 플래너 체크 입력/.test(t)) || '');
    ok("대시보드 알림 줄 '… 지난 플래너 체크 입력'", /하람 — 지난 플래너 체크 입력/.test(alert), alert);
    await page.evaluate(() => wpCheckOpen('wp-c1'));
    await wait(200);
    const ck = await page.evaluate(() => ({ head: document.querySelector('.wpc-head').textContent, rows: [...document.querySelectorAll('#wpc-body .wpc-row')].map(e => ({ k: e.dataset.k, t: e.querySelector('.wpc-t').textContent, auto: !!e.querySelector('.wpc-auto'), on: e.classList.contains('on') })) }));
    const c5r = ck.rows.filter(x => /Reading Sketch/.test(x.t));
    ok("클래스5 줄은 이미 맞춰진 값(지난 줄 완료)과 '자동'", c5r.length > 0 && c5r.every(x => x.auto) && c5r.filter(x => x.k.split('|')[2] < T).every(x => x.on), JSON.stringify(c5r.slice(0, 3)));
    const voc = ck.rows.filter(x => /보기 숙제 단어책/.test(x.t) && !x.on);
    const pickK = [voc[0], voc[1], voc[3]].filter(Boolean).map(x => x.k), carryK = voc[2] && voc[2].k;
    await page.screenshot({ path: path.join(OUT, 'check_entry.png') });
    judge('체크 입력 창', await page.evaluate(MEASURE, { sel: '#m-wpck .wpc-mdl' }));
    await page.evaluate(({ pickK, carryK }) => { pickK.forEach(k => wpCheckTog(k)); wpCheckCarry(carryK); }, { pickK, carryK });
    resetW();
    await page.evaluate(async () => { await wpCheckSave(); });
    const a1 = await page.evaluate(() => JSON.parse(JSON.stringify(_cache.assignments.find(a => a.id === 'wp-a1'))));
    const picked = pickK.map(k => k.split('|')[2]);
    ok('종이 줄 세 개 체크 → 그 날짜 줄이 done · doneBy teacher · doneAt 그 날짜', voc.length >= 4 && picked.every(d => { const s = a1.schedule.find(x => x.date === d); return s && s.done && s.doneBy === 'teacher' && s.doneAt === d; }), JSON.stringify(picked));
    ok('쓰기는 바뀐 숙제 수만큼 (단어책 하나 → assignments 1건) + 플래너 기록 1건', writes.by.assignments === 1 && writes.by.logs === 1, JSON.stringify(writes.by));
    const cd = carryK.split('|')[2]; const cs = a1.schedule.find(x => x.date === cd);
    const after = await page.evaluate(() => hwOverdueDays(_cache.assignments.find(a => a.id === 'wp-a1'), ppToday()));
    ok("[다음 주로] 한 줄 → hwStatus 'defer' · 밀림 수에는 들어가지 않는다", cs && cs.hwStatus === 'defer' && cs.deferWeek && after === 0 && before >= 1, JSON.stringify({ before, after, cs }));
    const nxt = await page.evaluate(async () => { wpOpen('wp-c1'); _wpSet('quick', 'tomorrow'); await new Promise(r => setTimeout(r, 200)); const g = document.querySelector('#wp-view .wp-grp'); return g ? g.innerText.replace(/\s+/g, ' ') : ''; });
    ok("다음 플래너 맨 위에 '지난주에 남은 것' 한 줄", /^지난주에 남은 것/.test(nxt) && /보기 숙제 단어책/.test(nxt) && (nxt.match(/보기 숙제 단어책/g) || []).length === 1, nxt);
    await ctx.close();
  }

  console.log('\n[6] 한 쪽 맞춤 — 하루 숙제 4줄 · 수업 4줄');
  {
    const { ctx, page } = await mk();
    await open(page, 'wp-c3');
    const f = await page.evaluate(() => {
      const m = _wpModel('wp-s4'); const fit = _wpFit(m);
      const box = _wpMeasureBox(); box.innerHTML = _wpFrontPages(m, fit.front, false).join('');
      const h = [...box.querySelectorAll('.wp-in')].map(x => x.offsetHeight); box.innerHTML = '';
      return { fit, h, lim: (297 - 24) * 96 / 25.4, hw: m.days.map(d => d.hw.length), les: m.days.map(d => d.les.length), lt: m.days[0].les.map(x => x.text) };
    });
    ok('가짜 주(하루 숙제 4줄 · 수업 4줄) → 앞면이 A4 한 쪽(297mm − 여백) 안 · 글자 9pt 이상', f.hw.every(n => n >= 4) && f.les.every(n => n >= 4) && !f.fit.front.split && f.h.length === 1 && f.h[0] <= f.lim && f.fit.front.fs >= 9,
      JSON.stringify({ fs: f.fit.front.fs, h: f.h, lim: Math.round(f.lim), hw: f.hw, les: f.les, lt: f.lt }));
    await page.evaluate(() => _wpSet('len', 14));
    const n14 = await page.evaluate(() => ({ note: document.getElementById('wp-note').textContent, pages: document.querySelectorAll('#wp-view section.wp-front').length }));
    ok("14일 → 앞면 두 쪽 · '앞면이 두 쪽이에요' 알림", /앞면이 두 쪽이에요/.test(n14.note) && n14.pages === 2, JSON.stringify(n14));
    await page.screenshot({ path: path.join(OUT, 'fit_14.png') });
    await page.evaluate(() => _wpSet('len', 7));
    await ctx.close();
  }

  console.log('\n[7] 학생 둘인 반 — 앞·뒤·앞·뒤');
  {
    const { ctx, page } = await mk();
    await open(page, 'wp-c2');
    await page.evaluate(async () => { _wpSet('pick', 'all'); await wpPrint(); });
    const html = await printed(page);
    const order = [...html.matchAll(/<section class="wp-sheet([^"]*)"/g)].map(m => /wp-back/.test(m[1]) ? '뒤' : '앞');
    ok('인쇄 HTML 이 앞·뒤·앞·뒤 순서 · 쪽 나눔 3개', order.join('') === '앞뒤앞뒤' && (html.match(/wp-brk/g) || []).length - 1 === 3, order.join('') + ' · ' + ((html.match(/wp-brk/g) || []).length - 1));
    await ctx.close();
  }

  console.log('\n[8] 820px — 고르기가 위, 미리 보기가 아래');
  {
    const { ctx, page } = await mk({ width: 820, height: 1100 });
    await open(page, 'wp-c1');
    const r = await page.evaluate(() => { const a = document.querySelector('#m-wp .wp-side').getBoundingClientRect(), b = document.querySelector('#m-wp .wp-main').getBoundingClientRect(); return { a: Math.round(a.bottom), b: Math.round(b.top), ov: document.querySelector('#m-wp .wp-mdl').scrollWidth > document.querySelector('#m-wp .wp-mdl').clientWidth + 1 }; });
    ok('820px — 고르기 아래에 미리 보기 · 옆으로 넘치지 않음', r.a <= r.b && !r.ov, JSON.stringify(r));
    await page.screenshot({ path: path.join(OUT, 'window_820.png') });
    judge('주간 플래너 창 (820)', await page.evaluate(MEASURE, { sel: '#m-wp .wp-mdl' }));
    await ctx.close();
  }

  console.log('\n[9] 390 · 320px — 옆으로 넘치지 않는다');
  for (const w of [390, 320]) {
    const { ctx, page } = await mk({ width: w, height: 800 });
    await open(page, 'wp-c1');
    const r = await page.evaluate(() => { const m = document.querySelector('#m-wp .wp-mdl'); return { ov: document.documentElement.scrollWidth > window.innerWidth + 1, mo: m.scrollWidth > m.clientWidth + 1, z: (document.querySelector('#wp-view .wp-zoom') || {}).style.zoom }; });
    ok(w + 'px — 창·화면이 옆으로 넘치지 않고 미리 보기는 폭에 맞게 줄어든다', !r.ov && !r.mo && +r.z < 1, JSON.stringify(r));
    if (w === 390) { await page.evaluate(() => { const g = document.querySelector('#m-wp .wp-grid'); g.scrollTop = g.scrollHeight; }); await page.screenshot({ path: path.join(OUT, 'window_390.png') }); }
    await ctx.close();
  }

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
