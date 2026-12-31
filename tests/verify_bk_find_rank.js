require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// 다른 교재 찾기 — 찾는 책이 위로 (fix/bk-find-rank, 2026-12-31)
// 책 이름은 전부 이 검사 안에서 지어낸다 ('가나문' 은 없는 책). 실제 서버는 읽지도 쓰지도 않는다.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const { fakeTables } = require('./_fake');
const wait = ms => new Promise(r => setTimeout(r, ms));
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const SHOTS = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'bk_find_rank') : path.join(__dirname, 'shots', 'bk_find_rank');
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) { }

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, locale: 'ko-KR' });
  await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.removeItem('pp_books_picked'); } catch (e) { } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR ' + String(e.message).slice(0, 160)));
  const fake = await fakeTables(page, ['lessons', 'global_textbooks', 'classes', 'assignments', 'settings']);
  await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));

  await page.goto('http://localhost:5500/index.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => { try { return (_cache.students || []).length > 0; } catch (e) { return false; } }, null, { timeout: 180000 });
  await wait(2000);

  // ── 가짜 교재 60권 — '가나문' 45권 (어법 10 · 절판 5 · 워크북 4 · 라이팅 6 · 어휘 6 · 리딩 14) ──
  const made = await page.evaluate(() => {
    const U = { 'U1': [{ en: 'a' }] };
    const g = [];
    for (let i = 1; i <= 8; i++) g.push({ title: '가나문 그래머 ' + i, category: '어법', units: U });
    for (let i = 1; i <= 5; i++) g.push({ title: '가나문 리딩 클래식 ' + i + ' (절판)', category: '리딩', units: U });
    for (let i = 1; i <= 4; i++) g.push({ title: '가나문 워크북 ' + i, category: '리딩', units: U });
    for (let i = 1; i <= 6; i++) g.push({ title: '가나문 라이팅 ' + i, category: '라이팅', units: U });
    for (let i = 1; i <= 6; i++) g.push({ title: '가나문 보카 ' + i, category: '어휘', units: U });
    for (let i = 1; i <= 14; i++) g.push({ title: '가나문 리딩 ' + i, category: '리딩', units: U });
    // 단원 없는 STARTER 두 권은 저장 순서로 40번째 뒤
    g.splice(41, 0, { title: '가나문 STARTER 1', category: '어법', units: {} }, { title: '가나문 STARTER 2', category: '어법', units: {} });
    const o = [
      { title: 'Sample Starter 1', category: '리딩', units: U },
      { title: 'Sample Starter 10', category: '리딩', units: U },
      { title: 'Other 2.1', series: 'Starter Club', category: '리딩', units: U }];
    for (let i = 1; i <= 12; i++) o.push({ title: '다른 책 ' + i, category: '리딩', units: U });
    const tbs = [...g, ...o].map((b, i) => Object.assign({ id: 'fk' + i, type: 'textbook', publisher: '지어낸 출판' }, b));
    _cache.globalTextbooks = tbs;
    _ourBk.k = '';
    const id = t => (tbs.find(b => b.title === t) || {}).id;
    return { n: tbs.length, gana: tbs.filter(b => b.title.indexOf('가나문') >= 0).length,
      s1pos: tbs.findIndex(b => b.title === '가나문 STARTER 1'), s1: id('가나문 STARTER 1') };
  });
  ok('가짜 교재 60권 · 가나문 45권 · STARTER 1 은 40번째 뒤', made.n === 60 && made.gana === 45 && made.s1pos >= 40, JSON.stringify(made));

  // ── 어법 줄 — 수업 기록 교재 고르기 ──
  await page.evaluate(async () => {
    swTab('t-les'); await new Promise(r => setTimeout(r, 400));
    document.getElementById('subj-rows').innerHTML = '';
    addSRowTo('subj-rows', 'grammar');
  });
  await page.selectOption('#subj-rows select[data-f="book"]', '__find__');
  await wait(300);
  const titles = () => page.evaluate(() => [...document.querySelectorAll('#bk-find-r .bk-find-i b')].map(b => b.textContent));
  await page.fill('#bk-find-q', '가나문');
  await wait(200);
  let t = await titles();
  const more = await page.evaluate(() => (document.querySelector('#bk-find-r .bk-find-more') || {}).textContent || '');
  ok('어법 줄 "가나문" — STARTER 1 이 앞 20권 안', t.length === 20 && t.indexOf('가나문 STARTER 1') >= 0, (t.indexOf('가나문 STARTER 1') + 1) + '번째');
  ok('앞 20권에 절판 없음', !t.some(x => /절판/.test(x)), t.filter(x => /절판/.test(x)).join(','));
  ok('앞은 같은 영역(어법) 책', t.slice(0, 10).every(x => /그래머|STARTER/.test(x)), t.slice(0, 10).join(' / '));
  ok('"45권 가운데 20권 — 낱말을 더 치면 좁혀져요" 줄', more.indexOf('45권 가운데 20권 — 낱말을 더 치면 좁혀져요') >= 0 && more.indexOf('20권 더') >= 0, more);
  const sub = await page.evaluate(() => { const b = [...document.querySelectorAll('#bk-find-r .bk-find-i')].find(x => x.querySelector('b').textContent === '가나문 STARTER 1'); return b ? b.querySelector('span').textContent : ''; });
  ok('단원 없는 책은 작은 글 끝에 " · 단원 없음"', / · 단원 없음$/.test(sub), sub);
  const oopT = await page.evaluate(() => ppBookSearch('가나문 클래식', {}).hits.map(b => b.title));
  ok('"절판" 은 제목에 그대로', oopT.length === 5 && oopT.every(x => /\(절판\)$/.test(x)), oopT[0]);
  await page.screenshot({ path: path.join(SHOTS, 'grammar_gana.png') });
  await page.click('#bk-find-r .bk-find-more button');
  await wait(200);
  t = await titles();
  const more2 = await page.evaluate(() => (document.querySelector('#bk-find-r .bk-find-more') || {}).textContent || '');
  ok('[20권 더] → 40권', t.length === 40 && more2.indexOf('45권 가운데 40권') >= 0, t.length + '권 · ' + more2);

  for (const q of ['가나문STARTER', '가나문 스타터', '가나문 starter 1']) {
    await page.fill('#bk-find-q', q);
    await wait(150);
    t = await titles();
    ok('"' + q + '" → 가나문 STARTER 1 이 맨 위', t[0] === '가나문 STARTER 1', t.slice(0, 3).join(' / '));
  }
  await page.fill('#bk-find-q', 'starter 1');
  await wait(150);
  t = await titles();
  {
    const i = x => { const k = t.indexOf(x); return k < 0 ? 999 : k; };
    const top = Math.max(i('Sample Starter 1'), i('가나문 STARTER 1')), low = Math.min(i('Sample Starter 10'), i('Other 2.1'));
    ok('"starter 1" → Sample Starter 1 · 가나문 STARTER 1 이 Sample Starter 10 · Other 2.1 보다 위', top < 999 && low < 999 && top < low, t.join(' / '));
  }

  // ── 고르면 예전 그대로 — 칸에 들어가고 우리 교재가 된다 ──
  await page.fill('#bk-find-q', '가나문 starter 1');
  await wait(150);
  await page.click('#bk-find-r .bk-find-i');
  await wait(300);
  const after = await page.evaluate(id => {
    const sel = document.querySelector('#subj-rows select[data-f="book"]');
    let picked = []; try { picked = JSON.parse(localStorage.getItem('pp_books_picked') || '[]'); } catch (e) { }
    return { val: sel.value, closed: !document.getElementById('bk-find'), picked, our: ppOurBookIds().has(id) };
  }, made.s1);
  ok('고르면 칸에 들어가고 우리 교재에 더해진다', after.val === '가나문 STARTER 1' && after.closed && after.picked.indexOf(made.s1) >= 0 && after.our, JSON.stringify(after));

  // ── 영역을 모르는 칸 ──
  const unk = await page.evaluate(async () => {
    const s = document.createElement('select'); s.id = 'fk-unk'; s.dataset.bkv = 'id';
    s.innerHTML = '<option value="">교재</option><option value="__find__">찾기</option>';
    document.body.appendChild(s);
    bkFindOpen(s); bkFindRender('가나문');
    const n = document.querySelectorAll('#bk-find-r .bk-find-i').length;
    bkFindClose(); s.remove();
    return n;
  });
  ok('영역을 모르는 칸도 오류 없이 찾는다', unk === 20, unk + '권');

  // ── 단원 있는 책만 고르는 칸 ──
  const nu = await page.evaluate(() => {
    const s = document.createElement('select'); s.id = 'fk-units'; s.dataset.bkv = 'id'; s.dataset.bkunits = '1';
    s.innerHTML = '<option value="">교재</option><option value="__find__">찾기</option>';
    document.body.appendChild(s);
    bkFindOpen(s); bkFindRender('가나문 starter');
    return { n: document.querySelectorAll('#bk-find-r .bk-find-i').length,
      line: (document.querySelector('#bk-find-r .bk-find-nou') || {}).textContent || '',
      none: !!document.querySelector('#bk-find-r .bk-find-n') && /찾는 교재가 없어요/.test(document.getElementById('bk-find-r').textContent) };
  });
  ok('단원 칸 "가나문 starter" → 0권 + 단원 없는 책 줄', nu.n === 0 && nu.line === '단원이 없어 여기서는 고를 수 없는 책 2권: 가나문 STARTER 1, 가나문 STARTER 2 — 교재 탭에서 단원을 넣으면 나와요', nu.line);
  ok('"찾는 교재가 없어요" 줄은 그대로', nu.none);
  await page.screenshot({ path: path.join(SHOTS, 'units_only.png') });
  const many = await page.evaluate(() => { bkFindRender('가나문'); return (document.querySelector('#bk-find-r .bk-find-nou') || {}).textContent || ''; });
  ok('단원 없는 책 이름은 3권까지 (2권이면 2권)', /2권: 가나문 STARTER 1, 가나문 STARTER 2 —/.test(many), many);
  const more3 = await page.evaluate(() => {
    const extra = [];
    for (let i = 3; i <= 6; i++) extra.push({ id: 'fkx' + i, type: 'textbook', title: '가나문 STARTER ' + i, category: '어법', units: {} });
    const r = ppBookSearch('가나문 starter', { pool: [..._cache.globalTextbooks, ...extra], needUnits: true });
    const keep = _cache.globalTextbooks; _cache.globalTextbooks = [...keep, ...extra];
    bkFindRender('가나문 starter');
    const line = (document.querySelector('#bk-find-r .bk-find-nou') || {}).textContent || '';
    _cache.globalTextbooks = keep;
    return { nu: r.noUnits.length, line };
  });
  ok('단원 없는 책이 넷 넘으면 "외 n권"', more3.nu === 6 && / 외 3권 — /.test(more3.line), more3.line);
  bkClick: {
    await page.evaluate(() => bkFindRender('가나문 starter'));
    await page.click('#bk-find-r .bk-find-nu');
    await wait(400);
    const um = await page.evaluate(id => {
      const m = document.getElementById('m-tbook-detail');
      return { open: !!m && m.classList.contains('open'), id: (document.getElementById('tu-tb-id') || {}).value, title: (document.getElementById('tbook-modal-title') || {}).textContent, closed: !document.getElementById('bk-find') };
    }, made.s1);
    ok('단원 없는 책 이름을 누르면 그 책의 단원 넣는 창', um.open && um.id === made.s1 && um.title === '가나문 STARTER 1' && um.closed, JSON.stringify(um));
    await page.evaluate(() => { closeM('m-tbook-detail'); document.getElementById('fk-units')?.remove(); });
  }

  // ── 글자로 치는 칸(datalist) ──
  const dl = await page.evaluate(() => {
    const inp = document.createElement('input'); inp.setAttribute('list', 'fk-dl'); inp.id = 'fk-dl-in';
    const d = document.createElement('datalist'); d.id = 'fk-dl';
    document.body.appendChild(inp); document.body.appendChild(d);
    ppBookDl(d, _cache.globalTextbooks);
    inp.value = '가나문 스타터'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const a = [...d.options].map(o => o.value);
    inp.value = '가나문'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const b = [...d.options].map(o => o.value);
    inp.remove(); d.remove();
    return { a, b: b.length, count: !!document.querySelector('.bk-find-more') };
  });
  ok('datalist "가나문 스타터" → STARTER 1 이 있다', dl.a.indexOf('가나문 STARTER 1') >= 0, dl.a.join(' / '));
  ok('datalist 는 앞 20권까지 · 셈 줄 없음', dl.b <= 21 && dl.b >= 20, dl.b + '줄 (우리 교재 1권 포함)');

  // ── 3,200권에서 한 번 찾기 16ms 이하 ──
  const perf = await page.evaluate(() => {
    const W = ['리딩', '그래머', '보카', '라이팅', 'Starter', 'Smart', 'Link', 'Basic'];
    const big = [];
    for (let i = 0; i < 3200; i++) big.push({ id: 'pf' + i, type: 'textbook', title: '지어낸 ' + W[i % W.length] + ' ' + (i % 37) + ' 권 ' + i,
      series: '지어낸 시리즈 ' + (i % 90), publisher: '지어낸 출판 ' + (i % 30), nick: i % 5 ? '' : '짧은' + i,
      category: ['리딩', '어법', '어휘'][i % 3], units: i % 4 ? { U1: [] } : {} });
    const our = new Set(['pf1', 'pf2']);
    const w0 = performance.now(); ppBookSearchWarm(big); const warm = +(performance.now() - w0).toFixed(1);
    const qs = ['지어낸', '스타터', 'starter 1', '지어낸리딩', '그래머 3', '시리즈 4', 'smart', '짧은1', '권 31', '출판 2'];
    // 한 낱말을 다섯 번 재서 가운데 값 — 한 번 재면 쓰레기 치우기(GC) 멈춤이 끼어들어 흔들린다
    const times = qs.map(q => { const ms = []; let n = 0; for (let i = 0; i < 5; i++) { const t0 = performance.now(); n = ppBookSearch(q, { pool: big, area: '어법', our }).hits.length; ms.push(performance.now() - t0); } ms.sort((a, b) => a - b); return [q, +ms[2].toFixed(1), n, +ms[4].toFixed(1)]; });
    return { times, warm };
  });
  const worst = Math.max(...perf.times.map(x => x[1]));
  ok('3,200권 — 한 번 찾기 16ms 이하 (다섯 번 잰 가운데 값 · 비교 꼴은 칸을 열 때 한 번 지음)', worst <= 16, '미리 짓기 ' + perf.warm + 'ms · ' + perf.times.map(x => x[0] + ' ' + x[1] + 'ms(최대 ' + x[3] + ')/' + x[2]).join(' · '));
  const warmCalls = await page.evaluate(() => /ppBookSearchWarm\(/.test(String(bkFindOpen)) && /ppBookSearchWarm\(/.test(String(ppBookDl)));
  ok('찾기 칸을 열 때 · datalist 를 채울 때 비교 꼴을 미리 짓는다', warmCalls);

  // 새 기능 한 줄
  const wn = await page.evaluate(() => PP_WHATSNEW.some(x => x.title === '다른 교재 찾기 — 찾는 책이 위로: 붙여 써도 · 한글로 써도(스타터) 찾고, 몇 권 가운데 몇 권인지 보여요'));
  ok('새 기능 한 줄', wn);

  const w = ['lessons', 'global_textbooks', 'classes', 'assignments'].reduce((s, k) => s + fake.count(k), 0);
  ok('교재·수업·반·숙제 쓰기 0건', w === 0, w + '건 ' + JSON.stringify(fake.byTable));
  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error('verify_bk_find_rank 실패:', e); process.exit(1); });
