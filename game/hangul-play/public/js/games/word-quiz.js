/* 공통 문제 진입과 회차 선택. 듣기, 쓰기, 퍼즐은 같은 문제 화면에서 입력 방식만 전환합니다. */
function goHome() {
  clearWordTileDrag();
  if(reward.open) reward.close();
  stopSpeechAndRecognition();
  clearTimersAndTracking();
  currentMode = null;
  currentAnswer = '';
  currentChars = [];
  currentCharIndex = 0;
  saveBooks();
  jamoDisplay.textContent = '';
  jamoDisplay.classList.remove('active');
  imageArea.innerHTML = '';
  imageArea.classList.remove('has-image');
  charInputsRow.innerHTML = '';
  resetStatus('');
  switchScreen(homeScreen);
}

/*
 * 난이도별 낱말 후보를 섞은 뒤 지정된 수만큼 중복 없이 뽑는다. 해당 난이도의 대표 낱말을 우선해 최대 약 3분의 2를 채우고 나머지는 같은 범위에서 복습한다.
 * 출제 시 저장할 순서와 예문 번호도 정한다. 푼 문제를 제외하고 정해진 순서의 다음 문항으로 간다.
 */
function pickRandomWordBatch(count, age){
  const pool=roundKind==='listening'&&age===7
    ? [...directory.values()].filter(({word})=>fitsAge(word,age,roundKind))
    : [...agePools[age]];
  for(let i=pool.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [pool[i],pool[j]]=[pool[j],pool[i]];
  }
  // 난이도의 핵심 낱말을 먼저 확보하고 나머지는 같은 연령 범위에서 복습한다.
  const isFocus = ({word}) => {
    if(age===6)return [...word].some(finalConsonant);
    if(age===7){
      if(roundKind==='listening'){
        return [...word.replace(/\s/g,'')].some(char=>!simpleFinals.has(finalConsonant(char))||/[ㄲㄸㅃㅆㅉ]/.test(initialConsonant(char)));
      }
      return sentenceClues.has(word) || [...word].filter(finalConsonant).length>=2;
    }
    if(age===8)return pronunciationClues.has(word) || word.length>=4;
    return false;
  };
  const focus=pool.filter(isFocus).slice(0,Math.ceil(count*2/3));
  const chosen=new Set(focus);
  const batch=focus.concat(pool.filter(item=>!chosen.has(item)).slice(0,count-focus.length));
  return batch.sort((a,b)=>pool.indexOf(a)-pool.indexOf(b));
}

function startWordQuiz(difficulty=roundAge) {
  roundAge=difficulty;
  wordQuizSet = pickRandomWordBatch(quizLimit,roundAge);
  wordQuizIndex = 0;
  wordQuizScore = 0;
  wordQuizAnswered = new Array(wordQuizSet.length).fill(false);
  partial=wordQuizSet.map(()=>0);
  sentenceChoices=chooseSentenceExamples(wordQuizSet.length);
  route=wordQuizSet.map((_,i)=>i);
  for(let i=route.length-1;i>1;i--){
    const j=1+Math.floor(Math.random()*i);
    [route[i],route[j]]=[route[j],route[i]];
  }
}

function advanceToRandomUnansweredWord() {
  const nextIndex=route.find(i=>!wordQuizAnswered[i]);
  if(nextIndex===undefined)return;
  wordQuizIndex = nextIndex;
  loadQuestion(0);
}

let selectedWordPlayStyle='write';
function openWordPlaySetup(style){
  selectedWordPlayStyle=style;
  byId('wordPlaySetupTitle').textContent=wordPlayTitles[style];
  byId('wordPlayDifficulty').value=String(childAge);
  byId('wordPlaySetup').showModal();
}
function beginWordPlay(event){
  event.preventDefault();
  const level=Number(byId('wordPlayDifficulty').value);
  if(!isAge(level))return;
  byId('wordPlaySetup').close();
  openMode('word',selectedWordPlayStyle,level);
}
/*
 * 낱말 게임의 공통 진입 함수. 쓰기·말하기·퍼즐 종류에 따라 사용 가능한 입력을 바꾸고 선택한 난이도의 미완료 회차를 복원한다.
 * 듣고 쓰기·듣고 말하기는 시작창에서 정한 난이도로 시작하고, 낱말 퍼즐은 설정의 기본 난이도로 바로 시작한다.
 * 예전 회차가 완료됐거나 유효한 묶음이 없으면 새로 출제한다.
 */
function openMode(mode,style='write',difficulty=childAge) {
  if (mode !== 'word') return;
  stopSpeechAndRecognition();
  clearTimersAndTracking();
  currentMode = mode;
  wordPlayStyle=style;
  gameScreen.classList.toggle('voice-only',style==='voice');
  micBtn.hidden=style!=='voice';
  orderBtn.hidden = mode !== 'writing';
  gameScreen.classList.toggle('writing',mode==='writing');
  lastSeqStep = 0;
  const nextKind=style==='tiles'?'puzzle':'listening';
  if(difficulty!==roundAge||nextKind!==roundKind){
    const activeRound=wordState();
    if(activeRound)wordRoundsByKind[roundKind][roundAge]=activeRound;
    roundKind=nextKind;
    restoreWords(wordRoundsByKind[roundKind][difficulty],difficulty);
  }
  const unstarted=!wordQuizScore&&!partial.some(Boolean);
  if(!wordQuizSet.length||wordQuizAnswered.every(Boolean)||(unstarted&&wordQuizSet.length!==quizLimit)){
    startWordQuiz(difficulty);
  }else if(wordQuizAnswered[wordQuizIndex]){
    wordQuizIndex=route.find(i=>!wordQuizAnswered[i]);
  }
  switchScreen(gameScreen);
  loadQuestion(0);
}

/*
 * 정답 그림은 먼저 기본 이모지를 표시하고 OpenMoji SVG가 로딩되면 바꾼다. 이미지 요청에 실패하면 이모지가 남는다.
 * 현재 문제는 우선 로드하고 다음 문제와 인접 문제는 낮은 우선순위로 미리 요청한다.
 */
function makeWordPicture(word,describe=true){
  const card=document.createElement('div');
  card.className='openmojiCard';
  const fallback=document.createElement('div');
  fallback.className='emojiFallback';
  fallback.textContent=word.fallbackEmoji;
  if(describe){
    fallback.setAttribute('role','img');
    fallback.setAttribute('aria-label',word.word);
  }else fallback.setAttribute('aria-hidden','true');

  const image=document.createElement('img');
  image.alt=describe?word.word:'';
  image.hidden=true;
  image.fetchPriority='high';
  image.addEventListener('load',()=>{
    fallback.hidden=true;
    image.hidden=false;
  },{once:true});
  card.append(fallback,image);
  image.src=word.image;
  return card;
}

function showWordImage(word){
  imageArea.replaceChildren(makeWordPicture(word));
  imageArea.classList.add('has-image');
}

const prefetchedWordImages=new Set();
function prefetchUpcomingWordImages(){
  const next=route.find(index=>index!==wordQuizIndex&&!wordQuizAnswered[index]);
  for(const index of [next,wordQuizIndex+1,wordQuizIndex-1]){
    const url=wordQuizSet[index]?.image;
    if(!url||url===wordQuizSet[wordQuizIndex].image||prefetchedWordImages.has(url))continue;
    prefetchedWordImages.add(url);
    const image=new Image();
    image.fetchPriority='low';
    image.src=url;
  }
}

