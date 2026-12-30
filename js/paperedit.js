// ── 종이의 글을 직접 고치기 (2026-12-07 feat/paper-edit · Todd 요청) ──
// 미리 보기에서 글을 눌러 고친다. 층은 둘:
//   이번 장만   — 그 종이 한 장(그 학생 · 그 기간). 인쇄 전에는 기기의 초안, 인쇄하면 그 종이의 기록에
//   앞으로 계속 — 정해진 글의 기본값 (settings.paperText 한 줄 · 모든 학생 · 모든 기기 · 다음 종이)
// 정해진 글(data-pk)을 고치면 알림 띠 ''전' → '후'' + [이번 장만] [앞으로 계속] [되돌리기]. 누르지 않으면 이번 장만.
// 자료에서 온 글(수업 줄 · 숙제 줄 · 낱말 뜻 …)은 늘 이번 장만이라 묻지 않는다. 숫자 · 날짜 값(data-pv)은 고치지 않는다.
// 선생님 화면에서만 — 학부모 · 학생이 여는 종이에는 contenteditable 이 없다(인쇄 문서에도 없다).

let _ppeLast=null;   // 마지막으로 고친 정해진 글 {k, before, after, vals, ctx, had, prev, fw}
// 알림 띠 — 미리 보기 창(모달) 위에 보이게 따로 둔다
function ppeNote(text,btns){
  document.getElementById('pp-pnote')?.remove();
  const d=document.createElement('div');
  d.id='pp-pnote';d.className='wb-after pp-pnote';d.setAttribute('role','status');
  d.innerHTML='<span class="wb-after-t">'+_ppPE(text)+'</span>'
    +(btns||[]).map(([l,js],i)=>'<button type="button" class="btn '+(i?'bo':'bt')+' bsm" onclick="'+js+'">'+_ppPE(l)+'</button>').join('')
    +'<button type="button" class="wb-after-x" aria-label="닫기" onclick="document.getElementById(\'pp-pnote\').remove()">×</button>';
  document.body.appendChild(d);
}
// 정해진 글을 고친 뒤 — 우선 이번 장만으로 둔다
//  ctx = {sheet:{}, save(), repaint()}
function ppeFixedDone(el,ctx){
  if(!el||!el.dataset||!el.dataset.pk||!ctx)return false;
  const k=el.dataset.pk;
  let vals={};try{vals=JSON.parse(el.dataset.v||'{}');}catch(e){}
  const before=ppPaperT(k,vals,ctx.sheet);
  const after=ppPaperClean(el.innerText);
  if(after===before)return false;
  const had=Object.prototype.hasOwnProperty.call(ctx.sheet,k),prev=ctx.sheet[k];
  ctx.sheet[k]=after;
  try{ctx.save();}catch(e){}
  _ppeLast={k,before,after,vals,ctx,had,prev,fw:null};
  try{ctx.repaint();}catch(e){}
  const shown=ppPaperT(k,vals,ctx.sheet);
  ppeNote("'"+before+"' → '"+(shown||'(안 보임)')+"'",[['이번 장만','ppeThisOnly()'],['앞으로 계속','ppeForward()'],['되돌리기','ppeUndo()']]);
  return true;
}
function ppeThisOnly(){document.getElementById('pp-pnote')?.remove();}
// [앞으로 계속] — 값 자리를 {이름} … 로 되돌려 틀로 저장 · 이 장의 글은 지운다(틀이 같은 글을 낸다)
async function ppeForward(){
  const L=_ppeLast;if(!L)return;
  if(typeof ppSandbox==='function'&&ppSandbox()){toast('체험 모드에서는 저장하지 않아요');return;}
  const tpl=ppPaperToTpl(L.after,L.vals);
  const fwPrev=Object.prototype.hasOwnProperty.call(ppPaperFw(),L.k)?ppPaperFw()[L.k]:undefined;
  try{await ppPaperSaveFw(L.k,tpl);}
  catch(e){console.error('paperText:',e);toast('저장 실패 — 네트워크를 확인해 주세요');return;}
  delete L.ctx.sheet[L.k];   // 틀이 같은 글을 낸다 — 이 장에 따로 둘 까닭이 없다
  try{L.ctx.save();}catch(e){}
  L.fw={prev:fwPrev};
  try{L.ctx.repaint();}catch(e){}
  try{if(typeof cfgPaperTextPaint==='function')cfgPaperTextPaint();}catch(e){}
  ppeNote("앞으로 계속 — '"+(tpl||'(안 보임)')+"' · 모든 학생의 다음 종이에도",[['되돌리기','ppeUndo()']]);
}
// [되돌리기] — 이 장의 글과(앞으로 계속을 눌렀으면) 기본값을 전으로
async function ppeUndo(){
  const L=_ppeLast;if(!L)return;
  _ppeLast=null;
  document.getElementById('pp-pnote')?.remove();
  if(L.fw){
    try{await ppPaperSaveFw(L.k,L.fw.prev===undefined?null:L.fw.prev);}
    catch(e){console.error('paperText undo:',e);toast('되돌리지 못했어요 — 네트워크를 확인해 주세요');return;}
    try{if(typeof cfgPaperTextPaint==='function')cfgPaperTextPaint();}catch(e){}
  }
  if(L.had)L.ctx.sheet[L.k]=L.prev;else delete L.ctx.sheet[L.k];
  try{L.ctx.save();}catch(e){}
  try{L.ctx.repaint();}catch(e){}
}
function ppeValueTip(){toast('자료에서 오는 값이에요 — 다른 화면과 같은 값이라 여기서는 고치지 않아요');}
// 고친 곳 세기 — 정해진 글(sheet) + 자료 글(줄 · 낱말)
function ppeCount(sheet){return Object.keys(sheet||{}).filter(k=>sheet[k]!=null).length;}

// ── 미리 보기 창 — 앱 안의 창에 종이가 뜨고 거기서 고친다 (주간 플래너 창과 같은 자리 · 같은 단추) ──
//  o = {title, build(ui)→html, ctxOf(el)→{sheet,save,repaint}, onWord(el), onAct(el), onPrint(), onReset(), count()}
let _ppv=null;
const PPV_CSS='[contenteditable]{outline:none;cursor:text;}'
  +'.pp-t:hover,.pp-w:hover,[data-act]:hover{text-decoration:underline dotted;text-underline-offset:3px;}'
  +'.pp-t:focus,.pp-w:focus{text-decoration:underline;text-underline-offset:3px;}'
  +'.pp-ed::after{content:"";display:inline-block;width:5px;height:5px;margin-left:3px;vertical-align:middle;border:2.5px solid #00704F;}'
  +'[data-pv]{cursor:help;}[data-act]{cursor:pointer;}'
  +'.pp-tb-fix{display:block;margin-top:3px;font:inherit;font-size:7.5pt;color:#4A4F57;background:none;border:0;padding:0;text-decoration:underline;cursor:pointer;}';
function ppPaperView(o){
  _ppv=o;
  let m=document.getElementById('m-ppv');
  if(!m){
    m=document.createElement('div');m.id='m-ppv';m.className='mo';
    m.innerHTML='<div class="mdl ppv-mdl" role="dialog" aria-modal="true" aria-labelledby="ppv-title"><div class="mh"><div class="mt" id="ppv-title">미리 보기</div>'
      +'<span class="ppv-n" id="ppv-n" role="status"></span>'
      +'<button type="button" class="btn bo bsm" onclick="ppvReset()">처음대로</button>'
      +'<button type="button" class="btn bt bsm" id="ppv-print" onclick="ppvPrint()">인쇄</button>'
      +'<button class="bx" onclick="ppvClose()" aria-label="닫기" title="닫기">×</button></div>'
      +'<div class="ppv-hint">글을 눌러 바로 고쳐요 · 정해진 글은 고친 뒤 [이번 장만] 또는 [앞으로 계속] · 숫자 · 날짜는 자료에서 와요</div>'
      +'<div class="ppv-over" id="ppv-over" role="status"></div>'
      +'<iframe id="ppv-f" class="ppv-f" title="종이 미리 보기"></iframe></div>';
    document.body.appendChild(m);
  }
  document.getElementById('ppv-title').textContent=o.title||'미리 보기';
  ppvPaint();
  openM('m-ppv');
}
function ppvClose(){closeM('m-ppv');document.getElementById('pp-pnote')?.remove();}
function ppvPaint(){
  const o=_ppv;if(!o)return;
  const f=document.getElementById('ppv-f');if(!f)return;
  let sy=0;try{sy=f.contentWindow?f.contentWindow.scrollY:0;}catch(e){}
  const html=String(o.build(true)||'').replace('</head>','<style id="ppv-css">'+PPV_CSS+'</style></head>');
  f.onload=()=>{
    const d=f.contentDocument;if(!d)return;
    try{f.contentWindow.scrollTo(0,sy);}catch(e){}
    try{d.documentElement.setAttribute('data-ppv','1');}catch(e){}   // 고치기 준비가 끝난 문서 (검사가 기다리는 표시)
    d.addEventListener('keydown',e=>{const t=e.target;if(t&&t.isContentEditable&&e.key==='Enter'){e.preventDefault();t.blur();}});
    d.addEventListener('focusout',e=>{
      const t=e.target;if(!t||!t.dataset)return;
      if(t.dataset.pk){const c=o.ctxOf?o.ctxOf(t):null;if(c)ppeFixedDone(t,c);}
      else if(t.dataset.pw&&o.onWord)o.onWord(t);
    });
    d.addEventListener('click',e=>{
      const t=e.target;if(!t||!t.closest)return;
      const pv=t.closest('[data-pv]');if(pv){ppeValueTip();return;}
      const fx=t.closest('.pp-tb-fix');if(fx&&o.onTbFix){e.preventDefault();o.onTbFix(fx);return;}
      const a=t.closest('[data-act]');if(a&&o.onAct){e.preventDefault();o.onAct(a);}
    });
    ppvOverCheck();
  };
  f.srcdoc=html;
  const n=o.count?o.count():0;
  const ne=document.getElementById('ppv-n');if(ne)ne.textContent='고친 글 '+n+'곳';
}
// 한 쪽을 넘으면 창 위에 한 줄 (o.maxPages 가 있는 종이만)
function ppvOverCheck(){
  const o=_ppv,el=document.getElementById('ppv-over');if(!el)return;
  el.textContent='';
  if(!o||!o.maxPages)return;
  try{
    const d=document.getElementById('ppv-f').contentDocument;
    const pg=(297-24)*96/25.4;
    const secs=[...d.querySelectorAll(o.pageSel||'.sheet')];
    const over=secs.some(s=>s.scrollHeight>pg*o.maxPages+2);
    if(over)el.textContent='한 쪽을 넘어요 — 글을 줄이면 한 쪽에 들어가요';
  }catch(e){}
}
function ppvPrint(){const o=_ppv;if(o&&o.onPrint)o.onPrint();}
function ppvReset(){
  const o=_ppv;if(!o||!o.onReset)return;
  o.onReset();_ppeLast=null;document.getElementById('pp-pnote')?.remove();
  ppvPaint();toast('이번 장의 고친 글을 모두 처음대로 돌렸어요');
}

// ── 기기의 초안 — 인쇄 전 '이번 장만' 글 (종이 종류 · 학생 · 기간으로 열쇠) ──
function ppeDraftGet(key){try{const v=JSON.parse(localStorage.getItem('pp_pdraft_'+key)||'null');return (v&&typeof v==='object')?v:null;}catch(e){return null;}}
function ppeDraftSet(key,obj){try{if(obj&&Object.keys(obj).length)localStorage.setItem('pp_pdraft_'+key,JSON.stringify(obj));else localStorage.removeItem('pp_pdraft_'+key);}catch(e){}}

// ── 설정 → 종이 글 — 종이별 글 자리 목록 (기본 글 · 지금 글) · 고친 것만 · [기본으로] · [모두 기본으로] ──
let _cfgPtOnly=false;
function cfgPaperTextPaint(){
  const el=document.getElementById('cfg-papertext');if(!el)return;
  const fw=ppPaperFw();
  const groups={};
  Object.entries(PP_PAPER_TEXT).forEach(([k,d])=>{(groups[d.p]=groups[d.p]||[]).push([k,d]);});
  const nEd=Object.keys(fw).filter(k=>PP_PAPER_TEXT[k]).length;
  el.innerHTML='<div class="cfg-pt-top"><label class="cfg-pt-only"><input type="checkbox"'+(_cfgPtOnly?' checked':'')+' onchange="_cfgPtOnly=this.checked;cfgPaperTextPaint()"> 고친 것만 보기</label>'
    +'<span class="cfg-pt-n">고친 자리 '+nEd+'곳</span></div>'
    +Object.entries(groups).map(([p,rows])=>{
      const vis=rows.filter(([k])=>!_cfgPtOnly||Object.prototype.hasOwnProperty.call(fw,k));
      if(!vis.length)return '';
      return '<div class="cfg-pt-g"><div class="cfg-pt-gh">'+_ppPE(p)+'</div>'+vis.map(([k,d])=>{
        const ed=Object.prototype.hasOwnProperty.call(fw,k);
        const cur=ed?fw[k]:d.d;
        return '<div class="cfg-pt-row'+(ed?' ed':'')+'" data-k="'+k+'"><div class="cfg-pt-l">'+_ppPE(d.l)
          +'<span class="cfg-pt-d">기본 글 '+_ppPE(d.d)+(d.v?' · 값 자리 '+_ppPE(d.v):'')+'</span></div>'
          +'<input class="pl-input cfg-pt-in" maxlength="'+PP_PAPER_MAX+'" aria-label="'+_ppPE(d.l)+'" value="'+_ppPE(cur)+'" onchange="cfgPaperTextSet(\''+k+'\',this.value)">'
          +(ed?'<button type="button" class="btn bo bsm cfg-pt-def" onclick="cfgPaperTextSet(\''+k+'\',null)">기본으로</button>':'<span class="cfg-pt-def0"></span>')
          +'</div>';
      }).join('')+'</div>';
    }).join('')
    +'<div class="cfg-pt-foot"><button type="button" class="btn bo bsm" onclick="cfgPaperTextAllDef()"'+(nEd?'':' disabled')+'>모두 기본으로</button></div>';
}
async function cfgPaperTextSet(k,v){
  if(typeof ppSandbox==='function'&&ppSandbox()){toast('체험 모드에서는 저장하지 않아요');return;}
  const d=PP_PAPER_TEXT[k];if(!d)return;
  let val=v==null?null:ppPaperClean(v);
  if(val!=null&&val===d.d)val=null;          // 기본 글과 같으면 고친 것이 아니다
  try{await ppPaperSaveFw(k,val);}catch(e){console.error('paperText:',e);toast('저장 실패 — 네트워크를 확인해 주세요');return;}
  cfgPaperTextPaint();
  toast(val==null?'기본 글로 돌렸어요':'앞으로 이 글로 찍어요');
}
function cfgPaperTextAllDef(){
  askConfirm('종이 글 모두 기본으로','고친 종이 글을 모두 기본 글로 돌릴까요? (이미 뽑은 종이의 글은 그대로예요)','모두 기본으로','bd',async()=>{
    if(typeof ppSandbox==='function'&&ppSandbox()){toast('체험 모드에서는 저장하지 않아요');return;}
    try{await ppPaperSaveAllFw({});}catch(e){toast('저장 실패 — 네트워크를 확인해 주세요');return;}
    cfgPaperTextPaint();toast('종이 글을 모두 기본으로 돌렸어요');
  });
}
