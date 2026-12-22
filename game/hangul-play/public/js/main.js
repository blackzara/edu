/* 진입점. 모든 화면과 함수가 준비된 다음 이벤트를 한 번만 등록하고 낱말 로딩, 저장 복원, 프로필 안내 순으로 진행합니다. */
setupHomeMenuOrder();
setupBoardSwipe();

async function initializeApp(){
  const status=byId('wordDataStatus');
  const retry=byId('wordDataRetry');
  retry.hidden=true;
  status.textContent='낱말을 불러오는 중이에요.';
  try{
    await loadPictureWords();
  }catch{
    status.textContent=location.protocol==='file:'
      ?'낱말 파일을 읽으려면 웹 주소에서 한글 놀이를 열어 주세요.'
      :'낱말을 불러오지 못했어요. 다시 불러와 주세요.';
    retry.hidden=false;
    return;
  }

  // 문제 배열을 복원하기 전에 그림 낱말 조회와 난이도별 출제 범위를 준비한다.
  loadSavedBooks();
  migrateBoards();
  syncLimit();
  byId('homeMenu').inert=false;
  byId('wordDataNotice').hidden=true;

  if(!childName||playerAge===null){
    if(childName)showProfileAgeStep();
    else if(playerAge!==null)byId('profileNext').textContent='완료';
    byId('profileSetup').showModal();
  }
}
initializeApp();

