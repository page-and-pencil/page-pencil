require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// 청독과 섀도잉 (2026-12-30 feat/read-shadow · 질문 2026-12-31 feat/read-quiz · 섀도잉 2번씩 · 말하면 바로 녹음 2026-12-31 feat/shadow-auto · 책 고르기 2026-12-31 feat/read-pick) — 지어낸 묶음 · 지어낸 문장 · 지어낸 질문 · 코드로 만든 신호음만 쓴다.
// 서버 응답은 모두 가짜(표 · 서명 주소 · 음원). 책 문장 · 챕터 제목 · 음원 파일은 이 검사에도 없다.
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };

const pad = n => String(n).padStart(2, '0');
const T = new Date(2026, 11, 16, 15, 0, 0);            // 오늘 고정 — 2026-12-16(수)
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = ymd(T);
const shift = (ds, n) => { const x = new Date(ds + 'T12:00:00'); x.setDate(x.getDate() + n); return ymd(x); };

// ── 코드로 만든 신호음 (WAV, 8kHz 16bit) ──
function beep(sec, hz) {
  const sr = 8000, n = Math.round(sec * sr), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(2 * Math.PI * hz * i / sr) * 6000), 44 + i * 2);
  return b;
}
const FILES = { 'tracks/a.wav': beep(2.2, 440), 'tracks/b.wav': beep(2.2, 523) };
// 지어낸 묶음 — 챕터 4개, 파일 2개(파일마다 챕터 둘), 문장은 챕터마다 2개
const PK = 'rs-pack-1';
const PACK = {
  key: PK, ver: 1, series: '지어낸 시리즈 나', no: 3, title: '지어낸 책',
  tracks: ['tracks/a.wav', 'tracks/b.wav'],
  ch: [
    { n: 1, title: '지어낸 첫 장', src: 'tracks/a.wav', a: 0, b: 1.0, sec: 300 },
    { n: 2, title: '지어낸 둘째 장', src: 'tracks/a.wav', a: 1.0, b: 2.1, sec: 420 },
    { n: 3, title: '지어낸 셋째 장', src: 'tracks/b.wav', a: 0, b: 1.0, sec: 360 },
    { n: 4, title: '지어낸 넷째 장', src: 'tracks/b.wav', a: 1.0, b: 2.1, sec: 540 },
  ],
  sents: [],
};
[1, 2, 3, 4].forEach(c => [1, 2].forEach(k => {
  const id = 's' + c + k;
  PACK.sents.push({ id, c, t: 'Made up line ' + c + '.' + k, ko: '지어낸 뜻 ' + c + '.' + k, seg: [['Made up ', 0], ['line', 1], [' ' + c + '.' + k, 0]],
    voc: [{ w: 'line', pos: 'n', ko: '줄' }], dur: 0.3, clip: 'clips/' + id + '.wav' });
  FILES['clips/' + id + '.wav'] = beep(0.3, 660);
}));

const STUS = [{ id: 'rs-s1', name: '지어낸하늘', grade: '초4' }, { id: 'rs-s2', name: '지어낸바다', grade: '초4' }];
const D = {
  students: STUS, classes: [], global_textbooks: [], lessons: [], assignments: [], tests: [], logs: [], vocab_cards: [], readings: [], library: [],
  read_pack_access: [{ id: 'rs-s1|' + PK, sid: 'rs-s1', data: { pack: PK } }],
  read_packs: [{ id: PK, data: PACK }],
  read_progress: [],
};
// ── 질문이 있는 지어낸 묶음 (feat/read-quiz) — 챕터마다 질문 10개, Ch.2 만 4개. 꼴이 틀린 줄 넷은 버려져야 한다 ──
const PACKQ = JSON.parse(JSON.stringify(PACK));
PACKQ.qs = [];
[1, 2, 3, 4].forEach(c => { for (let k = 1; k <= (c === 2 ? 4 : 10); k++) {
  PACKQ.qs.push({ id: 'q' + c + '-' + k, c, q: '지어낸 질문 ' + c + '.' + k, ko: k === 10 ? '' : '지어낸 우리말 ' + c + '.' + k,
    opts: ['Made up A ' + c + '.' + k, 'Made up B ' + c + '.' + k, 'Made up C ' + c + '.' + k, 'Made up D ' + c + '.' + k], ans: k % 4 });
} });
PACKQ.qs.push({ id: 'bad1', c: 1, q: '', opts: ['a', 'b'], ans: 0 }, { id: 'bad2', c: 1, q: '지어낸 나쁜 줄', opts: ['a'], ans: 0 },
  { id: 'bad3', c: 1, q: '지어낸 나쁜 줄', opts: ['a', 'b'], ans: 2 }, { id: 'bad4', c: 9, q: '지어낸 나쁜 줄', opts: ['a', 'b'], ans: 0 });
// 메인(efba29d, 질문을 넣기 전)의 readshadow.js — qs 가 없는 묶음에서 그리는 것이 한 글자도 다르지 않은지 견준다
const OLD_RS = execSync('git show efba29d:js/readshadow.js', { cwd: ROOT, encoding: 'utf8' });
// 책 고르기(feat/read-pick) 앞의 main(d574f3d) — 한 권만 열린 학생에서 견준다
const MAIN_RS = execSync('git show d574f3d:js/readshadow.js', { cwd: ROOT, encoding: 'utf8' });
// 둘째 지어낸 묶음 — 이름이 앞선다(줄 세우면 맨 앞), 질문 없음, 챕터 5개
const PK2 = 'rs-pack-2';
const PACK2 = { key: PK2, ver: 1, series: '지어낸 시리즈 가', no: 1, title: '지어낸 다른 책', tracks: ['tracks/a.wav'],
  ch: [1, 2, 3, 4, 5].map(n => ({ n, title: '지어낸 장 ' + n, src: 'tracks/a.wav', a: 0, b: 1.0, sec: 400 })), sents: [] };
let MODE = 'ok';                 // 'ok' | 'missing'(표 없음 404)
const net = { rest: [], writes: [], sign: 0, signPaths: [], media: 0, upload: 0, cloud: 0 };
const dead = new Set();          // 끝난 서명 주소(token)
let killNext = 0;                // 다음 서명 n 개는 받자마자 끝난 주소로
let tok = 0;
function serveRest(route) {
  const req = route.request(); const u = new URL(req.url());
  const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
  const isW = req.method() !== 'GET' && req.method() !== 'HEAD';
  net.rest.push(req.method() + ' ' + t);
  if (isW) { net.writes.push(t + ' ' + (req.postData() || '').slice(0, 300)); if (t === 'read_progress') { try { const row = JSON.parse(req.postData()); D.read_progress = D.read_progress.filter(x => x.id !== row.id).concat([row]); } catch (e) { } } return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' }); }
  if (/^read_/.test(t) && MODE === 'missing') return route.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"42P01","message":"relation does not exist"}' });
  if (t === 'settings') return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
  let rows = D[tb] || [];
  const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
  const idq = u.searchParams.get('id'); if (idq && /^in\./.test(idq)) { const ids = idq.slice(4, -1).split(',').map(x => x.replace(/"/g, '')); rows = rows.filter(x => ids.includes(x.id)); }
  if (/^read_/.test(t)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(r => ({ id: r.id, sid: r.sid || null, data: r.data }))) });
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(d => ({ id: d.id, sid: d.sid || null, data: d, updated_at: '2026-12-01T00:00:00Z' }))) });
}
function serveStorage(route) {
  const req = route.request(); const u = new URL(req.url());
  const p = decodeURIComponent(u.pathname.split('/object/sign/read-pack/')[1] || '');
  if (req.method() === 'POST' && /\/object\/sign\//.test(u.pathname)) {
    net.sign++; net.signPaths.push(p);
    const k = 't' + (++tok); if (killNext > 0) { killNext--; dead.add(k); }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ signedURL: '/object/sign/read-pack/' + p + '?token=' + k }) });
  }
  if (req.method() === 'GET' && /\/object\/sign\//.test(u.pathname)) {
    net.media++;
    const k = u.searchParams.get('token');
    if (dead.has(k)) return route.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"InvalidJWT","message":"exp claim timestamp check failed"}' });
    const body = FILES[p.replace(/^[^/]+\//, '')];
    if (!body) return route.fulfill({ status: 404, body: 'no' });
    const rg = /bytes=(\d+)-(\d*)/.exec(req.headers()['range'] || '');
    if (rg) {
      const a = +rg[1], z = rg[2] ? Math.min(+rg[2], body.length - 1) : body.length - 1;
      return route.fulfill({ status: 206, headers: { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + a + '-' + z + '/' + body.length, 'Content-Length': String(z - a + 1) }, body: body.slice(a, z + 1) });
    }
    return route.fulfill({ status: 200, headers: { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Length': String(body.length) }, body });
  }
  net.upload++;
  return route.fulfill({ status: 403, body: 'no' });
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const errs = [];
  async function open(sess, vp, opts) {
    opts = opts || {};
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 800 }, locale: 'ko-KR', permissions: ['microphone'] });
    await ctx.addInitScript(s => { try { localStorage.setItem('pp_session', JSON.stringify(s)); localStorage.setItem('pp_lastBackup', '2026-12'); } catch (e) { } }, sess);
    // 마이크(getUserMedia) 를 센다 — 받은 track 을 모아 두고, noMic 이면 거절, __gumHang 이면 __gumRelease() 때까지 기다린다. 화면 잠금은 가짜
    await ctx.addInitScript(o => {
      window.__gum = { n: 0, tracks: [], last: null }; window.__wake = { req: 0, rel: 0, live: 0 };
      try {
        const md = navigator.mediaDevices; const real = md.getUserMedia.bind(md);
        const take = c => real(c).then(st => { st.getTracks().forEach(t => window.__gum.tracks.push(t)); return st; });
        md.getUserMedia = c => {
          window.__gum.n++; window.__gum.last = JSON.stringify(c);
          if (o.noMic) return Promise.reject(new Error('NotAllowedError'));
          if (window.__gumHang) return new Promise((res, rej) => { window.__gumRelease = () => take(c).then(res, rej); });
          return take(c);
        };
      } catch (e) { }
      try {
        Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => { window.__wake.req++; window.__wake.live++;
          return Promise.resolve({ released: false, release() { if (!this.released) { this.released = true; window.__wake.rel++; window.__wake.live--; } return Promise.resolve(); } }); } } });
      } catch (e) { }
    }, { noMic: !!opts.noMic });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(T);
    await page.route('**/rest/v1/**', serveRest);
    await page.route('**/storage/v1/**', serveStorage);
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false}' }));
    await page.route('**/api.cloudinary.com/**', r => { net.cloud++; return r.fulfill({ status: 403, body: 'no' }); });
    page.on('pageerror', e => errs.push('PAGEERROR ' + String(e.message).slice(0, 160)));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text().slice(0, 160)); });
    await page.goto(pageUrl(null, null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => { try { return (_cache.students || []).length > 0; } catch (e) { return false; } }, null, { timeout: 90000 }).catch(() => { });
    await wait(1500);
    return { ctx, page };
  }
  const homeOf = async (page, sid) => page.evaluate(async sid => {
    // 같은 그리기를 카드 고리 없이 한 번, 고리와 함께 한 번 — 둘의 HTML 이 같아야 한다 (다른 칸의 늦은 그리기는 둘 다 같다)
    const calls = []; const o = window.toast; window.toast = m => { calls.push(m); return o(m); };
    const hook = window.rsHomeHook;
    window.rsHomeHook = undefined; renderStudentHome(sid); await new Promise(r => setTimeout(r, 900));
    const before = document.getElementById('st-home').innerHTML;
    window.rsHomeHook = hook; renderStudentHome(sid); await new Promise(r => setTimeout(r, 900));
    window.toast = o;
    return { before, after: document.getElementById('st-home').innerHTML, card: !!document.getElementById('rs-card'), toasts: calls.join('|') };
  }, sid);

  try {
    // ── [1] 열린 묶음이 없는 학생 — 화면이 같고, 더한 요청은 조회 한 번 ──
    console.log('\n[1] 열린 묶음이 없는 학생 · 표가 없는 서버');
    {
      net.rest.length = 0;
      const { ctx, page } = await open({ role: 'student', sid: 'rs-s2' });
      const r = await homeOf(page, 'rs-s2');
      const rsReq = net.rest.filter(x => / read_/.test(x));
      ok('묶음이 없는 학생 — 오늘 탭 HTML 이 같다 · 카드 없음 · read_ 조회 한 번(read_pack_access)', r.before === r.after && !r.card && rsReq.length === 1 && /read_pack_access/.test(rsReq[0]), JSON.stringify(rsReq));
      await page.evaluate(async () => { renderStudentHome('rs-s2'); await new Promise(r => setTimeout(r, 400)); });
      ok('다시 그려도 그날은 더 묻지 않는다(메모리)', net.rest.filter(x => / read_/.test(x)).length === 1, String(net.rest.filter(x => / read_/.test(x)).length));
      await ctx.close();
      MODE = 'missing'; net.rest.length = 0; const e0 = errs.length;
      const o2 = await open({ role: 'student', sid: 'rs-s1' });
      const r2 = await homeOf(o2.page, 'rs-s1');
      ok('표가 없는 서버(404) — 카드 없음 · HTML 같음 · 오류 알림 0 · 콘솔 오류 0 · 조회 한 번', !r2.card && r2.before === r2.after && !r2.toasts && errs.length === e0 && net.rest.filter(x => / read_/.test(x)).length === 1, JSON.stringify({ t: r2.toasts, e: errs.slice(e0), n: net.rest.filter(x => / read_/.test(x)) }));
      await o2.ctx.close();
      MODE = 'ok';
    }

    // ── [2] 열린 묶음이 있는 학생 — 카드 · 하루 분량 ──
    console.log('\n[2] 카드 · 하루 분량');
    const { ctx, page } = await open({ role: 'student', sid: 'rs-s1' });
    let r = await homeOf(page, 'rs-s1');
    let card = await page.evaluate(() => (document.getElementById('rs-card') || {}).innerText || '');
    ok("카드 '청독과 섀도잉' — '3권 Ch.1~3, 음원 18분' (기본 20분: 300+420+360초가 가장 가깝다) · 이번 주 0 / 5일", r.card && /청독과 섀도잉/.test(card) && /3권 Ch\.1~3, 음원 18분/.test(card) && /0 \/ 5일/.test(card), card.replace(/\s+/g, ' ').slice(0, 160));
    const plan = await page.evaluate(async () => {
      const out = {};
      for (const m of [10, 45, 20]) { rsSetMinutes(m); await new Promise(r => setTimeout(r, 250)); out[m] = (document.querySelector('#rs-card .rs-range') || {}).textContent; }
      rsAdjust(1); await new Promise(r => setTimeout(r, 250)); out.more = (document.querySelector('#rs-card .rs-range') || {}).textContent;
      rsAdjust(-1); await new Promise(r => setTimeout(r, 250)); out.back = (document.querySelector('#rs-card .rs-range') || {}).textContent;
      out.saved = localStorage.getItem('pp_rs_min');
      return out;
    });
    ok('하루 청독 시간 10분 → Ch.1~2 · 45분 → Ch.1~4(책 끝을 넘지 않음) · [한 챕터 더] → Ch.1~4 · [한 챕터 덜] → 되돌림 · 기기에 기억',
      /Ch\.1~2,/.test(plan[10]) && /Ch\.1~4,/.test(plan[45]) && /Ch\.1~3,/.test(plan[20]) && /Ch\.1~4,/.test(plan.more) && /Ch\.1~3,/.test(plan.back) && plan.saved === '20', JSON.stringify(plan));

    // ── [3] 청독 ──
    console.log('\n[3] 청독 — 챕터 경계 · 10초 뒤로 · 끝까지');
    net.writes.length = 0;
    r = await page.evaluate(async () => {
      await rsOpen('rs-s1', 'listen');
      const A = document.getElementById('rs-audio');
      const seen = []; let srcSwaps = 0, lastSrc = '';
      const tick = setInterval(() => { if (_rsL) { if (!seen.length || seen[seen.length - 1] !== _rsL.i) seen.push(_rsL.i); } if (A.src !== lastSrc) { srcSwaps++; lastSrc = A.src; } }, 40);
      const list = [...document.querySelectorAll('#rs-body .rs-ch')].map(x => x.textContent);
      await rsPlay();
      // 첫 챕터 안에서 [10초 뒤로] — 그 챕터 시작보다 앞으로 가지 않는다
      await new Promise(r => setTimeout(r, 500));
      rsBack10();
      const back = A.currentTime;
      // ch1 → ch2 는 같은 파일 — src 를 바꾸지 않고 이어진다
      // (고정 1.3초를 기다리면 음원이 늦게 시작하는 날 Ch.1 에 머문 채로 재서 흔들렸다 — Ch.2 에 들어설 때까지, 길어야 3초)
      await new Promise(r => { const t0 = Date.now(); const h = setInterval(() => { if ((_rsL && _rsL.i >= 1) || Date.now() - t0 > 3000) { clearInterval(h); r(); } }, 40); });
      const inCh2 = { i: _rsL.i, src: A.dataset.src, swaps: srcSwaps };
      await new Promise(r => { const t0 = Date.now(); const h = setInterval(() => { if ((_rsL && _rsL.done) || Date.now() - t0 > 9000) { clearInterval(h); r(); } }, 100); });
      clearInterval(tick);
      return { list, back, inCh2, seen, done: _rsL.done, body: document.getElementById('rs-body').innerText };
    });
    ok('청독 화면 — 그날 챕터 셋(챕터 이름 · 길이)', r.list.length === 3 && /Ch\.1/.test(r.list[0]) && /5분/.test(r.list[0]), JSON.stringify(r.list));
    ok('[10초 뒤로] 가 챕터 시작(0초)에서 멈춘다', r.back < 0.2, String(r.back));
    ok('같은 파일 안 경계(Ch.1 → 2) — 파일을 다시 걸지 않고 이어 간다', r.inCh2.i === 1 && r.inCh2.src === 'tracks/a.wav' && r.inCh2.swaps === 1, JSON.stringify(r.inCh2));
    ok('챕터 차례 0 → 1 → 2 (다른 파일로 넘어감) · 끝까지 들으면 저절로 완료', JSON.stringify(r.seen) === '[0,1,2]' && r.done && /다 읽었어요/.test(r.body), JSON.stringify(r.seen));
    await wait(400);
    const wProg = net.writes.filter(x => /^read_progress /.test(x)), wLogs = net.writes.filter(x => /^logs /.test(x));
    ok('기록 — read_progress 쓰기 1건(청독 완료 · Ch.1~3) · logs 쓰기 0건', wProg.length === 1 && /"listen":true/.test(wProg[0]) && /"from":1/.test(wProg[0]) && /"to":3/.test(wProg[0]) && !wLogs.length, JSON.stringify(net.writes.map(x => x.slice(0, 120))));

    // ── [4] 중간에 나갔다 오면 [이어서 듣기] ──
    console.log('\n[4] 이어서 듣기 · 서명 주소가 끝나면 다시');
    r = await page.evaluate(async () => {
      window.__keep = _rsCur.st.prog.filter(x => x.date === ppToday());
      _rsCur.st.prog = _rsCur.st.prog.filter(x => x.date !== ppToday());   // 오늘 기록을 잠깐 빼고 다시 (아래에서 되돌린다)
      await rsOpen('rs-s1', 'listen');
      await rsPlay();
      await new Promise(r => setTimeout(r, 1500));
      const at = { i: _rsL.i, t: document.getElementById('rs-audio').currentTime };
      rsClose();
      const pos = JSON.parse(localStorage.getItem('pp_rs_pos') || 'null');
      await rsOpen('rs-s1', 'listen');
      const btn = (document.getElementById('rs-play') || {}).textContent || '';
      // 서명 주소가 끝났다 — 메모리의 주소를 지우고, 서버는 다음 주소를 끝난 것으로 준다
      _rsSigned = {};
      return { at, pos, btn };
    });
    ok('중간에 나가면 자리를 기기에 기억 → 다시 열면 [이어서 듣기]', r.pos && r.pos.i === r.at.i && Math.abs(r.pos.t - r.at.t) < 0.4 && /이어서 듣기/.test(r.btn), JSON.stringify(r));
    killNext = 1; const s0 = net.sign;
    const r4 = await page.evaluate(async () => {
      await rsPlay();
      await new Promise(r => setTimeout(r, 300));
      const A = document.getElementById('rs-audio');
      const ls = Object.keys(localStorage).map(k => localStorage.getItem(k) || '').join(' ');
      const out = { i: _rsL.i, t: A.currentTime, playing: _rsL.playing, err: _rsL.err, signInLs: /token=|object\/sign/.test(ls) };
      rsClose();
      _rsCur.st.prog = _rsCur.st.prog.concat(window.__keep || []); _rsCur.P = rsPlan(_rsCur.st);   // 오늘 청독 기록을 되돌린다
      return out;
    });
    ok('끝난 서명 주소(400) → 다시 받아 같은 자리(i · t)에서 이어 재생 · localStorage 에 서명 주소 없음',
      net.sign - s0 === 2 && r4.playing && !r4.err && r4.i === r.pos.i && Math.abs(r4.t - r.pos.t) < 0.8 && !r4.signInLs, JSON.stringify({ ...r4, signs: net.sign - s0, pos: r.pos }));

    // ── [5] 섀도잉 ──
    console.log('\n[5] 섀도잉 — 끔(단추 방식)');
    r = await page.evaluate(async () => {
      window.__rsTimeScale = 0.02;
      localStorage.setItem('pp_rs_auto', '0');          // 끔 — 녹음 단계는 단추 방식
      const P = rsPlan(_rsCur.st);
      const pick3 = rsPickSents(P.pack, P.pack.ch.slice(0, 3)).map(s => s.id);
      const pick4 = rsPickSents(P.pack, P.pack.ch).map(s => s.id);
      await rsOpen('rs-s1', 'shadow');
      const t0 = Date.now();
      while (!(_rsS && RS_STEPS[_rsS.step] === 'rec') && Date.now() - t0 > -1 && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50));
      const flow = _rsS.log.slice();
      const recUi = document.getElementById('rs-body').innerText;
      await rsRecord();
      const mine = !!_rsS.mine;
      const n = _rsS.list.length;
      return { pick3, pick4, flow, recUi, mine, n, gum: window.__gum.n, fol: _rsS.fol || 0, auto: _rsS.auto, tog: [...document.querySelectorAll('#rs-body button')].map(b => b.textContent).filter(t => /말하면 바로 녹음/.test(t)).join() };
    });
    ok('문장 고르기 — Ch.1~3: 챕터마다 돌아가며 6개, 챕터 순서 · Ch.1~4: 6개를 넘지 않는다',
      r.pick3.join() === 's11,s12,s21,s22,s31,s32' && r.pick4.join() === 's11,s12,s21,s22,s31,s41' && r.n === 6, JSON.stringify({ a: r.pick3, b: r.pick4 }));
    ok('끔 — 한 문장: 보고 따라 하기 2번 → 가리고 따라 하기 2번 → 녹음해서 들어 보기 · 녹음은 [내 목소리 녹음] 단추', r.flow.join() === '0:see,0:see,0:hide,0:hide' && /녹음해서 들어 보기/.test(r.recUi) && /내 목소리 녹음/.test(r.recUi) && !r.auto && r.tog === '말하면 바로 녹음 끔', JSON.stringify(r.flow) + ' ' + r.tog);
    ok('끔 — 따라 말하기는 정해진 시간 그대로(말 듣기 0번) · 마이크는 [내 목소리 녹음] 을 눌렀을 때 한 번', r.fol === 0 && r.gum === 1, JSON.stringify({ fol: r.fol, gum: r.gum }));
    ok('녹음 — 기기 안에서만(blob) · 녹음을 올리는 요청 0 (저장소 올리기 0 · Cloudinary 0 · logs 0)', r.mine && !net.upload && !net.cloud && !net.writes.some(x => /^logs /.test(x)), JSON.stringify({ up: net.upload, cl: net.cloud }));
    net.writes.length = 0;
    r = await page.evaluate(async () => {
      for (let k = 0; k < 6; k++) {
        const t0 = Date.now();
        while (!(_rsS && (_rsS.finished || RS_STEPS[_rsS.step] === 'rec')) && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 40));
        if (_rsS.finished) break;
        rsNextSent();
      }
      await new Promise(r => setTimeout(r, 300));
      return { fin: !!(_rsS && _rsS.finished), body: document.getElementById('rs-body').innerText, signs: _rsCur.P.pack.sents.length };
    });
    const w5 = net.writes.filter(x => /^read_progress /.test(x));
    ok('6문장을 다 하면 섀도잉 완료 · read_progress 쓰기 1건(shadow true · 6문장)', r.fin && /오늘 섀도잉 끝/.test(r.body) && w5.length === 1 && /"shadow":true/.test(w5[0]) && /"shadowN":6/.test(w5[0]), JSON.stringify(w5));
    const clipSigns = net.signPaths.filter(p => /\/clips\//.test(p));
    ok('조각 음원은 그날 쓸 6개만 서명 주소를 받는다', new Set(clipSigns).size === 6, JSON.stringify([...new Set(clipSigns)]));
    card = await page.evaluate(async () => { rsClose(); await new Promise(r => setTimeout(r, 400)); return (document.getElementById('rs-card') || {}).innerText || ''; });
    ok("카드 — 청독 · 섀도잉 했어요 · 이번 주 1 / 5일 · [한 챕터 덜/더] 없음(오늘 범위가 정해짐)", /청독 했어요/.test(card) && /섀도잉 했어요/.test(card) && /1 \/ 5일/.test(card) && !/한 챕터 더/.test(card), card.replace(/\s+/g, ' ').slice(0, 200));

    // ── [6] 탭을 옮기면 소리가 멈춘다 ──
    console.log('\n[6] 탭 옮기기 · 마이크 없음 · 마지막 날');
    r = await page.evaluate(async () => {
      await rsOpen('rs-s1', 'listen'); rsRestart(); await rsPlay();
      await new Promise(r => setTimeout(r, 300));
      const before = !document.getElementById('rs-audio').paused;
      swStuTab('st-vocab');
      await new Promise(r => setTimeout(r, 200));
      const after = document.getElementById('rs-audio').paused;
      rsClose(); swStuTab('st-home');
      return { before, after };
    });
    ok('재생 중에 탭을 옮기면 소리가 멈춘다 (stopAllStudentMedia → rsStopAll)', r.before && r.after, JSON.stringify(r));
    await ctx.close();

    // 마이크를 쓸 수 없는 기기
    {
      D.read_progress = [];
      const o = await open({ role: 'student', sid: 'rs-s1' }, null, { noMic: true });
      const rr = await o.page.evaluate(async () => {
        window.__rsTimeScale = 0.02;
        localStorage.setItem('pp_rs_auto', '0');
        await new Promise(r => setTimeout(r, 300));
        await rsOpen('rs-s1', 'shadow');
        const t0 = Date.now();
        while (!(_rsS && RS_STEPS[_rsS.step] === 'rec') && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50));
        await rsRecord();
        const ui = document.getElementById('rs-body').innerText;
        const b = [...document.querySelectorAll('#rs-body button')].find(x => /녹음 없이 다음 문장/.test(x.textContent));
        if (b) b.click();
        await new Promise(r => setTimeout(r, 100));
        const i = _rsS.i; rsClose();
        return { ui, i };
      });
      ok("끔 · 마이크가 없으면 안내 한 줄과 [녹음 없이 다음 문장] → 다음 문장으로", /마이크를 쓸 수 없어요/.test(rr.ui) && /녹음 없이 다음 문장/.test(rr.ui) && rr.i === 1, JSON.stringify(rr));
      // 켬 · 마이크 거절 — 안내 한 줄, 녹음 단계 없이 6문장 끝까지, 쓰기 한 번
      net.writes.length = 0;
      const nm = await o.page.evaluate(async () => {
        localStorage.removeItem('pp_rs_auto'); window.__gum.n = 0;
        await rsOpen('rs-s1', 'shadow');
        const texts = new Set(); const t0 = Date.now();
        while (!(_rsS && _rsS.finished) && Date.now() - t0 < 40000) { texts.add(document.getElementById('rs-body').innerText); await new Promise(r => setTimeout(r, 40)); }
        const out = { fin: !!(_rsS && _rsS.finished), log: _rsS.log.join(), gum: window.__gum.n, note: [...texts].some(t => t.includes('마이크를 쓸 수 없어서 녹음 없이 해요.')) };
        rsClose(); return out;
      });
      const wnm = net.writes.filter(x => /^read_progress /.test(x));
      ok("켬 · 마이크 거절 — '마이크를 쓸 수 없어서 녹음 없이 해요.' · 녹음 단계 없이 6문장 끝 · 쓰기 한 번(shadow true · 6)",
        nm.fin && nm.note && nm.gum === 1 && !/:rec/.test(nm.log) && (nm.log.match(/:skip/g) || []).length === 6 && wnm.length === 1 && /"shadow":true/.test(wnm[0]) && /"shadowN":6/.test(wnm[0]), JSON.stringify(nm).slice(0, 200));
      // 마지막 날 · 다음 책 없음
      const last = await o.page.evaluate(async () => {
        const st = await _rsLoad('rs-s1');
        st.prog = [{ id: 'x', date: ppShiftDate(ppToday(), -1), pack: 'rs-pack-1', from: 1, to: 3, listen: true, shadow: true, shadowN: 6 }];
        rsHomeHook('rs-s1'); await new Promise(r => setTimeout(r, 200));
        const a = (document.getElementById('rs-card') || {}).innerText || '';
        st.prog.push({ id: 'y', date: ppToday(), pack: 'rs-pack-1', from: 4, to: 4, listen: true, shadow: true, shadowN: 2 });
        rsHomeHook('rs-s1'); await new Promise(r => setTimeout(r, 200));
        const b = (document.getElementById('rs-card') || {}).innerText || '';
        st.prog = st.prog.map(x => Object.assign({}, x, { date: ppShiftDate(x.date, -1) }));
        rsHomeHook('rs-s1'); await new Promise(r => setTimeout(r, 200));
        const c = (document.getElementById('rs-card') || {}).innerText || '';
        return { a, b, c };
      });
      ok("마지막 날 — 'Ch.4' · '오늘 분량이 이 책의 마지막이에요.' · 다 한 뒤 '다음 책을 기다리는 중이에요.' · 다음 날도",
        /Ch\.4,/.test(last.a) && /이 책의 마지막이에요/.test(last.a) && /다음 책을 기다리는 중이에요/.test(last.b) && /다음 책을 기다리는 중이에요/.test(last.c), JSON.stringify(last).slice(0, 300));
      await o.ctx.close();
    }

    // ── [7] 선생님 화면 — 리딩로그 아래 ──
    console.log('\n[7] 선생님 화면');
    D.read_progress = [
      { id: 'rs-s1|' + shift(today, -1) + '|' + PK, sid: 'rs-s1', data: { date: shift(today, -1), pack: PK, no: 3, from: 1, to: 3, listen: true, shadow: true, shadowN: 6 } },
      { id: 'rs-s1|' + today + '|' + PK, sid: 'rs-s1', data: { date: today, pack: PK, no: 3, from: 4, to: 4, listen: true, shadow: false, shadowN: 2 } },
    ];
    {
      const o = await open({ role: 'teacher' }, { width: 1440, height: 900 });
      const t = await o.page.evaluate(async () => {
        const out = {};
        for (const sid of ['rs-s1', 'rs-s2']) {
          renderSpRdlog(sid);
          const before = document.getElementById('sp-rdlog').innerHTML;
          await new Promise(r => setTimeout(r, 600));
          const box = document.querySelector('#sp-rdlog .rs-tlog');
          out[sid] = { same: before === document.getElementById('sp-rdlog').innerHTML, box: box ? box.innerText.replace(/\s+/g, ' ') : '' };
        }
        out.wn = PP_WHATSNEW.some(x => /청독과 섀도잉/.test(x.title));
        return out;
      });
      ok("기록이 있는 학생 — 리딩로그 아래 '청독과 섀도잉' 목록(날짜 · 3권 Ch.1~3 · 했어요 · 6문장)", /청독과 섀도잉/.test(t['rs-s1'].box) && /3권 Ch\.1~3/.test(t['rs-s1'].box) && /6문장/.test(t['rs-s1'].box) && /3권 Ch\.4/.test(t['rs-s1'].box), t['rs-s1'].box);
      ok('기록이 없는 학생 — 리딩로그가 바꾸기 전과 같다', t['rs-s2'].same && !t['rs-s2'].box, JSON.stringify(t['rs-s2']));
      ok("PP_WHATSNEW 에 한 줄 — 표가 있는 서버에서만 더한다", t.wn, '');
      await o.ctx.close();
      MODE = 'missing';
      const o2 = await open({ role: 'teacher' }, { width: 1440, height: 900 });
      const t2 = await o2.page.evaluate(async () => { renderSpRdlog('rs-s1'); const b = document.getElementById('sp-rdlog').innerHTML; await new Promise(r => setTimeout(r, 600)); return { same: b === document.getElementById('sp-rdlog').innerHTML, wn: PP_WHATSNEW.some(x => /청독과 섀도잉/.test(x.title)) }; });
      ok('표가 없는 서버 — 선생님 리딩로그 그대로 · 새 기능 줄도 없다(누구에게도 보이지 않음)', t2.same && !t2.wn, JSON.stringify(t2));
      await o2.ctx.close();
      MODE = 'ok';
    }

    // ── [8] 화면 — 320 · 390 · 1440 ──
    console.log('\n[8] 화면 — 넘치지 않는다');
    D.read_progress = [];
    for (const w of [320, 390, 1440]) {
      const o = await open({ role: 'student', sid: 'rs-s1' }, { width: w, height: 800 });
      const m = await o.page.evaluate(async w => {
        renderStudentHome('rs-s1'); await new Promise(r => setTimeout(r, 600));
        const over = sel => { const el = document.querySelector(sel); if (!el) return 'none'; const bad = [...el.querySelectorAll('*')].filter(x => { const r = x.getBoundingClientRect(); return r.width && (r.right > window.innerWidth + 1 || r.left < -1); }); return bad.length ? bad.slice(0, 3).map(x => x.className || x.tagName).join(',') : ''; };
        const res = { card: over('#rs-card'), docW: document.documentElement.scrollWidth <= w + 1 };
        await rsOpen('rs-s1', 'listen'); await new Promise(r => setTimeout(r, 200)); res.listen = over('#m-rs .mdl');
        const small = () => [...document.querySelectorAll('#rs-body button')].filter(x => { const r = x.getBoundingClientRect(); return r.width && r.height < 44; }).map(x => x.textContent.trim() + ':' + Math.round(x.getBoundingClientRect().height));
        window.__rsTimeScale = 0.02; window._rsLevel = () => 0.005;
        await rsOpen('rs-s1', 'shadow'); await new Promise(r => setTimeout(r, 300)); res.shadow = over('#m-rs .mdl'); res.small = small();
        const t0 = Date.now(); while (!(_rsS && RS_STEPS[_rsS.step] === 'rec' && _rsS.phase === 'wait') && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 30));
        res.rec = over('#m-rs .mdl'); res.small = res.small.concat(small());
        rsClose();
        return res;
      }, w);
      ok(w + 'px — 카드 · 청독 · 섀도잉(따라 하기 · 녹음 기다림) 화면이 넘치지 않는다 · 섀도잉 단추는 모두 44px 이상', m.card === '' && m.listen === '' && m.shadow === '' && m.rec === '' && m.docW && !m.small.length, JSON.stringify(m));
      await o.ctx.close();
    }

    // ── [10] 질문 (feat/read-quiz) ──
    console.log('\n[10] 질문 — qs 없는 묶음은 메인과 같다 · 고르기 · 채점 · 넘어가기');
    // (가) qs 가 없는 묶음 — 메인의 함수와 그린 결과를 견준다
    D.read_progress = [];
    {
      const o = await open({ role: 'student', sid: 'rs-s1' });
      const cmp = await o.page.evaluate(async OLD => {
        const old = new Function(OLD + '\n;return {card:_rsCardHtml, plan:rsPlan, week:rsWeek, home:c=>{_rsCur=c;_rsHome();return document.getElementById("rs-body").innerHTML;}};')();
        const st = await _rsLoad('rs-s1');
        const T0 = ppToday(), y = ppShiftDate(T0, -1), y2 = ppShiftDate(T0, -2);
        const cases = [
          [],
          [{ id: 'a', date: y, pack: 'rs-pack-1', from: 1, to: 3, listen: true, shadow: false, shadowN: 0 }],
          [{ id: 'a', date: y, pack: 'rs-pack-1', from: 1, to: 3, listen: false, shadow: true, shadowN: 6 }],
          [{ id: 'a', date: y2, pack: 'rs-pack-1', from: 1, to: 2, listen: true, shadow: true, shadowN: 4 }, { id: 'b', date: T0, pack: 'rs-pack-1', from: 3, to: 3, listen: true, shadow: true, shadowN: 2 }],
          [{ id: 'a', date: y, pack: 'rs-pack-1', from: 1, to: 3, listen: true, shadow: true, shadowN: 6 }, { id: 'b', date: T0, pack: 'rs-pack-1', from: 4, to: 4, listen: true, shadow: true, shadowN: 2 }],
          [{ id: 'a', date: y, pack: 'rs-pack-1', from: 1, to: 4, listen: true, shadow: true, shadowN: 6 }],
        ];
        const keep = st.prog; const diff = [];
        await rsOpen('rs-s1');
        cases.forEach((pr, i) => {
          st.prog = pr;
          const oP = old.plan(st), nP = rsPlan(st);
          const pick = o => JSON.stringify(Object.keys(oP).reduce((m, k) => (m[k] = o[k], m), {}));
          if (old.card(st) !== _rsCardHtml(st)) diff.push(i + ' card');
          if (pick(oP) !== pick(nP)) diff.push(i + ' plan');
          if (JSON.stringify(old.week(st)) !== JSON.stringify(rsWeek(st))) diff.push(i + ' week');
          const oh = old.home({ sid: 'rs-s1', st, P: oP });
          _rsCur = { sid: 'rs-s1', st, P: nP }; _rsHome();
          if (oh !== document.getElementById('rs-body').innerHTML) diff.push(i + ' home');
          if (nP.hasQ || /질문/.test(_rsCardHtml(st))) diff.push(i + ' q');
        });
        st.prog = keep; rsClose();
        return { n: cases.length, diff };
      }, OLD_RS);
      ok('qs 없는 묶음 — 카드 · 첫 화면 · 넘어가기(rsPlan) · 이번 주 동그라미가 메인 함수와 한 글자도 같다 (경우 6가지 · 셋째 알약 · [질문] 없음)', cmp.diff.length === 0, JSON.stringify(cmp));
      await o.ctx.close();
    }
    {
      D.read_progress = [{ id: 'rs-s1|' + today + '|' + PK, sid: 'rs-s1', data: { date: today, pack: PK, no: 3, from: 1, to: 3, listen: true, shadow: true, shadowN: 6 } }];
      const o = await open({ role: 'teacher' }, { width: 1440, height: 900 });
      const t = await o.page.evaluate(async OLD => {
        const old = new Function(OLD + '\n;return {tlog:rsTeacherLog};')();
        renderSpRdlog('rs-s1'); await new Promise(r => setTimeout(r, 700));
        const a = (document.querySelector('#sp-rdlog .rs-tlog') || {}).outerHTML || '';
        document.querySelector('#sp-rdlog .rs-tlog')?.remove();
        await old.tlog('rs-s1');
        const b = (document.querySelector('#sp-rdlog .rs-tlog') || {}).outerHTML || '';
        return { same: a && a === b, q: /질문/.test(a) };
      }, OLD_RS);
      ok("qs 없는 기록 — 선생님 표가 메인 함수와 같다 · '질문' 열 없음", t.same && !t.q, JSON.stringify(t));
      await o.ctx.close();
    }

    // (나) 질문이 있는 묶음
    D.read_packs = [{ id: PK, data: PACKQ }];
    D.read_progress = [];
    {
      const { ctx, page } = await open({ role: 'student', sid: 'rs-s1' });
      const pk = await page.evaluate(async () => {
        const st = await _rsLoad('rs-s1'); const p = st.packs[0];
        const cnt = (chs, seed) => { const l = rsPickQs(p, chs, seed || 'x', []); return chs.map(c => l.filter(q => q.c === +c.n).length); };
        const ordOk = l => l.every((q, i) => !i || l[i - 1].c <= q.c);
        const l3 = rsPickQs(p, p.ch.slice(0, 3), 's1', []);
        const orig = Object.fromEntries(p.qs.map(q => [q.id, q]));
        const ansOk = l3.every(q => q.opts[q.ans] === orig[q.id].opts[orig[q.id].ans] && q.opts.length === 4);
        return { valid: _rsQs(p).length, c3: cnt(p.ch.slice(0, 3)), c1: cnt(p.ch.slice(0, 1)), c23: cnt(p.ch.slice(1, 3)), c2: cnt(p.ch.slice(1, 2)),
          ord: ordOk(l3), ansOk, need4: Math.ceil(4 * RS_QUIZ_PASS), need10: Math.ceil(10 * RS_QUIZ_PASS),
          same: JSON.stringify(rsPickQs(p, p.ch.slice(0, 3), 's1', [])) === JSON.stringify(l3), other: JSON.stringify(rsPickQs(p, p.ch.slice(0, 3), 's2', [])) !== JSON.stringify(l3),
          has: [rsHasQs(p, 1, 3), rsHasQs(p, 2, 2)] };
      });
      ok('꼴이 틀린 질문 줄(q 없음 · 보기 1개 · 정답 자리 밖 · 없는 챕터)은 버린다 — 34개', pk.valid === 34, String(pk.valid));
      ok('챕터마다 고르게 — 세 챕터 4·3·3 · 한 챕터 10 · 질문 4개 챕터가 낀 두 챕터 4+6 · 4개뿐인 범위는 4문항(통과 4개, ceil(3.2))',
        pk.c3.join() === '4,3,3' && pk.c1.join() === '10' && pk.c23.join() === '4,6' && pk.c2.join() === '4' && pk.need4 === 4 && pk.need10 === 8, JSON.stringify(pk));
      ok('내는 차례는 챕터 차례 · 보기를 섞어도 정답 글이 같다 · 같은 씨앗이면 같은 차례, 다른 씨앗이면 다르다', pk.ord && pk.ansOk && pk.same && pk.other, JSON.stringify({ ord: pk.ord, ans: pk.ansOk, same: pk.same, other: pk.other }));

      // 청독 전의 [질문]
      const pre = await page.evaluate(async () => {
        renderStudentHome('rs-s1'); await new Promise(r => setTimeout(r, 700));
        const card = document.getElementById('rs-card');
        const btn = [...card.querySelectorAll('button')].find(b => b.textContent === '질문');
        const calls = []; const o = window.toast; window.toast = m => { calls.push(m); return o(m); };
        btn.click(); await new Promise(r => setTimeout(r, 400));
        window.toast = o;
        const m = document.getElementById('m-rs');
        return { text: card.innerText.replace(/\s+/g, ' '), dim: btn.classList.contains('rs-dim'), open: !!(m && m.classList.contains('open') && m.style.display !== 'none'), calls };
      });
      ok("청독 전 — 카드에 '질문 아직' · [질문] 이 흐리고, 누르면 '청독을 먼저 해요' 알림만(화면은 그대로)", /질문 아직/.test(pre.text) && pre.dim && !pre.open && pre.calls.join() === '청독을 먼저 해요', JSON.stringify(pre));

      // 청독을 끝내면 열린다 — 같은 시도는 같은 질문 · 같은 보기 차례, 닫으면 고른 답은 버린다
      net.writes.length = 0;
      const same = await page.evaluate(async () => {
        await rsOpen('rs-s1', 'listen'); await rsListenDone(); await new Promise(r => setTimeout(r, 200)); rsClose();
        await new Promise(r => setTimeout(r, 400));
        const btn = [...document.querySelectorAll('#rs-card button')].find(b => b.textContent === '질문');
        const dim = btn.classList.contains('rs-dim');
        btn.click(); await new Promise(r => setTimeout(r, 300));
        const snap = () => _rsQz.list.map(x => x.id + ':' + x.opts.join('/')).join('|');
        const a = snap();
        document.querySelectorAll('#rs-body .rs-qo')[1].click();
        const nextOn = !([...document.querySelectorAll('#rs-body .rs-ctl button')].find(b => b.textContent === '다음') || {}).disabled;
        rsClose(); const gone = _rsQz === null;
        await rsOpen('rs-s1', 'quiz');
        const b = snap();
        const fresh = _rsQz.i === 0 && _rsQz.pick.every(p => p < 0);
        const nextOff = !!([...document.querySelectorAll('#rs-body .rs-ctl button')].find(b => b.textContent === '다음') || {}).disabled;
        // 정답 표시가 DOM 에 없다 — 보기 단추의 속성 · 클래스가 모두 같다 (onclick 의 자리 번호만 다르다)
        const sig = [...document.querySelectorAll('#rs-body .rs-qo')].map(x => x.getAttributeNames().map(n => n + '=' + (n === 'onclick' ? x.getAttribute(n).replace(/\d+/, '#') : x.getAttribute(n))).join(' '));
        const html = document.getElementById('m-rs').outerHTML;
        const ls = Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k)).join(' ');
        // 우리말로 보기 — 그 질문만, 다음 질문에서는 다시 가려진다
        const koBtn = [...document.querySelectorAll('#rs-body button')].find(x => x.textContent === '우리말로 보기');
        koBtn && koBtn.click();
        const ko1 = !!document.querySelector('#rs-body .rs-qko') && /지어낸 우리말/.test(document.getElementById('rs-body').innerText);
        document.querySelectorAll('#rs-body .rs-qo')[0].click(); rsQuizMove(1);
        const ko2 = !document.querySelector('#rs-body .rs-qko');
        const head = document.querySelector('#rs-body .rs-sh-h').textContent;
        const qSize = parseFloat(getComputedStyle(document.querySelector('#rs-body .rs-qq')).fontSize);
        rsClose();
        return { dim, a, b, gone, fresh, nextOn, nextOff, sig: [...new Set(sig)], ansAttr: /data-ans|correct|data-ok/.test(html), lsQ: /q\d-\d/.test(ls), ko1, ko2, head, qSize };
      });
      const w0 = net.writes.filter(x => /^read_progress /.test(x));
      ok('청독을 끝내면 [질문] 이 눌린다 (청독 기록 한 번)', !same.dim && w0.length === 1 && /"listen":true/.test(w0[0]), JSON.stringify(w0.map(x => x.slice(0, 100))));
      ok('같은 시도를 닫았다 열면 같은 질문 · 같은 보기 차례 · 처음부터(고른 답은 버림)', same.a === same.b && same.gone && same.fresh, JSON.stringify({ gone: same.gone, fresh: same.fresh }));
      ok('고르기 전에는 [다음] 이 눌리지 않고, 고르면 눌린다', same.nextOff && same.nextOn, JSON.stringify({ off: same.nextOff, on: same.nextOn }));
      ok('채점 전 — 보기 단추의 속성 · 클래스가 모두 같다 · 정답 표시 속성 없음 · 기기 저장에 질문 없음', same.sig.length === 1 && !same.ansAttr && !same.lsQ, JSON.stringify(same.sig));
      ok("'2 / 10' · 질문 글 18px 이상 · [우리말로 보기] 는 그 질문만(다음 질문에서는 가려짐)", same.head === '2 / 10' && same.qSize >= 18 && same.ko1 && same.ko2, JSON.stringify({ h: same.head, px: same.qSize, ko1: same.ko1, ko2: same.ko2 }));

      // 7개 맞음 → 70점, 통과 못 함
      net.writes.length = 0;
      const answer = async n => page.evaluate(async n => {
        for (let i = 0; i < _rsQz.list.length; i++) {
          const x = _rsQz.list[i];
          document.querySelectorAll('#rs-body .rs-qo')[i < n ? x.ans : (x.ans + 1) % x.opts.length].click();
          [...document.querySelectorAll('#rs-body .rs-ctl button')].find(b => /^(다음|채점하기)$/.test(b.textContent)).click();
        }
        await new Promise(r => setTimeout(r, 500));
        const wrong = _rsQz.list.slice(n).map(x => ({ q: x.q, right: x.opts[x.ans], mine: x.opts[(x.ans + 1) % x.opts.length], c: x.c }));
        return { body: document.getElementById('rs-body').innerText, wrong, ids: _rsQz.list.map(x => x.id),
          btns: [...document.querySelectorAll('#rs-body button')].map(b => b.textContent) };
      }, n);
      const r7 = await page.evaluate(async () => { await rsOpen('rs-s1', 'quiz'); return true; }) && await answer(7);
      const w7 = net.writes.filter(x => /^read_progress /.test(x));
      ok("7개 맞음 → '7 / 10, 70점. 80점부터 통과예요.' · 틀린 질문과 Ch. 표시만 · 정답 글 없음 · [청독 다시 듣기] [다시 풀기]",
        /7 \/ 10, 70점\. 80점부터 통과예요\./.test(r7.body) && r7.wrong.every(w => r7.body.indexOf(w.q) >= 0 && r7.body.indexOf(w.right) < 0) && /Ch\.\d/.test(r7.body)
        && r7.btns.includes('다시 풀기') && r7.btns.includes('청독 다시 듣기'), r7.body.replace(/\s+/g, ' ').slice(0, 220));
      ok('채점 기록 한 번 — quiz.pass false · tries 1 · first 70 · 틀린 id 3개 · logs 0',
        w7.length === 1 && /"pass":false/.test(w7[0]) && /"tries":1/.test(w7[0]) && /"first":70/.test(w7[0]) && !net.writes.some(x => /^logs /.test(x)), JSON.stringify(w7.map(x => x.slice(0, 300))));
      const card7 = await page.evaluate(async () => { rsClose(); await new Promise(r => setTimeout(r, 400)); return (document.getElementById('rs-card') || {}).innerText || ''; });
      ok("카드 — '질문 70점, 다시'", /질문 70점, 다시/.test(card7), card7.replace(/\s+/g, ' ').slice(0, 160));

      // 다시 풀기 — 앞에 안 나온 질문이 먼저, 8개 맞음 → 통과
      net.writes.length = 0;
      const again = await page.evaluate(async ids0 => {
        await rsOpen('rs-s1', 'quiz');
        const by = {}; _rsQz.list.forEach(x => { (by[x.c] = by[x.c] || []).push(x.id); });
        const st = _rsCur.st; const p = st.packs[0];
        // Ch.1 · Ch.3 은 질문이 넉넉해 모두 새 질문, Ch.2 는 4개뿐이라 앞에 안 나온 1개가 먼저 들어간다
        const unseen2 = p.qs.filter(q => q.c === 2 && ids0.indexOf(q.id) < 0).map(q => q.id);
        return { newOnly13: [...(by[1] || []), ...(by[3] || [])].every(id => ids0.indexOf(id) < 0), has2: unseen2.every(id => (by[2] || []).includes(id)), tryN: _rsQz.tryN, n: _rsQz.list.length };
      }, r7.ids);
      ok('[다시 풀기] — 시도 2 · 그날 앞에 안 나온 질문이 먼저 (모자라면 나온 질문으로 채움)', again.newOnly13 && again.has2 && again.tryN === 2 && again.n === 10, JSON.stringify(again));
      const r8 = await answer(8);
      const w8 = net.writes.filter(x => /^read_progress /.test(x));
      ok("8개 맞음 → '8 / 10, 80점. 통과했어요.' · 틀린 질문에 내 답과 정답 · [다시 풀기] 없음",
        /8 \/ 10, 80점\. 통과했어요\./.test(r8.body) && r8.wrong.every(w => r8.body.indexOf(w.right) >= 0 && r8.body.indexOf(w.mine) >= 0) && !r8.btns.includes('다시 풀기'), r8.body.replace(/\s+/g, ' ').slice(0, 260));
      let row8 = {}; try { row8 = JSON.parse(w8[0] ? w8[0].slice(w8[0].indexOf(' ') + 1) : '{}'); } catch (e) { row8 = { cut: true }; }
      const dq = (D.read_progress.find(x => x.id === 'rs-s1|' + today + '|' + PK) || {}).data || {};
      ok('채점 기록 한 번 — pass true · tries 2 · first 70 · 줄의 listen · shadow · shadowN · from · to 그대로',
        w8.length === 1 && dq.quiz && dq.quiz.pass === true && dq.quiz.tries === 2 && dq.quiz.first === 70 && dq.quiz.pct === 80 && dq.listen === true && dq.shadow === false && dq.shadowN === 0 && dq.from === 1 && dq.to === 3
        && dq.quiz.seen.length >= 10 && dq.quiz.wrong.length === 2, JSON.stringify(dq).slice(0, 300));
      const after = await page.evaluate(async () => {
        rsClose(); await rsOpen('rs-s1', 'quiz');
        const body = document.getElementById('rs-body').innerText;
        const btns = [...document.querySelectorAll('#rs-body button')].map(b => b.textContent);
        rsClose(); await new Promise(r => setTimeout(r, 400));
        return { body, btns, card: (document.getElementById('rs-card') || {}).innerText || '' };
      });
      ok("통과한 뒤 [질문] → 결과만('80점. 통과했어요.', [다시 풀기] 없음) · 카드 '질문 80점 통과'", /80점\. 통과했어요\./.test(after.body) && !after.btns.includes('다시 풀기') && /질문 80점 통과/.test(after.card), JSON.stringify(after).slice(0, 260));

      // 넘어가기 · 이번 주 동그라미 · 마지막 범위
      const fl = await page.evaluate(async () => {
        const st = await _rsLoad('rs-s1'); const keep = st.prog;
        const T0 = ppToday(), y = ppShiftDate(T0, -1);
        const row = (d, f, t, o) => Object.assign({ id: d + f, date: d, pack: 'rs-pack-1', from: f, to: t, listen: true, shadow: true, shadowN: 6 }, o || {});
        const out = {};
        st.prog = [row(y, 1, 3, { quiz: { n: 10, ok: 6, pct: 60, pass: false, tries: 1, first: 60 } })];
        let P = rsPlan(st); out.failFrom = P.from; out.failLine = /지난번 질문을 통과하지 못해서 같은 곳부터 다시 해요\./.test(_rsCardHtml(st));
        await rsOpen('rs-s1'); out.homeLine = /지난번 질문을 통과하지 못해서/.test(document.getElementById('rs-body').innerText); rsClose();
        st.prog = [row(y, 1, 3, { quiz: { n: 10, ok: 9, pct: 90, pass: true, tries: 1, first: 90 } })];
        P = rsPlan(st); out.passFrom = P.from; out.passLine = /지난번 질문을/.test(_rsCardHtml(st));
        st.prog = [row(T0, 1, 3)]; out.dotOff = rsWeek(st).n;
        st.prog = [row(T0, 1, 3, { quiz: { n: 10, ok: 8, pct: 80, pass: true, tries: 1, first: 80 } })]; out.dotOn = rsWeek(st).n;
        st.prog = [row(y, 1, 3, { quiz: { pass: true, n: 10, ok: 10, pct: 100, tries: 1, first: 100 } }), row(T0, 4, 4)];
        out.lastNoPass = /다음 책을 기다리는 중이에요/.test(_rsCardHtml(st));
        st.prog = [row(ppShiftDate(T0, -2), 1, 3, { quiz: { pass: true, n: 10, ok: 10, pct: 100, tries: 1, first: 100 } }), row(y, 4, 4, { quiz: { pass: false, n: 10, ok: 5, pct: 50, tries: 1, first: 50 } })];
        P = rsPlan(st); out.lastFail = { wait: !!P.wait, from: P.from };
        st.prog = [row(ppShiftDate(T0, -2), 1, 3, { quiz: { pass: true, n: 10, ok: 10, pct: 100, tries: 1, first: 100 } }), row(y, 4, 4, { quiz: { pass: true, n: 10, ok: 9, pct: 90, tries: 1, first: 90 } })];
        P = rsPlan(st); out.lastPass = !!P.wait;
        st.prog = keep;
        return out;
      });
      ok("넘어가기 — 어제 청독은 했고 질문 통과 못 함 → 오늘도 Ch.1 부터 · 카드와 첫 화면에 '지난번 질문을 통과하지 못해서 같은 곳부터 다시 해요.'",
        fl.failFrom === 0 && fl.failLine && fl.homeLine, JSON.stringify(fl));
      ok('넘어가기 — 어제 통과 → 다음 챕터(Ch.4)부터 · 그 줄 없음', fl.passFrom === 3 && !fl.passLine, JSON.stringify(fl));
      ok('이번 주 동그라미 — 질문 있는 범위에서 청독 · 섀도잉만 한 날은 꺼짐, 통과하면 켜짐', fl.dotOff === 0 && fl.dotOn === 1, JSON.stringify({ off: fl.dotOff, on: fl.dotOn }));
      ok("책의 마지막 범위 — 통과 전에는 '다음 책을 기다리는 중' 이 아니고, 통과 못 한 다음 날은 Ch.4 다시, 통과하면 기다림", !fl.lastNoPass && !fl.lastFail.wait && fl.lastFail.from === 3 && fl.lastPass, JSON.stringify(fl));

      // 범위 전체가 4문항 — 3개 맞음은 통과 못 함(ceil(3.2)=4)
      net.writes.length = 0;
      const r4 = await page.evaluate(async () => {
        const st = await _rsLoad('rs-s1'); const keep = st.prog;
        st.prog = [{ id: 'z', date: ppToday(), pack: 'rs-pack-1', from: 2, to: 2, listen: true, shadow: false, shadowN: 0 }];
        await rsOpen('rs-s1', 'quiz');
        const n = _rsQz.list.length;
        for (let i = 0; i < n; i++) { const x = _rsQz.list[i]; rsQuizPick(i < 3 ? x.ans : (x.ans + 1) % 4); if (i < n - 1) rsQuizMove(1); }
        await rsQuizGrade();
        const body = document.getElementById('rs-body').innerText;
        rsClose(); st.prog = keep;
        return { n, body };
      });
      ok("범위에 질문이 4개뿐 → 4문항 · 3개 맞음은 '3 / 4, 75점. 80점부터 통과예요.'", r4.n === 4 && /3 \/ 4, 75점\. 80점부터 통과예요\./.test(r4.body), r4.body.replace(/\s+/g, ' ').slice(0, 120));

      // 저장 실패 — 결과 그대로 · [다시 저장] → 같은 값으로 한 번 더
      const sv = await page.evaluate(async () => {
        const st = await _rsLoad('rs-s1'); const keep = st.prog;
        st.prog = [{ id: 'z2', date: ppToday(), pack: 'rs-pack-1', from: 1, to: 1, listen: true, shadow: false, shadowN: 0 }];
        await rsOpen('rs-s1', 'quiz');
        const o = window.supaUpsert; let calls = []; let fail = true;
        window.supaUpsert = async (t, id, row) => { calls.push(JSON.stringify(row.quiz)); if (fail) throw new Error('down'); return true; };
        for (let i = 0; i < _rsQz.list.length; i++) { const x = _rsQz.list[i]; rsQuizPick(x.ans); if (i < _rsQz.list.length - 1) rsQuizMove(1); }
        await rsQuizGrade();
        const b1 = document.getElementById('rs-body').innerText;
        fail = false;
        [...document.querySelectorAll('#rs-body button')].find(b => b.textContent === '다시 저장').click();
        await new Promise(r => setTimeout(r, 300));
        const b2 = document.getElementById('rs-body').innerText;
        window.supaUpsert = o; rsClose(); st.prog = keep;
        return { b1, b2, calls };
      });
      ok('저장 실패 — 결과 화면 그대로 · [다시 저장] → 같은 값으로 한 번 더 · 저장되면 단추가 사라진다',
        /10 \/ 10, 100점\. 통과했어요\./.test(sv.b1) && /다시 저장/.test(sv.b1) && sv.calls.length === 2 && sv.calls[0] === sv.calls[1] && !/다시 저장/.test(sv.b2), JSON.stringify(sv).slice(0, 300));

      // 체험 모드 — 카드 없음 · 요청 없음
      const sb = await page.evaluate(async () => {
        const o = window.ppSandbox; window.ppSandbox = () => true;
        document.getElementById('rs-card')?.remove();
        await rsHomeHook('rs-s1'); await rsOpen('rs-s1', 'quiz'); await new Promise(r => setTimeout(r, 300));
        const m = document.getElementById('m-rs');
        const out = { card: !!document.getElementById('rs-card'), open: !!(m && m.classList.contains('open') && m.style.display !== 'none') };   // closeM 은 display 만 끈다
        window.ppSandbox = o;
        return out;
      });
      ok('체험 모드 — 카드 없음 · 질문 화면도 열리지 않는다', !sb.card && !sb.open, JSON.stringify(sb));
      await ctx.close();
    }

    // (다) 화면 — 320 · 390 · 1440 에서 질문 화면 · 결과 화면
    for (const w of [320, 390, 1440]) {
      D.read_progress = [{ id: 'rs-s1|' + today + '|' + PK, sid: 'rs-s1', data: { date: today, pack: PK, no: 3, from: 1, to: 3, listen: true, shadow: true, shadowN: 6 } }];
      const o = await open({ role: 'student', sid: 'rs-s1' }, { width: w, height: 800 });
      const m = await o.page.evaluate(async () => {
        const over = sel => { const el = document.querySelector(sel); if (!el) return 'none'; const bad = [...el.querySelectorAll('*')].filter(x => { const r = x.getBoundingClientRect(); return r.width && (r.right > window.innerWidth + 1 || r.left < -1); }); return bad.length ? bad.slice(0, 3).map(x => x.className || x.tagName).join(',') : ''; };
        renderStudentHome('rs-s1'); await new Promise(r => setTimeout(r, 700));
        const res = { card: over('#rs-card') };
        await rsOpen('rs-s1', 'quiz'); await new Promise(r => setTimeout(r, 200));
        res.quiz = over('#m-rs .mdl');
        res.small = [...document.querySelectorAll('#rs-body .rs-qo')].filter(b => b.getBoundingClientRect().height < 44).length;
        res.nOpt = document.querySelectorAll('#rs-body .rs-qo').length;
        for (let i = 0; i < _rsQz.list.length; i++) { const x = _rsQz.list[i]; rsQuizPick(i < 5 ? x.ans : (x.ans + 1) % 4); if (i < _rsQz.list.length - 1) rsQuizMove(1); }
        await rsQuizGrade(); await new Promise(r => setTimeout(r, 200));
        res.result = over('#m-rs .mdl');
        res.docW = document.documentElement.scrollWidth <= window.innerWidth + 1;
        rsClose();
        return res;
      });
      ok(w + 'px — 카드 · 질문 화면 · 결과 화면이 넘치지 않는다 · 44px 미만 보기 단추 0', m.card === '' && m.quiz === '' && m.result === '' && m.small === 0 && m.nOpt === 4 && m.docW, JSON.stringify(m));
      await o.ctx.close();
    }

    // (라) 선생님 표 · 새 기능 줄
    D.read_progress = [
      { id: 'rs-s1|' + shift(today, -1) + '|' + PK, sid: 'rs-s1', data: { date: shift(today, -1), pack: PK, no: 3, from: 1, to: 3, listen: true, shadow: true, shadowN: 6, quiz: { n: 10, ok: 6, pct: 60, pass: false, tries: 1, first: 60 } } },
      { id: 'rs-s1|' + today + '|' + PK, sid: 'rs-s1', data: { date: today, pack: PK, no: 3, from: 1, to: 3, listen: true, shadow: true, shadowN: 6, quiz: { n: 10, ok: 8, pct: 80, pass: true, tries: 2, first: 70 } } },
      { id: 'rs-s2|' + today + '|' + PK, sid: 'rs-s2', data: { date: today, pack: PK, no: 3, from: 1, to: 2, listen: true, shadow: false, shadowN: 0 } },
    ];
    {
      const o = await open({ role: 'teacher' }, { width: 1440, height: 900 });
      const t = await o.page.evaluate(async () => {
        const out = {};
        for (const sid of ['rs-s1', 'rs-s2']) { renderSpRdlog(sid); await new Promise(r => setTimeout(r, 700)); const b = document.querySelector('#sp-rdlog .rs-tlog'); out[sid] = b ? b.innerText.replace(/\s+/g, ' ') : ''; out[sid + 'th'] = b ? [...b.querySelectorAll('th')].map(x => x.textContent) : []; }
        out.wn = PP_WHATSNEW.filter(x => /질문 10개가 생겼어요/.test(x.title)).length;
        out.sh = PP_WHATSNEW.filter(x => x.title === '섀도잉이 보고 두 번, 가리고 두 번으로 줄었어요. 녹음은 단추 없이 말하면 바로 시작해요.' && x.where === '학생 화면 → 오늘').length;
        out.wnOld = PP_WHATSNEW.some(x => /학생 화면에 청독과 섀도잉이 생겼어요/.test(x.title));
        out.bk = PP_WHATSNEW.some(x => /^다른 교재 찾기/.test(x.title));
        return out;
      });
      ok("선생님 표 — '질문' 열 · '80점 (2번, 처음 70점)' · '60점, 통과 못 함'", t['rs-s1th'].includes('질문') && /80점 \(2번, 처음 70점\)/.test(t['rs-s1']) && /60점, 통과 못 함/.test(t['rs-s1']), t['rs-s1']);
      ok('질문 기록이 없는 학생 — 열이 없다(예전 표 그대로)', t['rs-s2th'].length === 4 && !t['rs-s2th'].includes('질문'), JSON.stringify(t['rs-s2th']));
      ok('새 기능 줄 — 표가 답하면 한 줄 · 청독과 섀도잉 줄 · 다른 교재 찾기 줄은 그대로', t.wn === 1 && t.wnOld && t.bk, JSON.stringify({ wn: t.wn, old: t.wnOld, bk: t.bk }));
      ok("새 기능 줄 — '섀도잉이 보고 두 번, 가리고 두 번으로 줄었어요. …' 한 줄 (학생 화면 → 오늘)", t.sh === 1, String(t.sh));
      await o.ctx.close();
      MODE = 'missing';
      const o2 = await open({ role: 'teacher' }, { width: 1440, height: 900 });
      const t2 = await o2.page.evaluate(async () => { renderSpRdlog('rs-s1'); await new Promise(r => setTimeout(r, 600)); return PP_WHATSNEW.some(x => /질문 10개가 생겼어요|섀도잉이 보고 두 번/.test(x.title)); });
      ok('표가 없는 서버(404) — 질문 · 섀도잉 새 기능 줄 없음', !t2, String(t2));
      await o2.ctx.close();
      MODE = 'ok';
    }
    D.read_packs = [{ id: PK, data: PACK }];

    // ── [11] 섀도잉 2번씩 · 말하면 바로 녹음 (feat/shadow-auto) — 마이크는 가짜 장치, 소리 크기는 가짜 값 ──
    console.log('\n[11] 섀도잉 — 말 듣기(순수 함수) · 손대지 않고 끝까지 · 다시 녹음 · 잠깐 멈춤 · 말 없음 · 마이크 없이 · 끔 · 닫기');
    D.read_progress = [];
    // 가짜 소리 크기 — 기다림 · 따라 말하기에 들어오고 from ms 뒤부터 ms 동안 크게, 그 밖에는 조용하게 (page 안에서 돈다)
    const LV = () => {
      window.__speak = { mode: 'talk', from: 60, ms: 200 };
      let base = 0;
      window._rsLevel = () => {
        const S = _rsS, q = 0.005, sp = window.__speak; if (!S) return q;
        if (S.phase === 'wait' || S.phase === 'speak') base = S.phAt;
        if (sp.mode === 'quiet' || ['wait', 'rec', 'speak'].indexOf(S.phase) < 0) return q;
        const el = performance.now() - base;
        return el >= sp.from && el < sp.from + sp.ms ? 0.2 : q;
      };
      window.__until = async (f, ms) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < (ms || 15000)) await new Promise(r => setTimeout(r, 15)); return !!f(); };
      window.__btn = t => [...document.querySelectorAll('#rs-body button')].find(x => x.textContent.trim() === t);
    };
    {
      const o = await open({ role: 'student', sid: 'rs-s1' });
      const pg = o.page;
      await pg.evaluate(LV);
      // (가) 순수 함수
      r = await pg.evaluate(() => {
        const O = { durMs: 1000, maxMs: 1000 * 2 + 3000 };
        const run = (seq, opt) => { let v = null; const ev = []; let t = 0; for (const [lv, ms] of seq) { for (let k = 0; k < ms; k += 50) { const x = rsVadStep(v, lv, 50, opt || O); v = x.state; t += 50; if (x.ev !== 'none') ev.push(x.ev + '@' + t); } } return ev; };
        const Q = 0.005, L = 0.2;
        const F = sp => {
          const dur = 3000, fixed = 3000 * 1.15 + 700, minT = dur * 0.6, maxT = dur * 2 + 2000;
          const opt = { durMs: dur, endMs: 700, endShortMs: 700, maxMs: null };
          let v = null, t = 0;
          while (t < 20000) { t += 50; const lv = sp && t > sp[0] && t <= sp[1] ? L : Q; v = rsVadStep(v, lv, 50, opt).state; if (rsFollowDone(t, v, fixed, minT, maxT)) return t; }
          return -1;
        };
        return {
          steps: RS_STEPS.join(),
          quiet: run([[Q, 10000]]), start: run([[Q, 300], [L, 150]]), start100: run([[Q, 300], [L, 100]]),
          end12: run([[Q, 300], [L, 1000], [Q, 1200]]), end12b: run([[Q, 300], [L, 1000], [Q, 1150]]),
          short: run([[Q, 300], [L, 300], [Q, 1200]], { durMs: 2000 }), short2: run([[Q, 300], [L, 300], [Q, 2000]], { durMs: 2000 }),
          click: run([[Q, 300], [L, 100], [Q, 3000]]),
          noisy: run([[0.06, 3000], [0.1, 500], [0.3, 200]]), quiet01: run([[Q, 300], [0.1, 200]]),
          max: run([[Q, 300], [L, 10000]], { durMs: 1000, maxMs: 5000 }),
          fol: { none: F(null), early: F([300, 1300]), tiny: F([300, 600]), long: F([300, 6000]), huge: F([300, 20000]) },
          vad: Object.keys(RS_VAD).length,
        };
      });
      ok("한 문장의 단계 — 보고 2 · 가리고 2 · 녹음 1 (RS_STEPS)", r.steps === 'see,see,hide,hide,rec', r.steps);
      ok("rsVadStep — 조용함만: start 없음 · 0.15초 큰 소리: start · 0.1초 딱 소리: start 아님", !r.quiet.length && r.start.join() === 'start@450' && !r.start100.length && !r.click.length, JSON.stringify([r.quiet, r.start, r.start100, r.click]));
      ok("rsVadStep — 말한 뒤 1.2초 조용: end (1.15초는 아직)", r.end12.join() === 'start@450,end@2500' && r.end12b.join() === 'start@450', JSON.stringify([r.end12, r.end12b]));
      ok("rsVadStep — 말한 시간이 dur 의 절반이 안 되면 1.2초로는 end 아님 · 2초에 end", r.short.join() === 'start@450' && r.short2.join() === 'start@450,end@2600', JSON.stringify([r.short, r.short2]));
      ok("rsVadStep — 시끄러운 바탕에서는 문턱이 따라 올라간다(0.1 은 말이 아님, 0.3 은 말) · 조용한 바탕에서는 0.1 이 말", r.noisy.length === 1 && /^start@/.test(r.noisy[0]) && +r.noisy[0].split('@')[1] > 3500 && r.quiet01.join() === 'start@450', JSON.stringify([r.noisy, r.quiet01]));
      ok("rsVadStep — 말이 시작된 뒤 dur×2+3초면 그냥 end", r.max.join() === 'start@450,end@5300', JSON.stringify(r.max));
      ok("따라 말하기 — 말 없음: 정해진 시간(4150) · 일찍 끝: 더 빨리(2000) · 아래 한계(1800) · 길게: 더 기다림(6700) · 위 한계(8000)",
        r.fol.none === 4150 && r.fol.early === 2000 && r.fol.tiny === 1800 && r.fol.long === 6700 && r.fol.huge === 8000, JSON.stringify(r.fol));

      // (나) [섀도잉] 한 번 — 아무것도 누르지 않고 6문장 끝까지
      net.writes.length = 0; const up0 = net.upload, cl0 = net.cloud;
      const a = await pg.evaluate(async () => {
        window.__rsTimeScale = 0.02;
        const texts = new Set(), hows = new Set(); const body = () => document.getElementById('rs-body').innerText;
        const mo = new MutationObserver(() => texts.add(body()));
        mo.observe(document.getElementById('m-rs') || document.body, { childList: true, subtree: true, characterData: true });
        await rsOpen('rs-s1', 'shadow');
        mo.observe(document.getElementById('rs-body'), { childList: true, subtree: true, characterData: true });
        const t0 = Date.now();
        while (!(_rsS && _rsS.finished) && Date.now() - t0 < 60000) { texts.add(body()); if (_rsS && _rsS.mineHow) hows.add(_rsS.mineHow); await new Promise(r => setTimeout(r, 20)); }
        mo.disconnect();
        await new Promise(r => setTimeout(r, 300));
        const T = [...texts];
        return { fin: !!(_rsS && _rsS.finished), log: _rsS.log.slice(), gum: window.__gum.n, gc: window.__gum.last, tracks: window.__gum.tracks.map(t => t.readyState), wake: Object.assign({}, window.__wake), fol: _rsS.fol || 0, ac: _rsS.ac, stream: !!_rsS.stream, mine: _rsS.mine,
          see: T.some(t => t.includes('보고 따라 하기 1 / 2')) && T.some(t => t.includes('보고 따라 하기 2 / 2')), hide: T.some(t => t.includes('가리고 따라 하기 1 / 2')) && T.some(t => t.includes('가리고 따라 하기 2 / 2')),
          three: T.filter(t => /\/ 3(?!\d)|세 번/.test(t)).slice(0, 2), note: T.some(t => t.includes('한 문장을 보고 두 번, 가리고 두 번 해요.')),
          recing: T.some(t => t.includes('녹음하는 중')), waitT: T.some(t => t.includes('이제 혼자 말해 보세요')), ab: T.some(t => t.includes('원래 소리') && t.includes('내 목소리')),
          tog: T.some(t => t.includes('말하면 바로 녹음 켬')), done: body(), hows: [...hows].join() };
      });
      const wa = net.writes.filter(x => /^read_progress /.test(x));
      const pat = i => [i + ':see', i + ':see', i + ':hide', i + ':hide', i + ':rec', i + ':start', i + ':orig', i + ':mine'].join();
      ok("머리글 '보고 따라 하기 1 / 2 · 2 / 2' · '가리고 따라 하기 1 / 2 · 2 / 2' · 도움말 '보고 두 번, 가리고 두 번' · '/ 3' · '세 번' 은 어디에도 없다",
        a.see && a.hide && a.note && !a.three.length, JSON.stringify(a.three));
      ok("[섀도잉] 한 번 누른 뒤 손대지 않고 6문장 끝 · 문장마다 보고 2 → 가리고 2 → 기다림 → 말 시작 → 원래 소리 → 내 목소리",
        a.fin && /오늘 섀도잉 끝/.test(a.done) && [0, 1, 2, 3, 4, 5].every(i => a.log.filter(x => x.startsWith(i + ':')).join() === pat(i)), JSON.stringify(a.log).slice(0, 300));
      ok("화면 — '이제 혼자 말해 보세요' → '녹음하는 중' → '원래 소리' · '내 목소리' · [말하면 바로 녹음 켬]", a.waitT && a.recing && a.ab && a.tog, JSON.stringify({ w: a.waitT, r: a.recing, ab: a.ab, tog: a.tog }));
      ok("마이크 — getUserMedia 1번(echoCancellation · noiseSuppression · autoGainControl) · 끝에 track 이 모두 stop · AudioContext 닫음 · 녹음 주소 없음",
        a.gum === 1 && /"echoCancellation":true/.test(a.gc) && /"noiseSuppression":true/.test(a.gc) && /"autoGainControl":true/.test(a.gc) && a.tracks.length >= 1 && a.tracks.every(x => x === 'ended') && a.ac === null && !a.stream && !a.mine,
        JSON.stringify({ gum: a.gum, gc: a.gc, tr: a.tracks, ac: a.ac }));
      ok("따라 말하기가 말을 듣고 넘어간다(켬) · 화면 잠금을 잡았다가 끝에 놓는다", a.fol === 24 && a.wake.req >= 1 && a.wake.live === 0, JSON.stringify({ fol: a.fol, wake: a.wake }));
      ok("내 목소리 — 녹음 덩어리를 decodeAudioData 로 풀어 말한 구간만 튼다(크롬)", a.hows === 'buf', a.hows);
      ok("끝에 read_progress 쓰기 한 번(shadow true · shadowN 6) · 녹음을 올리는 요청 0", wa.length === 1 && /"shadow":true/.test(wa[0]) && /"shadowN":6/.test(wa[0]) && net.upload === up0 && net.cloud === cl0 && !net.writes.some(x => /^logs /.test(x)), JSON.stringify(wa));

      // (다) [다시 녹음] · [잠깐 멈춤] · [이어서] · [그만하기]
      const b = await pg.evaluate(async () => {
        window.__rsTimeScale = 0.02; window.__speak = { mode: 'talk', from: 60, ms: 200 };
        const n0 = window.__gum.tracks.length;
        await rsOpen('rs-s1', 'shadow');
        const out = {};
        out.orig = await __until(() => _rsS && _rsS.i === 0 && (_rsS.phase === 'orig' || _rsS.phase === 'mine'));
        const nRec = () => _rsS.log.filter(x => x === '0:rec').length;
        out.reBtn = !!__btn('다시 녹음'); const r0 = nRec();
        window.__rsTimeScale = 1; window.__speak.ms = 100000;      // 길게 말한다 — '녹음하는 중' 이 이어진다
        __btn('다시 녹음').click();
        out.back = _rsS.phase === 'wait' && !_rsS.mine && nRec() === r0 + 1 && _rsS.i === 0;
        out.rec = await __until(() => _rsS.phase === 'rec', 5000);
        const rec = _rsS.rec; out.recOn = !!rec && rec.state === 'recording';
        __btn('잠깐 멈춤').click();
        out.stopped = !!rec && rec.state === 'inactive' && !_rsS.rec && _rsS.paused;
        const snap = JSON.stringify([_rsS.i, _rsS.step, _rsS.log.length]);
        await new Promise(r => setTimeout(r, 700));
        out.still = snap === JSON.stringify([_rsS.i, _rsS.step, _rsS.log.length]) && !!__btn('이어서') && !_rsS.rec;
        const r1 = nRec();
        __btn('이어서').click();
        out.resume = !_rsS.paused && _rsS.phase === 'wait' && nRec() === r1 + 1;
        __btn('그만하기').click();
        await new Promise(r => setTimeout(r, 200));
        out.stop = { tracks: window.__gum.tracks.slice(n0).map(t => t.readyState), wake: window.__wake.live, s: _rsS };
        return out;
      });
      ok("[다시 녹음](원래 소리 · 내 목소리 동안) → 기다림으로", b.orig && b.reBtn && b.back, JSON.stringify(b));
      ok("[잠깐 멈춤] — 녹음 중에 누르면 녹음기가 멈추고 시간이 가지 않는다 · [이어서] 는 그 단계 처음(기다림)부터", b.rec && b.recOn && b.stopped && b.still && b.resume, JSON.stringify(b));
      ok("[그만하기] — track 이 모두 stop · 화면 잠금 놓음", b.stop.tracks.length >= 1 && b.stop.tracks.every(x => x === 'ended') && b.stop.wake === 0 && b.stop.s === null, JSON.stringify(b.stop));

      // (라) 말이 없을 때 — 6초에 안내 한 줄, 12초에 다음 문장 (배율 0.1)
      net.writes.length = 0;
      const c = await pg.evaluate(async () => {
        window.__rsTimeScale = 0.1; window.__speak = { mode: 'quiet', from: 60, ms: 200 };
        await rsOpen('rs-s1', 'shadow');
        const out = {};
        out.w = await __until(() => _rsS && _rsS.i === 0 && _rsS.phase === 'wait', 20000);
        const tW = performance.now();
        out.hint = await __until(() => document.getElementById('rs-body').innerText.includes('소리가 들리지 않아요. 조금 더 크게 말해 보세요.') || _rsS.i > 0, 5000);
        out.hintI = _rsS.i; out.tH = Math.round(performance.now() - tW);
        out.next = await __until(() => _rsS.i === 1, 5000); out.tN = Math.round(performance.now() - tW);
        out.log0 = _rsS.log.filter(x => x.startsWith('0:')).join();
        window.__speak.mode = 'talk'; window.__rsTimeScale = 0.02;
        out.fin = await __until(() => _rsS.finished, 60000);
        rsClose();
        return out;
      });
      const wc = net.writes.filter(x => /^read_progress /.test(x));
      ok("말이 없으면 6초에 '소리가 들리지 않아요…' 한 줄 · 12초에 녹음 없이 다음 문장 (배율 0.1 → 0.6초 · 1.2초)",
        c.w && c.hint && c.hintI === 0 && c.tH >= 500 && c.tH < 1100 && c.next && c.tN >= 1100 && c.tN < 1900 && c.log0 === '0:see,0:see,0:hide,0:hide,0:rec,0:quiet', JSON.stringify(c));
      ok("말이 없던 문장이 있어도 기록은 남는다(쓰기 한 번 · shadowN 6)", c.fin && wc.length === 1 && /"shadowN":6/.test(wc[0]), JSON.stringify(wc));

      // (마) 닫기 · 질문으로 감 · 탭 옮기기 — track stop · 화면 잠금 놓음
      const d = await pg.evaluate(async () => {
        window.__rsTimeScale = 0.02; window.__speak = { mode: 'talk', from: 60, ms: 200 };
        const res = {};
        for (const how of ['close', 'quiz', 'tab']) {
          const n0 = window.__gum.tracks.length;
          await rsOpen('rs-s1', 'shadow');
          await __until(() => _rsS && _rsS.micSt === 'on' && _rsS.step >= 1);
          const live = window.__gum.tracks.slice(n0).map(t => t.readyState).join();
          const S = _rsS;
          if (how === 'close') rsClose();
          else if (how === 'quiz') { _rsCur.P = Object.assign({}, _rsCur.P, { hasQ: true, listen: true }); rsQuiz(); }
          else swStuTab('st-vocab');
          await new Promise(r => setTimeout(r, 150));
          res[how] = { live, after: window.__gum.tracks.slice(n0).map(t => t.readyState).join(), wake: window.__wake.live, ac: S.ac, stream: !!S.stream };
          rsClose(); swStuTab('st-home');
        }
        return res;
      });
      ok("닫기 · 질문으로 감 · 탭 옮기기 — 켜져 있던 track 이 모두 stop · AudioContext 닫음 · 화면 잠금 놓음",
        ['close', 'quiz', 'tab'].every(k => /live/.test(d[k].live) && !/live/.test(d[k].after) && d[k].wake === 0 && d[k].ac === null && !d[k].stream), JSON.stringify(d));

      // (바) 다른 창으로 갔다 오면 — 가려지면 멈추고, 돌아와도 저절로 잇지 않는다 · 화면 잠금은 다시 잡는다
      const e = await pg.evaluate(async () => {
        window.__rsTimeScale = 0.02;
        await rsOpen('rs-s1', 'shadow');
        await __until(() => _rsS && _rsS.micSt === 'on' && _rsS.step >= 1);
        const req0 = window.__wake.req;
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => !!window.__hid });
        window.__hid = true; document.dispatchEvent(new Event('visibilitychange'));
        await new Promise(r => setTimeout(r, 300));
        const A = { paused: _rsS.paused, wake: window.__wake.live, logN: _rsS.log.length };
        window.__hid = false; document.dispatchEvent(new Event('visibilitychange'));
        await new Promise(r => setTimeout(r, 400));
        const B = { paused: _rsS.paused, req: window.__wake.req - req0, logN: _rsS.log.length, btn: !!__btn('이어서') };
        delete document.hidden;
        rsShStop();
        return { A, B, wake: window.__wake.live };
      });
      ok("창이 가려지면 [잠깐 멈춤] 과 같게 멈춤 · 돌아와도 [이어서] 를 눌러야 · 화면 잠금은 놓았다가 다시 잡는다",
        e.A.paused && e.A.wake === 0 && e.B.paused && e.B.btn && e.B.logN === e.A.logN && e.B.req === 1 && e.wake === 0, JSON.stringify(e));

      // (사) [마이크 없이 하기] — 허락을 기다리는 동안 누르면 녹음 없이 끝까지. 늦게 온 마이크는 바로 놓는다
      net.writes.length = 0;
      const f = await pg.evaluate(async () => {
        window.__rsTimeScale = 0.02; window.__gumHang = true; window.__gum.n = 0;
        await rsOpen('rs-s1', 'shadow');
        await new Promise(r => setTimeout(r, 100));
        const ui = document.getElementById('rs-body').innerText;
        __btn('마이크 없이 하기').click();
        const texts = new Set(); const t0 = Date.now();
        while (!(_rsS && _rsS.finished) && Date.now() - t0 < 40000) { texts.add(document.getElementById('rs-body').innerText); await new Promise(r => setTimeout(r, 30)); }
        const out = { ui, fin: !!_rsS.finished, log: _rsS.log.join(), gum: window.__gum.n, note: [...texts].some(t => t.includes('마이크를 쓸 수 없어서 녹음 없이 해요.')) };
        const n0 = window.__gum.tracks.length; await window.__gumRelease(); await new Promise(r => setTimeout(r, 300));
        out.late = window.__gum.tracks.slice(n0).map(t => t.readyState);
        window.__gumHang = false; rsClose();
        return out;
      });
      const wf = net.writes.filter(x => /^read_progress /.test(x));
      ok("허락을 기다리는 동안 '마이크를 켜는 중이에요' · [마이크 없이 하기] → 녹음 없이 6문장 끝 · 쓰기 한 번 · 늦게 온 track 은 바로 stop",
        /마이크를 켜는 중이에요/.test(f.ui) && /마이크 없이 하기/.test(f.ui) && f.fin && f.note && f.gum === 1 && !/:rec/.test(f.log) && (f.log.match(/:skip/g) || []).length === 6
        && wf.length === 1 && /"shadowN":6/.test(wf[0]) && f.late.length >= 1 && f.late.every(x => x === 'ended'), JSON.stringify(f).slice(0, 300));

      // (아) 켬 · 끔 — 기기에 기억, 새로 열어도 남는다. 끔은 마이크를 켜 두지 않는다
      const g1 = await pg.evaluate(async () => {
        window.__rsTimeScale = 0.02;
        await rsOpen('rs-s1', 'shadow');
        await __until(() => _rsS && _rsS.micSt === 'on');
        const n0 = window.__gum.tracks.length - 1;
        __btn('말하면 바로 녹음 켬').click();
        const out = { key: localStorage.getItem('pp_rs_auto'), btn: !!__btn('말하면 바로 녹음 끔'), tracks: window.__gum.tracks.slice(Math.max(0, n0)).map(t => t.readyState) };
        rsClose(); return out;
      });
      const reopen = async () => { await pg.reload({ waitUntil: 'domcontentloaded' }); await pg.waitForFunction(() => { try { return (_cache.students || []).length > 0 && typeof rsOpen === 'function'; } catch (e) { return false; } }, null, { timeout: 90000 }); await wait(1200); await pg.evaluate(LV); };
      await reopen();
      const g2 = await pg.evaluate(async () => {
        window.__rsTimeScale = 0.02;
        const out = { on: rsAutoOn() };
        await rsOpen('rs-s1', 'shadow');
        await new Promise(r => setTimeout(r, 300));
        out.btn = !!__btn('말하면 바로 녹음 끔'); out.gum0 = window.__gum.n;
        out.recStep = await __until(() => _rsS && RS_STEPS[_rsS.step] === 'rec');
        out.ui = document.getElementById('rs-body').innerText; out.fol = _rsS.fol || 0; out.gum1 = window.__gum.n;
        __btn('말하면 바로 녹음 끔').click();
        out.key = localStorage.getItem('pp_rs_auto'); out.gum2 = window.__gum.n;
        out.auto = await __until(() => _rsS.micSt === 'on' && _rsS.phase === 'wait', 5000);
        rsClose(); return out;
      });
      await reopen();
      const g3 = await pg.evaluate(() => rsAutoOn());
      ok("[말하면 바로 녹음 켬] 을 누르면 끔 · 기기에 기억('0') · 마이크를 놓는다", g1.key === '0' && g1.btn && g1.tracks.length >= 1 && g1.tracks.every(x => x === 'ended'), JSON.stringify(g1));
      ok("새로 열어도 끔 — 마이크를 받지 않고, 녹음 단계는 [내 목소리 녹음] 단추 · 따라 말하기는 정해진 시간",
        g2.on === false && g2.btn && g2.gum0 === 0 && g2.recStep && /내 목소리 녹음/.test(g2.ui) && g2.fol === 0 && g2.gum1 === 0, JSON.stringify(g2).slice(0, 300));
      ok("끔에서 다시 켜면 — 그 손짓 안에서 마이크를 받아 기다림으로 · '1' 을 기억 · 새로 열어도 켬", g2.key === '1' && g2.gum2 === 1 && g2.auto && g3 === true, JSON.stringify({ key: g2.key, gum2: g2.gum2, auto: g2.auto, g3 }));

      // (자) 체험 모드 — 섀도잉도 열리지 않는다 · getUserMedia 0번 · 요청 없음
      const rest0 = net.rest.length;
      const h = await pg.evaluate(async () => {
        const o = window.ppSandbox; window.ppSandbox = () => true; window.__gum.n = 0;
        await rsOpen('rs-s1', 'shadow'); await new Promise(r => setTimeout(r, 300));
        const m = document.getElementById('m-rs');
        const out = { gum: window.__gum.n, open: !!(m && m.classList.contains('open') && m.style.display !== 'none') };
        window.ppSandbox = o; return out;
      });
      ok("체험 모드 — 섀도잉 화면 없음 · getUserMedia 0번 · 요청 없음", h.gum === 0 && !h.open && net.rest.length === rest0, JSON.stringify(h) + ' rest+' + (net.rest.length - rest0));
      await o.ctx.close();
    }

    // ── [12] 책 고르기 (feat/read-pick) — 지어낸 묶음 둘: '지어낸 시리즈 나 3권'(PK) · '지어낸 시리즈 가 1권'(PK2, 이름이 앞섬, 질문 없음) ──
    console.log('\n[12] 책 고르기 — 한 권은 main 과 같다 · 읽던 책 · 고른 책 · 낡은 고르기 · 다 읽은 책 · 기록 · 선생님 표');
    {
      const y = shift(today, -1), y2 = shift(today, -2), y3 = shift(today, -3);
      // (가) 한 권만 열린 학생 — main(d574f3d) 함수와 카드 · 첫 화면 · rsPlan · 저장되는 줄 · 선생님 표를 견준다 (기기에 낡은 고르기가 있어도)
      D.read_packs = [{ id: PK, data: PACK }];
      D.read_pack_access = [{ id: 'rs-s1|' + PK, sid: 'rs-s1', data: { pack: PK } }];
      D.read_progress = [];
      const o = await open({ role: 'student', sid: 'rs-s1' });
      const cmp = await o.page.evaluate(async OLD => {
        localStorage.setItem('pp_rs_pick', JSON.stringify({ 'rs-s1': { key: 'rs-pack-1', at: '2026-01-01' } }));
        const old = new Function(OLD + '\n;return {card:_rsCardHtml, plan:rsPlan, label:rsLabel, home:c=>{_rsCur=c;_rsHome();return document.getElementById("rs-body").innerHTML;}, save:async(c,p)=>{_rsCur=c;return _rsSave(p);}};')();
        const st = await _rsLoad('rs-s1');
        const T0 = ppToday(), y = ppShiftDate(T0, -1), y2 = ppShiftDate(T0, -2);
        const cases = [
          [],
          [{ id: 'a', date: y, pack: 'rs-pack-1', from: 1, to: 3, listen: true, shadow: false, shadowN: 0 }],
          [{ id: 'a', date: y2, pack: 'rs-pack-1', from: 1, to: 2, listen: true, shadow: true, shadowN: 4 }, { id: 'rs-s1|' + T0 + '|rs-pack-1', date: T0, pack: 'rs-pack-1', from: 3, to: 3, listen: false, shadow: true, shadowN: 2 }],
          [{ id: 'a', date: y, pack: 'rs-pack-1', from: 1, to: 3, listen: true, shadow: true, shadowN: 6 }],
          [{ id: 'a', date: y, pack: 'rs-pack-1', from: 1, to: 4, listen: true, shadow: true, shadowN: 6 }],
        ];
        const keep = st.prog, diff = [];
        const up = window.supaUpsert, rows = [];
        window.supaUpsert = async (t, id, row) => { rows.push(t + ' ' + id + ' ' + JSON.stringify(row)); return true; };
        await rsOpen('rs-s1');
        for (let i = 0; i < cases.length; i++) {
          st.prog = cases[i].map(x => Object.assign({}, x));
          const oP = old.plan(st), nP = rsPlan(st);
          if (JSON.stringify(oP) !== JSON.stringify(nP)) diff.push(i + ' plan');
          if (old.card(st) !== _rsCardHtml(st)) diff.push(i + ' card');
          if (/rs-books|rs-bk/.test(_rsCardHtml(st))) diff.push(i + ' books');
          if (old.label(oP) !== rsLabel(nP)) diff.push(i + ' label');
          const oh = old.home({ sid: 'rs-s1', st, P: oP });
          _rsCur = { sid: 'rs-s1', st, P: nP }; _rsHome();
          if (oh !== document.getElementById('rs-body').innerHTML) diff.push(i + ' home');
          if (!oP.wait) {
            rows.length = 0;
            const s0 = st.prog.map(x => Object.assign({}, x));
            await old.save({ sid: 'rs-s1', st, P: oP }, { listen: true });
            st.prog = s0.map(x => Object.assign({}, x));
            _rsCur = { sid: 'rs-s1', st, P: rsPlan(st) }; await _rsSave({ listen: true });
            if (rows.length !== 2 || rows[0] !== rows[1] || /"bk"/.test(rows[1])) diff.push(i + ' save ' + rows.join(' / '));
          }
        }
        window.supaUpsert = up; st.prog = keep; rsClose();
        return { n: cases.length, diff };
      }, MAIN_RS);
      ok('한 권만 열린 학생 — rsPlan 결과 · 카드 · 범위 글 · 첫 화면 · 저장되는 줄이 main 함수와 한 글자도 같다 (책 단추 줄 없음 · bk 없음 · 기기의 고르기 무시)', cmp.diff.length === 0, JSON.stringify(cmp));
      await o.ctx.close();
      D.read_progress = [{ id: 'rs-s1|' + y + '|' + PK, sid: 'rs-s1', data: { date: y, pack: PK, no: 3, from: 1, to: 3, listen: true, shadow: true, shadowN: 6 } }];
      const ot = await open({ role: 'teacher' }, { width: 1440, height: 900 });
      const tt = await ot.page.evaluate(async OLD => {
        const old = new Function(OLD + '\n;return {tlog:rsTeacherLog};')();
        renderSpRdlog('rs-s1'); await new Promise(r => setTimeout(r, 700));
        const a = (document.querySelector('#sp-rdlog .rs-tlog') || {}).outerHTML || '';
        document.querySelector('#sp-rdlog .rs-tlog')?.remove();
        await old.tlog('rs-s1');
        const b = (document.querySelector('#sp-rdlog .rs-tlog') || {}).outerHTML || '';
        return { same: !!a && a === b };
      }, MAIN_RS);
      ok('한 권만 열린 학생 — 선생님 표가 main 함수와 같다', tt.same, JSON.stringify(tt));
      await ot.ctx.close();
    }
    // (나) 두 권 — 어느 책을 오늘 책으로 잡는가 (순수 계산)
    D.read_packs = [{ id: PK, data: PACK }, { id: PK2, data: PACK2 }];
    D.read_pack_access = [{ id: 'rs-s1|' + PK, sid: 'rs-s1', data: { pack: PK } }, { id: 'rs-s1|' + PK2, sid: 'rs-s1', data: { pack: PK2 } }];
    D.read_progress = [];
    {
      const y = shift(today, -1), y2 = shift(today, -2), y3 = shift(today, -3);
      const o = await open({ role: 'student', sid: 'rs-s1' });
      const r2 = await o.page.evaluate(async ({ y, y2, y3, T0 }) => {
        const st = await _rsLoad('rs-s1');
        const keep = st.prog, out = {};
        const R = (pack, from, to, date, extra) => Object.assign({ id: 'rs-s1|' + date + '|' + pack, date, pack, from, to, listen: true, shadow: true, shadowN: 6 }, extra || {});
        out.order = st.packs.map(p => p.key).join(',');
        st.prog = [R('rs-pack-1', 1, 2, y)];
        let P = rsPlan(st, T0, null); out.reading = { key: P.pack.key, from: P.chs[0].n, multi: P.multi, label: rsLabel(P) };
        st.prog = [];
        P = rsPlan(st, T0, null); out.none = { key: P.pack.key, label: rsLabel(P) };
        st.prog = [R('rs-pack-1', 1, 2, y)];
        P = rsPlan(st, T0, { key: 'rs-pack-2', at: y3 }); out.stale = P.pack.key;
        P = rsPlan(st, T0, { key: 'rs-pack-2', at: T0 }); out.fresh = { key: P.pack.key, from: P.chs[0].n };
        P = rsPlan(st, T0, { key: 'rs-pack-2', at: y }); out.sameDay = P.pack.key;          // 고른 날 = 다른 책의 마지막 기록 날 — 앞서지 않으니 고른 책
        st.prog = [R('rs-pack-1', 1, 2, y2), R('rs-pack-2', 1, 2, y2)];
        P = rsPlan(st, T0, null); out.tie = P.pack.key;                                     // 날짜가 같으면 줄 세운 차례에서 앞선 책
        st.prog = [R('rs-pack-2', 1, 5, y), R('rs-pack-1', 1, 1, y2)];
        P = rsPlan(st, T0, { key: 'rs-pack-2', at: y2 }); out.pickedDone = { key: P.pack.key, from: P.chs[0].n, waitAfter: P.waitAfter };
        st.prog = [R('rs-pack-2', 1, 5, y), R('rs-pack-1', 1, 4, y)];
        P = rsPlan(st, T0, null); out.allDone = !!P.wait;
        st.prog = [R('rs-pack-2', 1, 4, y), R('rs-pack-1', 1, 2, y2)];
        P = rsPlan(st, T0, null); out.lastOther = { key: P.pack.key, last: P.last, waitAfter: P.waitAfter };
        // 이번 주 동그라미 — 어느 책이든 그날 줄 하나가 다 되면
        st.prog = [R('rs-pack-2', 1, 1, T0), R('rs-pack-1', 1, 1, y, { shadow: false })];
        const W = rsWeek(st, T0); out.week = { t: W.on[W.days.indexOf(T0)], y: W.on[W.days.indexOf(y)] };
        // 책 단추의 작은 글
        st.prog = [R('rs-pack-1', 1, 2, y)];
        out.subs = rsBookStates(st, T0).map(b => b.pack.key + ':' + b.sub + ':' + b.done).join('|');
        st.prog = keep;
        return out;
      }, { y, y2, y3, T0: today });
      ok("두 권은 줄 세우면 '가' 가 앞 (rs-pack-2, rs-pack-1)", r2.order === PK2 + ',' + PK, r2.order);
      ok("두 권 · '나' 를 어제까지 읽던 학생 · 고르기 없음 — 오늘 책은 '나', 어제 다음(Ch.3)부터 · 범위 글 머리가 책 이름", r2.reading.key === PK && r2.reading.from === 3 && r2.reading.multi === true && /^지어낸 시리즈 나 3권 Ch\.3/.test(r2.reading.label), JSON.stringify(r2.reading));
      ok("두 권 · 기록 없음 · 고르기 없음 — 줄 세운 맨 앞 책('가')", r2.none.key === PK2 && /^지어낸 시리즈 가 1권 Ch\.1/.test(r2.none.label), JSON.stringify(r2.none));
      ok("낡은 고르기(3일 전에 '가', '나' 에 어제 기록) — 버리고 어제 읽던 '나'", r2.stale === PK, r2.stale);
      ok("오늘 고른 '가' — '가' Ch.1 · 고른 날이 다른 책 마지막 기록 날과 같아도 고른 책", r2.fresh.key === PK2 && r2.fresh.from === 1 && r2.sameDay === PK2, JSON.stringify(r2));
      ok('기록 날짜가 같으면 줄 세운 차례에서 앞선 책', r2.tie === PK2, r2.tie);
      ok("고른 '가' 를 다 읽은 다음 날 — 남은 '나' 로 (Ch.2 부터)", r2.pickedDone.key === PK && r2.pickedDone.from === 2, JSON.stringify(r2.pickedDone));
      ok("둘 다 다 읽으면 wait · 한 책의 마지막 범위는 다른 책이 남아 있으면 waitAfter 아님", r2.allDone && r2.lastOther.key === PK2 && r2.lastOther.last && !r2.lastOther.waitAfter, JSON.stringify(r2));
      ok("이번 주 동그라미 — '가' 로 다 한 오늘이 켜진다 (섀도잉 안 한 어제는 꺼짐)", r2.week.t === true && r2.week.y === false, JSON.stringify(r2.week));
      ok("책 단추 작은 글 — 'Ch.2까지 읽음' · '아직 안 읽음'", r2.subs === PK2 + ':아직 안 읽음:false|' + PK + ':Ch.2까지 읽음:false', r2.subs);
      await o.ctx.close();
    }
    // (다) 화면 — 카드 단추 · 고르기 · 새로 열기 · 청독 기록 · 돌아가기 · 이어 듣기 자리
    {
      const y = shift(today, -1);
      D.read_progress = [
        { id: 'rs-s1|' + y + '|' + PK, sid: 'rs-s1', data: { date: y, pack: PK, no: 3, from: 1, to: 2, listen: true, shadow: true, shadowN: 4 } },
        { id: 'rs-s1|' + today + '|' + PK, sid: 'rs-s1', data: { date: today, pack: PK, no: 3, from: 3, to: 3, listen: false, shadow: true, shadowN: 2 } },
      ];
      const naToday = JSON.stringify(D.read_progress[1]);
      const o = await open({ role: 'student', sid: 'rs-s1' });
      const pg = o.page;
      const c1 = await pg.evaluate(async () => {
        renderStudentHome('rs-s1'); await new Promise(r => setTimeout(r, 700));
        const card = document.getElementById('rs-card');
        const bks = [...card.querySelectorAll('.rs-bk')];
        const out = { n: bks.length, pressed: bks.map(b => b.dataset.key + ':' + b.getAttribute('aria-pressed')).join(','), range: card.querySelector('.rs-range').textContent,
          afterH: card.firstElementChild.className + '>' + (card.children[1] || {}).className, txt: bks.map(b => b.innerText.replace(/\s+/g, ' ')).join('|') };
        bks.find(b => b.dataset.key === 'rs-pack-2').click();
        await new Promise(r => setTimeout(r, 500));
        const m = document.getElementById('m-rs');
        const card2 = document.getElementById('rs-card');
        out.range2 = card2.querySelector('.rs-range').textContent;
        out.pressed2 = [...card2.querySelectorAll('.rs-bk')].map(b => b.dataset.key + ':' + b.getAttribute('aria-pressed')).join(',');
        out.modal = !!(m && m.style.display !== 'none' && getComputedStyle(m).display !== 'none');
        out.pick = localStorage.getItem('pp_rs_pick');
        return out;
      });
      ok("책 단추가 둘 · '청독과 섀도잉' 제목 바로 아래 · 지금 책('나')만 aria-pressed true · 글은 책 이름과 작은 글", c1.n === 2 && c1.pressed === PK2 + ':false,' + PK + ':true' && c1.afterH === 'rs-h>rs-books' && /^지어낸 시리즈 나 3권 Ch\.3,/.test(c1.range) && /지어낸 시리즈 가 1권 아직 안 읽음/.test(c1.txt) && /지어낸 시리즈 나 3권 Ch\.2까지 읽음/.test(c1.txt), JSON.stringify(c1));
      ok("'가' 를 누르면 — 카드 범위 글이 '지어낸 시리즈 가 1권 Ch.1…' · 눌린 단추가 '가' · 전체 화면은 열리지 않는다 · 기기에 기억", /^지어낸 시리즈 가 1권 Ch\.1/.test(c1.range2) && c1.pressed2 === PK2 + ':true,' + PK + ':false' && !c1.modal && JSON.parse(c1.pick)['rs-s1'].key === PK2 && JSON.parse(c1.pick)['rs-s1'].at === today, JSON.stringify(c1));
      const rest0 = net.rest.length, w0 = net.writes.length;   // 다시 열기 전부터 센다
      await pg.reload({ waitUntil: 'domcontentloaded' });
      await pg.waitForFunction(() => { try { return (_cache.students || []).length > 0 && typeof rsOpen === 'function'; } catch (e) { return false; } }, null, { timeout: 90000 }); await wait(1200);
      const c2 = await pg.evaluate(async () => {
        renderStudentHome('rs-s1'); await new Promise(r => setTimeout(r, 700));
        const out = { range: document.querySelector('#rs-card .rs-range').textContent };
        // '나' 에서 이어 듣기 자리를 만든 뒤 — 책을 바꿔도 그 자리는 '나' 의 것으로 남는다
        localStorage.setItem('pp_rs_pick', JSON.stringify({ 'rs-s1': { key: 'rs-pack-1', at: ppToday() } }));
        await rsOpen('rs-s1'); rsListen(); _rsL.started = true; _rsL.lastT = 0.4; rsBackHome();
        out.pos0 = JSON.parse(localStorage.getItem('pp_rs_pos') || 'null');
        out.home0 = document.getElementById('rs-body').firstElementChild.className;
        await rsPickBook('rs-pack-2');
        out.msub = document.getElementById('rs-msub').textContent;
        out.homeRange = document.querySelector('#rs-body .rs-range').textContent;
        out.homePressed = [...document.querySelectorAll('#rs-body .rs-bk')].map(b => b.dataset.key + ':' + b.getAttribute('aria-pressed')).join(',');
        out.pos1 = JSON.parse(localStorage.getItem('pp_rs_pos') || 'null');
        rsListen(); out.resume = _rsL.started; out.lKey = _rsL.key;
        out.noBooksInListen = !document.querySelector('#rs-body .rs-books');
        await _rsFinishListen(); await new Promise(r => setTimeout(r, 300));
        out.pos2 = JSON.parse(localStorage.getItem('pp_rs_pos') || 'null');
        rsBackHome();
        out.after = document.querySelector('#rs-body .rs-range').textContent;
        await rsPickBook('rs-pack-1');
        out.back = document.querySelector('#rs-body .rs-range').textContent;
        out.backPill = _rsCur.P.locked + ':' + _rsCur.P.shadowN + ':' + _rsCur.P.chs.map(c => c.n).join(',');
        rsClose(); await new Promise(r => setTimeout(r, 400));
        out.card = document.querySelector('#rs-card .rs-range').textContent;
        return out;
      });
      const wp = net.writes.slice(w0).filter(x => /^read_progress /.test(x));
      const rq = net.rest.slice(rest0).filter(x => /^GET read_/.test(x));
      ok("새로 열어도 '가' (기기에 기억한 고르기)", /^지어낸 시리즈 가 1권 Ch\.1/.test(c2.range), c2.range);
      ok("첫 화면 맨 위에 책 단추 줄 · '가' 를 누르면 첫 화면 범위 글 · 위 작은 글 · 눌린 단추가 '가' 로", c2.home0 === 'rs-books' && /^지어낸 시리즈 가 1권 Ch\.1/.test(c2.homeRange) && /^지어낸 시리즈 가 1권 Ch\.1/.test(c2.msub) && c2.homePressed === PK2 + ':true,' + PK + ':false', JSON.stringify(c2).slice(0, 400));
      ok("이어 듣기 자리 — '나' 에서 만든 자리가 책을 바꿔도 '나' 의 것 · '가' 청독은 처음부터 · '가' 를 끝내도 '나' 의 자리는 남는다 · 재생 화면에는 책 단추 없음",
        c2.pos0 && c2.pos0.key === PK && c2.pos1 && c2.pos1.key === PK && c2.pos1.t === c2.pos0.t && c2.resume === false && c2.lKey === PK2 && c2.pos2 && c2.pos2.key === PK && c2.noBooksInListen, JSON.stringify({ p0: c2.pos0, p1: c2.pos1, p2: c2.pos2, r: c2.resume }));
      const naNow = JSON.stringify(D.read_progress.find(x => x.id === 'rs-s1|' + today + '|' + PK));
      ok("'가' 로 청독을 끝내면 — read_progress 쓰기 하나('가' 의 줄 · bk '지어낸 시리즈 가 1권') · '나' 의 오늘 줄은 그대로", wp.length === 1 && /"pack":"rs-pack-2"/.test(wp[0]) && /"bk":"지어낸 시리즈 가 1권"/.test(wp[0]) && /"listen":true/.test(wp[0]) && naNow === naToday, JSON.stringify(wp) + ' 나=' + naNow);
      ok("같은 날 '나' 로 돌아가면 — '나' 의 오늘 줄 범위(Ch.3 · 섀도잉 2문장) 그대로 · 카드도 '나'", /^지어낸 시리즈 나 3권 Ch\.3,/.test(c2.back) && c2.backPill === 'true:2:3' && /^지어낸 시리즈 나 3권 Ch\.3,/.test(c2.card), JSON.stringify({ b: c2.back, p: c2.backPill, c: c2.card }));
      ok('조회 — 다시 열어도 read_pack_access · read_packs · read_progress 한 번씩', rq.length === 3 && rq.filter(x => /read_pack_access/.test(x)).length === 1 && rq.filter(x => /read_packs/.test(x)).length === 1 && rq.filter(x => /read_progress/.test(x)).length === 1, JSON.stringify(rq));
      // 다 읽은 책 — 흐리고 눌러도 바뀌지 않는다
      const c3 = await pg.evaluate(async y => {
        const st = await _rsLoad('rs-s1');
        st.prog = [{ id: 'x1', date: y, pack: 'rs-pack-2', from: 1, to: 5, listen: true, shadow: true, shadowN: 6 }, { id: 'x2', date: y, pack: 'rs-pack-1', from: 1, to: 2, listen: true, shadow: true, shadowN: 6 }];
        localStorage.removeItem('pp_rs_pick');
        renderStudentHome('rs-s1'); await new Promise(r => setTimeout(r, 600));
        const b = document.querySelector('#rs-card .rs-bk[data-key="rs-pack-2"]');
        const out = { dim: b.classList.contains('rs-dim'), dis: b.getAttribute('aria-disabled'), txt: b.innerText.replace(/\s+/g, ' ') };
        b.click(); await new Promise(r => setTimeout(r, 400));
        out.pick = localStorage.getItem('pp_rs_pick');
        out.range = document.querySelector('#rs-card .rs-range').textContent;
        const m = document.getElementById('m-rs'); out.modal = !!(m && m.style.display !== 'none' && getComputedStyle(m).display !== 'none');
        st.prog.push({ id: 'x3', date: y, pack: 'rs-pack-1', from: 3, to: 4, listen: true, shadow: true, shadowN: 6 });
        renderStudentHome('rs-s1'); await new Promise(r => setTimeout(r, 600));
        out.wait = document.getElementById('rs-card').innerText.replace(/\s+/g, ' ');
        out.waitBk = document.querySelectorAll('#rs-card .rs-bk.rs-dim').length;
        return out;
      }, y);
      ok("다 읽은 책 — 흐리고(aria-disabled) '다 읽었어요' · 눌러도 고르기 · 카드 · 전체 화면이 바뀌지 않는다", c3.dim && c3.dis === 'true' && /다 읽었어요/.test(c3.txt) && c3.pick === null && /^지어낸 시리즈 나 3권 Ch\.3/.test(c3.range) && !c3.modal, JSON.stringify(c3));
      ok("둘 다 다 읽으면 '다음 책을 기다리는 중이에요' (책 단추는 둘 다 흐림)", /다음 책을 기다리는 중이에요/.test(c3.wait) && c3.waitBk === 2, c3.wait);
      // 체험 모드 — 카드 없음, 요청 없음, 고르기 무시
      const r0 = net.rest.length;
      const sb = await pg.evaluate(async () => {
        const o = window.ppSandbox; window.ppSandbox = () => true;
        document.getElementById('rs-card')?.remove();
        renderStudentHome('rs-s1'); await new Promise(r => setTimeout(r, 500));
        await rsPickBook('rs-pack-2');
        const out = { card: !!document.getElementById('rs-card'), pick: localStorage.getItem('pp_rs_pick') };
        window.ppSandbox = o; return out;
      });
      ok('체험 모드 — 카드 없음 · 요청 없음 · 고르기도 남지 않는다', !sb.card && sb.pick === null && net.rest.slice(r0).filter(x => / read_/.test(x)).length === 0, JSON.stringify(sb));
      await o.ctx.close();
    }
    // (라) 선생님 표 · 새 기능 줄
    {
      const y = shift(today, -1);
      D.read_progress = [
        { id: 'rs-s1|' + today + '|' + PK2, sid: 'rs-s1', data: { date: today, pack: PK2, no: 1, bk: '지어낸 시리즈 가 1권', from: 1, to: 2, listen: true, shadow: false, shadowN: 0 } },
        { id: 'rs-s1|' + y + '|' + PK, sid: 'rs-s1', data: { date: y, pack: PK, no: 3, from: 1, to: 2, listen: true, shadow: true, shadowN: 6 } },
      ];
      const o = await open({ role: 'teacher' }, { width: 1440, height: 900 });
      const t = await o.page.evaluate(async () => {
        renderSpRdlog('rs-s1'); await new Promise(r => setTimeout(r, 700));
        const box = document.querySelector('#sp-rdlog .rs-tlog');
        return { txt: box ? box.innerText.replace(/\s+/g, ' ') : '', wn: PP_WHATSNEW.filter(x => x && x.title === RS_PK_WHATSNEW.title).length, where: (PP_WHATSNEW.find(x => x && x.title === RS_PK_WHATSNEW.title) || {}).where };
      });
      ok("선생님 표 — bk 가 있는 줄은 '지어낸 시리즈 가 1권 Ch.1~2', 없는 줄은 '3권 Ch.1~2'", /지어낸 시리즈 가 1권 Ch\.1~2/.test(t.txt) && /3권 Ch\.1~2/.test(t.txt) && !/지어낸 시리즈 나/.test(t.txt), t.txt);
      ok("새 기능 줄 — 표가 답하면 '책이 두 권 이상 …' 한 줄 (학생 화면 → 오늘)", t.wn === 1 && t.where === '학생 화면 → 오늘', JSON.stringify(t));
      await o.ctx.close();
      MODE = 'missing';
      const o2 = await open({ role: 'teacher' }, { width: 1440, height: 900 });
      const t2 = await o2.page.evaluate(async () => { renderSpRdlog('rs-s1'); await new Promise(r => setTimeout(r, 600)); return PP_WHATSNEW.filter(x => x && x.title === RS_PK_WHATSNEW.title).length; });
      ok('표가 없는 서버 — 새 기능 줄 없음', t2 === 0, String(t2));
      await o2.ctx.close();
      MODE = 'ok';
    }
    // (마) 320 · 390 · 1440 — 카드와 첫 화면 가로 넘침 0 · 44px 미만 책 단추 0
    D.read_progress = [];
    for (const w of [320, 390, 1440]) {
      const o = await open({ role: 'student', sid: 'rs-s1' }, { width: w, height: 800 });
      const m = await o.page.evaluate(async w => {
        renderStudentHome('rs-s1'); await new Promise(r => setTimeout(r, 600));
        const over = sel => { const el = document.querySelector(sel); if (!el) return 'none'; const bad = [...el.querySelectorAll('*')].filter(x => { const r = x.getBoundingClientRect(); return r.width && (r.right > window.innerWidth + 1 || r.left < -1); }); return bad.length ? bad.slice(0, 3).map(x => x.className || x.tagName).join(',') : ''; };
        const small = sel => [...document.querySelectorAll(sel + ' .rs-bk')].filter(x => x.getBoundingClientRect().height < 44).map(x => Math.round(x.getBoundingClientRect().height));
        const cut = sel => [...document.querySelectorAll(sel + ' .rs-bkn')].filter(x => x.scrollWidth > x.clientWidth + 1).length;
        const res = { card: over('#rs-card'), cardBk: document.querySelectorAll('#rs-card .rs-bk').length, small: small('#rs-card'), cut: cut('#rs-card'), docW: document.documentElement.scrollWidth <= w + 1 };
        await rsOpen('rs-s1'); await new Promise(r => setTimeout(r, 200));
        res.home = over('#m-rs .mdl'); res.homeBk = document.querySelectorAll('#rs-body .rs-bk').length; res.small = res.small.concat(small('#rs-body')); res.cut += cut('#rs-body');
        rsClose(); return res;
      }, w);
      ok(w + 'px — 책 단추가 있는 카드 · 첫 화면이 넘치지 않는다 · 책 단추 44px 이상 · 책 이름이 잘리지 않는다', m.card === '' && m.home === '' && m.cardBk === 2 && m.homeBk === 2 && !m.small.length && !m.cut && m.docW, JSON.stringify(m));
      await o.ctx.close();
    }
    D.read_packs = [{ id: PK, data: PACK }];
    D.read_pack_access = [{ id: 'rs-s1|' + PK, sid: 'rs-s1', data: { pack: PK } }];
    D.read_progress = [];

    // ── [9] 저장소 — SQL · 책 자료 ──
    console.log('\n[9] 저장소');
    const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'read_shadow.sql'), 'utf8');
    const body = sql.split('\n').filter(l => !/^\s*--/.test(l)).join('\n');
    ok("supabase/read_shadow.sql — 'to anon' 없음 · 버킷은 public false · public true 설정 없음",
      !/to\s+anon/i.test(sql) && /values\s*\(\s*'read-pack'\s*,\s*'read-pack'\s*,\s*false\s*\)/i.test(body) && !/public\s*(=|:)\s*true/i.test(body) && !/,\s*true\s*\)/.test(body), '');
    ok('정책 — 학생이 read_packs · read_pack_access 를 쓰는 정책 없음(학생 쪽은 select 만) · read_progress 학생 쓰기는 본인 줄 + 열린 묶음',
      /rs_packs_student_read on public\.read_packs for select/.test(sql) && /rs_access_self_read on public\.read_pack_access for select/.test(sql) && /rs_obj_student_read on storage\.objects for select/.test(sql)
      && /with check \(sid = public\.pp_my_sid\(\)\s*\n\s*and exists/.test(sql), '');
    const files = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
    const audio = files.filter(f => /\.(mp3|wav|m4a|ogg)$/i.test(f));
    const tmpl = files.filter(f => /도구 틀|pack\.json$/i.test(f));
    ok('저장소에 음원 파일 0 · 원본 틀 파일 0 · 묶음 자료 파일 0', !audio.length && !tmpl.length, JSON.stringify({ audio, tmpl }));
    const js = fs.readFileSync(path.join(ROOT, 'js', 'readshadow.js'), 'utf8');
    ok('readshadow.js — 서비스 워커 캐시 · 내려받기 · 녹음 올리기 · TTS 없음', !/caches\.|download=|submitLibRec|speechSynthesis|stuSpeak|ppTTS/.test(js), '');
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    ok('sw.js 에 read-pack 캐시 코드가 없다', !/read-pack/.test(sw), '');

    ok('콘솔 오류 0건', !errs.length, errs.slice(0, 4).join(' | '));
  } catch (e) {
    console.error(e); fail.push('예외: ' + (e && e.message));
  } finally {
    await browser.close();
  }
  console.log('\n' + (fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  process.exit(fail.length ? 1 : 0);
})();
