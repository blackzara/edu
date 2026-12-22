/* 낱말 연결 두 단계. 터치와 버튼 선택이 같은 판정 함수를 사용하며 화면 크기가 바뀌면 선을 다시 그립니다. */
/*
 * 낱말 연결은 시작창에서 1·2단계를 선택하고 설정의 기본 난이도에 맞는 낱말을 출제한다.
 * 1단계는 그림과 전체 낱말, 2단계는 그림에서 첫 글자, 첫 글자에서 나머지 글자 순서로 연결한다. 회차는 낱말 다섯 개다.
 * 2단계 출제에서는 첫 글자 또는 나머지 부분이 같은 후보를 건너뛰어 카드 정답이 겹치지 않게 한다.
 */
let pairStage=1;
let pairRound=[];
let pairFirstMatches=new Set();
let pairMatches=new Set();
let pairSelected=null;
let pairDrag=null;
let pairStampTimer=null;
let pairAdvanceTimer=null;

function shuffledPairItems(items){
  const result=[...items];
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
function pairRoundWords(stage){
  const pool=shuffledPairItems(agePools[childAge]);
  if(stage===1)return pool.slice(0,5);

  // 같은 첫 글자나 뒷부분이 두 장 나와 정답을 구분하지 못하는 상황을 막는다.
  const picked=[], firsts=new Set(), tails=new Set();
  for(const item of pool){
    const first=item.word[0],tail=item.word.slice(1);
    if(firsts.has(first)||tails.has(tail))continue;
    picked.push(item);
    firsts.add(first);
    tails.add(tail);
    if(picked.length===5)break;
  }
  return picked;
}
function shuffledPairColumn(items){
  const column=shuffledPairItems(items);
  if(column.length>1&&column.every((item,i)=>item===items[i]))column.push(column.shift());
  return column;
}
/*
 * SVG 선은 카드 가장자리의 연결점과 보드 영역을 기준으로 좌표를 계산한다.
 * 확정한 연결선과 드래그 중인 임시 선을 다시 그린다. 그림이나 글자 카드를 누른 뒤 상대 카드를 선택하는 방식도 같은 채점을 사용한다.
 */
function pairAnchor(button,edge,board){
  const bounds=button.getBoundingClientRect();
  return {
    x:(edge==='out'?bounds.right:bounds.left)-board.left,
    y:bounds.top+bounds.height/2-board.top
  };
}
function drawPairLine(start,end,kind=''){
  const line=document.createElement('div');
  line.className='pairConnection'+(kind?' '+kind:'');
  const dx=end.x-start.x,dy=end.y-start.y;
  line.style.left=start.x+'px';
  line.style.top=(start.y-2)+'px';
  line.style.width=Math.hypot(dx,dy)+'px';
  line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
  byId('pairLines').appendChild(line);
}
function renderPairLines(pointer){
  byId('pairLines').replaceChildren();
  const board=byId('pairBoard').getBoundingClientRect();
  for(const item of pairRound){
    if(pairFirstMatches.has(item)){
      drawPairLine(pairAnchor(item.picture,'out',board),pairAnchor(item.first,'in',board),'first');
    }
    if(pairMatches.has(item)){
      const source=pairStage===1?item.picture:item.first;
      drawPairLine(pairAnchor(source,'out',board),pairAnchor(item.name,'in',board));
    }
  }
  if(pointer&&pairSelected){
    drawPairLine(pairAnchor(pairSelected.button,'out',board),
      {x:pointer.x-board.left,y:pointer.y-board.top},'preview');
  }
}
function selectPairSource(item,step,button){
  if(pairMatches.has(item)||(step==='picture'&&pairFirstMatches.has(item)))return false;
  if(step==='tail'&&!pairFirstMatches.has(item))return false;
  pairSelected?.button.setAttribute('aria-pressed','false');
  pairSelected={item,step,button};
  button.setAttribute('aria-pressed','true');
  return true;
}
function updatePairProgress(){
  const done=pairMatches.size+pairFirstMatches.size;
  byId('pairProgress').textContent=done+' / '+(pairRound.length*pairStage);
}
function hidePairStamp(){
  clearTimeout(pairStampTimer);
  pairStampTimer=null;
  byId('pairStampEffect').hidden=true;
}
function showPairStamp(){
  hidePairStamp();
  const effect=byId('pairStampEffect');
  // 연달아 맞혀도 날아오는 동작을 처음부터 다시 시작한다.
  void effect.offsetWidth;
  playStampImpact(effect);
  pairStampTimer=setTimeout(hidePairStamp,900);
}
/*
 * 다섯 낱말을 연결하면 마지막 낱말을 읽은 뒤 도장 애니메이션을 시작한다. 도장 착지 시간에 맞춰 칭찬을 읽고 다음 회차를 연다.
 * 음성 종료 신호가 오지 않을 때의 대기 한도가 있다. 여기서 사용하는 도장은 연출용이다. 월별 도장 적립은 공통 낱말 회차의 완료 로직이 처리한다.
 */
function finishPairRound(word){
  let stampStarted=false;
  let stampedAt=0;
  function startNext(){
    pairAdvanceTimer=null;
    if(byId('pairGame').classList.contains('active'))startPairRound();
  }
  function speakPraise(){
    pairAdvanceTimer=setTimeout(startNext,5000);
    speakText('참 잘했어요!',0.95,()=>{
      if(pairAdvanceTimer===null)return;
      clearTimeout(pairAdvanceTimer);
      pairAdvanceTimer=setTimeout(startNext,Math.max(180,900-(performance.now()-stampedAt)));
    });
  }
  function stampAfterWord(){
    if(stampStarted||pairAdvanceTimer===null)return;
    stampStarted=true;
    clearTimeout(pairAdvanceTimer);
    showPairStamp();
    stampedAt=performance.now();
    const effect=byId('pairStampEffect');
    const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const landingDelay=parseFloat(getComputedStyle(effect).getPropertyValue('--stamp-impact-delay'));
    pairAdvanceTimer=setTimeout(speakPraise,reducedMotion?0:landingDelay);
  }
  pairAdvanceTimer=setTimeout(stampAfterWord,3000);
  speakText(word,0.95,stampAfterWord);
}
function cancelPairAdvance(){
  clearTimeout(pairAdvanceTimer);
  pairAdvanceTimer=null;
}
function matchPair(item,target){
  if(!pairSelected||pairMatches.has(item))return;
  const firstLink=target==='first';
  const expectedTarget=pairStage===2&&pairSelected.step==='picture'?'first':'name';
  if(target!==expectedTarget||pairSelected.item!==item){
    byId('pairStatus').textContent=expectedTarget==='first'?'그림의 첫 글자를 찾아보세요.':'맞는 낱말을 찾아 다시 연결해 보세요.';
    return;
  }
  pairSelected.button.setAttribute('aria-pressed','false');
  pairSelected=null;
  if(firstLink){
    pairFirstMatches.add(item);
    item.picture.disabled=true;
    item.picture.classList.add('firstMatched');
    item.first.classList.add('firstMatched');
    byId('pairStatus').textContent='첫 글자에서 나머지 글자로 연결하세요.';
    selectPairSource(item,'tail',item.first);
  }else{
    pairMatches.add(item);
    for(const button of [item.picture,item.first,item.name]){
      button.classList.add('matched');
      button.disabled=true;
    }
    const complete=pairMatches.size===pairRound.length;
    byId('pairStatus').textContent=complete?'다섯 낱말을 모두 연결했어요!':
      (pairStage===2?'다음 그림과 첫 글자를 연결하세요.':'다음 그림을 골라 보세요.');
    if(complete){
      finishPairRound(item.word.word);
    }else{
      speakText(item.word.word,0.95);
    }
  }
  renderPairLines();
  updatePairProgress();
}
function bindPairSource(item,button,step){
  button.addEventListener('click',()=>{
    if(step==='tail'&&pairSelected?.step==='picture'&&!pairFirstMatches.has(item)){
      matchPair(item,'first');
    }else if(!selectPairSource(item,step,button)&&step==='tail'&&!pairMatches.has(item)){
      byId('pairStatus').textContent='그림에서 첫 글자로 먼저 연결하세요.';
    }
  });
  button.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0||pairDrag||button.disabled)return;
    if(!selectPairSource(item,step,button))return;
    pairDrag={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove',event=>{
    if(pairDrag?.id!==event.pointerId)return;
    if(!pairDrag.moved&&Math.hypot(event.clientX-pairDrag.x,event.clientY-pairDrag.y)<6)return;
    pairDrag.moved=true;
    renderPairLines({x:event.clientX,y:event.clientY});
  });
  button.addEventListener('pointerup',event=>{
    if(pairDrag?.id!==event.pointerId)return;
    const {moved}=pairDrag;
    pairDrag=null;
    renderPairLines();
    if(!moved)return;
    const targetType=pairStage===2&&step==='picture'?'first':'name';
    const target=pairRound.find(candidate=>{
      const r=candidate[targetType].getBoundingClientRect();
      const inCard=event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom;
      const onDot=Math.hypot(event.clientX-r.left,event.clientY-(r.top+r.height/2))<=13;
      return inCard||onDot;
    });
    if(target)matchPair(target,targetType);
  });
  function cancel(event){
    if(pairDrag?.id!==event.pointerId)return;
    pairDrag=null;
    renderPairLines();
  }
  button.addEventListener('pointercancel',cancel);
  button.addEventListener('lostpointercapture',cancel);
}
function startPairRound(){
  cancelPairAdvance();
  hidePairStamp();
  stopSpeechAndRecognition();
  pairDrag=null;
  pairSelected=null;
  pairFirstMatches=new Set();
  pairMatches=new Set();
  const split=pairStage===2;
  pairRound=pairRoundWords(pairStage).map((word,index)=>{
    const [firstChar,...tail]=[...word.word];
    const picture=document.createElement('button');
    picture.type='button';
    picture.setAttribute('aria-label',(index+1)+'번째 그림');
    picture.setAttribute('aria-pressed','false');
    picture.appendChild(makeWordPicture(word,false));
    const first=document.createElement('button');
    first.type='button';
    first.textContent=firstChar;
    first.setAttribute('aria-pressed','false');
    const name=document.createElement('button');
    name.type='button';
    name.textContent=split?tail.join(''):word.word;
    const item={word,picture,first,name};
    name.onclick=()=>matchPair(item,'name');
    bindPairSource(item,picture,'picture');
    if(split)bindPairSource(item,first,'tail');
    return item;
  });
  byId('pairGameTitle').textContent='낱말 연결 놀이 '+pairStage+'단계';
  byId('pairBoard').classList.toggle('split',split);
  byId('pairFirsts').hidden=!split;
  byId('pairPictures').replaceChildren(...pairRound.map(item=>item.picture));
  byId('pairFirsts').replaceChildren(...(split?shuffledPairColumn(pairRound).map(item=>item.first):[]));
  byId('pairNames').replaceChildren(...shuffledPairColumn(pairRound).map(item=>item.name));
  byId('pairStatus').textContent='';
  updatePairProgress();
  renderPairLines();
}
function openPairGame(){
  byId('pairSetup').showModal();
}
function dismissPairSetupFromBackdrop(event){
  const dialog=event.currentTarget;
  if(event.target!==dialog)return;
  const {left,right,top,bottom}=dialog.getBoundingClientRect();
  if(event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom)dialog.close();
}
function beginPairGame(stage){
  const setup=byId('pairSetup');
  if(!setup.open)return;
  pairStage=stage;
  setup.close();
  switchScreen(byId('pairGame'));
  startPairRound();
}
function closePairGame(){
  cancelPairAdvance();
  hidePairStamp();
  pairDrag=null;
  stopSpeechAndRecognition();
  switchScreen(homeScreen);
  byId('pairGameButton').focus();
}
window.addEventListener('resize',()=>{
  if(byId('pairGame').classList.contains('active'))renderPairLines();
});

