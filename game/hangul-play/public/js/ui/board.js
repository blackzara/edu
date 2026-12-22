/* 과일 칭찬보드의 월별 페이지 구성과 스와이프. 예전 기록은 migrateBoards로 읽습니다. */
const fruitPresets={
 pineapple:['파인애플','#df9121','#ffda59',[.75,.95,1,1,.98,.76],'<rect x="80" y="107" width="240" height="276" rx="94"/>'],
 melon:['수박','#1e915b','#ff6573',[.96,.85,.65,.38],'M17 121 L383 121 A183 183 0 0 1 17 121Z'],
 banana:['바나나','#e4a018','#ffdf54',[],'M25 245 Q222 282 325 63 L324 39 L345 25 L358 51 C413 258 217 432 26 270Z'],
 grape:['포도','#8555c2','#ece1ff',[1,.93,.78,.58,.35,.18],''],
 apple:['사과','#dc4254','#ff9b96',[.79,1,1,.95,.85,.65],'M200 73 C48 6 -22 165 69 310 Q112 386 173 360 Q200 350 227 360 Q288 386 331 310 C422 165 352 6 200 73Z'],
 orange:['오렌지','#ed8b18','#ffca58',[.55,.86,1,1,.86,.55],'<circle cx="200" cy="213" r="161"/>'],
 berry:['딸기','#df385c','#ff8192',[.82,1,.91,.75,.51,.28],'M200 75 C44 18 -5 146 70 247 Q148 374 200 379 Q252 374 330 247 C405 146 356 18 200 75Z'],
};
const boardKey='ganada.board.v1';
let boardKind=defaultSettings.boardKind,boardSize=defaultSettings.boardSize,boardPage=-1;
let preferredFruit=null;
let hasBoardPrefs=false;
function fruitKind(k){return typeof k==='string' && Object.prototype.hasOwnProperty.call(fruitPresets,k)}
const minimumBoardSize=10;
const maximumBoardSize=100;
// 예전 보드의 칸 수는 기록 복원을 위해 허용하고, 새 입력은 10~100칸으로 제한한다.
function validSize(n){return Number.isInteger(n)&&n>=1&&n<=maximumBoardSize}
function validBoardSizeInput(n){return validSize(n)&&n>=minimumBoardSize}
try{
  const pref=JSON.parse(localStorage.getItem(boardKey));
  hasBoardPrefs=!!pref && validSize(pref.size);
  if(fruitKind(pref?.kind))boardKind=pref.kind;
  preferredFruit=fruitKind(pref?.fruit)?pref.fruit:fruitKind(boardKind)?boardKind:null;
  if(validSize(pref?.size))boardSize=pref.size;
}catch{}
function rememberBoard(){
  hasBoardPrefs=true;
  try{localStorage.setItem(boardKey,JSON.stringify({kind:boardKind,size:boardSize,fruit:preferredFruit}))}
  catch{byId('sealMessage').textContent='칭찬보드 설정은 이번 실행에만 적용돼요.'}
}
function monthId(d){return dayKey(d).slice(0,7)}
function monthTotal(id){
  return Object.entries(historyDays).reduce((sum,[key,v])=>key.startsWith(id+'-')?sum+v[0]+v[1]+(v[2]||0):sum,0);
}
function blankBoard(kind,size){return {kind,size:Math.max(minimumBoardSize,size),marks:[]}}
/*
 * 과일판에는 찍는 순간 사용한 도안 객체를 순서대로 둔다. 판이 가득 차면 같은 모양과 칸 수의 빈 판을 즉시 추가한다.
 * 완성한 옛 판까지 월별 배열에 남기므로 사용자 지정 도안을 바꾼 뒤에도 기존 도장은 당시 모양으로 그린다.
 */
function addMark(pages,design){
  const last=pages[pages.length-1];
  last.marks.push(design);
  if(last.marks.length===last.size)pages.push(blankBoard(last.kind,last.size));
}
function archiveValid(data,days){
  if(data===undefined)return true;
  if(!data||typeof data!=='object'||Array.isArray(data))return false;
  return Object.entries(data).every(([id,pages])=>{
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(id)||!Array.isArray(pages)||!pages.length)return false;
    let count=0;
    for(const [i,p] of pages.entries()){
      if(!p||!['grape','apple','orange','berry','pineapple','melon','banana'].includes(p.kind)||!validSize(p.size)||!Array.isArray(p.marks))return false;
      if(i===pages.length-1?p.marks.length>=p.size:p.marks.length!==p.size)return false;
      if(!p.marks.every(o=>o?.kind==='trace'?sealStore.valid(o):o && typeof o.label==='string' && o.label.length<=16 && typeof o.color==='string' && /^#[a-f0-9]{6}$/i.test(o.color) && ['pair','boy','girl','childBoy','childGirl'].includes(o.kind) && ['male','female','variant'].every(k=>o[k]===undefined||(Number.isInteger(o[k])&&o[k]>=0&&o[k]<(k==='variant'?10:20)))))return false;
      count+=p.marks.length;
    }
    return count===Object.entries(days).reduce((sum,[key,v])=>key.startsWith(id+'-')?sum+v[0]+v[1]+(v[2]||0):sum,0);
  });
}
// 과거 버전의 개수만 있는 달은 최초 한 번만 복원한다.
function ensureBoards(id,kind,size){
  if(monthBoards[id])return monthBoards[id];
  const pages=[blankBoard(kind,size)];
  for(const date of Object.keys(historyDays).filter(k=>k.startsWith(id+'-')).sort()){
    const count=historyDays[date].reduce((a,b)=>a+b,0);
    for(let i=0;i<count;i++)addMark(pages,calendarMarks[date]?.[i]||activeDesign);
    delete calendarMarks[date];
  }
  monthBoards[id]=pages;
  return pages;
}
/*
 * 예전 자료의 판 모양과 칸 수를 필요한 경우 최신 기록에서 추정하고, 일자별 도장 개수만 있는 달을 과일판 배열로 변환한다.
 * 변환 시 날짜 순서대로 배치하며, 보관된 도안이 있으면 사용하고 없으면 현재 도안을 채운다.
 */
function migrateBoards(){
  if(!preferredFruit){
    if(hasBoardPrefs)return;
    const last=Object.keys(monthBoards).sort().pop();
    if(!last)return;
    const recent=monthBoards[last].slice(-1)[0];
    preferredFruit=recent.kind;boardSize=recent.size;rememberBoard();
  }
  let changed=false;
  for(const id of new Set(Object.keys(historyDays).map(k=>k.slice(0,7)))){
    if(!monthBoards[id] && monthTotal(id)>0){ensureBoards(id,preferredFruit,boardSize);changed=true}
  }
  if(changed)saveBooks();
}
/*
 * 과일판의 모양과 칸 수 편집은 이번 달 마지막 빈 판에서 허용한다. 도장이 하나라도 찍히면 해당 판의 설정이 잠긴다.
 * 달력과 과일판의 보기 전환은 별개다. 이전 달이나 이미 찍힌 판은 월과 판 번호를 이동해 열람할 수 있다.
 */
function editablePage(id,pages,index){
  return id===monthId(new Date()) && index===pages.length-1 && pages[index].marks.length===0;
}
function saveBoardSize(field){
  const hint=byId('boardSizeHint');
  if(!validBoardSizeInput(field.valueAsNumber)){
    changeMonth();
    hint.textContent='10개부터 100개까지 입력해 주세요. 이전 칸수를 유지했어요.';
    return;
  }
  boardSettings();
  hint.textContent='10개부터 100개까지 입력할 수 있어요.';
}

function boardSettings(){
  const id=monthId(month),requested=byId('boardKind').value;
  const size=Number(byId('boardSize').value);
  const pages=monthBoards[id];
  if(requested==='calendar'){
    boardKind='calendar';
  }else if(fruitKind(requested)){
    if(!pages){
      if(id===monthId(new Date()) || monthTotal(id)>0){
        preferredFruit=requested;
        ensureBoards(id,requested,boardSize);
        migrateBoards();saveBooks();
      }
    }else if(editablePage(id,pages,boardPage<0?pages.length-1:boardPage)){
      if(boardPage<0)boardPage=pages.length-1;
      const page=pages[boardPage];
      page.kind=preferredFruit=requested;
      if(boardKind!=='calendar' && validBoardSizeInput(size))page.size=boardSize=size;
      saveBooks();
    }
    boardKind=requested;
  }
  rememberBoard();changeMonth();
}
// 과일의 위·아래 폭에 따라 줄별 칸 수를 배분하고, 가장 큰 원을 넣을 수 있는 배치를 고른다.
function fruitSlots(kind,n){
  const profile=fruitPresets[kind][3],grape=kind==='grape';
  if(kind==='banana'){
    let best=[],diam=0;
    for(let rows=1;rows<=Math.min(6,n);rows++){
      const cols=Math.ceil(n/rows),d=Math.min(76/rows,243/cols);
      if(d<=diam)continue;
      diam=d;best=[];
      for(let i=0;i<rows;i++){
        const count=Math.floor(n/rows)+(i<n%rows?1:0);
        for(let j=0;j<count;j++){
          const t=.5+(j-(count-1)/2)*d/320;
          const u=1-t;
          const x=40*u*u+2*u*t*298+343*t*t;
          const y=273*u*u+2*u*t*350+68*t*t;
          const a=Math.atan2(83*u-276*t,258*u+45*t);
          const off=(i-(rows-1)/2)*d;
          best.push([x-off*Math.sin(a),y+off*Math.cos(a),d*.41]);
        }
      }
    }
    return best;
  }
  const [width,height,center]=({grape:[352,316,217],apple:[292,248,209],orange:[273,273,213],melon:[287,139,201],pineapple:[213,248,245],berry:[284,242,211],})[kind];
  let best=0,slots=[];
  for(let rows=1;rows<=Math.min(n,12);rows++){
    const weights=Array.from({length:rows},(_,i)=>{
      const v=(i+.5)/rows;
      if(kind==='melon')return Math.sqrt(1-v*v);
      if(kind==='orange')return Math.sqrt(1-(2*v-1)**2);
      if(rows===1)return 1;
      const p=v*6-.5,j=Math.max(0,Math.floor(p));
      return profile[j]+(profile[Math.min(5,j+1)]-profile[j])*Math.max(0,p-j);
    });
    const counts=weights.map(()=>1);
    for(let i=rows;i<n;i++){
      const priority=weights.map((w,j)=>w/(counts[j]+.5));
      counts[priority.indexOf(Math.max(...priority))]++;
    }
    const d=Math.min(height/rows,...weights.map((w,i)=>width*(grape?1:w)/counts[i]));
    const fit=d*(grape?1+0.12*(counts[0]-counts.at(-1)):1);
    if(fit<=best)continue;
    best=fit;slots=[];
    counts.forEach((count,i)=>{
      for(let j=0;j<count;j++)slots.push([200+(j-(count-1)/2)*d,center+(i-(rows-1)/2)*(grape?d:height/rows),d*(grape?.48:.43)]);
    });
  }
  return slots;
}
/*
 * 과일판은 외부 이미지 없이 SVG로 그린다. fruitSlots가 과일 윤곽 안에 칸 좌표와 반지름을 계산한다.
 * 채워진 칸은 저장된 도안의 SVG를 축소해 그리며 빈 칸은 숫자로 표시한다.
 */
function fruitArt(kind,n,filled,marks=[]){
  const [name,edge,base,_,shape]=fruitPresets[kind];
  const slots=fruitSlots(kind,n);
  const stemY=kind==='grape'?slots[0][1]-slots[0][2]*.6:84;
  const body=shape.startsWith('<')?shape:shape?'<path d="'+shape+'"/>':'';
  const garnish={
    melon:'<path d="M20 121 A180 180 0 0 0 380 121" fill="none" stroke="#208e53" stroke-width="17"/><path d="M34 121 A166 166 0 0 0 366 121" fill="none" stroke="#daee9a" stroke-width="11"/><path d="M49 116 Q141 73 250 97" stroke="#227a4c" stroke-width="0" fill="none"/>',
    pineapple:'<path d="M155 120 Q136 77 87 54 Q153 56 177 84 L154 16 Q188 41 200 68 Q211 27 248 6 L224 84 Q265 49 319 52 Q262 85 251 120Z" fill="#31855e"/><path d="M185 119 L133 75 L192 99 L206 62 L218 100 L270 75 L234 119Z" fill="#85bd53"/>',
    banana:'<path d="M324 39 L345 25 L357 51 L332 64Z M23 245 L34 247 L34 273 L22 268Z" fill="#81502f"/><path d="M109 288 Q229 327 314 198" stroke="#edac29" stroke-width="5" fill="none"/>',
    orange:'<circle cx="200" cy="213" r="149" fill="#ffa52c" stroke="#fff1b9" stroke-width="10"/>'+Array.from({length:10},(_,i)=>`<path d="M200 213V65" transform="rotate(${36*i} 200 213)" stroke="#fff1b9" stroke-width="5"/>`).join('')
  };
  const circles=slots.map(([x,y,r],i)=>{
    const done=i<filled;
    const stamp=done?makeSeal(marks[i]||activeDesign):null;
    const size=r*1.77;
    return `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${kind==='grape'?edge:'#ffffff'}" stroke="${edge}" stroke-width="2"/>
    <circle r="${r*.91}" fill="${done?'white':kind==='grape'?base:'#fffaf0'}"/>
    ${done?'<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="'+(stamp.match(/stroke="(#[a-f0-9]{6})"/i)?.[1]||'#d6273c')+'" transform="translate('+(-size/2)+' '+(-size/2)+') scale('+(size/400)+')">'+stamp.slice(stamp.indexOf('>')+1,-6)+'</g>':'<text font-size="'+Math.min(28,r*.9)+'" font-weight="bold" fill="#584050" text-anchor="middle" y="'+Math.min(10,r*.32)+'">'+(i+1)+'</text>'}</g>`;
  }).join('');
  return `<svg viewBox="0 0 400 400" role="img" aria-label="${name} 칭찬보드 ${n}칸 중 ${filled}개" xmlns="http://www.w3.org/2000/svg">
  <g opacity="${garnish[kind] && kind!=='orange'?0:1}"><path d="M200 ${stemY} Q205 42 181 20" fill="none" stroke="#79513a" stroke-width="12" stroke-linecap="round"/>
  <path d="M195 45 Q212 -5 286 14 Q263 72 195 45" fill="#51a65a" stroke="#308352" stroke-width="3"/>
  <path d="M201 44 L257 24" stroke="#bce88d" stroke-width="4" stroke-linecap="round"/>
  </g><g fill="${base}" stroke="${edge}" stroke-width="5">${body}</g>${garnish[kind]||""}
  ${kind==='berry'?'<path d="M201 68 Q133 23 108 58 L161 74 L131 96 L187 89 L204 109 L219 84 L283 96 L245 70 L289 49 Q241 41 201 68" fill="#479653"/>':''}
  ${circles}</svg>`;
}
function showBoard(){
  const id=monthId(month);
  const calendarView=boardKind==='calendar';
  const current=id===monthId(new Date());
  if(current && !calendarView && !monthBoards[id]){
    ensureBoards(id,preferredFruit||boardKind,boardSize);
    saveBooks();
  }
  const pages=monthBoards[id];
  const select=byId('boardKind'),field=byId('boardSize');
  byId('dates').hidden=!calendarView;
  const fruitBoard=byId('fruitBoard');
  fruitBoard.hidden=calendarView;
  fruitBoard.classList.toggle('is-empty',!pages);
  byId('sizeBox').hidden=calendarView;
  byId('boardLock').textContent='';
  if(calendarView){
    boardPage=-1;
    select.value='calendar';select.disabled=false;
    for(const option of select.options||[])option.disabled=fruitKind(option.value)&&!!pages&&!editablePage(id,pages,pages.length-1)&&option.value!==pages[pages.length-1].kind;
    return;
  }
  for(const option of select.options||[])option.disabled=false;
  if(!pages){
    select.disabled=false;
    select.value=boardKind;
    for(const option of select.options||[])option.disabled=fruitKind(option.value);
    byId('sizeBox').hidden=true;
    byId('fruitImage').textContent='이 달에 생성된 칭찬보드가 없어요.';
    return;
  }
  const list=pages;
  const last=list.length-1;
  boardPage=boardPage<0?last:Math.min(boardPage,last);
  const page=list[boardPage],filled=page.marks.length;
  boardKind=page.kind;
  select.value=page.kind;field.value=page.size;
  const locked=!editablePage(id,list,boardPage);
  select.disabled=false;
  field.disabled=locked;
  for(const option of select.options||[])option.disabled=locked&&fruitKind(option.value)&&option.value!==page.kind;
  byId('boardLock').textContent=!current?'월별 기록 · 보기 전용':filled===page.size?'완성한 칭찬보드예요.':locked?'도장을 모두 찍으면 새 칭찬보드에서 변경할 수 있어요.':'새 칭찬보드의 모양과 칸 수를 선택하세요.';
  byId('fruitImage').innerHTML=fruitArt(page.kind,page.size,filled,page.marks);
  byId('fruitCount').textContent=(boardPage+1)+' / '+list.length;
  byId('prevBoard').disabled=boardPage===0;
  byId('nextBoard').disabled=boardPage===last;
}
// 칭찬보드의 화살표와 슬라이드는 같은 달 안에서 한 판씩 이동한다.
function turnBoard(delta){
  const pages=monthBoards[monthId(month)];
  const next=boardPage+delta;
  if(!pages||next<0||next>=pages.length)return;
  boardPage=next;
  changeMonth();
  const image=byId('fruitImage').querySelector('svg');
  if(image&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    image.animate([{transform:'translateX('+(delta*25)+'%)'},{transform:'translateX(0)'}],
      {duration:220,easing:'ease-out'});
  }
}

function setupBoardSwipe(){
  const viewport=byId('fruitImage');
  const canTurn=delta=>!byId(delta>0?'nextBoard':'prevBoard').disabled;
  let swipe=null;

  viewport.addEventListener('pointerdown',event=>{
    const image=viewport.querySelector('svg');
    if(swipe||!event.isPrimary||event.button!==0||!image||(!canTurn(-1)&&!canTurn(1)))return;
    swipe={id:event.pointerId,x:event.clientX,y:event.clientY,image,direction:null};
    viewport.setPointerCapture(event.pointerId);
  });

  viewport.addEventListener('pointermove',event=>{
    if(swipe?.id!==event.pointerId)return;
    const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;
    if(!swipe.direction&&Math.max(Math.abs(dx),Math.abs(dy))>=10){
      swipe.direction=Math.abs(dx)>Math.abs(dy)*1.2?'horizontal':'vertical';
    }
    if(swipe.direction!=='horizontal')return;
    viewport.classList.add('is-swiping');
    const distance=Math.min(Math.abs(dx),viewport.clientWidth) * (canTurn(dx<0?1:-1)?1:.2);
    swipe.image.style.transform='translateX('+Math.sign(dx)*distance+'px)';
  });

  function finishSwipe(event){
    if(swipe?.id!==event.pointerId)return;
    const {x,y,image,direction}=swipe;
    swipe=null;
    viewport.classList.remove('is-swiping');
    image.style.transform='';
    const dx=event.clientX-x,dy=event.clientY-y;
    const delta=dx<0?1:-1;
    const threshold=Math.max(35,Math.min(65,viewport.clientWidth*.18));
    if(event.type==='pointerup'&&direction==='horizontal'&&image===viewport.querySelector('svg')&&
      Math.abs(dx)>=threshold&&Math.abs(dx)>Math.abs(dy)*1.2&&canTurn(delta)){
      turnBoard(delta);
    }
  }

  viewport.addEventListener('pointerup',finishSwipe);
  viewport.addEventListener('pointercancel',finishSwipe);
  viewport.addEventListener('lostpointercapture',finishSwipe);
}

