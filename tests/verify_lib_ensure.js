require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/lib-ensure — 원서 DB 에 없는 책도 그 자리에서 넣기 (ppLibEnsure · ppLibLookup) (2026-12-06)
// 가짜 서버 · 가짜 Open Library · 가짜 Google Books 만 쓴다. 책 이름은 지어낸 것만.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const SID = 'le-s1';
const D = {
  students: [{ id: SID, name: '지어낸책학생', grade: '초4', pin: '0001', fee: 0 }],
  classes: [], lessons: [], readings: [], textbooks: [], logs: [], assignments: [], tests: [], vocab_cards: [], notices: [], homeworks: [], messages: [], counsels: [],
  global_textbooks: [{ id: 'le-lib1', type: 'library', title: 'What a Din!', series: 'Made Up Readers' }],
  // 옛 library 표 — 앱이 평소 읽지 않는 표
  library: [
    { id: 'old-1', title: 'Made Up Treehouse Mystery', series: 'Made Up Treehouse', ar: 2.6, arLevel: '2.6', level: 'L3', coverUrl: 'https://books.google.com/fake-cover-1', publisher: 'Fake Pub', pages: 70 },
    { id: 'old-2', title: 'Old Csv Book', series: 'Fake Old', ar: 3.1, coverUrl: 'https://covers.openlibrary.org/b/id/999-M.jpg' },
    // (fix/polish-1206) 시리즈 이름으로만 찾을 수 있는 책 일곱 권 — 순서(ortSeq)를 섞어 둔다
    ...['Fake Hut Seven', 'Fake Hut One', 'Fake Hut Three', 'Fake Hut Two', 'Fake Hut Five', 'Fake Hut Four', 'Fake Hut Six'].map((t, i) => ({ id: 'old-h' + i, title: t, series: 'Fake Magic Hut', ar: 2.5, ortSeq: [7, 1, 3, 2, 5, 4, 6][i] })),
  ],
};
const writes = { by: {}, bodies: [] };
const ext = [];
function serve(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    try { const b = JSON.parse(req.postData() || 'null'); if (b) { writes.by[t] = (writes.by[t] || 0) + 1; writes.bodies.push({ t, b: b.data || b });
      const c = b.data || b; if (c && c.id && D[t] && t !== 'library') { const i = D[t].findIndex(x => x.id === c.id); if (i >= 0) D[t][i] = c; else D[t].push(c); } } } catch (e) { }
    return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  }
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = D[tb] || [];
  if (tb === 'library') {
    const il = u.searchParams.get('data->>title');
    if (il && /^ilike\./.test(il)) { const re = new RegExp('^' + il.slice(6).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i'); rows = rows.filter(x => re.test(x.title)); }
    const oq = u.searchParams.get('or');   // or=(data->>title.ilike.X,data->>series.ilike.X) — 제목 또는 시리즈
    const om = oq && /^\(data->>title\.ilike\.([^,]+),data->>series\.ilike\.([^)]+)\)$/.exec(oq);
    if (om) { const mk = p => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i'); const r1 = mk(om[1]), r2 = mk(om[2]); rows = rows.filter(x => r1.test(x.title) || r2.test(x.series || '')); }
  }
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}
// 가짜 바깥 사이트
const OL = {
  'Fake Fox Story': { docs: [{ title: 'Fake Fox Story', cover_i: 12345, author_name: ['Made Up Author'], number_of_pages_median: 32 }] },
  'Fake Owl Story': { docs: [{ title: 'Fake Owl Story', author_name: ['Owl Writer'] }] },
};
const GB = { 'Fake Owl Story': { items: [{ volumeInfo: { title: 'Fake Owl Story', imageLinks: { thumbnail: 'http://books.google.com/books/content?id=fakeowl' }, authors: ['Owl Writer'], pageCount: 40 } }] } };
const resetW = () => { writes.by = {}; writes.bodies = []; };

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); } catch (e) { } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  page.on('request', q => { if (/openlibrary\.org|www\.googleapis\.com/.test(q.url())) ext.push(q.url()); });
  await page.route('**/rest/v1/**', serve);
  await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  await page.route('https://openlibrary.org/**', async r => {
    const t = new URL(r.request().url()).searchParams.get('title') || '';
    if (t === 'Fake None Story') { await wait(7000); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"docs":[]}' }).catch(() => { }); }
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OL[t] || { docs: [] }) });
  });
  await page.route('https://www.googleapis.com/**', r => {
    const q = (new URL(r.request().url()).searchParams.get('q') || '').replace(/^intitle:/, '');
    if (q === 'Fake None Story') return r.abort();
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(GB[q] || { items: [] }) });
  });
  await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => (typeof _cache !== 'undefined') && (_cache.students || []).length > 0, null, { timeout: 60000 }).catch(() => { });
  await wait(2500);
  ok('앱을 열 때 바깥 사이트 요청 0건', ext.length === 0, ext.join(' '));
  const ens = (t, h) => page.evaluate(async ({ t, h }) => { const r = await ppLibEnsure(t, h); return r ? { id: r.id, title: r.title, source: r.source, coverUrl: r.coverUrl || '', arLevel: r.arLevel || '', author: r.author || '', legacyId: r.legacyId || '' } : null; }, { t, h });

  console.log('\n[1] ppLibEnsure 의 차례');
  resetW();
  let r = await ens('What a DIN');
  ok('원서 DB 에 있는 제목(구두점만 다름) → 새 줄 0, 그 줄', r && r.id === 'le-lib1' && !writes.by.global_textbooks, JSON.stringify(r));
  resetW();
  r = await ens('Made Up Treehouse Mystery');
  const w1 = writes.bodies.find(x => x.t === 'global_textbooks');
  ok("옛 표에만 있는 제목 → global_textbooks 쓰기 1건 · type 'library' · source 'legacy' · coverUrl · arLevel 옮겨짐", writes.by.global_textbooks === 1 && w1 && w1.b.type === 'library' && w1.b.source === 'legacy' && /books\.google\.com/.test(w1.b.coverUrl) && w1.b.arLevel === '2.6' && w1.b.legacyId === 'old-1' && w1.b.id !== 'old-1', JSON.stringify(w1 && w1.b));
  resetW();
  r = await ens('Made Up Treehouse Mystery');
  ok('다시 부르면 쓰기 0건', !writes.by.global_textbooks, '');
  resetW();
  r = await ens('Fake Fox Story');
  ok("어디에도 없는 제목 + Open Library 표지 → 쓰기 1건 · covers.openlibrary.org · source 'lookup' · 지은이", writes.by.global_textbooks === 1 && r.source === 'lookup' && r.coverUrl === 'https://covers.openlibrary.org/b/id/12345-M.jpg' && r.author === 'Made Up Author', JSON.stringify(r));
  resetW();
  r = await ens('Fake Owl Story');
  ok('Open Library 에 표지가 없고 Google Books 에 있으면 그 주소(https)', writes.by.global_textbooks === 1 && r.coverUrl === 'https://books.google.com/books/content?id=fakeowl' && r.source === 'lookup', JSON.stringify(r));
  resetW();
  const t0 = Date.now();
  r = await ens('Fake None Story');
  const el = Date.now() - t0;
  const alive = await page.evaluate(() => 1 + 1);
  ok("둘 다 실패(시간 넘김 포함) → 쓰기 1건 · 표지 없음 · source 'manual' · 화면이 멈추지 않는다 (6초 안팎)", writes.by.global_textbooks === 1 && r.source === 'manual' && !r.coverUrl && alive === 2 && el < 9000, el + 'ms ' + JSON.stringify(r));
  const twice = await page.evaluate(async () => { const n0 = _cache.library.length; const [a, b] = await Promise.all([ppLibEnsure('Fake Twice Story'), ppLibEnsure('Fake Twice Story')]); return { same: a.id === b.id, added: _cache.library.length - n0 }; });
  ok('같은 제목을 동시에 두 번 불러도 줄이 하나', twice.same && twice.added === 1, JSON.stringify(twice));

  console.log('\n[2] 넣는 길 넷');
  await page.evaluate(async SID => { swTab('t-stu'); await new Promise(r => setTimeout(r, 300)); selStu(SID, document.querySelector('#stu-grid .sc')); await new Promise(r => setTimeout(r, 600)); swSpTab('sp-reading'); await new Promise(r => setTimeout(r, 300)); }, SID);
  const dd = await page.evaluate(async () => { openSpRdAdd(document.querySelector('#sp-books') && currentSpStuId); const q = document.getElementById('sp-rd-q'); q.value = 'Brand New Made Book'; spRdSearch(); await new Promise(r => setTimeout(r, 700));
    const d = document.getElementById('sp-rd-dd'); const n = [...d.querySelectorAll('.sp-dd-new')]; return { txt: d.innerText, n: n.length }; });
  ok("책 탭 [+ 원서 추가] — 없는 제목을 치면 '… 새 원서로 넣기' 줄", dd.n === 1 && /'Brand New Made Book' 새 원서로 넣기/.test(dd.txt), dd.txt.replace(/\s+/g, ' ').slice(0, 120));
  const leg = await page.evaluate(async () => { const q = document.getElementById('sp-rd-q'); q.value = 'Old Csv'; spRdSearch(); await new Promise(r => setTimeout(r, 800)); return (document.getElementById('sp-rd-legacy') || {}).innerText || ''; });
  ok("옛 표에서 찾은 책이 '자료에서 가져오기' 아래에", /자료에서 가져오기/.test(leg) && /Old Csv Book/.test(leg), leg.replace(/\s+/g, ' '));
  resetW();
  const made = await page.evaluate(async SID => { const q = document.getElementById('sp-rd-q'); q.value = 'Brand New Made Book'; spRdSearch(); await new Promise(r => setTimeout(r, 100));
    document.querySelector('#sp-rd-dd .sp-dd-new').click(); _spRdQueue[0].done = true; await saveRdEntries(SID); await new Promise(r => setTimeout(r, 300));
    const L = _cache.library.find(b => b.title === 'Brand New Made Book'); const t = _cache.textbooks.find(x => x.title === 'Brand New Made Book'); return { lib: L && L.id, tb: t && t.bookId, done: t && t.completed }; }, SID);
  ok('고르고 저장하면 끝낸 원서 줄의 bookId 가 새 줄의 id', made.lib && made.tb === made.lib && made.done === true, JSON.stringify(made));
  // (fix/polish-1206) 시리즈 이름으로 찾기 — 순서대로 다섯 권 · 'n권 모두 보기' · 여러 권 골라 저장
  const ser = await page.evaluate(async () => { _spRdQueue.length = 0; const q = document.getElementById('sp-rd-q'); q.value = 'Fake Magic Hut'; spRdSearch(); await new Promise(r => setTimeout(r, 800));
    const el = document.getElementById('sp-rd-legacy'); return { txt: el ? el.innerText : '', items: el ? [...el.querySelectorAll('.sp-dd-i')].map(x => x.textContent.split('·')[0].trim()) : [] }; });
  ok("시리즈 이름을 치면 그 시리즈의 책이 순서대로 다섯 권 · 'Fake Magic Hut 7권 모두 보기'", ser.items.join(',') === 'Fake Hut One,Fake Hut Two,Fake Hut Three,Fake Hut Four,Fake Hut Five' && /Fake Magic Hut 7권 모두 보기/.test(ser.txt), JSON.stringify(ser.items) + ' ' + ser.txt.replace(/\s+/g, ' ').slice(0, 160));
  resetW();
  const ser2 = await page.evaluate(async SID => { document.querySelector('#sp-rd-legacy .sp-rd-ser-all').click(); await new Promise(r => setTimeout(r, 100));
    const cbs = [...document.querySelectorAll('#sp-rd-legacy .sp-rd-ser-i input')]; const n = cbs.length; cbs[5].checked = true; cbs[6].checked = true;
    document.querySelector('#sp-rd-legacy .sp-rd-ser-add').click(); await new Promise(r => setTimeout(r, 100));
    const qn = _spRdQueue.map(x => x.title); _spRdQueue.forEach(x => { x.done = true; }); await saveRdEntries(SID); await new Promise(r => setTimeout(r, 400));
    return { n, qn, lib: ['Fake Hut Six', 'Fake Hut Seven'].map(t => !!_cache.library.find(b => b.title === t)), tb: ['Fake Hut Six', 'Fake Hut Seven'].map(t => !!_cache.textbooks.find(x => x.title === t && x.completed)) }; }, SID);
  const gw = writes.bodies.filter(x => x.t === 'global_textbooks').length, tw = writes.bodies.filter(x => x.t === 'textbooks').length;
  ok('모두 보기 → 일곱 권 · 두 권을 골라 저장하면 원서 DB 줄 2 · 끝낸 원서 줄 2', ser2.n === 7 && ser2.qn.join(',') === 'Fake Hut Six,Fake Hut Seven' && ser2.lib.every(Boolean) && ser2.tb.every(Boolean) && gw === 2 && tw === 2, JSON.stringify(ser2) + ' 쓰기 ' + gw + '/' + tw);
  resetW();
  const csv = await page.evaluate(async SID => {
    const text = '제목,AR레벨,완료날짜\n"What a Din!","2.0","2026-11-01"\n"Old Csv Book","","2026-11-02"\n"Csv Brand New Book","3.3","2026-11-03"';
    let msg = ''; const o = window.toast; window.toast = m => { msg = m; };
    const ev = { target: { files: [new File([text], 'a.csv', { type: 'text/csv' })], value: 'x' } };
    await importRdCsv(ev, SID); for (let i = 0; i < 40 && !msg; i++) await new Promise(r => setTimeout(r, 100));
    window.toast = o;
    const nb = _cache.library.find(b => b.title === 'Csv Brand New Book');
    return { msg, n: _cache.textbooks.filter(t => t.sid === SID && ['What a Din!', 'Old Csv Book', 'Csv Brand New Book'].includes(t.title)).length, ar: nb && nb.arLevel };
  }, SID);
  ok("CSV 세 줄(있는 책 · 옛 표의 책 · 없는 책) → 세 권 모두 · '새로 만든 원서 2권' · AR 은 새 줄의 빈 arLevel 에", csv.n === 3 && /3권 추가 · 새로 만든 원서 2권/.test(csv.msg) && csv.ar === '3.3', JSON.stringify(csv));
  resetW();
  const lg = await page.evaluate(async SID => { swSpTab('sp-rdlog-tab'); await new Promise(r => setTimeout(r, 300)); toggleSpLogForm(); document.getElementById('sp-log-book').value = 'Fake Log Only Story'; await saveSpLog(SID); await new Promise(r => setTimeout(r, 300));
    const l = _cache.logs.find(x => x.bookTitle === 'Fake Log Only Story'); return { bookId: l && l.bookId, lib: (_cache.library.find(b => b.title === 'Fake Log Only Story') || {}).id }; }, SID);
  ok('리딩로그를 제목만 쳐서 저장 → logs 줄에 bookId', lg.bookId && lg.bookId === lg.lib, JSON.stringify(lg));
  resetW();
  const off = await page.evaluate(async () => { let fn = null; const o = window.askConfirm; window.askConfirm = (a, b, c, d, f) => { fn = f; }; const inp = document.createElement('input'); inp.value = 'Fake Lesson Book'; libOfferAdd(inp); await new Promise(r => setTimeout(r, 400)); window.askConfirm = o; if (fn) await fn(); return (_cache.library.find(b => b.title === 'Fake Lesson Book') || {}).source; });
  ok("수업 기록의 원서 줄(libOfferAdd) — [추가] 하면 ppLibEnsure 로 만든다", off === 'manual' && writes.by.global_textbooks === 1, String(off));

  console.log('\n[3] 원서 DB 창 · 목록');
  const lk = await page.evaluate(async () => { const b = _cache.library.find(x => x.title === 'Fake Fox Story'); b.coverUrl = ''; openEditLib(b.id); await new Promise(r => setTimeout(r, 200));
    const btn = [...document.querySelectorAll('#m-edit-lib button')].find(x => /표지 · 정보 찾기/.test(x.textContent)); if (!btn) return { btn: false };
    btn.click(); await new Promise(r => setTimeout(r, 600)); const c = document.querySelectorAll('#elib-lookup-res .elib-lk-c'); if (c[0]) c[0].click(); await new Promise(r => setTimeout(r, 300));
    const out = { btn: true, n: c.length, cover: b.coverUrl }; closeM('m-edit-lib'); return out; });
  ok('원서 DB 창의 [표지 · 정보 찾기] — 표지를 보이고 고르면 넣는다', lk.btn && lk.n >= 1 && /covers\.openlibrary\.org/.test(lk.cover || ''), JSON.stringify(lk));
  const chip = await page.evaluate(async () => { swTab('t-data'); await new Promise(r => setTimeout(r, 300)); _bookDBFilter = 'library'; renderBookDB(); await new Promise(r => setTimeout(r, 200));
    const c = document.getElementById('lib-nocover'); if (!c) return { t: '' }; const n0 = document.querySelectorAll('#book-tbody tr').length; c.click(); await new Promise(r => setTimeout(r, 200));
    return { t: c.textContent, n0, n1: document.querySelectorAll('#book-tbody tr').length }; });
  ok("원서 목록에 '표지 없음 n' 칩 — 누르면 표지 없는 줄만", /^표지 없음 \d+$/.test(chip.t) && chip.n1 > 0 && chip.n1 < chip.n0, JSON.stringify(chip));

  console.log('\n[4] 서버 맞추기와 겹치지 않게');
  const mg = await page.evaluate(() => { const lib = _cache.library.filter(b => b && !b._deleted); const appRow = lib.find(b => b.title === 'Brand New Made Book');
    const m = ppExtMergeReadingn({ sid: 'le-s1', readings: [], textbooks: [], library: lib, assigns: [], cards: [] }, [{ date: '2026-11-20', books: [{ title: 'Brand New Made Book', rnId: 'ZZ404', words: 512, cover: '' }] }], [], '2026-12-06');
    return { newLib: m.library.length, upd: m.libraryUpd.map(x => ({ id: x.id, rnId: x.rnId, wc: x.wordCount })), appId: appRow && appRow.id }; });
  ok('앱이 만든 줄(rnId 없음) + 같은 제목의 리딩앤 응답 → 새 줄 0 · 그 줄에 rnId · wordCount 가 채워진다 (ext_merge.js 그대로)', mg.newLib === 0 && mg.upd.length === 1 && mg.upd[0].id === mg.appId && mg.upd[0].rnId === 'ZZ404' && mg.upd[0].wc === 512, JSON.stringify(mg));
  ok('바깥 사이트 요청은 넣기 · 찾기를 눌렀을 때만 (Open Library · Google Books 검색과 찾은 표지 그림만)', ext.every(u => /openlibrary\.org\/search\.json|googleapis\.com\/books\/v1\/volumes|covers\.openlibrary\.org\/b\/id\//.test(u)), ext.length + '건');

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
