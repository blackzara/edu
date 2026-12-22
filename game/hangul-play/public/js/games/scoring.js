/* 공통 음절 및 전체 낱말 채점. 정답 처리와 부분 진도 저장을 입력 방식마다 중복 구현하지 않습니다. */
/*
 * 음절 단위 또는 낱말 전체를 공통 입력 규칙으로 채점한다. 중간 정답은 맞힌 음절을 읽고 다음 칸을 활성화하며 부분 진도를 저장한다.
 * 오답은 입력을 지우고 음성으로 안내한다. 낱말의 모든 칸이 끝났을 때만 문제 완료 함수로 넘겨 점수와 칭찬을 처리한다.
 */
function applyCharMatchResult(slotIdx, shownInput, candidateList, whole=false) {
  if(currentMode==='writing' && !whole && slotIdx!==currentCharIndex)return;
  if(currentMode==='writing' && (reward.open || books[order].done.includes(books[order].pos))) return;
  const targetChar = whole ? currentChars.join('') : currentChars[slotIdx];
  const inputs = getInputEls();
  const slotInput = inputs[slotIdx];
  if (!targetChar || !slotInput) return;

  const spoken = getSpokenLabel(shownInput);
  const prefix = spoken + ". ";
  const matchedChar = candidateList.some((cand) => isSingleCharMatch(cand, targetChar));

  if (matchedChar) {
    if(whole) currentCharIndex=currentChars.length;
    lastCheckedBySlot.delete(slotIdx);
    const nextIncomplete = currentChars.findIndex((_, idx) => idx > slotIdx && idx >= currentCharIndex);
    if (slotIdx === currentCharIndex) {
      currentCharIndex = slotIdx + 1;
    }
    updateInputStates(-1);
    slotInput.classList.remove('active');
    slotInput.classList.add('done');
    if(!whole) slotInput.value = targetChar;

    const allDone = inputs.every(el => el.classList.contains('done'));
    if (allDone || currentCharIndex >= currentChars.length) {
      currentCharIndex = currentChars.length;
      updateInputStates(-1);
      if (currentMode === 'writing') {
        resetStatus();
        statusEl.className = 'correct';
        const b=books[order];
        delete b.partial;
        for(const p of groupSlots) if(!b.done.includes(p)) b.done.push(p);
        if(b.done.length===2*b.limit) recordStamp();
        saveBooks();
        badgeInfo.textContent=completedPairs(b)+'/'+b.limit;
        clearTimersAndTracking();
        if(b.done.length===2*b.limit){ showReward(true,prefix); return; }
        readInput(prefix+'정답입니다.',0.95);
        jamoAdvanceTimer=setTimeout(()=>{
          jamoAdvanceTimer=null;
          loadQuestion(1,!whole);
        },1800);
      } else {
        showFinalScoreIfDone(whole ? currentAnswer : spoken);
      }
    } else {
      const nextIdx = nextIncomplete >= 0 ? nextIncomplete : currentCharIndex;
      currentCharIndex = nextIdx;
      if(currentMode==='word')partial[wordQuizIndex]=nextIdx;
      else books[order].partial=groupSlots[0];
      saveBooks();
      updateInputStates(nextIdx);
      statusEl.innerHTML = '';
      statusEl.className = '';
      readInput(spoken+'.',0.95);
    }
  } else {
    if (currentMode === 'writing') {
      resetStatus();
      statusEl.className = 'wrong';
      readInput(prefix+'틀렸습니다.', 0.95);
    } else {
      statusEl.innerHTML = '';
      statusEl.className = '';
      readInput(prefix+'틀렸습니다.', 0.95);
    }
    if(whole){
      if(currentMode==='word')partial[wordQuizIndex]=0;else delete books[order].partial;
      saveBooks();
      inputs.forEach(el=>el.value='');
      currentCharIndex=0;
      updateInputStates(-1);
    }else slotInput.value = '';
    lastCheckedBySlot.delete(slotIdx);
    if (!whole && currentMode === 'writing') {
      slotInput.focus({ preventScroll: true });
    }
  }
}

function checkSlotInput(slotIdx, isAuto = false, whole=false) {
  batchPending=false;
  const inputs = getInputEls();
  const slotInput = inputs[slotIdx];
  if (!currentAnswer || !slotInput) return;

  const typed = whole ? inputs.map(el=>el.value.trim()).join('') : (slotInput.value || '').trim();
  if (!typed) {
    if (!isAuto) {
      statusEl.textContent = '글자를 써 보세요!';
      statusEl.className = 'wrong';
    }
    return;
  }

  if (isAuto && lastCheckedBySlot.get(slotIdx) === typed) return;
  lastCheckedBySlot.set(slotIdx, typed);

  if(currentMode==='writing' && books[order].done.includes(books[order].pos)) return;
  if(isListening) stopSpeechAndRecognition();
  else if(currentMode==='writing') speechVersion++;
  applyCharMatchResult(slotIdx, typed, [typed],whole);
}

