/* 홈 순서 및 숨김 관리. 설정은 고정하고 편집할 때만 모든 분류를 펼칩니다. */
function setupHomeMenuOrder(){
  const menu=byId('homeMenu');
  const toggle=byId('homeMenuOrderBtn');
  const hint=byId('homeMenuOrderHint');
  const fixedSettings=byId('homeSettingsBtn').parentElement;
  const storageKey='ganada.homeMenuOrder.v1';
  const hiddenKey='ganada.homeMenuHidden.v1';
  const items=()=>[...menu.querySelectorAll('[data-menu-key]')];
  const itemByKey=new Map(items().map(item=>[item.dataset.menuKey,item]));
  const hiddenMenus=new Set();
  let editing=false;
  let drag=null;

  try{
    const saved=JSON.parse(localStorage.getItem(storageKey));
    if(Array.isArray(saved)){
      const order=[...new Set([...saved,...itemByKey.keys()])];
      for(const key of order){
        const item=itemByKey.get(key);
        if(item)menu.insertBefore(item,fixedSettings);
      }
    }
  }catch{}

  try{
    const saved=JSON.parse(localStorage.getItem(hiddenKey));
    if(Array.isArray(saved)){
      for(const key of saved)if(itemByKey.has(key))hiddenMenus.add(key);
    }
  }catch{}

  const refreshGroups=createHomeGroups([...itemByKey.values()],byId('homeGroups'),byId('homeEmpty'),hiddenMenus);
  refreshGroups(false);
  const visibilityControls=[];
  for(const [key,row] of itemByKey){
    const button=row.querySelector('.menuBtn');
    const label=document.createElement('label');
    label.className='homeMenuVisibility';
    label.hidden=true;
    const checkbox=document.createElement('input');
    checkbox.type='checkbox';
    checkbox.checked=!hiddenMenus.has(key);
    checkbox.setAttribute('aria-label',button.lastChild.textContent.trim()+' 홈에 표시');
    checkbox.addEventListener('change',()=>{
      if(checkbox.checked)hiddenMenus.delete(key);
      else hiddenMenus.add(key);
      try{localStorage.setItem(hiddenKey,JSON.stringify([...hiddenMenus]))}catch{}
    });

    label.append(checkbox);
    row.append(label);
    visibilityControls.push(label);
  }

  function saveOrder(){
    try{localStorage.setItem(storageKey,JSON.stringify(items().map(item=>item.dataset.menuKey)))}
    catch{}
  }

  function finishDrag(cancel){
    if(!drag)return;
    const {item,preview,startOrder,pointerId,scrollFrame}=drag;
    drag=null;
    cancelAnimationFrame(scrollFrame);
    if(menu.hasPointerCapture(pointerId))menu.releasePointerCapture(pointerId);
    item.classList.remove('is-dragged');
    if(!preview)return;
    preview.remove();
    if(cancel){
      for(const original of startOrder)menu.insertBefore(original,fixedSettings);
    }else{
      saveOrder();
    }
  }

  function setEditing(active){
    if(!active)finishDrag(true);
    editing=active;
    menu.classList.toggle('is-reordering',active);
    toggle.setAttribute('aria-pressed',String(active));
    toggle.setAttribute('aria-label',active?'메뉴 편집 완료':'홈 메뉴 편집');
    toggle.firstElementChild.textContent=active?'✓':'⚙️';
    hint.hidden=!active;
    for(const label of visibilityControls)label.hidden=!active;
    refreshGroups(active);
  }

  function placeDraggedItem(){
    const {item,preview,y,offsetY}=drag;
    preview.style.top=(y-offsetY)+'px';
    const next=items().find(candidate=>{
      if(candidate===item)return false;
      const rect=candidate.getBoundingClientRect();
      return y<rect.top+rect.height/2;
    })||fixedSettings;
    if(item.nextElementSibling!==next)menu.insertBefore(item,next);
  }

  function scrollWhileDragging(){
    if(!drag?.preview)return;
    const edge=52;
    const direction=drag.y<edge?-1:drag.y>window.innerHeight-edge?1:0;
    if(direction){
      const scrollTop=window.scrollY;
      window.scrollBy(0,direction*8);
      if(window.scrollY!==scrollTop)placeDraggedItem();
    }
    drag.scrollFrame=requestAnimationFrame(scrollWhileDragging);
  }

  toggle.addEventListener('click',()=>setEditing(!editing));
  // 터치 드래그 직후 브라우저가 합성 클릭을 생략해도 편집 버튼이 바로 반응한다.
  toggle.addEventListener('touchend',event=>{
    if(event.touches.length!==0||event.changedTouches.length!==1)return;
    const {clientX,clientY}=event.changedTouches[0];
    if(!toggle.contains(document.elementFromPoint(clientX,clientY)))return;
    event.preventDefault();
    setEditing(!editing);
  },{passive:false});
  menu.addEventListener('click',event=>{
    if(!editing||!event.target.closest('.menuBtn'))return;
    event.preventDefault();
    event.stopPropagation();
  },true);

  menu.addEventListener('pointerdown',event=>{
    const item=event.target.closest('.menuBtn')?.closest('[data-menu-key]');
    if(!editing||drag||!item||!event.isPrimary||event.button!==0)return;
    event.preventDefault();
    drag={
      item,pointerId:event.pointerId,
      startX:event.clientX,startY:event.clientY,y:event.clientY,
      startOrder:items(),preview:null,scrollFrame:0
    };
    menu.setPointerCapture(event.pointerId);
  });
  menu.addEventListener('pointermove',event=>{
    if(!drag||drag.pointerId!==event.pointerId)return;
    drag.y=event.clientY;
    if(!drag.preview){
      if(Math.hypot(event.clientX-drag.startX,drag.y-drag.startY)<6)return;
      const rect=drag.item.getBoundingClientRect();
      const button=drag.item.querySelector('.menuBtn');
      const style=getComputedStyle(button);
      const preview=document.createElement('div');
      preview.className='homeMenuDragPreview';
      preview.setAttribute('aria-hidden','true');
      preview.textContent=button.textContent;
      Object.assign(preview.style,{
        left:rect.left+'px',width:rect.width+'px',height:rect.height+'px',
        background:style.background,color:style.color,font:style.font
      });
      drag.offsetY=drag.startY-rect.top;
      drag.preview=preview;
      document.body.append(preview);
      drag.item.classList.add('is-dragged');
      drag.scrollFrame=requestAnimationFrame(scrollWhileDragging);
    }
    placeDraggedItem();
  });
  menu.addEventListener('pointerup',event=>{
    if(drag?.pointerId===event.pointerId)finishDrag(false);
  });
  for(const type of ['pointercancel','lostpointercapture']){
    menu.addEventListener(type,event=>{
      if(drag?.pointerId===event.pointerId)finishDrag(true);
    });
  }

  byId('homeScreen').addEventListener('keydown',event=>{
    if(!editing)return;
    if(event.key==='Escape'){
      event.preventDefault();
      setEditing(false);
      toggle.focus();
      return;
    }
    if(drag||!['ArrowUp','ArrowDown'].includes(event.key))return;
    const item=event.target.closest('.menuBtn')?.closest('[data-menu-key]');
    if(!item)return;
    event.preventDefault();
    const up=event.key==='ArrowUp';
    const neighbor=up?item.previousElementSibling:item.nextElementSibling;
    if(!neighbor?.matches('[data-menu-key]'))return;
    menu.insertBefore(item,up?neighbor:neighbor.nextElementSibling);
    item.querySelector('.menuBtn').focus();
    saveOrder();
  });
}
