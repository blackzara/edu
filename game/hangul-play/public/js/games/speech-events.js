/* 인식 결과와 오류 처리. 마이크를 지원하는 환경에서만 인식기 콜백을 등록합니다. */
function unclearVoice(heard){
  resetStatus(heard?'🎤 '+heard+' · 다시 말해 주세요.':'다시 말해 주세요.');
  readInput('잘 못 들었어요. 다시 말해 주세요.');
}
// 음성 입력은 칸에 받아쓰고 일반 input 이벤트만 발생시킨다.
/*
 * 마이크가 낱말로 인식한 내용을 입력칸에 채운 뒤 전체 입력 이벤트를 보낸다. 최종 채점은 다른 입력과 같은 경로를 쓴다.
 * 어려움·매우 어려움의 문장 모드는 인식 후보를 공백과 문장 부호를 정리한 전체 문장과 먼저 비교한다. 문장이 맞으면 답 낱말을 칸에 채운다.
 * 인식한 낱말이 정답보다 길면 남은 글자를 마지막 칸에 보존해 앞부분만 맞춘 답으로 잘못 처리하지 않도록 한다.
 */
function fillAnswerInputs(heard){
  const text=spokenAnswer(heard);
  const inputs=getInputEls();
  if(!inputs.length || !currentAnswer)return;
  if(!/^[가-힣]+$/.test(text)){unclearVoice(heard);return}
  clearTimersAndTracking();
  resetStatus();
  currentCharIndex=0;
  updateInputStates(-1);
  inputs.forEach((el,i)=>{
    // 초과 글자를 잘라내면 긴 답이 오인될 수 있어 마지막 칸에 보존한다.
    el.value=i===inputs.length-1?text.slice(i):(text[i]||'');
  });
  inputs[0].dispatchEvent(new CustomEvent('input',{bubbles:true,detail:{wholeAnswer:true}}));
}

if (recognition) {
  recognition.onresult = function (event) {
    if (!isListening || !currentAnswer || !event.results[0]) return;
    const result = event.results[0];
    const transcripts = [];
    for (let i = 0; i < result.length; i++) {
      transcripts.push(result[i].transcript);
    }
    const shownInput = currentMode==='writing'
      ? Array.from(event.results,r=>r[0]?.transcript||'').join('').trim()
      : (transcripts[0] || '').trim();
    setListeningUI(false);
    if(usesSentenceSpeaking()){
      const expected=spokenAnswer(expectedSpeakingSentence(currentAnswer));
      if(transcripts.some(transcript=>spokenAnswer(transcript)===expected)){
        // 문장이 일치하면 낱말만 입력하고, 기존 입력 이벤트에서 채점한다.
        fillAnswerInputs(currentAnswer);
      }else{
        resetStatus();
        readInput('빈칸을 채워 문장 전체를 말해 보세요.',0.95);
      }
      return;
    }
    // 낱말 인식 결과를 입력칸에 전달하고 채점은 입력 이벤트에 맡긴다.
    if(shownInput) fillAnswerInputs(shownInput);
    else resetStatus();
  };

  recognition.onerror = function (event) {
    if(!isListening)return;
    setListeningUI(false);
    let message = '음성 인식 중 문제가 생겼어요. 다시 시도해 주세요.';
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      message = '마이크 권한이 꺼져 있어요. 브라우저 설정에서 마이크를 허용해 주세요.';
    } else if (event.error === 'no-speech') {
      message = '소리가 들리지 않았어요. 마이크 가까이에서 또박또박 말해 보세요!';
    } else if (event.error === 'audio-capture') {
      message = '마이크 장치를 찾을 수 없어요.';
    }
    statusEl.textContent = message;
    statusEl.className = 'wrong';
  };

  recognition.onend = function () {
    setListeningUI(false);
  };
}

