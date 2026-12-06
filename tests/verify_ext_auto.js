require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/ext-auto — ① 리딩앤 기록 구체화 ② 서버에서 맞추기 · 하루 두 번 (2026-12-06)
// 가짜 서버 · 가짜 함수 · 가짜 사이트만 쓴다. 이름·책·단원은 지어낸 것만. 클래스5·리딩앤으로 가는 요청 0건.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'extauto') : path.join(__dirname, 'shots', 'extauto');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = ymd(new Date());
const shift = (ds, d) => { const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + d); return ymd(x); };
const FN_DIR = path.join(ROOT, 'supabase', 'functions', 'ext-sync');

(async () => {
  // ═══ node — 함수 쪽 ═══
  console.log('\n[1] parse.js — 리딩앤 책마다 더 주는 값');
  const P = await import(pathToFileURL(path.join(FN_DIR, 'parse.js')).href);
  {
    const j = { data: [{ date: 3, books: [
      { book: { id: 'ZZ001', title: '지어낸 여우 책', author: '보기 지은이', wordCount: 410, coverImage: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' },
        level: { title: 'Level 2', readingnLevel: 7, cefr: 'A1' }, series: { title: '지어낸 시리즈' }, category: { title: '지어낸 분류' },
        study: { stageCompleted: { stage1: true, stage2: true, stage3: true, stage4: true, stage5: true }, readingCompleteCount: 2, mdrCompleted: true } },
      { book: { title: '지어낸 칸 없는 책' } }] }] };
    let r = null, threw = false;
    try { r = P.parseRnHistory(j, 2026, 12); } catch (e) { threw = true; }
    const a = r && r[0].books[0], b = r && r[0].books[1];
    ok('지어낸 응답에서 rnId · author · words · cover · stagesDone 5 · rnLevelNo · cefr · reads', !threw && a.rnId === 'ZZ001' && a.author === '보기 지은이' && a.words === 410 && /^data:image/.test(a.cover) && a.stagesDone === 5 && a.rnLevelNo === '7' && a.cefr === 'A1' && a.reads === 2, JSON.stringify(a));
    ok('그 칸들이 없는 응답도 던지지 않는다 (빈 값) · 지금 주는 칸은 그대로', !threw && b.rnId === '' && b.words === 0 && b.stagesDone === 0 && 'completed' in b && 'stages' in b && a.title === '지어낸 여우 책' && a.series === '지어낸 시리즈', JSON.stringify(b));
  }

  console.log('\n[2] 합치는 규칙 — ppLibMatch · 새 책 · 옛 줄 채우기');
  require(path.join(ROOT, 'js', 'ext_merge.js'));
  const M = globalThis.ppExtMerge;
  {
    const lib = [
      { id: 'L1', type: 'library', title: '지어낸 곰 책', series: '지어낸 분류', subSeries: '시리즈 가', rnId: 'ZZ100' },
      { id: 'L2', type: 'library', title: 'What a Din!', series: '분류 나' },
      { id: 'L3', type: 'library', title: '같은 이름', series: '분류 다', subSeries: '시리즈 다' },
      { id: 'L4', type: 'library', title: '같은 이름', series: '분류 라', subSeries: '시리즈 라' },
    ];
    ok('rnId 가 같으면 제목이 달라도 그 줄', (M.ppLibMatch({ title: '전혀 다른 제목', rnId: 'ZZ100' }, lib) || {}).id === 'L1');
    ok('제목이 구두점만 다르면 같은 줄', (M.ppLibMatch({ title: 'what a din' }, lib) || {}).id === 'L2');
    ok('같은 제목이 둘이고 시리즈가 다르면 시리즈가 맞는 줄', (M.ppLibMatch({ title: '같은 이름', series: '시리즈 라' }, lib) || {}).id === 'L4' && (M.ppLibMatch({ title: '같은 이름', category: '분류 다' }, lib) || {}).id === 'L3');
    ok('없으면 null (같은 제목 둘인데 시리즈를 모르면 null)', M.ppLibMatch({ title: '없는 책' }, lib) === null && M.ppLibMatch({ title: '같은 이름' }, lib) === null);
    const T = '2026-12-05';
    const days = [{ date: '2026-12-04', books: [{ title: '지어낸 새 책', category: '지어낸 분류', series: '지어낸 시리즈', level: 'L1', rnId: 'ZZ777', words: 300, cover: 'data:image/gif;base64,x', author: '보기', stagesDone: 4, completed: true }] }];
    const st = { sid: 's1', readings: [], textbooks: [], library: lib, assigns: [], cards: [] };
    const m1 = M.ppExtMergeReadingn(st, days, [], T);
    const nl = m1.library[0] || {};
    ok("원서 DB 에 없는 책 → library 새 줄 1 (type library · source 'readingn' · rnId) · readings 줄의 bookId 가 그 id",
      m1.library.length === 1 && nl.type === 'library' && nl.source === 'readingn' && nl.rnId === 'ZZ777' && nl.wordCount === 300 && m1.readings.length === 1 && m1.readings[0].bookId === nl.id && m1.readings[0].words === 300 && m1.readings[0].stagesDone === 4 && m1.textbooks[0].bookId === nl.id,
      JSON.stringify({ lib: m1.library, rd: m1.readings }));
    const st2 = { ...st, readings: m1.readings.map(r => ({ ...r, id: 'r1' })), textbooks: m1.textbooks.map(t => ({ ...t, id: 't1' })), library: lib.concat(m1.library) };
    const m2 = M.ppExtMergeReadingn(st2, days, [], T);
    const nw = m2.library.length + m2.libraryUpd.length + m2.readings.length + m2.readingsUpd.length + m2.textbooks.length + m2.textbooksUpd.length;
    ok('같은 응답을 다시 합치면 쓰기 0건', nw === 0, JSON.stringify({ lib: m2.library.length, libU: m2.libraryUpd.length, rd: m2.readings.length, rdU: m2.readingsUpd.length, tb: m2.textbooks.length, tbU: m2.textbooksUpd.length }));
    // 옛 줄 채우기 — bookId 없는 읽기 기록 3줄
    const old = [1, 2, 3].map(i => ({ id: 'o' + i, sid: 's1', date: '2026-11-0' + i, title: '지어낸 곰 책', series: '지어낸 분류', via: 'readingn' }));
    const d3 = old.map(o => ({ date: o.date, books: [{ title: '지어낸 곰 책', category: '지어낸 분류', series: '시리즈 가', rnId: 'ZZ100', words: 250, stagesDone: 5 }] }));
    const m3 = M.ppExtMergeReadingn({ ...st, readings: old }, d3, [], T);
    ok('옛 줄 채우기 — 줄 수 그대로(새 줄 0), 세 줄에 bookId · words 가 채워진다', m3.readings.length === 0 && m3.readingsUpd.length === 3 && m3.readingsUpd.every(r => r.bookId === 'L1' && r.words === 250 && r.stagesDone === 5 && /^o\d$/.test(r.id)),
      JSON.stringify(m3.readingsUpd.map(r => [r.id, r.bookId, r.words])));
    ok('이미 있는 원서 줄에는 빈 wordCount 만 채운다 (다른 칸은 그대로)', m3.libraryUpd.length === 1 && m3.libraryUpd[0].id === 'L1' && m3.libraryUpd[0].wordCount === 250 && m3.libraryUpd[0].title === '지어낸 곰 책', JSON.stringify(m3.libraryUpd));
  }

  console.log('\n[3] js/ext_merge.js = supabase/functions/ext-sync/merge.js');
  {
    const a = fs.readFileSync(path.join(ROOT, 'js', 'ext_merge.js'), 'utf8'), b = fs.readFileSync(path.join(FN_DIR, 'merge.js'), 'utf8');
    ok('두 파일이 한 글자도 다르지 않다', a === b, a.length + ' / ' + b.length);
    const bad = ['document', 'window', '_cache', 'fetch'].filter(w => a.includes(w));
    ok('ext_merge.js 안에 document · window · _cache · fetch 라는 글자가 없다', bad.length === 0, bad.join(','));
    const u = fs.readFileSync(path.join(ROOT, 'js', 'utils.js'), 'utf8');
    ok('utils.js 에서 합치기 함수가 빠졌다 (한 곳에만)', !/function ppExtMergeClass5\(/.test(u) && !/function ppExtMergeReadingn\(/.test(u), '');
  }

  console.log('\n[4] run 모드 — 가짜 DB 로 합치기·쓰기');
  const RUN = await import(pathToFileURL(path.join(FN_DIR, 'run.js')).href);
  const T0 = Date.parse(today + 'T03:00:00Z');                          // 한국 12:00
  const mkDb = (tables, hooks) => {
    const D = JSON.parse(JSON.stringify(tables)); const W = []; let stamp = 0; const reads = {};
    const rowOf = (t, d) => ({ id: d.id, sid: d.sid || null, data: d, updated_at: (D._u && D._u[t + '|' + d.id]) || '2026-12-01T00:00:00Z' });
    const db = {
      D, W,
      select: async (t, q) => {
        let rows = (D[t] || []).slice();
        const m = /sid=eq\.([^&]+)/.exec(q); if (m) rows = rows.filter(x => x.sid === decodeURIComponent(m[1]));
        if (/data->>type=eq\.library/.test(q)) rows = rows.filter(x => x.type === 'library');
        if (/data->>type=eq\.extsync/.test(q)) rows = rows.filter(x => x.type === 'extsync');
        if (/title:data->>title/.test(q)) return rows.map(x => ({ id: x.id, title: x.title, type: x.type, series: x.series, subSeries: x.subSeries, rnId: x.rnId, wordCount: x.wordCount, coverUrl: x.coverUrl, del: x._deleted ? 'true' : null }));
        return rows.map(d => rowOf(t, d));
      },
      get: async (t, id) => { reads[t + '|' + id] = (reads[t + '|' + id] || 0) + 1; if (hooks && hooks.onGet) hooks.onGet(t, id, reads[t + '|' + id], D); const d = (D[t] || []).find(x => x.id === id); return d ? rowOf(t, d) : null; },
      upsert: async (t, id, data, sid) => {
        if (t === 'logs' && !sid) throw new Error('logs.sid NOT NULL');          // 실제 DB 와 같게 — sid 없는 기록 줄은 거절
        W.push({ t, id, sid: sid || null, data: JSON.parse(JSON.stringify(data)) }); D[t] = D[t] || []; const i = D[t].findIndex(x => x.id === id); if (i >= 0) D[t][i] = data; else D[t].push(data); },
      getSetting: async k => (D._set || {})[k] || null,
      setSetting: async (k, v) => { D._set = D._set || {}; D._set[k] = v; W.push({ t: 'settings', id: k, data: v }); },
    };
    return db;
  };
  const C5ROWS = [
    { date: shift(today, -1), hwIdx: '901', book: '지어낸 클래스5 책', unit: 'Lesson 1', progress: 100, clear: true, lastAt: shift(today, -1) + ' 19:00:00', acnt: 3, ecnt: 3 },
    { date: shift(today, 1), hwIdx: '902', book: '지어낸 클래스5 책', unit: 'Lesson 2', progress: 0, clear: false, lastAt: '', acnt: 3, ecnt: 0 }];
  const base = () => ({
    students: [{ id: 'k1', name: '지어낸이름가', ext: { class5Idx: '55' } }],
    assignments: [{ id: 'c5x', sid: 'k1', type: 'class5', category: 'class5', syncedFrom: 'class5', bookTitle: '클래스5', schedule: [
      { date: shift(today, -1), book: '지어낸 클래스5 책', unit: 'Lesson 1', hwIdx: '901', c5e: 2 },
      { date: shift(today, 1), book: '지어낸 클래스5 책', unit: 'Lesson 2', hwIdx: '902', c5e: 0 },
      { date: shift(today, 2), book: '지어낸 클래스5 책', unit: 'Lesson 3', hwIdx: '903', c5e: 0 }] }],
    textbooks: [], readings: [], global_textbooks: [], logs: [],
  });
  const site = rows => ({ class5: async () => ({ rows, gone: [], more: false }), readingn: async () => ({ days: [], words: [] }) });
  {
    const db = mkDb(base());
    const out = await RUN.runSync({ db, site: site(C5ROWS), now: () => T0, by: 'teacher' });
    const aw = db.W.filter(w => w.t === 'assignments');
    const l1 = aw[0] && aw[0].data.schedule.find(x => x.hwIdx === '901');
    ok("클래스5 에서 한 줄이 끝난 응답 → assignments 쓰기 1건 · 그 줄 done · doneBy 'class5' · vocabAt 없음 (vocabNew 표시)", aw.length === 1 && l1 && l1.done && l1.doneBy === 'class5' && !l1.vocabAt && l1.vocabNew === true && out.res.c5done === 1 && out.by === 'teacher',
      JSON.stringify({ n: aw.length, l1, res: out.res }));
    ok("logs 에 type 'extsync' 한 줄 (sid '_ext' — sid 없는 줄은 가짜 DB 가 거절) · settings.extSyncAt {at, by, ok, tried, failStreak 0}", db.W.some(w => w.t === 'logs' && w.sid === '_ext' && w.data.sid === '_ext' && w.data.type === 'extsync' && w.data.by === 'teacher') && db.D._set.extSyncAt.ok === true && db.D._set.extSyncAt.failStreak === 0 && db.D._set.extSyncAt.by === 'teacher', JSON.stringify(db.D._set.extSyncAt));
  }
  {
    // 읽은 뒤 updated_at 이 바뀜 — 그사이 선생님이 Lesson 3 을 체크했다
    const b = base(); b._u = {};
    const db = mkDb(b, { onGet: (t, id, n, D) => { if (t === 'assignments' && id === 'c5x' && n === 2) {
      const a = D.assignments.find(x => x.id === 'c5x'); a.schedule[2].done = true; a.schedule[2].doneBy = 'teacher'; D._u = { 'assignments|c5x': '2026-12-06T09:00:00Z' }; } } });
    await RUN.runSync({ db, site: site(C5ROWS), now: () => T0, by: 'cron' });
    const w = db.W.filter(x => x.t === 'assignments').pop();
    const l3 = w && w.data.schedule.find(x => x.hwIdx === '903'), l1 = w && w.data.schedule.find(x => x.hwIdx === '901');
    ok('읽은 뒤 그 줄의 updated_at 이 바뀌면 한 번 더 읽고 합친다 — 선생님이 그사이 체크한 다른 줄이 남는다', l3 && l3.done && l3.doneBy === 'teacher' && l1 && l1.done && l1.doneBy === 'class5', JSON.stringify(w && w.data.schedule));
  }
  {
    // full — 같은 hwIdx 의 단원 이름이 바뀜
    const db = mkDb(base());
    const rows = C5ROWS.concat([{ date: shift(today, 2), hwIdx: '903', book: '지어낸 클래스5 책', unit: 'Lesson 3 고친 이름', progress: 0, clear: false, lastAt: '', acnt: 3, ecnt: 0 }]);
    let sentKnown = null;
    const s = { class5: async (body) => { sentKnown = body.known; return { rows, gone: [], more: false }; }, readingn: async () => ({ days: [], words: [] }) };
    const out = await RUN.runSync({ db, site: s, now: () => T0, by: 'cron', full: true });
    const w = db.W.filter(x => x.t === 'assignments').pop();
    ok('full — known 을 비워 다시 읽고, 같은 hwIdx 의 단원 이름이 바뀌면 줄을 고치고 renamed 1 · 줄 수 그대로', sentKnown && Object.keys(sentKnown).length === 0 && out.res.renamed === 1 && w.data.schedule.length === 3 && w.data.schedule.find(x => x.hwIdx === '903').unit === 'Lesson 3 고친 이름',
      JSON.stringify({ renamed: out.res.renamed, n: w && w.data.schedule.length }));
  }

  console.log('\n[5] cron — 시크릿 · 응답과 출력에 비밀값·쿠키·학생 이름 없음');
  {
    const SECRET = 'fake-cron-secret-value';
    const logs = []; const keep = { log: console.log, warn: console.warn, error: console.error };
    console.log = (...a) => logs.push(a.join(' ')); console.warn = console.log; console.error = console.log;
    const deps = { checkTeacher: async () => ({ ok: false, status: 401 }), db: mkDb(base()), site: site(C5ROWS), now: () => T0 };
    const r0 = await RUN.handleRun({ cron: true }, () => '', { EXT_CRON_SECRET: SECRET }, deps);
    const r1 = await RUN.handleRun({ cron: true }, k => (k === 'x-cron-secret' ? 'wrong' : ''), { EXT_CRON_SECRET: SECRET }, deps);
    const r2 = await RUN.handleRun({ cron: true }, k => (k === 'x-cron-secret' ? SECRET : ''), { EXT_CRON_SECRET: SECRET }, deps);
    const r3 = await RUN.handleRun({ run: true }, () => '', {}, deps);
    console.log = keep.log; console.warn = keep.warn; console.error = keep.error;
    const all = JSON.stringify([r0, r1, r2, r3]) + logs.join('\n');
    ok('x-cron-secret 이 없거나 다르면 401 · 맞으면 by cron · 선생님 토큰 없는 run 도 401', r0.status === 401 && r1.status === 401 && r2.status === 200 && r2.body.by === 'cron' && r3.status === 401, JSON.stringify([r0.status, r1.status, r2.status, r2.body.by, r3.status]));
    ok('응답과 console 출력에 비밀값 · 쿠키 · 학생 이름이 없다', !all.includes(SECRET) && !/cookie|PHPSESS|accessKey/i.test(all) && !all.includes('지어낸이름가'), logs.length + '줄');
  }

  console.log('\n[6] ext_sync_cron.sql');
  {
    const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'ext_sync_cron.sql'), 'utf8');
    ok('비밀값처럼 생긴 글자(32자 이상 이어진 영숫자) 없음 · 자리표시 · 22:30·06:30 KST · 일요일 full · 보기·끄기', !/[A-Za-z0-9]{32,}/.test(sql) && /<<EXT_CRON_SECRET>>/.test(sql) && /'30 13 \* \* 1-6'/.test(sql) && /'30 13 \* \* 0'/.test(sql) && /'30 21 \* \* \*'/.test(sql) && /"full":true/.test(sql) && /from cron\.job/.test(sql) && /cron\.unschedule/.test(sql), '');
  }

  // ═══ 브라우저 — 앱 ═══
  const D = {
    students: [{ id: 'ea-s1', name: '보기아이', grade: '초4', pin: '0001', fee: 0, ext: { class5Idx: '77', readingn: true } }],
    classes: [{ id: 'ea-c1', name: '보기반 연동', active: true, days: ['월', '수'], studentIds: ['ea-s1'], crossSkip: false, autoHw: false, commonMaterials: {} }],
    global_textbooks: [
      { id: 'ea-tb1', type: 'textbook', title: '지어낸 클래스5 책', category: '어휘', unitOrder: ['Lesson 1', 'Lesson 2'], units: { 'Lesson 1': [{ word: 'quillfeather', ko: '깃펜' }], 'Lesson 2': [{ word: 'mossrock', ko: '이끼 바위' }] } },
      { id: 'ea-lb1', type: 'library', title: '지어낸 여우 책', series: '지어낸 분류', coverUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' },
    ],
    assignments: [{ id: 'ea-a1', sid: 'ea-s1', type: 'class5', category: 'class5', syncedFrom: 'class5', bookTitle: '클래스5', date: shift(today, -2), due: shift(today, 2), schedule: [
      { date: shift(today, -2), book: '지어낸 클래스5 책', unit: 'Lesson 1', hwIdx: '701' },
      { date: shift(today, 2), book: '지어낸 클래스5 책', unit: 'Lesson 2', hwIdx: '702' }] }],
    readings: [
      { id: 'ea-r1', sid: 'ea-s1', date: today, title: '지어낸 여우 책', series: '지어낸 분류', rnLevel: '지어낸 시리즈 L2', via: 'readingn', bookId: 'ea-lb1', words: 410, stagesDone: 5 },
      { id: 'ea-r2', sid: 'ea-s1', date: today, title: '지어낸 곰 책', series: '지어낸 분류', rnLevel: '지어낸 시리즈 L2', via: 'readingn', words: 280, stagesDone: 3 }],
    lessons: [], tests: [], logs: [], vocab_cards: [], library: [], notices: [], homeworks: [], textbooks: [], messages: [], counsels: [],
  };
  let SET = {};
  const writes = { by: {}, bodies: [] };
  const serve = r => {
    const req = r.request(); const u = new URL(req.url());
    const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
    if (req.method() !== 'GET' && req.method() !== 'HEAD') {
      writes.by[t] = (writes.by[t] || 0) + 1;
      try { const body = JSON.parse(req.postData() || 'null'); writes.bodies.push({ t, body });
        if (t === 'settings' && body && body.key) SET[body.key] = body.value;
        else (Array.isArray(body) ? body : [body]).forEach(row => { const c = row && (row.data || row); if (!c || !c.id || !D[t]) return; const i = D[t].findIndex(x => x.id === c.id); if (i >= 0) D[t][i] = c; else D[t].push(c); });
      } catch (e) { }
      return r.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
    }
    if (t === 'settings') { const k = String(u.searchParams.get('key') || '').replace(/^eq\./, ''); const v = SET[k]; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(v === undefined ? [] : [{ key: k, value: v }]) }); }
    const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
    let rows = D[tb] || [];
    const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
    const idq = u.searchParams.get('id'); if (idq && /^eq\./.test(idq)) rows = rows.filter(x => x.id === idq.slice(3));
    if (/data->>type=eq\.extsync/.test(decodeURIComponent(u.search))) rows = rows.filter(x => x.type === 'extsync');
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(x => ({ id: x.id, sid: x.sid || null, updated_at: '2026-12-01T00:00:00Z', data: x }))) });
  };
  const FN = { bodies: [], mode: 'new' };
  const fnRoute = r => {
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) { }
    FN.bodies.push(b);
    if (b.probe) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, class5: true, readingn: true }) });
    if (b.run || b.cron) {
      if (FN.mode === 'bad') return r.fulfill({ status: 200, contentType: 'application/json', body: '{"error":"bad","source":""}' });
      // 함수가 서버에서 합쳐 써 둔 것처럼 — 가짜 표의 Lesson 1 을 끝낸다
      const a = D.assignments.find(x => x.id === 'ea-a1'); const l = a.schedule[0]; l.done = true; l.doneBy = 'class5'; l.doneAt = new Date().toISOString();
      SET.extSyncAt = { ...(SET.extSyncAt || {}), at: new Date().toISOString(), by: 'teacher', ok: true, failStreak: 0 };
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, by: 'teacher', res: { c5done: 1, newHw: 0, moved: 0, removed: 0, renamed: 0, rnBooks: 0, newLib: 0, other: [] }, errors: [] }) });
    }
    if (b.source === 'class5') return r.fulfill({ status: 200, contentType: 'application/json', body: '{"more":false,"gone":[],"rows":[]}' });
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{"days":[],"words":[]}' });
  };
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
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [], outside = [];
  const mk = async (settings, vp) => {
    SET = JSON.parse(JSON.stringify(settings || {}));
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, locale: 'ko-KR' });
    await ctx.addInitScript(() => { try { localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' })); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); } catch (e) { } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    page.on('request', q => { if (/class5\.co\.kr|readingn\.com/i.test(q.url())) outside.push(q.url()); });
    await page.route('**/rest/v1/**', serve);
    await page.route('**/functions/v1/**', fnRoute);
    await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => { try { return (_cache.students || []).length > 0; } catch (e) { return false; } }, null, { timeout: 60000 });
    await wait(4500);                      // extAutoMaybe(3초 뒤)
    return { ctx, page };
  };

  console.log('\n[7] 앱 — 단추 → 함수 요청 1건({run:true}) · 다시 받기 · 앱이 숙제를 직접 쓰지 않음');
  {
    const { ctx, page } = await mk({ extSyncAt: { at: new Date(Date.now() - 600e3).toISOString(), by: 'cron', ok: true, failStreak: 0 } });
    const head0 = await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 500)); return (document.getElementById('ext-head') || {}).innerText || ''; });
    ok("숙제 탭 머리 글 '마지막 맞춤 ○/○ hh:mm · 자동'", /마지막 맞춤 \d+\/\d+ \d\d:\d\d · 자동/.test(head0), head0.replace(/\s+/g, ' '));
    FN.bodies = []; writes.by = {}; writes.bodies = [];
    const before = await page.evaluate(() => (_cache.assignments.find(a => a.id === 'ea-a1').schedule.filter(x => x.done)).length);
    await page.evaluate(async () => { document.getElementById('ext-btn').click(); await new Promise(r => setTimeout(r, 1500)); });
    const after = await page.evaluate(() => ({ n: _cache.assignments.find(a => a.id === 'ea-a1').schedule.filter(x => x.done).length, line: (document.querySelector('#ext-res .ext-res-line') || {}).textContent || '' }));
    const sent = FN.bodies.filter(b => !b.probe);
    ok('단추 → 함수 요청 1건({run:true}) · 그 뒤 자료를 다시 받아 완료 수가 바뀐다 · 결과 한 줄', sent.length === 1 && sent[0].run === true && after.n === before + 1 && /클래스5 완료 1건/.test(after.line), JSON.stringify({ sent, before, after }));
    ok('앱이 assignments 를 직접 쓰는 요청 0건', !writes.by.assignments, JSON.stringify(writes.by));
    // 최근 기록 창
    D.logs.push({ id: 'ea-x1', type: 'extsync', at: new Date(Date.now() - 3600e3).toISOString(), by: 'cron', res: { c5done: 2, newHw: 1, rnBooks: 1 }, errors: [] },
      { id: 'ea-x2', type: 'extsync', at: new Date(Date.now() - 7200e3).toISOString(), by: 'cron', res: {}, errors: [{ source: 'class5', code: 'login' }] });
    await page.evaluate(async () => { document.querySelector('#ext-head .ext-log-btn').click(); await new Promise(r => setTimeout(r, 500)); });
    const lg = await page.evaluate(() => (document.getElementById('ext-log') || {}).innerText || '');
    ok("머리 글을 누르면 최근 기록(언제 · 누가 · 결과 한 줄 · 실패 까닭)", /자동/.test(lg) && /클래스5 완료 2/.test(lg) && /로그인 실패/.test(lg), lg.replace(/\s+/g, ' ').slice(0, 160));
    await page.screenshot({ path: path.join(OUT, 'ext_log.png') });
    judge('최근 맞춤 기록 창', await page.evaluate(MEASURE, { sel: '#ext-log' }));
    await ctx.close();
  }

  console.log("\n[8] 함수가 {error:'bad'} 면 옛 길로 한 번");
  {
    D.assignments[0].schedule[0] = { date: shift(today, -2), book: '지어낸 클래스5 책', unit: 'Lesson 1', hwIdx: '701' };
    FN.mode = 'bad';
    const { ctx, page } = await mk({ extSyncAt: { at: new Date(Date.now() - 600e3).toISOString() } });
    FN.bodies = [];
    await page.evaluate(async () => { swTab('t-assign'); await new Promise(r => setTimeout(r, 300)); await extSyncRun({}); });
    const kinds = FN.bodies.filter(b => !b.probe).map(b => b.run ? 'run' : b.source);
    ok("{run:true} → 'bad' → 옛 길(source class5 · readingn) 한 번", kinds[0] === 'run' && kinds.filter(k => k === 'class5').length === 1 && kinds.filter(k => k === 'readingn').length === 1, kinds.join(','));
    FN.mode = 'new';
    await ctx.close();
  }

  console.log('\n[9] 새로 끝난 줄(vocabNew · vocabAt 없음) → 앱을 열면 그 단원 단어만 한 번');
  {
    const a = D.assignments.find(x => x.id === 'ea-a1');
    a.schedule[0] = { date: shift(today, -2), book: '지어낸 클래스5 책', unit: 'Lesson 1', hwIdx: '701', done: true, doneBy: 'class5', doneAt: new Date().toISOString(), vocabNew: true };
    writes.by = {}; writes.bodies = [];
    let { ctx, page } = await mk({ extSyncAt: { at: new Date(Date.now() - 600e3).toISOString() } });
    const w1 = { assignments: writes.bodies.filter(w => w.body && w.t === 'assignments').length };
    const card = writes.bodies.filter(w => w.t === 'vocab_cards').map(w => (Array.isArray(w.body) ? w.body : [w.body])).flat().map(x => x && (x.data || x)).filter(Boolean);
    const line = D.assignments.find(x => x.id === 'ea-a1').schedule[0];
    ok('그 단원 단어만 쌓이고(quillfeather · mossrock 아님) vocabAt 이 적힌다 · 숙제 쓰기 1건', card.some(c => c.word === 'quillfeather') && !card.some(c => c.word === 'mossrock') && line.vocabAt === today && !line.vocabNew && w1.assignments === 1, JSON.stringify({ w1, words: card.map(c => c.word), line }));
    await ctx.close();
    writes.by = {}; writes.bodies = [];
    ({ ctx, page } = await mk({ extSyncAt: { at: new Date(Date.now() - 600e3).toISOString() } }));
    // 부팅 때 휴지통 비우기(DELETE · 본문 없음)는 세지 않는다 — 저장(POST 본문)만
    const saved = writes.bodies.filter(w => w.body && (w.t === 'assignments' || w.t === 'vocab_cards'));
    ok('다시 열면 쓰기 0건 (숙제 · 단어)', saved.length === 0, JSON.stringify(saved.map(w => w.t)));
    await ctx.close();
  }

  console.log('\n[10] failStreak 2 → 대시보드 알림 한 줄');
  {
    const { ctx, page } = await mk({ extSyncAt: { at: new Date(Date.now() - 600e3).toISOString(), tried: new Date(Date.now() - 300e3).toISOString(), by: 'cron', ok: false, failStreak: 2, why: 'login' } });
    const r = await page.evaluate(async () => { swTab('t-dash'); renderDash(); await new Promise(r => setTimeout(r, 300)); const e = document.querySelector('#dash-today .pl-ext-fail'); return e ? e.innerText : ''; });
    ok("'클래스5·리딩앤 자동 맞춤이 안 되고 있어요 — 로그인 실패 · [다시 해 보기]'", /클래스5·리딩앤 자동 맞춤이 안 되고 있어요 — 로그인 실패/.test(r) && /다시 해 보기/.test(r), r.replace(/\s+/g, ' '));
    judge('대시보드 자동 맞춤 알림 줄', await page.evaluate(MEASURE, { sel: '#dash-today .pl-ext-fail' }));
    await ctx.close();
  }

  console.log('\n[11] 리딩로그 탭 · 학부모 읽은 책 · 주간 플래너 뒷면 · 캘린더 칩');
  {
    const { ctx, page } = await mk({ extSyncAt: { at: new Date(Date.now() - 600e3).toISOString() } });
    const rd = await page.evaluate(async () => {
      swTab('t-stu'); await new Promise(r => setTimeout(r, 300)); selStu('ea-s1', document.querySelector('#stu-grid .sc')); await new Promise(r => setTimeout(r, 700));
      swSpTab('sp-rdlog-tab'); await new Promise(r => setTimeout(r, 400));
      const s = document.querySelector('#sp-rdlog .sp-rn');
      return s ? { txt: s.innerText, img: !!s.querySelector('img.sp-rn-cv[loading="lazy"]'), box: s.querySelectorAll('i.sp-rn-cv').length } : null;
    });
    ok("리딩로그 탭 — 숫자 줄(이번 달 n권 · 읽은 단어 수 · 레벨) · 표지(lazy, 없으면 빈 네모) · 제목 · 시리즈·레벨 · 단어 수 · 단계 n/5 · 날짜",
      rd && /지어낸 여우 책/.test(rd.txt) && /이번 달\s*2권/.test(rd.txt) && /690/.test(rd.txt) && /지어낸 시리즈 L2/.test(rd.txt) && /410단어/.test(rd.txt) && /5\/5/.test(rd.txt) && rd.img && rd.box === 1, JSON.stringify(rd && { img: rd.img, box: rd.box, t: rd.txt.replace(/\s+/g, ' ').slice(0, 160) }));
    const rdEl = await page.$('#sp-rdlog .sp-rn'); if (rdEl) await rdEl.screenshot({ path: path.join(OUT, 'rdlog.png') });
    judge('리딩로그 탭 리딩앤 기록', await page.evaluate(MEASURE, { sel: '#sp-rdlog .sp-rn' }));
    const wp = await page.evaluate(async () => { wpOpen('ea-c1'); _wpSet('quick', 'thisweek'); _WP.from = ppShiftDate(ppToday(), 1); _WP.tab = 'back'; wpPaint(); await new Promise(r => setTimeout(r, 200)); return document.getElementById('wp-view').innerText; });
    ok("주간 플래너 뒷면 — '읽은 원서 n권' 아래 제목들", /읽은 원서\s*2권[\s\S]*지어낸 여우 책/.test(wp), wp.replace(/\s+/g, ' ').slice(0, 200));
    await page.evaluate(() => closeM('m-wp'));
    const chip = await page.evaluate(async () => {
      _cache.assignments.push({ id: 'ea-rn1', sid: 'ea-s1', category: 'recur', bookTitle: '리딩앤 원서 읽기', recurRule: 'daily', schedule: [{ date: ppToday(), book: '리딩앤', unit: '' }] });
      swTab('t-class'); await new Promise(r => setTimeout(r, 300)); openClsDetail('ea-c1'); await new Promise(r => setTimeout(r, 500));
      _pgHwStuId = 'ea-s1'; renderClsLessons('ea-c1'); await new Promise(r => setTimeout(r, 300));
      const c = document.querySelector('.pg-cal-card .pg-cell[data-ds="' + ppToday() + '"]');
      const sub = c ? [...c.querySelectorAll('.pg-hw-sub')].map(e => e.textContent) : [];
      pgDaySheet(ppToday()); await new Promise(r => setTimeout(r, 200));
      return { sub, sheet: ((document.getElementById('pg-daysheet') || {}).innerText || '').replace(/\s+/g, ' ') };
    });
    ok("캘린더 '리딩앤 원서 읽기' 칩과 그날 창 — 그날 읽은 책 제목을 작은 글로", chip.sub.some(x => /지어낸 여우 책/.test(x)) && /지어낸 여우 책/.test(chip.sheet), JSON.stringify(chip.sub));
    await page.evaluate(() => { try { pgDaySheetClose(); } catch (e) { } });
    const par = await page.evaluate(async () => { previewAsParent('ea-s1'); await new Promise(r => setTimeout(r, 1500)); const e = document.getElementById('pp-bks-card'); return e ? e.textContent.replace(/\s+/g, ' ') : ''; });
    ok("학부모 '읽은 책' — 이번 주 제목들과 단어 수 합", /이번 주/.test(par) && /지어낸 여우 책/.test(par) && /690단어/.test(par), par.slice(0, 160));
    await ctx.close();
  }

  ok('클래스5·리딩앤으로 가는 요청 0건', outside.length === 0, outside.slice(0, 2).join(' '));
  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
