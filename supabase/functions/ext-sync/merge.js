// Page & Pencil — 클래스5·리딩앤 맞추기의 합치는 규칙 (2026-11-28 · 한 파일로 2026-12-06 feat/ext-auto)
//
// 순수 함수만 둔다 — 화면·DB·네트워크·전역 자료를 쓰지 않는다. 받은 숙제를 고치지 않고 새 사본을 돌려준다.
// 같은 응답을 두 번 넣어도 결과가 같다.
// 같은 글자의 사본이 두 곳에 있다 (검사가 한 글자도 다르지 않은지 본다):
//   js/ext_merge.js                          — 앱: 보통 스크립트로 읽어 함수가 전역에 놓인다
//   supabase/functions/ext-sync/merge.js     — 함수: import 하면 맨 아래 globalThis.ppExtMerge 로 쓴다
// 고칠 때는 js/ext_merge.js 를 고치고 함수 폴더로 그대로 옮겨 적는다.

// ── 클래스5·리딩앤 맞추기 — 합치는 규칙 (2026-11-28) ─────────────────────
function _extNorm(s){return String(s||'').replace(/[\u2018\u2019]/g,"'").replace(/\s+/g,' ').trim().toLowerCase();}
// 느슨한 비교 — 띄어쓰기·구두점·0 채움 차이를 무시한다 ('Unit 03' = 'unit 3', 'Lesson 1.' = 'lesson 1')
function _extLoose(s){return _extNorm(s).replace(/[^a-z0-9가-힣]+/g,' ').replace(/\b0+(\d)/g,'$1').replace(/\s+/g,'');}
function _extClone(o){return JSON.parse(JSON.stringify(o||{}));}
// 클래스5 lastAt('2026-11-27 20:31:54', 한국 시각·시간대 표시 없음) → ISO(UTC)
function ppKstToIso(s){
  const t=String(s||'').trim();if(!t)return '';
  if(/[zZ]|[+-]\d\d:?\d\d$/.test(t)){const d=new Date(t);return isNaN(d)?'':d.toISOString();}
  const m=/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(t);
  if(!m)return '';
  return new Date(Date.UTC(+m[1],+m[2]-1,+m[3],(+m[4]||0)-9,+m[5]||0,+m[6]||0)).toISOString();
}
// ISO(UTC) → 그 시각의 한국 날짜 'YYYY-MM-DD'
function ppKstDay(iso){
  const d=new Date(String(iso||''));if(isNaN(d))return '';
  return new Date(d.getTime()+9*3600*1000).toISOString().slice(0,10);
}
// 끝낸 날 — doneAt 이 있으면 그 시각의 한국 날짜, 없으면 줄 날짜
function _extDoneDay(x){return (x&&x.doneAt&&ppKstDay(x.doneAt))||String((x&&x.date)||'');}
// assign : 그 학생의 클래스5 숙제 한 줄 (없으면 {sid} 로 빈 꼴을 넘긴다 — 새로 만든다)
// rows   : ext-sync 응답 rows [{date,hwIdx,book,unit,progress,clear,lastAt,acnt,ecnt}]
// gone   : 클래스5 에서 사라진 hwIdx 목록 — 끝내지 않은 줄은 날짜와 상관없이 지운다 (이번 응답에 다시 온 과제는 빼고)
// opts   : {from, to, complete} — 이번에 읽은 범위. complete(상세를 끝까지 다 읽음)일 때만
//          그 범위의 오늘부터·hwIdx 없음·응답의 어느 과제와도 맞지 않은 옛 줄을 지운다 (클래스5 에 없는 과제)
// 돌려주는 값 {assign, changed, created, stats:{done,newHw,moved,removed,renamed}, other:[{date,book,unit,why}], newlyDone:[줄]}
function ppExtMergeClass5(assign,rows,gone,today,opts){
  const o=opts||{};
  const a=_extClone(assign);
  const created=!a.id;
  if(created){a.type='class5';a.category='class5';a.syncedFrom='class5';a.bookTitle='클래스5';a.text='클래스5';}
  const before=JSON.stringify(a.schedule||[]);
  const sch=(a.schedule||[]).map(x=>({...x}));
  const stats={done:0,newHw:0,moved:0,removed:0,renamed:0};
  const other=[],newlyDone=[];
  // 같은 과제가 응답에 두 번 오면(두 날에 걸친 과제) 앞 날짜 하나로 본다
  const byIdx=new Map();
  (rows||[]).slice().sort((x,y)=>String(x.date).localeCompare(String(y.date))).forEach(r=>{
    if(r&&r.hwIdx!=null&&r.date&&!byIdx.has(String(r.hwIdx)))byIdx.set(String(r.hwIdx),r);
  });
  // hwIdx 가 없는 옛 줄 찾기 — ① 날짜+교재+단원 ② 같은 날 느슨한 교재·단원 ③ 같은 날·같은 교재에 옛 줄과 과제가 하나씩뿐
  const legacy=x=>x&&!x.hwIdx;
  const findLegacy=r=>{
    let l=sch.find(x=>legacy(x)&&x.date===r.date&&_extNorm(x.book)===_extNorm(r.book)&&_extNorm(x.unit)===_extNorm(r.unit));
    if(l)return l;
    l=sch.find(x=>legacy(x)&&x.date===r.date&&_extLoose(x.book)===_extLoose(r.book)&&_extLoose(x.unit)===_extLoose(r.unit));
    if(l)return l;
    const c=sch.filter(x=>legacy(x)&&x.date===r.date&&_extLoose(x.book)===_extLoose(r.book));
    const same=[...byIdx.values()].filter(y=>y.date===r.date&&_extLoose(y.book)===_extLoose(r.book));
    return (c.length===1&&same.length===1)?c[0]:null;
  };
  byIdx.forEach((r,hw)=>{
    let line=sch.find(x=>x&&String(x.hwIdx||'')===hw);
    if(!line)line=findLegacy(r);
    if(!line){line={date:r.date,book:r.book||'',unit:r.unit||''};sch.push(line);stats.newHw++;}
    else if(line.date!==r.date||(r.book&&line.book!==r.book)||(r.unit&&line.unit!==r.unit)){
      if(line.date!==r.date)stats.moved++;
      else if(line.hwIdx&&String(line.hwIdx)===hw)stats.renamed++;     // 같은 과제 번호 — 교재·단원 이름만 바뀜
      line.date=r.date;if(r.book)line.book=r.book;if(r.unit)line.unit=r.unit;
    }
    line.hwIdx=hw;
    if(r.ecnt!=null)line.c5e=+r.ecnt||0;
    if(r.clear){
      if(!line.done){line.done=true;line.doneBy='class5';line.doneAt=ppKstToIso(r.lastAt)||'';stats.done++;newlyDone.push(line);}
    }else if(line.done){
      if(line.doneBy==='class5'){delete line.done;delete line.doneBy;delete line.doneAt;}
      // 선생님·학생이 손으로 체크한 줄은 풀지 않는다 — '다른 곳' 으로 센다
      else other.push({date:line.date,book:line.book||'',unit:line.unit||'',why:'앱에서는 완료 · 클래스5 는 '+(+r.progress||0)+'%'});
    }
  });
  const goneSet=new Set((gone||[]).map(String).filter(h=>!byIdx.has(h)));
  const inRange=d=>(!o.from||d>=o.from)&&(!o.to||d<=o.to);
  const kept=sch.filter(x=>{
    if(!x)return false;
    const d=String(x.date||'');
    // 클래스5 에서 사라진 과제 — 끝내지 않은 줄이면 날짜와 상관없이 지운다 (오늘 몫으로 남았다가 밀림이 되던 것).
    // 끝낸 줄(클래스5·손 체크 모두)은 기록으로 남긴다 (2026-12-03 라이브 확인)
    if(x.hwIdx&&goneSet.has(String(x.hwIdx))&&!x.done){stats.removed++;return false;}
    // 클래스5 에 없는 옛 줄 — 다 읽은 범위 안·오늘 뒤·손으로 체크하지 않은 줄만
    if(o.complete&&!x.hwIdx&&d>=today&&inRange(d)&&!x.done){stats.removed++;return false;}   // 오늘부터 (지난 날 옛 줄은 그대로)
    return true;
  });
  kept.sort((x,y)=>String(x.date).localeCompare(String(y.date)));
  a.schedule=kept;
  if(kept.length){a.due=kept[kept.length-1].date;if(!a.date||a.date>kept[0].date)a.date=kept[0].date;}
  const changed=created?kept.length>0:JSON.stringify(kept)!==before;
  return {assign:a,changed,created,stats,other,newlyDone};
}
// 클래스5 숙제 줄 → 그 학생 교재 목록(textbooks via 'class5')의 시작·현재 단원·완료
//   · 끝낸 줄이 있거나 오늘 이전 줄이 있는 교재만 다룬다 — 앞으로만 잡힌 교재는 만들지 않는다
//   · 완료 = 숙제 줄에 있는 그 교재의 줄을 모두 끝냄 (클래스5 는 단원을 건너뛰며 내므로 교재 DB 단원 수와 견주지 않는다)
//     완료일 = 마지막으로 끝낸 줄의 날. 이미 완료로 적힌 교재는 늘 그대로(완료일도 — 복습 단원이 다시 잡혀도)
//   · 손으로 넣은 같은 이름의 교재(via 없음)는 건드리지 않는다
//   · active 는 건드리지 않는다 — 지금 자료는 '완료한 책도 active:true' 이고 학생 교재 목록이 active!==false 로 고른다
//     (새로 만드는 줄만 active:true). 완료한 교재의 currentUnit 은 ''. startUnit 은 새로 만들 때와 진행 중일 때만
//   · 이미 완료로 적혀 있고 지금도 줄이 모두 끝나 있으면 저장 목록에 넣지 않는다 (쓰기 0)
// 돌려주는 값: 저장할 줄 목록 (바뀐 것만)
function ppExtC5Books(textbooks,assign,sid,unitsOf,today){
  const sch=(assign&&assign.schedule)||[];
  const books=new Map();
  sch.forEach(x=>{if(x&&x.book){const k=_extNorm(x.book);if(!books.has(k))books.set(k,{title:x.book,lines:[]});books.get(k).lines.push(x);}});
  const out=[];
  books.forEach((b,k)=>{
    const lines=b.lines.slice().sort((x,y)=>String(x.date).localeCompare(String(y.date)));
    const done=lines.filter(x=>x.done);
    if(!done.length&&!lines.some(x=>String(x.date)<=today))return;     // 앞으로만 잡힌 교재 (오늘 시작한 교재는 '진행')
    const mine=(textbooks||[]).filter(t=>t&&!t._deleted&&t.sid===sid&&_extNorm(t.title)===k);
    if(mine.some(t=>t.via!=='class5'))return;
    const isNew=!mine[0];
    const cur=isNew?{sid,title:b.title,type:'교재',via:'class5',active:true,completed:false,currentUnit:''}:{...mine[0]};
    const allDone=done.length===lines.length;
    // 이미 완료로 적힌 교재는 되돌리지 않는다 — 클래스5 는 끝낸 교재의 단원을 복습으로 다시 내기도 한다(넉 달 뒤까지).
    // completed·completedDate·currentUnit·active 모두 그대로, 저장 목록에도 넣지 않는다 (2026-12-03 라이브 확인)
    if(!isNew&&cur.completed===true)return;
    const doneSorted=done.slice().sort((x,y)=>_extDoneDay(x).localeCompare(_extDoneDay(y))||String(x.date).localeCompare(String(y.date)));
    const lastDay=doneSorted.length?_extDoneDay(doneSorted[doneSorted.length-1]):'';
    const next={...cur};
    if(allDone){
      next.completed=true;next.currentUnit='';next.completedDate=lastDay||today;
      if(isNew)next.startUnit=String(lines[0].unit||'');
    }else{
      next.completed=false;delete next.completedDate;
      next.startUnit=String(lines[0].unit||'');
      next.currentUnit=done.length?String(done[done.length-1].unit||''):'';
    }
    const same=['startUnit','currentUnit','completed','completedDate','active'].every(f=>String(next[f]==null?'':next[f])===String(cur[f]==null?'':cur[f]));
    if(!mine[0]||!same)out.push(next);
  });
  return out;
}
// 리딩앤 — 원서 DB(library) 와 잇기 (2026-12-06 feat/ext-auto)
//   ① rnId 가 같은 줄 ② 느슨한 제목 + 시리즈가 같은 줄 ③ 느슨한 제목이 같은 줄이 하나뿐일 때 그 줄 · 없으면 null
//   시리즈는 원서 DB 의 series(리딩앤 분류)·subSeries(리딩앤 시리즈) 어느 쪽이든 책의 series·category 와 맞으면 같다고 본다
function ppLibMatch(book,libRows){
  const rows=(libRows||[]).filter(r=>r&&!r._deleted&&r.title);
  const bk=book||{};
  if(bk.rnId){const r=rows.find(x=>x.rnId&&String(x.rnId)===String(bk.rnId));if(r)return r;}
  const t=_extLoose(bk.title);if(!t)return null;
  const same=rows.filter(x=>_extLoose(x.title)===t);
  if(!same.length)return null;
  const sers=[bk.series,bk.category].map(_extLoose).filter(Boolean);
  const hit=same.find(x=>[x.series,x.subSeries].map(_extLoose).some(s=>s&&sers.indexOf(s)>=0));
  if(hit)return hit;
  return same.length===1?same[0]:null;
}
// 원서 DB 에 없는 책의 새 줄 — id 는 리딩앤 책 번호(없으면 느슨한 제목)로 정한다 (같은 응답을 다시 합쳐도 새 줄이 또 생기지 않게)
function ppRnLibRow(bk){
  const key=bk.rnId?String(bk.rnId).replace(/[^A-Za-z0-9_-]/g,''):_extLoose(bk.title).slice(0,40);
  const row={id:'lib-rn-'+key,type:'library',source:'readingn',title:bk.title,author:bk.author||'',series:bk.category||'',subSeries:bk.series||'',
    level:bk.level||'',wordCount:+bk.words||0,coverUrl:bk.cover||'',cefr:bk.cefr||'',rnId:bk.rnId||''};
  Object.keys(row).forEach(k=>{if(row[k]===''||row[k]===0)delete row[k];});
  row.title=bk.title;
  return row;
}
// 빈 칸만 채운다 — 바뀐 것이 있으면 새 사본, 없으면 null
function _extFill(row,vals){
  let ch=false;const n={...row};
  Object.keys(vals).forEach(k=>{
    const v=vals[k];
    if(v===undefined||v===null||v===''||v===0)return;
    if(n[k]===undefined||n[k]===null||n[k]===''||n[k]===0){n[k]=v;ch=true;}
  });
  return ch?n:null;
}
// 리딩앤
// state : {sid, readings, textbooks, library, assigns, cards}  (그 학생 것 · library 는 원서 DB 줄)
// days  : [{date, books:[{title,series,level,category,stages,completed, rnId,author,words,cover,rnLevelNo,cefr,stagesDone,reads}]}]
// words : [{word, registeredAt(ms)}]
// 돌려주는 값 {readings:[새 줄], readingsUpd:[빈 칸을 채운 옛 줄], textbooks:[새 완료 원서], textbooksUpd:[bookId 를 채운 줄],
//   library:[새 원서 DB 줄], libraryUpd:[빈 rnId·wordCount·coverUrl 을 채운 줄], assigns:[바뀐 숙제], expose:[이미 있는 카드의 단어],
//   add:[{word,srcUnit,date}], stats:{books,newWords,newLib}, other:[]}
// 줄을 새로 만드는 것은 '없던 날의 기록' 뿐 — 같은 날·같은 책(느슨한 제목) 줄이 있으면 빈 칸만 채운다
function ppExtMergeReadingn(state,days,words,today){
  const st=state||{};const sid=st.sid;
  const out={readings:[],readingsUpd:[],textbooks:[],textbooksUpd:[],library:[],libraryUpd:[],assigns:[],expose:[],add:[],stats:{books:0,newWords:0,newLib:0},other:[]};
  // 제목은 느슨하게 견준다 — 앱 'What a DIN' 과 리딩앤 'What a Din!' 은 같은 책 (저장하는 제목은 리딩앤 것 그대로)
  const rBy=new Map();
  (st.readings||[]).filter(r=>r&&!r._deleted&&r.sid===sid).forEach(r=>{const k=_extLoose(r.title)+'|'+r.date;if(!rBy.has(k))rBy.set(k,r);});
  const tbBy=new Map();
  (st.textbooks||[]).filter(t=>t&&!t._deleted&&t.sid===sid).forEach(t=>{const k=_extLoose(t.title);if(!tbBy.has(k))tbBy.set(k,t);});
  const lib=(st.library||[]).filter(x=>x&&!x._deleted).slice();
  const libUpd=new Map(),rdUpd=new Map(),tbUpd=new Map();
  const readOn=new Map();      // 날짜 → 읽은 책 제목들
  (days||[]).forEach(d=>{
    if(!d||!d.date||d.date>today)return;
    (d.books||[]).forEach(b0=>{
      const b=b0&&{...b0,title:String(b0.title||'').trim()};
      if(!b||!b.title)return;
      const k=_extLoose(b.title);
      if(!readOn.has(d.date))readOn.set(d.date,[]);
      if(readOn.get(d.date).indexOf(b.title)<0)readOn.get(d.date).push(b.title);
      // 원서 DB 와 잇기 — 없으면 새 줄 · 있으면 빈 rnId·wordCount·coverUrl 만
      let L=ppLibMatch(b,lib);
      if(!L){L=ppRnLibRow(b);lib.push(L);out.library.push(L);out.stats.newLib++;}
      else{
        const f=_extFill(L,{rnId:b.rnId,wordCount:+b.words||0,coverUrl:b.cover});
        if(f){libUpd.set(L.id,f);const li=lib.indexOf(L);if(li>=0)lib[li]=f;L=f;}
      }
      const extra={bookId:L.id,rnId:b.rnId||'',words:+b.words||0,stagesDone:(b.stagesDone==null?'':+b.stagesDone)};
      const have=rBy.get(k+'|'+d.date);
      if(!have){
        // 지금 자료의 꼴: series = 분류(category), rnLevel = 시리즈 + ' ' + 레벨
        const row={sid,date:d.date,title:b.title,series:b.category||b.series||'',rnLevel:[b.series,b.level].filter(Boolean).join(' '),progress:b.completed?'완독':'읽는 중',via:'readingn'};
        Object.keys(extra).forEach(x=>{if(extra[x]!==''&&extra[x]!==0)row[x]=extra[x];});
        rBy.set(k+'|'+d.date,row);
        out.readings.push(row);
        out.stats.books++;
      }else if(out.readings.indexOf(have)<0){
        const f=_extFill(have,extra);
        if(f){rdUpd.set(k+'|'+d.date,f);rBy.set(k+'|'+d.date,f);}
      }
      const tb=tbBy.get(k);
      if(b.completed&&!tb){
        const row={sid,title:b.title,type:'원서',via:'readingn',bookId:L.id,currentUnit:'',active:true,completed:true,completedDate:d.date};
        tbBy.set(k,row);out.textbooks.push(row);
      }else if(tb&&out.textbooks.indexOf(tb)<0&&!tb.bookId){
        const f=_extFill(tb,{bookId:L.id});
        if(f){tbUpd.set(k,f);tbBy.set(k,f);}
      }
    });
  });
  out.libraryUpd=[...libUpd.values()].filter(x=>out.library.indexOf(x)<0);
  out.readingsUpd=[...rdUpd.values()];
  out.textbooksUpd=[...tbUpd.values()];
  // 책 이름이 '리딩앤' 인 반복 숙제 줄 — 그날 읽은 책이 있으면 done (손으로 체크한 줄은 그대로)
  // 하루 권수(줄의 n, 없으면 숙제의 rnCount · 1~10)가 있는 줄은 그날 읽은 권수가 n 이상일 때만 done,
  // 덜 읽었으면 done 이 아니고 read 에 읽은 권수 (2026-12-06 feat/rn-count). 이미 done 인 줄은 다시 보지 않는다.
  // 읽은 권수 = 그날 리딩앤 응답의 책 + 이미 있는 읽기 기록(종이책 포함), 제목으로 한 번씩
  const cntOn=new Map();
  const addC=(d,t)=>{const k=_extLoose(t);if(!d||!k||d>today)return;if(!cntOn.has(d))cntOn.set(d,new Set());cntOn.get(d).add(k);};
  readOn.forEach((ts,d)=>ts.forEach(t=>addC(d,t)));
  (st.readings||[]).forEach(r=>{if(r&&!r._deleted&&r.sid===sid)addC(r.date,r.title);});
  (st.assigns||[]).forEach(a=>{
    if(!a||a._deleted||a.sid!==sid||!(a.schedule||[]).length)return;
    let ch=false;
    const sch=a.schedule.map(x=>{
      if(!x||_extNorm(x.book)!=='리딩앤'||x.done)return x;
      const nv=(x.n!=null)?+x.n:+(a.rnCount||0);
      const need=(nv>=1&&nv<=10)?Math.round(nv):0;
      if(!need){
        if(!readOn.has(x.date))return x;
        ch=true;return {...x,done:true,doneBy:'readingn',doneAt:x.date+'T21:00:00.000Z'};   // 지금 자료와 같게 ISO
      }
      const got=cntOn.has(x.date)?cntOn.get(x.date).size:0;
      if(got>=need){ch=true;return {...x,done:true,doneBy:'readingn',doneAt:x.date+'T21:00:00.000Z',read:got};}
      if(got>0&&+x.read!==got){ch=true;return {...x,read:got};}
      return x;
    });
    if(ch)out.assigns.push({...a,schedule:sch});
  });
  // 단어 — 이미 카드가 있으면 본 횟수만, 없으면 새 카드 (그날 읽은 책 제목을 단원 자리에)
  const have=new Set((st.cards||[]).filter(c=>c&&!c._deleted&&c.sid===sid).map(c=>_extNorm(c.word)));
  const seen=new Set();
  const kst=ms=>{const d=new Date((+ms||0)+9*3600*1000);return d.toISOString().slice(0,10);};
  (words||[]).forEach(w=>{
    const k=_extNorm(w&&w.word);if(!k||seen.has(k))return;seen.add(k);
    if(have.has(k)){out.expose.push(w.word);return;}
    const date=w.registeredAt?kst(w.registeredAt):today;
    out.add.push({word:w.word,date,srcUnit:(readOn.get(date)||[]).join(' / ')});
    out.stats.newWords++;
  });
  return out;
}

// 함수(Deno·node)에서 import 했을 때 쓰는 자리 — 앱에서는 위 함수들이 이미 전역이다
globalThis.ppExtMerge={_extNorm,_extLoose,_extClone,ppKstToIso,ppKstDay,_extDoneDay,
  ppExtMergeClass5,ppExtC5Books,ppExtMergeReadingn,ppLibMatch,ppRnLibRow};
