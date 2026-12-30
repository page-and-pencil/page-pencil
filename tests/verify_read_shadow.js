require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// 청독과 섀도잉 (2026-12-30 feat/read-shadow) — 지어낸 묶음 · 지어낸 문장 · 코드로 만든 신호음만 쓴다.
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
  key: PK, ver: 1, series: '지어낸 시리즈', no: 3, title: '지어낸 책',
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
    const body = FILES[p.replace(PK + '/', '')];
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
    if (opts.noMic) await ctx.addInitScript(() => { try { navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('NotAllowedError')); } catch (e) { } });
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
      await new Promise(r => setTimeout(r, 1300));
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
    console.log('\n[5] 섀도잉');
    r = await page.evaluate(async () => {
      window.__rsTimeScale = 0.02;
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
      return { pick3, pick4, flow, recUi, mine, n };
    });
    ok('문장 고르기 — Ch.1~3: 챕터마다 돌아가며 6개, 챕터 순서 · Ch.1~4: 6개를 넘지 않는다',
      r.pick3.join() === 's11,s12,s21,s22,s31,s32' && r.pick4.join() === 's11,s12,s21,s22,s31,s41' && r.n === 6, JSON.stringify({ a: r.pick3, b: r.pick4 }));
    ok('한 문장 — 보고 따라 하기 3번 → 가리고 따라 하기 3번 → 녹음해서 들어 보기', r.flow.join() === '0:see,0:see,0:see,0:hide,0:hide,0:hide' && /녹음해서 들어 보기/.test(r.recUi) && /내 목소리 녹음/.test(r.recUi), JSON.stringify(r.flow));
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
      ok("마이크가 없으면 안내 한 줄과 [녹음 없이 다음 문장] → 다음 문장으로", /마이크를 쓸 수 없어요/.test(rr.ui) && /녹음 없이 다음 문장/.test(rr.ui) && rr.i === 1, JSON.stringify(rr));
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
        window.__rsTimeScale = 0.02; await rsOpen('rs-s1', 'shadow'); await new Promise(r => setTimeout(r, 300)); res.shadow = over('#m-rs .mdl');
        rsClose();
        return res;
      }, w);
      ok(w + 'px — 카드 · 청독 · 섀도잉 화면이 넘치지 않는다', m.card === '' && m.listen === '' && m.shadow === '' && m.docW, JSON.stringify(m));
      await o.ctx.close();
    }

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
