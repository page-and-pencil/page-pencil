// ── STUDENT AUTH ──
let pinInput=[];
let _stuPin=''; // legacy
let currentStudentSid=null;
let _brRecorder=null,_brStream=null,_brChunks=[],_brTimerInterval=null;
let _libRecBlobs={},_libTimerInterval=null,_libRecSafeId=null;
async function startBrowserRec(asgnId,sid){
  try{
    _brStream=await navigator.mediaDevices.getUserMedia({audio:true});
    _brRecorder=new MediaRecorder(_brStream);_brChunks=[];
    _brRecorder.ondataavailable=e=>{if(e.data.size>0)_brChunks.push(e.data);};
    _brRecorder.onstop=()=>{
      const blob=new Blob(_brChunks,{type:'audio/webm'});
      _brStream?.getTracks().forEach(t=>t.stop());
      homeAsgnAudioBlob=blob;homeAsgnCurrentId=asgnId;
      const url=URL.createObjectURL(blob);
      const player=document.getElementById(`home-asgn-player-${asgnId}`);
      const preview=document.getElementById(`home-asgn-preview-${asgnId}`);
      if(player)player.src=url;if(preview)preview.style.display='block';
      clearInterval(_brTimerInterval);
      const s=document.getElementById(`rec-start-${asgnId}`);if(s)s.style.display='';
      const st=document.getElementById(`rec-stop-${asgnId}`);if(st)st.style.display='none';
      const ti=document.getElementById(`rec-timer-${asgnId}`);if(ti)ti.style.display='none';
    };
    _brRecorder.start();
    const s=document.getElementById(`rec-start-${asgnId}`);if(s)s.style.display='none';
    const st=document.getElementById(`rec-stop-${asgnId}`);if(st)st.style.display='';
    const ti=document.getElementById(`rec-timer-${asgnId}`);if(ti)ti.style.display='block';
    let secs=0;
    _brTimerInterval=setInterval(()=>{secs++;const m=Math.floor(secs/60),sc=secs%60;const el=document.getElementById(`rec-time-${asgnId}`);if(el)el.textContent=m+':'+(sc<10?'0':'')+sc;},1000);
  }catch(e){toast('마이크 접근이 필요합니다. 파일로 올려주세요.');}
}
function stopBrowserRec(asgnId){if(_brRecorder&&_brRecorder.state==='recording')_brRecorder.stop();}
async function startLibRec(safeId,sid,title){
  if(_libRecSafeId&&_libRecSafeId!==safeId){stopLibRec(_libRecSafeId);}
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    const rec=new MediaRecorder(stream);const chunks=[];
    rec.ondataavailable=e=>{if(e.data.size>0)chunks.push(e.data);};
    rec.onstop=()=>{
      stream.getTracks().forEach(t=>t.stop());
      _libRecBlobs[safeId]=new Blob(chunks,{type:'audio/webm'});
      const url=URL.createObjectURL(_libRecBlobs[safeId]);
      const player=document.getElementById(`lib-player-${safeId}`);if(player)player.src=url;
      const preview=document.getElementById(`lib-preview-${safeId}`);if(preview)preview.style.display='block';
      clearInterval(_libTimerInterval);_libTimerInterval=null;_libRecSafeId=null;
      document.getElementById(`lib-rec-start-${safeId}`)?.style.setProperty('display','');
      document.getElementById(`lib-rec-stop-${safeId}`)?.style.setProperty('display','none');
      document.getElementById(`lib-rec-timer-${safeId}`)?.style.setProperty('display','none');
    };
    rec.start();
    _brStream=stream;_brRecorder=rec;_libRecSafeId=safeId;
    document.getElementById(`lib-rec-start-${safeId}`)?.style.setProperty('display','none');
    document.getElementById(`lib-rec-stop-${safeId}`)?.style.setProperty('display','');
    document.getElementById(`lib-rec-timer-${safeId}`)?.style.setProperty('display','block');
    let secs=0;clearInterval(_libTimerInterval);
    _libTimerInterval=setInterval(()=>{secs++;const m=Math.floor(secs/60),sc=secs%60;const el=document.getElementById(`lib-rec-time-${safeId}`);if(el)el.textContent=m+':'+(sc<10?'0':'')+sc;},1000);
  }catch(e){toast('마이크 접근이 필요합니다');}
}
function stopLibRec(safeId){if(_brRecorder&&_brRecorder.state==='recording')_brRecorder.stop();}
async function submitLibRec(safeId,bookId,sid,title){
  const blob=_libRecBlobs[safeId];if(!blob){toast('녹음이 없습니다');return;}
  const aiEl=document.getElementById(`lib-ai-${safeId}`);
  const submitBtn=document.getElementById(`lib-submit-${safeId}`);
  if(aiEl)aiEl.innerHTML='<span style="color:var(--slate)">업로드 중...</span>';
  if(submitBtn)submitBtn.disabled=true;
  const{name,preset}=DB.cld();
  let audioUrl='';
  try{
    if(name&&preset){
      const fd=new FormData();fd.append('file',new File([blob],'reading.webm',{type:'audio/webm'}));
      fd.append('upload_preset',preset);fd.append('resource_type','video');
      const res=await fetch(`https://api.cloudinary.com/v1_1/${name}/video/upload`,{method:'POST',body:fd});
      if(res.ok)audioUrl=(await res.json()).secure_url;
    }
  }catch(e){console.error(e);}
  if(!audioUrl){if(aiEl)aiEl.innerHTML='<span style="color:red">업로드 실패</span>';if(submitBtn)submitBtn.disabled=false;return;}
  const today=ppToday();
  const logId=uid();
  const logEntry={id:logId,sid,date:today,audioUrl,bookTitle:title,bookId:bookId||'',type:'recording',read:false};
  await supaUpsert('logs',logId,logEntry,sid);
  if(!_cache.logs)_cache.logs=[];_cache.logs.unshift(logEntry);
  delete _libRecBlobs[safeId];
  const apiKey=DB.api();
  if(apiKey){
    if(aiEl)aiEl.innerHTML='<span style="color:var(--slate)">AI 피드백 생성 중...</span>';
    try{
      const d=await callClaudeProxy({model:'claude-haiku-4-5-20251001',max_tokens:120,messages:[{role:'user',content:`학생이 영어 원서 "${title}"을 낭독했습니다. 학생에게 힘이 되는 한국어 격려 피드백을 1-2문장으로 작성해주세요 (80자 이내, 이모지 1개 포함, 자신감·발음·리듬 등 언급):`}]});
      const feedback=d.content?.[0]?.text?.trim()||'';
      if(aiEl)aiEl.innerHTML=feedback?`<span style="color:var(--teal)">${feedback}</span>`:'<span style="color:var(--teal)">제출 완료! 선생님이 확인할 예정이에요 📝</span>';
    }catch(e){if(aiEl)aiEl.innerHTML='<span style="color:var(--teal)">제출 완료! 선생님이 확인할 예정이에요 📝</span>';}
  }else{if(aiEl)aiEl.innerHTML='<span style="color:var(--teal)">제출 완료! 선생님이 확인할 예정이에요 📝</span>';}
  if(submitBtn)submitBtn.style.display='none';
}
// ── 외부 학습 앱 열기 — 폰이면 설치된 앱 실행(미설치 시 웹/스토어), PC면 웹 ──
const EXT_APPS={
  class5:{pkg:'classcard.net.movie',ios:'6453687093',web:'https://play.class5.co.kr/'},
  autovoca:{pkg:'com.classcard.autovoca',ios:'6753331560',web:'https://www.autovoca.co.kr/login'},
  // 리딩앤 (iPortfolio) — 주말 원서 읽기 숙제를 여기서 한다
  readingn:{pkg:'com.spindle.tapas',ios:'1128287708',web:'https://www.readingn.com/'}
};
// 숙제 제목에서 '어디서 하는 숙제인지' 알아낸다 (앱으로 바로 보내주려고).
// 체크만 따로 하는 건 학생에게 추가 노동이라 안 하게 된다 — 가는 길에 체크가 놓이도록.
const _EXT_HINTS=[
  {k:'readingn',lbl:'리딩앤',words:['리딩앤','readingn','reading&','원서 읽기']},
  {k:'class5',lbl:'클래스5',words:['클래스5','class5']},
  {k:'autovoca',lbl:'오토보카',words:['오토보카','autovoca']},
];
function extAppForHw(text){
  const t=String(text||'').toLowerCase().replace(/\s+/g,'');
  for(const h of _EXT_HINTS){
    if(h.words.some(w=>t.includes(String(w).toLowerCase().replace(/\s+/g,''))))return h;
  }
  return null;
}
// 숙제를 하러 외부 앱으로 보내고, 돌아오면 '다 했어?'를 한 번 묻는다.
// 체크를 따로 하러 앱에 다시 들어오게 하면 안 하게 된다 — 왕복 경로 위에 체크를 놓는다.
let _hwBackCtx=null;
function openHwApp(key,sid,aid,ds){
  _hwBackCtx={key,sid,aid,ds,at:Date.now()};
  try{sessionStorage.setItem('pp_hw_back',JSON.stringify(_hwBackCtx));}catch(e){}
  openExtApp(key);
}
function _hwBackAsk(){
  let c=_hwBackCtx;
  if(!c){try{c=JSON.parse(sessionStorage.getItem('pp_hw_back')||'null');}catch(e){}}
  if(!c)return;
  if(Date.now()-c.at<20000)return;          // 너무 빨리 돌아왔으면 아직 안 한 것으로 본다
  _hwBackCtx=null;
  try{sessionStorage.removeItem('pp_hw_back');}catch(e){}
  const a=(_cache.assignments||[]).find(x=>x.id===c.aid);
  const sc=a&&(a.schedule||[]).find(x=>x.date===c.ds);
  if(!a||!sc||sc.done)return;
  const lbl=(_EXT_HINTS.find(h=>h.k===c.key)||{}).lbl||'숙제';
  // askConfirm(title,msg,okLabel,okCls,cb) — 취소 문구는 고정이라 본문으로 안내한다
  askConfirm(lbl+' 다 했어요?','다 했으면 아래 「다 했어요」를 눌러 주세요. 아직이면 그냥 닫으면 돼요.','다 했어요','bt',
    ()=>completeSchedDay(c.sid,c.aid,c.ds));
}
document.addEventListener('visibilitychange',()=>{ if(!document.hidden)setTimeout(_hwBackAsk,600); });
// 아래 메뉴의 '다른 앱' — 바깥 앱 셋을 올라오는 창에 모았다 (2026-11-14).
// 전에는 여섯 칸 가운데 셋이 바깥 앱이라 앱 안의 길과 섞여 보였다.
function openExtSheet(){
  const sh=document.getElementById('m-extapps');if(!sh)return;
  sh.style.display='flex';
  requestAnimationFrame(()=>sh.classList.add('open'));
}
function closeExtSheet(){
  const sh=document.getElementById('m-extapps');if(!sh)return;
  sh.classList.remove('open');
  setTimeout(()=>{if(!sh.classList.contains('open'))sh.style.display='none';},180);
}
function extSheetGo(key){closeExtSheet();setTimeout(()=>openExtApp(key),60);}
function openExtApp(key){
  const a=EXT_APPS[key];if(!a)return;
  const ua=navigator.userAgent||'';
  if(/android/i.test(ua)){
    // Chrome intent: 앱 실행, 미설치면 웹으로 폴백
    location.href=`intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${a.pkg};S.browser_fallback_url=${encodeURIComponent(a.web)};end`;
    return;
  }
  if(/iphone|ipad|ipod/i.test(ua)){
    // iOS는 웹에서 설치 감지 불가 — 앱스토어로 (설치돼 있으면 '열기' 한 번으로 앱 실행)
    location.href=`https://apps.apple.com/kr/app/id${a.ios}`;
    return;
  }
  window.open(a.web,'_blank');
}
// 단어 학습 모드: daily=오늘의 20개(직전 수업 우선→복습 도래→새 단어, utils.dailyVocabPick) | last=지난 수업 단어 전부 | all=전체
let vocabStudyMode='daily';
let vocabStarOnly=false;    // ⭐ 별표 단어만 학습
let vocabChunkAll=false;    // 구간으로 나누지 않고 한 번에
function openVocabStudy(mode){
  if(!ppWordAppOn()){swStuTab('st-vocab');return;}   // 앱 단어 학습을 끈 동안은 '다음 테스트 단어' 로
  // 학습 기록은 서버에 남아야 한다 — 제한 중에는 시작하지 않는다 (했다가 사라지지 않게)
  if(typeof ppLimited==='function'&&ppLimited()){
    try{toast('서버 점검 중이라 학습 기록이 저장되지 않아요 — 풀린 뒤에 해 주세요');}catch(e){}
    return;
  }
  if(vocabStudyMode!==mode){try{sessionStorage.removeItem('deckState_'+currentStudentSid);}catch(e){}}
  vocabStudyMode=mode;
  window._vcGo=true;          // '지금 단어 학습 하기' 는 지금처럼 바로 카드로
  swStuTab('st-vocab');
}
async function goStudentPin(){
  const sess=loadSession();
  if(sess?.role==='student'){
    if(!_cache.students.length)await loadAllDataFast();
    const s=_cache.students.find(x=>x.id===sess.sid&&!x.inactive);
    if(s){await loginStudent(s);return;}
    clearSession();
  }
  show('s-stupin');pinInput=[];_stuPin='';updatePinDots();
}
function updatePinDots(){
  const dots=document.querySelectorAll('#pin-dots .pin-dot');
  dots.forEach((d,i)=>{d.classList.toggle('filled',i<pinInput.length);d.classList.remove('error');});
}
async function stuPinKey(v){
  document.getElementById('stupin-err').textContent='';
  if(v==='del'){pinInput=pinInput.slice(0,-1);updatePinDots();return;}
  if(pinInput.length<4){pinInput.push(v);updatePinDots();}
  if(pinInput.length===4)await checkStudentPin();
}
// 기존 키패드 호환
async function stuPinPress(v){
  if(v==='del'){pinInput=pinInput.slice(0,-1);updatePinDots();return;}
  if(v==='ok'){await checkStudentPin();return;}
  if(pinInput.length<4){pinInput.push(v);updatePinDots();}
  if(pinInput.length===4)await checkStudentPin();
}
async function checkStudentPin(){
  const pin=pinInput.join('');
  const err=document.getElementById('stupin-err');
  if(pin.length<4)return;
  // ① 서버 로그인(login 엣지 함수) 먼저. 함수가 없거나 네트워크 오류일 때만 ②로 내려간다.
  if(typeof ppLoginPin==='function'){
    const r=await ppLoginPin('student',{pin});
    if(r.ok){await ppStudentEnter(r.sid,r.name);return;}
    if(r.hard){
      // 같은 PIN 인 학생이 여럿 — 이름을 골라 다시 보낸다
      if(Array.isArray(r.candidates)&&r.candidates.length>1){
        const sel=document.getElementById('stupin-name-sel-val');
        sel.innerHTML='<option value="">이름 선택...</option>'+r.candidates.map(c=>`<option value="${(typeof escAttr==='function')?escAttr(c.name):c.name}">${(typeof escAttr==='function')?escAttr(c.name):c.name}</option>`).join('');
        document.getElementById('stupin-name-sel').style.display='block';
        document.getElementById('stu-keypad').style.display='none';
        _stuPin=pin;
        return;
      }
      _stuPinFail(err,r.why||'PIN이 맞지 않습니다');
      return;
    }
  }
  if(typeof ppLimited==='function'&&ppLimited()){ppLimitScreen();return;}
  // ② 폴백 — 지금까지의 방식 (브라우저에서 대조)
  if(typeof PP_AUTH_FALLBACK!=='undefined'&&PP_AUTH_FALLBACK===false){
    _stuPinFail(err,'로그인 서버에 연결하지 못했어요. 잠시 뒤 다시 해 볼까요?');
    return;
  }
  if(!_cache.students.length)await loadAllDataFast(true);
  const matches=_cache.students.filter(s=>s.pin===pin&&!s.inactive);
  if(!matches.length){
    const dotsEl=document.getElementById('pin-dots');
    document.querySelectorAll('#pin-dots .pin-dot').forEach(d=>d.classList.add('error'));
    dotsEl.classList.add('shake');
    err.textContent='PIN이 맞지 않습니다';
    setTimeout(()=>{pinInput=[];_stuPin='';updatePinDots();dotsEl.classList.remove('shake');},500);
    return;
  }
  if(matches.length===1){await ppStudentEnter(matches[0].id,matches[0].name);return;}
  const sel=document.getElementById('stupin-name-sel-val');
  sel.innerHTML='<option value="">이름 선택...</option>'+matches.map(s=>`<option value="${s.id}">${s.name}</option>`).join('');
  document.getElementById('stupin-name-sel').style.display='block';
  document.getElementById('stu-keypad').style.display='none';
}
async function confirmStudentByName(){
  const v=document.getElementById('stupin-name-sel-val').value;
  const err=document.getElementById('stupin-err');
  if(!v){if(err)err.textContent='학생을 선택해 주세요';return;}
  // 서버 로그인에서 온 목록이면 값이 '이름' 이다 — 이름+PIN 으로 다시 확인한다
  if(typeof ppLoginPin==='function'&&!DB.stus().some(x=>x.id===v)){
    const r=await ppLoginPin('student',{name:v,pin:_stuPin||pinInput.join('')});
    if(r.ok){await ppStudentEnter(r.sid,r.name||v);return;}
    _stuPinFail(err,r.why||'PIN이 맞지 않습니다');
    return;
  }
  const s=DB.stus().find(x=>x.id===v);
  if(!s){if(err)err.textContent='학생을 선택해 주세요';return;}
  await ppStudentEnter(s.id,s.name);
}
// PIN 실패 표시 한 곳 (흔들림·초기화 포함)
function _stuPinFail(err,msg){
  const dotsEl=document.getElementById('pin-dots');
  document.querySelectorAll('#pin-dots .pin-dot').forEach(d=>d.classList.add('error'));
  if(dotsEl)dotsEl.classList.add('shake');
  if(err)err.textContent=msg||'PIN이 맞지 않습니다';
  setTimeout(()=>{pinInput=[];_stuPin='';updatePinDots();if(dotsEl)dotsEl.classList.remove('shake');},500);
}
async function loginStudent(s){
  pinInput=[];_stuPin='';updatePinDots();
  document.getElementById('stupin-err').textContent='';
  document.getElementById('stupin-name-sel').style.display='none';
  document.getElementById('stu-keypad').style.display='grid';
  currentStudentSid=s.id;
  saveSession({role:'student',sid:s.id});
  document.getElementById('stu-name-badge').textContent=s.name;
  show('s-student');
  // 3개 요청 병렬 실행 — 순차 대비 ~2배 빠름, 캐시 준비 전 렌더링 방지
  const [,hwRows,asgnRows]=await Promise.all([
    loadVocabCards(s.id),
    supaFetchBySid('homeworks',s.id),
    supaFetchBySid('assignments',s.id)
  ]);
  // supaFetchBySid 가 휴지통 행을 이미 걸러 준다. 그래도 한 번 더 거른다 —
  // 이 자리가 loadAllData 가 걸러 둔 캐시를 '덮어쓰는' 곳이라, 여기서 새면 그대로 화면에 나온다.
  // (2026-11-08: 지운 반복 숙제가 학생 퀘스트에 다시 나타난 원인)
  if(!_cache.homeworks)_cache.homeworks=[];
  _cache.homeworks=_cache.homeworks.filter(h=>h.sid!==s.id).concat(ppLive(hwRows));
  if(!_cache.assignments)_cache.assignments=[];
  _cache.assignments=_cache.assignments.filter(a=>a.sid!==s.id).concat(ppLive(asgnRows));
  swStuTab('st-home');
  if(typeof _noticeTimer!=='undefined'&&_noticeTimer)clearTimeout(_noticeTimer);
  _noticeTimer=setTimeout(checkNotice,500); // 게시 공지 팝업 — 학부모(loadParentWithNotice)와 같은 경로를 학생에게도 연결
}

async function markHwChecked(hwId,sid){
  const hw=(_cache.homeworks||[]).find(h=>h.id===hwId);
  if(!hw)return;
  hw.checked=true;
  const assignment=(_cache.assignments||[]).find(a=>a.id===hw.assignmentId);
  const refText=assignment?.referenceText||'';
  const apiKey=DB.api();
  if(refText&&hw.audioUrl&&apiKey&&!hw.aiScore){
    toast('AI 평가 중...');
    try{
      const d=await callClaudeProxy({model:'claude-haiku-4-5-20251001',max_tokens:150,messages:[{role:'user',content:`영어 낭독 숙제 평가. 원문과 제출 상황을 보고 한국어로 100자 이내 피드백 작성. 칭찬과 개선점 균형있게. 원문: "${refText}". 피드백만 출력:`}]});
      hw.aiScore=d.content?.[0]?.text?.trim()||'';
    }catch(e){console.error('AI eval:',e);}
  }
  await supaUpsert('homeworks',hwId,hw,sid);
  const ci=(_cache.homeworks||[]).findIndex(h=>h.id===hwId);
  if(ci>=0)_cache.homeworks[ci]=hw;
  loadStuPanel(sid);
  toast('확인 완료'+(hw.aiScore?' ✓ AI 평가 완료':''));
}
async function unmarkHwChecked(hwId,sid){
  const hw=(_cache.homeworks||[]).find(h=>h.id===hwId);if(!hw||!hw.checked)return;
  hw.checked=false;
  await supaUpsert('homeworks',hwId,hw,sid);
  loadStuPanel(sid);
  toast('미확인으로 되돌렸습니다');
}

// ── COPY LAST LESSON ──
async function copyLastLesson(){
  if(!_lastLessonRef){toast('이전 수업 기록이 없습니다');return;}
  const last=_lastLessonRef;
  if(!last.materials||!last.materials.length){toast('이전 수업 교재 없음');return;}
  const rows=document.getElementById('subj-rows');
  const chips=document.querySelectorAll('#subj-chips .chip');
  chips.forEach(c=>c.classList.remove('active'));
  if(rows)rows.innerHTML='';
  for(const m of last.materials){
    const chip=document.querySelector(`#subj-chips .chip[data-s="${m.subj}"]`);
    if(chip&&!chip.classList.contains('active')){
      chip.classList.add('active');
      togSubj(chip);
    }
    await new Promise(r=>requestAnimationFrame(r));
    await new Promise(r=>requestAnimationFrame(r));
    await new Promise(r=>setTimeout(r,30));
    const row=rows?.querySelector(`[data-subj="${m.subj}"]`);
    if(row){
      const bk=row.querySelector('[data-f="book"]');
      const pg=row.querySelector('[data-f="pages"]');
      const nt=row.querySelector('[data-f="note"]');
      if(bk&&m.book)bk.value=m.book;
      if(pg&&m.pages)pg.value=m.pages;
      if(nt&&m.note)nt.value=m.note;
    }
  }
  toast('✓ 이전 수업 교재가 복사됐습니다');
}

// ── STUDENT LIBRARY TAB ──
function makeAudioPlayer(url,bookTitle){
  const pid='ap_'+Math.random().toString(36).slice(2);
  setTimeout(()=>{
    const audio=document.getElementById('audio_'+pid);if(!audio)return;
    const spdBtn=document.getElementById('spd_'+pid);
    const loopBtn=document.getElementById('loop_'+pid);
    const b15=document.getElementById('b15_'+pid),f15=document.getElementById('f15_'+pid);
    if(b15)b15.onclick=()=>{audio.currentTime=Math.max(0,audio.currentTime-15);};
    if(f15)f15.onclick=()=>{audio.currentTime=Math.min(audio.duration||0,audio.currentTime+15);};
    const speeds=[1,1.25,1.5,0.75];let si=0;
    if(spdBtn)spdBtn.onclick=()=>{si=(si+1)%speeds.length;audio.playbackRate=speeds[si];spdBtn.textContent=speeds[si]+'×';};
    if(loopBtn)loopBtn.onclick=()=>{audio.loop=!audio.loop;loopBtn.classList.toggle('on',audio.loop);};
  },80);
  return `<div class="stu-audio-player2">
    ${bookTitle?`<div style="font-size:var(--fs-md);font-weight:700;color:var(--navy);margin-bottom:8px">🎧 ${bookTitle}</div>`:''}
    <audio id="audio_${pid}" src="${url}" controls preload="metadata" style="width:100%;height:40px"></audio>
    <div style="display:flex;align-items:center;justify-content:center;gap:7px;margin-top:10px">
      <button id="spd_${pid}" class="sap-ctrl2" title="재생 속도">1×</button>
      <button id="b15_${pid}" class="sap-ctrl2" title="15초 뒤로">−15s</button>
      <button id="f15_${pid}" class="sap-ctrl2" title="15초 앞으로">+15s</button>
      <button id="loop_${pid}" class="sap-ctrl2" title="반복 재생">🔁</button>
    </div>
  </div>`;
}
function toggleBookAudio(safeId){
  const audioEl=document.getElementById('ba-'+safeId);
  const btn=document.getElementById('bab-'+safeId);
  if(!audioEl)return;
  const hidden=audioEl.style.display==='none'||!audioEl.style.display;
  audioEl.style.display=hidden?'':'none';
  if(btn)btn.textContent=hidden?'⏸ 숨기기':'🎧 다시 듣기';
}
// 원서 본문 텍스트 (bookText 또는 챕터 텍스트)
function bookTextOf(b){
  if(!b)return'';
  const ch=(Array.isArray(b.chapters)?b.chapters:[]).map(c=>(c&&c.text)||'').filter(Boolean).join('\n');
  return ((b.bookText||'')+(ch?'\n'+ch:'')).trim();
}
// 들을 수 있는 원서 = 실제 오디오가 있거나, 본문이 있어 AI로 읽어줄 수 있는 책
function bookListenable(b){return !!getAudioObj(b)||!!bookTextOf(b);}
function renderStuAudio(b){
  const ao=getAudioObj(b);
  if(!ao){
    if(bookTextOf(b))return `<button class="btn bt bsm" style="border-radius:var(--rpill);width:100%" onclick="openBookListen('${escAttr(b.id)}')">🎧 AI 원어민 듣기 — 문장 하이라이트</button>`;
    return `<div class="stu-no-audio">🎵 오디오가 아직 준비되지 않았어요</div>`;
  }
  if(ao.type==='chapters'&&ao.chapters&&ao.chapters.length){
    return `<div class="stu-audio-wrap">
      <div style="font-size:var(--fs-sm);font-weight:700;color:var(--slate);margin-bottom:6px">챕터별 오디오</div>
      ${ao.chapters.map(c=>`<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
        <span style="font-size:var(--fs-sm);color:var(--navy);min-width:44px;font-weight:600">챕터 ${c.num}</span>
        <audio controls src="${c.url}" style="flex:1;height:28px"></audio>
      </div>`).join('')}
    </div>`;
  }
  const url=ao.url||ao;
  return makeAudioPlayer(url,b.title||'');
}
let _stuShelfOpen=null; // null=첫 렌더(최근 수업 책 자동 열기), ''=닫힘
function stuShelfToggle(id){_stuShelfOpen=(_stuShelfOpen===id)?'':id;renderStudentLibrary(currentStudentSid);if(_stuShelfOpen)_shelfFocusPanel('tb-shelf-panel');}
let _stuRdShelfOpen=null; // 원서 책장: null=첫 렌더(읽는 중 책 자동), ''=닫힘
function stuRdShelfToggle(id){_stuRdShelfOpen=(_stuRdShelfOpen===id)?'':id;renderStudentLibrary(currentStudentSid);if(_stuRdShelfOpen)_shelfFocusPanel('rd-shelf-panel');}
// 표지 클릭용: 토글이 아니라 선택 고정 (본문 모달과 함께 쓰일 때 패널이 닫혀버리지 않게)
function stuRdShelfSelect(id){if(_stuRdShelfOpen!==id){_stuRdShelfOpen=id;renderStudentLibrary(currentStudentSid);_shelfFocusPanel('rd-shelf-panel');}}
// 표지 선택 직후 단원 패널이 화면 밖이면 스르륵 이동 — 아래 목록이 바뀐 걸 알 수 있게
function _shelfFocusPanel(pid){requestAnimationFrame(()=>{const p=document.getElementById(pid);if(!p)return;const r=p.getBoundingClientRect();if(r.top<0||r.bottom>window.innerHeight)p.scrollIntoView({behavior:'smooth',block:'nearest'});});}
function renderStudentLibrary(sid){
  const el=document.getElementById('st-library');if(!el)return;

  // ── 수업 연동: 책별 마지막 수업일 + 직전 수업(교재·원서 다룬 것) ──
  const _n=x=>String(x||'').toLowerCase().replace(/[^a-z0-9가-힣]/g,'');
  const _lastLesForBook={};
  DB.less().forEach(l=>{
    if(l.sid!==sid)return;
    Object.values(l.materials||{}).forEach(v=>{
      if(v&&v.book){const k=_n(v.book);if(!_lastLesForBook[k]||(l.date||'')>_lastLesForBook[k])_lastLesForBook[k]=l.date||'';}
    });
  });
  const lastLes=DB.less().find(l=>{
    if(l.sid!==sid)return false;
    return Object.entries(l.materials||{}).some(([k,v])=>{
      const bk=k.replace(/_\d+$/,'');
      return v&&v.book&&bk!=='pencil_down'&&bk!=='sing_together';
    });
  });
  // 수업 기록 'Unit 1' vs 교재 키 'Unit 1 New Friends' 표기 차이 흡수
  // (숫자 경계 보호로 Unit 11 오매칭 방지). 2026-11-08 부터 교재가 있으면
  // 공용 ppMatchUnit 을 쓰고, 교재를 모를 때만 글자끼리 비교로 돌아간다.
  const _pref=(a,b)=>a.startsWith(b)&&!/^\d/.test(a.slice(b.length));
  const _uMatch=(a,b)=>a===b||(!!a&&!!b&&(_pref(a,b)||_pref(b,a)));
  const _tbByTitle={},_tbById={};
  (_cache.globalTextbooks||[]).forEach(b=>{if(b){_tbById[b.id]=b;if(b.title)_tbByTitle[_n(b.title)]=b;}});
  // 학생의 수업 기록을 **한 번만** 교재·단원 키로 정리해 둔다 (2026-11-09).
  // 전에는 단원을 그릴 때마다 기록 전체를 다시 훑었다.
  const _lesUnits={};          // tbId → { 단원키: 마지막 수업일 }
  const _recentKeys={};        // tbId → Set(직전 수업에서 다룬 단원키)
  (function(){
    const tbOf=v=>(v.bookId&&_tbById[v.bookId])||_tbByTitle[_n(v.book)]||null;
    DB.less().filter(l=>l.sid===sid).forEach(l=>{
      Object.values(l.materials||{}).forEach(v=>{
        if(!v||!v.book||!v.unit)return;
        const tb=tbOf(v);if(!tb)return;
        const m=_lesUnits[tb.id]||(_lesUnits[tb.id]={});
        ppMatchUnitCtx(tb,v.unit,{sid:sid,date:l.date}).forEach(k=>{const d=l.date||'';if(!m[k]||d>m[k])m[k]=d;});
      });
    });
    if(lastLes)Object.values(lastLes.materials||{}).forEach(v=>{
      if(!v||!v.book||!v.unit)return;
      const tb=tbOf(v);if(!tb)return;
      const sset=_recentKeys[tb.id]||(_recentKeys[tb.id]=new Set());
      ppMatchUnitCtx(tb,v.unit,{sid:sid,date:lastLes.date}).forEach(k=>sset.add(k));
    });
  })();
  const _lesDateOf=(tb,key)=>((_lesUnits[tb.id]||{})[key])||'';
  const _isRecentKey=(tb,key)=>!!(_recentKeys[tb.id]&&_recentKeys[tb.id].has(key));
  // 누를 게 있는 단원인가 — 본문·음원·링크 중 하나라도 있어야 보여 준다
  const _hasStuff=(tb,k)=>!!((tb.unitTexts&&tb.unitTexts[k])||(tb.unitAudio&&tb.unitAudio[k])||(tb.unitLinks&&tb.unitLinks[k]));
  // ── 과제로 끝낸 교재·단원 (2026-11-08) ──
  // 카드(srcId/srcUnit)로만 모으면, 그 단어가 다른 교재로 먼저 들어가 카드가 안 생긴 단원이 빠진다.
  // 클래스5든 반복이든 schedule 의 done 행이면 '끝낸 단원'으로 본다(type 은 보지 않는다).
  const _asgDone={};   // _n(교재명) → { 과제에 적힌 단원 문자열: 끝낸 날짜(최신) }
  ppLive(_cache.assignments).forEach(a=>{
    if(a.sid!==sid)return;
    const sch=_hwSchedOf(a);
    (sch||[]).forEach(sc=>{
      if(!sc||!sc.done)return;
      const book=sc.book||a.bookTitle||'',unit=sc.unit||'';
      if(!book||!unit)return;
      const bk=_n(book);if(!bk)return;
      const d=String(sc.date||'');
      _asgDone[bk]=_asgDone[bk]||{};
      if(!_asgDone[bk][unit]||d>_asgDone[bk][unit])_asgDone[bk][unit]=d;
    });
  });
  // 과제에 적힌 단원 문자열을 그 교재의 실제 단원키로 바꾼다
  // ('Unit 03' ↔ 'Unit 03 Nice to Meet You' — 앞부분 일치 + 숫자 경계 보호는 _uMatch 가 한다)
  const _asgUnitsOf=tb=>{
    const raw=_asgDone[_n(tb.title)];
    const out={};
    if(!raw)return out;
    const keys=[...new Set([...Object.keys(tb.units||{}),...Object.keys(tb.unitTexts||{})])];
    Object.entries(raw).forEach(([u,d])=>{
      // 공용 매칭 먼저, 못 찾으면 종전대로 글자끼리 (2026-11-08)
      let hits=(typeof ppMatchUnit==='function')?ppMatchUnit(tb,u):[];
      if(!hits.length){const nu=_n(u);const h=keys.find(k=>_uMatch(_n(k),nu));hits=h?[h]:[];}
      hits.forEach(hit=>{if(!out[hit]||d>out[hit])out[hit]=d;});
    });
    return out;
  };

  // ── 교재 섹션 (최근 수업에 쓴 책부터) ──
  const myCards=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid&&c.srcType==='textbook'&&c.srcId);
  const tbIdSet=new Set(myCards.map(c=>c.srcId));
  // 카드가 한 장도 없어도 과제로 끝낸 교재면 책장에 넣는다
  // 내 책장에 넣는 기준 (2026-11-09):
  //  ① 단어카드·과제·수업 기록 중 하나라도 있고
  //  ② 본문·음원·링크 중 하나라도 있는 교재 (셋 다 없으면 눌 게 없다)
  const _anyStuff=b=>['unitTexts','unitAudio','unitLinks'].some(f=>b[f]&&Object.keys(b[f]).some(u=>b[f][u]));
  const myTbooks=(_cache.globalTextbooks||[]).filter(b=>(tbIdSet.has(b.id)||!!_asgDone[_n(b.title)]||!!_lesUnits[b.id])&&_anyStuff(b))
    .sort((a,b)=>((_lastLesForBook[_n(b.title)]||'').localeCompare(_lastLesForBook[_n(a.title)]||''))||(a.title||'').localeCompare(b.title||''));

  // ── 내 책장: 표지 그리드 + 선택한 책의 단원 패널 ──
  // 이 교재에서 '내가 한' 단원 = 단어카드가 있는 단원 + 과제로 끝낸 단원
  const _myUnitsOf=tb=>{
    const fromCards=[...new Set(myCards.filter(c=>c.srcId===tb.id&&c.srcUnit).map(c=>c.srcUnit))];
    const fromLes=Object.keys(_lesUnits[tb.id]||{});     // 수업에서 나간 단원 (카드·과제가 없어도)
    return [...new Set([...fromCards,...Object.keys(_asgUnitsOf(tb)),...fromLes])]
      .filter(k=>_hasStuff(tb,k));                       // 본문·음원·링크가 하나도 없으면 숨긴다 (Review Test 등)
  };
  const _unitRowsOf=tb=>{
    const unitCards={};
    myCards.filter(c=>c.srcId===tb.id&&c.srcUnit).forEach(c=>{(unitCards[c.srcUnit]=unitCards[c.srcUnit]||[]).push(c);});
    const asgU=_asgUnitsOf(tb);
    const ordered=tbSortUnitNames(tb,_myUnitsOf(tb));
    // 최근 학습이 맨 위: 지난 수업 단원 → 수업일 최신순 → 카드·과제 날짜 최신순 → 목차 순
    const _uCardDate=u=>{
      const fromCards=(unitCards[u]||[]).reduce((m,c)=>{const d=String(c.lastSeen||c.addedDate||'');return d>m?d:m;},'');
      const fromAsg=asgU[u]||'';
      return fromCards>fromAsg?fromCards:fromAsg;
    };
    const myUnits=[...ordered].sort((a,b)=>
      ((_isRecentKey(tb,b)?1:0)-(_isRecentKey(tb,a)?1:0))
      ||_lesDateOf(tb,b).localeCompare(_lesDateOf(tb,a))
      ||_uCardDate(b).localeCompare(_uCardDate(a))
      ||(ordered.indexOf(a)-ordered.indexOf(b)));
    return myUnits.map(u=>{
      // 단원에 등록된 단어 수 (교재 DB 기준 — 학생 카드 수로 세면 과제로 노출된 일부만 세어짐)
      const wCnt=tuNormWords(tb.units?.[u]||[]).filter(w=>w.word).length;
      const hasText=!!(tb.unitTexts?.[u]);
      const hasAudio=!!(tb.unitAudio?.[u]);
      const hasLink=!!(tb.unitLinks?.[u]);
      const songVid=(typeof ppSongVid==='function')?ppSongVid(tb,u):'';   // 노래 단원이면 앱 안에서 듣는다
      return`<div style="display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--border)">
        <div style="flex:1;min-width:0">
          <div style="font-size:var(--fs-base);font-weight:600;color:var(--navy)">${u}${tb.unitTitles?.[u]?` <span style="font-size:var(--fs-sm);font-weight:400;color:var(--slate)">— ${tb.unitTitles[u]}</span>`:''}${_isRecentKey(tb,u)?` <span style="font-size:var(--fs-sm);font-weight:700;background:var(--tl);color:var(--tealt);padding:2px 7px;border-radius:var(--r-card);vertical-align:1px">\uD83D\uDD04 지난 수업</span>`:''}</div>
          <div style="font-size:var(--fs-sm);color:var(--slate);margin-top:2px">단어 ${wCnt}개</div>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0">
          ${hasText?`<button class="btn bt bsm" onclick="openUnitReview('${tb.id}','${u.replace(/'/g,"\\'")}')">\uD83D\uDCD6 복습</button>`:''}
          ${hasAudio&&!hasText?`<button class="btn ba bsm" onclick="openUnitRead('${tb.id}','${u.replace(/'/g,"\\'")}')">\uD83C\uDFA7 듣기</button>`:''}
          ${hasLink?(songVid?`<button class="btn bt bsm" onclick="openUnitRead('${tb.id}','${u.replace(/'/g,"\\'")}')">\uD83C\uDFB5 노래</button>`:`<a href="${tb.unitLinks[u]}" target="_blank" rel="noopener" class="btn ba bsm">\uD83D\uDD17 심화</a>`):''}
        </div>
      </div>`;
    }).join('');
  };
  if(_stuShelfOpen===null){
    const rec=myTbooks.find(tb=>_myUnitsOf(tb).some(u=>_isRecentKey(tb,u)));
    _stuShelfOpen=rec?rec.id:(myTbooks[0]?.id||'');
  }
  const tbookHtml=myTbooks.length?(()=>{
    const cardOf=(tb)=>{
      // 교재 전체 등록 단어 수 (단원 합계)
      const wCnt=Object.values(tb.units||{}).reduce((s,a)=>s+(Array.isArray(a)?tuNormWords(a).filter(w=>w.word).length:0),0);
      const recent=_myUnitsOf(tb).some(u=>_isRecentKey(tb,u));
      return `<div class="shelf-card${_stuShelfOpen===tb.id?' on':''}" onclick="stuShelfToggle('${tb.id}')">
        <div class="shelf-cv">${tb.coverUrl?`<img src="${tb.coverUrl}" loading="lazy" onerror="this.replaceWith(document.createTextNode('\uD83D\uDCDA'))">`:'\uD83D\uDCDA'}</div>
        ${recent?'<span class="shelf-badge" title="지난 수업에서 배웠어요">\uD83D\uDD04</span>':''}
        <div class="shelf-t">${tb.title}</div>
        <div class="shelf-s">단어 ${wCnt}</div>
      </div>`;
    };
    // 본 수업은 리딩·리스닝·어법·어휘 네 영역으로 돈다 → 그 차례로 묶어 보여 준다.
    // 학생이 오늘 배운 영역을 바로 찾게 하려는 것이고, 그 밖의 교재는 맨 뒤에 모은다.
    const AREAS=[['리딩','srd'],['리스닝','sls'],['어법','sg2'],['어휘','sv']];
    const used=new Set();
    const groups=AREAS.map(([label,cls])=>{
      const list=myTbooks.filter(b=>(b.category||'')===label);
      list.forEach(b=>used.add(b.id));
      if(!list.length)return '';
      return '<div class="rv-area"><div class="rv-area-h"><span class="sbadge '+cls+'">'+label+'</span>'
        +'<span class="rv-area-n">'+list.length+'권</span></div>'
        +'<div class="shelf-grid">'+list.map(cardOf).join('')+'</div></div>';
    }).join('');
    const rest=myTbooks.filter(b=>!used.has(b.id));
    const restHtml=rest.length?('<div class="rv-area"><div class="rv-area-h">'
      +'<span class="sbadge" style="background:var(--cream2);color:var(--slate)">그 밖의 교재</span>'
      +'<span class="rv-area-n">'+rest.length+'권</span></div>'
      +'<div class="shelf-grid">'+rest.map(cardOf).join('')+'</div></div>'):'';
    const opened=myTbooks.find(x=>x.id===_stuShelfOpen);
    const panel=opened?`<div class="shelf-panel" id="tb-shelf-panel">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
        <span style="font-size:var(--fs-base);font-weight:800;color:var(--navy)">\uD83D\uDCDA ${opened.title}</span>
        ${opened.level?`<span style="font-size:var(--fs-sm);color:var(--slate)">(${opened.level})</span>`:''}
        <button onclick="stuShelfToggle('${opened.id}')" title="닫기" style="margin-left:auto;border:none;background:none;color:var(--slate);font-size:var(--fs-lg);cursor:pointer;padding:2px 6px">✕</button>
      </div>
      ${_unitRowsOf(opened)||'<div style="font-size:var(--fs-md);color:var(--slate);padding:6px 0">단원 정보 없음</div>'}
    </div>`:'';
    return `${groups}${restHtml}${panel}`;
  })():'';

  // ── 원서 섹션 ──
  const myRds=DB.allRds(sid);
  const myBookIds=new Set(myRds.map(r=>r.bookId).filter(Boolean));
  const lastReadBookId=myRds[0]?.bookId||'';
  const allBooks=_cache.library;
  const myBooks=allBooks.filter(b=>myBookIds.has(b.id));
  const tbRds=(_cache.textbooks||[]).filter(t=>t.sid===sid&&t.type==='원서').sort((a,b)=>(b.completedDate||'').localeCompare(a.completedDate||''));

  // 현재 읽는 중 / 이미 읽은 원서 / 미읽은 듣기 가능 원서 구분
  // (실제 오디오뿐 아니라 본문이 있어 AI로 읽어줄 수 있는 책도 포함)
  const currentBook=lastReadBookId?allBooks.find(b=>b.id===lastReadBookId):null;
  const readBooksWithAudio=myBooks.filter(b=>bookListenable(b)&&b.id!==lastReadBookId);
  const otherWithAudio=allBooks.filter(b=>bookListenable(b)&&!myBookIds.has(b.id));

  function bookCardHtml(b,isCurrent,isRead){
    const rdDate=myRds.find(r=>r.bookId===b.id)?.date||'';
    const safeId=b.id.replace(/[^a-z0-9]/gi,'_');
    const audioSection=isRead
      ?`<div style="margin-top:8px"><button id="bab-${safeId}" class="btn bt bsm" style="border-radius:var(--rpill);width:100%" onclick="toggleBookAudio('${safeId}')">🎧 다시 듣기</button><div id="ba-${safeId}" style="display:none;margin-top:8px">${renderStuAudio(b)}</div></div>`
      :renderStuAudio(b);
    const recSection=`<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border)">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <button id="lib-rec-start-${safeId}" class="btn bo bsm" style="font-size:var(--fs-sm)" onclick="startLibRec('${safeId}','${sid}','${escJsA(b.title)}')">🎙 낭독 녹음</button>
        <button id="lib-rec-stop-${safeId}" class="btn bd bsm" style="display:none;font-size:var(--fs-sm)" onclick="stopLibRec('${safeId}')">⏹ 중지</button>
        <span id="lib-rec-timer-${safeId}" style="display:none;font-size:var(--fs-md);color:var(--teal);font-family:var(--fm)">⏺ <span id="lib-rec-time-${safeId}">0:00</span></span>
      </div>
      <div id="lib-preview-${safeId}" style="display:none;margin-top:8px">
        <audio id="lib-player-${safeId}" controls style="width:100%;height:34px"></audio>
        <button id="lib-submit-${safeId}" class="btn bt bsm" style="margin-top:6px;width:100%;font-size:var(--fs-md)" onclick="submitLibRec('${safeId}','${escAttr(b.id)}','${sid}','${escJsA(b.title)}')">📤 낭독 제출</button>
        <div id="lib-ai-${safeId}" style="margin-top:6px;font-size:var(--fs-md);line-height:1.6"></div>
      </div>
    </div>`;
    return`<div class="stu-book-card">
      <div class="stu-book-top" ${bookTextOf(b)?`onclick="openBookListen('${escAttr(b.id)}')" style="cursor:pointer" title="누르면 본문 보기·듣기·녹음"`:''}>
        <div class="stu-book-cover" style="overflow:hidden">${b.coverUrl?`<img src="${b.coverUrl}" style="width:100%;height:100%;object-fit:cover" loading="lazy" onerror="this.replaceWith(document.createTextNode('📚'))">`:(b.emoji||'📚')}</div>
        <div style="flex:1;min-width:0">
          <div class="stu-book-title">${b.title||'—'}</div>
          <div class="stu-book-series">${b.series||''}${b.level?' · Lv.'+b.level:''}</div>
          <div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap;align-items:center">
            ${isCurrent?`<span class="badge badge-xs badge-reading">현재 읽는 중 📖</span>`:''}
            ${isRead&&!isCurrent?`<span style="font-size:var(--fs-sm);padding:2px 7px;background:var(--okl);color:var(--okt);border-radius:var(--r-card);font-weight:700">✓ 읽음</span>`:''}
            ${rdDate?`<span style="font-size:var(--fs-sm);color:var(--slate)">${rdDate}</span>`:''}
          </div>
        </div>
      </div>
      ${audioSection}
      ${recSection}
    </div>`;
  }

  // ── 내 원서 책장: 표지 그리드 + 선택한 책의 학습 자료 패널 ──
  const _n2=x=>String(x||'').toLowerCase().replace(/[^a-z0-9가-힣]/g,'');
  const shelfMap=new Map();
  myBooks.forEach(b=>{const _r=myRds.find(r=>r.bookId===b.id)||{};shelfMap.set(b.id,{key:b.id,title:b.title,b,read:true,cur:b.id===lastReadBookId,date:_r.date||'',times:_r._times||1});});
  tbRds.forEach(t=>{
    const lb=allBooks.find(x=>_n2(x.title)===_n2(t.title));
    const key=lb?lb.id:'tb:'+t.id;
    if(shelfMap.has(key)){const e=shelfMap.get(key);if(t.completed)e.completed=true;if(!e.date&&t.completedDate)e.date=t.completedDate;}
    else shelfMap.set(key,{key,title:t.title,b:lb||null,completed:!!t.completed,date:t.completedDate||''});
  });
  const myShelf=[...shelfMap.values()].sort((a,b)=>((b.cur?1:0)-(a.cur?1:0))||String(b.date||'').localeCompare(String(a.date||'')));
  const nextBk=DB.ortNext(sid); // ORT 순서상 다음 읽을 원서 (읽음 기록에 없는 첫 책)
  if(_stuRdShelfOpen===null)_stuRdShelfOpen=(currentBook&&shelfMap.has(currentBook.id))?currentBook.id:(myShelf[0]?.key||'');
  const shelfCardOf=e=>{
    const cov=(e.b&&e.b.coverUrl)?`<img src="${e.b.coverUrl}" loading="lazy" onerror="this.replaceWith(document.createTextNode('\uD83D\uDCD7'))">`:'\uD83D\uDCD7';
    const st=e.cur?'읽는 중':(e.completed?'완독':(e.read?'읽음':'진행중'));
    // 본문 있는 책은 표지 클릭 즉시 본문 뷰(듣기·녹음), 없으면 기존 자료 패널 토글만
    const clk=(e.b&&bookTextOf(e.b))?`stuRdShelfSelect('${e.key}');openBookListen('${escAttr(e.b.id)}')`:`stuRdShelfToggle('${e.key}')`;
    return `<div class="shelf-card${_stuRdShelfOpen===e.key?' on':''}" onclick="${clk}">
      <div class="shelf-cv">${cov}</div>
      ${e.cur?'<span class="shelf-badge" title="읽는 중">\uD83D\uDCD6</span>':(e.completed?'<span class="shelf-badge" title="완독">✅</span>':'')}
      <div class="shelf-t">${e.title}</div>
      <div class="shelf-s">${st}${e.date?' · '+String(e.date).slice(5):''}${(e.times||1)>1?' · '+e.times+'번 읽음':''}</div>
    </div>`;
  };
  const selMine=myShelf.find(e=>e.key===_stuRdShelfOpen);
  const selOther=!selMine?(otherWithAudio.find(b=>b.id===_stuRdShelfOpen)||((nextBk&&nextBk.id===_stuRdShelfOpen)?nextBk:null)):null;
  const panelOf=e=>`<div class="shelf-panel" id="rd-shelf-panel">${e.b
    ?bookCardHtml(e.b,!!e.cur,!!(e.read||e.completed))
    :`<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><span style="font-size:var(--fs-base);font-weight:800;color:var(--navy)">\uD83D\uDCD7 ${e.title}</span>${e.completed?'<span style="font-size:var(--fs-sm);padding:2px 8px;background:var(--okl);color:var(--okt);border-radius:var(--r-card);font-weight:700">✅ 완독</span>':''}</div>
       <div style="font-size:var(--fs-md);color:var(--slate)">듣기·단어 자료가 준비 중이에요. 준비되면 여기에서 바로 들을 수 있어요!</div>`}
  </div>`;
  const otherShelfHtml=otherWithAudio.map(b=>`<div class="shelf-card${_stuRdShelfOpen===b.id?' on':''}" onclick="${bookTextOf(b)?`stuRdShelfSelect('${b.id}');openBookListen('${escAttr(b.id)}')`:`stuRdShelfToggle('${b.id}')`}">
      <div class="shelf-cv">${b.coverUrl?`<img src="${b.coverUrl}" loading="lazy" onerror="this.replaceWith(document.createTextNode('\uD83C\uDFA7'))">`:'\uD83C\uDFA7'}</div>
      <div class="shelf-t">${b.title}</div>
      <div class="shelf-s">${(b.arLevel||b.ar)?'AR '+(b.arLevel||b.ar):'듣기 가능'}</div>
    </div>`).join('');
  // ── 완독 스티커북: 다 읽은 책 표지가 스티커로 모임 (수집 동기) ──
  const _stickers=myShelf.filter(e=>e.completed||e.read);
  const _readingCnt=myShelf.filter(e=>!e.completed&&!e.read).length;
  const stickerHtml=_stickers.length?`<div class="card" style="margin-bottom:14px"><div class="cb" style="padding:14px 16px">
    <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px">
      <span style="font-size:var(--fs-lg);font-weight:800;color:var(--navy)">🏅 완독 스티커북</span>
      <span style="font-size:var(--fs-md);font-weight:700;color:var(--warnt)">${_stickers.length}개 모음!</span>
    </div>
    <div style="display:flex;gap:9px;flex-wrap:wrap">
      ${_stickers.map(e=>`<div title="${escAttr(e.title)}" style="position:relative;width:52px;height:52px;border-radius:50%;overflow:hidden;border:2.5px solid #F3C13A;box-shadow:0 2px 6px rgba(0,0,0,.15);flex-shrink:0">
        ${(e.b&&e.b.coverUrl)?`<img src="${e.b.coverUrl}" style="width:100%;height:100%;object-fit:cover" loading="lazy">`:`<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:var(--tl);font-size:22px">📗</div>`}
        <span style="position:absolute;right:-1px;bottom:-1px;width:17px;height:17px;border-radius:50%;background:var(--ok);color:#fff;font-size:var(--fs-sm);display:flex;align-items:center;justify-content:center">✓</span>
      </div>`).join('')}
      <div style="width:52px;height:52px;border-radius:50%;border:2.5px dashed var(--border);display:flex;align-items:center;justify-content:center;font-size:var(--fs-2xl);color:var(--border);flex-shrink:0">?</div>
    </div>
    <div style="margin-top:9px;font-size:var(--fs-md);color:var(--slate);text-align:center">${_readingCnt?'다음 스티커까지 딱 1권! 지금 읽는 책을 끝까지 📖':'다음 책을 읽으면 새 스티커가 붙어요!'}</div>
  </div></div>`:'';
  const rdShelfHtml=(myShelf.length||otherWithAudio.length||nextBk)?`
    ${stickerHtml}
    <div style="font-size:var(--fs-base);font-weight:700;color:var(--navy);margin-top:${myTbooks.length?20:0}px;margin-bottom:10px${myTbooks.length?';padding-top:16px;border-top:1px solid var(--border)':''}">\uD83D\uDCD7 내 원서 책장</div>
    ${(()=>{const nextCard=nextBk?`<div class="shelf-card${_stuRdShelfOpen===nextBk.id?' on':''}" onclick="${bookTextOf(nextBk)?`stuRdShelfSelect('${nextBk.id}');openBookListen('${escAttr(nextBk.id)}')`:`stuRdShelfToggle('${nextBk.id}')`}">
      <div class="shelf-cv" style="border:2px dashed var(--teal)">${nextBk.coverUrl?`<img src="${nextBk.coverUrl}" loading="lazy" onerror="this.replaceWith(document.createTextNode('📗'))">`:'📗'}</div>
      <span class="shelf-badge" title="다음 읽을 책">✨</span>
      <div class="shelf-t">${nextBk.title}</div>
      <div class="shelf-s" style="color:var(--tealt);font-weight:700">다음 읽을 책</div>
    </div>`:'';
    return (myShelf.length||nextCard)?`<div class="shelf-grid">${nextCard}${myShelf.map(shelfCardOf).join('')}</div>`:'<div style="font-size:var(--fs-md);color:var(--slate);margin-bottom:8px">아직 읽은 원서가 없어요</div>';})()}
    ${selMine?panelOf(selMine):''}
    ${otherWithAudio.length?`<div style="font-size:var(--fs-md);font-weight:700;color:var(--slate);margin:14px 0 8px">\uD83C\uDFA7 더 들어볼 수 있는 책</div><div class="shelf-grid">${otherShelfHtml}</div>`:''}
    ${selOther?panelOf({key:selOther.id,title:selOther.title,b:selOther}):''}
  `:'';
  const hasLib=!!(myShelf.length||otherWithAudio.length);
  // ── 지난 수업 복습 히어로: 직전 수업에서 다룬 것을 바로 낭독·듣기로 ──
  let reviewHero='';
  if(lastLes){
    const items=[];
    Object.entries(lastLes.materials||{}).forEach(([k,v])=>{
      if(!v||!v.book)return;
      const bk=k.replace(/_\d+$/,'');
      if(bk==='pencil_down'||bk==='sing_together')return;
      const isBook=k==='_book'||k.startsWith('_book_');
      if(isBook){
        const b=(_cache.library||[]).find(x=>_n(x.title)===_n(v.book));
        items.push({label:'원서',title:v.book,unit:v.unit||'',btns:(b&&bookListenable(b))?`<button class="btn bt bsm" onclick="openBookListen('${escAttr(b.id)}')">\uD83C\uDFA7 듣기</button>`:''});
      }else{
        const _hasRev=x=>(x.unitTexts&&!Array.isArray(x.unitTexts)&&Object.keys(x.unitTexts).length)||(x.unitAudio&&Object.keys(x.unitAudio||{}).length)||(x.songBook&&Object.keys(x.unitLinks||{}).length);
        const g=(_cache.globalTextbooks||[]).find(x=>x.title===v.book&&_hasRev(x))||(_cache.globalTextbooks||[]).find(x=>_n(x.title)===_n(v.book)&&_hasRev(x))||(_cache.globalTextbooks||[]).find(x=>x.title===v.book);
        let btns='';
        if(g){
          const keys=[...new Set([...Object.keys(g.unitTexts||{}),...Object.keys(g.unitAudio||{}),...(g.songBook?Object.keys(g.unitLinks||{}):[])])];
          // 수업 기록의 'Unit 1'과 교재 키 'Unit 1 New Friends'처럼 표기가 다른 경우 — 앞부분 일치 허용
          // (숫자 경계 보호: 'unit1'이 'unit11...'에 붙지 않게 이어지는 글자가 숫자면 제외)
          const pref=(a,b)=>a.startsWith(b)&&!/^\d/.test(a.slice(b.length));
          const _resolve=ks=>{
            for(const seg of String(v.unit||'').split(',').map(x=>x.trim()).filter(Boolean)){
              const ns=_n(seg);
              const hit=ks.find(u=>_n(u)===ns)||ks.find(u=>ns&&(pref(_n(u),ns)||pref(ns,_n(u))));
              if(hit)return hit;
            }
            return '';
          };
          let uk=_resolve(keys);
          if(uk&&g.unitTexts?.[uk])btns=`<button class="btn bt bsm" onclick="openUnitReview('${g.id}','${uk.replace(/'/g,"\\'")}')">\uD83D\uDCD6 복습</button>`;
          else if(uk&&g.unitAudio?.[uk])btns=`<button class="btn ba bsm" onclick="openUnitRead('${g.id}','${uk.replace(/'/g,"\\'")}')">\uD83C\uDFA7 듣기</button>`;
          else if(uk&&typeof ppSongVid==='function'&&ppSongVid(g,uk))btns=`<button class="btn bt bsm" onclick="openUnitRead('${g.id}','${uk.replace(/'/g,"\\'")}')">\uD83C\uDFB5 노래</button>`;
          else{
            // 본문·음원이 없어도 단어가 있으면 할 것이 있다 — '본문·음원 없음' 이라는 못 누르는 글을 뺐다 (2026-11-14)
            const wk=_resolve([...Object.keys(g.units||{})]);
            const wn=wk?((typeof tuNormWords==='function')?tuNormWords(g.units?.[wk]||[]):(g.units?.[wk]||[])).length:0;
            if(wn)btns=`<button class="btn bo bsm" onclick="openUnitReview('${g.id}','${wk.replace(/'/g,"\\'")}')">\uD83D\uDCDD 단어 복습</button>`;
          }
        }
        items.push({label:(typeof SLBL!=='undefined'?SLBL[bk]:'')||'교재',title:v.book,unit:v.unit||'',btns});
      }
    });
    if(items.length){
      reviewHero=`<div style="background:var(--tl);border:1.5px solid var(--teal);border-radius:var(--r-chip);padding:14px 16px;margin-bottom:18px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2px">
          <span style="font-size:var(--fs-base);font-weight:800;color:var(--navy)">\uD83D\uDD04 지난 수업 복습</span>
          <span style="font-size:var(--fs-sm);color:var(--slate);font-family:var(--fm)">${lastLes.date||''}</span>
        </div>
        <div style="font-size:var(--fs-md);color:var(--slate);margin-bottom:6px">지난 시간에 배운 것부터 다시 만나 보세요!</div>
        ${items.map(it=>`<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid rgba(27,94,74,.15)">
          <div style="flex:1;min-width:0">
            <div style="font-size:var(--fs-base);color:var(--navy)"><span style="font-size:var(--fs-sm);font-weight:700;color:var(--tealt);margin-right:5px">${it.label}</span><b>${it.title}</b></div>
            ${it.unit?`<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:1px">${it.unit}</div>`:''}
          </div>
          <div style="flex-shrink:0">${it.btns||''}</div>
        </div>`).join('')}
      </div>`;
    }
  }
  const noContent=!myTbooks.length&&!hasLib&&!reviewHero;
  el.innerHTML=noContent?`<div class="empty boxed" style="margin:16px">
    <div style="font-size:36px;margin-bottom:10px">📖</div>
    <div style="font-size:var(--fs-lg);font-weight:700;color:var(--navy);margin-bottom:4px">복습 자료가 없습니다</div>
    <div style="font-size:var(--fs-md);color:var(--slate)">교재 단원 원문이나 원서가 등록되면 여기에 보입니다</div>
  </div>`:`<div style="padding:1.25rem">
    ${reviewHero}
    ${(typeof ppBookPathHtml==='function'&&ppBookPathHtml(sid))?`<div class="rv-sec-h">🗺️ 내 교재 여정</div>${ppBookPathHtml(sid,{bare:true})}<div style="height:18px"></div>`:''}
    ${myTbooks.length?`<div class="rv-sec-h">📚 수업 교재 복습</div>${tbookHtml}`:''}
    ${rdShelfHtml?`<details class="rv-fold">
      <summary class="rv-fold-s">📗 원서 책장 · 완독 스티커북<span class="rv-fold-c">수업 끝 자율 학습</span></summary>
      <div class="rv-fold-b">
        <button class="btn bt" style="width:100%;border-radius:var(--r-chip);padding:13px;font-size:var(--fs-lg);font-weight:700;margin-bottom:14px" onclick="event.preventDefault();openExtApp('readingn')">▶ 리딩앤에서 읽기</button>
        ${rdShelfHtml}
      </div>
    </details>`:''}
  </div>`;
}

// ── ASSIGNMENT (숙제 내기) ──
function renderAsgnForm(sid){
  const type=document.getElementById(`asgn-type-${sid}`)?.value||'reading';
  const el=document.getElementById(`asgn-form-${sid}`);if(!el)return;
  if(type==='reading'){
    el.innerHTML=`
      <div class="f"><label>원서 선택</label><input type="text" id="asgn-book-${sid}" placeholder="제목으로 검색..." list="dl-library" autocomplete="off" onchange="if(typeof libOfferAdd==='function')libOfferAdd(this)"></div>
      <div class="f"><label>챕터/페이지 범위</label><input type="text" id="asgn-range-${sid}" placeholder="Ch.1-2 또는 p.1-20"></div>
      <div class="f" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="asgn-rec-${sid}" style="width:16px;height:16px;accent-color:var(--teal);cursor:pointer"><label for="asgn-rec-${sid}" style="font-size:var(--fs-base);cursor:pointer;margin:0">🎤 녹음 제출 필요</label></div>
      <div class="f" id="asgn-ref-wrap-${sid}" style="display:none"><label>평가용 원문 텍스트 (선택)</label><textarea id="asgn-ref-${sid}" placeholder="해당 구간 영어 원문 붙여넣기..." style="min-height:60px;resize:vertical;width:100%;padding:8px 10px;border:1.5px solid var(--border);border-radius:var(--rs);font-family:var(--fb);font-size:var(--fs-base);color:var(--navy);background:var(--cream);outline:none"></textarea></div>`;
    setTimeout(()=>{const cb=document.getElementById(`asgn-rec-${sid}`);if(cb)cb.addEventListener('change',()=>{const w=document.getElementById(`asgn-ref-wrap-${sid}`);if(w)w.style.display=cb.checked?'':'none';});},0);
  } else if(type==='vocab'){
    el.innerHTML=`<div class="f"><label>단어 목록 (쉼표 구분)</label><input type="text" id="asgn-words-${sid}" placeholder="apple, enormous, quickly..."></div>`;
  } else {
    el.innerHTML=`<div class="f"><label>숙제 내용</label><input type="text" id="asgn-text-${sid}" placeholder="예) 교과서 p.23 문제 풀기"></div>`;
  }
}
async function saveAssignment(sid){
  if(!sid){toast('학생을 선택해 주세요');return;}
  if(_saving['saveAssignment'])return; _saving['saveAssignment']=true;
  try{
  const type=document.getElementById(`asgn-type-${sid}`)?.value||'reading';
  const date=document.getElementById(`asgn-date-${sid}`)?.value||ppToday();
  const a={id:uid(),sid,date,type};
  if(type==='reading'){
    const bookTitle=(document.getElementById(`asgn-book-${sid}`)?.value||'').trim();
    const allBooks=[...DB.libs()];
    const book=allBooks.find(b=>b.title===bookTitle);
    a.bookId=book?.id||'';
    a.bookTitle=bookTitle;
    a.range=document.getElementById(`asgn-range-${sid}`)?.value.trim()||'';
    a.requireRecording=!!(document.getElementById(`asgn-rec-${sid}`)?.checked);
    a.referenceText=a.requireRecording?(document.getElementById(`asgn-ref-${sid}`)?.value.trim()||''):'';
  } else if(type==='vocab'){
    a.words=(document.getElementById(`asgn-words-${sid}`)?.value||'').split(',').map(w=>w.trim()).filter(Boolean);
  } else {
    a.text=document.getElementById(`asgn-text-${sid}`)?.value.trim()||'';
  }
  await supaUpsert('assignments',a.id,a,sid);
  if(!_cache.assignments)_cache.assignments=[];
  _cache.assignments.unshift(a);
  toast('숙제가 추가되었습니다');
  loadStuPanel(sid);
  }catch(e){
    console.error('save error:',e);
    toast('저장 중 오류가 발생했습니다. 입력 내용은 유지됩니다.');
    document.querySelectorAll('button[disabled]').forEach(b=>b.disabled=false);
  }finally{
    showLoading(false);
    Object.keys(_saving).forEach(k=>_saving[k]=false);
  }
}

// ── ASSIGNMENT TAB (학생 앱) ──
let asgnHwBlob=null,asgnHwUrl='',asgnCurrentId='';
function renderAssignmentTab(sid){
  const el=document.getElementById('st-homework');if(!el)return;
  // 스케줄형(클래스5·반복)이 이미 커버하는 책·단원을 단건 과제로 또 만든 중복은 숨김
  const _schedCov=new Set();
  (_cache.assignments||[]).forEach(a=>{
    if(a._deleted||a.sid!==sid||!(a.schedule||[]).length)return;
    const sch=_hwSchedOf(a);
    sch.forEach(s=>_schedCov.add(_hwKeyNorm((s.book||a.bookTitle||'')+'|'+(s.unit||'')+'|'+(s.date||''))));
  });
  // ppLive — 휴지통 행은 그리지 않는다 (2026-11-08)
  const assigns=ppLive(_cache.assignments).filter(a=>{
    if(a.sid!==sid)return false;
    if((a.schedule||[]).length)return true;
    return !_schedCov.has(_hwKeyNorm((a.bookTitle||'')+'|'+(a.range||'')+'|'+(a.due||a.date||'')));
  }).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const hws=ppLive(_cache.homeworks).filter(h=>h.sid===sid);
  const isSubmitted=a=>hws.some(h=>h.assignmentId===a.id);
  const getHw=a=>hws.find(h=>h.assignmentId===a.id);
  const allBooks=[...DB.libs()];

  const pending=assigns.filter(a=>!isSubmitted(a));
  const done=assigns.filter(a=>isSubmitted(a));

  if(!assigns.length){
    el.innerHTML=`<div class="empty boxed" style="margin:16px"><div style="font-size:36px;margin-bottom:10px">📋</div><div style="font-size:var(--fs-lg);font-weight:700;color:var(--navy);margin-bottom:4px">아직 숙제가 없어요</div><div style="font-size:var(--fs-md);color:var(--slate)">선생님이 숙제를 내면 여기에 보여요</div></div>`;
    return;
  }

  function asgnCard(a, submitted){
    const hw=getHw(a);
    const book=a.bookId?allBooks.find(b=>b.id===a.bookId):null;
    const ao=book?getAudioObj(book):null;
    let content='';
    if(a.type==='reading'){
      content=`<div style="font-size:var(--fs-base);font-weight:700;color:var(--navy);margin-bottom:4px">📖 ${a.bookTitle||'원서 읽기'}${a.range?' — '+a.range:''}</div>${a.note?`<div style="font-size:var(--fs-md);color:var(--navy);margin-bottom:4px;padding:5px 8px;background:var(--cream2);border-radius:var(--r-ctl)">💬 ${a.note}</div>`:''}`;
      if(ao&&!submitted){
        if(ao.type==='chapters'&&ao.chapters?.length){
          content+=`<div style="font-size:var(--fs-sm);color:var(--slate);margin-bottom:6px">오디오:</div>
            ${ao.chapters.map(c=>`<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px"><span style="font-size:var(--fs-sm);min-width:44px">챕터 ${c.num}</span><audio controls src="${c.url}" style="flex:1;height:26px"></audio></div>`).join('')}`;
        } else if(ao.url||typeof ao==='string'){
          content+=`<audio controls src="${ao.url||ao}" style="width:100%;height:28px;margin-bottom:6px"></audio>`;
        }
      }
    } else if(a.type==='vocab'){
      content=`<div style="font-size:var(--fs-base);font-weight:700;color:var(--navy);margin-bottom:4px">📝 단어 암기${(a.words||[]).length?'':((a.range||a.bookTitle)?' — '+[a.bookTitle,a.range].filter(Boolean).join(' · '):'')}</div><div class="wl">${(a.words||[]).map(w=>`<span class="wc">${w}</span>`).join('')}</div>`;
    } else if((a.schedule||[]).length){
      // 날짜별 스케줄 과제 (클래스5·반복 숙제) — 오늘부터 7일만 보여주고 전체는 접기
      const today=ppToday();
      // 자동 진행 숙제는 못 한 날의 단원을 오늘부터로 밀어서 표시 (저장은 선생님 앱이 담당)
      const sched=_hwSchedOf(a);
      const isRecur=a.category==='recur'||a.type==='recur';
      const mkTbl=rows=>`<div style="overflow-x:auto;margin-top:6px"><table style="width:100%;border-collapse:collapse;font-size:var(--fs-sm)"><thead><tr style="background:var(--cream)"><th style="padding:4px 6px;text-align:left;border-bottom:1px solid var(--border);white-space:nowrap">날짜</th><th style="padding:4px 6px;text-align:left;border-bottom:1px solid var(--border)">${isRecur?'숙제':'교재'}</th><th style="padding:4px 6px;text-align:left;border-bottom:1px solid var(--border)">유닛</th></tr></thead><tbody>${rows.map(r=>`<tr style="${r.date===today?'background:var(--okl);font-weight:700':''}${r.done?';opacity:.55':''}"><td style="padding:3px 6px;border-bottom:1px solid var(--border);white-space:nowrap">${(r.date||'').slice(5).replace('-','/')}${r.done?(r.doneBy==='lesson'?' <span style="font-size:var(--fs-xs);color:var(--teal)" title="수업에서 함">수업</span>':' ✅'):''}</td><td style="padding:3px 6px;border-bottom:1px solid var(--border)">${r.book||''}</td><td style="padding:3px 6px;border-bottom:1px solid var(--border)">${r.unit||''}</td></tr>`).join('')}</tbody></table></div>`;
      const upcoming=sched.filter(r=>(r.date||'')>=today);
      const shown=upcoming.length?upcoming.slice(0,7):sched.slice(-3);
      const tbl=mkTbl(shown)
        +(sched.length>shown.length?`<details style="margin-top:5px"><summary style="font-size:var(--fs-sm);color:var(--teal);cursor:pointer;font-weight:600">전체 ${sched.length}일 보기</summary>${mkTbl(sched)}</details>`:'');
      content=`<div style="font-size:var(--fs-base);font-weight:700;color:var(--navy);margin-bottom:4px">${isRecur?'🔁 '+(a.bookTitle||'반복 숙제'):'🎮 클래스5 진도 스케줄'}</div>${tbl}`;
    } else {
      const _ci={phonics:'📘',grammar:'✏️',listening:'🎧',writing:'✍️',naesin:'📋',other:'💬',class5:'🎮',book:'📗',vocab:'📝',reading:'📖'};
      const _cl={phonics:'파닉스',grammar:'어법',listening:'리스닝',writing:'라이팅',naesin:'내신',other:'기타',class5:'클래스5',book:'원서',vocab:'어휘',reading:'리딩'};
      const icon=_ci[a.category]||'📋';
      const label=_cl[a.category]||a.category||'숙제';
      content=`<div style="font-size:var(--fs-base);font-weight:700;color:var(--navy);margin-bottom:4px">${icon} ${label}${a.bookTitle?' — '+a.bookTitle:''}</div>${a.range?`<div style="font-size:var(--fs-md);color:var(--slate);margin-top:2px">${a.range}</div>`:''}${!a.bookTitle&&!a.range&&a.text?`<div style="font-size:var(--fs-md);color:var(--slate)">${a.text}</div>`:''}${a.note?`<div style="font-size:var(--fs-md);color:var(--navy);margin-top:4px;padding:5px 8px;background:var(--cream2);border-radius:var(--r-ctl)">💬 ${a.note}</div>`:''}`;
    }

    if(submitted){
      return `<div class="stu-book-card" style="border-color:rgba(27,94,74,.3)">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px">
          <span style="font-size:var(--fs-sm);font-family:var(--fm);color:var(--slate)">${a.date||''}</span>
          <span style="font-size:var(--fs-sm);font-weight:700;color:var(--tealt);background:var(--tl);padding:2px 8px;border-radius:var(--r-card)">제출완료 ✓</span>
        </div>
        ${content}
        ${hw?.audioUrl?`<audio controls src="${hw.audioUrl}" style="width:100%;height:26px;margin-top:4px"></audio>`:''}
        ${hw?.aiScore?`<div style="font-size:var(--fs-sm);color:var(--tealt);background:var(--tl);border-radius:var(--r-ctl);padding:6px 10px;margin-top:6px">🤖 AI 피드백: ${hw.aiScore}</div>`:''}
      </div>`;
    }

    const isRecording=asgnCurrentId===a.id;
    return `<div class="stu-book-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px">
        <span style="font-size:var(--fs-sm);font-family:var(--fm);color:var(--slate)">${a.date||''}</span>
      </div>
      ${content}
      ${a.type==='reading'&&a.requireRecording?`
      <div style="margin-top:8px">
        <div class="hw-upload-zone" style="padding:12px" onclick="document.getElementById('asgn-audio-${a.id}').click()">
          <div style="font-size:var(--fs-base);font-weight:700;color:var(--navy)">🎤 녹음 제출</div>
          <div style="font-size:var(--fs-sm);color:var(--slate)">MP3, M4A, WAV</div>
        </div>
        <input type="file" id="asgn-audio-${a.id}" accept="audio/*" style="display:none" onchange="handleAsgnAudio(event,'${a.id}','${sid}')">
        <div id="asgn-preview-${a.id}" style="display:none;margin-top:8px">
          <div style="display:flex;align-items:center;gap:8px;background:var(--cream);border-radius:var(--r-card);padding:8px 12px">
            <audio id="asgn-player-${a.id}" controls style="flex:1;height:28px"></audio>
            <button class="btn bd bsm" onclick="clearAsgnAudio('${a.id}')">✕</button>
          </div>
          <button class="btn bt" style="width:100%;margin-top:8px" onclick="submitAsgnHomework('${sid}','${a.id}')">제출하기</button>
        </div>
      </div>`:''}
    </div>`;
  }

  el.innerHTML=`<div style="padding:1.25rem">
    ${pending.length?`<div style="font-size:var(--fs-md);font-weight:700;color:var(--navy);margin-bottom:8px">📌 할 것 (${pending.length}건)</div>${pending.map(a=>asgnCard(a,false)).join('')}`:''}
    ${done.length?`<div style="font-size:var(--fs-md);font-weight:700;color:var(--slate);margin:12px 0 8px">✅ 완료된 숙제 (${done.length}건)</div>${done.map(a=>asgnCard(a,true)).join('')}`:''}
  </div>`;
}
function handleAsgnAudio(e,asgnId,sid){
  const f=e.target.files[0];if(!f)return;
  asgnHwBlob=f;asgnCurrentId=asgnId;
  const url=URL.createObjectURL(f);
  const player=document.getElementById(`asgn-player-${asgnId}`);
  const preview=document.getElementById(`asgn-preview-${asgnId}`);
  if(player)player.src=url;
  if(preview)preview.style.display='block';
}
function clearAsgnAudio(asgnId){
  asgnHwBlob=null;asgnCurrentId='';asgnHwUrl='';
  const preview=document.getElementById(`asgn-preview-${asgnId}`);
  const input=document.getElementById(`asgn-audio-${asgnId}`);
  if(preview)preview.style.display='none';
  if(input)input.value='';
}
async function submitAsgnHomework(sid,asgnId){
  if(!asgnHwBlob||asgnCurrentId!==asgnId){toast('녹음 파일을 선택해 주세요');return;}
  hwAudioBlob=asgnHwBlob;hwAudioUrl='';
  await submitHomework(sid,asgnId);
  asgnHwBlob=null;asgnCurrentId='';asgnHwUrl='';
}

// ── HOMEWORK SUBMIT TAB ──
let hwAudioBlob=null,hwAudioUrl='';
function renderHomeworkTab(sid){
  const el=document.getElementById('st-hw');if(!el)return;
  const stu=DB.stus().find(s=>s.id===sid);
  // 최근 수업에서 범위 추출
  const les=DB.less().filter(l=>l.sid===sid);
  const lastLes=les[0];
  const rangeText=lastLes?`${lastLes.date||''} 수업 진도`:'범위를 선생님께 확인해 주세요';
  // 기존 제출 기록
  const homeworks=ppLive(_cache.homeworks).filter(h=>h.sid===sid);
  el.innerHTML=`<div style="padding:1.25rem">
    <div class="card" style="margin-bottom:12px">
      <div class="ch"><span class="ct">📤 낭독 숙제 제출</span></div>
      <div class="cb">
        <div style="font-size:var(--fs-md);color:var(--slate);margin-bottom:12px;line-height:1.8">
          <span style="font-weight:700;color:var(--navy)">범위:</span> ${rangeText}<br>
          해당 구간을 소리 내어 읽고 녹음해서 제출하세요
        </div>
        <div class="hw-upload-zone" onclick="document.getElementById('hw-audio-input').click()">
          <div style="font-size:28px;margin-bottom:6px">🎤</div>
          <div style="font-size:var(--fs-base);font-weight:700;color:var(--navy)">녹음 파일 업로드</div>
          <div style="font-size:var(--fs-sm);color:var(--slate);margin-top:3px">MP3, M4A, WAV 지원</div>
        </div>
        <input type="file" id="hw-audio-input" accept="audio/*" style="display:none" onchange="handleHwAudio(event)">
        <div id="hw-audio-preview" style="display:none;margin-top:10px">
          <div style="display:flex;align-items:center;gap:8px;background:var(--cream);border-radius:var(--r-card);padding:8px 12px">
            <audio id="hw-audio-player" controls style="flex:1;height:32px"></audio>
            <button class="btn bd bsm" onclick="clearHwAudio()">✕</button>
          </div>
        </div>
        <div style="margin-top:12px">
          <div class="f"><label>메모 (선택)</label><input type="text" id="hw-memo" placeholder="예) 조금 헷갈렸어요, 다시 연습할게요"></div>
        </div>
        <button class="btn bt" style="width:100%;margin-top:4px" onclick="submitHomework('${sid}')">제출하기</button>
      </div>
    </div>
    ${homeworks.length?`<div class="card">
      <div class="ch"><span class="ct">제출 기록</span></div>
      <div class="cb" style="padding:0">
        ${homeworks.map(h=>`<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 16px;border-bottom:1px solid var(--border)">
          <div>
            <div style="font-size:var(--fs-md);font-weight:700">${h.date||''}</div>
            ${h.memo?`<div style="font-size:var(--fs-sm);color:var(--slate)">${h.memo}</div>`:''}
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            ${h.audioUrl?`<audio controls src="${h.audioUrl}" style="height:24px;width:120px"></audio>`:''}
            <span class="hw-status-badge ${h.checked?'checked':'pending'}">${h.checked?'확인됨':'제출완료'}</span>
          </div>
        </div>`).join('')}
      </div>
    </div>`:''}
  </div>`;
}
function handleHwAudio(e){
  const f=e.target.files[0];if(!f)return;
  if(!checkFileSize(f,50))return;
  hwAudioBlob=f;
  const url=URL.createObjectURL(f);
  document.getElementById('hw-audio-player').src=url;
  document.getElementById('hw-audio-preview').style.display='block';
}
function clearHwAudio(){
  hwAudioBlob=null;hwAudioUrl='';
  document.getElementById('hw-audio-preview').style.display='none';
  document.getElementById('hw-audio-input').value='';
}
async function submitHomework(sid, assignmentId=''){
  if(!hwAudioBlob){toast('녹음 파일을 먼저 업로드해 주세요');return;}
  toast('제출 중...');
  const {name,preset}=DB.cld();
  if(name&&preset){
    try{
      const fd=new FormData();fd.append('file',hwAudioBlob);fd.append('upload_preset',preset);fd.append('resource_type','video');
      const res=await fetch(`https://api.cloudinary.com/v1_1/${name}/video/upload`,{method:'POST',body:fd});
      if(res.ok)hwAudioUrl=(await res.json()).secure_url;
    }catch(e){console.error(e);}
  }
  if(!hwAudioUrl){
    try{
      const fname=`hw_${sid}_${Date.now()}.${hwAudioBlob.name.split('.').pop()}`;
      const r=await fetch(`${SUPA_URL}/storage/v1/object/homeworks/${fname}`,{method:'POST',headers:{...SUPA_HEADERS,'Content-Type':hwAudioBlob.type},body:hwAudioBlob});
      if(r.ok)hwAudioUrl=`${SUPA_URL}/storage/v1/object/public/homeworks/${fname}`;
    }catch(e){console.error(e);}
  }
  const memoEl=document.getElementById('hw-memo');
  const memo=memoEl?memoEl.value.trim():'';
  const hw={id:uid(),sid,date:ppToday(),audioUrl:hwAudioUrl,memo,checked:false,assignmentId};
  await supaUpsert('homeworks',hw.id,hw,sid);
  if(!_cache.homeworks)_cache.homeworks=[];
  _cache.homeworks.unshift(hw);
  clearHwAudio();if(memoEl)memoEl.value='';
  // AI 평가 (원서 읽기 과제 + API 키 있을 때)
  if(assignmentId){
    const asgn=(_cache.assignments||[]).find(a=>a.id===assignmentId);
    const apiKey=DB.api();
    if(asgn&&asgn.referenceText&&apiKey&&hwAudioUrl){
      toast('AI 평가 중...');
      try{
        const d=await callClaudeProxy({model:'claude-haiku-4-5-20251001',max_tokens:200,messages:[{role:'user',content:`학생이 아래 영어 원문 구간을 낭독 제출했습니다. 녹음을 텍스트로 변환한 결과와 원문을 비교하여 발음/유창성/정확도를 평가해주세요. 간결하게 한국어로 피드백 작성 (100자 내외). 원문: ${asgn.referenceText}`}]});
        const aiScore=d.content?.[0]?.text?.trim()||'';
        if(aiScore){hw.aiScore=aiScore;await supaUpsert('homeworks',hw.id,hw,sid);}
      }catch(e){console.warn('AI 평가 실패',e);}
    }
    renderAssignmentTab(sid);
  } else {
    renderHomeworkTab(sid);
  }
  toast('숙제가 제출되었습니다 ✓');
}

// ── PARENT NOTICE BANNER ──
function showParentNoticeBanner(){
  const _nk=n=>{const t=Number(String(n.id||'').replace(/^n/,''));return t>0?t:(Date.parse(n.date||'')||0);};const active=(_cache.notices||[]).filter(n=>n.active
    &&!((typeof ppNoticeIsRead==='function')?ppNoticeIsRead(n,currentParentSid):(n.readBy||[]).some(r=>r.sid===currentParentSid))
    &&((typeof ppNoticeForSid!=='function')||ppNoticeForSid(n,currentParentSid))
    &&((typeof ppNoticeVisible!=='function')||ppNoticeVisible(n))).sort((a,b)=>_nk(a)-_nk(b))[0]||null;
  _activeNoticeId=active?active.id:null;
  const banner=document.getElementById('parent-notice-banner');
  const txt=document.getElementById('parent-notice-text');
  if(!banner||!txt)return;
  if(active){banner.style.display='block';txt.textContent=active.text;}
  else{banner.style.display='none';}
}

// ── STUDENT TABS (updated) ──
// 재생 중인 오디오/TTS 전부 정지 (탭 이동·모달 닫기 시 끊김 방지)
function stopAllStudentMedia(){
  stopSpeak(); // 통합 정지: TTS + ElevenLabs 오디오 + WebAudio 구간 재생 + 진행 중 생성 취소
  document.querySelectorAll('audio').forEach(a=>{try{a.pause();}catch(e){}});
  if(typeof ppSongPause==='function')ppSongPause();   // 앱 안 유튜브도 멈춘다
  if(typeof rsStopAll==='function')rsStopAll();       // 청독과 섀도잉 — 소리 · 녹음 · 마이크
}
const STU_TAB_ORDER=['st-home','st-vocab','st-library'];
// 아이가 단어를 풀다가 [나가기] 를 눌러 바로 로그아웃되면, 다시 이름·PIN 을 넣어야 한다.
// 학습 중이면 먼저 홈으로 보내고, 그다음 나갈지 한 번 묻는다.
function stuLogoutAsk(){
  const onDeck=(()=>{try{
    const p=document.getElementById('st-vocab');
    return !!p&&p.classList.contains('active')&&typeof deckState!=='undefined'&&deckState&&(deckState.cards||[]).length;
  }catch(e){return false;}})();
  const msg=onDeck
    ? '단어 학습 중이에요. 지금 나가면 이번 판은 여기까지예요.\n(계속하려면 [← 홈] 을 눌러 홈으로 가세요)\n정말 나갈까요?'
    : '앱에서 나갈까요? 다시 들어오려면 이름과 PIN 이 필요해요.';
  askConfirm('나가기',msg,'나가기','bd',()=>{clearSession();show('s-land');});
}
function parentLogoutAsk(){
  askConfirm('나가기','앱에서 나갈까요? 다시 들어오려면 아이 이름과 PIN 이 필요합니다.','나가기','bd',()=>{clearSession();show('s-land');});
}
function swStuTab(id){
  stopAllStudentMedia();
  if(id!=='st-vocab'&&typeof _gmLeave==='function')_gmLeave();
  const swap=()=>{
    document.querySelectorAll('.stutab[data-tab]').forEach(t=>t.classList.toggle('active',t.dataset.tab===id));
    document.querySelectorAll('#s-student .panel').forEach(p=>{
      if(STU_TAB_ORDER.includes(p.id))p.classList.toggle('active',p.id===id);
      else p.classList.remove('active');
    });
    if(id==='st-home')renderStudentHome(currentStudentSid);
    // 앱 단어 학습을 끈 동안 단어 탭은 '다음 테스트 단어' 한 화면 — 카드·퀴즈·게임으로 가는 길은 모두 여기로 온다
    if(id==='st-vocab'&&!ppWordAppOn())renderNextWordTest(currentStudentSid);
    else if(id==='st-vocab'){if(typeof gmState!=='undefined'&&gmState)_gmRender();else if(typeof wnState!=='undefined'&&wnState)renderWrongNote();else if(typeof quizState!=='undefined'&&quizState)_qzRender();
      // 탭으로 들어온 길은 시작 화면을 먼저 보여 준다 — 설명 없이 카드가 떨어지던 것 (2026-11-14)
      else if(window._vcGo){window._vcGo=false;renderVocabDeck(currentStudentSid);}
      else renderVocabStart(currentStudentSid);}
    if(id==='st-library')renderStudentLibrary(currentStudentSid);
    window.scrollTo(0,0);
  };
  // 탭 순서에 맞춰 좌우로 미끄러지게 — 어느 쪽으로 움직였는지 몸으로 알 수 있다.
  // 미지원 브라우저나 모션 최소화 설정에서는 그냥 즉시 바뀐다.
  const cur=document.querySelector('#s-student .panel.active');
  const from=STU_TAB_ORDER.indexOf(cur?cur.id:''),to=STU_TAB_ORDER.indexOf(id);
  const reduce=typeof _ppReduceMotion==='function'&&_ppReduceMotion();
  if(from>=0&&to>=0&&from!==to&&!reduce&&!document.hidden&&typeof document.startViewTransition==='function'){
    const root=document.documentElement;
    root.dataset.ppDir=to>from?'fwd':'back';
    try{
      const t=document.startViewTransition(swap);
      if(t.ready&&t.ready.catch)t.ready.catch(()=>{});   // 백그라운드 전환 중단은 오류가 아니다
      t.finished.then(()=>{delete root.dataset.ppDir;},()=>{delete root.dataset.ppDir;});
      return;
    }catch(e){delete root.dataset.ppDir;}
  }
  swap();
}

// ── 다음 테스트 단어 (앱 단어 학습을 끈 동안의 단어 탭, 2026-11-28) ──
// 범위는 ppNextWordTest 하나에서 — 오늘 수업한 단원까지 들어가게 내일 날짜로 묻는다.
// 그림 문자 없이 · 단추 32px 이상 · 굵기 400·600
let _nwtHide=false;
function renderNextWordTest(sid){
  const el=document.getElementById('st-vocab');if(!el)return;
  const esc=x=>String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const r=(typeof ppNextWordTest==='function')?ppNextWordTest(sid,ppShiftDate(ppToday(),1)):null;
  const words=r?r.words:[];
  let body;
  if(!r)body='<div class="nwt-empty">선생님이 테스트 범위를 정하면 여기에 나와요</div>';
  else if(!words.length)body='<div class="nwt-empty">이 범위의 단어 목록이 아직 없어요</div>';
  else body='<div class="nwt-list'+(_nwtHide?' hide-ko':'')+'" id="nwt-list">'+words.map((w,i)=>'<div class="nwt-row">'
      +'<button type="button" class="nwt-say" aria-label="'+esc(w.word)+' 발음 듣기" title="발음 듣기" data-w="'+esc(w.word)+'" onclick="speakWord(this.dataset.w)">'+(luIcon('volume-2',16)||'듣기')+'</button>'
      +'<span class="nwt-w">'+esc(w.word)+'</span>'
      +'<span class="nwt-ko">'+esc(w.ko||'')+'</span></div>').join('')+'</div>';
  el.innerHTML='<div class="nwt">'
    +'<div class="nwt-head"><div class="nwt-t">다음 테스트 단어</div>'
      +(r?'<div class="nwt-sub">'+esc(r.label)+(words.length?' · '+words.length+'개':'')+'</div>':'')+'</div>'
    +(words.length?'<div class="nwt-bar"><button type="button" class="nwt-hide'+(_nwtHide?' on':'')+'" id="nwt-hide" aria-pressed="'+_nwtHide+'" onclick="nwtToggleKo()">'+(_nwtHide?'뜻 보이기':'뜻 가리기')+'</button></div>':'')
    +body+'</div>';
}
function nwtToggleKo(){
  _nwtHide=!_nwtHide;
  const l=document.getElementById('nwt-list');if(l)l.classList.toggle('hide-ko',_nwtHide);
  const b=document.getElementById('nwt-hide');
  if(b){b.textContent=_nwtHide?'뜻 보이기':'뜻 가리기';b.classList.toggle('on',_nwtHide);b.setAttribute('aria-pressed',String(_nwtHide));}
}

// ── VOCAB DECK (레벨별: 초급=암기 / 중급=암기+리콜 / 고급=암기(영어)+리콜) ──
// phase: 0=암기(플립카드), 1=리콜(뜻보고 영어입력)
let deckState={cards:[],idx:0,phase:0,phaseResults:[],sessionResults:[],vocabMode:'intermediate'};
function saveDeckState(){
  try{sessionStorage.setItem('deckState_'+currentStudentSid,JSON.stringify(deckState));}catch(e){}
}
function resumeVocabDeck(){
  const raw=sessionStorage.getItem('deckState_'+currentStudentSid);
  if(!raw)return renderVocabDeck(currentStudentSid);
  try{deckState=JSON.parse(raw);}catch(e){return renderVocabDeck(currentStudentSid);}
  const el=document.getElementById('st-vocab');
  if(deckState.phase===0)renderMemCard(el);
  else if(deckState.phase===1)renderRecallCard(el);
  else if(deckState.phase===2)renderSpellCard(el);
  else renderVocabDeck(currentStudentSid);
}

// ── 학습 스테이지 레지스트리 — 학생별 프리셋/직접 조합으로 3단계를 구성 ──
const VOCAB_STAGES={
  mem:   {name:'암기',      icon:'👀', sub:'카드를 보고 뜻을 떠올리세요',              render:(el)=>renderMemCard(el)},
  recall:{name:'리콜',      icon:'🧠', sub:'뜻을 보고 영어 단어를 속으로 떠올리세요',   render:(el)=>renderRecallCard(el)},
  spell: {name:'스펠링',    icon:'✍️', sub:'뜻을 보고 스펠링을 입력하세요',             render:(el)=>renderSpellCard(el)},
  mc:    {name:'뜻 고르기',  icon:'🎯', sub:'영어 단어의 뜻을 골라 보세요',              render:(el)=>renderMcCard(el)},
  mcr:   {name:'단어 고르기',icon:'🔁', sub:'뜻에 맞는 영어 단어를 골라 보세요',          render:(el)=>renderMcrCard(el)},
  listen:{name:'듣고 고르기',icon:'🎧', sub:'발음을 듣고 맞는 단어를 골라 보세요',        render:(el)=>renderListenCard(el)},
  tiles: {name:'철자 조립',  icon:'🧩', sub:'글자를 순서대로 눌러 단어를 완성하세요',     render:(el)=>renderTilesCard(el)},
  match: {name:'짝 맞추기',  icon:'🃏', sub:'카드를 뒤집어 단어와 뜻의 짝을 찾으세요',    render:(el)=>renderMatchGame(el)},
  bingo: {name:'빙고',      icon:'🎰', sub:'단어를 보고 빙고판에서 뜻을 찾으세요',       render:(el)=>renderBingoGame(el)},
  // 뜻 쓰기 — 프리셋에는 넣지 않는다. 학생별 직접 조합(students.vocabStages)으로만 고른다.
  kspell:{name:'뜻 쓰기',   icon:'📝', sub:'영어를 보고 한국어 뜻을 써 보세요',          render:(el)=>renderKspellCard(el)},
};
const VOCAB_PRESETS={
  beginner:['mem','mc','match'],       // 저학년: 타이핑 없이 탭만으로
  intermediate:['mem','mcr','spell'],  // 철자 단계 = 타자 입력 (2026-07-28 원장 지시 — 3연속 오답 시 타일 조립 낮추기 제안은 유지)
  advanced:['mem','recall','spell'],
};
// 오늘의 게임 로테이션 — 프리셋 사용 학생은 요일마다 2·3단계 게임이 바뀜 (기대감 + 매너리즘 방지)
function vocabStagesForDay(sid,dayOffset){
  const stu=(_cache.students||[]).find(s=>s.id===sid);
  const custom=Array.isArray(stu?.vocabStages)?stu.vocabStages.filter(k=>VOCAB_STAGES[k]):null;
  if(custom&&custom.length)return custom;
  const mode=stu?.vocabMode||'intermediate';
  if(mode==='advanced')return VOCAB_PRESETS.advanced;
  const pools=mode==='beginner'
    ?{s2:['mc','listen','mcr'],s3:['match','bingo','tiles']}
    :{s2:['mcr','mc','listen'],s3:['spell','match','bingo']};
  const d=new Date();d.setDate(d.getDate()+(dayOffset||0));
  const i=d.getDay();
  return ['mem',pools.s2[i%pools.s2.length],pools.s3[i%pools.s3.length]];
}
function vocabStagePlan(sid){return vocabStagesForDay(sid,0);}
function vocabRenderStage(){
  const el=document.getElementById('st-vocab');
  const key=(deckState.stages||['mem','recall','spell'])[deckState.phase]||'mem';
  (VOCAB_STAGES[key]||VOCAB_STAGES.mem).render(el);
}
// 스테이지 하나 완료 → 다음 전환 화면 또는 결과
function vocabStageDone(){
  const el=document.getElementById('st-vocab');
  if(deckState.phase>=(deckState.stages||['mem']).length-1){renderVocabResult(el);return;}
  deckState._sessionCards=[...(deckState._fullCards||deckState.cards)];
  renderPhaseTransition(el,deckState.phase+1);
}

// ── 구간(청킹) 학습 ─────────────────────────────────────────────
// 세트를 작은 구간으로 나눠 구간 단위로 돈다. 구간 안에서는 카드 순서를 섞어
// '몇 번째 자리'로 외우는 것을 막고, 모르는 카드는 **같은 구간의 다음 라운드**에 다시 낸다
// (바로 다시 보여 주는 즉시 반복은 기억에 거의 남지 않는다).
// 기록(hits·misses·box·due)은 **그 세션에서 그 카드를 처음 답한 결과**만 쓴다.
// 다시 나온 라운드의 정답·오답은 화면 진행(큐)에만 쓴다 — 라운드를 돌수록 점수가
// 부풀거나, 반대로 한 번 틀린 단어가 계속 오답으로 쌓이는 것을 막는다. (2026-11-09 원장 지시)
const VC_CHUNK_DEFAULT=8;
const VC_MAX_ROUND=3;      // 한 구간을 3라운드까지만 — 그 뒤는 내일로 넘긴다
function vcChunkSize(sid){
  const stu=(_cache.students||[]).find(s=>s.id===sid);
  const n=parseInt(stu&&stu.vocabChunk,10);
  return (n>=2&&n<=50)?n:VC_CHUNK_DEFAULT;
}
function vcMakeChunks(cards,size){
  const out=[];
  for(let i=0;i<cards.length;i+=size)out.push(cards.slice(i,i+size));
  return out.length?out:[[]];
}
// 구간을 처음부터 다시 깐다 (스테이지 시작·스테이지 전환에서 부른다)
function vcStartChunks(){
  if(!deckState._t0)deckState._t0=Date.now();   // 학습 시간 재기 (리포트용)
  const full=deckState._fullCards||deckState.cards||[];
  const size=deckState.chunkAll?Math.max(1,full.length):(deckState.chunkSize||VC_CHUNK_DEFAULT);
  deckState._chunks=vcMakeChunks(full,Math.max(1,size));
  deckState.ci=0;deckState.round=1;deckState._retry=[];
  deckState.cards=_vgShuffle([...(deckState._chunks[0]||[])]);
  deckState.idx=0;
}
// 그 카드의 '첫 시도' 결과를 남긴다 (이미 남겼으면 그대로 둔다)
// 기록은 **스테이지마다** 첫 시도를 따로 남긴다.
// hits·misses·box·due 는 그중 '가장 늦은 스테이지'의 첫 시도를 쓴다 (vcFinalFirst).
// 암기 단계의 자가보고("알겠어요")로 복습 일정이 정해지면 안 되기 때문이다.
// (2026-11-09 원장 지시 — 전에는 세션 전체에서 한 번만 남겨 암기 결과가 기록을 차지했다)
function vcMarkFirst(card,correct){
  if(!card)return;
  if(!deckState._firstS)deckState._firstS={};
  const ph=deckState.phase||0;
  const m=deckState._firstS[ph]||(deckState._firstS[ph]={});
  if(!(card.id in m))m[card.id]=!!correct;
}
// 카드별 '가장 늦은 스테이지의 첫 시도' — 마지막 스테이지에 안 나온 카드
// (3라운드 넘기기로 넘긴 카드 등)는 그 전 스테이지 중 가장 늦은 것을 쓴다.
function vcFinalFirst(){
  const by=deckState._firstS||{};
  const out={};
  Object.keys(by).map(Number).sort((a,b)=>a-b).forEach(ph=>{
    Object.entries(by[ph]).forEach(([id,v])=>{out[id]=v;});   // 늦은 스테이지가 덮어쓴다
  });
  return out;
}
// 답 하나를 처리하고 다음 카드로
function vcNext(correct){
  const card=deckState.cards[deckState.idx];
  vcMarkFirst(card,correct);
  if(!correct&&card){
    if(!deckState._retry)deckState._retry=[];
    if(!deckState._retry.some(c=>c.id===card.id))deckState._retry.push(card);
  }
  deckState.idx++;
  if(deckState.idx<deckState.cards.length){saveDeckState();vocabRenderStage();return;}
  vcRoundEnd();
}
// 라운드 끝 — 틀린 카드가 남았으면 같은 구간 다음 라운드, 아니면 다음 구간
function vcRoundEnd(){
  const el=document.getElementById('st-vocab');
  const retry=deckState._retry||[];
  if(retry.length&&(deckState.round||1)<VC_MAX_ROUND){
    deckState.round=(deckState.round||1)+1;
    deckState.cards=_vgShuffle([...retry]);
    deckState._retry=[];deckState.idx=0;
    saveDeckState();vocabRenderStage();return;
  }
  if(retry.length){renderChunkCarry(el);return;}   // 3라운드를 넘겼다 → 내일로
  vcNextChunk();
}
function vcNextChunk(){
  const chunks=deckState._chunks||[];
  if(deckState.ci+1<chunks.length){
    deckState.ci++;deckState.round=1;deckState._retry=[];
    deckState.cards=_vgShuffle([...chunks[deckState.ci]]);
    deckState.idx=0;saveDeckState();vocabRenderStage();return;
  }
  vocabStageDone();
}
// 3라운드를 넘긴 구간 — 지적하지 않고 다음으로 넘긴다
function renderChunkCarry(el){
  if(!el)return;
  const left=deckState._retry||[];
  const n=left.length;
  const more=(deckState._chunks||[]).length>deckState.ci+1;
  el.innerHTML=`<div style="padding:2rem;text-align:center">
    <div style="font-size:42px;margin-bottom:10px">🙂</div>
    <div style="font-size:var(--fs-xl);font-weight:700;color:var(--navy);margin-bottom:6px">이 단어들은 내일 다시 만나요</div>
    <div style="font-size:var(--fs-base);color:var(--slate);line-height:1.8;margin-bottom:16px">오늘 충분히 봤어요. ${n}개는 내일 다시 나와요!</div>
    <div class="missed-list" style="margin-bottom:20px">${left.slice(0,8).map(c=>`<span class="missed-chip">${_vgEsc(c.word)}</span>`).join('')}${n>8?`<span class="missed-chip">외 ${n-8}개</span>`:''}</div>
    <button class="btn bt" style="padding:13px 32px;font-size:var(--fs-lg);border-radius:var(--rpill)" onclick="vcCarryGo()">${more?'다음 구간으로 넘어가기 →':'결과 보기 →'}</button>
  </div>`;
}
function vcCarryGo(){deckState._retry=[];vcNextChunk();}
// 진행 표시 — '구간 2/3 · 카드 3/8 · 2라운드'
function vcProgLine(){
  const nc=(deckState._chunks||[]).length||1;
  const ci=(deckState.ci||0)+1;
  const r=deckState.round||1;
  const parts=[];
  if(nc>1)parts.push(`구간 ${ci}/${nc}`);
  parts.push(`카드 ${Math.min(deckState.idx+1,deckState.cards.length)}/${deckState.cards.length}`);
  if(r>1)parts.push(`${r}라운드`);
  return parts.join(' · ');
}
// 별표 — 어려운 단어를 학생이 직접 표시한다 (카드의 선택 필드 starred)
function vcStarHtml(card){
  if(!card)return '';
  const on=!!card.starred;
  return `<button id="vc-star" title="어려운 단어로 표시" onclick="vcToggleStar('${card.id}')"
    style="background:none;border:none;cursor:pointer;font-size:var(--fs-2xl);line-height:1;padding:2px 4px;color:${on?'#F59E0B':'var(--border)'}">${on?'★':'☆'}</button>`;
}
async function vcToggleStar(cardId){
  const ci=(_cache.vocab_cards||[]).findIndex(c=>c.id===cardId);
  if(ci<0)return;
  const next={..._cache.vocab_cards[ci],starred:!_cache.vocab_cards[ci].starred};
  if(!next.starred)delete next.starred;
  _cache.vocab_cards[ci]=next;
  const dc=(deckState.cards||[]).find(c=>c.id===cardId);if(dc)dc.starred=next.starred;
  const fc=(deckState._fullCards||[]).find(c=>c.id===cardId);if(fc)fc.starred=next.starred;
  const b=document.getElementById('vc-star');
  if(b){b.textContent=next.starred?'★':'☆';b.style.color=next.starred?'#F59E0B':'var(--border)';}
  try{await supaUpsert('vocab_cards',cardId,next,next.sid);}catch(e){console.warn('별표 저장:',e);}
}
// 단어카드 단계 진행 표시 — 학생별 스테이지 구성 반영
function vcStageBar(){
  const stages=(deckState.stages||['mem','recall','spell']).map(k=>VOCAB_STAGES[k]||VOCAB_STAGES.mem);
  const active=deckState.phase+1;
  let h='<div style="display:flex;align-items:center;gap:7px;margin-bottom:16px">';
  stages.forEach((s,i)=>{
    const n=i+1,on=n<=active;
    h+=`<span style="width:24px;height:24px;border-radius:50%;background:${on?'var(--accent)':'#F0F2F5'};color:${on?'#fff':'var(--neutral)'};display:flex;align-items:center;justify-content:center;font-size:var(--fs-sm);font-weight:700;font-family:var(--fd);flex-shrink:0">${n}</span>`;
    h+=`<span style="font-size:var(--fs-md);font-weight:${n===active?'700':'600'};color:${on?'var(--tealt)':'var(--neutral)'};white-space:nowrap">${s.name}</span>`;
    if(i<stages.length-1)h+='<span style="flex:1;height:2px;background:#DCE3E8;border-radius:var(--r-ctl);min-width:8px"></span>';
  });
  return h+'</div>';
}
// ── 단어 탭 시작 화면 — 무엇을 몇 개, 어떤 순서로 하는지 먼저 보여 준다 (2026-11-14) ──
function renderVocabStart(sid){
  const el=document.getElementById('st-vocab');if(!el)return;
  const stages=(typeof vocabStagePlan==='function')?vocabStagePlan(sid):['mem','mcr','spell'];
  const names=stages.map(k=>((typeof VOCAB_STAGES!=='undefined'&&VOCAB_STAGES[k])||{}).name).filter(Boolean);
  const total=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid).length;
  let todayN=0;
  try{const pk=(typeof dailyVocabPick==='function')?dailyVocabPick(sid,ppToday()):null;todayN=pk?pk.cards.length:0;}catch(e){}
  // 하던 판이 있으면 '이어서 하기' — 구간까지 적어 어디서 멈췄는지 보이게
  let saved=null;
  try{const raw=sessionStorage.getItem('deckState_'+sid);
    if(raw){const sv=JSON.parse(raw);if(sv&&(sv.cards||[]).length&&sv.idx<sv.cards.length)saved=sv;}}catch(e){}
  const chunkLbl=(()=>{if(!saved)return '';const nc=(saved._chunks||[]).length||1,ci=(saved.ci||0)+1;return nc>1?' · 구간 '+ci+'/'+nc:'';})();
  const title=todayN?('오늘 단어 '+todayN+'개'):(total?'오늘 몫 단어 완료! 🎉':'아직 단어 카드가 없어요');
  const btn=!total?''
    :(saved?'<button class="btn bt vcs-go" onclick="vcsStart()">▶ 이어서 하기'+chunkLbl+'</button>'
            +'<div style="margin-top:10px"><button class="btn bo bsm" style="border-radius:var(--rpill)" onclick="vcsRestart()">처음부터</button></div>'
           :'<button class="btn bt vcs-go" onclick="vcsStart()">▶ '+(todayN?'시작':'더 하기')+'</button>');
  el.innerHTML='<div class="vcs-wrap">'
    +'<div class="vcs-ico">📚</div>'
    +'<div class="vcs-t">'+title+'</div>'
    +(names.length?'<div class="vcs-s">'+names.join(' → ')+'</div>':'')
    +(total?'':'<div class="vcs-s">수업에서 단어가 등록되면 여기에 나와요</div>')
    +btn
    +(total?'<div class="vcs-n">내 단어 카드 '+total+'개</div>':'')
    +'</div>';
}
function vcsStart(){renderVocabDeck(currentStudentSid);}
function vcsRestart(){try{sessionStorage.removeItem('deckState_'+currentStudentSid);}catch(e){}renderVocabDeck(currentStudentSid);}
function renderVocabDeck(sid){
  const el=document.getElementById('st-vocab');if(!el)return;
  const missingCards=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid&&(!c.meaning||!c.example));
  if(missingCards.length) fillMissingMeanings(missingCards);
  let cards=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid);
  const filterLabel=vocabDeckFilter?`<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 1.25rem;background:var(--tl);font-size:var(--fs-md);color:var(--tealt)"><span>📌 숙제 단어 ${vocabDeckFilter.words.length}개</span><button onclick="vocabDeckFilter=null;renderVocabDeck('${sid}')" style="background:none;border:none;cursor:pointer;font-size:var(--fs-md);color:var(--slate)">전체 보기</button></div>`:'';
  if(vocabDeckFilter)cards=cards.filter(c=>vocabDeckFilter.words.map(w=>w.toLowerCase()).includes((c.word||'').toLowerCase()));
  if(!cards.length){
    el.innerHTML=filterLabel+`<div class="empty boxed" style="margin:16px">
      <div style="font-size:40px;margin-bottom:12px">📭</div>
      <div style="font-size:var(--fs-lg);font-weight:700;color:var(--navy);margin-bottom:6px">${vocabDeckFilter?'이 숙제에 단어 카드가 없어요':'아직 단어 카드가 없어요'}</div>
      <div style="font-size:var(--fs-base);color:var(--slate);line-height:1.8">${vocabDeckFilter?'<button class="btn bo bsm" onclick="vocabDeckFilter=null;renderVocabDeck(currentStudentSid)">전체 단어장 보기</button>':'선생님이 테스트 결과를 입력하면<br>단어 카드가 자동으로 만들어집니다'}</div>
    </div>`;
    return;
  }
  // 저장된 진행 상태 → 같은 모드면 즉시 이어서 카드 표시
  if(!vocabDeckFilter){
    const raw=sessionStorage.getItem('deckState_'+sid);
    if(raw){
      try{
        const saved=JSON.parse(raw);
        if(saved.cards&&saved.cards.length&&saved.idx<saved.cards.length&&(saved.mode||vocabStudyMode)===vocabStudyMode){
          deckState=saved;
          if(!deckState.stages)deckState.stages=vocabStagePlan(sid);
          vocabRenderStage();
          return;
        }
      }catch(e){}
    }
  }
  // 모드별 세션 구성 — daily: 오늘 안 본 것 중 우선순위 20개 / last: 지난 수업 단어 전부 / all: 전체
  const today=ppToday();
  const recentLes=DB.less().filter(l=>l.sid===sid).sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0];
  const recentDate=recentLes?.date||'';
  const prio=(a,b)=>{
    const aDue=(a.due||'')<=today?1:0,bDue=(b.due||'')<=today?1:0;
    if(aDue!==bDue)return bDue-aDue;                                    // 복습 도래 우선
    if((b.misses||0)!==(a.misses||0))return (b.misses||0)-(a.misses||0); // 헷갈린 단어
    return (a.lastSeen||'').localeCompare(b.lastSeen||'');               // 오래 안 본 순
  };
  const mode=vocabDeckFilter?'all':vocabStudyMode;
  if(vocabStarOnly&&!vocabDeckFilter)cards=cards.filter(c=>c.starred);
  let session;
  if(mode==='last'){
    // 딱 직전 수업 진도(책·단원)에 등록된 단어만 — lessonWordSet(utils, 선생님 패널과 공유)
    const lw=lessonWordSet(sid);
    session=cards.filter(c=>lw.words.has((c.word||'').toLowerCase())).sort(prio);
  }else if(mode==='daily'){
    // 오늘의 20개 — 선생님 학생 패널과 같은 계산 공유 (utils.dailyVocabPick:
    // ①직전 수업 단어 우선(최대 10) ②복습 도래(에빙하우스 due) ③새 단어 ④선행)
    session=dailyVocabPick(sid,today).cards;
  }else{
    session=[...cards].sort((a,b)=>{
      const aR=a.addedDate===recentDate?1:0,bR=b.addedDate===recentDate?1:0;
      if(aR!==bR)return bR-aR; // 전체 모드는 직전 수업 단어 최우선 (기존 동작 유지)
      return prio(a,b);
    });
  }
  if(!session.length){
    el.innerHTML=filterLabel+`<div class="empty boxed" style="margin:16px">
      <div style="font-size:40px;margin-bottom:12px">${mode==='daily'?'🎉':'📭'}</div>
      <div style="font-size:var(--fs-lg);font-weight:700;color:var(--navy);margin-bottom:6px">${mode==='daily'?'오늘 예정 단어를 모두 학습했어요!':'지난 수업에서 나온 단어가 없어요'}</div>
      <div style="font-size:var(--fs-base);color:var(--slate);line-height:1.8;margin-bottom:12px">${mode==='daily'?'내일 또 새로운 단어가 준비돼요':'수업 후에 다시 확인해 보세요'}</div>
      <button class="btn bo bsm" onclick="vocabStarOnly=false;vocabStudyMode='all';renderVocabDeck(currentStudentSid)">${vocabStarOnly?'★ 별표 해제하고 전체 보기':'전체 단어에서 더 학습하기'}</button>
    </div>`;
    return;
  }
  const stu=(_cache.students||[]).find(s=>s.id===sid);
  const vocabMode=stu?.vocabMode||'intermediate';
  deckState={cards:session,idx:0,phase:0,phaseResults:[],sessionResults:[],vocabMode,mode,
    stages:vocabStagePlan(sid),_fullCards:[...session],
    chunkSize:vcChunkSize(sid),chunkAll:!!vocabChunkAll,_firstS:{},
    setKey:(vocabDeckFilter&&vocabDeckFilter.asgnId)?('hw:'+vocabDeckFilter.asgnId):('mode:'+mode)};
  vcStartChunks();
  vocabRenderStage();
}

function renderVocabPhaseIntro(el){
  const stageKeys=deckState.stages||['mem','recall','spell'];
  const clsMap={0:'phase-mem',1:'phase-rec',2:'phase-spell'};
  const st=VOCAB_STAGES[stageKeys[deckState.phase]]||VOCAB_STAGES.mem;
  const p={id:deckState.phase,name:st.name,sub:st.sub,icon:st.icon,cls:clsMap[deckState.phase]||'phase-mem'};
  const total=deckState.cards.length;
  const fb=vocabDeckFilter?`<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 1.25rem;background:var(--tl);font-size:var(--fs-md);color:var(--tealt)"><span>📌 숙제 단어 ${vocabDeckFilter.words.length}개</span><button onclick="vocabDeckFilter=null;renderVocabDeck(currentStudentSid)" style="background:none;border:none;cursor:pointer;font-size:var(--fs-md);color:var(--slate)">전체 보기</button></div>`:'';
  el.innerHTML=fb+`<div style="padding:1.5rem;text-align:center">
    <div style="margin-bottom:1.5rem">
      <span class="vc-phase ${p.cls}" style="font-size:var(--fs-base);padding:6px 16px">${p.icon} 단계 ${p.id+1}: ${p.name}</span>
    </div>
    <div style="font-size:22px;font-weight:700;color:var(--navy);margin-bottom:6px">${total}개 단어</div>
    <div style="font-size:var(--fs-base);color:var(--slate);margin-bottom:1.2rem;line-height:1.8">${p.sub}</div>
    ${deckState.phase===0&&!vocabDeckFilter?`<div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:1.4rem;flex-wrap:wrap">
      <div class="sp-seg">${[['daily','오늘의 20개'],['last','지난 수업'],['all','전체']].map(([m,l])=>`<button class="${vocabStudyMode===m?'on':''}" onclick="vocabStudyMode='${m}';sessionStorage.removeItem('deckState_'+currentStudentSid);renderVocabDeck(currentStudentSid)">${l}</button>`).join('')}</div>
    </div>
    <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:1.2rem;flex-wrap:wrap">
      <div class="sp-seg">${[[false,`구간 ${vcChunkSize(currentStudentSid)}장씩`],[true,'한 번에']].map(([v,l])=>`<button class="${vocabChunkAll===v?'on':''}" onclick="vocabChunkAll=${v};sessionStorage.removeItem('deckState_'+currentStudentSid);renderVocabDeck(currentStudentSid)">${l}</button>`).join('')}</div>
      <button class="btn ${vocabStarOnly?'bt':'bo'} bsm" style="border-radius:var(--rpill)" onclick="vocabStarOnly=!vocabStarOnly;sessionStorage.removeItem('deckState_'+currentStudentSid);renderVocabDeck(currentStudentSid)">★ 별표만</button>
    </div>`:''}
    <button class="btn bt" style="padding:14px 40px;font-size:var(--fs-lg);border-radius:var(--rpill)" onclick="startVocabPhase()">시작 →</button>
    ${deckState.phase>0?`<div style="margin-top:1rem"><button class="btn bo bsm" onclick="renderVocabDeck(currentStudentSid)">처음부터</button></div>`:''}
  </div>`;
}

function startVocabPhase(){
  deckState.phaseResults=[];_vgCombo=0;deckState._spellMiss=0;
  vcStartChunks();
  vocabRenderStage();
}

function vocabHwBanner(){
  if(!vocabDeckFilter)return '';
  return `<div style="background:var(--tl);border-radius:var(--r-card);padding:8px 12px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center">
    <span style="font-size:var(--fs-sm);color:var(--tealt);font-weight:600">📌 숙제 단어 ${vocabDeckFilter.words.length}개 · 완료 후 숙제 자동 처리</span>
    <button onclick="vocabDeckFilter=null;renderVocabDeck(currentStudentSid)" style="background:none;border:none;cursor:pointer;font-size:var(--fs-sm);color:var(--slate)">전체 보기</button>
  </div>`;
}
// ── 단계 0: 암기 (플립 카드) ──
function renderMemCard(el){
  const card=deckState.cards[deckState.idx];
  // 교재 원문 예문 우선 동기화
  if(card.srcType==='textbook'&&card.srcId&&card.srcUnit){
    const tb=(_cache.globalTextbooks||[]).find(b=>b.id===card.srcId);
    if(tb){
      const tbWord=tuNormWords(tb.units?.[card.srcUnit]||[]).find(w=>(w.word||'').toLowerCase()===card.word.toLowerCase());
      if(tbWord?.example&&tbWord.example!==card.example){
        card.example=tbWord.example;card.exampleSrc='book';
        // 화면을 여는 길에서 저절로 나가는 저장 — 기기 캐시로 부팅한 첫 그리기에서는 화면에만 쓴다
        if(typeof ppServerFresh!=='function'||ppServerFresh())
          supaUpsert('vocab_cards',card.id,card,card.sid).catch(()=>{});
        const ci=(_cache.vocab_cards||[]).findIndex(c=>c.id===card.id);
        if(ci>=0)_cache.vocab_cards[ci]={...card};
      }
    }
  }
  const total=deckState.cards.length;
  const prog=deckState.cards.map((_,i)=>
    `<div class="vc-dot ${i<deckState.idx?'done':i===deckState.idx?'cur':''}"></div>`
  ).join('');
  el.innerHTML=`<div style="padding:1.25rem">${vocabHwBanner()}
    <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:12px">
      <button class="btn bo bxxs" style="margin-right:auto" onclick="swStuTab('st-home')">← 홈</button>
      ${vcStarHtml(card)}<span style="font-size:var(--fs-md);color:var(--slate);font-family:var(--fm)">${vcProgLine()}</span>
      <button class="btn bo bxxs" onclick="sessionStorage.removeItem('deckState_'+currentStudentSid);renderVocabDeck(currentStudentSid)">처음부터</button>
    </div>
    ${vcStageBar()}
    <div class="vc-prog">${prog}</div>
    <div class="vc-deck" onclick="flipMemCard(this)">
      <div class="vc-card" id="mem-card">
        <div class="vc-face vc-front">
          <div class="vc-word" onclick="event.stopPropagation();speakWord('${card.word.replace(/'/g,"\\'")}');" style="cursor:pointer">${card.word}</div>
          <div class="vc-pos">${POS_KO[card.pos]||card.pos||''}</div>
          <!-- CEFR 등급 칩(B2 등)은 학생 화면에서 뺐다 — 아이에게 쓸 말이 아니다 (2026-11-14).
               선생님 화면의 등급 표시는 그대로다. -->
          <div class="vc-hint" style="margin-top:10px">🔊 단어 탭 → 발음 &nbsp;|&nbsp; 카드 탭 → 뒤집기</div>
        </div>
        <div class="vc-face vc-back">
          <div class="vc-img" id="vc-img-${card.id}" style="display:none"></div>
          ${(()=>{const enEx=card.example&&/[a-zA-Z]/.test(card.example)&&!/[가-힣]/.test(card.example);
            if(deckState.vocabMode==='advanced')return`${card.en_def?`<div style="font-size:var(--fs-lg);font-weight:600;color:var(--navy);margin-bottom:8px;line-height:1.4">${card.en_def}</div>`:''}
               ${enEx?`<div class="vc-ex" id="vc-ex-${card.id}">${card.example}</div>`:`<div class="vc-ex" id="vc-ex-${card.id}" style="display:none"></div>`}
               ${!card.en_def&&!enEx?`<div class="vc-meaning">${card.meaning||'...'}</div>`:''}`;
            return`<div class="vc-meaning" id="vc-meaning-${card.id}">${card.meaning?card.meaning:'<span style="font-size:var(--fs-base);color:var(--slate)">뜻 불러오는 중...</span>'}</div>
               ${enEx?`<div class="vc-ex" id="vc-ex-${card.id}">${card.example}</div>`:`<div class="vc-ex" id="vc-ex-${card.id}" style="display:none"></div>`}`;
          })()}
        </div>
      </div>
    </div>
    <div class="vc-actions" id="mem-actions" style="display:none">
      <button class="btn-vc unsure" onclick="memResult(false)">다시 볼게요 😅</button>
      <button class="btn-vc know" onclick="memResult(true)">알겠어요 ✓</button>
    </div>
    <div style="text-align:center;margin-top:14px">
      <button class="btn bo bsm" onclick="flipMemCard(document.querySelector('.vc-deck'))">뒤집기</button>
    </div>
  </div>`;
  // 먼저 떠올리고 그다음 듣는다 — 들어오자마자 발음하던 것을 뺐다 (2026-11-09)
  _vcFillImage(card);
}
// 뜻 쪽에 그림을 채운다. 교재 DB 에 선생님이 정해 둔 그림이 있으면 그것을 쓰고,
// 없으면 명사에 한해 Wikipedia 대표 사진을 가져온다(ppWordImage 가 캐시·자격을 판단).
async function _vcFillImage(card,boxId){
  if(!card)return;
  const id=boxId||('vc-img-'+card.id);
  const box=document.getElementById(id);
  if(!box)return;
  if(card.img===false)return;            // 선생님이 '이 단어는 그림 쓰지 않기'로 정한 경우
  let img=card.img||null;
  if(!img&&typeof ppWordImage==='function'){
    try{const r=await ppWordImage(card.word,card.pos);if(r)img={url:r.url,desc:r.desc};}catch(e){}
  }
  if(!img||!img.url)return;
  const b=document.getElementById(id);   // 그 사이 카드가 넘어갔을 수 있다
  if(!b)return;
  const im=document.createElement('img');
  im.src=img.url;im.alt=card.word||'';im.loading='lazy';
  im.onerror=()=>{b.style.display='none';};
  b.innerHTML='';b.appendChild(im);
  b.style.display='';
  const cardEl=document.getElementById('mem-card');   // 그림이 들어간 만큼 카드를 키운다
  if(cardEl&&!boxId)cardEl.classList.add('has-img');
}
// 뜻·예문 없으면 자동 조회 후 DOM 주입
(function(){
  const card=deckState.cards[deckState.idx];
  if(!card||( (card.meaning||card.ko) && card.example && !/[가-힣]/.test(card.example) ))return;
  const stu=(_cache.students||[]).find(s=>s.id===card.sid);
  const grade=stu?.grade||stu?.lv||'';
  getWordMetaFull(card.word,grade,card.meaning||card.ko||'').then(async m=>{
    if(!m)return;
    let changed=false;
    if(m.ko&&!card.meaning){
      card.meaning=m.ko;card.pos=m.pos||card.pos;
      const el=document.getElementById('vc-meaning-'+card.id);
      if(el)el.textContent=m.ko;
      changed=true;
    }
    const newEx=m.example&&!/[가-힣]/.test(m.example)?m.example:'';
    if(newEx&&card.exampleSrc!=='book'&&(!card.example||/[가-힣]/.test(card.example))){
      card.example=newEx;card.exampleSrc=m.exampleSrc||'ai';
      const el=document.getElementById('vc-ex-'+card.id);
      if(el){el.textContent=newEx;el.style.display='';}
      changed=true;
    }
    if(changed){
      await supaUpsert('vocab_cards',card.id,card,card.sid);
      const ci=_cache.vocab_cards.findIndex(c=>c.id===card.id);
      if(ci>=0)_cache.vocab_cards[ci]={...card};
    }
  }).catch(e=>console.warn('vocab auto-fill error:',e));
})();
function flipMemCard(deckEl){
  const card=deckEl.querySelector('.vc-card');
  if(!card)return;
  card.classList.toggle('flipped');
  const isFlipped=card.classList.contains('flipped');
  document.getElementById('mem-actions').style.display=isFlipped?'flex':'none';
  if(isFlipped){
    const c=deckState.cards[deckState.idx];
    if(c?.word)speakWord(c.word);                     // 뒤집은 뒤에 발음
    const ex=c?.example&&/[a-zA-Z]/.test(c.example)&&!/[가-힣]/.test(c.example)?c.example:'';
    if(ex)setTimeout(()=>speakWord(ex,0.8),700);
  }
}
function memResult(knew){
  const _c=document.getElementById('mem-card');if(_c)_c.classList.remove('has-img');
  deckState.phaseResults.push({word:deckState.cards[deckState.idx].word,knew});
  vcNext(knew);
}

function renderPhaseTransition(el,nextPhase){
  const phases=(deckState.stages||['mem','recall','spell']).map(k=>VOCAB_STAGES[k]||VOCAB_STAGES.mem);
  const doneName=phases[nextPhase-1]?.name||'학습';
  const nextName=phases[nextPhase]?.name||'';
  const nextSub=phases[nextPhase]?.sub||'';
  const circles=phases.map((p,i)=>{
    const done=i<nextPhase,active=i===nextPhase;
    const bg=done?'var(--teal)':active?'var(--navy)':'var(--cream2)';
    const fg=done||active?'#fff':'var(--slate)';
    const lw=active?'700':'400';
    const lc=active?'var(--navy)':'var(--slate)';
    return '<div style="display:flex;flex-direction:column;align-items:center;gap:5px">'
      +'<div style="width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:'+(done?'20':'18')+'px;background:'+bg+';color:'+fg+';font-weight:700">'+(done?'✓':p.icon)+'</div>'
      +'<span style="font-size:var(--fs-sm);font-weight:'+lw+';color:'+lc+'">'+p.name+'</span></div>';
  });
  const sep='<div style="flex:1;height:2px;background:var(--border);align-self:center;margin-bottom:18px;min-width:16px"></div>';
  const bar=circles.join(sep);
  el.innerHTML='<div style="padding:2rem;text-align:center">'
    +'<div style="font-size:48px;margin-bottom:12px">✅</div>'
    +'<div style="font-size:var(--fs-2xl);font-weight:700;color:var(--navy);margin-bottom:4px">'+doneName+' 완료!</div>'
    +'<div style="display:flex;align-items:center;justify-content:center;padding:20px 16px">'+bar+'</div>'
    +'<div style="font-size:var(--fs-base);color:var(--slate);margin-bottom:24px;line-height:1.7">'+nextSub+'</div>'
    +'<button class="btn bt" style="padding:14px 40px;font-size:var(--fs-lg);border-radius:var(--rpill)" onclick="startNextPhase('+nextPhase+')">다음: '+nextName+' 시작 →</button>'
    +'<div style="margin-top:12px"><button class="btn bo bsm" onclick="sessionStorage.removeItem(\'deckState_\'+currentStudentSid);renderVocabDeck(currentStudentSid)">처음부터</button></div>'
    +'</div>';
}

function startNextPhase(phase){
  deckState.phase=phase;
  deckState.phaseResults=[];
  _vgCombo=0;deckState._spellMiss=0;
  if(deckState._sessionCards&&deckState._sessionCards.length)deckState._fullCards=[...deckState._sessionCards];
  vcStartChunks();
  saveDeckState();
  vocabRenderStage();
}

// ── 단계 1: 리콜 (뜻 보고 단어 속으로 떠올리기) ──
function renderRecallCard(el){
  const card=deckState.cards[deckState.idx];
  const total=deckState.cards.length;
  const prog=deckState.cards.map((_,i)=>
    `<div class="vc-dot ${i<deckState.idx?'done':i===deckState.idx?'cur':''}"></div>`
  ).join('');
  const exHtml=card.example&&/[a-zA-Z]/.test(card.example)&&!/[가-힣]/.test(card.example)
    ?`<div style="font-size:var(--fs-md);color:var(--slate);margin-top:8px;font-style:italic;line-height:1.5">${card.example}</div>`:'';
  el.innerHTML=`<div style="padding:1.25rem">${vocabHwBanner()}
    <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:12px">
      <button class="btn bo bxxs" style="margin-right:auto" onclick="swStuTab('st-home')">← 홈</button>
      ${vcStarHtml(card)}<span style="font-size:var(--fs-md);color:var(--slate);font-family:var(--fm)">${vcProgLine()}</span>
      <button class="btn bo bxxs" onclick="sessionStorage.removeItem('deckState_'+currentStudentSid);renderVocabDeck(currentStudentSid)">처음부터</button>
    </div>
    ${vcStageBar()}
    <div class="vc-prog">${prog}</div>
    <div class="recall-wrap">
      <div style="font-size:var(--fs-md);color:var(--slate);text-align:center;margin-bottom:8px">뜻을 보고 영어 단어를 속으로 떠올리세요</div>
      <div style="background:var(--tl);border-radius:var(--r-card);padding:20px;text-align:center;margin-bottom:14px">
        <div style="font-size:22px;font-weight:700;color:var(--navy)">${card.meaning||'(뜻 미입력)'}</div>
        ${card.pos?`<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:6px;font-family:var(--fm)">${POS_KO[card.pos]||card.pos}</div>`:''}
        ${deckState.vocabMode==='advanced'&&card.en_def?`<div style="font-size:var(--fs-md);color:var(--tealt);margin-top:10px;font-style:italic;line-height:1.5">${card.en_def}</div>`:''}
      </div>
      <div id="recall-reveal-box" style="background:#fff;border:1.5px solid var(--border);border-radius:var(--r-card);padding:14px;text-align:center;margin-bottom:14px;cursor:pointer" onclick="recallReveal()">
        <div id="recall-tap-hint" style="font-size:var(--fs-base);color:var(--slate)">탭해서 정답 확인 →</div>
        <div id="recall-answer" style="display:none">
          <div class="vc-img vc-img-sm" id="recall-img" style="display:none"></div>
          <div style="font-size:22px;font-weight:700;color:var(--teal);font-family:var(--fd)">${card.word}</div>
          ${exHtml}
        </div>
      </div>
      <div style="display:flex;gap:10px">
        <button class="btn-vc unsure" style="flex:1" onclick="recallResult(false)">모르겠어요 😅</button>
        <button class="btn-vc know" style="flex:1" onclick="recallResult(true)">알겠어요 ✓</button>
      </div>
    </div>
  </div>`;
}
function recallReveal(){
  document.getElementById('recall-tap-hint').style.display='none';
  document.getElementById('recall-answer').style.display='block';
  {const c=deckState.cards[deckState.idx];if(c)_vcFillImage(c,'recall-img');}
  const card=deckState.cards[deckState.idx];
  if(card?.word)speakWord(card.word);
}
function recallResult(knew){
  deckState.phaseResults.push({word:deckState.cards[deckState.idx].word,knew});
  vcNext(knew);
}

// ── 단계 2: 스펠 (뜻 보고 스펠링 입력) ──
function renderSpellCard(el){
  const card=deckState.cards[deckState.idx];
  deckState._answered=false;deckState._lastCorrect=false;   // 새 카드 — 채점 전
  const total=deckState.cards.length;
  const prog=deckState.cards.map((_,i)=>
    `<div class="vc-dot ${i<deckState.idx?'done':i===deckState.idx?'cur':''}"></div>`
  ).join('');
  el.innerHTML=`<div style="padding:1.25rem">${vocabHwBanner()}
    <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:12px">
      <button class="btn bo bxxs" style="margin-right:auto" onclick="swStuTab('st-home')">← 홈</button>
      ${vcStarHtml(card)}<span style="font-size:var(--fs-md);color:var(--slate);font-family:var(--fm)">${vcProgLine()}</span>
      <button class="btn bo bxxs" onclick="sessionStorage.removeItem('deckState_'+currentStudentSid);renderVocabDeck(currentStudentSid)">처음부터</button>
    </div>
    ${vcStageBar()}
    <div class="vc-prog">${prog}</div>
    <div class="recall-wrap">
      <div style="font-size:var(--fs-md);color:var(--slate);text-align:center;margin-bottom:8px">뜻을 보고 영어 스펠링을 입력하세요</div>
      <div style="background:var(--tl);border-radius:var(--r-card);padding:16px;text-align:center;margin-bottom:16px">
        <div style="font-size:var(--fs-2xl);font-weight:700;color:var(--navy)">${card.meaning||'(뜻 미입력)'}</div>
        ${card.pos?`<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:4px;font-family:var(--fm)">${POS_KO[card.pos]||card.pos}</div>`:''}
        ${deckState.vocabMode==='advanced'&&card.en_def?`<div style="font-size:var(--fs-md);color:var(--tealt);margin-top:10px;font-style:italic;line-height:1.5">${card.en_def}</div>`:''}
      </div>
      <input class="recall-input" id="spell-in" type="text" autocomplete="off" autocorrect="off" spellcheck="false"
        placeholder="영어로 입력..." onkeydown="if(event.key==='Enter'){event.preventDefault();deckState._answered?spellNext():checkSpell();}">
      <div class="recall-feedback" id="spell-fb"></div>
      <div style="display:flex;gap:8px;justify-content:center;margin-top:10px">
        <button class="btn-vc unsure" id="spell-skip-btn" onclick="spellSkip()">힌트 (정답 보기)</button>
        <button class="btn-vc know" id="spell-next-btn" style="display:none" onkeydown="if(event.key==='Enter'){event.preventDefault();spellNext();}" onclick="spellNext()">다음 →</button>
      </div>
    </div>
  </div>`;
  setTimeout(()=>document.getElementById('spell-in')?.focus(),100);
}
// 철자 채점 — 대소문자·문장부호·띄어쓰기·굽은 따옴표(’)를 무시한다
function _spellNorm(s){
  return String(s==null?'':s).toLowerCase()
    .replace(/[‘’ʼ´`]/g,"'")      // 굽은 따옴표 → 곧은 따옴표
    .replace(/[“”]/g,'"')
    .replace(/[^a-z0-9']+/g,'');                      // 공백·문장부호 무시
}
// 어디서부터 틀렸는지 (정규화한 문자열끼리 비교한 자리 → 원문 자리로 되돌린다)
function _spellSplitAt(typed,ans){
  const a=_spellNorm(typed),b=_spellNorm(ans);
  let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;
  if(i>=a.length)return typed.length;                 // 끝까지 맞음(길이만 모자람)
  let seen=0;
  for(let j=0;j<typed.length;j++){
    if(_spellNorm(typed[j]))seen++;
    if(seen>i)return j;
  }
  return typed.length;
}
function checkSpell(){
  if(deckState._answered)return;                      // 엔터를 또 쳐도 다시 채점하지 않는다
  const card=deckState.cards[deckState.idx];
  const inp=document.getElementById('spell-in');
  const fb=document.getElementById('spell-fb');
  const raw=(inp.value||'').trim();
  if(!raw)return;
  const correct=_spellNorm(raw)===_spellNorm(card.word);
  deckState._answered=true;deckState._lastCorrect=correct;
  inp.classList.toggle('correct',correct);
  inp.classList.toggle('wrong',!correct);
  inp.readOnly=true;
  document.getElementById('spell-skip-btn').style.display='none';
  const nb=document.getElementById('spell-next-btn');
  if(nb){nb.style.display='';nb.textContent='다음 → (Enter)';}
  if(correct){
    fb.style.color='var(--okt)';fb.textContent='정답이에요! ✓';
    deckState._spellMiss=0;
  }else{
    // X·빨강 대신 '다시 나와요' — 틀린 자리부터 흐리게 보여 준다
    const at=_spellSplitAt(raw,card.word);
    const head=_vgEsc(raw.slice(0,at)),tail=_vgEsc(raw.slice(at));
    fb.style.color='var(--warnt)';
    fb.innerHTML='다시 나와요 🙂 &nbsp;<span style="font-family:var(--fm)">'+head
      +'<span style="color:var(--coral);text-decoration:underline">'+(tail||'&nbsp;')+'</span></span>'
      +'<div style="margin-top:4px">정답: <strong>'+_vgEsc(card.word)+'</strong></div>';
    deckState._spellMiss=(deckState._spellMiss||0)+1;
  }
  deckState.phaseResults.push({word:card.word,correct});
  vgMark(correct);
  setTimeout(()=>{try{speakWord(card.word);}catch(e){}},150);   // 답한 뒤에 발음
  _spellEaseOffer(fb);
  setTimeout(()=>{try{document.getElementById('spell-next-btn')?.focus();}catch(e){}},60);
}
// 스펠링 연속 3오답 → 좌절 방지: 철자 조립으로 낮춰서 이어가기 제안
function _spellEaseOffer(fb){
  if((deckState._spellMiss||0)<3||!fb)return;
  if(document.getElementById('spell-ease-offer'))return;
  fb.insertAdjacentHTML('afterend',`<div id="spell-ease-offer" style="margin-top:10px;padding:9px 12px;background:var(--tl);border-radius:var(--r-card);font-size:var(--fs-md);color:var(--tealt);text-align:center">
    조금 어렵죠? 글자 타일로 맞추는 방법도 있어요!<br>
    <button class="btn bt bsm" style="margin-top:7px;border-radius:var(--rpill)" onclick="deckState._spellMiss=0;deckState.stages[deckState.phase]='tiles';saveDeckState();vocabRenderStage()">🧩 철자 조립으로 바꾸기</button>
  </div>`);
}
function spellSkip(){
  if(deckState._answered)return;
  const card=deckState.cards[deckState.idx];
  const inp=document.getElementById('spell-in');
  const fb=document.getElementById('spell-fb');
  deckState._answered=true;deckState._lastCorrect=false;   // 힌트는 오답 — 다음 라운드에 다시
  inp.readOnly=true;
  fb.style.color='var(--warnt)';
  fb.innerHTML='정답은 <strong>'+_vgEsc(card.word)+'</strong> 이에요. 다시 나와요 🙂';
  document.getElementById('spell-skip-btn').style.display='none';
  const nb=document.getElementById('spell-next-btn');
  if(nb){nb.style.display='';nb.textContent='다음 → (Enter)';}
  deckState.phaseResults.push({word:card.word,correct:false});
  deckState._spellMiss=(deckState._spellMiss||0)+1;
  vgMark(false);
  setTimeout(()=>{try{speakWord(card.word);}catch(e){}},150);
  _spellEaseOffer(fb);
}
function spellNext(){
  if(!deckState._answered)return;          // 아직 채점 전이면 넘어가지 않는다
  const ok=!!deckState._lastCorrect;
  deckState._answered=false;deckState._lastCorrect=false;
  vcNext(ok);
}

// ── 뜻 쓰기 (kspell) ─────────────────────────────────────────
// 영어를 보고 한국어 뜻을 쓴다. 채점은 **코드 규칙으로만** 한다 (AI 채점 없음 — 비용·전송량).
// 2026-11-09 원장 지시.
//
// 정답 후보 만들기 (카드 meaning 에서)
//   · 괄호 안 지우기   '(달걀을) 휘저어 익힌' → '휘저어 익힌' · '배(과일)' → '배'
//   · 물결표 지우기    '~할 수 없다' → '할 수 없다'
//   · , ; / 로 나눈 뜻은 각각 후보
//   · 띄어쓰기·문장부호 무시
function kspCandidates(meaning){
  const raw=String(meaning==null?'':meaning);
  const out=[];
  const push=v=>{const t=String(v||'').trim();if(t&&!out.includes(t))out.push(t);};
  // 괄호를 지운 것과 괄호 안만 남긴 것 둘 다 후보로 (배(과일) → '배' · '과일' 은 쓰지 않는다)
  const noParen=raw.replace(/[(（][^)）]*[)）]/g,' ');
  [raw,noParen].forEach(src=>{
    String(src).split(/[,;/·]/).forEach(seg=>{
      const s=String(seg).replace(/[~～]/g,'').replace(/[(（][^)）]*[)）]/g,' ').trim();
      if(s)push(s);
    });
  });
  return out;
}
// 띄어쓰기·문장부호 무시
function kspNorm(s){
  return String(s==null?'':s).toLowerCase().replace(/[~～]/g,'').replace(/[^0-9a-z가-힣]/g,'');
}
// 끝말 떼기 — '조깅하다' ↔ '조깅'
const KSP_TAILS=['하는','적인','하다','한','는','의','다'];
function kspStem(s){
  let t=kspNorm(s);
  for(const tail of KSP_TAILS){
    if(t.length>tail.length+1&&t.endsWith(tail))return t.slice(0,-tail.length);
  }
  return t;
}
// 받침 ㄴ·ㄹ·ㅁ 떼기 — '빠르다'(→빠르) 와 '빠른'(→빠르) 을 같게 본다.
// 여기까지만 한다. 1음절 어간('긴'↔'길다')이나 ㅂ불규칙('조심스러운'↔'조심스럽다')까지
// 억지로 맞추면 '산'(명사)과 '사다'(동사)가 같다고 나온다 — 오채점이 더 해롭다.
// 그런 경우는 '거의 맞았어요'로 떨어져 한 번 더 쓸 기회를 준다.
// 한글 음절 코드: 0xAC00 + (초성*21 + 중성)*28 + 종성. 종성 4=ㄴ, 8=ㄹ, 16=ㅁ.
function kspDeep(s){
  const t=kspStem(s);
  if(t.length<2)return t;
  const code=t.charCodeAt(t.length-1)-0xAC00;
  if(code<0||code>11171)return t;
  const fin=code%28;
  if(fin!==4&&fin!==8&&fin!==16)return t;
  return t.slice(0,-1)+String.fromCharCode(0xAC00+(code-fin));
}
// 채점 — 'ok'(정답) · 'near'(거의 맞음, 한 번 더) · 'no'(오답)
function kspGrade(typed,meaning){
  const t=kspNorm(typed);
  if(!t)return {r:'no',hit:''};
  const cands=kspCandidates(meaning);
  for(const c of cands){
    if(kspNorm(c)===t)return {r:'ok',hit:c};
  }
  // 끝말만 다른 경우도 정답 ('조깅'='조깅하다', '빠른'='빠르다')
  const ts=kspStem(typed),td=kspDeep(typed);
  for(const c of cands){
    if(ts&&kspStem(c)===ts)return {r:'ok',hit:c};
    if(td&&td.length>=2&&kspDeep(c)===td)return {r:'ok',hit:c};
  }
  // 핵심 글자가 2자 이상 맞으면 '거의'
  for(const c of cands){
    const cn=kspNorm(c);
    let same=0;
    for(let i=0;i<Math.min(cn.length,t.length);i++){if(cn[i]===t[i])same++;else break;}
    if(same>=2)return {r:'near',hit:c};
    // 앞이 아니라 중간이 겹치는 경우도 본다 (두 글자 이상 연속)
    for(let i=0;i+2<=t.length;i++){
      if(cn.includes(t.slice(i,i+2)))return {r:'near',hit:c};
    }
  }
  return {r:'no',hit:cands[0]||String(meaning||'')};
}
function renderKspellCard(el){
  // 뜻이 빈 카드는 낼 수 없다 → 건너뛴다
  let card=deckState.cards[deckState.idx];
  let guard=0;
  while(card&&!String(card.meaning||'').trim()&&guard++<200){
    vcMarkFirst(card,true);            // 낼 수 없는 카드는 기록을 깎지 않는다
    deckState.idx++;
    card=deckState.cards[deckState.idx];
  }
  if(!card){vcRoundEnd();return;}
  deckState._kAnswered=false;deckState._kTry=0;deckState._kLast=false;
  const total=deckState.cards.length;
  const prog=deckState.cards.map((_,i)=>
    `<div class="vc-dot ${i<deckState.idx?'done':i===deckState.idx?'cur':''}"></div>`
  ).join('');
  el.innerHTML=`<div style="padding:1.25rem">${vocabHwBanner()}
    <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:12px">
      <button class="btn bo bxxs" style="margin-right:auto" onclick="swStuTab('st-home')">← 홈</button>
      ${vcStarHtml(card)}<span style="font-size:var(--fs-md);color:var(--slate);font-family:var(--fm)">${vcProgLine()}</span>
      <button class="btn bo bxxs" onclick="sessionStorage.removeItem('deckState_'+currentStudentSid);renderVocabDeck(currentStudentSid)">처음부터</button>
    </div>
    ${vcStageBar()}
    <div class="vc-prog">${prog}</div>
    <div class="recall-wrap">
      <div style="font-size:var(--fs-md);color:var(--slate);text-align:center;margin-bottom:8px">영어를 보고 한국어 뜻을 써 보세요</div>
      <div style="background:var(--tl);border-radius:var(--r-card);padding:18px;text-align:center;margin-bottom:16px">
        <div style="font-size:26px;font-weight:800;color:var(--navy);font-family:var(--fd);cursor:pointer" onclick="speakWord('${String(card.word).replace(/'/g,"\\'")}')">${_vgEsc(card.word)} 🔊</div>
        ${card.pos?`<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:6px;font-family:var(--fm)">${POS_KO[card.pos]||card.pos}</div>`:''}
      </div>
      <input class="recall-input" id="ksp-in" type="text" autocomplete="off" autocorrect="off" spellcheck="false"
        placeholder="한국어 뜻을 입력..."
        onkeydown="if(event.key==='Enter'){if(event.isComposing||event.keyCode===229)return;event.preventDefault();deckState._kAnswered?kspNext():kspCheck();}">
      <div class="recall-feedback" id="ksp-fb"></div>
      <div style="display:flex;gap:8px;justify-content:center;margin-top:10px">
        <button class="btn-vc unsure" id="ksp-skip-btn" onclick="kspSkip()">힌트 (정답 보기)</button>
        <button class="btn-vc know" id="ksp-next-btn" style="display:none" onclick="kspNext()">다음 →</button>
      </div>
    </div>
  </div>`;
  // 입력칸이 키보드에 가리지 않게 — 포커스 뒤 화면 안으로 끌어온다
  setTimeout(()=>{
    const i=document.getElementById('ksp-in');
    if(!i)return;
    i.focus();
    try{i.scrollIntoView({block:'center',behavior:'smooth'});}catch(e){}
  },120);
}
function kspCheck(){
  if(deckState._kAnswered)return;
  const card=deckState.cards[deckState.idx];
  const inp=document.getElementById('ksp-in');
  const fb=document.getElementById('ksp-fb');
  const raw=(inp.value||'').trim();
  if(!raw)return;
  const g=kspGrade(raw,card.meaning);
  if(g.r==='near'&&(deckState._kTry||0)===0){
    // 거의 맞았다 — 첫 두 글자만 보여 주고 한 번 더
    deckState._kTry=1;
    const head=kspNorm(g.hit).slice(0,2);
    fb.style.color='var(--warnt)';
    fb.innerHTML=`거의 맞았어요: <strong>${_vgEsc(head)}</strong>… 한 번 더 써 볼까요?`;
    inp.value='';inp.focus();
    return;
  }
  const ok=g.r==='ok';
  deckState._kAnswered=true;deckState._kLast=ok;
  inp.classList.toggle('correct',ok);
  inp.classList.toggle('wrong',!ok);
  inp.readOnly=true;
  document.getElementById('ksp-skip-btn').style.display='none';
  const nb=document.getElementById('ksp-next-btn');
  if(nb){nb.style.display='';nb.textContent='다음 → (Enter)';}
  if(ok){
    fb.style.color='var(--okt)';
    fb.innerHTML='정답이에요! ✓'+(kspNorm(g.hit)!==kspNorm(raw)?` <span style="color:var(--slate);font-size:var(--fs-md)">(${_vgEsc(g.hit)})</span>`:'');
  }else{
    fb.style.color='var(--warnt)';
    fb.innerHTML=`다시 나와요 🙂<div style="margin-top:4px">뜻: <strong>${_vgEsc(card.meaning||'')}</strong></div>`;
  }
  deckState.phaseResults.push({word:card.word,correct:ok});
  vgMark(ok);
  setTimeout(()=>{try{speakWord(card.word);}catch(e){}},150);
}
function kspSkip(){
  if(deckState._kAnswered)return;
  const card=deckState.cards[deckState.idx];
  const inp=document.getElementById('ksp-in');
  const fb=document.getElementById('ksp-fb');
  deckState._kAnswered=true;deckState._kLast=false;
  inp.readOnly=true;
  fb.style.color='var(--warnt)';
  fb.innerHTML=`뜻은 <strong>${_vgEsc(card.meaning||'')}</strong> 이에요. 다시 나와요 🙂`;
  document.getElementById('ksp-skip-btn').style.display='none';
  const nb=document.getElementById('ksp-next-btn');
  if(nb){nb.style.display='';nb.textContent='다음 → (Enter)';}
  deckState.phaseResults.push({word:card.word,correct:false});
  vgMark(false);
  setTimeout(()=>{try{speakWord(card.word);}catch(e){}},150);
}
function kspNext(){
  if(!deckState._kAnswered)return;
  const ok=!!deckState._kLast;
  deckState._kAnswered=false;deckState._kLast=false;deckState._kTry=0;
  vcNext(ok);
}
// ── 게임 공용 헬퍼 ──
function _vgEsc(v){return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function _vgShuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
// 두 문자열이 얼마나 닮았는가 (0~1) — 철자가 비슷한 오답을 고르는 데 쓴다
function _vgSim(a,b){
  a=String(a||'').toLowerCase();b=String(b||'').toLowerCase();
  if(!a||!b)return 0;
  if(a===b)return 1;
  let same=0;const used=new Array(b.length).fill(false);
  for(let i=0;i<a.length;i++){
    for(let j=0;j<b.length;j++){
      if(!used[j]&&a[i]===b[j]){used[j]=true;same++;break;}
    }
  }
  return (2*same)/(a.length+b.length);
}
// 보기 4개(정답+오답 3) — 쉽게 찍히지 않게 고른다 (2026-11-09)
//   ① 같은 품사  ② 같은 교재·단원  ③ 철자·뜻이 닮은 것  ④ 숫자 답이면 비슷한 숫자
// 전에는 '세션 순서대로 앞 세 개'라 매번 같은 보기가 나왔고 품사도 뒤섞였다.
function _vgOpts(card,field){
  const val=String(card[field]||'').trim();
  const seen=new Set([val]);
  const pool=[];
  const push=(v)=>{const t=String(v||'').trim();if(t&&!seen.has(t)){seen.add(t);pool.push(t);}};

  // ④ 숫자 뜻이면 비슷한 숫자를 만들어 준다 ('30, 서른' 처럼 숫자가 든 뜻)
  const num=val.match(/\d+/);
  if(num){
    const n=parseInt(num[0],10);
    _vgShuffle([n+1,n-1,n+10,n-10,n*2]).filter(x=>x>0).slice(0,3)
      .forEach(x=>push(val.replace(/\d+/,String(x))));
  }

  const mine=(_cache.vocab_cards||[]).filter(c=>c.sid===card.sid&&c.id!==card.id&&String(c[field]||'').trim());
  const score=(c)=>{
    let s=0;
    if(c.pos&&card.pos&&c.pos===card.pos)s+=3;                                  // ① 같은 품사
    if(c.srcId&&card.srcId&&c.srcId===card.srcId){s+=2;                          // ② 같은 교재
      if(c.srcUnit&&card.srcUnit&&c.srcUnit===card.srcUnit)s+=2;}                //    같은 단원
    if((deckState.cards||[]).some(x=>x.id===c.id))s+=1;                          //    이번 세션 카드
    s+=_vgSim(c[field],val)*2;                                                   // ③ 닮은 정도
    return s;
  };
  _vgShuffle(mine).sort((a,b)=>score(b)-score(a)).forEach(c=>{if(pool.length<12)push(c[field]);});

  // 앞쪽(점수 높은 것) 가운데서 섞어 뽑는다 — 매번 같은 보기가 나오지 않게
  const picks=_vgShuffle(pool.slice(0,6)).slice(0,3);
  while(picks.length<3&&pool.length>picks.length){
    const nxt=pool.find(v=>!picks.includes(v));
    if(!nxt)break;picks.push(nxt);
  }
  return _vgShuffle([val,...picks]);
}
function _vgHead(){
  const card=deckState.cards[deckState.idx];
  const total=deckState.cards.length;
  const prog=deckState.cards.map((_,i)=>`<div class="vc-dot ${i<deckState.idx?'done':i===deckState.idx?'cur':''}"></div>`).join('');
  return `${vocabHwBanner()}
    <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:12px">
      <button class="btn bo bxxs" style="margin-right:auto" onclick="swStuTab('st-home')">← 홈</button>
      ${vcStarHtml(card)}<span style="font-size:var(--fs-md);color:var(--slate);font-family:var(--fm)">${vcProgLine()}</span>
      <button class="btn bo bxxs" onclick="sessionStorage.removeItem('deckState_'+currentStudentSid);renderVocabDeck(currentStudentSid)">처음부터</button>
    </div>${vcStageBar()}<div class="vc-prog">${prog}</div>`;
}
function _vgAdvance(correct){
  vcNext(correct===undefined?true:!!correct);
}
let _vgLock=false;
const _VG_BTN='display:block;width:100%;padding:14px 16px;border:2px solid var(--border);border-radius:var(--r-chip);background:#fff;font-size:var(--fs-lg);font-weight:700;color:var(--navy);font-family:var(--fb);cursor:pointer;text-align:center;margin-bottom:10px';
// ── 콤보 + 효과음 (WebAudio 합성 — 에셋 불필요) ──
let _vgCombo=0;
function _sfx(kind){
  try{
    const ctx=window._sfxCtx||(window._sfxCtx=new (window.AudioContext||window.webkitAudioContext)());
    // suspended 상태에서 예약하면 currentTime 이 얼어있어 소리가 못 나온다 → 기다렸다 연주
    if(ctx.state==='suspended'){ctx.resume().then(()=>_sfxTones(ctx,kind)).catch(()=>{});return;}
    _sfxTones(ctx,kind);
  }catch(e){}
}
function _sfxTones(ctx,kind){
  try{
    const t=ctx.currentTime;
    const notes=kind==='wrong'?[196]:kind==='combo'?[523,659,784,1047]:[523,784];
    notes.forEach((f,i)=>{
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type=kind==='wrong'?'triangle':'sine';o.frequency.value=f;
      g.gain.setValueAtTime(0.0001,t+i*0.08);
      g.gain.exponentialRampToValueAtTime(0.09,t+i*0.08+0.02);
      g.gain.exponentialRampToValueAtTime(0.0001,t+i*0.08+0.22);
      o.connect(g).connect(ctx.destination);o.start(t+i*0.08);o.stop(t+i*0.08+0.25);
    });
  }catch(e){}
}
function vgMark(correct){
  if(correct){
    _vgCombo++;
    _sfx(_vgCombo>=3?'combo':'ok');
    if(_vgCombo>=2)showCombo(_vgCombo);
  }else{_vgCombo=0;_sfx('wrong');}
}
function showCombo(n){
  const el=document.createElement('div');
  el.textContent=n+'연속! '+(n>=5?'🔥🔥':'🔥');
  el.style.cssText='position:fixed;top:16%;left:50%;transform:translateX(-50%);background:linear-gradient(135deg,#FF8A3D,var(--warn));color:#fff;font-weight:900;font-size:'+Math.min(26,16+n*1.5)+'px;padding:8px 22px;border-radius:var(--rpill);z-index:3000;box-shadow:0 6px 20px rgba(245,158,11,.4);pointer-events:none;animation:comboPop .85s ease forwards;font-family:var(--fb)';
  document.body.appendChild(el);
  setTimeout(()=>el.remove(),880);
}
function _vgRenderChoice(el,promptHtml,opts,correctIdx){
  deckState._vg={correctIdx};
  el.innerHTML=`<div style="padding:1.25rem">${_vgHead()}${promptHtml}
    <div>${opts.map((o,i)=>`<button style="${_VG_BTN}" data-vg-i="${i}" onclick="_vgPickIdx(this,${i})">${_vgEsc(o)}</button>`).join('')}</div>
  </div>`;
}
function _vgPickIdx(btn,i){
  if(_vgLock||!deckState._vg)return;_vgLock=true;
  const correct=i===deckState._vg.correctIdx;
  const card=deckState.cards[deckState.idx];
  deckState.phaseResults.push({word:card.word,correct});
  vgMark(correct);
  btn.style.borderColor=correct?'#10B981':'var(--coral)';
  btn.style.background=correct?'#ECFDF5':'#FEF2F2';
  if(!correct){const ans=btn.parentElement.querySelector(`[data-vg-i="${deckState._vg.correctIdx}"]`);if(ans){ans.style.borderColor='#10B981';ans.style.background='#ECFDF5';}}
  if(correct)speakWord(card.word);
  setTimeout(()=>{_vgLock=false;deckState._vg=null;_vgAdvance(correct);},correct?700:1500);
}
// ── 게임: 뜻 고르기 (영단어 → 한국어 4지선다) ──
function renderMcCard(el){
  const card=deckState.cards[deckState.idx];
  const opts=_vgOpts(card,'meaning');
  const prompt=`<div style="background:var(--tl);border-radius:var(--r-card);padding:20px;text-align:center;margin-bottom:14px">
      <div style="font-size:26px;font-weight:800;color:var(--navy);font-family:var(--fd);cursor:pointer" onclick="speakWord('${card.word.replace(/'/g,"\\'")}')">${_vgEsc(card.word)} 🔊</div>
      ${card.pos?`<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:6px;font-family:var(--fm)">${POS_KO[card.pos]||card.pos}</div>`:''}
    </div>`;
  _vgRenderChoice(el,prompt,opts,opts.indexOf(String(card.meaning||'').trim()));
  setTimeout(()=>speakWord(card.word),120);
}
// ── 게임: 단어 고르기 (한국어 뜻 → 영단어 4지선다) ──
function renderMcrCard(el){
  const card=deckState.cards[deckState.idx];
  const opts=_vgOpts(card,'word');
  const prompt=`<div style="background:var(--tl);border-radius:var(--r-card);padding:20px;text-align:center;margin-bottom:14px">
      <div style="font-size:22px;font-weight:700;color:var(--navy)">${_vgEsc(card.meaning||'(뜻 미입력)')}</div>
      ${card.pos?`<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:6px;font-family:var(--fm)">${POS_KO[card.pos]||card.pos}</div>`:''}
    </div>`;
  _vgRenderChoice(el,prompt,opts,opts.indexOf(String(card.word||'').trim()));
}
// ── 게임: 듣고 고르기 (발음 → 영단어 4지선다) ──
function renderListenCard(el){
  const card=deckState.cards[deckState.idx];
  const opts=_vgOpts(card,'word');
  const prompt=`<div style="background:var(--tl);border-radius:var(--r-card);padding:20px;text-align:center;margin-bottom:14px">
      <button onclick="speakWord('${card.word.replace(/'/g,"\\'")}')" style="width:74px;height:74px;border-radius:50%;border:none;background:var(--teal);color:#fff;font-size:30px;cursor:pointer;box-shadow:var(--sh)">🔊</button>
      <div style="font-size:var(--fs-md);color:var(--slate);margin-top:8px">잘 듣고 맞는 단어를 고르세요 (버튼을 누르면 다시 들려요)</div>
      <div id="vg-nosound" style="display:${window._ppNoSound?'block':'none'};margin-top:10px;font-size:var(--fs-md);color:var(--warn);line-height:1.5">
        소리가 나지 않네요. 음량과 무음 모드를 확인해 주세요.<br>
        <button class="btn bo bxxs" style="margin-top:6px" onclick="_vgListenHint()">뜻을 보고 풀기</button>
      </div>
      <div id="vg-hint" style="display:none;margin-top:10px;font-size:var(--fs-xl);font-weight:700;color:var(--navy)"></div>
    </div>`;
  _vgRenderChoice(el,prompt,opts,opts.indexOf(String(card.word||'').trim()));
  setTimeout(()=>speakWord(card.word),150);
}
// 소리를 낼 수 없는 기기에서도 단계를 마칠 수 있게 — 뜻을 보여 ‘단어 고르기’로 풀게 한다
function _vgListenHint(){
  const card=deckState.cards[deckState.idx];if(!card)return;
  const h=document.getElementById('vg-hint');if(!h)return;
  h.textContent=card.meaning||'(뜻 미입력)';h.style.display='block';
}
// 재생 수단이 모두 막혔다는 알림을 받으면 듣기 문제에 안내를 드러낸다
document.addEventListener('pp-no-sound',()=>{
  const n=document.getElementById('vg-nosound');if(n)n.style.display='block';
});
// ── 게임: 철자 조립 (글자 타일을 순서대로 탭) ──
function renderTilesCard(el){
  const card=deckState.cards[deckState.idx];
  const word=(card.word||'').toLowerCase();
  const target=word.replace(/[^a-z]/g,'');
  if(target.length<2||target.length>12){renderMcrCard(el);return;} // 구동사·긴 표현은 단어 고르기로 대체
  if(!deckState._vt||deckState._vt.word!==word)deckState._vt={word,tiles:_vgShuffle(target.split('').map(ch=>({ch,used:false}))),picked:[],finished:false,correct:false};
  const T=deckState._vt;
  el.innerHTML=`<div style="padding:1.25rem">${_vgHead()}
    <div style="background:var(--tl);border-radius:var(--r-card);padding:16px;text-align:center;margin-bottom:14px">
      <div style="font-size:var(--fs-2xl);font-weight:700;color:var(--navy)">${_vgEsc(card.meaning||'(뜻 미입력)')}</div>
      ${card.pos?`<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:4px;font-family:var(--fm)">${POS_KO[card.pos]||card.pos}</div>`:''}
    </div>
    <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;min-height:46px;margin-bottom:16px">
      ${T.picked.map((p,i)=>`<button onclick="_vtUndo(${i})" style="width:38px;height:46px;border:none;border-radius:var(--r-card);background:var(--teal);color:#fff;font-size:var(--fs-xl);font-weight:800;font-family:var(--fd);cursor:pointer">${p.ch}</button>`).join('')||'<span style="font-size:var(--fs-md);color:var(--slate);align-self:center">아래 글자를 순서대로 눌러 보세요 (누른 글자는 다시 눌러 취소)</span>'}
    </div>
    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
      ${T.tiles.map((t,i)=>`<button ${t.used||T.finished?'disabled':''} onclick="_vtPick(${i})" style="width:44px;height:52px;border:2px solid var(--border);border-radius:var(--r-chip);background:${t.used?'#F0F2F5':'#fff'};color:${t.used?'#C3CBD3':'var(--navy)'};font-size:var(--fs-2xl);font-weight:800;font-family:var(--fd);cursor:pointer;box-shadow:var(--sh)">${t.ch}</button>`).join('')}
    </div>
    <div style="text-align:center;margin-top:14px;font-size:var(--fs-lg);font-weight:700;min-height:20px">
      ${T.finished?(T.correct?'<span style="color:var(--okt)">✓ 정답!</span>':'<span style="color:var(--coral)">✗ 정답: <strong>'+_vgEsc(card.word)+'</strong></span>'):''}
    </div>
  </div>`;
}
function _vtPick(i){
  const T=deckState._vt;if(!T||T.finished||T.tiles[i].used)return;
  T.tiles[i].used=true;T.picked.push({ch:T.tiles[i].ch,tile:i});
  const target=T.word.replace(/[^a-z]/g,'');
  if(T.picked.length>=target.length){
    const card=deckState.cards[deckState.idx];
    T.finished=true;T.correct=T.picked.map(p=>p.ch).join('')===target;
    deckState.phaseResults.push({word:card.word,correct:T.correct});
    vgMark(T.correct);
    vocabRenderStage();
    if(T.correct)speakWord(card.word);
    setTimeout(()=>{deckState._vt=null;_vgAdvance(T.correct);},T.correct?900:1900);
    return;
  }
  vocabRenderStage();
}
function _vtUndo(i){
  const T=deckState._vt;if(!T||T.finished)return;
  const p=T.picked.splice(i,1)[0];
  if(p)T.tiles[p.tile].used=false;
  vocabRenderStage();
}
// ── 게임: 짝 맞추기 (단어-뜻 메모리, 4쌍씩 라운드) ──
function renderMatchGame(el){
  if(!deckState._mg||deckState._mg.round!==deckState.idx){
    const group=deckState.cards.slice(deckState.idx,deckState.idx+4);
    const tiles=_vgShuffle([...group.map(c=>({id:c.id,text:c.word,kind:'w'})),...group.map(c=>({id:c.id,text:c.meaning||'?',kind:'m'}))]);
    deckState._mg={round:deckState.idx,group,tiles,matched:[],missed:[],sel:-1,lock:false};
  }
  const M=deckState._mg;
  const total=deckState.cards.length;
  el.innerHTML=`<div style="padding:1.25rem">${vocabHwBanner()}
    <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:12px">
      <span style="font-size:var(--fs-md);color:var(--slate);font-family:var(--fm)">${Math.min(deckState.idx+M.group.length,total)} / ${total}</span>
      <button class="btn bo bxxs" onclick="sessionStorage.removeItem('deckState_'+currentStudentSid);renderVocabDeck(currentStudentSid)">처음부터</button>
    </div>${vcStageBar()}
    <div style="font-size:var(--fs-md);color:var(--slate);text-align:center;margin-bottom:12px">영어 단어와 뜻의 짝을 찾아 누르세요</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      ${M.tiles.map((t,i)=>{
        const m=M.matched.includes(t.id);
        const on=M.sel===i;
        return `<button onclick="_mgPick(${i})" style="min-height:64px;padding:10px;border:2px solid ${m?'var(--ok)':on?'var(--teal)':'var(--border)'};border-radius:var(--r-chip);background:${m?'#ECFDF5':on?'var(--tl)':'#fff'};color:${m?'var(--okt)':'var(--navy)'};font-size:${t.kind==='w'?'16':'13'}px;font-weight:700;font-family:${t.kind==='w'?'var(--fd)':'var(--fb)'};cursor:pointer;opacity:${m?'.75':'1'};line-height:1.35">${_vgEsc(t.text)}</button>`;
      }).join('')}
    </div>
  </div>`;
}
function _mgPick(i){
  const M=deckState._mg;if(!M||M.lock)return;
  const t=M.tiles[i];
  if(M.matched.includes(t.id))return;
  if(M.sel===-1){M.sel=i;vocabRenderStage();return;}
  if(M.sel===i){M.sel=-1;vocabRenderStage();return;}
  const first=M.tiles[M.sel];
  if(first.id===t.id&&first.kind!==t.kind){
    M.matched.push(t.id);M.sel=-1;
    vgMark(true);
    const c=M.group.find(x=>x.id===t.id);if(c)speakWord(c.word);
    if(M.matched.length>=M.group.length){
      M.group.forEach(c2=>{deckState.phaseResults.push({word:c2.word,correct:!M.missed.includes(c2.id)});
        vcMarkFirst(c2,!M.missed.includes(c2.id));});
      deckState.idx+=M.group.length;deckState._mg=null;
      if(deckState.idx>=deckState.cards.length){vcNextChunk();return;}
      saveDeckState();
    }
    vocabRenderStage();
  }else{
    if(!M.missed.includes(first.id))M.missed.push(first.id);
    if(!M.missed.includes(t.id))M.missed.push(t.id);
    vgMark(false);
    M.lock=true;M.sel=i;
    vocabRenderStage();
    setTimeout(()=>{M.lock=false;M.sel=-1;vocabRenderStage();},600);
  }
}
// ── 게임: 빙고 (단어 보고·듣고 빙고판에서 뜻 찾기) ──
function renderBingoGame(el){
  if(!deckState._bg){
    if(deckState.cards.length<4){renderMcCard(el);return;} // 카드가 너무 적으면 뜻 고르기로
    const n=deckState.cards.length>=16?16:deckState.cards.length>=9?9:4;
    const board=deckState.cards.slice(0,n);
    deckState.cards=board; // 이 스테이지의 진행·결과를 보드와 일치시킴 (다음 단계는 _fullCards로 복원)
    deckState._bg={size:Math.round(Math.sqrt(n)),cells:_vgShuffle(board.map(c=>({id:c.id,text:c.meaning||'?',hit:false}))),calls:_vgShuffle([...board]),ci:0,firstTry:{},lines:0};
  }
  const B=deckState._bg;
  const cur=B.calls[B.ci];
  const curWord=cur?String(cur.word||''):'';
  el.innerHTML=`<div style="padding:1.25rem">${vocabHwBanner()}
    <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:12px">
      <span style="font-size:var(--fs-md);color:var(--slate);font-family:var(--fm)">${B.ci+1} / ${B.calls.length}${B.lines?` · 빙고 ${B.lines}줄 🎉`:''}</span>
      <button class="btn bo bxxs" onclick="sessionStorage.removeItem('deckState_'+currentStudentSid);renderVocabDeck(currentStudentSid)">처음부터</button>
    </div>${vcStageBar()}
    <div style="background:var(--tl);border-radius:var(--r-card);padding:14px;text-align:center;margin-bottom:12px">
      <div style="font-size:var(--fs-sm);color:var(--slate);margin-bottom:4px">이 단어의 뜻을 빙고판에서 찾아 누르세요</div>
      <div style="font-size:24px;font-weight:800;color:var(--navy);font-family:var(--fd);cursor:pointer" onclick="speakWord('${curWord.replace(/'/g,"\\'")}')">${_vgEsc(curWord)} 🔊</div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(${B.size},1fr);gap:6px">
      ${B.cells.map((c,i)=>`<button data-bg-i="${i}" onclick="_bgPick(${i})" style="min-height:56px;padding:6px 4px;border:2px solid ${c.hit?'var(--ok)':'var(--border)'};border-radius:var(--r-card);background:${c.hit?'#ECFDF5':'#fff'};color:${c.hit?'var(--okt)':'var(--navy)'};font-size:var(--fs-md);font-weight:700;font-family:var(--fb);cursor:pointer;line-height:1.3">${c.hit?'✓ ':''}${_vgEsc(c.text)}</button>`).join('')}
    </div>
  </div>`;
  if(cur)setTimeout(()=>speakWord(cur.word),150);
}
function _bgLines(B){
  const sz=B.size,hit=i=>B.cells[i]&&B.cells[i].hit;let n=0;
  for(let r=0;r<sz;r++){let ok=true;for(let c=0;c<sz;c++)if(!hit(r*sz+c))ok=false;if(ok)n++;}
  for(let c=0;c<sz;c++){let ok=true;for(let r=0;r<sz;r++)if(!hit(r*sz+c))ok=false;if(ok)n++;}
  let d1=true,d2=true;for(let i=0;i<sz;i++){if(!hit(i*sz+i))d1=false;if(!hit(i*sz+(sz-1-i)))d2=false;}
  return n+(d1?1:0)+(d2?1:0);
}
function _bgPick(i){
  const B=deckState._bg;if(!B)return;
  const cur=B.calls[B.ci];if(!cur)return;
  const cell=B.cells[i];
  if(!cell||cell.hit)return;
  if(cell.id===cur.id){
    cell.hit=true;
    if(!(cur.id in B.firstTry))B.firstTry[cur.id]=true;
    deckState.phaseResults.push({word:cur.word,correct:!!B.firstTry[cur.id]});
    vgMark(!!B.firstTry[cur.id]);
    const nl=_bgLines(B);
    if(nl>B.lines){B.lines=nl;setTimeout(()=>{try{showMiniConfetti();}catch(e){}},100);}
    B.ci++;
    if(B.ci>=B.calls.length){
      (deckState.cards||[]).forEach(c=>vcMarkFirst(c,B.firstTry[c.id]!==false));
      deckState._bg=null;deckState.idx=deckState.cards.length;vcNextChunk();return;}
    saveDeckState();vocabRenderStage();
  }else{
    B.firstTry[cur.id]=false;
    vgMark(false);
    const b=document.querySelector(`#st-vocab [data-bg-i="${i}"]`);
    if(b){b.style.borderColor='var(--coral)';b.style.background='#FEF2F2';setTimeout(()=>{b.style.borderColor='var(--border)';b.style.background='#fff';},420);}
  }
}

// ── 결과 화면 ──
async function renderVocabResult(el){
  try{sessionStorage.removeItem('deckState_'+currentStudentSid);}catch(e){}
  // 점수·기록은 모두 **첫 시도** 기준 — 스테이지마다 따로 남기고 가장 늦은 것을 쓴다. 구간 라운드로 같은 카드가 여러 번 나와도
  // 한 번만 센다. 답하지 않은 카드는 아예 건드리지 않는다. (2026-11-09 원장 지시)
  const first=vcFinalFirst();   // 가장 늦은 스테이지의 첫 시도
  const full=deckState._fullCards||deckState.cards||[];
  const answered=full.filter(c=>c.id in first);
  const total=answered.length;
  const correct=answered.filter(c=>first[c.id]).length;
  const pctScore=total?Math.round(correct/total*100):0;
  const cls=pctScore>=80?'hi':pctScore>=50?'md':'lo';
  const missed=answered.filter(c=>!first[c.id]).map(c=>c.word);
  // Supabase 업데이트 — 실제로 바뀐 카드만 저장한다 (세션당 20건씩 보내던 것)
  const today=ppToday();
  let saved=0;
  for(const card of answered){
    const ok=!!first[card.id];
    const ci=(_cache.vocab_cards||[]).findIndex(c=>c.id===card.id);
    if(ci<0)continue;
    const cur=_cache.vocab_cards[ci];
    // 그날 퀴즈가 이미 반영한 카드는 다시 올리지 않는다 (2026-11-10).
    // 하루에 학습+퀴즈로 두 번 반영하면 box 가 두 칸 올라 복습 주기가 어긋난다.
    if(cur.lastSeen===today&&cur.lastSeenBy==='quiz')continue;
    // 에빙하우스 간격 반복: 맞으면 다음 박스(1→2→4→7→15→30→60일 뒤 복습), 틀리면 1일 뒤로 리셋
    const BOXD=[1,2,4,7,15,30,60];
    const nbox=ok?Math.min((cur.box||0)+1,BOXD.length-1):0;
    const nd=new Date(today+'T12:00:00');nd.setDate(nd.getDate()+BOXD[nbox]);
    const updated={...cur,
      hits:(cur.hits||0)+(ok?1:0),
      misses:(cur.misses||0)+(ok?0:1),
      lastSeen:today,lastSeenBy:'study',box:nbox,due:ppYmd(nd)
    };
    const same=['hits','misses','lastSeen','lastSeenBy','box','due'].every(k=>cur[k]===updated[k]);
    _cache.vocab_cards[ci]=updated;
    if(same)continue;                       // 바뀐 게 없으면 보내지 않는다
    saved++;
    await supaUpsert('vocab_cards',card.id,updated,card.sid);
  }
  deckState._savedCount=saved;
  // 학습 시간·횟수를 리포트에서 쓰려고 세션 한 줄을 남긴다 (약 200B).
  // 체험 모드(선생님 미리보기)에서는 저장하지 않는다.
  if(!(typeof ppSandbox==='function'&&ppSandbox())&&answered.length){
    const _ms=deckState._t0?Math.min(Date.now()-deckState._t0,3*3600*1000):0;   // 3시간 넘는 값은 방치로 보고 자른다
    const _row={id:uid(),sid:currentStudentSid,date:today,type:'vocab_session',
      setKey:deckState.setKey||('mode:'+(deckState.mode||'all')),
      ms:_ms,n:answered.length,correct,stages:(deckState.stages||[]).slice(),at:new Date().toISOString()};
    if(!_cache.logs)_cache.logs=[];
    _cache.logs.unshift(_row);
    try{await supaUpsert('logs',_row.id,_row,currentStudentSid);}catch(e){console.warn('학습 세션 기록:',e);}
  }
  _vocabHwAutoCheck(currentStudentSid).catch(()=>{}); // 오늘 20개 채우면 '앱 단어 학습' 숙제 자동 체크
  if(pctScore>=80){
    updateStreak(currentStudentSid);
    setTimeout(()=>showMiniConfetti(),200);
    // 80% 이상 + 숙제 연결 시 자동 완료
    if(vocabDeckFilter?.asgnId){
      const aid=vocabDeckFilter.asgnId;
      vocabDeckFilter=null;
      completeAssignment(currentStudentSid,aid);
      return;
    }
  }
  // 헷갈린 단어 즉시 재도전 + 내일 예고(다음 접속의 이유) + 레벨 마스코트 반응
  window._vocMissedCards=(deckState._fullCards||deckState.cards).filter(c=>missed.includes(c.word));
  const _tmr=vocabStagesForDay(currentStudentSid,1);
  const _tmrNames=_tmr.slice(1).map(k=>(VOCAB_STAGES[k]||{}).name).filter(Boolean).join(' · ');
  const _mv=stuLevelOf(stuXP(currentStudentSid));
  el.innerHTML=`<div style="padding:2rem;text-align:center">
    <div style="font-size:42px;margin-bottom:4px">${_mv.icon||'🐣'}</div>
    <div class="result-ring ${cls}">${pctScore}%</div>
    <div style="font-size:var(--fs-xl);font-weight:700;color:var(--navy);margin-bottom:4px">
      ${pctScore>=80?'훌륭해요! 🎉':pctScore>=50?'잘하고 있어요 👍':'조금 더 연습해요 💪'}
    </div>
    <div style="font-size:var(--fs-base);color:var(--slate);margin-bottom:6px">${total}개 중 ${correct}개 정답</div>
    ${correct?`<div class="xp-gain">\u26A1 +${correct*2} XP 획득!</div>`:'<div style="margin-bottom:1.5rem"></div>'}
    ${missed.length?`<div style="margin-bottom:1.5rem">
      <div style="font-size:var(--fs-md);font-weight:700;color:var(--slate);margin-bottom:8px">다시 연습할 단어</div>
      <div class="missed-list">${missed.map(w=>`<span class="missed-chip">${w}</span>`).join('')}</div>
      <button class="btn bt bsm" style="margin-top:10px;border-radius:var(--rpill);padding:9px 20px" onclick="vocabRetryMissed()">🔁 이 단어만 바로 다시 (${missed.length}개)</button>
    </div>`:''}
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
      <button class="btn bo" style="padding:10px 22px;border-radius:var(--rpill)" onclick="renderVocabDeck(currentStudentSid)">다시 하기</button>
      ${vocabDeckFilter?.asgnId?`<button class="btn bt" style="padding:10px 22px;border-radius:var(--rpill)" onclick="const aid=vocabDeckFilter.asgnId;vocabDeckFilter=null;completeAssignment(currentStudentSid,aid)">✅ 숙제 완료</button>`:''}
      <button class="btn bt" style="padding:10px 22px;border-radius:var(--rpill)" onclick="vocabDeckFilter=null;swStuTab('st-home')">홈으로 →</button>
    </div>
    <div style="margin-top:18px;font-size:var(--fs-base);color:var(--slate)">내일 또 만나요! 내일의 게임은 <b style="color:var(--tealt)">${_tmrNames}</b> 🎮</div>
  </div>`;
}
// 헷갈린 단어만으로 미니 세션 (같은 스테이지 구성) — 틀림 → 바로 만회의 짧은 루프
function vocabRetryMissed(){
  const cards=window._vocMissedCards||[];
  if(!cards.length)return;
  deckState={cards:[...cards],idx:0,phase:0,phaseResults:[],sessionResults:[],
    vocabMode:deckState.vocabMode,mode:deckState.mode,stages:deckState.stages||vocabStagePlan(currentStudentSid),
    _fullCards:[...cards],chunkSize:vcChunkSize(currentStudentSid),chunkAll:true,_firstS:{}};
  _vgCombo=0;
  vcStartChunks();
  saveDeckState();
  vocabRenderStage();
}

// ── 단어 스피드 테스트 (P3) ──────────────────────────────────
// 학습(구간 엔진)과 별개로 돈다. 상태도 deckState 와 섞지 않는다.
// 기록 규칙 (2026-11-10 원장 지시)
//  · 퀴즈 자기 세션의 **첫 시도**만 카드에 반영. 재응시·'틀린 것만 다시'는 점수에만 쓴다
//  · 그날 이미 학습 세션이 반영한 카드(lastSeen===오늘 && lastSeenBy==='study')는 건드리지 않는다
//  · 반대로 학습 세션도 그날 퀴즈가 반영한 카드는 box·due·hits·misses 를 다시 올리지 않는다
//    (renderVocabResult 쪽에 같은 규칙을 넣었다)
let quizState=null;
function _qzEsc(s){return (typeof _vgEsc==='function')?_vgEsc(s):String(s==null?'':s);}
// 유형별 제한시간 — 철자 쓰기는 두 배, 듣고 고르기는 소리가 끝난 뒤부터 잰다
function _qzSecFor(type,base){return type==='spell'?base*2:base;}
// 보기 모자랄 때 같은 교재 → 학생 단어장 순으로 채운다 (_vgOpts 가 이미 그 순서로 가중)
function _qzOpts(card,field){
  const opts=(typeof _vgOpts==='function')?_vgOpts(card,field):[String(card[field]||'')];
  return opts;
}
function openVocabQuiz(sid,opts){
  if(!ppWordAppOn()){swStuTab('st-vocab');return;}   // 앱 단어 학습을 끈 동안은 '다음 테스트 단어' 로
  if(typeof ppLimited==='function'&&ppLimited()){
    try{toast('서버 점검 중이라 학습 기록이 저장되지 않아요 — 풀린 뒤에 해 주세요');}catch(e){}
    return;
  }
  const o=opts||{};
  const set=o.set||ppQuizSet(sid);
  if(!set||!set.cards||set.cards.length<2){toast('퀴즈를 낼 단어가 모자라요');return;}
  const cfg=ppQuizCfg(sid);
  const n=Math.min(cfg.n,set.cards.length);     // 단어가 적으면 그만큼만
  quizState={
    sid,setKey:set.key,label:set.label,pool:set.cards.slice(),
    cfg,n,idx:0,answers:[],pauses:0,paused:false,
    attempt:(ppQuizStat(sid,set.key).all||0)+1,
    partial:false,baseCorrect:0,baseTotal:0,t0:0,ms:0,timer:null,left:0,
  };
  _qzBuild();
  quizState.t0=0;
  swStuTab('st-vocab');          // 탭 전환이 _qzRender 를 부른다
  setTimeout(()=>{if(quizState&&!quizState.t0)renderQuizIntro();},60);
}
// 문항 만들기 — 매번 새로 섞는다
function _qzBuild(){
  const q=quizState;if(!q)return;
  const pool=_vgShuffle(q.pool.slice()).slice(0,q.n);
  q.qs=pool.map((c,i)=>({card:c,type:q.cfg.types[i%q.cfg.types.length]}));
  q.idx=0;q.answers=[];q.ms=0;
}
// 퀴즈가 돌고 있을 때 탭을 다시 그리면 학습 화면이 아니라 퀴즈 화면으로
function _qzRender(){
  const q=quizState;if(!q)return;
  if(!q.qs||!q.qs.length||q.idx>=q.qs.length&&q.answers&&q.answers.length)return renderQuizIntro();
  if(q.t0)return renderQuizCard();
  renderQuizIntro();
}
function renderQuizIntro(){
  const q=quizState;if(!q)return;
  const el=document.getElementById('st-vocab');if(!el)return;
  const st=ppQuizStat(q.sid,q.setKey);
  const tn=q.cfg.types.map(t=>(PP_QUIZ_TYPES[t]||{}).name).filter(Boolean).join(' · ');
  el.innerHTML=`<div style="padding:1.5rem;text-align:center">
    <div style="font-size:40px;margin-bottom:8px">🏁</div>
    <div style="font-size:var(--fs-2xl);font-weight:800;color:var(--navy);margin-bottom:4px">단어 테스트</div>
    <div style="font-size:var(--fs-base);color:var(--slate);margin-bottom:14px">${_qzEsc(q.label)}</div>
    <div style="background:var(--tl);border-radius:var(--r-chip);padding:14px 16px;margin-bottom:18px;font-size:var(--fs-base);color:var(--tealt);line-height:1.8">
      ${q.n}문항 · 문항당 ${q.cfg.sec}초<br>${_qzEsc(tn)}
      ${st.tries?`<div style="color:var(--slate);margin-top:6px">최고 ${st.best}점 · ${st.tries}회 응시</div>`:''}
    </div>
    <button class="btn bt" style="padding:14px 44px;font-size:var(--fs-xl);border-radius:var(--rpill)" onclick="_qzStart()">시작! →</button>
    <div style="margin-top:14px"><button class="btn bo bsm" onclick="quizState=null;renderVocabDeck(currentStudentSid)">단어 학습으로</button></div>
  </div>`;
}
function _qzStart(){
  const q=quizState;if(!q)return;
  q.t0=Date.now();q.ms=0;
  renderQuizCard();
}
function _qzClearTimer(){const q=quizState;if(q&&q.timer){clearInterval(q.timer);q.timer=null;}}
function renderQuizCard(){
  const q=quizState;if(!q)return;
  const el=document.getElementById('st-vocab');if(!el)return;
  _qzClearTimer();
  if(q.idx>=q.qs.length){renderQuizResult();return;}
  const it=q.qs[q.idx];
  const card=it.card,type=it.type;
  const sec=_qzSecFor(type,q.cfg.sec);
  q.left=sec;q.secMax=sec;
  const head=`<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
      <span style="font-size:var(--fs-md);color:var(--slate);font-family:var(--fm)">${q.idx+1} / ${q.qs.length}</span>
      <div style="flex:1;height:8px;background:var(--divider);border-radius:var(--r-ctl);overflow:hidden">
        <div id="qz-bar" style="height:100%;width:100%;background:var(--accent);border-radius:var(--r-ctl);transition:width .25s linear"></div>
      </div>
      <button class="btn bo bxxs" id="qz-pause-btn" onclick="qzPause()">멈춤</button>
    </div>`;
  let body='';
  if(type==='spell'){
    body=`<div style="background:var(--tl);border-radius:var(--r-card);padding:18px;text-align:center;margin-bottom:14px">
        <div style="font-size:var(--fs-2xl);font-weight:700;color:var(--navy)">${_qzEsc(card.meaning||'(뜻 미입력)')}</div>
      </div>
      <input class="recall-input" id="qz-in" type="text" autocomplete="off" autocorrect="off" spellcheck="false"
        placeholder="영어로 입력..." onkeydown="if(event.key==='Enter'){if(event.isComposing||event.keyCode===229)return;event.preventDefault();qzAnswerSpell();}">
      <div style="text-align:center;margin-top:10px"><button class="btn bt bsm" onclick="qzAnswerSpell()">확인</button></div>`;
  }else{
    const field=(PP_QUIZ_TYPES[type]||{}).field||'meaning';
    const opts=_qzOpts(card,field);
    q.cur={opts,right:opts.indexOf(String(card[field]||'').trim())};
    const prompt=type==='listen'
      ?`<div style="background:var(--tl);border-radius:var(--r-card);padding:22px;text-align:center;margin-bottom:14px">
          <button onclick="speakWord('${String(card.word).replace(/'/g,"\\'")}')" style="width:72px;height:72px;border-radius:50%;border:none;background:var(--teal);color:#fff;font-size:30px;cursor:pointer;box-shadow:var(--sh)">🔊</button>
          <div style="font-size:var(--fs-md);color:var(--slate);margin-top:8px">잘 듣고 맞는 단어를 고르세요</div>
        </div>`
      :`<div style="background:var(--tl);border-radius:var(--r-card);padding:20px;text-align:center;margin-bottom:14px">
          <div style="font-size:${type==='mc'?'26px':'21px'};font-weight:${type==='mc'?'800':'700'};color:var(--navy);${type==='mc'?'font-family:var(--fd)':''}">${_qzEsc(type==='mc'?card.word:(card.meaning||'(뜻 미입력)'))}</div>
        </div>`;
    body=prompt+`<div id="qz-opts">${opts.map((o,i)=>`<button class="qz-opt" data-i="${i}" onclick="qzAnswer(${i})" style="display:block;width:100%;padding:14px 16px;border:2px solid var(--border);border-radius:var(--r-chip);background:#fff;font-size:var(--fs-lg);font-weight:700;color:var(--navy);font-family:var(--fb);cursor:pointer;text-align:center;margin-bottom:10px">${_qzEsc(o)}</button>`).join('')}</div>`;
  }
  el.innerHTML=`<div style="padding:1.25rem" id="qz-wrap">${head}
    <div id="qz-body">${body}</div>
    <div id="qz-paused" style="display:none;padding:40px 10px;text-align:center">
      <div style="font-size:38px;margin-bottom:10px">⏸</div>
      <div style="font-size:var(--fs-lg);font-weight:700;color:var(--navy);margin-bottom:14px">잠깐 멈췄어요</div>
      <button class="btn bt" style="padding:12px 32px;border-radius:var(--rpill)" onclick="qzResume()">이어서 하기 →</button>
      <div style="margin-top:12px"><button class="btn bo bsm" onclick="qzQuit()">그만하기</button></div>
    </div>
  </div>`;
  if(type==='spell')setTimeout(()=>{const i=document.getElementById('qz-in');if(i){i.focus();try{i.scrollIntoView({block:'center'});}catch(e){}}},120);
  // 듣고 고르기는 **소리가 끝난 뒤부터** 시간을 잰다
  if(type==='listen'){
    const bar=document.getElementById('qz-bar');if(bar)bar.style.width='100%';
    Promise.resolve(speakWord(card.word)).catch(()=>{}).then(()=>{ if(quizState===q&&!q.paused)_qzTick(); });
  }else _qzTick();
}
function _qzTick(){
  const q=quizState;if(!q)return;
  _qzClearTimer();
  q.tStart=Date.now();
  q.timer=setInterval(()=>{
    if(!quizState||quizState!==q||q.paused)return;
    q.left-=0.1;
    const bar=document.getElementById('qz-bar');
    if(bar)bar.style.width=Math.max(0,(q.left/q.secMax)*100)+'%';
    if(q.left<=0){_qzClearTimer();_qzRecord(false,true);}
  },100);
}
function qzPause(){
  const q=quizState;if(!q||q.paused)return;
  q.paused=true;q.pauses++;_qzClearTimer();
  // 문제·보기를 가린다
  const b=document.getElementById('qz-body');if(b)b.style.display='none';
  const p=document.getElementById('qz-paused');if(p)p.style.display='block';
  const btn=document.getElementById('qz-pause-btn');if(btn)btn.style.display='none';
}
function qzResume(){
  const q=quizState;if(!q||!q.paused)return;
  q.paused=false;
  const b=document.getElementById('qz-body');if(b)b.style.display='';
  const p=document.getElementById('qz-paused');if(p)p.style.display='none';
  const btn=document.getElementById('qz-pause-btn');if(btn)btn.style.display='';
  _qzTick();
}
function qzQuit(){_qzClearTimer();quizState=null;swStuTab('st-home');}
function qzAnswer(i){
  const q=quizState;if(!q||q.paused)return;
  _qzClearTimer();
  const ok=(i===q.cur.right);
  // 고른 것·정답 표시
  document.querySelectorAll('#qz-opts .qz-opt').forEach(b=>{
    const bi=parseInt(b.dataset.i,10);
    if(bi===q.cur.right){b.style.borderColor='#10B981';b.style.background='#ECFDF5';}
    else if(bi===i){b.style.borderColor='var(--coral)';b.style.background='#FEF2F2';}
    b.disabled=true;
  });
  if(typeof vgMark==='function')vgMark(ok);
  setTimeout(()=>_qzRecord(ok,false),ok?450:900);
}
function qzAnswerSpell(){
  const q=quizState;if(!q||q.paused)return;
  const inp=document.getElementById('qz-in');if(!inp||inp.readOnly)return;
  _qzClearTimer();
  const card=q.qs[q.idx].card;
  const ok=(typeof _spellNorm==='function')
    ?(_spellNorm(inp.value)===_spellNorm(card.word))
    :(String(inp.value||'').trim().toLowerCase()===String(card.word||'').toLowerCase());
  inp.readOnly=true;
  inp.classList.toggle('correct',ok);inp.classList.toggle('wrong',!ok);
  if(typeof vgMark==='function')vgMark(ok);
  setTimeout(()=>_qzRecord(ok,false),ok?450:900);
}
// 한 문항 마무리 — 시간 초과도 오답
function _qzRecord(ok,timeout){
  const q=quizState;if(!q)return;
  const it=q.qs[q.idx];
  q.answers.push({word:it.card.word,id:it.card.id,ok:!!ok,timeout:!!timeout,type:it.type});
  q.idx++;
  if(q.idx>=q.qs.length){q.ms=Date.now()-q.t0;renderQuizResult();return;}
  renderQuizCard();
}
async function renderQuizResult(){
  const q=quizState;if(!q)return;
  _qzClearTimer();
  const el=document.getElementById('st-vocab');if(!el)return;
  const correct=q.answers.filter(a=>a.ok).length;
  // '직전 오답만 다시' 는 앞 회차에서 맞힌 몫을 더해 센다
  const totalAll=q.partial?q.baseTotal:q.answers.length;
  const corrAll=q.partial?(q.baseCorrect+correct):correct;
  const score=totalAll?Math.round(corrAll/totalAll*100):0;
  const wrong=q.answers.filter(a=>!a.ok).map(a=>a.word);
  // ── 카드 기록: 전체 문항 회차의 **첫 응시**만, 그날 학습이 이미 반영한 카드는 건너뜀 ──
  let savedCards=0;
  if(!q.partial){
    const today=ppToday();
    const BOXD=[1,2,4,7,15,30,60];
    const seen=new Set();
    for(const a of q.answers){
      if(seen.has(a.id))continue;seen.add(a.id);
      const ci=(_cache.vocab_cards||[]).findIndex(c=>c.id===a.id);
      if(ci<0)continue;
      const cur=_cache.vocab_cards[ci];
      if(cur.lastSeen===today)continue;          // 오늘 이미 (학습이든 퀴즈든) 반영됨
      const nbox=a.ok?Math.min((cur.box||0)+1,BOXD.length-1):0;
      const nd=new Date(today+'T12:00:00');nd.setDate(nd.getDate()+BOXD[nbox]);
      const upd={...cur,hits:(cur.hits||0)+(a.ok?1:0),misses:(cur.misses||0)+(a.ok?0:1),
        lastSeen:today,lastSeenBy:'quiz',box:nbox,due:ppYmd(nd)};
      if(['hits','misses','lastSeen','lastSeenBy','box','due'].every(k=>cur[k]===upd[k]))continue;
      _cache.vocab_cards[ci]=upd;savedCards++;
      try{await supaUpsert('vocab_cards',a.id,upd,a.id&&cur.sid);}catch(e){console.warn('퀴즈 카드 저장:',e);}
    }
  }
  // ── 기록 한 줄 ──
  const row={id:uid(),sid:q.sid,date:ppToday(),type:'vocab_quiz',setKey:q.setKey,
    score,total:totalAll,correct:corrAll,wrong:wrong.slice(0,40),
    mode:q.cfg.types.slice(),sec:q.cfg.sec,ms:q.ms||0,
    attempt:q.attempt,partial:!!q.partial,pauses:q.pauses||0,at:new Date().toISOString()};
  if(!_cache.logs)_cache.logs=[];
  _cache.logs.unshift(row);
  try{await supaUpsert('logs',row.id,row,q.sid);}catch(e){console.warn('퀴즈 기록 저장:',e);}
  _quizHwAutoCheck(q.sid,q.setKey).catch(()=>{});
  const st=ppQuizStat(q.sid,q.setKey);
  const cls=score>=80?'hi':score>=50?'md':'lo';
  const secs=Math.round((q.ms||0)/1000);
  q.lastWrongIds=q.answers.filter(a=>!a.ok).map(a=>a.id);
  el.innerHTML=`<div style="padding:2rem;text-align:center">
    <div class="result-ring ${cls}">${score}점</div>
    <div style="font-size:var(--fs-base);color:var(--slate);margin:8px 0 2px">${totalAll}문항 중 ${corrAll}개 · ${secs}초 · ${q.attempt}번째 응시</div>
    ${st.best?`<div style="font-size:var(--fs-md);color:var(--tealt);font-weight:700;margin-bottom:10px">최고 ${st.best}점</div>`:''}
    ${wrong.length?`<div style="margin:14px 0">
      <div style="font-size:var(--fs-md);font-weight:700;color:var(--slate);margin-bottom:8px">틀린 단어</div>
      <div class="missed-list">${wrong.map(w=>`<span class="missed-chip">${_qzEsc(w)}</span>`).join('')}</div>
    </div>`:'<div style="font-size:var(--fs-lg);font-weight:700;color:var(--okt);margin:14px 0">다 맞혔어요! 🎉</div>'}
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:8px">
      ${wrong.length?`<button class="btn bt" style="padding:11px 22px;border-radius:var(--rpill)" onclick="qzRetryWrong()">🔁 틀린 ${wrong.length}개만 다시</button>`:''}
      <button class="btn bo" style="padding:11px 22px;border-radius:var(--rpill)" onclick="qzAgain()">다시 응시</button>
      <button class="btn bo" style="padding:11px 22px;border-radius:var(--rpill)" onclick="quizState=null;swStuTab('st-home')">홈으로</button>
    </div>
  </div>`;
  if(score>=80){try{showMiniConfetti();}catch(e){}}
}
// 틀린 것만 다시 — 맞힌 만큼 점수에 더한다. 카드 기록은 바꾸지 않는다.
function qzRetryWrong(){
  const q=quizState;if(!q)return;
  const ids=new Set(q.lastWrongIds||[]);
  const cards=q.qs.filter(x=>ids.has(x.card.id)).map(x=>x.card);
  if(!cards.length)return;
  const prevTotal=q.partial?q.baseTotal:q.answers.length;
  const prevCorrect=q.partial?(q.baseCorrect+q.answers.filter(a=>a.ok).length):q.answers.filter(a=>a.ok).length;
  q.partial=true;q.baseTotal=prevTotal;q.baseCorrect=prevCorrect;
  q.pool=cards;q.n=cards.length;q.attempt++;
  _qzBuild();q.t0=Date.now();q.pauses=0;
  renderQuizCard();
}
// 다시 응시 — 100점이었으면 다시 전체 문항으로
function qzAgain(){
  const q=quizState;if(!q)return;
  const set=ppQuizSet(q.sid);
  q.pool=(set&&set.cards&&set.cards.length)?set.cards.slice():q.pool;
  q.partial=false;q.baseTotal=0;q.baseCorrect=0;
  q.n=Math.min(q.cfg.n,q.pool.length);
  q.attempt=(ppQuizStat(q.sid,q.setKey).all||0)+1;
  q.pauses=0;
  _qzBuild();q.t0=Date.now();
  renderQuizCard();
}
// 목표 점수 N회를 채우면 단어 숙제 그날 몫을 완료 처리 ('오늘 20개 학습' 과 둘 중 하나)
async function _quizHwAutoCheck(sid,setKey){
  if(!sid)return;
  const today=ppToday();
  for(const a of (_cache.assignments||[])){
    if(a._deleted||a.sid!==sid)continue;
    const goal=parseInt(a.quizGoal,10);
    if(!(goal>=1&&goal<=100))continue;
    const sc=(a.schedule||[]).find(s=>s.date===today);
    if(!sc||sc.done)continue;
    if(!ppQuizGoalMet(sid,setKey,goal,parseInt(a.quizTimes,10)||1,a.resetAt))continue;
    await completeSchedDay(sid,a.id,today);
    toast('🏁 목표 점수 달성 — 숙제가 저절로 체크됐어요! ✓');
  }
}
// ── 누적 오답 4주 복습 (P4) — 학생 화면 ─────────────────────
// 4지선다, 제한시간 없음. 틀리면 묶음 끝에 다시 넣어 전부 맞혀야 끝난다.
// 묶음이 크면 20개씩 끊어서 이어 한다. 카드 기록(hits·box·due)은 건드리지 않는다.
let wnState=null;
function openWrongNote(sid){
  if(!ppWordAppOn()){swStuTab('st-vocab');return;}   // 앱 단어 학습을 끈 동안은 '다음 테스트 단어' 로
  const set=ppWrongRemain(sid);
  if(!set.remain.length){toast('이번 주 오답 복습을 다 했어요 ✓');return;}
  const chunk=set.remain.slice(0,PP_WN_CHUNK);
  wnState={sid,week:set.week,total:set.cards.length,
    doneWords:(set.done||[]).slice(),
    queue:_vgShuffle(chunk.slice()),chunkN:chunk.length,cleared:0,idx:0,locked:false};
  swStuTab('st-vocab');
  setTimeout(()=>{if(wnState)renderWrongNote();},60);
}
function renderWrongNote(){
  const w=wnState;if(!w)return;
  const el=document.getElementById('st-vocab');if(!el)return;
  if(!w.queue.length){renderWrongNoteDone();return;}
  const card=w.queue[0];
  const opts=(typeof _vgOpts==='function')?_vgOpts(card,'meaning'):[card.meaning||''];
  w.cur={opts,right:opts.indexOf(String(card.meaning||'').trim())};
  const left=w.queue.length;
  el.innerHTML=`<div style="padding:1.25rem">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
      <button class="btn bo bxxs" style="margin-right:auto" onclick="wnQuit()">← 홈</button>
      <span style="font-size:var(--fs-md);color:var(--slate);font-family:var(--fm)">이번 묶음 ${w.cleared}/${w.chunkN} · 남은 ${left}개</span>
    </div>
    <div style="font-size:var(--fs-md);color:var(--slate);text-align:center;margin-bottom:10px">📒 오답 복습 — 전에 틀린 단어예요</div>
    <div style="height:8px;background:var(--divider);border-radius:var(--r-ctl);overflow:hidden;margin-bottom:16px">
      <div style="height:100%;width:${Math.round((w.cleared/Math.max(1,w.chunkN))*100)}%;background:var(--accent);border-radius:var(--r-ctl);transition:width .3s"></div>
    </div>
    <div style="background:var(--tl);border-radius:var(--r-card);padding:22px;text-align:center;margin-bottom:14px">
      <div style="font-size:26px;font-weight:800;color:var(--navy);font-family:var(--fd);cursor:pointer" onclick="speakWord('${String(card.word).replace(/'/g,"\\'")}')">${_vgEsc(card.word)} 🔊</div>
      ${card.pos?`<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:6px;font-family:var(--fm)">${POS_KO[card.pos]||card.pos}</div>`:''}
    </div>
    <div id="wn-opts">${w.cur.opts.map((o,i)=>`<button class="wn-opt" data-i="${i}" onclick="wnAnswer(${i})" style="display:block;width:100%;padding:14px 16px;border:2px solid var(--border);border-radius:var(--r-chip);background:#fff;font-size:var(--fs-lg);font-weight:700;color:var(--navy);font-family:var(--fb);cursor:pointer;text-align:center;margin-bottom:10px">${_vgEsc(o)}</button>`).join('')}</div>
  </div>`;
}
function wnAnswer(i){
  const w=wnState;if(!w||w.locked)return;
  w.locked=true;
  const ok=(i===w.cur.right);
  document.querySelectorAll('#wn-opts .wn-opt').forEach(b=>{
    const bi=parseInt(b.dataset.i,10);
    if(bi===w.cur.right){b.style.borderColor='#10B981';b.style.background='#ECFDF5';}
    else if(bi===i){b.style.borderColor='var(--warn)';b.style.background='#FEF3C7';}
    b.disabled=true;
  });
  if(typeof vgMark==='function')vgMark(ok);
  const card=w.queue[0];
  setTimeout(async()=>{
    w.locked=false;
    if(ok){
      w.queue.shift();w.cleared++;
      if(!w.doneWords.includes(card.word))w.doneWords.push(card.word);
      await _wnSave();
    }else{
      // 틀리면 묶음 끝으로 — 전부 맞혀야 끝난다
      w.queue.push(w.queue.shift());
    }
    if(wnState)renderWrongNote();
  },ok?450:900);
}
// 주당 1행을 갱신(upsert) — 같은 id 라 행이 늘지 않는다
async function _wnSave(){
  const w=wnState;if(!w)return;
  const row={id:ppWrongLogId(w.sid,w.week),sid:w.sid,type:'vocab_wrongnote',
    week:w.week,done:w.doneWords.slice(),total:w.total,date:ppToday()};
  if(!_cache.logs)_cache.logs=[];
  const ci=_cache.logs.findIndex(l=>l&&l.id===row.id);
  if(ci>=0)_cache.logs[ci]=row;else _cache.logs.unshift(row);
  try{await supaUpsert('logs',row.id,row,w.sid);}catch(e){console.warn('오답 복습 저장:',e);}
}
function renderWrongNoteDone(){
  const w=wnState;if(!w)return;
  const el=document.getElementById('st-vocab');if(!el)return;
  const left=ppWrongRemain(w.sid).remain.length;
  el.innerHTML=`<div style="padding:2rem;text-align:center">
    <div style="font-size:46px;margin-bottom:10px">${left?'👏':'🎉'}</div>
    <div style="font-size:var(--fs-xl);font-weight:800;color:var(--navy);margin-bottom:6px">${left?'이번 묶음 끝!':'이번 주 오답 복습 완료!'}</div>
    <div style="font-size:var(--fs-base);color:var(--slate);line-height:1.8;margin-bottom:20px">
      ${w.chunkN}개를 전부 맞혔어요${left?`<br>아직 <b style="color:var(--tealt)">${left}개</b>가 남아 있어요`:'<br>다음 주에 또 만나요'}
    </div>
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
      ${left?`<button class="btn bt" style="padding:12px 26px;border-radius:var(--rpill)" onclick="openWrongNote('${w.sid}')">이어서 ${Math.min(left,PP_WN_CHUNK)}개 더 →</button>`:''}
      <button class="btn bo" style="padding:12px 26px;border-radius:var(--rpill)" onclick="wnQuit()">홈으로</button>
    </div>
  </div>`;
}
function wnQuit(){wnState=null;swStuTab('st-home');}
// ── 복습 게임 (P5) ───────────────────────────────────────────
// 놀이 복습이다. 카드의 hits·misses·box·due·lastSeen 은 어떤 경우에도 건드리지 않는다.
// 한 판이 끝나면 logs 한 줄만 남긴다 (type:'vocab_game'). 체험 모드면 저장 0.
let gmState=null;
let _gmVV=null;
const GM_MATCH_PAIRS=6;           // 6쌍 = 타일 12개
const GM_MATCH_PENALTY=1000;      // 틀리면 +1초
const GM_CRASH_LIVES=3;
const GM_CRASH_DUR0=9000;         // 처음 떨어지는 시간
const GM_CRASH_MIN=3200;          // 아무리 빨라져도 이보다는 느리게
const GM_CRASH_STEP=0.92;         // 맞힐 때마다 ×0.92
function _gmEl(){return document.getElementById('st-vocab');}
// 단어 묶음 — ppQuizSet 우선순위를 그대로 쓴다.
// 오늘 몫을 다 하면 ppQuizSet 이 비니까, 놀이는 전체 단어장으로 받쳐 준다.
function _gmSet(sid){
  const usable=list=>(list||[]).filter(c=>String(c.word||'').trim()&&String(c.meaning||'').trim());
  const set=(typeof ppQuizSet==='function')?ppQuizSet(sid):null;
  if(set){const cs=usable(set.cards);if(cs.length>=3)return {key:set.key,label:set.label,cards:cs};}
  const all=usable(((typeof ppLive==='function')?ppLive(_cache.vocab_cards):(_cache.vocab_cards||[])).filter(c=>c.sid===sid));
  if(all.length>=3)return {key:'mode:all',label:'전체 단어장',cards:all};
  return null;
}
function _gmCards(set){return set.cards.map(c=>({id:c.id,word:String(c.word||''),meaning:String(c.meaning||'')}));}
// 탭을 다시 그릴 때 게임 화면으로 돌아오게
function _gmRender(){
  const g=gmState;if(!g)return;
  if(g.phase==='intro')return renderGameIntro();
  if(g.phase==='done')return renderGameResult();
  if(g.game==='match')return renderMatchBoard();
  if(g.game==='crash')return renderCrashBoard();
}
function _gmLeave(){
  if(!gmState)return;
  _gmStopTimer();_gmVVOff();
  if(gmState.raf){cancelAnimationFrame(gmState.raf);gmState.raf=null;}
  gmState=null;
}
function gmQuit(){_gmLeave();swStuTab('st-home');}
function _gmStopTimer(){if(gmState&&gmState.timer){clearInterval(gmState.timer);gmState.timer=null;}}
// ── 공통 시작 화면 ──
function renderGameIntro(){
  const g=gmState;if(!g)return;const el=_gmEl();if(!el)return;
  const m=PP_GAMES[g.game]||{};
  const b=ppGameBest(g.sid,g.game);
  const how=(g.game==='match')
    ?(g.n+'쌍을 짝지어요 · 틀리면 +1초<br>빠를수록 좋은 기록이에요')
    :('뜻이 떨어져요. 바닥에 닿기 전에 영어로!<br>목숨 '+GM_CRASH_LIVES+'개 · 맞힐 때마다 빨라져요');
  const extra=(g.game==='crash')
    ?('<label style="display:inline-flex;align-items:center;gap:6px;font-size:var(--fs-md);color:var(--slate);margin-bottom:16px;cursor:pointer">'
      +'<input type="checkbox" id="gm-mode-ko" '+(g.mode==='ko'?'checked':'')+' style="width:auto;min-height:0">'
      +' 단어 보고 뜻 입력 (한국어)</label><br>'):'';
  el.innerHTML='<div style="padding:1.5rem;text-align:center">'
    +'<div style="font-size:42px;margin-bottom:8px">'+(m.icon||'🎮')+'</div>'
    +'<div style="font-size:var(--fs-2xl);font-weight:800;color:var(--navy);margin-bottom:4px">'+_qzEsc(m.name||'게임')+'</div>'
    +'<div style="font-size:var(--fs-base);color:var(--slate);margin-bottom:14px">'+_qzEsc(g.label||'')+'</div>'
    +'<div style="background:var(--tl);border-radius:var(--r-chip);padding:14px 16px;margin-bottom:18px;font-size:var(--fs-base);color:var(--tealt);line-height:1.8">'
    +how
    +(b.plays?'<div style="color:var(--slate);margin-top:6px">최고 '+ppGameScoreText(g.game,b.best)+' · '+b.plays+'판</div>':'')
    +'</div>'
    +extra
    +'<button class="btn bt" style="padding:14px 44px;font-size:var(--fs-xl);border-radius:var(--rpill)" onclick="_gmStart()">시작! →</button>'
    +'<div style="margin-top:14px"><button class="btn bo bsm" onclick="gmQuit()">← 홈으로</button></div>'
    +'<div style="margin-top:14px;font-size:var(--fs-sm);color:var(--neutral)">게임 기록은 복습 일정(단어 카드)에 영향을 주지 않아요</div>'
    +'</div>';
}
function _gmStart(){
  const g=gmState;if(!g)return;
  if(g.game==='crash'){const cb=document.getElementById('gm-mode-ko');g.mode=(cb&&cb.checked)?'ko':'en';}
  g.phase='play';g.t0=Date.now();
  if(g.game==='match'){renderMatchBoard();_gmTimer();}
  else _crashBegin();
}
// ── 끝 ──
function _gmEnd(){
  const g=gmState;if(!g)return;
  g.phase='done';
  _gmStopTimer();_gmVVOff();
  if(g.raf){cancelAnimationFrame(g.raf);g.raf=null;}
  // 최고 기록 판정은 저장 '전'에 — 이번 판을 지난 기록과 비교해야 한다
  g.isBest=(typeof ppGameIsBest==='function')?ppGameIsBest(g.sid,g.game,g.score):false;
  g.prevBest=ppGameBest(g.sid,g.game).best;
  renderGameResult();
  _gmSave();
}
async function _gmSave(){
  const g=gmState;if(!g||g.saved)return;
  g.saved=true;
  if(typeof ppSandbox==='function'&&ppSandbox())return;      // 체험 모드면 저장 0
  const row={id:uid(),sid:g.sid,date:ppToday(),type:'vocab_game',
    game:g.game,setKey:g.setKey||'',score:g.score||0,ms:g.ms||0,n:g.n||0,
    at:new Date().toISOString()};
  if(!_cache.logs)_cache.logs=[];
  _cache.logs.unshift(row);
  try{await supaUpsert('logs',row.id,row,g.sid);}catch(e){console.warn('게임 기록 저장:',e);}
}
function renderGameResult(){
  const g=gmState;if(!g)return;const el=_gmEl();if(!el)return;
  const m=PP_GAMES[g.game]||{};
  const mine=ppGameScoreText(g.game,g.score);
  const line=(g.game==='match')
    ?(g.n+'짝 완성 · 벌점 '+g.wrong+'회 (+'+g.wrong+'초)')
    :('맞힌 단어 '+g.hits+'개 · '+Math.round((g.ms||0)/1000)+'초');
  const missed=(g.game==='crash'&&g.missed.length)
    ?('<div style="text-align:left;background:var(--cl);border-radius:var(--r-chip);padding:11px 13px;margin-bottom:16px">'
      +'<div style="font-size:var(--fs-sm);font-weight:700;color:var(--coral);margin-bottom:5px">놓친 단어 '+g.missed.length+'개</div>'
      +g.missed.map(w=>'<div style="font-size:var(--fs-md);color:var(--navy);line-height:1.6">'+_qzEsc(w)+'</div>').join('')
      +'</div>'):'';
  const again=(g.game==='match')?("openGameMatch('"+g.sid+"')"):("openGameCrash('"+g.sid+"')");
  el.innerHTML='<div style="padding:2rem 1.25rem;text-align:center">'
    +'<div style="font-size:42px;margin-bottom:6px">'+(g.isBest?'🏆':(m.icon||'🎮'))+'</div>'
    +'<div style="font-size:30px;font-weight:800;color:var(--navy);font-family:var(--fm)">'+_qzEsc(mine)+'</div>'
    +(g.isBest
      ?'<div style="display:inline-block;margin-top:6px;background:var(--okl);color:var(--okt);font-size:var(--fs-md);font-weight:800;border-radius:var(--rpill);padding:4px 14px">최고 기록!</div>'
      :(g.prevBest!=null?'<div style="font-size:var(--fs-md);color:var(--slate);margin-top:6px">최고 '+ppGameScoreText(g.game,g.prevBest)+'</div>':''))
    +'<div style="font-size:var(--fs-base);color:var(--slate);margin:10px 0 16px">'+_qzEsc(line)+'</div>'
    +missed
    +'<button class="btn bt" style="padding:13px 36px;font-size:var(--fs-lg);border-radius:var(--rpill)" onclick="'+again+'">다시 하기</button>'
    +'<div style="margin-top:14px"><button class="btn bo bsm" onclick="gmQuit()">← 홈으로</button></div>'
    +'</div>';
}
// ── A. 타임어택 매칭 ─────────────────────────────────────────
function openGameMatch(sid){
  if(!ppWordAppOn()){swStuTab('st-vocab');return;}   // 앱 단어 학습을 끈 동안은 '다음 테스트 단어' 로
  const set=_gmSet(sid);
  if(!set){toast('게임에 쓸 단어가 모자라요 (뜻이 있는 단어 3개 이상)');return;}
  const n=Math.min(GM_MATCH_PAIRS,set.cards.length);
  const pick=_vgShuffle(_gmCards(set)).slice(0,n);
  gmState={game:'match',sid:sid,setKey:set.key,label:set.label,n:n,
    pairs:pick,lcol:_vgShuffle(pick.map(c=>c.id)),rcol:_vgShuffle(pick.map(c=>c.id)),
    matched:[],sel:null,wrong:0,penalty:0,t0:0,ms:0,score:0,timer:null,
    phase:'intro',isBest:false,prevBest:null,saved:false};
  swStuTab('st-vocab');
}
function _gmTimer(){
  _gmStopTimer();
  gmState.timer=setInterval(()=>{
    const g=gmState;
    if(!g||g.phase!=='play'){_gmStopTimer();return;}
    const t=document.getElementById('gm-clock');
    if(t)t.textContent=((Date.now()-g.t0+g.penalty)/1000).toFixed(1)+'초';
  },100);
}
function renderMatchBoard(){
  const g=gmState;if(!g)return;const el=_gmEl();if(!el)return;
  const P=id=>g.pairs.find(p=>p.id===id)||{};
  const tile=(id,side)=>{
    const done=g.matched.indexOf(id)>=0;
    const sel=g.sel&&g.sel.id===id&&g.sel.side===side;
    const txt=(side==='l')?P(id).word:P(id).meaning;
    return '<button id="gm-'+side+'-'+id+'" class="gm-tile'+(done?' done':'')+(sel?' sel':'')+(side==='l'?' w':'')+'"'
      +(done?' disabled':'')+' onclick="gmPick(\''+side+'\',\''+id+'\')">'+_qzEsc(txt)+'</button>';
  };
  el.innerHTML='<div style="padding:1.25rem">'
    +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">'
    +'<button class="btn bo bxxs" onclick="gmQuit()">← 그만</button>'
    +(g.wrong?'<span style="font-size:var(--fs-sm);font-weight:700;color:var(--coral)">벌점 +'+g.wrong+'초</span>':'')
    +'<span id="gm-clock" style="margin-left:auto;font-size:var(--fs-lg);font-weight:800;color:var(--navy);font-family:var(--fm)">0.0초</span>'
    +'</div>'
    +'<div style="font-size:var(--fs-md);color:var(--slate);margin-bottom:10px">'+g.matched.length+' / '+g.n+' 짝 · 단어와 뜻을 차례로 누르세요</div>'
    +'<div style="display:flex;gap:8px;align-items:flex-start">'
    +'<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px">'+g.lcol.map(id=>tile(id,'l')).join('')+'</div>'
    +'<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px">'+g.rcol.map(id=>tile(id,'r')).join('')+'</div>'
    +'</div></div>';
}
function gmPick(side,id){
  const g=gmState;if(!g||g.game!=='match'||g.phase!=='play')return;
  if(g.matched.indexOf(id)>=0)return;
  // 같은 쪽을 다시 누르면 고른 것만 바뀐다 (어느 쪽을 먼저 눌러도 된다)
  if(!g.sel||g.sel.side===side){g.sel={side:side,id:id};renderMatchBoard();return;}
  const a=g.sel,b={side:side,id:id};
  g.sel=null;
  if(a.id===b.id){
    g.matched.push(id);
    if(g.matched.length>=g.n){
      g.ms=Date.now()-g.t0;g.score=g.ms+g.penalty;
      _gmEnd();return;
    }
    renderMatchBoard();return;
  }
  g.wrong++;g.penalty+=GM_MATCH_PENALTY;
  renderMatchBoard();
  const flash=[a,b].map(o=>document.getElementById('gm-'+o.side+'-'+o.id)).filter(Boolean);
  flash.forEach(n=>n.classList.add('bad'));
  setTimeout(()=>flash.forEach(n=>n.classList.remove('bad')),380);
}
// ── B. 크래시 ───────────────────────────────────────────────
function openGameCrash(sid){
  if(!ppWordAppOn()){swStuTab('st-vocab');return;}   // 앱 단어 학습을 끈 동안은 '다음 테스트 단어' 로
  const set=_gmSet(sid);
  if(!set){toast('게임에 쓸 단어가 모자라요 (뜻이 있는 단어 3개 이상)');return;}
  gmState={game:'crash',sid:sid,setKey:set.key,label:set.label,mode:'en',
    pool:_gmCards(set),queue:[],cur:null,
    lives:GM_CRASH_LIVES,hits:0,missed:[],n:0,
    dur:GM_CRASH_DUR0,fallT0:0,laneH:200,raf:null,
    t0:0,ms:0,score:0,timer:null,phase:'intro',isBest:false,prevBest:null,saved:false};
  swStuTab('st-vocab');
}
function renderCrashBoard(){
  const g=gmState;if(!g)return;const el=_gmEl();if(!el)return;
  el.innerHTML='<div id="gm-crash">'
    +'<div id="gm-head">'
    +'<button class="btn bo bxxs" onclick="gmQuit()">← 그만</button>'
    +'<div id="gm-hud"></div>'
    +'</div>'
    +'<div id="gm-lane" class="gm-lane"><div id="gm-fall" class="gm-fall"></div></div>'
    +'<div id="gm-foot">'
    +'<input class="recall-input" id="gm-in" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"'
    +' placeholder="'+(g.mode==='ko'?'뜻을 한국어로...':'영어로 입력...')+'"'
    +' onkeydown="if(event.key===\'Enter\'){if(event.isComposing||event.keyCode===229)return;event.preventDefault();crashType();}">'
    +'<div id="gm-msg"></div>'
    +'</div></div>';
}
function _crashBegin(){
  const g=gmState;if(!g)return;
  g.queue=_vgShuffle(g.pool.slice());
  renderCrashBoard();
  _gmVVOn();
  _gmFit();
  const i=document.getElementById('gm-in');if(i)i.focus();   // 시작 버튼을 누른 흐름이라 포커스가 먹는다
  setTimeout(()=>{_gmFit();_crashNext();},60);
}
function _crashNext(){
  const g=gmState;if(!g||g.phase!=='play')return;
  if(!g.queue.length)g.queue=_vgShuffle(g.pool.slice());
  g.cur=g.queue.shift();
  g.dur=Math.max(GM_CRASH_MIN,Math.round(GM_CRASH_DUR0*Math.pow(GM_CRASH_STEP,g.hits)));
  g.fallT0=(typeof performance!=='undefined')?performance.now():Date.now();
  const t=document.getElementById('gm-fall');
  if(t){
    t.textContent=(g.mode==='ko')?g.cur.word:g.cur.meaning;
    t.className='gm-fall'+((g.mode==='ko')?' en':'');
    t.style.transform='translate(-50%,0)';
  }
  _crashHud();
  if(g.raf)cancelAnimationFrame(g.raf);
  g.raf=requestAnimationFrame(_crashFrame);
}
function _crashFrame(){
  const g=gmState;if(!g||g.game!=='crash'||g.phase!=='play')return;
  const t=document.getElementById('gm-fall');
  if(!t){g.raf=null;return;}
  const now=(typeof performance!=='undefined')?performance.now():Date.now();
  const p=Math.min(1,(now-g.fallT0)/Math.max(1,g.dur));
  t.style.transform='translate(-50%,'+Math.round(p*g.laneH)+'px)';
  if(p>=1){g.raf=null;_crashMiss();return;}
  g.raf=requestAnimationFrame(_crashFrame);
}
function _crashMiss(){
  const g=gmState;if(!g)return;
  if(g.raf){cancelAnimationFrame(g.raf);g.raf=null;}
  g.lives--;g.n++;
  if(g.cur)g.missed.push(g.cur.word+' — '+g.cur.meaning);
  const lane=document.getElementById('gm-lane');
  if(lane){lane.classList.add('hit');setTimeout(()=>{const l=document.getElementById('gm-lane');if(l)l.classList.remove('hit');},260);}
  if(g.lives<=0){
    g.ms=Date.now()-g.t0;g.score=g.hits;
    _gmEnd();return;
  }
  _crashFlash('💔 '+(g.cur?g.cur.word:''),false);
  _crashNext();
}
function crashType(){
  const g=gmState;if(!g||g.game!=='crash'||g.phase!=='play'||!g.cur)return;
  const i=document.getElementById('gm-in');if(!i)return;
  const typed=String(i.value||'');
  if(!typed.trim())return;
  let ok=false,near=false;
  if(g.mode==='ko'){
    const r=(typeof kspGrade==='function')?kspGrade(typed,g.cur.meaning):{r:'no'};
    ok=(r.r==='ok');near=(r.r==='near');
  }else{
    const a=_spellNorm(typed),b=_spellNorm(g.cur.word);
    ok=!!a&&a===b;
  }
  if(ok){
    i.value='';g.hits++;g.n++;
    if(g.raf){cancelAnimationFrame(g.raf);g.raf=null;}
    const t=document.getElementById('gm-fall');if(t)t.classList.add('pop');
    _crashFlash('💥 '+g.cur.word,true);
    _crashHud();
    setTimeout(()=>{
      const n=document.getElementById('gm-fall');if(n)n.classList.remove('pop');
      _crashNext();
    },150);
    return;
  }
  // 틀려도 목숨은 줄지 않는다 — 바닥에 닿을 때만 줄어든다
  i.classList.add('bad');
  setTimeout(()=>{const n=document.getElementById('gm-in');if(n)n.classList.remove('bad');},320);
  _crashFlash(near?'거의! 끝말을 고쳐 보세요':'다시!',false);
  i.value='';
}
function _crashHud(){
  const g=gmState;if(!g)return;
  const h=document.getElementById('gm-hud');if(!h)return;
  const live=Math.max(0,g.lives),gone=Math.max(0,GM_CRASH_LIVES-live);
  const hearts=new Array(live+1).join('❤️')+new Array(gone+1).join('🤍');
  h.innerHTML='<span style="font-size:var(--fs-base);letter-spacing:1px">'+hearts+'</span>'
    +'<span style="margin-left:auto;font-size:var(--fs-lg);font-weight:800;color:var(--navy);font-family:var(--fm)">'+g.hits+'개</span>'
    +'<span style="font-size:var(--fs-sm);color:var(--slate)">×'+(GM_CRASH_DUR0/Math.max(1,g.dur)).toFixed(2)+'</span>';
}
function _crashFlash(msg,good){
  const n=document.getElementById('gm-msg');if(!n)return;
  n.textContent=msg;n.style.color=good?'var(--okt)':'var(--coral)';
  if(n._t)clearTimeout(n._t);
  n._t=setTimeout(()=>{const m=document.getElementById('gm-msg');if(m)m.textContent='';},900);
}
// 키보드가 올라와도 떨어지는 칸과 입력칸이 화면에 남게 — 눈에 보이는 높이(visualViewport)에 맞춘다
function _gmFit(){
  const g=gmState;if(!g||g.game!=='crash')return;
  const layer=document.getElementById('gm-crash');if(!layer)return;
  const vv=(typeof window!=='undefined')?window.visualViewport:null;
  const h=Math.round(vv?vv.height:window.innerHeight);
  layer.style.top=Math.round(vv?vv.offsetTop:0)+'px';
  layer.style.height=h+'px';
  const head=document.getElementById('gm-head'),foot=document.getElementById('gm-foot'),lane=document.getElementById('gm-lane');
  if(!lane)return;
  const inner=h-(head?head.offsetHeight:0)-(foot?foot.offsetHeight:0)-16;
  lane.style.height=Math.max(96,inner)+'px';
  const fall=document.getElementById('gm-fall');
  g.laneH=Math.max(50,Math.max(96,inner)-((fall&&fall.offsetHeight)||44)-6);
}
function _gmVVOn(){
  _gmVVOff();
  _gmVV=function(){_gmFit();};
  window.addEventListener('resize',_gmVV);
  if(window.visualViewport){window.visualViewport.addEventListener('resize',_gmVV);window.visualViewport.addEventListener('scroll',_gmVV);}
}
function _gmVVOff(){
  if(!_gmVV)return;
  window.removeEventListener('resize',_gmVV);
  if(window.visualViewport){window.visualViewport.removeEventListener('resize',_gmVV);window.visualViewport.removeEventListener('scroll',_gmVV);}
  _gmVV=null;
}
// ── 홈 '🎮 보너스 · 내 기록' 안의 게임 줄 ──
function stuGameCards(sid){
  if(typeof PP_GAMES==='undefined')return '';
  const row=(key,go)=>{
    const m=PP_GAMES[key],b=ppGameBest(sid,key);
    const rec=b.plays
      ?('최고 '+ppGameScoreText(key,b.best)+'<br><span style="color:var(--neutral)">'+b.plays+'판</span>')
      :'기록 없음';
    return '<button class="gm-row"'+(go?(' onclick="'+go+'"'):' disabled')+'>'
      +'<span style="font-size:var(--fs-2xl)">'+m.icon+'</span>'
      +'<span style="flex:1;min-width:0;text-align:left">'
      +'<span style="display:block;font-size:var(--fs-base);font-weight:700;color:var(--navy)">'+m.name+'</span>'
      +'<span style="display:block;font-size:var(--fs-sm);color:var(--slate)">'+m.tip+'</span>'
      +'</span>'
      +'<span style="font-size:var(--fs-sm);color:'+(b.plays?'var(--tealt)':'var(--neutral)')+';white-space:nowrap;text-align:right;line-height:1.45">'+rec+'</span>'
      +'</button>';
  };
  return '<div style="margin-bottom:10px">'
    +row('match',"openGameMatch('"+sid+"')")
    +row('crash',"openGameCrash('"+sid+"')")
    +row('minute','')
    +'</div>';
}
// ── GAMIFICATION HELPERS ──
// XP는 실제 학습 데이터에서 파생 (수업 10 · 과제 20 · 단어 정답 2 · 마스터 5 · 완독 15 · 원서 10 · 테스트 10)
// 100레벨 커브: xpForLevel(n)=30*(n-1)^1.85 — Lv2=30, Lv13≈2900, Lv100≈147,000 (학습량 대비 과도한 레벨 인플레 방지)
const XP_TIERS=[
  {icon:'🐣',name:'병아리 리더'},{icon:'🌱',name:'새싹 리더'},{icon:'📖',name:'스토리 탐험가'},
  {icon:'🔤',name:'워드 헌터'},{icon:'🚀',name:'리딩 로켓'},{icon:'⭐',name:'스타 리더'},
  {icon:'🏅',name:'북 마스터'},{icon:'🧙',name:'문장 마법사'},{icon:'👑',name:'리딩 킹'},{icon:'🐉',name:'레전드 드래곤'}];
function xpForLevel(n){return n<=1?0:Math.round(30*Math.pow(n-1,1.85));}
function stuXP(sid){
  const les=DB.less().filter(l=>l.sid===sid&&l.att!=='absent').length;
  const asgn=ppLive(_cache.assignments).filter(a=>a.sid===sid&&a.completedAt).length;
  const cards=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid);
  const hits=cards.reduce((t,c)=>t+(c.hits||0),0);
  const mastered=cards.filter(c=>(c.hits||0)>=3).length;
  const readLogs=ppLive(_cache.logs).filter(l=>l.sid===sid&&l.read).length;
  const rds=DB.allRds(sid).filter(r=>r.date).length;
  const tests=DB.tsts().filter(t=>t.sid===sid).length;
  const bossWins=(typeof ppBossWins==='function')?ppBossWins(sid):0;
  return les*10+asgn*20+hits*2+mastered*5+readLogs*15+rds*10+tests*10+bossWins*30;
}
function stuLevelOf(xp){
  let n=1;while(n<100&&xp>=xpForLevel(n+1))n++;
  const cur=xpForLevel(n),nx=n<100?xpForLevel(n+1):null;
  const tier=XP_TIERS[Math.min(9,Math.floor((n-1)/10))];
  return{n,icon:tier.icon,name:tier.name,next:nx!=null?{xp:nx}:null,pct:nx!=null?Math.min(100,Math.round((xp-cur)/(nx-cur)*100)):100};
}
function stuLevelUpCheck(sid){
  // 학부모 화면(또는 선생님의 학부모 미리보기)에서는 아이용 축하 알림을 띄우지 않는다
  try{if(document.getElementById('s-parent')?.classList.contains('active'))return;}catch(e){}
  try{
    const lv=stuLevelOf(stuXP(sid));
    const key='pp_xplvl_'+sid;
    const prev=parseInt(localStorage.getItem(key)||'0');
    if(prev&&lv.n>prev){setTimeout(()=>{launchConfetti();toast('🎉 레벨 업! Lv.'+lv.n+' '+lv.name+' 달성!');},600);}
    localStorage.setItem(key,String(lv.n));
  }catch(e){}
}
// 상단바 '내 단계' 뱃지 — 레벨은 홈 카드 안에만 있어서 잘 안 보였다 (2026-11-08).
// 이름 옆에 항상 두고, 누르면 홈 맨 위 레벨 카드로 간다.
function stuLvBadge(sid){
  const el=document.getElementById('stu-lv-badge');if(!el)return;
  try{
    const lv=stuLevelOf(stuXP(sid));
    el.innerHTML='<span class="lv-ico">'+lv.icon+'</span>'
      +'<span class="lv-n">Lv.'+lv.n+'</span>'
      +'<span class="lv-nm">'+lv.name+'</span>';
    el.style.display='';
    el.title=lv.name+' · Lv.'+lv.n+(lv.next?' · 다음 레벨까지 더 모으기':' · 최고 레벨');
  }catch(e){el.style.display='none';}
}
function stuXpCard(sid,streak){
  const xp=stuXP(sid);
  const lv=stuLevelOf(xp);
  stuLevelUpCheck(sid); // 감지 로직은 공용 함수 — 퀘스트 완료 직후에도 호출됨
  return `<div class="xp-card">
    <div style="display:flex;align-items:center;gap:12px">
      <div class="xp-ava">${lv.icon}</div>
      <div style="flex:1;min-width:0">
        <div style="display:flex;align-items:baseline;gap:7px;flex-wrap:wrap">
          <span style="font-size:var(--fs-lg);font-weight:800">Lv.${lv.n} ${lv.name}</span>
          ${streak>0?`<span class="xp-flame">\uD83D\uDD25 ${streak}일 연속</span>`:''}
        </div>
        <div class="xp-bar"><div class="xp-bar-fill" style="width:${lv.pct}%"></div></div>
        <div style="display:flex;justify-content:space-between;font-size:var(--fs-md);opacity:.85;margin-top:3px">
          <span>\u26A1 ${xp.toLocaleString()} XP</span>
          <span>${lv.next?`다음 레벨까지 ${(lv.next.xp-xp).toLocaleString()} XP`:'최고 레벨!'}</span>
        </div>
      </div>
    </div>
  </div>`;
}
// ── 배지 진열장 (기존 8종 + 보스 승수 배지) ──
function stuBadgeShelf(sid){
  const bs=(typeof getBadges==='function')?getBadges(sid):[];
  if(!bs.length)return '';
  // 100개를 한 격자에 쏟으면 같은 종류가 줄줄이 붙어 단조롭다(원서만 14개).
  // 종류별로 묶어 '지금까지 딴 최고 배지 + 다음 목표'를 한 줄씩 보여 주고,
  // 전체 격자는 펼쳐서 볼 수 있게 둔다. (2026-11-08 디자인 정리)
  const groups={};
  bs.forEach(b=>{
    const pre=String(b.id).replace(/\d+$/,'');
    (groups[pre]=groups[pre]||{icon:b.icon,list:[]}).list.push(b);
  });
  const mineAll=bs.filter(b=>b.unlocked);
  const got=mineAll.length;
  const pctAll=Math.round(got/bs.length*100);
  // 맨 위 — 최근에 딴 배지 셋 (아이 눈에 '내가 가진 것'이 먼저 보이게)
  const latest=mineAll.slice(-3).reverse();
  const topHtml=latest.length
    ?'<div class="bdg-top">'+latest.map((b,i)=>'<span class="bdg-chip'+(i===0?' new':'')+'" title="'+b.name+'">'
        +'<span class="bdg-chip-i">'+b.icon+'</span><span class="bdg-chip-n">'+b.name+'</span></span>').join('')+'</div>'
    :'<div class="bdg-empty">아직 배지가 없어요 — 숙제를 하나 끝내면 첫 배지가 열려요 🙂</div>';
  const rows=Object.values(groups).map(g=>{
    const mine=g.list.filter(x=>x.unlocked);
    const best=mine.length?mine[mine.length-1]:null;
    const next=g.list.find(x=>!x.unlocked);
    const pctN=Math.round(mine.length/g.list.length*100);
    const done=!next;
    return '<div class="bdg-row'+(done?' done':'')+(best?'':' off')+'">'
      +'<span class="bdg-ico'+(best?'':' off')+'">'+g.icon+'</span>'
      +'<span class="bdg-main">'
        +'<span class="bdg-nm">'+(best?best.name:(next?next.name:''))+(best?'':' <span class="bdg-yet">아직</span>')+'</span>'
        +'<span class="bdg-bar"><span style="width:'+pctN+'%"></span></span>'
      +'</span>'
      +'<span class="bdg-n">'+(done?'✓ ':'')+mine.length+'/'+g.list.length+'</span>'
      +(next&&best?'<span class="bdg-next">다음 '+next.name+'</span>':'')
    +'</div>';
  }).join('');
  const grid=bs.slice().sort((a,b)=>(b.unlocked?1:0)-(a.unlocked?1:0))
    .map(b=>'<div class="badge-cell'+(b.unlocked?'':' locked')+'" title="'+b.name+(b.unlocked?' — 획득!':' — 아직')+'">'
      +'<span class="bi">'+(b.unlocked?b.icon:'🔒')+'</span><span class="bn">'+b.name+'</span></div>').join('');
  return '<div class="card bdg-card" style="margin-bottom:14px"><div class="cb" style="padding:15px 18px">'
    +'<div class="bdg-head">'
      +'<span class="bdg-title">🏅 내 배지</span>'
      +'<span class="bdg-count"><b>'+got+'</b> / '+bs.length+'</span></div>'
    +'<div class="bdg-total"><span style="width:'+pctAll+'%"></span></div>'
    +topHtml
    +'<div class="bdg-rows">'+rows+'</div>'
    +'<details class="bdg-fold"><summary>배지 '+bs.length+'개 전부 보기</summary>'
      +'<div class="badge-shelf">'+grid+'</div></details>'
  +'</div></div>';
}
// ── 주간 보스 (보너스 도전 — 필수 숙제 초과분으로만 잡는 엑스트라 마일) ──
function _bossWeekKey(){
  const t=new Date(ppToday()+'T12:00:00');
  const mon=new Date(t);mon.setDate(t.getDate()-((t.getDay()+6)%7));
  return ppYmd(mon);
}
const BOSS_POOL=(()=>{
  const mons=[['🐉','드래곤'],['👹','오우거'],['🗿','골렘'],['🟢','슬라임'],['👻','유령'],
    ['🏴‍☠️','해적'],['🤖','로봇'],['🧙','마법사'],['🦖','티라노'],['🐺','늑대'],
    ['🦈','상어'],['🐙','크라켄'],['⛄','예티'],['🦇','뱀파이어'],['🕷️','거미'],
    ['🧟','좀비'],['🦂','전갈'],['🐍','바실리스크'],['🔥','불의 정령'],['❄️','얼음 정령'],
    ['⚡','번개 정령'],['🌪️','태풍 정령'],['🗡️','기사단장'],['🏰','성주'],['💀','해골왕']];
  // 목표 글은 함수로 들고 있는다 — 그 주에 채울 수 있는 값으로 깎은 뒤 그 숫자로 적어야 한다
  const kinds=[
    {k:'w',lbl:'워드',targets:[120,150,180,220],desc:t=>'이번 주에 단어 '+t+'개를 만나면 쓰러져요'},
    {k:'d',lbl:'개근',targets:[5,6,7],desc:t=>'이번 주 '+t+'일 학습하면 쓰러져요'},
    {k:'m',lbl:'마스터',targets:[10,15,20,25],desc:t=>'이번 주에 단어 '+t+'개를 마스터(3번 정답)하면 쓰러져요'},
    {k:'q',lbl:'퀘스트',targets:[16,18,20,24],desc:t=>'이번 주 퀘스트를 '+t+'개 클리어하면 쓰러져요'}];
  const out=[];let i=0;
  for(const [icon,mon] of mons)for(const kd of kinds){
    const tg=kd.targets[i%kd.targets.length];
    out.push({icon,name:kd.lbl+' '+mon,k:kd.k,target:tg,descFn:kd.desc,desc:kd.desc(tg)});i++;
  }
  return out; // 25종 몬스터 x 4계열 = 100종
})();
// 그 주에 이 학생이 실제로 채울 수 있는 최대값 — 목표는 이것을 넘지 않는다 (2026-11-14).
// 전에는 고정 값([16,18,20,24] 등)을 돌려 써서, 배정 퀘스트가 14개인 주에 목표가 24 로 떴다.
function _bossCap(sid,kind,wk,cards,prog){
  if(kind==='w')return cards.length;                       // 만날 수 있는 카드는 내 카드뿐
  if(kind==='d'){                                          // 남은 날 + 이미 한 날
    const wd=getWeekDays(sid);
    const idx=wd.findIndex(d=>d.isToday);
    return wd.filter(d=>d.done).length+(idx<0?0:(7-idx));
  }
  if(kind==='m')return Math.max(prog,cards.filter(c=>(c.hits||0)<3).length+prog);  // 아직 안 마스터한 수
  // 퀘스트 — 그 주에 배정된 몫(일정형은 그 주 줄 수, 단건은 마감이 그 주인 것)
  const we=(typeof ppShiftDate==='function')?ppShiftDate(wk,6):wk;
  let n=0;
  for(const a of ppLive(_cache.assignments).filter(a=>a.sid===sid&&!a._deleted)){
    const sch=(typeof _hwSchedOf==='function')?_hwSchedOf(a):(a.schedule||[]);
    if((sch||[]).length){n+=sch.filter(x=>x&&x.date>=wk&&x.date<=we).length;continue;}
    const d=(a.due||a.date||'').slice(0,10);
    if(d>=wk&&d<=we)n++;
  }
  return n;
}
function weeklyBossInfo(sid){
  const wk=_bossWeekKey();
  let h=0;for(const ch of (wk+sid))h=(h*31+ch.charCodeAt(0))>>>0;
  // 앱 단어 학습을 끈 동안은 숙제(퀘스트) 보스만 — 단어 만나기·마스터·학습한 날 보스는 채울 길이 없다
  const _pool=ppWordAppOn()?BOSS_POOL:BOSS_POOL.filter(b=>b.k==='q');
  const def=_pool[h%_pool.length];
  const cards=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid);
  let prog=0,go="openVocabStudy('daily')";
  if(def.k==='w')prog=cards.filter(c=>(c.lastSeen||'')>=wk).length;
  else if(def.k==='d'){prog=getWeekDays(sid).filter(d=>d.done).length;go="swStuTab('st-home')";}
  else if(def.k==='m'){
    const mastered=cards.filter(c=>(c.hits||0)>=3).length;
    const bk='pp_bossbase_'+sid+'_'+wk;
    let base=parseInt(localStorage.getItem(bk)||'-1');
    if(base<0){base=mastered;try{localStorage.setItem(bk,String(base));}catch(e){}}
    prog=Math.max(0,mastered-base);go="openVocabStudy('last')";
  }else{
    const asg=ppLive(_cache.assignments).filter(a=>a.sid===sid&&!a._deleted);
    let n=0;
    for(const a of asg){
      if((a.completedAt||'').slice(0,10)>=wk)n++;
      (a.schedule||[]).forEach(sc=>{if(sc.done&&sc.date>=wk)n++;});
    }
    prog=n;go="swStuTab('st-home')";
  }
  let cap=def.target;
  try{cap=_bossCap(sid,def.k,wk,cards,prog);}catch(e){}
  const target=Math.max(1,Math.min(def.target,cap||1));
  const desc=(typeof def.descFn==='function')?def.descFn(target):def.desc;
  return{icon:def.icon,name:def.name,desc,target,prog,go,week:wk,done:prog>=target};
}
// 접힌 '보너스 · 내 기록' 줄에 적는 진행 — 첫 화면에서 보상이 넷이 되지 않게 (2026-11-14)
function stuBossLine(sid){
  try{const b=weeklyBossInfo(sid);
    return '<span class="bonus-boss">👑 주간 보스 '+Math.min(b.prog,b.target)+'/'+b.target+(b.done?' ✓':'')+'</span>';
  }catch(e){return '';}
}
function stuBossCard(sid){
  const b=weeklyBossInfo(sid);
  const hit=Math.min(b.prog,b.target);          // 지금까지 깎은 양
  const hp=Math.max(0,b.target-hit);            // 남은 체력
  const pct=Math.round(hit/b.target*100);       // 바는 '깎은 만큼' 차오른다
  if(b.done){
    try{
      // 승리 기록은 logs 에 남긴다 — 학생이 students 행 전체를 덮어쓰지 않게 (2026-11-08).
      // 옛 기록(students.bossWinWeeks)도 함께 보아 중복 토스트·중복 카운트를 막는다.
      const stu=DB.stus().find(x=>x.id===sid);
      const wonWeeks=[...(((stu&&stu.bossWinWeeks)||[])),...ppBossWeeks(sid)];
      if(!wonWeeks.includes(b.week)){
        const row={id:uid(),sid,type:'boss_win',week:b.week,name:b.name,date:ppToday()};
        if(!_cache.logs)_cache.logs=[];
        _cache.logs.push(row);
        setTimeout(()=>{launchConfetti();toast('👑 주간 보스 '+b.name+' 클리어! 보너스 XP +30');},900);
        (async()=>{try{await supaUpsert('logs',row.id,row,sid);}catch(e){console.warn('보스 기록 저장 실패:',e);}})();
      }
    }catch(e){}
  }
  return `<div class="boss-card${b.done?' win':''}"${b.done?'':` onclick="${b.go}"`}>
    <span class="boss-ava">${b.done?'💥':b.icon}</span>
    <div style="flex:1;min-width:0">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap">
        <span style="font-size:var(--fs-base);font-weight:800;color:var(--navy)">👑 주간 보스 · ${b.name}</span>
        <span style="font-size:var(--fs-md);font-weight:700;color:var(--slate);background:var(--cream2);border-radius:var(--r-ctl);padding:1px 7px;white-space:nowrap">보너스 도전 · 숙제 아님</span>
      </div>
      ${b.done?`<div style="font-size:var(--fs-md);font-weight:800;color:var(--okt);margin-top:3px">🏆 클리어! 보너스 XP +30 — 다음 주 월요일에 새 보스가 나타나요</div>`
        :`<div style="font-size:var(--fs-md);color:var(--slate);margin-top:2px">${b.desc}</div>
      <div class="boss-hp"><div class="boss-hp-fill" style="width:${pct}%"></div></div>
      <div style="font-size:var(--fs-md);color:var(--slate);margin-top:3px">${hit?`${hit} / ${b.target} 깎았어요 — 체력 ${hp} 남음`:`아직 안 건드렸어요 — 단어를 만나면 체력이 깎여요 (${b.target} 남음)`}</div>`}
    </div>
  </div>`;
}
function launchConfetti(){
  const colors=['#1B5E4A','#F59E0B','#ffd700','#7c3aed','#10b981'];
  for(let i=0;i<40;i++){
    const el=document.createElement('div');
    el.className='confetti-piece';
    el.style.cssText=`left:${Math.random()*100}vw;background:${colors[i%colors.length]};border-radius:${Math.random()>.5?'50%':'2px'};animation-duration:${1.5+Math.random()}s;animation-delay:${Math.random()*.5}s;width:${6+Math.random()*8}px;height:${6+Math.random()*8}px;`;
    document.body.appendChild(el);
    setTimeout(()=>el.remove(),3000);
  }
}

// ── 완료 도장 쾅 + '오늘 몫 전부 완료' 판정 (매 체크=도장, 콘페티=전부 완료의 특별 이벤트) ──
function ppStampPop(){
  const old=document.getElementById('pp-stamp-pop');if(old)old.remove();
  const el=document.createElement('div');el.id='pp-stamp-pop';
  el.innerHTML='<div class="pp-stamp-ink">참 잘했어요</div><div class="pp-stamp-xp">+20 XP</div>';
  document.body.appendChild(el);
  setTimeout(()=>el.remove(),1000);
}
function ppTodayAllDone(sid){
  const t=ppToday();let n=0;
  for(const a of (_cache.assignments||[])){
    if(a.sid!==sid||a._deleted)continue;
    if((a.schedule||[]).length){const sc=_hwSchedOf(a).find(x=>x.date===t);if(sc){n++;if(!sc.done)return false;}}
    else if((a.due||a.date)===t){n++;if(!a.completedAt)return false;}
  }
  return n>0;
}
function showMiniConfetti(){
  const colors=['#1B5E4A','#F59E0B','#7FD4E2','#FFD700','#14304A'];
  const container=document.createElement('div');
  container.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:9999;overflow:hidden';
  for(let i=0;i<30;i++){
    const c=document.createElement('div');
    const color=colors[Math.floor(Math.random()*colors.length)];
    const x=Math.random()*100;
    const delay=Math.random()*0.5;
    const size=Math.random()*8+6;
    c.style.cssText=`position:absolute;left:${x}%;top:-20px;width:${size}px;height:${size}px;background:${color};border-radius:${Math.random()>0.5?'50%':'2px'};animation:confettiFall ${1+Math.random()}s ${delay}s ease-in forwards`;
    container.appendChild(c);
  }
  document.body.appendChild(container);
  setTimeout(()=>container.remove(),2000);
}
// ── 도장·연속 학습은 '숙제 날짜' 기준 (2026-11-07 원장 지시) ──
// 금요일에 토요일 몫을 미리 해도 토요일 칸에 도장이 찍힌다. 그래서 연속 기록도
// '누른 날'(pp_streak_ 의 lastDate)이 아니라 도장 이력(pp_stamps_)에서 거꾸로 센다.
function _ppStampSet(sid){
  try{return new Set(JSON.parse(localStorage.getItem('pp_stamps_'+sid)||'[]'));}catch(e){return new Set();}
}
function getStreak(sid){
  const today=ppToday();
  const set=_ppStampSet(sid);
  const d=new Date(today+'T12:00:00');
  if(!set.has(today))d.setDate(d.getDate()-1);   // 오늘 아직 안 했으면 어제까지의 연속
  let n=0,shield=false,guard=0;
  while(guard++<400){
    const ds=ppYmd(d);
    if(set.has(ds)){n++;d.setDate(d.getDate()-1);continue;}
    // 스트릭 보호권: 하루 빠졌어도 불꽃은 한 번 지켜 준다 — 좌절로 이탈하지 않게
    if(!shield&&n>0){shield=true;d.setDate(d.getDate()-1);continue;}
    break;
  }
  return n;
}
function updateStreak(sid,forDate){
  const today=ppToday();
  const day=forDate||today;                       // 숙제 날짜(없으면 오늘)
  // 학습 도장 이력 (주간 목표·요일 도장·연속 학습용, 최근 60일)
  let added=false;
  try{
    const sk='pp_stamps_'+sid;
    const st=JSON.parse(localStorage.getItem(sk)||'[]');
    if(!st.includes(day)){st.push(day);st.sort();localStorage.setItem(sk,JSON.stringify(st.slice(-60)));added=true;}
  }catch(e){}
  // 불꽃 안내는 오늘 몫을 해서 연속이 이어진 때만 — 미리 해 둔 날에 띄우면 날짜가 어긋나 보인다
  if(added&&day===today&&getStreak(sid)>1&&!_ppStampSet(sid).has(ppShiftDate(today,-1))){
    setTimeout(()=>toast('🛡 스트릭 보호권 사용! 불꽃이 지켜졌어요'),400);
  }
  // pp_streak_ 는 옛 기록 호환용으로만 남긴다 (연속 수는 도장 이력에서 센다)
  try{
    const key='pp_streak_'+sid;
    const data=JSON.parse(localStorage.getItem(key)||'{"count":0,"lastDate":""}');
    if(day>(data.lastDate||'')&&day<=today){data.lastDate=day;data.count=getStreak(sid);localStorage.setItem(key,JSON.stringify(data));}
  }catch(e){}
}
function getWeeklyStats(sid){
  const today=new Date(ppToday()+'T12:00:00');          // UTC 보정 (ppToday 기준)
  const weekStart=new Date(today);weekStart.setDate(today.getDate()-today.getDay());
  const wStr=ppYmd(weekStart);
  const wa=ppLive(_cache.assignments).filter(a=>a.sid===sid&&(a.date||'')>=wStr);
  const done=wa.filter(a=>a.completedAt).length;
  return{total:wa.length,done,pct:wa.length?Math.round(done/wa.length*100):0};
}
// 이번 주 요일별 학습 여부 (과제 완료일 기준) — 주간 연속 학습 7원형
function getWeekDays(sid){
  // 날짜는 로컬 기준으로만 — toISOString 은 UTC 라 한국 오전 9시 전에는 어제가 나와
  // 도장이 하루 밀려 찍힌 것처럼 보였다 (ppToday·ppYmd 로 통일)
  const todayStr=ppToday();
  const today=new Date(todayStr+'T12:00:00');
  const weekStart=new Date(today);weekStart.setDate(today.getDate()-today.getDay());
  // 요일 점도 '숙제 날짜' 기준 — 미리 한 숙제가 누른 날에 찍히지 않게 (2026-11-07)
  const doneDates=new Set();
  ppLive(_cache.assignments).forEach(a=>{
    if(a.sid!==sid)return;
    // 수업으로 처리된 몫(doneBy:'lesson')은 학생이 한 게 아니라 요일 점에도 넣지 않는다
    if((a.schedule||[]).length){(a.schedule||[]).forEach(s2=>{if(s2&&s2.done&&s2.date&&s2.doneBy!=='lesson')doneDates.add(s2.date);});return;}
    if(a.completedAt)doneDates.add((a.due||a.date||'').slice(0,10));
  });
  try{JSON.parse(localStorage.getItem('pp_stamps_'+sid)||'[]').forEach(d=>doneDates.add(d));}catch(e){} // 단어 학습 도장도 포함
  const DAYS=['일','월','화','수','목','금','토'];
  const out=[];
  for(let i=0;i<7;i++){
    const d=new Date(weekStart);d.setDate(weekStart.getDate()+i);
    const ds=ppYmd(d);
    out.push({label:DAYS[i],done:doneDates.has(ds),isToday:ds===todayStr});
  }
  return out;
}
// 앱 단어 학습 연동 숙제(vocabAuto) 자동 체크 — 오늘 단어 20개를 채우면 오늘 몫이 스스로 완료됨
async function _vocabHwAutoCheck(sid){
  if(!sid)return;
  const today=ppToday();
  const n=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid&&ppStudiedToday(c,today)).length;
  if(n<20)return;
  for(const a of (_cache.assignments||[])){
    if(a._deleted||a.sid!==sid||!a.vocabAuto)continue;
    const sc=(a.schedule||[]).find(s=>s.date===today);
    if(sc&&!sc.done){
      await completeSchedDay(sid,a.id,today);
      toast('📚 오늘 단어 20개 완료 — 숙제가 저절로 체크됐어요! ✓');
    }
  }
}
// ── 숙제 도장 챌린지 카드 (누적 도장 — 하루 빠져도 리셋 없음) ──
function hwChallengeCardHtml(sid){
  const stu=DB.stus().find(s=>s.id===sid);
  const p=(typeof hwChallengeProgress==='function')?hwChallengeProgress(stu):null;
  if(!p)return '';
  // 도장 1개 = 그날 숙제를 전부 한 날 (2026-11-08부터 — 절반 기준은 없어졌다)
  const roundStamps=p.stamps.slice(Math.max(0,p.stamps.length-p.count));
  const cells=[];
  for(let i=1;i<=p.goal;i++){
    const filled=i<=p.count;
    const isGift=i===p.goal;
    cells.push(`<div title="${filled?(roundStamps[i-1]||'')+' · 숙제 전부 완료':''}" style="aspect-ratio:1;border-radius:var(--r-card);display:flex;align-items:center;justify-content:center;font-size:${filled?'20px':'12px'};${filled?'background:#FDE68A;border:1.5px solid #D97706':'background:var(--cream2);border:1.5px dashed var(--border);color:var(--neutral);font-weight:700'}">${filled?(isGift?'🎁':'⭐'):(isGift?'🎁':i)}</div>`);
  }
  const today=ppToday();
  const ts=hwDayStatus(sid,today);
  let statusHtml;
  // 받을 선물이 있으면 먼저 알림 — 도장판은 이미 다음 판으로 넘어가 있음
  const giftBanner=p.pendingGifts>0
    ?`<div style="font-size:var(--fs-base);font-weight:800;color:var(--warnt);background:#FEF3C7;border:1.5px solid var(--warn);border-radius:var(--r-card);padding:8px 10px;margin-bottom:10px">🎉 도장판 ${p.rounds}개 완성! 선생님께 <b>${p.reward}</b>${p.pendingGifts>1?` ${p.pendingGifts}개`:''} 받으세요 🎁</div>`
    :'';
  if(p.todayStamp){
    statusHtml=`<div style="font-size:var(--fs-base);font-weight:700;color:var(--okt)">오늘 숙제 전부 완료! ⭐ ${p.goal-p.count}개 남았어요 — 내일도 화이팅!</div>`;
  }else if(ts.total>0){
    const need=ts.total-ts.done;          // 전부 끝내야 도장 1개
    statusHtml=`<div style="font-size:var(--fs-base);font-weight:700;color:var(--warnt)">숙제 ${need}개만 더 하면 도장 쾅! ⭐ (${ts.done}/${ts.total})</div>`;
  }else{
    statusHtml=`<div style="font-size:var(--fs-md);color:var(--slate)">오늘은 할 숙제가 없어요 😊</div>`;
  }
  return `<div class="card hwch-card" id="stu-hwch-card" style="margin-bottom:14px"><div class="cb" style="padding:14px 16px">
    ${giftBanner}
    <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:4px">
      <span style="font-size:var(--fs-lg);font-weight:800;color:var(--navy)">🎁 도장 챌린지 <span style="font-size:var(--fs-sm);color:var(--slate);font-weight:600">${p.roundNo}번째 판</span></span>
      <span style="font-size:var(--fs-lg);font-weight:900;color:var(--warnt);font-family:var(--fd)">${p.count} <span style="font-size:var(--fs-sm);color:var(--slate);font-weight:600">/ ${p.goal}</span></span>
    </div>
    <div style="font-size:var(--fs-sm);color:var(--slate);margin-bottom:10px">그날 숙제를 <b>전부</b> 하면 도장 ⭐ 1개 · ${p.goal}개 모으면 <b>${p.reward}</b> 🎁</div>
    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:10px">${cells.join('')}</div>
    ${statusHtml}
  </div></div>`;
}
// 체크 직후 도장 카드 제자리 갱신 + 도장/달성 순간 축하 (전체 재렌더 없이)
function _hwChRefresh(sid){
  const card=document.getElementById('stu-hwch-card');if(!card)return;
  const stu=DB.stus().find(s=>s.id===sid);
  const p=(typeof hwChallengeProgress==='function')?hwChallengeProgress(stu):null;
  if(!p)return;
  const prev=window._hwChPrev??p.total;
  const wrap=document.createElement('div');wrap.innerHTML=hwChallengeCardHtml(sid);
  card.replaceWith(wrap.firstElementChild);
  if(p.total>prev){
    if(p.count===0&&p.rounds>0){ // 방금 찍은 도장으로 판이 꽉 참 → 다음 판 자동 오픈
      setTimeout(()=>{showMiniConfetti();setTimeout(showMiniConfetti,500);setTimeout(showMiniConfetti,1000);},250);
      toast(`🎉 도장판 완성!! ${p.reward} 받으세요 🎁 — ${p.roundNo}번째 판이 열렸어요`);
      if(typeof _stuShowNotify==='function'&&typeof Notification!=='undefined'&&Notification.permission==='granted')
        _stuShowNotify(`🎉 도장판 완성!`,`도장 ${p.goal}개를 다 모았어요! 선생님께 ${p.reward} 받으세요 🎁`);
    }else{
      toast(`⭐ 도장 획득! (${p.count}/${p.goal})`);
    }
  }
  window._hwChPrev=p.total;
}
// 홈 숙제 헤더 카운터·요일 점을 제자리에서 갱신 (전체 재렌더 없이 — 리스트가 접히지 않게)
function _wkBump(delta){
  const c=window._wkCnt;if(!c)return;
  c.done=Math.max(0,c.done+delta);
  const h=document.getElementById('wk-head-cnt');if(h)h.textContent=c.done+' / '+c.total+' 클리어';
  const qb=document.getElementById('quest-bar-fill');if(qb&&c.total)qb.style.width=Math.round(c.done/c.total*100)+'%';
  const dot=document.getElementById('wk-dot-'+c.date);
  if(dot&&!dot.classList.contains('overdue')){
    const p=Math.max(0,c.total-c.done);
    dot.textContent=p?(p+'개'):'✓';     // 오늘 칸은 'n개' 로 적는다 (주간 띠와 같은 말)
    dot.classList.toggle('done',p===0);
  }
}
async function completeAssignment(sid,asgnId){
  if(typeof ppBlockWrite==='function'&&ppBlockWrite())return;   // 서버 제한 중 — 체크가 됐다 사라지지 않게 처음부터 막는다
  const a=(_cache.assignments||[]).find(x=>x.id===asgnId);if(!a)return;
  if(a.completedAt)return; // 더블클릭·중복 호출 가드
  a.completedAt=new Date().toISOString();a.completedBy='student';
  // 카드 즉시 .done — 리스트는 그대로 (접힘·스크롤 이동 없음)
  const card=document.getElementById('hw-card-'+asgnId);
  if(card){
    card.classList.add('done');
    const cb=card.querySelector('.hw-checkbox');
    if(cb){cb.classList.add('checked');cb.textContent='✓';cb.setAttribute('onclick',`uncompleteAssignment('${sid}','${asgnId}')`);cb.title='클릭: 완료 취소';}
    _wkBump(1);
  }
  let _asgOk=false;
  try{ _asgOk=await supaUpsert('assignments',asgnId,a,sid); }catch(e){ _asgOk=false; }
  // 저장되지 않았으면(서버 제한) 체크를 되돌린다 — 됐다가 사라지는 일이 없게
  if(_asgOk===false&&typeof ppLimited==='function'&&ppLimited()){
    delete a.completedAt;delete a.completedBy;
    try{toast(ppLimitSaveMsg());}catch(e2){}
    renderStudentHome(sid);return;
  }
  updateStreak(sid,(a.due||a.date||'').slice(0,10)||ppToday());   // 도장은 숙제 날짜에
  checkNewBadges(currentStudentSid);
  _hwChRefresh(sid); // 도장 챌린지 갱신 (도장·달성 축하 포함)
  ppStampPop();stuLevelUpCheck(sid);if(ppTodayAllDone(sid))setTimeout(()=>showMiniConfetti(),500);
  if(!card){renderStudentHome(sid);return;} // 단어장·워크시트 등 홈 밖에서 완료된 경우만 전체 갱신
  const anyLeft=(_cache.assignments||[]).filter(x=>x.sid===sid&&!hwFinished(x));
  if(!anyLeft.length)setTimeout(()=>renderStudentHome(sid),900); // 전부 끝 → 축하 화면
}

async function uncompleteAssignment(sid,asgnId){
  if(typeof ppBlockWrite==='function'&&ppBlockWrite())return;
  const a=(_cache.assignments||[]).find(x=>x.id===asgnId);if(!a||!a.completedAt)return;
  askConfirm('완료 취소','이 숙제의 완료 표시를 취소할까요?\n(실수로 체크했을 때 되돌리는 기능이에요)','되돌리기','bd',async()=>{
    delete a.completedAt;
    await supaUpsert('assignments',asgnId,a,sid);
    renderStudentHome(sid);
    toast('완료 표시를 취소했습니다');
  });
}
// 매일 스케줄 숙제(클래스5·반복)의 오늘 몫 체크 — 그 날짜 항목에 done 표시 (선생님 캘린더 ✓와 같은 데이터)
async function completeSchedDay(sid,asgnId,ds){
  if(typeof ppBlockWrite==='function'&&ppBlockWrite())return;
  const a=(_cache.assignments||[]).find(x=>x.id===asgnId);if(!a)return;
  if(a.wb){toast('단어장은 다음 수업 단어 테스트를 보면 체크돼요');return;}   // 학생은 체크하지 못한다
  // 자동 진행 재배치 + 교재형 단원 맞춤을 반영한 뒤 체크 (선생님 앱과 같은 규칙)
  if(typeof ppApplyUnitSync==='function')ppApplyUnitSync(a);   // 교재형: 직전 일정 한 벌을 남기고 단원만 맞춤
  const reb=(typeof recurRebase==='function')?recurRebase(a):null;
  if(reb)a.schedule=reb;
  const sc=(a.schedule||[]).find(s=>s.date===ds);if(!sc||sc.done)return;
  sc.done=true;sc.doneBy='student';sc.doneAt=new Date().toISOString();
  const card=document.getElementById('sch-card-'+asgnId+'-'+ds);
  if(card){
    card.classList.add('done');
    const cb=card.querySelector('.hw-checkbox');
    if(cb){cb.classList.add('checked');cb.textContent='✓';cb.setAttribute('onclick',`uncompleteSchedDay('${sid}','${asgnId}','${ds}')`);cb.title='클릭: 완료 취소';}
    _wkBump(1);
  }
  let _schOk=false;
  try{ _schOk=await supaUpsert('assignments',asgnId,a,sid); }
  catch(e){_schOk=false;console.error('completeSchedDay:',e);}
  if(_schOk===false&&typeof ppLimited==='function'&&ppLimited()){
    delete sc.done;delete sc.doneBy;delete sc.doneAt;
    try{toast(ppLimitSaveMsg());}catch(e2){}
    renderStudentHome(sid);return;
  }
  if(_schOk===false)toast('저장 실패 — 네트워크를 확인해 주세요');
  // 학습 도장·스트릭에도 반영 — 누른 날이 아니라 '그 숙제 날짜'에 (2026-11-07)
  updateStreak(sid,ds);
  _hwChRefresh(sid); // 도장 챌린지 갱신 (도장·달성 축하 포함)
  ppStampPop();stuLevelUpCheck(sid);if(ppTodayAllDone(sid))setTimeout(()=>showMiniConfetti(),500);
  // 카드만 고치면 위쪽 인사말("오늘 할 일 N개")·"남은 퀘스트 N개"·주간 보스가 옛 숫자로 남는다.
  // 같은 화면을 다시 그리되 보던 자리는 지킨다.
  _stuRerenderHome(sid);
}
// 학생 홈 다시 그리기 — 스크롤 위치를 지킨다 (체크 한 번에 화면이 위로 튀지 않게)
function _stuRerenderHome(sid){
  try{
    const y=window.scrollY;
    const pane=document.getElementById('st-home');
    if(!pane||pane.style.display==='none')return;
    renderStudentHome(sid);
    requestAnimationFrame(()=>window.scrollTo(0,y));
  }catch(e){console.warn('홈 다시 그리기 실패:',e);}
}
async function uncompleteSchedDay(sid,asgnId,ds){
  if(typeof ppBlockWrite==='function'&&ppBlockWrite())return;
  const a=(_cache.assignments||[]).find(x=>x.id===asgnId);if(!a)return;
  const sc=(a.schedule||[]).find(s=>s.date===ds);if(!sc||!sc.done)return;
  askConfirm('완료 취소','오늘 몫의 완료 표시를 취소할까요?','되돌리기','bd',async()=>{
    delete sc.done;delete sc.doneBy;delete sc.doneAt;
    await supaUpsert('assignments',asgnId,a,sid);
    renderStudentHome(sid);
    toast('완료 표시를 취소했습니다');
  });
}

// ── 숙제 알림(서버 푸시) 토글 ──
// 기존 로컬 알림은 앱이 열려 있어야만 떴다. 이쪽은 서버가 보내므로 앱을 닫아도 온다.
async function stuPushToggle(sid){
  // ⚠️ await 보다 **먼저** 처리한다. Safari(특히 iOS)는 권한 요청이 사용자 클릭과 같은 흐름에
  // 있어야 팝업을 띄운다 — 상태 조회를 기다린 뒤 요청하면 제스처가 만료돼 조용히 거절된다.
  const sync=(typeof ppPushStateSync==='function')?ppPushStateSync():{on:false,perm:'default'};
  if(sync.perm==='denied'){ // 이 상태에선 requestPermission이 팝업 없이 바로 거절된다 — 해제 방법을 보여준다
    _stuPushRow(sid);
    toast('먼저 아래 방법으로 차단을 풀어 주세요');
    const h=document.getElementById('stu-push-help');
    if(h&&h.scrollIntoView)h.scrollIntoView({behavior:'smooth',block:'center'});
    return;
  }
  // 아직 안 켜진 상태면 권한 요청을 지금(제스처 안에서) 시작해 둔다
  const permReq=(!sync.on&&sync.perm!=='granted'&&typeof Notification!=='undefined')
    ?Notification.requestPermission():null;
  const st=await ppPushState();
  if(st.on&&!permReq){
    await ppPushDisable();
    toast('숙제 알림을 껐어요');
    _stuPushRow(sid);
    return;
  }
  const stu=DB.stus().find(x=>x.id===sid);
  const ok=await ppPushEnable(sid,(stu&&stu.name)||'','student',permReq);
  if(ok){
    toast('숙제 알림을 켰어요 🔔 남은 숙제가 있는 날 저녁에 알려줄게요');
    try{(await navigator.serviceWorker.ready).showNotification('알림이 켜졌어요! 🔔',
      {body:'숙제가 남은 날 저녁에 알려줄게요 — 하나씩 체크하면 도장이 쌓여요!',icon:'icons/icon-192.png?v=3',tag:'pp-hw'});}catch(e){}
  }
  _stuPushRow(sid);
}
// 알림 줄 상태 채우기 (구독 여부는 비동기로만 알 수 있어 렌더 후 갱신)
async function _stuPushRow(sid){
  const row=document.getElementById('stu-push-row');if(!row)return;
  const st=await ppPushState();
  // 차단 상태면 '그 다음에 뭘 하라는 건지'가 보이게 기기별 해제 방법을 펼쳐 둔다
  const help=document.getElementById('stu-push-help');
  if(help)help.innerHTML=(st.perm==='denied'&&typeof ppPushBlockedHtml==='function')?ppPushBlockedHtml():'';
  const d=row.querySelector('.stu-push-d'),b=row.querySelector('.stu-push-b');
  if(!d||!b)return;
  if(st.on){
    d.textContent='켜짐 — 숙제가 남은 날 저녁에 알려줘요';
    b.textContent='끄기';b.className='btn bo bsm stu-push-b';
    row.classList.add('on');
  }else if(st.perm==='denied'){
    d.textContent='차단돼 있어요 — 아래 방법으로 풀어 주세요';
    b.textContent='다시 시도';b.className='btn bo bsm stu-push-b';
    row.classList.remove('on');
  }else{
    d.textContent='앱을 닫아도 숙제를 알려줘요';
    b.textContent='켜기';b.className='btn bt bsm stu-push-b';
    row.classList.remove('on');
  }
}
// ── 매일 학습 알림 (로컬 리마인더) ──
// 브라우저·PWA가 열려 있을 때(또는 지원 기기의 백그라운드) 정해진 시각에 단어 학습을 알려줌.
// 앱이 완전히 꺼진 상태의 푸시는 별도 서버가 필요 — 지금은 로컬 알림.
function _stuNotifyKey(sid){return 'pp_notify_'+sid;}
function stuNotifyState(sid){try{return JSON.parse(localStorage.getItem(_stuNotifyKey(sid))||'{}');}catch(e){return{};}}
function _stuNotifySave(sid,s){localStorage.setItem(_stuNotifyKey(sid),JSON.stringify(s));}
async function toggleStuNotify(sid){
  const s=stuNotifyState(sid);
  if(s.on){_stuNotifySave(sid,{...s,on:false});toast('학습 알림을 껐어요');renderStudentHome(sid);return;}
  if(typeof Notification==='undefined'){toast('이 기기는 알림을 지원하지 않아요');return;}
  let perm=Notification.permission;
  if(perm!=='granted')perm=await Notification.requestPermission();
  if(perm!=='granted'){toast('알림이 차단되어 있어요 — 브라우저·기기 설정에서 허용해 주세요');return;}
  const time=s.time||'17:00';
  _stuNotifySave(sid,{on:true,time});
  _stuShowNotify('알림이 켜졌어요! 🔔','매일 '+time+'에 단어 학습을 알려줄게요 🦉');
  toast('매일 '+time+' 학습 알림을 켰어요');
  renderStudentHome(sid);ensureStuReminderLoop(sid);
}
function setStuNotifyTime(sid,v){if(!v)return;const s=stuNotifyState(sid);_stuNotifySave(sid,{...s,time:v});if(s.on)toast('알림 시간을 '+v+'로 바꿨어요');}
function _stuShowNotify(title,body){
  try{
    if(navigator.serviceWorker&&navigator.serviceWorker.ready){
      navigator.serviceWorker.ready.then(reg=>reg.showNotification(title,{body,icon:'icons/icon-192.png?v=3',badge:'icons/icon-192.png?v=3',tag:'pp-daily-study',data:{url:location.origin+location.pathname}})).catch(()=>{try{new Notification(title,{body});}catch(e){}});
    }else new Notification(title,{body});
  }catch(e){}
}
function _todayVocabDone(sid){
  const t=ppToday();
  if((_cache.vocab_cards||[]).some(c=>c.sid===sid&&ppStudiedToday(c,t)))return true;
  try{return JSON.parse(localStorage.getItem('pp_stamps_'+sid)||'[]').includes(t);}catch(e){return false;}
}
let _stuReminderTimer=null;
function ensureStuReminderLoop(sid){
  if(_stuReminderTimer)clearInterval(_stuReminderTimer);
  _stuReminderTimer=null;
  if(!ppWordAppOn())return;     // 앱 단어 학습을 끈 동안은 켜 둔 학습 알림도 울리지 않는다
  _stuReminderTimer=setInterval(()=>_stuReminderTick(sid),60000);
  _stuReminderTick(sid);
}
function _stuReminderTick(sid){
  const s=stuNotifyState(sid);
  if(!ppWordAppOn())return;
  if(!s.on||typeof Notification==='undefined'||Notification.permission!=='granted')return;
  const now=new Date();const t=ppToday();   // UTC 보정 — 오전 9시 전에 어제로 찍혀 알림이 두 번 가던 문제
  const [hh,mm]=(s.time||'17:00').split(':').map(Number);
  if(now.getHours()*60+now.getMinutes()<hh*60+mm)return;
  if(s.lastNotified===t)return;
  _stuNotifySave(sid,{...s,lastNotified:t});
  if(_todayVocabDone(sid))return; // 이미 오늘 학습했으면 조용히 넘어감
  _stuShowNotify('오늘의 단어 학습 시간! 🦉','20개만 복습하고 불꽃을 지켜요 🔥');
}

// ── STUDENT HOME TAB ──
let homeAsgnAudioBlob=null,homeAsgnCurrentId='';
function showStatDetail(sid,type){
  let title='',rows='';
  // 'assign'(완료한 숙제) 창은 학생 화면에서 뺐다 (2026-11-09 원장 결정).
  // 부르는 곳이 없어졌지만, 옛 화면이 남아 눌러도 아무 일이 없게 여기서 막는다.
  if(type==='assign')return;
  if(type==='vocab'){
    const allCards=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid);
    const mastered=allCards.filter(c=>(c.hits||0)>=3).sort((a,b)=>(b.hits||0)-(a.hits||0));
    const learning=allCards.filter(c=>(c.hits||0)>0&&(c.hits||0)<3).sort((a,b)=>(b.hits||0)-(a.hits||0));
    const unseen=allCards.filter(c=>!(c.hits||0));
    title=`단어 현황 (전체 ${allCards.length}개)`;
    const wordRow=c=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--border);font-size:var(--fs-md)">
      <span style="font-weight:600;font-family:var(--fd)">${c.word}</span>
      <div style="display:flex;align-items:center;gap:8px">
        ${c.meaning?`<span style="font-size:var(--fs-sm);color:var(--slate)">${c.meaning}</span>`:''}
        <span style="color:var(--teal);font-size:var(--fs-sm);min-width:24px;text-align:right">×${c.hits||0}</span>
      </div>
    </div>`;
    const section=(lbl,cls,color,items)=>items.length?`<div style="margin-bottom:12px">
      <div style="font-size:var(--fs-sm);font-weight:700;color:${color};margin:8px 0 4px;letter-spacing:.03em">${lbl} (${items.length}개)</div>
      ${items.map(wordRow).join('')}
    </div>`:'';
    rows=section('✅ 마스터 (3회 이상 정답)','mastered','var(--okt)',mastered)
        +section('📖 연습 중 (1–2회 정답)','learning','var(--tealt)',learning)
        +section('🔖 아직 안 풀어봄','unseen','var(--slate)',unseen)
        ||'단어 없음';
  }else{
    const rds=DB.allRds(sid);
    title=`읽은 책 (${rds.length}권)`;
    rows=rds.map(r=>`<div style="padding:5px 0;border-bottom:1px solid var(--border);font-size:var(--fs-md)"><span style="font-weight:600">${((r._times||1)>1?'🔁 ':'')+r.title||'—'}</span>${r.progress?`<span style="color:var(--slate)"> · ${r.progress}</span>`:''} <span style="font-size:var(--fs-sm);color:var(--slate)">${r.date||''}</span></div>`).join('')||'없음';
  }
  const box=document.createElement('div');
  box.style.cssText='position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:#fff;border-radius:var(--rs);box-shadow:0 8px 32px rgba(0,0,0,.18);z-index:2000;min-width:260px;max-width:400px;width:88vw;max-height:65vh;display:flex;flex-direction:column;overflow:hidden';
  const closeBox=()=>{box.remove();const o=document.getElementById('stat-overlay');if(o)o.remove();};
  box.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;padding:16px 20px 12px;border-bottom:1px solid var(--border);flex-shrink:0"><span style="font-size:var(--fs-base);font-weight:700">${title}</span><button id="stat-close-btn" style="background:none;border:none;font-size:22px;cursor:pointer;color:var(--slate);line-height:1;padding:0 2px">×</button></div><div style="padding:8px 20px 16px;overflow-y:auto;flex:1">${rows}</div>`;
  box.querySelector('#stat-close-btn').onclick=closeBox;
  const ov=document.createElement('div');ov.id='stat-overlay';ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:1999';
  ov.onclick=closeBox;
  document.body.appendChild(ov);document.body.appendChild(box);
}
function renderHomeStats(sid){
  // '완료 숙제' 칸은 학생 화면에서 뺐다 (2026-11-09 원장 결정) — 남는 두 칸을 2열로 꽉 채운다.
  const vocabLearned=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid&&(c.hits||0)>0).length;
  const rdsCount=DB.allRds(sid).length;
  if(!vocabLearned&&!rdsCount)return '';
  const statBox=(val,color,label,type)=>`<div style="background:#fff;border-radius:var(--r-card);border:1px solid var(--border);padding:12px;text-align:center;cursor:pointer;transition:.15s" onclick="showStatDetail('${sid}','${type}')" onmouseover="this.style.background='var(--cream2)'" onmouseout="this.style.background='#fff'">
    <div style="font-size:24px;font-weight:700;color:${color};font-family:var(--fm)">${val}</div>
    <div style="font-size:var(--fs-sm);color:var(--slate);margin-top:2px">${label}</div>
  </div>`;
  return `<div style="margin-top:16px">
    <div style="font-size:var(--fs-sm);font-weight:700;color:var(--slate);margin-bottom:8px;letter-spacing:.04em">📊 내 기록 <span style="font-weight:400;font-size:var(--fs-sm)">(숫자 클릭 시 상세)</span></div>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">
      ${statBox(vocabLearned,'var(--teal)','공부한 단어','vocab')}
      ${statBox(rdsCount,'var(--navy)','읽은 책','rds')}
    </div>
  </div>`;
}
function dueLabelHtml(dueStr,today){
  if(!dueStr)return '';
  const diff=Math.round((new Date(dueStr)-new Date(today))/(86400000));
  if(diff<0)return `<span style="color:var(--badt);font-weight:700;font-size:var(--fs-sm)">늦었어요</span>`;
  if(diff===0)return `<span style="color:var(--coral);font-weight:700;font-size:var(--fs-sm)">오늘 마감</span>`;
  if(diff===1)return `<span style="color:#e07b00;font-weight:700;font-size:var(--fs-sm)">내일 마감</span>`;
  if(diff<=2)return `<span style="color:#e07b00;font-weight:700;font-size:var(--fs-sm)">D-${diff}</span>`;
  return `<span style="color:var(--slate);font-size:var(--fs-sm)">D-${diff}</span>`;
}
function renderLastLesson(sid){
  const les=DB.less().filter(l=>l.sid===sid);
  // 다가오는 휴강 예정 — 선생님이 캘린더에 휴강 표시하면 자동으로 안내
  let upHtml='';
  const up=(typeof stuUpcomingSkips==='function')?stuUpcomingSkips(sid):[];
  if(up.length){
    upHtml=`<div style="background:#FEF9C3;border:1px solid #FDE047;border-radius:var(--rs);padding:10px 12px;margin-bottom:12px">
      <div style="font-size:var(--fs-md);font-weight:700;color:#A16207;margin-bottom:4px">📣 휴강 안내</div>
      <div style="font-size:var(--fs-base);color:var(--navy);line-height:1.7"><b>${skipDatesLbl(up)}</b>은 수업이 없어요. 숙제는 평소처럼 하기 💪</div>
    </div>`;
  }
  // 가장 최근이 '수업 안 함'이면 안 한 사실을 보여줌 (실제 수업일보다 뒤에 휴강일이 있을 때)
  const skipDate=stuRecentSkip(sid,les[0]?.date||'');
  if(skipDate){
    const md=`${Number(skipDate.slice(5,7))}월 ${Number(skipDate.slice(8,10))}일`;
    return upHtml+`<div style="background:#FFF7ED;border:1px solid #FDBA74;border-radius:var(--rs);padding:12px;margin-bottom:12px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <span style="font-size:var(--fs-md);font-weight:700;color:var(--warnt)">🙂 지난 시간은 수업을 못 했어요</span>
        <span style="font-size:var(--fs-sm);color:var(--slate);font-family:var(--fm)">${skipDate}</span>
      </div>
      <div style="font-size:var(--fs-base);color:var(--navy);line-height:1.7">${md}은 수업이 없었어요. <b>다음 시간에 만나요!</b> 🙌<br>수업은 못 했지만 <b>숙제는 꼭 해오기</b> 약속 💪</div>
    </div>`;
  }
  if(!les.length)return upHtml;
  const last=les[0];
  let matHtml=matsToHtml(last.materials),matsTextParts=[];
  Object.entries(last.materials||{}).forEach(([k,v])=>{
    const isBook=k==='_book'||k.startsWith('_book_');
    const baseKey=k.replace(/_\d+$/,'');
    const label=isBook?'원서':(SLBL[baseKey]||'');
    if(!label&&!v.book)return;
    const units=(v.unit||'').split(', ').filter(Boolean);
    matsTextParts.push(`${label} ${v.book||''}${units.length?' '+units.join(', '):''}`.trim());
  });
  const matsText=matsTextParts.join(' / ');
  const rawCmt=last.cmt||'';
  return upHtml+`<div style="background:var(--cream2);border-radius:var(--rs);border:1px solid var(--border);padding:12px;margin-bottom:12px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <span style="font-size:var(--fs-md);font-weight:700;color:var(--navy)">📝 지난 수업</span>
      <span style="font-size:var(--fs-sm);color:var(--slate);font-family:var(--fm)">${last.date||''}</span>
    </div>
    ${matHtml?`<div style="margin-bottom:6px">${matHtml}</div>`:''}
    ${ppWordAppOn()?`<button class="btn bt bsm" style="margin-top:8px;border-radius:var(--rpill)" onclick="openVocabStudy('last')">📚 지난 수업 단어 복습 →</button>`:''}
  </div>`;
}
// 학생 응원 문구 — **읽기만 한다** (2026-11-08).
// 전에는 학생 화면이 AI 를 부르고 그 문장을 lessons.stuCmt 에 저장했다.
// 학생은 lessons 를 쓸 수 없으므로(RLS) 저장이 조용히 실패하고, 화면을 열 때마다
// AI 를 다시 불러 문장이 매번 바뀌고 비용도 들었다.
// 문장은 선생님이 수업 기록을 저장할 때 만들어 둔다(teacher.js polishStuCmt_teacher).
// 여기서는 그 문장을 보여 주고, 없으면 선생님 메모를 짧게 보여 준다.
function polishStudentCmt(givenName){
  const el=document.getElementById('stu-lesson-cmt');if(!el)return;
  const stored=el.dataset.stored||'';
  if(stored){el.textContent=stored;return;}
  const raw=el.dataset.raw||'';
  el.textContent=raw?(raw.slice(0,80)+(raw.length>80?'…':'')):'';
}
// 단어 복습 현황: 약점 단어 + 숙련도 단계 (vocab_cards의 hits/misses 활용)
function renderVocabReview(sid){
  const cards=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid);
  if(cards.length<3)return '';
  const fresh=cards.filter(c=>(c.hits||0)<1).length;
  const learning=cards.filter(c=>(c.hits||0)>=1&&(c.hits||0)<3).length;
  const mastered=cards.filter(c=>(c.hits||0)>=3).length;
  const total=cards.length;
  const pct=n=>total?Math.round(n/total*100):0;
  const weak=cards.filter(c=>(c.misses||0)>0).sort((a,b)=>(b.misses||0)-(a.misses||0)).slice(0,4);
  // 초3 눈높이: 큰 누적 숫자는 부담 → 접힌 카드 + 쉬운 말 (자세한 통계는 학부모·선생님 화면에)
  return `<details style="margin-bottom:12px">
    <summary style="list-style:none;cursor:pointer"><div class="card" style="margin-bottom:0"><div class="cb" style="padding:13px 16px;display:flex;align-items:center;gap:8px">
      <span style="font-size:var(--fs-lg);font-weight:800;color:var(--navy);flex:1">🧠 내 단어 모아보기</span>
      <span style="font-size:var(--fs-md);font-weight:700;color:var(--okt)">완전히 내 단어 ${mastered}개 ⭐</span>
      <span style="font-size:var(--fs-sm);color:var(--slate)">▾</span>
    </div></div></summary>
    <div class="card" style="margin-bottom:12px;margin-top:6px">
    <div class="cb">
      ${weak.length?`<div style="font-size:var(--fs-base);font-weight:800;color:var(--warnt);margin-bottom:9px;display:flex;align-items:center;gap:5px">⚠️ 먼저 잡을 단어</div>
      <div style="display:flex;flex-direction:column;gap:7px;margin-bottom:16px">
        ${weak.map(c=>`<div style="display:flex;align-items:center;gap:11px;background:#fff;border:1.5px solid rgba(245,158,11,.35);border-radius:var(--r-chip);padding:10px 13px">
          <span style="width:34px;height:34px;border-radius:var(--r-card);background:var(--warnl);color:var(--warnt);display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:var(--fs-lg)">🔁</span>
          <div style="flex:1;min-width:0"><div style="font-size:var(--fs-lg);font-weight:700;color:var(--navy);font-family:var(--fd)">${c.word||''}</div><div style="font-size:var(--fs-sm);color:var(--slate)">${c.meaning||''}${c.misses?' · '+c.misses+'번 헷갈림':''}</div></div>
          <span style="font-size:var(--fs-sm);font-weight:700;background:var(--warnl);color:var(--warnt);padding:3px 10px;border-radius:var(--r-chip);flex-shrink:0">약함</span>
        </div>`).join('')}
      </div>`:''}
      <div style="font-size:var(--fs-base);font-weight:800;color:var(--navy);margin-bottom:11px">단어가 단단해지는 중 💪</div>
      <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:13px">
        <div style="display:flex;align-items:center;gap:10px"><span style="width:13px;height:13px;border-radius:var(--r-ctl);background:var(--warn);flex-shrink:0"></span><span style="flex:1;font-size:var(--fs-base);color:var(--text-muted)">아직 새 단어</span><span style="font-size:var(--fs-lg);font-weight:700;color:var(--warnt);font-family:var(--fd)">${fresh}</span></div>
        <div style="display:flex;align-items:center;gap:10px"><span style="width:13px;height:13px;border-radius:var(--r-ctl);background:var(--accent);flex-shrink:0"></span><span style="flex:1;font-size:var(--fs-base);color:var(--text-muted)">연습하는 중</span><span style="font-size:var(--fs-lg);font-weight:700;color:var(--tealt);font-family:var(--fd)">${learning}</span></div>
        <div style="display:flex;align-items:center;gap:10px"><span style="width:13px;height:13px;border-radius:var(--r-ctl);background:var(--ok);flex-shrink:0"></span><span style="flex:1;font-size:var(--fs-base);color:var(--text-muted)">완전히 내 단어</span><span style="font-size:var(--fs-lg);font-weight:700;color:var(--okt);font-family:var(--fd)">${mastered}</span></div>
      </div>
      <div style="height:9px;border-radius:var(--r-ctl);overflow:hidden;display:flex;background:var(--divider)">
        ${fresh?`<span style="width:${pct(fresh)}%;background:var(--warn)"></span>`:''}
        ${learning?`<span style="width:${pct(learning)}%;background:var(--accent)"></span>`:''}
        ${mastered?`<span style="width:${pct(mastered)}%;background:var(--ok)"></span>`:''}
      </div>
      <div style="margin-top:8px;font-size:var(--fs-md);color:var(--slate);text-align:center"><b style="color:var(--okt)">${mastered}개</b>가 완전히 내 단어가 됐어요! 오늘 20개만 하면 더 늘어나요</div>
      <button class="btn bt" style="width:100%;margin-top:14px;border-radius:var(--rpill);padding:12px" onclick="openVocabStudy('daily')">▶ 시작!</button>
    </div>
    </div>
  </details>`;
}
// ── 주간 요일 스트립 (class5식 요일별 학습) ──
let _stuWeekSel=null;
function stuSelectDay(d){_stuWeekSel=d;renderStudentHome(currentStudentSid);}
function _stuWeekDates(today){
  const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const t=new Date(today+'T00:00:00');
  const dow=(t.getDay()+6)%7;           // 월=0
  const mon=new Date(t);mon.setDate(t.getDate()-dow);
  const labels=['월','화','수','목','금','토','일'];
  return labels.map((label,i)=>{const d=new Date(mon);d.setDate(mon.getDate()+i);return {date:ymd(d),label,dnum:d.getDate(),isToday:ymd(d)===today,i};});
}
const _asgnDay=a=>(a.due||a.date||'').slice(0,10);
// 단건 과제는 지금까지 '마감일 하루' 에만 놓였다. 오늘 내 준 3일짜리 숙제가 오늘 퀘스트에
// 안 보이고 마감일(또는 '기타 과제')에만 떠서, 아이는 오늘 할 일이 없는 것처럼 봤다.
// 시작일과 마감일이 다르면 그 사이 날에도 띄운다. 기간이 너무 긴 과제(2주 초과)는
// 매일 뜨면 오히려 방해라 종전대로 마감일에만 둔다.
function _asgnOnDay(a,ds){return hwOnDay(a,ds);}   // 규칙은 utils.js 의 hwDaysOf 한 곳 (PP_HW_SPAN_DAYS)

function renderStudentHome(sid){
  const el=document.getElementById('st-home');if(!el)return;
  const stu=DB.stus().find(s=>s.id===sid);
  const today=ppToday();
  const _wk=_stuWeekDates(today);
  const _weekStart=_wk[0].date,_weekEnd=_wk[6].date;
  const allAssigns=ppLive(_cache.assignments).filter(a=>a.sid===sid);
  const done=allAssigns.filter(a=>a.completedAt).sort((a,b)=>(b.completedAt||'').localeCompare(a.completedAt||''));
  // 긴급도 정렬: 늦은 것 → 오늘 마감 → 내일 → 가까운 순 → 마감 없음(날짜 오름차순)
  const pending=allAssigns.filter(a=>!hwFinished(a)).sort((a,b)=>{
    const urgency=d=>{
      if(!d)return 99;
      const diff=Math.round((new Date(d)-new Date(today))/86400000);
      if(diff<0)return 0;   // 늦음
      if(diff===0)return 1; // 오늘
      return 1+diff;        // 내일=2, 모레=3, ...
    };
    const ua=urgency(a.due),ub=urgency(b.due);
    if(ua!==ub)return ua-ub;
    return (a.due||a.date||'').localeCompare(b.due||b.date||'');
  });
  const streak=getStreak(sid);
  const allBooks=[...DB.libs()];
  // 매일 반복·클래스5 숙제를 요일별 항목으로 펼침 (단어 숙제가 매일 눈에 띄도록)
  const _schedOf=a=>_hwSchedOf(a);
  const regAssigns=allAssigns.filter(a=>!(a.schedule||[]).length&&hwCounted(a));   // 앱 단어 학습을 끈 동안 단어 숙제는 빠진다
  const schedAssigns=allAssigns.filter(a=>(a.schedule||[]).length);
  // 그 날 할 일 — 대시보드·진도 캘린더와 같은 공용 hwDayItems 로 (2026-11-15). 일정형 먼저, 단건 뒤.
  const dayItems=ds=>hwDayItems(sid,ds).map(x=>x.sc?{a:x.a,sc:x.sc,done:x.done}:{a:x.a,done:x.done});
  const overdue=regAssigns.filter(a=>!a.completedAt&&_asgnDay(a)&&_asgnDay(a)<today&&!(typeof schedCoversHw==='function'&&schedCoversHw(sid,_asgnDay(a),a.bookTitle||'',a.range||'')));
  const _tdItems=dayItems(today);
  const _tdDone=_tdItems.filter(it=>it.done).length;        // 오늘 한 것 (인사말을 여기에 맞춘다)
  const todayPendingN=_tdItems.filter(it=>!it.done).length+overdue.length;

  const givenName=(typeof givenNameOf==='function')?givenNameOf(stu&&stu.name):(stu?.name||'');
  const callName=(typeof vocativeOf==='function')?vocativeOf(stu&&stu.name):givenName+'아';
  const totalMission=pending.length+done.length;
  // 응원 hero — 선생님이 남긴 최근 코멘트
  const homeLes=DB.less().filter(l=>l.sid===sid);
  const lastLes=homeLes[0];
  let heroMatsText='';
  if(lastLes)Object.entries(lastLes.materials||{}).forEach(([k,v])=>{
    const isBook=k==='_book'||k.startsWith('_book_');const baseKey=k.replace(/_\d+$/,'');const label=isBook?'원서':(SLBL[baseKey]||'');
    if(!label&&!v.book)return;const units=(v.unit||'').split(', ').filter(Boolean);
    heroMatsText+=(heroMatsText?' / ':'')+`${label} ${v.book||''}${units.length?' '+units.join(', '):''}`.trim();
  });
  const heroRaw=lastLes?.cmt||'';const heroStored=lastLes?.stuCmt||'';const hasCheer=!!(heroRaw||heroStored);
  // 제목은 오늘 한 것에 맞춘다 — 아무것도 안 한 날에도 '잘했어!' 가 나가던 고정 글 (2026-11-14)
  // 선생님 응원(hasCheer)이 있는 날은 그대로 '잘했어!' — 응원 글이 주인공이다
  // 제목은 '이름,' 과 뒷말을 각각 한 덩어리로 — 390px 에서 '까?' 만 둘째 줄로 떨어졌다 (2026-11-14)
  const heroTail=(hasCheer||todayPendingN===0)?'잘했어!':(_tdDone>0?'조금만 더!':'오늘도 시작해 볼까?');
  const heroTitle=`<span class="hs-n">${callName},</span> <span class="hs-t">${heroTail}</span>`;
  // 응원이 없으면 인사 카드를 낮춘다(slim) — 390x780 에서 카드가 화면 절반을 먹어
  // '오늘의 퀘스트' 가 한 장만 보였다
  const greetHtml=`<div class="stu-hero${hasCheer?'':' slim'}">
    <div class="stu-hero-top">
      <span class="stu-hero-ico">✨</span>
      <div style="flex:1;min-width:0">
        <div class="stu-hero-title">${heroTitle}</div>
        <div class="stu-hero-sub">${hasCheer?'선생님이 남긴 응원':(todayPendingN?`오늘 할 일 ${todayPendingN}개`:'오늘 할 일 끝! 🎉')}</div>
      </div>
    </div>
    ${hasCheer
      ?`<div class="stu-hero-cmt" id="stu-lesson-cmt" data-lid="${escAttr(lastLes?.id||'')}" data-sid="${escAttr(sid)}" data-raw="${escAttr(heroRaw)}" data-mats="${escAttr(heroMatsText)}" data-stored="${escAttr(heroStored)}">${heroStored||'...'}</div>`
      :`<div class="stu-hero-cmt">${todayPendingN?`오늘은 딱 ${todayPendingN}개만 하면 끝! 화이팅 🔥`:'오늘 할 일 다 했어요! 참 잘했어요 👏'}</div>`}
    <svg class="stu-mascot" viewBox="0 0 64 64" fill="none" aria-hidden="true"><g transform="rotate(-18 32 32)"><rect x="25" y="8" width="14" height="34" rx="3" fill="#FFD166"/><rect x="25" y="8" width="14" height="34" rx="3" fill="url(#pg)" opacity=".18"/><path d="M25 42h14l-7 11z" fill="#F7E7C8"/><path d="M28.6 47.2h6.8L32 53z" fill="#2A2520"/><rect x="25" y="5" width="14" height="6" rx="2.4" fill="#E86A5C"/><circle cx="29.4" cy="24" r="1.9" fill="#2A2520"/><circle cx="34.6" cy="24" r="1.9" fill="#2A2520"/><path d="M29.2 29.4q2.8 2.6 5.6 0" stroke="#2A2520" stroke-width="1.6" stroke-linecap="round"/><circle cx="26.6" cy="27.6" r="1.5" fill="#F09AA0" opacity=".75"/><circle cx="37.4" cy="27.6" r="1.5" fill="#F09AA0" opacity=".75"/></g><defs><linearGradient id="pg" x1="25" y1="8" x2="39" y2="42"><stop stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient></defs></svg>
  </div>`;
  // ── 오늘 할 일 히어로: 도넛 링(오늘 20개) + 큰 버튼 + 오늘의 게임 예고 ──
  const _revToday=ppLive(_cache.vocab_cards).filter(c=>c.sid===sid&&ppStudiedToday(c)).length;
  const _ringN=Math.min(20,_revToday);
  const _ringDone=_ringN>=20;
  const _rR=37,_rC=2*Math.PI*_rR;
  const _stg=vocabStagesForDay(sid,0);
  const _gameNames=_stg.slice(1).map(k=>(VOCAB_STAGES[k]||{}).name).filter(Boolean).join(' · ');
  const _ntf=stuNotifyState(sid);
  const notifyOn=!!_ntf.on&&typeof Notification!=='undefined'&&Notification.permission==='granted';
  const notifyTime=_ntf.time||'17:00';
  const notifySupported=typeof Notification!=='undefined';
  // 단어 학습이 이미 '오늘 할 일'의 숙제 항목(vocabAuto)이면 별도 단어 카드는 숨김 — 액션 창구를 하나로
  const hasVocabHw=allAssigns.some(a=>a.vocabAuto&&(a.schedule||[]).some(s=>s.date===today));
  const vocabCtaHtml=hasVocabHw?'':`<div class="card" style="margin-bottom:14px"><div class="cb" style="padding:16px 18px">
    <div style="display:flex;align-items:center;gap:16px">
      <div style="position:relative;width:88px;height:88px;flex-shrink:0">
        <svg width="88" height="88" viewBox="0 0 88 88" style="transform:rotate(-90deg)">
          <circle cx="44" cy="44" r="${_rR}" fill="none" stroke="var(--divider)" stroke-width="9"/>
          <circle cx="44" cy="44" r="${_rR}" fill="none" stroke="${_ringDone?'var(--ok)':'var(--accent)'}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${_rC}" stroke-dashoffset="${(_rC*(1-_ringN/20)).toFixed(1)}" style="transition:stroke-dashoffset .6s"/>
        </svg>
        <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">
          ${_ringDone?'<span style="font-size:26px">🎉</span>':`<span style="font-size:var(--fs-xl);font-weight:900;color:var(--navy);font-family:var(--fd)">${_ringN}</span><span style="font-size:var(--fs-sm);color:var(--slate)">/ 20</span>`}
        </div>
      </div>
      <div style="flex:1;min-width:0">
        <div style="font-size:var(--fs-lg);font-weight:800;color:var(--navy)">${_ringDone?'오늘 단어 완료! 참 잘했어요':'📚 오늘의 단어 학습'}</div>
        <div style="font-size:var(--fs-md);color:var(--neutral);margin-top:2px">오늘의 게임: ${_gameNames||'뜻 맞히기'} 🎮</div>
        <button class="btn bt" style="width:100%;height:46px;padding:0;border-radius:var(--r-chip);font-size:var(--fs-lg);font-weight:800;gap:6px;margin-top:9px" onclick="openVocabStudy('daily')">${luIcon('play',18)||'▷'} ${_ringDone?'더 하기':(_revToday?'이어서!':'시작!')}</button>
      </div>
    </div>
  </div></div>`;
  // ── 단어 스피드 테스트 (P3) — 낼 단어가 2개 미만이면 줄을 숨긴다 ──
  const _qzSet=(typeof ppQuizSet==='function')?ppQuizSet(sid):null;
  const quizCtaHtml=(_qzSet&&_qzSet.cards.length>=2)?(()=>{
    const cfg=ppQuizCfg(sid);
    const st=ppQuizStat(sid,_qzSet.key);
    const n=Math.min(cfg.n,_qzSet.cards.length);
    return `<div class="card" style="margin-bottom:14px"><div class="cb" style="padding:14px 16px">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <div style="flex:1;min-width:0">
          <div style="font-size:var(--fs-lg);font-weight:800;color:var(--navy)">🏁 단어 테스트${st.tries?`<span style="font-size:var(--fs-sm);font-weight:600;color:var(--tealt);margin-left:8px">최고 ${st.best}점 · ${st.tries}회</span>`:''}</div>
          <div class="qz-sub">${escAttr(_qzSet.label)} · ${n}문항 · ${cfg.sec}초</div>
        </div>
        <button class="btn bo bsm" style="flex:0 0 auto;border-radius:var(--rpill);padding:8px 18px;font-weight:700" onclick="openVocabQuiz('${sid}')">시작!</button>
      </div>
    </div></div>`;
  })():'';
  // ── 이번 주 오답 복습 (P4) — 0개면 줄을 숨긴다 ──
  const _wn=(typeof ppWrongRemain==='function')?ppWrongRemain(sid):null;
  const wnCtaHtml=(_wn&&_wn.cards.length)?(()=>{
    const wdone=_wn.cards.length-_wn.remain.length;
    const wall=!_wn.remain.length;
    return `<div class="card" style="margin-bottom:14px"><div class="cb" style="padding:14px 16px">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <div style="flex:1;min-width:0">
          <div style="font-size:var(--fs-lg);font-weight:800;color:${wall?'var(--okt)':'var(--navy)'}">\uD83D\uDCD2 ${wall?'이번 주 오답 복습 완료 ✓':'이번 주 오답 복습 '+_wn.cards.length+'개'}</div>
          ${wall?'':`<div style="font-size:var(--fs-md);color:var(--neutral);margin-top:3px">남은 ${_wn.remain.length}개 · 전에 틀린 단어를 다시 봐요</div>`}
        </div>
        ${wall?'':`<button class="btn bo bsm" style="flex:0 0 auto;border-radius:var(--rpill);padding:8px 18px;font-weight:700" onclick="openWrongNote('${sid}')">복습하기</button>`}
      </div>
      ${(wdone&&!wall)?`<div style="height:6px;background:var(--divider);border-radius:var(--r-ctl);overflow:hidden;margin-top:9px"><div style="height:100%;width:${Math.round(wdone/_wn.cards.length*100)}%;background:var(--ok);border-radius:var(--r-ctl)"></div></div>`:''}
    </div></div>`;
  })():'';
  // 숙제 알림 — 서버에서 보내므로 앱을 닫아도 온다. 상태는 비동기로 채운다(_stuPushRow)
  const notifyRowHtml=(typeof ppPushSupported==='function'&&ppPushSupported())
    ?`<div id="stu-push-row" class="stu-push">
        <span class="stu-push-t">🔔 숙제 알림</span>
        <span class="stu-push-d">확인 중…</span>
        <button class="btn bo bsm stu-push-b" onclick="stuPushToggle('${sid}')">켜기</button>
      </div>
      <div id="stu-push-help"></div>
      ${ppWordAppOn()?`<details class="stu-push-sub"><summary>앱을 열어둘 때만 쓰는 학습 알림</summary>
        <div class="stu-push-sub-b">
          <span>🦉 매일 단어 학습 알림</span>
          <span style="display:flex;align-items:center;gap:6px">
            <input type="time" value="${notifyTime}" onchange="setStuNotifyTime('${sid}',this.value)" ${notifyOn?'':'disabled'} style="font-size:var(--fs-md);border:1px solid var(--border);border-radius:var(--r-card);padding:3px 6px;${notifyOn?'':'opacity:.5'}">
            <button class="btn ${notifyOn?'bt':'bo'} bxxs" onclick="toggleStuNotify('${sid}')">${notifyOn?'켜짐 ✓':'켜기'}</button>
          </span>
        </div>
      </details>`:''}`
    :`<div class="stu-push"><span class="stu-push-t">🔔 숙제 알림</span>
        <span class="stu-push-d">아직 이 기기에서는 받을 수 없어요 — 아래 방법을 보세요</span></div>
      ${typeof ppPushInstallHtml==='function'?ppPushInstallHtml():''}`;
  const lastLessonHtml=renderLastLesson(sid);
  {const sb=document.getElementById('stu-streak-badge');if(sb){sb.textContent='🔥 '+streak+'일';sb.style.display=streak>0?'':'none';}}
  stuLvBadge(sid);   // 이름 옆 단계 뱃지 (새싹 리더 등)

  // 매일 스케줄 숙제(클래스5·반복)의 하루치 카드 — 체크 한 번으로 오늘 몫 완료
  function schDayCard(a,sc,qNo){
    const isRecur=a.category==='recur'||a.type==='recur';
    const done=!!sc.done;
    const isVocabAuto=!!a.vocabAuto;
    const isWb=!!a.wb;   // 단어장 외우기 — 다음 수업 단어 테스트로 체크된다
    const title=isWb?'단어장 외우기':isRecur?(a.bookTitle||sc.book||'반복 숙제'):'클래스5';
    const detail=isWb?((a.wb.count||0)+'개'):isRecur?(((typeof ppRnText==='function')&&ppRnText(a,sc,'quest'))||sc.unit||(sc.book&&sc.book!==title?sc.book:'')):[sc.book,sc.unit].filter(Boolean).join(' · ');
    // 앱에서 하는 숙제(클래스5·오토보카·리딩앤)는 반복으로 넣었어도 그 앱 숙제처럼 보이게 한다
    const extApp=(isVocabAuto||isWb)?null:extAppForHw(title+' '+detail);
    const icon=isWb?'📒':isVocabAuto?'📚':extApp?'🎮':isRecur?'🔁':'🎮';
    // 앱 단어 학습 연동 숙제: 손으로 체크 못 함 — 단어 20개를 실제로 끝내면 자동 체크
    const cbClick=(isVocabAuto||isWb)?'':(done?`uncompleteSchedDay('${sid}','${a.id}','${sc.date}')`:`completeSchedDay('${sid}','${a.id}','${sc.date}')`);
    const cbTitle=isWb?'다음 수업 단어 테스트를 보면 체크돼요':isVocabAuto?'단어 학습 20개를 끝내면 자동으로 체크돼요':(done?'클릭: 완료 취소':'완료하면 눌러요');
    const kind=isWb?'vocab':isVocabAuto?'vocab':extApp?'app':isRecur?({grammar:'grammar',reading:'reading',listening:'listening',
      vocab:'vocab'}[a.category]||'recur'):'app';
    return `<div class="hw-check-card hw-k-${kind}${done?' done':''}" id="sch-card-${a.id}-${sc.date}">
      <div style="display:flex;gap:12px;align-items:flex-start">
        <div class="hw-checkbox${done?' checked':''}" ${cbClick?`onclick="${cbClick}"`:'style="cursor:default"'} title="${cbTitle}">${done?'✓':''}</div>
        <div style="flex:1;min-width:0">
          ${qNo?`<span class="quest-no">퀘스트 ${qNo}</span>`:''}
          <div style="display:flex;align-items:center;font-size:var(--fs-lg);font-weight:700;color:var(--navy)"><span class="hw-ico">${icon}</span>${title}</div>
          ${detail?`<div style="font-size:var(--fs-md);color:var(--slate);margin-top:3px">${detail}</div>`:''}
          ${done&&sc.doneBy==='lesson'?`<div style="font-size:var(--fs-sm);color:var(--tealt);margin-top:3px">✔ ${(typeof ppDoneWord==='function')?ppDoneWord('lesson'):'수업에서 함'}</div>`:''}
          ${isVocabAuto&&!done?`<div style="display:flex;gap:6px;align-items:center;margin-top:8px;flex-wrap:wrap"><button class="btn bt bsm" style="border-radius:var(--rpill);padding:8px 18px;font-weight:700" onclick="openVocabStudy('daily')">▶ 지금 단어 학습 하기</button><button class="btn bo bsm" style="border-radius:var(--rpill);padding:8px 14px" onclick="openVocabStudy('last')">🔄 지난 수업 단어</button></div><div style="font-size:var(--fs-md);color:var(--slate);margin-top:4px">20개를 끝내면 저절로 체크돼요 ✓</div>`:''}
          ${(()=>{ // 외부 앱에서 하는 숙제(리딩앤·클래스5·오토보카)는 그 앱으로 바로 보낸다
            if(isVocabAuto||done)return '';
            const ex=extApp;
            if(!ex)return '';
            return `<div style="display:flex;gap:6px;align-items:center;margin-top:8px;flex-wrap:wrap">`
              +`<button class="btn bt bsm" style="border-radius:var(--rpill);padding:8px 18px;font-weight:700" onclick="openHwApp('${ex.k}','${sid}','${a.id}','${sc.date}')">▶ ${ex.lbl} 열기</button></div>`
              +`<div style="font-size:var(--fs-md);color:var(--slate);margin-top:4px">다 하고 돌아오면 물어볼게요 ✓</div>`;
          })()}
        </div>
      </div>
    </div>`;
  }

  function asgnCard(a,qNo){
    const isDone=!!a.completedAt;
    const hw=(_cache.homeworks||[]).find(h=>h.assignmentId===a.id);
    const book=a.bookId?allBooks.find(b=>b.id===a.bookId):null;
    const ao=book?getAudioObj(book):null;
    const isToday=a.due===today||(!a.due&&a.date===today);
    let body='';
    if(a.type==='reading'){
      body=`<div style="display:flex;align-items:center;font-size:var(--fs-base);font-weight:700;color:var(--navy)"><span class="hw-ico">📖</span>${a.bookTitle||'원서 읽기'}${a.range?' <span style="font-size:var(--fs-sm);color:var(--slate)">'+a.range+'</span>':''}</div>`;
      if(!isDone&&ao){
        if(ao.type==='chapters'&&ao.chapters?.length){
          body+=`<div style="margin-top:6px">${ao.chapters.slice(0,3).map(c=>`<div style="display:flex;align-items:center;gap:6px;margin-bottom:3px"><span style="font-size:var(--fs-sm);min-width:44px;color:var(--slate)">챕터 ${c.num}</span><audio controls src="${c.url}" style="flex:1;height:24px"></audio></div>`).join('')}</div>`;
        } else if(ao.url||(typeof ao==='string')){
          body+=`<audio controls src="${ao.url||ao}" style="width:100%;height:26px;margin-top:6px"></audio>`;
        }
      }
      if(!isDone&&!hw&&a.requireRecording){
        body+=`<div style="margin-top:10px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
            <button id="rec-start-${a.id}" class="btn bt" style="border-radius:var(--rpill);padding:13px;font-size:var(--fs-base)" onclick="startBrowserRec('${a.id}','${sid}')">🎙 직접 녹음</button>
            <label class="btn bo" style="border-radius:var(--rpill);padding:13px;cursor:pointer;text-align:center;font-size:var(--fs-base)" for="home-asgn-audio-${a.id}">📁 파일 올리기</label>
          </div>
          <div id="rec-timer-${a.id}" style="display:none;text-align:center;font-size:var(--fs-base);color:var(--coral);font-weight:700;margin-bottom:8px;padding:8px;background:rgba(245,158,11,.06);border-radius:var(--r-card)">🔴 녹음 중... <span id="rec-time-${a.id}">0:00</span></div>
          <button id="rec-stop-${a.id}" class="btn bd" style="display:none;width:100%;border-radius:var(--rpill);padding:12px" onclick="stopBrowserRec('${a.id}')">⏹ 녹음 완료</button>
          <input type="file" id="home-asgn-audio-${a.id}" accept="audio/*" style="display:none" onchange="handleHomeAsgnAudio(event,'${a.id}','${sid}')">
          <div id="home-asgn-preview-${a.id}" style="display:none;margin-top:8px">
            <audio id="home-asgn-player-${a.id}" controls style="width:100%;height:28px"></audio>
            <button class="btn bt" style="width:100%;margin-top:6px;border-radius:var(--rpill)" onclick="submitHomeAsgnHw('${sid}','${a.id}')">제출하기</button>
          </div>
        </div>`;
      } else if(hw&&a.requireRecording){
        body+=`<div style="display:flex;align-items:center;gap:4px;font-size:var(--fs-sm);color:var(--okt);font-weight:600;margin-top:4px">${luIcon('check',12)||'✓'} 제출 완료 ${hw.date||''}</div>`;
        if(hw.aiScore)body+=`<div style="font-size:var(--fs-sm);color:var(--tealt);background:var(--tl);border-radius:var(--r-ctl);padding:5px 8px;margin-top:4px">🤖 ${hw.aiScore}</div>`;
      }
    } else if(a.type==='vocab'){
      body=`<div style="display:flex;align-items:center;font-size:var(--fs-base);font-weight:700;color:var(--navy)"><span class="hw-ico">📝</span>단어 암기</div>`
        +((a.words||[]).length?`<div class="wl" style="margin-top:4px">${(a.words||[]).map(w=>`<span class="wc">${w}</span>`).join('')}</div>`
          :((a.range||a.bookTitle)?`<div style="font-size:var(--fs-md);color:var(--slate);margin-top:3px">${(typeof escAttr==='function')?escAttr([a.bookTitle,a.range].filter(Boolean).join(' · ')):[a.bookTitle,a.range].filter(Boolean).join(' · ')}</div>`:''));
      if(!isDone)body+=`<button class="btn bt" style="width:100%;margin-top:10px;border-radius:var(--rpill);padding:12px" onclick="openVocabForAssignment('${sid}','${a.id}')">📚 단어장 열기 →</button>`;
    } else if(a.type==='worksheet'){
      body=`<div style="display:flex;align-items:center;font-size:var(--fs-base);font-weight:700;color:var(--navy)"><span class="hw-ico">🗒️</span>${a.bookTitle||'워크시트'}</div>
        <div style="font-size:var(--fs-md);color:var(--slate);margin-top:2px">인쇄 학습지${a.gradeLevel?' · '+a.gradeLevel:''}</div>
        <button class="btn ${isDone?'bo':'bt'}" style="width:100%;margin-top:10px;border-radius:var(--rpill);padding:12px;font-weight:700" onclick="openWsView('${escAttr(a.wsId||'')}','${a.id}','${sid}')">📄 워크시트 보기</button>`;
    } else if(a.type==='mission'){
      const tb=missionFindTb(a.tbId);
      const ms=missionList(a,tb);
      const prog=a.progress||{};
      const doneCnt=ms.filter(m=>prog[m]).length;
      const pct=ms.length?Math.round(doneCnt/ms.length*100):0;
      body=`<div style="display:flex;align-items:center;font-size:var(--fs-base);font-weight:700;color:var(--navy)"><span class="hw-ico">🎯</span>${a.bookTitle||'유닛 숙제'}</div>
        <div style="font-size:var(--fs-md);color:var(--slate);margin-top:2px">${a.unitKey||''}${a.unitTitle?' — '+a.unitTitle:''}</div>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
          ${ms.map(m=>`<span style="display:inline-flex;align-items:center;gap:4px;font-size:var(--fs-sm);font-weight:600;padding:4px 9px;border-radius:var(--rpill);${prog[m]?'background:var(--okl);color:var(--okt)':'background:var(--cream2);color:var(--slate)'}">${MISSION_DEFS[m]?.icon||''} ${MISSION_DEFS[m]?.label||m}${prog[m]?' ✓':''}</span>`).join('')}
        </div>
        <div style="margin-top:8px;height:6px;background:var(--cream2);border-radius:99px;overflow:hidden"><div style="height:100%;width:${pct}%;background:${pct===100?'var(--ok)':'var(--teal)'};border-radius:99px"></div></div>`;
      if(!isDone&&tb)body+=`<button class="btn bt" style="width:100%;margin-top:10px;border-radius:var(--rpill);padding:13px;font-size:var(--fs-lg);font-weight:700" onclick="openMissionPlayer('${sid}','${a.id}')">${doneCnt?'▶ 이어서 하기':'▶ 숙제 시작하기'}</button>`;
      else if(!isDone&&!tb)body+=`<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:6px">교재 정보를 불러오지 못했습니다</div>`;
    } else {
      const catIcon={phonics:'📘',vocab:'📝',grammar:'✏️',reading:'📖',listening:'🎧',writing:'✍️',naesin:'📋',book:'📗',class5:'🎮'};
      const icon=catIcon[a.category]||'📋';
      const KCK=['phonics','vocab','grammar','reading','listening','writing','naesin','book','class5','other'];
      body=`<div style="display:flex;align-items:center;font-size:var(--fs-base);font-weight:700;color:var(--navy)"><span class="hw-ico">${icon}</span>${a.bookTitle||a.text||((a.category&&!KCK.includes(a.category))?a.category:'')||'숙제'}</div>`;
      if(a.range)body+=`<div style="font-size:var(--fs-md);color:var(--slate);margin-top:3px">${a.range}</div>`;
    }
    const canCheck=a.type==='mission'?false:(!(a.type==='reading'&&a.requireRecording)||!!hw);
    // 퀘스트 종류마다 색을 달리해 목록이 한 덩어리로 보이지 않게 한다
    // 본 수업 4영역(리딩·리스닝·어법·어휘)을 색으로 구분한다.
    // 원서(book)는 수업 끝 자율 학습으로 바뀌어 메인이 아니므로 중립색으로 둔다.
    const kind=a.type==='vocab'?'vocab':a.type==='worksheet'?'ws':a.type==='mission'?'mission'
      :({phonics:'vocab',vocab:'vocab',grammar:'grammar',reading:'reading',
         listening:'listening',writing:'ws',naesin:'etc',book:'book',class5:'app'}[a.category]
        ||(a.type==='reading'?'book':'etc'));
    return `<div class="hw-check-card hw-k-${kind}${isDone?' done':''}" id="hw-card-${a.id}">
      <div style="display:flex;gap:12px;align-items:flex-start">
        <div class="hw-checkbox${isDone?' checked':''}" onclick="${isDone?'uncompleteAssignment(\''+sid+'\',\''+a.id+'\')':(!canCheck?'':'completeAssignment(\''+sid+'\',\''+a.id+'\')')}" title="${isDone?'클릭: 완료 취소':(!canCheck?(a.type==='mission'?'숙제를 모두 끝내면 자동으로 체크됩니다':'녹음 제출 후 완료 가능'):'완료 처리')}">${isDone?'✓':''}</div>
        <div style="flex:1;min-width:0">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
            <span style="font-size:var(--fs-md);color:var(--slate);font-family:var(--fm)">${qNo?`<span class="quest-no">퀘스트 ${qNo}</span> `:''}${(typeof ppTrackChipHtml==='function')?ppTrackChipHtml(a.track):''}${a.date||''}</span>
            ${a.due?dueLabelHtml(a.due,today):''}
          </div>
          ${body}
        </div>
      </div>
    </div>`;
  }

  // ── 오늘 할 일 (과제) — 화면 최상단 중점 배치, 요일 스트립 + 체크 리스트 ──
  const hwSection=(()=>{
    if(!allAssigns.length)return `<div class="card" id="stu-hw-card" style="margin-bottom:14px"><div class="cb" style="text-align:center;padding:2rem 1rem">
      <div style="font-size:52px;margin-bottom:10px">🎉</div>
      <div style="font-size:var(--fs-xl);font-weight:800;color:var(--navy);margin-bottom:4px">숙제 없음!</div>
      <div style="font-size:var(--fs-base);color:var(--slate)">오늘은 자유시간이에요 · 단어 복습 어때요?</div>
    </div></div>`;
    let sel=(_stuWeekSel&&_wk.some(d=>d.date===_stuWeekSel))?_stuWeekSel:today;
    if(!_wk.some(d=>d.date===sel))sel=_wk[0].date;
    // 지난 날은 '했는지'(별·일부·빈 원), 오늘과 앞날은 '몇 개 할지'(n개) — 숫자만 있어 뜻을 몰랐다 (2026-11-14)
    const strip=_wk.map(d=>{
      const items=dayItems(d.date);
      const dn=items.filter(it=>it.done).length;
      const dp=items.length-dn;
      const od=d.isToday&&overdue.length?overdue.length:0;
      let cls='wk-day-dot',txt='',tip='';
      if(od){cls+=' overdue';txt='!'+od;tip='기한 지난 숙제 '+od+'건';}
      else if(d.date<today){
        if(!items.length)tip='퀘스트가 없던 날';
        else if(dp===0){cls+=' done';txt='★';tip='퀘스트 '+items.length+'개 다 한 날';}
        else if(dn>0){cls+=' part';txt=dn+'/'+items.length;tip='퀘스트 '+items.length+'개 중 '+dn+'개 한 날';}
        else{cls+=' none';txt='○';tip='퀘스트 '+items.length+'개를 아직 안 한 날';}
      }else{
        if(items.length&&dp===0){cls+=' done';txt='✓';tip='퀘스트 '+items.length+'개 다 함';}
        else if(dp){txt=dp+'개';tip='할 퀘스트 '+dp+'개';}
        else tip='퀘스트가 없어요';
      }
      const dot='<span id="wk-dot-'+d.date+'" class="'+cls+'">'+txt+'</span>';
      const wend=d.i===5?'wk-day-sat':d.i===6?'wk-day-sun':'';
      return '<button class="wk-day '+wend+(d.isToday?' today':'')+(d.date===sel?' sel':'')+'" title="'+tip+'" onclick="stuSelectDay(\''+d.date+'\')"><span class="wk-day-lbl">'+d.label+'</span><span class="wk-day-num">'+d.dnum+'</span>'+dot+'</button>';
    }).join('');
    let items=dayItems(sel);
    // 기한 지난 과제는 오늘 퀘스트에 섞지 않는다 — 오늘 할 일이 흐려지고,
    // 오늘 것을 다 해도 '올클리어'가 뜨지 않는다. 바로 아래 별도 묶음으로 둔다.
    // 기한이 지났다고 지우거나 완료 처리하지 않는다.
    const selPending=items.filter(it=>!it.done);
    const selDone=items.filter(it=>it.done);
    window._wkCnt={date:sel,done:selDone.length,total:items.length};
    const sl=_wk.find(d=>d.date===sel);
    const renderItem=(it,qNo)=>it.sc?schDayCard(it.a,it.sc,qNo):asgnCard(it.a,qNo);
    const allDoneToday=sel===today&&items.length&&!selPending.length;
    const qPct=items.length?Math.round(selDone.length/items.length*100):0;
    const head='<div class="wk-sec-head"><span class="t">'+(sl&&sl.isToday?'⚔️ 오늘의 퀘스트':(sl?'⚔️ '+sl.label+'요일 퀘스트':''))+'</span><span class="s" id="wk-head-cnt">'+selDone.length+' / '+items.length+' 클리어</span></div>'
      +(items.length?'<div class="quest-bar"><div class="quest-bar-fill" id="quest-bar-fill" style="width:'+qPct+'%"></div></div>':'')
      +(sl&&sl.isToday&&selPending.length?'<div style="font-size:var(--fs-md);color:var(--slate);margin:2px 0 10px">남은 퀘스트 <b style="color:var(--tealt)">'+selPending.length+'개</b> — 다 깨면 오늘 도장을 받아요 ⭐</div>':'')
      +(sel>today&&items.length?'<div style="font-size:var(--fs-md);color:var(--tealt);margin:2px 0 10px">미리 해 두면 그날 도장으로 찍혀요 ⭐</div>':'');
    let body;
    if(!items.length)body='<div class="wk-empty-day">이 날은 할 학습이 없어요 😊'+(ppWordAppOn()?'<br><span style="font-size:var(--fs-sm)">단어 복습으로 예습해볼까요?</span>':'')+'</div>';
    else body=(allDoneToday?'<div class="wk-alldone"><div class="wk-alldone-i">🏆</div><div class="wk-alldone-t">오늘 퀘스트 올클리어!</div><div class="wk-alldone-s">오늘 도장 획득 ⭐ 내일 퀘스트에서 만나요</div></div>':'')
      +selPending.map((it,i)=>renderItem(it,i+1)).join('')
      +(selDone.length?'<div style="opacity:.72">'+selDone.map(it=>renderItem(it,0)).join('')+'</div>':'');
    // 기한 지난 미제출 — 접어 두되 건수를 드러낸다 (2건 이하면 펼친 채로)
    const lateHtml=(sel===today&&overdue.length)
      ? '<details class="late-box"'+(overdue.length<=2?' open':'')+'>'
        +'<summary><span class="late-n">'+overdue.length+'</span>기한 지난 숙제 — 아직 할 수 있어요</summary>'
        +'<div class="late-list">'+overdue.map(a=>asgnCard(a,0)).join('')+'</div></details>'
      : '';
    const etc=regAssigns.filter(a=>{const d=_asgnDay(a);return !d||d>_weekEnd;});
    const etcHtml=etc.length?'<details style="margin-top:12px"><summary style="font-size:var(--fs-md);font-weight:700;color:var(--slate);cursor:pointer;list-style:none">📌 기타 숙제 ('+etc.length+'건)</summary><div style="margin-top:8px">'+etc.map(asgnCard).join('')+'</div></details>':'';
    return '<div class="card" id="stu-hw-card" style="margin-bottom:14px"><div class="cb" style="padding:16px 18px">'
      +'<div class="wk-strip">'+strip+'</div>'
      +'<div class="wk-legend">숫자는 그날 할 퀘스트 수 · ★ 다 한 날 · ○ 못 한 날</div>'
      +head+body+lateHtml+etcHtml+'</div></div>';
  })();

  const hwChHtml=hwChallengeCardHtml(sid);
  {const stu2=DB.stus().find(s=>s.id===sid);const p2=(typeof hwChallengeProgress==='function')?hwChallengeProgress(stu2):null;window._hwChPrev=p2?p2.total:0;}
  // 기간 한 줄('지금은 체력 기간이에요')은 학생 화면에서 뺐다 — '체력' 이 보스 체력과 겹쳐
  // 두 뜻으로 읽혔다 (2026-11-14). 학부모 화면에는 그대로 둔다.
  const examHtml=(typeof ppExamCardHtml==='function')?ppExamCardHtml(stu,{compact:true}):'';
  const _wordApp=ppWordAppOn();   // 끈 동안: 오늘의 단어 학습 · 단어 테스트 · 오답 복습 · 단어 게임 · 지난 단어 복습 카드를 숨긴다
  const retestHtml=(typeof ppRetestCardHtml==='function')?ppRetestCardHtml(stu,{max:3}):'';
  el.innerHTML=`<div style="padding:1.25rem">${greetHtml}
    ${hwSection}
    ${retestHtml}
    ${examHtml}
    ${hwChHtml}
    ${_wordApp?vocabCtaHtml:''}
    ${_wordApp?quizCtaHtml:''}
    ${_wordApp?wnCtaHtml:''}
    <details style="margin-top:8px;margin-bottom:8px">
      <summary style="font-size:var(--fs-md);font-weight:700;color:var(--slate);cursor:pointer;user-select:none;list-style:none;display:flex;align-items:center;gap:6px;flex-wrap:wrap">🎮 보너스 · 내 기록 ${stuBossLine(sid)}<span style="font-size:var(--fs-sm);color:var(--teal)">▾</span></summary>
      <div style="margin-top:8px">${stuBossCard(sid)}${(_wordApp&&typeof stuGameCards==='function')?stuGameCards(sid):''}${stuXpCard(sid,streak)}${stuBadgeShelf(sid)}${_wordApp?renderVocabReview(sid):''}</div>
    </details>
    <!-- '✅ 지난 완료 기록' 묶음은 학생 화면에서 뺐다 (2026-11-09 원장 결정).
         선생님·학부모 화면의 완료 기록은 그대로다. 데이터·도장·올클리어 판정도 그대로. -->
    <details open style="margin-top:14px">
      <summary style="font-size:var(--fs-md);font-weight:600;color:var(--slate);cursor:pointer;user-select:none;list-style:none;display:flex;align-items:center;gap:4px">📊 지난 수업 &amp; 학습 현황 <span style="font-size:var(--fs-sm);color:var(--teal)">▾</span></summary>
      <div style="margin-top:8px">${lastLessonHtml}${renderHomeStats(sid)}${notifyRowHtml}</div>
    </details>
    ${(()=>{
      const myLogs=ppLive(_cache.logs).filter(l=>l.sid===sid&&(l.photoUrl||(l.photoUrls&&l.photoUrls.length))).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
      if(!myLogs.length)return '';
      // 25개가 다 깔려 '오늘' 화면이 2,600px 이 됐다 — 최근 6개만 보이고 나머지는 [더 보기] (2026-11-14)
      const _lg=l=>{const imgs=logImgs(l);const first=imgs[0]||'';return '<div class="ig-card"><div class="ig-ph" onclick="openLbLog(\''+l.id+'\')"><img src="'+first+'" loading="lazy">'+(imgs.length>1?'<div class="rdlog-multi">📄 1/'+imgs.length+'</div>':'')+'</div><div class="ig-body">'+(l.read?'<div class="ig-like on">❤️ 완독</div>':'')+(l.bookTitle?'<div class="ig-title">'+l.bookTitle+'</div>':'')+'<div class="ig-date">'+(l.date||'')+'</div></div></div>';};
      const rest=myLogs.slice(6);
      return '<div style="margin-top:14px"><div style="font-size:var(--fs-md);font-weight:700;color:var(--navy);margin-bottom:8px">📸 리딩로그 <span style="font-size:var(--fs-sm);font-weight:600;color:var(--slate)">'+myLogs.length+'개</span></div>'
        +'<div class="ig-strip">'+myLogs.slice(0,6).map(_lg).join('')+'</div>'
        +(rest.length?'<div class="ig-strip" id="stu-rdlog-more" style="display:none;margin-top:8px">'+rest.map(_lg).join('')+'</div>'
          +'<div style="text-align:center;margin-top:8px"><button class="btn bo bsm" id="stu-rdlog-btn" style="border-radius:var(--rpill)" onclick="stuRdLogMore()">더 보기 ('+rest.length+'개) ▾</button></div>':'')
        +'</div>';
    })()}
  </div>`;
  polishStudentCmt(givenName);
  if(stuNotifyState(sid).on)ensureStuReminderLoop(sid); // 알림 켜져 있으면 리마인더 루프 유지
  if(typeof _stuPushRow==='function')_stuPushRow(sid);   // 서버 푸시 구독 상태 표시
  // 브라우저가 구독을 갱신하면 서비스워커가 알려준다 → 조용히 다시 올린다
  if(!window._ppPushMsgBound&&navigator.serviceWorker){
    window._ppPushMsgBound=true;
    navigator.serviceWorker.addEventListener('message',async e=>{
      if(!e.data||e.data.type!=='pp-push-resubscribe')return;
      const stu=DB.stus().find(x=>x.id===currentStudentSid);
      if(stu)await ppPushEnable(stu.id,stu.name,'student');
    });
  }
  setTimeout(()=>_vocabHwAutoCheck(sid).catch(()=>{}),400); // 이미 20개 채웠는데 미체크면 보정 (다른 기기 학습 등)
  if(typeof ppRevealScan==='function')ppRevealScan('#stu-hw-card .hw-check-card'); // 퀘스트 카드가 차례로 올라오게
  if(typeof rsHomeHook==='function')rsHomeHook(sid);   // 청독과 섀도잉 — 열린 묶음이 있을 때만 카드 (readshadow.js)
}
function stuRdLogMore(){
  const m=document.getElementById('stu-rdlog-more');if(!m)return;
  const on=m.style.display==='none';
  m.style.display=on?'':'none';
  const b=document.getElementById('stu-rdlog-btn');
  if(b)b.textContent=on?'접기 ▴':('더 보기 ('+m.querySelectorAll('.ig-card').length+'개) ▾');
}
function handleHomeAsgnAudio(e,asgnId,sid){
  const f=e.target.files[0];if(!f)return;
  homeAsgnAudioBlob=f;homeAsgnCurrentId=asgnId;
  const url=URL.createObjectURL(f);
  const player=document.getElementById(`home-asgn-player-${asgnId}`);
  const preview=document.getElementById(`home-asgn-preview-${asgnId}`);
  if(player)player.src=url;
  if(preview)preview.style.display='block';
}
async function submitHomeAsgnHw(sid,asgnId){
  if(!homeAsgnAudioBlob||homeAsgnCurrentId!==asgnId){toast('녹음 파일을 선택해 주세요');return;}
  hwAudioBlob=homeAsgnAudioBlob;hwAudioUrl='';
  await submitHomework(sid,asgnId);
  homeAsgnAudioBlob=null;homeAsgnCurrentId='';
  renderStudentHome(sid);
}
let vocabDeckFilter=null;
function openVocabForAssignment(sid,asgnId){
  if(!ppWordAppOn()){swStuTab('st-vocab');return;}   // 앱 단어 학습을 끈 동안은 '다음 테스트 단어' 로
  const a=(_cache.assignments||[]).find(x=>x.id===asgnId);
  vocabDeckFilter=a&&a.words?.length?{words:a.words,asgnId}:null;
  window._vcGo=true;          // 숙제에서 들어온 길도 바로 카드로
  swStuTab('st-vocab');
}

// ── 단원 3단계 복습 ──
let _urState={tbId:'',unitKey:'',tb:null,words:[],step:1};

function openUnitReview(tbId,unitKey0){
  const tb=(_cache.globalTextbooks||[]).find(b=>b.id===tbId);
  if(!tb)return toast('교재 정보가 없습니다');
  const unitKey=(typeof ppUnitKeyOf==='function')?ppUnitKeyOf(tb,unitKey0):unitKey0;
  const words=tuNormWords(tb.units?.[unitKey]||[]);
  _urState={tbId,unitKey,tb,words,step:1,ttsLevel:ttsLevelForTb(tb)};
  document.getElementById('ur-title').textContent=tb.title||'복습';
  document.getElementById('ur-sub').textContent=unitKey+(tb.unitTitles?.[unitKey]?' — '+tb.unitTitles[unitKey]:'');
  stopSpeak();
  renderUrStep(1);
  openM('m-unit-review');
}

function renderUrStep(step){
  _urState.step=step;
  [1,2,3].forEach(n=>{
    const btn=document.getElementById('ur-step-'+n);if(!btn)return;
    const active=n===step;
    btn.style.flex='1';btn.style.padding='10px';btn.style.fontWeight=active?'700':'400';
    btn.style.borderBottom=active?'3px solid var(--teal)':'3px solid transparent';
    btn.style.color=active?'var(--teal)':'var(--slate)';
    btn.style.background='none';btn.style.border='none';
    btn.style.borderBottom=active?'3px solid var(--teal)':'3px solid transparent';
    btn.style.cursor='pointer';btn.style.fontSize='13px';
  });
  const body=document.getElementById('ur-body');
  const footer=document.getElementById('ur-footer');
  if(!body||!footer)return;
  if(step===1)renderUrWords(_urState.tb,body,footer);
  else if(step===2)renderUrText(_urState.tb,body,footer);
  else if(step===3)renderUrPatterns(_urState.tb,body,footer);
}

// Step 1: 단어 확인 (KO 보이고 EN 탭하면 공개)
function renderUrWords(tb,body,footer){
  const words=_urState.words;
  if(!words.length){
    body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:var(--fs-base)">단어 목록이 없습니다</div>';
    footer.innerHTML='';return;
  }
  body.innerHTML=`<div style="padding:12px 16px;display:flex;flex-direction:column;gap:8px">
    ${words.map((w,i)=>`<div id="ur-word-row-${i}" onclick="urRevealWord(${i},'${(w.word||'').replace(/'/g,"\\'")}','${(w.ko||'').replace(/'/g,"\\'")}','${(w.pos||'').replace(/'/g,"\\'")}',this)" style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:#fff;border:1.5px solid var(--border);border-radius:var(--rs);cursor:pointer;transition:border-color .15s">
      <div style="flex:1">
        <span id="ur-word-ko-${i}" style="font-size:var(--fs-lg);font-weight:600;color:var(--navy)">${w.ko||'—'}</span>
        ${w.pos?`<span style="font-size:var(--fs-sm);color:var(--slate);margin-left:5px">[${POS_KO[w.pos]||w.pos}]</span>`:''}
      </div>
      <div style="text-align:right">
        <span id="ur-word-en-${i}" style="font-size:var(--fs-lg);font-weight:700;color:var(--teal);opacity:0;transition:opacity .2s">${w.word||''}</span>
        <span id="ur-word-ck-${i}" style="font-size:var(--fs-lg);margin-left:6px;opacity:0">✓</span>
      </div>
    </div>`).join('')}
  </div>`;
  footer.innerHTML=`<div style="display:flex;gap:8px">
    <button class="btn ba" id="ur-reveal-all-btn" onclick="urToggleAll()" style="flex:1">전체 보기</button>
    <button class="btn bt" onclick="renderUrStep(2)" style="flex:1">다음: 본문 읽기 →</button>
  </div>`;
}

function urRevealWord(idx,word,ko,pos,rowEl){
  const en=document.getElementById('ur-word-en-'+idx);
  if(en?.style.opacity==='1')return;
  const ck=document.getElementById('ur-word-ck-'+idx);
  if(en)en.style.opacity='1';
  if(ck){ck.style.opacity='1';ck.style.color='var(--teal)';}
  if(rowEl){rowEl.style.borderColor='var(--teal)';rowEl.style.cursor='default';}
  speakWord(word);
}

function urToggleAll(){
  const btn=document.getElementById('ur-reveal-all-btn');
  const firstEn=document.getElementById('ur-word-en-0');
  const isRevealed=firstEn?.style.opacity==='1';
  _urState.words.forEach((w,i)=>{
    const en=document.getElementById('ur-word-en-'+i);
    const ck=document.getElementById('ur-word-ck-'+i);
    const row=document.getElementById('ur-word-row-'+i);
    if(isRevealed){
      if(en)en.style.opacity='0';if(ck)ck.style.opacity='0';
      if(row){row.style.borderColor='var(--border)';row.style.cursor='pointer';}
    }else{
      if(en)en.style.opacity='1';if(ck){ck.style.opacity='1';ck.style.color='var(--teal)';}
      if(row){row.style.borderColor='var(--teal)';row.style.cursor='default';}
    }
  });
  if(btn)btn.textContent=isRevealed?'전체 보기':'전체 숨기기';
}

// 단원의 스크립트 목록 (리스닝 TR A/B/C…) — 없으면 null
function urScriptsOf(tb,unitKey){
  const s=tb?.unitScripts?.[unitKey];
  return Array.isArray(s)&&s.length?s:null;
}
function urPickScript(i){
  _urState.scriptIdx=i;
  stopSpeak();
  renderUrStep(2);
}
// Step 2: 본문 읽기
function renderUrText(tb,body,footer){
  const unitKey=_urState.unitKey;
  const scripts=urScriptsOf(tb,unitKey);
  if(scripts&&(_urState.scriptIdx==null||_urState.scriptIdx>=scripts.length))_urState.scriptIdx=0;
  // 스크립트가 여러 개면 고른 것만, 없으면 단원 본문 전체
  const text=scripts?(scripts[_urState.scriptIdx]?.text||''):(tb.unitTexts?.[unitKey]||'');
  const audioUrl=tb.unitAudio?.[unitKey]||'';
  const link=tb.unitLinks?.[unitKey]||'';
  const words=_urState.words;
  const hasPatterns=!!(tb.unitPatterns?.[unitKey]||'').trim();

  if(!text){
    body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:var(--fs-base)">이 단원에 등록된 원문이 없습니다</div>';
    footer.innerHTML=`<button class="btn bt" style="width:100%" onclick="renderUrStep(${hasPatterns?3:1})">← 돌아가기</button>`;
    return;
  }

  if(!_urState.ttsLevel)_urState.ttsLevel=ttsLevelForTb(tb);
  const sentHtml=ttsSentHtml(text,words,'ur-ls-',_urState.ttsLevel);
  let audioHtml='';
  if(audioUrl){
    audioHtml=`<audio controls src="${audioUrl}" style="width:100%;height:32px;margin-bottom:8px"></audio>`;
  }else{
    audioHtml=`<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap">
      <button id="ur-tts-btn" class="btn bt bsm" onclick="urListenPlay()" style="border-radius:var(--rpill);padding:6px 14px">▶ 듣기</button>
      <button class="btn ba bsm" onclick="stopSpeak();const b=document.getElementById('ur-tts-btn');if(b)b.textContent='▶ 듣기'" style="border-radius:var(--rpill);padding:6px 12px">■ 정지</button>
      ${ttsLevelSeg(_urState.ttsLevel,'urSetTtsLevel')}
    </div>
    <div style="font-size:var(--fs-sm);color:var(--slate);margin-bottom:8px">속도: 교재 수준에 맞춰 <b>${TTS_LEVELS[_urState.ttsLevel]?.short||'중급'}</b> 자동 선택 · 문장 하이라이트를 따라 읽으세요</div>`;
  }

  // 스크립트가 여러 개인 단원(리스닝 TR A/B/C…): 골라서 하나씩 듣고 따라 읽기
  const scriptBar=(scripts&&scripts.length>1)?`<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:10px;align-items:center">
    <span style="font-size:var(--fs-md);color:var(--slate);white-space:nowrap">🎧 대화 ${scripts.length}개</span>
    ${scripts.map((s,i)=>`<button class="btn ${i===_urState.scriptIdx?'bt':'ba'} bsm" style="border-radius:var(--rpill);padding:5px 12px;font-size:var(--fs-md)" onclick="urPickScript(${i})">${escAttr(s.label||('스크립트 '+(i+1)))}</button>`).join('')}
  </div>`:'';

  body.innerHTML=`<div style="padding:12px 16px">
    ${scriptBar}
    ${audioHtml}
    ${link?`<a href="${link}" target="_blank" rel="noopener" class="btn ba bsm" style="display:inline-flex;align-items:center;gap:5px;margin-bottom:10px;border-radius:var(--rpill);padding:6px 14px">🔗 심화 자료</a>`:''}
    <div id="ur-text-body" style="font-size:var(--fs-lg);line-height:1.85;color:var(--navy);letter-spacing:.01em">${sentHtml}</div>
  </div>`;

  footer.innerHTML=`<button class="btn bt" style="width:100%" onclick="renderUrStep(${hasPatterns?3:1})">${hasPatterns?'다음: 패턴 드릴 →':'← 처음으로'}</button>`;
}


// Step 3: 패턴 드릴
function renderUrPatterns(tb,body,footer){
  const unitKey=_urState.unitKey;
  const raw=(tb.unitPatterns?.[unitKey]||'').trim();
  const lines=raw.split('\n').map(l=>l.trim()).filter(Boolean);

  if(!lines.length){
    body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:var(--fs-base)">이 단원에 등록된 패턴 드릴이 없습니다</div>';
    footer.innerHTML=`<button class="btn bt" style="width:100%" onclick="renderUrStep(2)">← 본문으로</button>`;
    return;
  }

  body.innerHTML=`<div style="padding:12px 16px;display:flex;flex-direction:column;gap:8px">
    ${lines.map((ln,i)=>`<div id="ur-pat-row-${i}" style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:#fff;border:1.5px solid var(--border);border-radius:var(--rs)">
      <button onclick="urPlayPattern(${i})" style="width:32px;height:32px;border-radius:50%;border:none;background:var(--tl);color:var(--teal);font-size:var(--fs-lg);cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center">▶</button>
      <span id="ur-pat-text-${i}" style="font-size:var(--fs-lg);color:var(--navy);line-height:1.5">${ln}</span>
    </div>`).join('')}
  </div>`;

  footer.innerHTML=`<div style="display:flex;gap:8px">
    <button class="btn ba" onclick="urPlayAllPatterns()" style="flex:1">🔊 전체 재생</button>
    <button class="btn bt" onclick="closeM('m-unit-review');stopSpeak()" style="flex:1">✓ 완료</button>
  </div>`;
}

function urTtsL(){return TTS_LEVELS[_urState?.ttsLevel]||TTS_LEVELS.intermediate;}
async function urPlayPattern(idx){
  const raw=(_urState.tb?.unitPatterns?.[_urState.unitKey]||'').trim();
  const lines=raw.split('\n').map(l=>l.trim()).filter(Boolean);
  const line=lines[idx];if(!line)return;
  stopSpeak();
  const L=urTtsL();
  const row=document.getElementById('ur-pat-row-'+idx);
  document.querySelectorAll('[id^="ur-pat-row-"]').forEach(el=>el.style.borderColor='var(--border)');
  if(row)row.style.borderColor='var(--teal)';
  await speakSmart(line,{el:L.el,tts:L.tts});
  if(row)row.style.borderColor='var(--border)';
}

async function urPlayAllPatterns(){
  const raw=(_urState.tb?.unitPatterns?.[_urState.unitKey]||'').trim();
  const lines=raw.split('\n').map(l=>l.trim()).filter(Boolean);
  if(!lines.length)return;
  stopSpeak();
  const tok=_seqTok;
  const L=urTtsL();
  for(let idx=0;idx<lines.length;idx++){
    if(tok!==_seqTok)return; // 다른 재생/정지로 취소됨
    document.querySelectorAll('[id^="ur-pat-row-"]').forEach(el=>el.style.borderColor='var(--border)');
    const row=document.getElementById('ur-pat-row-'+idx);
    if(row){row.style.borderColor='var(--teal)';row.scrollIntoView({behavior:'smooth',block:'nearest'});}
    await speakSmart(lines[idx],{el:L.el,tts:L.tts});
    if(row)row.style.borderColor='var(--border)';
    await new Promise(r=>setTimeout(r,L.gap)); // 문장 사이 쉼 (레벨별)
  }
}

// ── 단원 원문 읽기 ──
let _seqTok=0; // 순차 재생 취소 토큰 (새 재생/정지 시 증가)
function stopSpeak(){_seqTok++;try{window.speechSynthesis?.cancel();}catch(e){}if(typeof stopSmartAudio==='function')stopSmartAudio();if(typeof ppSongPause==='function')ppSongPause();}

function openUnitRead(tbId,unitKey){
  const tb=(_cache.globalTextbooks||[]).find(b=>b.id===tbId);
  if(!tb)return toast('교재 정보가 없습니다');
  const text=tb.unitTexts?.[unitKey]||'';
  const audioUrl=tb.unitAudio?.[unitKey]||'';
  const link=tb.unitLinks?.[unitKey]||'';
  const words=tuNormWords(tb.units?.[unitKey]||[]);

  document.getElementById('unit-read-title').textContent=tb.title||'원문 읽기';
  document.getElementById('unit-read-sub').textContent=unitKey+(tb.unitTitles?.[unitKey]?' — '+tb.unitTitles[unitKey]:'');

  // 노래 단원(유튜브 링크)은 앱 안에서 보고 가사를 따라 부른다. 아래 원문 읽기 길은 그대로다.
  const _songVid=(typeof ppYouTubeId==='function')?ppYouTubeId(link):'';
  if(_songVid)return ppSongOpen(tb,unitKey,_songVid,words);

  const audioEl=document.getElementById('unit-read-audio');
  if(audioUrl){
    audioEl.innerHTML=`<audio controls src="${audioUrl}" style="width:100%;height:32px"></audio>`;
  }else if(text){
    audioEl.innerHTML=`<div style="display:flex;gap:8px;align-items:center">
      <button id="tts-play-btn" class="btn bt bsm" onclick="startUnitTTS()" style="border-radius:var(--rpill);padding:6px 14px">▶ 듣기</button>
      <button class="btn ba bsm" onclick="stopSpeak();const b=document.getElementById('tts-play-btn');if(b)b.textContent='▶ 듣기'" style="border-radius:var(--rpill);padding:6px 12px">■ 정지</button>
      <span style="font-size:var(--fs-sm);color:var(--slate)">업로드 오디오 없음</span>
    </div>`;
  }else{
    audioEl.innerHTML='';
  }

  const linkDiv=document.getElementById('unit-read-link');
  if(link){
    linkDiv.style.display='';
    const a=document.getElementById('unit-read-link-btn');
    if(a)a.href=link;
  }else{
    linkDiv.style.display='none';
  }

  const bodyEl=document.getElementById('unit-read-body');
  if(!text){
    bodyEl.innerHTML='<div style="text-align:center;padding:2rem;color:var(--slate);font-size:var(--fs-base)">이 단원에 등록된 원문이 없습니다.</div>';
  }else{
    bodyEl.innerHTML=ppDialogBodyHtml(text,words);
  }
  // 읽을 텍스트는 따로 들고 있는다 — 화면의 innerText 에는 화자 배지가 섞여 있다
  window._urReadText=(typeof ppDialogText==='function')?ppDialogText(text):text;

  stopSpeak();
  openM('m-unit-read');
  _urTeacherTtsBtn(tb,unitKey);
}
// ⓒ 긴 단원 음성은 선생님만 만든다. 학생에게는 이 버튼이 보이지 않는다.
function ppIsTeacherView(){
  try{
    if(typeof ppSandbox==='function'&&ppSandbox())return false;   // 체험 모드는 학생 화면이다
    const s=(typeof loadSession==='function')?loadSession():null;
    return !!(s&&s.role==='teacher');
  }catch(e){return false;}
}
async function _urTeacherTtsBtn(tb,unitKey){
  const host=document.getElementById('unit-read-audio');
  if(!host||!ppIsTeacherView())return;
  if(typeof ppIsSongTb==='function'&&ppIsSongTb(tb))return;      // 노래 교재는 ElevenLabs 를 쓰지 않는다
  if(tb.unitAudio&&tb.unitAudio[unitKey])return;                 // 출판사 음원이 있으면 그걸 쓴다
  const raw=(tb.unitTexts&&tb.unitTexts[unitKey])||'';
  const text=((typeof ppDialogText==='function')?ppDialogText(raw):raw)||'';
  const max=(typeof ppTtsAutoMax==='function')?ppTtsAutoMax():600;
  if(!text.trim()||text.length<=max)return;
  const cfg=(typeof elevenCfg==='function')?elevenCfg():null;if(!cfg)return;
  const lvl=(typeof ttsLevelForTb==='function')?ttsLevelForTb(tb):'intermediate';
  const speed=(TTS_LEVELS[lvl]&&TTS_LEVELS[lvl].gen)||1;
  let has=false;
  try{has=await elevenHasPassage(raw,cfg,speed);}catch(e){}
  if(has)return;
  const pct=(typeof ppTtsSharePct==='function')?ppTtsSharePct(text.length):0;
  const div=document.createElement('div');
  div.id='ur-tts-make';div.style.marginTop='8px';
  div.innerHTML='<button class="btn ba bsm" onclick="urMakeUnitAudio(\''+tb.id+'\',\''+String(unitKey).replace(/'/g,"\\'")+'\')">🎙 이 단원 음성 만들기 ('
    +text.length.toLocaleString()+'자'+(pct?' · 이번 달 남은 몫의 '+pct+'%':'')+')</button>'
    +'<div style="font-size:var(--fs-sm);color:var(--neutral);margin-top:3px">선생님에게만 보입니다 — 학생 화면은 지금 브라우저 음성으로 들립니다</div>';
  host.appendChild(div);
}
async function urMakeUnitAudio(tbId,unitKey){
  const tb=(_cache.globalTextbooks||[]).find(b=>b.id===tbId);if(!tb)return;
  const raw=(tb.unitTexts&&tb.unitTexts[unitKey])||'';
  const text=((typeof ppDialogText==='function')?ppDialogText(raw):raw)||'';
  const cfg=(typeof elevenCfg==='function')?elevenCfg():null;if(!cfg)return toast('음성 키가 없습니다');
  const pct=(typeof ppTtsSharePct==='function')?ppTtsSharePct(text.length):0;
  const uline=(typeof ppTtsUsageLine==='function')?ppTtsUsageLine():'';
  askConfirm('이 단원 음성 만들기',
    text.length.toLocaleString()+'자를 만듭니다'+(pct?' — 이번 달 남은 몫의 '+pct+'%':'')+'.'
    +(uline?' ('+uline+')':'')+' 한 번 만들면 학생은 그 음원을 그대로 듣습니다.',
    '만들기','bt',async()=>{
      const d=document.getElementById('ur-tts-make');
      if(d)d.innerHTML='<span style="font-size:var(--fs-sm);color:var(--slate)">만들고 있어요... (글자 수에 따라 10~40초)</span>';
      const lvl=(typeof ttsLevelForTb==='function')?ttsLevelForTb(tb):'intermediate';
      const speed=(TTS_LEVELS[lvl]&&TTS_LEVELS[lvl].gen)||1;
      try{
        await elevenGetPassageAudio(raw,cfg,speed,{auto:false});
        if(typeof ppProbeTtsProxy==='function')await ppProbeTtsProxy();
        if(d)d.innerHTML='<span style="font-size:var(--fs-sm);color:var(--okt)">✓ 만들었습니다 — 이제 학생도 이 음원으로 듣습니다</span>';
      }catch(e){
        const capped=!!window._ttsCap;
        if(d)d.innerHTML='<span style="font-size:var(--fs-sm);color:var(--coral)">'+(capped?'이번 달 음성 한도를 넘었어요':'실패: '+(e.message||''))+'</span>';
      }
    });
}

// 대화문 본문을 줄 단위로 그린다 — 화자는 배지, 본문엔 라벨 없음.
// (단원 복습 모달은 ttsSentHtml 을 쓰지 않아 따로 필요하다)
function ppDialogBodyHtml(text,words){
  const p=(typeof ppParseDialog==='function')?ppParseDialog(text):{dialog:false};
  if(!p.dialog)return _renderHighlightedText(text,words);
  return p.lines.map(l=>
    '<div style="margin:0 0 8px">'
    +((l.label&&typeof ppSpeakerBadge==='function')?ppSpeakerBadge(l.label):'')
    +_renderHighlightedText(l.text,words)+'</div>').join('');
}
function _renderHighlightedText(text,words){
  const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  if(!words.length)return esc(text).replace(/\n/g,'<br>');
  const sorted=[...words].filter(w=>w.word).sort((a,b)=>b.word.length-a.word.length);
  if(!sorted.length)return esc(text).replace(/\n/g,'<br>');
  const wordMap={};sorted.forEach(w=>{wordMap[w.word.toLowerCase()]=w;});
  const reStr=sorted.map(w=>w.word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  const re=new RegExp('\\b('+reStr+')\\b','gi');
  return esc(text).replace(re,match=>{
    const key=match.toLowerCase();
    const w=wordMap[key]||sorted.find(x=>x.word.toLowerCase()===key);
    if(!w)return match;
    const ko=(w.ko||'').replace(/\\/g,'\\\\').replace(/'/g,"\\'");
    const pos=(w.pos||'').replace(/'/g,"\\'");
    return`<span onclick="showUnitWordPopup(event,'${w.word.replace(/'/g,"\\'")}','${ko}','${pos}')" style="background:rgba(27,94,74,.22);border-radius:var(--r-ctl);padding:0 2px;cursor:pointer;font-weight:700;color:var(--teal)">${match}</span>`;
  }).replace(/\n/g,'<br>');
}

function showUnitWordPopup(event,word,ko,pos){
  event.stopPropagation();
  if(typeof ppSongPause==='function')ppSongPause();   // 노래 중이면 멈춘다 — 단어 소리가 노래에 묻히지 않게 (다시 틀기는 학생이 ▶ 로)
  speakWord(word);
  const popup=document.getElementById('unit-word-popup');if(!popup)return;
  document.getElementById('uwp-word').textContent=word;
  document.getElementById('uwp-pos').textContent=pos?'['+pos+']':'';
  document.getElementById('uwp-ko').textContent=ko||'—';
  popup.style.display='block';
  const x=Math.min(event.clientX,window.innerWidth-215);
  const y=Math.min(event.clientY+16,window.innerHeight-90);
  popup.style.left=x+'px';popup.style.top=y+'px';
  clearTimeout(popup._t);
  popup._t=setTimeout(()=>{popup.style.display='none';},2800);
}

async function startUnitTTS(){
  const body=document.getElementById('unit-read-body');if(!body)return;
  // 화면 글자(innerText)에는 화자 배지가 섞여 있다 → 모달을 열 때 담아 둔 텍스트를 읽는다
  const text=String(window._urReadText||body.innerText||'').trim();if(!text)return;
  stopSpeak();
  const btn=document.getElementById('tts-play-btn');if(btn)btn.textContent='▶ 재생 중...';
  await speakSmart(text,0.85); // 원어민 음원 → 브라우저 음성 사슬을 그대로 탄다
  const b2=document.getElementById('tts-play-btn');if(b2)b2.textContent='▶ 듣기';
}



// ── 노래 모드 (앱 안 유튜브 + 가사 따라 부르기) ─────────────────────
// 노래 교재(songBook)의 단원 링크는 유튜브 영상이다. 밖으로 나가지 않고 여기서 본다.
// 가사는 열 때 LRCLIB 에서 받아 그 기기에만 캐시한다 (교재 DB 에는 넣지 않는다).
// 노래 단원은 ElevenLabs 를 부르지 않는다 — 원어민 음원은 노래 자체다.
let _songState=null,_ytReadyP=null;
const PP_YT_API='https://www.youtube.com/iframe_api';

function _sEsc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
// onclick 속성 안에 들어갈 JS 문자열 리터럴 (따옴표·역슬래시·꺾쇠 모두 안전하게)
function _sArg(s){
  return "'"+String(s==null?'':s).replace(/\\/g,'\\\\').replace(/'/g,"\\'")
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')+"'";
}

// 유튜브 IFrame API 는 한 번만 싣는다
function _ytApi(){
  if(window.YT&&window.YT.Player)return Promise.resolve(window.YT);
  if(_ytReadyP)return _ytReadyP;
  _ytReadyP=new Promise((res,rej)=>{
    const prev=window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady=function(){try{if(typeof prev==='function')prev();}catch(e){}res(window.YT);};
    if(!document.querySelector('script[src="'+PP_YT_API+'"]')){
      const s=document.createElement('script');
      s.src=PP_YT_API;s.async=true;
      s.onerror=()=>rej(new Error('YT_LOAD'));
      document.head.appendChild(s);
    }
    setTimeout(()=>{if(!(window.YT&&window.YT.Player))rej(new Error('YT_TIMEOUT'));},12000);
  }).catch(e=>{_ytReadyP=null;throw e;});
  return _ytReadyP;
}

function ppSongOpen(tb,unitKey,vid,words){
  ppSongDestroy();
  stopSpeak();
  window._urReadText='';                      // 브라우저 음성이 가사를 읽지 않게
  const lyrId=String((tb.unitLyricsId&&tb.unitLyricsId[unitKey])||'').trim();
  _songState={tbId:tb.id,unitKey:unitKey,vid:vid,lyrId:lyrId,words:words||[],
    lines:[],src:'',synced:false,offset:ppLrcOffset(tb,unitKey),cur:-2,
    sync:false,timer:null,player:null,scrollAt:0,
    chipsOpen:(typeof window!=='undefined'&&window.innerWidth>480)};
  const audioEl=document.getElementById('unit-read-audio');
  if(audioEl)audioEl.innerHTML='<div class="song-box"><div class="song-ratio"><div id="song-yt"></div></div></div>';
  const linkDiv=document.getElementById('unit-read-link');
  if(linkDiv)linkDiv.style.display='none';     // 유튜브로 나가는 '심화 학습 앱 열기' 는 감춘다
  const bodyEl=document.getElementById('unit-read-body');
  if(bodyEl)bodyEl.innerHTML='<div class="song-pane"><div class="song-wait">가사를 불러오는 중...</div></div>';
  openM('m-unit-read');
  _songMount(vid);
  _songLoadLyrics(tb,unitKey);
}

async function _songMount(vid){
  let YTa=null;
  try{YTa=await _ytApi();}catch(e){return _songBlocked('유튜브 플레이어를 불러오지 못했어요',vid);}
  const S=_songState;
  if(!S||S.vid!==vid||!document.getElementById('song-yt'))return;
  try{
    S.player=new YTa.Player('song-yt',{
      host:'https://www.youtube-nocookie.com',
      videoId:vid,
      playerVars:{playsinline:1,rel:0,modestbranding:1},
      events:{
        onStateChange:e=>{
          const playing=(e&&e.data===1);
          _songTimer(playing);
          if(playing){if(_songState)_songState.cur=-2;_songTick();}
        },
        // 101·150(임베드 금지)·153·100(삭제)·2·5 — 앱 안에서는 못 튼다
        onError:e=>{
          console.warn('노래 영상 재생 불가 — 코드',e&&e.data,'·',vid);
          _songBlocked('이 영상은 앱 안에서 재생이 막혀 있어요',vid);
        }
      }
    });
  }catch(e){_songBlocked('플레이어를 만들지 못했어요',vid);}
}

// 임베드가 막힌 영상 — 이때만 유튜브로 나가는 작은 링크를 둔다
function _songBlocked(msg,vid){
  _songTimer(false);
  const host=document.getElementById('unit-read-audio');
  if(!host)return;
  host.innerHTML='<div class="song-blocked"><div>'+_sEsc(msg)+'</div>'
    +'<a href="https://www.youtube.com/watch?v='+encodeURIComponent(vid)+'" target="_blank" rel="noopener">유튜브에서 열기 →</a></div>';
}

function _songTimer(on){
  const S=_songState;
  if(S&&S.timer){clearInterval(S.timer);S.timer=null;}
  if(on&&S)S.timer=setInterval(_songTick,200);
}

// 가사: 기기 캐시 → LRCLIB. 받은 것은 localStorage 에만 둔다.
async function ppSongLyrics(lyrId){
  const key='pp_lrc_'+lyrId;
  try{
    const c=JSON.parse(localStorage.getItem(key)||'null');
    if(c&&(c.synced||c.plain))return c;
  }catch(e){}
  const r=await fetch('https://lrclib.net/api/get/'+encodeURIComponent(lyrId),{signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw new Error('LRCLIB '+r.status);
  const d=await r.json();
  const out={synced:String(d.syncedLyrics||''),plain:String(d.plainLyrics||''),at:Date.now()};
  try{localStorage.setItem(key,JSON.stringify(out));}catch(e){}
  return out;
}

function _songPlainLines(txt){
  const ls=String(txt||'').split(/\r?\n/).map(s=>s.trim());
  while(ls.length&&!ls[0])ls.shift();
  while(ls.length&&!ls[ls.length-1])ls.pop();
  return ls.map(s=>({t:-1,text:s}));
}

// 고르는 순서: 가사 id 의 싱크 가사 → 선생님이 넣은 본문 → 가사 id 의 줄글 가사
async function _songLoadLyrics(tb,unitKey){
  const S=_songState;if(!S)return;
  const own=(tb.unitTexts&&tb.unitTexts[unitKey])||'';
  let synced='',plain='';
  if(S.lyrId){
    try{const d=await ppSongLyrics(S.lyrId);synced=d.synced||'';plain=d.plain||'';}
    catch(e){console.warn('가사 받기 실패:',e.message);}
  }
  if(_songState!==S)return;                    // 그사이 다른 노래를 열었다
  if(synced){const ls=ppParseLrc(synced);if(ls.length){S.lines=ls;S.src='LRCLIB';S.synced=true;}}
  if(!S.lines.length&&own){S.lines=_songPlainLines(own);S.src='선생님이 넣은 가사';}
  if(!S.lines.length&&plain){S.lines=_songPlainLines(plain);S.src='LRCLIB';}
  _songRender();
}

// 단원 단어 → 가사에서 찾을 꼴 (-s/-es/-ed/-ing, 불규칙 v2/v3, 구동사는 공백 그대로)
function _songWordRe(words){
  const map={},forms=[];
  (words||[]).forEach(w=>{
    const base=String(w&&w.word||'').trim();
    if(!base)return;
    const set=[base];
    [w.v2,w.v3].forEach(v=>String(v||'').split(/[,/·]/).forEach(x=>{const t=x.trim();if(t)set.push(t);}));
    if(!/\s/.test(base)){
      set.push(base+'s',base+'es',base+'ed',base+'ing');
      if(/[^aeiou]y$/i.test(base))set.push(base.slice(0,-1)+'ies',base.slice(0,-1)+'ied');
      if(/e$/i.test(base))set.push(base.slice(0,-1)+'ing',base+'d');
      if(base.length>2&&/[bdgklmnprt]$/i.test(base)&&/[aeiou]$/i.test(base.slice(-2,-1)))
        set.push(base+base.slice(-1)+'ing',base+base.slice(-1)+'ed');   // stop → stopping
    }
    set.forEach(f=>{
      const k=f.toLowerCase();
      if(!k||map[k])return;
      map[k]={word:base,ko:w.ko||'',pos:w.pos||''};
      forms.push(f);
    });
  });
  if(!forms.length)return{map:map,re:null};
  forms.sort((a,b)=>b.length-a.length);
  const reStr=forms.map(f=>f.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  return {map:map,re:new RegExp('\\b('+reStr+')\\b','gi')};
}

function _songLineHtml(text,map,re){
  const t=_sEsc(text);
  if(!re)return t;
  return t.replace(re,m=>{
    const w=map[m.toLowerCase()];
    if(!w)return m;
    return '<u class="lrc-w" onclick="event.stopPropagation();showUnitWordPopup(event,'
      +_sArg(w.word)+','+_sArg(w.ko)+','+_sArg(w.pos)+')">'+m+'</u>';
  });
}

function _songSyncBar(teacher){
  const S=_songState;
  const sh=(S.offset>0?'+':'')+S.offset.toFixed(1);
  return '<div class="song-sync">'
    +'<button class="song-sbtn" onclick="ppSongOffset(-0.5)">가사 −0.5초</button>'
    +'<button class="song-sbtn" onclick="ppSongOffset(0.5)">+0.5초</button>'
    +'<span class="song-off" id="song-off">보정 '+sh+'초</span>'
    +'<button class="song-sbtn'+(S.sync?' on':'')+'" onclick="ppSongSync()">'
      +(S.sync?'✓ 싱크 맞추는 중':'싱크 맞추기')+'</button>'
    +(teacher?'<button class="song-sbtn" onclick="ppSongSaveOffset()">💾 이 곡 보정 저장</button>':'')
    +'</div>';
}

function _songRender(){
  const S=_songState;if(!S)return;
  const body=document.getElementById('unit-read-body');if(!body)return;
  const wr=_songWordRe(S.words);
  const chips=(S.words||[]).filter(w=>w&&w.word);
  const teacher=(typeof ppIsTeacherView==='function')&&ppIsTeacherView();
  const lrc=S.lines.length
    ? S.lines.map((l,i)=>l.text
        ?'<div class="lrc-l" data-i="'+i+'"'+(S.synced?' onclick="ppSongLineClick('+i+')"':'')+'>'
           +_songLineHtml(l.text,wr.map,wr.re)+'</div>'
        :'<div class="lrc-gap"></div>').join('')
    : '<div class="song-wait">가사를 불러오지 못했어요</div>';
  body.innerHTML='<div class="song-pane">'
    +(chips.length?'<div class="song-chiphead"><span>🎵 이 노래 단어 '+chips.length+'개</span>'
      +'<button class="song-more" onclick="ppSongChips()">'+(S.chipsOpen?'접기':'더 보기')+'</button></div>'
      +'<div id="song-chips" class="song-chips'+(S.chipsOpen?'':' clamp')+'">'
      +chips.map(w=>'<button class="song-chip" onclick="showUnitWordPopup(event,'
        +_sArg(w.word)+','+_sArg(w.ko)+','+_sArg(w.pos)+')">'+_sEsc(w.word)
        +(w.ko?'<i>'+_sEsc(w.ko)+'</i>':'')+'</button>').join('')
      +'</div>':'')
    +(S.synced?_songSyncBar(teacher):'')
    +'<div id="song-lrc" class="song-lrc">'+lrc+'</div>'
    +(S.src?'<div class="song-src">가사: '+_sEsc(S.src)+'</div>':'')
    +'</div>';
  S.cur=-2;
  _songBindScroll();
  _songTick();
}

// 손으로 스크롤한 직후 3초는 자동 스크롤을 멈춘다
function _songBindScroll(){
  const sc=document.getElementById('unit-read-body');
  if(!sc||sc._songBound)return;
  sc._songBound=1;
  const mark=()=>{if(_songState)_songState.scrollAt=Date.now();};
  ['wheel','touchstart','touchmove','mousedown'].forEach(ev=>sc.addEventListener(ev,mark,{passive:true}));
}

function _songTick(){
  const S=_songState;
  if(!S||!S.synced||!S.lines.length||!S.player||!S.player.getCurrentTime)return;
  let t=0;
  try{t=S.player.getCurrentTime()||0;}catch(e){return;}
  t+=S.offset;
  let idx=-1;
  for(let i=0;i<S.lines.length;i++){if(S.lines[i].t<=t)idx=i;else break;}
  if(idx===S.cur)return;
  S.cur=idx;
  const box=document.getElementById('song-lrc');if(!box)return;
  box.querySelectorAll('.lrc-l').forEach(el=>el.classList.toggle('on',+el.dataset.i===idx));
  if(idx<0)return;
  if(Date.now()-(S.scrollAt||0)<3000)return;
  const el=box.querySelector('.lrc-l[data-i="'+idx+'"]');
  const sc=document.getElementById('unit-read-body');
  if(!el||!sc)return;
  // 가사 칸만 움직인다 (scrollIntoView 는 바깥 틀까지 끌어당긴다)
  const r=el.getBoundingClientRect(),rc=sc.getBoundingClientRect();
  const to=sc.scrollTop+(r.top-rc.top)-(rc.height/2-r.height/2);
  try{sc.scrollTo({top:Math.max(0,to),behavior:'smooth'});}catch(e){sc.scrollTop=Math.max(0,to);}
}

function ppSongLineClick(i){
  const S=_songState;if(!S||!S.lines[i])return;
  const line=S.lines[i];
  if(S.sync){
    let t=0;try{t=S.player&&S.player.getCurrentTime?S.player.getCurrentTime():0;}catch(e){}
    _songSetOffset(line.t-t);
    toast('이 줄에 맞췄어요 — 보정 '+(S.offset>0?'+':'')+S.offset.toFixed(1)+'초');
    return;
  }
  try{
    S.player.seekTo(Math.max(0,line.t-S.offset),true);
    S.player.playVideo();
  }catch(e){}
  S.cur=-2;
}

function _songSetOffset(v){
  const S=_songState;if(!S)return;
  S.offset=Math.round(v*10)/10;
  try{localStorage.setItem(ppLrcOffKey(S.tbId,S.unitKey),String(S.offset));}catch(e){}
  const el=document.getElementById('song-off');
  if(el)el.textContent='보정 '+(S.offset>0?'+':'')+S.offset.toFixed(1)+'초';
  S.cur=-2;_songTick();
}
function ppSongOffset(d){const S=_songState;if(S)_songSetOffset(S.offset+d);}
function ppSongSync(){
  const S=_songState;if(!S)return;
  S.sync=!S.sync;
  const bar=document.querySelector('.song-sync');
  if(bar)bar.outerHTML=_songSyncBar((typeof ppIsTeacherView==='function')&&ppIsTeacherView());
  toast(S.sync?'노래가 지금 부르는 줄을 눌러 주세요':'줄을 누르면 그 줄로 이동해요');
}
function ppSongChips(){
  const S=_songState;if(!S)return;
  S.chipsOpen=!S.chipsOpen;
  const box=document.getElementById('song-chips');
  if(box)box.classList.toggle('clamp',!S.chipsOpen);
  const btn=document.querySelector('.song-more');
  if(btn)btn.textContent=S.chipsOpen?'접기':'더 보기';
}

// 선생님만 — 이 곡의 보정값을 교재에 저장한다 (학생 화면은 기기에만 남는다)
async function ppSongSaveOffset(){
  const S=_songState;if(!S)return;
  if(typeof ppSandbox==='function'&&ppSandbox())return toast('선생님 화면에서 저장하세요');
  const tb=(_cache.globalTextbooks||[]).find(b=>b.id===S.tbId);
  if(!tb)return toast('교재 정보가 없습니다');
  const unitLyricsOffset={...(tb.unitLyricsOffset||{}),[S.unitKey]:S.offset};
  const updated={...tb,unitLyricsOffset:unitLyricsOffset};
  try{
    await supaUpsert('global_textbooks',tb.id,updated,null);
    const i=(_cache.globalTextbooks||[]).findIndex(b=>b.id===tb.id);
    if(i>=0)_cache.globalTextbooks[i]=updated;
    toast('이 곡 보정을 저장했어요 ('+(S.offset>0?'+':'')+S.offset.toFixed(1)+'초)');
  }catch(e){toast('저장 실패: '+(e.message||''));}
}

function ppSongPause(){
  const S=_songState;if(!S||!S.player)return;
  _songTimer(false);
  try{if(S.player.pauseVideo)S.player.pauseVideo();}catch(e){}
}
function ppSongDestroy(){
  const S=_songState;
  if(!S)return;
  _songTimer(false);
  _songState=null;
  try{if(S.player&&S.player.destroy)S.player.destroy();}catch(e){}
  const host=document.getElementById('unit-read-audio');
  const f=host&&host.querySelector('iframe');
  if(f&&f.parentNode)f.parentNode.removeChild(f);
}
// 배경(바깥)을 눌러 닫는 길에서도 소리가 남지 않게 — .mo 는 class 만 떼고 닫힌다
function _songBindBackdrop(){
  const m=document.getElementById('m-unit-read');
  if(!m||m._songBound)return;
  m._songBound=1;
  m.addEventListener('click',e=>{if(e.target===m){ppSongDestroy();stopAllStudentMedia();}});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',_songBindBackdrop);
else _songBindBackdrop();

// ── 학습 미션 플레이어 (class5 스타일 유닛 과제) ──
let _msState=null,_msRecBlob=null,_msTimerInt=null;

function openMissionPlayer(sid,asgnId){
  const a=(_cache.assignments||[]).find(x=>x.id===asgnId);
  if(!a)return toast('숙제 정보가 없습니다');
  const tb=missionFindTb(a.tbId);
  if(!tb)return toast('교재 정보가 없습니다');
  const missions=missionList(a,tb);
  _msState={a,tb,sid,missions,unitKey:a.unitKey,idx:0,ttsLevel:ttsLevelForTb(tb)};
  _msRecBlob=null;
  document.getElementById('ms-title').textContent='🎯 '+(a.bookTitle||tb.title||'유닛 숙제');
  document.getElementById('ms-sub').textContent=(a.unitKey||'')+(a.unitTitle?' — '+a.unitTitle:'');
  stopSpeak();
  const first=missions.findIndex(m=>!(a.progress||{})[m]);
  renderMsStep(first<0?0:first);
  openM('m-mission');
}
function closeMissionPlayer(){
  closeM('m-mission');stopSpeak();
  try{if(typeof msStopSR==='function')msStopSR();}catch(e){}
  try{if(_brRecorder&&_brRecorder.state==='recording')_brRecorder.stop();}catch(e){}
  clearInterval(_msTimerInt);_msTimerInt=null;
  // 미니게임/연습 상태 리셋 (다음 미션에 잔여 상태가 새지 않도록)
  _msCloze=null;_msScr=null;_msGame=null;_vocR=null;_vocS=null;_msRead=null;
  if(typeof _stStopTimer==='function')_stStopTimer();
  _stState=null;
  if(_msState)renderStudentHome(_msState.sid);
}
function msProgressPct(){
  const{a,missions}=_msState;const prog=a.progress||{};
  const d=missions.filter(m=>prog[m]).length;
  return missions.length?Math.round(d/missions.length*100):0;
}
function renderMsStep(i){
  const{a,missions}=_msState;
  if(i<0)i=0;if(i>=missions.length)i=missions.length-1;
  _msState.idx=i;
  stopSpeak();
  const prog=a.progress||{};
  const tabs=document.getElementById('ms-tabs');
  if(tabs)tabs.innerHTML=missions.map((m,n)=>{
    const d=MISSION_DEFS[m]||{icon:'',label:m};
    const done=!!prog[m];const active=n===i;
    return`<button onclick="renderMsStep(${n})" style="flex:1;padding:9px 2px;font-size:var(--fs-md);font-weight:${active?'700':'600'};color:${active?'var(--teal)':done?'var(--okt)':'var(--slate)'};border:none;background:none;cursor:pointer;border-bottom:2px solid ${active?'var(--teal)':'transparent'};margin-bottom:-2px;font-family:var(--fb);white-space:nowrap">${done?'✓ ':''}${d.icon} ${d.label}</button>`;
  }).join('');
  const bar=document.getElementById('ms-progress-bar');
  if(bar)bar.style.width=msProgressPct()+'%';
  const body=document.getElementById('ms-body');
  const footer=document.getElementById('ms-footer');
  if(!body||!footer)return;
  const m=missions[i];
  if(m==='vocab')renderMsVocab(body,footer);
  else if(m==='listen')renderMsListen(body,footer);
  else if(m==='cloze')renderMsCloze(body,footer);
  else if(m==='pattern')renderMsPattern(body,footer);
  else if(m==='scramble')renderMsScramble(body,footer);
  else if(m==='record')renderMsRecord(body,footer);
  else if(m==='game')renderMsGame(body,footer);
  else if(m==='sentence')renderMsSentence(body,footer);
}
function msDoneBtn(m,label){
  const done=!!(_msState.a.progress||{})[m];
  if(done)return'<button class="btn bo" style="width:100%;border-radius:var(--rpill);padding:13px" disabled>✓ 다 한 숙제예요</button>';
  return'<button class="btn bt" style="width:100%;border-radius:var(--rpill);padding:13px;font-weight:700" onclick="msCompleteMission(\''+m+'\')">'+label+'</button>';
}
async function msCompleteMission(m){
  const{a,sid,missions}=_msState;
  a.progress=a.progress||{};
  const today=ppToday();
  if(!a.progress[m])a.progress[m]=today;
  const allDone=missions.every(x=>a.progress[x]);
  if(allDone&&!a.completedAt)a.completedAt=new Date().toISOString();
  try{
    await supaUpsert('assignments',a.id,a,sid);
    const ci=(_cache.assignments||[]).findIndex(x=>x.id===a.id);if(ci>=0)_cache.assignments[ci]=a;
  }catch(e){toast('저장에 실패했어요. 인터넷 연결을 확인해 주세요');return;}
  if(allDone){
    closeM('m-mission');stopSpeak();
    updateStreak(sid);
    if(typeof checkNewBadges==='function')checkNewBadges(sid);
    launchConfetti();
    toast('🎉 오늘의 숙제 완료! 정말 잘했어요');
    renderStudentHome(sid);
  }else{
    showMiniConfetti();
    const nx=missions.findIndex(x=>!a.progress[x]);
    renderMsStep(nx<0?0:nx);
  }
}

// 미션 1: 단어 확인 (뜻 보고 → 탭해서 영어 확인 + 발음)
// 단어 스텝 = 3단계 덱: 암기 → 리콜(뜻→단어) → 스펠(듣고/보고 타이핑)
function _vocPhaseBar(cur){
  const ph=[['암기','📖'],['리콜','🧠'],['스펠','⌨️']];
  return '<div class="seg" style="margin:0 16px 10px">'+ph.map((p,i)=>
    '<button class="'+(i===cur?'seg-on':'')+'" style="font-size:var(--fs-sm);padding:6px 4px" '+(i<cur?'':'disabled')+' onclick="'+(i<cur?'msVocGo('+i+')':'')+'">'+(i<cur?'✓ ':'')+p[1]+' '+p[0]+'</button>').join('')+'</div>';
}
function msVocGo(n){_msState.vocabPhase=n;renderMsVocab(document.getElementById('ms-body'),document.getElementById('ms-footer'));}
function renderMsVocab(body,footer){
  const{tb,unitKey}=_msState;
  const words=tuNormWords(tb.units?.[unitKey]||[]).filter(w=>w.word);
  if(!words.length){body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:var(--fs-base)">단어 목록이 없습니다</div>';footer.innerHTML=msDoneBtn('vocab','✓ 단어 확인 완료');return;}
  _msState._vocabWords=words;
  const phase=_msState.vocabPhase||0;
  if(phase===0)_vocMemorize(words,body,footer);
  else if(phase===1)_vocRecall(words,body,footer);
  else _vocSpell(words,body,footer);
}
// 1단계 암기: 뜻 보고 탭 → 영어+발음 확인
function _vocMemorize(words,body,footer){
  body.innerHTML=_vocPhaseBar(0)+'<div style="padding:2px 16px 12px">'
    +'<div style="font-size:var(--fs-md);color:var(--slate);margin-bottom:10px">한국어 뜻을 보고 <b>영어 단어를 떠올린 뒤</b> 카드를 눌러 확인하세요 🔊</div>'
    +'<div style="display:flex;flex-direction:column;gap:8px">'
    +words.map((w,i)=>'<div id="msw-row-'+i+'" onclick="msRevealWord('+i+')" style="display:flex;align-items:center;gap:10px;padding:11px 12px;background:#fff;border:1.5px solid var(--border);border-radius:var(--rs);cursor:pointer;transition:border-color .15s">'
      +'<div style="flex:1"><span style="font-size:var(--fs-lg);font-weight:600;color:var(--navy)">'+(w.ko||'—')+'</span>'+(w.pos?'<span style="font-size:var(--fs-sm);color:var(--slate);margin-left:5px">['+((typeof POS_KO!=='undefined'&&POS_KO[w.pos])||w.pos)+']</span>':'')+'</div>'
      +'<div style="text-align:right"><span id="msw-en-'+i+'" style="font-size:var(--fs-lg);font-weight:700;color:var(--teal);opacity:0;transition:opacity .2s">'+(w.word||'')+'</span><span id="msw-ck-'+i+'" style="font-size:var(--fs-lg);margin-left:6px;opacity:0;color:var(--teal)">✓</span></div>'
      +'</div>').join('')
    +'</div></div>';
  footer.innerHTML='<div style="display:flex;gap:8px">'
    +'<button class="btn ba" onclick="msRevealAllWords()" style="flex:1">전체 보기</button>'
    +'<button class="btn bt" style="flex:1.4;border-radius:var(--rpill);padding:12px;font-weight:700" onclick="msVocGo(1)">다음: 뜻 맞히기 →</button>'
    +'</div>';
}
function msRevealWord(i){
  const w=(_msState._vocabWords||[])[i];if(!w)return;
  const en=document.getElementById('msw-en-'+i);
  if(en&&en.style.opacity!=='1'){en.style.opacity='1';const ck=document.getElementById('msw-ck-'+i);if(ck)ck.style.opacity='1';const row=document.getElementById('msw-row-'+i);if(row)row.style.borderColor='var(--teal)';}
  speakWord(w.word);
}
function msRevealAllWords(){(_msState._vocabWords||[]).forEach((w,i)=>{const en=document.getElementById('msw-en-'+i);if(en)en.style.opacity='1';const ck=document.getElementById('msw-ck-'+i);if(ck)ck.style.opacity='1';const row=document.getElementById('msw-row-'+i);if(row)row.style.borderColor='var(--teal)';});}

// 2단계 리콜: 뜻 → 4지선다로 영어 단어 고르기
let _vocR=null;
function _vocRecall(words,body,footer){
  const withKo=words.filter(w=>w.ko);
  const targets=withKo.length?withKo:words;
  const pool=[...new Set(words.map(w=>w.word))];
  const rounds=_shuffle(targets).map(t=>({ans:t.word,ko:t.ko||t.word,options:_shuffle([t.word,..._shuffle(pool.filter(w=>w.toLowerCase()!==t.word.toLowerCase())).slice(0,3)])}));
  _vocR={rounds,idx:0,locked:false,picked:null,ok:0};
  _vocRDraw(body,footer);
}
function _vocRDraw(body,footer){
  body=body||document.getElementById('ms-body');footer=footer||document.getElementById('ms-footer');
  const R=_vocR;if(!R)return;
  if(R.idx>=R.rounds.length){
    body.innerHTML=_vocPhaseBar(1)+'<div style="text-align:center;padding:1.5rem 1rem"><div style="font-size:34px">🧠</div><div style="font-size:var(--fs-lg);font-weight:800;color:var(--navy);margin-top:4px">뜻 맞히기 완료! '+R.ok+'/'+R.rounds.length+'</div></div>';
    footer.innerHTML='<button class="btn bt" style="width:100%;border-radius:var(--rpill);padding:13px;font-weight:700" onclick="msVocGo(2)">다음: 스펠링 →</button>';
    return;
  }
  const r=R.rounds[R.idx];
  const opts=r.options.map(w=>{
    let st='border:1.5px solid var(--border);background:#fff;color:var(--navy)';
    if(R.locked){if(w===r.ans)st='border:1.5px solid var(--okt);background:var(--okl);color:var(--okt)';else if(w===R.picked)st='border:1.5px solid #dc2626;background:#fdecec;color:#dc2626';else st+=';opacity:.55';}
    return '<button onclick="_vocRPick(\''+w.replace(/'/g,"\\'")+'\')" '+(R.locked?'disabled':'')+' style="'+st+';padding:14px 10px;border-radius:var(--r-chip);font-weight:800;font-size:var(--fs-lg);font-family:var(--fb);cursor:pointer">'+w+'</button>';
  }).join('');
  body.innerHTML=_vocPhaseBar(1)+'<div style="padding:2px 16px 12px">'
    +'<div style="text-align:right;font-size:var(--fs-sm);color:var(--slate);margin-bottom:6px">'+(R.idx+1)+' / '+R.rounds.length+'</div>'
    +'<div style="text-align:center;padding:20px 12px;background:var(--tl);border-radius:var(--r-card-lg);margin-bottom:14px"><div style="font-size:var(--fs-sm);color:var(--slate);margin-bottom:4px">이 뜻의 단어는?</div><div style="font-size:var(--fs-2xl);font-weight:800;color:var(--navy)">'+r.ko+'</div></div>'
    +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">'+opts+'</div></div>';
  footer.innerHTML='<div style="font-size:var(--fs-sm);color:var(--slate);text-align:center">알맞은 단어를 골라요</div>';
}
function _vocRPick(w){
  const R=_vocR;if(!R||R.locked)return;
  const r=R.rounds[R.idx];R.locked=true;R.picked=w;
  const ok=w.toLowerCase()===r.ans.toLowerCase();
  if(ok){R.ok++;speakWord(r.ans);}
  _vocRDraw();
  setTimeout(()=>{if(_vocR!==R)return;R.idx++;R.locked=false;R.picked=null;_vocRDraw();},ok?650:1150);
}

// 3단계 스펠: 뜻+발음 듣고 영어 타이핑
let _vocS=null;
function _vocSpell(words,body,footer){
  _vocS={list:_shuffle(words),idx:0,tries:0,ok:0};
  _vocSDraw(body,footer);
}
function _vocSDraw(body,footer){
  body=body||document.getElementById('ms-body');footer=footer||document.getElementById('ms-footer');
  const S=_vocS;if(!S)return;
  if(S.idx>=S.list.length){msCompleteMission('vocab');return;}
  const w=S.list[S.idx];
  body.innerHTML=_vocPhaseBar(2)+'<div style="padding:2px 16px 12px">'
    +'<div style="text-align:right;font-size:var(--fs-sm);color:var(--slate);margin-bottom:6px">'+(S.idx+1)+' / '+S.list.length+'</div>'
    +'<div style="text-align:center;padding:18px 12px;background:var(--tl);border-radius:var(--r-card-lg);margin-bottom:12px">'
    +'<div style="font-size:var(--fs-xl);font-weight:800;color:var(--navy);margin-bottom:8px">'+(w.ko||'🔊 듣고 써보기')+'</div>'
    +'<button class="btn ba bsm" style="border-radius:var(--rpill)" onclick="speakWord(\''+(w.word||'').replace(/'/g,"\\'")+'\')">🔊 발음 듣기</button></div>'
    +'<input id="voc-spell-in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="영어로 입력..." style="width:100%;box-sizing:border-box;padding:13px 14px;border:1.5px solid var(--border);border-radius:var(--r-chip);font-size:var(--fs-xl);font-family:var(--fb);color:var(--navy);text-align:center;outline:none" onkeydown="if(event.key===\'Enter\')_vocSCheck()">'
    +'<div id="voc-spell-fb" style="text-align:center;font-size:var(--fs-base);margin-top:8px;min-height:18px"></div></div>';
  footer.innerHTML='<div style="display:flex;gap:8px"><button class="btn bo bsm" style="border-radius:var(--rpill)" onclick="_vocSReveal()">모르겠어요</button><button class="btn bt" style="flex:1;border-radius:var(--rpill);padding:12px;font-weight:700" onclick="_vocSCheck()">확인</button></div>';
  setTimeout(()=>{const el=document.getElementById('voc-spell-in');if(el)el.focus();},50);
}
function _vocSCheck(){
  const S=_vocS;if(!S)return;
  const w=S.list[S.idx];const inp=document.getElementById('voc-spell-in');const fb=document.getElementById('voc-spell-fb');
  const val=(inp?.value||'').trim().toLowerCase();
  if(!val)return;
  if(val===(w.word||'').toLowerCase()){
    if(fb)fb.innerHTML='<span style="color:var(--okt);font-weight:800">✓ 정답! '+w.word+'</span>';
    if(inp){inp.style.borderColor='#059669';inp.disabled=true;}
    S.ok++;speakWord(w.word);showMiniConfetti();
    setTimeout(()=>{if(_vocS!==S)return;S.idx++;S.tries=0;_vocSDraw();},800);
  }else{
    S.tries++;
    if(S.tries>=2){_vocSReveal();return;}
    if(fb)fb.innerHTML='<span style="color:#dc2626">다시 한 번! 힌트: <b>'+(w.word||'')[0]+'___</b> ('+(w.word||'').length+'글자)</span>';
    if(inp){inp.style.borderColor='#dc2626';inp.select();}
  }
}
function _vocSReveal(){
  const S=_vocS;if(!S)return;
  const w=S.list[S.idx];const fb=document.getElementById('voc-spell-fb');const inp=document.getElementById('voc-spell-in');
  if(fb)fb.innerHTML='<span style="color:var(--slate)">정답: <b style="color:var(--navy)">'+w.word+'</b></span>';
  if(inp){inp.value=w.word;inp.disabled=true;}
  speakWord(w.word);
  setTimeout(()=>{if(_vocS!==S)return;S.idx++;S.tries=0;_vocSDraw();},1100);
}
function msRevealWord(i){
  const w=(_msState._vocabWords||[])[i];if(!w)return;
  const en=document.getElementById('msw-en-'+i);
  if(en&&en.style.opacity!=='1'){
    en.style.opacity='1';
    const ck=document.getElementById('msw-ck-'+i);if(ck)ck.style.opacity='1';
    const row=document.getElementById('msw-row-'+i);if(row)row.style.borderColor='var(--teal)';
  }
  speakWord(w.word);
}
function msRevealAllWords(){
  (_msState._vocabWords||[]).forEach((w,i)=>{
    const en=document.getElementById('msw-en-'+i);if(en)en.style.opacity='1';
    const ck=document.getElementById('msw-ck-'+i);if(ck)ck.style.opacity='1';
    const row=document.getElementById('msw-row-'+i);if(row)row.style.borderColor='var(--teal)';
  });
}

// 미션 2: 듣기 & 읽기 (문장별 재생 + 문장 하이라이트 + 속도 레벨)
function renderMsListen(body,footer){
  const{tb,unitKey}=_msState;
  const text=tb.unitTexts?.[unitKey]||'';
  const audioUrl=tb.unitAudio?.[unitKey]||'';
  const words=tuNormWords(tb.units?.[unitKey]||[]);
  if(!text){body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:var(--fs-base)">이 단원에 등록된 본문이 없습니다</div>';footer.innerHTML=msDoneBtn('listen','✓ 완료');return;}
  if(!_msState.ttsLevel)_msState.ttsLevel=ttsLevelForTb(tb);
  const sentHtml=ttsSentHtml(text,words,'ms-ls-',_msState.ttsLevel);
  const audioHtml=audioUrl
    ?'<audio controls src="'+audioUrl+'" style="width:100%;height:34px;margin-bottom:10px"></audio>'
    :'<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap">'
      +'<button id="ms-tts-btn" class="btn bt bsm" onclick="msListenPlay()" style="border-radius:var(--rpill);padding:7px 16px">▶ 듣기</button>'
      +'<button class="btn ba bsm" onclick="msStopTTS()" style="border-radius:var(--rpill);padding:7px 14px">■ 정지</button>'
      +ttsLevelSeg(_msState.ttsLevel,'msSetTtsLevel')
      +'</div>'
      +'<div style="font-size:var(--fs-sm);color:var(--slate);margin-bottom:8px">속도는 교재 수준에 맞춰 <b>'+(TTS_LEVELS[_msState.ttsLevel]?.short||'중급')+'</b>으로 자동 선택 — 하이라이트되는 문장을 눈으로 따라 읽으세요</div>';
  body.innerHTML='<div style="padding:12px 16px">'+audioHtml
    +'<div id="ms-text-body" style="font-size:var(--fs-lg);line-height:1.9;color:var(--navy);letter-spacing:.01em">'+sentHtml+'</div>'
    +'</div>';
  footer.innerHTML=msDoneBtn('listen','✓ 다 듣고 읽었어요');
}
function msStopTTS(){
  stopSpeak();
  const b=document.getElementById('ms-tts-btn');if(b)b.textContent='▶ 듣기';
}

// 미션: 빈칸 채우기 (본문에서 단어를 빼고 단어 은행에서 골라 채우기)
let _msCloze=null;
function _shuffle(a){const r=a.slice();for(let i=r.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[r[i],r[j]]=[r[j],r[i]];}return r;}
function renderMsCloze(body,footer){
  const{tb,unitKey}=_msState;
  const _raw=tb.unitTexts?.[unitKey]||'';
  const text=(typeof ppDialogText==='function')?ppDialogText(_raw):_raw;   // 화자 라벨 제거
  const targets=clozeTargets(tb,unitKey);
  if(!text||targets.length<2){body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:var(--fs-base)">빈칸으로 낼 단어가 부족해요</div>';footer.innerHTML=msDoneBtn('cloze','✓ 완료');return;}
  // 본문 등장 순서대로 빈칸 만들기
  const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const sorted=targets.map(w=>({w,idx:text.search(new RegExp('(?<![A-Za-z])'+esc(w)+'(?![A-Za-z])','i'))})).filter(x=>x.idx>=0).sort((a,b)=>a.idx-b.idx).map(x=>x.w);
  let parts=[{t:'text',v:text}];
  const answers=[];
  for(const w of sorted){
    for(let pi=0;pi<parts.length;pi++){
      if(parts[pi].t!=='text')continue;
      const m=parts[pi].v.match(new RegExp('(?<![A-Za-z])('+esc(w)+')(?![A-Za-z])','i'));
      if(m){
        const before=parts[pi].v.slice(0,m.index),after=parts[pi].v.slice(m.index+m[0].length);
        const si=answers.length;answers.push(m[0]);
        parts.splice(pi,1,{t:'text',v:before},{t:'blank',i:si},{t:'text',v:after});
        break;
      }
    }
  }
  _msCloze={parts,answers,filled:new Array(answers.length).fill(null),order:_shuffle(answers.map((_,i)=>i)),sel:null,res:new Array(answers.length).fill(null)};
  msClozeDraw();
}
function msClozeDraw(){
  const body=document.getElementById('ms-body'),footer=document.getElementById('ms-footer');
  if(!body||!_msCloze)return;
  const C=_msCloze;
  const allCorrect=C.res.every(r=>r==='ok')&&C.filled.every(x=>x!=null);
  // 본문 (텍스트 + 빈칸)
  const passage=C.parts.map(p=>{
    if(p.t==='text')return p.v.replace(/\n/g,'<br>');
    const i=p.i,fid=C.filled[i];
    const res=C.res[i];
    const border=res==='ok'?'var(--okt)':res==='no'?'#dc2626':'var(--teal)';
    const bg=res==='ok'?'var(--okl)':'#fff';
    if(fid!=null)return '<button onclick="msClozeClear('+i+')" style="display:inline-block;min-width:56px;padding:2px 10px;margin:0 2px;border:1.5px solid '+border+';border-radius:var(--r-card);background:'+bg+';font-weight:700;color:var(--navy);font-family:var(--fb);font-size:var(--fs-lg);cursor:pointer">'+C.answers[fid]+(res==='ok'?' ✓':'')+'</button>';
    return '<button onclick="msClozePlace('+i+')" style="display:inline-block;min-width:56px;padding:2px 10px;margin:0 2px;border:1.5px dashed var(--slate);border-radius:var(--r-card);background:var(--cream2);color:var(--slate);font-family:var(--fb);font-size:var(--fs-base);cursor:pointer">____</button>';
  }).join('');
  // 단어 은행 (아직 안 채운 것)
  const placed=new Set(C.filled.filter(x=>x!=null));
  const bank=C.order.filter(id=>!placed.has(id)).map(id=>
    '<button onclick="msClozePick('+id+')" style="padding:8px 14px;border:1.5px solid '+(C.sel===id?'var(--teal)':'var(--border)')+';border-radius:var(--rpill);background:'+(C.sel===id?'var(--tl)':'#fff')+';font-weight:700;color:var(--navy);font-family:var(--fb);font-size:var(--fs-lg);cursor:pointer">'+C.answers[id]+'</button>').join('');
  body.innerHTML='<div style="padding:12px 16px">'
    +'<div style="font-size:var(--fs-md);color:var(--slate);margin-bottom:10px">아래 <b>단어를 골라</b> 본문의 빈칸을 채워보세요 📝</div>'
    +'<div style="display:flex;flex-wrap:wrap;gap:7px;padding:10px;background:var(--cream2);border-radius:var(--r-chip);margin-bottom:12px;min-height:20px">'+(bank||'<span style="font-size:var(--fs-md);color:var(--slate)">단어를 모두 채웠어요! 정답 확인을 눌러요</span>')+'</div>'
    +'<div style="font-size:var(--fs-lg);line-height:2.1;color:var(--navy)">'+passage+'</div>'
    +'</div>';
  if(allCorrect){footer.innerHTML=msDoneBtn('cloze','✓ 빈칸 완성! 잘했어요');}
  else{
    const filledCnt=C.filled.filter(x=>x!=null).length;
    footer.innerHTML='<button class="btn bt" style="width:100%;border-radius:var(--rpill);padding:13px;font-weight:700" '+(filledCnt<C.answers.length?'disabled':'')+' onclick="msClozeCheck()">'+(filledCnt<C.answers.length?'빈칸을 모두 채워요 ('+filledCnt+'/'+C.answers.length+')':'정답 확인')+'</button>';
  }
}
function msClozePick(id){if(!_msCloze)return;_msCloze.sel=(_msCloze.sel===id?null:id);msClozeDraw();}
function msClozePlace(i){
  const C=_msCloze;if(!C)return;
  if(C.sel==null){toast('아래에서 단어를 먼저 골라요');return;}
  C.filled[i]=C.sel;C.res[i]=null;C.sel=null;msClozeDraw();
}
function msClozeClear(i){const C=_msCloze;if(!C)return;if(C.res[i]==='ok')return;C.filled[i]=null;C.res[i]=null;msClozeDraw();}
function msClozeCheck(){
  const C=_msCloze;if(!C)return;
  let wrong=0;
  C.filled.forEach((fid,i)=>{
    if(fid==null){C.res[i]='no';wrong++;return;}
    C.res[i]=(C.answers[fid].toLowerCase()===C.answers[i].toLowerCase())?'ok':'no';
    if(C.res[i]==='no')wrong++;
  });
  msClozeDraw();
  if(wrong===0){showMiniConfetti();}
  else{
    // 틀린 칸은 잠시 빨강 표시 후 은행으로 되돌림
    setTimeout(()=>{if(_msCloze!==C)return;C.filled.forEach((fid,i)=>{if(C.res[i]==='no'){C.filled[i]=null;C.res[i]=null;}});msClozeDraw();toast('빨간 칸을 다시 채워볼까요?');},1100);
  }
}

// 미션 3: 패턴 드릴 (문장 듣고 따라 말하기)
function renderMsPattern(body,footer){
  const{tb,unitKey}=_msState;
  const raw=(tb.unitPatterns?.[unitKey]||'').trim();
  const _pd=(typeof ppParseDialog==='function')?ppParseDialog(raw):{dialog:false};
  const lines=(_pd.dialog?_pd.lines.map(l=>(l.label?'['+l.label+'] ':'')+l.text)
                        :raw.split('\n').map(l=>l.trim())).filter(Boolean);
  if(!lines.length){body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:var(--fs-base)">이 단원에 등록된 패턴이 없습니다</div>';footer.innerHTML=msDoneBtn('pattern','✓ 완료');return;}
  _msState._patLines=lines;
  body.innerHTML='<div style="padding:12px 16px">'
    +'<div style="font-size:var(--fs-md);color:var(--slate);margin-bottom:10px">▶ 를 눌러 듣고, <b>소리 내어 따라 말해</b> 보세요 (문장마다 2번씩!)</div>'
    +'<div style="display:flex;flex-direction:column;gap:8px">'
    +lines.map((ln,i)=>'<div id="ms-pat-row-'+i+'" style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:#fff;border:1.5px solid var(--border);border-radius:var(--rs)">'
      +'<button onclick="msPlayPattern('+i+')" style="width:34px;height:34px;border-radius:50%;border:none;background:var(--tl);color:var(--teal);font-size:var(--fs-lg);cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center">▶</button>'
      +'<span style="font-size:var(--fs-lg);color:var(--navy);line-height:1.5">'+ln+'</span>'
      +'</div>').join('')
    +'</div></div>';
  footer.innerHTML='<div style="display:flex;gap:8px">'
    +'<button class="btn ba" onclick="msPlayAllPatterns()" style="flex:1">🔊 전체 재생</button>'
    +'<div style="flex:1.4">'+msDoneBtn('pattern','✓ 패턴 연습 끝!')+'</div>'
    +'</div>';
}
function msTtsL(){return TTS_LEVELS[_msState?.ttsLevel]||TTS_LEVELS.intermediate;}
async function msPlayPattern(i){
  const lines=_msState._patLines||[];const line=lines[i];if(!line)return;
  stopSpeak();
  const L=msTtsL();
  document.querySelectorAll('[id^="ms-pat-row-"]').forEach(el=>el.style.borderColor='var(--border)');
  const row=document.getElementById('ms-pat-row-'+i);if(row)row.style.borderColor='var(--teal)';
  await speakSmart(line,{el:L.el,tts:L.tts});
  if(row)row.style.borderColor='var(--border)';
}
async function msPlayAllPatterns(){
  const lines=_msState._patLines||[];if(!lines.length)return;
  stopSpeak();
  const tok=_seqTok;
  const L=msTtsL();
  for(let idx=0;idx<lines.length;idx++){
    if(tok!==_seqTok)return;
    document.querySelectorAll('[id^="ms-pat-row-"]').forEach(el=>el.style.borderColor='var(--border)');
    const row=document.getElementById('ms-pat-row-'+idx);
    if(row){row.style.borderColor='var(--teal)';row.scrollIntoView({behavior:'smooth',block:'nearest'});}
    await speakSmart(lines[idx],{el:L.el,tts:L.tts});
    if(row)row.style.borderColor='var(--border)';
    await new Promise(r=>setTimeout(r,L.gap)); // 문장 사이 쉼 (레벨별)
  }
}

// 미션: 어순 배열 (문장의 단어를 순서대로 배열)
let _msScr=null;
function renderMsScramble(body,footer){
  const{tb,unitKey}=_msState;
  const lines=scrambleLines(tb,unitKey);
  if(!lines.length){body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:var(--fs-base)">배열할 문장이 없어요</div>';footer.innerHTML=msDoneBtn('scramble','✓ 완료');return;}
  _msScr={lines,idx:0,done:0};
  msScrLoad();
}
function msScrLoad(){
  const S=_msScr;if(!S)return;
  const sentence=S.lines[S.idx];
  const toks=sentence.split(/\s+/).filter(Boolean);
  // 원문과 다르게 섞기 (2단어 초과면 반복 시도)
  let order=toks.map((_,i)=>i);
  for(let t=0;t<8;t++){order=_shuffle(toks.map((_,i)=>i));if(toks.length<=2||order.some((v,i)=>v!==i))break;}
  S.toks=toks;S.bankOrder=order;S.answer=[];S.checked=null;
  msScrDraw();
}
function msScrDraw(){
  const S=_msScr;if(!S)return;
  const body=document.getElementById('ms-body'),footer=document.getElementById('ms-footer');
  const placed=new Set(S.answer);
  const bank=S.bankOrder.filter(id=>!placed.has(id)).map(id=>
    '<button onclick="msScrPick('+id+')" style="padding:9px 15px;border:1.5px solid var(--border);border-radius:var(--r-chip);background:#fff;font-weight:700;color:var(--navy);font-family:var(--fb);font-size:var(--fs-lg);cursor:pointer">'+S.toks[id]+'</button>').join('');
  const ansBorder=S.checked==='ok'?'var(--okt)':S.checked==='no'?'#dc2626':'var(--teal)';
  const ansBg=S.checked==='ok'?'var(--okl)':S.checked==='no'?'#fdecec':'var(--tl)';
  const answer=S.answer.length
    ? S.answer.map((id,pos)=>'<button onclick="msScrUnpick('+pos+')" style="padding:9px 14px;border:none;border-radius:var(--r-chip);background:#fff;font-weight:700;color:var(--navy);font-family:var(--fb);font-size:var(--fs-lg);cursor:pointer;box-shadow:var(--sh)">'+S.toks[id]+'</button>').join('')
    : '<span style="font-size:var(--fs-md);color:var(--slate);align-self:center">단어를 순서대로 눌러 문장을 만들어요</span>';
  body.innerHTML='<div style="padding:12px 16px">'
    +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px"><span style="font-size:var(--fs-sm);font-weight:700;color:var(--slate)">문장 '+(S.idx+1)+' / '+S.lines.length+'</span>'
    +'<button class="btn ba bsm" style="border-radius:var(--rpill)" onclick="speakSmart(_msScr.lines[_msScr.idx],{el:0.9,tts:0.85})">🔊 듣기</button></div>'
    +'<div style="min-height:52px;display:flex;flex-wrap:wrap;gap:7px;padding:11px;border:2px solid '+ansBorder+';border-radius:var(--r-chip);background:'+ansBg+';margin-bottom:14px">'+answer+'</div>'
    +'<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center">'+(bank||'<span style="font-size:var(--fs-md);color:var(--slate)">아래 확인을 눌러요</span>')+'</div>'
    +'</div>';
  const full=S.answer.length===S.toks.length;
  footer.innerHTML='<div style="display:flex;gap:8px">'
    +'<button class="btn bo bsm" style="border-radius:var(--rpill)" onclick="msScrReset()">↺ 다시</button>'
    +'<button class="btn bt" style="flex:1;border-radius:var(--rpill);padding:12px;font-weight:700" '+(full?'':'disabled')+' onclick="msScrCheck()">'+(full?'정답 확인':'단어를 배열해요')+'</button>'
    +'</div>';
}
function msScrPick(id){const S=_msScr;if(!S)return;if(S.answer.includes(id))return;S.answer.push(id);S.checked=null;msScrDraw();}
function msScrUnpick(pos){const S=_msScr;if(!S||S.checked==='ok')return;S.answer.splice(pos,1);S.checked=null;msScrDraw();}
function msScrReset(){const S=_msScr;if(!S)return;S.answer=[];S.checked=null;msScrDraw();}
function _scrNorm(s){return s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function msScrCheck(){
  const S=_msScr;if(!S)return;
  const built=S.answer.map(id=>S.toks[id]).join(' ');
  const ok=_scrNorm(built)===_scrNorm(S.lines[S.idx]);
  S.checked=ok?'ok':'no';
  msScrDraw();
  if(ok){
    speakSmart(S.lines[S.idx],{el:0.9,tts:0.85});
    showMiniConfetti();
    setTimeout(()=>{
      if(_msScr!==S)return;
      if(S.idx<S.lines.length-1){S.idx++;msScrLoad();}
      else{msCompleteMission('scramble');} // 마지막 문장 → 스텝 완료
    },1100);
  }else{
    setTimeout(()=>{if(_msScr!==S)return;S.answer=[];S.checked=null;msScrDraw();toast('순서를 다시 맞춰볼까요?');},1000);
  }
}

// ── 미션: 문장 학습 (P7) ─────────────────────────────────────
// pattern·scramble·cloze 를 5단계 한 흐름으로 합친 것.
// 문장은 교재 전사본만 쓴다(sentLines). 음성은 새로 만들지 않는다(speakCachedOnly).
// 구간 엔진(vc*)은 쓰지 않는다 — 10문장 라운드가 그 역할을 한다.
// 단어 카드(hits·misses·box·due·lastSeen)는 건드리지 않는다.
let _stState=null;
let _stForce0=false;      // [처음부터] 를 누른 직후 한 번만 from=0
function _stEsc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function _stPh(){const C=_stState;return C?C.phases[C.ph]:null;}
function renderMsSentence(body,footer){
  const {tb,unitKey,sid}=_msState;
  // 긴 본문은 10문장씩 묶음으로. 다음에 열면 그 뒤 10문장부터 (이미 받아 둔 logs 로만 계산)
  const want=(_stForce0?0:((typeof sentNextFrom==='function')?sentNextFrom(sid,tb.id,unitKey):0));
  const rd0=(typeof sentRound==='function')?sentRound(tb,unitKey,want):{lines:[],from:0,total:0,chunk:1,chunks:1};
  const lines=rd0.lines;
  if(!lines.length){
    body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:var(--fs-base)">이 단원에 등록된 문장이 없어요</div>';
    footer.innerHTML=msDoneBtn('sentence','✓ 완료');return;
  }
  if(!_stState||_stState.unitKey!==unitKey||_stState.tbId!==tb.id){
    const cloze=(typeof sentClozeWords==='function')?sentClozeWords(tb,unitKey):[];
    const items=_stClozeItems(lines,cloze);
    const phases=SENT_PHASES.filter(p=>p.k!=='cloze'||items.length>0);
    _stState={sid:sid,tbId:tb.id,unitKey:unitKey,lines:lines,cloze:cloze,clozeItems:items,
      from:rd0.from,total:rd0.total,chunk:rd0.chunk,chunks:rd0.chunks,
      phases:phases,ph:0,idx:0,reads:{},first:{},tried:{},
      t0:Date.now(),spoke:false,saved:false,
      audio:(tb.unitAudio&&tb.unitAudio[unitKey])||''};
  }
  _stForce0=false;
  _stDraw();
  // 단계에 처음 들어올 때 문장 발음 한 번 (강제 청취 아님 · 새 생성 0)
  if(!_stState.spoke){_stState.spoke=true;_stSpeak(0);}
}
function _stPhaseBar(){
  const C=_stState;
  return '<div class="st-seg">'+C.phases.map((p,i)=>
    '<button class="'+(i===C.ph?'on':'')+'" '+(i<C.ph?'':'disabled')
    +' onclick="'+(i<C.ph?'_stGo('+i+')':'')+'">'
    +'<span class="st-seg-i">'+(i<C.ph?'✓':p.icon)+'</span>'+p.label+'</button>').join('')+'</div>';
}
// 수업 직후 앞부분을 다시 하고 싶을 때 — 첫 묶음으로 되돌린다
function _stRestart(){
  if(!_stState)return;
  _stStopTimer();
  _stForce0=true;_stState=null;
  renderMsSentence(document.getElementById('ms-body'),document.getElementById('ms-footer'));
}
function _stGo(i){const C=_stState;if(!C)return;C.ph=Math.max(0,Math.min(C.phases.length-1,i));C.idx=0;_stDraw();}
function _stHead(){
  const C=_stState,ph=_stPh();
  const total=(ph.k==='cloze')?C.clozeItems.length:C.lines.length;
  return '<div style="display:flex;align-items:center;gap:6px;margin-bottom:10px;flex-wrap:wrap">'
    +'<span style="font-size:var(--fs-sm);font-weight:700;color:var(--slate)">문장 '+(C.idx+1)+' / '+total
    +((C.chunks>1)?' · '+C.chunk+'번째 묶음':'')+'</span>'
    +((ph.k==='mem')?'<button class="btn bo bxxs" onclick="_stRestart()">↺ 처음부터</button>':'')
    +(C.audio?'<button class="btn bo bxxs" onclick="_stUnitAudio()">🎧 단원 전체 듣기</button>':'')
    +'<button class="btn ba bxxs" style="margin-left:auto" onclick="_stSpeak('+C.idx+')">🔊 듣기</button>'
    +'</div>';
}
// 음성: ① 이미 있는 캐시 음원 → ② 브라우저 음성. ElevenLabs 새 생성은 하지 않는다.
function _stSpeak(i){
  const C=_stState;if(!C)return;
  const row=C.lines[i];if(!row||!row.en)return;
  if(typeof speakCachedOnly==='function')speakCachedOnly(row.en,{el:0.95,tts:0.85});
  else if(typeof browserSpeak==='function')browserSpeak(row.en,0.85);
}
// 교재 unitAudio(출판사 음원)는 문장 단위가 아니라 단원 전체 듣기로만
function _stUnitAudio(){
  const C=_stState;if(!C||!C.audio)return;
  stopSpeak();
  if(typeof _playUrl==='function')_playUrl(C.audio,1);
}
// 단계별 '첫 시도'만 센다 (구간 엔진은 쓰지 않고 개념만 가져온 것)
function _stMarkFirst(ok){
  const C=_stState;if(!C)return;
  const k=_stPh().k,key=k+':'+C.idx;
  if(C.tried[key])return;
  C.tried[key]=1;
  if(!C.first[k])C.first[k]={ok:0,total:0};
  C.first[k].total++;if(ok)C.first[k].ok++;
}
function _stDraw(){
  const C=_stState;if(!C)return;
  const body=document.getElementById('ms-body'),footer=document.getElementById('ms-footer');
  if(!body||!footer)return;
  const k=_stPh().k;
  if(k==='mem')return _stMemDraw(body,footer);
  if(k==='spell')return _stSpellDraw(body,footer);
  if(k==='cloze')return _stClozeDraw(body,footer);
  return _stScrDraw(body,footer);     // recall · speed
}
// 다음 문장 → 없으면 다음 단계 → 없으면 미션 완료
function _stNext(){
  const C=_stState;if(!C)return;
  const ph=_stPh();
  const total=(ph.k==='cloze')?C.clozeItems.length:C.lines.length;
  if(C.idx<total-1){C.idx++;C.sel=null;_stPrep();_stDraw();return;}
  if(C.ph<C.phases.length-1){C.ph++;C.idx=0;C.sel=null;showMiniConfetti();_stPrep();_stDraw();return;}
  _stFinish();
}
function _stPrep(){
  const C=_stState,k=_stPh().k;
  if(k==='recall'||k==='speed')_stScrLoad();
  if(k==='cloze')_stClozeLoad();
}
async function _stFinish(){
  const C=_stState;if(!C)return;
  _stStopTimer();
  await _stSave();
  await msCompleteMission('sentence');
}
async function _stSave(){
  const C=_stState;if(!C||C.saved)return;
  C.saved=true;
  if(typeof ppSandbox==='function'&&ppSandbox())return;      // 체험 모드면 저장 0
  const order=C.phases.map(p=>p.k).filter(k=>C.first[k]);
  const last=order.length?order[order.length-1]:'';           // 마지막 단계의 첫 시도
  const f=C.first[last]||{ok:0,total:0};
  const row={id:uid(),sid:C.sid,date:ppToday(),type:'sent_session',
    tbId:C.tbId,unitKey:C.unitKey,setKey:'tb:'+C.tbId+':'+C.unitKey,
    n:C.lines.length,from:C.from||0,total:C.total||C.lines.length,phases:C.phases.map(p=>p.k),
    lastPhase:last,first:{ok:f.ok,total:f.total},
    ms:Date.now()-C.t0,at:new Date().toISOString()};
  if(!_cache.logs)_cache.logs=[];
  _cache.logs.unshift(row);
  try{await supaUpsert('logs',row.id,row,C.sid);}catch(e){console.warn('문장 기록 저장:',e);}
}

// ── ① 암기 — 가리고, 누른 위치까지만 잠깐 보이기 ──
function _stMemDraw(body,footer){
  const C=_stState;
  const row=C.lines[C.idx];
  const toks=row.en.split(/\s+/).filter(Boolean);
  const rev=(C.rev==null)?-1:C.rev;
  const tiles=toks.map((w,i)=>{
    const shown=i<=rev;
    return '<button class="st-mask'+(shown?' on':'')+'" onclick="_stMemPeek('+i+')">'
      +(shown?_stEsc(w):new Array(Math.min(12,w.length)+1).join('█'))+'</button>';
  }).join('');
  const reads=C.reads[C.idx]||0;
  const dots=new Array(SENT_READ_GOAL).fill(0).map((_,i)=>i<reads?'●':'○').join('');
  body.innerHTML=_stPhaseBar()+'<div style="padding:0 16px 12px">'+_stHead()
    +((row.label&&typeof ppSpeakerBadge==='function')?('<div style="margin-bottom:6px">'+ppSpeakerBadge(row.label)+'</div>'):'')
    +'<div class="st-mask-box">'+tiles+'</div>'
    +(row.ko?'<div class="st-ko">'+_stEsc(row.ko)+'</div>':'<div class="st-ko" style="color:var(--neutral)">해석이 등록되지 않은 문장이에요</div>')
    +'<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:10px">단어를 누르면 그 자리까지 잠깐 보여요</div>'
    +'<div style="display:flex;align-items:center;gap:8px;margin-top:12px">'
    +'<span style="font-size:var(--fs-md);color:var(--slate)">소리 내어 읽기</span>'
    +'<span style="font-size:var(--fs-lg);letter-spacing:2px;color:var(--teal)">'+dots+'</span>'
    +'<span style="font-size:var(--fs-sm);color:var(--neutral)">'+reads+'/'+SENT_READ_GOAL+' 권장</span>'
    +'</div></div>';
  footer.innerHTML='<div style="display:flex;gap:8px">'
    +'<button class="btn bo bsm" style="border-radius:var(--rpill)" onclick="_stMemRead()">🗣 읽었어요</button>'
    +'<button class="btn bt" style="flex:1;border-radius:var(--rpill);padding:12px;font-weight:700" onclick="_stNext()">'
    +(C.idx<C.lines.length-1?'다음 문장 →':'리콜로 →')+'</button></div>';
}
function _stMemPeek(i){
  const C=_stState;if(!C)return;
  C.rev=i;_stMemDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));
  if(C._peek)clearTimeout(C._peek);
  C._peek=setTimeout(()=>{
    const S=_stState;if(!S||_stPh().k!=='mem')return;
    S.rev=-1;_stMemDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));
  },1200);
}
function _stMemRead(){
  const C=_stState;if(!C)return;
  C.reads[C.idx]=Math.min(SENT_READ_GOAL,(C.reads[C.idx]||0)+1);
  _stSpeak(C.idx);
  _stMemDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));
}

// ── ②④ 리콜 / 스피드 — 언스크램블 (기존 어순 배열 방식) ──
function _stScrLoad(){
  const C=_stState;if(!C)return;
  const row=C.lines[C.idx];
  const toks=row.en.split(/\s+/).filter(Boolean);
  let order=toks.map((_,i)=>i);
  for(let t=0;t<8;t++){order=_shuffle(toks.map((_,i)=>i));if(toks.length<=2||order.some((v,i)=>v!==i))break;}
  C.toks=toks;C.bank=order;C.ans=[];C.checked=null;
  C.left=(_stPh().k==='speed')?sentSpeedSec(row.en):0;
  C.paused=false;
  _stStopTimer();
  if(_stPh().k==='speed')_stTimer();
}
function _stStopTimer(){const C=_stState;if(C&&C.timer){clearInterval(C.timer);C.timer=null;}}
function _stTimer(){
  _stStopTimer();
  _stState.timer=setInterval(()=>{
    const C=_stState;
    if(!C||_stPh().k!=='speed'){_stStopTimer();return;}
    if(C.paused)return;
    C.left--;
    const el=document.getElementById('st-clock');
    if(el)el.textContent=Math.max(0,C.left)+'초';
    const bar=document.getElementById('st-bar');
    if(bar)bar.style.width=Math.max(0,C.left/Math.max(1,C.secMax||C.left||1)*100)+'%';
    if(C.left<=0){_stStopTimer();_stMarkFirst(false);C.checked='time';_stScrDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));
      setTimeout(()=>{if(_stState===C)_stNext();},1100);}
  },1000);
}
function _stScrDraw(body,footer){
  const C=_stState;if(!C)return;
  if(!C.toks)_stScrLoad();
  const timed=_stPh().k==='speed';
  const row=C.lines[C.idx];
  if(timed&&!C.secMax)C.secMax=sentSpeedSec(row.en);
  const placed=new Set(C.ans);
  const bank=C.bank.filter(id=>!placed.has(id)).map(id=>
    '<button class="st-tok" onclick="_stScrPick('+id+')">'+_stEsc(C.toks[id])+'</button>').join('');
  const st=C.checked==='ok'?'ok':(C.checked?'no':'');
  const answer=C.ans.length
    ? C.ans.map((id,pos)=>'<button class="st-tok on" onclick="_stScrUnpick('+pos+')">'+_stEsc(C.toks[id])+'</button>').join('')
    : '<span style="font-size:var(--fs-md);color:var(--slate);align-self:center">단어를 순서대로 눌러 문장을 만들어요</span>';
  const clock=timed
    ?'<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
      +'<span id="st-clock" style="font-size:var(--fs-lg);font-weight:800;color:var(--navy);font-family:var(--fm)">'+Math.max(0,C.left)+'초</span>'
      +'<div style="flex:1;height:8px;background:var(--divider);border-radius:var(--r-ctl);overflow:hidden">'
      +'<div id="st-bar" style="height:100%;width:'+Math.max(0,C.left/Math.max(1,C.secMax)*100)+'%;background:var(--accent);border-radius:var(--r-ctl);transition:width .9s linear"></div></div>'
      +'<button class="btn bo bxxs" onclick="_stPause()">'+(C.paused?'이어서':'멈춤')+'</button></div>'
    :'';
  body.innerHTML=_stPhaseBar()+'<div style="padding:0 16px 12px">'+_stHead()+clock
    +(C.paused
      ?'<div style="padding:40px 10px;text-align:center"><div style="font-size:38px;margin-bottom:10px">⏸</div>'
        +'<div style="font-size:var(--fs-lg);font-weight:700;color:var(--navy);margin-bottom:14px">잠깐 멈췄어요</div>'
        +'<button class="btn bt" style="padding:12px 32px;border-radius:var(--rpill)" onclick="_stPause()">이어서 하기 →</button></div>'
      :((row.label&&typeof ppSpeakerBadge==='function')?('<div style="margin-bottom:6px">'+ppSpeakerBadge(row.label)+'</div>'):'')
        +(row.ko?'<div class="st-ko">'+_stEsc(row.ko)+'</div>':'')
        +'<div class="st-ansbox '+st+'">'+answer+'</div>'
        +'<div class="st-bank">'+(bank||'<span style="font-size:var(--fs-md);color:var(--slate)">아래 확인을 눌러요</span>')+'</div>')
    +'</div>';
  const full=C.ans.length===C.toks.length;
  footer.innerHTML=C.paused?'':'<div style="display:flex;gap:8px">'
    +'<button class="btn bo bsm" style="border-radius:var(--rpill)" onclick="_stScrReset()">↺ 다시</button>'
    +'<button class="btn bt" style="flex:1;border-radius:var(--rpill);padding:12px;font-weight:700" '+(full?'':'disabled')
    +' onclick="_stScrCheck()">'+(full?'정답 확인':'단어를 배열해요')+'</button></div>';
}
function _stPause(){const C=_stState;if(!C)return;C.paused=!C.paused;_stScrDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));}
function _stScrPick(id){const C=_stState;if(!C||C.checked==='ok'||C.paused)return;if(C.ans.indexOf(id)>=0)return;C.ans.push(id);C.checked=null;_stScrDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));}
function _stScrUnpick(pos){const C=_stState;if(!C||C.checked==='ok'||C.paused)return;C.ans.splice(pos,1);C.checked=null;_stScrDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));}
function _stScrReset(){const C=_stState;if(!C||C.checked==='ok')return;C.ans=[];C.checked=null;_stScrDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));}
function _stScrCheck(){
  const C=_stState;if(!C||C.checked==='ok')return;
  const built=C.ans.map(id=>C.toks[id]).join(' ');
  const ok=_scrNorm(built)===_scrNorm(C.lines[C.idx].en);
  _stMarkFirst(ok);
  C.checked=ok?'ok':'no';
  _stScrDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));
  if(ok){
    _stStopTimer();
    _stSpeak(C.idx);showMiniConfetti();
    setTimeout(()=>{if(_stState===C)_stNext();},1000);
  }else{
    setTimeout(()=>{if(_stState!==C||C.checked!=='no')return;C.ans=[];C.checked=null;
      _stScrDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));},900);
  }
}

// ── ③ 스펠 — 해석 보고 문장 입력 (해석이 없으면 첫 글자 힌트) ──
function _stSpellDraw(body,footer){
  const C=_stState;
  const row=C.lines[C.idx];
  const hint=row.ko?'':sentFirstHint(row.en);
  body.innerHTML=_stPhaseBar()+'<div style="padding:0 16px 12px">'+_stHead()
    +((row.label&&typeof ppSpeakerBadge==='function')?('<div style="margin-bottom:6px">'+ppSpeakerBadge(row.label)+'</div>'):'')
    +(row.ko
      ?'<div class="st-prompt">'+_stEsc(row.ko)+'</div>'
      :'<div class="st-prompt" style="font-family:var(--fm);letter-spacing:1px">'+_stEsc(hint)
        +'<div style="font-size:var(--fs-sm);font-weight:400;color:var(--slate);margin-top:6px;letter-spacing:0">해석이 없어 첫 글자만 보여 줘요</div></div>')
    +'<input class="recall-input" id="st-in" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"'
    +' placeholder="영어 문장을 입력..."'
    +' onkeydown="if(event.key===\'Enter\'){if(event.isComposing||event.keyCode===229)return;event.preventDefault();_stSpellCheck();}">'
    +'<div id="st-fb" style="min-height:44px;font-size:var(--fs-base);font-weight:700;margin-top:10px;line-height:1.6"></div>'
    +'</div>';
  footer.innerHTML='<div style="display:flex;gap:8px">'
    +'<button class="btn bo bsm" style="border-radius:var(--rpill)" onclick="_stSpellSkip()">모르겠어요</button>'
    +'<button class="btn bt" style="flex:1;border-radius:var(--rpill);padding:12px;font-weight:700" onclick="_stSpellCheck()">확인</button></div>';
  setTimeout(()=>{const i=document.getElementById('st-in');if(i)i.focus();},60);
}
function _stSpellCheck(){
  const C=_stState;if(!C||C.answered)return;
  const inp=document.getElementById('st-in');if(!inp)return;
  const raw=String(inp.value||'');
  if(!raw.trim())return;
  const ans=C.lines[C.idx].en;
  const ok=_spellNorm(raw)===_spellNorm(ans);
  _stMarkFirst(ok);
  const fb=document.getElementById('st-fb');
  if(ok){
    C.answered=true;
    if(fb){fb.style.color='var(--okt)';fb.innerHTML='정답이에요! ✓<div style="font-weight:400;color:var(--slate);margin-top:4px">'+_stEsc(ans)+'</div>';}
    _stSpeak(C.idx);showMiniConfetti();
    setTimeout(()=>{if(_stState===C){C.answered=false;_stNext();}},1100);
  }else{
    // 틀린 위치를 그 자리에서 보여 준다 (단어 스펠과 같은 _spellSplitAt)
    const at=_spellSplitAt(raw,ans);
    if(fb){
      fb.style.color='var(--warnt)';
      fb.innerHTML='여기부터 달라요 🙂 &nbsp;<span style="font-family:var(--fm)">'+_stEsc(raw.slice(0,at))
        +'<span style="color:var(--coral);text-decoration:underline">'+(_stEsc(raw.slice(at))||'&nbsp;')+'</span></span>';
    }
    inp.classList.add('bad');
    setTimeout(()=>{const i=document.getElementById('st-in');if(i)i.classList.remove('bad');},320);
  }
}
function _stSpellSkip(){
  const C=_stState;if(!C)return;
  _stMarkFirst(false);
  const fb=document.getElementById('st-fb');
  if(fb){fb.style.color='var(--slate)';fb.innerHTML='정답: <strong style="color:var(--navy)">'+_stEsc(C.lines[C.idx].en)+'</strong>';}
  _stSpeak(C.idx);
  setTimeout(()=>{if(_stState===C)_stNext();},1600);
}

// ── ⑤ 빈칸 — 선생님이 지정한 단어만 빈칸 ──
// 빈칸이 들어가는 문장만 모아 둔다 (지정 단어가 없는 문장은 건너뛴다)
function _stClozeItems(lines,words){
  const esc=w=>String(w).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const out=[];
  lines.forEach((row,li)=>{
    let parts=[{t:'text',v:row.en}],answers=[];
    const cap=(typeof SENT_CLOZE_MAX==='number')?SENT_CLOZE_MAX:2;
    words.forEach(w=>{
      if(answers.length>=cap)return;              // 한 문장에 빈칸은 최대 2개
      for(let pi=0;pi<parts.length;pi++){
        if(parts[pi].t!=='text')continue;
        const m=parts[pi].v.match(new RegExp('(?<![A-Za-z])('+esc(w)+')(?![A-Za-z])','i'));
        if(!m)continue;
        const before=parts[pi].v.slice(0,m.index),after=parts[pi].v.slice(m.index+m[0].length);
        const si=answers.length;answers.push(m[0]);
        parts.splice(pi,1,{t:'text',v:before},{t:'blank',i:si},{t:'text',v:after});
        break;
      }
    });
    if(answers.length)out.push({li:li,parts:parts,answers:answers});
  });
  return out;
}
function _stClozeLoad(){
  const C=_stState;if(!C)return;
  const it=C.clozeItems[C.idx];if(!it)return;
  // 보기: 이 문장의 정답 + 다른 문장의 지정 단어 2개
  const others=C.cloze.filter(w=>!it.answers.some(a=>a.toLowerCase()===String(w).toLowerCase()));
  C.cBank=_shuffle(it.answers.concat(_shuffle(others).slice(0,2)));
  C.cFill=new Array(it.answers.length).fill(null);
  C.cRes=new Array(it.answers.length).fill(null);
  C.cSel=null;
}
function _stClozeDraw(body,footer){
  const C=_stState;if(!C)return;
  if(!C.cFill)_stClozeLoad();
  const it=C.clozeItems[C.idx];
  if(!it){ _stNext(); return; }
  const row=C.lines[it.li];
  const html=it.parts.map(p=>{
    if(p.t==='text')return _stEsc(p.v);
    const v=C.cFill[p.i],res=C.cRes[p.i];
    const cls='st-blank'+(res==='ok'?' ok':res==='no'?' no':'')+(v?' filled':'');
    return '<button class="'+cls+'" onclick="_stClozePlace('+p.i+')">'+(v?_stEsc(v):'____')+'</button>';
  }).join('');
  const bank=C.cBank.map((w,i)=>{
    const used=C.cFill.some((v,bi)=>v===w&&C.cRes[bi]!=='no');
    return '<button class="st-tok'+(C.cSel===i?' sel':'')+'" '+(used?'disabled style="opacity:.3"':'')
      +' onclick="_stClozePick('+i+')">'+_stEsc(w)+'</button>';
  }).join('');
  body.innerHTML=_stPhaseBar()+'<div style="padding:0 16px 12px">'+_stHead()
    +((row.label&&typeof ppSpeakerBadge==='function')?('<div style="margin-bottom:6px">'+ppSpeakerBadge(row.label)+'</div>'):'')
    +(row.ko?'<div class="st-ko">'+_stEsc(row.ko)+'</div>':'')
    +'<div class="st-clozebox">'+html+'</div>'
    +'<div class="st-bank">'+bank+'</div></div>';
  const full=C.cFill.every(v=>v);
  footer.innerHTML='<div style="display:flex;gap:8px">'
    +'<button class="btn bo bsm" style="border-radius:var(--rpill)" onclick="_stClozeLoad();_stClozeDraw(document.getElementById(\'ms-body\'),document.getElementById(\'ms-footer\'))">↺ 다시</button>'
    +'<button class="btn bt" style="flex:1;border-radius:var(--rpill);padding:12px;font-weight:700" '+(full?'':'disabled')
    +' onclick="_stClozeCheck()">'+(full?'정답 확인':'빈칸을 채워요')+'</button></div>';
}
function _stClozePick(i){const C=_stState;if(!C)return;C.cSel=(C.cSel===i?null:i);_stClozeDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));}
function _stClozePlace(bi){
  const C=_stState;if(!C)return;
  if(C.cRes[bi]==='ok')return;
  if(C.cSel==null){C.cFill[bi]=null;C.cRes[bi]=null;}
  else{C.cFill[bi]=C.cBank[C.cSel];C.cRes[bi]=null;C.cSel=null;}
  _stClozeDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));
}
function _stClozeCheck(){
  const C=_stState;if(!C)return;
  const it=C.clozeItems[C.idx];if(!it)return;
  let allOk=true;
  it.answers.forEach((a,i)=>{
    const ok=String(C.cFill[i]||'').toLowerCase()===String(a).toLowerCase();
    C.cRes[i]=ok?'ok':'no';if(!ok)allOk=false;
  });
  _stMarkFirst(allOk);
  _stClozeDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));
  if(allOk){
    _stSpeak(it.li);showMiniConfetti();
    setTimeout(()=>{if(_stState===C)_stNext();},1000);
  }else{
    setTimeout(()=>{
      if(_stState!==C)return;
      C.cRes=C.cRes.map(r=>r==='ok'?'ok':null);
      C.cFill=C.cFill.map((v,i)=>C.cRes[i]==='ok'?v:null);
      _stClozeDraw(document.getElementById('ms-body'),document.getElementById('ms-footer'));
    },1000);
  }
}
// 미션: 마무리 게임 (뜻 보고 알맞은 단어 빠르게 고르기)
let _msGame=null;
function renderMsGame(body,footer){
  const{tb,unitKey}=_msState;
  const words=tuNormWords(tb.units?.[unitKey]||[]).filter(w=>w.word);
  const targets=words.filter(w=>w.ko);
  if(targets.length<3||words.length<4){body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:var(--fs-base)">게임에 쓸 단어가 부족해요</div>';footer.innerHTML=msDoneBtn('game','✓ 완료');return;}
  const pool=[...new Set(words.map(w=>w.word))];
  const rounds=_shuffle(targets).slice(0,8).map(t=>{
    const distract=_shuffle(pool.filter(w=>w.toLowerCase()!==t.word.toLowerCase())).slice(0,3);
    return {ans:t.word,ko:t.ko,options:_shuffle([t.word,...distract])};
  });
  _msGame={rounds,idx:0,score:0,streak:0,best:0,locked:false};
  msGameDraw();
}
function msGameDraw(){
  const G=_msGame;if(!G)return;
  const body=document.getElementById('ms-body'),footer=document.getElementById('ms-footer');
  if(G.idx>=G.rounds.length){
    const pct=Math.round(G.score/G.rounds.length*100);
    body.innerHTML='<div style="padding:2rem 1rem;text-align:center">'
      +'<div style="font-size:44px;margin-bottom:6px">'+(pct>=80?'🏆':pct>=50?'🎉':'💪')+'</div>'
      +'<div style="font-size:var(--fs-lg);font-weight:800;color:var(--navy)">게임 끝! '+G.score+' / '+G.rounds.length+' 정답</div>'
      +'<div style="font-size:var(--fs-md);color:var(--slate);margin-top:3px">최고 연속 '+G.best+'개 🔥</div>'
      +'<button class="btn bo bsm" style="margin-top:10px;border-radius:var(--rpill)" onclick="renderMsGame(document.getElementById(\'ms-body\'),document.getElementById(\'ms-footer\'))">↺ 다시 하기</button>'
      +'</div>';
    footer.innerHTML=msDoneBtn('game','✓ 게임 완료!');
    return;
  }
  const r=G.rounds[G.idx];
  const opts=r.options.map(w=>{
    let st='border:1.5px solid var(--border);background:#fff;color:var(--navy)';
    if(G.locked){
      if(w===r.ans)st='border:1.5px solid var(--okt);background:var(--okl);color:var(--okt)';
      else if(w===G.picked)st='border:1.5px solid #dc2626;background:#fdecec;color:#dc2626';
      else st='border:1.5px solid var(--border);background:#fff;color:var(--slate);opacity:.6';
    }
    return '<button onclick="msGamePick(\''+w.replace(/'/g,"\\'")+'\')" '+(G.locked?'disabled':'')+' style="'+st+';padding:15px 10px;border-radius:var(--r-chip);font-weight:800;font-size:var(--fs-lg);font-family:var(--fb);cursor:pointer">'+w+'</button>';
  }).join('');
  body.innerHTML='<div style="padding:14px 16px">'
    +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">'
    +'<span style="font-size:var(--fs-sm);font-weight:700;color:var(--slate)">'+(G.idx+1)+' / '+G.rounds.length+'</span>'
    +'<span style="font-size:var(--fs-md);font-weight:800;color:var(--teal)">점수 '+G.score+(G.streak>1?' · 🔥'+G.streak+'연속':'')+'</span></div>'
    +'<div style="text-align:center;padding:22px 12px;background:var(--tl);border-radius:var(--r-card-lg);margin-bottom:14px">'
    +'<div style="font-size:var(--fs-sm);color:var(--slate);margin-bottom:4px">이 뜻의 영어 단어는?</div>'
    +'<div style="font-size:22px;font-weight:800;color:var(--navy)">'+r.ko+'</div></div>'
    +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">'+opts+'</div>'
    +'</div>';
  footer.innerHTML='<div style="font-size:var(--fs-sm);color:var(--slate);text-align:center">알맞은 단어를 눌러요 · 틀려도 괜찮아요!</div>';
}
function msGamePick(w){
  const G=_msGame;if(!G||G.locked)return;
  const r=G.rounds[G.idx];
  G.locked=true;G.picked=w;
  const correct=w.toLowerCase()===r.ans.toLowerCase();
  if(correct){G.score++;G.streak++;if(G.streak>G.best)G.best=G.streak;speakWord(r.ans);showMiniConfetti();}
  else{G.streak=0;}
  msGameDraw();
  setTimeout(()=>{if(_msGame!==G)return;G.idx++;G.locked=false;G.picked=null;msGameDraw();},correct?750:1250);
}

// 미션 4: 낭독 녹음 (본문 보며 녹음 → 제출하면 자동 완료)
function renderMsRecord(body,footer){
  const{tb,unitKey,a}=_msState;
  const text=tb.unitTexts?.[unitKey]||'';
  const done=!!(a.progress||{}).record;
  const readPractice=(msReadSupported()&&text)
    ?'<div style="margin-bottom:12px;padding:10px 12px;border:1.5px solid var(--teal);border-radius:var(--rs);background:var(--tl)">'
      +'<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">'
      +'<span style="font-size:var(--fs-base);font-weight:800;color:var(--navy)">🗣 따라 읽기 연습 <span style="font-weight:400;color:var(--slate)">— AI가 발음 정확도를 채점해요</span></span>'
      +(a.readAccuracy!=null?'<span style="font-size:var(--fs-sm);font-weight:700;color:var(--okt)">최근 '+a.readAccuracy+'%</span>':'')
      +'</div>'
      +'<div id="ms-read-practice"><button class="btn bt bsm" style="border-radius:var(--rpill)" onclick="msReadStart()">▶ 문장별 연습 시작</button>'
      +'<span style="font-size:var(--fs-sm);color:var(--slate);margin-left:8px">맞게 읽은 단어는 파란색, 놓친 단어는 빨간색!</span></div>'
      +'</div>'
    :'';
  body.innerHTML='<div style="padding:12px 16px">'
    +'<div style="font-size:var(--fs-md);color:var(--slate);margin-bottom:10px">본문을 <b>소리 내어 읽으면서 녹음</b>해 주세요. 제출하면 선생님이 들어보실 거예요 🎧</div>'
    +readPractice
    +(done&&a.recUrl?'<div style="margin-bottom:10px;padding:10px;background:var(--okl);border-radius:var(--rs);font-size:var(--fs-md);color:var(--okt)">✅ 낭독을 제출했어요! 다시 녹음해서 또 제출할 수도 있어요.<audio controls src="'+a.recUrl+'" style="width:100%;height:32px;margin-top:6px"></audio></div>':'')
    +'<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">'
    +'<button id="ms-rec-start" class="btn bt" style="border-radius:var(--rpill);padding:11px 20px;font-weight:700" onclick="msStartRec()">🎙 녹음 시작</button>'
    +'<button id="ms-rec-stop" class="btn bd" style="display:none;border-radius:var(--rpill);padding:11px 20px" onclick="msStopRec()">⏹ 녹음 끝내기</button>'
    +'<span id="ms-rec-timer" style="display:none;font-size:var(--fs-base);color:var(--coral);font-weight:700">⏺ <span id="ms-rec-time">0:00</span></span>'
    +'</div>'
    +'<div id="ms-rec-preview" style="display:none;margin-bottom:10px">'
    +'<audio id="ms-rec-player" controls style="width:100%;height:34px"></audio>'
    +'<button id="ms-rec-submit" class="btn bt" style="width:100%;margin-top:6px;border-radius:var(--rpill);padding:12px;font-weight:700" onclick="msSubmitRec()">📤 낭독 제출하기</button>'
    +'<div id="ms-rec-status" style="margin-top:6px;font-size:var(--fs-md);line-height:1.6"></div>'
    +'</div>'
    +(text?'<div style="font-size:var(--fs-lg);line-height:1.9;color:var(--navy);border-top:1px solid var(--border);padding-top:10px">'+text.split(/\n+/).map(p=>'<p style="margin:0 0 8px">'+p+'</p>').join('')+'</div>':'')
    +'</div>';
  footer.innerHTML=done
    ?'<button class="btn bo" style="width:100%;border-radius:var(--rpill);padding:13px" disabled>✓ 낭독 제출 완료</button>'
    :'<div style="font-size:var(--fs-sm);color:var(--slate);text-align:center">녹음을 제출하면 자동으로 완료 처리돼요</div>';
}
async function msStartRec(){
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    const rec=new MediaRecorder(stream);const chunks=[];
    rec.ondataavailable=e=>{if(e.data.size>0)chunks.push(e.data);};
    rec.onstop=()=>{
      stream.getTracks().forEach(t=>t.stop());
      _msRecBlob=new Blob(chunks,{type:'audio/webm'});
      const player=document.getElementById('ms-rec-player');if(player)player.src=URL.createObjectURL(_msRecBlob);
      const prev=document.getElementById('ms-rec-preview');if(prev)prev.style.display='block';
      clearInterval(_msTimerInt);_msTimerInt=null;
      document.getElementById('ms-rec-start')?.style.setProperty('display','');
      document.getElementById('ms-rec-stop')?.style.setProperty('display','none');
      document.getElementById('ms-rec-timer')?.style.setProperty('display','none');
    };
    rec.start();
    _brStream=stream;_brRecorder=rec;
    document.getElementById('ms-rec-start')?.style.setProperty('display','none');
    document.getElementById('ms-rec-stop')?.style.setProperty('display','');
    document.getElementById('ms-rec-timer')?.style.setProperty('display','');
    let secs=0;clearInterval(_msTimerInt);
    _msTimerInt=setInterval(()=>{secs++;const m=Math.floor(secs/60),s=secs%60;const el=document.getElementById('ms-rec-time');if(el)el.textContent=m+':'+(s<10?'0':'')+s;},1000);
  }catch(e){toast('마이크 접근이 필요합니다');}
}
function msStopRec(){if(_brRecorder&&_brRecorder.state==='recording')_brRecorder.stop();}
async function msSubmitRec(){
  if(!_msRecBlob){toast('녹음이 없습니다');return;}
  const{a,sid,tb,unitKey}=_msState;
  const st=document.getElementById('ms-rec-status');
  const btn=document.getElementById('ms-rec-submit');
  if(st)st.innerHTML='<span style="color:var(--slate)">업로드 중...</span>';
  if(btn)btn.disabled=true;
  const{name,preset}=DB.cld();
  let audioUrl='';
  try{
    if(name&&preset){
      const fd=new FormData();fd.append('file',new File([_msRecBlob],'mission.webm',{type:'audio/webm'}));
      fd.append('upload_preset',preset);fd.append('resource_type','video');
      const res=await fetch('https://api.cloudinary.com/v1_1/'+name+'/video/upload',{method:'POST',body:fd});
      if(res.ok)audioUrl=(await res.json()).secure_url;
    }
  }catch(e){console.error(e);}
  if(!audioUrl){if(st)st.innerHTML='<span style="color:red">업로드에 실패했어요. 다시 시도해 주세요</span>';if(btn)btn.disabled=false;return;}
  a.recUrl=audioUrl;a.recAt=new Date().toISOString();
  const today=ppToday();
  const logId=uid();
  const title=((a.bookTitle||tb.title||'')+' '+(unitKey||'')).trim();
  const logEntry={id:logId,sid,date:today,audioUrl,bookTitle:title,bookId:'',type:'recording',read:false};
  try{await supaUpsert('logs',logId,logEntry,sid);if(!_cache.logs)_cache.logs=[];_cache.logs.unshift(logEntry);}catch(e){console.error(e);}
  _msRecBlob=null;
  if(st)st.innerHTML='<span style="color:var(--teal)">제출 완료! 🎉</span>';
  await msCompleteMission('record');
}

// ── 따라 읽기 정확도 평가 (Web Speech API 음성 인식) ──
// 학생이 문장을 소리 내어 읽으면 단어별로 맞춘 단어는 청록, 못 읽은 단어는 적색 표시.
// 문장별 정확도 → 평균을 assignment.readAccuracy 에 저장해 선생님이 확인.
let _msRead=null,_msSR=null,_msReadTrans='';

function msReadSupported(){return !!(window.SpeechRecognition||window.webkitSpeechRecognition);}
function msNormWord(w){return (w||'').toLowerCase().replace(/[^a-z']/g,'');}
function msSplitSents(text){
  return (text||'').replace(/\s+/g,' ').split(/(?<=[.!?])\s+/).map(s=>s.trim()).filter(s=>s&&s.split(' ').filter(Boolean).length>=2);
}
function msReadStart(){
  const{tb,unitKey}=_msState||{};if(!tb)return;
  const sents=msSplitSents((typeof ppDialogText==='function')?ppDialogText(tb.unitTexts?.[unitKey]||''):(tb.unitTexts?.[unitKey]||''));
  if(!sents.length){toast('연습할 본문이 없어요');return;}
  _msRead={sents,idx:0,scores:[]};
  msRenderReadSent();
}
function msStopSR(){try{if(_msSR){_msSR.onend=null;_msSR.stop();}}catch(e){}_msSR=null;
  const b=document.getElementById('ms-read-mic');if(b){b.textContent='🎤 읽기 시작';b.classList.remove('bd');b.classList.add('bt');}}
function msRenderReadSent(){
  const el=document.getElementById('ms-read-practice');if(!el||!_msRead)return;
  msStopSR();_msReadTrans='';
  const{sents,idx,scores}=_msRead;
  if(idx>=sents.length){
    const avg=scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):0;
    const{a,sid}=_msState;
    const prevBest=a.readBest||0;
    const isNewBest=avg>prevBest&&prevBest>0;
    a.readAccuracy=avg;                       // 최근 점수 (선생님용)
    if(avg>(a.readBest||0))a.readBest=avg;     // 자기 최고 기록
    a.readTries=(a.readTries||0)+1;            // 노력(시도) 횟수
    supaUpsert('assignments',a.id,a,sid).then(()=>{
      const ci=(_cache.assignments||[]).findIndex(x=>x.id===a.id);if(ci>=0)_cache.assignments[ci]=a;
    }).catch(()=>{});
    // 학생 화면: 점수 대신 별점 + 성장 중심 메시지 (낮은 점수는 숫자 미노출)
    const stars=msReadStars(avg);
    const starHtml=stars?'⭐'.repeat(stars):'🌱';
    const msg=stars===3?'완벽한 낭독이에요!':stars===2?'정말 잘 읽었어요!':stars===1?'점점 좋아지고 있어요!':'연습한 것 자체가 대단해요!';
    const growth=isNewBest?'<div style="font-size:var(--fs-md);font-weight:800;color:var(--warnt);margin-top:4px">🏆 내 최고 기록 갱신!</div>'
      :(a.readTries>=3?'<div style="font-size:var(--fs-md);font-weight:700;color:var(--tealt);margin-top:4px">🔥 '+a.readTries+'번째 도전 — 끈기가 최고예요!</div>':'');
    el.innerHTML='<div style="text-align:center;padding:10px 0">'
      +'<div style="font-size:30px;margin-bottom:4px">'+starHtml+'</div>'
      +'<div style="font-size:var(--fs-lg);font-weight:800;color:var(--navy)">읽기 연습 완료 — '+msg+'</div>'
      +(stars>=2?'<div style="font-size:var(--fs-md);color:var(--okt);font-weight:700;margin-top:2px">정확도 '+avg+'%</div>':'')
      +growth
      +'<div style="font-size:var(--fs-sm);color:var(--slate);margin-top:3px">선생님에게 자동으로 전달됐어요</div>'
      +'<button class="btn bo bsm" style="margin-top:8px;border-radius:var(--rpill)" onclick="msReadStart()">🔁 다시 연습하기</button>'
      +'</div>';
    return;
  }
  const words=sents[idx].split(' ').filter(Boolean);
  el.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">'
    +'<span style="font-size:var(--fs-sm);font-weight:700;color:var(--slate)">문장 '+(idx+1)+' / '+sents.length+'</span>'
    +'<span id="ms-read-score" style="font-size:var(--fs-sm);font-weight:700;color:var(--teal)"></span></div>'
    +'<div id="ms-read-sent" style="font-size:var(--fs-xl);line-height:1.8;color:var(--navy);padding:10px 12px;background:#fff;border:1.5px solid var(--border);border-radius:var(--rs);margin-bottom:8px">'
    +words.map((w,i)=>'<span id="ms-rw-'+i+'">'+w+'</span>').join(' ')+'</div>'
    +'<div style="display:flex;gap:6px;flex-wrap:wrap">'
    +'<button class="btn ba bsm" style="border-radius:var(--rpill)" onclick="msReadListen()">▶ 듣기</button>'
    +'<button id="ms-read-mic" class="btn bt bsm" style="border-radius:var(--rpill)" onclick="msReadMic()">🎤 읽기 시작</button>'
    +'<button class="btn bo bsm" style="border-radius:var(--rpill);margin-left:auto" onclick="msReadNext(true)">건너뛰기 →</button>'
    +'</div>';
}
function msReadListen(){
  if(!_msRead)return;stopSpeak();
  const L=msTtsL();
  speakSmart(_msRead.sents[_msRead.idx],{el:L.el,tts:L.tts});
}
// 본문 단어 vs 인식된 단어 순차 매칭 → 색칠, 정확도(%) 반환
function msReadColor(transcript,final){
  if(!_msRead)return 0;
  const words=_msRead.sents[_msRead.idx].split(' ').filter(Boolean);
  const heard=(transcript||'').split(/\s+/).map(msNormWord).filter(Boolean);
  let hi=0,matched=0,targetCnt=0;
  words.forEach((w,i)=>{
    const nw=msNormWord(w);const el=document.getElementById('ms-rw-'+i);
    if(!nw){return;}
    targetCnt++;
    let found=-1;
    for(let j=hi;j<heard.length;j++){if(heard[j]===nw){found=j;break;}}
    if(found>=0){hi=found+1;matched++;if(el){el.style.color='var(--tealt)';el.style.fontWeight='700';}}
    else if(final&&el){el.style.color='var(--bad)';el.style.fontWeight='600';}
  });
  return Math.round(matched/Math.max(1,targetCnt)*100);
}
function msReadMic(){
  if(_msSR){ // 진행 중 → 종료(평가 확정)
    msReadDone();return;
  }
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){toast('이 브라우저는 음성 인식을 지원하지 않아요 — 크롬/엣지에서 사용해 주세요');return;}
  stopSpeak();_msReadTrans='';
  const r=new SR();
  r.lang='en-US';r.continuous=true;r.interimResults=true;r.maxAlternatives=1;
  r.onresult=e=>{
    _msReadTrans=[...e.results].map(x=>x[0].transcript).join(' ');
    const pct=msReadColor(_msReadTrans,false);
    const sc=document.getElementById('ms-read-score');if(sc)sc.textContent=pct+'%';
  };
  r.onerror=e=>{if(e.error==='not-allowed')toast('마이크 권한을 허용해 주세요');msStopSR();};
  r.onend=()=>{_msSR=null;msReadDone();};
  try{r.start();}catch(e){toast('음성 인식을 시작할 수 없어요');return;}
  _msSR=r;
  const b=document.getElementById('ms-read-mic');
  if(b){b.textContent='⏹ 다 읽었어요';b.classList.remove('bt');b.classList.add('bd');}
}
function msReadStars(pct){return pct>=85?3:pct>=65?2:pct>=40?1:0;}
function msReadDone(){
  msStopSR();
  if(!_msRead)return;
  const pct=msReadColor(_msReadTrans,true);
  const sc=document.getElementById('ms-read-score');if(sc)sc.textContent='';
  const el=document.getElementById('ms-read-practice');if(!el)return;
  if(document.getElementById('ms-read-result'))return; // 중복 방지
  // 못 읽은 단어 수집 (적색 표시된 것)
  const words=_msRead.sents[_msRead.idx].split(' ').filter(Boolean);
  const missed=[];
  words.forEach((w,i)=>{
    const e2=document.getElementById('ms-rw-'+i);
    if(e2&&e2.style.color==='rgb(220, 38, 38)'){const clean=w.replace(/[^A-Za-z']/g,'');if(clean)missed.push({w:clean,i});}
  });
  const stars=msReadStars(pct);
  const starHtml=stars?'⭐'.repeat(stars):'🌱';
  const msg=stars===3?'완벽해요!':stars===2?'정말 잘 읽었어요!':stars===1?'좋아요! 빨간 단어만 다시 볼까요?':'천천히 또박또박, 한 번 더! 할 수 있어요';
  const bar=document.createElement('div');
  bar.id='ms-read-result';
  bar.style.cssText='margin-top:8px';
  bar.innerHTML='<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">'
    +'<span style="font-size:var(--fs-lg)">'+starHtml+'</span>'
    +'<span style="font-size:var(--fs-base);font-weight:800;color:var(--navy)">'+msg+'</span>'
    +(stars>=2?'<span style="font-size:var(--fs-sm);font-weight:700;color:var(--okt)">'+pct+'%</span>':'')
    +'<button class="btn bo bsm" style="border-radius:var(--rpill)" onclick="msRenderReadSent()">🔁 다시</button>'
    +'<button class="btn bt bsm" style="border-radius:var(--rpill);margin-left:auto" onclick="msReadNext(false,'+pct+')">다음 문장 →</button>'
    +'</div>'
    +(missed.length?'<div style="margin-top:8px;display:flex;flex-direction:column;gap:5px">'
      +missed.slice(0,3).map(m=>'<div style="display:flex;align-items:center;gap:7px;background:#fff;border:1.5px solid var(--border);border-radius:var(--rs);padding:6px 9px">'
        +'<b style="color:var(--bad);font-family:var(--fd)">'+m.w+'</b>'
        +'<button class="btn ba bsm" style="border-radius:var(--rpill);font-size:var(--fs-sm)" onclick="speakSmart(\''+m.w.replace(/'/g,"\\'")+'\',0.8)">🔊 듣기</button>'
        +'<button class="btn bt bsm" id="ms-wr-'+m.i+'" style="border-radius:var(--rpill);font-size:var(--fs-sm)" onclick="msWordRetry(\''+m.w.replace(/'/g,"\\'")+'\','+m.i+')">🎤 이 단어 다시</button>'
        +'</div>').join('')
      +'</div><div id="ms-read-tip" style="margin-top:6px;font-size:var(--fs-md);line-height:1.6;color:var(--tealt)"></div>':'');
  el.appendChild(bar);
  if(missed.length)msReadAiTip(_msRead.sents[_msRead.idx],missed.map(m=>m.w));
}
// 못 읽은 단어 1개만 다시 도전 — 성공 경험을 빠르게
function msWordRetry(word,i){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){toast('이 브라우저는 음성 인식을 지원하지 않아요');return;}
  msStopSR();stopSpeak();
  const btn=document.getElementById('ms-wr-'+i);
  if(btn){btn.textContent='👂 듣는 중...';btn.disabled=true;}
  const r=new SR();
  r.lang='en-US';r.continuous=false;r.interimResults=false;r.maxAlternatives=3;
  let handled=false;
  const finish=ok=>{
    if(handled)return;handled=true;
    if(btn){btn.disabled=false;}
    const span=document.getElementById('ms-rw-'+i);
    if(ok){
      if(span){span.style.color='var(--tealt)';span.style.fontWeight='700';}
      if(btn){btn.textContent='✓ 성공!';btn.classList.remove('bt');btn.classList.add('bo');}
      showMiniConfetti();
    }else{
      if(btn)btn.textContent='🎤 한 번 더';
    }
  };
  r.onresult=e=>{
    const alts=[...(e.results[0]||[])].map(x=>msNormWord(x.transcript));
    const target=msNormWord(word);
    finish(alts.some(t=>t===target||t.split(/\s+/).includes(target)));
  };
  r.onerror=()=>finish(false);
  r.onend=()=>finish(false);
  try{r.start();_msSR=r;}catch(e){finish(false);}
}
// AI 발음 코칭: 못 읽은 단어에 대한 한국어 팁 1-2줄 (기존 claude-proxy 재사용)
async function msReadAiTip(sentence,missedWords){
  const el=document.getElementById('ms-read-tip');if(!el)return;
  const apiKey=DB.api();if(!apiKey)return;
  el.innerHTML='<span style="color:var(--slate)">💡 발음 팁 만드는 중...</span>';
  try{
    const d=await callClaudeProxy({model:'claude-haiku-4-5-20251001',max_tokens:160,messages:[{role:'user',
      content:'당신은 다정한 초등 영어 발음 코치입니다. 학생이 문장 "'+sentence+'"을 소리 내어 읽었는데 음성 인식이 다음 단어를 알아듣지 못했어요: '+missedWords.slice(0,3).join(', ')
      +(_msReadTrans?' (인식된 발화: "'+_msReadTrans.slice(0,100)+'")':'')
      +'. 단어별로 한국어 발음 팁을 1줄씩 써주세요. 아이가 이해할 쉬운 표현, 격려하는 톤, 각 줄은 "단어 → 팁" 형식, 총 3줄 이내.'}]});
    const lines=(d.content?.[0]?.text||'').split('\n').map(l=>l.replace(/^[#*\-\s]+/,'').trim()).filter(l=>l&&/→|:/.test(l));
    el.innerHTML=lines.length?lines.map(l=>'💡 '+l).join('<br>'):'';
  }catch(e){el.innerHTML='';}
}
function msReadNext(skip,pct){
  if(!_msRead)return;
  msStopSR();
  if(!skip)_msRead.scores.push(pct||0);
  _msRead.idx++;
  msRenderReadSent();
}

// ── 속도 레벨 UI + 문장별 재생 (레벨별 쉼 + 문장 하이라이트) ──
function ttsLevelSeg(cur,fnName){
  return '<div class="seg" style="flex:0 0 auto">'+Object.entries(TTS_LEVELS).map(([id,L])=>
    '<button type="button" class="'+(cur===id?'seg-on':'')+'" onclick="'+fnName+'(\''+id+'\')" style="font-size:var(--fs-sm);padding:5px 9px">'+L.label+'</button>').join('')+'</div>';
}
async function speakSentences(text,levelId,hiPrefix,opts){
  if(typeof ppDialogText==='function')text=ppDialogText(text);   // 화자 라벨 제거 (문장 번호도 이 기준)
  // opts.noGen: 새로 만들지 않는다 — 캐시 음원이 있으면 그것, 없으면 브라우저 음성
  const _noGen=!!(opts&&opts.noGen);
  const L=TTS_LEVELS[levelId]||TTS_LEVELS.intermediate;
  const sents=ttsSplitSents(text);
  if(!sents.length)return true;
  stopSpeak();
  const tok=_seqTok;
  for(let i=0;i<sents.length;i++){
    if(tok!==_seqTok)return false;
    if(hiPrefix){
      document.querySelectorAll('[id^="'+hiPrefix+'"]').forEach(e=>e.style.background='');
      const el=document.getElementById(hiPrefix+i);
      if(el){el.style.background='var(--tl)';el.style.borderRadius='4px';el.scrollIntoView({behavior:'smooth',block:'center'});}
    }
    if(_noGen&&typeof speakCachedOnly==='function')await speakCachedOnly(sents[i],{el:L.el,tts:L.tts});
    else await speakSmart(sents[i],{el:L.el,tts:L.tts});
    if(tok!==_seqTok)return false;
    if(i<sents.length-1)await new Promise(r=>setTimeout(r,L.gap)); // 문장 사이 쉼
  }
  if(hiPrefix)document.querySelectorAll('[id^="'+hiPrefix+'"]').forEach(e=>e.style.background='');
  return true;
}
// 레벨 연동 본문 레이아웃: 초급=한 줄에 한 문장 / 중·고급=문단 단위 줄바꿈
// (문장 id 순서는 speakSentences의 ttsSplitSents 순서와 동일하게 유지)
function ttsSentHtml(text,words,prefix,levelId){
  // 대화문이면 화자를 본문에서 떼어 작은 배지로만 보여 준다.
  // 문장 번호(prefix+i)는 ppDialogText 로 만든 텍스트 기준 — 음성 타임스탬프와 같은 순서다.
  const _dlg=(typeof ppParseDialog==='function')?ppParseDialog(text):{dialog:false,lines:[]};
  const _src=(typeof ppDialogText==='function')?ppDialogText(text):(text||'');
  const paras=(_src||'').split(/\n+/).map(p=>p.trim()).filter(Boolean);
  const _bdg=i=>(_dlg.dialog&&_dlg.lines[i]&&_dlg.lines[i].label)?ppSpeakerBadge(_dlg.lines[i].label):'';
  let gi=0;
  if(levelId==='beginner'){
    return paras.map((p,pi)=>
      _bdg(pi)+ttsSplitSents(p).map(s=>`<div id="${prefix}${gi++}" style="transition:background .2s;border-radius:var(--r-ctl);padding:2px 4px;margin:0 0 6px">${_renderHighlightedText(s,words)}</div>`).join('')
    ).join('<div style="height:10px"></div>');
  }
  return paras.map((p,pi)=>
    '<p style="margin:0 0 12px">'+_bdg(pi)+ttsSplitSents(p).map(s=>`<span id="${prefix}${gi++}" style="transition:background .2s;border-radius:var(--r-ctl)">${_renderHighlightedText(s,words)}</span>`).join(' ')+'</p>'
  ).join('');
}
function msSetTtsLevel(l){if(_msState){_msState.ttsLevel=l;stopSpeak();renderMsStep(_msState.idx);}}
function urSetTtsLevel(l){if(_urState){_urState.ttsLevel=l;stopSpeak();renderUrStep(_urState.step);}}
// 본문 통짜 재생 — 자연스러운 단일 오디오를 Web Audio로 "문장 구간+자연 여운"까지
// 그대로 이어 재생하고, 레벨별 쉼은 구간 사이에만 삽입 (오디오 절단/일시정지 없음).
// 닫기(X)·다른 재생 시 세대 토큰으로 즉시 정지, 생성 대기 중 취소도 차단.
let _waCtx=null,_waSrc=null;
window._waStop=function(){
  try{if(_waSrc){_waSrc.onended=null;_waSrc.stop();}}catch(e){}
  _waSrc=null;
};
async function playPassage(text,levelId,hiPrefix){
  if(typeof ppDialogText==='function')text=ppDialogText(text);   // 화자 라벨 제거
  const L=TTS_LEVELS[levelId]||TTS_LEVELS.intermediate;
  const cfg=(typeof elevenCfg==='function')?elevenCfg():null;
  if(!cfg||text.length>2500)return speakSentences(text,levelId,hiPrefix,{noGen:text.length>ppTtsAutoMax()});
  stopSpeak();
  const tok=_seqTok;                 // ← 생성 "전"에 캡처: 대기 중 X를 누르면 아래에서 중단
  let pa;
  // 속도는 생성 단계에서 네이티브로 (재생단 감속은 피치가 내려가 목소리가 변조됨)
  try{pa=await elevenGetPassageAudio(text,cfg,L.gen||1);}
  catch(e){
    // 자동 생성 상한(ⓑ)·서버 월 누적 상한에 걸린 경우에는 새로 만들지 않고 읽는다.
    // 학생 화면에는 아무 경고도 띄우지 않는다 — 소리는 그대로 난다.
    const capped=(e.message==='PP_TTS_AUTO_MAX')||!!window._ttsCap;
    if(!capped)console.warn('통짜 생성 실패 → 문장별 폴백:',e.message);
    return tok===_seqTok?speakSentences(text,levelId,hiPrefix,{noGen:capped}):false;
  }
  if(tok!==_seqTok)return false;     // 생성 중 닫힘/다른 재생 → 소리 내지 않음
  const gapMs=({beginner:700,intermediate:280,advanced:0})[levelId]??280;
  const clearHi=()=>document.querySelectorAll('[id^="'+hiPrefix+'"]').forEach(e=>e.style.background='');
  const times=(pa.times||[]).filter(Boolean);
  // Web Audio 디코드 (실패 시: 통짜 오디오를 끊김 없이 그대로 재생하는 폴백)
  let buf=null;
  try{
    if(!_waCtx)_waCtx=new (window.AudioContext||window.webkitAudioContext)();
    if(_waCtx.state==='suspended')await _waCtx.resume();
    const ab=await (await fetch(pa.url)).arrayBuffer();
    if(tok!==_seqTok)return false;
    buf=await _waCtx.decodeAudioData(ab);
  }catch(e){console.warn('WebAudio 불가 → 연속 재생 폴백:',e.message);buf=null;}
  if(tok!==_seqTok)return false;
  if(!buf||!times.length){
    // 폴백: 쉼 삽입 없이 자연 흐름 그대로 (하이라이트만 동기화)
    const contOk=await new Promise(res=>{
      const a=(typeof ppAudioEl==='function')?ppAudioEl():new Audio();
      a._res=res;a._stop=()=>{a.onended=a.onerror=a.ontimeupdate=null;a._stop=null;clearHi();res(true);};
      _elAudio=a;
      a.muted=false;a.volume=1;a.playbackRate=1;
      // 속도는 이미 생성에 반영됨 → 1배속 재생 (피치 변형 없음)
      let idx=-1;
      a.ontimeupdate=()=>{
        if(tok!==_seqTok)return;
        const t=a.currentTime;
        for(let i=0;i<times.length;i++){const tm=times[i];if(t>=tm.s-0.05&&t<=tm.e+0.25){if(i!==idx){idx=i;clearHi();const el=document.getElementById(hiPrefix+i);if(el){el.style.background='var(--tl)';el.scrollIntoView({behavior:'smooth',block:'center'});}}break;}}
      };
      const fin=ok=>{a.onended=a.onerror=a.ontimeupdate=null;a._stop=null;clearHi();if(_elAudio===a)_elAudio=null;res(ok);};
      a.onended=()=>fin(true);
      a.onerror=()=>fin(false);   // 주소가 끊긴 경우 → 아래에서 문장별 읽기로 내려간다
      a.src=pa.url;
      a.play().catch(()=>fin(false));
    });
    if(contOk)return true;
    return tok===_seqTok?speakSentences(text,levelId,hiPrefix):false;
  }
  // 구간 스케줄 재생: 각 문장은 다음 문장 시작 직전(자연 여운 포함)까지 통째로
  // 속도는 생성에 이미 반영 → WebAudio는 항상 1배속 (playbackRate 감속은 피치가 떨어짐)
  for(let i=0;i<times.length;i++){
    if(tok!==_seqTok)break;
    clearHi();
    const el=document.getElementById(hiPrefix+i);
    if(el){el.style.background='var(--tl)';el.scrollIntoView({behavior:'smooth',block:'center'});}
    const start=Math.max(0,times[i].s-0.05);
    // 꼬리 여유: 문장 끝 잔향까지 살리되 다음 문장 시작은 침범하지 않음
    const endBound=(i<times.length-1)?Math.max(times[i].e+0.12,times[i+1].s):buf.duration;
    const dur=Math.max(0.05,Math.min(endBound,buf.duration)-start);
    const ok=await new Promise(res=>{
      try{
        const src=_waCtx.createBufferSource();
        src.buffer=buf; // 1배속 고정 (감속은 생성 단계 speed로 처리됨)
        const g=_waCtx.createGain(); // 15ms 페이드 인/50ms 페이드 아웃 — 구간 경계 클릭·뚝 끊김 제거
        src.connect(g);g.connect(_waCtx.destination);
        const t0=_waCtx.currentTime;
        g.gain.setValueAtTime(0.0001,t0);
        g.gain.linearRampToValueAtTime(1,t0+0.015);
        g.gain.setValueAtTime(1,t0+Math.max(0.015,dur-0.05));
        g.gain.linearRampToValueAtTime(0.0001,t0+dur);
        src.onended=()=>{if(_waSrc===src)_waSrc=null;res(true);};
        _waSrc=src;
        src.start(0,start,dur);
      }catch(e){res(false);}
    });
    if(!ok||tok!==_seqTok)break;
    if(gapMs&&i<times.length-1)await new Promise(r=>setTimeout(r,gapMs)); // 문장 사이 쉼 (절단 없음)
  }
  clearHi();
  return tok===_seqTok;
}
async function msListenPlay(){
  const{tb,unitKey}=_msState||{};if(!tb)return;
  const text=tb.unitTexts?.[unitKey]||'';if(!text)return;
  const btn=document.getElementById('ms-tts-btn');if(btn)btn.textContent='▶ 재생 중...';
  // 노래 교재는 새 음성을 만들지 않는다 — 있는 캐시 음원만 쓴다
  if(typeof ppIsSongTb==='function'&&ppIsSongTb(tb))await speakSentences(text,_msState.ttsLevel||'intermediate','ms-ls-',{noGen:true});
  else await playPassage(text,_msState.ttsLevel||'intermediate','ms-ls-');
  const b2=document.getElementById('ms-tts-btn');if(b2)b2.textContent='▶ 듣기';
}
async function urListenPlay(){
  const tb=_urState?.tb;if(!tb)return;
  // 스크립트가 여러 개인 단원은 지금 고른 스크립트만 읽는다 (화면에 보이는 문장과 하이라이트를 맞춤)
  const sc=urScriptsOf(tb,_urState.unitKey);
  const text=(sc?(sc[_urState.scriptIdx||0]?.text||''):(tb.unitTexts?.[_urState.unitKey]||''));
  if(!text)return;
  const btn=document.getElementById('ur-tts-btn');if(btn)btn.textContent='▶ 재생 중...';
  if(typeof ppIsSongTb==='function'&&ppIsSongTb(tb))await speakSentences(text,_urState.ttsLevel||'intermediate','ur-ls-',{noGen:true});
  else await playPassage(text,_urState.ttsLevel||'intermediate','ur-ls-');
  const b2=document.getElementById('ur-tts-btn');if(b2)b2.textContent='▶ 듣기';
}

// ── 원서 AI 듣기 리더 (본문 → ElevenLabs 통짜 재생 + 문장 하이라이트) ──
let _blState=null;
function bookTtsLevel(b){
  const ar=parseFloat(b?.arLevel||b?.ar||'0')||0;
  if(ar&&ar<2)return 'beginner';
  if(ar>=4)return 'advanced';
  return ar?'intermediate':'beginner'; // AR 정보 없으면 초급(안전)
}
function openBookListen(bookId){
  const b=[...(_cache.library||[])].find(x=>x.id===bookId);
  const text=bookTextOf(b);
  if(!b||!text){toast('이 책의 본문이 아직 등록되지 않았어요');return;}
  _blState={b,text,level:bookTtsLevel(b)};
  document.getElementById('bl-title').textContent='🎧 '+(b.title||'원서 듣기');
  document.getElementById('bl-sub').textContent=[(b.series||''),(b.arLevel||b.ar)?'AR '+(b.arLevel||b.ar):''].filter(Boolean).join(' · ');
  stopSpeak();
  blDraw();
  openM('m-book-listen');
}
function blSetLevel(l){if(_blState){_blState.level=l;stopSpeak();blDraw();}}
function blDraw(){
  const S=_blState;if(!S)return;
  const body=document.getElementById('bl-body'),footer=document.getElementById('bl-footer');
  if(!body||!footer)return;
  const sentHtml=ttsSentHtml(S.text,[],'bl-ls-',S.level);
  // 본문을 보면서 낭독 녹음 — 카드의 녹음 흐름(startLibRec 계열)을 모달 전용 id로 재사용
  const safe='bl_'+(S.b.id||'').replace(/[^a-z0-9]/gi,'_');
  const recHtml='<div style="margin:4px 0 10px;padding:9px 12px;background:var(--cream2);border:1px solid var(--border);border-radius:var(--r-card)">'
    +'<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">'
    +'<span style="font-size:var(--fs-md);font-weight:700;color:var(--navy)">🎙 글을 보면서 낭독</span>'
    +`<button id="lib-rec-start-${safe}" class="btn bo bsm" style="font-size:var(--fs-sm)" onclick="startLibRec('${safe}','${currentStudentSid}','${escJsA(S.b.title)}')">🎙 녹음 시작</button>`
    +`<button id="lib-rec-stop-${safe}" class="btn bd bsm" style="display:none;font-size:var(--fs-sm)" onclick="stopLibRec('${safe}')">⏹ 중지</button>`
    +`<span id="lib-rec-timer-${safe}" style="display:none;font-size:var(--fs-md);color:var(--teal);font-family:var(--fm)">⏺ <span id="lib-rec-time-${safe}">0:00</span></span>`
    +'</div>'
    +`<div id="lib-preview-${safe}" style="display:none;margin-top:8px">`
    +`<audio id="lib-player-${safe}" controls style="width:100%;height:34px"></audio>`
    +`<button id="lib-submit-${safe}" class="btn bt bsm" style="margin-top:6px;width:100%;font-size:var(--fs-md)" onclick="submitLibRec('${safe}','${escAttr(S.b.id)}','${currentStudentSid}','${escJsA(S.b.title)}')">📤 낭독 제출</button>`
    +`<div id="lib-ai-${safe}" style="margin-top:6px;font-size:var(--fs-md);line-height:1.6"></div>`
    +'</div></div>';
  body.innerHTML='<div style="padding:12px 16px">'
    +'<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap">'
    +'<button id="bl-play" class="btn bt bsm" style="border-radius:var(--rpill);padding:7px 16px" onclick="blPlay()">▶ 듣기</button>'
    +'<button class="btn ba bsm" style="border-radius:var(--rpill);padding:7px 14px" onclick="blStop()">■ 정지</button>'
    +ttsLevelSeg(S.level,'blSetLevel')
    +'</div>'
    +'<div style="font-size:var(--fs-sm);color:var(--slate);margin-bottom:8px">하이라이트되는 문장을 눈으로 따라 읽으세요 · 속도는 책 수준(<b>'+(TTS_LEVELS[S.level]?.short||'초급')+'</b>) 자동</div>'
    +recHtml
    +'<div style="font-size:var(--fs-lg);line-height:1.95;color:var(--navy)">'+sentHtml+'</div>'
    +'</div>';
  footer.innerHTML='<button class="btn bo" style="width:100%;border-radius:var(--rpill);padding:12px" onclick="closeM(\'m-book-listen\');stopSpeak()">닫기</button>';
}
function blStop(){stopSpeak();const b=document.getElementById('bl-play');if(b)b.textContent='▶ 듣기';}
async function blPlay(){
  const S=_blState;if(!S)return;
  const btn=document.getElementById('bl-play');if(btn)btn.textContent='▶ 재생 중...';
  await playPassage(S.text,S.level,'bl-ls-');
  const b2=document.getElementById('bl-play');if(b2)b2.textContent='▶ 듣기';
}

// ── 워크시트 열람 (학생용 라이트 뷰어 — 문제만, 답 숨김) ──
async function openWsView(wsId,asgnId,sid){
  const body=document.getElementById('wsv-body'),footer=document.getElementById('wsv-footer');
  if(!body)return;
  document.getElementById('wsv-title').textContent='🗒️ 워크시트';
  document.getElementById('wsv-sub').textContent='';
  body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:14px">불러오는 중…</div>';
  footer.innerHTML='';
  openM('m-ws-view');
  let w=null;
  try{
    const r=await fetch(`${SUPA_URL}/rest/v1/worksheets?id=eq.${encodeURIComponent(wsId)}&limit=1`,{headers:{...SUPA_HEADERS,Accept:'application/vnd.pgrst.object+json'}});
    if(r.ok)w=(await r.json())?.data;
  }catch(e){}
  if(!w){body.innerHTML='<div style="padding:2rem;text-align:center;color:var(--slate);font-size:14px">워크시트를 불러오지 못했어요.<br>선생님께 말씀드려 주세요.</div>';return;}
  document.getElementById('wsv-title').textContent='🗒️ '+(w.title||'워크시트');
  if(w.kind==='paperSent'){                              // 선생님이 보낸 시험지 — 앱에서 푼다
    await psOpen(w,asgnId,sid);
    return;
  }
  if(w.kind==='iso'){                                    // 동형 문제 — 문항만 보여 준다 (정답·해설은 숨김)
    document.getElementById('wsv-sub').textContent=[w.gradeLevel,w.isoTypeName].filter(Boolean).join(' · ');
    const esc2=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const circ=i=>'①②③④⑤⑥⑦'.charAt(i)||String(i+1);
    const qs=(w.items||[]).map((it,i)=>
      '<div class="wsv-sec"><div class="wsv-sec-t">'+(i+1)+'번</div>'+
      '<p style="margin:0 0 6px;line-height:1.7;font-weight:600">'+esc2(it.stem||'')+'</p>'+
      (it.passage?('<p style="margin:0 0 8px;line-height:1.85;white-space:pre-wrap">'+esc2(it.passage)+'</p>'):'')+
      ((it.choices||[]).length
        ?('<ol style="margin:0;padding:0;list-style:none">'+it.choices.map((c,j)=>
            '<li style="margin:3px 0;line-height:1.7">'+circ(j)+' '+esc2(c)+'</li>').join('')+'</ol>')
        :'<div style="border-bottom:1px solid var(--border);height:26px;margin-top:6px"></div>')+
      '</div>').join('');
    body.innerHTML='<div style="padding:12px 16px;font-size:15px;color:var(--navy)">'
      +'<style>.wsv-sec{margin-bottom:16px}.wsv-sec-t{font-size:13px;font-weight:800;color:var(--teal);background:var(--tl);border-radius:7px;padding:5px 10px;margin-bottom:8px;display:inline-block}</style>'
      +(qs||'<div style="text-align:center;color:var(--slate);padding:2rem">문항이 없어요.</div>')
      +'<div style="font-size:12px;color:var(--slate);text-align:center;padding:8px 0">답은 공책이나 인쇄물에 쓰고, 다 풀면 아래 버튼을 눌러요 ✏️</div></div>';
    const a2=(_cache.assignments||[]).find(x=>x.id===asgnId);
    footer.innerHTML=(a2&&!a2.completedAt)
      ?'<button class="btn bt" style="width:100%;border-radius:50px;padding:13px;font-weight:700" onclick="completeAssignment(\''+sid+'\',\''+asgnId+'\');closeM(\'m-ws-view\')">✓ 다 풀었어요!</button>'
      :'<button class="btn bo" style="width:100%;border-radius:50px;padding:12px" onclick="closeM(\'m-ws-view\')">닫기</button>';
    return;
  }
  document.getElementById('wsv-sub').textContent=[w.gradeLevel,(w.passageType==='literature'?'문학':'정보글'),w.guidelineLanguage].filter(Boolean).join(' · ');
  const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const secTitle={summary:'📌 요약 인포그래픽',literal:'🌐 문장 해석',vocab:'📖 단어',comp:'❓ 이해 질문',thinking:'💭 생각해 보기',discussion:'💬 토론 질문',writing:'✍️ 글쓰기',grammar:'🔍 문법',textstructure:'🧱 글의 구조',literary:'🎭 문학 장치',character:'👤 인물 분석',plot:'📈 플롯',theme:'🗝️ 주제와 상징'};
  const h=[];
  if(w.passage)h.push('<div class="wsv-sec"><div class="wsv-sec-t">📄 지문</div>'+w.passage.split(/\n\n+/).map(p=>'<p style="margin:0 0 8px;line-height:1.8">'+esc(p)+'</p>').join('')+'</div>');
  const order=(w.sectionIds||Object.keys(w.sections||{})).filter(id=>w.sections?.[id]);
  const numQ=(arr,f)=>'<ol style="margin:0;padding-left:20px">'+arr.map(x=>'<li style="margin-bottom:8px;line-height:1.7">'+f(x)+'</li>').join('')+'</ol>';
  for(const id of order){
    const d=w.sections[id];if(!d)continue;
    let inner='';
    if(id==='comp'||id==='discussion')inner=numQ(d.questions||[],q=>esc(q.question)+(q.followUp?'<div style="font-size:13px;color:var(--slate)">↳ '+esc(q.followUp)+'</div>':''));
    else if(id==='thinking')inner=numQ(d.prompts||[],p=>esc(p.prompt));
    else if(id==='literal')inner=numQ(d.sentences||[],x=>esc(x.original));
    else if(id==='vocab')inner=numQ(d.words||[],x=>'<b>'+esc(x.word)+'</b>'+(x.fillBlankSentence?'<div style="font-size:13.5px;color:var(--slate)">'+esc(x.fillBlankSentence)+'</div>':''));
    else if(id==='summary')inner='<p style="margin:0 0 6px"><b>핵심 질문:</b> '+esc(d.essentialQuestion||'')+'</p><p style="margin:0;line-height:1.7">'+esc(d.overview||'')+'</p>';
    else if(id==='writing')inner='<p style="margin:0 0 6px"><b>주제:</b> '+esc(d.topic||'')+'</p>'+numQ(d.brainstorm||[],b=>esc(b.question));
    else if(id==='grammar')inner=numQ(d.points||[],g=>'<b>'+esc(g.point)+'</b><div style="font-size:13.5px;color:var(--slate)">'+esc(g.practice||'')+'</div>');
    else if(Array.isArray(d.elements))inner=numQ(d.elements,e2=>'<b>'+esc(e2.label||e2.stage||'')+'</b> '+esc(e2.content||''));
    else if(Array.isArray(d.devices))inner=numQ(d.devices,x=>'<b>'+esc(x.device)+'</b> — <i>'+esc(x.quote||'')+'</i>');
    else if(Array.isArray(d.characters))inner=numQ(d.characters,c=>'<b>'+esc(c.name)+'</b>');
    else if(Array.isArray(d.themes))inner=numQ(d.themes,t=>'<b>'+esc(t.theme)+'</b>');
    else continue;
    h.push('<div class="wsv-sec"><div class="wsv-sec-t">'+(secTitle[id]||id)+'</div>'+inner+'</div>');
  }
  body.innerHTML='<div style="padding:12px 16px;font-size:15px;color:var(--navy)">'
    +'<style>.wsv-sec{margin-bottom:16px}.wsv-sec-t{font-size:13px;font-weight:800;color:var(--teal);text-transform:uppercase;letter-spacing:.03em;background:var(--tl);border-radius:7px;padding:5px 10px;margin-bottom:8px}</style>'
    +h.join('')
    +'<div style="font-size:12px;color:var(--slate);text-align:center;padding:8px 0">종이 워크시트는 선생님이 인쇄해서 나눠줘요 ✏️</div>'
    +'</div>';
  const a=(_cache.assignments||[]).find(x=>x.id===asgnId);
  footer.innerHTML=(a&&!a.completedAt)
    ?'<button class="btn bt" style="width:100%;border-radius:50px;padding:13px;font-weight:700" onclick="completeAssignment(\''+sid+'\',\''+asgnId+'\');closeM(\'m-ws-view\')">✓ 다 풀었어요!</button>'
    :'<button class="btn bo" style="width:100%;border-radius:50px;padding:12px" onclick="closeM(\'m-ws-view\')">닫기</button>';
}

// ══ 시험지 풀기 (선생님이 보낸 시험지) ════════════════════════════════════
// 문항 사본에는 해설이 없다. 제출한 뒤에만 해설 줄(_sol)을 따로 받아 보여 준다.
// 채점은 코드 규칙으로만 한다(AI 없음). 서술형은 답만 받고 선생님이 매긴다.
let _psW=null,_psAsgn='',_psSid='',_psAns={},_psRes=null,_psSol=null;
const _psCirc=i=>'①②③④⑤⑥⑦'.charAt(i)||String(i+1);
const _psE=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function _psItems(){return (_psW&&_psW.items)||[];}
async function psOpen(w,asgnId,sid){
  _psW=w;_psAsgn=asgnId;_psSid=sid;_psAns={};_psRes=null;_psSol=null;
  const prev=await psFindResult(w,sid);
  if(prev){_psRes=prev;_psAns=prev.answers||{};await psLoadSol();psPaintResult();return;}
  psPaint();
}
async function psFindResult(w,sid){
  try{
    const u=`${SUPA_URL}/rest/v1/item_results?sid=eq.${encodeURIComponent(sid)}`+
      `&data->>sentId=eq.${encodeURIComponent(w.id)}&select=id,data&order=updated_at.desc&limit=1`;
    const r=await fetch(u,{headers:SUPA_HEADERS});
    if(!r.ok)return null;
    const rows=await r.json();
    if(!rows||!rows.length)return null;
    return {rowId:rows[0].id,...(rows[0].data||{})};
  }catch(e){return null;}
}
async function psLoadSol(){
  if(_psSol||!_psW)return;
  try{
    const r=await fetch(`${SUPA_URL}/rest/v1/worksheets?id=eq.${encodeURIComponent(_psW.id+'_sol')}&limit=1`,
      {headers:{...SUPA_HEADERS,Accept:'application/vnd.pgrst.object+json'}});
    if(r.ok)_psSol=(await r.json())?.data||null;
  }catch(e){}
}
// ── 풀기 화면 — 한 쪽에 모아 푼다 (지문 묶음은 지문 한 번) ───────────────
function psPaint(){
  const body=document.getElementById('wsv-body'),footer=document.getElementById('wsv-footer');
  if(!body)return;
  document.getElementById('wsv-sub').textContent='문항 '+_psItems().length+'개 · 번호를 눌러 답을 골라요';
  const items=_psItems();
  let h='<div class="ps-wrap">',lastSet='';
  items.forEach((it,i)=>{
    const sid=String(it.setId||'');
    if(sid&&sid!==lastSet){
      const n=items.filter(x=>String(x.setId||'')===sid).length;
      const from=i+1;
      h+='<div class="ps-grp">['+from+'~'+(from+n-1)+'] 다음 글을 읽고 물음에 답하세요</div>';
      if(it.passage)h+='<div class="ps-p">'+_psE(it.passage)+'</div>';
    }
    lastSet=sid;
    h+='<div class="ps-q" id="ps-q-'+i+'"><div class="ps-no">'+(i+1)+'</div>'+
      '<div class="ps-stem">'+_psE(it.stem||'')+'</div>';
    if(!sid&&it.passage)h+='<div class="ps-p">'+_psE(it.passage)+'</div>';
    // 듣기 대본(it.script)은 푸는 동안 보여 주지 않는다 — 제출한 뒤 결과에서만 보인다
    if(it.script&&!it.passage)h+='<div class="ps-listen">🎧 듣기 문항 — 선생님이 들려주세요</div>';
    if((it.choices||[]).length){
      h+='<div class="ps-ch">'+it.choices.map((c,j)=>
        '<button class="ps-c'+(_psAns[it.id]===j?' on':'')+'" id="ps-c-'+i+'-'+j+'" onclick="psPick('+i+','+j+')">'+
        '<span class="ps-cn">'+_psCirc(j)+'</span><span class="ps-ct">'+_psE(c)+'</span></button>').join('')+'</div>';
    }else{
      h+='<textarea class="ps-t" id="ps-t-'+i+'" rows="3" placeholder="답을 써요" oninput="psType('+i+',this.value)">'+
        _psE(_psAns[it.id]||'')+'</textarea>';
    }
    h+='</div>';
  });
  h+='</div>';
  body.innerHTML='<style>'+PS_CSS+'</style>'+h;
  footer.innerHTML='<button class="btn bt" id="ps-submit" style="width:100%;border-radius:50px;padding:13px;font-weight:700" '+
    'onclick="psSubmit()">제출하기</button>';
  psCount();
}
function psPick(i,j){
  const it=_psItems()[i];if(!it)return;
  _psAns[it.id]=(_psAns[it.id]===j)?null:j;
  const box=document.getElementById('ps-q-'+i);
  if(box)box.querySelectorAll('.ps-c').forEach((b,k)=>b.classList.toggle('on',_psAns[it.id]===k));
  psCount();
}
function psType(i,v){
  const it=_psItems()[i];if(!it)return;
  _psAns[it.id]=String(v||'');
  psCount();
}
function _psBlank(){
  return _psItems().filter(it=>{
    const a=_psAns[it.id];
    return a===null||a===undefined||a==='';
  }).length;
}
function psCount(){
  const b=document.getElementById('ps-submit');if(!b)return;
  const n=_psBlank();
  b.textContent=n?('제출하기 — 안 푼 문항 '+n+'개'):'제출하기';
}
async function psSubmit(){
  const n=_psBlank();
  const go=()=>psSubmitGo();
  if(n)askConfirm('제출할까요?','아직 안 푼 문항이 '+n+'개 있어요.\n제출하면 고칠 수 없어요.','제출','bt',go);
  else askConfirm('제출할까요?','제출하면 고칠 수 없어요.','제출','bt',go);
}
async function psSubmitGo(){
  const b=document.getElementById('ps-submit');if(b)b.disabled=true;
  const items=_psItems();
  // 문항 번호가 없으면 'undefined' 키로 저장돼 점수가 0 이 된다 — 아예 보내지 않는다
  if(items.some(it=>!it||!it.id)||Object.keys(_psAns).some(k=>k===''||k==='undefined'||k==='null')){
    toast('문항 번호를 찾지 못했어요 — 선생님께 말씀해 주세요');if(b)b.disabled=false;return;
  }
  const g=psGrade(items,_psAns);
  const today=(typeof ppToday==='function')?ppToday():new Date().toISOString().slice(0,10);
  const rec={id:uid(),paperId:_psW.paperId||'',sentId:_psW.id,title:_psW.title||'시험지',date:today,
    mode:'app',purpose:_psW.purpose||'',name:'',
    answers:_psAns,correct:g.correct,score:g.score,total:g.total,
    points:g.points,pointsTotal:g.pointsTotal,byType:g.byType,bySkill:g.bySkill,
    submittedAt:Date.now()};
  const ok=await supaUpsert('item_results',rec.id,rec,_psSid).catch(()=>false);
  if(!ok){toast('제출하지 못했어요 — 잠시 뒤 다시 눌러 주세요');if(b)b.disabled=false;return;}
  _psRes={rowId:rec.id,...rec};
  try{await completeAssignment(_psSid,_psAsgn);}catch(e){}
  await psLoadSol();
  psPaintResult();
  toast('제출했어요! 점수 '+g.score+'/'+g.total);
}
// 채점 — 객관식만 (서술형은 null 로 두고 선생님이 매긴다)
function psGrade(items,answers){
  const correct={},byType={},bySkill={};
  let score=0,total=0,pts=0,ptsTotal=0;
  (items||[]).forEach(it=>{
    const a=answers?answers[it.id]:undefined;
    const mc=(it.choices||[]).length>0;
    const ok=mc?((a===null||a===undefined||a==='')?false:(Number(a)===Number(it.answer))):null;
    correct[it.id]=ok;
    const t=String(it.type||''),sk=String(it.skill||'read');
    if(!byType[t])byType[t]=[0,0];
    if(!bySkill[sk])bySkill[sk]=[0,0];
    ptsTotal+=Number(it.points)||0;
    if(ok!==null){                      // 아직 안 매긴 문항(서술형)은 집계에 넣지 않는다
      total++;byType[t][1]++;bySkill[sk][1]++;
      if(ok){score++;byType[t][0]++;bySkill[sk][0]++;pts+=Number(it.points)||0;}
    }
  });
  Object.keys(byType).forEach(k=>{if(!byType[k][1])delete byType[k];});
  Object.keys(bySkill).forEach(k=>{if(!bySkill[k][1])delete bySkill[k];});
  return {correct,score,total,points:pts,pointsTotal:ptsTotal,byType,bySkill};
}
// ── 결과 화면 — 점수와 틀린 문항·해설 ───────────────────────────────────
function psPaintResult(){
  const body=document.getElementById('wsv-body'),footer=document.getElementById('wsv-footer');
  if(!body||!_psRes)return;
  const items=_psItems();
  const r=_psRes;
  const pct=r.total?Math.round(r.score/r.total*100):0;
  const wrong=items.filter(it=>r.correct&&r.correct[it.id]===false);
  const essay=items.filter(it=>!(it.choices||[]).length);
  const sol=id=>((_psSol&&_psSol.items)||[]).find(x=>x.id===id)||{};
  let h='<style>'+PS_CSS+'</style><div class="ps-wrap">';
  h+='<div class="ps-score"><div class="ps-s-n">'+r.score+' <span>/ '+r.total+'</span></div>'+
     '<div class="ps-s-p">'+pct+'%</div>'+
     (essay.length?'<div class="ps-s-m">서술형 '+essay.length+'개는 선생님이 봐 주실 거예요</div>':'')+'</div>';
  if(!wrong.length)h+='<div class="ps-good">객관식을 다 맞혔어요! 🎉</div>';
  wrong.forEach(it=>{
    const i=items.indexOf(it),s=sol(it.id);
    const mine=r.answers[it.id];
    h+='<div class="ps-q ps-wrong"><div class="ps-no">'+(i+1)+'</div>'+
      '<div class="ps-stem">'+_psE(it.stem||'')+'</div>'+
      (it.passage?'<div class="ps-p">'+_psE(it.passage)+'</div>':'')+
      '<div class="ps-ch">'+(it.choices||[]).map((c,j)=>
        '<div class="ps-c'+(j===it.answer?' ok':'')+(j===mine?' mine':'')+'">'+
        '<span class="ps-cn">'+_psCirc(j)+'</span><span class="ps-ct">'+_psE(c)+'</span>'+
        (j===it.answer?'<span class="ps-tag">정답</span>':(j===mine?'<span class="ps-tag mine">내 답</span>':''))+'</div>').join('')+'</div>'+
      (it.script?'<div class="ps-ex"><b>듣기 대본</b> '+_psE(it.script)+'</div>':'')+
      (s.explain?'<div class="ps-ex"><b>해설</b> '+_psE(s.explain)+'</div>':'')+
      ((s.wrong||[]).length?'<div class="ps-ex2">'+_psE(s.wrong.join(' / '))+'</div>':'')+
      '</div>';
  });
  // 듣기 대본은 제출한 뒤에만 — 맞힌 문항도 다시 읽어 볼 수 있게 모아 준다
  const scripts=items.filter(it=>String(it.script||'').trim());
  if(scripts.length){
    h+='<div class="ps-sc-t">🎧 듣기 대본</div>';
    scripts.forEach(it=>{
      h+='<div class="ps-ex"><b>'+(items.indexOf(it)+1)+'번</b> '+_psE(it.script)+'</div>';
    });
  }
  h+='</div>';
  body.innerHTML=h;
  const a=(_cache.assignments||[]).find(x=>x.id===_psAsgn);
  const retry=!!(a&&a.retry);
  footer.innerHTML=(retry?'<button class="btn bo" style="flex:1;border-radius:50px;padding:12px" onclick="psRetry()">다시 풀기</button>':'')+
    '<button class="btn bt" style="flex:1;border-radius:50px;padding:12px" onclick="closeM(\'m-ws-view\')">닫기</button>';
  footer.style.display='flex';footer.style.gap='8px';
}
function psRetry(){                       // 선생님이 풀어 줬을 때만 보인다
  const a=(_cache.assignments||[]).find(x=>x.id===_psAsgn);
  if(!a||!a.retry){toast('선생님이 다시 풀기를 열어 주셔야 해요');return;}
  _psAns={};_psRes=null;psPaint();
}
const PS_CSS=
 '.ps-wrap{padding:12px 16px;font-size:15px;color:var(--navy)}'+
 '.ps-grp{font-size:13px;font-weight:800;color:var(--teal);background:var(--tl);border-radius:8px;padding:6px 10px;margin:14px 0 8px}'+
 '.ps-q{margin-bottom:18px;position:relative}'+
 '.ps-no{width:26px;height:26px;border-radius:50px;background:var(--navy);color:var(--cream);font-size:13px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;margin-bottom:6px}'+
 '.ps-stem{font-weight:700;line-height:1.7;margin-bottom:6px}'+
 '.ps-p{line-height:1.85;white-space:pre-wrap;background:var(--cream2);border-radius:10px;padding:10px 12px;margin-bottom:8px;font-size:14.5px}'+
 '.ps-ch{display:flex;flex-direction:column;gap:6px}'+
 '.ps-c{display:flex;gap:8px;align-items:flex-start;text-align:left;width:100%;padding:10px 12px;border:1.5px solid var(--border);border-radius:12px;background:var(--cream);font-family:var(--fb);font-size:14.5px;color:var(--navy);cursor:pointer;line-height:1.6}'+
 '.ps-c.on{border-color:var(--teal);background:var(--tl);font-weight:700}'+
 '.ps-c.ok{border-color:var(--ok);background:var(--okl)}'+
 '.ps-c.mine{border-color:var(--warn)}'+
 '.ps-cn{flex-shrink:0;font-weight:700}'+
 '.ps-ct{flex:1;min-width:0}'+
 '.ps-tag{font-size:11px;font-weight:700;color:var(--okt);background:var(--cream);border-radius:6px;padding:1px 7px;align-self:center}'+
 '.ps-tag.mine{color:var(--warnt)}'+
 '.ps-t{width:100%;padding:10px 12px;border:1.5px solid var(--border);border-radius:12px;font-family:var(--fb);font-size:15px;color:var(--navy);background:var(--cream2);outline:none;line-height:1.7}'+
 '.ps-score{text-align:center;padding:18px 10px;background:var(--tl);border-radius:14px;margin-bottom:16px}'+
 '.ps-s-n{font-size:34px;font-weight:800;color:var(--navy)}.ps-s-n span{font-size:18px;color:var(--slate)}'+
 '.ps-s-p{font-size:15px;color:var(--tealt);font-weight:700}'+
 '.ps-s-m{font-size:12.5px;color:var(--slate);margin-top:6px}'+
 '.ps-good{text-align:center;color:var(--okt);font-weight:700;padding:14px}'+
 '.ps-wrong .ps-no{background:var(--warn)}'+
 '.ps-ex{font-size:13.5px;color:var(--slate);line-height:1.7;margin-top:8px;background:var(--cream2);border-radius:10px;padding:9px 11px}'+
 '.ps-ex b{color:var(--navy)}'+
 '.ps-ex2{font-size:12.5px;color:var(--slate2);line-height:1.6;margin-top:4px}'+
 '.ps-listen{font-size:13px;color:var(--tealt);background:var(--tl);border-radius:10px;padding:9px 11px;margin-bottom:8px}'+
 '.ps-sc-t{font-size:14px;font-weight:800;color:var(--navy);margin:18px 0 8px}';
