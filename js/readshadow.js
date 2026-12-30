// ── 청독과 섀도잉 (2026-12-30 feat/read-shadow) ──────────────────────────────
// 학생 화면 오늘 탭의 카드 하나와 전체 화면 하나. 청독: 종이책을 펴고 낭독 음원을 들으며 눈으로 따라 읽는다
// (하루 분량은 음원 길이로). 섀도잉: 그날 읽은 챕터에서 고른 문장 6개를 듣고 따라 말한다.
//
// 넘지 않는 선 — 책 본문 · 문장 · 챕터 제목 · 음원은 이 저장소에 없다. 모두 서버의 묶음(read_packs)과
// 비공개 버킷(read-pack)에서 그때그때 받는다. 책 이름도 코드에 적지 않는다(묶음 자료에서 읽는다).
//   · 열어 준 학생인지는 서버(RLS)가 가른다 — supabase/read_shadow.sql
//   · 음원은 학생 토큰으로 받은 서명 주소(2시간)로만 재생한다. 서명 주소는 메모리에만 — 기기 · 서버에 남기지 않는다
//   · 내려받기 단추 없음 · 서비스 워커 캐시 없음 · 녹음은 기기 안에서만(서버로 보내지 않는다)
//   · 책 문장을 AI · TTS 로 만들거나 읽지 않는다. 조각 음원이 없는 문장은 건너뛴다
// 표가 아직 없는 서버(404 · 401 · 403)에서는 조회 한 번으로 끝나고 화면은 한 글자도 바뀌지 않는다.
// 기록은 read_progress 에만 쓴다(logs 에 쓰지 않는다 — 선생님 리딩로그가 logs 를 모두 늘어놓는다).

const RS_BUCKET='read-pack';
const RS_SIGN_SEC=7200;                          // 서명 주소 유효 시간 (2시간)
const RS_MIN_KEY='pp_rs_min';                    // 하루 청독 시간(분) — 기기에 기억
const RS_POS_KEY='pp_rs_pos';                    // 중간에 나간 자리 {sid,key,date,i,t} — 주소는 넣지 않는다
const RS_WHATSNEW={date:'2026-12-30',title:'학생 화면에 청독과 섀도잉이 생겼어요. 열어 준 학생에게만 보여요.',where:'학생 화면 → 오늘',tab:'t-stu',go:['swTab','t-stu']};
let _rsMemo={};          // sid|날짜 → Promise<상태|null> (메모리에만)
let _rsGone=false;       // 표가 없는 서버 — 이번 실행에서는 더 묻지 않는다
let _rsSigned={};        // 버킷 경로 → {url, at} (메모리에만)
let _rsAdj={};           // sid|key|날짜 → [한 챕터 덜/더] 누른 만큼
let _rsCur=null;         // 열린 전체 화면의 상태
let _rsL=null;           // 청독 재생 상태
let _rsS=null;           // 섀도잉 상태
let _rsRunId=0;          // 섀도잉 흐름을 끊을 때 올린다
const _rsScale=()=>((typeof window!=='undefined'&&window.__rsTimeScale)||1);   // 검사만 쓰는 시간 배율
const _rsE=s=>(typeof escAttr==='function'?escAttr(String(s==null?'':s)):String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));

// ── 서버 ──
async function _rsGet(path){
  if(_rsGone)return null;
  try{
    const r=await ppFetch(SUPA_URL+'/rest/v1/'+path,{headers:SUPA_HEADERS});
    if(!r.ok){if(r.status===404)_rsGone=true;return null;}
    const j=await r.json();
    return Array.isArray(j)?j:null;
  }catch(e){return null;}
}
const _rsQ=v=>encodeURIComponent(String(v));
function _rsPath(key,p){return String(key)+'/'+String(p||'').replace(/^\/+/,'');}
// 서명 주소 — 학생 토큰으로 POST /storage/v1/object/sign/read-pack/<경로>
async function _rsSign(path,fresh){
  const c=_rsSigned[path];
  if(!fresh&&c&&Date.now()-c.at<(RS_SIGN_SEC-600)*1000)return c.url;
  const r=await ppFetch(SUPA_URL+'/storage/v1/object/sign/'+RS_BUCKET+'/'+path.split('/').map(encodeURIComponent).join('/'),
    {method:'POST',headers:{...SUPA_HEADERS,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:RS_SIGN_SEC})});
  if(!r.ok)throw new Error('sign '+r.status);
  const j=await r.json();
  const u=j&&(j.signedURL||j.signedUrl);
  if(!u)throw new Error('sign');
  const url=/^https?:/.test(u)?u:SUPA_URL+'/storage/v1'+(u.charAt(0)==='/'?u:'/'+u);
  _rsSigned[path]={url,at:Date.now()};
  return url;
}

// ── 들어가는 길 — 오늘 탭이 그려질 때 한 번 ──
function _rsLoad(sid){
  const k=sid+'|'+ppToday();
  if(!_rsMemo[k])_rsMemo[k]=(async()=>{
    const acc=await _rsGet('read_pack_access?select=id,sid,data&sid=eq.'+_rsQ(sid));
    const keys=[...new Set((acc||[]).map(r=>r&&r.data&&r.data.pack).filter(Boolean))];
    if(!keys.length)return null;
    const packs=(await _rsGet('read_packs?select=id,data&id=in.('+keys.map(x=>'"'+String(x).replace(/"/g,'')+'"').join(',')+')'))||[];
    const list=packs.map(r=>Object.assign({},r.data||{},{key:(r.data&&r.data.key)||r.id})).filter(p=>Array.isArray(p.ch)&&p.ch.length)
      .sort((a,b)=>String(a.series||'').localeCompare(String(b.series||''))||(+a.no||0)-(+b.no||0)||String(a.key).localeCompare(String(b.key)));
    if(!list.length)return null;
    const prog=((await _rsGet('read_progress?select=id,data&sid=eq.'+_rsQ(sid)))||[]).map(r=>Object.assign({},r.data||{},{id:r.id}));
    return {sid,packs:list,prog};
  })();
  return _rsMemo[k];
}
function rsMinutes(){let m=20;try{m=+localStorage.getItem(RS_MIN_KEY)||20;}catch(e){}return Math.min(45,Math.max(10,Math.round(m/5)*5));}
function rsSetMinutes(m){m=Math.min(45,Math.max(10,Math.round((+m||20)/5)*5));try{localStorage.setItem(RS_MIN_KEY,String(m));}catch(e){}_rsRefresh();}
const _rsSec=c=>+(c.sec!=null?c.sec:((+c.b||0)-(+c.a||0)))||0;
function rsDur(sec){sec=Math.max(0,Math.round(sec));const m=Math.floor(sec/60),s=sec%60;return m?(m+'분'+(s?' '+s+'초':'')):(s+'초');}
// 하루 분량 — 다음에 읽을 챕터부터 음원 길이를 더해 '하루 청독 시간' 에 가장 가까운 곳에서 끊는다 (책 끝을 넘지 않는다)
function rsCut(chs,from,targetSec){
  let best=1,bestD=Infinity,sum=0;
  for(let k=1;from+k<=chs.length;k++){sum+=_rsSec(chs[from+k-1]);const d=Math.abs(sum-targetSec);if(d<bestD){bestD=d;best=k;}}
  return best;
}
// 오늘의 묶음과 범위 — 오늘 기록이 있으면 그 범위, 없으면 청독을 끝낸 마지막 챕터의 다음부터
function rsPlan(st,today){
  today=today||ppToday();
  const nIdx=(p,n)=>p.ch.findIndex(c=>+c.n===+n);
  const rowsOf=p=>st.prog.filter(r=>r.pack===p.key);
  const doneTo=p=>{let t=-1;rowsOf(p).filter(r=>r.listen&&r.date<today).forEach(r=>{const i=nIdx(p,r.to);if(i>t)t=i;});return t;};
  let pack=st.packs.find(p=>rowsOf(p).some(r=>r.date===today));
  if(!pack)pack=st.packs.find(p=>doneTo(p)<p.ch.length-1);
  if(!pack)return {wait:true};
  const row=rowsOf(pack).find(r=>r.date===today)||null;
  let from,to;
  if(row&&nIdx(pack,row.from)>=0&&nIdx(pack,row.to)>=0){from=nIdx(pack,row.from);to=nIdx(pack,row.to);}
  else{
    from=doneTo(pack)+1;
    const k0=rsCut(pack.ch,from,rsMinutes()*60);
    const adj=_rsAdj[st.sid+'|'+pack.key+'|'+today]||0;
    const k=Math.min(pack.ch.length-from,Math.max(1,k0+adj));
    to=from+k-1;
  }
  const chs=pack.ch.slice(from,to+1);
  const last=to===pack.ch.length-1;
  const nextPack=last?st.packs.find(p=>p!==pack&&doneTo(p)<p.ch.length-1):null;
  return {pack,row,from,to,chs,sec:chs.reduce((s,c)=>s+_rsSec(c),0),listen:!!(row&&row.listen),shadow:!!(row&&row.shadow),
    shadowN:(row&&row.shadowN)||0,last,waitAfter:last&&!nextPack,locked:!!row};
}
function rsLabel(P){
  if(!P||P.wait)return '';
  const a=P.chs[0],b=P.chs[P.chs.length-1];
  const head=(P.pack.no!=null&&P.pack.no!=='')?P.pack.no+'권 ':(P.pack.title?P.pack.title+' ':'');
  return head+'Ch.'+a.n+(b.n!==a.n?'~'+b.n:'')+', 음원 '+rsDur(P.sec);
}
// 이번 주 — 월요일부터 일요일까지, 청독과 섀도잉을 둘 다 한 날
function rsWeek(st,today){
  today=today||ppToday();
  const d=new Date(today+'T12:00:00');const mon=ppShiftDate(today,-((d.getDay()+6)%7));
  const days=Array.from({length:7},(_,i)=>ppShiftDate(mon,i));
  const full=new Set(st.prog.filter(r=>r.listen&&r.shadow).map(r=>r.date));
  return {days,on:days.map(x=>full.has(x)),n:days.filter(x=>full.has(x)).length};
}

// ── 오늘 탭 카드 ──
async function rsHomeHook(sid){
  try{
    if(!sid||(typeof ppSandbox==='function'&&ppSandbox()))return;
    const st=await _rsLoad(sid);
    if(!st)return;
    if(typeof currentStudentSid!=='undefined'&&currentStudentSid!==sid)return;
    const home=document.getElementById('st-home');if(!home)return;
    document.getElementById('rs-card')?.remove();
    const div=document.createElement('div');
    div.id='rs-card';div.className='rs-card';
    div.innerHTML=_rsCardHtml(st);
    div.addEventListener('click',e=>{if(e.target.closest('button,select'))return;rsOpen(sid);});
    const anchor=home.querySelector('#stu-hw-card');
    if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(div,anchor.nextSibling);
    else (home.firstElementChild||home).appendChild(div);
  }catch(e){}
}
function _rsCardHtml(st){
  const P=rsPlan(st);
  const W=rsWeek(st);
  const dots='<div class="rs-week" aria-label="이번 주"><span class="rs-week-l">이번 주</span>'
    +W.on.map((on,i)=>'<span class="rs-dot'+(on?' on':'')+'" title="'+_rsE(W.days[i])+'"></span>').join('')
    +'<span class="rs-week-n">'+W.n+' / 5일</span></div>';
  if(P.wait)return '<div class="rs-h">청독과 섀도잉</div><div class="rs-sub">다음 책을 기다리는 중이에요.</div>'+dots;
  const m=rsMinutes();
  const mins=[10,15,20,25,30,35,40,45].map(x=>'<option value="'+x+'"'+(x===m?' selected':'')+'>'+x+'분</option>').join('');
  const stLine='<div class="rs-st"><span class="rs-pill'+(P.listen?' on':'')+'">청독 '+(P.listen?'했어요':'아직')+'</span>'
    +'<span class="rs-pill'+(P.shadow?' on':'')+'">섀도잉 '+(P.shadow?'했어요':(P.shadowN?P.shadowN+'문장':'아직'))+'</span></div>';
  const adj=P.locked?'':'<div class="rs-adj"><button type="button" class="btn bo bsm" onclick="rsAdjust(-1)">한 챕터 덜</button>'
    +'<button type="button" class="btn bo bsm" onclick="rsAdjust(1)">한 챕터 더</button>'
    +'<label class="rs-min">하루 청독 시간 <select class="filter-sel" aria-label="하루 청독 시간" onchange="rsSetMinutes(this.value)">'+mins+'</select></label></div>';
  return '<div class="rs-h">청독과 섀도잉</div>'
    +'<div class="rs-range">'+_rsE(rsLabel(P))+'</div>'
    +stLine
    +(P.last?'<div class="rs-sub">오늘 분량이 이 책의 마지막이에요.</div>':'')
    +(P.last&&P.listen&&P.shadow&&P.waitAfter?'<div class="rs-sub">다음 책을 기다리는 중이에요.</div>':'')
    +adj
    +'<div class="rs-go"><button type="button" class="btn bt" onclick="rsOpen(currentStudentSid,\'listen\')">청독</button>'
    +'<button type="button" class="btn bt" onclick="rsOpen(currentStudentSid,\'shadow\')">섀도잉</button></div>'
    +dots;
}
function rsAdjust(d){
  const sid=typeof currentStudentSid!=='undefined'?currentStudentSid:'';
  _rsLoad(sid).then(st=>{
    if(!st)return;const P=rsPlan(st);if(P.wait||P.locked)return;
    const k=sid+'|'+P.pack.key+'|'+ppToday();
    const n=P.chs.length+d;if(n<1||P.from+n>P.pack.ch.length)return;
    _rsAdj[k]=(_rsAdj[k]||0)+d;_rsRefresh();
  });
}
function _rsRefresh(){
  const sid=typeof currentStudentSid!=='undefined'?currentStudentSid:'';
  if(sid)rsHomeHook(sid);
}

// ── 전체 화면 (학습 미션 플레이어와 같은 꼴) ──
function _rsModal(){
  let m=document.getElementById('m-rs');
  if(m)return m;
  m=document.createElement('div');
  m.id='m-rs';m.className='mo';m.dataset.protect='1';
  m.innerHTML='<div class="mdl mdl-xl rs-mdl"><div class="mh"><div style="min-width:0"><div class="mt" id="rs-title">청독과 섀도잉</div>'
    +'<div class="rs-msub" id="rs-msub"></div></div><button type="button" class="btn bo bsm" onclick="rsClose()">닫기</button></div>'
    +'<div class="rs-body" id="rs-body"></div><audio id="rs-audio" preload="auto"></audio><audio id="rs-clip" preload="auto"></audio></div>';
  document.body.appendChild(m);
  const A=m.querySelector('#rs-audio');
  A.addEventListener('timeupdate',_rsOnTime);
  A.addEventListener('ended',()=>{if(_rsL&&!_rsL.loading&&A.dataset.src===(_rsL.chs[_rsL.i]||{}).src)_rsChapterEnd(true);});
  A.addEventListener('error',_rsOnErr);
  A.addEventListener('playing',()=>{if(_rsL)_rsL.retry=0;});
  return m;
}
async function rsOpen(sid,view){
  if(typeof ppSandbox==='function'&&ppSandbox())return;
  const st=await _rsLoad(sid);if(!st)return;
  const P=rsPlan(st);
  _rsCur={sid,st,P};
  _rsModal();
  document.getElementById('rs-msub').textContent=P.wait?'':rsLabel(P);
  if(view==='listen'&&!P.wait)rsListen();
  else if(view==='shadow'&&!P.wait)rsShadow();
  else _rsHome();
  openM('m-rs');
}
function _rsHome(){
  const b=document.getElementById('rs-body');if(!b||!_rsCur)return;
  rsStopAll();
  const P=_rsCur.P;
  if(P.wait){b.innerHTML='<div class="rs-sub">다음 책을 기다리는 중이에요.</div>';return;}
  b.innerHTML='<div class="rs-range">'+_rsE(rsLabel(P))+'</div>'
    +'<div class="rs-go"><button type="button" class="btn bt" onclick="rsListen()">청독'+(P.listen?' (했어요)':'')+'</button>'
    +'<button type="button" class="btn bt" onclick="rsShadow()">섀도잉'+(P.shadow?' (했어요)':'')+'</button></div>';
}
function rsClose(){rsStopAll();if(typeof closeM==='function')closeM('m-rs');_rsRefresh();}
// 탭을 옮기거나 나가면 — 소리 · 녹음 · 마이크를 모두 놓는다 (stopAllStudentMedia · closeM 이 부른다)
function rsStopAll(){
  _rsRunId++;
  if(_rsL)_rsSavePos();
  ['rs-audio','rs-clip'].forEach(id=>{const a=document.getElementById(id);if(a){try{a.pause();}catch(e){}}});
  if(_rsL)_rsL.playing=false;
  if(_rsS){
    try{if(_rsS.rec&&_rsS.rec.state==='recording')_rsS.rec.stop();}catch(e){}
    try{(_rsS.stream&&_rsS.stream.getTracks()||[]).forEach(t=>t.stop());}catch(e){}
    _rsS.stream=null;_rsS.rec=null;_rsS.paused=false;
    if(_rsS.mine){try{URL.revokeObjectURL(_rsS.mine);}catch(e){}_rsS.mine=null;}
  }
}

// ── 청독 ──
function _rsPos(){try{return JSON.parse(localStorage.getItem(RS_POS_KEY)||'null');}catch(e){return null;}}
function _rsSavePos(){
  const L=_rsL;if(!L||L.done||!_rsCur)return;
  const A=document.getElementById('rs-audio');
  const t=(A&&A.currentTime)||L.lastT||0;
  try{localStorage.setItem(RS_POS_KEY,JSON.stringify({sid:_rsCur.sid,key:_rsCur.P.pack.key,date:ppToday(),i:L.i,t:Math.round(t*10)/10}));}catch(e){}
}
function rsListen(){
  if(!_rsCur||_rsCur.P.wait)return;
  rsStopAll();
  const P=_rsCur.P;
  const pos=_rsPos();
  const resume=pos&&pos.sid===_rsCur.sid&&pos.key===P.pack.key&&pos.date===ppToday()&&pos.i>=0&&pos.i<P.chs.length?pos:null;
  const A0=document.getElementById('rs-audio');if(A0)A0.dataset.src='';   // 다시 열면 주소를 다시 확인한다(메모리의 서명 주소가 살아 있으면 그대로)
  _rsL={chs:P.chs,i:resume?resume.i:0,t:resume?resume.t:null,started:!!resume,playing:false,done:P.listen,retry:0,lastT:resume?resume.t:0,err:''};
  _rsPaintListen();
}
function _rsElapsed(){
  const L=_rsL;if(!L)return 0;
  const A=document.getElementById('rs-audio');
  let e=0;for(let k=0;k<L.i;k++)e+=_rsSec(L.chs[k]);
  const c=L.chs[L.i];const t=(A&&A.dataset.src===c.src&&A.currentTime)||L.lastT||+c.a||0;
  return e+Math.max(0,Math.min(_rsSec(c),t-(+c.a||0)));
}
function _rsPaintListen(){
  const b=document.getElementById('rs-body');const L=_rsL;if(!b||!L)return;
  const tot=L.chs.reduce((s,c)=>s+_rsSec(c),0);
  if(L.done){
    b.innerHTML='<div class="rs-done">다 읽었어요</div><div class="rs-sub">오늘 음원은 '+rsDur(tot)+'였어요.</div>'
      +'<div class="rs-go"><button type="button" class="btn bt" onclick="rsShadow()">섀도잉 하러 가기</button>'
      +'<button type="button" class="btn bo" onclick="rsBackHome()">처음으로</button></div>';
    return;
  }
  const el=L.started?_rsElapsed():0;
  b.innerHTML='<div class="rs-list">'+L.chs.map((c,k)=>'<div class="rs-ch'+(k===L.i&&L.started?' on':'')+'"><span>Ch.'+_rsE(c.n)+' '+_rsE(c.title||'')+'</span><span class="rs-len">'+rsDur(_rsSec(c))+'</span></div>').join('')+'</div>'
    +'<div class="rs-left">남은 시간 <b id="rs-left">'+rsDur(tot-el)+'</b></div>'
    +'<div class="rs-bar"><div class="rs-bar-in" id="rs-bar-in" style="width:'+(tot?Math.round(el/tot*100):0)+'%"></div></div>'
    +(L.err?'<div class="rs-err">'+_rsE(L.err)+'</div>':'')
    +'<div class="rs-ctl">'
    +(L.playing?'<button type="button" class="btn bt" onclick="rsPause()">멈춤</button>'
      :'<button type="button" class="btn bt" id="rs-play" onclick="rsPlay()">'+(L.started?'이어서 듣기':'청독 시작')+'</button>')
    +'<button type="button" class="btn bo" onclick="rsBack10()">10초 뒤로</button>'
    +'<button type="button" class="btn bo" onclick="rsRestart()">처음부터</button>'
    +'<button type="button" class="btn bo" onclick="rsListenDone()">다른 기기로 다 들었어요</button></div>'
    +'<div class="rs-note">책을 펴고, 소리가 읽어 주는 곳을 눈으로 따라가요. 끝까지 들으면 저절로 표시돼요.</div>';
}
function _rsTick(){
  const L=_rsL;if(!L)return;
  const tot=L.chs.reduce((s,c)=>s+_rsSec(c),0),el=_rsElapsed();
  const a=document.getElementById('rs-left');if(a)a.textContent=rsDur(tot-el);
  const bar=document.getElementById('rs-bar-in');if(bar)bar.style.width=(tot?Math.round(el/tot*100):0)+'%';
  document.querySelectorAll('#rs-body .rs-ch').forEach((x,k)=>x.classList.toggle('on',k===L.i));
}
// 그 챕터의 파일을 걸고 t 초에서 재생 (같은 파일이면 다시 받지 않는다)
async function _rsPlayAt(i,t,fresh){
  const L=_rsL;if(!L||!_rsCur)return;
  const A=document.getElementById('rs-audio');const c=L.chs[i];
  L.i=i;
  const my=L.seq=(L.seq||0)+1;
  L.loading=true;
  try{
    if(fresh||A.dataset.src!==c.src){
      const url=await _rsSign(_rsPath(_rsCur.P.pack.key,c.src),fresh);
      if(_rsL!==L||L.seq!==my)return;
      A.dataset.src=c.src;A.src=url;A.playbackRate=1;
      await new Promise((res,rej)=>{const ok=()=>{off();res();},no=()=>{off();rej(new Error('load'));};
        const off=()=>{A.removeEventListener('loadedmetadata',ok);A.removeEventListener('error',no);};
        A.addEventListener('loadedmetadata',ok);A.addEventListener('error',no);A.load();});
    }
    if(_rsL!==L||L.seq!==my)return;
    A.currentTime=Math.max(+c.a||0,t);
    L.lastT=A.currentTime;
    await A.play();
    L.loading=false;
    L.playing=true;L.started=true;L.err='';
    _rsPaintListen();
  }catch(e){
    if(_rsL!==L||L.seq!==my)return;
    L.loading=false;
    // 서명 주소가 끝났거나(400 · 403) 받지 못했다 — 한 번 더 새로 받아 같은 자리에서
    if(!fresh&&L.retry<1){L.retry++;delete _rsSigned[_rsPath(_rsCur.P.pack.key,c.src)];return _rsPlayAt(i,t,true);}
    L.playing=false;L.err='음원을 불러오지 못했어요. 선생님께 알려 주세요.';_rsPaintListen();
  }
}
function _rsOnErr(){
  const L=_rsL;if(!L||!L.playing||L.loading)return;     // 거는 중의 오류는 _rsPlayAt 이 받는다
  const A=document.getElementById('rs-audio');
  const t=L.lastT||(A&&A.currentTime)||0;
  if(L.retry<2){L.retry++;delete _rsSigned[_rsPath(_rsCur.P.pack.key,L.chs[L.i].src)];_rsPlayAt(L.i,t,true);}
  else{L.playing=false;L.err='음원을 불러오지 못했어요. 선생님께 알려 주세요.';_rsPaintListen();}
}
let _rsPosAt=0;
function _rsOnTime(){
  const L=_rsL;if(!L||!L.playing||L.loading)return;
  const A=document.getElementById('rs-audio');const c=L.chs[L.i];
  if(A.dataset.src!==c.src)return;
  L.lastT=A.currentTime;
  if(A.currentTime>=(+c.b||Infinity)-0.03){_rsChapterEnd(false);return;}
  _rsTick();
  if(Date.now()-_rsPosAt>3000){_rsPosAt=Date.now();_rsSavePos();}
}
// 챕터 끝 — 다음 챕터가 같은 파일에서 바로 이어지면 끊지 않고 계속, 아니면 다음 파일
function _rsChapterEnd(fileEnded){
  const L=_rsL;if(!L||!L.playing||L.loading)return;     // 다음 파일을 거는 중에 앞 파일의 끝 알림이 오면 무시
  const c=L.chs[L.i],n=L.chs[L.i+1];
  if(!n){_rsFinishListen();return;}
  if(!fileEnded&&n.src===c.src&&Math.abs((+n.a||0)-(+c.b||0))<0.5){L.i++;_rsTick();return;}
  _rsPlayAt(L.i+1,+n.a||0);
}
async function rsPlay(){
  const L=_rsL;if(!L)return;
  const t=(L.t!=null&&!L.started)?L.t:(L.started?(L.lastT||+L.chs[L.i].a||0):+L.chs[L.i].a||0);
  L.t=null;
  await _rsPlayAt(L.i,t);
}
function rsPause(){const L=_rsL;if(!L)return;const A=document.getElementById('rs-audio');try{A.pause();}catch(e){}L.lastT=A.currentTime||L.lastT;L.playing=false;_rsSavePos();_rsPaintListen();}
function rsBack10(){
  const L=_rsL;if(!L)return;const A=document.getElementById('rs-audio');const c=L.chs[L.i];
  const t=Math.max(+c.a||0,((A&&A.dataset.src===c.src?A.currentTime:L.lastT)||0)-10);
  if(A&&A.dataset.src===c.src)A.currentTime=t;
  L.lastT=t;_rsTick();
}
function rsRestart(){
  const L=_rsL;if(!L)return;
  if(L.playing)_rsPlayAt(0,+L.chs[0].a||0);
  else{L.i=0;L.lastT=+L.chs[0].a||0;L.started=false;L.t=null;try{localStorage.removeItem(RS_POS_KEY);}catch(e){}_rsPaintListen();}
}
function rsListenDone(){_rsFinishListen();}
async function _rsFinishListen(){
  const L=_rsL;if(!L||L.done)return;
  const A=document.getElementById('rs-audio');try{A.pause();}catch(e){}
  L.playing=false;L.done=true;
  try{localStorage.removeItem(RS_POS_KEY);}catch(e){}
  _rsPaintListen();
  await _rsSave({listen:true});
}
function rsBackHome(){if(_rsCur){_rsCur.P=rsPlan(_rsCur.st);}_rsHome();}

// ── 기록 — read_progress 에 학생마다 하루 한 줄 (logs 에는 쓰지 않는다) ──
async function _rsSave(patch){
  const C=_rsCur;if(!C||C.P.wait)return;
  const today=ppToday(),P=C.P;
  const id=C.sid+'|'+today+'|'+P.pack.key;
  const old=C.st.prog.find(r=>r.id===id)||{};
  const row=Object.assign({date:today,pack:P.pack.key,no:P.pack.no!=null?P.pack.no:'',from:P.chs[0].n,to:P.chs[P.chs.length-1].n,listen:false,shadow:false,shadowN:0},old,patch);
  delete row.id;
  try{
    const ok=await supaUpsert('read_progress',id,row,C.sid);
    if(ok===false)throw new Error('blocked');
    C.st.prog=C.st.prog.filter(r=>r.id!==id).concat([Object.assign({id},row)]);
    C.P=rsPlan(C.st);
  }catch(e){if(typeof toast==='function')toast('기록을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.');}
}

// ── 섀도잉 ──
// 그날 챕터에서 6개 — 챕터마다 첫 문장부터 돌아가며 하나씩, 6개가 되면 멈추고 챕터 순서로
function rsPickSents(pack,chs){
  const ns=chs.map(c=>+c.n);
  const all=(pack.sents||[]).filter(s=>s&&s.clip&&ns.indexOf(+s.c)>=0);
  const by=ns.map(n=>all.filter(s=>+s.c===n));
  const out=[];
  for(let r=0;out.length<6;r++){let any=false;by.forEach(arr=>{if(out.length<6&&arr[r]){out.push(arr[r]);any=true;}});if(!any)break;}
  return out.sort((x,y)=>ns.indexOf(+x.c)-ns.indexOf(+y.c)||all.indexOf(x)-all.indexOf(y));
}
const RS_STEPS=['see','see','see','hide','hide','hide','rec'];
function rsShadow(){
  if(!_rsCur||_rsCur.P.wait)return;
  rsStopAll();
  const P=_rsCur.P;
  const list=rsPickSents(P.pack,P.chs);
  _rsS={list,i:0,step:0,phase:'ready',speed:1,paused:false,peek:false,mine:null,stream:null,rec:null,mic:'',doneN:0,log:[]};
  if(!list.length){document.getElementById('rs-body').innerHTML='<div class="rs-sub">오늘 따라 말할 문장이 없어요.</div><div class="rs-go"><button type="button" class="btn bo" onclick="rsBackHome()">처음으로</button></div>';return;}
  _rsPaintShadow();
  _rsRun();
}
function _rsSentHtml(s,hide){
  const seg=Array.isArray(s.seg)&&s.seg.length?s.seg:[[s.t||'',0]];
  const txt=seg.map(([t,v])=>v?'<span class="rs-voc">'+_rsE(t)+'</span>':_rsE(t)).join('');
  return '<div class="rs-sent'+(hide?' hid':'')+'">'+(hide?'<span class="rs-mask">문장을 가렸어요</span>':txt)+'</div>';
}
function _rsPaintShadow(){
  const b=document.getElementById('rs-body');const S=_rsS;if(!b||!S)return;
  if(S.finished){
    b.innerHTML='<div class="rs-done">오늘 섀도잉 끝</div><div class="rs-sub">문장 '+S.list.length+'개를 따라 말했어요.</div>'
      +(_rsCur&&!_rsCur.P.listen?'<div class="rs-sub">청독도 해야 오늘 동그라미가 채워져요.</div>':'')
      +'<div class="rs-go"><button type="button" class="btn bo" onclick="rsBackHome()">처음으로</button></div>';
    return;
  }
  const s=S.list[S.i],st=RS_STEPS[S.step];
  const hide=st==='hide'&&!S.peek;
  const rep=st==='see'?S.step+1:st==='hide'?S.step-2:0;
  const head='<div class="rs-sh-h">문장 '+(S.i+1)+' / '+S.list.length+' · '+(st==='see'?'보고 따라 하기 '+rep+' / 3':st==='hide'?'가리고 따라 하기 '+rep+' / 3':'녹음해서 들어 보기')+'</div>';
  const phase=st==='rec'?'':'<div class="rs-phase '+(S.phase==='speak'?'speak':'listen')+'" id="rs-phase">'+(S.phase==='speak'?'따라 말하기':'듣기')+'</div>';
  const voc=(s.voc||[]).length?'<div class="rs-vocl">'+s.voc.map(v=>'<span><b>'+_rsE(v.w)+'</b>'+(v.pos?' '+_rsE(v.pos):'')+' '+_rsE(v.ko||'')+'</span>').join('')+'</div>':'';
  let ctl='';
  if(st==='rec'){
    if(S.mic){ctl='<div class="rs-err">'+_rsE(S.mic)+'</div><div class="rs-ctl"><button type="button" class="btn bt" onclick="rsNextSent()">녹음 없이 다음 문장</button></div>';}
    else ctl='<div class="rs-ctl">'
      +(S.phase==='rec'?'<button type="button" class="btn bt" disabled>녹음하는 중…</button>'
        :'<button type="button" class="btn bt" onclick="rsRecord()">'+(S.mine?'다시 녹음':'내 목소리 녹음')+'</button>')
      +(S.mine?'<button type="button" class="btn bo" onclick="rsCompare()">번갈아 듣기 (원래 소리, 내 목소리)</button>':'')
      +'<button type="button" class="btn bo" onclick="rsNextSent()">다음 문장</button></div>';
  }else ctl='<div class="rs-ctl">'+(st==='hide'?'<button type="button" class="btn bo" onclick="rsPeek()">문장 보기</button>':'')
    +'<button type="button" class="btn bo" onclick="rsShPause()">'+(S.paused?'이어서':'잠깐 멈춤')+'</button></div>';
  b.innerHTML=head+_rsSentHtml(s,hide)+(s.ko?'<div class="rs-ko">'+_rsE(s.ko)+'</div>':'')+voc+phase+ctl
    +'<div class="rs-ctl rs-ctl2"><span class="rs-spd">'+[0.8,1].map(v=>'<button type="button" class="btn bsm '+(S.speed===v?'bt':'bo')+'" onclick="rsSpeed('+v+')">'+(v===1?'1':'0.8')+'배</button>').join('')+'</span>'
    +'<button type="button" class="btn bo bsm" onclick="rsShStop()">그만하기</button></div>'
    +(st!=='rec'?'<div class="rs-note">듣기일 때 듣고, 따라 말하기일 때 따라 말해요. 한 문장을 보고 세 번, 가리고 세 번 해요.</div>':'');
}
// 기다리기 — 멈춤이면 멈춘 동안은 세지 않는다. 흐름이 끊기면(run id) false
async function _rsWait(ms,run){
  let left=ms;
  while(left>0){
    if(run!==_rsRunId)return false;
    await new Promise(r=>setTimeout(r,Math.min(100,left)));
    if(!(_rsS&&_rsS.paused))left-=100;
  }
  return run===_rsRunId;
}
async function _rsWaitResume(run){while(_rsS&&_rsS.paused){if(run!==_rsRunId)return false;await new Promise(r=>setTimeout(r,100));}return run===_rsRunId;}
// 조각 음원 하나 재생 (그날 쓸 것만 서명 주소를 받는다)
async function _rsClip(s,run){
  const A=document.getElementById('rs-clip');if(!A||!_rsCur)return false;
  try{
    let url;try{url=await _rsSign(_rsPath(_rsCur.P.pack.key,s.clip));}catch(e){url=await _rsSign(_rsPath(_rsCur.P.pack.key,s.clip),true);}
    if(run!==_rsRunId)return false;
    if(A.dataset.src!==s.clip){A.dataset.src=s.clip;A.src=url;}
    A.playbackRate=_rsS.speed;A.currentTime=0;
    await new Promise(res=>{
      let done=false;const fin=()=>{if(done)return;done=true;A.removeEventListener('ended',fin);A.removeEventListener('error',fin);clearTimeout(tm);res();};
      A.addEventListener('ended',fin);A.addEventListener('error',fin);
      const tm=setTimeout(fin,((+s.dur||2)/_rsS.speed+3)*1000);
      A.play().catch(fin);
    });
    return run===_rsRunId;
  }catch(e){return run===_rsRunId;}
}
async function _rsRun(){
  const run=++_rsRunId;const S=_rsS;
  while(_rsS===S&&!S.finished){
    const s=S.list[S.i],st=RS_STEPS[S.step];
    if(st==='rec'){S.phase='ready';_rsPaintShadow();return;}       // 녹음은 아이가 단추로
    if(!await _rsWaitResume(run))return;
    S.phase='listen';S.peek=false;_rsPaintShadow();
    S.log.push(S.i+':'+st);
    if(!await _rsClip(s,run))return;
    S.phase='speak';_rsPaintShadow();
    const ms=((+s.dur||2)/S.speed*1.15+0.7)*1000*_rsScale();
    if(!await _rsWait(ms,run))return;
    S.step++;
  }
}
function rsShPause(){const S=_rsS;if(!S)return;S.paused=!S.paused;const A=document.getElementById('rs-clip');if(S.paused){try{A.pause();}catch(e){}}_rsPaintShadow();}
function rsPeek(){const S=_rsS;if(!S)return;S.peek=true;_rsPaintShadow();setTimeout(()=>{if(_rsS===S&&S.peek){S.peek=false;_rsPaintShadow();}},2000*_rsScale());}
function rsSpeed(v){const S=_rsS;if(!S)return;S.speed=v===1?1:0.8;const A=document.getElementById('rs-clip');if(A)A.playbackRate=S.speed;_rsPaintShadow();}
async function rsRecord(){
  const S=_rsS;if(!S)return;const s=S.list[S.i];
  try{
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||typeof MediaRecorder==='undefined')throw new Error('no');
    if(!S.stream)S.stream=await navigator.mediaDevices.getUserMedia({audio:true});
    const chunks=[];const rec=new MediaRecorder(S.stream);S.rec=rec;
    rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
    const stopped=new Promise(r=>{rec.onstop=r;});
    rec.start();S.phase='rec';_rsPaintShadow();
    const run=_rsRunId;
    await _rsWait(((+s.dur||2)/S.speed*1.15+0.7)*1000*_rsScale(),run);
    try{if(rec.state==='recording')rec.stop();}catch(e){}
    await stopped;
    if(_rsS!==S)return;
    if(S.mine){try{URL.revokeObjectURL(S.mine);}catch(e){}}
    S.mine=URL.createObjectURL(new Blob(chunks,{type:rec.mimeType||'audio/webm'}));   // 기기 안에서만 — 서버로 보내지 않는다
    S.rec=null;S.phase='ready';_rsPaintShadow();
  }catch(e){
    S.mic='마이크를 쓸 수 없어요. 녹음 없이 다음 문장으로 가도 돼요.';S.phase='ready';_rsPaintShadow();
  }
}
async function rsCompare(){
  const S=_rsS;if(!S||!S.mine)return;const s=S.list[S.i];const run=++_rsRunId;
  if(!await _rsClip(s,run))return;
  const A=document.getElementById('rs-clip');
  A.dataset.src='';A.src=S.mine;A.playbackRate=1;
  try{await A.play();}catch(e){}
}
function rsNextSent(){
  const S=_rsS;if(!S)return;
  _rsRunId++;
  const A=document.getElementById('rs-clip');try{A.pause();}catch(e){}
  if(S.mine){try{URL.revokeObjectURL(S.mine);}catch(e){}S.mine=null;}
  S.doneN=Math.max(S.doneN,S.i+1);
  if(S.i+1>=S.list.length){
    S.finished=true;
    try{(S.stream&&S.stream.getTracks()||[]).forEach(t=>t.stop());}catch(e){}S.stream=null;
    _rsPaintShadow();
    _rsSave({shadow:true,shadowN:S.list.length});
    return;
  }
  S.i++;S.step=0;S.mic='';S.phase='ready';S.peek=false;
  _rsPaintShadow();_rsRun();
}
function rsShStop(){
  const S=_rsS;if(!S)return;
  const n=S.doneN;
  rsStopAll();
  if(n>0&&!(_rsCur&&_rsCur.P.shadow))_rsSave({shadowN:Math.max(n,(_rsCur&&_rsCur.P.shadowN)||0)});
  _rsS=null;rsBackHome();
}

// ── 선생님 화면 — 학생 상세의 리딩로그 아래, 읽기만 되는 목록 (기록이 없거나 표가 없으면 없다) ──
let _rsTMemo={};
async function rsTeacherLog(sid){
  try{
    if(!sid)return;
    if(!_rsTMemo[sid])_rsTMemo[sid]=_rsGet('read_progress?select=id,data&sid=eq.'+_rsQ(sid)+'&order=id.desc&limit=14');
    const rows=await _rsTMemo[sid];
    if(rows&&typeof PP_WHATSNEW!=='undefined'&&Array.isArray(PP_WHATSNEW)&&!PP_WHATSNEW.some(x=>x&&x.title===RS_WHATSNEW.title))PP_WHATSNEW.unshift(RS_WHATSNEW);   // 표가 생긴 서버에서만
    if(!rows||!rows.length)return;
    const el=document.getElementById('sp-rdlog');if(!el||typeof _spLogSid!=='undefined'&&_spLogSid!==sid)return;
    el.querySelector('.rs-tlog')?.remove();
    const D=rows.map(r=>r.data||{}).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).slice(0,14);
    const box=document.createElement('div');box.className='rs-tlog pl-sec';
    box.innerHTML='<div class="pl-head"><span>청독과 섀도잉</span><span class="rs-tn">최근 '+D.length+'줄</span></div>'
      +'<table class="pl-table rs-ttable"><thead><tr><th>날짜</th><th>범위</th><th>청독</th><th>섀도잉</th></tr></thead><tbody>'
      +D.map(d=>'<tr><td>'+_rsE(d.date||'')+'</td><td>'+_rsE((d.no!==''&&d.no!=null?d.no+'권 ':'')+'Ch.'+(d.from||'')+(d.to&&d.to!==d.from?'~'+d.to:''))+'</td>'
        +'<td>'+(d.listen?'했어요':'—')+'</td><td>'+(d.shadowN?d.shadowN+'문장':'—')+'</td></tr>').join('')
      +'</tbody></table>';
    el.appendChild(box);
  }catch(e){}
}
