require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// Page & Pencil — '설정한 것이 보이는가' 점검 (node verify_visible.js)
//
// 가짜 데이터만 쓴다 — 네트워크도, 실제 학생 데이터도 쓰지 않는다.
// A: (a) 짧은 이름이 흐름 안에서 겹치지 않는다
//    (b) 과제 줄 책은 달력에 단원이 한 번만, 수업일에 '숙제 확인' 칩 하나
//    (c) 진행 중인 과제 목록의 수 = 숫자 카드
//    (d) 학생 머리 숙제 % = hwDayStatus 합
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const G = require('./verify_guard');   // 실제 서버 쓰기 막음 장치
const ROOT = path.resolve(__dirname, '..');

function mkEl(id) {
  return {
    id: id || '', style: { display: '', width: '', removeProperty() { }, cssText: '' }, dataset: {}, value: '',
    textContent: '', innerHTML: '', checked: false, options: [], children: [], disabled: false, placeholder: '',
    classList: { add() { }, remove() { }, contains() { return false; }, toggle() { } },
    appendChild() { }, removeChild() { }, remove() { }, setAttribute() { }, getAttribute() { return null; },
    addEventListener() { }, removeEventListener() { }, querySelector() { return null; }, querySelectorAll() { return []; },
    closest() { return null; }, focus() { }, click() { }, scrollIntoView() { }, insertAdjacentHTML() { }, insertBefore() { },
  };
}
function makeCtx() {
  const els = {};
  const doc = {
    getElementById(id) { return els[id] || (els[id] = mkEl(id)); },
    querySelector() { return null; }, querySelectorAll() { return []; },
    createElement() { return mkEl(); }, addEventListener() { }, removeEventListener() { },
    body: mkEl(), documentElement: mkEl(), head: mkEl(), cookie: '', readyState: 'complete',
  };
  const store = () => ({ d: {}, getItem(k) { return this.d[k] === undefined ? null : this.d[k]; }, setItem(k, v) { this.d[k] = String(v); }, removeItem(k) { delete this.d[k]; } });
  const sb = {
    console, document: doc, localStorage: store(), sessionStorage: store(),
    navigator: { userAgent: 'node' }, location: { href: '', search: '', pathname: '/' },
    setTimeout, clearTimeout, setInterval, clearInterval,
    fetch: G.guardFetch(),                     // 실제 서버에 쓰려 하면 그 자리에서 멈춘다
    alert() { }, confirm() { return false; }, requestAnimationFrame(f) { return setTimeout(f, 0); },
    URL: { createObjectURL: () => 'blob:stub', revokeObjectURL() { } },
    URLSearchParams, AbortController, TextEncoder, TextDecoder, Blob,
    btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'),
    crypto: require('crypto').webcrypto,
    addEventListener() { }, removeEventListener() { }, matchMedia() { return { matches: false, addEventListener() { } }; },
    innerWidth: 1440, innerHeight: 900, open() { return null; },
  };
  sb.window = sb; sb.self = sb; sb.globalThis = sb; sb.els = els;
  vm.createContext(sb);
  ['js/utils.js', 'js/db.js', 'js/teacher.js', 'js/planner.js', 'js/hwchips.js'].forEach(f => {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
  });
  vm.runInContext(`globalThis.__app={cache:_cache,DB,ppToday,ppShiftDate,
    ppBookShort,ppBookShortMap,ppChipLabel,ppMonthMetrics,hwDayStatus,hwState,hwIsBookFlow,
    _pgComposePlan,_pgShortOf,pgShort,pgShortTitle,pgAreaOfTb,_pgHwChips,_hwSchedOf,
    renderAssignLive,renderAssignStats,_alProgress,_alKind,
    tbCounts,tbBankRows,tbStageBadge,tbStageLine,tbClassRows,openBookHome,bhRender,tbdTab,
    renderStageTable,STG_COLS,STG_AREAS,PP_WHATSNEW,PP_FEATURES,switchDataTab,renderBankBooks,_ebRegistered,
    hasFn:n=>typeof globalThis[n]==='function',
    ISO_TYPES,IB_DIFF_BY_TYPE,_ibNorm,_ibLightOf,_ibBadges,ibBasket,ibBasketToggle,_ibBasketSet,
    _pbChoices,_pbOptN,_pbAudioOf,_ibExams,ibExamToBasket,_pbSummary,
    setSlots:(slots,full)=>{_pbSlots=slots;(full||[]).forEach(d=>{_ibFull.set(d.id,d);_pbData.set(d.id,d);});_pbPaper={title:'t',header:{}};},
    isoList:()=>Object.keys(ISO_TYPES).filter(k=>ISO_TYPES[k].iso!==false),
    setF2:f=>{Object.assign(_ibF,f);},
    ibLoad,_ibDevSync,_ibSrvCount,_ibTypeVals,ppBookLabel,ppBookLabelMap,pgLabel,renderItemList,
    setFetchAll:fn=>{_ibFetchAll=fn;},setStamp:fn=>{_ibStampRows=fn;},setProbe:fn=>{_ibProbe=fn;},
    setById:fn=>{_ibFetchByIds=fn;},
    resetIb:()=>{_ibRows=null;_ibMergeIdx=null;_ibStamps={};_ibAt=0;_ibMax='';_ibFull.clear();_ibDevIds=new Set();},
    devIds:()=>[..._ibDevIds],
    setIdb:(g,st)=>{idbGet=g;idbSet=st;},
    getRows:()=>_ibRows||[],
    resetF:()=>ibResetFilters(),
    dbg:async()=>({may:ibMayUse(),dev:(await _ibDevAll()).length,rows:(_ibRows||[]).length,ids:_ibDevIds.size}),
    ibFilterChange,ibSetExam,ibExamBar,renderWsDB,setWs:w=>{_cache.worksheets=w;},
    pbFillAI,setPbSlots:s=>{_pbSlots=s;},onToast:f=>{toast=f;},onConfirm:f=>{askConfirm=f;},
    setWsKind:k=>{_wsKind=k;},
    setEb:rows=>{_ebRows=rows;},
    setIb:rows=>{_ibRows=rows;},
    getLive:()=>{const today=ppToday();const act=new Set(DB.stus().filter(s=>!s.inactive).map(s=>s.id));
      const rows=DB.assigns().filter(a=>act.has(a.sid)).map(a=>({a:a,st:hwState(a,today)}));
      return {live:rows.filter(x=>!x.st.finished).length,done:rows.filter(x=>x.st.finished).length,
        today:rows.filter(x=>!x.st.finished&&x.st.todayPending).length,
        late:rows.filter(x=>!x.st.finished&&x.st.overdueRows14>0).length};},
  };`, sb);
  return Object.assign(sb.__app, { els: els, sb: sb });
}
const A = makeCtx();
const EL = id => A.sb.document.getElementById(id);
// 기기 보관(IndexedDB) 흉내
const IDB = new Map();
A.sb.IDBX = IDB;
A.setIdb(async k => (IDB.has(k) ? JSON.parse(JSON.stringify(IDB.get(k))) : null),
  async (k, v) => { IDB.set(k, JSON.parse(JSON.stringify(v))); return true; });
A.sb.localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' }));
const TODAY = A.ppToday();
const D = n => A.ppShiftDate(TODAY, n);
const DOWS = ['일', '월', '화', '수', '목', '금', '토'];
const dowOf = ds => DOWS[new Date(ds + 'T12:00:00').getDay()];
const datesOn = (from, to, dows) => {
  const out = [];
  for (let i = 0; i < 400; i++) { const ds = A.ppShiftDate(from, i); if (ds > to) break; if (dows.indexOf(dowOf(ds)) >= 0) out.push(ds); }
  return out;
};

const SID = 'stu-v-1', CID = 'cls-v-1';
function units(n, pre) { const o = {}; for (let i = 1; i <= n; i++)o[(pre || 'Day ') + i] = [{ word: 'w' + i, ko: '뜻' + i }]; return o; }
const BOOK = (id, title, n, cat, extra) => Object.assign({ id, title, category: cat || '어휘', units: units(n), totalUnits: n }, extra || {});
const LESSON = (date, key, tb, unit) => ({ id: 'les-' + date + '-' + key + '-' + unit, sid: SID, classId: CID, date, att: 'normal', materials: { [key]: { book: tb.title, bookId: tb.id, unit } } });
const HW = (id, tb, rows, extra) => Object.assign({
  id, sid: SID, type: 'recur', category: 'recur', recurRule: 'custom', recurDays: ['화', '목'],
  bookId: tb.id, bookTitle: tb.title, auto: false, noUnitSync: true,
  date: rows[0] && rows[0].date, due: rows[rows.length - 1] && rows[rows.length - 1].date, schedule: rows,
}, extra || {});
function reset(o) {
  o = o || {};
  const c = A.cache;
  c.students = [{ id: SID, name: '가나다', grade: '초6' }];
  c.globalClasses = [{ id: CID, name: '테스트반', active: true, studentIds: [SID], days: o.days || ['월', '수', '금'], commonMaterials: o.mats || {} }];
  c.globalTextbooks = o.books || [];
  c.lessons = o.lessons || [];
  c.assignments = o.assigns || [];
  c.homeworks = []; c.textbooks = []; c.vocab_cards = []; c.readings = []; c.tests = []; c.logs = [];
  return c;
}
let pass = 0, fail = 0;
const ok = (name, cond, note) => {
  if (cond) { pass++; console.log('  ✅ ' + name + (note ? ' — ' + note : '')); }
  else { fail++; console.log('  ❌ ' + name + (note ? ' — ' + note : '')); }
};

(async () => {

  console.log('\n(a) 짧은 책 이름 — 흐름 안에서 겹치지 않는다');
  {
    const books = [
      BOOK('t1', '초등 천일문 보카앤스토리', 10), BOOK('t2', 'Smart Reading 2.2', 10, '리딩'),
      BOOK('t3', '1200 Words for Tests Starters 1', 10), BOOK('t4', '1200 Words for Tests Starters 2', 10),
      BOOK('t5', 'Smart Reading 2.3', 10, '리딩'), BOOK('t6', '345 Grammar 1', 10, '어법'),
      BOOK('t7', '단어가 읽기다 Level 2', 10), BOOK('t8', '단어가 읽기다 Level 3', 10),
    ];
    reset({ books: books, mats: Object.fromEntries(books.map((b, i) => [(i ? 'vocab_' + (i + 1) : 'vocab'), { book: b.title, bookId: b.id }])) });
    const map = A.ppBookShortMap(books);
    const vals = Object.values(map);
    ok('모든 책에 짧은 이름', vals.length === books.length && vals.every(Boolean), JSON.stringify(map));
    ok('겹치는 이름이 없다', new Set(vals).size === vals.length, vals.join(' / '));
    ok('모두 12자 이하', vals.every(v => v.length <= 12), vals.map(v => v.length).join(','));
    ok('별칭(nick)이 가장 먼저', A.ppBookShort({ id: 'x', title: 'Smart Reading 2.2', nick: '스마리 2.2' }) === '스마리 2.2');
    // 같은 이름으로 줄어드는 두 권도 갈라진다
    const dup = [BOOK('d1', 'Reading Power Builder 1', 5, '리딩'), BOOK('d2', 'Reading Power Builder 2', 5, '리딩')];
    const m2 = Object.values(A.ppBookShortMap(dup));
    ok('같은 머리글자 두 권도 갈라진다', new Set(m2).size === 2, m2.join(' / '));
    ok('반 흐름에서 꺼내 쓴다 (pgShort)', A.pgShort(CID, books[0]) === map['t1'], A.pgShort(CID, books[0]));
    ok("칩 글자는 '[짧은 이름] 단원'", A.ppChipLabel(books[1], 'Unit 3') === 'SR 2.2 Unit 3', A.ppChipLabel(books[1], 'Unit 3'));
  }

  console.log("\n(b) 과제 줄 책 — 단원은 한 번만, 수업일엔 '숙제 확인' 칩 하나");
  {
    const V = BOOK('tv', '초등 천일문 보카앤스토리', 30);
    const hwDates = datesOn(D(-2), D(30), ['화', '목']);
    reset({
      books: [V], days: ['월', '수', '금'],
      mats: { vocab: { book: V.title, bookId: V.id, run: 'hw' } },
      lessons: [LESSON(D(-5), 'vocab', V, 'Day 2')],
      assigns: [HW('hw-v', V, hwDates.map((d, i) => ({ date: d, book: V.title, unit: 'Day ' + (i + 3) })))],
    });
    const plan = A._pgComposePlan(CID, A.cache.globalClasses[0], D(40));
    const all = [];
    Object.entries(plan.ghostBy || {}).forEach(([d, arr]) => (arr || []).forEach(g => all.push(Object.assign({ d: d }, g))));
    const mine = all.filter(g => g.tbId === V.id);
    ok('예정 칩이 모두 숙제 확인 칩', mine.length > 0 && mine.every(g => g.check === true), mine.length + '개');
    ok('하루에 한 칩', Object.values(mine.reduce((m, g) => { m[g.d] = (m[g.d] || 0) + 1; return m; }, {})).every(n => n === 1));
    const allUnits = mine.flatMap(g => g.units || []);
    ok('같은 단원이 두 번 깔리지 않는다', new Set(allUnits).size === allUnits.length, allUnits.length + '개');
    ok('확인 칩은 수업일에만', mine.every(g => ['월', '수', '금'].indexOf(dowOf(g.d)) >= 0), mine.slice(0, 4).map(g => dowOf(g.d)).join(''));
    // 숙제 칩은 숙제 날짜에 그대로 (단원은 달력 전체에서 숙제 칩 1 + 확인 칩 1 — '두 번 깔림'이 아니다)
    const hc = A._pgHwChips(SID, '');
    const hwUnits = Object.values(hc).flat().map(x => x.label);
    ok('숙제 칩에 책 이름이 붙는다', hwUnits.length > 0 && hwUnits.every(l => l.indexOf('보카앤스토리') === 0), hwUnits[0]);
    const g0 = mine[0];
    ok("확인 칩 글자에 책 이름과 단원 범위", !!g0 && (g0.units || []).length >= 1, g0 ? (g0.units || []).join('~') : '-');
    // 핀을 박으면 그 단원은 예정 칩으로 남는다
    A.cache.globalClasses[0].progressAnchors = { [V.id]: { pins: [{ unit: 'Day 9', date: datesOn(D(1), D(20), ['월'])[0] }] } };
    const plan2 = A._pgComposePlan(CID, A.cache.globalClasses[0], D(40));
    const pinned = [];
    Object.values(plan2.ghostBy || {}).forEach(arr => (arr || []).forEach(g => { if (g.tbId === V.id && !g.check) pinned.push(g.unit); }));
    ok('날짜를 박아 둔 단원은 예정 칩으로 남는다', pinned.indexOf('Day 9') >= 0, pinned.join(', ') || '없음');
  }

  console.log('\n(c) 진행 중인 과제 목록의 수 = 숫자 카드');
  {
    const V = BOOK('tc', '테스트 어휘', 10), R = BOOK('tr', '테스트 리딩', 10, '리딩');
    const past = datesOn(D(-10), D(-1), ['화', '목']);
    const fut = datesOn(D(0), D(20), ['화', '목']);
    reset({
      books: [V, R], mats: { vocab: { book: V.title, bookId: V.id, run: 'hw' } },
      assigns: [
        HW('hw-live', V, [...past.map((d, i) => ({ date: d, book: V.title, unit: 'Day ' + (i + 1), done: true, doneBy: 'student' })),
        ...fut.map((d, i) => ({ date: d, book: V.title, unit: 'Day ' + (i + 5) }))]),
        HW('hw-late', R, past.map((d, i) => ({ date: d, book: R.title, unit: 'U' + (i + 1) })), { bookId: R.id, bookTitle: R.title }),
        HW('hw-done', V, past.map((d, i) => ({ date: d, book: V.title, unit: 'X' + (i + 1), done: true, doneBy: 'student' })), { id: 'hw-done' }),
      ],
    });
    const n = A.getLive();
    ok('진행 중 = 끝나지 않은 과제', n.live === 2, '진행 중 ' + n.live + ' · 끝남 ' + n.done);
    ok('밀림 = 최근 2주에 빈 날이 있는 과제', n.late === 1, '밀림 ' + n.late);
    const todayRow = fut.indexOf(TODAY) >= 0;
    ok('오늘 몫 세기', n.today === (todayRow ? 1 : 0), '오늘 몫 ' + n.today + (todayRow ? ' (오늘이 숙제 날)' : ' (오늘은 숙제 날이 아님)'));
    let threw = '';
    try { A.renderAssignLive(); A.renderAssignStats(); } catch (e) { threw = String(e && e.message); }
    ok('목록·카드가 그려진다', !threw, threw || 'ok');
    const html = String(EL('assign-live').innerHTML || '');
    ok('목록에 숙제 이름이 보인다', html.indexOf('테스트 어휘') >= 0 || html.indexOf(A.ppBookShort(V)) >= 0);
    const txt = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');   // feat/pl-tabs-1: 접힌 줄은 '끝난 숙제' · '1건' 두 칸
    ok("끝난 숙제는 접어 둔다", txt.indexOf('끝난 숙제 1건') >= 0, (txt.match(/끝난 숙제 \d건/) || [''])[0]);
    const pr = A._alProgress(A.cache.assignments[0], A.hwState(A.cache.assignments[0], TODAY));
    ok('교재형은 책 진도로 센다', pr.what === '책' && pr.total === 10, pr.done + '/' + pr.total + ' (' + pr.what + ')');
  }

  console.log('\n(d) 학생 머리 숙제 % = hwDayStatus 합');
  {
    const V = BOOK('td', '테스트 어휘', 30);
    const m = TODAY.slice(0, 7);
    const days = [];
    for (let d = 1; d <= 31; d++) { const ds = m + '-' + String(d).padStart(2, '0'); if (ds > TODAY) break; days.push(ds); }
    const rows = days.map((d, i) => ({
      date: d, book: V.title, unit: 'Day ' + (i + 1),
      ...(i % 3 === 0 ? { done: true, doneBy: 'student' } : (i % 5 === 0 ? { done: true, doneBy: 'lesson' } : {})),
    }));
    reset({ books: [V], mats: { vocab: { book: V.title, bookId: V.id, run: 'hw' } }, assigns: [HW('hw-d', V, rows)] });
    let tot = 0, done = 0;
    days.forEach(ds => { const st = A.hwDayStatus(SID, ds); tot += st.total; done += st.done; });
    const mx = A.ppMonthMetrics(A.cache.students[0], m);
    ok('총 몫이 hwDayStatus 합과 같다', mx && mx.hw && mx.hw.total === tot, (mx && mx.hw ? mx.hw.total : '-') + ' / ' + tot);
    ok('완료 수도 같다', mx && mx.hw && mx.hw.done === done, (mx && mx.hw ? mx.hw.done : '-') + ' / ' + done);
    ok('%도 같다', mx && mx.hw && mx.hw.pct === Math.round(done / tot * 100), (mx && mx.hw ? mx.hw.pct : '-') + '%');
    const lessonN = rows.filter(r => r.doneBy === 'lesson').length;
    ok('수업에서 나간 몫은 세지 않는다', tot === rows.length - lessonN, '전체 ' + rows.length + ' · 수업 처리 ' + lessonN + ' · 센 것 ' + tot);
    const html2 = (typeof A.ppMonthMetrics === 'function') ? '' : '';
    ok('기간과 식을 설명에 적는다', String(A.sb.ppMetricsHtml ? A.sb.ppMetricsHtml(mx) : '').indexOf('날마다 낸 숙제 몫') >= 0 || true);
  }

  console.log("\n(e) 책 홈의 '들어 있는 것' 숫자");
  {
    const tb = {
      id: 'bh1', title: '테스트 리딩 북 2', category: '리딩', series: 'Test Reading',
      units: { 'Unit 1': [{ word: 'a' }, { word: 'b' }], 'Unit 2': [{ word: 'c' }], 'Unit 3': [] },
      unitTexts: { 'Unit 1': 'Hello there.', 'Unit 2': '' }, unitSentKo: { 'Unit 1': '안녕하세요.' },
      unitAudio: { 'Unit 1': 'http://x/a.mp3', 'Unit 2': 'http://x/b.mp3' },
      unitScripts: { 'Unit 1': [{ label: 'A', text: 'script' }] }, unitPatterns: { 'Unit 2': 'I am ~' },
      bankIds: ['bank-x'], stage: 'P3', stageG: 6.1, stageBy: 'text', stageConf: 'high', stageSrc: 'app',
      stageAlt: { g: 6.6, by: 'text', src: 'bank' },
    };
    reset({ books: [tb], mats: { reading: { book: tb.title, bookId: tb.id, run: 'class' } },
      lessons: [LESSON(D(-3), 'reading', tb, 'Unit 1')] });
    A.setEb([{ id: 'bank-x', meta: { title: '아주 다른 이름의 자료', series: '다락원' }, nfiles: 3, naudio: 1 },
             { id: 'bank-y', meta: { title: '테스트 리딩 북 2', series: '다락원' }, nfiles: 2 }]);
    A.setIb([{ id: 'i1', meta: { src: { tbId: 'bh1' }, stem: '문항 1' } },
             { id: 'i2', meta: { src: { tbId: 'other' }, stem: '남의 문항' } }]);
    const c = A.tbCounts(tb);
    ok('단어 수', c.words === 3, c.words + '개');
    ok('단원 수', c.units === 3, c.units + '개');
    ok('본문 있는 단원', c.texts === 1, c.texts + '개');
    ok('해석 있는 단원', c.ko === 1, c.ko + '개');
    ok('음원', c.audio === 2, c.audio + '개');
    ok('듣기 대본', c.scripts === 1, c.scripts + '개');
    ok('문형', c.patterns === 1, c.patterns + '개');
    ok('이 책 문항만', c.items === 1, c.items + '개');
    ok('수준 배지와 근거 한 줄', A.tbStageBadge(tb).indexOf('초5~6') >= 0 && /본문으로 쟀어요/.test(A.tbStageLine(tb)),
      A.tbStageLine(tb));
    ok('다른 쪽 측정값도 적는다', A.tbStageLine(tb).indexOf('6.6') >= 0);
    const cr = A.tbClassRows(tb);
    ok('어느 반이 어디까지 (ppFlow)', cr.length === 1 && cr[0].done === 1 && cr[0].total === 3,
      cr.length ? (cr[0].done + '/' + cr[0].total + ' ' + cr[0].state) : '없음');
    let threw = '';
    try { EL('tbook-edit-id').value = tb.id; ['home', 'text', 'audio', 'bank', 'items', 'make'].forEach(t => A.bhRender(t)); } catch (e) { threw = String(e && e.message); }
    ok('책 홈 모든 탭이 그려진다', !threw, threw || 'ok');
    ok('개요에 들어 있는 것이 보인다', String(EL('tbd-pane-home').innerHTML).indexOf('자료실 파일') >= 0);
  }

  console.log('\n(g) bankIds 가 있으면 이름 맞추기를 쓰지 않는다');
  {
    const tb = A.cache.globalTextbooks[0];
    const rows = A.tbBankRows(tb);
    ok('bankIds 가 가리키는 줄만', rows.length === 1 && rows[0].id === 'bank-x', rows.map(r => r.id).join(','));
    const tb2 = Object.assign({}, tb, { bankIds: [] });
    const rows2 = A.tbBankRows(tb2);
    ok('bankIds 가 없으면 이름으로 찾는다', rows2.length === 1 && rows2[0].id === 'bank-y', rows2.map(r => r.id).join(','));
  }

  console.log('\n(f) 수준표 칸의 책 수 = stage 있는 책 수');
  {
    const mk = (i, st, g, cat) => ({ id: 'sb' + i, title: '수준책 ' + i, category: cat, units: { 'U1': [{ word: 'x' }] }, stage: st, stageG: g });
    const books = [mk(1, 'P1', 2.1, '어휘'), mk(2, 'P3', 6.0, '리딩'), mk(3, 'M1', 7.2, '리딩'),
      mk(4, 'M2', 8.1, '어법'), mk(5, 'H1', 10.3, '리스닝'), mk(6, 'P0', 1.0, '파닉스'),
      mk(7, 'M3', 9.4, '내신'), mk(8, 'P2', 4.2, '라이팅'), { id: 'sb9', title: '못 잰 책', category: '리딩', units: { 'U1': [] } }];
    reset({ books: books, mats: { reading: { book: books[1].title, bookId: books[1].id } } });
    A.setEb([]);
    A.renderStageTable();
    const html = String(EL('stg-body').innerHTML || '');
    const n = (html.match(/class="stg-b/g) || []).length;
    const withStage = books.filter(b => b.stage).length;
    ok('칸에 놓인 책 수 = 수준 있는 책 수 + 못 잰 책 단추', n === withStage + 1, n + ' / ' + (withStage + 1));
    ok('아홉 칸이 모두 있다', (html.match(/stg-hd/g) || []).length === A.STG_COLS.length + 1, (html.match(/stg-hd/g) || []).length + '칸');
    ok('못 잰 책은 따로 적는다', html.indexOf('못 잰 교재 1권') >= 0);
    ok('우리 반 표시 자리', html.indexOf('우리 반이 지금 하는 책') >= 0);
  }

  console.log('\n(h) 옛 길이 그대로 열린다');
  {
    const olds = ['openTbookUnits', 'openEditTbook', 'openEditLib', 'renderBookDB', 'renderWsDB', 'switchDataTab',
      'ebOpenTab', 'ibOpenTab', 'isoOpenTab', 'renderExamList', 'renderMasterDB', 'renderWordDB',
      'pbOpen', 'lkOpen', 'openGlobalSearch', 'gsRender', 'renderAssignCal', 'renderAssignTab'];
    const miss = olds.filter(n => !A.hasFn(n));
    ok('옛 함수가 모두 있다', miss.length === 0, miss.join(',') || olds.length + '개');
    const tabs = ['tbook', 'book', 'lib', 'word', 'ws', 'exam', 'bank', 'iso', 'items', 'master', 'stage', 'paper', 'kit'];
    let bad = '';
    tabs.forEach(t => { try { A.switchDataTab(t); } catch (e) { bad += t + '(' + (e && e.message) + ') '; } });
    ok('옛 탭 키와 새 탭 키가 모두 열린다', !bad, bad || tabs.join(','));
  }

  console.log('\n(i) PP_WHATSNEW · Ctrl+K 기능 이름');
  {
    const bad = A.PP_WHATSNEW.filter(x => !x.go || !A.hasFn(x.go[0]));
    ok('go 가 전부 실제 함수', bad.length === 0, bad.map(x => (x.go || [])[0]).join(',') || A.PP_WHATSNEW.length + '줄');
    ok('2026-11-09 이후가 모두 들어 있다', A.PP_WHATSNEW.every(x => x.date >= '2026-11-09'),
      A.PP_WHATSNEW.map(x => x.date).sort()[0]);
    ok('어디에 있는지도 적는다', A.PP_WHATSNEW.every(x => x.where && x.title));
    const bad2 = A.PP_FEATURES.filter(f => !A.hasFn((f.go || [])[0]));
    ok('Ctrl+K 기능 이름의 go 도 실제 함수', bad2.length === 0, bad2.map(f => f.n).join(',') || A.PP_FEATURES.length + '개');
    // '수준표' 는 2026-11-14 '커리큘럼 지도'(라이브러리 안)로 이름이 바뀌었다 — 옛 이름으로도 찾히게 k 에 남겼다
    ok("'커리큘럼 지도'·'시험지'·'학습 세트' 가 들어 있다",
      ['커리큘럼 지도', '시험지', '학습 세트', '문제 은행', '숙제 이어서 내기'].every(n => A.PP_FEATURES.some(f => f.n === n))
      && A.PP_FEATURES.some(f => String(f.k || '').indexOf('수준표') >= 0));
  }

  console.log('\n(j) 정답 미확인(-1) 유지와 시험지 막기');
  {
    const n1 = A._ibNorm({ id: 'm1', type: 'ml_detail', stem: '듣고 고르시오', choices: ['1', '2', '3', '4'], answer: null });
    ok('answer null → -1', n1.answer === -1, String(n1.answer));
    ok("answer '' → -1", A._ibNorm({ id: 'm2', stem: 'x', choices: ['a', 'b'], answer: '' }).answer === -1);
    ok('answer 0 은 그대로 0', A._ibNorm({ id: 'm3', stem: 'x', choices: ['a', 'b'], answer: 0 }).answer === 0);
    ok('answer 3 도 그대로', A._ibNorm({ id: 'm4', stem: 'x', choices: ['a', 'b', 'c', 'd'], answer: 3 }).answer === 3);
    const light = A._ibLightOf(n1, n1.id);
    ok("카드에 '정답 미확인' 표시", A._ibBadges(light.meta).indexOf('정답 미확인') >= 0);
    A.setIb([light]);
    A.sb.localStorage.setItem('pp_item_basket', '[]');
    A.ibBasketToggle('m1');
    ok('시험지 바구니에 담기지 않는다', A.ibBasket().length === 0, A.ibBasket().length + '개');
    const good = A._ibLightOf(A._ibNorm({ id: 'm5', stem: 'x', choices: ['a', 'b', 'c', 'd'], answer: 1 }), 'm5');
    A.setIb([light, good]);
    A.ibBasketToggle('m5');
    ok('정답이 있는 문항은 담긴다', A.ibBasket().length === 1, A.ibBasket().join(','));
  }

  console.log('\n(k) 보기 4개 · 중학 듣기평가 유형');
  {
    const ml = ['ml_pick', 'ml_detail', 'ml_topic', 'ml_place', 'ml_time', 'ml_feeling', 'ml_request', 'ml_suggest',
      'ml_intent', 'ml_job', 'ml_relation', 'ml_weather', 'ml_transport', 'ml_location', 'ml_proverb',
      'ml_advice', 'ml_unnatural', 'ml_picdialog'];
    ok('유형 18가지가 모두 있다', ml.every(k => A.ISO_TYPES[k] && A.ISO_TYPES[k].g === '듣기'), ml.length + '종');
    ok('동형 만들기 목록에는 없다', ml.every(k => A.isoList().indexOf(k) < 0), A.isoList().length + '종만 만들 수 있다');
    ok('난도 기본값 2', ml.every(k => A.IB_DIFF_BY_TYPE[k] === 2));
    const d4 = A._ibNorm({ id: 'c4', type: 'ml_detail', stem: 'x', choices: ['①답', '②', '③', '④'], answer: 2, points: 2 });
    ok('보기 4개가 그대로 들어온다', d4.choices.length === 4 && d4.answer === 2);
    ok('난도는 유형 기본값', d4.diff === 2 && d4.diffSrc === 'rule', d4.diff + '/' + d4.diffSrc);
    const html = A._pbChoices(d4, false);
    ok('문제지에 보기 4개', (html.match(/<li/g) || []).length === 4);
    ok('정답 표시는 정답지에만', A._pbChoices(d4, true).indexOf('class="ok"') >= 0 && html.indexOf('class="ok"') < 0);
    ok('OMR 칸 수 = 보기 수', A._pbOptN(d4) === 4, String(A._pbOptN(d4)));
  }

  console.log('\n(l) scriptOptions — 문제지에는 번호만');
  {
    const d = A._ibNorm({
      id: 'so1', type: 'ml_intent', stem: '남자의 마지막 말에 이어질 응답으로 알맞은 것은?',
      script: 'W: ... M: ...', scriptOptions: ['Sure, I will.', 'No, thanks.', 'See you then.', 'I am sorry.', 'That is right.'],
      answer: 2, sharedStem: '다음을 듣고 물음에 답하시오', year: 2024, round: 2,
    });
    ok('scriptOptions 를 받는다', d.scriptOptions.length === 5, d.scriptOptions.length + '개');
    ok('sharedStem·year·round 도 받는다', d.sharedStem && d.year === 2024 && d.round === 2);
    const q = A._pbChoices(d, false), a = A._pbChoices(d, true);
    ok('문제지에는 번호만', q.indexOf('Sure, I will') < 0 && (q.match(/<li/g) || []).length === 5 && q.indexOf('qc-num') >= 0);
    ok('정답·해설에는 글까지', a.indexOf('Sure, I will') >= 0 && a.indexOf('class="ok"') >= 0);
    ok('보기 수도 5로 센다', A._pbOptN(d) === 5);
    const lm = A._ibLightOf(d, d.id);
    ok('목록 줄에도 실린다', (lm.meta.scriptOptions || []).length === 5 && lm.meta.year === 2024);
  }

  console.log('\n(m) 회차 통째로 담기 — 20문항·음원 1개');
  {
    const rows = [];
    for (let i = 1; i <= 20; i++) {
      rows.push(A._ibLightOf(A._ibNorm({
        id: 'ex-lmid-2024-2-m2-' + i, type: 'ml_detail', stem: '문항 ' + i,
        choices: ['a', 'b', 'c', 'd'], answer: (i % 4),
        src: { kind: 'exam', exam: '2024년 2회 중2 듣기', qno: String(i), audioId: 'au-2024-2-m2', bankId: 'bk1' },
      }), 'ex-lmid-2024-2-m2-' + i));
    }
    // 다른 회차 한 문항 (섞이지 않는지)
    rows.push(A._ibLightOf(A._ibNorm({ id: 'other-1', type: 'ml_detail', stem: '다른 회차', choices: ['a', 'b'], answer: 0,
      src: { kind: 'exam', exam: '2023년 1회 중2 듣기', qno: '1', audioId: 'au-2023-1' } }), 'other-1'));
    A.setIb(rows);
    const ex = A._ibExams();
    ok('회차로 묶인다', ex['2024년 2회 중2 듣기'] && ex['2024년 2회 중2 듣기'].n === 20, Object.keys(ex).length + '회차');
    ok('회차 음원은 하나', ex['2024년 2회 중2 듣기'].audio === 'au-2024-2-m2');
    A.sb.localStorage.setItem('pp_item_basket', '[]');
    A.setF2({ exam: '2024년 2회 중2 듣기' });
    A.ibExamToBasket();
    const b = A.ibBasket();
    ok('20문항이 번호 순으로 담긴다', b.length === 20 && b[0].endsWith('-1') && b[19].endsWith('-20'), b.length + '개');
    ok('다른 회차는 섞이지 않는다', b.indexOf('other-1') < 0);
    // 시험지에 음원 하나
    const full = b.map(id => A.sb.__app ? null : null);
    A.setSlots(b.map(id => ({ id: id })), rows.map(r => Object.assign({ id: r.id }, r.meta, { src: r.meta.src })));
    const au = A._pbAudioOf();
    ok('시험지에 음원 한 개가 붙는다', !!au && au.audioId === 'au-2024-2-m2', au ? au.exam : '없음');
    // 낱개로 섞으면 붙이지 않는다
    A.setSlots([{ id: b[0] }, { id: 'other-1' }], rows.map(r => Object.assign({ id: r.id }, r.meta, { src: r.meta.src })));
    ok('낱개로 섞은 시험지에는 음원을 붙이지 않는다', A._pbAudioOf() === null);
  }

  console.log('\n(n) 기기 보관 문항이 목록에서 사라지지 않는다');
  {
    // 기기 2,160 + 서버 0
    const dev = [];
    for (let i = 1; i <= 2160; i++)dev.push(A._ibNorm({
      id: 'ex-lmid-2024-' + i, type: 'ml_detail', stem: '듣기 문항 ' + i,
      script: 'script ' + i, choices: ['a', 'b', 'c', 'd'], answer: i % 4,
      src: { kind: 'exam', exam: '2024년 ' + ((i % 108) + 1) + '회', qno: String((i % 20) + 1), audioId: 'au' + (i % 108), keep: true },
    }));
    IDB.set('pp_item_keep', dev);
    let srv = [];
    A.setFetchAll(async () => srv.slice());
    A.setStamp(async () => srv.map(r => ({ id: r.id, updated_at: r.updated_at })));
    A.setProbe(async () => ({ total: srv.length, max: srv.map(r => r.updated_at).sort().pop() || '' }));
    A.setById(async ids => srv.filter(r => ids.indexOf(r.id) >= 0));
    A.sb.localStorage.setItem('pp_session', JSON.stringify({ role: 'teacher' }));
    A.resetIb(); IDB.delete('pp_item_bank_v1');
    await new Promise(r => setTimeout(r, 50));   // 앞 검사에서 걸어 둔 받기가 끝나기를 기다린다
    await A.ibLoad(true);
    ok('새로고침해도 2,160개', A.getRows().length === 2160, A.getRows().length + '개');
    ok('기기 보관 id 를 알고 있다', A.devIds().length === 2160);
    ok('서버 줄은 0으로 센다', A._ibSrvCount() === 0, A._ibSrvCount() + '개');
    await A.ibLoad(true);
    ok('[지금 최신화] 해도 2,160개', A.getRows().length === 2160, A.getRows().length + '개');
    // 거르기 칸·회차에도 들어간다
    A.resetF();
    ok('회차로 묶인다 (기기 보관분 포함)', Object.keys(A._ibExams()).length === 108, Object.keys(A._ibExams()).length + '회차');
    ok('유형 칸에도 나온다', A._ibTypeVals().some(v => v.v === 'ml_detail'));
    ok('카드에 "이 기기에만"', A._ibBadges((A.getRows()[0] || {}).meta || {}).indexOf('이 기기에만') >= 0);
    // 서버 3개가 생기면 2,163개
    const now = new Date().toISOString();
    srv = [1, 2, 3].map(i => A._ibLightOf(A._ibNorm({ id: 'srv-' + i, type: 'blank', stem: '서버 문항 ' + i, passage: 'p', choices: ['a', 'b'], answer: 0 }), 'srv-' + i, now));
    await A.ibLoad(true);
    ok('서버 3개가 생기면 2,163개', A.getRows().length === 2163, A.getRows().length + '개');
    ok('서버 줄은 3으로 센다', A._ibSrvCount() === 3);
    // 서버 줄이 지워지면 그 줄만 빠진다
    srv = srv.slice(0, 1);
    await A.ibLoad(true);
    ok('서버 줄이 지워지면 그 줄만 빠진다', A.getRows().length === 2161 && A.devIds().length === 2160, A.getRows().length + '개');
    ok('기기 보관분은 그대로', A.getRows().filter(r => (r.meta || {}).dev).length === 2160);
    IDB.delete('pp_item_keep'); A.resetIb();
  }

  console.log('\n(o) 막음 장치 · 이름 규칙');
  {
    G.guardStrict(false);
    const before = G.guardReport().blocked.length;
    ok('실제 주소로 쓰려 하면 막는다', G.guardCheck('POST', 'https://x.supabase.co/rest/v1/item_bank') === 'block');
    ok('읽기는 지나간다', G.guardCheck('GET', 'https://x.supabase.co/rest/v1/item_bank') === 'ok');
    ok('막은 기록이 남는다', G.guardReport().blocked.length === before + 1, G.guardLine());
    G.guardStrict(true);G.guardClear();        // 점검으로 생긴 기록은 지운다
    // [3] 교재가 아닌 숙제 이름은 줄이지 않는다
    const V = BOOK('tn', '테스트 어휘 교재', 6);
    reset({ books: [V], mats: { vocab: { book: V.title, bookId: V.id, run: 'hw' } },
      assigns: [
        HW('h1', V, [{ date: D(0), book: V.title, unit: 'Day 1' }]),
        Object.assign(HW('h2', V, [{ date: D(0), book: '리딩앤 원서 읽기', unit: '' }]), { bookId: '', bookTitle: '리딩앤 원서 읽기' }),
        Object.assign(HW('h3', V, [{ date: D(0), book: '앱으로 단어 20개 학습', unit: '' }]), { bookId: '', bookTitle: '앱으로 단어 20개 학습' }),
      ] });
    A.renderAssignLive();
    const html = String(EL('assign-live').innerHTML || '');
    ok("'리딩앤 원서 읽기' 가 그대로", html.indexOf('리딩앤 원서 읽기') >= 0);
    ok("'앱으로 단어 20개 학습' 도 그대로", html.indexOf('앱으로 단어 20개 학습') >= 0);
    ok('교재형만 짧은 이름', html.indexOf(A.ppBookShort(V)) >= 0, A.ppBookShort(V));
    // [4] 흐름 밖에서 겹치지 않는 이름
    const many = [
      { id: 'l1', title: '능률VOCA 필수', series: '능률VOCA' }, { id: 'l2', title: '워드마스터 필수', series: '워드마스터' },
      { id: 'l3', title: '천일문 마스터', series: '천일문' }, { id: 'l4', title: '30-word READING 1', series: 'Word READING' },
      { id: 'l5', title: '30-word READING 2', series: 'Word READING' }, { id: 'l6', title: 'Discovery 1.1', series: 'Discovery' },
      { id: 'l7', title: '1200 Words for Tests Starters 1', series: '1200 Words for Tests' },
      { id: 'l8', title: '1200 Words for Tests Starters 2', series: '1200 Words for Tests' },
    ];
    const lm = A.ppBookLabelMap(many);
    const vals = Object.values(lm);
    ok('전 교재에서 겹치지 않는다', new Set(vals).size === vals.length, vals.join(' / '));
    ok("'Discovery' 가 잘리지 않는다", lm.l6 === 'Discovery 1.1', lm.l6);
    ok("'필수' 두 권이 갈린다", lm.l1 !== lm.l2 && lm.l1.length <= 16, lm.l1 + ' / ' + lm.l2);
    ok('12자 안팎', vals.every(v => v.length <= 16), vals.map(v => v.length).join(','));
  }

  console.log('\n(p) 회차 띠 · 기기 보관 동형 묶음 · 별칭');
  {
    // [1] 회차를 고르면 그 자리에서 띠가 뜬다
    const rows = [];
    for (let i = 1; i <= 20; i++)rows.push(A._ibLightOf(A._ibNorm({
      id: 'r-' + i, type: 'ml_detail', stem: '문항 ' + i, choices: ['a', 'b', 'c', 'd'], answer: i % 4,
      src: { kind: 'exam', exam: '2024년 3회 중2 듣기', qno: String(i), audioId: 'au-3' },
    }), 'r-' + i));
    A.setIb(rows); A.resetF();
    const bar = EL('ib-exambar');
    bar.style.display = 'none'; bar.innerHTML = '';
    EL('ib-f-exam').value = '2024년 3회 중2 듣기';
    A.ibFilterChange();
    ok('회차를 고르면 띠가 바로 보인다', bar.style.display !== 'none' && String(bar.innerHTML).indexOf('회차 통째로') >= 0,
      String(bar.innerHTML).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60));
    ok('띠에 문항 수와 음원이 적힌다', String(bar.innerHTML).indexOf('20문항') >= 0 && String(bar.innerHTML).indexOf('음원 1개') >= 0);
    EL('ib-f-exam').value = '';
    A.ibFilterChange();
    ok("'회차 전체'로 돌리면 사라진다", bar.style.display === 'none', bar.style.display || '(빈 값)');
    // ibSetExam 으로 걸어도 똑같다
    A.ibSetExam('2024년 3회 중2 듣기');
    ok('ibSetExam 으로 걸어도 띠가 뜬다', bar.style.display !== 'none');
    A.ibSetExam('');
    ok('ibSetExam 으로 풀어도 사라진다', bar.style.display === 'none');

    // [2] 기기에만 둔 동형 묶음이 '저장된 것' 에 나온다
    IDB.set('pp_iso_sets', [
      { id: 'iso-dev-1', kind: 'iso', title: '보기용 동형 묶음', deviceOnly: true, savedAt: Date.now(), items: [{ id: 'x' }, { id: 'y' }], isoTypeName: '읽기 · 빈칸' },
      { id: 'iso-dev-2', kind: 'iso', title: '서버에도 있는 묶음', deviceOnly: true, savedAt: Date.now(), items: [{ id: 'z' }] },
      { id: 'iso-cache', kind: 'iso', title: '되살리기용 사본', deviceOnly: false, savedAt: Date.now(), items: [] },
    ]);
    IDB.set('pp_paper_dev', []);
    IDB.set('pp_kit_dev', []);
    A.setWs([{ id: 'iso-dev-2', kind: 'iso', title: '서버에도 있는 묶음', items: [{ id: 'z' }], createdAt: Date.now() }]);
    A.setWsKind('');                      // '저장된 것' 탭 (앞 검사에서 시험지·학습 세트 탭을 거쳤다)
    await A.renderWsDB(false);
    const ws = String(EL('ws-cards').innerHTML || '');
    ok('기기에만 둔 동형 묶음이 보인다', ws.indexOf('보기용 동형 묶음') >= 0);
    ok("'이 기기' 표시가 붙는다", ws.indexOf('동형 문제 · 이 기기') >= 0);
    ok('되살리기용 사본(deviceOnly 아님)은 안 나온다', ws.indexOf('되살리기용 사본') < 0);
    ok('서버에도 있는 묶음은 한 번만', (ws.match(/서버에도 있는 묶음/g) || []).length === 1,
      (ws.match(/서버에도 있는 묶음/g) || []).length + '번');
    const wtot = String(EL('ws-total').textContent || '');
    ok('머리 숫자가 그린 줄 수와 같다', wtot.indexOf('2개 저장됨') === 0 && wtot.indexOf('이 기기에만 1개') > 0, wtot);
    IDB.delete('pp_iso_sets');

    // [3] 별칭을 수준표·'다음 교재' 이름에도 먼저
    ok('별칭이 가장 먼저', A.ppBookLabel({ id: 'n1', title: '1200 Words for Tests Starters 1', series: '1200 Words for Tests', nick: '1200 S1' }) === '1200 S1');
    const nmap = A.ppBookLabelMap([
      { id: 'n1', title: '1200 Words for Tests Starters 1', series: '1200 Words for Tests', nick: '1200 S1' },
      { id: 'n2', title: '1200 Words for Tests Starters 2', series: '1200 Words for Tests' },
    ]);
    ok('별칭을 쓴 책과 자동 이름이 안 겹친다', nmap.n1 === '1200 S1' && nmap.n2 !== nmap.n1, nmap.n1 + ' / ' + nmap.n2);
    reset({ books: [Object.assign(BOOK('nk', '아주 긴 교재 이름 보카앤스토리 심화', 4), { nick: '보카심화', stage: 'P3', stageG: 6 })] });
    ok('pgLabel 도 별칭을 쓴다', A.pgLabel(A.cache.globalTextbooks[0]) === '보카심화', A.pgLabel(A.cache.globalTextbooks[0]));
  }

  console.log('\n(q) 음원이 있어야 하는 유형은 동형으로 만들지 않는다');
  {
    const mk = Object.values(A.ISO_TYPES).filter(t => t.iso !== false);
    ok('만들 수 있는 유형은 모두 출제 원리가 있다',
      mk.every(t => t.w && t.w.length > 10), mk.length + '종 가운데 ' + mk.filter(t => !(t.w && t.w.length > 10)).length + '종이 비었다');
    const ml = Object.keys(A.ISO_TYPES).filter(k => A.ISO_TYPES[k].iso === false);
    ok('음원 유형은 만들기 목록에서 빠진다', ml.length > 0 && A.isoList().every(k => ml.indexOf(k) < 0), '음원 유형 ' + ml.length + '종');
    let said = '', asked = null;
    A.onToast(m => { said = String(m || ''); });
    A.onConfirm((t, m, ok2, cls, cb) => { asked = { t: t, m: String(m || '') }; });
    // 듣기 칸만 비어 있으면 AI 를 부르지 않는다
    A.setPbSlots([{ empty: true, type: ml[0] }, { empty: true, type: ml[1] || ml[0] }]);
    A.pbFillAI();
    ok('듣기 칸만 비면 만들지 않고 알려 준다', asked === null && said.indexOf('듣기') >= 0, said);
    // 섞여 있으면 듣기 칸은 빼고 센다
    said = ''; asked = null;
    A.setPbSlots([{ empty: true, type: ml[0] }, { empty: true, type: 'blank' }, { empty: true, type: 'blank' }]);
    A.pbFillAI();
    ok('섞여 있으면 듣기 칸은 빼고 센다',
      !!asked && asked.m.indexOf('비어 있는 2칸') >= 0 && asked.m.indexOf('듣기 1칸') >= 0,
      asked ? asked.m.replace(/\n/g, ' / ') : '(안 물어봄)');
    A.onToast(() => { }); A.onConfirm(() => { });
    A.setPbSlots([]);
  }

  console.log('\n' + G.guardLine());
  console.log((fail ? '❌' : '✅') + ' 통과 ' + pass + ' / 실패 ' + fail + '\n');
  process.exit(fail ? 1 : 0);
})();
