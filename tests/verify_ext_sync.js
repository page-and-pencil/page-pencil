require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// 단어 기록 남기기 · 클래스5·리딩앤 맞추기 (feat/ext-sync, 2026-11-28)
//   ① 단어 기록 — 앱 단어 학습을 꺼도 '지난 앱 학습 기록'(읽기만) · 단어장 '나온 곳'·'처음 나온 날' · 출처 거르기 ·
//      [단어장 내려받기](CSV) · hwEndNow 는 지난 미완료가 있어도 끝낸 숙제가 된다
//   ② 클래스5·리딩앤 맞추기 — parse.js(지어낸 HTML·JSON) · auth.js(anon 401) · 합치는 규칙 · 화면(가짜 함수 응답) · 비밀값 검사
// 가짜 서버만 쓴다. 이름·교재·단원·단어는 지어낸 것만. 실제 서버·클래스5·리딩앤으로는 한 건도 나가지 않는다.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'extsync') : path.join(__dirname, 'shots', 'extsync');
const BASE = process.env.PP_BASE_URL || 'http://localhost:5500';
fs.mkdirSync(OUT, { recursive: true });

const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = ymd(new Date());
const shift = (ds, d) => { const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + d); return ymd(x); };

// 지어낸 학생·교재·단어
const D = {
  students: [
    { id: 'xs-s1', name: '나래', grade: '초5', pin: '0001', fee: 0 },
    { id: 'xs-s2', name: '누리', grade: '초4', pin: '0002', fee: 0 },
  ],
  classes: [],
  global_textbooks: [
    { id: 'xs-tb1', type: 'textbook', title: '보기 어휘 2', category: '어휘', unitOrder: ['Unit 1', 'Unit 2'],
      units: { 'Unit 1': [{ word: 'acorn', ko: '도토리' }, { word: 'brook', ko: '시내' }], 'Unit 2': [{ word: 'cliff', ko: '절벽' }] } },
    { id: 'xs-lb1', type: 'library', title: '보기 원서 숲', arLevel: '2.1' },
  ],
  lessons: [], tests: [],
  assignments: [
    // 지난 날 둘을 안 했고, 앞으로 셋이 남은 숙제 — [끝내기] 를 누르면 끝난 숙제로 가야 한다
    { id: 'xs-a1', sid: 'xs-s1', category: 'recur', text: '보기 읽기 숙제', bookTitle: '보기 읽기 숙제', date: shift(today, -4), due: shift(today, 3),
      schedule: [-4, -3, -2, -1, 1, 2, 3].map((d, i) => ({ date: shift(today, d), book: '보기 읽기 숙제', unit: '쪽 ' + (i + 1), done: d === -4 || d === -1 })) },
  ],
  vocab_cards: [
    { id: 'xs-v1', sid: 'xs-s1', word: 'acorn', meaning: '도토리', pos: 'noun', example: 'An acorn fell, "plop", from the tree.', source: '보기 어휘 2', srcType: 'textbook', srcId: 'xs-tb1', srcUnit: 'Unit 1', addedDate: '2026-09-01', seen: 2, hits: 1, misses: 0, lastSeen: '2026-09-03' },
    { id: 'xs-v2', sid: 'xs-s1', word: 'brook', meaning: '시내', source: '보기 어휘 2', srcType: 'textbook', srcId: 'xs-tb1', srcUnit: 'Unit 1', via: 'class5', addedDate: '2026-09-02', seen: 1 },
    { id: 'xs-v3', sid: 'xs-s1', word: 'meadowlark', meaning: '', source: '리딩앤', srcType: 'readingn', srcUnit: '보기 리딩앤 책', addedDate: '2026-10-11', seen: 1 },
    { id: 'xs-v4', sid: 'xs-s1', word: 'fern', meaning: '고사리', source: '보기 원서 숲', addedDate: '2026-10-12' },
    { id: 'xs-v5', sid: 'xs-s1', word: 'gale', meaning: '강풍', source: '직접추가', addedDate: '2026-10-13', misses: 2 },
  ],
  // 앱 학습 기록 — 40일 전(30일 창 밖)이라 전에는 꺼진 동안 볼 길이 없던 것
  logs: [
    { id: 'xs-g1', sid: 'xs-s1', type: 'vocab_session', date: shift(today, -40), setKey: 'tb:xs-tb1:Unit 1', ms: 300000, n: 10 },
    { id: 'xs-g2', sid: 'xs-s1', type: 'vocab_quiz', date: shift(today, -39), setKey: 'tb:xs-tb1:Unit 1', score: 80, wrong: ['brook'] },
  ],
  homeworks: [], notices: [], readings: [], textbooks: [], messages: [], counsels: [],
};
let SETTINGS = {};
const writes = { by: {}, n: 0, bodies: [] };
const serve = r => {
  const req = r.request();
  const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  if (req.method() !== 'GET' && req.method() !== 'HEAD') {
    writes.n++; writes.by[t] = (writes.by[t] || 0) + 1;
    try { const body = JSON.parse(req.postData() || 'null'); writes.bodies.push({ t, body });
      if (t === 'settings' && body && body.key) SETTINGS[body.key] = body.value;
      // 단어 카드 쓰기는 가짜 표에 남긴다 — 실제 서버처럼, 다시 받으면 쓴 카드가 보이게
      if (t === 'vocab_cards') (Array.isArray(body) ? body : [body]).forEach(row => { const c = row && (row.data || row); if (!c || !c.id) return;
        const i = D.vocab_cards.findIndex(x => x.id === c.id); if (i >= 0) D.vocab_cards[i] = c; else D.vocab_cards.push(c); });
    } catch (e) { }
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
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}\u{25B2}-\u{25BF}]/u;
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
  // fnRoute — functions/v1/** 응답 (② 에서 ext-sync 를 흉내 낸다). 기본은 400.
  const mk = async (sess, vp, opts) => {
    opts = opts || {};
    SETTINGS = Object.assign({}, opts.settings || {});
    const ctx = await browser.newContext({ viewport: vp || { width: 1366, height: 800 }, locale: 'ko-KR', acceptDownloads: true });
    // noAuth — 막음 장치의 가짜 로그인 토큰을 끈다 (pp_session 보다 먼저)
    if (opts.noAuth) await ctx.addInitScript(() => { try { localStorage.setItem('pp_test_noauth', '1'); } catch (e) { } });
    await ctx.addInitScript(s => { try { localStorage.setItem('pp_session', JSON.stringify(s)); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); } catch (e) { } }, sess);
    // token — 선생님 토큰이 있는 탭처럼 (지어낸 값)
    if (opts.token) await ctx.addInitScript(() => { try { sessionStorage.setItem('pp_auth', JSON.stringify({ role: 'teacher', sid: '', access_token: 'h.fake-teacher.s', refresh_token: 'r-fake', expires_at: Date.now() + 3600e3 })); } catch (e) { } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', opts.fnRoute || (r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' })));
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => { try { return (_cache.students || []).length > 0; } catch (e) { return false; } }, null, { timeout: 120000 });
    await wait(1500);
    return { ctx, page };
  };
  const openVocab = page => page.evaluate(async () => {
    swTab('t-stu'); selStu('xs-s1', document.querySelector('#stu-grid tr.sc')); await new Promise(r => setTimeout(r, 800));
    swSpTab('sp-vocab'); await new Promise(r => setTimeout(r, 500));
  });

  // ═══ ① 단어 기록 남기기 ═══
  console.log('\n[① 단어 기록 남기기]');
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    const { ctx, page } = await mk({ role: 'teacher' }, vp);
    await openVocab(page);
    const r = await page.evaluate(async () => {
      const v = document.getElementById('sp-vocab');
      const past = document.getElementById('sp-past');
      const out = { off: !ppWordAppOn(), past: !!past, report: /단어 리포트/.test(v.innerText) };
      if (past) { past.open = true; await new Promise(r => setTimeout(r, 200)); out.pastTxt = past.innerText; out.pastBtns = past.querySelectorAll('button,input,select').length; }
      out.head = [...v.querySelectorAll('.sp-vtbl thead th')].map(t => t.textContent.trim()).filter(Boolean);
      const row = id => { const tr = document.getElementById('vrow-' + id); return tr ? [...tr.querySelectorAll('td')].map(t => t.textContent.trim()) : null; };
      out.r1 = row('xs-v1'); out.r3 = row('xs-v3');
      const sel = [...v.querySelectorAll('select')].find(s => [...s.options].some(o => o.textContent === '출처 전체'));
      out.cats = sel ? [...sel.options].map(o => o.textContent) : [];
      const pick = async k => { sel.value = k; sel.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 150)); return [...document.querySelectorAll('#vocab-list tbody tr[id^="vrow-"]')].map(t => t.id.slice(5)); };
      out.f = {};
      for (const k of ['lesson', 'class5', 'readingn', 'library', 'manual']) out.f[k] = await pick(k);
      await pick('');
      return out;
    });
    const tag = vp.width + 'px';
    if (vp.width === 1440) {
      ok('앱 단어 학습 꺼짐 — 단어 리포트 대신 "지난 앱 학습 기록" 줄이 있고 펼쳐진다', r.off && r.past && !r.report && /지난 앱 학습 기록/.test(r.pastTxt || ''), JSON.stringify({ off: r.off, past: r.past, report: r.report }));
      ok('지난 앱 학습 기록 — 30일 넘은 기록까지 · 고치는 단추 없음', /학습한 날\s*1일/.test(r.pastTxt || '') && /퀴즈\s*1회/.test(r.pastTxt || '') && /보기 어휘 2 Unit 1/.test(r.pastTxt || '') && r.pastBtns === 0, (r.pastTxt || '').replace(/\s+/g, ' ').slice(0, 160) + ' · 단추 ' + r.pastBtns);
      ok("단어장 표 칸 — '나온 곳' · '처음 나온 날'", r.head.includes('나온 곳') && r.head.includes('처음 나온 날'), r.head.join(','));
      ok("나온 곳 = 출처 · 단원, 처음 나온 날 = addedDate", r.r1 && r.r1.includes('보기 어휘 2 · Unit 1') && r.r1.includes('09/01') && r.r3 && r.r3.includes('리딩앤 · 보기 리딩앤 책'), JSON.stringify([r.r1, r.r3]));
      ok('출처 거르기 — 수업 교재 · 클래스5 교재 · 리딩앤 · 원서 · 직접 추가 (+ 뜻 없음)', JSON.stringify(r.cats) === JSON.stringify(['출처 전체', '수업 교재', '클래스5 교재', '리딩앤', '원서', '직접 추가', '뜻 없음'])
        && r.f.lesson.join() === 'xs-v1' && r.f.class5.join() === 'xs-v2' && r.f.readingn.join() === 'xs-v3' && r.f.library.join() === 'xs-v4' && r.f.manual.join() === 'xs-v5', JSON.stringify(r.f));
      // CSV
      writes.n = 0; writes.by = {};
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.evaluate(() => document.getElementById('vocab-csv').click())]);
      const p = await dl.path(); const raw = fs.readFileSync(p, 'utf8');
      const bom = raw.charCodeAt(0) === 0xFEFF;
      const lines = raw.replace(/^﻿/, '').split('\r\n');
      ok('CSV — UTF-8 BOM · 첫 줄이 정해진 칸 이름', bom && lines[0] === '단어,뜻,품사,예문,출처,단원,처음 나온 날,본 횟수,맞힘,틀림,마지막 학습일', lines[0]);
      ok('CSV — 줄 수 = 카드 수 (5) · 쉼표·따옴표 든 예문도 한 칸', lines.length - 1 === 5 && lines.some(l => l.startsWith('acorn,도토리,명사,"An acorn fell, ""plop"", from the tree.",보기 어휘 2,Unit 1,2026-09-01,2,1,0,2026-09-03')), (lines.length - 1) + '줄 · ' + (lines.find(l => l.startsWith('acorn')) || ''));
      ok('CSV 내려받기는 서버에 쓰지 않는다', writes.n === 0, JSON.stringify(writes.by));
      await page.screenshot({ path: path.join(OUT, 'vocab_' + tag + '.png'), fullPage: false });
    }
    const m = await page.evaluate(MEASURE, { sel: '#sp-past' });
    judge('지난 앱 학습 기록 (' + tag + ')', m);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok('가로 넘침 없음 (' + tag + ')', !ov);
    if (vp.width !== 1440) await page.evaluate(() => { const p = document.getElementById('sp-past'); if (p) { p.open = true; p.scrollIntoView(); } }), await page.screenshot({ path: path.join(OUT, 'vocab_' + tag + '.png') });
    await ctx.close();
  }
  // 기록이 하나도 없는 학생은 줄이 없다 · 켜면 리포트가 돌아온다
  {
    const { ctx, page } = await mk({ role: 'teacher' });
    const r = await page.evaluate(async () => {
      swTab('t-stu'); selStu('xs-s2', document.querySelector('#stu-grid tr.sc')); await new Promise(r => setTimeout(r, 700));
      swSpTab('sp-vocab'); await new Promise(r => setTimeout(r, 400));
      return { past: !!document.getElementById('sp-past') };
    });
    ok('기록이 없는 학생은 "지난 앱 학습 기록" 줄이 없다', !r.past);
    await ctx.close();
  }
  {
    const { ctx, page } = await mk({ role: 'teacher' }, null, { settings: { wordApp: 'on' } });
    await openVocab(page);
    const r = await page.evaluate(() => ({ past: !!document.getElementById('sp-past'), report: /단어 리포트/.test(document.getElementById('sp-vocab').innerText) }));
    ok('앱 단어 학습 켜짐 — 전처럼 단어 리포트 · 지난 기록 줄 없음', r.report && !r.past, JSON.stringify(r));
    await ctx.close();
  }
  // [4] hwEndNow
  {
    const { ctx, page } = await mk({ role: 'teacher' });
    writes.n = 0; writes.by = {}; writes.bodies = [];
    const r = await page.evaluate(async () => {
      swTab('t-assign'); await new Promise(r => setTimeout(r, 500));
      const a = _cache.assignments.find(x => x.id === 'xs-a1');
      const before = { late: hwState(a).overdueRows14, fin: hwState(a).finished };
      hwEndNow('xs-a1'); await new Promise(r => setTimeout(r, 200));
      const msg = document.getElementById('confirm-msg').textContent;
      confirmOk(); await new Promise(r => setTimeout(r, 700));
      const st = hwState(a);
      const pastUndone = a.schedule.filter(s => s.date < ppToday() && !s.done).length;
      const lateCell = document.querySelector('#t-assign .pl-stat[data-k="late"] .pl-num');
      if (typeof alDoneToggle === 'function' && !_alDoneOpen) alDoneToggle();
      await new Promise(r => setTimeout(r, 200));
      const fin = (document.querySelector('#t-assign .al-done') || {}).innerText || '';
      return { before, msg, completed: !!a.completedAt, fin: st.finished, late: st.overdueRows14, od: hwOverdueDays(a, null, 14), pastUndone, left: a.schedule.length,
        lateCell: lateCell ? +lateCell.textContent : null, inDone: /보기 읽기 숙제/.test(fin) };
    });
    ok("hwEndNow 확인 글에 '지난 날의 안 한 기록은 그대로 남습니다'", /지난 날의 안 한 기록은 그대로 남습니다/.test(r.msg), r.msg);
    ok('hwEndNow — 지난 미완료(2)가 있어도 completedAt · 끝난 숙제로 · 밀림 0', r.before.late === 2 && !r.before.fin && r.completed && r.fin && r.late === 0 && r.od === 0 && r.lateCell === 0 && r.inDone, JSON.stringify(r));
    ok('hwEndNow — 지난 줄의 done 은 그대로(안 한 2줄 남음) · 앞날 3줄만 거둠 · assignments 쓰기 1건', r.pastUndone === 2 && r.left === 4 && writes.by.assignments === 1, JSON.stringify(writes.by));
    await ctx.close();
  }


  // ═══ ② 클래스5·리딩앤 맞추기 ═══
  console.log('\n[② parse.js — 지어낸 HTML·JSON]');
  {
    const { pathToFileURL } = require('url');
    const P = await import(pathToFileURL(path.join(ROOT, 'supabase', 'functions', 'ext-sync', 'parse.js')).href);
    // 지어낸 달력 — 같은 꼴(a.btn-std[data-idx][data-date] 안의 .hw-item)
    const cal = '<html><body><table><tr>'
      + '<td><a href="#" class="btn btn-std" data-idx="101" data-date="2026-11-03"><span class="hw-item done" data-idx="9001" data-acnt="4" data-ecnt="4">보기 1</span><span class="hw-item" data-idx="9002" data-acnt="3" data-ecnt="1">보기 2</span></a></td>'
      + '<td><a class="btn-std" data-date="2026-11-03" data-idx="202"><span class="hw-item" data-idx="9100" data-acnt="2" data-ecnt="0"></span></a></td>'
      + '<td><a class="btn-std" data-idx="101" data-date="2026-11-04"><div class="hw-item" data-ecnt="0" data-acnt="5" data-idx="9003"></div></a></td>'
      + '</tr></table></body></html>';
    const c = P.parseC5Calendar(cal, 101);
    ok('달력 — 학생 번호로 날짜·과제번호·acnt·ecnt (다른 학생 칸은 뺀다)', JSON.stringify(c) === JSON.stringify([
      { date: '2026-11-03', hwIdx: '9001', acnt: 4, ecnt: 4 }, { date: '2026-11-03', hwIdx: '9002', acnt: 3, ecnt: 1 }, { date: '2026-11-04', hwIdx: '9003', acnt: 5, ecnt: 0 }]), JSON.stringify(c));
    let code = ''; try { P.parseC5Calendar('<html><div class="calendar"></div></html>', 101); } catch (e) { code = e.code; }
    ok("달력 — 기대한 칸(btn-std)이 없으면 'changed'", code === 'changed', code);
    code = ''; try { P.parseC5Calendar('<form><input name="login_id"><input type="password" name="login_pwd"></form>', 101); } catch (e) { code = e.code; }
    ok("달력 자리에 로그인 화면이 오면 'login'", code === 'login', code);
    // 아무에게도 과제가 없는 달 — 달력 틀(cal-row)과 날짜 칸만 있고 btn-std 는 없다 (지어낸 꼴)
    const emptyMonth = '<div class="calendar"><div class="row cal-row row-cols-7">' + Array.from({ length: 42 }, (_, i) => '<div class="col"><span class="day">' + ((i % 30) + 1) + '</span></div>').join('') + '</div></div>';
    let em = null; code = ''; try { em = P.parseC5Calendar(emptyMonth, 101); } catch (e) { code = e.code; }
    ok('과제가 하나도 없는 달(달력 틀만 있고 칸 없음) → 빈 배열', Array.isArray(em) && em.length === 0 && !code, JSON.stringify(em) + ' ' + code);
    code = ''; try { P.parseC5Calendar('<div class="month-list"><span class="day">1</span></div>', 101); } catch (e) { code = e.code; }
    ok("틀도 칸도 없으면 'changed'", code === 'changed', code);
    code = ''; try { P.parseC5Calendar('<div class="row cal-row"></div><form><input name="login_id"><input type="password" name="login_pwd"></form>', 101); } catch (e) { code = e.code; }
    ok("로그인 화면이면 (틀이 섞여 있어도) 'login'", code === 'login', code);
    const det = '<script>var a=1;\nvar user_hw_list = [{"hw_idx":"9001","book_title":"보기 클래스5 북","title":"Lesson 1 [시작]","end_date":"2026-11-03 23:59:00","progress":"100","is_clear":"1","last_submit_date":"2026-11-03 19:20:11"},'
      + '{"hw_idx":9002,"book_title":"보기 클래스5 북","title":"Lesson 2","end_date":"2026-11-03","progress":"40","is_clear":"0","last_submit_date":""}];\nvar other = [1];</script>';
    const d = P.parseC5Detail(det, '2026-11-03');
    ok('상세 — user_hw_list 에서 하루 두 과제 (괄호 든 단원 이름도)', d.length === 2 && d[0].hwIdx === '9001' && d[0].unit === 'Lesson 1 [시작]' && d[0].clear === true && d[0].lastAt === '2026-11-03 19:20:11' && d[1].hwIdx === '9002' && d[1].clear === false && d[1].progress === 40, JSON.stringify(d));
    code = ''; try { P.parseC5Detail('<script>var hw = [];</script>', '2026-11-03'); } catch (e) { code = e.code; }
    ok("상세 — user_hw_list 가 없으면 'changed'", code === 'changed', code);
    ok('로그인 화면의 sess_key', P.c5SessKey('<form><input type="hidden" name="sess_key" value="abc123"><input name="login_id"></form>') === 'abc123');
    const pl = P.planC5(c, { '9001': 4, '9002': 0, '9555': 1 }, '2026-11-01', '2026-11-30', 60);
    ok('바뀐 날만 상세 — ecnt 가 달라졌거나 처음 보는 과제 · 사라진 과제는 gone', JSON.stringify(pl.dates) === JSON.stringify(['2026-11-03', '2026-11-04']) && JSON.stringify(pl.gone) === '["9555"]' && pl.more === false, JSON.stringify(pl));
    const many = Array.from({ length: 70 }, (_, i) => ({ date: '2026-' + (i < 30 ? '09' : (i < 60 ? '10' : '11')) + '-' + String((i % 30) + 1).padStart(2, '0'), hwIdx: 'h' + i, acnt: 1, ecnt: 0 }));
    const pm = P.planC5(many, {}, '2026-09-01', '2026-11-30', 60);
    ok('한 번에 상세 60날까지 — 넘으면 more:true 와 이어 받을 날짜', pm.dates.length === 60 && pm.more === true && pm.next > pm.dates[59], pm.dates.length + ' · ' + pm.next);
    ok('달 목록 — from~to 에 걸친 달', JSON.stringify(P.monthsBetween('2026-10-20', '2026-12-02')) === '["2026-10-01","2026-11-01","2026-12-01"]');
    const hist = P.parseRnHistory({ data: [{ date: 7, books: [{ book: { title: '보기 여우' }, series: { title: '보기 시리즈' }, level: { title: 'L2' }, category: { title: '동화' }, study: { stageCompleted: 3, mdrCompleted: true } }] }] }, 2026, 11);
    ok('리딩앤 읽은 책 — 날짜(일)·제목·시리즈·레벨·단계·완료', hist.length === 1 && hist[0].date === '2026-11-07' && hist[0].books[0].title === '보기 여우' && hist[0].books[0].series === '보기 시리즈' && hist[0].books[0].completed === true && hist[0].books[0].stages === 3, JSON.stringify(hist));
    code = ''; try { P.parseRnHistory({ result: 'ok' }, 2026, 11); } catch (e) { code = e.code; }
    ok("리딩앤 — data 배열이 없으면 'changed'", code === 'changed', code);
    const ws = P.parseRnWords({ data: [{ word: 'fox', registerdTime: 2000, remembered: false }, { word: 'den', registerdTime: 500 }] }, 1000);
    ok('리딩앤 단어 — registerdTime(철자 그대로) 이 wordsSince 뒤인 것만', JSON.stringify(ws) === '[{"word":"fox","registeredAt":2000}]', JSON.stringify(ws));
    ok('리딩앤 로그인 응답에서 accessKey 찾기 (짐작한 칸)', P.rnAccessKey({ result: 'success', data: { user: { name: 'x' }, accessKey: 'k-1' } }) === 'k-1' && P.rnAccessKey({ data: { session: { access_key: 'k-2' } } }) === 'k-2' && P.rnAccessKey({ result: 'fail' }) === '');
    // 누가 부르는가 — anon 키만으로는 401 (Auth 서버를 부르지도 않는다)
    const A = await import(pathToFileURL(path.join(ROOT, 'supabase', 'functions', 'ext-sync', 'auth.js')).href);
    const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    const jwt = p => 'h.' + b64(p) + '.s';
    const ANON = jwt({ role: 'anon', iss: 'supabase' });
    let calls = 0;
    const fakeFetch = role => async () => { calls++; return { ok: true, json: async () => ({ app_metadata: { role } }) }; };
    const envA = { url: 'http://fake.local', anonKey: ANON };
    const r1 = await A.checkTeacher('Bearer ' + ANON, envA, fakeFetch('teacher'));
    const r2 = await A.checkTeacher('Bearer ' + jwt({ role: 'anon' }), envA, fakeFetch('teacher'));
    const r3 = await A.checkTeacher('', envA, fakeFetch('teacher'));
    ok('anon 키만으로 부르면 401 · 토큰 없음도 401 · Auth 서버를 부르지 않는다', r1.status === 401 && r2.status === 401 && r3.status === 401 && calls === 0, JSON.stringify([r1, r2, r3]) + ' calls ' + calls);
    const r4 = await A.checkTeacher('Bearer ' + jwt({ role: 'authenticated', exp: Date.now() / 1000 + 600 }), envA, fakeFetch('student'));
    const r5 = await A.checkTeacher('Bearer ' + jwt({ role: 'authenticated', exp: Date.now() / 1000 + 600 }), envA, fakeFetch('teacher'));
    ok('학생 토큰은 403 · 선생님 토큰만 통과', r4.status === 403 && r5.ok === true, JSON.stringify([r4, r5]));
    // 저장소 전체에 비밀값이 글자로 들어 있지 않다 (시크릿 이름만)
    const { execSync } = require('child_process');
    const files = execSync('git ls-files', { cwd: ROOT }).toString().split('\n').concat(['supabase/functions/ext-sync/index.ts', 'supabase/functions/ext-sync/parse.js', 'supabase/functions/ext-sync/auth.js'])
      .filter((f, i, a) => f && a.indexOf(f) === i && /\.(js|ts|html|md|json|sql|css|txt)$/i.test(f) && f !== 'tests/verify_ext_sync.js');
    const BAD = [/\b(C5_PW|RN_PW|C5_ID|RN_ID)\b\s*[:=]\s*["'`][^"'`\s]{3,}/, /accessKey\s*[:=]\s*["'`][A-Za-z0-9._-]{12,}["'`]/, /\b(PHPSESSID|ci_session|JSESSIONID)=[A-Za-z0-9]{8,}/, /Cookie\s*:\s*["'`][A-Za-z_]+=[A-Za-z0-9%]{8,}/];
    const hits = [];
    files.forEach(f => { let t = ''; try { t = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { return; } BAD.forEach(re => { if (re.test(t)) hits.push(f + ' ' + re.source.slice(0, 20)); }); });
    const names = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'ext-sync', 'index.ts'), 'utf8');
    ok('저장소에 C5_PW·RN_PW 값·accessKey 값·쿠키 값이 글자로 없다 (시크릿 이름만 env 로 읽는다)', !hits.length && /env\("C5_PW"\)/.test(names) && /env\("RN_PW"\)/.test(names), hits.slice(0, 3).join(', ') + ' · 파일 ' + files.length);
    ok('함수 응답에 쿠키·accessKey 를 넣지 않는다 (응답을 만드는 곳에 jar·key 없음)', !/json\(\{[^}]*\b(jar|key|cookie)\b/i.test(names));
  }

  console.log('\n[② 합치는 규칙 — ppExtMergeClass5 · ppExtMergeReadingn]');
  {
    const { ctx, page } = await mk({ role: 'teacher' });
    const r = await page.evaluate(() => {
      const T = '2026-11-20';
      const base = { id: 'c5a', sid: 's', type: 'class5', category: 'class5', schedule: [
        { date: '2026-11-18', book: '보기 북', unit: 'L1' },                                   // 옛 줄 (hwIdx 없음) → 끝남
        { date: '2026-11-19', book: '보기 북', unit: 'L2', hwIdx: '2', done: true, doneBy: 'teacher' },   // 손으로 체크 · 클래스5 미완료
        { date: '2026-11-21', book: '보기 북', unit: 'L3', hwIdx: '3' },                     // 날짜가 옮겨진다
        { date: '2026-11-25', book: '보기 북', unit: 'L4', hwIdx: '4' },                     // 사라진 과제 (오늘 뒤)
        { date: '2026-11-17', book: '보기 북', unit: 'L0', hwIdx: '9' },                     // 사라진 과제 (지난 날) → 남긴다
      ] };
      const rows = [
        { date: '2026-11-18', hwIdx: '1', book: '보기 북', unit: 'L1', progress: 100, clear: true, lastAt: '2026-11-18 20:01:00', ecnt: 4 },
        { date: '2026-11-19', hwIdx: '2', book: '보기 북', unit: 'L2', progress: 30, clear: false, lastAt: '', ecnt: 1 },
        { date: '2026-11-23', hwIdx: '3', book: '보기 북', unit: 'L3', progress: 0, clear: false, lastAt: '', ecnt: 0 },
        { date: '2026-11-23', hwIdx: '5', book: '보기 북', unit: 'L5', progress: 0, clear: false, lastAt: '', ecnt: 0 },   // 하루 두 과제
      ];
      const m1 = ppExtMergeClass5(base, rows, ['4', '9'], T);
      const s1 = m1.assign.schedule;
      const m2 = ppExtMergeClass5(m1.assign, rows, ['4', '9'], T);
      const fresh = ppExtMergeClass5({ sid: 's' }, rows.slice(0, 1), [], T);
      // 리딩앤
      const st = { sid: 's', readings: [{ sid: 's', date: '2026-11-15', title: '보기 여우', via: 'readingn' }],
        textbooks: [{ sid: 's', title: '보기 곰', type: '원서' }], library: [{ id: 'lb9', title: '보기 여우' }],
        assigns: [{ id: 'rw', sid: 's', category: 'recur', schedule: [{ date: '2026-11-15', book: '리딩앤' }, { date: '2026-11-16', book: '리딩앤' }, { date: '2026-11-14', book: '리딩앤', done: true, doneBy: 'teacher' }] }],
        cards: [{ sid: 's', word: 'fox' }] };
      const days = [{ date: '2026-11-15', books: [{ title: '보기 여우', completed: true }, { title: '보기 곰', completed: true }] }, { date: '2026-11-15', books: [{ title: '보기 여우', completed: true }] }];
      const words = [{ word: 'Fox', registeredAt: Date.parse('2026-11-15T03:00:00Z') }, { word: 'den', registeredAt: Date.parse('2026-11-15T03:00:00Z') }];
      const n1 = ppExtMergeReadingn(st, days, words, T);
      const n2 = ppExtMergeReadingn({ ...st, readings: st.readings.concat(n1.readings) }, days, [], T);
      return {
        l1: s1.find(x => x.unit === 'L1'), l2: s1.find(x => x.unit === 'L2'), l3: s1.filter(x => x.unit === 'L3'), l4: s1.find(x => x.unit === 'L4'), l0: s1.find(x => x.unit === 'L0'),
        l5: s1.find(x => x.unit === 'L5'), d23: s1.filter(x => x.date === '2026-11-23').length,
        stats: m1.stats, other: m1.other, due: m1.assign.due, same: JSON.stringify(m2.assign) === JSON.stringify(m1.assign) && !m2.changed && m2.newlyDone.length === 0,
        fresh: { created: fresh.created, type: fresh.assign.type, syncedFrom: fresh.assign.syncedFrom, n: fresh.assign.schedule.length, done: fresh.assign.schedule[0].done },
        n1: { readings: n1.readings.map(x => x.title + '|' + x.date), tb: n1.textbooks.map(x => x.title + '|' + x.bookId), sch: (n1.assigns[0] || {}).schedule, expose: n1.expose, add: n1.add },
        n2: { readings: n2.readings.length },
      };
    });
    ok('① 새로 끝난 줄이 done · doneBy class5 · doneAt = lastAt(한국 시각 → ISO) (옛 줄은 hwIdx 를 채운다)', r.l1 && r.l1.done === true && r.l1.doneBy === 'class5' && r.l1.doneAt === '2026-11-18T11:01:00.000Z' && r.l1.hwIdx === '1', JSON.stringify(r.l1));
    ok('② 날짜가 옮겨진 과제는 줄이 옮겨지고 둘이 되지 않는다', r.l3.length === 1 && r.l3[0].date === '2026-11-23' && r.stats.moved === 1, JSON.stringify(r.l3));
    ok('③ 사라진 과제는 끝내지 않은 줄이면 날짜와 상관없이 지운다 (앞날·지난 날 모두)', !r.l4 && !r.l0 && r.stats.removed === 2, JSON.stringify({ l4: r.l4, l0: r.l0, removed: r.stats.removed }));
    ok("④ 손으로 체크한 줄은 그대로이고 '다른 곳' 1건", r.l2 && r.l2.done === true && r.l2.doneBy === 'teacher' && r.other.length === 1 && r.other[0].unit === 'L2', JSON.stringify(r.other));
    ok('⑤ 같은 응답을 두 번 합쳐도 결과가 같다', r.same);
    ok('⑥ 하루 두 과제가 두 줄로 남는다 · due 는 마지막 줄 날짜', r.d23 === 2 && !!r.l5 && r.due === '2026-11-23', r.d23 + ' · ' + r.due);
    ok('클래스5 숙제가 없으면 한 줄을 새로 만든다 (type class5 · syncedFrom class5)', r.fresh.created && r.fresh.type === 'class5' && r.fresh.syncedFrom === 'class5' && r.fresh.n === 1 && r.fresh.done === true, JSON.stringify(r.fresh));
    ok('리딩앤 — 같은 책·같은 날을 두 번 받아도 readings 한 줄 (이미 있던 것은 건너뜀)', JSON.stringify(r.n1.readings) === '["보기 곰|2026-11-15"]' && r.n2.readings === 0, JSON.stringify(r.n1.readings));
    ok('리딩앤 — 책 목록에 있던 책은 완료 원서를 새로 만들지 않는다 · 원서 DB 의 같은 제목은 bookId 를 잇는다', JSON.stringify(r.n1.tb) === '["보기 여우|lb9"]', JSON.stringify(r.n1.tb));
    const sch = r.n1.sch || [];
    ok("리딩앤 — '리딩앤' 주말 숙제 줄이 읽은 날만 done · 손으로 체크한 줄은 그대로", sch.length === 3 && sch[0].done === true && sch[0].doneBy === 'readingn' && !sch[1].done && sch[2].doneBy === 'teacher', JSON.stringify(sch));
    ok('리딩앤 단어 — 카드가 있으면 본 횟수만, 없으면 새 카드 (단원 자리에 그날 읽은 책)', JSON.stringify(r.n1.expose) === '["Fox"]' && r.n1.add.length === 1 && r.n1.add[0].word === 'den' && r.n1.add[0].srcUnit === '보기 여우 / 보기 곰', JSON.stringify(r.n1.add));
    await ctx.close();
  }

  console.log('\n[② 화면 — 가짜 함수 응답]');
  {
    const today_ = today;
    D.students[0].ext = { class5Idx: '101', readingn: true };
    D.global_textbooks.push({ id: 'xs-tb5', type: 'textbook', title: '보기 클래스5 북', category: '파닉스', unitOrder: ['Lesson 1', 'Lesson 2', 'Lesson 3'],
      units: { 'Lesson 1': [{ word: 'cobblestone', ko: '자갈' }, { word: 'acorn', ko: '도토리' }], 'Lesson 2': [{ word: 'thicket', ko: '덤불' }], 'Lesson 3': [{ word: 'hollow', ko: '구멍' }] } });
    D.assignments.push({ id: 'xs-a5', sid: 'xs-s1', type: 'class5', category: 'class5', bookTitle: '클래스5', date: shift(today_, -2), due: shift(today_, 1), schedule: [
      { date: shift(today_, -2), book: '보기 클래스5 북', unit: 'Lesson 1' },
      { date: shift(today_, -1), book: '보기 클래스5 북', unit: 'Lesson 2', done: true, doneBy: 'teacher' },
      { date: shift(today_, 1), book: '보기 클래스5 북', unit: 'Lesson 3' }] });
    // needToken — 선생님 토큰이 없으면 401 · c5Empty/rnWords/rnDays — 응답 바꿔 끼우기 · bodies — 보낸 요청
    const FN = { probe: 0, class5: 0, readingn: 0, status: 200, needToken: false, bodies: [], c5Empty: false, rnWords: null, rnDays: null };
    const RN_WORDS = [{ word: 'acorn', registeredAt: Date.now() - 86400000 }, { word: 'cliff', registeredAt: Date.now() - 86400000 }, { word: 'zephyrine', registeredAt: Date.now() - 86400000 }];
    const fnRoute = r => {
      const u = r.request().url();
      if (!/\/functions\/v1\/ext-sync/.test(u)) return r.fulfill({ status: 400, contentType: 'application/json', body: '{}' });
      if (FN.status !== 200) return r.fulfill({ status: FN.status, contentType: 'application/json', body: '{}' });
      let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) { }
      FN.bodies.push(b);
      if (FN.needToken && !/fake-teacher/.test(r.request().headers()['authorization'] || '')) { if (b.probe) FN.probe++; return r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"auth"}' }); }
      if (b.probe) { FN.probe++; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, class5: true, readingn: true }) }); }
      if (b.run || b.cron) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"error":"bad","source":""}' });   // 2026-12-06 feat/ext-auto — 옛 함수(run 모름) → 앱이 지금의 길로 한 번
      if (b.source === 'class5') {
        FN.class5++;
        if (FN.c5Empty) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"more":false,"gone":[],"rows":[]}' });
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ more: false, gone: [], rows: [
          { date: shift(today_, -2), hwIdx: '501', book: '보기 클래스5 북', unit: 'Lesson 1', progress: 100, clear: true, lastAt: shift(today_, -2) + ' 19:00:00', acnt: 3, ecnt: 3 },
          { date: shift(today_, -1), hwIdx: '502', book: '보기 클래스5 북', unit: 'Lesson 2', progress: 40, clear: false, lastAt: '', acnt: 3, ecnt: 1 },
          { date: shift(today_, 1), hwIdx: '503', book: '보기 클래스5 북', unit: 'Lesson 3', progress: 0, clear: false, lastAt: '', acnt: 3, ecnt: 0 }] }) });
      }
      FN.readingn++;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        days: FN.rnDays || [{ date: shift(today_, -1), books: [{ title: '보기 리딩앤 여우', category: '보기 분류', series: '보기 시리즈', level: 'L2', stages: 3, completed: true }] }],
        words: (FN.rnWords || RN_WORDS).filter(w => w.registeredAt > (+b.wordsSince || 0)) }) });
    };
    // 6시간 안 — 저절로 돌지 않는다
    {
      const { ctx } = await mk({ role: 'teacher' }, null, { fnRoute, token: true, settings: { extSyncAt: { at: new Date(Date.now() - 3600e3).toISOString() } } });
      await wait(5000);
      ok('6시간 안에 다시 열면 저절로 돌지 않는다 (probe 만)', FN.class5 === 0 && FN.readingn === 0 && FN.probe >= 1, JSON.stringify({ c5: FN.class5, rn: FN.readingn, probe: FN.probe }));
      await ctx.close();
    }
    // 단추 → 결과 한 줄
    const ext = [];
    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
      FN.class5 = 0; FN.readingn = 0;
      const { ctx, page } = await mk({ role: 'teacher' }, vp, { fnRoute, settings: { extSyncAt: { at: new Date(Date.now() - 600e3).toISOString() } } });
      ctx.on('request', q => { const u = q.url(); if (/class5\.co\.kr|readingn\.com|mymemory|anthropic|claude-proxy|dictionaryapi/i.test(u)) ext.push(u); });
      await wait(3500);
      writes.n = 0; writes.by = {}; writes.bodies = [];
      await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 800)); });
      const before = await page.evaluate(() => ({ txt: (document.getElementById('ext-btn') || {}).textContent || '', dis: !!(document.getElementById('ext-btn') || {}).disabled, small: (document.getElementById('ext-small') || {}).textContent || '' }));
      const tag = vp.width + 'px';
      if (vp.width === 1440) {
        ok("숙제 머리 오른쪽 [클래스5·리딩앤 맞추기] · '마지막 맞춤 …'", before.txt === '클래스5·리딩앤 맞추기' && !before.dis && /^마지막 맞춤 \d+\/\d+ \d\d:\d\d$/.test(before.small), JSON.stringify(before));
        await page.evaluate(() => document.getElementById('ext-btn').click());
        await page.waitForFunction(() => !_ext.running && _ext.res, null, { timeout: 20000 }).catch(() => { });
        await wait(800);
        const r = await page.evaluate(() => {
          const line = (document.querySelector('#ext-res .ext-res-line') || {}).textContent || '';
          const a = _cache.assignments.find(x => x.id === 'xs-a5');
          const cards = _cache.vocab_cards.filter(c => c.sid === 'xs-s1');
          const z = cards.find(c => c.word === 'zephyrine'), cl = cards.find(c => c.word === 'cliff'), cb = cards.find(c => c.word === 'cobblestone');
          const tb = (_cache.textbooks || []).find(t => t.sid === 'xs-s1' && t.title === '보기 클래스5 북');
          return { line, sch: a.schedule, z, cl, cb, tb, rd: (_cache.readings || []).filter(x => x.via === 'readingn').length, rdRow: (_cache.readings || []).find(x => x.via === 'readingn') };
        });
        ok("결과 한 줄 — '클래스5 완료 1건 · 새 과제 0건 · 리딩앤 1권 · 새 단어 2개 · 다른 곳 1건'", r.line === '클래스5 완료 1건 · 새 과제 0건 · 리딩앤 1권 · 새 단어 2개 · 다른 곳 1건', r.line);
        ok('assignments 쓰기 1건 (클래스5 숙제 한 줄) · 줄에 hwIdx', writes.by.assignments === 1 && r.sch.every(x => x.hwIdx) && r.sch[0].done === true && r.sch[0].doneBy === 'class5', JSON.stringify(writes.by));
        ok('클래스5 로 끝난 단원의 단어가 단어장에 (via class5 · 본 횟수 1) · 줄에 vocabAt', r.cb && r.cb.via === 'class5' && r.cb.seen === 1 && r.sch[0].vocabAt === today, JSON.stringify(r.cb));
        ok('클래스5 단어 카드 — source=교재 이름 · srcUnit=단원 · addedDate=끝낸 날(오늘 아님) · doneAt 은 ISO', r.cb && r.cb.source === '보기 클래스5 북' && r.cb.srcUnit === 'Lesson 1' && r.cb.addedDate === shift(today, -2) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.000Z$/.test(r.sch[0].doneAt), JSON.stringify({ s: r.cb && r.cb.source, u: r.cb && r.cb.srcUnit, d: r.cb && r.cb.addedDate, at: r.sch[0].doneAt }));
        ok("리딩앤 읽기 기록 — series=분류 · rnLevel='시리즈 레벨'", r.rdRow && r.rdRow.series === '보기 분류' && r.rdRow.rnLevel === '보기 시리즈 L2', JSON.stringify(r.rdRow));
        ok('교재 목록(via class5) — 시작·현재 단원 (손으로 체크한 Lesson 2 까지)', r.tb && r.tb.via === 'class5' && r.tb.startUnit === 'Lesson 1' && r.tb.currentUnit === 'Lesson 2' && r.tb.completed === false, JSON.stringify(r.tb));
        ok('리딩앤 새 단어 — 앱 안 교재에 있으면 뜻을 잇고(cliff=절벽), 없으면 뜻이 빈 채 생긴다', r.cl && r.cl.meaning === '절벽' && r.cl.srcType === 'readingn' && r.z && r.z.meaning === '' && r.z.srcUnit === '보기 리딩앤 여우', JSON.stringify([r.cl, r.z]));
        // 다른 곳 목록
        const other = await page.evaluate(async () => { document.querySelector('#ext-res .ext-other-btn').click(); await new Promise(r => setTimeout(r, 200)); return (document.querySelector('#ext-res .ext-other') || {}).innerText || ''; });
        ok("'다른 곳' 을 누르면 어느 날 무엇이 다른지", /나래/.test(other) && /Lesson 2/.test(other) && /클래스5 는 40%/.test(other), other.replace(/\s+/g, ' '));
        await page.screenshot({ path: path.join(OUT, 'assign_' + tag + '.png') });
        judge('숙제 머리 맞추기 단추 (' + tag + ')', await page.evaluate(MEASURE, { sel: '#ext-head' }));
        judge('맞춘 결과 줄 (' + tag + ')', await page.evaluate(MEASURE, { sel: '#ext-res' }));
        // '뜻 없음' 으로 걸러진다
        const nm = await page.evaluate(async () => {
          swTab('t-stu'); selStu('xs-s1', document.querySelector('#stu-grid tr.sc')); await new Promise(r => setTimeout(r, 700));
          swSpTab('sp-vocab'); await new Promise(r => setTimeout(r, 400));
          const sel = [...document.querySelectorAll('#sp-vocab select')].find(s => [...s.options].some(o => o.value === 'nomean'));
          if (!sel) return null;
          sel.value = 'nomean'; sel.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 200));
          return [...document.querySelectorAll('#vocab-list tbody tr[id^="vrow-"] .sp-vw')].map(t => t.textContent);
        });
        ok("뜻을 못 찾은 카드는 단어장 '뜻 없음' 으로 걸러진다", nm && nm.includes('zephyrine') && !nm.includes('cliff'), JSON.stringify(nm));
        // 두 번째 맞춤 — 끝난 단원의 본 횟수가 다시 늘지 않는다
        writes.n = 0; writes.by = {};
        await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 300)); await extSyncRun({}); });
        const r2 = await page.evaluate(() => ({ line: (document.querySelector('#ext-res .ext-res-line') || {}).textContent || '', cb: _cache.vocab_cards.find(c => c.sid === 'xs-s1' && c.word === 'cobblestone') }));
        ok('같은 것을 두 번 맞춰도 — 완료 0건 · assignments 쓰기 0 · 끝난 단원 본 횟수 한 번만', /^클래스5 완료 0건 · 새 과제 0건 · 리딩앤 0권 · 새 단어 0개/.test(r2.line) && !writes.by.assignments && r2.cb && r2.cb.seen === 1, r2.line + ' · ' + JSON.stringify(writes.by) + ' · seen ' + (r2.cb && r2.cb.seen));
        // 학생 수정 창의 '연동' 묶음
        const es = await page.evaluate(async () => {
          openEditStu('xs-s1'); await new Promise(r => setTimeout(r, 300));
          return { idx: document.getElementById('es-c5idx').value, rn: document.getElementById('es-rn').textContent };
        });
        ok("학생 수정 창 '연동' — 클래스5 학생 번호 · 리딩앤 켜기/끄기", es.idx === '101' && es.rn === '켜짐', JSON.stringify(es));
        await page.evaluate(() => { document.getElementById('es-c5idx').scrollIntoView({ block: 'center' }); });
        await page.screenshot({ path: path.join(OUT, 'edit_stu_ext.png') });
        judge("학생 수정 창 '연동' 묶음", await page.evaluate(MEASURE, { sel: '#m-edit-stu .es-ext' }));
        const es2 = await page.evaluate(async () => {
          closeM('m-edit-stu'); openEditStu('xs-s2'); await new Promise(r => setTimeout(r, 300));
          esRnToggle(); const t = document.getElementById('es-rn').textContent;
          const toastTxt = (document.getElementById('toast') || document.querySelector('.toast') || {}).textContent || '';
          closeM('m-edit-stu');
          return { t, toastTxt };
        });
        ok('리딩앤은 한 명만 — 둘째를 켜면 안내하고 켜지지 않는다', es2.t === '꺼짐' && /한 명/.test(es2.toastTxt), JSON.stringify(es2));
        // ppLimited 면 단추가 꺼진다
        await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 300)); });
        const lim = await page.evaluate(() => { _ppLim = { at: Date.now() }; extPaint(); const b = document.getElementById('ext-btn'); const o = { dis: b.disabled }; _ppLim = null; extPaint(); return o; });
        ok('ppLimited 면 단추가 꺼진다', lim.dis === true);
      } else {
        await page.evaluate(async () => { await extSyncRun({}); _ext.otherOpen = true; extPaint(); });
        await wait(300);
        await page.screenshot({ path: path.join(OUT, 'assign_' + tag + '.png') });
        judge('숙제 머리 맞추기 단추 (' + tag + ')', await page.evaluate(MEASURE, { sel: '#ext-head' }));
        judge('맞춘 결과 줄 (' + tag + ')', await page.evaluate(MEASURE, { sel: '#ext-res' }));
      }
      ok('가로 넘침 없음 (' + tag + ')', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
      await ctx.close();
    }
    ok('클래스5·리딩앤·외부 사전·AI 로 나간 요청 0건 (가짜 함수 응답만)', ext.length === 0, ext.slice(0, 3).join(', '));
    // 6시간이 지났으면 뒤에서 한 번
    {
      FN.class5 = 0; FN.readingn = 0;
      const { ctx, page } = await mk({ role: 'teacher' }, null, { fnRoute, token: true, settings: { extSyncAt: { at: new Date(Date.now() - 7 * 3600e3).toISOString() } } });
      await page.waitForFunction(() => _ext && _ext.res, null, { timeout: 15000 }).catch(() => { });
      ok('6시간이 지났으면 앱을 열 때 뒤에서 한 번 돈다', FN.class5 === 1 && FN.readingn === 1, JSON.stringify({ c5: FN.class5, rn: FN.readingn }));
      await ctx.close();
    }
    // 실패는 조용히 — 머리의 작은 글만 '맞추지 못함 · 다시'
    {
      const failRoute = r => { let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) { }
        if (b.probe) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"class5":true,"readingn":true}' });
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ error: 'changed', source: b.source }) }); };
      const { ctx, page } = await mk({ role: 'teacher' }, null, { fnRoute: failRoute, token: true, settings: { extSyncAt: { at: new Date(Date.now() - 7 * 3600e3).toISOString() } } });
      await page.waitForFunction(() => _ext && _ext.res, null, { timeout: 15000 }).catch(() => { });
      const r = await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 400)); return { small: (document.getElementById('ext-head') || {}).textContent || '', confirm: (document.getElementById('m-confirm') || {}).className || '' }; });
      ok("실패는 조용히 — '맞추지 못함 · 다시' (확인 창 없음)", /맞추지 못함 · 다시/.test(r.small) && !/open|show|on\b/.test(r.confirm), JSON.stringify(r));
      await ctx.close();
    }
  // ═══ ③ 실제 자료와 견준 뒤 고친 것 (Aside 확인 2026-11-28) ═══
  console.log('\n[③ 교재 목록·범위·옛 줄·시각·꼴]');
  {
    const { ctx, page } = await mk({ role: 'teacher' });
    const r = await page.evaluate(() => {
      const T = '2026-11-20';
      const U = n => 'Unit ' + String(n).padStart(2, '0');
      // 12단원 교재에서 숙제 줄에 있는 10단원(03~07·10~14 처럼 건너뛰며)만 모두 끝냄
      const skip = [1, 2, 3, 4, 5, 8, 9, 10, 11, 12];
      const a = { schedule: [
        ...skip.map((u, i) => ({ date: '2026-10-' + String(i + 1).padStart(2, '0'), book: '지어낸 교재 가', unit: U(u), done: true, doneBy: 'class5', doneAt: '2026-10-' + String(i + 1).padStart(2, '0') + 'T11:00:00.000Z' })),
        { date: '2026-11-01', book: '지어낸 교재 나', unit: U(1), done: true, doneBy: 'class5', doneAt: '2026-11-01T11:00:00.000Z' },
        { date: '2026-11-02', book: '지어낸 교재 나', unit: U(2), done: true, doneBy: 'class5', doneAt: '2026-11-02T11:00:00.000Z' },
        { date: '2026-12-05', book: '지어낸 교재 다', unit: U(1) }, { date: '2026-12-06', book: '지어낸 교재 다', unit: U(2) },   // 앞으로만
        { date: T, book: '지어낸 교재 라', unit: U(1) }, { date: '2026-11-21', book: '지어낸 교재 라', unit: U(2) },             // 오늘 시작
      ] };
      const units = t => Array.from({ length: 12 }, (_, i) => U(i + 1));
      const out1 = ppExtC5Books([], a, 's', units, T);
      const ga = out1.find(t => t.title === '지어낸 교재 가');
      // 이미 완료로 적혀 있던 교재 (완료일 2026-10-20) — 다시 합쳐도 그대로
      const saved = [{ sid: 's', id: 'tb-n', title: '지어낸 교재 나', via: 'class5', type: '교재', completed: true, completedDate: '2026-10-20', active: false, startUnit: U(1), currentUnit: U(2) }];
      const out2 = ppExtC5Books(saved, a, 's', units, T);
      // 완료로 적힌 교재에 앞날 줄이 다시 잡혀도(복습) 되돌리지 않는다
      const a2 = JSON.parse(JSON.stringify(a)); a2.schedule.push({ date: '2026-11-25', book: '지어낸 교재 나', unit: U(3) });
      const out3 = ppExtC5Books(saved, a2, 's', units, T);
      // 옛 줄 지우기 — 읽은 범위 안·오늘 뒤·hwIdx 없음·응답에 없음 (다 읽었을 때만)
      const base = { id: 'x', sid: 's', schedule: [
        { date: '2026-11-10', book: '지어낸 교재 마', unit: 'L1' },                                  // 지난 줄
        { date: '2026-11-25', book: '지어낸 교재 마', unit: 'L5' },                                  // 앞날 · 응답에 없음 → 지움
        { date: '2026-11-26', book: '지어낸 교재 마', unit: 'L6', done: true, doneBy: 'teacher' },   // 손으로 체크
        { date: '2026-11-27', book: '지어낸 교재 마', unit: 'Lesson 07' },                           // 응답의 'lesson 7' 과 느슨하게 맞음
        { date: '2027-12-01', book: '지어낸 교재 마', unit: 'L9' },                                  // 읽은 범위 밖
      ] };
      const rows = [{ date: '2026-11-27', hwIdx: '77', book: '지어낸 교재 마', unit: 'lesson 7', clear: false, progress: 0, lastAt: '' }];
      const rng = { from: '2026-11-06', to: '2027-10-16' };
      const cDone = ppExtMergeClass5(base, rows, [], T, { ...rng, complete: true });
      const cMore = ppExtMergeClass5(base, rows, [], T, { ...rng, complete: false });
      const iso = ppKstToIso('2026-11-27 20:31:54');
      const dz = ppExtMergeClass5({ sid: 's' }, [{ date: '2026-11-27', hwIdx: '1', book: 'b', unit: 'u', clear: true, progress: 100, lastAt: '2026-11-27 20:31:54' }], [], T).assign.schedule[0].doneAt;
      // 리딩앤 꼴
      const n = ppExtMergeReadingn({ sid: 's', readings: [], textbooks: [], library: [], assigns: [{ id: 'w', sid: 's', schedule: [{ date: '2026-11-15', book: '리딩앤' }] }], cards: [] },
        [{ date: '2026-11-15', books: [{ title: ' 지어낸 여우책 ', category: '지어낸 분류', series: '지어낸 시리즈', level: 'Level 2', completed: true }] },
         { date: '2026-11-15', books: [{ title: '지어낸 여우책', category: '지어낸 분류', series: '지어낸 시리즈', level: 'Level 2', completed: true }, { title: '지어낸 곰책', series: '지어낸 시리즈', level: 'Level 1' }] }],
        [{ word: 'den', registeredAt: Date.parse('2026-11-15T03:00:00Z') }], T);
      return { out1: out1.map(t => t.title + '|' + t.completed + '|' + (t.completedDate || '')), ga, out2, out3: out3.map(t => t.title + '|' + t.completed + '|' + (t.completedDate || '')),
        cDone: cDone.assign.schedule.map(x => x.unit), cMore: cMore.assign.schedule.map(x => x.unit), l7: cDone.assign.schedule.find(x => x.hwIdx === '77'), newHw: cDone.stats.newHw,
        iso, dz, rd: n.readings, tb: n.textbooks, sch: n.assigns[0].schedule[0], add: n.add };
    });
    ok("교재 12단원 중 숙제 줄의 10단원을 모두 끝냄 → 완료 · 완료일 = 마지막으로 끝낸 날", r.ga && r.ga.completed === true && r.ga.completedDate === '2026-10-10', JSON.stringify(r.ga));
    ok('이미 완료로 적힌 교재 — 다시 합쳐도 완료 그대로 · completedDate 안 바뀜 (쓰기 없음)', r.out2.every(t => t.title !== '지어낸 교재 나'), JSON.stringify(r.out2));
    ok('완료로 적힌 교재에 앞날 미완료 줄이 다시 잡혀도 되돌리지 않는다 (저장할 줄 0)', !r.out3.some(x => x.startsWith('지어낸 교재 나')), JSON.stringify(r.out3));
    ok("앞으로만 잡힌 교재는 목록에 생기지 않는다 · 오늘 시작한 교재는 '진행' 으로 생긴다", !r.out1.some(x => x.startsWith('지어낸 교재 다')) && r.out1.includes('지어낸 교재 라|false|'), JSON.stringify(r.out1));
    ok('hwIdx 없는 앞날 줄이 응답에 없으면 지워진다 · 지난 줄·손으로 체크한 줄·범위 밖 줄은 남는다', JSON.stringify(r.cDone) === JSON.stringify(['L1', 'L6', 'lesson 7', 'L9']), JSON.stringify(r.cDone));
    ok('more:true 인 동안(다 읽지 못함)에는 지우지 않는다', r.cMore.includes('L5'), JSON.stringify(r.cMore));
    ok("옛 줄 'Lesson 07' 이 응답의 'lesson 7' 과 맞아 hwIdx 를 받는다 (새 줄 0)", r.l7 && r.l7.date === '2026-11-27' && r.newHw === 0, JSON.stringify(r.l7) + ' newHw ' + r.newHw);
    ok("lastAt '2026-11-27 20:31:54'(한국 시각) → doneAt '2026-11-27T11:31:54.000Z'", r.iso === '2026-11-27T11:31:54.000Z' && r.dz === '2026-11-27T11:31:54.000Z', r.iso + ' · ' + r.dz);
    ok("리딩앤 읽기 기록 꼴 — series='지어낸 분류' · rnLevel='지어낸 시리즈 Level 2' · 같은 책·같은 날은 한 줄(앞뒤 공백 무시)",
      r.rd.filter(x => x.title === '지어낸 여우책').length === 1 && r.rd[0].series === '지어낸 분류' && r.rd[0].rnLevel === '지어낸 시리즈 Level 2' && r.rd.length === 2 && r.rd[1].series === '지어낸 시리즈', JSON.stringify(r.rd));
    ok("완료 원서 줄에 currentUnit:'' · 리딩앤 숙제 줄 doneAt 은 그날 21:00 UTC", r.tb.length === 1 && r.tb[0].currentUnit === '' && r.sch.doneAt === '2026-11-15T21:00:00.000Z', JSON.stringify([r.tb, r.sch]));
    ok("리딩앤 새 단어의 srcUnit 은 ' / ' 로 잇는다", r.add[0] && r.add[0].srcUnit === '지어낸 여우책 / 지어낸 곰책', JSON.stringify(r.add));
    await ctx.close();
  }
  {
    // 읽는 범위 — 평소 오늘-14 ~ 오늘+330 · 전체는 13달 이하 두 번
    const { pathToFileURL } = require('url');
    const P = await import(pathToFileURL(path.join(ROOT, 'supabase', 'functions', 'ext-sync', 'parse.js')).href);
    FN.bodies = []; FN.c5Empty = true; FN.rnWords = []; FN.needToken = false;
    const { ctx, page } = await mk({ role: 'teacher' }, null, { fnRoute, settings: { extSyncAt: { at: new Date(Date.now() - 600e3).toISOString(), rnWordsSince: 1 } } });
    await wait(3500);
    await page.evaluate(async () => { await extSyncRun({}); });
    const n1 = FN.bodies.filter(b => b.source === 'class5');
    ok('평소 실행이 보내는 from·to = 오늘-14 · 오늘+330', n1.length === 1 && n1[0].from === shift(today, -14) && n1[0].to === shift(today, 330), JSON.stringify(n1.map(b => [b.from, b.to])));
    FN.bodies = [];
    await page.evaluate(async () => { await extSyncRun({ full: true }); });
    const n2 = FN.bodies.filter(b => b.source === 'class5');
    const mon = n2.map(b => P.monthsBetween(b.from, b.to).length);
    ok('전체 실행은 두 번으로 나뉘고 각각 13달 이하 · 오늘-180 ~ 오늘+330 을 빈틈없이', n2.length === 2 && mon.every(m => m <= 13) && n2[0].from === shift(today, -180) && n2[1].to === shift(today, 330) && shift(n2[0].to, 1) === n2[1].from, JSON.stringify(n2.map(b => [b.from, b.to])) + ' 달 ' + mon.join(','));
    await ctx.close();
    FN.c5Empty = false; FN.rnWords = null;
  }
  {
    // 리딩앤 단어 첫 실행 — rnWordsSince 없음 + 이미 카드가 있는 단어 3개 → vocab_cards 쓰기 0
    FN.c5Empty = true; FN.rnDays = []; const t0 = Date.now() - 86400000;
    FN.rnWords = [{ word: 'acorn', registeredAt: t0 }, { word: 'brook', registeredAt: t0 }, { word: 'fern', registeredAt: t0 }];
    const { ctx, page } = await mk({ role: 'teacher' }, null, { fnRoute, settings: { extSyncAt: { at: new Date(Date.now() - 600e3).toISOString() } } });
    await wait(3500);
    writes.n = 0; writes.by = {}; writes.bodies = [];
    await page.evaluate(async () => { await extSyncRun({}); });
    ok('rnWordsSince 가 비어 있는 첫 실행 — 카드가 있는 단어 3개는 본 횟수를 올리지 않는다 (vocab_cards 쓰기 0)', !writes.by.vocab_cards && SETTINGS.extSyncAt && +SETTINGS.extSyncAt.rnWordsSince === t0, JSON.stringify(writes.by) + ' since ' + (SETTINGS.extSyncAt && SETTINGS.extSyncAt.rnWordsSince));
    FN.rnWords = [{ word: 'acorn', registeredAt: Date.now() }];
    const seen0 = (D.vocab_cards.find(c => c.sid === 'xs-s1' && c.word === 'acorn') || {}).seen || 0;
    writes.n = 0; writes.by = {}; writes.bodies = [];
    await page.evaluate(async () => { await extSyncRun({}); });
    const up = writes.bodies.filter(w => w.t === 'vocab_cards').map(w => (Array.isArray(w.body) ? w.body[0] : w.body)).map(b => b && (b.data || b)).find(c => c && c.word === 'acorn');
    ok('그 다음 실행부터는 새로 등록된 단어(카드 있음)의 본 횟수가 오른다 (+1)', up && up.seen === seen0 + 1, JSON.stringify(up && { word: up.word, seen: up.seen, before: seen0 }));
    await ctx.close();
    FN.c5Empty = false; FN.rnWords = null; FN.rnDays = null;
  }
  {
    // 함수가 토큰을 받지 않을 때(만료 등) — [선생님 로그인 후 맞추기] → 비밀번호 창 → 가짜 로그인 → 한 번 돈다
    FN.needToken = true; FN.class5 = 0; FN.readingn = 0; FN.probe = 0;
    const { ctx, page } = await mk({ role: 'teacher' }, null, { fnRoute, settings: { extSyncAt: { at: new Date(Date.now() - 7 * 3600e3).toISOString() } } });
    await page.route('**/auth/v1/token**', r => { let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) { }
      if (b.password === 'pw-fake-ok') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'h.fake-teacher.s', refresh_token: 'r-fake', expires_in: 3600 }) });
      return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); });
    await wait(4500);
    const auto = { c5: FN.class5, rn: FN.readingn, probe: FN.probe };
    // 2026-12-03 서버 로그인만 — 토큰 없는 선생님 화면은 없다. 함수가 토큰을 받지 않는 경우(만료 등)로 본다
    ok('함수가 선생님 토큰을 받지 않으면 저절로 도는 쪽은 클래스5·리딩앤 요청 0건 (확인 한 번뿐)', auto.c5 === 0 && auto.rn === 0 && auto.probe <= 1, JSON.stringify(auto));
    const b1 = await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 1200)); const b = document.getElementById('ext-btn'); return { txt: b && b.textContent, dis: b && b.disabled }; });
    ok("probe 'auth' → 단추 글이 '선생님 로그인 후 맞추기' (눌림)", b1.txt === '선생님 로그인 후 맞추기' && !b1.dis, JSON.stringify(b1));
    const w = await page.evaluate(async () => {
      document.getElementById('ext-btn').click(); await new Promise(r => setTimeout(r, 200));
      document.getElementById('ext-login-pw').value = 'pw-fake-wrong'; await extLoginGo();
      return { err: document.getElementById('ext-login-err').textContent, open: document.getElementById('m-ext-login').style.display !== 'none', pw: document.getElementById('ext-login-pw').value };
    });
    ok("비밀번호가 틀리면 그 창에 '비밀번호가 맞지 않아요' · 입력 칸은 비운다", w.err === '비밀번호가 맞지 않아요' && w.open && w.pw === '', JSON.stringify(w));
    await page.screenshot({ path: path.join(OUT, 'ext_login.png') });
    judge('선생님 로그인 작은 창', await page.evaluate(MEASURE, { sel: '#m-ext-login .mdl' }));
    const g = await page.evaluate(async () => {
      document.getElementById('ext-login-pw').value = 'pw-fake-ok'; await extLoginGo();
      return { open: document.getElementById('m-ext-login').style.display !== 'none', line: (document.querySelector('#ext-res .ext-res-line') || {}).textContent || '', stored: JSON.stringify(Object.assign({}, localStorage)).includes('pw-fake-ok') || JSON.stringify(Object.assign({}, sessionStorage)).includes('pw-fake-ok') };
    });
    ok('가짜 로그인 뒤 맞추기가 한 번 돈다 · 비밀번호는 어디에도 남지 않는다', !g.open && FN.class5 === 1 && FN.readingn === 1 && /^클래스5 완료/.test(g.line) && !g.stored, JSON.stringify({ g, c5: FN.class5, rn: FN.readingn }));
    await ctx.close();
    FN.needToken = false;
  }
    // ═══ ④ 저장 없이 실제 자료에 돌려 본 뒤 고친 것 — active · 제목 견주기 · 휴지통 단어 ═══
    console.log('\n[④ active 그대로 · 제목 느슨하게 · 휴지통 단어]');
    {
      const { ctx, page } = await mk({ role: 'teacher' });
      const r = await page.evaluate(() => {
        const T = '2026-11-20';
        const a = { schedule: [
          { date: '2026-10-01', book: '지어낸 교재 바', unit: 'U1', done: true, doneBy: 'class5', doneAt: '2026-10-01T11:00:00.000Z' },
          { date: '2026-10-02', book: '지어낸 교재 바', unit: 'U2', done: true, doneBy: 'class5', doneAt: '2026-10-02T11:00:00.000Z' },
          { date: '2026-11-01', book: '지어낸 교재 사', unit: 'U1', done: true, doneBy: 'class5', doneAt: '2026-11-01T11:00:00.000Z' },
          { date: '2026-11-02', book: '지어낸 교재 사', unit: 'U2', done: true, doneBy: 'class5', doneAt: '2026-11-02T11:00:00.000Z' },
        ] };
        const tbs = [
          { sid: 's', id: 'tb-ba', title: '지어낸 교재 바', via: 'class5', type: '교재', active: true, completed: true, completedDate: '2026-10-02', currentUnit: '' },          // 완료·active:true
          { sid: 's', id: 'tb-sa', title: '지어낸 교재 사', via: 'class5', type: '교재', active: true, completed: false, startUnit: 'U1', currentUnit: 'U1' },             // 진행 중이던 교재
        ];
        const out = ppExtC5Books(tbs, a, 's', null, T);
        const fresh = ppExtC5Books([], a, 's', null, T);
        const n = ppExtMergeReadingn({ sid: 's', readings: [{ sid: 's', date: '2026-11-15', title: 'Abc Def' }], textbooks: [{ sid: 's', title: 'Abc Def', type: '원서', completed: true }],
          library: [{ id: 'lb-x', title: 'ghi JKL' }], assigns: [], cards: [] },
          [{ date: '2026-11-15', books: [{ title: 'Abc, Def!', completed: true }, { title: 'Ghi-jkl!', completed: true }] }], [], T);
        return { out, fresh, rd: n.readings.map(x => x.title), tb: n.textbooks.map(x => x.title + '|' + x.bookId) };
      });
      ok('완료·active:true 인 교재를 다시 합쳐도 저장할 줄 0개', !r.out.some(t => t.title === '지어낸 교재 바'), JSON.stringify(r.out.map(t => t.title)));
      const sa = r.out.find(t => t.title === '지어낸 교재 사');
      ok("진행 중이던 교재가 모두 끝나면 completed:true · active 는 true 그대로 · currentUnit '' · startUnit 그대로", sa && sa.completed === true && sa.active === true && sa.currentUnit === '' && sa.startUnit === 'U1' && sa.completedDate === '2026-11-02', JSON.stringify(sa));
      ok('새로 만드는 교재만 active:true (완료로 생기면 currentUnit \'\')', r.fresh.length === 2 && r.fresh.every(t => t.active === true && t.completed === true && t.currentUnit === ''), JSON.stringify(r.fresh));
      ok("앱에 'Abc Def' 로 있는 책을 리딩앤이 'Abc, Def!' 로 주면 읽기 기록·완료 원서가 새로 생기지 않는다", !r.rd.includes('Abc, Def!') && !r.tb.some(x => x.startsWith('Abc')), JSON.stringify(r));
      ok("원서 DB 도 느슨하게 — 'Ghi-jkl!' 는 'ghi JKL' 의 bookId 를 잇고, 저장하는 제목은 리딩앤 것 그대로", JSON.stringify(r.tb) === '["Ghi-jkl!|lb-x"]' && JSON.stringify(r.rd) === '["Ghi-jkl!"]', JSON.stringify(r));
      await ctx.close();
    }
    {
      // 휴지통 단어 — 맞추기는 되살리지 않고, 수업 기록 저장은 전처럼 되살린다
      D.vocab_cards.push({ id: 'xs-vt', sid: 'xs-s1', word: 'floppy', meaning: '(지어낸 이름)', source: '리딩앤', srcType: 'readingn', _deleted: true, _deletedAt: '2026-11-20T00:00:00Z' });
      FN.c5Empty = true; FN.rnDays = [];
      FN.rnWords = [{ word: 'Floppy', registeredAt: Date.now() + 5000 }];
      const { ctx, page } = await mk({ role: 'teacher' }, null, { fnRoute, settings: { extSyncAt: { at: new Date(Date.now() - 600e3).toISOString(), rnWordsSince: Date.now() - 60000 } } });
      await wait(3500);
      writes.n = 0; writes.by = {}; writes.bodies = [];
      await page.evaluate(async () => { await extSyncRun({}); });
      const card = D.vocab_cards.find(c => c.id === 'xs-vt');
      ok('휴지통에 있는 단어를 맞추기가 다시 받아도 vocab_cards 쓰기 0건 · 휴지통 표시 그대로', !writes.by.vocab_cards && card._deleted === true && !D.vocab_cards.some(c => c.id !== 'xs-vt' && c.sid === 'xs-s1' && String(c.word).toLowerCase() === 'floppy' && !c._deleted), JSON.stringify(writes.by));
      writes.n = 0; writes.by = {}; writes.bodies = [];
      await page.evaluate(async () => {
        const tb = _cache.globalTextbooks.find(b => b.id === 'xs-tb1'); tb.units['Unit 2'] = (tb.units['Unit 2'] || []).concat([{ word: 'floppy', ko: '(지어낸 이름)' }]);
        await addUnitWordsToVocab('xs-s1', { v: { book: '보기 어휘 2', unit: 'Unit 2' } }, ppToday());
      });
      const back = D.vocab_cards.find(c => c.id === 'xs-vt');
      ok('수업 기록 저장으로 같은 단어가 들어오면 전처럼 되살아난다', writes.by.vocab_cards >= 1 && back && !back._deleted, JSON.stringify({ w: writes.by, del: back && back._deleted }));
      await ctx.close();
      FN.c5Empty = false; FN.rnWords = null; FN.rnDays = null;
    }
    // ═══ ⑤ 2026-12-03 라이브 — 클래스5 가 앞 과제를 다시 짰을 때 ═══
    console.log('\n[⑤ 사라진 과제는 날짜와 상관없이 · 완료 교재는 그대로]');
    {
      const { ctx, page } = await mk({ role: 'teacher' });
      const r = await page.evaluate(() => {
        const T = ppToday();
        const sh = n => { const d = new Date(T + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        const base = { id: 'g5', sid: 's', type: 'class5', category: 'class5', schedule: [
          { date: T, book: '지어낸 교재 아', unit: 'L1', hwIdx: 'g1' },                                            // 오늘 · 미완료 · gone → 지움
          { date: sh(-1), book: '지어낸 교재 아', unit: 'L2', hwIdx: 'g2' },                                       // 어제 · 미완료 · gone → 지움
          { date: sh(-2), book: '지어낸 교재 아', unit: 'L3', hwIdx: 'g3', done: true, doneBy: 'class5', doneAt: sh(-2) + 'T11:00:00.000Z' },   // 어제 전 · 완료 · gone → 남김
          { date: sh(-1), book: '지어낸 교재 아', unit: 'L4', hwIdx: 'g4', done: true, doneBy: 'teacher' },        // 손으로 체크 · gone → 남김
          { date: sh(3), book: '지어낸 교재 아', unit: 'L5', hwIdx: 'g5', done: true, doneBy: 'class5' },          // 앞날 · 완료 · gone → 남김
          { date: T, book: '지어낸 교재 아', unit: 'L6' },                                                          // 오늘 · hwIdx 없음 · 응답에 없음 → 지움 (다 읽었을 때)
          { date: sh(-1), book: '지어낸 교재 아', unit: 'L7' },                                                     // 어제 · hwIdx 없음 → 그대로
        ] };
        const rng = { from: sh(-14), to: sh(330) };
        const m = ppExtMergeClass5(base, [], ['g1', 'g2', 'g3', 'g4', 'g5'], T, { ...rng, complete: true });
        const mMore = ppExtMergeClass5(base, [], [], T, { ...rng, complete: false });
        // 완료 교재에 앞날 미완료 줄이 새로 생김 (복습으로 다시 잡힘)
        const a = { schedule: [
          { date: sh(-30), book: '지어낸 교재 자', unit: 'U1', done: true, doneBy: 'class5', doneAt: sh(-30) + 'T11:00:00.000Z' },
          { date: sh(120), book: '지어낸 교재 자', unit: 'U1' },
        ] };
        const saved = [{ sid: 's', id: 'tb-ja', title: '지어낸 교재 자', via: 'class5', type: '교재', active: true, completed: true, completedDate: sh(-30), currentUnit: '' }];
        const out = ppExtC5Books(saved, a, 's', null, T);
        return { units: m.assign.schedule.map(x => x.unit), removed: m.stats.removed, more: mMore.assign.schedule.map(x => x.unit), out, savedAfter: saved[0] };
      });
      ok('오늘·미완료·gone 줄 → 지워진다', !r.units.includes('L1'), JSON.stringify(r.units));
      ok('어제·미완료·gone 줄 → 지워진다', !r.units.includes('L2'), JSON.stringify(r.units));
      ok('지난 날·완료·gone 줄 → 남는다 (앞날 완료 줄도)', r.units.includes('L3') && r.units.includes('L5'), JSON.stringify(r.units));
      ok('손으로 체크한 gone 줄 → 남는다', r.units.includes('L4'), JSON.stringify(r.units));
      ok("hwIdx 없는 옛 줄 — 오늘 것은 지우고(다 읽었을 때) 지난 날 것은 그대로", !r.units.includes('L6') && r.units.includes('L7') && r.removed === 3 && r.more.includes('L6'), JSON.stringify({ units: r.units, removed: r.removed, more: r.more }));
      ok('완료 교재에 앞날 미완료 줄이 새로 생겨도 저장할 줄 0개 · 완료일 그대로', r.out.length === 0 && r.savedAfter.completed === true && r.savedAfter.completedDate && r.savedAfter.currentUnit === '', JSON.stringify(r.out));
      await ctx.close();
    }
    // 함수가 아직 없으면 '연동 준비 중'
    {
      FN.status = 404;
      const { ctx, page } = await mk({ role: 'teacher' }, null, { fnRoute });
      const r = await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 1500)); const b = document.getElementById('ext-btn'); return { txt: b && b.textContent, dis: b && b.disabled }; });
      ok("함수가 404 면 '연동 준비 중' 으로 흐리게", r.txt === '연동 준비 중' && r.dis === true, JSON.stringify(r));
      await ctx.close();
      FN.status = 200;
    }
    // 학생 화면에서는 돌지 않는다
    {
      FN.probe = 0; FN.class5 = 0;
      const { ctx } = await mk({ role: 'student', sid: 'xs-s1' }, { width: 390, height: 780 }, { fnRoute, settings: { extSyncAt: { at: '2026-01-01T00:00:00Z' } } });
      await wait(4500);
      ok('학생 화면에서는 맞추기가 돌지 않는다 (함수 요청 0)', FN.probe === 0 && FN.class5 === 0, JSON.stringify(FN));
      await ctx.close();
    }
  }

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
