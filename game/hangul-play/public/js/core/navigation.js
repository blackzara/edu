/* 화면 전환과 입력, 타이머, 음성 정리. 홈 복귀 시 각 놀이별 종료 처리를 호출합니다. */
let lastSeqStep = 0; // 1: 다음, -1: 이전
let isListening = false;
let autoCheckTimers = new Map();
let lastCheckedBySlot = new Map();
let wordAdvanceTimer = null;
let jamoAdvanceTimer = null;

/*
 * 화면 요소의 active 클래스로 홈, 공통 문제 화면, 낱말 연결, 끝말 잇기를 전환한다.
 * 홈으로 돌아갈 때 각 놀이의 종료 함수가 타이머, 음성 재생과 인식, 드래그 상태를 정리한다.
 */
function switchScreen(targetScreen) {
  [homeScreen, gameScreen, byId('pairGame'), byId('wordChain'), byId('settingsScreen')].forEach(el => {
    el.classList.remove('active');
  });
  targetScreen.classList.add('active');
  window.scrollTo(0, 0);
}

function randomFrom(arr, excludeWord = '') {
  if (!arr || arr.length === 0) return null;
  if (arr.length === 1) return arr[0];
  let pick = arr[Math.floor(Math.random() * arr.length)];
  let guard = 0;
  while ((typeof pick === 'string' ? pick : pick.word) === excludeWord && guard < 15) {
    pick = arr[Math.floor(Math.random() * arr.length)];
    guard++;
  }
  return pick;
}

function resetStatus(msg = '') {
  statusEl.innerHTML = msg;
  statusEl.className = '';
}

let batchPending=false;
function clearTimersAndTracking() {
  batchPending=false;
  autoCheckTimers.forEach(t => clearTimeout(t));
  autoCheckTimers.clear();
  lastCheckedBySlot.clear();
}

function stopSpeechAndRecognition() {
  speechVersion++;
  byId('correctStampEffect').hidden=true;
  if (jamoAdvanceTimer) {
    clearTimeout(jamoAdvanceTimer);
    jamoAdvanceTimer = null;
  }
  if (wordAdvanceTimer) {
    clearTimeout(wordAdvanceTimer);
    wordAdvanceTimer = null;
  }
  if ('speechSynthesis' in window) {
    speechSynthesis.cancel();
  }
  if (isListening) {
    setListeningUI(false);
    try { recognition.stop(); } catch (_) {}
  }
}

