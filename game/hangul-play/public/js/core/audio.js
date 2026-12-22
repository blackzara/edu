/* 낱말과 문장 읽기. 녹음과 재생이 겹치지 않도록 이전 발화를 정리합니다. */
const spokenLabels = {
  'ㅏ': '아..',
  'ㅑ': '야.',
  'ㅓ': '어.',
  'ㅕ': '여.',
  'ㅗ': '오.',
  'ㅛ': '요.',
  'ㅜ': '우.',
  'ㅠ': '유.',
  'ㅡ': '으.',
  'ㅣ': '이.',
  'ㅎ': '히읗.'
};

function getSpokenLabel(targetChar) {
  if (spokenLabels[targetChar]) {
    return spokenLabels[targetChar];
  }
  return jamoAliases[targetChar]?.[1] || targetChar;
}

// 입력 안내는 앞 글자를 끊지 않고 순서대로 재생한다.
let speechVersion=0;
function readInput(text,rate=0.9,onEnd=null){
  speakText(text,rate,onEnd,true);
}
/*
 * 공통 음성 합성 함수. 기기의 한국어 음성과 지정된 속도를 사용한다. 새 재생이 기존 대기열을 취소하면 이전 음성의 종료 콜백은 무시한다.
 * 듣기 버튼은 쉬움·중간에서 낱말을, 어려움·매우 어려움에서 완성된 문장을 읽는다. 현재는 문장을 띄어쓰기마다 나눠 예약하지 않고 한 번에 음성 엔진으로 보낸다.
 */
function speakText(text, rate = 0.92, onEnd = null, queued=false, onError=onEnd) {
  if (!text || !('speechSynthesis' in window)) {
    if (typeof onEnd === 'function') onEnd();
    return;
  }
  if(!queued){ speechVersion++; speechSynthesis.cancel(); }
  const version=speechVersion;
  if(speechSynthesis.paused) speechSynthesis.resume();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'ko-KR';
  utter.rate = rate;
  utter.onend=()=>{if(version===speechVersion && onEnd) onEnd()};
  utter.onerror=e=>{
    if(version!==speechVersion || ['canceled','interrupted'].includes(e.error))return;
    statusEl.textContent='기기에서 한국어 음성을 재생할 수 없어요.';
    if(onError) onError();
  };
  speechSynthesis.speak(utter);
}

function speak() {
  if (!currentAnswer || jamoAdvanceTimer || !byId('correctStampEffect').hidden) return;
  if (!('speechSynthesis' in window)) {
    statusEl.textContent = '이 브라우저는 음성 읽기를 지원하지 않아요.';
    statusEl.className = 'wrong';
    return;
  }
  if (isListening) stopSpeechAndRecognition();
  if(currentMode==='writing'){
    // 한 번에 이어 읽고, 뒤의 모음이 앞 글자의 모음과 같으면 한 소리로 읽는다.
    const [first,second]=currentChars;
    const a=first.normalize('NFD'), b=second.normalize('NFD');
    const joined=a.length===2 && b.length===2 && b[0]==='ᄋ' && a[1]===b[1];
    speakText(joined?first:currentAnswer,1.05);
    return;
  }
  const rate=ageProfiles[roundAge].rate;
  if(usesSentenceSpeaking()){
    speakText(expectedSpeakingSentence(currentAnswer),1);
    return;
  }
  speakText(currentAnswer,rate,null,!!wordQuizAnswered[wordQuizIndex]);
}

