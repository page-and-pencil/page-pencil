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
// 질문 (2026-12-31 feat/read-quiz) — 하루 순서는 청독 → 섀도잉 → 읽은 부분 질문. 80점부터 통과, 통과해야 다음 챕터로.
// 질문은 묶음 자료의 qs 에서만 온다(코드 · 저장소에는 없다). qs 가 없는 범위는 예전과 똑같이 돈다.
const RS_QUIZ_N=10;
const RS_QUIZ_PASS=0.8;
const RS_QZ_WHATSNEW={date:'2026-12-31',title:'청독과 섀도잉에 질문 10개가 생겼어요. 80점부터 통과이고, 통과해야 다음 챕터로 넘어가요.',where:'학생 화면 → 오늘',tab:'t-stu',go:['swTab','t-stu']};
let _rsQz=null;          // 푸는 중인 질문 — 고른 답은 메모리에만(닫으면 버린다)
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
// ── 질문 자료 — 꼴이 맞는 줄만 (q 있음 · 보기 2개 이상 · 정답 자리가 보기 안 · 챕터가 묶음에 있음) ──
const _rsQsMemo=new WeakMap();
function _rsQs(pack){
  if(!pack||!Array.isArray(pack.qs)||!pack.qs.length)return [];
  const c=_rsQsMemo.get(pack);if(c&&c.src===pack.qs)return c.list;
  const ns=new Set((pack.ch||[]).map(x=>+x.n));
  const list=[];
  pack.qs.forEach((x,i)=>{
    if(!x||typeof x.q!=='string'||!x.q.trim()||!Array.isArray(x.opts)||x.opts.length<2)return;
    const a=+x.ans;if(!Number.isInteger(a)||a<0||a>=x.opts.length||!ns.has(+x.c))return;
    list.push({id:String(x.id!=null&&x.id!==''?x.id:('c'+x.c+'#'+i)),c:+x.c,q:x.q,ko:typeof x.ko==='string'?x.ko:'',opts:x.opts.map(o=>String(o==null?'':o)),ans:a});
  });
  _rsQsMemo.set(pack,{src:pack.qs,list});
  return list;
}
// 범위(from~to 챕터 번호)에 질문이 하나라도 있는가 — 넘어가기 · 동그라미 · 카드가 모두 이것 하나로 가른다
function rsHasQs(pack,fromN,toN){
  const qs=_rsQs(pack);if(!qs.length)return false;
  const i0=pack.ch.findIndex(c=>+c.n===+fromN),i1=pack.ch.findIndex(c=>+c.n===+toN);
  if(i0<0||i1<0)return false;
  const ns=new Set(pack.ch.slice(Math.min(i0,i1),Math.max(i0,i1)+1).map(c=>+c.n));
  return qs.some(q=>ns.has(q.c));
}
// 고정 난수 — 같은 씨앗이면 같은 차례
function _rsRng(seed){
  let h=2166136261>>>0;const s=String(seed);
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}
  return ()=>{h=(h+0x6D2B79F5)>>>0;let t=h;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
function _rsShuf(arr,rnd){const a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));const t=a[i];a[i]=a[j];a[j]=t;}return a;}
// 오늘 질문 — 범위 챕터마다 고르게(몫 + 나머지는 앞 챕터부터), 모자란 챕터 몫은 다른 챕터가 채운다.
// 그날 앞 시도에 나온 질문(seen)은 뒤로. 내는 차례는 챕터 차례, 챕터 안과 보기 차례는 씨앗으로 섞는다.
function rsPickQs(pack,chs,seed,seen){
  const ns=(chs||[]).map(c=>+c.n);
  const qs=_rsQs(pack);
  const rnd=_rsRng(seed);
  const old=new Set(seen||[]);
  const by=ns.map(n=>{const s=_rsShuf(qs.filter(q=>q.c===n),rnd);return s.filter(q=>!old.has(q.id)).concat(s.filter(q=>old.has(q.id)));});
  const total=by.reduce((t,a)=>t+a.length,0);
  const N=Math.min(RS_QUIZ_N,total);
  if(!N)return [];
  const k=ns.length,base=Math.floor(RS_QUIZ_N/k),rem=RS_QUIZ_N%k;
  const want=by.map((a,i)=>Math.min(a.length,base+(i<rem?1:0)));
  let left=N-want.reduce((t,x)=>t+x,0);
  while(left>0){let moved=false;for(let i=0;i<k&&left>0;i++)if(want[i]<by[i].length){want[i]++;left--;moved=true;}if(!moved)break;}
  const out=[];
  by.forEach((a,i)=>{
    _rsShuf(a.slice(0,want[i]),rnd).forEach(q=>{
      const ord=_rsShuf(q.opts.map((_,j)=>j),rnd);
      out.push({id:q.id,c:q.c,q:q.q,ko:q.ko,opts:ord.map(j=>q.opts[j]),ans:ord.indexOf(q.ans)});
    });
  });
  return out;
}
// 그 줄을 '끝낸 줄' 로 셀까 — 질문이 있는 범위면 청독과 질문 통과 둘 다, 없으면 청독만 (예전 그대로)
function _rsRowDone(pack,r){return !!(r&&r.listen&&(!rsHasQs(pack,r.from,r.to)||(r.quiz&&r.quiz.pass)));}

// 오늘의 묶음과 범위 — 오늘 기록이 있으면 그 범위, 없으면 청독을 끝낸 마지막 챕터의 다음부터
// 책이 둘 이상 열린 학생 (2026-12-31 feat/read-pick) — 오늘 책은 ① 고른 책 ② 가장 최근에 읽던 책 ③ 끝나지 않은 맨 앞 책.
// 책이 하나뿐인 학생은 예전 길 그대로(결과가 한 글자도 다르지 않다).
function rsPlan(st,today,pick){
  today=today||ppToday();
  const nIdx=(p,n)=>p.ch.findIndex(c=>+c.n===+n);
  const rowsOf=p=>st.prog.filter(r=>r.pack===p.key);
  const doneTo=p=>{let t=-1;rowsOf(p).filter(r=>r.date<today&&_rsRowDone(p,r)).forEach(r=>{const i=nIdx(p,r.to);if(i>t)t=i;});return t;};
  const multi=st.packs.length>1;
  let pack;
  if(!multi){
    pack=st.packs.find(p=>rowsOf(p).some(r=>r.date===today));
    if(!pack)pack=st.packs.find(p=>doneTo(p)<p.ch.length-1);
  }else{
    const open=st.packs.filter(p=>doneTo(p)<p.ch.length-1);
    const lastDate=p=>rowsOf(p).reduce((m,r)=>String(r.date||'')>m?String(r.date||''):m,'');
    if(pick===undefined)pick=rsPickGet(st.sid);
    const pp=pick&&open.find(p=>p.key===pick.key);
    if(pp){const other=st.packs.filter(p=>p!==pp).reduce((m,p)=>{const d=lastDate(p);return d>m?d:m;},'');if(!(String(pick.at||'')<other))pack=pp;}
    if(!pack){let best='';open.forEach(p=>{const d=lastDate(p);if(d&&d>best){best=d;pack=p;}});}   // 같은 날이면 줄 세운 차례에서 앞선 책
    if(!pack)pack=open[0];
  }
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
  // 질문 — 이 범위에 질문이 있을 때만. 지난 줄이 청독은 했고 질문을 통과하지 못했으면 '같은 곳부터 다시' 한 줄
  const hasQ=rsHasQs(pack,chs[0].n,chs[chs.length-1].n);
  const quiz=(row&&row.quiz)||null;
  const past=rowsOf(pack).filter(r=>r.date<today).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0];
  const again=hasQ&&!(quiz&&quiz.pass)&&!!(past&&past.listen&&rsHasQs(pack,past.from,past.to)&&!(past.quiz&&past.quiz.pass));
  const out={pack,row,from,to,chs,sec:chs.reduce((s,c)=>s+_rsSec(c),0),listen:!!(row&&row.listen),shadow:!!(row&&row.shadow),
    shadowN:(row&&row.shadowN)||0,last,waitAfter:last&&!nextPack,locked:!!row,
    hasQ,quiz,quizPass:!!(quiz&&quiz.pass),again};
  if(multi)out.multi=true;
  return out;
}
// 책 이름 — 묶음 자료에서만: 시리즈 + 권, 시리즈가 없으면 예전 머리(권 또는 제목)
function rsBookName(pack){
  if(!pack)return '';
  const no=(pack.no!=null&&pack.no!=='')?pack.no+'권':'';
  if(pack.series)return String(pack.series)+(no?' '+no:'');
  return no||(pack.title?String(pack.title):'');
}
function rsLabel(P){
  if(!P||P.wait)return '';
  const a=P.chs[0],b=P.chs[P.chs.length-1];
  let head=(P.pack.no!=null&&P.pack.no!=='')?P.pack.no+'권 ':(P.pack.title?P.pack.title+' ':'');
  if(P.multi){const nm=rsBookName(P.pack);head=nm?nm+' ':'';}
  return head+'Ch.'+a.n+(b.n!==a.n?'~'+b.n:'')+', 음원 '+rsDur(P.sec);
}
// ── 책 고르기 — 기기에만 {sid:{key, at}} (서버에 쓰지 않는다) ──
const RS_PICK_KEY='pp_rs_pick';
const RS_PK_WHATSNEW={date:'2026-12-31',title:'청독과 섀도잉에 책이 두 권 이상 열려 있으면 학생이 읽을 책을 골라요.',where:'학생 화면 → 오늘',tab:'t-stu',go:['swTab','t-stu']};
function _rsPickAll(){try{const o=JSON.parse(localStorage.getItem(RS_PICK_KEY)||'null');return o&&typeof o==='object'?o:{};}catch(e){return {};}}
function rsPickGet(sid){const x=_rsPickAll()[sid];return x&&x.key?x:null;}
// 책마다 — 끝났는지(오늘 전 기록으로, rsPlan 과 같은 셈) · 어디까지 읽었는지(오늘 끝낸 줄까지)
function rsBookStates(st,today){
  today=today||ppToday();
  return st.packs.map(p=>{
    const nIdx=n=>p.ch.findIndex(c=>+c.n===+n);
    let before=-1,upto=-1;
    st.prog.filter(r=>r.pack===p.key&&r.date<=today&&_rsRowDone(p,r)).forEach(r=>{const i=nIdx(r.to);if(i>upto)upto=i;if(r.date<today&&i>before)before=i;});
    const done=before>=p.ch.length-1;
    return {pack:p,done,sub:done?'다 읽었어요':(upto>=0?'Ch.'+p.ch[upto].n+'까지 읽음':'아직 안 읽음')};
  });
}
function _rsBooksHtml(st,P){
  if(!st||st.packs.length<2)return '';
  const cur=P&&!P.wait?P.pack.key:null;
  return '<div class="rs-books" role="group" aria-label="읽을 책">'+rsBookStates(st).map(b=>{
    const on=b.pack.key===cur;
    return '<button type="button" class="rs-bk'+(on?' on':'')+(b.done?' rs-dim':'')+'" aria-pressed="'+(on?'true':'false')+'"'+(b.done?' aria-disabled="true"':'')
      +' data-key="'+_rsE(b.pack.key)+'" onclick="rsPickBook(this.dataset.key)"><span class="rs-bkn">'+_rsE(rsBookName(b.pack))+'</span><span class="rs-bks">'+_rsE(b.sub)+'</span></button>';
  }).join('')+'</div>';
}
function rsPickBook(key){
  const sid=typeof currentStudentSid!=='undefined'?currentStudentSid:'';
  if(!sid||(typeof ppSandbox==='function'&&ppSandbox()))return;
  return _rsLoad(sid).then(st=>{
    if(!st||st.packs.length<2)return;
    const b=rsBookStates(st).find(x=>x.pack.key===key);
    if(!b||b.done)return;                                   // 다 읽은 책은 눌리지 않는다
    const all=_rsPickAll();all[sid]={key,at:ppToday()};
    try{localStorage.setItem(RS_PICK_KEY,JSON.stringify(all));}catch(e){}
    const m=document.getElementById('m-rs');
    if(_rsCur&&_rsCur.sid===sid&&m&&m.style.display!=='none'&&getComputedStyle(m).display!=='none'){
      _rsCur.st=st;_rsCur.P=rsPlan(st);
      document.getElementById('rs-msub').textContent=_rsCur.P.wait?'':rsLabel(_rsCur.P);
      _rsHome();
    }
    _rsRefresh();
  });
}
// 이번 주 — 월요일부터 일요일까지, 청독과 섀도잉을 둘 다 한 날
function rsWeek(st,today){
  today=today||ppToday();
  const d=new Date(today+'T12:00:00');const mon=ppShiftDate(today,-((d.getDay()+6)%7));
  const days=Array.from({length:7},(_,i)=>ppShiftDate(mon,i));
  // 질문이 있는 범위의 줄은 질문 통과까지 셋이 다 되어야 (없는 범위는 예전처럼 둘)
  const full=new Set(st.prog.filter(r=>r.listen&&r.shadow&&(()=>{const p=st.packs.find(x=>x.key===r.pack);return !p||!rsHasQs(p,r.from,r.to)||!!(r.quiz&&r.quiz.pass);})()).map(r=>r.date));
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
    div.addEventListener('click',e=>{if(e.target.closest('button,select,.rs-books'))return;rsOpen(sid);});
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
  const books=_rsBooksHtml(st,P);   // 책이 둘 이상일 때만 (하나면 빈 글)
  if(P.wait)return '<div class="rs-h">청독과 섀도잉</div>'+books+'<div class="rs-sub">다음 책을 기다리는 중이에요.</div>'+dots;
  const m=rsMinutes();
  const mins=[10,15,20,25,30,35,40,45].map(x=>'<option value="'+x+'"'+(x===m?' selected':'')+'>'+x+'분</option>').join('');
  const stLine='<div class="rs-st"><span class="rs-pill'+(P.listen?' on':'')+'">청독 '+(P.listen?'했어요':'아직')+'</span>'
    +'<span class="rs-pill'+(P.shadow?' on':'')+'">섀도잉 '+(P.shadow?'했어요':(P.shadowN?P.shadowN+'문장':'아직'))+'</span>'
    +(P.hasQ?'<span class="rs-pill'+(P.quizPass?' on':'')+'">'+_rsE(_rsQzPill(P))+'</span>':'')+'</div>';
  const adj=P.locked?'':'<div class="rs-adj"><button type="button" class="btn bo bsm" onclick="rsAdjust(-1)">한 챕터 덜</button>'
    +'<button type="button" class="btn bo bsm" onclick="rsAdjust(1)">한 챕터 더</button>'
    +'<label class="rs-min">하루 청독 시간 <select class="filter-sel" aria-label="하루 청독 시간" onchange="rsSetMinutes(this.value)">'+mins+'</select></label></div>';
  return '<div class="rs-h">청독과 섀도잉</div>'+books
    +'<div class="rs-range">'+_rsE(rsLabel(P))+'</div>'
    +(P.again?'<div class="rs-sub">'+RS_AGAIN+'</div>':'')
    +stLine
    +(P.last?'<div class="rs-sub">오늘 분량이 이 책의 마지막이에요.</div>':'')
    +(P.last&&P.listen&&P.shadow&&(!P.hasQ||P.quizPass)&&P.waitAfter?'<div class="rs-sub">다음 책을 기다리는 중이에요.</div>':'')
    +adj
    +'<div class="rs-go"><button type="button" class="btn bt" onclick="rsOpen(currentStudentSid,\'listen\')">청독</button>'
    +'<button type="button" class="btn bt" onclick="rsOpen(currentStudentSid,\'shadow\')">섀도잉</button>'
    +(P.hasQ?_rsQzBtn(P,'rsOpen(currentStudentSid,\'quiz\')'):'')+'</div>'
    +dots;
}
const RS_AGAIN='지난번 질문을 통과하지 못해서 같은 곳부터 다시 해요.';
function _rsQzPill(P){const q=P.quiz;if(P.quizPass)return '질문 '+q.pct+'점 통과';if(q&&q.tries)return '질문 '+q.pct+'점, 다시';return '질문 아직';}
// [질문] 단추 — 청독 전에는 흐리게(눌리기는 하고 '청독을 먼저 해요' 알림만)
function _rsQzBtn(P,on){return '<button type="button" class="btn bt'+(P.listen?'':' rs-dim')+'"'+(P.listen?'':' aria-disabled="true"')+' onclick="'+on+'">질문</button>';}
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
  // 청독 전의 [질문] — 화면은 그대로, 알림 한 줄만
  if(view==='quiz'&&!P.wait&&P.hasQ&&!P.listen){if(typeof toast==='function')toast('청독을 먼저 해요');return;}
  _rsCur={sid,st,P};
  _rsModal();
  document.getElementById('rs-msub').textContent=P.wait?'':rsLabel(P);
  if(view==='listen'&&!P.wait)rsListen();
  else if(view==='shadow'&&!P.wait)rsShadow();
  else if(view==='quiz'&&!P.wait&&P.hasQ)rsQuiz();
  else _rsHome();
  openM('m-rs');
}
function _rsHome(){
  const b=document.getElementById('rs-body');if(!b||!_rsCur)return;
  rsStopAll();
  const P=_rsCur.P;
  const books=_rsBooksHtml(_rsCur.st,P);
  if(P.wait){b.innerHTML=books+'<div class="rs-sub">다음 책을 기다리는 중이에요.</div>';return;}
  b.innerHTML=books+'<div class="rs-range">'+_rsE(rsLabel(P))+'</div>'
    +(P.again?'<div class="rs-sub">'+RS_AGAIN+'</div>':'')
    +(P.hasQ?'<div class="rs-st"><span class="rs-pill'+(P.quizPass?' on':'')+'">'+_rsE(_rsQzPill(P))+'</span></div>':'')
    +'<div class="rs-go"><button type="button" class="btn bt" onclick="rsListen()">청독'+(P.listen?' (했어요)':'')+'</button>'
    +'<button type="button" class="btn bt" onclick="rsShadow()">섀도잉'+(P.shadow?' (했어요)':'')+'</button>'
    +(P.hasQ?_rsQzBtn(P,'rsQuiz()'):'')+'</div>';
}
function rsClose(){rsStopAll();if(typeof closeM==='function')closeM('m-rs');_rsRefresh();}
// 탭을 옮기거나 나가면 — 소리 · 녹음 · 마이크를 모두 놓는다 (stopAllStudentMedia · closeM 이 부른다)
function rsStopAll(){
  _rsRunId++;
  if(_rsQz&&!_rsQz.res)_rsQz=null;          // 풀다가 나가면 고른 답은 버린다 (시도 횟수에 세지 않는다)
  if(_rsL)_rsSavePos();
  ['rs-audio','rs-clip'].forEach(id=>{const a=document.getElementById(id);if(a){try{a.pause();}catch(e){}}});
  if(_rsL)_rsL.playing=false;
  if(_rsS){
    _rsS.live=false;
    _rsMicOff(_rsS);                          // track stop · AudioContext close · 녹음 주소 revoke · 화면 잠금 놓기
    _rsS.paused=false;
  }
}

// ── 청독 ──
function _rsPos(){try{return JSON.parse(localStorage.getItem(RS_POS_KEY)||'null');}catch(e){return null;}}
function _rsSavePos(){
  const L=_rsL;if(!L||L.done||!_rsCur)return;
  const A=document.getElementById('rs-audio');
  const t=(A&&A.currentTime)||L.lastT||0;
  try{localStorage.setItem(RS_POS_KEY,JSON.stringify({sid:L.sid||_rsCur.sid,key:L.key||_rsCur.P.pack.key,date:ppToday(),i:L.i,t:Math.round(t*10)/10}));}catch(e){}
}
// 자리 지우기 — 그 책의 자리일 때만 (다른 책의 자리는 그대로)
function _rsDropPos(L){const pos=_rsPos();if(pos&&L&&L.key&&(pos.key!==L.key||pos.sid!==L.sid))return;try{localStorage.removeItem(RS_POS_KEY);}catch(e){}}
function rsListen(re){
  if(!_rsCur||_rsCur.P.wait)return;
  rsStopAll();
  const P=_rsCur.P;
  const pos=_rsPos();
  const resume=pos&&pos.sid===_rsCur.sid&&pos.key===P.pack.key&&pos.date===ppToday()&&pos.i>=0&&pos.i<P.chs.length?pos:null;
  const A0=document.getElementById('rs-audio');if(A0)A0.dataset.src='';   // 다시 열면 주소를 다시 확인한다(메모리의 서명 주소가 살아 있으면 그대로)
  // re: 질문을 통과하지 못해 [청독 다시 듣기] — 이미 들은 날이라 다시 들을 수 있게 열고, 끝나도 기록은 다시 쓰지 않는다
  _rsL={chs:P.chs,i:resume?resume.i:0,t:resume?resume.t:null,started:!!resume,playing:false,done:re?false:P.listen,retry:0,lastT:resume?resume.t:0,err:'',sid:_rsCur.sid,key:P.pack.key};
  if(re)_rsL.re=true;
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
      +(L.re&&_rsCur&&_rsCur.P.hasQ?'<button type="button" class="btn bt" onclick="rsQuiz()">질문 풀기</button>':'')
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
  else{L.i=0;L.lastT=+L.chs[0].a||0;L.started=false;L.t=null;_rsDropPos(L);_rsPaintListen();}
}
function rsListenDone(){_rsFinishListen();}
async function _rsFinishListen(){
  const L=_rsL;if(!L||L.done)return;
  const A=document.getElementById('rs-audio');try{A.pause();}catch(e){}
  L.playing=false;L.done=true;
  _rsDropPos(L);
  _rsPaintListen();
  if(L.re)return;
  await _rsSave({listen:true});
}
function rsBackHome(){if(_rsCur){_rsCur.P=rsPlan(_rsCur.st);}_rsHome();}

// ── 기록 — read_progress 에 학생마다 하루 한 줄 (logs 에는 쓰지 않는다) ──
async function _rsSave(patch){
  const C=_rsCur;if(!C||C.P.wait)return false;
  const today=ppToday(),P=C.P;
  const id=C.sid+'|'+today+'|'+P.pack.key;
  const old=C.st.prog.find(r=>r.id===id)||{};
  const row=Object.assign({date:today,pack:P.pack.key,no:P.pack.no!=null?P.pack.no:'',from:P.chs[0].n,to:P.chs[P.chs.length-1].n,listen:false,shadow:false,shadowN:0},old,patch);
  delete row.id;
  if(C.st.packs.length>1)row.bk=rsBookName(P.pack);   // 책이 둘 이상 열린 학생만 — 하나면 줄이 예전과 같다
  try{
    const ok=await supaUpsert('read_progress',id,row,C.sid);
    if(ok===false)throw new Error('blocked');
    C.st.prog=C.st.prog.filter(r=>r.id!==id).concat([Object.assign({id},row)]);
    C.P=rsPlan(C.st);
    return true;
  }catch(e){if(typeof toast==='function')toast('기록을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.');return false;}
}

// ── 질문 — 한 화면에 하나, 소리 없음. 정답 자리는 메모리에만 두고 채점 전에는 화면 · 속성에 적지 않는다 ──
function rsQuiz(){
  const C=_rsCur;if(!C||C.P.wait||!C.P.hasQ)return;
  const P=C.P;
  if(!P.listen){if(typeof toast==='function')toast('청독을 먼저 해요');return;}
  rsStopAll();
  const q=P.quiz||{};
  if(q.pass){_rsQz={res:{n:q.n,ok:q.ok,pct:q.pct,pass:true,wrong:null},saved:true};_rsPaintQuiz();return;}   // 통과한 뒤에는 결과만
  const tryN=(+q.tries||0)+1;
  const list=rsPickQs(P.pack,P.chs,[C.sid,ppToday(),P.pack.key,tryN].join('|'),q.seen||[]);
  if(!list.length)return;
  _rsQz={list,i:0,pick:list.map(()=>-1),ko:false,tryN,res:null};
  _rsPaintQuiz();
}
function _rsPaintQuiz(){
  const b=document.getElementById('rs-body');const Z=_rsQz;if(!b||!Z)return;
  if(Z.res){b.innerHTML=_rsQuizResHtml(Z);return;}
  const x=Z.list[Z.i],n=Z.list.length,last=Z.i===n-1,picked=Z.pick[Z.i]>=0;
  b.innerHTML='<div class="rs-sh-h">'+(Z.i+1)+' / '+n+'</div>'
    +'<div class="rs-qq">'+_rsE(x.q)+'</div>'
    +(x.ko?(Z.ko?'<div class="rs-ko rs-qko">'+_rsE(x.ko)+'</div>':'<div class="rs-ctl"><button type="button" class="btn bo bsm" onclick="rsQuizKo()">우리말로 보기</button></div>'):'')
    +'<div class="rs-qopts">'+x.opts.map((o,k)=>'<button type="button" class="rs-qo'+(Z.pick[Z.i]===k?' on':'')+'" aria-pressed="'+(Z.pick[Z.i]===k?'true':'false')+'" onclick="rsQuizPick('+k+')">'+_rsE(o)+'</button>').join('')+'</div>'
    +'<div class="rs-ctl"><button type="button" class="btn bo" onclick="rsQuizMove(-1)"'+(Z.i?'':' disabled')+'>이전</button>'
    +(last?'<button type="button" class="btn bt" onclick="rsQuizGrade()"'+(picked?'':' disabled')+'>채점하기</button>'
      :'<button type="button" class="btn bt" onclick="rsQuizMove(1)"'+(picked?'':' disabled')+'>다음</button>')+'</div>';
}
function rsQuizKo(){if(_rsQz&&!_rsQz.res){_rsQz.ko=true;_rsPaintQuiz();}}
function rsQuizPick(k){const Z=_rsQz;if(!Z||Z.res)return;const x=Z.list[Z.i];if(!x||k<0||k>=x.opts.length)return;Z.pick[Z.i]=k;_rsPaintQuiz();}
function rsQuizMove(d){
  const Z=_rsQz;if(!Z||Z.res)return;
  if(d>0&&Z.pick[Z.i]<0)return;
  const i=Z.i+d;if(i<0||i>=Z.list.length)return;
  Z.i=i;Z.ko=false;_rsPaintQuiz();
}
async function rsQuizGrade(){
  const Z=_rsQz,C=_rsCur;if(!Z||Z.res||!C)return;
  if(Z.pick.some(p=>p<0))return;
  const n=Z.list.length;
  const wrong=Z.list.map((x,i)=>({x,p:Z.pick[i]})).filter(w=>w.p!==w.x.ans);
  const ok=n-wrong.length;
  const pass=ok>=Math.ceil(n*RS_QUIZ_PASS);
  const pct=Math.round(ok/n*100);
  const old=(C.P.row&&C.P.row.quiz)||{};
  const seen=[...new Set([...(old.seen||[]),...Z.list.map(x=>x.id)])];
  const tries=(+old.tries||0)+1;
  Z.quiz={n,ok,pct,pass,tries,first:old.first!=null?old.first:pct,wrong:wrong.map(w=>w.x.id),seen};
  Z.res={n,ok,pct,pass,wrong};Z.saved=null;   // 저장하는 동안은 null
  _rsPaintQuiz();
  Z.saved=await _rsSave({quiz:Z.quiz});
  if(_rsQz===Z)_rsPaintQuiz();
}
async function rsQuizResave(){const Z=_rsQz;if(!Z||!Z.res||Z.saved||!Z.quiz)return;Z.saved=await _rsSave({quiz:Z.quiz});if(_rsQz===Z)_rsPaintQuiz();}
function _rsQuizResHtml(Z){
  const R=Z.res;
  let h='<div class="rs-done">'+R.ok+' / '+R.n+', '+R.pct+'점. '+(R.pass?'통과했어요.':'80점부터 통과예요.')+'</div>';
  if(R.wrong&&R.wrong.length){
    // 통과했으면 내 답과 정답까지, 통과 못 했으면 질문과 챕터만 (정답 글은 보여 주지 않는다)
    h+='<div class="rs-qwl">'+R.wrong.map(w=>'<div class="rs-qw"><div class="rs-qwq">'+_rsE(w.x.q)+'</div>'
      +(R.pass?'<div class="rs-qwa">내 답: '+_rsE(w.x.opts[w.p])+'</div><div class="rs-qwa">정답: '+_rsE(w.x.opts[w.x.ans])+'</div>'
        :'<div class="rs-qwa">Ch.'+_rsE(w.x.c)+'</div>')+'</div>').join('')+'</div>';
  }
  if(Z.saved===false&&Z.quiz)h+='<div class="rs-err">기록을 저장하지 못했어요.</div><div class="rs-ctl"><button type="button" class="btn bt" onclick="rsQuizResave()">다시 저장</button></div>';
  h+='<div class="rs-go">'
    +(!R.pass&&Z.saved?'<button type="button" class="btn bo" onclick="rsListen(1)">청독 다시 듣기</button><button type="button" class="btn bt" onclick="rsQuiz()">다시 풀기</button>':'')
    +'<button type="button" class="btn bo" onclick="rsBackHome()">처음으로</button></div>';
  return h;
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
const RS_STEPS=['see','see','hide','hide','rec'];
const RS_AUTO_KEY='pp_rs_auto';                  // '말하면 바로 녹음' — 기기에 기억 ('0' 이면 끔, 없으면 켬)
// 말 듣기 · 따라 말하기 시간 — 값은 모두 여기에서 고친다 (ms · 크기는 0~1 RMS). 쓸 때 _rsScale() 을 곱한다
const RS_VAD={
  tickMs:50,          // 소리 크기를 읽는 간격
  guardMs:250,        // 단계에 들어오고 이만큼은 말로 치지 않는다 (앞 소리 울림) — 이 동안의 가장 작은 값이 첫 '조용할 때 크기'
  floor:0.02,         // 문턱의 바닥값
  mult:3,             // 문턱 = max(floor, 조용할 때 크기 × mult)
  noiseA:0.1,         // 조용할 때 크기를 다시 잴 때 새 값의 비중
  startMs:150,        // 문턱을 넘은 시간이 이만큼 이어지면 말 시작
  endMs:1200,         // 말이 시작된 뒤 문턱 아래가 이만큼 이어지면 말 끝
  endShortMs:2000,    // 말한 시간이 문장 길이의 절반이 안 될 때의 말 끝 (머뭇거림)
  maxPlusMs:3000,     // 말이 시작되고 문장 길이×2 + 이만큼이 지나면 그냥 끝
  padMs:300,          // 내 목소리는 말 시작 앞 · 말 끝 뒤로 이만큼 붙여서 들려준다
  hintMs:6000,        // 말이 없으면 이때 안내 한 줄
  skipMs:12000,       // 말이 없으면 이때 녹음 없이 다음 문장
  afterMs:1200,       // 번갈아 듣기가 끝나고 다음 문장까지
  noMicGapMs:800,     // 마이크가 없을 때 가리고 따라 하기 뒤 다음 문장까지
  speakEndMs:700,     // 따라 말하기 — 말이 끝나고 이만큼 조용하면 다음으로
  speakMin:0.6,       // 따라 말하기 — 문장 길이 × 이 값보다 빨리 넘어가지 않는다
  speakMaxX:2,        // 따라 말하기 — 문장 길이 × 이 값 + speakMaxPlusMs 보다 오래 기다리지 않는다
  speakMaxPlusMs:2000,
};
const RS_SH_WHATSNEW={date:'2026-12-31',title:'섀도잉이 보고 두 번, 가리고 두 번으로 줄었어요. 녹음은 단추 없이 말하면 바로 시작해요.',where:'학생 화면 → 오늘',tab:'t-stu',go:['swTab','t-stu']};
const RS_NOMIC='마이크를 쓸 수 없어서 녹음 없이 해요.';
const RS_QUIET='소리가 들리지 않아요. 조금 더 크게 말해 보세요.';
const _rsKoN=n=>['','한','두','세','네','다섯','여섯'][n]||String(n);
function rsAutoOn(){try{return localStorage.getItem(RS_AUTO_KEY)!=='0';}catch(e){return true;}}

// 말 듣기 판단 — 순수 함수. 크기(level 0~1)와 지난 시간(dtMs)을 넣으면 새 상태와 사건('start' · 'end' · 'none')
// opt: {durMs 문장 길이, maxMs 말 시작 뒤 최대 길이(없으면 끝없음), 나머지는 RS_VAD 와 같은 이름}
function rsVadStep(state,level,dtMs,opt){
  const o=Object.assign({},RS_VAD,{durMs:2000,maxMs:null},opt||{});
  const s=Object.assign({t:0,noise:null,above:0,speaking:false,startAt:-1,lastAt:-1,below:0,endAt:-1,done:false},state||{});
  const lv=Math.max(0,+level||0),dt=Math.max(0,+dtMs||0);
  s.t+=dt;
  if(s.done)return {state:s,ev:'none'};
  if(!s.speaking){
    if(s.t<=o.guardMs){s.noise=s.noise==null?lv:Math.min(s.noise,lv);return {state:s,ev:'none'};}
    if(s.noise==null)s.noise=Math.min(lv,o.floor);
    const thr=Math.max(o.floor,s.noise*o.mult);
    if(lv>thr){
      s.above+=dt;
      if(s.above>=o.startMs){s.speaking=true;s.startAt=Math.max(0,s.t-s.above);s.lastAt=s.t;s.below=0;return {state:s,ev:'start'};}
    }else{s.above=0;s.noise=s.noise*(1-o.noiseA)+lv*o.noiseA;}
    return {state:s,ev:'none'};
  }
  const thr=Math.max(o.floor,s.noise*o.mult);
  if(lv>thr){s.lastAt=s.t;s.below=0;}else s.below+=dt;
  const need=(s.lastAt-s.startAt)<o.durMs/2?o.endShortMs:o.endMs;
  if(s.below>=need){s.done=true;s.endAt=s.lastAt;return {state:s,ev:'end'};}
  if(o.maxMs!=null&&s.t-s.startAt>=o.maxMs){s.done=true;s.endAt=s.t;return {state:s,ev:'end'};}
  return {state:s,ev:'none'};
}
// 따라 말하기를 언제 끝낼지 — 순수 함수. t: 따라 말하기에 들어온 뒤 시간, v: rsVadStep 상태
// 말이 한 번도 없으면 정해진 시간(fixedMs), 말이 끝났으면 minMs 를 넘긴 때, 아무리 길어도 maxMs
function rsFollowDone(t,v,fixedMs,minMs,maxMs){
  if(t>=maxMs)return true;
  if(!v||!v.speaking)return t>=fixedMs;
  return !!v.done&&t>=minMs;
}
// 문장 길이(ms, 배율 · 속도 적용)
const _rsDurMs=(s,S)=>(+s.dur||2)/((S&&S.speed)||1)*1000*_rsScale();
function _rsVadOpt(durMs,follow){
  const k=_rsScale();
  const o={durMs,guardMs:RS_VAD.guardMs*k,startMs:RS_VAD.startMs*k,endMs:RS_VAD.endMs*k,endShortMs:RS_VAD.endShortMs*k,maxMs:durMs*2+RS_VAD.maxPlusMs*k};
  if(follow){o.endMs=o.endShortMs=RS_VAD.speakEndMs*k;o.maxMs=null;}
  return o;
}

// 마이크 — 섀도잉을 시작할 때 한 번 받고, 끝나거나 그만둘 때까지 그 흐름 하나를 쓴다 (녹음은 기기 안에서만)
function _rsMicCan(){return !!(typeof navigator!=='undefined'&&navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&typeof MediaRecorder!=='undefined');}
function _rsMicOpen(S){
  if(!_rsMicCan()){S.micSt='off';return;}
  S.micSt='wait';
  try{const AC=window.AudioContext||window.webkitAudioContext;if(AC&&!S.ac){S.ac=new AC();try{S.ac.resume();}catch(e){}}}catch(e){S.ac=null;}   // 누른 손짓 안에서
  let p;
  try{p=navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});}catch(e){p=Promise.reject(e);}
  Promise.resolve(p).then(stream=>{
    if(_rsS!==S||!S.live||S.micSt!=='wait'){try{stream.getTracks().forEach(t=>t.stop());}catch(e){}return;}   // 그 사이 그만두었거나 [마이크 없이 하기]
    S.stream=stream;
    try{
      if(!S.ac)throw new Error('no ac');
      const src=S.ac.createMediaStreamSource(stream);const an=S.ac.createAnalyser();an.fftSize=1024;src.connect(an);
      S.an=an;S.srcNode=src;
    }catch(e){S.an=null;}
    S.micSt=S.an?'on':'off';
    if(!S.an)_rsMicOff(S,true);
    _rsPaintShadow();_rsRun();
  },()=>{
    if(_rsS!==S||!S.live||S.micSt!=='wait')return;
    S.micSt='off';_rsMicOff(S,true);_rsPaintShadow();_rsRun();
  });
}
function rsNoMic(){const S=_rsS;if(!S||S.micSt!=='wait')return;S.micSt='off';_rsMicOff(S,true);_rsPaintShadow();_rsRun();}
const _rsMicOk=S=>!!(S&&S.micSt==='on'&&S.an&&S.stream);
// 소리 크기 — 0~1 RMS (AnalyserNode)
function _rsLevel(){
  const S=_rsS,an=S&&S.an;if(!an)return 0;
  try{
    const b=S.lvBuf&&S.lvBuf.length===an.fftSize?S.lvBuf:(S.lvBuf=new Float32Array(an.fftSize));
    an.getFloatTimeDomainData(b);let q=0;for(let i=0;i<b.length;i++)q+=b[i]*b[i];
    return Math.min(1,Math.sqrt(q/b.length));
  }catch(e){return 0;}
}
// 듣기 · 녹음 · 재생을 멈춘다 (흐름은 그대로)
function _rsHalt(S){
  if(!S)return;
  const A=typeof document!=='undefined'&&document.getElementById('rs-clip');if(A){try{A.pause();}catch(e){}}
  if(S.rec){S.recDrop=true;try{if(S.rec.state!=='inactive')S.rec.stop();}catch(e){}S.rec=null;}
  if(S.play){try{S.play.onended=null;S.play.stop();}catch(e){}S.play=null;}
}
function _rsDropMine(S){
  if(S.mine){try{URL.revokeObjectURL(S.mine);}catch(e){}}
  S.mine=null;S.mineBlob=null;S.mineBuf=null;S.cut=null;
}
// 마이크 · 소리 상자 · 화면 잠금을 모두 놓는다. keepWake: 마이크만 놓고 섀도잉은 이어 간다
function _rsMicOff(S,keepWake){
  if(!S)return;
  _rsHalt(S);
  try{(S.stream&&S.stream.getTracks()||[]).forEach(t=>t.stop());}catch(e){}
  try{if(S.srcNode)S.srcNode.disconnect();}catch(e){}
  S.stream=null;S.an=null;S.srcNode=null;
  if(S.ac){try{S.ac.close();}catch(e){}S.ac=null;}
  _rsDropMine(S);
  if(!keepWake)_rsWakeOff(S);
}
// 화면이 꺼지지 않게 — 없는 기기는 그냥 넘어간다
function _rsWakeOn(S){
  if(!S||!S.live||S.finished||S.wake||typeof navigator==='undefined'||!navigator.wakeLock||(typeof document!=='undefined'&&document.hidden))return;
  try{Promise.resolve(navigator.wakeLock.request('screen')).then(l=>{if(_rsS===S&&S.live&&!S.finished&&!S.wake)S.wake=l;else{try{l.release();}catch(e){}}}).catch(()=>{});}catch(e){}
}
function _rsWakeOff(S){if(S&&S.wake){try{S.wake.release();}catch(e){}S.wake=null;}}
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{
  const S=_rsS;if(!S||!S.live||S.finished)return;
  if(document.hidden){_rsWakeOff(S);if(!S.paused&&S.micSt!=='wait')rsShPause();}   // 가려지면 [잠깐 멈춤] 과 같게 — 돌아와도 저절로 잇지 않는다
  else _rsWakeOn(S);
});

function rsShadow(){
  if(!_rsCur||_rsCur.P.wait)return;
  rsStopAll();
  const P=_rsCur.P;
  const list=rsPickSents(P.pack,P.chs);
  _rsS={list,i:0,step:0,phase:'ready',phAt:0,speed:1,paused:false,peek:false,mine:null,stream:null,rec:null,mic:'',doneN:0,log:[],auto:rsAutoOn(),micSt:'',live:true,hint:''};
  if(!list.length){document.getElementById('rs-body').innerHTML='<div class="rs-sub">오늘 따라 말할 문장이 없어요.</div><div class="rs-go"><button type="button" class="btn bo" onclick="rsBackHome()">처음으로</button></div>';return;}
  const S=_rsS;
  if(S.auto)_rsMicOpen(S);     // [섀도잉] 을 누른 손짓 안에서 한 번
  _rsWakeOn(S);
  _rsPaintShadow();
  if(S.micSt!=='wait')_rsRun();
}
function _rsSentHtml(s,hide){
  const seg=Array.isArray(s.seg)&&s.seg.length?s.seg:[[s.t||'',0]];
  const txt=seg.map(([t,v])=>v?'<span class="rs-voc">'+_rsE(t)+'</span>':_rsE(t)).join('');
  return '<div class="rs-sent'+(hide?' hid':'')+'">'+(hide?'<span class="rs-mask">문장을 가렸어요</span>':txt)+'</div>';
}
function _rsPh(S,ph){S.phase=ph;S.phAt=(typeof performance!=='undefined'?performance.now():Date.now());_rsPaintShadow();}
function _rsPaintShadow(){
  const b=document.getElementById('rs-body');const S=_rsS;if(!b||!S)return;
  if(S.finished){
    b.innerHTML='<div class="rs-done">오늘 섀도잉 끝</div><div class="rs-sub">문장 '+S.list.length+'개를 따라 말했어요.</div>'
      +(_rsCur&&!_rsCur.P.listen?'<div class="rs-sub">청독도 해야 오늘 동그라미가 채워져요.</div>':'')
      +'<div class="rs-go">'+(_rsCur&&_rsCur.P.hasQ&&!_rsCur.P.quizPass?_rsQzBtn(_rsCur.P,'rsQuiz()'):'')
      +'<button type="button" class="btn bo" onclick="rsBackHome()">처음으로</button></div>';
    return;
  }
  const s=S.list[S.i],st=RS_STEPS[S.step];
  const hide=st==='hide'&&!S.peek;
  const of=RS_STEPS.filter(x=>x===st).length,rep=RS_STEPS.slice(0,S.step+1).filter(x=>x===st).length;
  const head='<div class="rs-sh-h">문장 '+(S.i+1)+' / '+S.list.length+' · '+(st==='see'?'보고 따라 하기 '+rep+' / '+of:st==='hide'?'가리고 따라 하기 '+rep+' / '+of:'녹음해서 들어 보기')+'</div>'
    +(S.auto&&S.micSt==='off'?'<div class="rs-sub rs-nomic">'+RS_NOMIC+'</div>':'');
  const spd='<div class="rs-ctl rs-ctl2"><span class="rs-spd">'+[0.8,1].map(v=>'<button type="button" class="btn bsm '+(S.speed===v?'bt':'bo')+'" onclick="rsSpeed('+v+')">'+(v===1?'1':'0.8')+'배</button>').join('')
    +'<button type="button" class="btn bsm '+(S.auto?'bt':'bo')+'" aria-pressed="'+(S.auto?'true':'false')+'" onclick="rsAutoToggle()">말하면 바로 녹음 '+(S.auto?'켬':'끔')+'</button></span>'
    +'<button type="button" class="btn bo bsm" onclick="rsShStop()">그만하기</button></div>';
  if(S.micSt==='wait'){
    b.innerHTML='<div class="rs-sh">'+head+'<div class="rs-sub rs-micw">마이크를 켜는 중이에요</div><div class="rs-ctl"><button type="button" class="btn bo" onclick="rsNoMic()">마이크 없이 하기</button></div>'+spd+'</div>';
    return;
  }
  const phase=st==='rec'?'':'<div class="rs-phase '+(S.phase==='speak'?'speak':'listen')+'" id="rs-phase">'+(S.phase==='speak'?'따라 말하기':'듣기')+'</div>';
  const voc=(s.voc||[]).length?'<div class="rs-vocl">'+s.voc.map(v=>'<span><b>'+_rsE(v.w)+'</b>'+(v.pos?' '+_rsE(v.pos):'')+' '+_rsE(v.ko||'')+'</span>').join('')+'</div>':'';
  const pauseB='<button type="button" class="btn bo" onclick="rsShPause()">'+(S.paused?'이어서':'잠깐 멈춤')+'</button>';
  let ctl='';
  if(st==='rec'&&S.auto&&_rsMicOk(S)){
    const ph=S.paused?'':S.phase;
    const play=ph==='orig'||ph==='mine'||ph==='after';
    ctl=(S.paused?'<div class="rs-sub">잠깐 멈췄어요. [이어서] 를 누르면 이 단계 처음부터 해요.</div>'
      :play?'<div class="rs-st rs-ab"><span class="rs-pill'+(ph==='orig'?' on':'')+'">원래 소리</span><span class="rs-pill'+(ph==='mine'?' on':'')+'">내 목소리</span></div>'
      :'<div class="rs-phase '+(ph==='rec'?'speak':'listen')+'" id="rs-phase">'+(ph==='rec'?'녹음하는 중':'이제 혼자 말해 보세요')+'</div>'
        +'<div class="rs-lv" aria-hidden="true"><i id="rs-lv-i"></i></div>'
        +(S.hint?'<div class="rs-sub rs-hint">'+_rsE(S.hint)+'</div>':''))
      +'<div class="rs-ctl">'+(play?'<button type="button" class="btn bo" onclick="rsReRec()">다시 녹음</button>':'')
      +'<button type="button" class="btn bo" onclick="rsNextSent()">다음 문장</button>'+pauseB+'</div>';
  }else if(st==='rec'&&!(S.auto&&S.micSt==='off')){
    if(S.mic){ctl='<div class="rs-err">'+_rsE(S.mic)+'</div><div class="rs-ctl"><button type="button" class="btn bt" onclick="rsNextSent()">녹음 없이 다음 문장</button></div>';}
    else ctl='<div class="rs-ctl">'
      +(S.phase==='rec'?'<button type="button" class="btn bt" disabled>녹음하는 중…</button>'
        :'<button type="button" class="btn bt" onclick="rsRecord()">'+(S.mine?'다시 녹음':'내 목소리 녹음')+'</button>')
      +(S.mine?'<button type="button" class="btn bo" onclick="rsCompare()">번갈아 듣기 (원래 소리, 내 목소리)</button>':'')
      +'<button type="button" class="btn bo" onclick="rsNextSent()">다음 문장</button></div>';
  }else if(st==='rec'){
    ctl='<div class="rs-ctl"><button type="button" class="btn bo" onclick="rsNextSent()">다음 문장</button>'+pauseB+'</div>';
  }else ctl='<div class="rs-ctl">'+(st==='hide'?'<button type="button" class="btn bo" onclick="rsPeek()">문장 보기</button>':'')+pauseB+'</div>';
  const nSee=RS_STEPS.filter(x=>x==='see').length,nHide=RS_STEPS.filter(x=>x==='hide').length;
  b.innerHTML='<div class="rs-sh">'+head+_rsSentHtml(s,hide)+(s.ko?'<div class="rs-ko">'+_rsE(s.ko)+'</div>':'')+voc+phase+ctl+spd
    +(st!=='rec'?'<div class="rs-note">듣기일 때 듣고, 따라 말하기일 때 따라 말해요. 한 문장을 보고 '+_rsKoN(nSee)+' 번, 가리고 '+_rsKoN(nHide)+' 번 해요.</div>':'')+'</div>';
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
      let done=false;const fin=()=>{if(done)return;done=true;A.removeEventListener('ended',fin);A.removeEventListener('error',fin);A.removeEventListener('pause',fin);clearTimeout(tm);res();};
      A.addEventListener('ended',fin);A.addEventListener('error',fin);
      const tm=setTimeout(fin,((+s.dur||2)/_rsS.speed+3)*1000);
      A.play().then(()=>{if(!done)A.addEventListener('pause',fin);}).catch(fin);
    });
    return run===_rsRunId;
  }catch(e){return run===_rsRunId;}
}
const _rsNow=()=>(typeof performance!=='undefined'?performance.now():Date.now());
const _rsSleep=ms=>new Promise(r=>setTimeout(r,ms));
// 소리 크기 막대 — 다시 그리지 않고 폭만
function _rsLvBar(lv){const i=document.getElementById('rs-lv-i');if(i)i.style.width=Math.round(Math.min(1,Math.sqrt(Math.max(0,lv))*1.6)*100)+'%';}
async function _rsRun(){
  const run=++_rsRunId;const S=_rsS;
  while(_rsS===S&&!S.finished&&run===_rsRunId){
    if(S.paused||S.micSt==='wait')return;
    const s=S.list[S.i],st=RS_STEPS[S.step];
    if(st==='rec'){
      if(S.auto&&_rsMicOk(S)){S.log.push(S.i+':rec');await _rsAutoRec(S,s,run);return;}
      if(S.auto&&S.micSt==='off'){                       // 마이크 없이 — 녹음만 건너뛴다
        S.log.push(S.i+':skip');_rsPh(S,'ready');
        if(!await _rsWait(RS_VAD.noMicGapMs*_rsScale(),run))return;
        rsNextSent();return;
      }
      _rsPh(S,'ready');return;                             // 끔 — 녹음은 아이가 단추로
    }
    if(!await _rsWaitResume(run))return;
    S.peek=false;_rsPh(S,'listen');
    S.log.push(S.i+':'+st);
    if(!await _rsClip(s,run))return;
    _rsPh(S,'speak');
    if(S.auto&&_rsMicOk(S)){if(!await _rsFollow(S,s,run))return;}
    else{
      const ms=((+s.dur||2)/S.speed*1.15+0.7)*1000*_rsScale();
      if(!await _rsWait(ms,run))return;
    }
    S.step++;
  }
}
// 따라 말하기 — 말이 끝나면 조금 뒤에, 말이 없으면 정해진 시간에
async function _rsFollow(S,s,run){
  const k=_rsScale(),dur=_rsDurMs(s,S);
  const fixed=((+s.dur||2)/S.speed*1.15+0.7)*1000*k,minT=dur*RS_VAD.speakMin,maxT=dur*RS_VAD.speakMaxX+RS_VAD.speakMaxPlusMs*k;
  const opt=_rsVadOpt(dur,true);
  let v=null,t=0,prev=_rsNow();
  while(true){
    await _rsSleep(RS_VAD.tickMs);
    if(run!==_rsRunId||_rsS!==S)return false;
    const now=_rsNow(),dt=now-prev;prev=now;t+=dt;
    v=rsVadStep(v,_rsLevel(),dt,opt).state;
    if(rsFollowDone(t,v,fixed,minT,maxT)){S.fol=(S.fol||0)+1;S.folMs=t;return true;}
  }
}
// 녹음 단계 (말하면 바로 녹음) — ① 기다림 ② 말 시작 ③ 말 끝 ④ 번갈아 듣기 ⑤ 다음 문장 ⑥ 말이 없을 때
async function _rsAutoRec(S,s,run){
  _rsDropMine(S);S.hint='';
  // 녹음기는 지금 바로 돌린다 — 말의 첫소리가 잘리지 않게
  const chunks=[];let rec;
  try{rec=new MediaRecorder(S.stream);}catch(e){rec=null;}
  let recT0=_rsNow();
  const stopped=rec?new Promise(r=>{rec.onstop=r;}):Promise.resolve();
  if(rec){rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};rec.onstart=()=>{recT0=_rsNow();};S.recDrop=false;S.rec=rec;try{rec.start();}catch(e){rec=null;S.rec=null;}}
  _rsPh(S,'wait');
  const dur=_rsDurMs(s,S),opt=_rsVadOpt(dur,false),k=_rsScale();
  const vT0=_rsNow();
  let v=null,prev=vT0,ev='none';
  while(true){
    await _rsSleep(RS_VAD.tickMs);
    if(run!==_rsRunId||_rsS!==S){if(rec&&S.rec===rec)_rsHalt(S);return;}
    const now=_rsNow(),dt=now-prev;prev=now;
    const lv=_rsLevel();_rsLvBar(lv);
    const r=rsVadStep(v,lv,dt,opt);v=r.state;ev=r.ev;
    if(ev==='start'){S.log.push(S.i+':start');S.hint='';_rsPh(S,'rec');}
    if(ev==='end')break;
    if(!v.speaking){
      if(v.t>=RS_VAD.skipMs*k){                           // 12초 — 녹음 없이 다음 문장
        S.log.push(S.i+':quiet');
        if(rec&&S.rec===rec)_rsHalt(S);
        rsNextSent();return;
      }
      if(v.t>=RS_VAD.hintMs*k&&!S.hint){S.hint=RS_QUIET;_rsPaintShadow();}
    }
  }
  // ③ 말 끝 — 녹음을 닫고 내 목소리 구간을 정한다
  if(rec){try{if(rec.state!=='inactive')rec.stop();}catch(e){}await stopped;}
  if(run!==_rsRunId||_rsS!==S||S.recDrop){return;}
  S.rec=null;
  if(rec&&chunks.length){
    S.mineBlob=new Blob(chunks,{type:rec.mimeType||'audio/webm'});   // 기기 안에서만 — 서버로 보내지 않는다
    S.mine=URL.createObjectURL(S.mineBlob);
    const off=(vT0-recT0)/1000,pad=RS_VAD.padMs/1000*k;
    S.cut={a:Math.max(0,off+v.startAt/1000-pad),b:off+v.endAt/1000+pad};
  }
  // ④ 번갈아 듣기 — 원래 소리 → 내 목소리
  S.log.push(S.i+':orig');_rsPh(S,'orig');
  if(!await _rsClip(s,run))return;
  S.log.push(S.i+':mine');_rsPh(S,'mine');
  if(!await _rsPlayMine(S,run))return;
  // ⑤ 1.2초 뒤 다음 문장
  _rsPh(S,'after');
  if(!await _rsWait(RS_VAD.afterMs*k,run))return;
  rsNextSent();
}
// 내 목소리 — 녹음 덩어리를 decodeAudioData 로 풀어 말한 구간만 튼다 (안 되면 <audio> 로 그 구간)
async function _rsPlayMine(S,run){
  if(!S.mineBlob)return run===_rsRunId;
  const cut=S.cut||{a:0,b:null};
  try{
    if(!S.ac)throw new Error('no ac');
    try{await S.ac.resume();}catch(e){}
    if(!S.mineBuf){const ab=await S.mineBlob.arrayBuffer();S.mineBuf=await S.ac.decodeAudioData(ab);}
    if(run!==_rsRunId||!S.ac)return false;
    const buf=S.mineBuf,a=Math.min(cut.a,buf.duration),b=cut.b==null?buf.duration:Math.min(cut.b,buf.duration),len=Math.max(0.05,b-a);
    const src=S.ac.createBufferSource();src.buffer=buf;src.connect(S.ac.destination);S.play=src;S.mineHow='buf';
    await new Promise(res=>{let d=false;const f=()=>{if(d)return;d=true;clearTimeout(tm);res();};src.onended=f;const tm=setTimeout(f,(len+1)*1000);try{src.start(0,a,len);}catch(e){f();}});
    if(S.play===src)S.play=null;
    return run===_rsRunId;
  }catch(e){
    if(run!==_rsRunId)return false;
    const A=document.getElementById('rs-clip');if(!A||!S.mine)return run===_rsRunId;
    A.dataset.src='';A.src=S.mine;A.playbackRate=1;S.mineHow='el';
    try{A.currentTime=cut.a||0;}catch(e2){}
    await new Promise(res=>{let d=false;const f=()=>{if(d)return;d=true;clearTimeout(tm);A.removeEventListener('ended',f);try{A.pause();}catch(e3){}res();};
      A.addEventListener('ended',f);const tm=setTimeout(f,((cut.b!=null?cut.b-(cut.a||0):5)+0.2)*1000);A.play().catch(f);});
    return run===_rsRunId;
  }
}
// [다시 녹음] — 번갈아 듣기 동안에만, ① 기다림으로
function rsReRec(){
  const S=_rsS;if(!S||S.finished||RS_STEPS[S.step]!=='rec'||!_rsMicOk(S))return;
  if(['orig','mine','after'].indexOf(S.phase)<0)return;
  _rsRunId++;_rsHalt(S);_rsDropMine(S);S.paused=false;_rsRun();
}
// [잠깐 멈춤] — 듣기 · 녹음 · 재생 · 시간 세기를 모두 멈춘다. [이어서] 는 그 단계 처음부터
function rsShPause(){
  const S=_rsS;if(!S||S.finished)return;
  if(!S.paused){S.paused=true;_rsRunId++;_rsHalt(S);if(RS_STEPS[S.step]==='rec')_rsDropMine(S);S.hint='';_rsPaintShadow();return;}
  S.paused=false;if(RS_STEPS[S.step]==='rec'&&S.auto&&_rsMicOk(S))_rsDropMine(S);
  _rsWakeOn(S);_rsPaintShadow();_rsRun();
}
// [말하면 바로 녹음 켬/끔] — 기기에 기억. 켜면 그 손짓 안에서 마이크를 받고, 끄면 마이크를 놓는다(녹음은 단추 방식)
function rsAutoToggle(){
  const S=_rsS;const on=!rsAutoOn();
  try{localStorage.setItem(RS_AUTO_KEY,on?'1':'0');}catch(e){}
  if(!S||S.finished){if(S)_rsPaintShadow();return;}
  _rsRunId++;_rsHalt(S);_rsDropMine(S);S.auto=on;S.hint='';S.mic='';S.paused=false;
  if(on){if(!S.stream){S.micSt='';_rsMicOpen(S);}}
  else{_rsMicOff(S,true);S.micSt='';}
  _rsPaintShadow();
  if(S.micSt!=='wait')_rsRun();
}
function rsPeek(){const S=_rsS;if(!S)return;S.peek=true;_rsPaintShadow();setTimeout(()=>{if(_rsS===S&&S.peek){S.peek=false;_rsPaintShadow();}},2000*_rsScale());}
function rsSpeed(v){const S=_rsS;if(!S)return;S.speed=v===1?1:0.8;const A=document.getElementById('rs-clip');if(A)A.playbackRate=S.speed;_rsPaintShadow();}
// 끔일 때의 단추 녹음 — 정해진 시간만큼. 다 녹음하면 마이크를 놓는다(끔은 마이크를 켜 두지 않는 길)
async function rsRecord(){
  const S=_rsS;if(!S)return;const s=S.list[S.i];
  try{
    if(!_rsMicCan())throw new Error('no');
    const own=!S.stream;
    if(own)S.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    const chunks=[];const rec=new MediaRecorder(S.stream);S.rec=rec;S.recDrop=false;
    rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
    const stopped=new Promise(r=>{rec.onstop=r;});
    rec.start();S.phase='rec';_rsPaintShadow();
    const run=_rsRunId;
    await _rsWait(((+s.dur||2)/S.speed*1.15+0.7)*1000*_rsScale(),run);
    try{if(rec.state==='recording')rec.stop();}catch(e){}
    await stopped;
    if(own&&!S.an){try{(S.stream&&S.stream.getTracks()||[]).forEach(t=>t.stop());}catch(e){}S.stream=null;}
    if(_rsS!==S||S.recDrop)return;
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
  _rsHalt(S);
  _rsDropMine(S);
  S.doneN=Math.max(S.doneN,S.i+1);
  if(S.i+1>=S.list.length){
    S.finished=true;S.live=false;
    _rsMicOff(S);
    _rsPaintShadow();
    _rsSave({shadow:true,shadowN:S.list.length});
    return;
  }
  S.i++;S.step=0;S.mic='';S.hint='';S.phase='ready';S.peek=false;S.paused=false;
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
// '90점' · '60점, 통과 못 함' · '—' — 두 번 이상 채점했으면 ' (2번, 처음 60점)'
function _rsQzCell(q){
  if(!q||!q.n)return '—';
  return q.pct+'점'+(q.pass?'':', 통과 못 함')+((+q.tries||0)>=2?' ('+q.tries+'번, 처음 '+q.first+'점)':'');
}
async function rsTeacherLog(sid){
  try{
    if(!sid)return;
    if(!_rsTMemo[sid])_rsTMemo[sid]=_rsGet('read_progress?select=id,data&sid=eq.'+_rsQ(sid)+'&order=id.desc&limit=14');
    const rows=await _rsTMemo[sid];
    if(rows&&typeof PP_WHATSNEW!=='undefined'&&Array.isArray(PP_WHATSNEW)&&!PP_WHATSNEW.some(x=>x&&x.title===RS_WHATSNEW.title))PP_WHATSNEW.unshift(RS_WHATSNEW);   // 표가 생긴 서버에서만
    if(rows&&typeof PP_WHATSNEW!=='undefined'&&Array.isArray(PP_WHATSNEW)&&!PP_WHATSNEW.some(x=>x&&x.title===RS_QZ_WHATSNEW.title))PP_WHATSNEW.unshift(RS_QZ_WHATSNEW);
    if(rows&&typeof PP_WHATSNEW!=='undefined'&&Array.isArray(PP_WHATSNEW)&&!PP_WHATSNEW.some(x=>x&&x.title===RS_SH_WHATSNEW.title))PP_WHATSNEW.unshift(RS_SH_WHATSNEW);
    if(rows&&typeof PP_WHATSNEW!=='undefined'&&Array.isArray(PP_WHATSNEW)&&!PP_WHATSNEW.some(x=>x&&x.title===RS_PK_WHATSNEW.title))PP_WHATSNEW.unshift(RS_PK_WHATSNEW);
    if(!rows||!rows.length)return;
    const el=document.getElementById('sp-rdlog');if(!el||typeof _spLogSid!=='undefined'&&_spLogSid!==sid)return;
    el.querySelector('.rs-tlog')?.remove();
    const D=rows.map(r=>r.data||{}).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).slice(0,14);
    const box=document.createElement('div');box.className='rs-tlog pl-sec';
    const hasQz=D.some(d=>d.quiz&&d.quiz.n);   // 질문 기록이 한 줄도 없으면 '질문' 열을 만들지 않는다 (예전 표 그대로)
    box.innerHTML='<div class="pl-head"><span>청독과 섀도잉</span><span class="rs-tn">최근 '+D.length+'줄</span></div>'
      +'<table class="pl-table rs-ttable"><thead><tr><th>날짜</th><th>범위</th><th>청독</th><th>섀도잉</th>'+(hasQz?'<th>질문</th>':'')+'</tr></thead><tbody>'
      +D.map(d=>'<tr><td>'+_rsE(d.date||'')+'</td><td>'+_rsE((d.bk?d.bk+' ':(d.no!==''&&d.no!=null?d.no+'권 ':''))+'Ch.'+(d.from||'')+(d.to&&d.to!==d.from?'~'+d.to:''))+'</td>'
        +'<td>'+(d.listen?'했어요':'—')+'</td><td>'+(d.shadowN?d.shadowN+'문장':'—')+'</td>'+(hasQz?'<td>'+_rsE(_rsQzCell(d.quiz))+'</td>':'')+'</tr>').join('')
      +'</tbody></table>';
    el.appendChild(box);
  }catch(e){}
}
