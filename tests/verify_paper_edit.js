require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/paper-edit — 종이의 글을 직접 고치기 (2026-12-07). 오늘은 화요일 2026-12-08 로 고정.
// 가짜 서버만 쓴다(settings 도 가짜 표). 이름 · 책 · 낱말 · 글은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'paperedit') : path.join(__dirname, 'shots', 'paperedit');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const TUE = '2026-12-08';
const pad = n => String(n).padStart(2, '0');
const U1 = 'Unit 1 Made Animals';
const W5 = Array.from({ length: 5 }, (_, i) => ({ word: 'madeword' + (i + 1), ko: '지어낸 뜻 ' + (i + 1), pos: 'noun', en_def: 'a made-up meaning ' + (i + 1), example: 'This is madeword' + (i + 1) + '.' }));
const D = {
  students: [{ id: 'pe-s1', name: '지어낸하늘', grade: '초3', pin: '0001', fee: 0 }, { id: 'pe-s2', name: '지어낸바다', grade: '초3', pin: '0002', fee: 0 }],
  classes: [{ id: 'pe-c1', name: '보기반 고치기', active: true, days: ['화', '목', '금'], studentIds: ['pe-s1', 'pe-s2'], crossSkip: false, commonMaterials: {} }],
  global_textbooks: [{ id: 'pe-tb1', type: 'textbook', title: '지어낸 낱말책', category: '어휘', unitOrder: [U1], units: { [U1]: W5 } }],
  assignments: [],
  lessons: [
    { id: 'pe-l1', sid: 'pe-s1', classId: 'pe-c1', date: '2026-12-04', att: 'normal', materials: { vocab: { book: '지어낸 낱말책', bookId: 'pe-tb1', unit: U1 } } },
    { id: 'pe-l2', sid: 'pe-s1', classId: 'pe-c1', date: '2026-11-20', att: 'normal', materials: {}, polishedCmt: '지어낸 수업 코멘트입니다.' },
    { id: 'pe-l3', sid: 'pe-s2', classId: 'pe-c1', date: '2026-10-16', att: 'normal', materials: {}, polishedCmt: '지어낸 다른 코멘트입니다.' },
  ],
  readings: [{ id: 'pe-r1', sid: 'pe-s1', date: '2026-11-10', title: '지어낸 그림책', via: 'hand' }, { id: 'pe-r2', sid: 'pe-s2', date: '2026-10-10', title: '지어낸 이야기책', via: 'hand' }],
  monthly_reports: [{ id: 'pe-rp1', sid: 'pe-s1', month: '2026-11', status: 'sent', final: '지어낸 선생님 글입니다.' }],
  settings: [],
  tests: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], textbooks: [], messages: [], counsels: [],
};
const writes = { by: {}, n: 0 };
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    try { const b = JSON.parse(req.postData() || 'null'); if (b) { writes.n++; writes.by[t] = (writes.by[t] || 0) + 1;
      (Array.isArray(b) ? b : [b]).forEach(row => {
        if (t === 'settings' && row && row.key) { const i = D.settings.findIndex(x => x.key === row.key); if (i >= 0) D.settings[i] = { key: row.key, value: row.value }; else D.settings.push({ key: row.key, value: row.value }); return; }
        const c = row && (row.data || row); if (!c || !c.id || !D[t]) return; const i = D[t].findIndex(x => x.id === (row.id || c.id)); if (i >= 0) D[t][i] = Object.assign({ id: row.id || c.id }, c); else D[t].push(Object.assign({ id: row.id || c.id }, c)); }); } } catch (e) { }
    return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  }
  if (t === 'settings') {
    const k = u.searchParams.get('key'); let rows = D.settings; if (k && /^eq\./.test(k)) rows = rows.filter(x => x.key === k.slice(3));
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(x => ({ key: x.key, value: x.value }))) });
  }
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = D[tb] || [];
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  const idq = u.searchParams.get('id'); if (idq && /^eq\./.test(idq)) rows = rows.filter(x => x.id === idq.slice(3));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, month: d.month || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}
const resetW = () => { writes.n = 0; writes.by = {}; };
const ptVal = () => (D.settings.find(x => x.key === 'paperText') || {}).value || {};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const mk = async (sess, vp) => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(s => { try { localStorage.setItem('pp_session', JSON.stringify(s)); localStorage.setItem('pp_lastBackup', '2026-12'); localStorage.setItem('pp_wb_hw', '1'); } catch (e) { } }, sess);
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
      window.__w = []; window.__toasts = [];
      window.open = () => { const w = { html: '', prints: 0, document: { open() { }, write(h) { w.html += h; }, close() { } }, focus() { }, print() { w.prints++; }, close() { } }; window.__w.push(w); return w; };
      window.__last = () => (window.__w[window.__w.length - 1] || {}).html || '';
      const _t = window.toast; window.toast = (m, ...a) => { window.__toasts.push(String(m)); try { return _t && _t(m, ...a); } catch (e) { } };
      window.__note = () => ((document.getElementById('pp-pnote') || {}).innerText || '').replace(/\s+/g, ' ');
      window.__click = async re => { const b = [...document.querySelectorAll('#pp-pnote button')].find(x => re.test(x.textContent)); if (b) b.click(); await new Promise(r => setTimeout(r, 600)); return !!b; };
      // 미리 보기 칸 고치기 — 글을 바꾸고 칸 밖으로 (focusout)
      window.__edit = async (el, text) => { if (!el) return false; el.focus(); el.innerText = text; el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); el.blur(); await new Promise(r => setTimeout(r, 500)); return true; };
      window.__fdoc = () => document.getElementById('ppv-f').contentDocument;
      window.__fwait = async () => { for (let i = 0; i < 40; i++) { const d = __fdoc(); if (d && d.readyState === 'complete' && d.body && d.body.children.length) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
    });
    return { ctx, page };
  };
  const { page } = await mk({ role: 'teacher' });
  ok('오늘이 화요일 2026-12-08 로 고정', (await page.evaluate(() => ppToday())) === TUE);

  console.log('\n[1] 주간 플래너 — 표 머리 고치기 · 이번 장만 · 앞으로 계속 · 되돌리기');
  await page.evaluate(async () => { swTab('t-dash'); await new Promise(r => setTimeout(r, 200)); wpOpen('pe-c1'); _wpSet('pick', 'all'); _wpSet('from', '2026-12-08'); _WP.view = 'pe-s1'; wpPaint(); await new Promise(r => setTimeout(r, 200)); });
  resetW();
  let r = await page.evaluate(async () => {
    const th = document.querySelector('#wp-view [data-pk="wp.th2"]');
    const before = th ? th.textContent : '';
    await __edit(th, '이번 주 수업');
    const st = { before, note: __note(), mine: (document.querySelector('#wp-view [data-pk="wp.th2"]') || {}).textContent };
    await __click(/^이번 장만$/);
    st.noteGone = !document.getElementById('pp-pnote');
    _WP.view = 'pe-s2'; wpPaint(); await new Promise(r => setTimeout(r, 100));
    st.other = (document.querySelector('#wp-view [data-pk="wp.th2"]') || {}).textContent;
    _WP.view = 'pe-s1'; wpPaint(); await new Promise(r => setTimeout(r, 100));
    st.back = (document.querySelector('#wp-view [data-pk="wp.th2"]') || {}).textContent;
    st.mark = !!document.querySelector('#wp-view [data-pk="wp.th2"].pp-ed');
    return st;
  });
  ok("'수업에서 할 것' → '이번 주 수업' — 알림 띠 ''수업에서 할 것' → '이번 주 수업'' + [이번 장만] [앞으로 계속] [되돌리기]", r.before === '수업에서 할 것' && /'수업에서 할 것' → '이번 주 수업'/.test(r.note) && /이번 장만/.test(r.note) && /앞으로 계속/.test(r.note) && /되돌리기/.test(r.note), r.note);
  ok('[이번 장만] → 그 장에만 (고친 표시) · 다른 학생의 장은 기본 글 · 서버 쓰기 0건(기기의 초안)', r.back === '이번 주 수업' && r.mark && r.other === '수업에서 할 것' && !writes.n, JSON.stringify({ r, w: writes.by }));
  resetW();
  r = await page.evaluate(async () => {
    const th = document.querySelector('#wp-view [data-pk="wp.th3"]');
    await __edit(th, '집에서 할 것');
    await __click(/^앞으로 계속$/);
    const st = { note: __note(), fw: (_cache.settings.paperText || {})['wp.th3'] };
    _WP.view = 'pe-s2'; wpPaint(); await new Promise(r => setTimeout(r, 100));
    st.other = (document.querySelector('#wp-view [data-pk="wp.th3"]') || {}).textContent;
    closeM('m-wp'); wpOpen('pe-c1'); _wpSet('from', '2026-12-15'); await new Promise(r => setTimeout(r, 100));
    st.fresh = (document.querySelector('#wp-view [data-pk="wp.th3"]') || {}).textContent;
    return st;
  });
  ok("[앞으로 계속] → settings.paperText 쓰기 1건 · 다른 학생의 장과 새로 연 창에도 '집에서 할 것'", writes.by.settings === 1 && ptVal()['wp.th3'] === '집에서 할 것' && r.other === '집에서 할 것' && r.fresh === '집에서 할 것', JSON.stringify({ r, w: writes.by }));
  resetW();
  r = await page.evaluate(async () => { const ok1 = await __click(/^되돌리기$/); await new Promise(r => setTimeout(r, 200)); wpPaint(); return { ok1, th: (document.querySelector('#wp-view [data-pk="wp.th3"]') || {}).textContent, fw: (_cache.settings.paperText || {})['wp.th3'] }; });
  ok("[되돌리기] → 기본값이 전과 같다 ('숙제') · settings 쓰기 1건", r.ok1 && r.th === '숙제' && r.fw === undefined && !('wp.th3' in ptVal()) && writes.by.settings === 1, JSON.stringify({ r, w: writes.by }));

  console.log('\n[2] 큰 제목 — 값 자리 {이름}');
  resetW();
  r = await page.evaluate(async () => {
    _wpSet('from', '2026-12-08'); _WP.view = 'pe-s1'; wpPaint(); await new Promise(r => setTimeout(r, 100));
    const t = document.querySelector('#wp-view [data-pk="wp.title"]'); const before = t.textContent;
    await __edit(t, before.replace('의 한 주', '의 이번 주 계획'));
    await __click(/^앞으로 계속$/);
    _WP.view = 'pe-s2'; wpPaint(); await new Promise(r => setTimeout(r, 100));
    return { before, tpl: (_cache.settings.paperText || {})['wp.title'], other: (document.querySelector('#wp-view [data-pk="wp.title"]') || {}).textContent };
  });
  ok("'하늘이의 한 주' → '하늘이의 이번 주 계획' [앞으로 계속] → 틀 '{이름}의 이번 주 계획' · 다른 학생은 '바다의 이번 주 계획'", /하늘이의 한 주$/.test(r.before) && r.tpl === '{이름}의 이번 주 계획' && ptVal()['wp.title'] === '{이름}의 이번 주 계획' && /[^이]바다의 이번 주 계획$/.test(r.other), JSON.stringify(r));
  r = await page.evaluate(async () => {
    _WP.tab = 'back'; _WP.view = 'pe-s1'; wpPaint(); await new Promise(r => setTimeout(r, 100));
    const v = document.querySelector('#wp-view .wp-num-v'); const before = v.textContent; __toasts.length = 0; v.click(); await new Promise(r => setTimeout(r, 100));
    return { editable: v.isContentEditable, toast: __toasts.join('|'), before, after: v.textContent };
  });
  ok("숫자 칸의 값을 누르면 고쳐지지 않고 '자료에서 오는 값이에요'", !r.editable && /자료에서 오는 값이에요/.test(r.toast) && r.before === r.after, JSON.stringify(r));
  r = await page.evaluate(async () => {
    _WP.tab = 'front'; wpPaint(); await new Promise(r => setTimeout(r, 100));
    const t = document.querySelector('#wp-view [data-pk="wp.th2s"]');
    await __edit(t, '<b>굵게</b>'); ppeThisOnly();
    const t2 = document.querySelector('#wp-view [data-pk="wp.circle"]');
    await __edit(t2, 'ㄱ'.repeat(201)); ppeThisOnly();
    const t3 = document.querySelector('#wp-view [data-pk="wp.th1"]');
    await __edit(t3, ''); ppeThisOnly();
    const sheets = _wpSheets(); const html = wpPrintHtml(sheets);
    return { html, circle: (_wpEdits('pe-s1').pt['wp.circle'] || '').length, th1: (document.querySelector('#wp-view [data-pk="wp.th1"]') || {}).textContent };
  });
  ok("'<b>굵게</b>' 를 넣으면 글자 그대로 찍힌다 · 201자 → 200자 · 표 머리를 비우면 기본 글('날짜')", /&lt;b&gt;굵게&lt;\/b&gt;/.test(r.html) && !/<b>굵게<\/b>/.test(r.html) && r.circle === 200 && r.th1 === '날짜', JSON.stringify({ c: r.circle, th1: r.th1 }));
  ok('인쇄 문서(새 창 HTML)에 contenteditable · 점선 밑줄 · 고친 표시 없음', !/contenteditable|pp-ed|data-pk|dotted/.test(r.html), '');
  await page.evaluate(() => { wpReset(); closeM('m-wp'); });

  console.log('\n[3] 단어장 — 앱 안 미리 보기 · 낱말 뜻 · 교재에도 고치기 · 안내 한 줄 · 인쇄 뒤 다시 열기');
  resetW();
  r = await page.evaluate(async () => {
    wbOpen('pe-c1', '2026-12-04', 'pe-s1'); await new Promise(r => setTimeout(r, 200));
    const n0 = __w.length;
    await wbPrint(true); await __fwait();
    return { view: getComputedStyle(document.getElementById('m-ppv')).display !== 'none', newTab: __w.length - n0, ce: __fdoc().querySelectorAll('[contenteditable]').length };
  });
  ok('[미리 보기] 가 새 탭이 아니라 앱 안 창으로 · 고칠 칸이 있다', r.view && r.newTab === 0 && r.ce > 10, JSON.stringify(r));
  r = await page.evaluate(async () => {
    const d = __fdoc(); const k = [...d.querySelectorAll('[data-pw]')].find(x => /\|ko$/.test(x.dataset.pw) && /madeword1\|/.test(x.dataset.pw));
    k.focus(); k.innerText = '고친 뜻 하나'; k.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); await new Promise(r => setTimeout(r, 400)); await __fwait();
    const d2 = __fdoc();
    const fix = d2.querySelector('.pp-tb-fix');
    const st = { shown: /고친 뜻 하나/.test(d2.body.innerText), fix: !!fix, n: (document.getElementById('ppv-n') || {}).textContent, tb: _cache.globalTextbooks.find(b => b.id === 'pe-tb1').units['Unit 1 Made Animals'][0].ko };
    const tip = d2.querySelector('.tip [data-pk="wb.tip"]');
    tip.focus(); tip.innerText = ''; tip.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); await new Promise(r => setTimeout(r, 400)); ppeThisOnly(); await __fwait();
    return st;
  });
  ok("낱말 뜻을 고치면 그 장에만 · 교재 자료는 그대로 · 'global_textbooks' 쓰기 0건 · '교재에도 고치기' 단추 · '고친 글 1곳'", r.shown && r.fix && r.tb === '지어낸 뜻 1' && !writes.by.global_textbooks && /고친 글 1곳/.test(r.n), JSON.stringify({ r, w: writes.by }));
  r = await page.evaluate(async () => {
    const fix = __fdoc().querySelector('.pp-tb-fix'); fix.click(); await new Promise(r => setTimeout(r, 500));
    const st = { tbOpen: document.getElementById('m-tbook-detail').classList.contains('open'), tbId: document.getElementById('tu-tb-id').value, unit: _tuCurUnit };
    closeM('m-tbook-detail'); return st;
  });
  ok("'교재에도 고치기' → 그 교재 단원의 낱말을 고치는 지금의 창이 열린다", r.tbOpen && r.tbId === 'pe-tb1' && r.unit === 'Unit 1 Made Animals', JSON.stringify(r));
  resetW();
  r = await page.evaluate(async () => {
    wbOpen('pe-c1', '2026-12-04', 'pe-s1'); await new Promise(r => setTimeout(r, 200));
    const cb = document.getElementById('wb-hw'); if (cb) cb.checked = true;
    await wbPrint(false); await new Promise(r => setTimeout(r, 500));
    const html = __last();
    const hw = _cache.assignments.find(a => a.sid === 'pe-s1' && a.wb && a.wb.lessonDate === '2026-12-04');
    closeM('m-wb');
    wbOpen('pe-c1', '2026-12-04', 'pe-s1'); await new Promise(r => setTimeout(r, 200));
    await wbPrint(true); await __fwait();
    const again = /고친 뜻 하나/.test(__fdoc().body.innerText);
    ppvClose(); closeM('m-wb');
    return { tip: /class="tip"/.test(html), edited: /고친 뜻 하나/.test(html), txt: hw && hw.wb && hw.wb.txt, again, ce: /contenteditable|pp-tb-fix|data-pw/.test(html), draft: localStorage.getItem('pp_pdraft_wb_pe-s1_2026-12-04') };
  });
  ok('아래 안내 한 줄을 비우면 인쇄에 그 줄이 없다 · 고친 뜻은 인쇄에 · 인쇄 문서에 고치기 칸 · 단추 0', !r.tip && r.edited && !r.ce, JSON.stringify({ tip: r.tip, e: r.edited, ce: r.ce }));
  ok('인쇄한 뒤 다시 열면 고친 글 그대로 (그 날 단어장 숙제의 a.wb.txt) · 초안은 비운다', r.txt && Object.values(r.txt).includes('고친 뜻 하나') && r.again && !r.draft && writes.by.assignments === 1, JSON.stringify({ txt: r.txt, w: writes.by }));

  console.log('\n[4] 학습 리포트 — 묶음 제목 · 선생님 글 · 학부모 화면의 인쇄');
  resetW();
  r = await page.evaluate(async () => {
    await printReport('pe-s1', '2026-11', { preview: true }); await __fwait();
    const d = __fdoc(); const h = d.querySelector('[data-pk="rp.h4"]');
    const st = { view: getComputedStyle(document.getElementById('m-ppv')).display !== 'none', h4: h && h.textContent };
    h.focus(); h.innerText = '수업에서 본 하늘이'; h.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); await new Promise(r => setTimeout(r, 400));
    st.note = __note();
    await __click(/^앞으로 계속$/); await __fwait();
    st.tpl = (_cache.settings.paperText || {})['rp.h4'];
    let called = null; const o = openReportEditor; openReportEditor = (a, b) => { called = [a, b]; };
    try { const n = __fdoc().querySelector('[data-act="rpEdit"]'); n.click(); await new Promise(r => setTimeout(r, 200)); } finally { openReportEditor = o; }
    st.called = called; st.closed = getComputedStyle(document.getElementById('m-ppv')).display === 'none';
    await printReport('pe-s2', '2026-10', {}); st.other = __last();
    return st;
  });
  ok("[미리 보기] — 앱 안 창 · 묶음 제목 '수업에서 본 모습' 을 고치고 [앞으로 계속] → settings 쓰기 1건", r.view && r.h4 === '수업에서 본 모습' && /'수업에서 본 모습' → '수업에서 본 하늘이'/.test(r.note) && r.tpl === '수업에서 본 하늘이' && writes.by.settings === 1, JSON.stringify({ h4: r.h4, n: r.note, w: writes.by }));
  ok('다른 달 · 다른 학생의 리포트에도 고친 제목', /<h2>수업에서 본 하늘이<small>/.test(r.other), '');
  ok('선생님 글을 누르면 리포트 편집기가 열린다 (종이에서만 다르게 고치지 않는다)', JSON.stringify(r.called) === '["pe-s1","2026-11"]' && r.closed, JSON.stringify(r.called));
  {
    const P = await mk({ role: 'parent', sid: 'pe-s1' }, { width: 390, height: 780 });
    await P.page.waitForFunction(() => { try { return document.getElementById('s-parent').classList.contains('active'); } catch (e) { return false; } }, null, { timeout: 30000 }).catch(() => { });
    const pr = await P.page.evaluate(async () => { await printReport('pe-s1', '2026-11'); return __last(); });
    ok("학부모 화면에서 연 리포트 인쇄 — 고친 제목 '수업에서 본 하늘이' · contenteditable 0곳", /<h2>수업에서 본 하늘이<small>/.test(pr) && !/contenteditable/.test(pr), String(pr.length));
    await P.ctx.close();
  }

  console.log('\n[5] 설정 → 종이 글');
  resetW();
  r = await page.evaluate(async () => {
    swTab('t-cfg'); await new Promise(r => setTimeout(r, 300));
    try { cfgGoto('cfg-papertext'); } catch (e) { }
    cfgPaperTextPaint();
    const rows = () => [...document.querySelectorAll('#cfg-papertext .cfg-pt-row')].filter(x => x.offsetParent !== null).map(x => x.dataset.k);
    const all = rows().length;
    _cfgPtOnly = true; cfgPaperTextPaint(); const only = rows();
    const b = document.querySelector('#cfg-papertext .cfg-pt-row[data-k="rp.h4"] .cfg-pt-def'); if (b) b.click(); await new Promise(r => setTimeout(r, 500));
    const after1 = Object.keys(_cache.settings.paperText || {});
    const oc = askConfirm; askConfirm = (t, m, l, c, fn) => fn();
    try { const ab = [...document.querySelectorAll('#cfg-papertext .cfg-pt-foot button')].find(x => /모두 기본으로/.test(x.textContent)); if (ab) ab.click(); await new Promise(r => setTimeout(r, 500)); } finally { askConfirm = oc; }
    _cfgPtOnly = false; cfgPaperTextPaint();
    return { all, only, after1, after2: Object.keys(_cache.settings.paperText || {}), tplShown: (document.querySelector('#cfg-papertext .cfg-pt-row[data-k="wp.title"] input') || {}).value };
  });
  ok("고친 자리만 보기 → 고친 두 곳(wp.title · rp.h4)만 · 값 자리는 {이름} 꼴로 보인다", r.all > 40 && r.only.length === 2 && r.only.includes('wp.title') && r.only.includes('rp.h4'), JSON.stringify({ all: r.all, only: r.only }));
  ok('[기본으로] → 그 자리만 기본 글 · [모두 기본으로] → settings.paperText 가 빈다', JSON.stringify(r.after1) === '["wp.title"]' && r.after2.length === 0 && JSON.stringify(ptVal()) === '{}' && writes.by.settings === 2 && r.tplShown === '{이름}의 한 주', JSON.stringify({ a1: r.after1, a2: r.after2, w: writes.by, t: r.tplShown }));

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
