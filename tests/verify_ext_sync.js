require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// 단어 기록 남기기 · 클래스5·리딩앤 맞추기 (feat/ext-sync, 2026-11-28)
//   ① 단어 기록 — 앱 단어 학습을 꺼도 '지난 앱 학습 기록'(읽기만) · 단어장 '나온 곳'·'처음 나온 날' · 출처 거르기 ·
//      [단어장 내려받기](CSV) · hwEndNow 는 지난 미완료가 있어도 끝낸 숙제가 된다
//   ② 클래스5·리딩앤 맞추기 — parse.js · 합치는 규칙 · 화면 (아래 ② 부분)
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
    await ctx.addInitScript(s => { try { localStorage.setItem('pp_session', JSON.stringify(s)); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); } catch (e) { } }, sess);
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
      ok('출처 거르기 — 수업 교재 · 클래스5 교재 · 리딩앤 · 원서 · 직접 추가', JSON.stringify(r.cats) === JSON.stringify(['출처 전체', '수업 교재', '클래스5 교재', '리딩앤', '원서', '직접 추가'])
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

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
