// Page & Pencil — ext-sync 의 '누가 부르는가' 확인 (순수 함수, 2026-11-28)
// 선생님으로 로그인한 토큰만 통과한다. anon 키만으로는 401.
// 확인 방법은 RLS 의 pp_is_teacher() 와 같은 기준이다 — Auth 사용자의 app_metadata.role === 'teacher'.
// fetchFn 을 밖에서 받아 node 검사에서 가짜로 바꿔 끼울 수 있다.

const b64uJson = (s) => {
  try {
    const p = s.replace(/-/g, '+').replace(/_/g, '/');
    const pad = p + '='.repeat((4 - (p.length % 4)) % 4);
    const txt = typeof atob === 'function' ? atob(pad) : Buffer.from(pad, 'base64').toString('binary');
    return JSON.parse(decodeURIComponent(escape(txt)));
  } catch (e) { return null; }
};

// 돌려주는 값: {ok:true} · {ok:false, status:401|403}
export async function checkTeacher(authHeader, env, fetchFn) {
  const token = String(authHeader || '').replace(/^Bearer\s+/i, '').trim();
  const anon = String((env && env.anonKey) || '');
  if (!token || (anon && token === anon)) return { ok: false, status: 401 };
  const parts = token.split('.');
  const payload = parts.length === 3 ? b64uJson(parts[1]) : null;
  // anon·service 키는 role 이 'anon'·'service_role' 이다 — 로그인한 사람의 토큰만 'authenticated'
  if (!payload || payload.role !== 'authenticated') return { ok: false, status: 401 };
  if (payload.exp && payload.exp * 1000 < Date.now()) return { ok: false, status: 401 };
  // 서명·만료는 Auth 서버에 묻는다 (토큰을 직접 믿지 않는다)
  let user = null;
  try {
    const r = await fetchFn(String(env.url || '') + '/auth/v1/user', {
      headers: { apikey: anon, Authorization: 'Bearer ' + token },
    });
    if (!r || !r.ok) return { ok: false, status: 401 };
    user = await r.json();
  } catch (e) { return { ok: false, status: 401 }; }
  const role = user && user.app_metadata && user.app_metadata.role;
  if (role !== 'teacher') return { ok: false, status: 403 };
  return { ok: true };
}
