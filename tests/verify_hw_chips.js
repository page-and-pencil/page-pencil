require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/hw-chips — 숙제 칩(테두리 알약 + 체크 네모) · 끌어 옮기기 · 숙제 띠 · 요일 부품 (2026-12-06)
// 가짜 서버만 쓴다. 이름·교재는 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'hwchips') : path.join(__dirname, 'shots', 'hwchips');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const T = ymd(new Date());
const sh = (ds, d) => { const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + d); return ymd(x); };
const DOWS = ['일', '월', '화', '수', '목', '금', '토'];
const dow = ds => DOWS[new Date(ds + 'T12:00:00').getDay()];
const DAYS = [dow(T), dow(sh(T, 3))];                       // 반 수업 요일 (오늘 포함)
const KEYS = Array.from({ length: 90 }, (_, i) => 'Day ' + (i + 1));
const book = (id, title, cat) => ({ id, type: 'textbook', title, category: cat || '어휘', unitOrder: KEYS, units: Object.fromEntries(KEYS.map(k => [k, [{ word: 'w' + k.slice(4), ko: '뜻' }]])) });
// 요일 규칙대로 Day 1 부터 — 지난 줄 중 사흘 전보다 앞은 학생이 함
const lay = (from, to, dset, title, doneBefore) => { const out = []; let i = 0; for (let ds = from; ds <= to; ds = sh(ds, 1)) { if (!dset.includes(dow(ds))) continue; const r = { date: ds, book: title, unit: KEYS[i++] }; if (doneBefore && ds < doneBefore) { r.done = true; r.doneBy = 'student'; } out.push(r); } return out; };
const MWF = ['월', '수', '금'];
const A1S = lay(sh(T, -14), sh(T, 40), MWF, '보기 단어책 일', sh(T, -3));
const A4S = lay(sh(T, -14), sh(T, 40), MWF, '보기 단어책 이', sh(T, -3));
const A2S = lay(sh(T, -7), sh(T, 30), ['월', '화', '수', '금', '일'], '보기 숙제 단어책', '');
const WKND = []; for (let ds = sh(T, -14); ds <= sh(T, 30); ds = sh(ds, 1)) if (['토', '일'].includes(dow(ds))) WKND.push({ date: ds, book: '리딩앤 원서 읽기', unit: '' });
// fix/hw-days-2 — 손으로 고친 가짜 숙제 (평소 월·화·수·금 · 한 달(31일)은 매일 · 5주쯤 뒤 일요일 한 줄)
const KEYS2 = Array.from({ length: 220 }, (_, i) => 'Day ' + (i + 1));
const SU = (() => { for (let d = 29; d < 36; d++) if (dow(sh(T, d)) === '일') return sh(T, d); })();
const X = (() => { for (let d = 15; d < 22; d++) if (dow(sh(SU, d)) === '목') return sh(SU, d); })();
const XE = sh(X, 30);
const A7S = []; { let i = 0; for (let ds = sh(T, -7); ds <= sh(XE, 60); ds = sh(ds, 1)) { const hit = (ds >= X && ds <= XE) || ['월', '화', '수', '금'].includes(dow(ds)) || ds === SU; if (hit) A7S.push(Object.assign({ date: ds, book: '보기 방학 단어책', unit: KEYS2[i++] }, ds < sh(T, -2) ? { done: true, doneBy: 'student' } : {})); } }
// fix/hw-days-3 — 평소 월·화·수·금 + (일 한 줄 · 그 주 목·토 없음 · 다음 주부터 4주 매일) · 휴강일(월)에도 줄
const ZK = (() => { for (let d = 42; d < 49; d++) if (dow(sh(T, d)) === '월') return sh(T, d); })();   // 반의 휴강일 (월)
const YK = (() => { for (let d = 3; d < 10; d++) if (dow(sh(ZK, d)) === '일') return sh(ZK, d); })();
const A8S = []; { let i = 0; for (let ds = sh(T, -7); ds <= sh(YK, 75); ds = sh(ds, 1)) {
  const k = Math.round((new Date(ds + 'T12:00:00') - new Date(YK + 'T12:00:00')) / 864e5);
  const hit = (k >= 0 && k <= 6) ? [0, 1, 2, 3, 5].includes(k) : (k >= 7 && k <= 34) ? true : ['월', '화', '수', '금'].includes(dow(ds));
  if (hit) A8S.push(Object.assign({ date: ds, book: '보기 겨울 단어책', unit: KEYS2[i++] }, ds < sh(T, -2) ? { done: true, doneBy: 'student' } : {})); } }
const C5 = []; for (let d = -7; d <= 20; d++) { const ds = sh(T, d); C5.push(Object.assign({ date: ds, book: 'Reading Sketch 3', unit: 'Unit ' + pad(d + 8) }, ds < T ? { done: true, doneBy: 'class5' } : {})); }
const SNAP = {
  students: [{ id: 'hc-s4', name: '별빛', grade: '초3', pin: '0104', fee: 0 }, { id: 'hc-s5', name: '새봄', grade: '초3', pin: '0105', fee: 0 }, { id: 'hc-s1', name: '하늘', grade: '초4', pin: '0101', fee: 0 }, { id: 'hc-s2', name: '바다', grade: '초4', pin: '0102', fee: 0 }, { id: 'hc-s3', name: '구름', grade: '초4', pin: '0103', fee: 0 }],
  classes: [{ id: 'hc-c1', name: '보기반 칩', active: true, days: DAYS.slice(), studentIds: ['hc-s1', 'hc-s2', 'hc-s3', 'hc-s4', 'hc-s5'], skipDates: [ZK], crossSkip: false, autoHw: false,
    commonMaterials: { vocab: { book: '보기 숙제 단어책', unit: 'Day 1', bookId: 'hc-tb3', run: 'hw' }, grammar: { book: '보기 어법 칩', unit: 'Day 1', bookId: 'hc-tbg' }, vocab_2: { book: '보기 방학 단어책', unit: 'Day 1', bookId: 'hc-tb4', run: 'hw' }, vocab_3: { book: '보기 겨울 단어책', unit: 'Day 1', bookId: 'hc-tb5', run: 'hw' } } }],
  global_textbooks: [book('hc-tb1', '보기 단어책 일'), book('hc-tb2', '보기 단어책 이'), book('hc-tb3', '보기 숙제 단어책'), book('hc-tbg', '보기 어법 칩', '어법'),
    { id: 'hc-tb5', type: 'textbook', title: '보기 겨울 단어책', category: '어휘', unitOrder: KEYS2, units: Object.fromEntries(KEYS2.map(k => [k, [{ word: 'x' + k.slice(4), ko: '뜻' }]])) },
    { id: 'hc-tb4', type: 'textbook', title: '보기 방학 단어책', category: '어휘', unitOrder: KEYS2, units: Object.fromEntries(KEYS2.map(k => [k, [{ word: 'v' + k.slice(4), ko: '뜻' }]])) }],
  lessons: [{ id: 'hc-l0', sid: 'hc-s1', classId: 'hc-c1', date: sh(T, -4), att: 'normal', cmt: '', materials: { grammar: { book: '보기 어법 칩', unit: 'Day 1', bookId: 'hc-tbg' } } }],
  assignments: [
    { id: 'hc-a1', sid: 'hc-s1', category: 'recur', type: 'textbook', bookId: 'hc-tb1', bookTitle: '보기 단어책 일', recurRule: 'custom', recurDays: MWF.slice(), auto: true, classId: 'hc-c1', date: A1S[0].date, due: A1S[A1S.length - 1].date, schedule: A1S },
    { id: 'hc-a4', sid: 'hc-s2', category: 'recur', type: 'textbook', bookId: 'hc-tb2', bookTitle: '보기 단어책 이', recurRule: 'custom', recurDays: MWF.slice(), auto: true, classId: 'hc-c1', date: A4S[0].date, due: A4S[A4S.length - 1].date, schedule: A4S },
    { id: 'hc-a2', sid: 'hc-s2', category: 'recur', type: 'textbook', bookId: 'hc-tb3', bookTitle: '보기 숙제 단어책', recurRule: 'noclass', auto: false, classId: 'hc-c1', date: A2S[0].date, due: A2S[A2S.length - 1].date, schedule: A2S },
    { id: 'hc-a3', sid: 'hc-s3', category: 'recur', type: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'weekend', classId: 'hc-c1', date: WKND[0].date, due: WKND[WKND.length - 1].date, schedule: WKND },
    { id: 'hc-a5', sid: 'hc-s1', category: 'class5', type: 'class5', bookTitle: '클래스5', classId: 'hc-c1', date: C5[0].date, due: C5[C5.length - 1].date, schedule: C5 },
    { id: 'hc-a7', sid: 'hc-s4', category: 'recur', type: 'textbook', bookId: 'hc-tb4', bookTitle: '보기 방학 단어책', recurRule: 'noclass', auto: false, classId: 'hc-c1', date: A7S[0].date, due: A7S[A7S.length - 1].date, schedule: A7S },
    { id: 'hc-a8', sid: 'hc-s5', category: 'recur', type: 'textbook', bookId: 'hc-tb5', bookTitle: '보기 겨울 단어책', recurRule: 'noclass', auto: false, classId: 'hc-c1', date: A8S[0].date, due: A8S[A8S.length - 1].date, schedule: A8S },
    { id: 'hc-a6', sid: 'hc-s1', category: 'reading', type: 'textbook', bookTitle: '단어장 외우기', date: T, due: sh(T, 2) },
  ],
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
  const idq = u.searchParams.get('id'); if (idq && /^eq\./.test(idq)) rows = rows.filter(x => x.id === idq.slice(3));   // 한 줄 다시 읽기(ppFetchRow)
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

// 미래의 첫 수요일 W (그 다음 날 W1 = 목요일) · 다른 미래 줄 C
const W = (() => { for (let d = 1; d < 14; d++) { const ds = sh(T, d); if (dow(ds) === '수') return ds; } })();
const W1 = sh(W, 1);
const C = A1S.find(s => s.date > T && s.date !== W).date;
// 칩을 날짜 칸에 끌어 놓는다 — 실제 DragEvent 를 차례로 보낸다 (인라인 ondragstart · ondragover · ondrop 이 그대로 돈다)
const dragTo = (page, src, ds) => page.evaluate(async ({ src, ds }) => {
  const s = document.querySelector(src), t = document.querySelector('.pg-cal-card .pg-cell[data-ds="' + ds + '"]');
  const dt = new DataTransfer();
  s.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
  const over = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt });
  t.dispatchEvent(over);
  t.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  s.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
  await new Promise(r => setTimeout(r, 500));
  return over.defaultPrevented;
}, { src, ds });
const lines = a => a.schedule.map(s => s.date + ' ' + s.unit + (s.done ? ' ✓' : '')).join('|');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const mk = async (vp) => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); localStorage.setItem('pp_pgView', 'cal'); } catch (e) { } });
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
  const cal = (page, sid, ds) => page.evaluate(async ({ sid, ds }) => {
    swTab('t-class'); await new Promise(r => setTimeout(r, 250));
    openClsDetail('hc-c1'); await new Promise(r => setTimeout(r, 400));
    _pgHwStuId = sid; _pgCalMonth = ds.slice(0, 7); renderClsLessons('hc-c1'); await new Promise(r => setTimeout(r, 300));
  }, { sid, ds });
  const hw = (page, id) => page.evaluate(id => JSON.parse(JSON.stringify(_cache.assignments.find(a => a.id === id))), id);
  const chipOf = (page, ds, aid) => page.evaluate(({ ds, aid }) => {
    const el = [...document.querySelectorAll('.pg-cal-card .pg-cell[data-ds="' + ds + '"] .pg-hwc')].find(e => (e.getAttribute('onclick') || '').includes(aid));
    if (!el) return null;
    document.querySelectorAll('#__src').forEach(x => x.removeAttribute('id')); el.id = '__src';
    return { drag: el.getAttribute('draggable') === 'true', x: !!el.querySelector('.pg-x'), cls: el.className };
  }, { ds, aid });

  console.log('\n[1] 숙제 칩 꼴 · 범례 · 숙제 띠');
  {
    const { ctx, page } = await mk();
    await cal(page, 'hc-s1', sh(T, -4));
    const r = await page.evaluate(lesDs => {
      const chip = document.querySelector('.pg-cal-card .pg-hwc');
      const rec = document.querySelector('.pg-cal-card .pg-cell[data-ds="' + lesDs + '"] .pg-chip.rec') || document.querySelector('.pg-cal-card .pg-chip.rec');
      const cs = getComputedStyle(chip), rs = rec ? getComputedStyle(rec) : null;
      const first = chip.firstElementChild;
      return { bg: cs.backgroundColor, bd: ['Top', 'Right', 'Bottom', 'Left'].map(s => cs['border' + s + 'Width'] + ' ' + cs['border' + s + 'Style']), first: first && first.className, recBg: rs && rs.backgroundColor,
        hRow: Math.round(chip.getBoundingClientRect().height), hRec: rec ? Math.round(rec.getBoundingClientRect().height) : 0, fs: [cs.fontSize, rs && getComputedStyle(rec).fontSize, getComputedStyle(chip.querySelector('.pg-hw-t')).fontSize],
        key: (document.querySelector('.pg-cal-card .pg-key-line') || {}).innerText || '' };
    }, sh(T, -4));
    ok('숙제는 칩 — 바탕 투명 · 테두리 1px(네 변) · 맨 앞 체크 네모', r.bg === 'rgba(0, 0, 0, 0)' && r.bd.every(x => x === '1px solid') && /pg-ck/.test(r.first), JSON.stringify(r.bd) + ' · ' + r.bg + ' · ' + r.first);
    ok('수업 알약(채움)과 바탕이 다르다 · 높이는 같다(±2px)', !!r.recBg && r.recBg !== r.bg && Math.abs(r.hRow - r.hRec) <= 2, r.recBg + ' / ' + r.bg + ' · 높이 ' + r.hRow + '/' + r.hRec);
    ok("범례 '채운 알약 = 수업한 것 · 점선 알약 = 수업 예정 · 체크 칩 = 숙제'", /채운 알약 = 수업한 것/.test(r.key) && /점선 알약 = 수업 예정/.test(r.key) && /체크 칩 = 숙제/.test(r.key), r.key.replace(/\s+/g, ' '));
    // 지난 줄 — 안 한 줄은 끌 수 있고(2026-12-06 fix/hw-move-past), 한 줄은 끌 수 없다
    const inM = s => s.date < T && s.date >= sh(T, -4).slice(0, 7) + '-01';
    const pastOpen = A1S.filter(s => inM(s) && !s.done).pop(), pastDone = A1S.filter(s => inM(s) && s.done).pop();
    if (pastOpen) { const p = await chipOf(page, pastOpen.date, 'hc-a1'); ok('지난 날의 안 한 줄은 draggable (지난 날로도 옮기기)', p && p.drag, JSON.stringify(p)); }
    // 2026-12-07 feat/hw-drag-all — 완료한 줄도 끌어 옮긴다 (그 줄의 날짜만). 전에는 '한 줄은 draggable 이 아니다'
    if (pastDone) { const p = await chipOf(page, pastDone.date, 'hc-a1'); ok('지난 날의 한 줄도 draggable (완료 그대로 날짜만 — feat/hw-drag-all)', p && p.drag, JSON.stringify(p)); }
    await cal(page, 'hc-s1', W);
    const strip = await page.evaluate(() => [...document.querySelectorAll('.pg-cal-card .pg-hws')].map(b => b.innerText.replace(/\s+/g, ' ').trim()));
    ok("숙제 띠 — '보기 단어책 일 · 월 수 금' · '클래스5 · 자동' · '단어장 외우기 · ○/○ 까지' · [+ 숙제]", strip.some(x => /단어책 일 월 수 금$/.test(x) || /월 수 금$/.test(x)) && strip.some(x => /클래스5 자동/.test(x)) && strip.some(x => /단어장 외우기 \d+\/\d+ 까지/.test(x))
      && await page.evaluate(() => !!document.querySelector('.pg-cal-card .pg-hws-add')), JSON.stringify(strip));
    const stripPos = await page.evaluate(() => { const s = document.querySelector('.pg-hws-row'), g = document.querySelector('.pg-cal-grid'); return s && g && s.nextElementSibling === g; });
    ok('숙제 띠는 캘린더 바로 위', stripPos, String(stripPos));
    await page.evaluate(() => document.querySelector('.pg-cal-card').scrollIntoView({ block: 'start' }));
    const calEl = await page.$('.pg-cal-card'); if (calEl) await calEl.screenshot({ path: path.join(OUT, 'cal_1440.png') });
    const stripEl = await page.$('.pg-hws-row'); if (stripEl) await stripEl.screenshot({ path: path.join(OUT, 'strip.png') });
    judge('숙제 띠', await page.evaluate(MEASURE, { sel: '.pg-cal-card .pg-hws-row' }));
    // 클래스5 칩 — 끌 수 없고 ✕ 없음
    const c5 = await chipOf(page, W, 'hc-a5');
    // 2026-12-07 feat/hw-drag-all — 클래스5 칩도 끌 수 있게 보이고, 놓으면 쓰지 않고 까닭 + [지금 맞추기]. ✕ 는 여전히 없다
    ok('클래스5 칩도 draggable(놓으면 까닭 알림) · ✕ 가 없다', c5 && c5.drag && !c5.x, JSON.stringify(c5));

    console.log('\n[2] 체크 네모 · 몸통 메뉴');
    resetW();
    await page.evaluate(C => { const el = [...document.querySelectorAll('.pg-cal-card .pg-cell[data-ds="' + C + '"] .pg-hwc')].find(e => (e.getAttribute('onclick') || '').includes('hc-a1')); el.querySelector('.pg-ck').click(); }, C);
    await wait(400);
    const cd = await chipOf(page, C, 'hc-a1');
    ok("체크 네모 → assignments 쓰기 1건 · 칩이 '한 것' · 한 줄도 draggable (feat/hw-drag-all)", writes.by.assignments === 1 && cd && /\bdone\b/.test(cd.cls) && cd.drag, JSON.stringify({ w: writes.by, cd }));
    await page.evaluate(W => { const el = [...document.querySelectorAll('.pg-cal-card .pg-cell[data-ds="' + W + '"] .pg-hwc')].find(e => (e.getAttribute('onclick') || '').includes('hc-a1')); el.click(); }, W);
    await wait(200);
    const menu = await page.evaluate(() => [...document.querySelectorAll('.pg-cell-menu .pg-menu-item')].map(b => b.innerText.split('\n')[0]));
    ok("칩 몸통 → 메뉴 여덟 줄('요일 바꾸기' · '여기부터 요일대로 다시 깔기' 포함 — feat/hw-cascade 로 한 줄 늘었다)", menu.length === 8 && menu.includes('요일 바꾸기') && menu.includes('여기부터 요일대로 다시 깔기'), menu.join(' · '));
    await page.evaluate(() => pgMenuClose());

    console.log('\n[3] 끌어 옮기기 — 수 → 목');
    const before = await hw(page, 'hc-a1');
    const w0 = await chipOf(page, W, 'hc-a1');
    ok('오늘 이후의 안 한 줄은 draggable', w0 && w0.drag, JSON.stringify(w0));
    const uW = before.schedule.find(s => s.date === W).unit;
    resetW();
    await dragTo(page, '#__src', W1);
    ok('끌어 놓기(기본: 뒤도 함께) → 쓰기 1건 · 알림에 [이 줄만 옮기기]', writes.by.assignments === 1 && await page.evaluate(() => /이 줄만 옮기기/.test((document.getElementById('hf-note') || {}).innerText || '')), JSON.stringify(writes.by));
    // 2026-12-06 feat/hw-cascade — 교재형의 기본이 '뒤도 함께' 로 바뀌어, 한 줄만 옮기는 뜻은 [이 줄만 옮기기] 길로 본다 (되돌리기 1 + 옮기기 1)
    resetW();
    await page.evaluate(async () => { const b = [...document.querySelectorAll('#hf-note button')].find(x => /이 줄만 옮기기/.test(x.textContent)); b.click(); await new Promise(r => setTimeout(r, 500)); });
    let a1 = await hw(page, 'hc-a1');
    const note = await page.evaluate(() => (document.getElementById('hf-note') || {}).innerText || '');
    ok('[이 줄만 옮기기] → 그 줄이 다음 날로 · 쓰기 2건(되돌리기 · 옮기기) · 알림에 [되돌리기]·[앞으로 매주 이렇게]', a1.schedule.some(s => s.date === W1 && s.unit === uW) && !a1.schedule.some(s => s.date === W && !s.done) && writes.by.assignments === 2 && /되돌리기/.test(note) && /앞으로 매주 이렇게/.test(note),
      JSON.stringify({ w: writes.by, note: note.replace(/\s+/g, ' ') }));
    ok("알림 글 '보기 단어책 일 ○/○ → ○/○'", new RegExp(Number(W.slice(5, 7)) + '/' + Number(W.slice(8)) + ' → ' + Number(W1.slice(5, 7)) + '/' + Number(W1.slice(8))).test(note), note.replace(/\s+/g, ' '));
    await page.screenshot({ path: path.join(OUT, 'move_note.png') });
    judge('끌어 옮긴 뒤 알림', await page.evaluate(MEASURE, { sel: '#hf-note' }));
    await page.evaluate(async () => { await hfUndo(); });
    await wait(300);
    a1 = await hw(page, 'hc-a1');
    ok('[되돌리기] → 전과 같다', lines(a1) === lines(before) && !a1.dayN && !a1.pins && !!a1.flex === !!before.flex, '');
    await cal(page, 'hc-s1', W);
    await chipOf(page, W, 'hc-a1');
    await dragTo(page, '#__src', W1);
    await page.evaluate(async () => { const b = [...document.querySelectorAll('#hf-note button')].find(x => /이 줄만 옮기기/.test(x.textContent)); b.click(); await new Promise(r => setTimeout(r, 500)); });
    await page.evaluate(() => { const b = [...document.querySelectorAll('#hf-note button')].find(x => /앞으로 매주/.test(x.textContent)); b.click(); });
    await wait(700);
    a1 = await hw(page, 'hc-a1');
    // 앞날 = 내일부터 — 요일 바꾸기(ppHwDaysPlan)는 오늘 줄은 두고 내일부터 다시 깐다. 오늘이 수요일이면 오늘 줄은 수에 남는다 (2026-12-30)
    const fut = a1.schedule.filter(s => s.date > T && !s.done);
    const fd = new Set(fut.map(s => dow(s.date)));
    ok('[앞으로 매주 이렇게] → recurDays 에서 수가 빠지고 목이 들어가며 앞날 줄이 모두 목요일로', a1.recurRule === 'custom' && !a1.recurDays.includes('수') && a1.recurDays.includes('목') && !fd.has('수') && fd.has('목'),
      JSON.stringify({ days: a1.recurDays, fut: [...fd], wed: fut.filter(s => dow(s.date) === '수').map(s => s.date + ' ' + (s.unit || '')).slice(0, 6) }));
    ok('지난 줄은 그대로', lines({ schedule: a1.schedule.filter(s => s.date < T) }) === lines({ schedule: before.schedule.filter(s => s.date < T) }), '');
    const n2 = await page.evaluate(() => (document.getElementById('hf-note') || {}).innerText || '');
    ok("알림 '요일을 바꿨어요 · [되돌리기]'", /요일을 바꿨어요/.test(n2) && /되돌리기/.test(n2), n2.replace(/\s+/g, ' '));
    await ctx.close();
  }

  console.log('\n[4] 요일 부품 — 월·수·금 → 월·수·토 (교재형)');
  {
    const { ctx, page } = await mk();
    await cal(page, 'hc-s2', T);
    const b4 = await hw(page, 'hc-a4');
    await page.evaluate(() => { const b = document.querySelector('.pg-hws[data-aid="hc-a4"]'); b.scrollIntoView({ block: 'center' }); b.click(); });
    await wait(300);
    const st0 = await page.evaluate(() => ({ on: [...document.querySelectorAll('#hdp-pop .hdp-d.on .hdp-dt')].map(b => b.textContent), n: document.querySelectorAll('#hdp-pop .hdp-n').length, cd: document.querySelectorAll('#hdp-pop .hdp-cd.on').length, pv: (document.querySelector('#hdp-pop .hdp-pv') || {}).innerText || '', go: document.querySelector('#hdp-pop .hdp-go').disabled }));
    ok('숙제 띠 칩 → 요일 창 · 켜진 요일 월 수 금 · 교재형은 몫(1) · 수업 요일 점', st0.on.join('') === '월수금' && st0.n === 3 && st0.cd === DAYS.length && /지금 일정 그대로예요/.test(st0.pv) && /끝나는 날 \d+\/\d+ 그대로/.test(st0.pv) && st0.go, JSON.stringify(st0));   // fix/hw-days-2 — 안 바꾸면 그대로
    const pop = await page.$('#hdp-pop'); if (pop) await pop.screenshot({ path: path.join(OUT, 'picker_book.png') });
    judge('요일 창 (교재형)', await page.evaluate(MEASURE, { sel: '#hdp-pop' }));
    await page.evaluate(() => { const by = t => [...document.querySelectorAll('#hdp-pop .hdp-dt')].find(b => b.textContent === t); by('금').click(); by('토').click(); });
    const pv1 = await page.evaluate(() => document.querySelector('#hdp-pop .hdp-pv').innerText);
    resetW();
    await page.evaluate(async () => { document.querySelector('#hdp-pop .hdp-go').click(); await new Promise(r => setTimeout(r, 500)); });
    const a4 = await hw(page, 'hc-a4');
    const f4 = a4.schedule.filter(s => s.date >= T);
    const dset = [...new Set(f4.map(s => dow(s.date)))].sort().join('');
    ok('[적용] → 오늘 이후 줄의 요일이 월·수·토뿐 · 쓰기 1건', dset === ['월', '수', '토'].sort().join('') && writes.by.assignments === 1, dset + ' · ' + JSON.stringify(writes.by));
    ok('지난 줄은 한 글자도 안 바뀐다', JSON.stringify(a4.schedule.filter(s => s.date < T)) === JSON.stringify(b4.schedule.filter(s => s.date < T)), '');
    const idx = u => KEYS.indexOf(u);
    const lastPast = Math.max(...b4.schedule.filter(s => s.date < T).map(s => idx(s.unit)));
    ok('단원 순서가 그대로 이어지고 완료 수가 그대로', f4.every((s, i) => idx(s.unit) === lastPast + 1 + i) && a4.schedule.filter(s => s.done).length === b4.schedule.filter(s => s.done).length && a4.auto === true,
      f4.slice(0, 4).map(s => s.date.slice(5) + ' ' + s.unit).join(' · '));
    ok('미리 보기 글이 적용 전에 보였다', /앞으로 2주 — /.test(pv1), pv1.replace(/\s+/g, ' '));

    console.log('\n[5] 요일 몫 — 일요일 2');
    await page.evaluate(() => { hdpPop(null, 'hc-a4', { left: 100, bottom: 200, top: 180 }); });
    await wait(200);
    await page.evaluate(() => { [...document.querySelectorAll('#hdp-pop .hdp-dt')].find(b => b.textContent === '일').click(); });
    await page.evaluate(async () => { document.querySelector('#hdp-pop .hdp-go').click(); await new Promise(r => setTimeout(r, 400)); });
    const due1 = (await hw(page, 'hc-a4')).due;
    await page.evaluate(() => { hdpPop(null, 'hc-a4', { left: 100, bottom: 200, top: 180 }); });
    await wait(200);
    await page.evaluate(() => { const d = [...document.querySelectorAll('#hdp-pop .hdp-d')].find(x => x.querySelector('.hdp-dt').textContent === '일'); d.querySelector('.hdp-n').click(); });
    const pvEnd = await page.evaluate(() => document.querySelector('#hdp-pop .hdp-pv-e').innerText);
    await page.evaluate(async () => { document.querySelector('#hdp-pop .hdp-go').click(); await new Promise(r => setTimeout(r, 400)); });
    const a4b = await hw(page, 'hc-a4');
    const suns = a4b.schedule.filter(s => s.date >= T && dow(s.date) === '일');
    const perSun = {}; suns.forEach(s => { perSun[s.date] = (perSun[s.date] || 0) + 1; });
    const md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8));
    ok('일요일마다 두 줄 · 끝나는 날이 앞당겨진다', Object.values(perSun).length > 0 && Object.values(perSun).slice(0, -1).every(n => n === 2) && a4b.due < due1 && a4b.wdayN && a4b.wdayN['일'] === 2, JSON.stringify({ perSun: Object.values(perSun).slice(0, 4), due1, due2: a4b.due }));
    ok('미리 보기 글의 끝나는 날 = 저장 뒤 due', pvEnd.endsWith(md(a4b.due)), pvEnd + ' · ' + a4b.due);

    console.log("\n[6] 빠른 고르기 '수업 없는 날' — 반 시간표를 따라간다");
    await page.evaluate(() => { hdpPop(null, 'hc-a4', { left: 100, bottom: 200, top: 180 }); });
    await wait(200);
    await page.evaluate(async () => { [...document.querySelectorAll('#hdp-pop .hdp-qb')].find(b => b.textContent === '수업 없는 날').click(); document.querySelector('#hdp-pop .hdp-go').click(); await new Promise(r => setTimeout(r, 400)); });
    const nc = await page.evaluate(({ DAYS, T, ZK }) => {
      const a = _cache.assignments.find(x => x.id === 'hc-a4');
      const c = DB.classes().find(x => x.id === 'hc-c1');
      const D = ['일', '월', '화', '수', '목', '금', '토'], dw = ds => D[new Date(ds + 'T12:00:00').getDay()];
      // 오늘 줄은 요일을 바꿔도 그대로 둔다(ppHwDaysPlan) — 내일부터 센다. 반의 휴강일(ZK, 월)은 수업 없는 날이라 그 요일 줄이 맞게 생긴다 — 빼고 센다
      // (오늘이 월요일이면 수업 요일에 월이 들어가 둘 다 걸렸다 · 2026-12-07)
      const before = [...new Set((_hwSchedOf(a) || []).filter(s => s.date > T && s.date !== ZK && !s.done).map(s => dw(s.date)))];
      const keep = c.days.slice(); c.days = ['토'];                 // 반 수업 요일을 바꾼 가짜 자료
      const after = [...new Set((_hwSchedOf(a) || []).filter(s => s.date > T && s.date !== ZK && !s.done).map(s => dw(s.date)))];
      c.days = keep;
      return { rule: a.recurRule, before, after };
    }, { DAYS, T, ZK });
    ok("recurRule 'noclass' · 반 수업 요일을 바꾸면 다시 깔 때 따라간다", nc.rule === 'noclass' && !nc.before.some(d => DAYS.includes(d)) && !nc.after.includes('토') && DAYS.some(d => nc.after.includes(d)), JSON.stringify(nc));

    console.log('\n[7] 손 고친 숙제(auto:false) → [적용] → 수업 기록 저장 때 다시 깔기');
    await page.evaluate(() => { hdpPop(null, 'hc-a2', { left: 100, bottom: 200, top: 180 }); });
    await wait(200);
    const g = await page.evaluate(() => ({ on: [...document.querySelectorAll('#hdp-pop .hdp-d.on .hdp-dt')].map(b => b.textContent).join(''), note: document.getElementById('hdp-pop').innerText }));
    ok('손 고친 숙제는 지금 앞날 요일(월 화 수 금 일)로 보인다', g.on === '월화수금일' && /손으로 고친 일정/.test(g.note), g.on);
    await page.evaluate(async () => { [...document.querySelectorAll('#hdp-pop .hdp-dt')].find(b => b.textContent === '금').click(); document.querySelector('#hdp-pop .hdp-go').click(); await new Promise(r => setTimeout(r, 400)); });
    const a2 = await hw(page, 'hc-a2');
    ok('금을 끄고 [적용] → 규칙 숙제(auto true · custom 월화수일)', a2.auto === true && a2.recurRule === 'custom' && a2.recurDays.join('') === '월화수일' && a2.flex === true, JSON.stringify({ auto: a2.auto, rule: a2.recurRule, days: a2.recurDays }));
    resetW();
    await page.evaluate(async () => {
      try { hdpClose(); } catch (e) { }
      openClassLesson('hc-c1', ppToday()); await new Promise(r => setTimeout(r, 900));
      try { if (typeof closeNotifyParents === 'function') closeNotifyParents(); } catch (e) { }
      await saveClassLesson(); await new Promise(r => setTimeout(r, 900)); try { closeM('m-notify'); } catch (e) { }
    });
    const a2b = await hw(page, 'hc-a2');
    const hn = await page.evaluate(() => (document.getElementById('hf-note') || {}).innerText || '');
    ok('그 뒤 수업 기록 저장 → hw-flex 다시 깔기가 그대로 돈다', !!a2b.flexAt && /다시 깔았어요/.test(hn) && a2b.schedule.filter(s => s.date > sh(T, 1)).every(s => ['월', '화', '수', '일'].includes(dow(s.date))), hn.replace(/\s+/g, ' ').slice(0, 120));
    await ctx.close();
  }

  console.log('\n[8] 주말 숙제 · 클래스5 요일 창 · 숙제 수정 창 · 숙제 탭 표 · 숙제 내기');
  {
    const { ctx, page } = await mk();
    await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 600)); });
    const tbl = await page.evaluate(() => { const b = [...document.querySelectorAll('.al-rule-b')]; return { n: b.length, dots: b[0] ? b[0].querySelectorAll('.hdp-dot').length : 0, on: b[0] ? b[0].querySelectorAll('.hdp-dot.on').length : 0, txt: b.map(x => x.innerText.trim()) }; });
    ok("숙제 탭 표 '요일' 칸 — 누를 수 있는 요일 점 일곱 개 + 작은 글", tbl.n >= 4 && tbl.dots === 7 && tbl.on > 0 && tbl.txt.some(t => /토 일/.test(t)), JSON.stringify(tbl));
    const tEl = await page.$('.al-body'); if (tEl) await tEl.screenshot({ path: path.join(OUT, 'assign_table.png') });
    judge('숙제 탭 표 요일 칸', await page.evaluate(MEASURE, { sel: '.al-rule-b' }));
    await page.evaluate(() => { const b = [...document.querySelectorAll('.al-rule-b')].find(x => (x.getAttribute('onclick') || '').includes('hc-a3')); b.click(); });
    await wait(300);
    const wk = await page.evaluate(() => ({ open: !!document.getElementById('hdp-pop'), on: [...document.querySelectorAll('#hdp-pop .hdp-d.on .hdp-dt')].map(b => b.textContent).join(''), q: (document.querySelector('#hdp-pop .hdp-qb.on') || {}).textContent, n: document.querySelectorAll('#hdp-pop .hdp-n').length }));
    ok("표의 '요일' 칸을 누르면 요일 부품 — 주말 숙제는 토 일 · 빠른 고르기 '주말' · 몫 칸 없음", wk.open && wk.on === '토일' && wk.q === '주말' && wk.n === 0, JSON.stringify(wk));
    let pop = await page.$('#hdp-pop'); if (pop) await pop.screenshot({ path: path.join(OUT, 'picker_weekend.png') });
    judge('요일 창 (주말 숙제)', await page.evaluate(MEASURE, { sel: '#hdp-pop' }));
    await page.evaluate(() => { hdpClose(); hdpPop(null, 'hc-a5', { left: 100, bottom: 200, top: 180 }); });
    await wait(200);
    const c5 = await page.evaluate(() => ({ dis: [...document.querySelectorAll('#hdp-pop .hdp-dt')].every(b => b.disabled), txt: document.getElementById('hdp-pop').innerText, go: !!document.querySelector('#hdp-pop .hdp-go') }));
    ok("클래스5 — 요일 칩은 읽기만 · '클래스5 일정을 따라요'", c5.dis && /클래스5 일정을 따라요/.test(c5.txt) && !c5.go, JSON.stringify({ dis: c5.dis, go: c5.go }));
    pop = await page.$('#hdp-pop'); if (pop) await pop.screenshot({ path: path.join(OUT, 'picker_class5.png') });
    judge('요일 창 (클래스5)', await page.evaluate(MEASURE, { sel: '#hdp-pop' }));
    await page.evaluate(() => hdpClose());
    // 숙제 수정 창
    await page.evaluate(async () => { openEditAssignModal('hc-a3'); await new Promise(r => setTimeout(r, 300)); });
    const ed = await page.evaluate(() => {
      const m = document.getElementById('m-add-assign');
      const f = m.querySelector('.hdp-fold');
      return { rule: /요일 규칙으로 바꾸기/.test(m.innerText), top: !!m.querySelector('.hdp-edit .hdp'), se: (m.querySelector('.hdp-edit-se') || {}).innerText || '', fold: !!f, closed: f && !f.open, sum: f && f.querySelector('summary').innerText };
    });
    ok("숙제 수정 창 — 맨 위 요일 부품 · '시작 · 끝나는 날' · [요일 규칙으로 바꾸기] 없음 · 목록은 접힌 '날짜별로 직접 고치기'", !ed.rule && ed.top && /시작 \d+\/\d+ · 끝나는 날 \d+\/\d+/.test(ed.se) && ed.fold && ed.closed && /날짜별로 직접 고치기/.test(ed.sum), JSON.stringify(ed));
    const mEl = await page.$('#m-add-assign .mdl'); if (mEl) await mEl.screenshot({ path: path.join(OUT, 'edit_modal.png') });
    judge('숙제 수정 창 요일 부품', await page.evaluate(MEASURE, { sel: '#m-add-assign .hdp-edit' }));
    const target = WKND.filter(s => s.date > T)[1].date;
    resetW();
    const ed2 = await page.evaluate(async target => {
      const f = document.querySelector('#m-add-assign .hdp-fold'); f.open = true;
      const rows = [...document.querySelectorAll('#c5-rows .c5-row')];
      const r = rows.find(x => _c5RowDate(x) === target);
      r.querySelector('[data-c5="unit"]').value = '1권 더 읽기';
      await saveModalAssignment(); await new Promise(r => setTimeout(r, 400));
      const a = _cache.assignments.find(x => x.id === 'hc-a3');
      return { rows: rows.length, n: a.schedule.length, u: (a.schedule.find(s => s.date === target) || {}).unit };
    }, target);
    ok("'날짜별로 직접 고치기' 를 펼치면 전의 목록 · 한 줄 고쳐 저장", ed2.rows === WKND.length && ed2.u === '1권 더 읽기' && writes.by.assignments === 1, JSON.stringify({ ...ed2, w: writes.by }));
    // 숙제 내기 창 — 새 반복 숙제 화·목
    resetW();
    const made = await page.evaluate(async ({ T, end }) => {
      openAssignModal('hc-s3');
      document.getElementById('modal-assign-cat').value = 'recur'; modalAssignCatChange();
      document.getElementById('rc-type').value = 'fixed'; recurTypeChange();
      document.getElementById('rc-text').value = '보기 공책 쓰기';
      document.getElementById('modal-assign-date').value = T;
      document.getElementById('modal-assign-due').value = end;
      const has = !!document.querySelector('#rc-pick-host .hdp');
      hdpQuick(_rcPick, 'daily');
      ['월', '수', '금', '토', '일'].forEach(d => [...document.querySelectorAll('#rc-pick-host .hdp-dt')].find(b => b.textContent === d).click());
      const had = new Set(_cache.assignments.map(x => x.id));
      await saveModalAssignment();
      const a = _cache.assignments.find(x => !had.has(x.id));
      const D = ['일', '월', '화', '수', '목', '금', '토'];
      return { has, rule: a && a.recurRule, days: a && a.recurDays, dows: a ? [...new Set(a.schedule.map(s => D[new Date(s.date + 'T12:00:00').getDay()]))] : [] };
    }, { T, end: sh(T, 20) });
    ok('숙제 내기 창도 같은 부품 — 새 반복 숙제를 화·목으로 만들면 줄이 화·목에만', made.has && made.rule === 'custom' && made.dows.sort().join('') === ['화', '목'].sort().join(''), JSON.stringify(made));
    await ctx.close();
  }

  console.log('\n[10] fix/hw-days-2 — 처음 요일 · 그대로 · 요일이 다른 기간 · 기간 따로 · 오늘 줄');
  {
    const { ctx, page } = await mk();
    const R7 = { left: 100, bottom: 160, top: 140 };
    const pop7 = () => page.evaluate(R7 => { hdpClose(); hdpPop(null, 'hc-a7', R7); }, R7);
    const fut = a => a.schedule.filter(s => s.date > T);
    const inX = ds => ds >= X && ds <= XE;
    await cal(page, 'hc-s4', T);
    const strip7 = await page.evaluate(() => (document.querySelector('.pg-hws[data-aid="hc-a7"]') || {}).innerText || '');
    await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 500)); });
    const tbl7 = await page.evaluate(() => { const b = [...document.querySelectorAll('.al-rule-b')].find(x => (x.getAttribute('onclick') || '').includes('hc-a7')); return b ? b.innerText.trim() : ''; });
    await pop7(); await wait(200);
    const p0 = await page.evaluate(() => ({ on: [...document.querySelectorAll('#hdp-pop .hdp-days:not(.hdp-days-s) .hdp-d.on .hdp-dt')].map(b => b.textContent).join(''),
      pv: document.querySelector('#hdp-pop .hdp-pv').innerText, go: document.querySelector('#hdp-pop .hdp-go').disabled,
      sp: [...document.querySelectorAll('#hdp-pop .hdp-sp:not(.hdp-sp-u)')].map(e => ({ t: e.querySelector('.hdp-sp-t').innerText, on: e.querySelector('.hdp-keep').classList.contains('on') })) }));
    ok("손 고친 숙제(평소 월화수금 · 한 달 매일 · 일요일 한 줄) — 숙제 띠 · 표 · 요일 창이 모두 '월 화 수 금'", /월 화 수 금$/.test(strip7.replace(/\s+/g, ' ').trim()) && tbl7.replace(/\s+/g, ' ').includes('월 화 수 금') && !/일/.test(tbl7.replace('매일', '')) && p0.on === '월화수금',
      JSON.stringify({ strip7, tbl7, on: p0.on }));
    ok("창을 열고 아무것도 안 누르면 '지금 일정 그대로예요' · [적용] disabled", /지금 일정 그대로예요/.test(p0.pv) && p0.go, p0.pv.replace(/\s+/g, ' '));
    const same = await page.evaluate(() => { const a = _cache.assignments.find(x => x.id === 'hc-a7'); const id = document.querySelector('#hdp-pop .hdp').id; const p = ppHwDaysPlan(a, hdpGet(id), DB.classes()[0], ppToday());
      const k = l => l.filter(s => s.date >= ppToday()).map(s => s.date + ' ' + s.unit).join('|'); return k(p.schedule) === k(a.schedule); });
    ok('계산한 앞날 줄이 저장된 앞날 줄과 날짜·단원 모두 같다', same, '');
    ok("매일인 달이 '… · 매일 · [그대로 두기]' 한 줄 (처음부터 켜짐)", p0.sp.length === 1 && /^\d+\/\d+ ~ \d+\/\d+ · 매일$/.test(p0.sp[0].t) && p0.sp[0].on, JSON.stringify(p0.sp));
    let pop = await page.$('#hdp-pop'); if (pop) await pop.screenshot({ path: path.join(OUT, 'picker_span.png') });
    judge('요일 창 (기간 줄)', await page.evaluate(MEASURE, { sel: '#hdp-pop' }));
    const b7 = await hw(page, 'hc-a7');
    const go = () => page.evaluate(async () => { document.querySelector('#hdp-pop .hdp-go').click(); await new Promise(r => setTimeout(r, 500)); });
    const dayBtn = d => page.evaluate(d => [...document.querySelectorAll('#hdp-pop .hdp-days:not(.hdp-days-s) .hdp-dt')].find(b => b.textContent === d).click(), d);
    await dayBtn('금'); await go();
    let a7 = await hw(page, 'hc-a7');
    const sp1 = (a7.recurSpans || [])[0] || {};
    const xDates = l => l.filter(s => inX(s.date)).map(s => s.date).join(',');
    const outside = fut(a7).filter(s => !(s.date >= sp1.from && s.date <= sp1.to));
    const idx = u => KEYS2.indexOf(u);
    ok('금을 끄고 [적용] → 매일인 달의 줄은 날짜·요일 그대로(단원은 이어짐) · 나머지는 월·화·수뿐 · recurSpans 한 줄',
      (a7.recurSpans || []).length === 1 && xDates(a7.schedule) === xDates(b7.schedule) && outside.length > 0 && outside.every(s => ['월', '화', '수'].includes(dow(s.date)))
      && fut(a7).filter(s => !s.done).every((s, i, l) => i === 0 || idx(s.unit) === idx(l[i - 1].unit) + 1),
      JSON.stringify({ span: a7.recurSpans, outDows: [...new Set(outside.map(s => dow(s.date)))] }));
    await page.evaluate(async () => { await hfUndo(); });
    a7 = await hw(page, 'hc-a7');
    ok('되돌리기 → 전과 같다', JSON.stringify(a7.schedule) === JSON.stringify(b7.schedule) && !a7.recurSpans && a7.recurRule === b7.recurRule && !!a7.auto === !!b7.auto, '');
    await pop7(); await wait(150);
    await page.evaluate(() => document.querySelector('#hdp-pop .hdp-keep').click());
    await dayBtn('금'); await go();
    a7 = await hw(page, 'hc-a7');
    ok('[그대로 두기] 를 끄고 [적용] → 그 달도 새 요일(월·화·수) · recurSpans 없음', !a7.recurSpans && fut(a7).every(s => ['월', '화', '수'].includes(dow(s.date))), [...new Set(fut(a7).map(s => dow(s.date)))].join(''));
    await page.evaluate(async () => { await hfUndo(); });
    // [+ 기간 따로] — 2주 동안 토·일 더하기
    await pop7(); await wait(150);
    await page.evaluate(() => [...document.querySelectorAll('#hdp-pop button')].find(b => b.textContent === '+ 기간 따로').click());
    await page.evaluate(() => { const u = document.querySelector('#hdp-pop .hdp-sp-u'); ['토', '일'].forEach(d => [...u.querySelectorAll('.hdp-dt')].find(b => b.textContent === d).click()); });
    const pv2 = await page.evaluate(() => document.querySelector('#hdp-pop .hdp-pv').innerText);
    pop = await page.$('#hdp-pop'); if (pop) await pop.screenshot({ path: path.join(OUT, 'picker_span_added.png') });
    judge('요일 창 (기간 따로 더한 것)', await page.evaluate(MEASURE, { sel: '#hdp-pop' }));
    await go();
    a7 = await hw(page, 'hc-a7');
    const w1 = sh(T, 1), w2 = sh(T, 14);
    const inW = a7.schedule.filter(s => s.date >= w1 && s.date <= w2 && ['토', '일'].includes(dow(s.date)));
    const after = a7.schedule.filter(s => s.date > w2 && s.date < sh(X, -3) && ['토', '일'].includes(dow(s.date)));
    ok('[+ 기간 따로] 2주 토·일 → 그 2주에만 토·일 줄 · 그 뒤는 기본 요일 · 미리 보기 글', inW.length >= 3 && after.length === 0 && /앞으로 2주 — /.test(pv2) && (a7.recurSpans || []).length === 2,
      JSON.stringify({ inW: inW.map(s => s.date.slice(5)), after: after.length, spans: (a7.recurSpans || []).length }));
    await page.evaluate(async () => { await hfUndo(); });
    a7 = await hw(page, 'hc-a7');
    ok('되돌리기 → 전과 같다', JSON.stringify(a7.schedule) === JSON.stringify(b7.schedule) && !a7.recurSpans, '');
    // 기간 따로를 다시 넣고, 수업 기록 저장(hw-flex 다시 깔기) 뒤에도 기간의 요일이 그대로
    await pop7(); await wait(150);
    await page.evaluate(() => [...document.querySelectorAll('#hdp-pop button')].find(b => b.textContent === '+ 기간 따로').click());
    await page.evaluate(() => { const u = document.querySelector('#hdp-pop .hdp-sp-u'); ['토', '일'].forEach(d => [...u.querySelectorAll('.hdp-dt')].find(b => b.textContent === d).click()); });
    await go();
    await page.evaluate(async () => {
      hdpClose(); swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClsDetail('hc-c1'); await new Promise(r => setTimeout(r, 300));
      openClassLesson('hc-c1', ppToday()); await new Promise(r => setTimeout(r, 900));
      try { if (typeof closeNotifyParents === 'function') closeNotifyParents(); } catch (e) { }
      await saveClassLesson(); await new Promise(r => setTimeout(r, 900)); try { closeM('m-notify'); } catch (e) { }
    });
    a7 = await hw(page, 'hc-a7');
    const xd = [...new Set(a7.schedule.filter(s => inX(s.date)).map(s => dow(s.date)))];
    const w2d = a7.schedule.filter(s => s.date >= sh(T, 2) && s.date <= w2 && ['토', '일'].includes(dow(s.date))).length;
    ok('수업 기록 저장(hw-flex 다시 깔기) 뒤에도 기간의 요일이 그대로 (매일인 달 일곱 요일 · 기간 따로 토·일)', !!a7.flexAt && xd.length === 7 && w2d >= 2, JSON.stringify({ flexAt: !!a7.flexAt, xd: xd.join(''), w2d }));
    // 오늘 줄을 새로 만들지 않는다 — 가짜 '오늘' = 줄이 없는 목요일에 목을 새로 켠다
    const td = await page.evaluate(X => {
      const a = _cache.assignments.find(x => x.id === 'hc-a2') ;
      const D = ['일', '월', '화', '수', '목', '금', '토'];
      const s0 = (a.schedule || []);
      let fake = ''; for (let i = 1; i < 30; i++) { const d = ppShiftDate(ppToday(), i); if (D[new Date(d + 'T12:00:00').getDay()] === '목' && !s0.some(s => s.date === d)) { fake = d; break; } }
      const p = ppHwDaysPlan(a, { rule: 'custom', days: ['월', '화', '수', '목', '금', '일'], wdayN: {}, spans: [] }, DB.classes()[0], fake);
      const r = ppHwRelay(p, { cutoff: fake, defer: false, cls: DB.classes()[0] });   // 그 날 화면이 읽는 값(오늘 기준 다시 깔기)
      return { fake, saved: p.schedule.filter(s => s.date === fake).length, read: r ? r.schedule.filter(s => s.date === fake).length : -1, next: p.schedule.filter(s => s.date > fake && D[new Date(s.date + 'T12:00:00').getDay()] === '목').length };
    }, X);
    ok("오늘(가짜 목요일)에 목을 새로 켜고 [적용] → 오늘 날짜의 새 줄 0개 (저장·읽기 모두) · 다음 목요일부터", td.saved === 0 && td.read === 0 && td.next > 0, JSON.stringify(td));
    // 끝나는 날이 안 바뀌면 '그대로'
    await page.evaluate(() => { hdpClose(); hdpPop(null, 'hc-a4', { left: 100, bottom: 160, top: 140 }); });
    await wait(150);
    await page.evaluate(() => { const by = t => [...document.querySelectorAll('#hdp-pop .hdp-days:not(.hdp-days-s) .hdp-dt')].find(b => b.textContent === t); by('금').click(); by('금').click(); });
    const g4 = await page.evaluate(() => ({ pv: document.querySelector('#hdp-pop .hdp-pv').innerText, go: document.querySelector('#hdp-pop .hdp-go').disabled }));
    ok("끝나는 날이 안 바뀌면 '끝나는 날 ○/○ 그대로' (껐다 켜서 같으면 '지금 일정 그대로예요' · [적용] 흐림)", /끝나는 날 \d+\/\d+ 그대로/.test(g4.pv) && /지금 일정 그대로예요/.test(g4.pv) && g4.go, g4.pv.replace(/\s+/g, ' '));
    await ctx.close();
  }

  console.log('\n[11] fix/hw-days-3 — 기간은 날짜 그대로 · 휴강일 줄 · 완료 출처 글');
  {
    const { ctx, page } = await mk();
    const b8 = await hw(page, 'hc-a8');
    await page.evaluate(() => { hdpPop(null, 'hc-a8', { left: 100, bottom: 160, top: 140 }); });
    await wait(200);
    const p8 = await page.evaluate(() => ({ sp: [...document.querySelectorAll('#hdp-pop .hdp-sp:not(.hdp-sp-u) .hdp-sp-t')].map(e => e.innerText),
      skip: (document.querySelector('#hdp-pop .hdp-skip') || {}).getAttribute && document.querySelector('#hdp-pop .hdp-skip').getAttribute('aria-pressed'), pv: document.querySelector('#hdp-pop .hdp-pv').innerText }));
    ok("일 한 줄 · 목·토 없는 주 + 매일 → '○/○ ~ ○/○ · 날짜 그대로(n일)' 한 줄 · '휴강일에도 내기' 켜짐 · 안 바꾸면 그대로", p8.sp.length === 1 && /^\d+\/\d+ ~ \d+\/\d+ · 날짜 그대로\(\d+일\)$/.test(p8.sp[0]) && p8.skip === 'true' && /지금 일정 그대로예요/.test(p8.pv), JSON.stringify(p8));
    await page.evaluate(async () => { [...document.querySelectorAll('#hdp-pop .hdp-days:not(.hdp-days-s) .hdp-dt')].find(b => b.textContent === '금').click(); document.querySelector('#hdp-pop .hdp-go').click(); await new Promise(r => setTimeout(r, 500)); });
    let a8 = await hw(page, 'hc-a8');
    const sp = (a8.recurSpans || [])[0] || {};
    const inS = l => l.filter(x => x.date >= sp.from && x.date <= sp.to).map(x => x.date).join(',');
    ok('금을 끄고 [적용] → 기간 안의 날짜 목록이 전과 똑같다 (새 줄 0 · 없어진 줄 0) · keep 에 날짜', !!sp.from && Array.isArray(sp.keep) && inS(a8.schedule) === inS(b8.schedule) && inS(a8.schedule).length > 0,
      JSON.stringify({ from: sp.from, to: sp.to, keep: (sp.keep || []).length }));
    ok('휴강일(월)에 있던 줄이 남고 recurSkipOk true', a8.recurSkipOk === true && a8.schedule.some(x => x.date === ZK), ZK);
    await page.evaluate(async () => {
      swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClsDetail('hc-c1'); await new Promise(r => setTimeout(r, 300));
      openClassLesson('hc-c1', ppToday()); await new Promise(r => setTimeout(r, 900));
      try { if (typeof closeNotifyParents === 'function') closeNotifyParents(); } catch (e) { }
      await saveClassLesson(); await new Promise(r => setTimeout(r, 900)); try { closeM('m-notify'); } catch (e) { }
    });
    a8 = await hw(page, 'hc-a8');
    ok('그 뒤 hw-flex 다시 깔기가 돌아도 keep 날짜가 그대로 · 휴강일 줄도 그대로', !!a8.flexAt && inS(a8.schedule) === inS(b8.schedule) && a8.schedule.some(x => x.date === ZK), '');
    // 완료 출처를 그대로 찍지 않는다 — 오늘 줄을 리딩앤이 끝낸 것으로
    const txt = await page.evaluate(async () => {
      const a = _cache.assignments.find(x => x.id === 'hc-a3');
      a.schedule.push({ date: ppToday(), book: '리딩앤 원서 읽기', unit: '', done: true, doneBy: 'readingn' });
      a.schedule.sort((x, y) => x.date.localeCompare(y.date));
      _cache.assignments.find(x => x.id === 'hc-a5').schedule.forEach(s => { if (s.date === ppToday()) { s.done = true; s.doneBy = 'class5'; } });
      swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClsDetail('hc-c1'); await new Promise(r => setTimeout(r, 600));
      const card = document.body.innerText;
      _pgHwStuId = 'hc-s3'; renderClsLessons('hc-c1'); await new Promise(r => setTimeout(r, 300));
      pgDaySheet(ppToday()); await new Promise(r => setTimeout(r, 200));
      const sheet = (document.getElementById('pg-daysheet') || {}).innerText || '';
      return { n: (card.match(/readingn|class5/g) || []).length + (sheet.match(/readingn|class5/g) || []).length, ln: /리딩앤/.test(card) };
    });
    ok("숙제 카드·그날 창에 'readingn' · 'class5' 글자 0곳 (리딩앤 · 클래스5 로)", txt.n === 0 && txt.ln, JSON.stringify(txt));
    await ctx.close();
  }

  console.log('\n[9] 390px — 칸 밖으로 넘치지 않는다');
  {
    const { ctx, page } = await mk({ width: 390, height: 844 });
    await cal(page, 'hc-s1', T);
    const r = await page.evaluate(() => {
      const bad = [...document.querySelectorAll('.pg-cal-card .pg-cell')].filter(c => { const cb = c.getBoundingClientRect(); return [...c.querySelectorAll('.pg-hwc,.pg-hw-head')].some(x => { const b = x.getBoundingClientRect(); return b.width > 0 && (b.right > cb.right + 1 || b.left < cb.left - 1); }); }).length;
      const s = document.querySelector('.pg-hws-row');
      return { bad, ov: document.documentElement.scrollWidth > innerWidth + 1, strip: s ? s.scrollWidth <= s.clientWidth + 1 : false };
    });
    ok('390px — 캘린더 칸의 칩이 칸 밖으로 넘치지 않고 화면도 넘치지 않는다 · 숙제 띠는 줄바꿈', r.bad === 0 && !r.ov && r.strip, JSON.stringify(r));
    const calEl = await page.$('.pg-cal-card'); if (calEl) await calEl.screenshot({ path: path.join(OUT, 'cal_390.png') });
    await ctx.close();
  }

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
