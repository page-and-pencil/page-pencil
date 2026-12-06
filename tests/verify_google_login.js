require('./_guard_assert');                 // 막음 장치 없이는 돌지 않는다
// feat/google-login — 선생님 구글 로그인 (2026-12-06)
//   · 첫 화면 → 선생님 에 [Google 계정으로 로그인] 단추 · 누르면 Supabase /auth/v1/authorize?provider=google 로
//   · 돌아오면(#access_token) 서버에 계정을 묻고 선생님(role teacher)일 때만 선생님 화면 · 주소의 토큰을 지운다
//   · 선생님이 아닌 구글 계정 → 첫 화면 + '이 구글 계정은 선생님 계정이 아니에요' · 그 세션을 끊는다
//   · 구글에서 취소·오류(#error) → '구글 로그인을 마치지 못했어요'
// 가짜 응답만 쓴다(구글·Supabase 로 나가지 않는다). 토큰은 지어낸 글자.
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const { pageUrl } = require('./_page');
const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.PP_TEST_OUT ? path.join(process.env.PP_TEST_OUT, 'google') : path.join(__dirname, 'shots', 'google');
fs.mkdirSync(OUT, { recursive: true });
const pass = [], fail = [];
const ok = (n, c, note) => { (c ? pass : fail).push(n); console.log((c ? '  OK  ' : '  X   ') + n + (note ? ' — ' + note : '')); };
const SNAP = { students: [{ id: 'gg-s1', name: '보미', grade: '초5', pin: '0101', fee: 0 }] };
const BASE = pageUrl(null, null, true);

const MEASURE = ({ sel }) => {
  const root = document.querySelector(sel); if (!root) return null;
  const b = root.getBoundingClientRect(); const cs = getComputedStyle(root);
  return { h: Math.round(b.height), w: Math.round(b.width), shadow: cs.boxShadow, fw: cs.fontWeight, txt: root.textContent.trim() };
};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];
  const mk = async (who, vp) => {
    const M = { authorize: [], user: 0, logout: 0, other: 0 };
    const ctx = await browser.newContext({ viewport: vp || { width: 1366, height: 860 }, locale: 'ko-KR' });
    await ctx.addInitScript(() => { try { localStorage.setItem('pp_test_noauth', '1'); localStorage.setItem('pp_lastBackup', new Date().toISOString().slice(0, 7)); } catch (e) { } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    await page.route('**/rest/v1/**', r => {
      const req = r.request(); const t = (new URL(req.url()).pathname.split('/rest/v1/')[1] || '').split('?')[0];
      if (req.method() !== 'GET' && req.method() !== 'HEAD') return r.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
      const rows = SNAP[t === 'students_safe' || t === 'students_parent' ? 'students' : t] || [];
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows.map(x => ({ id: x.id, sid: x.sid || null, data: x, updated_at: '2026-12-01T00:00:00Z' }))) });
    });
    await page.route('**/auth/v1/**', r => {
      const u = r.request().url();
      if (/\/auth\/v1\/authorize/.test(u)) {
        M.authorize.push(u);
        // 구글 화면을 건너뛰고 Supabase 가 돌려보내는 모양 그대로 (지어낸 토큰)
        const back = who === 'error'
          ? BASE + '#error=access_denied&error_code=403&error_description=' + encodeURIComponent('User denied')
          : BASE + '#access_token=gg-' + who + '-at&expires_in=3600&refresh_token=gg-' + who + '-rt&token_type=bearer&type=signup';
        return r.fulfill({ status: 302, headers: { location: back }, body: '' });
      }
      if (/\/auth\/v1\/user/.test(u)) {
        M.user++;
        const role = who === 'teacher' ? 'teacher' : '';
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'u-' + who, email: who + '@example.com', app_metadata: role ? { provider: 'google', role } : { provider: 'google' } }) });
      }
      if (/\/auth\/v1\/logout/.test(u)) { M.logout++; return r.fulfill({ status: 204, body: '' }); }
      M.other++;
      return r.fulfill({ status: 400, contentType: 'application/json', body: '{}' });
    });
    await page.route('**/functions/v1/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await wait(1500);
    return { ctx, page, M };
  };
  const clickGoogle = async page => {
    await page.evaluate(() => landRole('teacher'));
    await Promise.all([page.waitForNavigation({ timeout: 20000 }).catch(() => { }), page.evaluate(() => document.getElementById('land-google').click())]);
    await wait(2500);
  };

  console.log('\n[단추]');
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    const { ctx, page } = await mk('teacher', vp);
    await page.evaluate(() => landRole('teacher'));
    const m = await page.evaluate(MEASURE, { sel: '#land-google' });
    const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok('[Google 계정으로 로그인] — 비밀번호 단추 아래 · 44px 이상 · 그림자 없음 · 굵기 600 · 넘침 없음 (' + vp.width + 'px)', m && /Google 계정으로 로그인/.test(m.txt) && m.h >= 44 && m.shadow === 'none' && m.fw === '600' && !ov, JSON.stringify(m));
    await page.screenshot({ path: path.join(OUT, 'land_' + vp.width + 'px.png') });
    await ctx.close();
  }

  console.log('\n[선생님 구글 계정]');
  {
    const { ctx, page, M } = await mk('teacher');
    await clickGoogle(page);
    const r = await page.evaluate(() => ({ scr: document.querySelector('.screen.active')?.id, hash: location.hash, role: ppAuthRole(), tok: (JSON.parse(sessionStorage.getItem('pp_auth') || 'null') || {}).access_token || '', sess: localStorage.getItem('pp_session') }));
    const a = M.authorize[0] || '';
    ok('누르면 Supabase authorize 로 — provider=google · 돌아올 주소는 지금 앱 주소', /provider=google/.test(a) && decodeURIComponent((/redirect_to=([^&]+)/.exec(a) || [])[1] || '') === BASE.replace(/index\.html$/, 'index.html'), a);
    ok('돌아오면 선생님 화면 · 선생님 토큰 저장 · 주소의 토큰을 지운다', r.scr === 's-teacher' && r.role === 'teacher' && r.tok === 'gg-teacher-at' && !/access_token/.test(r.hash) && /teacher/.test(r.sess || ''), JSON.stringify(r));
    ok('계정은 서버에 물어서 확인한다 (/auth/v1/user 1번)', M.user === 1, 'user ' + M.user);
    await page.reload({ waitUntil: 'domcontentloaded' }); await wait(2000);
    ok('새로고침 뒤에도 선생님 화면', (await page.evaluate(() => document.querySelector('.screen.active')?.id)) === 's-teacher');
    await ctx.close();
  }

  console.log('\n[선생님이 아닌 구글 계정 · 취소]');
  {
    const { ctx, page, M } = await mk('stranger', { width: 390, height: 844 });
    await clickGoogle(page);
    const r = await page.evaluate(() => ({ scr: document.querySelector('.screen.active')?.id, err: (document.getElementById('land-err') || {}).textContent || '', why: (document.getElementById('land-why') || {}).textContent || '', auth: sessionStorage.getItem('pp_auth'), hash: location.hash }));
    ok("선생님이 아닌 구글 계정 — 첫 화면 · '이 구글 계정은 선생님 계정이 아니에요' · 토큰 남기지 않음 · 세션 끊기", r.scr === 's-land' && /이 구글 계정은 선생님 계정이 아니에요/.test(r.err) && !r.auth && M.logout === 1 && !/access_token/.test(r.hash), JSON.stringify(r) + ' logout ' + M.logout);
    await page.screenshot({ path: path.join(OUT, 'not_teacher.png') });
    await ctx.close();
  }
  {
    const { ctx, page } = await mk('error');
    await clickGoogle(page);
    const r = await page.evaluate(() => ({ scr: document.querySelector('.screen.active')?.id, err: (document.getElementById('land-err') || {}).textContent || '', hash: location.hash }));
    ok("구글에서 취소·오류 — '구글 로그인을 마치지 못했어요 — 다시 해 주세요'", r.scr === 's-land' && /구글 로그인을 마치지 못했어요/.test(r.err) && !/error=/.test(r.hash), JSON.stringify(r));
    await ctx.close();
  }

  console.log('\n콘솔 오류 ' + errs.length + '건' + (errs.length ? '\n  ' + errs.slice(0, 5).join('\n  ') : ''));
  ok('콘솔 오류 없음', errs.length === 0);
  console.log('\n' + (global.__PP_GUARD ? global.__PP_GUARD.guardLine() : ''));
  console.log((fail.length ? '❌' : '✅') + ' 통과 ' + pass.length + ' / 실패 ' + fail.length);
  await browser.close();
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
