const BOOK_DB=[];

// ── SUPABASE CONFIG (fetch 직접 호출) ──
const SUPA_URL='https://pznpcewwdsbxwibpnapn.supabase.co';
const SUPA_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB6bnBjZXd3ZHNieHdpYnBuYXBuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4NjQ4NzUsImV4cCI6MjA5NTQ0MDg3NX0.fzXJKPfcxR-vrgsFbgt6-5sMEjtUH2p_rPsv6XjHe-c';
// ── SUPABASE AUTH 세션 (2026-11-08, AUTH_PLAN 2단계: 병행) ──
// 토큰이 있으면 그 토큰으로, 없으면 지금까지처럼 공개 anon 키로 요청한다.
// 그래서 이 단계에서는 서버가 준비되지 않아도 앱이 그대로 돈다.
//
// 보관 위치
//   access_token  : sessionStorage 만 (탭을 닫으면 사라진다)
//   refresh_token : 선생님 = sessionStorage, 학생·학부모 = localStorage
//     학생은 지금도 localStorage 의 pp_session 으로 다시 열어도 로그인 상태가 유지된다.
//     그 경험을 지키려면 refresh_token 이 살아 있어야 한다. 대신 그 토큰으로 할 수 있는 일은
//     '그 학생 자기 데이터' 뿐이고, 로그아웃하면 서버에서 폐기한다.
//     (선생님 토큰은 전부를 볼 수 있으므로 탭을 닫으면 사라지게 둔다.)
// ── 폴백 스위치 (AUTH_PLAN 3단계에서 false 로) ──
// true  : 서버 로그인이 안 되면 지금까지의 방식(브라우저 PIN 대조·settings.pw)으로 들어간다.
// false : 서버 로그인만 쓴다. anon 권한을 닫기(auth_step3_close_anon.sql) **전에** 이 값을
//         false 로 바꿔 배포하고, 하루 이틀 문제가 없는지 본 뒤에 SQL 을 실행한다.
const PP_AUTH_FALLBACK=false;   // 2026-12-03 3단계 — 서버 로그인만 (Todd 확인: 학생·학부모가 새 ?t= 링크로 들어오고 402 정리됨)
const PP_AUTH_KEY='pp_auth';        // sessionStorage
const PP_RT_KEY='pp_auth_rt';       // localStorage (학생·학부모만)
let _ppAuth=null,_ppRefreshing=null;
function _ppAuthLoad(){
  if(_ppAuth)return _ppAuth;
  try{const s=sessionStorage.getItem(PP_AUTH_KEY);if(s)_ppAuth=JSON.parse(s);}catch(e){}
  if(!_ppAuth){
    // 탭을 새로 열었다 — 학생·학부모는 저장해 둔 refresh_token 으로 되살린다
    try{const rt=localStorage.getItem(PP_RT_KEY);if(rt)_ppAuth=JSON.parse(rt);}catch(e){}
  }
  return _ppAuth;
}
function _ppAuthSave(a){
  _ppAuth=a||null;
  try{
    if(a)sessionStorage.setItem(PP_AUTH_KEY,JSON.stringify(a));
    else sessionStorage.removeItem(PP_AUTH_KEY);
  }catch(e){}
  try{
    if(a&&a.role&&a.role!=='teacher')localStorage.setItem(PP_RT_KEY,JSON.stringify({role:a.role,sid:a.sid,refresh_token:a.refresh_token}));
    else localStorage.removeItem(PP_RT_KEY);
  }catch(e){}
}
function ppSession(){const a=_ppAuthLoad();return (a&&a.refresh_token)?a:null;}
function ppAccessToken(){
  const a=_ppAuthLoad();
  return (a&&a.access_token)?a.access_token:'';
}
// 선생님 토큰인지 (화면 표시용)
function ppAuthRole(){const a=_ppAuthLoad();return a?(a.role||''):'';}
// 토큰이 있으면 그걸로, 없으면 공개 anon 키로.
function ppHeaders(extra){
  const t=ppAccessToken();
  return Object.assign({
    'apikey':SUPA_KEY,
    'Authorization':'Bearer '+(t||SUPA_KEY),
    'Content-Type':'application/json',
    'Prefer':'return=minimal',
  },extra||{});
}
async function ppRefresh(){
  const a=_ppAuthLoad();
  if(!a||!a.refresh_token)return false;
  if(_ppRefreshing)return _ppRefreshing;          // 동시에 여러 요청이 401 이면 한 번만
  _ppRefreshing=(async()=>{
    try{
      const r=await fetch(SUPA_URL+'/auth/v1/token?grant_type=refresh_token',{
        method:'POST',headers:{'apikey':SUPA_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({refresh_token:a.refresh_token})});
      if(!r.ok){_ppAuthSave(null);ppAuthGone('로그인 시간이 지났어요 — 다시 들어와 주세요');return false;}
      const d=await r.json();
      if(!d||!d.access_token){_ppAuthSave(null);ppAuthGone('로그인 시간이 지났어요 — 다시 들어와 주세요');return false;}
      _ppAuthSave({...a,access_token:d.access_token,refresh_token:d.refresh_token||a.refresh_token,
        expires_at:Date.now()+((d.expires_in||3600)*1000)});
      return true;
    }catch(e){return false;}
    finally{_ppRefreshing=null;}
  })();
  return _ppRefreshing;
}
// 만료가 가까우면 미리 갱신 — 수업 중에 끊기지 않게
async function ppEnsureFresh(){
  const a=_ppAuthLoad();
  if(!a||!a.refresh_token)return;
  if(!a.access_token||!a.expires_at||a.expires_at-Date.now()<60000)await ppRefresh();
}
// 선생님 로그인 (이메일+비밀번호). 실패하면 null 을 돌려주고 호출한 쪽이 옛 방식으로 폴백한다.
let _ppLoginWhy='';   // 마지막 선생님 로그인이 왜 안 됐나 — 'bad'(비밀번호 틀림) · 'net'(서버에 닿지 못함)
async function ppLoginTeacher(email,password){
  _ppLoginWhy='';
  try{
    const r=await fetch(SUPA_URL+'/auth/v1/token?grant_type=password',{
      method:'POST',headers:{'apikey':SUPA_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({email,password})});
    if(!r.ok){_ppLoginWhy=(r.status===400||r.status===401||r.status===422)?'bad':'net';return null;}
    const d=await r.json();
    if(!d||!d.access_token){_ppLoginWhy='net';return null;}
    _ppAuthSave({role:'teacher',sid:'',access_token:d.access_token,refresh_token:d.refresh_token,
      expires_at:Date.now()+((d.expires_in||3600)*1000)});
    return d;
  }catch(e){_ppLoginWhy='net';return null;}
}
function ppLoginWhy(){return _ppLoginWhy;}
// ── 구글로 로그인 (선생님, 2026-12-06) ─────────────────────────────────────
// Supabase Auth 의 구글 연결을 쓴다. 구글에서 돌아오면 주소 뒤(#)에 토큰이 붙어 온다(implicit flow).
// 그 계정이 선생님(app_metadata.role === 'teacher')일 때만 선생님 화면을 연다.
// 구글 이메일이 선생님 계정 이메일과 같으면 Supabase 가 같은 계정에 이어 붙인다 → 선생님 표식이 그대로 있다.
// 준비(대시보드): Authentication → Providers → Google 켜기 + Redirect URLs 에 앱 주소 (supabase/auth_google_setup.md)
function ppGoogleRedirectTo(){
  try{return location.origin+location.pathname;}catch(e){return '';}
}
function ppGoogleLoginStart(){
  const to=ppGoogleRedirectTo();
  try{sessionStorage.setItem('pp_google_pending','1');}catch(e){}
  location.assign(SUPA_URL+'/auth/v1/authorize?provider=google&redirect_to='+encodeURIComponent(to));
}
// 구글에서 돌아왔나 — 주소 뒤의 토큰·오류를 읽고 지운다.
// 돌려주는 값: null(구글에서 돌아온 게 아님) · {ok:true} · {ok:false, why}
async function ppGoogleReturn(){
  let h='';
  try{h=String(location.hash||'').replace(/^#/,'');}catch(e){}
  const pending=(()=>{try{return sessionStorage.getItem('pp_google_pending')==='1';}catch(e){return false;}})();
  if(!h||(!/access_token=/.test(h)&&!/error=/.test(h)))return null;
  const p=new URLSearchParams(h);
  try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}   // 토큰을 주소에 남기지 않는다
  try{sessionStorage.removeItem('pp_google_pending');}catch(e){}
  if(p.get('error')){
    return {ok:false,why:'구글 로그인을 마치지 못했어요 — 다시 해 주세요'};
  }
  const at=p.get('access_token')||'',rt=p.get('refresh_token')||'';
  const exp=+(p.get('expires_in')||3600);
  if(!at)return {ok:false,why:'구글 로그인을 마치지 못했어요 — 다시 해 주세요'};
  // 누구의 토큰인가 — 서버에 묻는다 (토큰을 직접 믿지 않는다)
  let user=null;
  try{
    const r=await fetch(SUPA_URL+'/auth/v1/user',{headers:{'apikey':SUPA_KEY,'Authorization':'Bearer '+at}});
    if(!r.ok)return {ok:false,why:'서버에 연결하지 못했어요 — 잠시 뒤 다시 해 주세요'};
    user=await r.json();
  }catch(e){return {ok:false,why:'서버에 연결하지 못했어요 — 잠시 뒤 다시 해 주세요'};}
  const role=user&&user.app_metadata&&user.app_metadata.role;
  if(role!=='teacher'){
    // 선생님이 아닌 구글 계정 — 받은 세션은 서버에서 바로 끊는다
    try{await fetch(SUPA_URL+'/auth/v1/logout',{method:'POST',headers:{'apikey':SUPA_KEY,'Authorization':'Bearer '+at,'Content-Type':'application/json'}});}catch(e){}
    return {ok:false,why:'이 구글 계정은 선생님 계정이 아니에요'+((user&&user.email)?' ('+user.email+')':'')};
  }
  _ppAuthSave({role:'teacher',sid:'',access_token:at,refresh_token:rt,expires_at:Date.now()+exp*1000});
  return {ok:true,email:(user&&user.email)||''};
}
// ── 서버 로그인만 남은 뒤(3단계) ── 세션이 끊기면 로그인 화면으로 돌려보내고 이유를 한 줄로
// (빈 화면·무한 로딩 대신). 폴백이 켜져 있으면 지금까지처럼 아무것도 하지 않는다.
let _ppGoneAt=0;
function ppAuthGone(why){
  if(PP_AUTH_FALLBACK)return;
  if(Date.now()-_ppGoneAt<3000)return;          // 동시에 여러 요청이 401 이어도 한 번만
  _ppGoneAt=Date.now();
  try{_ppAuthSave(null);}catch(e){}
  try{if(typeof clearSession==='function')clearSession();}catch(e){}
  try{if(typeof ppResetCache==='function')ppResetCache();}catch(e){}
  try{if(typeof showLoading==='function')showLoading(false);}catch(e){}
  try{if(typeof show==='function')show('s-land');}catch(e){}
  ppLandWhy(why||'로그인이 끝났어요 — 다시 들어와 주세요');
}
// 첫 화면 맨 위 한 줄 안내 (로그인 시간이 지남 등)
function ppLandWhy(msg){
  if(typeof document==='undefined')return;
  const land=document.getElementById('s-land');
  let el=document.getElementById('land-why');
  if(!msg){if(el)el.remove();return;}
  if(!el&&land){el=document.createElement('div');el.id='land-why';el.className='land-why';el.setAttribute('role','status');land.insertBefore(el,land.firstChild);}
  if(el)el.textContent=msg;
}
// 옛 QR 링크(?pin=) — 3단계부터는 쓸 수 없다. 자료를 받지 않고 이 한 화면만 보인다
function ppOldLinkScreen(){
  if(typeof document==='undefined')return;
  if(document.getElementById('pp-oldlink-screen'))return;
  const d=document.createElement('div');
  d.id='pp-oldlink-screen';
  d.className='pp-limit-screen pp-oldlink';
  d.setAttribute('role','alert');
  d.innerHTML='<div class="pp-limit-box">'
    +'<div class="pp-limit-t">링크가 바뀌었어요</div>'
    +'<div class="pp-limit-s">선생님께 새 링크를 받아 주세요.</div>'
    +'<div class="pp-limit-s2">예전에 받은 QR·링크는 이제 쓸 수 없어요.</div></div>';
  document.body.appendChild(d);
}
// 학생·학부모 로그인 (login 엣지 함수).
// 돌려주는 값: {ok:true,...} / {ok:false,hard:true} = PIN 이 틀림(폴백 금지)
//              {ok:false,hard:false} = 함수가 없거나 네트워크 오류(옛 방식으로 폴백)
async function ppLoginPin(role,opts){
  if(window._ppLoginFnOff===true)return {ok:false,hard:false,why:'함수 없음'};
  try{
    const r=await fetch(SUPA_URL+'/functions/v1/login',{
      method:'POST',headers:{'apikey':SUPA_KEY,'Authorization':'Bearer '+SUPA_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({role,...(opts||{})})});
    if(r.status===404||r.status===503){window._ppLoginFnOff=true;return {ok:false,hard:false,why:'함수 미배포'};}
    const d=await r.json().catch(()=>({}));
    if(r.ok&&d&&d.access_token){
      _ppAuthSave({role,sid:d.sid||'',name:d.name||'',access_token:d.access_token,
        refresh_token:d.refresh_token,expires_at:Date.now()+((d.expires_in||3600)*1000)});
      return {ok:true,sid:d.sid,name:d.name};
    }
    // 401·409·429 는 '서버가 판단한 실패' — 옛 방식으로 돌아가면 막은 의미가 없다
    if(r.status===401||r.status===409||r.status===429)
      return {ok:false,hard:true,why:(d&&d.error&&d.error.message)||'로그인 실패',candidates:(d&&d.candidates)||null};
    return {ok:false,hard:false,why:(d&&d.error&&d.error.message)||('HTTP '+r.status)};
  }catch(e){return {ok:false,hard:false,why:e.message};}
}
async function ppLogout(){
  const t=ppAccessToken();
  if(t){
    try{await fetch(SUPA_URL+'/auth/v1/logout',{method:'POST',
      headers:{'apikey':SUPA_KEY,'Authorization':'Bearer '+t,'Content-Type':'application/json'}});}catch(e){}
  }
  _ppAuthSave(null);
}
// REST 호출 한 겹 — 401 이면 토큰을 한 번 갱신하고 다시 보낸다.
// ── 체험 모드(샌드박스) ───────────────────────────────────────
// 선생님이 학생 화면 기능(단어 학습 등)을 직접 눌러 볼 때, 학생의 실제 기록이 바뀌면 안 된다.
// 체험 모드가 켜져 있는 동안 DB 쓰기는 전부 막고 '무엇을 쓰려 했는지'만 모아 둔다. 읽기는 그대로.
// 화면은 평소처럼 움직여야 하니 _cache 는 그대로 두고, 나갈 때 건드린 표만 서버에서 다시 받아 되돌린다.
let PP_SANDBOX=false;
const _sbLog=[];
// 학생 앱이 쓰는 표 → _cache 키. 여기 없는 표는 체험 모드에서 되돌리지 않는다(쓰기는 어차피 막힌다).
const _SB_CACHE_KEY={students:'students',lessons:'lessons',tests:'tests',readings:'readings',logs:'logs',
  notices:'notices',homeworks:'homeworks',assignments:'assignments',messages:'messages',vocab_cards:'vocab_cards'};
const _SB_WHOLE=['students','notices'];     // sid 로 나뉘지 않는 표 — 통째로 다시 받는다
function ppSandbox(){return PP_SANDBOX;}
function _sbNote(table,what){
  if(_sbLog.length<500)_sbLog.push({at:new Date().toISOString(),table,what});
}
function ppSandboxOn(){
  PP_SANDBOX=true;_sbLog.length=0;
  // 이 기기의 로컬 기록(연속 학습·도장 이력 등)도 되돌릴 수 있게 떠 둔다
  try{_sbLS=Object.keys(localStorage).filter(k=>k.indexOf('pp_')===0).map(k=>[k,localStorage.getItem(k)]);}catch(e){_sbLS=null;}
  // 체험하려면 그 학생으로 로그인해야 한다 — 선생님 세션은 떠 뒀다가 나올 때 그대로 돌려준다.
  // (서버 로그아웃은 하지 않는다. 학생이 자기 폰에서 쓰고 있는 세션까지 끊길 수 있다)
  _sbAuth=_ppAuthLoad()?JSON.parse(JSON.stringify(_ppAuth)):null;
}
let _sbLS=null,_sbAuth=null;
// 체험 중에 새로고침·탭 닫기로 빠져나가도 이 기기가 학생으로 로그인된 채 남지 않게
try{window.addEventListener('beforeunload',()=>{
  if(!PP_SANDBOX||!_sbLS)return;
  try{
    Object.keys(localStorage).filter(k=>k.indexOf('pp_')===0).forEach(k=>localStorage.removeItem(k));
    _sbLS.forEach(([k,v])=>{if(v!=null)localStorage.setItem(k,v);});
  }catch(e){}
});}catch(e){}
// 체험 모드 종료 — 건드린 표만 서버에서 다시 받아 캐시를 원래대로 돌린다.
async function ppSandboxOff(sid){
  if(!PP_SANDBOX)return [];
  PP_SANDBOX=false;
  const touched=[...new Set(_sbLog.map(x=>x.table))].filter(t=>_SB_CACHE_KEY[t]);
  for(const t of touched){
    const key=_SB_CACHE_KEY[t];
    try{
      if(_SB_WHOLE.includes(t)){
        const rows=await supaFetch(t,'',true);
        if(rows)_cache[key]=rows.map(r=>r.data||r).filter(d=>d&&!d._deleted);
      }else if(sid){
        const rows=await supaFetchBySid(t,sid);
        _cache[key]=(_cache[key]||[]).filter(r=>r&&r.sid!==sid).concat(rows);
      }
    }catch(e){console.warn('체험 모드 되돌리기 실패:',t,e);}
  }
  // 표를 다시 받는 데 학생 토큰이 필요하므로, 세션 되돌리기는 그 뒤에
  try{_ppAuthSave(_sbAuth);}catch(e){}
  _sbAuth=null;
  if(_sbLS){
    try{
      Object.keys(localStorage).filter(k=>k.indexOf('pp_')===0).forEach(k=>localStorage.removeItem(k));
      _sbLS.forEach(([k,v])=>{if(v!=null)localStorage.setItem(k,v);});
    }catch(e){}
    _sbLS=null;
  }
  return _sbLog.splice(0);
}
async function ppFetch(url,opts){
  opts=opts||{};
  // 체험 모드에서는 데이터 쓰기를 서버로 보내지 않는다 (읽기·엣지 함수는 그대로)
  const _m=String((opts.method||'GET')).toUpperCase();
  if(PP_SANDBOX&&_m!=='GET'&&_m!=='HEAD'&&/\/rest\/v1\//.test(String(url))){
    _sbNote(String(url).split('/rest/v1/')[1].split('?')[0],_m);
    return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});
  }
  if(ppSession())await ppEnsureFresh();
  let r=await fetch(url,opts);
  if(r.status===401&&ppSession()){
    const ok=await ppRefresh();
    if(!ok&&!PP_AUTH_FALLBACK)return r;   // 3단계 — 공개 키로 다시 보내지 않는다 (ppRefresh 가 로그인 화면으로 보냈다)
    // 갱신에 성공하면 새 토큰으로, 실패하면(세션이 끊김) 공개 키로 한 번 더.
    // 한 번 더 보내지 않으면 그 요청만 빈손으로 끝나 화면 한 곳이 조용히 비어 보인다.
    // (3단계에서 anon 을 닫으면 이 재시도는 그냥 실패하므로 보안이 느슨해지지 않는다)
    let o=opts;
    if(opts.headers&&typeof opts.headers==='object'&&!(opts.headers instanceof Headers)){
      const h={...opts.headers};
      if(h.Authorization)h.Authorization='Bearer '+(ok?(ppAccessToken()||SUPA_KEY):SUPA_KEY);
      o={...opts,headers:h};
    }
    r=await fetch(url,o);
  }
  return r;
}

// 기존 호출부(31곳)가 그대로 쓰도록 같은 이름을 남긴다.
// Authorization 은 **읽을 때마다** 계산한다 — fetch 가 헤더를 읽는 순간,
// 그리고 {...SUPA_HEADERS} 로 복사하는 순간 getter 가 돌아 지금 토큰이 들어간다.
const SUPA_HEADERS={
  'apikey':SUPA_KEY,
  get Authorization(){return 'Bearer '+(ppAccessToken()||SUPA_KEY);},
  'Content-Type':'application/json',
  'Prefer':'return=minimal',
};


// ── 서버 제한 (무료 한도 초과) ────────────────────────────────────────
// 2026-11-15 ~ 11/27 쯤, 한도를 넘은 프로젝트는 요청을 막는다. 막히는 꼴은 셋 가운데 하나다 —
// 모든 요청에 402 · 읽기만 되고 쓰기만 실패 · 프로젝트 일시 정지(연결 실패·5xx).
// 그때 '자료가 없는 것' 처럼 보이거나 '저장된 것' 처럼 보이면 안 된다.
//   · 알아채기: 402 한 번, 또는 잇따른 5xx·연결 실패 세 번 → 제한 중
//   · 제한 중에는 **아무 요청도 보내지 않는다**. 10분에 한 번 가벼운 요청 하나로만 다시 본다.
//   · 읽기는 기기 스냅샷으로 열고, 쓰기는 막고 알린다. 쌓아 두었다 보내지 않는다(겹쳐 쓰기 위험).
const PP_LIMIT_WHEN = '11/27쯤';
const PP_LIMIT_PROBE_MS = 10 * 60 * 1000;
const PP_LIMIT_KEY = 'pp_limited_at';
let _ppLim = null, _ppLimStreak = 0, _ppLimProbeAt = 0, _ppLimProbing = false, _ppLimTimer = 0, _ppLimToastAt = 0;
function ppLimited(){ return !!_ppLim; }
function ppLimitAt(){ return _ppLim ? _ppLim.at : 0; }
function ppLimitWhy(){ return _ppLim ? _ppLim.why : ''; }
function ppLimitSaveMsg(){ return '서버 점검 중이라 저장되지 않아요 — ' + PP_LIMIT_WHEN + ' 풀려요'; }
function ppLimitAiMsg(){ return '서버 점검 중이라 AI·음성을 쓸 수 없어요 — ' + PP_LIMIT_WHEN + ' 풀려요'; }
function ppLimitOn(why){
  if(_ppLim)return;
  _ppLim = { at: Date.now(), why: String(why || '402') };
  try{ localStorage.setItem(PP_LIMIT_KEY, String(_ppLim.at)); }catch(e){}
  try{ console.warn('서버 제한 중으로 봅니다 (' + _ppLim.why + ') — 요청을 보내지 않습니다'); }catch(e){}
  if(!_ppLimTimer)_ppLimTimer = setInterval(()=>{ ppLimitProbe(); }, PP_LIMIT_PROBE_MS);
  try{ ppLimitPaint(); }catch(e){}
}
function ppLimitOff(){
  if(!_ppLim)return;
  _ppLim = null; _ppLimStreak = 0;
  if(_ppLimTimer){ clearInterval(_ppLimTimer); _ppLimTimer = 0; }
  try{ localStorage.removeItem(PP_LIMIT_KEY); }catch(e){}
  try{ ppLimitPaint(); }catch(e){}
  try{ const el = document.getElementById('pp-limit-screen'); if(el)el.remove(); }catch(e){}
}
// 저장·삭제·체크를 누르는 곳에서 맨 먼저 부른다 — true 면 아무것도 하지 않고 돌아간다
function ppBlockWrite(){
  if(!ppLimited())return false;
  const now = Date.now();
  if(now - _ppLimToastAt > 1200){ _ppLimToastAt = now; try{ toast(ppLimitSaveMsg()); }catch(e){} }
  return true;
}
// 10분에 한 번, 가장 가벼운 요청 하나로 풀렸는지 본다 (감싸지 않은 fetch 로 보낸다)
async function ppLimitProbe(){
  if(_ppLimProbing)return !ppLimited();
  if(!_ppLim)return true;
  const now = Date.now();
  if(_ppLimProbeAt && now - _ppLimProbeAt < 30 * 1000)return false;   // 너무 자주 묻지 않는다
  _ppLimProbing = true; _ppLimProbeAt = now;
  try{
    const r = await _ppRawFetch(SUPA_URL + '/rest/v1/settings?select=key&limit=1',
      { headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + SUPA_KEY } });
    if(r && r.ok){ ppLimitOff(); return true; }
    return false;
  }catch(e){ return false; }
  finally{ _ppLimProbing = false; _ppLimProbeAt = Date.now(); }
}
// 우리 서버로 가는 길은 여럿이다(ppFetch·직접 fetch·엣지 함수·로그인). 한 곳에서 보려고 fetch 를 감싼다.
const _ppRawFetch = (typeof fetch === 'function') ? fetch.bind(typeof window !== 'undefined' ? window : globalThis) : null;
function _ppOurs(u){ const x = String(u || ''); return !!SUPA_URL && x.indexOf(SUPA_URL) === 0; }
function _ppLimitReply(){
  return new Response(JSON.stringify({ message: '서버 점검 중입니다 (한도 초과)', code: 'pp_limited' }),
    { status: 402, headers: { 'Content-Type': 'application/json' } });
}
if(_ppRawFetch && typeof window !== 'undefined'){
  window.fetch = async function(u, o){
    const url = (u && u.url) || String(u || '');
    if(!_ppOurs(url))return _ppRawFetch(u, o);
    if(_ppLim)return _ppLimitReply();                 // 제한 중 — 보내지 않는다
    try{
      const r = await _ppRawFetch(u, o);
      if(r.status === 402)ppLimitOn('402');
      else if(r.status >= 500){ if(++_ppLimStreak >= 3)ppLimitOn('5xx ' + r.status); }
      else { _ppLimStreak = 0; }
      return r;
    }catch(e){
      if(++_ppLimStreak >= 3)ppLimitOn('연결 실패');
      throw e;
    }
  };
}
// 앞서 막힌 적이 있으면(한 시간 안) 켜 둔 채로 시작한다 — 열자마자 열다섯 번 보내지 않게.
// 부팅할 때 한 번만 다시 묻는다 (loadAllDataFast).
try{
  const _at = +(localStorage.getItem(PP_LIMIT_KEY) || 0);
  if(_at && Date.now() - _at < 60 * 60 * 1000){ _ppLim = { at: _at, why: '앞서 막힘' }; }
  else if(_at){ localStorage.removeItem(PP_LIMIT_KEY); }
}catch(e){}

// ── 알리는 띠·안내 화면 ────────────────────────────────────────────────
const PP_LIMIT_BAR = {
  's-teacher': '서버 한도 초과로 지금은 보기만 됩니다(' + PP_LIMIT_WHEN + ' 풀림). 수업 기록은 따로 적어 두세요.',
  's-student': '앱 점검 중이에요(' + PP_LIMIT_WHEN + '까지). 숙제는 선생님이 따로 알려 드려요.',
  's-parent': '앱 점검 중입니다(' + PP_LIMIT_WHEN + '까지). 수업 내용은 선생님이 따로 알려 드립니다.',
};
// AI·음성 단추 (제한 중에는 꺼 둔다)
const PP_LIMIT_AI_FN = /isoGenerate|isoCardGo|tuMakeUnitAudio|ppMakeAudio|aiPolish|lesAiPolish/;
function ppLimitPaint(){
  if(typeof document === 'undefined')return;
  const on = ppLimited();
  try{ document.body.classList.toggle('pp-limited', on); }catch(e){}
  Object.keys(PP_LIMIT_BAR).forEach(id=>{
    const sc = document.getElementById(id); if(!sc)return;
    let bar = sc.querySelector(':scope > .pp-limit-bar');
    if(!on){ if(bar)bar.remove(); return; }
    if(!bar){
      bar = document.createElement('div');
      bar.className = 'pp-limit-bar';
      sc.insertBefore(bar, sc.firstChild);
    }
    bar.textContent = PP_LIMIT_BAR[id];
  });
  // AI·음성 단추 · 저장 단추
  try{
    document.querySelectorAll('button[onclick]').forEach(b=>{
      const oc = b.getAttribute('onclick') || '';
      const isSave = (typeof PP_LIMIT_SAVE_FN !== 'undefined') && PP_LIMIT_SAVE_FN.test(oc);
      if(!PP_LIMIT_AI_FN.test(oc) && !isSave)return;
      if(on){ b.dataset.ppLimOff = '1'; b.disabled = true; b.title = isSave ? ppLimitSaveMsg() : ppLimitAiMsg(); }
      else if(b.dataset.ppLimOff){ delete b.dataset.ppLimOff; b.disabled = false; b.title = ''; }
    });
  }catch(e){}
}
// 스냅샷도 없을 때 보여 주는 한 화면 (닫을 수 없다)
function ppLimitScreen(){
  if(typeof document === 'undefined')return;
  if(document.getElementById('pp-limit-screen'))return;
  const d = document.createElement('div');
  d.id = 'pp-limit-screen';
  d.className = 'pp-limit-screen';
  d.innerHTML = '<div class="pp-limit-box">' +
    '<div class="pp-limit-emoji">🛠️</div>' +
    '<div class="pp-limit-t">서버 점검 중입니다</div>' +
    '<div class="pp-limit-s">서버 한도가 차서 ' + PP_LIMIT_WHEN + '까지 자료를 받아올 수 없어요.<br>' +
    '이 기기에 받아 둔 자료가 있으면 그대로 보실 수 있고, 저장은 풀린 뒤에 됩니다.</div>' +
    '<div class="pp-limit-s2">수업 기록은 종이에 적어 두세요. 풀리면 저절로 돌아옵니다.</div></div>';
  document.body.appendChild(d);
}

// ── 어휘 레벨 조회 헬퍼 ──
const DOLCH_LABEL={pk:'Dolch Pre-K',k:'Dolch K',g1:'Dolch 1',g2:'Dolch 2',g3:'Dolch 3'};
function getWordLevel(word){
  const w=(word||'').toLowerCase().trim();
  const dolch=DOLCH_WORDS[w]||null;
  const cefr=OXFORD_CEFR[w]||null;
  const fry=FRY_WORDS[w]||null;
  const fryGroup=fry?'Fry '+Math.ceil(fry/100)+'00':'';
  const display=cefr||( dolch?DOLCH_LABEL[dolch]:'')||fryGroup;
  return {dolch,cefr,fry,display};
}

// fetch 기반 Supabase REST API 헬퍼
const supa={
  from(table){
    const base=SUPA_URL+'/rest/v1/'+table;
    return {
      async select(cols='*'){
        const r=await fetch(base+'?select='+cols,{headers:SUPA_HEADERS});
        if(!r.ok)throw new Error(await r.text());
        return {data:await r.json(),error:null};
      },
      async order(col,{ascending=true}={}){
        const dir=ascending?'asc':'desc';
        const r=await fetch(base+'?select=*&order='+col+'.'+dir,{headers:SUPA_HEADERS});
        if(!r.ok)throw new Error(await r.text());
        return {data:await r.json(),error:null};
      },
      async upsert(row,opts={}){
        const h={...SUPA_HEADERS,'Prefer':'resolution=merge-duplicates,return=minimal'};
        const r=await fetch(base,{method:'POST',headers:h,body:JSON.stringify(row)});
        if(!r.ok){const t=await r.text();return {error:{message:t}};}
        return {error:null};
      },
      async delete(){
        return {eq:async(col,val)=>{
          const r=await fetch(base+'?'+col+'=eq.'+encodeURIComponent(val),{method:'DELETE',headers:SUPA_HEADERS});
          if(!r.ok){const t=await r.text();return {error:{message:t}};}
          return {error:null};
        }};
      },
      eq(col,val){
        return {
          async single(){
            const r=await fetch(base+'?'+col+'=eq.'+encodeURIComponent(val)+'&limit=1',{headers:{...SUPA_HEADERS,'Accept':'application/vnd.pgrst.object+json'}});
            if(r.status===406||r.status===404)return {data:null,error:null};
            if(!r.ok)return {data:null,error:{message:await r.text()}};
            return {data:await r.json(),error:null};
          }
        };
      }
    };
  },
  channel(name){
    // Realtime — EventSource 기반 폴링으로 구현
    const handlers=[];
    return {
      on(event,filter,cb){handlers.push({event,filter,cb});return this;},
      subscribe(){startPolling(handlers);return this;}
    };
  }
};

// ── 인메모리 캐시 (Supabase → 로컬 캐시 → UI) ──
const _cache={
  students:[],lessons:[],tests:[],readings:[],logs:[],
  library:[],notices:[],settings:{},vocab_cards:[],homeworks:[],assignments:[],textbooks:[],messages:[],globalClasses:[],monthlyReports:[],examSchedules:[],examSchedules:[]
};

// ── DATA ──
// localStorage는 설정값(pw, apikey, cloud)만 유지
// 학생/수업/테스트/원서/로그/공지는 Supabase
const DB={
  // localStorage 전용 (기기별 설정)
  g(k){try{return JSON.parse(localStorage.getItem('pp_'+k)||'null');}catch{return null;}},
  s(k,v){localStorage.setItem('pp_'+k,JSON.stringify(v));},
  pw(){return _cache.settings.pw||this.g('pw')||'pencil2025';},
  cld(){return this.g('cloud')||{name:'',preset:''};},
  // 'proxy' 는 '키는 서버에 있다' 는 표식이다. 로컬에 키가 없어도 AI 를 켤 수 있게
  // 하는 값이며, callClaudeProxy 가 이 값은 동봉하지 않는다.
  // 덕분에 settings 의 apikey 행을 anon 에게 닫아도(settings_rls.sql) AI 가 멈추지 않는다.
  api(){
    const k=_cache.settings.apikey||this.g('apikey')||'';
    return k||(_cache.settings.aiProxy===true?'proxy':'');
  },
  kakao(){return _cache.settings.kakao||this.g('kakao')||{phone:'',openchat:''};},
  reports(){return ppLive(_cache.monthlyReports);},
  exams(){return ppLive(_cache.examSchedules);},
  counsels(){return ppLive(_cache.counsels);},

  // 캐시에서 읽기 — **휴지통(_deleted) 행은 여기서 한 번 더 거른다** (2026-11-08).
  // loadAllData 는 걸러 담지만, 학생 로그인처럼 캐시를 따로 채우는 길이 있어서
  // 어느 한 곳만 빠져도 '지운 숙제가 보이는' 사고가 난다. 읽는 쪽에서 막는다.
  stus(){return ppLive(_cache.students);},
  // 날짜 내림차순 보장 — 로드가 updated_at 순이라 옛 기록을 수정하면 앞으로 튀는 문제 방지
  less(){return ppLive(_cache.lessons).sort((a,b)=>(b.date||'').localeCompare(a.date||''));},
  tsts(){return ppLive(_cache.tests).sort((a,b)=>(b.date||'').localeCompare(a.date||''));},
  rds(){return ppLive(_cache.readings).sort((a,b)=>(b.date||'').localeCompare(a.date||''));},
  // 읽은 원서 — **같은 책은 한 권으로 센다** (2026-11-08).
  // 같은 책을 여러 수업에 걸쳐 읽으면 readings 에 여러 줄이 남는다(나연: 25종 56줄).
  // 그걸 그대로 세면 '완독 권수'가 부풀고 책장에 같은 책이 여러 번 나온다.
  // 가장 최근 기록 한 줄만 남기고, 읽은 횟수는 _times 로 들고 간다(다시 읽기 표시용).
  // 2026-12-06 feat/orig-one — 읽은 원서는 ppOrigReads 한 곳에서. 여기는 그 위에 '책마다 한 줄(가장 최근)' 로만 묶는다
  allRds(sid){
    if(typeof ppOrigReads==='function'){
      const by=new Map(),out=[];
      ppOrigReads(sid).forEach(r=>{
        const p=by.get(r.key);
        if(p){p._times++;return;}
        const row={...r,id:r.rid||r.key,coverUrl:r.cover,_times:1};delete row.srcs;
        by.set(r.key,row);out.push(row);
      });
      return out;
    }
    const base=ppLive(_cache.readings).filter(r=>r.sid===sid);
    const tbRds=ppLive(_cache.textbooks).filter(t=>t.sid===sid&&t.type==='원서'&&t.completed).map(t=>({...t,date:t.completedDate||''}));
    // 선생님 입력 completedDate 우선 적용 (readings와 textbooks 둘 다 있을 때)
    const tbDateMap=new Map(tbRds.map(t=>[t.title,t.completedDate||'']));
    const merged=base.map(r=>r.title&&tbDateMap.has(r.title)?{...r,date:tbDateMap.get(r.title)||r.date}:r);
    const seen=new Set(merged.map(r=>r.title).filter(Boolean));
    const all=[...merged,...tbRds.filter(t=>t.title&&!seen.has(t.title))].sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    // 제목(기호·대소문자 무시) 또는 bookId 로 묶는다. 둘 다 없으면 묶지 않는다(원문 보존).
    const key=r=>String(r.bookId||'')||String(r.title||'').toLowerCase().replace(/[^a-z0-9가-힣]/g,'');
    const byKey=new Map(),out=[];
    all.forEach(r=>{
      const k=key(r);
      if(!k){out.push(r);return;}
      const prev=byKey.get(k);
      if(!prev){const row={...r,_times:1};byKey.set(k,row);out.push(row);return;}
      prev._times=(prev._times||1)+1;                       // 이미 가장 최근 것이 앞에 있다(날짜 내림차순)
      if(!prev.date&&r.date)prev.date=r.date;
      if(!prev.arLevel&&r.arLevel)prev.arLevel=r.arLevel;
      if(!prev.coverUrl&&r.coverUrl)prev.coverUrl=r.coverUrl;
    });
    return out;
  },
  // ORT 순서 기반 다음 읽을 원서 — 읽음(readings)·원서 기록(textbooks) 어디에도 없는 가장 낮은 ortSeq
  ortNext(sid){
    const n=x=>String(x||'').toLowerCase().replace(/[^a-z0-9가-힣]/g,'');
    const readIds=new Set(),readTitles=new Set();
    (_cache.readings||[]).forEach(r=>{if(r.sid!==sid)return;if(r.bookId)readIds.add(r.bookId);if(r.title)readTitles.add(n(r.title));if(r.bookTitle)readTitles.add(n(r.bookTitle));});
    (_cache.textbooks||[]).forEach(t=>{if(t.sid===sid&&t.type==='원서'&&t.title)readTitles.add(n(t.title));});
    readTitles.delete('');
    return (_cache.library||[]).filter(b=>b.ortSeq!=null)
      .sort((a,b)=>a.ortSeq-b.ortSeq)
      .find(b=>!readIds.has(b.id)&&!readTitles.has(n(b.title)))||null;
  },
  // 리딩로그만 — login 함수가 남기는 보안 기록(type:'login_fail')은 빼고 돌려준다 (2026-11-08)
  logs(){return ppLive(_cache.logs).filter(l=>!l.type||l.type==='reading').sort((a,b)=>(b.date||'').localeCompare(a.date||''));},
  sysLogs(type){return ppLive(_cache.logs).filter(l=>l.type===type);},
  libs(){return ppLive(_cache.library);},

  // 설정 (Supabase settings 테이블)
  acct(){return _cache.settings.acct||{bank:'',number:'',name:'',msg:''};},
  notices_list(){return ppLive(_cache.notices);},
  assigns(){return ppLive(_cache.assignments);},
  hws(){return ppLive(_cache.homeworks);},
  cards(sid){const a=ppLive(_cache.vocab_cards);return sid?a.filter(c=>c.sid===sid):a;},
  tbooks(){return ppLive(_cache.textbooks);},
  msgs(){return ppLive(_cache.messages);},
  classes(){return ppLive(_cache.globalClasses);}
};

// ── Supabase CRUD 헬퍼 ──
async function sbGet(table){
  const {data,error}=await supa.from(table).select('*').order('updated_at',{ascending:false});
  if(error){console.error(table,error);return [];}
  return data.map(r=>r.data||r);
}
async function sbGetSettings(key){
  const {data}=await supa.from('settings').eq('key',key).single();
  return data?data.value:null;
}
async function sbSetSettings(key,value){
  await supa.from('settings').upsert({key,value,updated_at:new Date().toISOString()});
}

// ── REST API 직접 호출 헬퍼 ──
// kind: 'read' 읽기 / 'write' 저장 — 같은 문구를 쓰면 저장 실패에도
// '불러오지 못했습니다'가 떠서 선생님이 무슨 일인지 알 수 없었다.
function handleSupaError(status,kind){
  const w=kind==='write';
  if(status===402){toast(ppLimitSaveMsg());return true;}   // 한도 초과 — 저장되지 않았다고 알린다
  if(status===401||status===403){
    toast(w?'저장 권한이 없습니다. 로그인 상태를 확인해 주세요.':'인증 오류입니다. Supabase RLS 정책을 확인해 주세요.');
    return true;
  }
  if(status===429){
    toast('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.');
    return true;
  }
  if(status>=500){
    toast('서버 오류입니다. 잠시 후 다시 시도해 주세요.');
    return true;
  }
  if(status===400||status===404||status===409){
    toast(w?'저장하지 못했습니다 — 보낸 내용이 서버 형식과 맞지 않습니다 (HTTP '+status+')'
           :'데이터를 불러오지 못했습니다 (HTTP '+status+')');
    return false;
  }
  toast((w?'저장하지 못했습니다 (HTTP ':'데이터를 불러오지 못했습니다 (HTTP ')+status+')');
  return false;
}
async function supaFetch(table,params='',silent=false){
  const ctrl=new AbortController();
  const tid=setTimeout(()=>ctrl.abort(),15000);
  try{
    const r=await ppFetch(SUPA_URL+'/rest/v1/'+table+'?'+params+'&order=updated_at.desc',{headers:SUPA_HEADERS,signal:ctrl.signal});
    clearTimeout(tid);
    if(!r.ok){if(!silent)handleSupaError(r.status);throw new Error('HTTP '+r.status);}
    return r.json();
  }catch(e){
    clearTimeout(tid);
    if(e.name==='AbortError')toast('서버 응답이 느립니다. 잠시 후 다시 시도해 주세요.');
    throw e;
  }
}
// 그 행 하나만 서버에서 다시 읽는다 — 저장 직전 '서버에 지금 무엇이 있나'를 확인할 때.
// 실패하면 null (네트워크가 끊겼다고 저장을 막지는 않는다 — 부르는 쪽이 판단한다)
async function ppFetchRow(table,id){
  try{
    const r=await ppFetch(SUPA_URL+'/rest/v1/'+table+'?id=eq.'+encodeURIComponent(id)+'&select=id,data,sid,updated_at',{headers:SUPA_HEADERS});
    if(!r.ok)return null;
    const rows=await r.json();
    return (rows&&rows[0])?rows[0]:null;
  }catch(e){return null;}
}
// 1000행 초과 테이블을 페이지 단위로 전체 로드 (PostgREST 기본 max-rows=1000 우회)
async function supaFetchAll(table,silent=false){
  const PAGE=1000;
  let all=[],offset=0;
  while(true){
    const ctrl=new AbortController();
    const tid=setTimeout(()=>ctrl.abort(),30000);
    try{
      const r=await ppFetch(`${SUPA_URL}/rest/v1/${table}?limit=${PAGE}&offset=${offset}&order=updated_at.desc,id`,{headers:SUPA_HEADERS,signal:ctrl.signal});   // id 까지 — 같은 시각 줄이 쪽 사이에서 빠졌다 (2026-11-15)
      clearTimeout(tid);
      if(!r.ok){if(!silent)handleSupaError(r.status);break;}
      const rows=await r.json();
      all=all.concat(rows);
      if(rows.length<PAGE)break;
      offset+=PAGE;
    }catch(e){
      clearTimeout(tid);
      if(e.name==='AbortError'&&!silent)toast('서버 응답이 느립니다. 잠시 후 다시 시도해 주세요.');
      break;
    }
  }
  return all;
}
// 쓰기와 백그라운드 새로고침이 겹치면, 저장 전에 떠난 GET 이 저장 뒤에 도착해
// 방금 고친 내용을 캐시에서 지운다(서버에는 새 값이 남아 화면만 옛 값이 된다).
// 쓰기 시각을 남겨, 로드 도중 쓰기가 있었으면 그 회차는 캐시를 건드리지 않는다.
let _lastWriteAt=0,_pendingWrites=0;
async function supaUpsert(table,id,dataObj,sid=null,timeoutMs=15000){
  if(PP_SANDBOX){_sbNote(table,'upsert '+id);return true;}   // 체험 모드 — 저장하지 않는다
  if(ppBlockWrite())return false;                            // 서버 제한 중 — 보내지도, 쌓아 두지도 않는다
  _pendingWrites++;_lastWriteAt=Date.now();
  try{ return await _supaUpsert(table,id,dataObj,sid,timeoutMs); }
  finally{ _pendingWrites--;_lastWriteAt=Date.now(); }
}
async function _supaUpsert(table,id,dataObj,sid=null,timeoutMs=15000){
  const ctrl=new AbortController();
  const tid=setTimeout(()=>ctrl.abort(),timeoutMs);
  try{
    const row={id,data:dataObj,updated_at:new Date().toISOString()};
    if(sid)row.sid=sid;
    const h={...SUPA_HEADERS,'Prefer':'resolution=merge-duplicates,return=minimal'};
    const r=await ppFetch(SUPA_URL+'/rest/v1/'+table,{method:'POST',headers:h,body:JSON.stringify(row),signal:ctrl.signal});
    clearTimeout(tid);
    if(!r.ok){handleSupaError(r.status,'write');throw new Error('HTTP '+r.status);}
    if(typeof _scheduleSnapSave==='function')_scheduleSnapSave();
    return true;
  }catch(e){
    clearTimeout(tid);
    if(e.name==='AbortError')toast('서버 응답이 느립니다. 잠시 후 다시 시도해 주세요.');
    throw e;
  }
}
async function supaDelete(table,id){
  if(PP_SANDBOX){_sbNote(table,'delete '+id);return true;}
  if(ppBlockWrite())return false;
  _pendingWrites++;_lastWriteAt=Date.now();
  try{ return await _supaDelete(table,id); }
  finally{ _pendingWrites--;_lastWriteAt=Date.now(); }
}
async function _supaDelete(table,id){
  const ctrl=new AbortController();
  const tid=setTimeout(()=>ctrl.abort(),15000);
  try{
    const r=await ppFetch(SUPA_URL+'/rest/v1/'+table+'?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:SUPA_HEADERS,signal:ctrl.signal});
    clearTimeout(tid);
    if(!r.ok){const t=await r.text();console.error('delete',table,t);toast('삭제 오류: '+t);return false;}
    return true;
  }catch(e){
    clearTimeout(tid);
    if(e.name==='AbortError')toast('서버 응답이 느립니다. 잠시 후 다시 시도해 주세요.');
    throw e;
  }
}
async function supaDeleteWhere(table,jsonKey,value){
  if(PP_SANDBOX){_sbNote(table,'deleteWhere '+jsonKey);return true;}
  if(ppBlockWrite())return false;
  const ctrl=new AbortController();
  const tid=setTimeout(()=>ctrl.abort(),15000);
  try{
    const r=await ppFetch(SUPA_URL+'/rest/v1/'+table+'?data->>'+encodeURIComponent(jsonKey)+'=eq.'+encodeURIComponent(value),{method:'DELETE',headers:SUPA_HEADERS,signal:ctrl.signal});
    clearTimeout(tid);
    if(!r.ok){const t=await r.text();console.error('deleteWhere',table,jsonKey,t);return false;}
    return true;
  }catch(e){
    clearTimeout(tid);
    if(e.name==='AbortError')toast('서버 응답이 느립니다. 잠시 후 다시 시도해 주세요.');
    return false;
  }
}

// 휴지통(soft delete): 행을 지우는 대신 _deleted 표식으로 보관.
// 로드 시 필터로 숨겨지고, 백업·일괄 탭 휴지통에서 복원 가능. 30일 후 자동 영구 삭제.
async function supaTrash(table,cacheArr,id){
  if(ppBlockWrite())return false;
  const obj=(cacheArr||[]).find(x=>x&&x.id===id);
  if(!obj)return supaDelete(table,id); // 캐시에 없으면 종전대로 하드 삭제
  return supaUpsert(table,id,{...obj,_deleted:true,_deletedAt:new Date().toISOString()},obj.sid||null);
}

async function supaGetSetting(key){
  const ctrl=new AbortController();
  const tid=setTimeout(()=>ctrl.abort(),15000);
  try{
    // ⚠️ Accept: object+json 을 쓰면 행이 없을 때 406이 떠 콘솔이 빨개진다(값 없음은 정상 상황).
    // 배열로 받아 첫 항목을 쓰면 0행이어도 200 [] 이라 조용하다.
    const r=await ppFetch(SUPA_URL+'/rest/v1/settings?key=eq.'+encodeURIComponent(key)+'&select=value&limit=1',{headers:SUPA_HEADERS,signal:ctrl.signal});
    clearTimeout(tid);
    if(!r.ok)return null;
    const d=await r.json();
    return (Array.isArray(d)&&d[0])?d[0].value:null;
  }catch(e){
    clearTimeout(tid);
    if(e.name==='AbortError')toast('서버 응답이 느립니다. 잠시 후 다시 시도해 주세요.');
    throw e;
  }
}
async function supaSetSetting(key,value){
  if(PP_SANDBOX){_sbNote('settings','set '+key);return true;}   // 체험 모드 — 설정도 저장하지 않는다
  const ctrl=new AbortController();
  const tid=setTimeout(()=>ctrl.abort(),15000);
  try{
    const h={...SUPA_HEADERS,'Prefer':'resolution=merge-duplicates,return=minimal'};
    await ppFetch(SUPA_URL+'/rest/v1/settings',{method:'POST',headers:h,body:JSON.stringify({key,value,updated_at:new Date().toISOString()}),signal:ctrl.signal});
    clearTimeout(tid);
  }catch(e){
    clearTimeout(tid);
    if(e.name==='AbortError')toast('서버 응답이 느립니다. 잠시 후 다시 시도해 주세요.');
    throw e;
  }
}

// ── 로컬 스냅샷(IndexedDB): 다음 방문은 즉시 부팅, 뒤에서 최신화 ──
function _idbOpen(){return new Promise((res,rej)=>{const rq=indexedDB.open('pp_cache',1);rq.onupgradeneeded=()=>rq.result.createObjectStore('kv');rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});}
async function idbGet(k){try{const db=await _idbOpen();return await new Promise((res,rej)=>{const g=db.transaction('kv').objectStore('kv').get(k);g.onsuccess=()=>res(g.result);g.onerror=()=>rej(g.error);});}catch(e){return null;}}
async function idbSet(k,v){try{const db=await _idbOpen();await new Promise((res,rej)=>{const p=db.transaction('kv','readwrite').objectStore('kv').put(v,k);p.onsuccess=()=>res();p.onerror=()=>rej(p.error);});}catch(e){}}
async function idbDel(k){try{const db=await _idbOpen();await new Promise((res,rej)=>{const p=db.transaction('kv','readwrite').objectStore('kv').delete(k);p.onsuccess=()=>res();p.onerror=()=>rej(p.error);});}catch(e){}}
// 스냅샷의 주인 — 이 로그인으로 만든 것만 다시 쓴다 (역할·학생 id 가 같을 때만)
function _snapOwner(){
  const s=(typeof loadSession==='function')?loadSession():null;
  return {role:String((s&&s.role)||''),sid:String((s&&s.sid)||'')};
}
function _snapIsMine(snap){
  const me=_snapOwner();
  return !!snap&&String(snap.role||'')===me.role&&String(snap.sid||'')===me.sid;
}
// 로그아웃하면 지운다 (clearSession 이 부른다) — 남겨 두면 다음 사람이 그 데이터로 부팅한다
function ppDropSnapshot(){try{idbDel('pp_cache_v2');}catch(e){}}
// ── 로그인 전에는 데이터를 받지 않는다 (2026-11-08) ──
// 전에는 첫 화면에 들어오기만 해도 focus·타이머가 loadAllData 를 돌려
// 공개 키로 students(전원 · PIN·연락처·수강료 포함)·lessons 를 전부 받아 두었다.
// 3단계(anon 닫기) 뒤에는 그 요청이 실패하므로, 지금부터 로그인한 뒤에만 받는다.
// 폴백 경로(브라우저에서 PIN 대조)만 force=true 로 예외를 쓴다.
function ppMayLoad(){
  try{
    if(typeof ppSession==='function'&&ppSession())return true;
    if(!PP_AUTH_FALLBACK)return false;   // 3단계 — 기기에 남은 pp_session 만으로는 자료를 받지 않는다
    const s=(typeof loadSession==='function')?loadSession():null;
    return !!(s&&s.role);
  }catch(e){return true;}
}
// 로그인·로그아웃 때 캐시를 비운다 — 앞사람 데이터가 남지 않게
function ppResetCache(){
  // 사람에 딸린 것만 비운다. 교재(globalTextbooks·library)는 공용 자료이고 5MB 가 넘어
  // 로그인할 때마다 다시 받으면 전송량이 크다 — 그대로 둔다.
  ['students','lessons','tests','readings','logs','notices','vocab_cards',
   'homeworks','assignments','textbooks','messages','globalClasses','monthlyReports',
   'examSchedules','counsels','worksheets'].forEach(k=>{if(k in _cache)_cache[k]=[];});
  _lastLoadAt=0;
  // 스냅샷은 여기서 지우지 않는다 — 로그아웃(clearSession)이 지운다.
  // 스냅샷은 역할·학생 id 로 주인을 따지므로(_snapIsMine) 다른 사람이 그걸로 부팅하지 않는다.
  // 로그인할 때마다 지우면 교재(5MB 넘음)를 매번 다시 받게 된다.
}
// 로그인 직후 한 곳 — 세션을 적고, 캐시를 비우고, 그 역할로 다시 받는다.
// (학생·학부모 토큰이면 RLS 와 안전 뷰 덕분에 자기 것 + 공용 자료만 내려온다)
async function ppAfterLogin(role,sid){
  try{if(typeof saveSession==='function')saveSession(sid?{role,sid}:{role});}catch(e){}
  ppResetCache();
  await loadAllData();
}
// 학생·학부모 입장 한 곳 — 진입점(첫 화면·키패드·QR·이름 선택)이 모두 이 길로 들어온다
async function ppStudentEnter(sid,name){
  await ppAfterLogin('student',sid);
  const s=((typeof DB!=='undefined'&&DB.stus)?DB.stus():[]).find(x=>x.id===sid)||{id:sid,name:name||''};
  if(typeof loginStudent==='function')await loginStudent(s);
}
async function ppParentEnter(sid){
  await ppAfterLogin('parent',sid);
  if(typeof loadParentWithNotice==='function')await loadParentWithNotice(sid);
}
// 스냅샷에 남의 데이터를 남기지 않는다 — 학생·학부모 기기에는 자기 행만 저장한다.
// (폴백 경로에서는 캐시에 전교생이 들어올 수 있는데, 그게 기기에 그대로 남으면 안 된다)
function _snapSanitize(cache){
  const o=_snapOwner();
  if(o.role!=='student'&&o.role!=='parent')return cache;
  const sid=o.sid;if(!sid)return cache;
  const out={...cache};
  ['lessons','tests','readings','logs','homeworks','assignments','messages','monthlyReports','counsels','vocab_cards']
    .forEach(k=>{if(Array.isArray(out[k]))out[k]=out[k].filter(r=>r&&r.sid===sid);});
  if(Array.isArray(out.students))out.students=out.students.filter(s=>s&&s.id===sid);
  return out;
}
function _snapSave(){
  if(PP_SANDBOX)return;        // 체험 중 캐시는 기기에 남기지 않는다
  if(ppLimited())return;       // 서버 제한 중 — 반쯤 빈 캐시를 기기에 굳히지 않는다
  try{
    const src=_snapSanitize(_cache);
    const snap=(typeof structuredClone==='function')?structuredClone(src):JSON.parse(JSON.stringify(src));
    idbSet('pp_cache_v2',{at:Date.now(),..._snapOwner(),cache:snap});
  }catch(e){}
}

let _bgRefreshing=false,_lastLoadAt=0;
// 화면은 IndexedDB 스냅샷(pp_cache_v2)으로 먼저 부팅한다. 그 캐시는 옛것일 수 있다 —
// 그대로 다시 저장하면 그 사이 다른 기기에서 생긴 변화(학생이 체크한 줄)를 지운다.
// 그래서 '이번 페이지에서 과제를 서버에서 실제로 받았는가'를 적어 두고,
// 화면을 열 때 저절로 하는 저장은 **그 뒤에만** 한다.
let _srvFreshAt=0;
function ppServerFresh(){return _srvFreshAt>0;}
// 앱이 다시 화면에 돌아오면(폰 PWA 재개·탭 전환 복귀) 지난 데이터를 조용히 최신화
// — 선생님이 과제·수업을 등록해도, 이미 열려 있던 학생·학부모 화면에 반영되지 않던 문제 해결
//
// 기준이 두 개다 (2026-11-06, Supabase egress 절감):
//   돌아왔을 때 2분  — 사람이 앱을 다시 본 순간이라 최신이 중요하다
//   켜 둔 채   10분  — 아무도 안 보는 화면이 2분마다 전부 다시 받고 있었다
// 한 번의 최신화가 5.51MB 였다(교재가 99%). 교재를 뺀 지금은 60KB 안쪽이라
// '돌아왔을 때' 는 종전처럼 민감하게 두어도 비용이 거의 없다.
const PP_STALE_BACK=120000, PP_STALE_IDLE=600000;
function _refreshIfStale(minAge){
  if(document.visibilityState!=='visible')return;
  if(!ppMayLoad())return;                      // 로그인 전(첫 화면)에는 받지 않는다
  if(_bgRefreshing||!(_cache.students||[]).length)return;
  // 저장 중이거나 막 저장한 직후에는 받아오지 않는다 (받아온 값이 저장 전 상태일 수 있다)
  if(_pendingWrites>0||Date.now()-_lastWriteAt<4000)return;
  if(Date.now()-_lastLoadAt<(minAge||PP_STALE_IDLE))return;
  _bgRefreshing=true;
  loadAllData(true).then(()=>{_bgRefreshing=false;_afterBgRefresh();}).catch(()=>{_bgRefreshing=false;});
}
// 이벤트 객체가 minAge 자리에 들어가지 않게 감싼다 (Event 는 숫자가 아니다)
document.addEventListener('visibilitychange',()=>_refreshIfStale(PP_STALE_BACK));
window.addEventListener('focus',()=>_refreshIfStale(PP_STALE_BACK));
// 화면을 켜둔 채로도 자동 최신화 — 학생의 완료 체크가 선생님 화면에 몇 분 내 반영 (가드: 보이는 탭 + 신선도 + 중복 방지)
setInterval(()=>_refreshIfStale(PP_STALE_IDLE),60000);
let _snapTimer=null;
function _scheduleSnapSave(){ // 쓰기 후 스냅샷 저장 (2.5초 디바운스)
  if(PP_SANDBOX)return;        // 체험 중 캐시는 기기에 남기지 않는다
  clearTimeout(_snapTimer);
  _snapTimer=setTimeout(()=>{
    _snapSave();
  },2500);
}
async function loadAllDataFast(force){
  if(_cache.students.length)return;
  if(!force&&!ppMayLoad())return;              // 로그인 전에는 받지 않는다
  // 앞서 막혔다고 적혀 있으면 **가벼운 요청 하나로** 먼저 확인한다 (풀렸으면 그대로 받는다)
  if(ppLimited())await ppLimitProbe();
  try{
    const snap=await idbGet('pp_cache_v2');
    // 스냅샷은 '그 로그인 그대로일 때만' 쓴다. 역할이나 학생 id 가 다르면 버리고 전체를 받는다.
    // vocab_cards 처럼 학생별로만 담기는 캐시가 있어서, 학생 A 의 스냅샷으로 B 가 부팅하면
    // A 의 단어가 한순간 B 화면에 보일 수 있다. 로그인 전(세션 없음)에도 쓰지 않는다.
    const _snapOk=_snapIsMine(snap)&&snap.cache&&Array.isArray(snap.cache.students)&&snap.cache.students.length
      &&((snap.cache.lessons||[]).length||(snap.cache.globalTextbooks||[]).length); // 학생만 있고 나머지 빈 스냅샷 = 오염 의심 → 전체 로드
    if(_snapOk){
      Object.assign(_cache,snap.cache);
      if(ppLimited()){try{ppLimitPaint();}catch(e){}return;}   // 제한 중 — 기기에 있는 것으로 연다
      if(!_bgRefreshing){
        _bgRefreshing=true;
        loadAllData(true).then(()=>{_bgRefreshing=false;_afterBgRefresh();}).catch(()=>{_bgRefreshing=false;});
      }
      return;
    }
  }catch(e){}
  await loadAllData(false,force);
}
// 백그라운드 최신화 후: 사용 중(모달·입력)이 아니면 현재 화면만 조용히 갱신
function _afterBgRefresh(){
  try{
    const modalOpen=[...document.querySelectorAll('.mo')].some(m=>m.classList.contains('open')&&m.style.display!=='none');
    const typing=/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'');
    if(modalOpen||typing)return;
    if(document.getElementById('s-teacher')?.classList.contains('active')){
      if(typeof recurAutoMaintain==='function')recurAutoMaintain(); // 자동 진행 숙제 재배치 (선생님 앱만 저장)
      if(typeof renderStus==='function')renderStus();
      if(typeof populateSels==='function')populateSels();
      if(typeof renderDash==='function')renderDash();
      if(typeof renderLes==='function')renderLes();
      if(typeof renderTst==='function')renderTst();
      if(typeof renderRd==='function')renderRd();
      if(typeof renderLog==='function')renderLog();
      // 과제 탭 — 학생이 앱에서 완료 체크한 것이 자동 반영되도록 (2026-07-26)
      if(typeof renderAssignTab==='function')renderAssignTab();
      if(typeof renderAssignCal==='function')renderAssignCal();
    }else if(document.getElementById('s-student')?.classList.contains('active')&&typeof currentStudentSid!=='undefined'&&currentStudentSid){
      const p=document.querySelector('#s-student .panel.active');
      if(p&&p.id==='st-home'&&typeof renderStudentHome==='function')renderStudentHome(currentStudentSid);
      else if(p&&p.id==='st-library'&&typeof renderStudentLibrary==='function')renderStudentLibrary(currentStudentSid);
      else if(p&&p.id==='st-homework'&&typeof renderAssignmentTab==='function')renderAssignmentTab(currentStudentSid);
    }else if(document.getElementById('s-parent')?.classList.contains('active')&&typeof currentParentSid!=='undefined'&&currentParentSid&&typeof loadParent==='function'){
      loadParent(currentParentSid);
    }
  }catch(e){console.warn('bg refresh render:',e);}
}

// ── 교재 변경 확인 (가벼운 질의) ─────────────────────────────
// global_textbooks 전체는 압축 후 5.46MB 다 (단원 단어 목록이 75%). 백그라운드 갱신이
// 2분마다 그걸 다시 받아 Supabase 무료 한도(월 5GB)를 혼자 다 썼다.
// 그래서 백그라운드에서는 id·updated_at 만 받아(8KB) 바뀐 행만 다시 받는다.
//
// 안전 규칙:
//   · 응답이 200 이 아니거나 0행이면 아무것도 지우지 않는다 (네트워크 오류를 '전부 삭제' 로 읽지 않게)
//   · 바뀐 행 요청이 한 번이라도 실패하면 캐시를 건드리지 않는다 (반만 반영된 상태를 만들지 않게)
//   · _tbStamps 가 없으면(이 기능 전의 스냅샷) 이 경로를 쓰지 않고 한 번 전체를 받는다
let _tbSyncing=false;
async function _tbStampRows(){   // id,updated_at 전량 (PostgREST 기본 max-rows=1000 → 페이지)
  const PAGE=1000;let out=[],off=0;
  while(true){
    const ctrl=new AbortController();
    const tid=setTimeout(()=>ctrl.abort(),15000);
    try{
      const r=await fetch(`${SUPA_URL}/rest/v1/global_textbooks?select=id,updated_at&limit=${PAGE}&offset=${off}&order=updated_at.desc,id`,{headers:SUPA_HEADERS,signal:ctrl.signal});
      clearTimeout(tid);
      if(!r.ok)return null;
      const rows=await r.json();
      if(!Array.isArray(rows))return null;
      out=out.concat(rows);
      if(rows.length<PAGE)return out;
      off+=PAGE;
    }catch(e){clearTimeout(tid);return null;}
  }
}
async function _tbSyncIfChanged(){
  if(_tbSyncing)return false;
  _tbSyncing=true;
  try{
    const rows=await _tbStampRows();
    if(!rows||!rows.length)return false;          // 실패·빈 응답 → 그대로 둔다
    const stamps=_cache._tbStamps||{};
    const changed=rows.filter(x=>x&&x.id&&String(stamps[x.id]||'')!==String(x.updated_at||'')).map(x=>x.id);
    const live=new Set(rows.map(x=>x&&x.id));
    const gone=Object.keys(stamps).filter(id=>!live.has(id));   // 하드 삭제된 책
    if(!changed.length&&!gone.length)return false;
    const fetched=[];
    for(let i=0;i<changed.length;i+=50){          // URL 길이 때문에 50개씩
      const ids=changed.slice(i,i+50).map(id=>encodeURIComponent(id)).join(',');
      const q=await fetch(`${SUPA_URL}/rest/v1/global_textbooks?select=*&id=in.(${ids})`,{headers:SUPA_HEADERS});
      if(!q.ok)return false;
      const part=await q.json();
      if(!Array.isArray(part))return false;
      fetched.push(...part);
    }
    const byId=new Map();
    [...(_cache.globalTextbooks||[]),...(_cache.library||[])].forEach(b=>{if(b&&b.id)byId.set(b.id,b);});
    gone.forEach(id=>byId.delete(id));
    fetched.forEach(row=>{const d=row.data||row;if(!d||!d.id)return;if(d._deleted)byId.delete(d.id);else byId.set(d.id,d);});
    const all=[...byId.values()];
    _cache.library=all.filter(b=>b.type==='library');
    _cache.globalTextbooks=all.filter(b=>b.type==='textbook'||!b.type);
    const ns={};rows.forEach(x=>{if(x&&x.id)ns[x.id]=x.updated_at;});
    _cache._tbStamps=ns;
    console.log(`교재 변경 ${changed.length}권 반영${gone.length?' · 삭제 '+gone.length+'권':''} (전체 재수신 없음)`);
    return true;
  }catch(e){return false;}
  finally{_tbSyncing=false;}
}

// ── 전체 데이터 로드 (앱 시작 시 / bg=true면 조용히 백그라운드 갱신) ──
async function loadAllData(bg,force){
  // 로그인 전에는 받지 않는다. 폴백(브라우저 PIN 대조) 경로만 force 로 받는다.
  if(!force&&!ppMayLoad())return;
  if(!bg)showLoading(true);
  const _loadStart=Date.now();
  try{
    // 테이블별 독립 로드: 한 테이블이 404(미생성)여도 나머지는 정상 로드
    // 'library' 테이블은 레거시(원서는 global_textbooks의 type='library'로 통합) — 더 이상 로드하지 않음
    // ⚠️ 아직 만들지 않은 테이블은 404가 난다. 기능은 빈 배열로 잘 돌지만 콘솔이 매번 빨개져
    // 진짜 오류를 가리므로, 한 번 404가 난 테이블은 이 세션 동안 다시 부르지 않는다.
    const tables=['students','lessons','tests','readings','logs','notices','homeworks','assignments','textbooks','messages','global_textbooks','classes','monthly_reports','exam_schedules','counsels'];
    // 백그라운드 갱신에서는 교재를 받지 않는다 — 한 번에 5.46MB 이고, 바뀌는 일은 드물다.
    // 대신 아래에서 _tbSyncIfChanged() 가 8KB 로 변경을 확인한다.
    // 교재 캐시가 비어 있거나 변경 확인의 기준(_tbStamps)이 없으면 평소처럼 전체를 받는다.
    // 이미 교재를 들고 있고 변경 확인 기준(_tbStamps)이 있으면 백그라운드가 아니어도 건너뛴다 —
    // 로그인할 때마다 5MB 를 다시 받지 않게 (2026-11-08). 바뀐 책은 _tbSyncIfChanged 가 받아 온다.
    const _skipTb=((_cache.globalTextbooks||[]).length+(_cache.library||[]).length)>0
      && !!_cache._tbStamps && Object.keys(_cache._tbStamps).length>0;
    // 토큰으로 들어온 학생·학부모는 students 원본 대신 **students_safe 뷰**를 읽는다 —
    // PIN·학부모 연락처·수강료가 애초에 내려오지 않는다 (AUTH_PLAN 3번).
    // 선생님 토큰·공개 anon 키는 지금처럼 원본을 읽는다(화면에 PIN·연락처가 필요하다).
    const _authRole=(typeof ppAuthRole==='function')?ppAuthRole():'';
    // 학생은 students_safe(수강료·결제까지 뺀 것), 학부모는 students_parent(결제 탭에 필요)
    const _stuTable=_authRole==='student'?'students_safe':(_authRole==='parent'?'students_parent':'students');
    const res=await Promise.allSettled([
      ...tables.map(t=>t==='global_textbooks'
        ?(_skipTb?Promise.resolve(null):supaFetchAll(t,true))
        :supaFetch(t==='students'?_stuTable:t,'',true)),
      supaGetSetting('acct'),PP_AUTH_FALLBACK?supaGetSetting('pw'):Promise.resolve(null),   // 3단계 — 옛 비밀번호는 쓰지 않으니 받지도 않는다
    ]);
    const missing=tables.filter((t,i)=>res[i].status==='rejected');
    if(missing.length)console.warn('Supabase 테이블 누락(404 등):',missing.join(', '));
    // 모든 테이블 fetch가 실패하면(네트워크 단절/프로젝트 중단) 재시도 UI 노출
    if(tables.every((t,i)=>res[i].status==='rejected'))throw new Error('all table fetches failed');
    const val=i=>res[i].status==='fulfilled'?res[i].value:null;
    let [stus,les,tsts,rds,logs,notices,hws,assigns,tbs,msgs,gtbs,clss,mrpts,exsch,cnsls]=tables.map((t,i)=>val(i));
    // students_safe 뷰가 아직 없으면(auth_step1.sql 실행 전) 원본으로 한 번 더 — 학생 화면이 비지 않게
    if(_stuTable!=='students'&&stus===null){
      try{stus=await supaFetch('students','',true);}catch(e){}
    }
    // 설정 2건은 테이블 목록 뒤에 이어짐 (과거 고정 인덱스(13,14)는 오프바이원으로 acct/pw가 어긋나던 버그)
    const acct=val(tables.length),pw=val(tables.length+1);
    // 실패(null)한 테이블은 기존 캐시 유지 — 부분 실패가 데이터를 '사라진 것처럼' 비우지 않게
    // 이 로드가 도는 동안 저장이 있었으면 받아온 값이 이미 낡았다 — 이번 회차는 캐시를 지킨다.
    // (첫 로드는 캐시가 비어 있으니 적용하지 않는다)
    const _staleByWrite=!!bg&&(_lastWriteAt>_loadStart||_pendingWrites>0);
    if(_staleByWrite)console.warn('저장과 겹친 새로고침 — 이번 회차는 캐시를 유지합니다');
    // 과제를 서버에서 실제로 받은 회차만 '서버 기준'으로 인정한다 (스냅샷 부팅은 아니다)
    if(!_staleByWrite&&res[tables.indexOf('assignments')].status==='fulfilled')_srvFreshAt=Date.now();
    const keep=(cur,rows)=>(_staleByWrite||rows===null)?(cur||[]):(rows||[]).map(r=>(r.data||r)).filter(d=>d&&!d._deleted);
    _cache.students=keep(_cache.students,stus);
    _cache.lessons=keep(_cache.lessons,les);
    _cache.tests=keep(_cache.tests,tsts);
    _cache.readings=keep(_cache.readings,rds);
    _cache.logs=keep(_cache.logs,logs);
    // _cache.library는 아래 globalTextbooks 로드 후 type 기반으로 파생됨
    _cache.notices=keep(_cache.notices,notices);
    _cache.homeworks=keep(_cache.homeworks,hws);
    _cache.assignments=keep(_cache.assignments,assigns);
    _cache.textbooks=keep(_cache.textbooks,tbs);
    _cache.messages=keep(_cache.messages,msgs);
    if(gtbs!==null&&!_staleByWrite){
      const _allBooks=(gtbs||[]).map(r=>(r.data||r)).filter(d=>d&&!d._deleted);
      _cache.library=_allBooks.filter(b=>b.type==='library');
      _cache.globalTextbooks=_allBooks.filter(b=>b.type==='textbook'||!b.type);
      // 다음 백그라운드 갱신이 '무엇이 바뀌었나' 를 8KB 로 판단할 기준.
      // 삭제 표식 행도 넣는다 — 안 넣으면 매번 바뀐 것으로 보여 다시 받는다.
      // 스냅샷(pp_cache_v2)이 _cache 를 통째로 담으므로 재방문 때도 그대로 쓰인다.
      const st={};(gtbs||[]).forEach(r=>{if(r&&r.id)st[r.id]=r.updated_at;});
      if(Object.keys(st).length)_cache._tbStamps=st;
    }
    if(_skipTb)await _tbSyncIfChanged();
    _cache.globalClasses=keep(_cache.globalClasses,clss);
    // sid·month 는 data 안의 값을 먼저 본다 — 복원(supaUpsert)은 data 만 되돌려 주고
    // 같은 이름의 열은 비워 두므로, 열만 믿으면 복원한 리포트가 월을 잃는다.
    if(!_staleByWrite)_cache.monthlyReports=(mrpts||[]).map(r=>{const d=r.data||r;
      return {...d,_id:r.id,sid:d.sid||r.sid,month:d.month||r.month};}).filter(r=>!r._deleted);
    _cache.examSchedules=keep(_cache.examSchedules,exsch);
    _cache.counsels=keep(_cache.counsels,cnsls);
    if(acct)_cache.settings.acct=acct;
    if(pw){_cache.settings.pw=pw;DB.s('pw',pw);}
    const [apikey,cloud,kakao,eleven]=await Promise.all([supaGetSetting('apikey'),supaGetSetting('cloud'),supaGetSetting('kakao'),supaGetSetting('elevenlabs')]);
    if(kakao){_cache.settings.kakao=kakao;DB.s('kakao',kakao);}
    else{const lk=DB.g('kakao');if(lk)_cache.settings.kakao=lk;}
    if(eleven){_cache.settings.elevenlabs=eleven;DB.s('elevenlabs',eleven);}
    else{const le=DB.g('elevenlabs');if(le)_cache.settings.elevenlabs=le;}
    const DEFAULT_CLD={name:'drwys3bkz',preset:'pp_unsigned'};
    // 보안(2026-07-27 QA): API 키는 서버 settings에 두지 않는다(익명 키로 열람 가능) — Supabase Edge 시크릿(ANTHROPIC_API_KEY)이 기본, 로컬 보관 키는 하위 호환
    if(apikey){_cache.settings.apikey=apikey;DB.s('apikey',apikey);}
    else{const la=DB.g('apikey');if(la)_cache.settings.apikey=la;}
    if(cloud){_cache.settings.cloud=cloud;DB.s('cloud',cloud);}
    else{const lc=DB.g('cloud');if(lc&&lc.name){_cache.settings.cloud=lc;supaSetSetting('cloud',lc).catch(()=>{});}else{_cache.settings.cloud=DEFAULT_CLD;DB.s('cloud',DEFAULT_CLD);await supaSetSetting('cloud',DEFAULT_CLD);}}
    // 로컬 키가 없을 때만, 서버 시크릿이 있는지 한 번 물어본다 (있으면 AI 를 그대로 켠다).
    // 로컬 키가 있으면 요청을 아예 보내지 않는다 — 지금까지와 똑같이 동작한다.
    if(!_cache.settings.apikey)ppProbeAiProxy();
    // 음성도 같은 방식 — 설정에 키가 없을 때만 서버 함수(tts-proxy)에 키가 있는지 묻는다.
    // 로컬 키가 있으면 요청을 아예 보내지 않는다(아이 기기 콘솔에 404 를 남기지 않기 위해).
    // 키가 있는 동안 서버 경유를 확인하려면 설정 탭을 열면 된다 — 거기서 한 번 확인한다.
    if(!(_cache.settings.elevenlabs&&_cache.settings.elevenlabs.key)&&_cache.settings.ttsProxy===undefined)ppProbeTtsProxy();
    // 직결 준비 일수 (없으면 기본 28일 — ppJgPrepDays 가 판단)
    try{const jp=await supaGetSetting('jgPrepDays');if(jp!=null)_cache.settings.jgPrepDays=jp;}catch(e){}
    // 어휘 테스트 통과 기준 (없으면 기본 90% — ppVocabPassPct 가 판단)
    try{const vp=await supaGetSetting('vocabPassPct');if(vp!=null)_cache.settings.vocabPassPct=vp;}catch(e){}
    // 종이 글의 기본값(앞으로 계속) — 없으면 PP_PAPER_TEXT 의 기본 글 (feat/paper-edit)
    try{const pt=await supaGetSetting('paperText');if(pt&&typeof pt==='object')_cache.settings.paperText=pt;}catch(e){}
    // 앱 단어 학습 켜기/끄기 (없으면 'off' — ppWordAppOn 이 판단). 값이 바뀌면 화면을 다시 그린다.
    try{const wa=await supaGetSetting('wordApp');const was=_cache.settings.wordApp;
      if(wa==='on'||wa==='off')_cache.settings.wordApp=wa;   // 못 받으면(null) 기기에 있던 값을 그대로 쓴다
      if(typeof ppWordAppApply==='function')ppWordAppApply(bg&&was!==_cache.settings.wordApp);}catch(e){}
    // 홈 신호 기준값 (없으면 PP_TH_DEFAULT — ppTh 가 판단)
    try{const bt=await supaGetSetting('bmThresholds');if(bt)_cache.settings.bmThresholds=bt;}catch(e){}
    try{const cc=await supaGetSetting('cmtChips');if(cc){_cache.settings.cmtChips=cc;DB.s('cmtChips',cc);}else{const lcc=DB.g('cmtChips');if(lcc)_cache.settings.cmtChips=lcc;}}catch(e){const lcc=DB.g('cmtChips');if(lcc)_cache.settings.cmtChips=lcc;}
    // 진단: 학생 0명으로 로드가 끝나면 테이블별 상태를 화면에 표시 (원인 즉시 파악)
    if(!bg&&_cache.students.length===0&&ppLimited()){ppLimitScreen();}
    else if(!bg&&_cache.students.length===0){
      try{
        const stat=tables.map((t,i)=>t+':'+(res[i].status==='fulfilled'?(((res[i].value)||[]).length+'행'):'실패')).join(' · ');
        const firstErr=res.find(r=>r.status==='rejected');
        const div=document.createElement('div');
        div.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#0F304A;color:#fff;padding:10px 12px;border-radius:10px;font-size:11px;font-family:monospace;line-height:1.6;word-break:break-all';
        div.innerHTML='📡 로드 진단 (이 문구를 캡처해 주세요): '+stat+(firstErr?'<br>첫 오류: '+String((firstErr.reason&&firstErr.reason.message)||firstErr.reason).slice(0,160):'')+' <button onclick="this.parentNode.remove()" style="float:right;border:none;background:none;color:#9FC9D8;cursor:pointer">✕</button>';
        document.body.appendChild(div);
      }catch(e){}
    }
    _lastLoadAt=Date.now(); // 화면 복귀 시 최신화 판단 기준
    // 다음 방문 즉시 부팅용 스냅샷 — 핵심 테이블이 전부 성공한 완전 로드만 저장 (오염 방지)
    try{
      const coreOk=['students','lessons','readings','logs','assignments','textbooks','global_textbooks'].every(t=>res[tables.indexOf(t)].status==='fulfilled');
      if(coreOk)_snapSave();
    }catch(e){}
  }catch(e){
    console.error('loadAllData:',e);
    if(bg)return; // 백그라운드 갱신 실패는 조용히 (스냅샷 데이터로 계속 사용)
    // 서버 제한(402·일시 정지)이면 '못 불러왔다' 가 아니라 '점검 중' 한 화면을 보인다 —
    // 빈 목록·무한 로딩·'자료가 없습니다' 가 나오면 안 된다
    if(ppLimited()){ppLimitScreen();try{ppLimitPaint();}catch(e){}return;}
    const currentScreen=document.querySelector('.screen.active')?.id;
    if(['s-land','s-stupin','s-pin'].includes(currentScreen))return;
    const retryDiv=document.createElement('div');
    retryDiv.style.cssText='position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);text-align:center;z-index:9999;background:#fff;padding:2rem;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.15);min-width:260px';
    retryDiv.innerHTML=`<div style="font-size:36px;margin-bottom:12px">📡</div>
      <div style="font-size:16px;font-weight:700;color:var(--navy);margin-bottom:6px">데이터를 불러오지 못했습니다</div>
      <div style="font-size:13px;color:var(--slate);margin-bottom:16px">인터넷 연결을 확인해 주세요</div>
      <button class="btn bt" onclick="location.reload()" style="padding:12px 28px;border-radius:50px;width:100%">다시 시도</button>`;
    document.body.appendChild(retryDiv);
  }finally{
    if(!bg)showLoading(false);
  }
  populateDataLists();
  updateTbookDatalist();
}
function populateDataLists(){
  const tbDl=document.getElementById('dl-textbooks');
  if(tbDl){
    const names=[...new Set((_cache.textbooks||[]).map(t=>t.title).filter(Boolean))];
    tbDl.innerHTML=names.map(n=>`<option value="${escAttr(n)}">`).join('');
  }
  const libDl=document.getElementById('dl-library');
  if(libDl){
    const allLib=[...(_cache.library||[])];
    const uniq=[...new Set(allLib.map(b=>b.title).filter(Boolean))];
    libDl.innerHTML=uniq.map(t=>`<option value="${escAttr(t)}">`).join('');
  }
}

// ── 실시간 구독 (2026-11-06 제거) ──
// subscribeRealtime() 은 학부모 화면이 열려 있으면 30초마다 5개 테이블을 다시 받고
// loadParent() 로 화면을 전부 다시 그렸다. 시간당 2MB 를 쓰면서 하는 일이
// _refreshIfStale → _afterBgRefresh 가 이미 하는 일과 같았다(그쪽도 학부모 화면을 다시 그린다).
// 게다가 그 안의 reloadTable() 은 _deleted 를 걸러내지 않아, 휴지통에 넣은 수업·테스트가
// 30초 뒤 학부모 화면에 되살아났다. 둘 다 여기서만 쓰던 함수라 함께 지웠다.
// 학부모 화면은 앱으로 돌아올 때(visibilitychange·focus, 2분 기준)와 켜 둔 채 10분마다 최신화된다.

// ── VOCAB CARDS (Supabase) ──
// dictionaryapi.dev 는 막히는 환경이 있다(CORS). 한 번 실패하면 이 세션에서는 다시 부르지
// 않는다 — 콘솔 오류가 카드마다 쌓이고 그만큼 기다리기만 했다 (2026-11-09).
let _dictOff=false;
function ppDictOff(){return _dictOff;}
async function _dictLookup(word){
  if(_dictOff)return null;
  try{
    const r=await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,{signal:AbortSignal.timeout(4000)});
    if(!r.ok)return null;                 // 404(없는 단어)는 정상 — 끄지 않는다
    return await r.json();
  }catch(e){_dictOff=true;return null;}   // CORS·네트워크 실패 → 이 세션에서는 그만
}
async function fetchWordMeaning(word){
  try{
    const d=await _dictLookup(word);
    if(!d||!d[0])return null;
    const m=d[0].meanings?.[0];
    return{meaning:m?.definitions?.[0]?.definition||'',pos:m?.partOfSpeech||''};
  }catch{return null;}
}
// 서버 시크릿(ANTHROPIC_API_KEY)이 설정돼 있는지 확인한다. 토큰을 쓰지 않는다 —
// 일부러 model·messages 를 빼고 보내므로, 키가 없으면 프록시가 'API key required' 로 막고
// 키가 있으면 Anthropic 이 'model: Field required' 로 막는다. 어느 쪽도 생성이 일어나지 않는다.
async function ppProbeAiProxy(){
  try{
    const r=await fetch(SUPA_URL+'/functions/v1/claude-proxy',{method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+SUPA_KEY},body:'{}'});
    const d=await r.json().catch(()=>({}));
    const msg=String(d?.error?.message||'');
    _cache.settings.aiProxy=!/API key required/i.test(msg);
  }catch(e){_cache.settings.aiProxy=false;}
  // 이 확인은 부팅 뒤에 끝난다. 그 전에 그려진 'API Key 미설정' 배너를 다시 판단한다.
  try{
    if(typeof checkCldWarn==='function')checkCldWarn();
    if(typeof updateApiKeyStatusDot==='function')updateApiKeyStatusDot();
  }catch(e){}
}
async function callClaudeProxy(body){
  if(ppLimited()){try{toast(ppLimitAiMsg());}catch(e){}throw new Error(ppLimitAiMsg());}
  // 서버 시크릿(ANTHROPIC_API_KEY) 우선 — 로컬에 키가 있으면 하위 호환으로만 동봉
  // 'proxy' 는 실제 키가 아니라 '서버에 있다' 는 표식이므로 보내지 않는다
  const apiKey=DB.api();
  const send=(apiKey&&apiKey!=='proxy')?{apiKey,...body}:body;
  const res=await fetch(SUPA_URL+'/functions/v1/claude-proxy',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+SUPA_KEY},body:JSON.stringify(send)});
  const d=await res.json().catch(()=>({}));
  if(!res.ok)throw new Error(d.error?.message||'HTTP '+res.status);
  return d;
}
// ── EXTERNAL APIs ──
// MyMemory 무료 번역 API (한국어 뜻, API Key 불필요)
async function getMeaningKoFast(word){
  try{
    const r=await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(word)}&langpair=en|ko`,{signal:AbortSignal.timeout(3000)});
    if(!r.ok)return null;
    const d=await r.json();
    if(d.responseStatus!==200)return null;
    let ko=(d.responseData?.translatedText||'').trim();
    if(!ko||/^[A-Za-z]/.test(ko)||ko.length>25||ko===word)return null;
    // 한 글자 동음이의어(배·밤·눈 등)는 구분어 없이 쓰면 헷갈림 — AI 조회(구분어 포함)로 넘김
    if(/^(배|밤|눈|말|풀|분|김|차|벌|다리|상|병|이|굴|씨|반|절|턱)$/.test(ko))return null;
    return ko;
  }catch{return null;}
}
// TTS: 단어는 사전 녹음 오디오, 구문/문장은 브라우저 최고품질 음성
const _ttsCache={};
let _bestVoice=null;
function _initBestVoice(){
  const vs=(window.speechSynthesis?.getVoices()||[]).filter(v=>v.lang.startsWith('en'));
  for(const pred of[
    v=>v.name.toLowerCase().includes('google')&&v.lang==='en-US',
    v=>v.name==='Samantha',
    v=>v.name.toLowerCase().includes('microsoft')&&v.lang==='en-US',
    v=>v.lang==='en-US',
    v=>v.lang.startsWith('en-'),
  ]){const f=vs.find(pred);if(f){_bestVoice=f;return;}}
}
if('speechSynthesis' in window){
  window.speechSynthesis.onvoiceschanged=()=>{_bestVoice=null;_initBestVoice();};
  if(window.speechSynthesis.getVoices().length)_initBestVoice();
}
// ── 통합 음성 엔진 ─────────────────────────────────────────────
// 우선순위: ElevenLabs(설정 시, tts_cache로 1회 생성 후 재사용) → 사전 오디오(단어) → 브라우저 TTS
// 재생이 "끝나면" resolve → 순차 재생 루프에서 await 가능
let _elAudio=null,_speakGen=0;
function stopSmartAudio(){
  _speakGen++; // 진행 중이던 생성→재생 체인 무효화 (닫기 후 늦게 도착한 오디오 차단)
  try{
    if(_elAudio){
      const a=_elAudio;_elAudio=null;
      // 사용자가 끈 것은 '소리를 못 낸 것'이 아니다 → true 로 풀어 폴백을 타지 않게 한다
      if(a._stop)a._stop();
      else{a.onended=a.onerror=a.onplaying=a.ontimeupdate=null;if(a._res)a._res(true);}
      try{a.pause();}catch(e){}
    }
  }catch(e){}
  try{if(window._waStop)window._waStop();}catch(e){} // WebAudio 구간 재생 정지
  try{window.speechSynthesis?.cancel();}catch(e){}
}
async function sha256Hex(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('');}
// 음성 설정 — 로컬/설정 행에 키가 있으면 그 키, 없어도 서버 함수(tts-proxy)에 키가 있으면 진행.
// 'proxy:true' 는 '키는 서버에 있다' 는 표식 (DB.api() 의 'proxy' 와 같은 규칙).
// 기본 목소리 = Matilda. settings 의 elevenlabs 행을 지워도 들리던 목소리가 그대로여야 한다 —
// tts_cache 키에 목소리가 들어가므로 기본값이 바뀌면 만들어 둔 음원 전부가 무용지물이 된다.
const PP_TTS_VOICE='XrExE9yKIg1WjnnlVkGX';
// ── 음성 비용 장치 ──────────────────────────────────────────
// ⓑ 학생 화면에서 '자동 생성'하는 본문 음성의 글자 수 상한.
//    넘으면 만들지 않고 브라우저 음성으로 읽는다(학생에게 경고를 띄우지 않는다).
//    캐시가 있으면 길이와 상관없이 그 음원을 쓴다.
// ⓒ 긴 단원은 선생님이 '이 단원 음성 만들기'로 하나씩 만든다 (auto:false).
// 월 누적 상한은 서버(tts-proxy)가 막는다 — 429 {reason:'monthly_cap'}.
const PP_TTS_AUTO_MAX=600;
function ppTtsAutoMax(){
  const v=parseInt(_cache.settings.ttsAutoMax,10);
  return (Number.isFinite(v)&&v>0)?v:PP_TTS_AUTO_MAX;
}
// probe 응답으로 받아 둔 이번 달 사용량 {month,used,calls,cap}
function ppTtsUsage(){
  const u=_cache.settings.ttsUsage;
  return (u&&typeof u==='object')?u:{month:'',used:0,calls:0,cap:0};
}
function _ttsVoiceOf(cfg){
  return (cfg&&cfg.voiceId)||(_cache.settings.ttsVoices||[])[0]||PP_TTS_VOICE;
}
function elevenCfg(){
  const c=_cache.settings.elevenlabs||DB.g('elevenlabs')||null;
  if(c&&c.key)return c;
  if(_cache.settings.ttsProxy===true)return {key:'',voiceId:(c&&c.voiceId)||'',proxy:true};
  return null;
}
// tts-proxy 에 키가 있는지 확인 — ElevenLabs 를 부르지 않는다(크레딧 0)
async function ppProbeTtsProxy(){
  try{
    const r=await fetch(SUPA_URL+'/functions/v1/tts-proxy',{method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+SUPA_KEY},body:'{"probe":true}'});
    if(!r.ok){_cache.settings.ttsProxy=false;_cache.settings.ttsProxyUp=false;}
    else{
      const d=await r.json().catch(()=>({}));
      _cache.settings.ttsProxyUp=!!d.ok;
      _cache.settings.ttsProxy=!!d.server;
      if(Array.isArray(d.voices)&&d.voices.length)_cache.settings.ttsVoices=d.voices;
      // 이번 달 음성 사용량 — 선생님 화면 표시와 '남은 몫' 계산에 쓴다
      if(d.month)_cache.settings.ttsUsage={month:d.month,used:+d.used||0,calls:+d.calls||0,cap:+d.cap||0};
    }
  }catch(e){_cache.settings.ttsProxy=false;_cache.settings.ttsProxyUp=false;}
  try{if(typeof updateElevenDot==='function')updateElevenDot();}catch(e){}
  try{if(typeof ppTtsCapNotice==='function')ppTtsCapNotice();}catch(e){}
}
// ElevenLabs 호출 한 곳 — 서버 함수 우선, 함수가 없거나 서버 키가 없으면 옛 방식(로컬 키 직호출).
// 브라우저가 api.elevenlabs.io 를 직접 부르면 키가 공개 설정에 있어야 한다(SECURITY_PLAN 2번).
async function _ttsFetch(mode,voice,text,opts,cfg){
  opts=opts||{};
  if(_cache.settings.ttsProxy===true){
    const r=await fetch(SUPA_URL+'/functions/v1/tts-proxy',{method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+SUPA_KEY},
      body:JSON.stringify({mode,voiceId:voice,text,wordMode:!!opts.wordMode,speed:opts.speed||1})});
    if(r.ok){window._ttsVia='proxy';window._ttsCap=null;return r;}
    // 월 누적 상한에 걸린 것이면 로컬 키로도 만들지 않는다 — 아끼는 게 목적이다.
    // 호출한 쪽은 이 응답을 받아 조용히 브라우저 음성으로 내려간다.
    if(r.status===429){
      const info=await r.clone().json().catch(()=>({}));
      if(info&&info.reason==='monthly_cap'){
        window._ttsCap={month:info.month||'',used:+info.used||0,cap:+info.cap||0,at:Date.now()};
        if(info.month)_cache.settings.ttsUsage={month:info.month,used:+info.used||0,calls:(ppTtsUsage().calls||0),cap:+info.cap||0};
        console.warn('tts-proxy 월 누적 상한 — 브라우저 음성으로 읽습니다 ('+(info.used||0)+'/'+(info.cap||0)+'자)');
        try{if(typeof ppTtsCapNotice==='function')ppTtsCapNotice();}catch(e){}   // 선생님에게만
        return r;
      }
    }
    // 프록시가 안 되면 로컬 키가 있을 때만 옛 방식으로 내려간다(음성이 멈추지 않게).
    // 로컬 키가 없으면 응답을 그대로 넘겨 호출한 쪽이 키 오류를 표시하게 한다.
    console.warn('tts-proxy '+r.status+' → '+((cfg&&cfg.key)?'이 기기 키로 폴백':'폴백할 키 없음'));
    if(!(cfg&&cfg.key))return r;
    if(r.status===404||r.status===503)_cache.settings.ttsProxy=false;   // 함수가 없다 → 다음부터 바로 직호출
  }
  if(!cfg||!cfg.key)throw new Error('ElevenLabs 키가 없습니다 (서버 함수·설정 모두 비어 있음)');
  const url=(mode==='timestamps')
    ?`https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps?output_format=mp3_44100_64`
    :`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`;
  const body=(mode==='timestamps')
    ?{text,model_id:'eleven_multilingual_v2',voice_settings:{stability:0.5,similarity_boost:0.8,style:0.35,use_speaker_boost:true,speed:opts.speed||1}}
    :(opts.wordMode
      // 단어 하나는 다국어 모델이 언어를 오인함(come→이탈리아어 '코메') → 영어 강제 가능한 turbo v2.5 사용
      ?{text,model_id:'eleven_turbo_v2_5',language_code:'en',voice_settings:{stability:0.85,similarity_boost:0.8,style:0,use_speaker_boost:true}}
      :{text,model_id:'eleven_turbo_v2_5',voice_settings:{stability:0.5,similarity_boost:0.8,style:0.35,use_speaker_boost:true}});
  window._ttsVia='local';
  return fetch(url,{method:'POST',headers:{'xi-api-key':cfg.key,'Content-Type':'application/json'},body:JSON.stringify(body)});
}
async function elevenGetAudioUrl(text,cfg,wordMode){
  const voice=_ttsVoiceOf(cfg);
  // 모드별 캐시 키 (w2=단어 또렷 모드 / s4=문장 균형 모드 — 설정 바뀌면 버전 올려 재생성)
  const id='tts_'+await sha256Hex(voice+'|'+(wordMode?'w2|':'s4|')+text);
  // 1) 캐시 조회 — 같은 문장은 다시 생성하지 않음 (크레딧 절약)
  try{
    const r=await fetch(`${SUPA_URL}/rest/v1/tts_cache?id=eq.${id}&limit=1`,{headers:SUPA_HEADERS});
    if(r.ok){const a=await r.json();const row=Array.isArray(a)?a[0]:a;if(row?.data?.url)return row.data.url;}
  }catch(e){}
  // 키가 틀린 상태에서 매번 호출하면 발음이 그만큼 늦게 나온다 → 한 번 확인되면 건너뛴다.
  // 캐시(위)는 계속 쓰므로 이미 만들어 둔 음원은 그대로 원어민 음성으로 들린다.
  if(window._elAuthFail)throw new Error('ElevenLabs 키 오류 — 생성 건너뜀');
  // 2) 생성 — 단어: 고품질+안정(또박또박) / 문장: 균형 설정(일관된 톤 + 은은한 생기)
  //    0.5/0.35는 원장이 고른 Matilda 샘플 톤과 동일 값 — 바꾸면 들었던 느낌과 달라짐
  //    (서버 함수 tts-proxy 도 같은 값을 쓴다)
  const gen=await _ttsFetch('audio',voice,text,{wordMode},cfg);
  if(!gen.ok){
    const why=await gen.text().catch(()=>'');
    if(/authentication_error|invalid_api_key|api_key/i.test(why)){
      window._elAuthFail=true;
      window._elAuthMsg=/api_key_id_used_as_api_key/.test(why)
        ? 'API 키 자리에 키 ID가 들어가 있습니다. elevenlabs.io 에서 키를 새로 만들어 sk_ 로 시작하는 값을 넣어 주세요.'
        : 'API 키가 유효하지 않습니다.';
      if(typeof updateElevenDot==='function')try{updateElevenDot();}catch(e){}
    }
    throw new Error('ElevenLabs HTTP '+gen.status);
  }
  const blob=await gen.blob();
  // 3) Cloudinary 업로드 → 영구 캐시
  let url='';
  const{name,preset}=DB.cld();
  if(name&&preset){
    try{
      const fd=new FormData();fd.append('file',new File([blob],'tts.mp3',{type:'audio/mpeg'}));fd.append('upload_preset',preset);
      const ur=await fetch(`https://api.cloudinary.com/v1_1/${name}/video/upload`,{method:'POST',body:fd});
      if(ur.ok)url=(await ur.json()).secure_url;
    }catch(e){}
  }
  if(url)supaUpsert('tts_cache',id,{url,voice,chars:text.length,at:new Date().toISOString()}).catch(()=>{});
  return url||URL.createObjectURL(blob);
}
// 본문 전체를 한 번에 생성 — 문장별 짜깁기 없이 자연스러운 억양 흐름.
// with-timestamps 응답의 글자별 타임스탬프로 문장 경계 시간(times)을 계산해
// 재생 중 하이라이트·레벨별 쉼은 프로그램으로 처리한다. 캐시 키: p6.
// 본문 음성이 이미 캐시에 있는지만 본다 (ElevenLabs 를 부르지 않는다)
async function elevenHasPassage(text,cfg,genSpeed){
  const t=((typeof ppDialogText==='function')?ppDialogText(text):text)||'';
  const voice=_ttsVoiceOf(cfg);
  const speed=Math.min(1.2,Math.max(0.7,genSpeed||1));
  const id='tts_'+await sha256Hex(voice+'|p6|'+speed+'|'+t);
  try{
    const r=await fetch(`${SUPA_URL}/rest/v1/tts_cache?id=eq.${id}&limit=1&select=data`,{headers:SUPA_HEADERS});
    if(r.ok){const a=await r.json();const row=Array.isArray(a)?a[0]:a;return !!(row&&row.data&&row.data.url&&row.data.times);}
  }catch(e){}
  return false;
}
async function elevenGetPassageAudio(text,cfg,genSpeed,opts){
  // 대화문 화자 라벨을 빼고 읽는다 — 문장 시간(times)도 이 텍스트 기준
  if(typeof ppDialogText==='function')text=ppDialogText(text);
  const _auto=!(opts&&opts.auto===false);      // 학생 화면은 자동, 선생님 버튼은 auto:false
  const voice=_ttsVoiceOf(cfg);
  const speed=Math.min(1.2,Math.max(0.7,genSpeed||1));
  // 속도는 생성 단계(네이티브 speed)에서 — 재생단 감속은 피치가 떨어져 목소리가 변함
  const id='tts_'+await sha256Hex(voice+'|p6|'+speed+'|'+text);
  try{
    const r=await fetch(`${SUPA_URL}/rest/v1/tts_cache?id=eq.${id}&limit=1`,{headers:SUPA_HEADERS});
    if(r.ok){const a=await r.json();const row=Array.isArray(a)?a[0]:a;if(row?.data?.url&&row?.data?.times)return row.data;}
  }catch(e){}
  // ⓑ 자동 생성 상한 — 캐시가 없고 긴 본문이면 만들지 않는다.
  //    호출한 쪽(playPassage)은 조용히 브라우저 음성으로 읽는다.
  if(_auto&&text.length>ppTtsAutoMax())throw new Error('PP_TTS_AUTO_MAX');
  // 본문은 고품질 모델 + 균형 설정 — 내레이션 프로소디가 안정적 (유닛·레벨당 1회 생성)
  const gen=await _ttsFetch('timestamps',voice,text,{speed},cfg);
  if(!gen.ok)throw new Error('ElevenLabs HTTP '+gen.status);
  const d=await gen.json();
  const al=d.alignment;
  if(!d.audio_base64||!al)throw new Error('타임스탬프 응답 형식 오류');
  const bin=atob(d.audio_base64);const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  const blob=new Blob([bytes],{type:'audio/mpeg'});
  // 문장별 시작/끝 시간 계산 (ttsSplitSents 순서와 동일)
  const gened=(al.characters||[]).join('');
  const st=al.character_start_times_seconds||[];
  const et=al.character_end_times_seconds||[];
  const sents=ttsSplitSents(text);
  const times=[];let cur=0;
  for(const s of sents){
    const idx=gened.indexOf(s,cur);
    if(idx<0){times.push(null);continue;}
    times.push({s:st[idx]??0,e:et[Math.min(idx+s.length-1,et.length-1)]??0});
    cur=idx+s.length;
  }
  let url='';
  const{name,preset}=DB.cld();
  if(name&&preset){
    try{
      const fd=new FormData();fd.append('file',new File([blob],'tts.mp3',{type:'audio/mpeg'}));fd.append('upload_preset',preset);
      const ur=await fetch(`https://api.cloudinary.com/v1_1/${name}/video/upload`,{method:'POST',body:fd});
      if(ur.ok)url=(await ur.json()).secure_url;
    }catch(e){}
  }
  const data={url:url||URL.createObjectURL(blob),times,voice,chars:text.length,at:new Date().toISOString()};
  if(url)supaUpsert('tts_cache',id,data).catch(()=>{});
  return data;
}
// ── 소리 잠금 해제 (모바일) ───────────────────────────
// 폰 브라우저는 "사용자가 화면을 누른 그 순간"에 시작한 재생만 허용한다.
// 우리는 음원을 받아온 다음(await)에 play() 하므로 그 자격을 잃어 조용히 거부된다.
// → 첫 탭에서 오디오 요소 하나를 무음으로 열어 둔 뒤, 그 뒤 모든 재생에 그 요소를 다시 쓴다.
const PP_SILENT_WAV='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
let _ppAudio=null,_ppUnlocked=false;
function ppAudioEl(){
  if(!_ppAudio){
    _ppAudio=new Audio();
    _ppAudio.preload='auto';
    try{_ppAudio.setAttribute('playsinline','');}catch(e){}
  }
  return _ppAudio;
}
function ppUnlockAudio(){
  if(_ppUnlocked)return;
  _ppUnlocked=true;
  try{
    const a=ppAudioEl();
    a.src=PP_SILENT_WAV;
    const pr=a.play();
    if(pr&&pr.then)pr.then(()=>{try{a.pause();}catch(e){}},()=>{_ppUnlocked=false;}); // 다시 눌렀을 때 재시도
  }catch(e){_ppUnlocked=false;}
  // 효과음·본문 재생에 쓰는 WebAudio 컨텍스트도 같은 제스처에서 깨운다
  try{['_sfxCtx','_waCtx'].forEach(k=>{const c=window[k];if(c&&c.state==='suspended')c.resume();});}catch(e){}
  // iOS 음성합성은 제스처 안에서 한 번 불러 두어야 이후 호출이 통한다
  try{if('speechSynthesis' in window){const u=new SpeechSynthesisUtterance(' ');u.volume=0;window.speechSynthesis.speak(u);}}catch(e){}
}
['pointerdown','touchstart','keydown','click'].forEach(ev=>{
  try{document.addEventListener(ev,ppUnlockAudio,{capture:true,passive:true});}catch(e){}
});
// 사전 음원·ElevenLabs·브라우저 음성이 모두 막혔을 때 — 학생이 이유를 모른 채 멈추지 않게 한다
let _noSoundShown=false;
function ppNoSoundHint(){
  window._ppNoSound=true;
  const n=document.getElementById('vg-nosound');if(n)n.style.display='block';
  try{document.dispatchEvent(new CustomEvent('pp-no-sound'));}catch(e){}
  if(_noSoundShown)return;
  _noSoundShown=true;
  if(typeof toast==='function')toast('소리가 나오지 않아요 — 음량과 무음 모드를 확인해 주세요');
}
// 진짜로 소리가 났는지 알려 주는 재생기.
// true = 끝까지 재생됨(또는 사용자가 정지) / false = 소리를 내지 못함
// 예전엔 이 구분이 없어 주소가 끊긴 사전 음원도 "재생됨"으로 처리되어
// 다음 수단(브라우저 음성)으로 넘어가지 못한 채 그대로 조용했다.
function _playUrl(url,elRate){
  return new Promise(res=>{
    const a=ppAudioEl();a._res=res;_elAudio=a;
    let done=false,started=false,guard=null;
    const fin=ok=>{
      if(done)return;done=true;clearTimeout(guard);
      a.onended=a.onerror=a.onplaying=a.ontimeupdate=null;a._stop=null;
      if(_elAudio===a)_elAudio=null;
      res(ok);
    };
    a._stop=()=>fin(true);
    a.onplaying=()=>{started=true;};
    a.onended=()=>fin(true);
    a.onerror=()=>fin(false);
    a.ontimeupdate=null;             // 지나간 본문 하이라이트 핸들러 제거 (요소 공유)
    a.muted=false;a.volume=1;
    a.src=url;
    const r=Math.min(1.3,Math.max(0.7,elRate||1));
    if(r!==1){
      try{a.preservesPitch=true;a.mozPreservesPitch=true;a.webkitPreservesPitch=true;}catch(e){} // 감속해도 음높이 유지
      a.playbackRate=r; // 캐시는 1배속 원본 하나, 재생 배속만 조절 (재생성 없음)
    }else a.playbackRate=1;
    // 시작조차 안 되는 주소는 오래 기다리지 않고 다음 수단으로
    guard=setTimeout(()=>{if(!started)fin(false);},5000);
    a.play().catch(()=>fin(false));
  });
}
// 사전 음원 호스트가 막힐 때가 있다 — 두 번 헛돌면 그 세션은 바로 브라우저 음성으로
let _dictFails=0;
async function legacySpeak(text,rate){
  const clean=text.trim();
  if(/^\w+$/.test(clean)&&_dictFails<2&&!_dictOff){
    const key=clean.toLowerCase();
    if(_ttsCache[key]===undefined){
      try{
        const r=await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`,{signal:AbortSignal.timeout(3000)});
        const d=r.ok?await r.json():null;
        const au=d?.[0]?.phonetics?.find(p=>p.audio&&p.audio.includes('-us.'))?.audio
          ||d?.[0]?.phonetics?.find(p=>p.audio&&p.audio.trim())?.audio||'';
        _ttsCache[key]=au;
      }catch{_ttsCache[key]='';}
    }
    if(_ttsCache[key]){
      // 주소가 있어도 받아지지 않는 경우가 있다 → 정말 소리가 났는지 보고,
      // 안 났으면 그 주소를 버리고 브라우저 음성으로 내려간다
      if(await _playUrl(_ttsCache[key],1)){window._lastSpeakEngine='dict';return true;}
      _ttsCache[key]='';_dictFails++;
    }
  }
  const spoke=await browserSpeak(clean,rate);
  window._lastSpeakEngine=spoke?'tts':'none';
  return spoke;
}
// 브라우저 음성 — 마지막 수단. 말이 시작됐는지 확인하고, 시작되지 않았으면 한 번 다시 시도한다
// (크롬은 cancel() 바로 뒤에 speak() 하면 큐가 멈춘 채 조용해지는 일이 있다)
function browserSpeak(clean,rate){
  if(!('speechSynthesis' in window)||!clean)return Promise.resolve(false);
  const ss=window.speechSynthesis;
  const gen=_speakGen,stopped=()=>gen!==_speakGen;
  return new Promise(res=>{
    let done=false,started=false,tries=0,guard=null,kick=null;
    const fin=ok=>{if(done)return;done=true;clearTimeout(guard);clearTimeout(kick);res(ok);};
    const go=()=>{
      if(done)return;
      tries++;
      const u=new SpeechSynthesisUtterance(clean);
      u.lang='en-US';u.rate=rate||0.85;
      if(_bestVoice)u.voice=_bestVoice;
      u.onstart=()=>{started=true;clearTimeout(kick);};
      u.onend=()=>fin(started||stopped());
      u.onerror=e=>{
        if(stopped()||/interrupt|cancel/i.test((e&&e.error)||''))return fin(true);
        if(tries<2){try{ss.cancel();}catch(_){}kick=setTimeout(go,150);}else fin(false);
      };
      try{ss.speak(u);}catch(e){return fin(false);}
      clearTimeout(kick);
      kick=setTimeout(()=>{if(started||done)return;if(stopped())return fin(true);if(tries<2){try{ss.cancel();}catch(_){}go();}else fin(false);},900);
    };
    // 음성 미지원/무음 환경에서 onend 가 안 오는 경우 대비한 안전 타이머
    guard=setTimeout(()=>fin(started||stopped()),Math.min(30000,2500+clean.length*90));
    try{ss.cancel();}catch(e){}
    setTimeout(go,40); // cancel 직후 곧바로 speak 하면 조용해지는 크롬 버그 회피
  });
}
// ── 문장 음성 — 새로 만들지 않는다 (P7) ──────────────────────
// 앱 ElevenLabs 키는 월 8,000 크레딧이고 패턴 문장만으로도 약 34,000자다.
// 그래서 문장 학습의 음성 순서는: ① 이미 있는 tts_cache 음원 → ② 브라우저 음성.
// 생성(_ttsFetch) 은 부르지 않는다. 교재 unitAudio(출판사 음원)는 문장 단위가 아니라
// 문장 학습 화면의 '단원 전체 듣기' 버튼에서만 쓴다. 단어(speakWord)는 지금 그대로다.
async function elevenCachedUrl(text){
  const t=String(text||'').trim();if(!t)return '';
  const voice=_ttsVoiceOf(elevenCfg());
  const id='tts_'+await sha256Hex(voice+'|s4|'+t);
  try{
    const r=await fetch(`${SUPA_URL}/rest/v1/tts_cache?id=eq.${id}&limit=1&select=data`,{headers:SUPA_HEADERS});
    if(r.ok){const a=await r.json();const row=Array.isArray(a)?a[0]:a;if(row&&row.data&&row.data.url)return row.data.url;}
  }catch(e){}
  return '';
}
async function speakCachedOnly(text,opt){
  if(typeof ppDialogText==='function')text=ppDialogText(text);   // 화자 라벨 제거
  const t=String(text||'').trim();if(!t)return false;
  stopSmartAudio();
  const o=opt||{};
  const gen=_speakGen;
  try{
    const url=await elevenCachedUrl(t);
    if(gen!==_speakGen)return true;
    if(url&&await _playUrl(url,o.el||0.95)){window._lastSpeakEngine='eleven-cache';return true;}
  }catch(e){}
  if(gen!==_speakGen)return true;
  const ok=await browserSpeak(t,o.tts||0.85);
  window._lastSpeakEngine=ok?'tts':'none';
  return ok;
}
// rate: 숫자(레거시, 브라우저 TTS rate) 또는 {el, tts, word} 옵션 객체
async function speakSmart(text,rate=0.85){
  if(typeof ppDialogText==='function')text=ppDialogText(text);   // 화자 라벨 제거
  text=(text||'').trim();if(!text)return false;
  stopSmartAudio();
  const isObj=typeof rate==='object'&&rate;
  const wordMode=isObj&&!!rate.word;
  const elRate=isObj?(rate.el||1):(rate>=1?1:Math.max(0.7,rate+0.1));
  const ttsRate=isObj?(rate.tts||0.85):rate;
  const cfg=elevenCfg();
  const gen=_speakGen; // 생성 대기 중 정지되면 늦게 도착한 오디오는 재생하지 않음
  if(cfg&&text.length<=2500){
    try{
      const url=await elevenGetAudioUrl(text,cfg,wordMode);
      if(gen!==_speakGen)return true;
      // 캐시된 주소가 끊긴 경우도 있다 → 재생에 실패하면 다음 수단으로
      if(await _playUrl(url,elRate)){window._lastSpeakEngine='eleven';return true;}
      console.warn('ElevenLabs 음원 재생 실패 → 폴백');
    }catch(e){console.warn('ElevenLabs 실패 → 폴백:',e.message);}
  }
  if(gen!==_speakGen)return true;
  const ok=await legacySpeak(text,ttsRate);
  if(!ok&&gen===_speakGen)ppNoSoundHint(); // 사전 음원·음성합성까지 모두 조용했다
  return ok;
}
// 단어 발음: 고품질 모델 + 안정 발화 + 느린 재생(0.85×)으로 또박또박
async function speakWord(text,rate){
  const t=(text||'').trim();
  const isWord=/^[A-Za-z''-]+$/.test(t);
  if(isWord)return speakSmart(t,{word:true,el:0.85,tts:0.7});
  return speakSmart(t,rate??0.85);
}

async function getMeaningKo(word){
  const apiKey=DB.api();
  let engDef='';
  try{const dd=await _dictLookup(word);engDef=dd?.[0]?.meanings?.[0]?.definitions?.[0]?.definition||'';}catch(e){}
  const koFast=await getMeaningKoFast(word);
  if(koFast)return koFast;
  if(!apiKey)return engDef;
  try{
    const d=await callClaudeProxy({model:'claude-haiku-4-5-20251001',max_tokens:20,messages:[{role:'user',content:`영어 단어 "${word}"의 한국어 뜻만 출력하세요. 조건: 한국어 2-4단어, 영어·화살표·콜론·단어 반복 없이 한국어 뜻만.`}]});
    let ko=d.content?.[0]?.text?.trim()||'';
    ko=ko.replace(/^[A-Za-z\s]+\s*[→\->\:]+\s*/,'').replace(/["""]/g,'').trim();
    if(ko&&!/^[A-Za-z]/.test(ko))return ko;
  }catch(e){}
  return engDef;
}
function gradeToArRange(grade){
  const m={'초1':[0.5,1.8],'초2':[1.3,2.8],'초3':[2.2,3.8],'초4':[3.0,4.8],'초5':[3.8,5.8],'초6':[4.5,6.8],'중1':[5.5,7.8],'중2':[6.5,9.0],'중3':[7.5,10.0],'고1':[8.5,11.0],'고2':[9.5,12.0],'고3':[10.5,13.0]};
  return m[grade]||[0,13];
}
function findExampleFromBooks(word,grade){
  const allBooks=[...(_cache.library||[])];
  const[arMin,arMax]=gradeToArRange(grade);
  const target=(arMin+arMax)/2;
  const safe=word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const candidates=[];
  for(const book of allBooks){
    if(candidates.length>300)break;
    const ar=parseFloat(book.arLevel||book.ar||'0');
    const dist=ar?Math.abs(ar-target)*2+(ar<arMin||ar>arMax?5:0):6;
    const texts=[];
    const _dlg=t=>(typeof ppDialogText==='function')?ppDialogText(t):t;   // 예문에 화자 라벨이 섞이지 않게
    if(book.chapters?.length)book.chapters.forEach(c=>{if(c.text)texts.push(_dlg(c.text));});
    if(book.bookText)texts.push(_dlg(book.bookText));
    for(const text of texts){
      const wRe=new RegExp('(?<![a-z])'+safe+'(?![a-z])','gi');
      const sents=text.match(/[A-Z][^.!?]{10,190}[.!?]+/g)||[];
      for(const s of sents){
        if(!wRe.test(s))continue;
        const clean=s.trim().replace(/\s+/g,' ');
        if(clean.length<15||clean.length>220)continue;
        candidates.push({sentence:clean,dist});
        if(candidates.length>300)break;
      }
      if(candidates.length>300)break;
    }
  }
  if(!candidates.length)return null;
  candidates.sort((a,b)=>a.dist-b.dist);
  return candidates[0].sentence;
}
// 뜻이 이미 있으면 외부(사전·번역·AI)를 부르지 않는다 (2026-11-09).
// 예문은 '원문 발췌만' 규칙이라 AI 결과를 쓰지 않으므로, 뜻이 있는 카드에 AI 를 부를 이유가
// 없었다. 그런데도 예문 없는 카드마다 사전·번역·AI 를 불러 단어 탭을 열 때마다 수백 번
// 외부 호출이 생기고, 예문은 끝내 안 채워져 다음에 또 불렀다.
// koHint 를 주는 호출부(syncVocabCards·학습 카드)는 이 길로 빠지고,
// 뜻을 받으러 일부러 부르는 곳(선생님 일괄 조회)은 종전대로 전체 조회를 한다.
async function getWordMetaFull(word,grade,koHint){
  const bookEx=findExampleFromBooks(word,grade);
  if(String(koHint||'').trim()){
    return {ko:'',pos:'',example:bookEx||'',exampleSrc:bookEx?'book':''};
  }
  const apiKey=DB.api();
  let ko='',pos='',example=bookEx||'',exampleSrc=bookEx?'book':'';
  try{
    const dd=await _dictLookup(word);
    const m=dd?.[0]?.meanings?.[0];
    if(m){if(!pos)pos=m.partOfSpeech||'';if(!ko)ko=m.definitions?.[0]?.definition||'';}
  }catch(e){}
  const koFast=await getMeaningKoFast(word);
  if(koFast)ko=koFast;
  if(apiKey&&(!ko||!bookEx)){
    try{
      const lvHint=grade?`학생 학년: ${grade}.`:'';
      // 예문은 원문(배운 책) 발췌만 사용 — AI 생성 예문 금지 (출처 없으면 비워둠, 데이터 규칙)
      const prompt=!ko
        ?`영어 단어/표현 "${word}"의 정보. ${lvHint} 한국어 뜻 2-4단어, 뜻이 동음이의어면 괄호로 구분(예: 배(과일), 눈(날씨), 풀(붙이는 풀)).\nJSON만: {"ko":"뜻","pos":"noun|verb|adj|adv|phrase"}`
        :`영어 단어/표현 "${word}"의 품사만. JSON만: {"pos":"noun|verb|adj|adv|phrase"}`;
      const d=await callClaudeProxy({model:'claude-haiku-4-5-20251001',max_tokens:80,messages:[{role:'user',content:prompt}]});
      const txt=d.content?.[0]?.text?.trim()||'';
      const json=JSON.parse(txt.replace(/```json|```/g,'').trim());
      if(json.ko&&!/^[A-Za-z]/.test(json.ko)&&!koFast)ko=json.ko;
      if(json.pos)pos=json.pos;
    }catch(e){}
  }
  return{ko,pos,example,exampleSrc};
}
async function refreshVocabExamples(sid){
  const stu=(_cache.students||[]).find(s=>s.id===sid);
  const grade=stu?.grade||stu?.lv||'';
  const cards=(_cache.vocab_cards||[]).filter(c=>c.sid===sid);
  let updated=0;
  for(const card of cards){
    if(card.exampleSrc==='manual')continue;
    const bookEx=findExampleFromBooks(card.word,grade);
    if(!bookEx||bookEx===card.example)continue;
    const updCard={...card,example:bookEx,exampleSrc:'book'};
    await supaUpsert('vocab_cards',card.id,updCard,sid);
    const ci=_cache.vocab_cards.findIndex(c=>c.id===card.id);
    if(ci>=0)_cache.vocab_cards[ci]=updCard;
    updated++;
  }
  return updated;
}
// mode: 'study'=시험·복습 결과(hits/misses 반영) / 'expose'=등록·노출만(학습 상태 불변, seen만 +1)
// opts.noExternal — 뜻을 사전·번역·AI 에 묻지 않는다 (클래스5·리딩앤 맞추기). 못 찾으면 뜻을 비워 둔다.
// opts.via        — 새 카드에 어디서 왔는지 적는다 ('class5' 등, 단어장 출처 거르기에 쓴다)
// opts.skipTrashed — 휴지통에 있는 단어는 되살리지도 새로 만들지도 않는다 (클래스5·리딩앤 맞추기 — 선생님이 지운 단어다)
async function syncVocabCards(sid,allWords,wrongWords,date,source='',mode='study',opts){
  const _noExt=!!(opts&&opts.noExternal);
  const stu=(_cache.students||[]).find(s=>s.id===sid);
  const grade=stu?.grade||stu?.lv||'';
  // 휴지통 카드까지 받아 온다 — 같은 단어가 휴지통에 있으면 **되살린다**.
  // 안 그러면 ① 휴지통 카드를 '이미 있음'으로 보고 _deleted 를 단 채 저장하거나
  //           ② 없는 것으로 보고 새로 만들어 같은 단어가 둘이 된다.
  // 되살리기를 고른 이유: 휴지통은 되돌릴 수 있는 삭제이고, 다시 넣는다는 것은
  // '이 단어를 다시 쓰겠다'는 뜻이다. 학습 기록(hits·misses)도 그대로 이어진다.
  const existing=await supaFetchBySid('vocab_cards',sid,{withDeleted:true});
  // 오답 목록도 같은 열쇠로 — 'Sunday' 를 틀렸는데 'sunday' 로 찾아 못 세던 것 (2026-11-08)
  const _wkey=(typeof ppWordKey==='function')?ppWordKey:(x=>String(x||'').trim().toLowerCase());
  const wrongSet=new Set(wrongWords.map(x=>_wkey(typeof x==='string'?x:(x&&x.word))));
  for(const entry of allWords){
    const wordText=fixWordCase((typeof entry==='string'?entry:entry.word||'').toLowerCase().trim(),(typeof entry==='object'&&entry)?entry.ko:'');if(!wordText)continue;
    const meta=typeof entry==='string'?{}:entry;
    // 대소문자·따옴표 모양을 무시하고 찾는다 — 'Sunday' 와 'sunday' 는 같은 카드다
    const wk=_wkey(wordText);
    let found=existing.find(c=>_wkey(c.word)===wk);
    if(found&&found._deleted&&opts&&opts.skipTrashed){
      const live=existing.find(c=>!c._deleted&&_wkey(c.word)===wk);   // 살아 있는 같은 단어 카드가 있으면 그것을 쓴다
      if(!live)continue;
      found=live;
    }
    const isWrong=wrongSet.has(wk);
    if(found){
      const updated=mode==='expose'
        ?{...found,seen:(found.seen||0)+1}
        :{...found,hits:(found.hits||0)+(isWrong?0:1),misses:(found.misses||0)+(isWrong?1:0),lastSeen:date,
           lastSeenBy:(source==='테스트'?'test':'study'),due:isWrong?date:found.due};
      // 휴지통에 있던 카드면 표식을 지워 되살린다 (지운 단어를 다시 넣었는데 안 보이던 문제)
      if(updated._deleted){delete updated._deleted;delete updated._deletedAt;delete updated._deletedWith;}
      if(meta.ko&&!found.meaning)updated.meaning=meta.ko;
      if(meta.pos&&!found.pos)updated.pos=meta.pos;
      if(meta.example&&!found.example)updated.example=meta.example;
      if(meta.srcId&&!found.srcId){updated.srcId=meta.srcId;updated.srcType=meta.srcType||'';updated.srcUnit=meta.srcUnit||'';}
      if(meta.v2&&!found.v2)updated.v2=meta.v2;
      if(meta.v3&&!found.v3)updated.v3=meta.v3;
      await supaUpsert('vocab_cards',found.id,updated,sid);
      if(!_cache.vocab_cards)_cache.vocab_cards=[];
      const ci=_cache.vocab_cards.findIndex(c=>c.id===found.id);
      if(ci>=0)_cache.vocab_cards[ci]=updated;else _cache.vocab_cards.push(updated);   // 되살린 카드는 캐시에 없다
      // 뜻이 있으면 외부 호출 없이 원문 예문만 찾는다 (2026-11-09)
      if(updated.meaning&&!updated.example){
        const _bx=findExampleFromBooks(wordText,grade);
        if(_bx){updated.example=_bx;updated.exampleSrc='book';
          await supaUpsert('vocab_cards',updated.id,updated,sid);
          const ci2=_cache.vocab_cards.findIndex(c=>c.id===found.id);if(ci2>=0)_cache.vocab_cards[ci2]={...updated};
        }
      }else if(!updated.meaning&&!_noExt){
        getWordMetaFull(wordText,grade,'').then(async m=>{
          let changed=false;
          if(m.ko&&!updated.meaning){updated.meaning=m.ko;changed=true;}
          if(m.pos&&!updated.pos){updated.pos=m.pos;changed=true;}
          if(m.example&&!updated.example){updated.example=m.example;updated.exampleSrc=m.exampleSrc;changed=true;}
          if(!changed)return;
          await supaUpsert('vocab_cards',updated.id,updated,sid);
          const ci=_cache.vocab_cards.findIndex(c=>c.id===found.id);if(ci>=0)_cache.vocab_cards[ci]={...updated};
        }).catch(()=>{});
      }
    }else{
      const newCard={id:uid(),sid,word:wordText,meaning:meta.ko||'',pos:meta.pos||'',example:meta.example||'',exampleSrc:meta.example?'':'',hits:(mode==='expose'||isWrong)?0:1,misses:isWrong?1:0,phase:0,lastSeen:mode==='expose'?'':date,
        lastSeenBy:(mode==='expose'?'':(source==='테스트'?'test':'study')),due:date,addedDate:meta.date||date,seen:mode==='expose'?1:0,source:meta.source||source,srcId:meta.srcId||'',srcType:meta.srcType||'',srcUnit:meta.srcUnit||'',v2:meta.v2||'',v3:meta.v3||'',wlevel:getWordLevel(wordText).display};
      if(opts&&opts.via)newCard.via=opts.via;
      await supaUpsert('vocab_cards',newCard.id,newCard,sid);
      if(!_cache.vocab_cards)_cache.vocab_cards=[];_cache.vocab_cards.push(newCard);
      // 뜻이 있으면 외부 호출 없이 원문 예문만 찾는다 (2026-11-09)
      if(meta.ko&&!newCard.example){
        const _bx=findExampleFromBooks(wordText,grade);
        if(_bx){newCard.example=_bx;newCard.exampleSrc='book';
          await supaUpsert('vocab_cards',newCard.id,newCard,sid);
          const ci2=_cache.vocab_cards.findIndex(c=>c.id===newCard.id);if(ci2>=0)_cache.vocab_cards[ci2]={...newCard};
        }
      }else if(!meta.ko&&!_noExt){
        getWordMetaFull(wordText,grade,'').then(async m=>{
          let changed=false;
          if(m.ko&&!newCard.meaning){newCard.meaning=m.ko;changed=true;}
          if(m.pos&&!newCard.pos){newCard.pos=m.pos;changed=true;}
          if(m.example&&!newCard.example){newCard.example=m.example;newCard.exampleSrc=m.exampleSrc;changed=true;}
          if(!changed)return;
          await supaUpsert('vocab_cards',newCard.id,newCard,sid);
          const ci=_cache.vocab_cards.findIndex(c=>c.id===newCard.id);if(ci>=0)_cache.vocab_cards[ci]={...newCard};
        }).catch(()=>{});
      }
    }
  }
}
// PostgREST 기본 상한이 1,000행이라 그냥 부르면 조용히 잘린다.
// 단어카드가 1,000장을 넘은 학생은 뒤쪽 카드가 앱에 아예 안 들어왔고,
// syncVocabCards 가 '이미 있는 단어' 를 못 찾아 같은 단어를 또 만들 수 있었다. 페이지로 다 받는다.
// sid 로 한 테이블을 받아 온다. **휴지통(_deleted) 행은 기본으로 뺀다** (2026-11-08).
// 지운 숙제가 학생 화면에 다시 나타난 일이 있었다 — loginStudent 가 받은 행을 그대로
// 캐시에 넣었고, loadAllData 가 걸러 둔 목록을 그게 덮어썼다.
// 휴지통이 필요한 곳(복원 화면·되살리기 판단)만 {withDeleted:true} 로 부른다.
async function supaFetchBySid(table,sid,opts){
  const withDeleted=!!(opts&&opts.withDeleted);
  const PAGE=1000;let out=[],off=0;
  while(true){
    const r=await ppFetch(`${SUPA_URL}/rest/v1/${table}?sid=eq.${encodeURIComponent(sid)}&order=updated_at.desc,id&limit=${PAGE}&offset=${off}`,{headers:SUPA_HEADERS});
    if(!r.ok)break;
    const rows=await r.json();
    if(!Array.isArray(rows))break;
    out=out.concat(rows);
    if(rows.length<PAGE)break;
    off+=PAGE;
    if(off>20000)break;                 // 안전장치
  }
  const rows=out.map(r=>r.data||r);
  return withDeleted?rows:rows.filter(x=>x&&!x._deleted);
}
async function loadVocabCards(sid){
  const rows=await supaFetchBySid('vocab_cards',sid);   // 휴지통 카드는 기본으로 빠진다
  if(!_cache.vocab_cards)_cache.vocab_cards=[];
  // sid 기준으로 교체
  _cache.vocab_cards=_cache.vocab_cards.filter(c=>c.sid!==sid).concat(rows);
  return rows;
}

