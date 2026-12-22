/* 수동 JSON 내보내기 및 복원. 형식과 사용자 확인을 거친 뒤 기존 기록을 교체합니다. */
/*
 * 수동 기록 파일은 자동 저장 snapshot에 내 도장 목록과 칭찬보드 설정을 더한다. 파일명은 한글놀이_YYYYMMDD.json이다.
 * 가져오기는 JSON 구조를 검사하고 사용자 확인 후 기존 진도와 기록을 교체한다. 내 도장 목록이 없는 예전 파일을 불러오면 기기에 저장된 목록을 유지한다.
 * 이 파일에는 별명·실제 나이·홈 메뉴 순서와 표시 여부·끝말 잇기 최근 기록이 포함되지 않는다.
 */
function exportRecord(){
  return JSON.stringify({...JSON.parse(snapshot()),seals:sealStore.exportList(),
    boardPrefs:{kind:boardKind,size:boardSize,fruit:preferredFruit}});
}
function backup(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([exportRecord()],{type:'application/json'}));
  a.download='한글놀이_'+dayKey(new Date()).replace(/-/g,'')+'.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
async function restoreBackup(input){
  const f=input.files[0];input.value='';
  if(!f)return;
  try{
    const x=JSON.parse(await f.text());
    if(!validState(x))throw Error();
    if(!confirm(x.seals?'현재 진도와 달력, 칭찬보드, 내 도장을 저장 파일의 기록으로 바꿀까요?':'현재 진도와 달력을 저장 파일의 기록으로 바꿀까요? 내 도장은 유지돼요.'))return;
    if(x.seals)sealStore.restore(x.seals);
    if(x.boardPrefs){
      boardKind=x.boardPrefs.kind;boardSize=x.boardPrefs.size;
      preferredFruit=fruitKind(x.boardPrefs.fruit)?x.boardPrefs.fruit:null;
      rememberBoard();
    }
    useState(x);boardPage=-1;migrateBoards();saveBooks();changeMonth();
    byId('sealMessage').textContent='기록을 불러왔어요. 설정을 닫고 낱말 놀이를 선택하면 이어서 할 수 있어요.';
  }catch{alert('한글 놀이 기록 파일을 확인해 주세요.')}
}
