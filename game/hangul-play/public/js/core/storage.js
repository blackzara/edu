/* 회차 검증, 도장 저장소 연결과 자동 저장. 기존 키와 백업 형식은 validState, snapshot, exportRecord를 함께 확인합니다. */
/*
 * 회차 복원의 조건. 낱말은 불러온 그림 낱말 목록에 있어야 하고 문제 배열 및 순서에 중복이 없어야 한다.
 * 현재 인덱스, 문제별 정답 여부, 부분 입력 글자 수와 예문 번호는 해당 배열의 길이와 범위를 기준으로 검증한다.
 * wordState는 이 구조를 만들고 restoreWords는 낱말 이름을 다시 사전 항목으로 연결한다.
 */
function validQuiz(q){
  if(q==null)return true;
  const n=q.words?.length;
  return Array.isArray(q.words)&&validLimit(n)&&new Set(q.words).size===n&&q.words.every(w=>directory.has(w))&&
    Number.isInteger(q.index)&&q.index>=0&&q.index<n&&Array.isArray(q.answered)&&q.answered.length===n&&q.answered.every(v=>typeof v==='boolean')&&
    Array.isArray(q.route)&&q.route.length===n&&new Set(q.route).size===n&&q.route.every(i=>Number.isInteger(i)&&i>=0&&i<n)&&
    (q.sentenceChoices===undefined || (Array.isArray(q.sentenceChoices)&&q.sentenceChoices.length===n&&
      q.sentenceChoices.every(i=>Number.isInteger(i)&&i>=0&&i<examplesPerWord)))&&
    Array.isArray(q.partial)&&q.partial.length===n&&q.partial.every((v,i)=>Number.isInteger(v)&&v>=0&&v<q.words[i].replace(/\s/g,'').length);
}
function wordState(){
  return wordQuizSet.length?{words:wordQuizSet.map(w=>w.word),index:wordQuizIndex,answered:wordQuizAnswered,route,partial,age:roundAge,sentenceChoices}:null;
}
function restoreWords(q,difficulty=childAge){
  roundAge=isAge(q?.age)?q.age:difficulty;
  // 도장 기록은 유지하고, 해당 놀이의 난이도에 맞지 않는 회차만 새로 출제한다.
  if(q && !q.words.every(word=>fitsAge(word,roundAge,roundKind)))q=null;
  wordQuizSet=q?q.words.map(w=>directory.get(w)):[];
  wordQuizIndex=q?.index||0;wordQuizAnswered=q?.answered||[];
  wordQuizScore=wordQuizAnswered.filter(Boolean).length;
  route=q?.route||[];partial=q?.partial||[];
  sentenceChoices=q?.sentenceChoices||chooseSentenceExamples(wordQuizSet.length);
}
let quizLimit=defaultSettings.quizLimit;
function newBook(random) {
  const letters = [...writingLetters];
  if (random) {
    for (let i = letters.length - 1; i > 0; --i) {
      const j = Math.floor(Math.random() * (i+1));
      [letters[i],letters[j]] = [letters[j],letters[i]];
    }
  }
  return {letters,offset:0,limit:quizLimit,done:[],pos:0,next:null};
}
let books = [newBook(false), newBook(true)];
let order = 0;
let stamp,activeDesign,monthBoards={};
const sealStore=setupDesigner((svg,design)=>{
  stamp=svg;
  activeDesign=design;

  document.getElementById('activeSeal').innerHTML=svg;
});
let historyDays={},calendarMarks={}, storageOK=true;
const byId=id=>document.getElementById(id);
const validLimit=n=>Number.isInteger(n)&&n>=1&&n<=70;
function bookOK(b,m,x){
  const modern=x.format===67;
  const size=modern?2*b.limit:(x.roundSize===20?20:10);
  const deck=a=>Array.isArray(a)&&a.length===140&&new Set(a).size===140&&a.every((c,i)=>m?writingLetters.includes(c):c===writingLetters[i]);
  if(!deck(b.letters))return false;
  if(modern){
    if(!validLimit(b.limit)||!Number.isInteger(b.offset)||b.offset<0||b.offset>=140||b.offset%2!==0)return false;
    const extra=b.offset+size-140;
    if(extra>0 && (!deck(b.next)||new Set(b.letters.slice(b.offset).concat(b.next.slice(0,extra))).size!==size))return false;
  }else if(!Number.isInteger(b.round)||b.round<0||b.round>=140/size)return false;
  return Number.isInteger(b.pos)&&b.pos>=0&&b.pos<size&&Array.isArray(b.done)&&new Set(b.done).size===b.done.length&&b.done.every(n=>Number.isInteger(n)&&n>=0&&n<size);
}
/*
 * 자동 저장과 수동 가져오기가 공유하는 기록 검사다. 회차, 도장 목록, 날짜별 개수, 월별 과일판의 구조와 개수 일치를 확인한다.
 * 예전 형식은 useState가 현재 내부 구조로 변환한다. 복원한 문제 묶음이 현재 난이도 규칙을 통과하지 못하면 그 묶음을 비워 다음 진입 때 새로 출제한다.
 */
function validWordRounds(rounds){
  return rounds===undefined || (rounds && typeof rounds==='object'&&!Array.isArray(rounds)&&
    Object.entries(rounds).every(([level,round])=>isAge(Number(level))&&round?.age===Number(level)&&validQuiz(round)));
}
function validState(x){
  const size=x?.roundSize===20?20:10;
  return x && validQuiz(x.wordQuiz) &&
    validWordRounds(x.wordRounds) && validWordRounds(x.puzzleRounds) &&
    (x.wordQuizKind===undefined || ['listening','puzzle'].includes(x.wordQuizKind)) &&
    (x.seals===undefined || (Array.isArray(x.seals)&&x.seals.every(sealStore.valid))) &&
    (x.calendarMarks===undefined || (x.calendarMarks && typeof x.calendarMarks==='object' && !Array.isArray(x.calendarMarks) &&
      Object.entries(x.calendarMarks).every(([date,marks])=>Array.isArray(marks)&&marks.every(sealStore.valid)&&Array.isArray(x.historyDays?.[date])&&marks.length===x.historyDays[date].reduce((a,b)=>a+b,0)))) &&
    (!x.boardPrefs || (validSize(x.boardPrefs.size) && ['calendar','grape','apple','orange','berry','pineapple','melon','banana'].includes(x.boardPrefs.kind))) &&
    archiveValid(x.monthBoards,x.historyDays||{}) && [0,1].includes(x.order) && Array.isArray(x.books) && x.books.length===2 &&
    (x.format!==67 || validLimit(x.quizLimit)) && x.books.every((b,m)=>bookOK(b,m,x)) &&
    (!('historyDays' in x)|| (x.historyDays && typeof x.historyDays==='object'&&!Array.isArray(x.historyDays)&&
    Object.entries(x.historyDays).every(([k,v])=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&Array.isArray(v)&&[2,3].includes(v.length)&&v.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000))));
}
function useState(x){
  childAge=isAge(x.childAge)?x.childAge:defaultSettings.age;
  roundKind=x.wordQuizKind||'listening';
  const legacyRounds={...x.wordRounds};
  if(x.wordQuizKind===undefined && x.wordQuiz){
    const age=isAge(x.wordQuiz.age)?x.wordQuiz.age:childAge;
    legacyRounds[age]={...x.wordQuiz,age};
  }
  // 입력 방식이 하나의 회차를 공유하던 기록은 새 분류에서도 각각 이어갈 수 있도록 복사한다.
  wordRoundsByKind={listening:{...x.wordRounds},puzzle:x.puzzleRounds?{...x.puzzleRounds}:structuredClone(legacyRounds)};
  restoreWords(x.wordQuiz);
  calendarMarks=x.calendarMarks||{};monthBoards=x.monthBoards||{};books=x.books;order=x.order;historyDays=x.historyDays||{};
  // 이전 10글자 단위의 진도를 두 묶음씩 합쳐 기존 도장과 섞기 순서를 유지한다.
  quizLimit=x.format===67?x.quizLimit:10;
  if(x.format===67)return;
  if(x.roundSize!==20) for(const b of books){
    if(b.round%2){
      b.done=Array.from({length:10},(_,i)=>i).concat(b.done.map(i=>i+10));
      b.pos+=10;
    }
    b.round=Math.floor(b.round/2);
  }
  for(const b of books){b.offset=b.round*20;b.limit=10;b.next=null;delete b.round}
}
function completedPairs(b){
  return b.done.filter(i=>i%2===0 && b.done.includes(i+1)).length;
}
/*
 * 진도 자동 저장의 기준 데이터. 출제 낱말 배열, 현재 문제, 정답 여부, 방문 순서, 일부 맞힌 글자 수와 예문 번호를 난이도별로 보관한다.
 * 도장 개수와 월별 판 및 도안 기록도 포함한다. 날짜는 접속 기기의 현지 날짜를 사용한다.
 * 프로필, 편집 가능한 내 도장, 칭찬보드 설정, 홈 메뉴 순서와 표시 여부, 끝말 잇기 최근 기록은 각각 별도 localStorage 키를 사용한다.
 */
function snapshot(){
  const wordQuiz=wordState();
  const wordRounds={...wordRoundsByKind.listening};
  const puzzleRounds={...wordRoundsByKind.puzzle};
  const activeRounds=roundKind==='puzzle'?puzzleRounds:wordRounds;
  if(wordQuiz)activeRounds[roundAge]=wordQuiz;
  else delete activeRounds[roundAge];
  return JSON.stringify({format:67,quizLimit,childAge,order,books,wordQuiz,wordQuizKind:roundKind,wordRounds,puzzleRounds,historyDays,monthBoards,calendarMarks});
}
function storageNotice(ok){
  storageOK=ok;
  byId('saveNote').textContent=ok?'':'자동 저장이 어려워요. 설정에서 기록을 저장해 주세요.';
}
function loadSavedBooks(){
  try {
    const raw=localStorage.getItem(storageKey) || localStorage.getItem('ganada.practice.31');
    if(raw){const saved=JSON.parse(raw);if(validState(saved))useState(saved);else storageNotice(false)}
  } catch {storageNotice(false)}
}
function saveBooks(){
  try {localStorage.setItem(storageKey,snapshot());storageNotice(true)}catch{storageNotice(false)}
}
function dayKey(d){
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
/*
 * 회차 완료 도장 한 개를 오늘 날짜에 적립한다. 과일판을 설정한 달에는 마지막 판에 도안을 기록하고, 달력 기록만 쓰면 날짜별 도안 배열에 추가한다.
 * historyDays의 배열은 예전 가나다 순서·섞기와 현재 낱말 문제의 횟수를 보관한다. 호출부가 회차 완료 상태와 함께 saveBooks로 저장한다.
 */
function recordStamp(){
  boardPage=-1;
  const key=dayKey(new Date());
  const id=key.slice(0,7);
  const pages=monthBoards[id] || (preferredFruit?ensureBoards(id,preferredFruit,boardSize):null);
  if(pages)addMark(pages,activeDesign);
  else{
    if(!calendarMarks[key])calendarMarks[key]=Array((historyDays[key]||[]).reduce((a,b)=>a+b,0)).fill(activeDesign);
    calendarMarks[key].push(activeDesign);
  }
  if(!historyDays[key]) historyDays[key]=[0,0];
  const source=currentMode==='word'?2:order;
  historyDays[key][source]=(historyDays[key][source]||0)+1;
}
