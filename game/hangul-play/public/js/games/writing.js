/* 글자 입력칸과 한글 조합 처리. 음성으로 채운 답도 동일한 입력 이벤트를 거쳐 채점합니다. */
function getInputEls() {
  return Array.from(charInputsRow.querySelectorAll('.letterInput'));
}

function updateInputStates(focusIdx = -1) {
  const inputs = getInputEls();
  inputs.forEach((inp, idx) => {
    inp.classList.remove('active', 'done');
    if (idx < currentCharIndex) {
      inp.classList.add('done');
      inp.value = currentChars[idx];
    } else if (idx === currentCharIndex) {
      inp.classList.add('active');
    }
  });

  if (focusIdx >= 0 && inputs[focusIdx] && !inputs[focusIdx].disabled) {
    inputs[focusIdx].focus({ preventScroll: true });
  }
}

function initialConsonant(syllable) {
  const offset = syllable.charCodeAt(0) - 0xAC00;
  if (offset < 0 || offset > 11171) return '';
  return 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[Math.floor(offset / 588)] ?? '';
}

/*
 * 정답의 음절 수만큼 입력칸을 만든다. 쓰기에서는 입력칸에 포커스를 주어 기기의 한글 키보드를 사용할 수 있다.
 * 말하기와 퍼즐은 칸을 선택할 필요 없이 인식 결과나 카드 입력을 같은 칸에 표시한다.
 * 한글 IME 조합 이벤트를 구분해 글자가 완성되기 전에 받침이나 다음 글자를 잘못 채점하지 않도록 한다. 초성 힌트와 현재 입력 위치는 칸 상태에 맞춰 갱신한다.
 */
function renderCharInputs(autoFocusFirst = false) {
  clearTimersAndTracking();
  charInputsRow.innerHTML = '';

  // 공통 낱말 입력칸은 어려움에서 초성만, 매우 어려움에서 빈칸을 표시한다.
  const showInitial = currentMode==='word' && roundAge===7;
  const hideHint = currentMode==='word' && roundAge===8;
  currentChars.forEach((ch, idx) => {
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.lang = 'ko-KR';
    inp.disabled=wordPlayStyle!=='write';
    inp.inputMode=inp.disabled?'none':'text';
    inp.className = 'letterInput';
    inp.autocomplete = 'off';
    inp.autocapitalize = 'off';
    inp.spellcheck = false;
    inp.placeholder = hideHint ? '' : (showInitial ? initialConsonant(ch) : ch);
    const hint = showInitial && inp.placeholder ? `, 초성 ${inp.placeholder}` : '';
    inp.setAttribute('aria-label', `${idx + 1}번째 글자 입력칸${hint}`);

    function redirectLaterSlot(){
      if(currentMode!=='writing' || idx<=currentCharIndex)return false;
      getInputEls()[currentCharIndex]?.focus({preventScroll:true});
      return true;
    }
    inp.addEventListener('click', () => {
      if(redirectLaterSlot())return;
      currentCharIndex = idx;
      updateInputStates(-1);
      inp.focus({ preventScroll: true });
    });

    inp.addEventListener('focus', () => {
      if(redirectLaterSlot())return;
      currentCharIndex = idx;
      updateInputStates(-1);
    });

    // 일반 한글 키보드는 다음 키를 누를 때까지 조합 상태를 유지할 수 있다.
    inp.setAttribute('enterkeyhint','done');
    let composing=false, submitting=false;
    function cancelCheck(){
      clearTimeout(autoCheckTimers.get(idx));
      autoCheckTimers.delete(idx);
    }
    function submitKey(auto,whole=false){
      if(submitting || !inp.isConnected || getInputEls()[idx]!==inp) return;
      submitting=true;
      cancelCheck();
      try {
        // 조합을 확정한 뒤 채점해야 다음 칸에 이전 글자가 남지 않는다.
        if(composing) inp.blur();
        composing=false;
        inp.value=normalizeKoreanInput(inp.value).normalize('NFC').trim();
        checkSlotInput(idx,auto,whole);
        if(!whole && !inp.value && inp.isConnected) inp.focus({preventScroll:true});
      } finally {submitting=false}
    }
    function scheduleCheck(event){
      if(submitting || !inp.isConnected || getInputEls()[idx]!==inp) return;
      const whole=event?.detail?.wholeAnswer===true;
      if(!whole && batchPending) clearTimersAndTracking();
      cancelCheck();
      const pending=composing || event?.isComposing;
      const value=inp.value.normalize('NFC').trim();
      if(!value) return;
      if(pending){
        // 받침을 더 입력할 수 있으므로 조합 중에는 정답 음절만 자동 제출한다.
        if(value!==currentChars[idx]) return;
      }else{
        const clean=normalizeKoreanInput(value);
        if(inp.value!==clean) inp.value=clean;
        if(!clean || /^[ㄱ-ㅎㅏ-ㅣᄀ-ᇿ]+$/.test(clean)) return;
      }
      batchPending=whole;
      autoCheckTimers.set(idx,setTimeout(()=>submitKey(true,whole),pending?750:350));
    }
    inp.addEventListener('compositionstart',()=>{if(batchPending)clearTimersAndTracking();composing=true;cancelCheck()});
    inp.addEventListener('compositionend',()=>{composing=false;scheduleCheck()});
    inp.addEventListener('input',scheduleCheck);
    inp.addEventListener('keydown',event=>{
      if(event.key!=='Enter' || event.repeat) return;
      if(batchPending){event.preventDefault();return;}
      if(composing || event.isComposing){
        // 엔터로 한글을 확정하는 기본 동작을 먼저 허용한다.
        cancelCheck();
        autoCheckTimers.set(idx,setTimeout(()=>submitKey(false),50));
        return;
      }
      event.preventDefault();
      submitKey(false);
    });

    charInputsRow.appendChild(inp);
  });

  updateInputStates(autoFocusFirst ? 0 : -1);
}

