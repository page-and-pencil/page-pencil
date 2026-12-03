require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// fix/auth-fallback-off — 서버 로그인만 남긴 뒤 (PP_AUTH_FALLBACK=false, 2026-12-03)
//   · 세 역할 서버 로그인 · 새로고침 뒤 유지
//   · pp_session 만 있을 때 선생님 화면이 열리지 않는다
//   · 옛 ?pin= 링크 → '링크가 바뀌었어요' 한 화면, 서버 요청 0건
//   · 선생님 로그인 실패 — 서버 연결 안 됨 / 비밀번호 틀림을 나눠 알린다 (옛 방식으로 넘어가지 않는다)
//   · 토큰 갱신이 거절되면 로그인 화면으로 돌려보내고 이유를 한 줄로
//   · 체험 모드는 그대로
// 가짜 서버만 쓴다(로그인 함수·Auth 도 지어낸 응답). 실제 서버로는 한 건도 나가지 않는다.
// 이 검사는 막음 장치의 '가짜 로그인 토큰'을 끄고(pp_test_noauth) 앱이 받은 토큰으로만 돈다.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'authoff') : path.join(__dirname, 'shots', 'authoff');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };

const SNAP = {
  students: [{ id: 'ao-s1', name: '하람', grade: '초5', pin: '0101', fee: 0 }, { id: 'ao-s2', name: '다온', grade: '초4', pin: '0202', fee: 0 }],
  classes: [], lessons: [], tests: [], assignments: [], readings: [], logs: [], vocab_cards: [], library: [],
  notices: [], homeworks: [], textbooks: [], messages: [], counsels: [], global_textbooks: [],
};
// 지어낸 토큰 (실제 키 아님)
const tok = (role, sid, n) => 'ao-' + role + '-' + (sid || 'x') + '-' + (n || 1);

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  // mode: { auth:'ok'|'down', refresh:'ok'|'reject' }
  const mk = async (opts) => {
    opts = opts || {};
    const M = { auth: opts.auth || 'ok', refresh: opts.refresh || 'ok', rest: 0, restUrls: [], pwRead: 0, login: 0 };
    const ctx = await browser.newContext({ viewport: opts.vp || { width: 1366, height: 860 }, locale: 'ko-KR' });
    await ctx.addInitScript(o => {
      try {
        localStorage.setItem('pp_test_noauth', '1');          // 막음 장치의 가짜 토큰을 끈다
        localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7));
        if (o.sess && !sessionStorage.getItem('pp_ao_seeded')) {
          sessionStorage.setItem('pp_ao_seeded', '1');
          localStorage.setItem('pp_session', JSON.stringify(o.sess));
          if (o.rt) localStorage.setItem('pp_auth_rt', JSON.stringify(o.rt));
        }
      } catch (e) { }
    }, { sess: opts.sess || null, rt: opts.rt || null });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    await page.route('**/rest/v1/**', r => {
      const req = r.request(); const u = new URL(req.url());
      M.rest++; M.restUrls.push(req.method() + ' ' + u.pathname.split('/rest/v1/')[1]);
      const t = (u.pathname.split('/rest/v1/')[1] || '').split('?')[0];
      if (t === 'settings' && /key=eq\.pw/.test(u.search)) M.pwRead++;
      if (req.method() !== 'GET' && req.method() !== 'HEAD') return r.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
      const tb = (t === 'students_safe' || t === 'students_parent') ? 'students' : t;
      let rows = SNAP[tb] || [];
      const sid = u.searchParams.get('sid'); if (sid && /^eq\./.test(sid)) rows = rows.filter(x => x.sid === sid.slice(3));
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(x => ({ id: x.id, sid: x.sid || null, data: x, updated_at: '2026-12-01T00:00:00Z' }))) });
    });
    await page.route('**/auth/v1/**', r => {
      const req = r.request(); const u = req.url();
      M.rest++;
      let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch (e) { }
      if (/grant_type=password/.test(u)) {
        if (M.auth === 'down') return r.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"down"}' });
        if (b.password === 'pw-fake-ok') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: tok('teacher'), refresh_token: tok('teacher', 'r'), expires_in: 3600 }) });
        return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' });
      }
      if (/grant_type=refresh_token/.test(u)) {
        if (M.refresh === 'reject') return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant","error_description":"Refresh Token Not Found"}' });
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: tok('any', 'x', 2), refresh_token: b.refresh_token, expires_in: 3600 }) });
      }
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.route('**/functions/v1/**', r => {
      const req = r.request(); const u = req.url();
      M.rest++;
      if (!/\/functions\/v1\/login/.test(u)) return r.fulfill({ status: 400, contentType: 'application/json', body: '{}' });
      M.login++;
      if (M.auth === 'down') return r.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
      let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch (e) { }
      const s = SNAP.students.find(x => (b.pin && x.pin === b.pin && (!b.name || x.name === b.name)));
      if (!s) return r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { message: 'PIN 이 맞지 않습니다' } }) });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: tok(b.role, s.id), refresh_token: tok(b.role, s.id, 'r'), expires_in: 3600, sid: s.id, name: s.name, role: b.role }) });
    });
    await page.goto(pageUrl(opts.qs ? 'index.html' : null, opts.qs || null, true), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await wait(opts.settle || 1800);
    return { ctx, page, M };
  };
  const active = page => page.evaluate(() => { const a = document.querySelector('.screen.active'); return a ? a.id : ''; });

  console.log('\n[선생님]');
  {
    const { ctx, page, M } = await mk();
    const r = await page.evaluate(async () => {
      landRole('teacher'); document.getElementById('land-tpw').value = 'pw-fake-ok';
      await checkPw('land-tpw', 'land-err'); await new Promise(r => setTimeout(r, 1500));
      return { scr: document.querySelector('.screen.active')?.id, tok: !!(ppSession() && ppAuthRole() === 'teacher') };
    });
    ok('선생님 서버 로그인 → 선생님 화면 · 선생님 토큰', r.scr === 's-teacher' && r.tok, JSON.stringify(r));
    await page.reload({ waitUntil: 'domcontentloaded' }); await wait(2000);
    ok('새로고침 뒤에도 선생님 화면 (같은 탭의 토큰)', (await active(page)) === 's-teacher', await active(page));
    ok('설정의 옛 비밀번호(settings.pw)는 읽지 않는다', M.pwRead === 0, 'pw 읽기 ' + M.pwRead);
    await ctx.close();
  }
  {
    const { ctx, page, M } = await mk({ auth: 'down' });
    const r = await page.evaluate(async () => {
      landRole('teacher'); document.getElementById('land-tpw').value = 'pw-fake-ok';
      await checkPw('land-tpw', 'land-err'); await new Promise(r => setTimeout(r, 400));
      return { scr: document.querySelector('.screen.active')?.id, err: (document.getElementById('land-err') || {}).textContent || '' };
    });
    ok("서버에 닿지 못하면 '서버에 연결하지 못했어요 — 잠시 뒤 다시 해 주세요' · 옛 방식으로 안 넘어감", r.scr !== 's-teacher' && r.err === '서버에 연결하지 못했어요 — 잠시 뒤 다시 해 주세요' && M.pwRead === 0, JSON.stringify(r) + ' pw ' + M.pwRead);
    await page.evaluate(() => { const e = document.getElementById('land-err'); if (e) e.scrollIntoView({ block: 'center' }); });
    await page.screenshot({ path: path.join(OUT, 'teacher_login_fail.png') });
    await ctx.close();
  }
  {
    const { ctx, page } = await mk();
    const r = await page.evaluate(async () => {
      landRole('teacher'); document.getElementById('land-tpw').value = 'pw-fake-wrong';
      await checkPw('land-tpw', 'land-err'); await new Promise(r => setTimeout(r, 300));
      return { scr: document.querySelector('.screen.active')?.id, err: (document.getElementById('land-err') || {}).textContent || '' };
    });
    ok("비밀번호가 틀리면 '비밀번호가 맞지 않습니다'", r.scr !== 's-teacher' && r.err === '비밀번호가 맞지 않습니다', JSON.stringify(r));
    await ctx.close();
  }
  {
    const { ctx, page, M } = await mk({ sess: { role: 'teacher' } });
    const scr = await active(page);
    ok('기기에 pp_session 만 남은 선생님 — 선생님 화면이 열리지 않고 첫 화면 · 자료를 받지 않는다', scr === 's-land' && !M.restUrls.some(u => /GET (students|lessons|classes)/.test(u)), scr + ' · ' + M.restUrls.slice(0, 4).join(', '));
    await ctx.close();
  }

  console.log('\n[학생 · 학부모]');
  {
    const { ctx, page } = await mk();
    const r = await page.evaluate(async () => {
      landRole('student'); document.getElementById('land-spin').value = '0101';
      await landStudentSubmit(); await new Promise(r => setTimeout(r, 1800));
      return { scr: document.querySelector('.screen.active')?.id, role: ppAuthRole(), sid: (ppSession() || {}).sid, err: (document.getElementById('land-err')||{}).textContent, has: !!document.getElementById('land-spin') };
    });
    ok('학생 — 첫 화면 PIN → 서버 로그인 → 학생 화면', r.scr === 's-student' && r.role === 'student' && r.sid === 'ao-s1', JSON.stringify(r));
    await page.reload({ waitUntil: 'domcontentloaded' }); await wait(2500);
    ok('학생 — 새로고침 뒤에도 학생 화면', (await active(page)) === 's-student', await active(page));
    await ctx.close();
  }
  {
    const { ctx, page, M } = await mk();
    const r = await page.evaluate(async () => {
      const n = document.getElementById('pin-name'), c = document.getElementById('pin-code');
      if (n) n.value = '다온'; if (c) c.value = '0202';
      await checkPin(); await new Promise(r => setTimeout(r, 1800));
      return { scr: document.querySelector('.screen.active')?.id, role: ppAuthRole(), sid: (ppSession() || {}).sid };
    });
    ok('학부모 — 이름·PIN → 서버 로그인 → 학부모 화면 (로그인 전 자료 받기 없음)', r.scr === 's-parent' && r.role === 'parent' && r.sid === 'ao-s2' && M.login === 1, JSON.stringify(r));
    await page.reload({ waitUntil: 'domcontentloaded' }); await wait(2500);
    ok('학부모 — 새로고침 뒤에도 학부모 화면', (await active(page)) === 's-parent', await active(page));
    await ctx.close();
  }
  {
    const { ctx, page, M } = await mk({ qs: '?pin=0101&role=student', settle: 2500, vp: { width: 390, height: 780 } });
    const r = await page.evaluate(() => ({
      on: !!document.getElementById('pp-oldlink-screen'), txt: (document.getElementById('pp-oldlink-screen') || {}).innerText || '',
      url: location.search, stu: document.querySelector('.screen.active')?.id,
    }));
    ok("옛 ?pin= 링크 — '링크가 바뀌었어요 — 선생님께 새 링크를 받아 주세요' 한 화면", r.on && /링크가 바뀌었어요/.test(r.txt) && /선생님께 새 링크를 받아 주세요/.test(r.txt) && r.stu !== 's-student', JSON.stringify(r));
    ok('옛 ?pin= 링크 — 서버 요청 0건 · 주소에서 PIN 을 지운다', M.rest === 0 && !/pin=/.test(r.url), 'rest ' + M.rest + ' · ' + M.restUrls.slice(0, 3).join(', ') + ' · ' + r.url);
    await page.screenshot({ path: path.join(OUT, 'old_link.png') });
    await ctx.close();
  }
  {
    // 학생 기기 — 저장된 refresh_token 이 서버에서 거절됨(만료·삭제) → 로그인 화면 + 한 줄
    const { ctx, page } = await mk({ refresh: 'reject', sess: { role: 'student', sid: 'ao-s1' }, rt: { role: 'student', sid: 'ao-s1', refresh_token: tok('student', 'ao-s1', 'old') }, vp: { width: 390, height: 780 } });
    await wait(800);
    const r = await page.evaluate(() => ({ scr: document.querySelector('.screen.active')?.id, why: (document.getElementById('land-why') || {}).textContent || '', sess: localStorage.getItem('pp_session'), rt: localStorage.getItem('pp_auth_rt') }));
    ok('학생 — 토큰 갱신이 거절되면 첫 화면으로 · 이유 한 줄 · 남은 세션을 지운다', r.scr === 's-land' && /다시 들어와 주세요/.test(r.why) && !r.sess && !r.rt, JSON.stringify(r));
    await page.screenshot({ path: path.join(OUT, 'expired.png') });
    await ctx.close();
  }
  {
    // 선생님 — 쓰는 중에 토큰이 만료되고 갱신이 거절됨 → 첫 화면 + 한 줄 (빈 화면·무한 로딩 아님)
    const { ctx, page, M } = await mk();
    const r = await page.evaluate(async () => {
      landRole('teacher'); document.getElementById('land-tpw').value = 'pw-fake-ok';
      await checkPw('land-tpw', 'land-err'); await new Promise(r => setTimeout(r, 1200));
      return document.querySelector('.screen.active')?.id;
    });
    M.refresh = 'reject';
    const r2 = await page.evaluate(async () => {
      const a = JSON.parse(sessionStorage.getItem('pp_auth')); a.expires_at = Date.now() - 1000; sessionStorage.setItem('pp_auth', JSON.stringify(a));
      try { _ppAuth = null; } catch (e) { }
      try { await supaGetSetting('extSyncAt'); } catch (e) { }
      await new Promise(r => setTimeout(r, 500));
      return { scr: document.querySelector('.screen.active')?.id, why: (document.getElementById('land-why') || {}).textContent || '', loading: !!document.querySelector('#loading.show,.loading.show') };
    });
    ok('선생님 — 쓰는 중 갱신이 거절되면 첫 화면으로 · 이유 한 줄 (로딩이 남지 않음)', r === 's-teacher' && r2.scr === 's-land' && /로그인 시간이 지났어요/.test(r2.why) && !r2.loading, JSON.stringify({ r, r2 }));
    await ctx.close();
  }

  console.log('\n[체험 모드]');
  {
    const { ctx, page, M } = await mk();
    const r = await page.evaluate(async () => {
      landRole('teacher'); document.getElementById('land-tpw').value = 'pw-fake-ok';
      await checkPw('land-tpw', 'land-err'); await new Promise(r => setTimeout(r, 1500));
      await previewAsStudent('ao-s1'); await new Promise(r => setTimeout(r, 1200));
      const inStu = document.querySelector('.screen.active')?.id, sb = ppSandbox();
      await returnToTeacher(); await new Promise(r => setTimeout(r, 1200));
      return { inStu, sb, back: document.querySelector('.screen.active')?.id, tok: ppAuthRole() };
    });
    ok('체험 모드 — 선생님이 학생 화면을 열고(저장 안 함) 선생님으로 돌아온다', r.inStu === 's-student' && r.sb === true && r.back === 's-teacher' && r.tok === 'teacher', JSON.stringify(r));
    await ctx.close();
  }

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
