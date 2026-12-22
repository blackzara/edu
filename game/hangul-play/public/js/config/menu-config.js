/* 홈의 data-menu-key는 저장 식별자, data-menu-group은 표시할 분류입니다. 숨겨진 메뉴를 제외하고 분류를 만듭니다. */
/*
 * 홈 화면 오른쪽 상단의 톱니바퀴로 메뉴 편집을 시작하고 ✓ 버튼 또는 Escape로 종료한다. 편집 중에는 메뉴 클릭으로 놀이를 열지 않는다.
 * 편집 화면에는 숨긴 메뉴도 모두 표시한다. 편집 가능한 메뉴의 오른쪽 체크박스로 홈 표시 여부를 정하고 순서와 별도 키에 저장한다.
 * 설정은 재배치 목록의 끝을 정하는 기준으로 사용한다. 이전에 저장한 순서나 숨김 목록에 설정 키가 있어도 무시하고 설정 버튼은 항상 맨 아래에 둔다.
 * 터치와 마우스 드래그는 포인터를 홈 메뉴에 고정해 처리한다. 포인터가 다른 버튼의 중간을 지나면 DOM 순서를 바꾸고 화면 가장자리에서는 자동 스크롤한다.
 * 키보드는 선택한 메뉴에서 위·아래 방향키로 옮긴다. 완료한 이동은 data-menu-key 배열로 저장하며 취소된 드래그는 시작 순서로 되돌린다.
 * 다시 접속하면 아는 키만 중복 없이 복원하고 새로 추가된 메뉴는 뒤에 붙인다. 이 순서는 같은 브라우저의 localStorage에 유지된다.
 */
// 분류는 마크업 순서로 생성하고, 각 분류 안에서는 저장한 메뉴 순서를 유지한다.
function createHomeGroups(rows, groups, empty, hiddenMenus){
  const groupOf=row=>row.dataset.menuGroup || '기타';
  const menu=groups.parentElement;
  const settings=document.getElementById('homeSettingsBtn').parentElement;
  const sections=new Map();
  const icons={'낱말 놀이':'🧩','듣기 놀이':'🎧','칭찬':'🏅'};
  let current=null;
  let order=[];

  for(const name of new Set(rows.map(groupOf))){
    const button=document.createElement('button');
    const panel=document.createElement('div');
    panel.id='homeGroupItems'+sections.size;
    panel.className='homeGroupItems';
    button.type='button';
    button.className='menuBtn homeGroupButton';
    button.setAttribute('aria-controls',panel.id);
    const icon=document.createElement('span');
    icon.setAttribute('aria-hidden','true');
    icon.textContent=icons[name] || '🎲';
    button.append(icon,name);
    button.addEventListener('click',()=>{
      current=current===name ? null : name;
      updatePanels();
      button.scrollIntoView({block:'nearest'});
    });
    groups.append(button,panel);
    sections.set(name,{button,panel});
  }

  function updatePanels(){
    for(const [name,{button,panel}] of sections){
      panel.hidden=current!==name || button.hidden;
      button.setAttribute('aria-expanded',String(!panel.hidden));
    }
  }

  return function refresh(editing){
    groups.hidden=editing;
    empty.hidden=true;
    // 편집기는 메뉴 행이 설정 버튼 앞에 나란히 있어야 드래그와 방향키 이동이 가능하다.
    // 기존 행을 그대로 옮겨 놀이 클릭 이벤트, 체크박스, 도장 미리보기를 유지한다.
    if(editing){
      for(const row of order){
        row.hidden=false;
        menu.insertBefore(row,settings);
      }
      return;
    }
    order=[...menu.querySelectorAll(':scope > [data-menu-key]')];
    const visible=new Set();
    for(const row of order){
      const name=groupOf(row);
      row.hidden=hiddenMenus.has(row.dataset.menuKey);
      if(!row.hidden)visible.add(name);
      sections.get(name).panel.append(row);
    }
    if(!visible.has(current))current=null;
    for(const [name,{button}] of sections)button.hidden=!visible.has(name);
    groups.hidden=!visible.size;
    empty.hidden=visible.size>0;
    updatePanels();
  };
}
