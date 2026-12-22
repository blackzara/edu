/* 회차 완료 보상과 이어 풀기. 다음 회차로 넘어갈 때 임시 입력과 진행 상태를 정리합니다. */
/*
 * 완료 화면은 현재 월의 달력 또는 과일판을 다시 그려 보여준다. 판이 방금 가득 차서 빈 판이 생성된 경우에는 방금 완성한 판을 보여준다.
 * 다음 문제 버튼은 낱말 회차를 새로 시작한다. 이 화면을 다시 그리는 것만으로 도장이 추가되지는 않는다.
 */
function showReward(fresh, prefix=''){
  const count=books[order].limit;
  clearTimersAndTracking();
  document.activeElement?.blur();
  currentAnswer='';
  currentChars=[];
  const word=currentMode==='word';
  byId('rewardCount').textContent=word?wordPlayTitles[wordPlayStyle]+' · '+wordQuizScore+' / '+wordQuizSet.length+'점':'가나다 놀이 · '+count+'문제 완성!';
  // 두 놀이 모두 같은 월별 판을 보여 준다. 새 빈 판이 생긴 순간에는 방금 완성한 판을 표시한다.
  const now=new Date();
  month=new Date(now.getFullYear(),now.getMonth(),1);
  boardPage=-1;
  changeMonth();
  const pages=monthBoards[monthId(month)];
  if(boardKind==='calendar'||!pages){
    byId('stampGrid').innerHTML='<div class="rewardDates">'+byId('dates').innerHTML+'</div>';
  }else{
    const last=pages[pages.length-1];
    const page=last.marks.length||pages.length===1?last:pages[pages.length-2];
    byId('stampGrid').innerHTML=fruitArt(page.kind,page.size,page.marks.length,page.marks);
  }
  byId('continueBtn').textContent='다음 '+quizLimit+'문제';
  reward.showModal();
  if(fresh) readInput(prefix+'참 잘했어요!',0.9);
}
reward.addEventListener('cancel',e=>{e.preventDefault();goHome()});
function continueWriting(){
  stopSpeechAndRecognition();
  reward.close();
  if(currentMode==='word'){restartWordQuiz();return}
  const b=books[order];
  delete b.partial;
  b.offset+=b.limit*2;
  if(b.offset>=140){
    b.offset-=140;
    b.letters=b.next||newBook(order).letters;
  }
  b.pos=0;b.done=[];b.next=null;
  prepareBatch(b,order);
  saveBooks();
  loadQuestion();
}

