/* 문제 순서, 프로필, 기본 난이도와 문제 수. 현재 회차와 다음 회차에 적용되는 값을 구분합니다. */
function toggleOrder(){
  stopSpeechAndRecognition();
  clearTimersAndTracking();
  order = 1-order;
  saveBooks();
  loadQuestion();
}
function updateOrder(){
  const label = order ? '섞기' : '순서대로';
  const path = order ? 'M2 5h3c6 0 8 14 13 14h4m-4-4 4 4-4 4M2 19h3q3 0 5-4m4-7q2-3 4-3h4m-4-4 4 4-4 4' : 'M2 5h2m4 0h14M2 12h2m4 0h14M2 19h2m4 0h14';
  orderBtn.setAttribute('aria-pressed',String(!!order));
  orderBtn.setAttribute('aria-label',label+' · '+(order?'순서대로':'섞기')+' 전환');
  orderBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="${path}"/></svg>`;
}
// 각 회차는 지정한 문제 수만큼 출제한다. 순환 경계에서도 한 회 안의 글자는 중복하지 않는다.
function prepareBatch(b,mode){
  b.limit=quizLimit;
  const end=b.offset+2*b.limit;
  if(end<=140){b.next=null;return}
  if(!mode){b.next=[...writingLetters];return}
  const used=new Set(b.letters.slice(b.offset));
  const deck=newBook(true).letters;
  const head=deck.filter(c=>!used.has(c)).slice(0,end-140);
  b.next=head.concat(deck.filter(c=>!head.includes(c)));
}
/*
 * 프로필은 이 브라우저에 별도 저장한다. 별명은 공백을 정리해 최대 16자로 저장하고, 실제 나이는 0~120세 중 하나로 저장한다.
 * 두 항목이 모두 있으면 초기 안내를 건너뛴다. 둘 다 비어 있으면 별명부터 입력받아 항목별로 저장한다. 별명은 끝말 잇기 승리 문구에도 사용한다.
 */
const childNameKey='ganada.childName.v1';
const playerAgeKey='ganada.playerAge.v1';
let childName='';
let playerAge=null;
function parsePlayerAge(value){
  if(typeof value!=='string'||!/^\d{1,3}$/.test(value))return null;
  const age=Number(value);
  return age<=120?age:null;
}
try{playerAge=parsePlayerAge(localStorage.getItem(playerAgeKey))}catch{}
function savePlayerAge(value){
  const age=parsePlayerAge(value);
  if(age===null)return false;
  playerAge=age;
  try{localStorage.setItem(playerAgeKey,String(age))}
  catch{byId('sealMessage').textContent='나이는 이번 접속에서만 사용돼요.'}
  syncLimit();
  return true;
}
function fillPlayerAgeOptions(select){
  select.add(new Option('선택해 주세요','',true,true));
  select.options[0].disabled=true;
  for(let age=0;age<=120;age++)select.add(new Option(age+'세',age));
}
fillPlayerAgeOptions(byId('playerAge'));
fillPlayerAgeOptions(byId('profileAge'));
function cleanChildName(value){
  return value.normalize('NFC').trim().replace(/\s+/g,' ').slice(0,16);
}
try{childName=cleanChildName(localStorage.getItem(childNameKey)||'')}catch{}
function saveChildName(value){
  childName=cleanChildName(value);
  try{localStorage.setItem(childNameKey,childName)}
  catch{byId('sealMessage').textContent='별명은 이번 접속에서만 사용돼요.'}
}

function showProfileAgeStep(){
  byId('profileNickname').disabled=true;
  byId('profileNicknameStep').hidden=true;
  byId('profileAgeStep').hidden=false;
  byId('profileAge').disabled=false;
  byId('profileSetupTitle').textContent='나이를 알려주세요!';
  byId('profileNext').textContent='완료';
}

function advanceProfileSetup(event){
  event.preventDefault();
  const nickname=byId('profileNickname');
  const ageField=byId('profileAge');
  if(ageField.disabled){
    if(!cleanChildName(nickname.value)){nickname.focus();return}
    saveChildName(nickname.value);
    if(playerAge===null){
      showProfileAgeStep();
      ageField.focus();
      return;
    }
  }else if(!savePlayerAge(ageField.value)){
    return;
  }
  byId('profileSetup').close();
}

/*
 * 도장 한 개에 필요한 문제 수는 기본 난이도의 출제 가능 낱말 수와 70 중 작은 값까지만 선택할 수 있다.
 * 진행 중인 낱말 회차는 처음 뽑힌 배열을 이어 풀며, 새로 구성하는 회차에는 현재 문제 수를 적용한다.
 */
function syncLimit(){
  const select=byId('quizLimit');
  const max=Math.min(70,agePools[childAge].length);
  quizLimit=Math.min(quizLimit,max);
  if(select.options.length!==max){
    select.replaceChildren(...Array.from({length:max},(_,i)=>new Option((i+1)+'문제',i+1)));
  }
  select.value=String(quizLimit);
  byId('defaultDifficulty').value=String(childAge);
  const pending=wordQuizSet.length&&!wordQuizAnswered.every(Boolean)&&
    wordQuizSet.length!==quizLimit;
  byId('limitHint').textContent=quizLimit+'문제를 맞히면 도장 1개'+
    (pending?' · 진행 중인 회차가 끝나면 새 설정이 적용돼요.':'');
}
/*
 * 초기화는 확인을 받은 뒤 보고 있는 달의 도장 개수와 도안, 과일판을 지운다. 난이도·문제 수·판 설정과 난이도별 낱말 회차도 기본 상태로 되돌린다.
 * 다른 달의 기록과 별명·실제 나이·내 도장 목록·홈 메뉴 순서·끝말 잇기 최근 기록은 이 초기화의 삭제 대상에 포함되지 않는다.
 */
function resetSettings(){
  const id=monthId(month);
  const label=month.getFullYear()+'년 '+(month.getMonth()+1)+'월';
  if(!confirm(label+'에 받은 도장과 칭찬보드를 지우고 설정과 진행 중인 놀이를 초기화할까요?'))return;

  delete monthBoards[id];
  for(const records of [historyDays,calendarMarks]){
    for(const date of Object.keys(records)){
      if(date.startsWith(id+'-'))delete records[date];
    }
  }
  childAge=defaultSettings.age;
  quizLimit=defaultSettings.quizLimit;
  boardKind=defaultSettings.boardKind;
  boardSize=defaultSettings.boardSize;
  preferredFruit=null;
  boardPage=-1;
  roundKind='listening';
  wordRoundsByKind={listening:{},puzzle:{}};
  restoreWords(null);
  byId('sealMessage').textContent='설정과 '+label+' 도장 기록을 초기화했어요.';
  rememberBoard();
  saveBooks();
  changeMonth();
}
function setDefaultDifficulty(value){
  const difficulty=Number(value);
  if(!isAge(difficulty))return;
  childAge=difficulty;
  syncLimit();
  saveBooks();
}
function setQuizLimit(el){
  const n=Number(el.value);
  if(validLimit(n)){
    quizLimit=n;
    books.forEach((b,m)=>{if(!b.done.length&&b.partial==null){b.pos=0;prepareBatch(b,m)}});
    saveBooks();
  }
  syncLimit();
}
let groupSlots=[];
function moveToUnsolved(b,step){
  const groups=Array.from({length:b.limit},(_,i)=>[2*i,2*i+1]);
  let i=groups.findIndex(g=>g.includes(b.pos));
  for(let n=0;n<groups.length;n++){
    i=(i+step+groups.length)%groups.length;
    const g=groups[i];
    if(g.some(p=>!b.done.includes(p))){
      groupSlots=g;
      b.pos=g.find(p=>!b.done.includes(p));
      return;
    }
    if(!step)step=1;
  }
}
