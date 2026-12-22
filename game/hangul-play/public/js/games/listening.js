/* 말하기 버튼 및 인식 시작, 한국어 답안 정규화. 음성 결과 처리는 speech-events.js가 맡습니다. */
/*
 * 말하기 인식은 기기와 브라우저의 SpeechRecognition 지원 및 마이크 권한에 의존한다.
 * 공통 낱말 모드는 한국어 최종 인식과 최대 3개 후보를 설정한다. 듣기와 마이크가 겹치지 않도록 인식 시작 전에 음성 합성 대기열을 비운다.
 */
const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
const recognition = SpeechRecognitionAPI ? new SpeechRecognitionAPI() : null;

if (recognition) {
  recognition.lang = 'ko-KR';
  recognition.interimResults = false;
  recognition.maxAlternatives = 3;
}

function setListeningUI(listening) {
  isListening = listening;
  if (listening) {
    micBtn.classList.add('listening');
    byId('micIcon').textContent='⏹️';
    byId('micText').textContent='멈춤';
    voiceWave.classList.add('active');
    const instruction=usesSentenceSpeaking()?'🎤 빈칸을 채워 문장 전체를 말해 보세요!':
      currentMode==='writing'?'🎤 두 글자를 함께 말해 보세요!':'🎤 지금 말해보세요!';
    resetStatus(instruction);
  } else {
    micBtn.classList.remove('listening');
    byId('micIcon').textContent='🎤';
    byId('micText').textContent='말하기';
    voiceWave.classList.remove('active');
  }
}

function toggleRecognition() {
  if (currentMode==='word' && wordPlayStyle!=='voice') return;
  if (!currentAnswer || jamoAdvanceTimer || (currentMode==='word' && wordQuizAnswered[wordQuizIndex])) return;
  if (!recognition) {
    statusEl.textContent = '이 브라우저는 음성 인식을 지원하지 않아요. (Chrome 권장)';
    statusEl.className = 'wrong';
    return;
  }
  if (isListening) {
    try { recognition.stop(); } catch (_) {}
    return;
  }
  speechVersion++;
  if ('speechSynthesis' in window) {
    speechSynthesis.cancel();
  }
  try {
    clearTimersAndTracking();
    setListeningUI(true);
    recognition.start();
  } catch (_) {
    setListeningUI(false);
    statusEl.textContent = '마이크를 시작하지 못했어요. 잠시 후 다시 눌러주세요.';
    statusEl.className = 'wrong';
  }
}

function normalizeKoreanInput(text) {
  // 완성형 한글과 한글 자모만 남깁니다. 한자(예: 入), 영문, 숫자 등은 제거합니다.
  return (text || '').replace(/[^\u1100-\u11FF\u3130-\u318F\uA960-\uA97F\uAC00-\uD7A3\uD7B0-\uD7FF\s]/g, '');
}

function normalizeSpeech(text) {
  return normalizeKoreanInput(text)
    .replace(/\s+/g, '')
    .replace(/[.,!?~"'`…]/g, '')
    .trim();
}

function isSingleCharMatch(inputText, targetChar) {
  const cleaned = normalizeSpeech(inputText);
  if (!cleaned || !targetChar) return false;

  if (currentMode === 'writing') return cleaned.normalize('NFC') === targetChar;
  const aliases = jamoAliases[targetChar];
  if (aliases) {
    return aliases.some((alias) => cleaned === alias || cleaned.startsWith(alias));
  }

  return cleaned === normalizeSpeech(targetChar);
}

// 인식 문자열에서 공백과 문장 부호를 제거한다.
function spokenAnswer(text){
  const clean=text.normalize('NFC').replace(/[\s\p{P}]/gu,'');
  // 숫자로 받아쓴 한 글자는 같은 발음으로 비교한다.
  if(currentMode==='writing' && /^[2459]$/.test(clean)){
    return {'2':'이','4':'사','5':'오','9':'구'}[clean];
  }
  return clean;
}

