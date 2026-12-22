/* 문장 표시와 문제 전환, 최종 점수. 화면을 그리기 전에 현재 방식의 입력 상태를 초기화합니다. */
function showSentenceAroundInputs(sentence){
  const [before='', after='']=sentence.split(/□+/);
  byId('sentenceBefore').textContent=before;
  byId('sentenceAfter').textContent=after;
  byId('sentenceInput').classList.toggle('with-sentence',Boolean(sentence));
}

/*
 * 문제 하나를 화면에 반영하는 공통 절차. 선택된 낱말, 해당 예문과 발음 힌트, 진행 점수, 그림, 입력칸과 카드 목록을 그린다.
 * 저장된 부분 정답이 있으면 맞힌 위치까지 다시 채운다. 현재 메뉴에서 접근하지 않는 가나다 렌더링 분기도 호환 코드로 남아 있다.
 */
function loadQuestion(step = 0, focusInput = true) {
  if (!currentMode) return;
  resetStatus();
  currentCharIndex = 0;
  if (step !== 0) lastSeqStep = step;

  if (currentMode === 'writing') {
    updateOrder();
    const b=books[order];
    if(b.done.length===2*b.limit){ showReward(false); return; }
    moveToUnsolved(b,step);
    saveBooks();
    gameTitle.textContent = '가나다 놀이';
    badgeInfo.textContent = `${completedPairs(b)}/${b.limit}`;
    imageArea.innerHTML = '';
    imageArea.classList.remove('has-image');
    currentAnswer=groupSlots.map(p=>b.letters[b.offset+p]??b.next[b.offset+p-140]).join('');
    gameScreen.style?.setProperty('--letters',String(groupSlots.length));
    jamoDisplay.textContent = currentAnswer;
    jamoDisplay.classList.add('active');
    currentChars = Array.from(currentAnswer);
    const resume=b.partial===groupSlots[0];
    renderCharInputs(focusInput&&!resume);
    if(resume){currentCharIndex=1;updateInputStates(focusInput?1:-1)}
  } else if (currentMode === 'word') {
    if (!wordQuizSet.length) startWordQuiz();
    if (step > 0) {
      wordQuizIndex = Math.min(wordQuizIndex + 1, wordQuizSet.length - 1);
    } else if (step < 0) {
      wordQuizIndex = Math.max(wordQuizIndex - 1, 0);
    }
    saveBooks();
    const picked = wordQuizSet[wordQuizIndex];
    if (!picked) return;

    gameTitle.innerHTML=wordPlayIcons[wordPlayStyle]+' '+wordPlayTitles[wordPlayStyle];
    badgeInfo.textContent = `${wordQuizScore}/${wordQuizSet.length}`;
    currentAnswer = picked.word;
    const clue=byId('wordClue');
    showSentenceAroundInputs(usesSentenceSpeaking() ? speakingSentenceTemplate(picked.word) : '');
    const pronunciation=usesSentenceSpeaking() && roundAge===8 ? pronunciationClues.get(picked.word) : '';
    clue.textContent=pronunciation ? '소리 ['+pronunciation+']' : '';
    clue.hidden=!pronunciation;
    jamoDisplay.textContent = '';
    jamoDisplay.classList.remove('active');

    showWordImage(picked);
    prefetchUpcomingWordImages();
    currentChars = currentAnswer.replace(/\s+/g, '').split('');
    renderCharInputs(!partial[wordQuizIndex]);
    if(partial[wordQuizIndex]&&!wordQuizAnswered[wordQuizIndex]){
      currentCharIndex=partial[wordQuizIndex];updateInputStates(currentCharIndex);
    }
    if (wordQuizAnswered[wordQuizIndex]) {
      currentCharIndex = currentChars.length;
      updateInputStates(-1);
      resetStatus();
      statusEl.className = 'correct';
    }
    renderWordTiles();
  }
}

/*
 * 적용된 투명 도장을 효과 영역에 넣고 x·y 방향을 무작위로 정한다. CSS가 회전, 크기, 착지와 먼지 효과를 실행한다.
 * 공통 낱말 풀이, 낱말 연결의 마지막, 끝말 잇기 승리가 이 도장 효과를 사용한다.
 */
function playStampImpact(effect){
  effect.querySelector('.stampInk').innerHTML=stamp;
  effect.style.setProperty('--stamp-from-x',Math.random()<0.5 ? '-1' : '1');
  effect.style.setProperty('--stamp-from-y',Math.random()<0.5 ? '-1' : '1');
  effect.hidden=false;
}
/*
 * 낱말의 마지막 음절까지 맞히면 해당 문제를 정답으로 확정하고 도장 연출을 한 번 실행한다.
 * 회차의 모든 낱말을 맞힌 경우에만 월별 기록에 도장 한 개를 적립한다. 저장 후 마지막 글자 또는 낱말과 칭찬 문구를 읽는다.
 * 음성이 끝나면 다음 미완료 문항으로 이동하거나 회차 완료 화면을 연다. 음성 종료 신호를 받지 못할 경우에도 타이머가 이 전환을 진행한다.
 */
function showFinalScoreIfDone(matchedText){
  if(currentMode!=='word'||wordQuizAnswered[wordQuizIndex])return;

  wordQuizAnswered[wordQuizIndex]=true;
  wordQuizScore++;
  badgeInfo.textContent=wordQuizScore+'/'+wordQuizSet.length;
  partial[wordQuizIndex]=0;
  const complete=wordQuizScore===wordQuizSet.length;
  if(complete)recordStamp();
  saveBooks();

  resetStatus();
  statusEl.className='correct';
  const effect=byId('correctStampEffect');
  playStampImpact(effect);
  const started=performance.now();

  function finish(){
    wordAdvanceTimer=null;
    effect.hidden=true;
    if(complete)showReward(false);
    else advanceToRandomUnansweredWord();
  }
  function afterVoice(){
    if(effect.hidden)return;
    clearTimeout(wordAdvanceTimer);
    wordAdvanceTimer=setTimeout(finish,Math.max(180,900-(performance.now()-started)));
  }

  // 음성 엔진이 종료 이벤트를 보내지 않아도 풀이가 멈추지 않도록 한다.
  wordAdvanceTimer=setTimeout(finish,10000);
  const label=activeDesign?.label?.trim();
  const praise='참 잘했어요!';
  const message=label&&spokenAnswer(label).includes(spokenAnswer(praise))?
    label:praise+(label?' '+label:'');
  readInput(matchedText+'. '+message,0.95,afterVoice);
}

function restartWordQuiz() {
  stopSpeechAndRecognition();
  clearTimersAndTracking();
  startWordQuiz();
  loadQuestion(0);
}

