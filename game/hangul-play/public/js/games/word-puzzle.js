/* 퍼즐 카드 생성과 이동. 탭과 끌어놓기는 같은 함수로 정답 칸에 전달합니다. */
/*
 * 낱말 퍼즐은 정답 음절과 섞어 놓을 다른 음절로 카드 10개를 만든다. 정답에 같은 글자가 반복되면 카드도 필요한 수만큼 포함한다.
 * 정답 순서의 현재 칸에만 카드 입력을 적용하고, 맞힌 카드만 다시 사용하지 못하게 한다. 일부 맞힌 회차를 복원할 때 이미 쓴 카드도 표시한다.
 */
function makeWordTiles(answerChars){
  const shuffle=letters=>{
    for(let i=letters.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [letters[i],letters[j]]=[letters[j],letters[i]];
    }
    return letters;
  };
  const distractors=[...new Set(agePools[roundAge].flatMap(item=>[...item.word]))]
    .filter(char=>/^[가-힣]$/.test(char)&&!answerChars.includes(char));
  return shuffle([...answerChars,...shuffle(distractors).slice(0,10-answerChars.length)]);
}

function clearWordTileDrag(){
  if(!wordTileDrag)return;
  wordTileDrag.ghost?.remove();
  wordTileDrag.tile.classList.remove('dragOrigin');
  wordTileDrag.target.classList.remove('tileDropTarget');
  wordTileDrag=null;
}

function placeWordTile(tile){
  if(wordPlayStyle!=='tiles'||tile.disabled||wordQuizAnswered[wordQuizIndex])return;
  const slot=getInputEls()[currentCharIndex];
  if(!slot)return;
  const index=currentCharIndex;
  slot.value=tile.textContent;
  checkSlotInput(index);
  if(currentCharIndex>index)tile.disabled=true;
}

/*
 * 마우스와 터치에서 같은 Pointer Events를 사용한다. 드래그 중 카드 복제본을 움직이고 원래 위치는 연한 색으로 남긴다.
 * 현재 입력칸에 놓았을 때 채점하며 이동 없이 카드를 눌러도 입력할 수 있다. 드래그 취소나 문제 이동 시 복제본과 칸 강조를 지운다.
 */
function attachWordTileDrag(tile){
  tile.addEventListener('pointerdown',event=>{
    if(wordTileDrag||tile.disabled||!event.isPrimary||event.button!==0)return;
    const target=getInputEls()[currentCharIndex];
    if(!target)return;
    wordTileDrag={id:event.pointerId,tile,target,x:event.clientX,y:event.clientY,ghost:null};
    tile.setPointerCapture(event.pointerId);
  });
  function overTarget(drag,event){
    const bounds=drag.target.getBoundingClientRect();
    return event.clientX>=bounds.left && event.clientX<=bounds.right &&
      event.clientY>=bounds.top && event.clientY<=bounds.bottom;
  }
  tile.addEventListener('pointermove',event=>{
    const drag=wordTileDrag;
    if(!drag||drag.tile!==tile||drag.id!==event.pointerId)return;
    if(!drag.ghost){
      if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<7)return;
      const ghost=tile.cloneNode(true);
      ghost.classList.add('wordTileGhost');
      ghost.setAttribute('aria-hidden','true');
      ghost.tabIndex=-1;
      ghost.style.width=tile.getBoundingClientRect().width+'px';
      document.body.appendChild(ghost);
      drag.tile.classList.add('dragOrigin');
      drag.ghost=ghost;
    }
    drag.ghost.style.left=event.clientX+'px';
    drag.ghost.style.top=event.clientY+'px';
    drag.target.classList.toggle('tileDropTarget',overTarget(drag,event));
  });
  tile.addEventListener('pointerup',event=>{
    const drag=wordTileDrag;
    if(!drag||drag.tile!==tile||drag.id!==event.pointerId)return;
    const placed=drag.ghost?overTarget(drag,event):overTarget({target:tile},event);
    clearWordTileDrag();
    if(placed)placeWordTile(tile);
  });
  function cancel(event){
    if(wordTileDrag?.tile===tile && wordTileDrag.id===event.pointerId)clearWordTileDrag();
  }
  tile.addEventListener('pointercancel',cancel);
  tile.addEventListener('lostpointercapture',cancel);
  tile.addEventListener('click',event=>{
    if(event.detail===0)placeWordTile(tile);
  });
}

function renderWordTiles(){
  clearWordTileDrag();
  const tray=byId('wordTiles');
  tray.replaceChildren();
  tray.hidden=wordPlayStyle!=='tiles';
  if(tray.hidden)return;
  const used=currentChars.slice(0,currentCharIndex);
  for(const char of makeWordTiles(currentChars)){
    const tile=document.createElement('button');
    tile.type='button';
    tile.className='wordTile';
    tile.textContent=char;
    const usedIndex=used.indexOf(char);
    if(usedIndex>=0){
      used.splice(usedIndex,1);
      tile.disabled=true;
    }
    attachWordTileDrag(tile);
    tray.appendChild(tile);
  }
}

