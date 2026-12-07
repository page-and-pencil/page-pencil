// ── 숙제 칩 · 요일 바꾸기 (2026-12-06 Todd 요청 · feat/hw-chips) ──
// 숙제도 진도 캘린더에서 칩으로 다룬다 — 체크 네모(완료) · 몸통(메뉴) · 끌기(다른 날로) · ✕(이 날 빼기).
// 요일을 바꾸는 곳은 공통 부품 하나(hwDaysPicker = hdp*) — 숙제 띠 · 칩 메뉴 · 숙제 탭 표 · 숙제 수정 창 · 숙제 내기 창.
// 계산은 utils.js 한 곳: ppHwDaysSpec(처음 값) · ppHwDaysPlan(다시 깔기 — 오늘 이후 줄만) · ppHwRelay(교재형).
// 선생님 전용 — 학생·학부모 화면은 같은 자료를 읽기만 한다.

const HDP_QUICK=[['daily','매일'],['weekday','평일'],['weekend','주말'],['noclass','수업 없는 날'],['class','수업 날']];
let _HDP={};
function _hdpCls(sid){return DB.classes().find(c=>c.active!==false&&(c.studentIds||[]).includes(sid))||null;}
function _hdpMD(ds){return ds?Number(ds.slice(5,7))+'/'+Number(ds.slice(8,10)):'';}
function _hdpDow(ds){return PP_DOWS[new Date(ds+'T12:00:00').getDay()];}
function _hdpName(a){
  if(!a)return '숙제';
  if(a.category==='class5')return '클래스5';
  const c=_hdpCls(a.sid);
  const sh=hwIsBookFlow(a)&&typeof pgShortTitle==='function'?pgShortTitle(c?c.id:'',a.bookTitle||'',a.bookId||''):'';
  return sh||a.bookTitle||a.text||'숙제';
}

// ── 요일 부품 ── o: {aid} 또는 {sid, rule, days, wdayN, skipOk, book}
// 기간 줄(spans): 앞날에서 읽은 '요일이 다른 기간'(auto — [그대로 두기], 처음엔 켜짐)과 [+ 기간 따로] 로 더한 기간.
function hdpNew(o){
  o=o||{};
  const id='hdp'+uid();
  let spec,sid=o.sid||'',book=!!o.book,ro=false,rn=false,rc=0,a=null;
  if(o.aid){
    a=(_cache.assignments||[]).find(x=>x.id===o.aid);
    if(!a)return '';
    sid=a.sid;book=hwIsBookFlow(a);ro=a.category==='class5';
    spec=ppHwDaysSpec(a,_hdpCls(sid));
    rn=typeof ppRnIs==='function'&&ppRnIs(a);rc=+(a.rnCount||0);
  }else spec={rule:o.rule||'daily',days:o.days||ppRuleDows(o.rule||'daily',null,_hdpCls(sid)),wdayN:o.wdayN||{},skipOk:!!o.skipOk,spans:[]};
  const spans=(spec.spans||[]).map(x=>({from:x.from,to:x.to,days:new Set(x.days||[]),wdayN:Object.assign({},x.wdayN||{}),auto:!!x.auto,keep:true,
    dates:Array.isArray(x.keep)?x.keep.slice():null,full:!!x.full}));
  let wdayN=Object.assign({},spec.wdayN||{}),mixed=false;
  // 리딩앤 원서 읽기 — 요일마다의 수는 권수. 지금 줄의 n 에서 읽는다 (feat/rn-count-2)
  if(rn){
    const r=ppRnDaysRead(a,spans.map(x=>({from:x.from,to:x.to,wdayN:x.wdayN})),ppToday());
    wdayN=r.base.set;mixed=r.base.mixed;
    spans.forEach((x,i)=>{x.wdayN=r.spans[i].set;x.mixed=r.spans[i].mixed;x.nT=new Set();});
    if(a&&a.recurSkipOk)spec.skipOk=true;
  }
  _HDP[id]={id,aid:o.aid||'',sid,rule:spec.rule,days:new Set(spec.days),wdayN,skipOk:!!spec.skipOk,
    spans,book,ro,rn,rc,mixed,nT:new Set(),touched:false,guessed:!!spec.guessed,onChange:o.onChange||null};
  return id;
}
function hdpHtml(id){const st=_HDP[id];return st?'<div class="hdp" id="'+id+'">'+_hdpInner(st)+'</div>':'';}
function _hdpSpec(st){
  return {rule:st.rule,days:PP_DOW_ORDER.filter(d=>st.days.has(d)),wdayN:Object.assign({},st.wdayN),skipOk:st.skipOk,
    spans:st.spans.filter(x=>!x.auto||x.keep).map(x=>Object.assign({from:x.from,to:x.to,days:PP_DOW_ORDER.filter(d=>x.days.has(d)),wdayN:Object.assign({},x.wdayN)},
      x.dates?{keep:x.dates.slice(),full:x.full}:{},st.rn?{nT:[...(x.nT||[])]}:{})),
    ...(st.rn?{nT:[...st.nT]}:{}),
    same:!st.touched};
}
function hdpGet(id){const st=_HDP[id];return st?_hdpSpec(st):null;}
function _hdpDaysLbl(set){const d=PP_DOW_ORDER.filter(x=>set.has(x));return d.length===7?'매일':(d.join(' ')||'요일 없음');}
function _hdpInner(st){
  const c=_hdpCls(st.sid);const cd=(c&&c.days)||[];
  const id=st.id;
  if(st.rn)_hdpRnSkip(st);
  let h='<div class="hdp-days" role="group" aria-label="숙제 요일">'+PP_DOW_ORDER.map(d=>{
    const on=st.days.has(d);const n=+(st.wdayN[d]||1);
    return '<div class="hdp-d'+(on?' on':'')+'">'
      +'<button type="button" class="hdp-dt" aria-pressed="'+on+'"'+(st.ro?' disabled':'')+' onclick="hdpToggle(\''+id+'\',\''+d+'\')">'+d+'</button>'
      +((st.rn&&on&&!st.ro)?_hdpRnIn(st,-1,d,st.wdayN):'')
      +((st.book&&on&&!st.ro)?'<button type="button" class="hdp-n" title="이 요일에 낼 단원 수 — 누르면 1 → 2 → 3" aria-label="'+d+'요일 '+n+'단원" onclick="hdpN(\''+id+'\',\''+d+'\')">'+n+'</button>':'')
      +'<i class="hdp-cd'+(cd.indexOf(d)>=0?' on':'')+'"'+(cd.indexOf(d)>=0?' title="수업 있는 요일"':'')+'></i></div>';
  }).join('')+'</div>';
  if(st.rn&&!st.ro)h+='<div class="hdp-rn-sum" data-sec="-1">'+escAttr(_hdpRnSum(st,st.days,st.wdayN)||'요일 없음')+'</div>'
    +(st.mixed?'<div class="hdp-note">날마다 다른 권수가 있어요 — 가장 흔한 값을 보여 줘요</div>':'')
    +'<div class="hdp-note">칸 = 그 요일에 읽을 권수 · 비우면 하루 권수('+(st.rc||'-')+'권)를 따라요</div>';
  if(st.ro){
    h+='<div class="hdp-note">클래스5 일정을 따라요 — 클래스5 에서 바꾸면 맞추기 때 따라와요</div>';
    return h;
  }
  h+='<div class="hdp-q" role="group" aria-label="빠른 고르기">'+HDP_QUICK.map(([k,l])=>
    '<button type="button" class="hdp-qb'+(st.rule===k?' on':'')+'" aria-pressed="'+(st.rule===k)+'" onclick="hdpQuick(\''+id+'\',\''+k+'\')">'+l+'</button>').join('')+'</div>'
    +'<div class="hdp-note">수업 없는 날 · 수업 날은 반 시간표가 바뀌면 따라가요'+(cd.length?' · 점 = 수업 있는 요일':'')+'</div>';
  if(st.guessed&&!st.touched)h+='<div class="hdp-note">손으로 고친 일정이라 앞으로 4주의 요일을 보여 줘요 — 바꾸고 [적용] 하면 이 요일 규칙을 따라요</div>';
  if(st.aid){
    // 기간 줄 — 요일이 다른 기간(그대로 두기) · 기간 따로
    h+=st.spans.map((x,i)=>{
      // 날짜 그대로 지키는 기간 — 날마다 줄이 있으면 '매일', 아니면 '날짜 그대로(n일)'
      const lbl=x.dates?((x.full&&x.days.size===7)?'매일':'날짜 그대로('+new Set(x.dates).size+'일)'):_hdpDaysLbl(x.days);
      if(x.auto)return '<div class="hdp-sp"><span class="hdp-sp-t">'+_hdpMD(x.from)+' ~ '+_hdpMD(x.to)+' · '+lbl+(st.rn?' · '+escAttr(_hdpRnSum(st,x.days,x.wdayN)):'')+'</span>'
        +'<button type="button" class="hdp-keep'+(x.keep?' on':'')+'" aria-pressed="'+x.keep+'" title="켜 두면 [적용] 해도 이 기간의 요일은 그대로예요" onclick="hdpSpanKeep(\''+id+'\','+i+')">그대로 두기</button></div>';
      return '<div class="hdp-sp hdp-sp-u"><div class="hdp-sp-h"><span class="hdp-sp-l">기간 따로</span>'
        +'<input type="date" class="hdp-sp-d" value="'+x.from+'" aria-label="기간 시작" onchange="hdpSpanSet(\''+id+'\','+i+',\'from\',this.value)">'
        +'<span>~</span><input type="date" class="hdp-sp-d" value="'+x.to+'" aria-label="기간 끝" onchange="hdpSpanSet(\''+id+'\','+i+',\'to\',this.value)">'
        +'<button type="button" class="hdp-sp-x" aria-label="이 기간 빼기" title="이 기간 빼기" onclick="hdpSpanDel(\''+id+'\','+i+')">×</button></div>'
        +'<div class="hdp-days hdp-days-s">'+PP_DOW_ORDER.map(d=>{const on=x.days.has(d);const n=+(x.wdayN[d]||1);
          return '<div class="hdp-d'+(on?' on':'')+'"><button type="button" class="hdp-dt" aria-pressed="'+on+'" onclick="hdpSpanDay(\''+id+'\','+i+',\''+d+'\')">'+d+'</button>'
            +((st.book&&on)?'<button type="button" class="hdp-n" aria-label="'+d+'요일 '+n+'단원" onclick="hdpSpanN(\''+id+'\','+i+',\''+d+'\')">'+n+'</button>':'')
            +((st.rn&&on)?_hdpRnIn(st,i,d,x.wdayN):'')+'</div>';}).join('')+'</div>'
        +(st.rn?'<div class="hdp-rn-sum" data-sec="'+i+'">'+_hdpMD(x.from)+' ~ '+_hdpMD(x.to)+' '+escAttr(_hdpRnSum(st,x.days,x.wdayN)||'요일 없음')+'</div>'
          +(x.mixed?'<div class="hdp-note">날마다 다른 권수가 있어요 — 가장 흔한 값을 보여 줘요</div>':''):'')+'</div>';
    }).join('')
      +'<div class="hdp-row2"><button type="button" class="pl-textbtn hdp-sp-add" onclick="hdpSpanAdd(\''+id+'\')">+ 기간 따로</button>'
      +'<button type="button" class="hdp-keep hdp-skip'+(st.skipOk?' on':'')+'" aria-pressed="'+st.skipOk+'" title="고른 요일이 반의 휴강일에 걸려도 그 날 숙제를 내요" onclick="hdpSkipOk(\''+id+'\')">휴강일에도 내기</button></div>';
    const pv=_hdpPreview(st);
    h+='<div class="hdp-pv" role="status"><div class="hdp-pv-l">'+escAttr(pv.lines)+'</div><div class="hdp-pv-e">'+escAttr(pv.end)+'</div></div>'
      +'<div class="hdp-f"><button type="button" class="btn bt hdp-go" onclick="hdpApply(\''+id+'\')"'+((st.days.size&&!pv.same)?'':' disabled')+'>적용</button></div>';
  }
  return h;
}
// 미리 보기 — 바꾼 것이 없거나 결과가 지금 일정과 같으면 '지금 일정 그대로예요'
function _hdpPreview(st){
  const a=(_cache.assignments||[]).find(x=>x.id===st.aid);if(!a)return {lines:'',end:'',due:'',same:true};
  const t=ppToday(),t2=ppShiftDate(t,13);
  const old=(a.schedule||[]).length?a.schedule[a.schedule.length-1].date:(a.due||'');
  const spec=_hdpSpec(st);
  const p=ppHwDaysPlan(a,spec,_hdpCls(a.sid),t);
  const key=l=>(l||[]).filter(s=>s&&s.date>=t).map(s=>s.date+'|'+(s.unit||'')+'|'+(s.done?1:0)+(st.rn?'|'+(s.n==null?'':s.n):'')).join(',');
  const same=spec.same||key(p.schedule)===key(a.schedule);
  const nd=p.due||old;
  st._due=nd;
  const end=(old===nd)?('끝나는 날 '+_hdpMD(old)+' 그대로'):('끝나는 날 '+_hdpMD(old)+' → '+_hdpMD(nd));
  if(same)return {lines:'지금 일정 그대로예요',end,due:nd,same:true};
  if(st.rn){   // 앞 일곱 줄을 권수와 함께 — '12/12 토 3권 · 12/13 일 3권 …'
    const f7=(p.schedule||[]).filter(s=>s&&s.date>t&&!s.done&&!s.hwStatus);
    const lines=f7.length?f7.slice(0,7).map(s=>{const n=ppRnN(p,s);return _hdpMD(s.date)+' '+_hdpDow(s.date)+(n?' '+n+'권':'');}).join(' · ')+(f7.length>7?' …':''):'낼 숙제가 없어요';
    return {lines,end,due:nd,same:false};
  }
  const fut=(p.schedule||[]).filter(s=>s&&s.date>=t&&s.date<=t2&&!s.done&&!ppIsFlexDefer(s));
  const lines='앞으로 2주 — '+(fut.length?fut.slice(0,10).map(s=>_hdpMD(s.date)+' '+_hdpDow(s.date)+(s.unit?' '+s.unit:'')).join(' · ')+(fut.length>10?' …':''):'낼 숙제가 없어요');
  return {lines,end,due:nd,same:false};
}
function hdpSkipOk(id){const st=_HDP[id];if(!st)return;st.skipOk=!st.skipOk;st.touched=true;_hdpPaint(id);}
function hdpSpanKeep(id,i){const st=_HDP[id];const x=st&&st.spans[i];if(!x)return;x.keep=!x.keep;st.touched=true;_hdpPaint(id);}
function hdpSpanAdd(id){
  const st=_HDP[id];if(!st)return;
  const f=ppShiftDate(ppToday(),1);
  st.spans.push({from:f,to:ppShiftDate(f,13),days:new Set(st.days),wdayN:Object.assign({},st.wdayN),auto:false,keep:true,nT:new Set()});
  st.touched=true;_hdpPaint(id);
}
function hdpSpanDel(id,i){const st=_HDP[id];if(!st)return;st.spans.splice(i,1);st.touched=true;_hdpPaint(id);}
function hdpSpanSet(id,i,k,v){const st=_HDP[id];const x=st&&st.spans[i];if(!x||!v)return;x[k]=v;if(x.from>x.to){if(k==='from')x.to=v;else x.from=v;}st.touched=true;_hdpPaint(id);}
function hdpSpanDay(id,i,d){const st=_HDP[id];const x=st&&st.spans[i];if(!x)return;if(x.days.has(d))x.days.delete(d);else x.days.add(d);st.touched=true;_hdpPaint(id);}
function hdpSpanN(id,i,d){const st=_HDP[id];const x=st&&st.spans[i];if(!x)return;const v=(+(x.wdayN[d]||1))%3+1;if(v===1)delete x.wdayN[d];else x.wdayN[d]=v;st.touched=true;_hdpPaint(id);}
// ── 리딩앤 권수 칸 (feat/rn-count-2) — i = -1 평소 요일 · 0.. 기간 ──
function _hdpRnIn(st,i,d,w){
  const v=+((w||{})[d]||0);
  return '<input type="number" class="hdp-rn" min="1" max="10" inputmode="numeric" value="'+(v||'')+'" placeholder="'+(st.rc||'')+'"'
    +' title="'+d+'요일에 읽을 권수 — 비우면 하루 권수" aria-label="'+(i>=0?'기간 ':'')+d+'요일 권수"'
    +' onchange="hdpRnN(\''+st.id+'\','+i+',\''+d+'\',this.value)">';
}
function _hdpRnSum(st,days,w){
  const eff={};PP_DOW_ORDER.forEach(d=>{const v=+((w||{})[d]||0)||st.rc;if(v)eff[d]=v;});
  const dl=PP_DOW_ORDER.filter(d=>days.has?days.has(d):(days||[]).indexOf(d)>=0);
  return ppRnDaysLabel(dl,eff)||dl.join(' ');
}
function hdpRnN(id,i,d,v){
  const st=_HDP[id];if(!st||!st.rn)return;
  const x=i>=0?st.spans[i]:st;if(!x)return;
  const w=x.wdayN=x.wdayN||{};
  const n=Math.round(+v||0);
  if(n>=1&&n<=10)w[d]=n;else delete w[d];
  (x.nT=x.nT||new Set()).add(d);
  st.touched=true;_hdpPaint(id);
}
// 기간의 낼 요일이 반의 휴강일에 걸리면 '휴강일에도 내기' 를 켠다 (그 날도 줄이 생기게)
function _hdpRnSkip(st){
  if(st.skipOk)return;
  const c=_hdpCls(st.sid);const sk=new Set((c&&c.skipDates)||[]);if(!sk.size)return;
  const hit=st.spans.some(x=>!x.auto&&x.from&&x.to&&[...sk].some(ds=>ds>=x.from&&ds<=x.to&&x.days.has(_hdpDow(ds))));
  if(hit)st.skipOk=true;
}
function _hdpPaint(id){
  const st=_HDP[id];const el=document.getElementById(id);if(!st)return;
  if(el)el.innerHTML=_hdpInner(st);
  if(st.onChange)try{st.onChange(st);}catch(e){}
}
function hdpToggle(id,d){
  const st=_HDP[id];if(!st||st.ro)return;
  if(st.days.has(d))st.days.delete(d);else st.days.add(d);
  st.rule='custom';st.touched=true;
  _hdpPaint(id);
}
function hdpQuick(id,k){
  const st=_HDP[id];if(!st||st.ro)return;
  st.rule=k;st.days=new Set(ppRuleDows(k,null,_hdpCls(st.sid)));st.touched=true;
  _hdpPaint(id);
}
function hdpN(id,d){
  const st=_HDP[id];if(!st||st.ro)return;
  const v=(+(st.wdayN[d]||1))%3+1;
  if(v===1)delete st.wdayN[d];else st.wdayN[d]=v;
  st.touched=true;
  _hdpPaint(id);
}
function hdpSetBook(id,on){const st=_HDP[id];if(!st)return;st.book=!!on;if(!on)st.wdayN={};_hdpPaint(id);}
async function hdpApply(id){
  const st=_HDP[id];if(!st||!st.aid)return;
  if(!st.days.size){toast('요일을 하나 이상 골라 주세요');return;}
  const sp=_hdpSpec(st);
  if(sp.same){toast('바꾼 것이 없어요');return;}
  const ok=await hwApplyDays(st.aid,sp);
  if(!ok)return;
  hdpClose();
  try{if(typeof _editAssignId!=='undefined'&&_editAssignId===st.aid&&typeof _schedEditorRender==='function')_schedEditorRender();}catch(e){}
}
// 그 자리 작은 창 — 숙제 띠 칩 · 칩 메뉴 · 숙제 탭 표의 '요일' 칸
function hdpClose(){document.getElementById('hdp-pop')?.remove();document.removeEventListener('mousedown',_hdpOutside,true);}
function _hdpOutside(e){
  const p=document.getElementById('hdp-pop');
  if(!p){document.removeEventListener('mousedown',_hdpOutside,true);return;}
  if(!p.contains(e.target))hdpClose();
}
function hdpPop(ev,aid,rect){
  if(ev&&ev.stopPropagation){ev.stopPropagation();ev.preventDefault&&ev.preventDefault();}
  try{if(typeof pgMenuClose==='function')pgMenuClose();}catch(e){}
  hdpClose();
  const a=(_cache.assignments||[]).find(x=>x.id===aid);if(!a)return;
  if(!(a.schedule||[]).length){if(typeof openEditAssignModal==='function')openEditAssignModal(aid);return;}
  const id=hdpNew({aid});if(!id)return;
  const p=document.createElement('div');
  p.id='hdp-pop';p.className='hx-pop hdp-pop';p.setAttribute('role','dialog');p.setAttribute('aria-label',_hdpName(a)+' 요일');
  p.innerHTML='<div class="hx-pop-h"><span>'+escAttr(_hdpName(a))+' — 요일</span><button type="button" class="wb-after-x" aria-label="닫기" onclick="hdpClose()">×</button></div>'+hdpHtml(id);
  document.body.appendChild(p);
  const r=rect||((ev&&ev.currentTarget&&ev.currentTarget.getBoundingClientRect)?ev.currentTarget.getBoundingClientRect()
    :(ev&&ev.target&&ev.target.getBoundingClientRect)?ev.target.getBoundingClientRect():{left:(ev&&ev.clientX)||40,bottom:(ev&&ev.clientY)||120,top:(ev&&ev.clientY)||100});
  const w=Math.min(440,window.innerWidth-16);p.style.width=w+'px';
  let left=r.left;if(left+w>window.innerWidth-8)left=window.innerWidth-w-8;
  p.style.left=Math.max(8,left)+'px';
  let top=r.bottom+6;const h=p.offsetHeight;if(top+h>window.innerHeight-8)top=Math.max(8,r.top-h-6);
  top=Math.max(8,Math.min(top,window.innerHeight-h-8));            // 화면 안에 (누른 칩이 화면 밖이어도)
  p.style.top=top+'px';
  setTimeout(()=>document.addEventListener('mousedown',_hdpOutside,true),0);
}

// ── 적용 — 오늘 이후의 줄만 새 요일로 다시 깐다 · 알림에 [되돌리기] ──
async function hwApplyDays(aid,spec){
  const a=(_cache.assignments||[]).find(x=>x.id===aid);if(!a)return false;
  if(typeof ppSandbox==='function'&&ppSandbox()){toast('체험 모드에서는 저장하지 않아요');return false;}
  if(a.category==='class5'){toast('클래스5 숙제는 클래스5 일정을 따라요');return false;}
  const c=_hdpCls(a.sid);
  const K=['recurRule','recurDays','recurSkipOk','wdayN','recurSpans','auto','flex','dayN'];
  const prev={schedule:JSON.parse(JSON.stringify(a.schedule||[])),dayN:a.dayN?{...a.dayN}:null,pins:a.pins?{...a.pins}:null,flex:!!a.flex,due:a.due||'',
    rule:Object.fromEntries(K.map(k=>[k,a[k]===undefined?undefined:JSON.parse(JSON.stringify(a[k]))]))};
  const t=ppHwDaysPlan(a,spec,c,ppToday());
  K.concat(['schedule','due']).forEach(k=>{if(t[k]===undefined)delete a[k];else a[k]=t[k];});
  try{await supaUpsert('assignments',a.id,a,a.sid);}
  catch(e){console.error('hwApplyDays:',e);toast('저장 실패 — 네트워크를 확인해 주세요');return false;}
  _hfLast={items:[{classId:c&&c.id,a,prev,r:null,lesson:null}],at:Date.now()};
  _hfAfter(c&&c.id);
  _hwNote('요일을 바꿨어요 — '+_hdpName(a)+' · '+ppRuleLabelOf(a.recurRule,a.recurDays,a.recurSkipOk)
    +(a.due?' · 끝나는 날 '+_hdpMD(a.due):''),[['되돌리기','hfUndo()']]);
  return true;
}
// 알림 한 줄 — 숙제 다시 깔기 알림과 같은 자리(#hf-note)
function _hwNote(text,btns){
  document.getElementById('hf-note')?.remove();
  const d=document.createElement('div');
  d.id='hf-note';d.className='wb-after hf-note';d.setAttribute('role','status');
  d.innerHTML='<span class="wb-after-t">'+escAttr(text)+'</span>'
    +(btns||[]).map(([l,js],i)=>'<button type="button" class="btn '+(i?'bt':'bo')+' bsm" onclick="'+js+'">'+l+'</button>').join('')
    +'<button type="button" class="wb-after-x" aria-label="닫기" onclick="document.getElementById(\'hf-note\').remove()">×</button>';
  document.body.appendChild(d);
}

// ── 끌어 옮기기 — 숙제 칩은 무엇이든 (2026-12-07 feat/hw-drag-all) ──
// 끄는 것 d = {kind, classId, aid, ds, unit}
//  kind  line   반복 숙제의 안 한 줄          → hwMoveLine (교재형은 뒤 일정 함께)
//        done   반복 숙제의 완료한 줄          → hwMoveDone (그 줄의 date 만)
//        single 일정 없는 숙제                → hwMoveSingle (마감일 · 여러 날이면 시작~마감을 함께)
//        sug    숙제 제안(점선)               → hwSugPlace (그 날을 마감으로 낸다)
//        c5     클래스5 줄                    → 쓰지 않고 까닭 + [지금 맞추기]
//        defer  연기 흔적 줄                  → 쓰지 않고 까닭 + [넘어간 줄 보기]
//        strip  숙제 띠 칩                    → hwStripPlace (그 날 한 번 더 · 지난 날도)
// 끌기(dragstart → drop)와 고르기(줄 메뉴 → 날짜 칸 누르기)가 같은 hwPlace 로 간다.
let _pgHwDrag=null;
// ── 끄는 동안 캘린더를 다시 그려도 끌던 요소가 문서에 남게 (2026-12-07 fix/hw-drag-polish) ──
// 끌던 요소가 문서에서 빠지면 크롬은 drop · dragend 를 보내지 않는다(달을 넘긴 뒤 놓아도 안 옮겨지던 까닭).
//  잡기   ppDragGrab(ev)  — dragstart 때 (숙제 줄 · 띠 칩 · 제안 줄 · 진도 칩 모두)
//  옮겨 두기 ppDragKeep()  — 다시 그리기 직전 (renderClsLessons · renderAssignCal 맨 앞) — body 아래 화면 밖 자리로
//  지우기 ppDragRelease() — dragend 때 · drop 뒤 1.5초 · 다음 누름(안전망)
let _ppDragEl=null,_ppDragDropT=0;
function ppDragGrab(ev){
  ppDragRelease();
  const el=ev&&((ev.currentTarget&&ev.currentTarget.nodeType===1)?ev.currentTarget:ev.target);
  _ppDragEl=(el&&el.nodeType===1)?el:null;
}
function ppDragKeep(){
  const el=_ppDragEl;if(!el||!el.isConnected)return;
  let h=document.getElementById('pp-drag-keep');
  if(h&&h.contains(el))return;
  if(!h){
    h=document.createElement('div');h.id='pp-drag-keep';h.setAttribute('aria-hidden','true');
    h.style.cssText='position:fixed;left:-10000px;top:0;width:240px;pointer-events:none';   // 크기 0 이 아니라 화면 밖
    document.body.appendChild(h);
  }
  h.appendChild(el);
}
function ppDragRelease(){
  clearTimeout(_ppDragDropT);
  _ppDragEl=null;
  document.getElementById('pp-drag-keep')?.remove();
}
document.addEventListener('dragend',ppDragRelease);
document.addEventListener('drop',()=>{clearTimeout(_ppDragDropT);_ppDragDropT=setTimeout(ppDragRelease,1500);},true);
document.addEventListener('mousedown',()=>{if(document.getElementById('pp-drag-keep'))ppDragRelease();},true);
function _hwDragBegin(ev,d,eff){
  if(ev&&ev.stopPropagation)ev.stopPropagation();
  try{if(typeof _pgDrag!=='undefined')_pgDrag=null;}catch(e){}   // 진도 칩 끌기와 섞이지 않게
  ppDragGrab(ev);
  _pgHwDrag=d;
  try{ev.dataTransfer.setData('text/plain','hw');ev.dataTransfer.effectAllowed=eff||'move';}catch(e){}
}
function hwRowDragStart(ev,classId,aid,ds,kind,unit){_hwDragBegin(ev,{kind:kind||'line',classId,aid,ds,unit:unit||''});}
function hwChipDragStart(ev,classId,aid,ds){_hwDragBegin(ev,{kind:'line',classId,aid,ds,unit:''});}   // 옛 이름
function hwStripDragStart(ev,classId,aid){_hwDragBegin(ev,{kind:'strip',classId,aid,ds:''},'copy');}
function hwSugDragStart(ev,classId,subject,book,bookId,unit,ds){_hwDragBegin(ev,{kind:'sug',classId,ds,aid:'',unit,sug:{subject,book,bookId,unit}},'copy');}
// 숙제 캘린더에서 한 칩으로 묶인 앱 숙제 — 묶인 숙제의 그 날 줄을 모두 (fix/hw-drag-polish)
function hwGroupDragStart(ev,classId,sid,ds,aids){_hwDragBegin(ev,{kind:'group',group:String(aids||'').split(',').filter(Boolean),classId,sid,ds});}
function _hwOverClear(){document.querySelectorAll('.pg-cell.hw-over').forEach(x=>x.classList.remove('hw-over'));}
// 끄는 동안 올린 칸에 테두리 (1px 진한 선 · 채움 없음)
function hwCellOver(ev){
  const el=ev&&ev.currentTarget;if(!el||!el.classList)return;
  if(el.classList.contains('hw-over'))return;
  _hwOverClear();el.classList.add('hw-over');
}
// 끌던 요소는 ppDragKeep 이 문서에 남겨 두므로 dragend 가 온다 — 다음 누름에서 지우기는 안전망으로만
document.addEventListener('dragend',()=>{_hwOverClear();setTimeout(()=>{_pgHwDrag=null;},0);});
document.addEventListener('mousedown',()=>{if(_pgHwDrag){_pgHwDrag=null;_hwOverClear();}},true);
document.addEventListener('drop',()=>{setTimeout(_hwOverClear,0);},true);
function hwDropOn(ev,classId,ds){
  const d=_pgHwDrag;if(!d)return false;
  _pgHwDrag=null;_hwOverClear();
  if(ev){ev.preventDefault();ev.stopPropagation();}
  hwPlace(d,ds);
  return true;
}
// 숙제 탭의 숙제 캘린더 — 같은 끌기 · 놓기
function hwAssignDrop(ev,ds){
  const sid=(typeof _hwCalStuId!=='undefined')?_hwCalStuId:'';
  const c=_hdpCls(sid);
  return hwDropOn(ev,c?c.id:'',ds);
}
let _hwAssignFlipAt=0;
function hwAssignNavOver(ev,dir){
  if(!_pgHwDrag)return;
  ev.preventDefault();
  const now=Date.now();if(now-_hwAssignFlipAt<600)return;
  _hwAssignFlipAt=now;
  if(typeof assignCalMonth==='function')assignCalMonth(dir);
}
// 놓은 날(또는 고른 날)로 — 끌기와 고르기가 같은 길
function hwPlace(d,to){
  if(!d||!to)return;
  if(d.multi)return hwMoveDay(d.sid,d.ds,to,d.classId);
  if(d.group)return to===d.ds?null:hwMoveDay(d.sid,d.ds,to,d.classId,d.group);
  switch(d.kind){
    case 'strip':return hwStripPlace(d.aid,to);
    case 'sug':return hwSugPlace(d,to);
    case 'c5':return hwC5Note();
    case 'defer':return hwDeferNote(d.aid,d.ds,d.unit);
    case 'single':return hwMoveSingle(d.aid,d.ds,to);
    case 'done':return to===d.ds?null:hwMoveDone(d.aid,d.ds,to,d.unit);
    default:return to===d.ds?null:hwMoveLine(d.aid,d.ds,to,d.unit?{unit:d.unit}:undefined);   // 지난 날로도 (fix/hw-move-past)
  }
}
function _hwFind(aid){return (_cache.assignments||[]).find(x=>x&&x.id===aid)||null;}
function _hwDeep(o){return JSON.parse(JSON.stringify(o));}
function _hwSb(){if(typeof ppSandbox==='function'&&ppSandbox()){toast('체험 모드에서는 저장하지 않아요');return true;}return false;}
const _HW_C5_WHY='클래스5 숙제는 클래스5 일정을 따라요 — 클래스5 에서 날짜를 바꾸면 밤과 아침 맞춤 때 따라와요';
const _HW_DEFER_WHY='다른 날로 넘긴 흔적이에요 — 넘어간 줄을 옮겨 주세요';
function hwC5Note(){
  _hwNote(_HW_C5_WHY,[['지금 맞추기',"document.getElementById('hf-note')?.remove();if(typeof extSyncRun==='function')extSyncRun({})"]]);
}
// 연기 흔적 → 넘어간 줄 (hwDeferTo, 없으면 같은 단원의 다음 줄)
function _hwDeferTarget(a,ds,unit){
  const sch=_hwSchedOf(a)||[];
  const s=sch.find(x=>x&&x.date===ds&&(!unit||String(x.unit||'')===String(unit))&&ppHwStatusOf(a,x)==='defer')||sch.find(x=>x&&x.date===ds&&ppHwStatusOf(a,x)==='defer');
  if(s&&s.hwDeferTo)return s.hwDeferTo;
  const u=String((s&&s.unit)||unit||'');
  const nx=sch.find(x=>x&&x.date>ds&&ppHwStatusOf(a,x)!=='defer'&&String(x.unit||'')===u);
  if(nx)return nx.date;
  if(!hwIsBookFlow(a)){const n2=sch.find(x=>x&&x.date>ds&&ppHwStatusOf(a,x)!=='defer');if(n2)return n2.date;}
  return '';
}
function hwDeferNote(aid,ds,unit){
  const a=_hwFind(aid);
  const to=a?_hwDeferTarget(a,ds,unit):'';
  _hwNote(_HW_DEFER_WHY,to?[['넘어간 줄 보기',"document.getElementById('hf-note')?.remove();hwShowDay('"+to+"')"]]:[]);
}
// 그 날 칸을 잠깐 도드라지게 — 다른 달이면 그 달로
function hwShowDay(ds){
  if(!ds)return;
  const onAssign=!!document.getElementById('t-assign')?.classList.contains('active');
  if(onAssign&&typeof renderAssignCal==='function'){
    const b=new Date();const y=+ds.slice(0,4),m=+ds.slice(5,7);
    _assignCalOffset=(y-b.getFullYear())*12+(m-1-b.getMonth());
    renderAssignCal();
  }else if(typeof _pgCalClsId!=='undefined'&&_pgCalClsId){
    _pgCalMonth=ds.slice(0,7);renderClsLessons(_pgCalClsId);
  }
  setTimeout(()=>{
    document.querySelectorAll('.pg-cell[data-ds="'+ds+'"]').forEach(el=>{
      el.classList.add('hw-flash');
      try{el.scrollIntoView({block:'nearest'});}catch(e){}
      setTimeout(()=>el.classList.remove('hw-flash'),2400);
    });
  },60);
}
// 쓰기 한 번 + [되돌리기] 를 숙제 전체 사본(full)으로 — 한 글자도 같게 돌아간다
async function _hwSaveFull(a,full,noteText,btns,classId){
  try{await supaUpsert('assignments',a.id,a,a.sid);}
  catch(e){console.error('hwSave:',e);Object.keys(a).forEach(k=>{delete a[k];});Object.assign(a,full);toast('저장 실패 — 네트워크를 확인해 주세요');return false;}
  const c=_hdpCls(a.sid);
  _hfLast={items:[{classId:classId||(c&&c.id),a,full}],at:Date.now()};
  _hfAfter(classId||(c&&c.id));
  if(noteText!=null)_hwNote(noteText,[['되돌리기','hfUndo()']].concat(btns||[]));
  return true;
}
function _hwSortDue(a){
  a.schedule.sort((x,y)=>String(x.date).localeCompare(String(y.date)));
  if(a.schedule.length)a.due=a.schedule[a.schedule.length-1].date;
  if(a.auto&&!a.flex)a.auto=false;   // 자동 진행은 읽을 때 규칙대로 다시 깐다 — 손으로 옮기면 끈다 (hwMoveLine 과 같다)
}
// [1-2] 완료한 줄 — 그 줄의 date 만. done · doneBy · doneAt · read · n 그대로, 다른 줄의 날짜 · 단원도 그대로
async function hwMoveDone(aid,from,to,unit,opts){
  const q=!!(opts&&opts.quiet);
  const a=_hwFind(aid);if(!a||!to||to===from)return false;
  if(a.category==='class5'){if(!q)hwC5Note();return false;}
  if(_hwSb())return false;
  const sch=a.schedule||[];
  const line=sch.find(s=>s&&s.date===from&&s.done&&(!unit||String(s.unit||'')===String(unit)))||sch.find(s=>s&&s.date===from&&s.done)
    ||sch.find(s=>s&&s.date===from&&(!unit||String(s.unit||'')===String(unit)));   // 읽을 때만 완료(수업으로 확인)인 줄
  if(!line){if(!q)toast('옮길 수 있는 줄이 아니에요');return false;}
  const book=hwIsBookFlow(a),T=ppToday();
  if(!book){
    const other=sch.find(s=>s&&s!==line&&s.date===to&&ppHwStatusOf(a,s)!=='defer');
    if(other){if(!q)hwDupNote(a,line,other,from,to);return 'dup';}
  }
  const full=_hwDeep(a);
  if(book&&a.flex){
    // 앞날의 줄 수는 그 날 몫(dayN)으로 지킨다 — 완료한 줄이 빠진 날을 다른 단원이 메우지 않게
    const cur=(_hwSchedOf(a)||[]).filter(s=>s&&!ppIsFlexDefer(s));
    const cnt=ds=>cur.filter(s=>s.date===ds).length;
    if(to>=T&&cnt(to)>=3){if(!q)_hwFullNote(a,'done',from,to,line.unit);return 'full';}
    a.dayN=Object.assign({},a.dayN||{});
    if(from>=T)a.dayN[from]=Math.max(0,cnt(from)-1);
    if(to>=T)a.dayN[to]=cnt(to)+1;
  }
  line.date=to;
  _hwSortDue(a);
  const nm=_hdpName(a)+(line.unit?' '+line.unit:'');
  return _hwSaveFull(a,full,q?null:nm+' 완료한 줄 '+_hdpMD(from)+' → '+_hdpMD(to));
}
// [3] 교재형 — 놓은 날이 이미 세 단원이면 쓰지 않고 까닭 + [다음 낼 날에 놓기] (fix/hw-drag-polish)
//  다음 낼 날 = 놓은 날 다음의 낼 요일 가운데 세 단원이 아닌 첫 날
function _hwNextOpenDay(a,to){
  const c=_hdpCls(a.sid);
  const rc={days:(c&&c.days)||[],skipSet:new Set((c&&c.skipDates)||[]),extraSet:new Set((c&&c.extraDates)||[])};
  const cur=(_hwSchedOf(a)||[]).filter(s=>s&&s.date&&!ppIsFlexDefer(s));
  for(let ds=_ppAddDay(to),g=0;g<400;ds=_ppAddDay(ds),g++){
    if(!ppHwDayHit(a,ds,rc))continue;
    if(cur.filter(s=>s.date===ds).length<3)return ds;
  }
  return '';
}
function _hwFullNote(a,kind,from,to,unit){
  const nx=_hwNextOpenDay(a,to);
  const u=escJsA(String(unit||''));
  const go=kind==='done'
    ?"hwMoveDone('"+a.id+"','"+from+"','"+nx+"','"+u+"')"
    :"hwMoveLine('"+a.id+"','"+from+"','"+nx+"',{unit:'"+u+"'})";
  _hwNote(_hdpMD(to)+' 은 이미 세 단원이에요'+(nx?' · 다음 낼 날 '+_hdpMD(nx):''),
    nx?[['다음 낼 날에 놓기',"document.getElementById('hf-note')?.remove();"+go]]:[]);
}
function _hwDayDiff(a,b){return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5);}
// [1-3] 일정 없는 숙제 — 하루에만 보이면 마감일을, 여러 날에 걸쳐 보이면 시작 · 마감을 같은 날 수만큼
async function hwMoveSingle(aid,grab,to){
  const a=_hwFind(aid);if(!a||!to)return false;
  if(a.category==='class5'){hwC5Note();return false;}
  if((a.schedule||[]).length){toast('옮길 수 있는 숙제가 아니에요');return false;}
  const days=hwDaysOf(a);
  const g=grab||(days[days.length-1])||a.due||a.date||'';
  if(to===g&&days.length<=1&&(a.due||'')===to)return false;
  if(_hwSb())return false;
  const full=_hwDeep(a);
  const due0=a.due||a.date||'';
  if(days.length>1){
    const k=_hwDayDiff(g,to);if(!k)return false;
    if(a.date)a.date=ppShiftDate(a.date,k);
    if(a.due)a.due=ppShiftDate(a.due,k);
  }else{
    // 하루에만 보이던 단건은 옮긴 뒤에도 놓은 날 하루에만 — 낸 날이 새 마감일과 14일 안이면 낸 날을 마감일로,
    // 처음 낸 날은 date0 에 한 번만 (fix/hw-drag-polish)
    a.due=to;
    if(a.date&&a.date!==to&&(a.date>to||_hwDayDiff(a.date,to)<=PP_HW_SPAN_DAYS)){
      if(a.date0===undefined)a.date0=a.date;
      a.date=to;
    }
  }
  const btns=(!a.completedAt&&a.due<ppToday())?[['완료로 표시',"hwMarkDoneSingle('"+a.id+"')"]]:[];
  return _hwSaveFull(a,full,_hdpName(a)+' 마감 '+_hdpMD(due0)+' → '+_hdpMD(a.due),btns);
}
async function hwMarkDoneSingle(aid){
  const a=_hwFind(aid);if(!a)return;
  if(_hwSb())return;
  a.completedAt=new Date().toISOString();a.completedBy='teacher';
  try{await supaUpsert('assignments',a.id,a,a.sid);}
  catch(e){console.error('hwMarkDoneSingle:',e);toast('저장 실패 — 네트워크를 확인해 주세요');return;}
  _hfLast=null;document.getElementById('hf-note')?.remove();
  const c=_hdpCls(a.sid);_hfAfter(c&&c.id);
  toast('완료로 표시했어요');
}
// [1-4] 숙제 제안 — 놓은 날을 마감으로 반 전체에 낸다 (확인 창 없이) · [되돌리기] 는 이번에 낸 숙제를 모두 휴지통으로
async function hwSugPlace(d,to){
  const s=d.sug||{};const c=DB.classes().find(x=>x.id===d.classId);
  if(!c){toast('반을 찾지 못했어요');return false;}
  if(_hwSb())return false;
  const stus=DB.stus().filter(x=>!x.inactive&&(c.studentIds||[]).includes(x.id));
  if(!stus.length){toast('클래스에 학생이 없어요');return false;}
  const made=await _pgDoAssignHw(c.id,[{subject:s.subject,book:s.book,bookId:s.bookId,unit:s.unit,due:to}],stus,{quiet:true});
  if(!made||!made.length){toast('이미 모두 나가 있어요');return false;}
  _hfLast={items:[],trash:made.map(x=>x.id),classId:c.id,at:Date.now()};
  _hfAfter(c.id);
  _hwNote(s.book+' '+s.unit+' 숙제를 냈어요 · 마감 '+_hdpMD(to)+(made.length>1?' · '+made.length+'명':''),[['되돌리기','hfUndo()']]);
  return true;
}
// 리딩앤 — 그 날 요일의 권수 (기간이 걸리면 그 기간 값)
function _hwRnNFor(a,ds){
  if(typeof ppRnIs!=='function'||!ppRnIs(a))return 0;
  const sp=(ppHwDaysSpec(a,_hdpCls(a.sid)).spans)||[];
  const r=ppRnDaysRead(a,sp,ppToday());
  let si=-1;sp.forEach((x,i)=>{if(x&&x.from<=ds&&ds<=x.to)si=i;});
  const sec=si>=0?r.spans[si]:r.base;
  const v=+((sec&&sec.eff)||{})[_hdpDow(ds)]||0;
  return (v>=1&&v<=10)?v:(+a.rnCount||0);
}
// [2] 숙제 띠 칩을 날짜에 — 앞날은 '한 번 더', 지난 날도 넣는다
async function hwStripPlace(aid,to){
  const a=_hwFind(aid);if(!a)return false;
  if(a.category==='class5'){hwC5Note();return false;}
  if(!(a.schedule||[]).length){const ds=hwDaysOf(a);return hwMoveSingle(aid,ds[ds.length-1]||a.due||a.date,to);}
  const T=ppToday();
  if(to>=T)return hwOneMore(aid,to);
  if(hwIsBookFlow(a)){
    // 다음 안 한 단원(앞날의 첫 안 한 줄)을 그 지난 날에 — 뒤는 한 칸씩 당겨진다
    const sc=(_hwSchedOf(a)||[]).find(s=>s&&s.date>=T&&hwMovable(s));
    if(!sc){   // 토스트 대신 알림 띠 + [다음 교재 이어서 내기] (fix/hw-drag-polish)
      _hwNote('남은 단원이 없어요 — '+_hdpName(a)+' 앞날 단원을 다 냈어요',
        [['다음 교재 이어서 내기',"document.getElementById('hf-note')?.remove();hwNextBookOpen('"+a.sid+"','"+a.id+"')"]]);
      return false;
    }
    const r=await hwMoveLine(aid,sc.date,to,{unit:sc.unit});
    if(r===true)_hwNote(_hdpName(a)+' '+(sc.unit?sc.unit+' ':'')+_hdpMD(to)+' 에 넣었어요 · 지난 날이라 안 한 숙제로 보여요',
      [['되돌리기','hfUndo()'],['완료로 표시',"hwMarkDoneLine('"+a.id+"','"+to+"','"+escJsA(String(sc.unit||''))+"')"]]);
    return r;
  }
  return _hwAddLine(a,to);
}
// [다음 교재 이어서 내기] — 숙제 캘린더 띠의 [숙제 이어서 내기] 와 같은 hwContinueOpen
function hwNextBookOpen(sid,aid){
  const bn=((typeof ppHwBanner==='function')?ppHwBanner(sid):[]).find(b=>b&&b.kind!=='pick-next'&&b.tbId);
  if(bn&&typeof hwContinueOpen==='function')return hwContinueOpen(sid,bn.tbId,bn.unit||'');
  const a=_hwFind(aid);
  if(typeof hwContinueOpen==='function')return hwContinueOpen(sid,(a&&a.bookId)||'','');
}
// 교재형이 아닌 반복 숙제에 줄 하나 더 (리딩앤이면 그 요일의 권수 n)
async function _hwAddLine(a,ds){
  if(_hwSb())return false;
  const ex=(a.schedule||[]).find(s=>s&&s.date===ds&&ppHwStatusOf(a,s)!=='defer');
  const n=_hwRnNFor(a,ds);
  if(ex){hwDupNote(a,null,ex,'',ds,n);return false;}
  const full=_hwDeep(a);
  const ref=a.schedule[a.schedule.length-1]||{};
  const line={date:ds,book:ref.book||a.bookTitle||'',unit:ref.unit||''};
  if(n)line.n=n;
  a.schedule.push(line);
  _hwSortDue(a);
  const T=ppToday();
  if(ds<T)return _hwSaveFull(a,full,_hdpName(a)+' '+_hdpMD(ds)+' 에 넣었어요 · 지난 날이라 안 한 숙제로 보여요',
    [['완료로 표시',"hwMarkDoneLine('"+a.id+"','"+ds+"','"+escJsA(String(line.unit||''))+"')"]]);
  return _hwSaveFull(a,full,_hdpName(a)+' '+_hdpMD(ds)+' 한 번 더 냈어요'+(n?' · '+n+'권':''));
}
// [3] 같은 날에 그 숙제 줄이 이미 있다 — 쓰지 않고 [두 날 맞바꾸기] · [합쳐서 N권]
//  mv: 옮기던 줄(띠 칩이면 null, 더할 권수 addN) · tgt: 놓은 날의 줄
function hwDupNote(a,mv,tgt,from,to,addN){
  const nOf=s=>(typeof ppRnN==='function')?ppRnN(a,s):0;
  const btns=[];
  if(mv){
    const differ=String(mv.unit||'')!==String(tgt.unit||'')||nOf(mv)!==nOf(tgt)||!!mv.done!==!!tgt.done;
    if(differ)btns.push(['두 날 맞바꾸기',"document.getElementById('hf-note')?.remove();hwSwapLines('"+a.id+"','"+from+"','"+to+"')"]);
  }
  const n1=mv?nOf(mv):(+addN||0),n2=nOf(tgt);
  if(n1&&n2&&!tgt.done&&!(mv&&mv.done)){
    const sum=Math.min(10,n1+n2);
    btns.push(['합쳐서 '+sum+'권',"document.getElementById('hf-note')?.remove();hwMergeLines('"+a.id+"','"+(mv?from:'')+"','"+to+"',"+(mv?0:n1)+")"]);
  }
  _hwNote(_hdpMD(to)+' 에 이 숙제가 이미 있어요',btns);
}
function _hwLineAt(a,ds){return (a.schedule||[]).find(s=>s&&s.date===ds&&ppHwStatusOf(a,s)!=='defer')||null;}
async function hwSwapLines(aid,from,to){
  const a=_hwFind(aid);if(!a)return false;
  if(_hwSb())return false;
  const x=_hwLineAt(a,from),y=_hwLineAt(a,to);if(!x||!y){toast('맞바꿀 줄을 찾지 못했어요');return false;}
  const full=_hwDeep(a);
  x.date=to;y.date=from;
  _hwSortDue(a);
  return _hwSaveFull(a,full,_hdpName(a)+' '+_hdpMD(from)+' ↔ '+_hdpMD(to)+' 맞바꿨어요');
}
async function hwMergeLines(aid,from,to,addN){
  const a=_hwFind(aid);if(!a)return false;
  if(_hwSb())return false;
  const y=_hwLineAt(a,to);if(!y){toast('합칠 줄을 찾지 못했어요');return false;}
  const x=from?_hwLineAt(a,from):null;
  if(from&&!x){toast('합칠 줄을 찾지 못했어요');return false;}
  const full=_hwDeep(a);
  const sum=Math.min(10,ppRnN(a,y)+(x?ppRnN(a,x):(+addN||0)));
  y.n=sum;
  if(x)a.schedule.splice(a.schedule.indexOf(x),1);
  _hwSortDue(a);
  return _hwSaveFull(a,full,_hdpName(a)+' '+_hdpMD(to)+' 에 합쳐서 '+sum+'권');
}
// [6] 하루의 숙제를 한꺼번에 — 그 날의 안 한 반복 숙제 줄 (클래스5 · 완료한 줄 · 연기 흔적은 빼고)
function hwDayBulkLines(sid,ds){
  const out=[];
  if(!sid||!ds)return out;
  ppLive(_cache.assignments||[]).forEach(a=>{
    if(!a||a.sid!==sid||a.category!=='recur'||a.completedAt)return;
    if(typeof hwCounted==='function'&&!hwCounted(a))return;
    (_hwSchedOf(a)||[]).forEach(s=>{if(s&&s.date===ds&&!s.done&&ppHwStatusOf(a,s)!=='defer')out.push({a,s});});
  });
  return out;
}
// 묶인 숙제(aids)의 그 날 줄 — 안 한 줄 · 완료한 줄 (클래스5 · 연기 흔적은 빼고)
function _hwGroupLines(aids,ds){
  const out=[];
  (aids||[]).forEach(id=>{
    const a=_hwFind(id);if(!a||a._deleted||a.category==='class5')return;
    (_hwSchedOf(a)||[]).forEach(s=>{if(s&&s.date===ds&&ppHwStatusOf(a,s)!=='defer')out.push({a,s});});
  });
  return out;
}
//  only: 묶인 숙제 id 목록 — 있으면 그 숙제들의 그 날 줄만 (숙제 캘린더의 묶인 앱 숙제 칩)
async function hwMoveDay(sid,from,to,classId,only){
  if(!to||to===from)return false;
  if(_hwSb())return false;
  const grp=Array.isArray(only)&&only.length;
  const linesOf=()=>grp?_hwGroupLines(only,from):hwDayBulkLines(sid,from);
  const lines=linesOf();if(!lines.length){toast('옮길 숙제 줄이 없어요');return false;}
  const aids=[...new Set(lines.map(x=>x.a.id))];
  const snap=aids.map(id=>{const a=_hwFind(id);return {a,full:_hwDeep(a)};});
  let dup=0,full=0;
  for(const id of aids){
    for(let g=0;g<4;g++){
      const a=_hwFind(id);
      const cur=(_hwSchedOf(a)||[]).filter(s=>s&&s.date===from&&!s.done&&ppHwStatusOf(a,s)!=='defer');
      if(!cur.length)break;
      const r=await hwMoveLine(id,from,to,{unit:cur[0].unit,quiet:true});
      if(r==='dup'){dup+=cur.length;break;}
      if(r==='full'){full+=cur.length;break;}
      if(r!==true)break;
    }
    if(grp){   // 묶인 칩은 완료한 줄도 함께 (완료 그대로)
      for(let g=0;g<4;g++){
        const a=_hwFind(id);
        const dn=(_hwSchedOf(a)||[]).filter(s=>s&&s.date===from&&s.done&&ppHwStatusOf(a,s)!=='defer');
        if(!dn.length)break;
        const r=await hwMoveDone(id,from,to,dn[0].unit,{quiet:true});
        if(r==='dup'){dup+=dn.length;break;}
        if(r==='full'){full+=dn.length;break;}
        if(r!==true)break;
      }
    }
  }
  const left=linesOf().length;
  const moved=lines.length-left;
  const ch=snap.filter(x=>JSON.stringify(x.a)!==JSON.stringify(x.full));
  const why=(dup?' · '+dup+'줄은 그 날에 이미 있어 그대로 두었어요':'')+(full?' · '+full+'줄은 그 날이 세 단원이라 그대로 두었어요':'');
  document.getElementById('hf-note')?.remove();
  if(!ch.length){_hfLast=null;_hwNote(_hdpMD(from)+' 숙제를 옮기지 못했어요'+why,[]);return false;}
  const c=classId||(_hdpCls(sid)||{}).id;
  _hfLast={items:ch.map(x=>({classId:c,a:x.a,full:x.full})),at:Date.now()};
  _hfAfter(c);
  _hwNote(_hdpMD(from)+' 숙제 '+moved+'줄 → '+_hdpMD(to)+why,[['되돌리기','hfUndo()']]);
  return true;
}
// ── [5] 끌지 않고 옮기기 — 줄 메뉴 '다른 날로 옮기기' → 날짜 칸 누르기 (진도 칩의 pgChipTap 과 같은 꼴) ──
let _hwPick=null;
function hwPickStart(d,label){
  try{if(typeof pgMoveCancel==='function')pgMoveCancel();}catch(e){}
  try{pgDaySheetClose();}catch(e){}
  try{pgMenuClose();}catch(e){}
  _hsClosePop();
  _hwPick=d;
  _hwPickPaint();
  _hwNote((label||'숙제')+' — 옮길 날짜 칸을 누르세요',[['날짜로 입력','hwPickInput()'],['취소','hwPickCancel()']]);
}
function hwPickCancel(){
  const had=!!_hwPick;_hwPick=null;_hwPickPaint();
  if(had)document.getElementById('hf-note')?.remove();
}
function _hwPickPaint(){
  document.querySelectorAll('.pg-hw-row.hw-sel').forEach(x=>x.classList.remove('hw-sel'));
  document.querySelectorAll('.pg-cal-grid').forEach(g=>g.classList.toggle('hw-picking',!!_hwPick));
  const p=_hwPick;if(!p||p.multi||!p.aid)return;
  document.querySelectorAll('.pg-hw-row[data-aid="'+p.aid+'"][data-ds="'+p.ds+'"]').forEach(x=>{
    if(!p.unit||x.dataset.unit===String(p.unit))x.classList.add('hw-sel');
  });
}
function _hwPickIs(x){const p=_hwPick;return !!(p&&!p.multi&&x&&x.aid&&x.aid===p.aid&&x.ds===p.ds&&(!p.unit||String(x.unit||'')===String(p.unit)));}
// 고르기 상태에서 날짜 칸을 누르면 — 칸 안의 칩 · 줄을 눌러도 그 칸으로 (같은 줄이면 풀린다)
document.addEventListener('click',e=>{
  if(!_hwPick)return;
  const cell=e.target&&e.target.closest&&e.target.closest('.pg-cell[data-ds]');
  if(!cell)return;
  e.preventDefault();e.stopPropagation();
  const row=e.target.closest('.pg-hw-row');
  const p=_hwPick;
  if(row&&!p.multi&&row.dataset.aid===p.aid&&row.dataset.ds===p.ds&&(!p.unit||row.dataset.unit===String(p.unit))){hwPickCancel();return;}
  _hwPick=null;_hwPickPaint();
  document.getElementById('hf-note')?.remove();
  hwPlace(p,cell.dataset.ds);
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&_hwPick)hwPickCancel();});
// [날짜로 입력] — 날짜 입력 창 (지금의 창과 같은 자리 · 같은 id)
let _hwDatePend=null;
function hwPickInput(){
  const p=_hwPick;if(!p)return;
  _hwPick=null;_hwPickPaint();
  document.getElementById('hf-note')?.remove();
  hwDatePop(p);
}
function hwDatePop(p){
  _hsClosePop();
  _hwDatePend=p;
  const T=ppToday();
  const d0=(p.ds&&p.ds>=T)?_ppAddDay(p.ds):T;   // 앞날 줄은 다음 날 · 지난 줄은 오늘 (min 없음 — 지난 날로도)
  const el=document.createElement('div');el.id='hx-pop';el.className='hx-pop';
  el.innerHTML='<div class="hx-pop-h"><span>'+escAttr(p.label||p.unit||'숙제')+' — 다른 날로</span><button type="button" class="wb-after-x" aria-label="닫기" onclick="_hsClosePop()">×</button></div>'
    +'<div class="hx-pop-f"><input type="date" class="pl-input" id="hf-move-d" value="'+d0+'" aria-label="옮길 날짜">'
    +'<button type="button" class="btn bt" id="hf-move-go" onclick="hwDateGo()">옮기기</button></div>';
  document.body.appendChild(el);
  el.style.left='16px';el.style.top='120px';el.style.width=Math.min(360,window.innerWidth-32)+'px';
}
function hwDateGo(){
  const nd=(document.getElementById('hf-move-d')||{}).value||'';
  const p=_hwDatePend;_hwDatePend=null;
  _hsClosePop();
  if(!p||!nd)return;
  hwPlace(p,nd);
}
// 옮길 수 있는 줄 — 반복 숙제의 안 한 줄 (지난 줄도). 완료한 줄 · 연기 흔적 줄은 옮기지 않는다
function hwMovable(s){return !!s&&!s.done&&!ppIsFlexDefer(s)&&!ppIsWeekDefer(s);}
// 한 줄을 다른 날로 — 어느 날이나 (지난 날 · 오늘 · 앞날)
//  교재형:  앞날→앞날  그 날 몫 −1 · 놓은 날 pins (지금 그대로)
//           앞날→지난 날  그 날 몫 −1 · 지난 날에 줄을 넣는다 (그 단원은 앞날에 다시 깔리지 않는다)
//           지난 날→앞날  지난 줄을 빼고 · 놓은 날 pins · 그 날 몫 +1 (연기 흔적 없음)
//           지난 날→지난 날  그 줄의 날짜만
//  그 밖의 반복 숙제: 그 줄의 날짜만 (같은 날에 이미 줄이 있으면 옮기지 않는다)
async function hwMoveLine(aid,from,to,opts){
  const o=opts||{};
  const a=(_cache.assignments||[]).find(x=>x.id===aid);if(!a||!to||to===from)return false;
  const say=m=>{if(!o.quiet)toast(m);};
  if(a.category==='class5'){if(!o.quiet)hwC5Note();return false;}
  if(!(a.schedule||[]).length){
    if(!o.quiet)return hwMoveSingle(aid,from,to);   // 일정 없는 숙제는 마감일을 (feat/hw-drag-all)
    say('날짜는 숙제 고치기에서 바꿔요');return false;
  }
  // 일정이 있는 반복 · 클래스5 가 아닌 종류도 반복 숙제처럼 '그 줄의 날짜만' (fix/hw-drag-polish)
  if(typeof ppSandbox==='function'&&ppSandbox()){say('체험 모드에서는 저장하지 않아요');return false;}
  const T=ppToday();
  if(hwIsBookFlow(a)){
    const cur=_hwSchedOf(a)||[];
    const sc=cur.find(s=>s&&s.date===from&&hwMovable(s)&&(!o.unit||String(s.unit||'')===String(o.unit)));if(!sc){say('옮길 수 있는 줄이 아니에요');return false;}
    if(cur.filter(s=>s&&s.date===to&&!ppIsFlexDefer(s)).length>=3){if(!o.quiet)_hwFullNote(a,'line',from,to,sc.unit);return 'full';}
    // 기본은 이 줄부터 뒤까지 함께 — 낸 요일대로 차례로 (2026-12-06 feat/hw-cascade)
    if(typeof ppHwCascadePlan==='function')return await hwCascade(aid,{kind:'move',unit:sc.unit,from,to,only:!!o.only,quiet:!!o.quiet});
    const unit=sc.unit,book=sc.book||a.bookTitle||'';
    await hfEdit(aid,(x,c)=>{
      if(from>=T){x.dayN[from]=Math.max(0,_hfNOf(x,c,from)-1);delete x.pins[from];}
      if(from<T){   // 지난 줄을 꺼낸다 (같은 날·같은 단원의 안 한 줄 하나)
        const i=(x.schedule||[]).findIndex(s=>s&&s.date===from&&String(s.unit||'')===String(unit||'')&&hwMovable(s));
        if(i>=0)x.schedule.splice(i,1);
      }
      if(to<T){x.schedule.push({date:to,book,unit});x.schedule.sort((p,q)=>String(p.date).localeCompare(String(q.date)));}
      else{
        // 놓은 날은 한 단원 더 — 지난 줄에서 왔으면 그 날 원래 단원을 남기고 더한다
        if(from<T)x.dayN[to]=Math.min(3,_hfNOf(x,c,to)+1);
        x.pins[to]=unit;
      }
    },'',{notice:()=>_hwMoveNote(a,from,to,unit)});
    return true;
  }
  const c=_hdpCls(a.sid);
  const line=(a.schedule||[]).find(s=>s&&s.date===from&&hwMovable(s)&&(!o.unit||String(s.unit||'')===String(o.unit)))||(a.schedule||[]).find(s=>s&&s.date===from&&hwMovable(s));if(!line){say('옮길 수 있는 줄이 아니에요');return false;}
  // 같은 날에 이미 줄이 있으면 — 쓰지 않고 [두 날 맞바꾸기] · [합쳐서 N권] (feat/hw-drag-all)
  const other=(a.schedule||[]).find(s=>s&&s!==line&&s.date===to&&ppHwStatusOf(a,s)!=='defer')||(a.schedule||[]).find(s=>s&&s!==line&&s.date===to);
  if(other){if(!o.quiet)hwDupNote(a,line,other,from,to);return 'dup';}
  const prev={schedule:JSON.parse(JSON.stringify(a.schedule||[])),dayN:a.dayN?{...a.dayN}:null,pins:a.pins?{...a.pins}:null,flex:!!a.flex,due:a.due||'',
    rule:{auto:a.auto===undefined?undefined:a.auto}};
  line.date=to;
  a.schedule.sort((x,y)=>String(x.date).localeCompare(String(y.date)));
  a.due=a.schedule[a.schedule.length-1].date;
  // 자동 진행(auto)인 반복 숙제는 읽을 때 시작일부터 규칙대로 다시 깔아(recurRebase) 옮긴 날짜가 되돌아간다 — 손으로 옮기면 자동 진행을 끈다
  if(a.auto&&!a.flex)a.auto=false;
  try{await supaUpsert('assignments',a.id,a,a.sid);}
  catch(e){console.error('hwMoveLine:',e);toast('저장 실패 — 네트워크를 확인해 주세요');return false;}
  _hfLast={items:[{classId:c&&c.id,a,prev,r:null,lesson:null}],at:Date.now()};
  _hfAfter(c&&c.id);
  if(!o.quiet)_hwMoveNote(a,from,to,line.unit);
  return true;
}
// ── 교재형 숙제의 조정 하나 — 계산(ppHwCascadePlan) → 쓰기 한 번 → 알림 띠 [되돌리기] (feat/hw-cascade) ──
async function hwCascade(aid,op){
  const a=(_cache.assignments||[]).find(x=>x.id===aid);if(!a)return false;
  if(typeof ppSandbox==='function'&&ppSandbox()){toast('체험 모드에서는 저장하지 않아요');return false;}
  const T=ppToday();
  const p=ppHwCascadePlan(a,op,_hdpCls(a.sid),T);
  if(!p){if(!op.quiet)toast('옮길 수 있는 줄이 아니에요');return false;}
  if(p.full){if(!op.quiet)toast('하루 세 단원까지 낼 수 있어요');return 'full';}
  if(p.block&&op.quiet)return 'block';
  if(p.block){   // 앞 단원보다 앞에는 놓지 않는다 — 그 단원부터 함께 옮기기
    const u=p.block.unit;
    _hwNote('앞 단원 '+u+'('+_hdpMD(p.block.date)+')보다 앞에는 놓을 수 없어요',
      [[escAttr(u)+'부터 함께 옮기기',"document.getElementById('hf-note')?.remove();hwMoveLine('"+a.id+"','"+p.block.date+"','"+op.to+"',{unit:'"+escJsA(u)+"'})"]]);
    return false;
  }
  if(!p.ok)console.warn('hwCascade: 다시 읽은 일정이 계산과 달라요',op);
  await hfEdit(aid,x=>{
    x.schedule=p.t.schedule;x.dayN=p.t.dayN;x.pins=p.t.pins;
    if(Object.keys(p.t.dayHow).length)x.dayHow=p.t.dayHow;else delete x.dayHow;
  },'',{notice:()=>{if(!op.quiet)_hwCascadeNote(a,op,p);}});
  return true;
}
function _hwCascadeNote(a,op,p){
  const T=ppToday(),md=_hdpMD,nm=_hdpName(a);
  const end=(p.endFrom&&p.endTo&&p.endFrom!==p.endTo)?' · 끝나는 날 '+md(p.endFrom)+' → '+md(p.endTo):'';
  const verb=p.dir==='earlier'?'당겨졌어요':'밀렸어요';
  const btns=[['되돌리기','hfUndo()']];
  let t;
  if(op.kind==='move'){
    if(op.only){_hwMoveNote(a,op.from,op.to,p.unit);return;}
    t=nm+' '+p.unit+' '+md(op.from)+' → '+md(op.to)+(p.moved?' · 뒤 '+p.moved+'줄도 '+(op.to<T?'한 칸씩 ':'요일대로 ')+verb:'');
    btns.push(['이 줄만 옮기기',"hwMoveOnly('"+a.id+"','"+op.from+"','"+op.to+"','"+escJsA(String(p.unit||''))+"')"]);
    if(op.to<T)btns.push(['완료로 표시',"hwMarkDoneLine('"+a.id+"','"+op.to+"','"+escJsA(String(p.unit||''))+"')"]);
  }else if(op.kind==='rest')t=nm+' '+md(op.date)+' 쉬기'+(p.moved?' · 뒤 '+p.moved+'줄이 한 칸씩 '+verb:'');
  else if(op.kind==='more')t=nm+' '+md(op.date)+' 한 단원 더'+(p.moved?' · 뒤 '+p.moved+'줄이 한 칸씩 '+verb:'');
  else if(op.kind==='pull')t=nm+' '+p.unit+' 미리 완료 · 뒤 '+p.moved+'줄이 한 칸씩 '+verb;
  else t=nm+' '+md(op.date)+'부터 요일대로 다시 깔았어요 · '+p.moved+'줄 바뀜';
  _hwNote(t+end,btns);
}
// [이 줄만 옮기기] — 방금 것을 되돌리고 그 줄만 옮긴다 (다른 줄 그대로)
async function hwMoveOnly(aid,from,to,unit){
  const L=_hfLast;
  if(L){_hfLast=null;document.getElementById('hf-note')?.remove();await _hfRestore(L);}
  await hwMoveLine(aid,from,to,{unit,only:true});
}
// 줄 메뉴 — '오늘부터 이어서'(지난 줄) · '여기부터 요일대로 다시 깔기'(오늘 이후 줄)
function hwFromToday(aid,ds,unit){return hwMoveLine(aid,ds,ppToday(),{unit});}
function hwRelayFrom(aid,ds){return hwCascade(aid,{kind:'relay',date:ds});}
// 앞날 줄을 미리 완료로 체크한 뒤 — [뒤 일정 한 칸씩 당기기] 를 단 알림
function hwPreDoneNote(aid,ds,unit){
  const a=(_cache.assignments||[]).find(x=>x.id===aid);if(!a||!hwIsBookFlow(a)||ds<=ppToday())return;
  _hwNote(unit+' 미리 완료',[['뒤 일정 한 칸씩 당기기',"document.getElementById('hf-note')?.remove();hwCascade('"+aid+"',{kind:'pull',date:'"+ds+"',unit:'"+escJsA(String(unit||''))+"'})"]]);
}
function _hwMoveNote(a,from,to,unit){
  const T=ppToday();
  const head=_hdpName(a)+' '+_hdpMD(from)+' → '+_hdpMD(to);
  if(to<T){   // 지난 날 — 안 한 줄인 채로 간다. 했으면 [완료로 표시]
    _hwNote(head+' · 지난 날이라 안 한 숙제로 보여요',
      [['되돌리기','hfUndo()'],['완료로 표시','hwMarkDoneLine(\''+a.id+'\',\''+to+'\',\''+escJsA(String(unit||''))+'\')']]);
    return;
  }
  if(from<T||a.category!=='recur'){_hwNote(head,[['되돌리기','hfUndo()']]);return;}   // 요일 규칙은 반복 숙제만
  _hwNote(head,[['되돌리기','hfUndo()'],['앞으로 매주 이렇게','hwWeekly(\''+a.id+'\',\''+from+'\',\''+to+'\')']]);
}
// 지난 날로 옮긴 줄을 완료로 — 선생님이 네모를 누를 때와 같다 (done · doneBy 'teacher' · doneAt 지금)
async function hwMarkDoneLine(aid,ds,unit){
  const a=(_cache.assignments||[]).find(x=>x.id===aid);if(!a)return;
  if(typeof ppSandbox==='function'&&ppSandbox()){toast('체험 모드에서는 저장하지 않아요');return;}
  const s=(a.schedule||[]).find(x=>x&&x.date===ds&&String(x.unit||'')===String(unit||'')&&!x.done)||(a.schedule||[]).find(x=>x&&x.date===ds&&!x.done);
  if(!s)return;
  s.done=true;s.doneBy='teacher';s.doneAt=new Date().toISOString();
  try{await supaUpsert('assignments',a.id,a,a.sid);}
  catch(e){console.error('hwMarkDoneLine:',e);toast('저장 실패 — 네트워크를 확인해 주세요');return;}
  _hfLast=null;
  document.getElementById('hf-note')?.remove();
  const c=_hdpCls(a.sid);_hfAfter(c&&c.id);
  toast('완료로 표시했어요');
}
// [앞으로 매주 이렇게] — 방금 옮긴 것을 되돌리고, 그 요일을 규칙에서 바꾼다(수 → 목)
async function hwWeekly(aid,from,to){
  const L=_hfLast;
  if(L){_hfLast=null;await _hfRestore(L);}
  const a=(_cache.assignments||[]).find(x=>x.id===aid);if(!a)return;
  const spec=ppHwDaysSpec(a,_hdpCls(a.sid));
  const fd=_hdpDow(from),td=_hdpDow(to);
  const days=new Set(spec.days);days.delete(fd);days.add(td);
  const wn=Object.assign({},spec.wdayN||{});if(wn[fd]){wn[td]=wn[fd];delete wn[fd];}
  await hwApplyDays(aid,{rule:'custom',days:[...days],wdayN:wn,skipOk:spec.skipOk,spans:spec.spans||[]});
}
// 숙제 띠의 칩을 날짜에 놓기 — 그 날 한 번 더 (교재형은 그날 한 단원 더)
async function hwOneMore(aid,ds){
  const a=(_cache.assignments||[]).find(x=>x.id===aid);if(!a)return;
  if(a.category==='class5'){toast('클래스5 숙제는 클래스5 일정을 따라요');return;}
  if(!(a.schedule||[]).length){toast('날짜별 일정이 있는 숙제만 한 번 더 낼 수 있어요');return;}
  if(hwIsBookFlow(a)){
    await hfEdit(aid,(x,c)=>{x.dayN[ds]=Math.min(3,_hfNOf(x,c,ds)+1);},'',{notice:()=>_hwNote(_hdpName(a)+' '+_hdpMD(ds)+' 한 단원 더',[['되돌리기','hfUndo()']])});
    return true;
  }
  // 교재형이 아닌 반복 숙제 — 줄 하나 더 (같은 날에 줄이 있으면 [3] 알림 · 리딩앤은 그 요일 권수) (feat/hw-drag-all)
  return _hwAddLine(a,ds);
}

// ── 숙제 띠 — 캘린더 바로 위, 고른 학생의 진행 중인 숙제 ──
function _pgHwStripHtml(classId,sid){
  if(!sid)return '';
  const t=ppToday();
  const c=DB.classes().find(x=>x.id===classId)||_hdpCls(sid);
  const live=ppLive(_cache.assignments||[]).filter(a=>a&&a.sid===sid&&(typeof hwCounted!=='function'||hwCounted(a))&&!a.completedAt).filter(a=>{
    const sch=a.schedule||[];
    if(sch.length)return sch.some(s=>s&&s.date>=t);
    return String(a.due||a.date||'')>=t;
  });
  const ord=a=>a.category==='recur'?(hwIsBookFlow(a)?0:1):a.category==='class5'?2:3;
  live.sort((x,y)=>ord(x)-ord(y));
  const chip=a=>{
    const nm=_hdpName(a);
    const tb=a.bookId?(_cache.globalTextbooks||[]).find(b=>b.id===a.bookId):null;
    const col=(tb&&typeof pgAreaOfTb==='function'&&_PG_CAT_COLORS[pgAreaOfTb(tb)])||(a.category==='class5'?_PG_C5_COLOR:'var(--text-muted)');
    let sub,click,drag='';
    const dg=` draggable="true" ondragstart="hwStripDragStart(event,'${classId}','${a.id}')"`;   // 모든 칩을 끌 수 있다 (feat/hw-drag-all)
    if(a.category==='class5'){sub='자동';click=`hdpPop(event,'${a.id}')`;drag=dg;}
    else if((a.schedule||[]).length){
      const spc=ppHwDaysSpec(a,c);
      sub=spc.days.join(' ')||'요일 없음';click=`hdpPop(event,'${a.id}')`;
      // 리딩앤 권수 — 지금 걸려 있는 기간(없으면 평소 요일)의 요일마다 권수. 같으면 '하루 3권', 다르면 '토 3 · 일 2권' (feat/rn-count-2)
      if(typeof ppRnIs==='function'&&ppRnIs(a)){
        const sps=spc.spans||[];let si=-1;sps.forEach((x,i)=>{if(x.from<=t&&t<=x.to)si=i;});
        const r=ppRnDaysRead(a,sps,t);
        const sec=si>=0?r.spans[si]:r.base,dl=si>=0?(sps[si].days||[]):spc.days;
        const vals=[...new Set(dl.map(d=>+sec.eff[d]||0))];
        if(vals.length===1&&vals[0])sub=(dl.join(' ')||'요일 없음')+' · 하루 '+vals[0]+'권';
        else if(vals.some(Boolean))sub=ppRnDaysLabel(dl,sec.eff,true);
      }
      drag=dg;
    }else{sub=_hdpMD(a.due||a.date)+' 까지';click=`openEditAssignModal('${a.id}')`;drag=dg;}
    const tip=nm+' · '+sub+(a.category==='class5'?' — '+_HW_C5_WHY
      :(a.schedule||[]).length?' — 누르면 요일 바꾸기 · 날짜 칸에 끌어 놓으면 그 날 한 번 더(지난 날도)'
      :' — 누르면 숙제 고치기 · 날짜 칸에 끌어 놓으면 마감일 바꾸기');
    return `<button type="button" class="pg-hws" style="--pgc:${col}" data-aid="${a.id}" title="${escAttr(tip)}"${drag} onclick="event.stopPropagation();${click}">`
      +`<i class="pg-hws-ck" aria-hidden="true"></i><span class="pg-hws-n">${escAttr(nm)}</span><span class="pg-hws-d">${escAttr(sub)}</span></button>`;
  };
  return `<div class="pg-hws-row" role="group" aria-label="진행 중인 숙제">${live.map(chip).join('')}`
    +`<button type="button" class="btn bo pg-hws-add" onclick="openAssignModal('${sid}')">+ 숙제</button></div>`;
}
// 숙제 탭 표의 '요일' 칸 — 요일 점 일곱 개 + 작은 글
function hwDowDotsHtml(a){
  if(!a||!(a.schedule||[]).length)return '';
  const sp=ppHwDaysSpec(a,_hdpCls(a.sid));
  const on=new Set(sp.days);
  const lbl=a.category==='class5'?'클래스5 일정':(sp.days.length===7?'매일':sp.days.join(' '));
  return '<span class="hdp-dots" aria-hidden="true">'+PP_DOW_ORDER.map(d=>'<i class="hdp-dot'+(on.has(d)?' on':'')+'"></i>').join('')+'</span>'
    +'<span class="hdp-dl">'+escAttr(lbl)+'</span>';
}
