/* 공통 화면 요소, 모바일 키보드 높이, 회차 상태. 화면 마크업을 만든 뒤 실행하며 다른 스크립트와 이름을 공유합니다. */
const homeScreen = document.getElementById('homeScreen');
const gameScreen = document.getElementById('gameScreen');
const gameTitle = document.getElementById('gameTitle');
const badgeInfo = document.getElementById('badgeInfo');
const imageArea = document.getElementById('imageArea');
const jamoDisplay = document.getElementById('jamoDisplay');
const charInputsRow = document.getElementById('charInputsRow');
const statusEl = document.getElementById('status');
const micBtn = document.getElementById('micBtn');
const voiceWave = document.getElementById('voiceWave');

// 삼성 키보드(손글씨 입력 영역 포함)가 열리면 줄어든 실제 표시 높이에 맞춰 게임 화면 조정
/*
 * 모바일 키보드가 열린 뒤 실제로 보이는 높이를 visualViewport에서 얻어 CSS에 전달한다.
 * visualViewport가 없는 환경은 innerHeight를 사용한다. 화면 높이와 키보드 가시 영역에 맞춰 문제와 편집기의 크기를 조정한다.
 */
function updateAppViewportHeight() {
  const height = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  const editor=document.getElementById('designer');
  document.documentElement.style.setProperty('--seal-top', (window.visualViewport?.offsetTop||0)+'px');
  editor.classList.toggle('compact',height<290 || (height<480 && window.innerHeight>height+100));
  document.documentElement.style.setProperty('--app-height', `${Math.round(height)}px`);
}
updateAppViewportHeight();
window.addEventListener('resize', updateAppViewportHeight);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateAppViewportHeight);
  window.visualViewport.addEventListener('scroll', updateAppViewportHeight);
}

let currentMode = null;
/*
 * 공통 문제 화면의 입력 방식. write는 기기의 한글 입력창, voice는 마이크 전용, tiles는 글자 카드 전용이다.
 * 쓰기와 말하기는 난이도별 진도를 공유하고, 출제 기준이 다른 퍼즐은 독립된 회차를 유지한다.
 */
let wordPlayStyle='write';
const wordPlayTitles={write:'듣고 쓰기 놀이',voice:'듣고 말하기 놀이',tiles:'낱말 퍼즐 놀이'};
const wordPlayIcons={write:'<span aria-hidden="true">✍️</span>',voice:'<span aria-hidden="true">🗣️</span>',tiles:'🧩'};
let wordTileDrag=null;
let currentAnswer = '';
let currentChars = [];
let currentCharIndex = 0;
// 각 방식의 140글자 순서와 정답을 따로 보존한다.
const orderBtn = document.getElementById('orderBtn');
const reward = document.getElementById('reward');
const storageKey = 'ganada.practice.51';
let wordQuizSet = [];
let wordQuizIndex = 0;
let wordQuizScore = 0;
let wordQuizAnswered = [];
