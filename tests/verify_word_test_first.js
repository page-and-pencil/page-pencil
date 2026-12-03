require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// 단어는 수업에서 테스트로 (feat/word-test-first, 2026-11-28 Todd 결정)
//   ① 앱 단어 학습 끄기 — settings.wordApp 이 없으면 'off'. 학생 화면의 카드 학습·퀴즈·게임·알림을 숨기고,
//      앱 단어 학습 숙제(vocab · vocabAuto)는 몫·밀림·완료율·캘린더에서 뺀다. 'on' 이면 전과 같다.
//   ② 수업 기록에서 단어 테스트 — 범위 자동(ppNextWordTest) · 맞은 수/전체 · 틀린 단어 · [시험지]
// 가짜 서버만 쓴다. 이름·반·교재·단어는 지어낸 것만. 실제 서버로는 한 건도 나가지 않는다.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const OUT0 = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'wordtest') : path.join(__dirname, 'shots', 'wordtest');
// PP_SHOTS_BEFORE=1 — 바꾸기 전 앱(PP_BASE_URL)에서 같은 자리를 찍기만 한다 (판정 없음). 그림은 wordtest/before/
const BEFORE = process.env.PP_SHOTS_BEFORE === '1';
const BASE = process.env.PP_BASE_URL || 'http://localhost:5500';
const OUT = BEFORE ? path.join(OUT0, 'before') : OUT0;
fs.mkdirSync(OUT, { recursive: true });

const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = ymd(new Date());
const shift = (ds, d) => { const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + d); return ymd(x); };
const DOWS = ['일', '월', '화', '수', '목', '금', '토'];
const TODAY_DOW = DOWS[new Date(today + 'T12:00:00').getDay()];
const DAYS = Array.from({ length: 20 }, (_, i) => shift(today, i - 13));   // 13일 전 ~ 6일 뒤

// 지어낸 단어 20개 — 보기 어휘 1 의 Unit 1·2 (10개씩)
const WL = ['amber', 'bliss', 'cobalt', 'dune', 'ember', 'fable', 'glade', 'haven', 'isle', 'jolly',
  'kindle', 'lumen', 'meadow', 'nimble', 'orchid', 'pebble', 'quill', 'ripple', 'sable', 'tundra'];
const KO = ['호박색', '더없는 기쁨', '코발트색', '모래 언덕', '불씨', '우화', '숲속 빈터', '안식처', '작은 섬', '쾌활한',
  '불을 붙이다', '빛의 단위', '풀밭', '날렵한', '난초', '조약돌', '깃펜', '잔물결', '검은담비', '툰드라'];
const W = WL.map((w, i) => ({ word: w, ko: KO[i] }));
const D = {
  students: [
    { id: 'wt-s1', name: '하늘', grade: '초4', pin: '0001', fee: 0 },
    { id: 'wt-s2', name: '바다', grade: '초5', pin: '0002', fee: 0 },
  ],
  classes: [{ id: 'wt-c1', name: '보기반 가', active: true, days: [TODAY_DOW], time: '16:00', studentIds: ['wt-s1', 'wt-s2'], commonMaterials: {} }],
  global_textbooks: [
    { id: 'wt-tb1', type: 'textbook', title: '보기 어휘 1', category: '어휘', unitOrder: ['Unit 1', 'Unit 2', 'Unit 3'],
      units: { 'Unit 1': W.slice(0, 10), 'Unit 2': W.slice(10, 20), 'Unit 3': [{ word: 'velvet', ko: '벨벳' }] } },
    { id: 'wt-tb2', type: 'textbook', title: '보기 리딩 1', category: '리딩', units: { 'Unit 3': [{ word: 'barn', ko: '헛간' }] } },
  ],
  lessons: [
    { id: 'wt-l1', sid: 'wt-s1', classId: 'wt-c1', date: shift(today, -3), att: 'normal',
      materials: { vocab: { book: '보기 어휘 1', unit: 'Unit 1, Unit 2', bookId: 'wt-tb1' }, reading: { book: '보기 리딩 1', unit: 'Unit 3', bookId: 'wt-tb2' } } },
    { id: 'wt-l2', sid: 'wt-s2', classId: 'wt-c1', date: shift(today, -3), att: 'normal',
      materials: { reading: { book: '보기 리딩 1', unit: 'Unit 3', bookId: 'wt-tb2' } } },
  ],
  tests: [],
  assignments: [
    // 매일 반복 '앱으로 단어 20개 학습' — 지난 13일을 하나도 안 했다 (밀림)
    { id: 'wt-a1', sid: 'wt-s1', category: 'recur', vocabAuto: true, text: '앱으로 단어 20개 학습', bookTitle: '앱으로 단어 20개 학습', date: DAYS[0], due: DAYS[19],
      schedule: DAYS.map(d => ({ date: d, book: '앱으로 단어 20개 학습', unit: '', done: false })) },
    // 클래스5 — 지난 날은 다 했고 오늘 몫이 남았다
    { id: 'wt-a2', sid: 'wt-s1', category: 'class5', text: '클래스5', bookTitle: '보기 클래스5', date: DAYS[0], due: DAYS[19],
      schedule: DAYS.map((d, i) => ({ date: d, book: '보기 클래스5', unit: '과 ' + (i + 1), done: d < today })) },
    // 앱 단어 학습 단건(종류 vocab) — 어제 마감, 안 했다
    { id: 'wt-a3', sid: 'wt-s1', type: 'vocab', category: 'vocab', words: ['amber', 'bliss'], date: shift(today, -3), due: shift(today, -1) },
  ],
  vocab_cards: W.slice(0, 6).map((w, i) => ({ id: 'wt-v' + i, sid: 'wt-s1', word: w.word, meaning: w.ko, hits: i < 3 ? 3 : 0, due: today, source: '보기 어휘 1' })),
  homeworks: [], notices: [], logs: [], readings: [], textbooks: [], messages: [], counsels: [],
};
let SETTINGS = {};
const writes = { by: {}, n: 0, bodies: [] };
const serve = r => {
  const req = r.request();
  const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    writes.n++; writes.by[t] = (writes.by[t] || 0) + 1;
    try { writes.bodies.push({ t, body: JSON.parse(req.postData() || 'null') }); } catch (e) { }
    return r.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
  }
  if (t === 'settings') {
    const k = String(u.searchParams.get('key') || '').replace(/^eq\./, '');
    const v = SETTINGS[k];
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(v === undefined ? [] : [{ key: k, value: v }]) });
  }
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  if (D[tb]) {
    let rows = D[tb];
    const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(x => ({ id: x.id, sid: x.sid || null, updated_at: '2026-11-28T00:00:00Z', data: x }))) });
  }
  return r.continue();
};

// 새로 넣은 화면을 재는 도구 — 그림자 · 그림 문자 · 굵기 · 32px 미만 누름 자리 · 한쪽 굵은 선
const MEASURE = ({ sel }) => {
  const root = document.querySelector(sel); if (!root) return null;
  const vis = e => { const b = e.getBoundingClientRect(); if (!(b.width > 0 && b.height > 0)) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const all = [root, ...root.querySelectorAll('*')].filter(vis);
  const shadow = all.filter(e => getComputedStyle(e).boxShadow !== 'none').length;
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}]/u;
  const emoji = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && EMO.test(n.textContent))).map(e => e.textContent.trim().slice(0, 12));
  const odd = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !['400', '600'].includes(getComputedStyle(e).fontWeight)).map(e => getComputedStyle(e).fontWeight + ' ' + e.textContent.trim().slice(0, 12));
  const small = all.filter(e => (e.tagName === 'BUTTON' || e.getAttribute('onclick') || e.tagName === 'SELECT' || (e.tagName === 'INPUT' && e.type !== 'hidden')) && (e.getBoundingClientRect().height < 32 || (e.tagName === 'BUTTON' && e.getBoundingClientRect().width < 32))).map(e => e.tagName + ' ' + (e.textContent || e.placeholder || '').trim().slice(0, 12) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  const side = all.filter(e => { const cs = getComputedStyle(e); const w = ['Left', 'Right', 'Top', 'Bottom'].map(s => cs['border' + s + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + s + 'Width']) || 0); const mx = Math.max(...w); return mx >= 2 && w.filter(x => x === mx).length === 1 && w.filter(x => x > 0).length <= 2; }).map(e => e.className);
  return { shadow, emoji, odd, small, side, n: all.length };
};
const judge = (name, m) => ok(name + ' — 그림자 0 · 그림 문자 0 · 굵기 400·600 · 32px 미만 누름 자리 0 · 한쪽 굵은 선 0',
  m && m.shadow === 0 && !m.emoji.length && !m.odd.length && !m.small.length && !m.side.length,
  m ? ('그림자 ' + m.shadow + ' · 그림 문자 ' + m.emoji.join(',') + ' · 굵기 ' + m.odd.slice(0, 3).join(',') + ' · 작은 ' + m.small.slice(0, 3).join(',') + ' · 한쪽 ' + m.side.slice(0, 3).join(',')) : '없음');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const mk = async (sess, vp, wordApp) => {
    SETTINGS = wordApp ? { wordApp } : {};
    const ctx = await browser.newContext({ viewport: vp || { width: 1366, height: 800 }, locale: 'ko-KR' });
    await ctx.addInitScript(s => { try { localStorage.setItem('pp_session', JSON.stringify(s)); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7));
      // 알림 권한이 있는 기기처럼 — 켜 둔 학습 알림이 있어도 꺼진 동안은 울리지 않아야 한다
      try { Object.defineProperty(window, 'Notification', { configurable: true, value: Object.assign(function () { window.__ntf = (window.__ntf || 0) + 1; }, { permission: 'granted', requestPermission: async () => 'granted' }) }); } catch (e) { }
      window.open = () => ({ document: { open() { }, write: h => { window.__printed = (window.__printed || '') + h; }, close() { } }, print() { }, focus() { }, close() { } });
    } catch (e) { } }, sess);
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => { try { return (_cache.students || []).length > 0; } catch (e) { return false; } }, null, { timeout: 120000 });
    await wait(1500);
    return { ctx, page };
  };
  // 학생 — 켜 둔 학습 알림이 있는 기기
  const stuSess = { role: 'student', sid: 'wt-s1' };
  const seedNotify = page => page.evaluate(() => { try { localStorage.setItem('pp_notify_wt-s1', JSON.stringify({ on: true, time: '00:00' })); } catch (e) { } });

  // 세 화면의 숫자 — 선생님(숙제 탭·대시보드) · 학생(주간 띠) · 학부모(숙제 카드)
  const teacherNums = async page => page.evaluate(async () => {
    swTab('t-assign'); await new Promise(r => setTimeout(r, 500));
    const cell = k => { const b = document.querySelector('#t-assign .pl-stat[data-k="' + k + '"] .pl-num'); return b ? +b.textContent : null; };
    const late = cell('late');
    const tip = (document.querySelector('#t-assign .pl-stat[data-k="late"]') || {}).title || '';
    if (typeof alDoneToggle === 'function' && !_alDoneOpen) alDoneToggle();
    await new Promise(r => setTimeout(r, 200));
    const fin = (document.querySelector('#t-assign .al-done') || {}).innerText || '';
    swTab('t-dash'); renderDash(); await new Promise(r => setTimeout(r, 500));
    const tr = [...document.querySelectorAll('#dash-weekheat tbody tr')].find(t => /하늘/.test(t.textContent));
    const td = tr ? [...tr.querySelectorAll('td.pl-td')] : [];
    const dashCells = td.map(x => x.textContent.replace(/[^0-9/–]/g, ''));
    const rate = ppHwRate(DB.stus().find(s => s.id === 'wt-s1'));
    const cnt = hwDayCount('wt-s1', ppToday());
    return { late, tip, fin, dashCells, rate, today: cnt.done + '/' + cnt.total, vocabToday: !!document.querySelector('#dash-vocab-today .pl-chip') };
  });
  const parentNums = async () => {
    const { ctx, page } = await mk({ role: 'parent', sid: 'wt-s1' }, { width: 390, height: 780 }, CUR);
    await page.waitForFunction(() => /오늘 숙제|오늘 몫|남은 숙제/.test((document.getElementById('s-parent') || {}).innerText || ''), null, { timeout: 30000 }).catch(() => { });
    await wait(600);
    const r = await page.evaluate(async (cards) => {
      // 학부모 화면은 단어 카드를 따로 받지 않을 수 있다 — 카드가 있는 상태로 다시 그려 '단어 마스터' 가 나오는 자리를 확인한다
      if (!(_cache.vocab_cards || []).some(c => c.sid === 'wt-s1')) { _cache.vocab_cards = (_cache.vocab_cards || []).concat(cards); }
      if (typeof loadParentWithNotice === 'function') { loadParentWithNotice('wt-s1'); await new Promise(r => setTimeout(r, 600)); }
      const txt = (document.getElementById('s-parent') || {}).innerText || '';
      const all = (document.getElementById('s-parent') || {}).textContent || '';   // 다른 탭(점수)에 든 글까지
      const m = /오늘 숙제 (\d+)\/(\d+)/.exec(txt);
      window.__printed = '';
      try { await printReport('wt-s1', 'all'); } catch (e) { }   // 'all' — 월초엔 3일 전 수업이 지난달이라 '이번 달' 인쇄가 비었다
      await new Promise(r => setTimeout(r, 300));
      return { today: m ? m[1] + '/' + m[2] : (/오늘 몫 완료/.test(txt) ? 'done' : '–'), late: /\d+일 밀림/.test(all), master: /단어 마스터|세 번 맞힌/.test(all),
        studyLate: /학습\s*·\s*\d+일 밀림/.test(all), printed: window.__printed || '', test: /최근 단어 테스트/.test(txt) };
    }, D.vocab_cards);
    return { ctx, page, r };
  };
  const studentLook = async (shotPrefix) => {
    const { ctx, page } = await mk(stuSess, { width: 390, height: 780 }, CUR);
    await seedNotify(page);
    await page.waitForFunction(() => !!document.getElementById('stu-hw-card'), null, { timeout: 30000 }).catch(() => { });
    await page.evaluate(async () => { renderStudentHome('wt-s1'); await new Promise(r => setTimeout(r, 400)); });
    const home = await page.evaluate(() => {
      const root = document.getElementById('st-home');
      const go = [...root.querySelectorAll('[onclick]')].filter(e => /openVocabStudy|openVocabQuiz|openWrongNote|openGame|openVocabForAssignment|renderVocabDeck/.test(e.getAttribute('onclick')));
      const w = window._wkCnt || {};
      return { go: go.length, wk: w.total != null ? w.done + '/' + w.total : '–', timer: typeof _stuReminderTimer !== 'undefined' ? !!_stuReminderTimer : null,
        wordCard: /오늘의 단어 학습|단어 완료!/.test(root.innerText), notifyRow: /매일 단어 학습 알림/.test(root.textContent),
        push: typeof ppPushSupported === 'function' && ppPushSupported(), boss: weeklyBossInfo('wt-s1').go };
    });
    await page.screenshot({ path: path.join(OUT, shotPrefix + '_home.png'), fullPage: true });
    // 단어 탭 — 카드·퀴즈로 가는 길은 모두 '다음 테스트 단어' 로 온다
    const tab = await page.evaluate(async () => {
      const res = {};
      swStuTab('st-vocab'); await new Promise(r => setTimeout(r, 500));
      const el = document.getElementById('st-vocab');
      res.nwt = !!el.querySelector('.nwt');
      res.sub = (el.querySelector('.nwt-sub') || {}).textContent || '';
      res.rows = el.querySelectorAll('.nwt-row').length;
      res.go = [...el.querySelectorAll('[onclick]')].filter(e => /openVocabStudy|openVocabQuiz|openWrongNote|openGame|renderVocabDeck|vocabStart/.test(e.getAttribute('onclick'))).length;
      const ko = el.querySelector('.nwt-ko');
      res.koVis0 = ko ? getComputedStyle(ko).visibility : '';
      const b = document.getElementById('nwt-hide'); if (b) b.click();
      res.koVis1 = ko ? getComputedStyle(ko).visibility : '';
      res.btn1 = b ? b.textContent : '';
      if (b) b.click();
      // 옛 길로 들어와도 같은 화면
      openVocabStudy('daily'); await new Promise(r => setTimeout(r, 500));
      res.viaStudy = !!document.querySelector('#st-vocab .nwt');
      if (typeof openVocabQuiz === 'function') { try { openVocabQuiz('wt-s1'); } catch (e) { } await new Promise(r => setTimeout(r, 500)); }
      res.viaQuiz = !!document.querySelector('#st-vocab .nwt');
      return res;
    });
    return { ctx, page, home, tab };
  };

  let CUR = undefined;   // undefined = 값 없음('off' 로 본다)
  if (BEFORE) {
    const shot = async (sess, vp, fn, name) => { const { ctx, page } = await mk(sess, vp, CUR); try { await fn(page); } catch (e) { console.log('  · ' + name + ' — ' + String(e.message).slice(0, 80)); } await ctx.close(); };
    await shot(stuSess, { width: 390, height: 780 }, async p => { await p.screenshot({ path: path.join(OUT, 'off_home.png'), fullPage: true });
      await p.evaluate(async () => { swStuTab('st-vocab'); await new Promise(r => setTimeout(r, 600)); }); await p.screenshot({ path: path.join(OUT, 'off_vocab.png') }); }, '학생');
    await shot({ role: 'parent', sid: 'wt-s1' }, { width: 390, height: 780 }, async p => { await wait(800); await p.screenshot({ path: path.join(OUT, 'off_parent.png'), fullPage: true }); }, '학부모');
    await shot({ role: 'teacher' }, { width: 1366, height: 900 }, async p => {
      await p.evaluate(async () => { swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClassLesson('wt-c1', ppToday()); await new Promise(r => setTimeout(r, 700)); });
      const el = await p.$('.cl-stu-row[data-sid="wt-s1"]'); if (el) await el.screenshot({ path: path.join(OUT, 'record_line.png') });
      await p.evaluate(async () => { closeClsRecord(); window.__printed = ''; openVocabPaper('wt-s1'); await new Promise(r => setTimeout(r, 300));
        const bs = document.getElementById('vp-book'); bs.value = 'wt-tb1'; vpBookChange(); [...document.getElementById('vp-units').options].forEach(o => { o.selected = /Unit [12]$/.test(o.value); });
        await makeVocabPaper(); });
      const h = await p.evaluate(() => window.__printed || '');
      if (h) { const p2 = await p.context().newPage(); await p2.setContent(h.replace(/<script[\s\S]*?<\/script>/g, '')); await p2.screenshot({ path: path.join(OUT, 'paper.png'), fullPage: true }); await p2.close(); }
    }, '선생님');
    console.log('앞 그림: ' + OUT);
    await browser.close(); process.exit(0);
  }

  // ═══ ① 값이 없을 때 — 꺼짐 ═══
  console.log('\n[① wordApp 값 없음 = 꺼짐]');
  {
    const S = await studentLook('off');
    ok('학생 홈 — 카드 학습·퀴즈·복습·게임으로 가는 단추 0 · 오늘의 단어 학습 카드 없음 · 매일 학습 알림 줄 없음', S.home.go === 0 && !S.home.wordCard && !S.home.notifyRow, JSON.stringify(S.home));
    ok('켜 둔 학습 알림도 예약 0건 (타이머 없음 · 알림 0)', S.home.timer === false && !(await S.page.evaluate(() => window.__ntf || 0)), 'timer ' + S.home.timer);
    ok('주간 보스는 숙제(퀘스트) 보스만 — 단어 학습으로 가는 길 없음', !/openVocabStudy/.test(S.home.boss), S.home.boss);
    ok('단어 탭 = 다음 테스트 단어 — 범위 이름(교재 · 단원) · 단어 20개 · 카드·퀴즈로 가는 단추 0',
      S.tab.nwt && /보기 어휘 1 Unit 1, Unit 2/.test(S.tab.sub) && S.tab.rows === 20 && S.tab.go === 0, JSON.stringify(S.tab));
    ok('[뜻 가리기] — 누르면 뜻이 가려지고 단추가 [뜻 보이기]', S.tab.koVis0 === 'visible' && S.tab.koVis1 === 'hidden' && S.tab.btn1 === '뜻 보이기', S.tab.koVis0 + '→' + S.tab.koVis1);
    ok('옛 길(단어 학습 시작 · 단어 테스트)로 들어와도 같은 화면', S.tab.viaStudy && S.tab.viaQuiz);
    await S.page.evaluate(async () => { swStuTab('st-vocab'); await new Promise(r => setTimeout(r, 400)); });
    await S.page.screenshot({ path: path.join(OUT, 'off_vocab.png') });
    judge('학생 단어 탭(다음 테스트 단어)', await S.page.evaluate(MEASURE, { sel: '#st-vocab .nwt' }));
    S.wk = S.home.wk;
    await S.ctx.close();
    // 범위가 없는 학생
    {
      const { ctx, page } = await mk({ role: 'student', sid: 'wt-s2' }, { width: 390, height: 780 }, CUR);
      const t = await page.evaluate(async () => { swStuTab('st-vocab'); await new Promise(r => setTimeout(r, 400)); return document.getElementById('st-vocab').innerText; });
      ok("앞 수업에 어휘 교재가 없으면 — '선생님이 테스트 범위를 정하면 여기에 나와요'", /선생님이 테스트 범위를 정하면 여기에 나와요/.test(t), t.slice(0, 60));
      await ctx.close();
    }
    // 선생님
    const { ctx, page } = await mk({ role: 'teacher' }, { width: 1366, height: 800 }, CUR);
    const T = await teacherNums(page);
    const P = await parentNums();
    ok('숙제 탭 밀림에 앱 단어 숙제 없음 (0건) · 끝난 숙제에는 보인다', T.late === 0 && /앱으로 단어 20개 학습/.test(T.fin), 'late ' + T.late + ' · 끝난 숙제 "' + T.fin.replace(/\s+/g, ' ').slice(0, 80) + '"');
    ok('완료율에 앱 단어 숙제가 들어가지 않는다 (클래스5 하나만)', T.rate && T.rate.total === 1, JSON.stringify(T.rate));
    ok("세 화면의 오늘 숫자가 같다 — 대시보드 · 학생 주간 띠 · 학부모 '오늘 숙제'", T.today === '0/1' && S.wk === '0/1' && P.r.today === '0/1', '대시보드(hwDayCount) ' + T.today + ' · 학생 ' + S.wk + ' · 학부모 ' + P.r.today);
    ok('대시보드 이번 주 표의 오늘 칸도 같은 숫자', T.dashCells.some(c => c === '0/1'), T.dashCells.join(' '));
    ok("학부모 화면·인쇄 — '학습 · n일 밀림' · '단어 마스터' 0곳 (최근 단어 테스트는 남는다 — 기록이 있을 때)", !P.r.late && !P.r.master && !P.r.studyLate && !/단어 마스터|세 번 맞힌|\d+일 밀림/.test(P.r.printed) && P.r.printed.length > 200,
      'late ' + P.r.late + ' · master ' + P.r.master + ' · 인쇄 ' + P.r.printed.length + '자');
    await P.page.screenshot({ path: path.join(OUT, 'off_parent.png'), fullPage: true });
    await P.ctx.close();
    // 선생님 화면 — 숨긴 곳
    const th = await page.evaluate(async () => {
      const r = {};
      r.dashVocab = !!document.querySelector('#dash-vocab-today .pl-chip');
      swTab('t-stu'); selStu('wt-s1', document.querySelector('#stu-grid tr.sc')); await new Promise(r => setTimeout(r, 800));
      spMoreMenu(document.getElementById('sp-more')); r.menu = [...document.querySelectorAll('#pl-menu .pl-menu-i')].map(b => b.textContent).join(','); plMenuClose();
      swSpTab('sp-vocab'); await new Promise(r => setTimeout(r, 500));
      const v = document.getElementById('sp-vocab');
      const shown = sel => [...v.querySelectorAll(sel)].some(e => e.getBoundingClientRect().height > 0);
      r.today20 = /오늘의 20개/.test(v.innerText); r.mode = /학습 방식 설정/.test(v.innerText); r.qcfg = /단어 테스트 설정/.test(v.innerText);
      r.list = shown('.sp-vtbl') || shown('#vocab-list tr'); r.search = shown('#vocab-search');
      openAssignModal('wt-s1'); await new Promise(r => setTimeout(r, 300));
      const cat = document.getElementById('modal-assign-cat'); const stuSel = document.getElementById('modal-assign-stu');
      if (stuSel) stuSel.value = 'wt-s1'; if (cat) { cat.value = 'vocab'; modalAssignCatChange(); }
      await new Promise(r => setTimeout(r, 200));
      r.picker = !!document.querySelector('.modal-vocab-check,#modal-hw-goal');
      closeM('m-add-assign');
      return r;
    });
    ok("선생님 — 대시보드 '오늘 단어 학습' 없음 · ⋯ 에 '단어 학습 체험' 없음", !th.dashVocab && !/단어 학습 체험/.test(th.menu), th.menu);
    ok('단어장 탭 — 오늘의 20개 · 학습 방식 · 테스트 설정 숨김, 단어 목록·검색은 남음', !th.today20 && !th.mode && !th.qcfg && th.list && th.search, JSON.stringify(th));
    ok("숙제 내기 '어휘' — 앱 단어 학습 칸(단어 고르기·학습 목표)이 없다", !th.picker);
    // 설정 > 수업 운영 한 줄
    const cfg = await page.evaluate(async () => { swTab('t-cfg'); cfgGroup('ops'); await new Promise(r => setTimeout(r, 300));
      const b = document.getElementById('cfg-wordapp'); const box = b && b.closest('.card');
      return { txt: b ? b.textContent : '', desc: box ? box.innerText : '', vis: !!(b && b.getBoundingClientRect().height >= 32) }; });
    ok("설정 > 수업 운영 — '앱 단어 학습' 한 줄 · 꺼짐 · 설명 글", cfg.vis && cfg.txt === '꺼짐' && /끄면 학생 화면의 단어 학습과 단어 숙제가 숨겨져요. 단어장과 기록은 그대로 남아요/.test(cfg.desc), cfg.txt);
    { const el = await page.$('#cfg-wordapp'); if (el) { const card = await el.evaluateHandle(e => e.closest('.card')); await card.asElement().screenshot({ path: path.join(OUT, 'cfg_wordapp.png') }); } }
    judge('설정 한 줄', await page.evaluate(MEASURE, { sel: '.cfg-wa' }));
    // 켜기 — 쓰기 1건(settings) · 화면이 바로 돌아온다
    const w0 = writes.n;
    await page.evaluate(async () => { await toggleWordApp(); await new Promise(r => setTimeout(r, 300)); });
    const on1 = await page.evaluate(() => ({ on: ppWordAppOn(), txt: document.getElementById('cfg-wordapp').textContent }));
    ok("[꺼짐] 을 누르면 'on' 저장(settings 쓰기 1건) · 단추가 '켜짐'", on1.on && on1.txt === '켜짐' && writes.n - w0 === 1 && writes.by.settings >= 1, JSON.stringify(on1) + ' · 쓰기 ' + (writes.n - w0));
    await ctx.close();
  }

  // ═══ ② wordApp 'on' — 전과 같다 ═══
  console.log('\n[① wordApp on = 전과 같다]');
  CUR = 'on';
  {
    const S = await studentLook('on');
    ok('학생 홈 — 단어 학습 단추가 돌아온다 · 학습 알림 줄(알림을 받는 기기) · 알림 타이머', S.home.go > 0 && (S.home.notifyRow || !S.home.push) && S.home.timer === true, JSON.stringify(S.home));
    ok('단어 탭 — 다음 테스트 단어 화면이 아니라 전의 시작 화면', !S.tab.nwt, JSON.stringify(S.tab));
    S.wk = S.home.wk;
    await S.ctx.close();
    const { ctx, page } = await mk({ role: 'teacher' }, { width: 1366, height: 800 }, CUR);
    const T = await teacherNums(page);
    const P = await parentNums();
    ok('숙제 탭 밀림에 앱 단어 숙제가 다시 들어간다 (2건)', T.late === 2, 'late ' + T.late);
    ok("세 화면의 오늘 숫자가 같다 (앱 단어 숙제 포함 0/2)", T.today === '0/2' && S.wk === '0/2' && P.r.today === '0/2', T.today + ' · ' + S.wk + ' · ' + P.r.today);
    ok("학부모 — '… 학습 · n일 밀림' · '단어 마스터' 가 전처럼 보인다", P.r.late && P.r.master, JSON.stringify({ late: P.r.late, master: P.r.master }));
    await P.ctx.close();
    const th = await page.evaluate(async () => {
      swTab('t-stu'); selStu('wt-s1', document.querySelector('#stu-grid tr.sc')); await new Promise(r => setTimeout(r, 800));
      spMoreMenu(document.getElementById('sp-more')); const menu = [...document.querySelectorAll('#pl-menu .pl-menu-i')].map(b => b.textContent).join(','); plMenuClose();
      swSpTab('sp-vocab'); await new Promise(r => setTimeout(r, 500));
      const v = document.getElementById('sp-vocab');
      return { menu, today20: /오늘의 20개/.test(v.innerText), mode: /학습 방식 설정/.test(v.innerText) };
    });
    ok("선생님 — ⋯ '단어 학습 체험' · 단어장 '오늘의 20개'·'학습 방식 설정' 이 돌아온다", /단어 학습 체험/.test(th.menu) && th.today20 && th.mode, JSON.stringify(th));
    await ctx.close();
  }

  // ═══ ② 수업 기록에서 단어 테스트 ═══
  console.log('\n[② 수업 기록의 단어 테스트]');
  CUR = undefined;
  {
    const { ctx, page } = await mk({ role: 'teacher' }, { width: 1366, height: 900 }, CUR);
    // [11] 대시보드 '다음 수업' 줄 — 오늘 수업이 없는 날로 바꿔 본다 (앞 수업 = wt-l1)
    const dash = await page.evaluate(async () => {
      const c = DB.classes().find(x => x.id === 'wt-c1');
      const keep = c.days; const d = new Date(); d.setDate(d.getDate() + 1);
      c.days = [['일', '월', '화', '수', '목', '금', '토'][d.getDay()]];
      swTab('t-dash'); renderDash(); await new Promise(r => setTimeout(r, 400));
      const t = [...document.querySelectorAll('#dash-today .pl-next .dash-wt')].map(e => e.textContent);
      c.days = keep; renderDash();
      return t;
    });
    ok("대시보드 '다음 수업' 줄에 '단어 테스트: 교재 단원 · n개' (작은 글)", dash.length === 1 && dash[0] === '단어 테스트: 보기 어휘 1 Unit 1, Unit 2 · 20개', JSON.stringify(dash));
    const openRec = (edit) => page.evaluate(async (edit) => {
      swTab('t-class'); await new Promise(r => setTimeout(r, 300));
      if (edit) openClassLessonEdit('wt-c1', ppToday()); else openClassLesson('wt-c1', ppToday());
      await new Promise(r => setTimeout(r, 700));
    }, edit);
    const lineOf = sid => '.cl-stu-row[data-sid="' + sid + '"] .wt-line';
    await openRec(false);
    const l0 = await page.evaluate(sel => { const l = document.querySelector(sel); return l ? { range: l.querySelector('.wt-range').textContent, t: l.querySelector('.wt-t').value, c: l.querySelector('.wt-c').value } : null; }, lineOf('wt-s1'));
    ok("수업 기록 창 — 학생마다 '단어 테스트' 한 줄 · 범위 자동(앞 수업의 어휘 교재 단원) · 전체 20", !!l0 && l0.range === '보기 어휘 1 Unit 1, Unit 2 · 20개' && l0.t === '20' && l0.c === '', JSON.stringify(l0));
    // 앞 수업에 어휘 교재가 없는 학생 — 범위가 비고, 손으로 고른다
    const man = await page.evaluate(async sel => {
      const l = document.querySelector(sel); const r0 = l.querySelector('.wt-range').textContent;
      wtRangeToggle(l.querySelector('.wt-range'));
      const s = l.querySelector('.wt-book'); s.value = 'wt-tb1'; wtPickBook(s);
      const u = [...l.querySelectorAll('.wt-units .pl-chip')].find(b => b.dataset.u === 'Unit 3'); if (u) u.click();
      const r1 = l.querySelector('.wt-range').textContent, t1 = l.querySelector('.wt-t').value;
      wtRangeToggle(l.querySelector('.wt-range'));
      // 이 학생은 점수를 넣지 않는다 → 저장해도 tests 에 아무것도 안 생긴다
      return { r0, r1, t1 };
    }, lineOf('wt-s2'));
    ok('앞 수업에 어휘 교재가 없으면 범위가 비고, 손으로 고를 수 있다', man.r0 === '범위 고르기' && man.r1 === '보기 어휘 1 Unit 3 · 1개' && man.t1 === '1', JSON.stringify(man));
    // 18/20 저장 → tests 쓰기 1건 · 테스트 탭 기록 표에 한 줄
    await page.fill(lineOf('wt-s1') + ' .wt-c', '18');
    { const el = await page.$('.cl-stu-row[data-sid="wt-s1"]'); if (el) await el.screenshot({ path: path.join(OUT, 'record_line.png') }); }
    await page.evaluate(() => document.activeElement && document.activeElement.blur());   // 입력 칸의 포커스 테두리는 세지 않는다
    judge('수업 기록 창의 단어 테스트 줄', await page.evaluate(MEASURE, { sel: lineOf('wt-s1') }));
    let t0 = writes.by.tests || 0;
    await page.evaluate(async () => { await saveClassLesson(); await new Promise(r => setTimeout(r, 600)); try { closeM('m-notify-parents'); } catch (e) { } });
    const s1 = await page.evaluate(async () => {
      swTab('t-tst'); await new Promise(r => setTimeout(r, 400));
      const mine = (_cache.tests || []).filter(t => t.sid === 'wt-s1' && t.date === ppToday());
      return { n: mine.length, c: mine[0] && mine[0].vocabCorrect, t: mine[0] && mine[0].vocabTotal, kind: mine[0] && (mine[0].testKind || 'inhouse'),
        rows: document.querySelectorAll('#t-tst tr[id^="tst-row-"]').length, s2: (_cache.tests || []).filter(t => t.sid === 'wt-s2').length };
    });
    ok('18/20 을 넣고 저장 → tests 쓰기 1건 · 테스트 탭 기록 표에 한 줄 (자체 테스트 · 단어 · 그 날짜) · 점수 없는 학생은 0건',
      (writes.by.tests || 0) - t0 === 1 && s1.n === 1 && s1.c === 18 && s1.t === 20 && s1.kind === 'inhouse' && s1.rows === 1 && s1.s2 === 0, JSON.stringify(s1) + ' · 쓰기 ' + ((writes.by.tests || 0) - t0));
    // 같은 날 다시 열어 16/20 → 줄 수 그대로, 점수만
    await openRec(true);
    const pre = await page.evaluate(sel => document.querySelector(sel + ' .wt-c').value, lineOf('wt-s1'));
    await page.fill(lineOf('wt-s1') + ' .wt-c', '16');
    // 틀린 단어 두 개 표시
    await page.evaluate(async sel => { const l = document.querySelector(sel); wtWrongToggle(l.querySelector('.wt-fold'));
      ['amber', 'bliss'].forEach(w => { const b = [...l.querySelectorAll('.wt-chips .wt-w')].find(x => x.dataset.w === w); if (b) b.click(); }); }, lineOf('wt-s1'));
    { const el = await page.$('.cl-stu-row[data-sid="wt-s1"] .wt-line'); if (el) await el.screenshot({ path: path.join(OUT, 'record_line_wrong.png') }); }
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    judge('틀린 단어 칩을 편 단어 테스트 줄', await page.evaluate(MEASURE, { sel: lineOf('wt-s1') }));
    t0 = writes.by.tests || 0;
    await page.evaluate(async () => { await saveClassLesson(); await new Promise(r => setTimeout(r, 600)); try { closeM('m-notify-parents'); } catch (e) { } });
    const s2 = await page.evaluate(async () => {
      const mine = (_cache.tests || []).filter(t => t.sid === 'wt-s1' && t.date === ppToday());
      swTab('t-tst'); await new Promise(r => setTimeout(r, 300));
      const ss = document.getElementById('ts-stu'); if (ss) { ss.value = 'wt-s1'; }
      tsRefreshRetest();
      return { n: mine.length, c: mine[0] && mine[0].vocabCorrect, wrong: (mine[0] && mine[0].wrongWords || []).join(','),
        rows: document.querySelectorAll('#t-tst tr[id^="tst-row-"]').length, q: ppRetestQueue('wt-s1').length,
        hint: (document.getElementById('ts-retest-hint') || {}).textContent || '', pass: ppVocabPassPct() };
    });
    ok('같은 날 다시 열면 18 이 채워져 있고, 16/20 으로 고쳐 저장 → 줄 수 그대로 · 점수만 바뀐다', pre === '18' && s2.n === 1 && s2.c === 16 && s2.rows === 1 && (writes.by.tests || 0) - t0 === 1, 'pre ' + pre + ' · ' + JSON.stringify(s2));
    ok("통과 기준 90%, 16/20 → '재테스트 대기' 1건 · 틀린 단어 두 개가 기록에 남는다", s2.pass === 90 && s2.q === 1 && /재테스트 대기 1건/.test(s2.hint) && s2.wrong === 'amber,bliss', JSON.stringify(s2));
    // 점수를 비우고 저장 → tests 쓰기 0건
    await openRec(true);
    await page.fill(lineOf('wt-s1') + ' .wt-c', '');
    t0 = writes.by.tests || 0;
    await page.evaluate(async () => { await saveClassLesson(); await new Promise(r => setTimeout(r, 600)); try { closeM('m-notify-parents'); } catch (e) { } });
    ok('점수를 비우고 저장 → tests 쓰기 0건', (writes.by.tests || 0) - t0 === 0, '쓰기 ' + ((writes.by.tests || 0) - t0));
    // [시험지] — 그 범위의 시험지 · 틀렸다고 표시한 두 단어가 끝에 '다시 보는 단어'
    await openRec(true);
    const pp = await page.evaluate(async sel => {
      window.__printed = '';
      wtPaper(document.querySelector(sel + ' .wt-paper')); await new Promise(r => setTimeout(r, 300));
      const us = [...(document.getElementById('vp-units') || {}).selectedOptions || []].map(o => o.value);
      const book = (document.getElementById('vp-book') || {}).value;
      await makeVocabPaper(); await new Promise(r => setTimeout(r, 300));
      const h = window.__printed || '';
      const i = h.indexOf('다시 보는 단어 — ');
      const tail = i >= 0 ? h.slice(i, h.indexOf('</div></div>', i) + 12) : '';
      try { closeM('m-vocab-paper'); } catch (e) { }
      return { book, us: us.join(','), has: i >= 0, tailWords: ['amber', 'bliss'].filter(w => tail.includes('>' + w + '<')), size: h.length };
    }, lineOf('wt-s1'));
    ok("[시험지] — 그 범위(교재·단원)로 열리고, 틀린 두 단어가 끝에 '다시 보는 단어' 로 나온다", pp.book === 'wt-tb1' && pp.us === 'Unit 1,Unit 2' && pp.has && pp.tailWords.length === 2, JSON.stringify(pp));
    const printed = await page.evaluate(() => window.__printed || '');
    if (printed) { const p2 = await ctx.newPage(); await p2.setContent(printed.replace(/<script[\s\S]*?<\/script>/g, '')); await p2.screenshot({ path: path.join(OUT, 'paper.png'), fullPage: true }); await p2.close(); }
    await page.evaluate(() => { try { closeClsRecord(); } catch (e) { } });
    // 한 사람 수업 기록 뒤 '테스트도 있었나요?' — 같은 꼴
    const fu = await page.evaluate(async () => {
      swTab('t-les'); await new Promise(r => setTimeout(r, 300));
      const host = document.createElement('div'); host.id = 'les-fu-tst'; document.body.appendChild(host);
      showInlineTst('wt-s2', ppToday());
      const l = host.querySelector('.wt-line');
      const out = { line: !!l, old: !!host.querySelector('#fu-vc') };
      host.remove();
      return out;
    });
    ok("한 사람 수업 기록 뒤 '테스트도 있었나요?' 입력도 같은 한 줄 꼴", fu.line && !fu.old, JSON.stringify(fu));
    await ctx.close();
  }
  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
