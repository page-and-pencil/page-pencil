require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/no-dead-end — 막히던 곳에서 그 자리로 이어 가기 · 책 탭 교재 표 정리 (2026-12-06). 오늘은 2026-12-06(일) 로 고정.
// 가짜 서버만 쓴다. 이름·책은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'nodead') : path.join(__dirname, 'shots', 'nodead');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const TODAY = '2026-12-06';
const at = ds => new Date(ds + 'T12:00:00+09:00');
const SID = 'nd-s1';
const U = n => Array.from({ length: n }, (_, i) => 'Unit ' + (i + 1));
const TB = (id, title, cat, extra) => Object.assign({ id, type: 'textbook', title, category: cat, unitOrder: U(6), units: Object.fromEntries(U(6).map(k => [k, [{ word: 'w', ko: '뜻' }]])) }, extra || {});
const D = {
  students: [{ id: SID, name: '지어낸학생', grade: '초4', pin: '0001', fee: 0 }],
  classes: [{ id: 'nd-c1', name: '보기반 이어가기', active: true, days: ['금'], studentIds: [SID], crossSkip: false, autoHw: false,
    classActs: [{ id: 'nd-act', label: '지어낸 활동', days: [] }],
    commonMaterials: { grammar: { book: '지어낸 외톨이 어법', bookId: 'nd-g1', unit: 'Unit 1' } } }],
  global_textbooks: [TB('nd-g1', '지어낸 외톨이 어법', '어법'), TB('nd-t1', '지어낸 겹친 교재', '어휘'), TB('nd-t2', '지어낸 쉬는 교재', '리딩'), TB('nd-t3', '지어낸 클래스5 교재', '리딩'),
    TB('nd-t4', '지어낸 숙제 교재', '리딩'), TB('nd-t5', '지어낸 새 교재', '리딩'), TB('nd-t6', '지어낸 요즘 교재', '리딩'), TB('nd-t7', '지어낸 수업 없는 교재', '리딩')],
  textbooks: [
    // 같은 bookId 두 줄 — 하나는 최근 수업이 있는 이름(위) · 하나는 옛 이름
    { id: 'nd-r1', sid: SID, title: '지어낸 겹친 교재', type: '교재', bookId: 'nd-t1', currentUnit: 'Unit 3', active: true },
    { id: 'nd-r2', sid: SID, title: '지어낸 겹친 교재 (옛 이름)', type: '교재', bookId: 'nd-t1', currentUnit: '', active: true },
    { id: 'nd-r3', sid: SID, title: '지어낸 쉬는 교재', type: '교재', bookId: 'nd-t2', active: true },               // 마지막 수업 40일 전 → 쉼
    { id: 'nd-r4', sid: SID, title: '지어낸 클래스5 교재', type: '교재', bookId: 'nd-t3', via: 'class5', active: true },   // 수업 없음이어도 위
    { id: 'nd-r5', sid: SID, title: '지어낸 숙제 교재', type: '교재', bookId: 'nd-t4', active: true },               // 끝나지 않은 숙제 → 위
    { id: 'nd-r6', sid: SID, title: '지어낸 새 교재', type: '교재', bookId: 'nd-t5', active: true, addedAt: '2026-11-20' }, // 30일 안에 넣음 → 위
    { id: 'nd-r7', sid: SID, title: '지어낸 요즘 교재', type: '교재', bookId: 'nd-t6', active: true },               // 10일 전 수업 → 위
    { id: 'nd-r8', sid: SID, title: '지어낸 수업 없는 교재', type: '교재', bookId: 'nd-t7', active: true },           // 수업 없음 → 쉼
  ],
  lessons: [
    { id: 'nd-l1', sid: SID, classId: 'nd-c1', date: '2026-11-27', att: 'normal', materials: { vocab: { book: '지어낸 겹친 교재', bookId: 'nd-t1', unit: 'Unit 3' }, reading: { book: '지어낸 요즘 교재', bookId: 'nd-t6', unit: 'Unit 2' } } },
    { id: 'nd-l2', sid: SID, classId: 'nd-c1', date: '2026-10-27', att: 'normal', materials: { reading: { book: '지어낸 쉬는 교재', bookId: 'nd-t2', unit: 'Unit 1' }, vocab: { book: '지어낸 겹친 교재 (옛 이름)', bookId: 'nd-t1', unit: 'Unit 1' } } },
  ],
  assignments: [{ id: 'nd-a1', sid: SID, category: 'recur', type: 'textbook', bookId: 'nd-t4', bookTitle: '지어낸 숙제 교재', date: '2026-12-01', due: '2026-12-20', schedule: [{ date: '2026-12-01', book: '지어낸 숙제 교재', unit: 'Unit 1', done: true }, { date: '2026-12-08', book: '지어낸 숙제 교재', unit: 'Unit 2' }] }],
  tests: [], readings: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], messages: [], counsels: [],
};
const writes = { by: {}, n: 0, rows: [] };
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    try { const b = JSON.parse(req.postData() || 'null'); if (b) { writes.n++; writes.by[t] = (writes.by[t] || 0) + 1;
      (Array.isArray(b) ? b : [b]).forEach(row => { const c = row && (row.data || row); writes.rows.push({ t, c }); if (!c || !c.id || !D[t]) return; const i = D[t].findIndex(x => x.id === c.id); if (i >= 0) D[t][i] = JSON.parse(JSON.stringify(c)); else D[t].push(c); }); } } catch (e) { }
    return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  }
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = D[tb] || [];
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  const idq = u.searchParams.get('id'); if (idq && /^eq\./.test(idq)) rows = rows.filter(x => x.id === idq.slice(3));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}
const resetW = () => { writes.n = 0; writes.by = {}; writes.rows = []; };
const MEASURE = ({ sel }) => {
  const roots = [...document.querySelectorAll(sel)]; if (!roots.length) return null;
  const vis = e => { const b = e.getBoundingClientRect(); if (!(b.width > 0 && b.height > 0)) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const all = roots.flatMap(root => [root, ...root.querySelectorAll('*')]).filter(vis);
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
  await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', '2026-12'); localStorage.setItem('pp_pgView', 'cal');
    const a = JSON.parse(sessionStorage.getItem('pp_auth') || 'null'); if (a && a.access_token) sessionStorage.setItem('pp_auth', JSON.stringify(Object.assign(a, { expires_at: Date.now() + 30 * 864e5 }))); } catch (e) { } });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(at(TODAY));
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  page.on('dialog', d => d.dismiss().catch(() => { }));
  await page.route('**/rest/v1/**', serve);
  await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
  await page.waitForFunction(() => { const e = document.getElementById('s-teacher'); return e && getComputedStyle(e).display !== 'none'; }, null, { timeout: 30000 }).catch(() => { });
  await wait(1500);
  ok('오늘이 2026-12-06 으로 고정', (await page.evaluate(() => ppToday())) === TODAY);
  const note = () => page.evaluate(() => { const n = document.getElementById('hf-note'); return n ? { t: n.innerText.replace(/\s+/g, ' '), btns: [...n.querySelectorAll('button')].map(b => b.textContent.trim()) } : null; });

  console.log('\n[1] 활동 칩 — 그 날 수업 기록이 없을 때');
  await page.evaluate(async () => { swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClsDetail('nd-c1'); await new Promise(r => setTimeout(r, 400)); });
  resetW();
  await page.evaluate(async () => { await pgActToggle('nd-c1', '2026-12-04', 'nd-act'); });
  let n1 = await note();
  ok("토스트 대신 알림 띠 '그 날 수업 기록이 아직 없어요' · [그 날 수업 기록 만들기] · × · 쓰기 0", n1 && /그 날 수업 기록이 아직 없어요/.test(n1.t) && n1.btns.includes('그 날 수업 기록 만들기') && n1.btns.includes('×') && writes.n === 0, JSON.stringify(n1));
  await page.screenshot({ path: path.join(OUT, 'note_act.png') });
  judge('알림 띠', await page.evaluate(MEASURE, { sel: '#hf-note' }));
  await page.evaluate(() => [...document.querySelectorAll('#hf-note button')].find(b => b.textContent.trim() === '그 날 수업 기록 만들기').click());
  await wait(900);
  const rec = await page.evaluate(() => ({ cls: document.getElementById('cl-class-id').value, date: document.getElementById('cl-date').value, act: !!(document.querySelector('#cl-acts input[data-act="nd-act"]') || {}).checked, note: !!document.getElementById('hf-note') }));
  ok('단추 → 그 반 · 그 날(12/4) 수업 기록 창 · 누른 활동에 체크 · 띠는 닫힘', rec.cls === 'nd-c1' && rec.date === '2026-12-04' && rec.act && !rec.note, JSON.stringify(rec));
  await page.evaluate(async () => { await saveClassLesson(); await new Promise(r => setTimeout(r, 900)); try { closeM('m-notify'); } catch (e) { } });
  const saved = await page.evaluate(() => (_cache.lessons || []).filter(l => l.classId === 'nd-c1' && l.date === '2026-12-04' && !l._deleted).map(l => l.acts || []));
  ok('저장하면 그 날 수업 기록에 그 활동이 적힌다', saved.length >= 1 && saved.every(a => a.includes('nd-act')) && writes.by.lessons >= 1, JSON.stringify({ saved, w: writes.by }));
  // 8초 뒤 사라짐
  await page.evaluate(async () => { await pgActToggle('nd-c1', '2026-11-20', 'nd-act'); });
  const t0 = !!(await note());
  await wait(8400);
  ok('알림 띠는 8초 뒤 사라진다', t0 && !(await note()), '');

  console.log('\n[2] 다음 교재 — 고를 교재가 없을 때');
  await page.evaluate(() => pgPickNext('nd-c1', 'grammar'));
  const n2 = await note();
  ok("'추가할 수 있는 교재가 없어요' · [교재 등록하기]", n2 && /추가할 수 있는 교재가 없어요/.test(n2.t) && n2.btns.includes('교재 등록하기'), JSON.stringify(n2));
  await page.evaluate(() => [...document.querySelectorAll('#hf-note button')].find(b => b.textContent.trim() === '교재 등록하기').click());
  await wait(400);
  const reg = await page.evaluate(() => ({ open: document.getElementById('m-tbook-detail').classList.contains('open') || getComputedStyle(document.getElementById('m-tbook-detail')).display !== 'none', title: document.getElementById('tbook-modal-title').textContent, id: document.getElementById('tbook-edit-id').value }));
  ok("단추 → 교재 등록 창('교재 추가', 빈 칸)", reg.open && reg.title === '교재 추가' && reg.id === '', JSON.stringify(reg));
  await page.evaluate(() => closeM('m-tbook-detail'));

  console.log('\n[3] 시리즈 이어서 — 시리즈가 없을 때');
  await page.evaluate(() => { const r = document.createElement('div'); r.className = 'sr'; r.id = 'nd-fake-row'; r.innerHTML = '<select data-f="book"><option value="지어낸 외톨이 어법" data-bk-id="nd-g1" selected>지어낸 외톨이 어법</option></select><button type="button" id="nd-chain">이어서</button>'; document.body.appendChild(r); ecChainSeries(document.getElementById('nd-chain')); });
  const n3 = await note();
  ok("''지어낸 외톨이 어법'에 시리즈 정보가 없어요' · [시리즈 지정]", n3 && /지어낸 외톨이 어법'에 시리즈 정보가 없어요/.test(n3.t) && n3.btns.includes('시리즈 지정'), JSON.stringify(n3));
  await page.evaluate(() => [...document.querySelectorAll('#hf-note button')].find(b => b.textContent.trim() === '시리즈 지정').click());
  await wait(900);
  const ser = await page.evaluate(() => ({ id: document.getElementById('tbook-edit-id').value, title: document.getElementById('tbook-title').value, focus: document.activeElement && document.activeElement.id }));
  ok('단추 → 그 교재의 편집 창 · 시리즈 칸에 커서', ser.id === 'nd-g1' && ser.title === '지어낸 외톨이 어법' && ser.focus === 'tbook-series', JSON.stringify(ser));
  await page.evaluate(() => { closeM('m-tbook-detail'); document.getElementById('nd-fake-row').remove(); });

  console.log('\n[4] 학생 → 책 — 교재 표');
  await page.evaluate(async sid => { openStuPanelTab(sid, 'sp-reading'); await new Promise(r => setTimeout(r, 700)); swSpTab('sp-reading'); await new Promise(r => setTimeout(r, 300)); }, SID);
  const SERVER0 = JSON.stringify(D.textbooks);   // 위 [1] 의 수업 기록 저장이 반 교재 줄을 하나 더했다 — 책 탭을 열기 직전 값과 견준다
  const bk = () => page.evaluate(() => { const sec = [...document.querySelectorAll('#sp-books section')].find(s => /^교재/.test((s.querySelector('.pl-sec-t') || {}).textContent || ''));
    const main = sec ? [...sec.querySelectorAll(':scope > .pl-table-wrap tbody tr')].map(tr => tr.dataset.tb || tr.querySelector('.sp-bk-t').textContent) : [];
    const rest = sec ? sec.querySelector('.sp-tb-rest') : null;
    return { main, head: sec ? sec.querySelector('.pl-sec-aux').textContent : '', rest: rest ? rest.querySelector('.pl-fold-btn').textContent.replace(/\s+/g, ' ').trim() : '', restRows: rest ? [...rest.querySelectorAll('tbody tr')].map(tr => tr.dataset.tb) : [], dup: ((sec && sec.querySelector('tr[data-tb="nd-r1"] .sp-bk-dup')) || {}).textContent || '' }; });
  let b1 = await bk();
  ok('같은 bookId 두 줄 → 한 줄(최근 수업이 있는 줄) · \'겹친 줄 2\'', b1.main.includes('nd-r1') && !b1.main.includes('nd-r2') && b1.dup === '겹친 줄 2', JSON.stringify(b1));
  ok("40일 전 수업 · 수업 없는 교재 → '쉬는 교재 2권'(접힘)", /쉬는 교재\s*2권/.test(b1.rest) && !b1.main.includes('nd-r3') && !b1.main.includes('nd-r8') && b1.restRows.length === 0, JSON.stringify(b1));
  ok('클래스5 줄 · 끝나지 않은 숙제 교재 · 30일 안에 넣은 줄 · 요즘 수업 교재는 위에', ['nd-r4', 'nd-r5', 'nd-r6', 'nd-r7'].every(i => b1.main.includes(i)), b1.main.join(','));
  ok('서버 줄은 그대로(표시만 바뀜)', JSON.stringify(D.textbooks) === SERVER0, '');
  await page.screenshot({ path: path.join(OUT, 'books.png') });
  judge('책 탭 교재 표', await page.evaluate(MEASURE, { sel: '#sp-books section' }));
  // 겹친 줄 정리
  await page.evaluate(() => document.querySelector('#sp-books tr[data-tb="nd-r1"] .pl-more').click());
  const m1 = await page.evaluate(() => [...document.querySelectorAll('#pl-menu .pl-menu-i')].map(b => b.textContent.trim()));
  ok("⋯ 에 '겹친 줄 정리'", m1.includes('겹친 줄 정리'), m1.join(','));
  resetW();
  await page.evaluate(async () => { [...document.querySelectorAll('#pl-menu .pl-menu-i')].find(b => b.textContent.trim() === '겹친 줄 정리').click(); await new Promise(r => setTimeout(r, 700)); });
  const tr = writes.rows.filter(r => r.t === 'textbooks');
  ok('정리 → 휴지통 쓰기 1건(옛 이름 줄 · _deleted) · 남긴 줄은 그대로', writes.n === 1 && tr.length === 1 && tr[0].c.id === 'nd-r2' && tr[0].c._deleted === true && D.textbooks.find(x => x.id === 'nd-r1').currentUnit === 'Unit 3', JSON.stringify(writes.by));
  b1 = await bk();
  ok("정리 뒤 '겹친 줄' 표시 없음 · 옛 이름이 수업에서 뽑은 줄로 되살아나지 않음", b1.main.includes('nd-r1') && !b1.dup && !b1.main.some(x => /옛 이름/.test(x)), JSON.stringify(b1));
  // 쉬는 교재 펼치기 → 다시 쓰기
  await page.evaluate(async () => { document.querySelector('#sp-books .sp-tb-rest .pl-fold-btn').click(); await new Promise(r => setTimeout(r, 300)); });
  b1 = await bk();
  ok('펼치면 쉬는 교재 두 줄', b1.restRows.sort().join(',') === 'nd-r3,nd-r8', JSON.stringify(b1.restRows));
  await page.evaluate(() => document.querySelector('#sp-books .sp-tb-rest tr[data-tb="nd-r3"] .pl-more').click());
  const m2 = await page.evaluate(() => [...document.querySelectorAll('#pl-menu .pl-menu-i')].map(b => b.textContent.trim()));
  ok("쉬는 교재 ⋯ — '다시 쓰기' · '끝냄으로'", m2.includes('다시 쓰기') && m2.includes('끝냄으로'), m2.join(','));
  resetW();
  await page.evaluate(async () => { [...document.querySelectorAll('#pl-menu .pl-menu-i')].find(b => b.textContent.trim() === '다시 쓰기').click(); await new Promise(r => setTimeout(r, 700)); });
  b1 = await bk();
  ok("'다시 쓰기' → 위로 올라간다 · 쓰기 1건(keepAt)", b1.main.includes('nd-r3') && !b1.restRows.includes('nd-r3') && /쉬는 교재\s*1권/.test(b1.rest) && writes.n === 1 && D.textbooks.find(x => x.id === 'nd-r3').keepAt === TODAY, JSON.stringify({ b1, w: writes.by }));
  const wn = await page.evaluate(() => PP_WHATSNEW.some(w => w.title === '막히던 곳 — 수업 기록 · 교재 등록 · 시리즈 지정으로 바로 가는 단추가 생겼어요'));
  ok('PP_WHATSNEW 한 줄', wn);
  await ctx.close();

  console.log('\n[5] 390px');
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR' });
  await ctx2.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', '2026-12');
    const a = JSON.parse(sessionStorage.getItem('pp_auth') || 'null'); if (a && a.access_token) sessionStorage.setItem('pp_auth', JSON.stringify(Object.assign(a, { expires_at: Date.now() + 30 * 864e5 }))); } catch (e) { } });
  const p2 = await ctx2.newPage();
  await p2.clock.setFixedTime(at(TODAY));
  p2.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await p2.route('**/rest/v1/**', serve);
  await p2.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  await p2.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p2.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
  await wait(1500);
  await p2.evaluate(async () => { await pgActToggle('nd-c1', '2026-11-20', 'nd-act'); });
  const w390 = await p2.evaluate(() => { const n = document.getElementById('hf-note'); const r = n ? n.getBoundingClientRect() : null; return { doc: document.documentElement.scrollWidth, r: r ? [Math.round(r.left), Math.round(r.right)] : null }; });
  ok('390px — 알림 띠가 화면 안 · 옆 넘침 0', w390.r && w390.r[0] >= 0 && w390.r[1] <= 390 && w390.doc <= 390, JSON.stringify(w390));
  judge('390px 알림 띠', await p2.evaluate(MEASURE, { sel: '#hf-note' }));
  await ctx2.close();

  ok('콘솔 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  await browser.close();
  console.log('\n통과 ' + pass.length + ' / 실패 ' + fail.length);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
