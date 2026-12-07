// ── 주간 플래너 (2026-12-06 Todd 결정 · feat/week-planner) ──
// 학생이 초등학생이라 앱으로 숙제를 관리하기 어렵고, 학부모도 앱에 잘 들어오지 않는다.
// 그래서 일주일에 한 번 종이 한 장: 앞면 '이번 주 할 일'(아이용) · 뒷면 '지난주 돌아보기'(부모님용). A4 세로.
// 자료는 앱에 이미 있는 것만 쓴다 —
//   수업 예정·기록 = 진도 캘린더와 같은 계산(_pgComposePlan · lessons) · 숙제 = hwItemsForDays(한 군데) ·
//   readings · tests · notices(from/until). 바깥 요청 0건, AI 없음.
// 미리 보기에서 고친 글은 그 플래너에만 남는다(logs type 'planner' 의 edits) — 앱의 숙제·진도는 바꾸지 않는다.
// 숙제 줄을 쓰는 곳은 '체크 입력' 하나다(done · doneBy 'teacher' · doneAt 그 날짜).
// 선생님 전용 — 학생·학부모 화면과 체험 모드에서는 열리지 않는다.

const WP_KEY='pp_wp_last';          // 고르기 마지막 값 (기기마다)
const WP_DRAFT='pp_wp_draft_';      // 인쇄 전 고친 글 (기기마다) — 인쇄하면 logs 줄로 옮긴다
const WP_ACAD='직결영어';
const WP_MM=96/25.4;                // 1mm = px
const WP_PAGE_H=297-24;             // A4 세로 − 위아래 여백 12mm
const WP_KEEP=12;                   // 학생마다 남기는 플래너 수
const WP_DOW=['일','월','화','수','목','금','토'];
let _WP=null,_WPC=null;

// ── 날짜 ──
function _wpAdd(ds,n){return ppShiftDate(ds,n);}
function _wpDates(from,len){const out=[];for(let i=0;i<len;i++)out.push(_wpAdd(from,i));return out;}
function _wpDowOf(ds){return WP_DOW[new Date(ds+'T12:00:00').getDay()];}
function _wpMD(ds){return Number(ds.slice(5,7))+'/'+Number(ds.slice(8,10));}
function _wpMonday(ds){const d=new Date(ds+'T12:00:00').getDay();return _wpAdd(ds,-((d+6)%7));}
function _wpFromOf(kind){
  const t=ppToday();
  if(kind==='thisweek')return _wpMonday(t);
  if(kind==='nextweek')return _wpAdd(_wpMonday(t),7);
  return _wpAdd(t,1);                               // 처음 값 — 내일부터
}

// ── 고르기 — 마지막 값을 기억한다 (날짜는 '내일부터 / 이번 주 / 다음 주' 꼴로 기억해 다음 주에도 맞게) ──
const WP_DEF={len:7,start:'tomorrow',les:true,hw:true,blank:true,circle:true,parent:true,hwMode:'date',
  back:true,bNums:true,bLearn:true,bHw:true,bCmt:true,bNote:true,size:'n',pick:'all'};
function _wpPrefs(){
  const d=Object.assign({},WP_DEF);
  try{const v=JSON.parse(localStorage.getItem(WP_KEY)||'null');if(v&&typeof v==='object')Object.keys(d).forEach(k=>{if(v[k]!==undefined&&typeof v[k]===typeof d[k])d[k]=v[k];});}catch(e){}
  if(d.len!==7&&d.len!==14)d.len=7;
  return d;
}
function _wpSavePrefs(){try{localStorage.setItem(WP_KEY,JSON.stringify(_WP.p));}catch(e){}}

// ── 반·학생 ──
function _wpClasses(){return DB.classes().filter(c=>c.active!==false);}
function _wpStusOf(c){return ((c&&c.studentIds)||[]).map(id=>DB.stus().find(s=>s.id===id)).filter(s=>s&&!s.inactive);}
function _wpCls(){return _WP?DB.classes().find(c=>c.id===_WP.classId):null;}
function _wpSids(){
  const st=_wpStusOf(_wpCls());
  if(!st.length)return [];
  if(_WP.p.pick!=='all'&&st.some(s=>s.id===_WP.p.pick))return [_WP.p.pick];
  return st.map(s=>s.id);
}
function _wpTo(){return _wpAdd(_WP.from,_WP.p.len-1);}
// 숙제로 도는 교재(run:'hw') — 그 반 공통 교재 중 run 이 'hw' 인 것
function _wpRunSet(c){
  const s=new Set();
  Object.values((c&&c.commonMaterials)||{}).forEach(m=>{if(m&&m.run==='hw'){if(m.bookId)s.add(m.bookId);if(m.book)s.add('t:'+m.book);}});
  return s;
}
function _wpTbTitle(tbId,fallback){
  const tb=tbId?(_cache.globalTextbooks||[]).find(b=>b.id===tbId):null;
  return (tb&&tb.title)||fallback||'';
}
// 잇닿은 단원은 '~' 로 — Day 11, Day 12, Day 13 → Day 11~13
function _wpRange(units){
  const us=(units||[]).map(u=>String(u||'').trim()).filter(Boolean);
  const out=[];let i=0;
  const sp=u=>{const m=/^(.*?)(\d+)$/.exec(u);return m?{p:m[1],n:+m[2]}:null;};
  while(i<us.length){
    const a=sp(us[i]);let j=i;
    if(a){while(j+1<us.length){const b=sp(us[j+1]);if(b&&b.p===a.p&&b.n===a.n+(j+1-i))j++;else break;}}
    out.push(j>i?(us[i]+'~'+sp(us[j]).n):us[i]);
    i=j+1;
  }
  return out.join(', ');
}

// ── 고친 글 (그 플래너에만) ── {txt:{k:글}, del:{k:1}, add:{날짜:[{id,text}]}}
function _wpDraftKey(sid){return WP_DRAFT+sid+'_'+_WP.from+'_'+_WP.p.len;}
function _wpLogOf(sid,from,to){return ppLive(_cache.logs||[]).find(l=>l&&l.type==='planner'&&l.sid===sid&&l.from===from&&l.to===to)||null;}
function _wpEdits(sid){
  const k=_wpDraftKey(sid);
  if(_WP.edits[k])return _WP.edits[k];
  let e=null;
  try{e=JSON.parse(localStorage.getItem(k)||'null');}catch(x){}
  if(!e){const lg=_wpLogOf(sid,_WP.from,_wpTo());if(lg&&lg.edits)e=JSON.parse(JSON.stringify(lg.edits));}
  e=e&&typeof e==='object'?e:{};
  e.txt=e.txt||{};e.del=e.del||{};e.add=e.add||{};e.pt=e.pt||{};   // pt — 정해진 글의 '이번 장만' (feat/paper-edit)
  return (_WP.edits[k]=e);
}
function _wpEditsSave(sid){
  const k=_wpDraftKey(sid),e=_WP.edits[k];if(!e)return;
  try{localStorage.setItem(k,JSON.stringify(e));}catch(x){}
}
function _wpEditsEmpty(e){return !e||(!Object.keys(e.txt||{}).length&&!Object.keys(e.del||{}).length&&!Object.values(e.add||{}).some(a=>a&&a.length)&&!Object.keys(e.pt||{}).length);}

// ── 그날 수업 줄 — 진도 캘린더의 그날 칸과 같은 출처·같은 순서 (기록 → 원서 → Pencil Down → 예정 → 활동 → 원서 예정 → 씽) ──
const _WP_PRIO=k=>({vocab:10,phonics:20,grammar:30,listening:40,writing:50,naesin:60,reading:70}[String(k||'').replace(/_\d+$/,'')]??65);
function _wpLesLines(c,plan,ds,sid){
  const out=[];
  const recs={},ort=new Set(),pd=new Set();let has=false;
  (_cache.lessons||[]).forEach(l=>{
    if(!l||l._deleted||l.classId!==c.id||l.date!==ds)return;
    has=true;
    Object.entries(l.materials||{}).forEach(([k,v])=>{
      if(!v||!v.book)return;
      const bk=k.replace(/_\d+$/,'');
      if(bk==='pencil_down'||bk==='sing_together'){pd.add(v.book||'Pencil Down');return;}
      if(bk==='_book'){ort.add(v.book);return;}
      const tb=_pgTbOf(v);
      const key=(tb&&tb.id)||('t:'+v.book);
      const e=recs[key]=recs[key]||{title:(tb&&tb.title)||v.book,cat:bk,units:[]};
      String(v.unit||'').split(',').map(x=>x.trim()).filter(Boolean).forEach(u=>{if(e.units.indexOf(u)<0)e.units.push(u);});
    });
  });
  Object.values(recs).sort((a,b)=>_WP_PRIO(a.cat)-_WP_PRIO(b.cat)).forEach(e=>out.push(e.title+(e.units.length?' · '+_wpRange(e.units):'')));
  ort.forEach(t=>out.push('원서 · '+t));
  pd.forEach(t=>out.push(t));
  if(!out.length&&has)out.push('수업');
  ((plan.ghostBy||{})[ds]||[]).slice().sort((a,b)=>_WP_PRIO(a.s)-_WP_PRIO(b.s)).forEach(g=>{
    const t=_wpTbTitle(g.tbId,g.title);
    if(g.check){const us=g.units||[g.unit];out.push(t+' · '+(us.length>1?_wpRange(us):us[0])+' 확인');return;}
    out.push(t+' · '+g.unit);
  });
  const dk=_wpDowOf(ds);
  const isDay=((c.days||[]).includes(dk)||(c.extraDates||[]).includes(ds));
  try{pgActsOn(c,ds,isDay,plan.skipSet||new Set()).forEach(a=>out.push(typeof ppActText==='function'?ppActText(a,ds,sid?[sid]:(c.studentIds||[])):a.label));}catch(e){}
  ((plan.ortGhostBy||{})[ds]||[]).filter(g=>!g.sid||g.sid===sid).forEach(g=>out.push('원서 · '+g.title));
  if(plan.singDates&&plan.singDates.has&&plan.singDates.has(ds))out.push('Pencil Down · Sing Together');
  return out;
}

// ── 숙제 줄 하나 ──
function _wpHwLine(it,ds,runSet){
  const a=it.a,sc=it.sc;
  const app=(typeof _hwAppOf==='function')?_hwAppOf(a,sc):null;
  const c5=a.category==='class5'||(app&&app.k==='class5');
  let name=sc?(sc.book||a.bookTitle||''):(a.bookTitle||a.text||'');
  name=String(name||'').trim()||'숙제';
  if(c5&&!/클래스5|class5/i.test(name))name='클래스5 '+name;
  const unit0=String((sc?sc.unit:a.range)||'').trim();
  let unit=unit0;
  const rn=sc&&typeof ppRnText==='function'&&ppRnText(a,sc,'plan');   // 리딩앤 '원서 3권 읽기' (feat/rn-count)
  if(rn){name=rn;unit='';}   // 종이에는 '원서 3권 읽기' 한 덩어리 (feat/paper-brand)
  const hwRun=!!sc&&a.category==='recur'&&(a.flex||runSet.has(a.bookId)||runSet.has('t:'+(a.bookTitle||'')));
  return {k:'H|'+a.id+'|'+ds,kind:'hw',date:ds,name,unit,text:name+(unit?' · '+unit:''),
    hw:{aid:a.id,date:sc?sc.date:ds,unit:unit0,sched:!!sc},auto:!!(c5||(app&&app.k==='readingn')),done:!!it.done,
    run:hwRun,book:a.bookId||name};
}
// 지난 플래너에서 [다음 주로] 보낸 줄 — 아직 안 끝난 것만
function _wpCarryOf(sid,from){
  const prev=ppLive(_cache.logs||[]).filter(l=>l&&l.type==='planner'&&l.sid===sid&&l.from<from)
    .sort((a,b)=>String(b.from).localeCompare(String(a.from)))[0];
  if(!prev)return [];
  return (prev.lines||[]).filter(x=>x&&x.carry&&!_wpLineDone(x)).map(x=>({
    k:'C|'+x.k,kind:'carry',date:x.date,text:x.text,name:x.text,unit:'',hw:x.hw||null,from:prev.id,auto:!!x.auto}));
}
function _wpLineDone(x){
  if(x.hw&&x.hw.aid){
    const a=(_cache.assignments||[]).find(y=>y.id===x.hw.aid);if(!a)return !!x.checked;
    if(x.hw.sched){const sc=(a.schedule||[]).find(s=>s.date===x.hw.date);return !!(sc&&sc.done);}
    return !!a.completedAt;
  }
  return !!x.checked;
}

// ── 한 학생의 플래너 자료 (고친 글을 얹은 값) ──
function _wpModel(sid){
  const c=_wpCls();const s=DB.stus().find(x=>x.id===sid)||{};
  const p=_WP.p,from=_WP.from,dates=_wpDates(from,p.len),to=dates[dates.length-1];
  const E=_wpEdits(sid);
  const T=(k,t)=>(E.txt[k]!=null?E.txt[k]:t);
  const keep=x=>!E.del[x.k];
  const plan=_WP._plan[c.id+'|'+to]||(_WP._plan[c.id+'|'+to]=(()=>{try{return _pgComposePlan(c.id,c,to);}catch(e){console.warn('wp plan:',e);return {ghostBy:{},ortGhostBy:{},singDates:new Set(),skipSet:new Set()};}})());
  const runSet=_wpRunSet(c);
  const hwBy=hwItemsForDays(sid,dates);
  const seqBy={};
  const days=dates.map(ds=>{
    const dk=_wpDowOf(ds);
    const isDay=((c.days||[]).includes(dk)||(c.extraDates||[]).includes(ds));
    const off=isDay&&(((plan.skipSet&&plan.skipSet.has)?plan.skipSet.has(ds):false)||(c.skipDates||[]).includes(ds));
    const tm=isDay&&!off?(classTimeFor(c,dk).start||''):'';
    const les=(isDay&&!off)?_wpLesLines(c,plan,ds,sid).map((t,i)=>({k:'L|'+ds+'|'+i,kind:'les',date:ds,text:t})):[];
    let hw=(hwBy[ds]||[]).map(it=>_wpHwLine(it,ds,runSet));
    if(p.hwMode==='seq'){
      hw=hw.filter(x=>{if(!x.run)return true;(seqBy[x.book]=seqBy[x.book]||{name:x.name,items:[]}).items.push(Object.assign({},x,{k:'S|'+x.hw.aid+'|'+ds,kind:'hw'}));return false;});
    }
    const add=(E.add[ds]||[]).map(a=>({k:'A|'+a.id,kind:'add',date:ds,text:a.text,added:true,id:a.id}));
    return {ds,dk,md:_wpMD(ds),isDay,off,tm,
      les:les.filter(keep).map(x=>Object.assign(x,{text:T(x.k,x.text)})),
      hw:hw.filter(keep).map(x=>Object.assign(x,{text:T(x.k,x.text)})),
      add:add.map(x=>Object.assign(x,{text:T(x.k,x.text)}))};
  });
  const seq=Object.values(seqBy).map(g=>({name:g.name,items:g.items.filter(keep).map(x=>Object.assign(x,{text:T(x.k,x.unit||x.text)}))})).filter(g=>g.items.length);
  const carry=_wpCarryOf(sid,from).filter(keep).map(x=>Object.assign(x,{text:T(x.k,x.text)}));
  const given=givenNameOf(s.name||'');
  const whose=given?given+ppJosa(given,'이','')+'의':((s.name||'')+'의');   // 조사 규칙은 그대로 ('하람이의')
  const callName=given?given+ppJosa(given,'이',''):(s.name||'');   // {이름} 값 — '하람이'
  return {sid,name:s.name||'',whose,callName,pt:E.pt,title:whose+' 한 주',cls:(c&&c.name)||'',
    from,to,dates,days,seq,carry,back:p.back?_wpBack(sid,c,from,E,T,keep,runSet):null};
}
// 뒷면 숙제를 세는 기간 — 앞 종이의 마지막 수업 날 다음 날부터 지난주의 마지막 수업 날까지 (2026-12-07 feat/paper-brand [1-2b])
// 종이는 수업 전에 뽑는다. 지난주 마지막 수업 뒤의 숙제(주말 숙제 등)는 다음 수업에서 확인해야 알 수 있으므로 다음 주 종이에 싣는다.
// 수업 날은 그 반의 수업일 판정(요일 · 휴강일 · 추가 수업일 — ppIsClassDay, 진도 캘린더와 같은 규칙). 결석한 날도 수업 날이다.
// 지난주에 수업 날이 없으면(방학) 지난주 7일을 모두 센다 — 시작은 같은 규칙(앞 종이가 센 날 다음)이라 빠지는 날이 없다.
function _wpHwRange(c,from){
  const bFrom=_wpAdd(from,-7),bTo=_wpAdd(from,-1);
  const isCD=ds=>!!c&&ppIsClassDay([c],ds);
  let end='';for(let i=0;i<7;i++){const ds=_wpAdd(bTo,-i);if(isCD(ds)){end=ds;break;}}
  let prev='';for(let i=1;i<=7;i++){const ds=_wpAdd(bFrom,-i);if(isCD(ds)){prev=ds;break;}}
  const start=prev?_wpAdd(prev,1):bFrom;
  if(!end)return {from:start,to:bTo,vac:true,next:''};
  let next='';for(let i=1;i<=28;i++){const ds=_wpAdd(end,i);if(isCD(ds)){next=ds;break;}}
  return {from:start,to:end,vac:false,next};
}
function _wpDays(a,b){const out=[];for(let d=a,g=0;d<=b&&g<60;d=_wpAdd(d,1),g++)out.push(d);return out;}
// 뒷면 — 앞면 시작 날짜 바로 앞의 7일 (숙제만 _wpHwRange 의 기간)
function _wpBack(sid,c,from,E,T,keep,runSet){
  const bFrom=_wpAdd(from,-7),bDates=_wpDates(bFrom,7),bTo=bDates[6];
  const inR=d=>d&&d>=bFrom&&d<=bTo;
  const les=DB.less().filter(l=>l.sid===sid&&inR(l.date)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const absent=les.filter(l=>['absent','sick'].includes(l.att||'normal')).length;
  // 숙제 — 날마다 hwDayCount 와 같은 값을 더한다 (대시보드·진도 캘린더와 같은 수) · 기간은 선생님이 확인한 데까지
  const R=_wpHwRange(c,from);
  const by=hwItemsForDays(sid,_wpDays(R.from,R.to));
  let hwT=0,hwD=0;const kinds={},order=[];
  _wpDays(R.from,R.to).forEach(ds=>(by[ds]||[]).forEach(it=>{
    hwT++;if(it.done)hwD++;
    const app=(typeof _hwAppOf==='function')?_hwAppOf(it.a,it.sc):null;
    const key=(it.a.category==='class5'||(app&&app.k==='class5'))?'클래스5':(app&&app.k==='readingn')?'리딩앤 원서 읽기'
      :(it.sc?(it.sc.book||it.a.bookTitle):(it.a.bookTitle||it.a.text))||'숙제';
    if(!kinds[key]){kinds[key]={t:0,d:0,miss:[]};order.push(key);}
    const g=kinds[key];
    g.t++;if(it.done)g.d++;else if(ds<ppToday()&&g.miss.indexOf(ds)<0)g.miss.push(ds);   // 오늘 몫은 아직 '못 함' 이 아니다
  }));
  // 기간 뒤(다음 수업에서 확인할 것)에 숙제 줄이 있으면 안내 한 줄
  let after=0;
  if(!R.vac&&R.to<bTo){const ad=_wpDays(_wpAdd(R.to,1),bTo);const ab=hwItemsForDays(sid,ad);ad.forEach(d=>{after+=(ab[d]||[]).length;});}
  const hwTipV=(after&&R.next)?{날짜:ppKoDate(_wpAdd(R.to,1),false),요일:_wpDowOf(R.next)}:null;   // 다음 수업 날이 4주 안에 없으면 줄 없음
  const hwTip=hwTipV?ppPaperT('wp.hwTip',hwTipV,E.pt):'';
  let hwRows;
  if(E.txt.BH!=null)hwRows=[{k:'BH',cnt:'',text:E.txt.BH,name:E.txt.BH,miss:''}];   // 앞 꼴로 고친 글은 그대로
  else hwRows=order.map(key=>{const g=kinds[key];const miss=g.miss.length?ppKoDates(g.miss)+' 것을 못 했어요':'';
    return {k:'BH|'+key,cnt:g.d+' / '+g.t,name:key,miss,text:key+(miss?' '+miss:'')};}).filter(keep).map(x=>Object.assign(x,{text:T(x.k,x.text)}));
  // 읽은 원서 — ppOrigReads 한 곳 (feat/orig-one) · 제목을 모두, 읽은 순서로 (같은 책을 여러 번 읽었으면 'n회')
  const reads=ppOrigReads(sid,{from:bFrom,to:bTo});
  const rds=new Set(ppOrigBooks(reads).map(r=>r.title));
  const oc=ppOrigCount(reads);
  const bks=[],bkBy={};
  reads.slice().reverse().forEach(r=>{const t=r.title||'';if(!t)return;if(!bkBy[t]){bkBy[t]={title:t,n:0};bks.push(bkBy[t]);}bkBy[t].n++;});
  const tsts=DB.tsts().filter(t=>t.sid===sid&&inR(t.date)&&(+t.vocabTotal>0));
  const vc=tsts.reduce((n,t)=>n+(+t.vocabCorrect||0),0),vt=tsts.reduce((n,t)=>n+(+t.vocabTotal||0),0);
  const learn=les.map(l=>{
    const parts=[];
    Object.entries(l.materials||{}).forEach(([k,v])=>{
      if(!v||!v.book)return;
      const tb=_pgTbOf(v);
      const units=String(v.unit||'').split(',').map(x=>x.trim()).filter(Boolean);
      const run=runSet.has((tb&&tb.id)||'')||runSet.has('t:'+v.book);
      parts.push(((tb&&tb.title)||v.book)+(units.length?' '+_wpRange(units):'')+(run?' 확인':''));
    });
    const att=['absent','sick'].includes(l.att||'normal')?'결석':'';
    return {k:'B|'+l.date,date:l.date,text:att||parts.join(', ')||'수업'};
  }).filter(keep).map(x=>Object.assign(x,{text:T(x.k,x.text)}));
  const cmt0=les.map(l=>String(l.polishedCmt||l.cmt||'').trim()).filter(Boolean).join(' ');
  const t0=ppToday(),t28=_wpAdd(t0,28);
  const notes=ppLive(_cache.notices||[]).filter(n=>n&&n.active&&ppNoticeForSid(n,sid)).filter(n=>{
    const w=ppNoticeWindow(n);return (!w.from||w.from<=t28)&&(!w.until||w.until>=t0);
  }).map(n=>({k:'N|'+n.id,text:ppNoEmoji(String(n.text||'').replace(/\s+/g,' ').trim())})).filter(x=>x.text).filter(keep).map(x=>Object.assign(x,{text:T(x.k,x.text)}));
  // 숫자 칸 — 이름(lk) · 작은 글(sk · sv)은 글 자리, 값(v · u)은 자료 (feat/paper-edit)
  const num=(lk,v,u,sk,sv)=>({lk,sk,sv,l:ppPaperT(lk,null,E.pt),v,u,s:ppPaperT(sk,sv,E.pt)});
  return {from:bFrom,to:bTo,hwFrom:R.from,hwTo:R.to,hwVac:R.vac,hwTip,hwTipV,
    nums:[
      num('wp.n1',String(les.length),'회','wp.n1s',{n:les.length-absent,m:absent}),
      hwT?num('wp.n2',String(hwD),'/ '+hwT,R.vac?'wp.n2sv':'wp.n2s',{날짜:ppKoDate(R.to)}):num('wp.n2','—','','wp.n2none',null),
      rds.size?num('wp.n3',String(rds.size),'권','wp.n3s',{n:oc.first,m:oc.again}):num('wp.n3','0','권','wp.n3none',null),
      vt?num('wp.n4',String(vc),'/ '+vt,'wp.n4s',{n:tsts.length}):num('wp.n4','—','','wp.n4none',null),
    ],
    hwD,hwT,learn,hwRows,books:bks,cmt:{k:'cmt',text:T('cmt',cmt0)},notes};
}

// ── 쪽 그리기 — 미리 보기(ui)와 인쇄가 같은 꼴을 쓴다 ──
function _wpEsc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function _wpTxt(k,t,ui,cls){
  t=ppNoEmoji(t);   // 종이에는 그림 문자 0 (자료는 그대로)
  return ui?'<span class="wp-t'+(cls?' '+cls:'')+'" contenteditable="true" spellcheck="false" data-k="'+_wpEsc(k)+'">'+_wpEsc(t)+'</span>'
    :'<span class="wp-t'+(cls?' '+cls:'')+'">'+_wpEsc(t)+'</span>';
}
function _wpX(k,ui){return ui?'<button type="button" class="wp-x" data-x="'+_wpEsc(k)+'" aria-label="이 줄 빼기" title="이 줄 빼기">×</button>':'';}
// 이름(굵게) + 단원(보통 굵기의 회색) — 고친 글이 있으면 한 덩어리로
function _wpNameUnit(name,unit,text,k,ui){
  const edited=text!==name+(unit?' · '+unit:'');
  if(ui)return _wpTxt(k,text,ui);
  if(edited||!unit)return '<span class="wp-t"><b>'+_wpEsc(ppNoEmoji(text))+'</b></span>';
  return '<span class="wp-t"><b>'+_wpEsc(ppNoEmoji(name))+'</b> <i class="wp-u">'+_wpEsc(ppNoEmoji(unit))+'</i></span>';
}
function _wpHwHtml(x,ui){
  return '<div class="wp-ln wp-hwl" data-kind="'+x.kind+'"><i class="wp-box"></i><span class="wp-lt">'+_wpNameUnit(x.name,x.unit,x.text,x.k,ui)+'</span>'+_wpX(x.k,ui)+'</div>';
}
// 수업 줄 — '교재 · 단원' 이면 교재와 단원(회색)으로
function _wpLesHtml(x,ui){
  const i=String(x.text||'').indexOf(' · ');
  let body;
  if(ui)body=_wpTxt(x.k,x.text,ui);
  else if(i>0)body='<span class="wp-t">'+_wpEsc(ppNoEmoji(x.text.slice(0,i)))+' <i class="wp-u">'+_wpEsc(ppNoEmoji(x.text.slice(i+3)))+'</i></span>';
  else body=_wpTxt(x.k,x.text,false);
  return '<div class="wp-ln wp-lesl">'+body+_wpX(x.k,ui)+'</div>';
}
function _wpPer(a,b){return ppKoDate(a)+'부터 '+ppKoDate(b)+'까지';}
function _wpFootTxt(m){return WP_ACAD+' 주간 플래너 '+ppKoDate(m.from,false)+' ~ '+ppKoDate(m.to,false);}
// 이름 줄 — 모두 HTML 조각 (글 자리는 ppPT 가 만든다)
function _wpWho(smallH,titleH,right,emH){
  return '<div class="who wp-who"><h1 class="wp-h1"><span class="wp-per">'+smallH+'</span>'+titleH+'</h1>'
    +((right||emH)?'<p>'+_wpEsc(right||'')+(emH?'<b>'+emH+'</b>':'')+'</p>':'')+'</div>';
}
function _wpO(m,ui){return {ui:!!ui,sheet:m.pt||{}};}
function _wpFrontPages(m,o,ui){
  const p=_WP.p;
  const cols=(p.les?1:0)+(p.hw?1:0);
  const hwN=m.days.reduce((n,d)=>n+d.hw.length+d.add.length,0)+m.carry.length+m.seq.reduce((n,g)=>n+g.items.length,0);
  const O=_wpO(m,ui),P=(k,v)=>ppPT(k,v,O),per={시작:ppKoDate(m.from),끝:ppKoDate(m.to)};
  const head=ppPaperHead('',Object.assign({dk:'wp.doc'},O))+_wpWho(P('wp.per',per),P('wp.title',{이름:m.callName}),m.cls,p.hw?P('wp.hwN',{n:hwN}):'');
  const groups=(m.carry.length?'<div class="wp-grp"><div class="wp-grp-h">지난주에 남은 것</div>'+m.carry.map(x=>_wpHwHtml(Object.assign({},x,{name:x.text,unit:''}),ui)).join('')+'</div>':'')
    +m.seq.map(g=>'<div class="wp-grp wp-seqg"><div class="wp-grp-h">'+_wpEsc(g.name)+' — 순서대로 하나씩</div><div class="wp-seq">'
      +g.items.map(x=>'<span class="wp-chip wp-ln" data-kind="seq"><i class="wp-box"></i>'+_wpTxt(x.k,x.text,ui)+_wpX(x.k,ui)+'</span>').join('')+'</div></div>').join('');
  const sm=(k,cls)=>{const t=ppPaperT(k,null,O.sheet);return (t||ui)?'<small'+(cls?' class="'+cls+'"':'')+'>'+P(k)+'</small>':'';};
  const thead='<thead><tr><th class="wp-c1">'+P('wp.th1')+'</th>'+(p.les?'<th class="wp-c2">'+P('wp.th2')+sm('wp.th2s','wp-may')+'</th>':'')
    +(p.hw?'<th class="wp-c3">'+P('wp.th3')+sm('wp.th3s')+'</th>':'')+'</tr></thead>';
  const row=d=>{
    const noCls=!d.les.length&&(!d.isDay||d.off);
    const lesC=noCls?'<div class="wp-ln wp-no">'+P('wp.noCls')+'</div>':d.les.map(x=>_wpLesHtml(x,ui)).join('');
    const hwC=d.hw.map(x=>_wpHwHtml(x,ui)).join('')+d.add.map(x=>_wpHwHtml(Object.assign({},x,{name:x.text,unit:''}),ui)).join('')
      +(p.blank?'<div class="wp-ln wp-blank"><i class="wp-box"></i><span class="wp-wl"></span></div>':'');
    return '<tr class="wp-day'+(d.isDay&&!d.off?' wp-cls':'')+'" data-ds="'+d.ds+'"><td class="wp-c1"><span class="wp-dw">'+d.dk+'</span><span class="wp-dd">'+_wpEsc(ppKoDate(d.ds,false))+'</span>'
      +(d.tm?'<span class="wp-tm">수업 '+_wpEsc(d.tm)+'</span>':'')
      +(ui&&p.hw?'<button type="button" class="wp-add" data-add="'+d.ds+'" aria-label="'+d.md+' 줄 더하기" title="이 날 줄 더하기">+</button>':'')+'</td>'
      +(p.les?'<td class="wp-c2">'+lesC+'</td>':'')+(p.hw?'<td class="wp-c3">'+hwC+'</td>':'')+'</tr>';
  };
  const dows=[];m.dates.forEach(ds=>{const k=_wpDowOf(ds);if(dows.indexOf(k)<0)dows.push(k);});
  const sign=(p.circle||p.parent)?'<div class="wp-ft">'+(p.circle?'<span class="wp-circ"><span class="wp-ft-l">'+P('wp.circle')+'</span>'+dows.map(k=>'<i class="wp-cd">'+k+'</i>').join('')+'</span>':'<span></span>')
    +(p.parent?'<span class="wp-par">'+P('wp.parent')+' <u class="wp-sign"></u></span>':'')+'</div>':'';
  const foot=ppPaperFoot('',Object.assign({fk:'wp.foot',vals:{시작:ppKoDate(m.from,false),끝:ppKoDate(m.to,false)}},O));
  const table=rows=>cols?'<table class="wp-tbl wp-cols'+cols+'">'+thead+'<tbody>'+rows.map(row).join('')+'</tbody></table>':'';
  const sty=' style="font-size:'+o.fs+'pt;--wp-lh:'+o.lh+'"';
  const sec=(cls,inner)=>'<section class="wp-sheet pp-paper '+cls+'"'+sty+'><div class="wp-in">'+inner+'</div></section>';
  if(!o.split)return [sec('wp-front',head+groups+table(m.days)+sign+foot)];
  const half=Math.ceil(m.days.length/2);
  return [sec('wp-front',head+groups+table(m.days.slice(0,half))+foot),
    sec('wp-front wp-front2',ppPaperHead('',Object.assign({dk:'wp.doc'},O))+_wpWho(P('wp.per',per),P('wp.title',{이름:m.callName})+' (이어서)',m.cls,'')+table(m.days.slice(half))+sign+foot)];
}
function _wpBackPage(m,o,ui){
  const b=m.back;if(!b)return '';
  const p=_WP.p;
  const O=_wpO(m,ui),P=(k,v)=>ppPT(k,v,O);
  // 묶음 제목 · 작은 글 — HTML 조각 (작은 글이 비면 미리 보기에서만 빈 칸으로 남는다)
  const smH=(k,v)=>{const t=ppPaperT(k,v,O.sheet);return (t||ui)?P(k,v):'';};
  const sec=(tH,smallH,body)=>'<div class="wp-sec"><h2 class="wp-h2">'+tH+(smallH?'<small>'+smallH+'</small>':'')+'</h2>'+body+'</div>';
  let h=ppPaperHead('',Object.assign({dk:'wp.bdoc'},O))+_wpWho(P('wp.bper',{시작:ppKoDate(b.from),끝:ppKoDate(b.to)}),P('wp.btitle',{이름:m.callName}),m.cls,'');
  if(p.bNums)h+='<div class="nums wp-nums">'+b.nums.map(n=>'<div class="wp-num"><b class="wp-num-v" data-pv="1">'+_wpEsc(n.v)+(n.u?'<small>'+_wpEsc(n.u)+'</small>':'')+'</b><span class="wp-num-l">'+P(n.lk)+'</span>'+((n.s||ui)?'<em class="wp-num-s">'+P(n.sk,n.sv)+'</em>':'')+'</div>').join('')+'</div>';
  if(p.bLearn)h+=sec(P('wp.h1'),'',b.learn.length?'<div class="wp-rows">'+b.learn.map(x=>'<div class="wp-row"><time>'+_wpEsc(_wpDot(x.date))+'</time><div class="wp-ln">'+_wpTxt(x.k,x.text,ui)+_wpX(x.k,ui)+'</div></div>').join('')+'</div>':'<div class="wp-ln wp-mute">이 기간 수업 기록이 없어요</div>');
  if(p.bHw){
    const sm=b.hwT?smH('wp.h2s',{시작:ppKoDate(b.hwFrom),끝:ppKoDate(b.hwTo)}):'';
    const body=b.hwRows.length?'<div class="wp-rows">'+b.hwRows.map(x=>'<div class="wp-row"><time>'+_wpEsc(x.cnt)+'</time><div class="wp-ln">'
        +(ui?_wpTxt(x.k,x.text,ui):(x.text===x.name+(x.miss?' '+x.miss:'')&&x.miss?'<span class="wp-t">'+_wpEsc(ppNoEmoji(x.name))+' <i class="wp-u">'+_wpEsc(x.miss)+'</i></span>':_wpTxt(x.k,x.text,false)))
        +_wpX(x.k,ui)+'</div></div>').join('')+'</div>'
      :'<div class="wp-ln wp-mute">낸 숙제가 없어요</div>';
    h+=sec(P('wp.h2'),sm,body+((b.hwTipV&&(b.hwTip||ui))?'<p class="tip wp-tip">'+P('wp.hwTip',b.hwTipV)+'</p>':''));
  }
  if(b.books.length)h+=sec(P('wp.h3'),smH('wp.h3s',{n:b.books.length}),'<div class="wp-bks'+(b.books.length>20?' wp-many':'')+'">'
    +b.books.map(x=>'<span>'+_wpEsc(ppNoEmoji(x.title))+(x.n>1?'<small>'+x.n+'회</small>':'')+'</span>').join('')+'</div>');
  if(p.bCmt&&(ui||String(b.cmt.text||'').trim()))h+=sec('선생님 한마디','','<div class="wp-memo"><div class="wp-ln wp-cmt">'+_wpTxt(b.cmt.k,b.cmt.text,ui,'wp-cmt-t')+'</div></div>');
  if(p.bNote&&b.notes.length)h+=sec(P('wp.h4'),'','<div class="wp-memo">'+b.notes.map(x=>'<div class="wp-ln">'+_wpTxt(x.k,x.text,ui)+_wpX(x.k,ui)+'</div>').join('')+'</div>');
  const memo=o.memo==null?3:o.memo;
  h+=sec(P('wp.h5'),smH('wp.h5s'),'<div class="wp-write">'+'<i></i>'.repeat(memo)+'</div>');
  h+=ppPaperFoot('',Object.assign({fk:'wp.foot',vals:{시작:ppKoDate(m.from,false),끝:ppKoDate(m.to,false)}},O));
  return '<section class="wp-sheet pp-paper wp-back" style="font-size:'+o.fs+'pt;--wp-lh:'+o.lh+'"><div class="wp-in">'+h+'</div></section>';
}
function _wpDot(ds){if(!ds)return '';return Number(ds.slice(5,7))+'. '+Number(ds.slice(8,10))+'. '+_wpDowOf(ds);}

// ── 한 쪽 맞춤 — 글자(11pt → 9pt)와 줄 간격을 줄이고, 그래도 넘치면 앞면을 두 쪽으로 ──
const WP_SIZES={n:[11,10.5,10,9.5,9],l:[13,12,11,10,9]};
function _wpLh(fs){return fs>=12?1.4:fs>=10.5?1.35:fs>=10?1.28:1.2;}
function _wpMeasureBox(){
  let el=document.getElementById('wp-measure');
  if(!el){el=document.createElement('div');el.id='wp-measure';el.className='wp-paper';el.setAttribute('aria-hidden','true');
    el.style.cssText='position:absolute;left:-10000px;top:0;visibility:hidden;pointer-events:none;';document.body.appendChild(el);}
  return el;
}
function _wpOver(html){
  const box=_wpMeasureBox();box.innerHTML=html;
  const ins=[...box.querySelectorAll('.wp-in')];
  const lim=WP_PAGE_H*WP_MM+0.5;
  const r=ins.every(x=>x.offsetHeight<=lim);
  box.innerHTML='';
  return !r;
}
function _wpFit(m){
  const sizes=WP_SIZES[_WP.p.size==='l'?'l':'n'];
  let front=null,back=null;
  for(const split of [false,true]){
    for(const fs of sizes){
      const o={fs,lh:_wpLh(fs),split};
      if(!_wpOver(_wpFrontPages(m,o,false).join(''))){front=o;break;}
    }
    if(front)break;
  }
  if(!front)front={fs:sizes[sizes.length-1],lh:_wpLh(sizes[sizes.length-1]),split:true,over:true};
  if(m.back){
    // 자리가 모자라면 '선생님께 전할 말' 줄(3 → 0)부터 줄이고, 그 다음 글자
    outer:for(const fs of sizes){for(const memo of [3,2,1,0]){const o={fs,lh:_wpLh(fs),memo};if(!_wpOver(_wpBackPage(m,o,false))){back=o;break outer;}}}
    if(!back)back={fs:sizes[sizes.length-1],lh:_wpLh(sizes[sizes.length-1]),memo:0,over:true};
  }
  return {front,back};
}

// ── 창 ──
function wpOpen(classId,sid){
  if(typeof ppSandbox==='function'&&ppSandbox())return;
  try{if(typeof plMenuClose==='function')plMenuClose();}catch(e){}
  let c=classId?DB.classes().find(x=>x.id===classId):null;
  if(!c&&sid)c=_wpClasses().find(x=>(x.studentIds||[]).includes(sid));
  if(!c)c=_wpClasses().find(x=>_wpStusOf(x).length)||null;
  if(!c){toast('클래스를 먼저 만들어 주세요');return;}
  const p=_wpPrefs();
  if(sid)p.pick=sid;
  else if(p.pick!=='all'&&!_wpStusOf(c).some(s=>s.id===p.pick))p.pick='all';
  _WP={classId:c.id,p,from:_wpFromOf(p.start),tab:'front',view:'',edits:{},_plan:{},fit:{}};
  _wpCss();
  let el=document.getElementById('m-wp');
  if(!el){
    el=document.createElement('div');el.id='m-wp';el.className='mo';
    el.innerHTML='<div class="mdl wp-mdl" role="dialog" aria-modal="true" aria-labelledby="wp-title"><div class="mh"><div class="mt" id="wp-title">주간 플래너</div>'
      +'<button type="button" class="btn bo wp-ckbtn" onclick="wpCheckOpen(_WP&&_WP.classId)">지난 플래너 체크 입력</button>'
      +'<button class="bx" onclick="closeM(\'m-wp\')" aria-label="닫기" title="닫기">×</button></div><div id="wp-body"></div></div>';
    el.addEventListener('keydown',e=>{
      const t=e.target||{};
      if(e.key!=='Enter'||t.isContentEditable||/^(BUTTON|SELECT|TEXTAREA|A)$/.test(t.tagName||''))return;
      e.preventDefault();wpPrint();
    });
    // 미리 보기 안에서 고치기 — 글은 입력하는 대로 남기고, 줄 빼기·더하기는 다시 그린다
    el.addEventListener('input',e=>{
      const t=e.target;if(!t||!t.dataset||!t.dataset.k||!_WP)return;
      const sid=_WP.view;const E=_wpEdits(sid);const k=t.dataset.k;
      const txt=t.innerText.replace(/\s+/g,' ').trim();
      if(k.startsWith('A|')){const id=k.slice(2);Object.values(E.add).forEach(arr=>(arr||[]).forEach(a=>{if(a.id===id)a.text=txt;}));}
      else E.txt[k]=txt;
      _wpEditsSave(sid);
    });
    el.addEventListener('focusout',e=>{
      const t=e.target;
      // 정해진 글 — 이번 장만으로 두고 [이번 장만] [앞으로 계속] [되돌리기] (feat/paper-edit)
      if(t&&t.dataset&&t.dataset.pk&&_WP&&typeof ppeFixedDone==='function'){
        const sid=_WP.view;const E=_wpEdits(sid);
        ppeFixedDone(t,{sheet:E.pt,save:()=>_wpEditsSave(sid),repaint:()=>wpPaint(true)});return;
      }
      if(t&&t.dataset&&t.dataset.k&&_WP)setTimeout(()=>{if(!document.activeElement||!document.activeElement.isContentEditable)wpPaint(true);},0);});
    el.addEventListener('keydown',e=>{const t=e.target;if(t&&t.isContentEditable&&e.key==='Enter'){e.preventDefault();t.blur();}},true);
    el.addEventListener('click',e=>{
      if(e.target.closest&&e.target.closest('#wp-view [data-pv]')&&typeof ppeValueTip==='function'){ppeValueTip();return;}
      const x=e.target.closest&&e.target.closest('[data-x]');
      if(x&&_WP){const sid=_WP.view,E=_wpEdits(sid),k=x.dataset.x;
        if(k.startsWith('A|')){const id=k.slice(2);Object.keys(E.add).forEach(d=>{E.add[d]=(E.add[d]||[]).filter(a=>a.id!==id);});}
        else E.del[k]=1;
        _wpEditsSave(sid);wpPaint(true);return;}
      const a=e.target.closest&&e.target.closest('[data-add]');
      if(a&&_WP){const sid=_WP.view,E=_wpEdits(sid),ds=a.dataset.add,id=uid();
        (E.add[ds]=E.add[ds]||[]).push({id,text:'새 줄'});_wpEditsSave(sid);wpPaint(true);
        const t=document.querySelector('#wp-view [data-k="A|'+id+'"]');if(t){t.focus();try{document.getSelection().selectAllChildren(t);}catch(x2){}}
      }
    });
    document.body.appendChild(el);
  }
  wpPaint();
  openM('m-wp');
  _wpZoom();requestAnimationFrame(_wpZoom);
}
function _wpSet(k,v){
  if(!_WP)return;
  if(k==='from'){_WP.from=v||_wpFromOf('tomorrow');_WP.p.start='date';}
  else if(k==='quick'){_WP.p.start=v;_WP.from=_wpFromOf(v);if(v!=='tomorrow')_WP.p.len=7;}
  else if(k==='classId'){_WP.classId=v;_WP.p.pick='all';_WP.view='';}
  else _WP.p[k]=v;
  if(k==='pick')_WP.view='';
  _WP._plan={};
  _wpSavePrefs();wpPaint();
}
function wpReset(){
  if(!_WP)return;
  const sid=_WP.view;const k=_wpDraftKey(sid);
  _WP.edits[k]={txt:{},del:{},add:{},reset:true};
  try{localStorage.removeItem(k);}catch(e){}
  wpPaint();toast('처음 값으로 돌렸어요');
}
function wpPaint(keepScroll){
  const el=document.getElementById('wp-body');if(!el||!_WP)return;
  const c=_wpCls();const p=_WP.p;
  const stus=_wpStusOf(c);
  const sids=_wpSids();
  if(!_WP.view||sids.indexOf(_WP.view)<0)_WP.view=sids[0]||'';
  const hasRun=_wpRunSet(c).size>0||(_cache.assignments||[]).some(a=>a&&!a._deleted&&a.flex&&sids.indexOf(a.sid)>=0);
  const chk=(k,l)=>'<label class="wp-opt"><input type="checkbox"'+(p[k]?' checked':'')+' onchange="_wpSet(\''+k+'\',this.checked)"> '+l+'</label>';
  const seg=(k,opts)=>'<div class="wp-seg" role="group">'+opts.map(([v,l])=>'<button type="button" class="wp-sg'+(p[k]===v?' on':'')+'" aria-pressed="'+(p[k]===v)+'" onclick="_wpSet(\''+k+'\','+(typeof v==='number'?v:'\''+v+'\'')+')">'+l+'</button>').join('')+'</div>';
  const cls=_wpClasses().filter(x=>_wpStusOf(x).length);
  const side='<div class="wp-side">'
    +(cls.length>1?'<div class="wp-f"><div class="wp-fl">반</div><select class="wp-sel" onchange="_wpSet(\'classId\',this.value)">'+cls.map(x=>'<option value="'+x.id+'"'+(x.id===_WP.classId?' selected':'')+'>'+escAttr(x.name||'반')+'</option>').join('')+'</select></div>':'')
    +(stus.length>1?'<div class="wp-f"><div class="wp-fl">학생</div><select class="wp-sel" onchange="_wpSet(\'pick\',this.value)"><option value="all"'+(sids.length>1?' selected':'')+'>전원 — 학생마다 한 장 ('+stus.length+'명)</option>'
      +stus.map(s=>'<option value="'+s.id+'"'+(sids.length===1&&sids[0]===s.id?' selected':'')+'>'+escAttr(s.name)+'</option>').join('')+'</select></div>':'')
    +'<div class="wp-f"><div class="wp-fl">기간</div><div class="wp-row"><input type="date" class="wp-date" value="'+_WP.from+'" onchange="_wpSet(\'from\',this.value)" aria-label="시작 날짜">'
      +seg('len',[[7,'7일'],[14,'14일']])+'</div>'
      +'<div class="wp-row"><button type="button" class="btn bo wp-q" onclick="_wpSet(\'quick\',\'tomorrow\')">내일부터</button><button type="button" class="btn bo wp-q" onclick="_wpSet(\'quick\',\'thisweek\')">이번 주 월~일</button><button type="button" class="btn bo wp-q" onclick="_wpSet(\'quick\',\'nextweek\')">다음 주 월~일</button></div></div>'
    +'<div class="wp-f"><div class="wp-fl">앞면에 넣을 것</div>'+chk('les','수업에서 할 것')+chk('hw','숙제')+chk('blank','날마다 빈 줄 하나')+chk('circle',"'다 한 날에 동그라미' 줄")+chk('parent','부모님 확인 칸')+'</div>'
    +(hasRun?'<div class="wp-f"><div class="wp-fl">숙제로 도는 교재</div>'+seg('hwMode',[['date','날짜별'],['seq','순서 체크']])+'</div>':'')
    +'<div class="wp-f"><div class="wp-fl">뒷면 — 지난주 돌아보기</div>'+chk('back','뒷면 넣기')
      +(p.back?'<div class="wp-sub">'+chk('bNums','숫자 줄')+chk('bLearn','배운 것')+chk('bHw','숙제')+chk('bCmt','선생님 한마디')+chk('bNote','알림')+'</div>':'')+'</div>'
    +'<div class="wp-f"><div class="wp-fl">글자 크기</div>'+seg('size',[['n','보통'],['l','크게']])+'</div>'
    +'</div>';
  let view='',note='';
  if(!_WP.view){view='<div class="wp-empty">이 반에 학생이 없어요</div>';}
  else{
    const m=_wpModel(_WP.view);
    const f=_WP.fit[_WP.view]=_wpFit(m);
    if(f.front.split)note='앞면이 두 쪽이에요'+(f.front.over?' — 그래도 넘쳐요. 줄을 빼 주세요':'');
    if(f.back&&f.back.over)note=[note,'한 쪽을 넘어요 — 지난주 돌아보기의 글을 줄여 주세요'].filter(Boolean).join(' · ');
    {const ne=(typeof ppeCount==='function')?ppeCount(m.pt):0;if(ne)note=[note,'고친 정해진 글 '+ne+'곳'].filter(Boolean).join(' · ');}
    const pages=_WP.tab==='back'&&m.back?[_wpBackPage(m,f.back,true)]:_wpFrontPages(m,f.front,true);
    const fsNote=(_WP.tab==='back'&&m.back?f.back.fs:f.front.fs);
    view='<div class="wp-zoom">'+pages.join('')+'</div>';
    note=[note,fsNote<WP_SIZES[p.size==='l'?'l':'n'][0]?('글자를 '+fsNote+'pt 로 줄여 한 쪽에 맞췄어요'):''].filter(Boolean).join(' · ');
  }
  const vs=sids.length>1?'<select class="wp-sel wp-vsel" aria-label="미리 볼 학생" onchange="_WP.view=this.value;wpPaint()">'+sids.map(id=>{const s=DB.stus().find(x=>x.id===id)||{};return '<option value="'+id+'"'+(id===_WP.view?' selected':'')+'>'+escAttr(s.name||'')+' 미리 보기</option>';}).join('')+'</select>':'';
  const _sg=document.querySelector('#m-wp .wp-grid');const scroll=keepScroll&&_sg?_sg.scrollTop:0;
  el.innerHTML='<div class="wp-grid">'+side+'<div class="wp-main">'
    +'<div class="wp-tabs"><div class="wp-seg" role="tablist"><button type="button" role="tab" class="wp-sg'+(_WP.tab==='front'?' on':'')+'" aria-selected="'+(_WP.tab==='front')+'" onclick="_WP.tab=\'front\';wpPaint()">앞면 · 이번 주 할 일</button>'
    +(p.back?'<button type="button" role="tab" class="wp-sg'+(_WP.tab==='back'?' on':'')+'" aria-selected="'+(_WP.tab==='back')+'" onclick="_WP.tab=\'back\';wpPaint()">뒷면 · 지난주 돌아보기</button>':'')+'</div>'+vs+'</div>'
    +'<div class="wp-note" id="wp-note" role="status">'+_wpEsc(note)+'</div>'
    +'<div class="wp-view wp-paper" id="wp-view">'+view+'</div>'
    +'<div class="wp-hint">글을 눌러 바로 고쳐요 · 날짜 옆 + 로 줄 더하기 · 줄 끝 × 로 빼기 — 이 플래너에만 남고 앱의 숙제·진도는 그대로예요 · 제목 · 표 머리 같은 정해진 글은 고친 뒤 [앞으로 계속] 을 누르면 다음 종이에도</div>'
    +'</div></div>'
    +'<div class="wp-foot"><button type="button" class="btn bo" onclick="wpReset()">처음 값으로</button><span class="wp-sp"></span>'
    +'<button type="button" class="btn bo" onclick="closeM(\'m-wp\')">닫기</button><button type="button" class="btn bt wp-print" onclick="wpPrint()">인쇄</button></div>';
  if(_WP.tab==='back'&&!p.back)_WP.tab='front';
  _wpZoom();
  if(scroll){const g=document.querySelector('#m-wp .wp-grid');if(g)g.scrollTop=scroll;}
}
// 미리 보기를 창 폭에 맞게 줄인다 (A4 210mm)
function _wpZoom(){
  const v=document.getElementById('wp-view'),z=v&&v.querySelector('.wp-zoom');if(!z)return;
  const w=v.clientWidth-2;const pw=210*WP_MM;
  if(w<50)return;                                   // 창이 아직 안 열렸다 — 열린 뒤 다시 잰다
  z.style.zoom=String(Math.min(1,Math.max(.3,w/pw)));
}
window.addEventListener('resize',()=>{if(_WP&&document.getElementById('m-wp')?.classList.contains('open'))_wpZoom();});

// ── 인쇄 ──
function _wpSheets(){
  const out=[];
  _wpSids().forEach(sid=>{
    const m=_wpModel(sid);const f=_wpFit(m);
    out.push({sid,m,f,pages:_wpFrontPages(m,f.front,false).concat(m.back?[_wpBackPage(m,f.back,false)]:[])});
  });
  return out;
}
function wpPrintHtml(sheets){
  sheets=sheets||_wpSheets();
  const pages=[];sheets.forEach(s=>s.pages.forEach(pg=>pages.push(pg)));
  const body=pages.map((pg,i)=>i?pg.replace('<section class="wp-sheet','<section class="wp-sheet wp-brk'):pg).join('');
  return '<!doctype html><html lang="ko"><head>'+ppPaperDocHead('주간 플래너',WP_SHEET_CSS
    +'@page{size:A4 portrait;margin:12mm}body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    +'@media print{.wp-sheet{width:auto;min-height:0;height:auto;padding:0;margin:0;border:0}}'
    +'.wp-brk{break-before:page;page-break-before:always}'
    +'@media screen{body{background:#F1EFEA;padding:12px}.wp-sheet{margin:0 auto 12px}}')
    +'</head><body class="wp-paper">'+body+'</body></html>';
}
async function wpPrint(){
  if(!_WP)return;
  const sheets=_wpSheets();
  if(!sheets.length){toast('뽑을 학생이 없어요');return;}
  const html=wpPrintHtml(sheets);
  const w=window.open('','_blank');
  if(!w){toast('팝업이 막혔어요 — 이 사이트의 팝업을 허용해 주세요');return;}
  w.document.open();w.document.write(html);w.document.close();
  ppPaperPrint(w);   // 글꼴이 다 온 뒤에 인쇄 (3초까지)
  await _wpSaveLogs(sheets);
}
// 뽑은 것을 남긴다 — logs 에 학생마다 한 줄 (같은 기간이면 그 줄을 고친다) · 최근 12개만
function _wpLinesOf(m){
  const L=[];
  const put=(x,extra)=>L.push(Object.assign({k:x.k,date:x.date||'',text:x.text,kind:x.kind},x.hw?{hw:x.hw}:{},x.added?{added:true}:{},x.auto?{auto:true}:{},extra||{}));
  m.carry.forEach(x=>put(x,{kind:'carry'}));
  m.seq.forEach(g=>g.items.forEach(x=>put(x,{group:g.name})));
  m.days.forEach(d=>{d.les.forEach(x=>put(x));d.hw.forEach(x=>put(x));d.add.forEach(x=>put(x));});
  return L;
}
async function _wpSaveLogs(sheets){
  if(typeof ppSandbox==='function'&&ppSandbox())return;
  _cache.logs=_cache.logs||[];
  for(const sh of sheets){
    const m=sh.m;const old=_wpLogOf(sh.sid,m.from,m.to);
    const E=_wpEdits(sh.sid);
    const row=Object.assign({},old||{},{id:old?old.id:('wp'+uid()),type:'planner',sid:sh.sid,classId:_WP.classId,from:m.from,to:m.to,
      date:ppToday(),printedAt:new Date().toISOString(),hwMode:_WP.p.hwMode,lines:_wpLinesOf(m),
      back:m.back?{hwFrom:m.back.hwFrom,hwTo:m.back.hwTo}:null,
      edits:_wpEditsEmpty(E)?null:{txt:E.txt,del:E.del,add:E.add,pt:E.pt}});
    // 다시 뽑아도 체크 입력한 것은 그대로 — 손으로 더한 줄의 체크·[다음 주로] 를 옮긴다
    if(old&&Array.isArray(old.lines))row.lines.forEach(x=>{const o=old.lines.find(y=>y.k===x.k);if(o){if(o.checked)x.checked=true;if(o.carry)x.carry=true;}});
    try{await supaUpsert('logs',row.id,row,sh.sid);}
    catch(e){console.error('wp log:',e);toast('플래너 기록 저장 실패 — 네트워크를 확인해 주세요');continue;}
    const i=_cache.logs.findIndex(l=>l.id===row.id);if(i>=0)_cache.logs[i]=row;else _cache.logs.unshift(row);
    try{localStorage.removeItem(_wpDraftKey(sh.sid));}catch(e){}
    const mine=ppLive(_cache.logs).filter(l=>l.type==='planner'&&l.sid===sh.sid).sort((a,b)=>String(b.from).localeCompare(String(a.from)));
    for(const x of mine.slice(WP_KEEP)){try{await supaTrash('logs',_cache.logs,x.id);}catch(e){console.warn('wp trim:',e);}}
  }
  toast('주간 플래너를 뽑았어요 — 아이가 가져오면 [지난 플래너 체크 입력]');
  try{if(typeof renderDash==='function'&&document.getElementById('dash-today'))renderDash();}catch(e){}
}

// ── 대시보드 ── 그 주의 마지막 수업 날 · 지난 플래너 체크
function _wpLastClassDay(c,ds){
  const mon=_wpMonday(ds);let last='';
  for(let i=0;i<7;i++){const x=_wpAdd(mon,i),k=_wpDowOf(x);
    if(((c.days||[]).includes(k)||(c.extraDates||[]).includes(x))&&!(c.skipDates||[]).includes(x))last=x;}
  return last===ds;
}
function wpDueToday(todayStr){
  if(typeof ppSandbox==='function'&&ppSandbox())return [];
  const t=todayStr||ppToday();
  return _wpClasses().filter(c=>_wpStusOf(c).length&&_wpLastClassDay(c,t)).filter(c=>{
    const sids=_wpStusOf(c).map(s=>s.id);
    return !ppLive(_cache.logs||[]).some(l=>l&&l.type==='planner'&&sids.indexOf(l.sid)>=0&&l.from>t);   // 그 주 것을 이미 뽑았다
  });
}
function wpCheckDue(todayStr){
  if(typeof ppSandbox==='function'&&ppSandbox())return [];
  const t=todayStr||ppToday();
  return ppLive(_cache.logs||[]).filter(l=>l&&l.type==='planner'&&!l.checkedAt&&l.to<=t)
    .sort((a,b)=>String(b.from).localeCompare(String(a.from)));
}

// ── 체크 입력 — 아이가 가져온 종이를 보고 네모를 누른다 ──
function wpCheckOpen(classId,logId){
  if(typeof ppSandbox==='function'&&ppSandbox())return;
  const t=ppToday();
  const c=classId?DB.classes().find(x=>x.id===classId):null;
  const sids=c?_wpStusOf(c).map(s=>s.id):null;
  const list=ppLive(_cache.logs||[]).filter(l=>l&&l.type==='planner'&&l.from<=t&&(!sids||sids.indexOf(l.sid)>=0))
    .sort((a,b)=>(a.checkedAt?1:0)-(b.checkedAt?1:0)||String(b.from).localeCompare(String(a.from)));
  if(!list.length){toast('체크를 입력할 지난 플래너가 없어요 — 먼저 인쇄해 주세요');return;}
  const lg=(logId&&list.find(l=>l.id===logId))||list[0];
  _wpCss();
  _WPC={list:list.map(l=>l.id),id:lg.id,pend:{},carry:{},parentOk:!!lg.parentOk};
  let el=document.getElementById('m-wpck');
  if(!el){
    el=document.createElement('div');el.id='m-wpck';el.className='mo';
    el.innerHTML='<div class="mdl wpc-mdl" role="dialog" aria-modal="true" aria-labelledby="wpc-title"><div class="mh"><div class="mt" id="wpc-title">지난 플래너 체크 입력</div>'
      +'<button class="bx" onclick="closeM(\'m-wpck\')" aria-label="닫기" title="닫기">×</button></div><div id="wpc-body"></div></div>';
    document.body.appendChild(el);
  }
  wpCheckPaint();
  openM('m-wpck');
}
function _wpcLog(){return _WPC?(_cache.logs||[]).find(l=>l.id===_WPC.id):null;}
function _wpcOn(x){return Object.prototype.hasOwnProperty.call(_WPC.pend,x.k)?_WPC.pend[x.k]:_wpLineDone(x);}
function _wpcCarry(x){return Object.prototype.hasOwnProperty.call(_WPC.carry,x.k)?_WPC.carry[x.k]:!!x.carry;}
function wpCheckPaint(){
  const el=document.getElementById('wpc-body');const lg=_wpcLog();if(!el||!lg)return;
  const s=DB.stus().find(x=>x.id===lg.sid)||{};
  const lines=(lg.lines||[]).filter(x=>x.kind!=='les');
  const row=x=>{
    const on=_wpcOn(x),cr=_wpcCarry(x);
    return '<div class="wpc-row'+(on?' on':'')+'" data-k="'+_wpEsc(x.k)+'">'
      +'<button type="button" class="wpc-ck" role="checkbox" aria-checked="'+on+'" aria-label="'+_wpEsc(x.text)+' 했음" onclick="wpCheckTog(\''+escJsA(x.k)+'\')"><i class="wp-box'+(on?' on':'')+'"></i></button>'
      +'<span class="wpc-t">'+_wpEsc(x.text)+'</span>'
      +(x.auto?'<span class="wpc-auto" title="클래스5·리딩앤에서 저절로 들어온 값이에요 — 눌러서 바꿀 수는 있어요">자동</span>':'')
      +(x.added?'<span class="wpc-auto">손으로 더한 줄</span>':'')
      +(!on?'<button type="button" class="btn bo wpc-next'+(cr?' on':'')+'" aria-pressed="'+cr+'" onclick="wpCheckCarry(\''+escJsA(x.k)+'\')">'+(cr?'다음 주로 보냄':'다음 주로')+'</button>':'')
      +'</div>';
  };
  const grp={},order=[];
  lines.forEach(x=>{const g=x.kind==='carry'?'지난주에 남은 것':x.group?(x.group+' — 순서대로'):(x.date?(_wpMD(x.date)+'('+_wpDowOf(x.date)+')'):'');
    if(!grp[g]){grp[g]=[];order.push(g);}grp[g].push(x);});
  const others=_WPC.list.map(id=>(_cache.logs||[]).find(l=>l.id===id)).filter(Boolean);
  el.innerHTML=(others.length>1?'<select class="wp-sel wpc-pick" aria-label="플래너 고르기" onchange="_WPC.id=this.value;_WPC.pend={};_WPC.carry={};_WPC.parentOk=!!(_wpcLog()||{}).parentOk;wpCheckPaint()">'
      +others.map(l=>{const st=DB.stus().find(x=>x.id===l.sid)||{};return '<option value="'+l.id+'"'+(l.id===lg.id?' selected':'')+'>'+escAttr(st.name||'')+' · '+_wpMD(l.from)+'~'+_wpMD(l.to)+(l.checkedAt?' (입력함)':'')+'</option>';}).join('')+'</select>':'')
    +'<div class="wpc-head">'+escAttr(s.name||'')+' · '+_wpMD(lg.from)+'('+_wpDowOf(lg.from)+') ~ '+_wpMD(lg.to)+'('+_wpDowOf(lg.to)+')'+(lg.checkedAt?' · 입력함':'')+'</div>'
    +'<div class="wpc-note">종이와 같은 순서예요. 한 줄을 누르면 그 날 숙제가 완료로 들어가요 · 클래스5·리딩앤은 이미 맞춰진 값이에요</div>'
    +(lines.length?order.map(g=>'<div class="wpc-g"><div class="wpc-gh">'+_wpEsc(g)+'</div>'+grp[g].map(row).join('')+'</div>').join(''):'<div class="wp-empty">체크할 줄이 없어요</div>')
    +'<label class="wp-opt wpc-par"><input type="checkbox"'+(_WPC.parentOk?' checked':'')+' onchange="_WPC.parentOk=this.checked"> 부모님 확인 받음</label>'
    +'<div class="wp-foot"><span class="wp-sp"></span><button type="button" class="btn bo" onclick="closeM(\'m-wpck\')">닫기</button><button type="button" class="btn bt" onclick="wpCheckSave()">저장</button></div>';
}
function wpCheckTog(k){
  const lg=_wpcLog();const x=lg&&(lg.lines||[]).find(y=>y.k===k);if(!x)return;
  const v=!_wpcOn(x);
  if(v===_wpLineDone(x))delete _WPC.pend[k];else _WPC.pend[k]=v;
  if(v)_WPC.carry[k]=false;
  wpCheckPaint();
}
function wpCheckCarry(k){
  const lg=_wpcLog();const x=lg&&(lg.lines||[]).find(y=>y.k===k);if(!x)return;
  _WPC.carry[k]=!_wpcCarry(x);
  wpCheckPaint();
}
async function wpCheckSave(){
  const lg=_wpcLog();if(!lg)return;
  if(typeof ppSandbox==='function'&&ppSandbox()){toast('체험 모드에서는 저장하지 않아요');return;}
  const changed=new Map();
  const asg=id=>(_cache.assignments||[]).find(a=>a.id===id);
  (lg.lines||[]).forEach(x=>{
    if(x.kind==='les')return;
    const want=_wpcOn(x);
    if(x.hw&&x.hw.aid){
      const a=asg(x.hw.aid);if(!a)return;
      if(want!==_wpLineDone(x)){
        if(x.hw.sched){const sc=(a.schedule||[]).find(s=>s.date===x.hw.date);if(!sc)return;
          if(want){sc.done=true;sc.doneBy='teacher';sc.doneAt=x.hw.date;if(sc.hwStatus==='defer'&&sc.deferWeek){delete sc.hwStatus;delete sc.deferWeek;delete sc.hwDeferTo;}}
          else{delete sc.done;delete sc.doneBy;delete sc.doneAt;}}
        else{if(want){a.completedAt=x.hw.date;a.completedBy='teacher';}else{delete a.completedAt;delete a.completedBy;}}
        changed.set(a.id,a);
      }
      const cr=!want&&_wpcCarry(x);
      if(cr!==!!x.carry){
        const o=x.hw.sched?(a.schedule||[]).find(s=>s.date===x.hw.date):a;
        if(o){
          if(cr){o.hwStatus='defer';o.deferWeek=true;o.hwDeferTo=_wpAdd(lg.to,1);}
          else if(o.hwStatus==='defer'&&o.deferWeek){delete o.hwStatus;delete o.deferWeek;delete o.hwDeferTo;}
          changed.set(a.id,a);
        }
      }
    }else x.checked=want;          // 손으로 더한 줄 — 플래너 기록에만
    x.carry=!want&&_wpcCarry(x);
    if(!x.carry)delete x.carry;
  });
  for(const a of changed.values()){
    try{await supaUpsert('assignments',a.id,a,a.sid);}
    catch(e){console.error('wp check:',e);toast('저장 실패 — 네트워크를 확인해 주세요');return;}
  }
  lg.checkedAt=new Date().toISOString();lg.parentOk=!!_WPC.parentOk;
  try{await supaUpsert('logs',lg.id,lg,lg.sid);}catch(e){console.error('wp check log:',e);}
  closeM('m-wpck');
  toast('체크를 옮겼어요'+(changed.size?' — 숙제 '+changed.size+'개':''));
  try{if(typeof renderDash==='function'&&document.getElementById('dash-today'))renderDash();}catch(e){}
}

// ── 종이 꼴 — 미리 보기와 인쇄가 함께 쓴다 (2026-12-07 feat/paper-brand — 직결영어 공통 틀 PP_PAPER_CSS 위에)
// 머리 · 이름 줄 · 숫자 띠 · 묶음 제목 · 꼬리는 공통 틀(pt). 표와 줄은 em — 한 쪽 맞춤이 글자 크기(11pt → 9pt)로 줄인다.
// 색은 공통 규칙: 메인 컬러는 표의 위 · 머리 · 아래 선과 머리 칸 글자 · 요일 · 동그라미 · 부모님 확인 밑줄에만. 체크 네모는 --ink.
const WP_SHEET_CSS=''
  +'.wp-paper .wp-sheet{box-sizing:border-box;width:210mm;min-height:297mm;padding:12mm;background:#fff;border:1px solid #D9D6CF;margin:0 0 12px;'
  +'font-weight:400;line-height:var(--wp-lh,1.35);text-align:left;}'
  +'.wp-paper .wp-sheet *{box-sizing:border-box;}'
  +'.wp-paper .wp-in{width:186mm;}'
  +'.wp-paper .wp-sheet .who{margin:9pt 0 7pt;}'+'.wp-paper .wp-sheet .who h1{font-size:19pt;}'
  +'.wp-paper .wp-tbl{width:100%;border-collapse:collapse;table-layout:fixed;}'
  +'.wp-paper .wp-tbl th{font-weight:600;font-size:.78em;color:var(--c);text-align:left;padding:.4em .55em;border-top:1px solid var(--c);border-bottom:1px solid var(--c);white-space:nowrap;}'
  +'.wp-paper .wp-tbl th small{font-weight:400;color:var(--mute);margin-left:4pt;}'
  +'.wp-paper .wp-tbl td{vertical-align:top;padding:.42em .55em;border-bottom:1px solid var(--line);}'
  +'.wp-paper .wp-tbl tbody tr:last-child td{border-bottom:1px solid var(--c);}'
  +'.wp-paper .wp-tbl .wp-c1{width:21mm;position:relative;}'
  +'.wp-paper .wp-cols2 .wp-c2{width:66mm;}'
  +'.wp-paper .wp-tbl td+td,.wp-paper .wp-tbl th+th{border-left:1px solid var(--line);}'
  +'.wp-paper .wp-tbl tr{break-inside:avoid;page-break-inside:avoid;}'
  +'.wp-paper .wp-dw{display:block;font-family:'+PP_PAPER_SERIF+';font-weight:600;font-size:1.36em;line-height:1.05;color:var(--c);}'
  +'.wp-paper .wp-dd{display:block;font-size:.82em;line-height:1.3;color:var(--sub);margin-top:1pt;}'
  +'.wp-paper .wp-tm{display:block;font-size:.78em;line-height:1.3;color:var(--ink);margin-top:1pt;}'
  +'.wp-paper .wp-ln{position:relative;display:flex;align-items:flex-start;gap:.5em;min-height:1.2em;line-height:var(--wp-lh,1.35);word-break:keep-all;overflow-wrap:anywhere;}'
  +'.wp-paper .wp-ln+.wp-ln{margin-top:.28em;}'
  +'.wp-paper .wp-lesl{font-size:.91em;}'
  +'.wp-paper .wp-lt{flex:1;min-width:0;}'
  +'.wp-paper .wp-t{outline:none;}'
  +'.wp-paper .wp-t b{font-weight:600;}'
  +'.wp-paper .wp-u{font-style:normal;font-weight:400;font-size:.86em;color:var(--sub);}'
  +'.wp-paper .wp-no{color:var(--mute);font-size:.82em;}'
  +'.wp-paper .wp-mute{color:var(--mute);}'
  +'.wp-paper .wp-box{flex:none;display:inline-block;width:1.25em;height:1.25em;border:1.2px solid var(--ink);margin-top:.05em;background:#fff;}'
  +'.wp-paper .wp-blank .wp-wl{flex:1;border-bottom:1px solid var(--line);height:1.25em;}'
  +'.wp-paper .wp-grp{margin:0 0 3mm;padding:0 0 2mm;border-bottom:1px solid var(--line);}'
  +'.wp-paper .wp-grp-h{font-family:'+PP_PAPER_SERIF+';font-weight:600;font-size:.95em;color:var(--c);margin:0 0 1.2mm;}'
  +'.wp-paper .wp-seq{display:flex;flex-wrap:wrap;gap:1.2mm 4mm;}'
  +'.wp-paper .wp-chip{display:inline-flex;align-items:center;gap:1.4mm;margin:0!important;}'
  +'.wp-paper .wp-ft{display:flex;align-items:flex-end;justify-content:space-between;gap:4mm;flex-wrap:wrap;margin-top:8pt;font-size:.86em;}'
  +'.wp-paper .wp-circ{display:inline-flex;align-items:center;gap:7pt;}'
  +'.wp-paper .wp-ft-l{margin-right:1mm;}'
  +'.wp-paper .wp-cd{font-style:normal;display:inline-flex;width:2.2em;height:2.2em;border:1px solid var(--c);border-radius:50%;align-items:center;justify-content:center;font-size:.95em;color:var(--sub);}'
  +'.wp-paper .wp-par{display:inline-flex;align-items:flex-end;gap:6pt;}'
  +'.wp-paper .wp-sign{display:inline-block;width:38mm;border-bottom:1px solid var(--c);text-decoration:none;height:6mm;}'
  +'.wp-paper .wp-nums{margin:0 0 2mm;}'
  +'.wp-paper .wp-num-v{white-space:nowrap;}'
  +'.wp-paper .wp-sec{margin:0;}'
  +'.wp-paper .wp-rows{border-top:1px solid var(--line);}'
  +'.wp-paper .wp-row{display:grid;grid-template-columns:19mm 1fr;padding:.45em 0;border-bottom:1px solid var(--line);font-size:.91em;line-height:1.55;}'
  +'.wp-paper .wp-row time{color:var(--sub);font-variant-numeric:tabular-nums;}'
  +'.wp-paper .wp-row .wp-ln{min-height:0;}'
  +'.wp-paper .wp-tip{margin-top:5pt;}'
  +'.wp-paper .wp-bks{border-top:1px solid var(--line);padding-top:6pt;display:grid;grid-template-columns:repeat(3,1fr);gap:2pt 10pt;font-size:.86em;line-height:1.5;}'
  +'.wp-paper .wp-bks.wp-many{grid-template-columns:repeat(4,1fr);font-size:.78em;}'
  +'.wp-paper .wp-bks span{min-width:0;overflow-wrap:anywhere;}'
  +'.wp-paper .wp-bks small{font-size:.85em;color:var(--mute);margin-left:3pt;}'
  +'.wp-paper .wp-memo{border-top:1px solid var(--line);padding-top:5pt;font-size:.91em;line-height:1.6;}'
  +'.wp-paper .wp-memo .wp-ln+.wp-ln{margin-top:3pt;}'
  +'.wp-paper .wp-write{border-top:1px solid var(--line);}'
  +'.wp-paper .wp-write i{display:block;height:9mm;border-bottom:1px solid var(--line);}'
  +'.wp-paper .wp-cmt-t{display:block;white-space:pre-wrap;min-height:1.35em;}';
function _wpCss(){
  if(typeof ppPaperUse==='function')ppPaperUse();   // 공통 틀과 글꼴 — 미리 보기도 인쇄와 같은 모양
  if(document.getElementById('wp-sheet-css'))return;
  const st=document.createElement('style');st.id='wp-sheet-css';st.textContent=WP_SHEET_CSS;document.head.appendChild(st);
}
