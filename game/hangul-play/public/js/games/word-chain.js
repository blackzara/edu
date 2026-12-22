/* 끝말잇기 규칙, 최근 낱말, 온라인 보충 조회 및 차례 관리. 종료할 때 조회, 마이크, 타이머를 정리합니다. */
const chainRoundSeconds={5:60,6:45,7:30,8:15};
const chainHistoryKey='ganada.wordChain.recentRounds.v1';
const chainHistoryLimit=5;
let chainPlayedRounds=[];
try{
  const savedRounds=JSON.parse(localStorage.getItem(chainHistoryKey));
  if(Array.isArray(savedRounds)){
    chainPlayedRounds=savedRounds.filter(Array.isArray).map(round=>
      round.filter(word=>typeof word==='string'&&/^[가-힣]{2,20}$/.test(word))
    ).filter(round=>round.length).slice(-chainHistoryLimit);
  }
}catch{}
let chainCurrentWords=[];
let chainRecentWords=new Set();
let chainUsed=new Set();
let chainRequired='';
let chainDeadline=0;
let chainTimer=null;
let chainLookup=null;
let chainWinMode='last';
let chainGoal=50;
let chainCompletedTurns=0;
const chainRules={
  last:'상대가 제한 시간 안에 이어가지 못하면 이겨요.',
  target:'컴퓨터 낱말에 내가 한 번 답하면 1번으로 세어요.',
  practice:'승패 없이 몇 번 이어 갔는지 기록해요.'
};
let chainMic=null;

// 공개 한국어 위키낱말사전 API에서 한국어 명사 항목만 확인한다.
function hasKoreanNounSection(sections){
  let koreanLevel=0;
  for(const section of sections){
    const heading=String(section.line).trim();
    const level=Number(section.level);
    if(heading==='한국어'){
      koreanLevel=level;
    }else if(koreanLevel && level<=koreanLevel){
      koreanLevel=0;
    }else if(koreanLevel && /^명사(?:\s*\d+)?$/.test(heading)){
      return true;
    }
  }
  return false;
}
/*
 * 내장 목록과 한국어기초사전 데이터에 없는 사용자 낱말은 한국어 위키낱말사전 API로 확인한다.
 * 한국어 구역의 명사 항목만 허용하고, 뜻풀이는 외부 문서를 그대로 삽입하지 않고 텍스트를 추출해 표시한다.
 * 낱말 조회는 AbortController와 제한 시간을 사용하며, 항목 없음과 통신 실패는 서로 다른 결과로 처리한다.
 */
async function lookupChainNounEntry(word,controller){
  const url=new URL('https://ko.wiktionary.org/w/api.php');
  url.search=new URLSearchParams({
    action:'parse',page:word,prop:'sections|text',format:'json',formatversion:'2',origin:'*'
  }).toString();
  const timeout=setTimeout(()=>controller.abort(),4000);
  try{
    const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('dictionary request failed');
    const result=await response.json();
    if(result.error?.code==='missingtitle')return false;
    if(!Array.isArray(result.parse?.sections))throw Error('invalid dictionary response');
    return hasKoreanNounSection(result.parse.sections)?
      {meaning:readDictionaryNounMeaning(result.parse.text||''),online:true}:false;
  }finally{
    clearTimeout(timeout);
  }
}
async function fetchChainDictionary(params,signal){
  const url=new URL('https://ko.wiktionary.org/w/api.php');
  url.search=new URLSearchParams({...params,format:'json',formatversion:'2',origin:'*'}).toString();
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('dictionary request failed');
  const result=await response.json();
  if(result.error)throw Error('dictionary API error');
  return result;
}

function readDictionaryNounMeaning(html){
  // 외부 HTML을 화면에 붙이지 않고 뜻풀이의 텍스트만 가져온다.
  const template=document.createElement('template');
  template.innerHTML=html;
  let koreanLevel=0;
  let nounLevel=0;
  for(const node of template.content.querySelectorAll('h2,h3,h4,h5,h6,ol')){
    if(node.tagName==='OL'){
      if(!nounLevel)continue;
      const definition=node.querySelector(':scope > li');
      if(!definition)continue;
      const copy=definition.cloneNode(true);
      copy.querySelectorAll('ol,ul,dl,sup,.reference').forEach(el=>el.remove());
      const meaning=copy.textContent.replace(/\s+/g,' ').trim();
      if(meaning)return meaning.length>200?meaning.slice(0,199)+'…':meaning;
      continue;
    }
    const level=Number(node.tagName[1]);
    const heading=(node.querySelector('.mw-headline')||node).textContent.trim();
    if(nounLevel && level<=nounLevel)nounLevel=0;
    if(koreanLevel && level<=koreanLevel)koreanLevel=0;
    if(heading==='한국어')koreanLevel=level;
    if(koreanLevel && /^명사(?:\s*\d+)?$/.test(heading))nounLevel=level;
  }
  return '';
}

/*
 * 이어갈 내장 후보가 없으면 컴퓨터도 마지막 글자로 시작하는 사전 항목을 검색한다.
 * 접두사 검색 결과를 24개까지 받고 한글 길이, 현재 판 중복, 최근 판 제외 조건을 확인한다. 이어가기 쉬운 후보를 우선해 최대 6개 항목에서 명사와 뜻을 확인한다.
 */
async function findOnlineChainReplies(first,signal){
  const result=await fetchChainDictionary({
    action:'query',list:'prefixsearch',pssearch:first,psnamespace:'0',pslimit:'24'
  },signal);
  const canContinue=word=>Number(hasUnusedChainNoun(word.slice(-1),new Set([...chainUsed,word])));
  const words=(result.query?.prefixsearch||[]).map(item=>item.title?.normalize('NFC'))
    .filter(word=>/^[가-힣]{2,20}$/.test(word||'')&&word.startsWith(first)&&!chainUsed.has(word)&&!chainRecentWords.has(word));
  const candidates=[...new Set(words)].sort((a,b)=>canContinue(b)-canContinue(a)||a.length-b.length).slice(0,6);
  const checked=await Promise.allSettled(candidates.map(async word=>{
    const {parse}=await fetchChainDictionary({action:'parse',page:word,prop:'sections|text'},signal);
    if(!Array.isArray(parse?.sections)||!hasKoreanNounSection(parse.sections))return null;
    return {word,meaning:readDictionaryNounMeaning(parse.text||'')};
  }));
  const entries=checked.filter(result=>result.status==='fulfilled'&&result.value).map(result=>result.value);
  if(!entries.length && checked.some(result=>result.status==='rejected'))throw Error('dictionary entries unavailable');
  return entries;
}

function setChainLookupBusy(busy){
  byId('wordChainAnswer').readOnly=busy;
  byId('wordChainMic').disabled=busy;
}
function cancelChainLookup(){
  byId('wordChainThinking')?.remove();
  if(!chainLookup)return;
  chainLookup.abort();
  chainLookup=null;
  setChainLookupBusy(false);
}

const chainReplyBaseMs=1500;
const chainReplyRandomMs=1000;
// 기본 대기 시간에 무작위 지연을 더하고, 판을 나가면 대기를 취소한다.
function waitForChainReply(signal){
  return new Promise(resolve=>{
    function finish(){
      clearTimeout(timer);
      signal.removeEventListener('abort',finish);
      resolve();
    }
    const timer=setTimeout(finish,chainReplyBaseMs+Math.floor(Math.random()*(chainReplyRandomMs+1)));
    signal.addEventListener('abort',finish,{once:true});
  });
}

function hasUnusedChainNoun(start,used=chainUsed){
  for(const word of chainDictionary.keys()){
    if(word.startsWith(start)&&!used.has(word))return true;
  }
  return false;
}

/*
 * 컴퓨터의 낱말 선택은 후보별로 내장 사전을 최대 8수 앞까지 탐색한다. 각 후보에는 별도 탐색 한도를 둔다.
 * 더 오래 이을 수 있는 후보에 먼저 점수를 주고, 다음 낱말의 가짓수와 시작 난이도 일치 여부를 보조 기준으로 사용한다. 같은 점수면 무작위로 고른다.
 */
function chooseContinuableChainWord(candidates,level){
  const byFirst=new Map();
  for(const word of chainDictionary.keys()){
    if(chainUsed.has(word))continue;
    const first=word[0];
    if(!byFirst.has(first))byFirst.set(first,[]);
    byFirst.get(first).push(word);
  }

  const visited=new Set();
  let budget=0;
  // 플레이어와 게임이 번갈아 잇는 경로를 미리 살펴본다. 같은 낱말은 한 번만 쓴다.
  function continuationDepth(word,remaining,computerTurn=false){
    if(!remaining||budget<=0)return 0;
    budget--;
    let best=0;
    for(const next of byFirst.get(word.slice(-1))||[]){
      const entry=chainDictionary.get(next);
      if(visited.has(next)||(computerTurn&&(chainRecentWords.has(next)||(!entry.meaning&&!entry.online))))continue;
      visited.add(next);
      best=Math.max(best,1+continuationDepth(next,remaining-1,!computerTurn));
      visited.delete(next);
      if(best===remaining||budget<=0)break;
    }
    return best;
  }

  let bestScore=-1;
  let ties=[];
  for(const word of candidates){
    if(chainUsed.has(word)||chainRecentWords.has(word)||!chainDictionary.has(word))continue;
    visited.add(word);
    budget=500;
    const depth=continuationDepth(word,8);
    const choices=(byFirst.get(word.slice(-1))||[]).filter(next=>next!==word).length;
    visited.delete(word);
    // 갈래 수는 최대 5점으로 제한해 한 차례 더 이어지는 것을 먼저 고려한다.
    const score=depth*16+Math.min(choices,5)*2+Number(chainDictionary.get(word).age===level);
    if(score>bestScore){bestScore=score;ties=[]}
    if(score===bestScore)ties.push(word);
  }
  return ties[Math.floor(Math.random()*ties.length)];
}
function rememberChainWord(word){
  if(!chainCurrentWords.length){
    chainPlayedRounds.push(chainCurrentWords);
    chainPlayedRounds=chainPlayedRounds.slice(-chainHistoryLimit);
  }
  chainCurrentWords.push(word);
  chainUsed.add(word);
  try{localStorage.setItem(chainHistoryKey,JSON.stringify(chainPlayedRounds))}catch{}
}
function makeChainTurn(player){
  const tile=document.createElement('li');
  const name=document.createElement('span');
  const bubble=document.createElement('div');
  tile.dataset.player=player;
  name.className='chainSpeaker';
  name.textContent=player==='game'?'컴퓨터':'나';
  bubble.className='chainBubble';
  tile.append(name,bubble);
  return tile;
}

function showChainThinking(){
  const list=byId('wordChainTurns');
  const tile=makeChainTurn('game');
  tile.id='wordChainThinking';
  tile.querySelector('.chainBubble').textContent='생각 중 ...';
  list.appendChild(tile);
  list.scrollTop=list.scrollHeight;
  return tile;
}

function appendChainWord(word,player,pending=null){
  rememberChainWord(word);
  const list=byId('wordChainTurns');
  const tile=pending||makeChainTurn(player);
  const bubble=tile.querySelector('.chainBubble');
  const last=document.createElement('strong');
  tile.removeAttribute('id');
  bubble.textContent=word.slice(0,-1);
  last.textContent=word.slice(-1);
  bubble.appendChild(last);
  const entry=chainDictionary.get(word);
  const hint=entry?.meaning;
  if(hint||entry?.online){
    const meaning=document.createElement('span');
    meaning.className='chainMeaning';
    meaning.textContent=hint||'뜻풀이를 찾지 못했어요.';
    bubble.appendChild(meaning);
  }
  if(!pending)list.appendChild(tile);
  list.scrollTop=list.scrollHeight;
}
function speakChainWord(word){
  const meaning=chainDictionary.get(word)?.meaning;
  speakText(meaning?word+'. '+meaning:word,0.94);
}
function stopChainTimer(){
  cancelChainLookup();
  cancelChainMic();
  clearInterval(chainTimer);
  chainTimer=null;
  chainDeadline=0;
}
function finishWordChain(message){
  stopChainTimer();
  byId('wordChainForm').hidden=true;
  byId('wordChainFeedback').textContent=message;
}
/*
 * 승리하면 입력과 타이머를 종료하고 별명과 ‘승!’ 문구 옆에 적용 중인 도장을 찍는다.
 * 승리 문구와 도장 문구를 연이어 읽는다. 별명이 없으면 ‘나 승!’을 사용한다.
 */
function showChainVictory(message){
  const phrase=childName?childName+' 승!':'나 승!';
  finishWordChain(message+' '+phrase);
  byId('chainVictoryPhrase').textContent=phrase;
  byId('chainVictoryStamp').hidden=false;
  playStampImpact(byId('chainVictorySeal'));
  const stampLabel=activeDesign?.label?.trim() || '참 잘했어요!';
  speakText(phrase+' '+stampLabel,0.94);
}
function renderChainClock(){
  const seconds=Math.max(0,Math.ceil((chainDeadline-Date.now())/1000));
  const clock=byId('wordChainClock');
  clock.textContent=seconds+'초';
  clock.classList.toggle('urgent',seconds<=5);
  if(!seconds)finishWordChain(chainWinMode==='last'?
    '시간이 끝나서 컴퓨터가 이겼어요.':
    '시간이 끝났어요. '+chainCompletedTurns+'번 이었어요.');
}
/*
 * 컴퓨터가 먼저 낱말을 내고, 그 낱말의 끝 글자를 다음 입력의 시작 글자로 지정한다.
 * 난이도에 따라 60·45·30·15초의 제출 기한을 두며, 남은 시간은 시계의 실제 기한과 현재 시간을 비교해 계산한다.
 */
function setChainPrompt(word){
  stopChainTimer();
  chainRequired=word.slice(-1);
  void loadBasicChainNouns(chainRequired);
  byId('wordChainPrompt').textContent='‘'+chainRequired+'’로 시작하는 명사';
  const seconds=chainRoundSeconds[byId('wordChainLevel').value];
  chainDeadline=Date.now()+seconds*1000;
  renderChainClock();
  chainTimer=setInterval(renderChainClock,200);
}
function startWordChain(){
  if(!isWordChainActive())return;
  stopChainTimer();
  stopSpeechAndRecognition();
  const age=Number(byId('wordChainLevel').value);
  chainRecentWords=new Set(chainPlayedRounds.flat());
  chainUsed=new Set();
  chainCurrentWords=[];
  chainCompletedTurns=0;
  byId('chainVictoryStamp').hidden=true;
  byId('chainVictorySeal').hidden=true;
  updateChainProgress();
  const starters=chainNouns.filter(row=>row[2]===age).map(row=>row[0]);
  const starter=chooseContinuableChainWord(starters,age)||
    chooseContinuableChainWord(chainNouns.map(row=>row[0]),age);
  byId('wordChainTurns').replaceChildren();
  byId('wordChainAnswer').value='';
  byId('wordChainFeedback').textContent='';
  byId('wordChainForm').hidden=!starter;
  if(!starter){
    byId('wordChainFeedback').textContent='이어갈 낱말이 없어요.';
    return;
  }
  appendChainWord(starter,'game');
  setChainPrompt(starter);
  speakChainWord(starter);
}
function isWordChainActive(){
  return byId('wordChain').classList.contains('active');
}
function updateWordChainSetup(){
  const mode=byId('wordChainMode').value;
  byId('wordChainGoalLabel').hidden=mode!=='target';
  byId('wordChainRule').textContent=chainRules[mode];
}
function updateChainProgress(){
  const label=chainWinMode==='target'?'목표 '+chainCompletedTurns+' / '+chainGoal:
    (chainWinMode==='last'?'마지막 낱말':'연습')+' · '+chainCompletedTurns+'번 이음';
  byId('wordChainProgress').textContent=label;
}
function openWordChain(){
  byId('wordChainLevel').value=String(childAge);
  updateWordChainSetup();
  byId('wordChainSetup').showModal();
}
function beginWordChain(event){
  event.preventDefault();
  const setup=byId('wordChainSetup');
  if(!setup.open)return;
  chainWinMode=byId('wordChainMode').value;
  chainGoal=Number(byId('wordChainGoal').value);
  setup.close();
  switchScreen(byId('wordChain'));
  startWordChain();
}
function restartWordChainSetup(){
  closeWordChain();
  byId('wordChainLevel').value=String(childAge);
  updateWordChainSetup();
  byId('wordChainSetup').showModal();
}
function closeWordChain(){
  stopChainTimer();
  stopSpeechAndRecognition();
  switchScreen(homeScreen);
  byId('wordChainButton').focus();
}
function showChainMicState(listening){
  const button=byId('wordChainMic');
  button.classList.toggle('listening',listening);
  button.textContent=listening?'⏹️ 듣는 중':'🎤 말하기';
}
function cancelChainMic(){
  if(!chainMic)return;
  const mic=chainMic;
  chainMic=null;
  showChainMicState(false);
  mic.abort();
}
/*
 * 끝말 잇기 마이크는 공통 문제 화면과 별도 인식 객체를 사용한다.
 * 인식된 첫 결과는 키보드 제출과 같은 submitWordChain으로 전달한다. 해당 인식 객체가 이미 교체되거나 취소됐다면 늦게 도착한 결과는 무시한다.
 */
function toggleChainMic(){
  if(!isWordChainActive()||!chainDeadline||chainLookup)return;
  if(Date.now()>=chainDeadline){renderChainClock();return}
  if(chainMic){chainMic.stop();return}
  const feedback=byId('wordChainFeedback');
  if(!SpeechRecognitionAPI){
    feedback.textContent='이 브라우저에서는 아래 입력칸에 낱말을 써 주세요.';
    return;
  }

  stopSpeechAndRecognition();
  const mic=new SpeechRecognitionAPI();
  chainMic=mic;
  mic.lang='ko-KR';
  mic.interimResults=false;
  mic.onresult=event=>{
    if(chainMic!==mic)return;
    chainMic=null;
    showChainMicState(false);
    const heard=event.results[0]?.[0]?.transcript||'';
    void submitWordChain(null,normalizeSpeech(heard));
  };
  mic.onerror=event=>{
    if(chainMic!==mic)return;
    chainMic=null;
    showChainMicState(false);
    feedback.textContent=event.error==='not-allowed'?
      '마이크 권한을 허용하거나 아래 입력칸에 써 주세요.':'말소리를 인식하지 못했어요.';
  };
  mic.onend=()=>{
    if(chainMic!==mic)return;
    chainMic=null;
    showChainMicState(false);
    feedback.textContent='말소리를 인식하지 못했어요.';
  };
  try{
    mic.start();
    byId('wordChainAnswer').value='';
    showChainMicState(true);
    feedback.textContent='낱말을 말해 보세요.';
  }catch{
    chainMic=null;
    showChainMicState(false);
    feedback.textContent='마이크를 켜지 못했어요. 아래 입력칸에 낱말을 써 주세요.';
  }
}
/*
 * 끝말 잇기 한 차례 처리. 한글 2~20음절, 요구된 첫 글자, 이번 판 중복 여부와 명사 여부를 확인한 다음 채팅 기록에 추가한다.
 * 사용자의 사전 확인 중에는 기한을 계속 적용한다. 컴퓨터가 생각하는 동안에는 타이머를 멈추고, 답을 내면 새 제한 시간을 시작한다.
 * 목표 횟수는 사용자의 유효한 응답마다 한 번 센다. 마지막 낱말 방식의 승리, 목표 달성, 연습 종료는 각각 해당 규칙에 맞춰 결정한다.
 */
async function submitWordChain(event,spokenWord){
  event?.preventDefault();
  if(!isWordChainActive()||byId('wordChainForm').hidden||!chainDeadline||chainLookup)return;
  if(Date.now()>=chainDeadline){
    renderChainClock();
    return;
  }
  const input=byId('wordChainAnswer');
  const feedback=byId('wordChainFeedback');
  const typed=spokenWord===undefined;
  const word=(typed?input.value:spokenWord).trim().normalize('NFC');
  input.value=word;
  if(typed)cancelChainMic();
  if(!/^[가-힣]{2,20}$/.test(word)){
    feedback.textContent='한글 두 글자 이상의 명사를 써 보세요.';
    if(typed)input.select();
    return;
  }
  if(!word.startsWith(chainRequired)){
    feedback.textContent='‘'+chainRequired+'’로 시작하는 낱말을 써 보세요.';
    if(typed)input.select();
    return;
  }
  if(chainUsed.has(word)){
    feedback.textContent='이번 판에 이미 나온 낱말이에요.';
    if(typed)input.select();
    return;
  }
  if(!chainDictionary.has(word)){
    const lookup=new AbortController();
    chainLookup=lookup;
    setChainLookupBusy(true);
    feedback.textContent='사전에서 명사인지 확인 중이에요.';
    let entry=null;
    try{
      const basic=await loadBasicChainNouns(word[0]);
      if(chainLookup!==lookup)return;
      entry=basic?.entries.get(word)??await lookupChainNounEntry(word,lookup);
    }catch{
      // 통신 오류는 명사 여부와 구분한다.
    }
    if(chainLookup!==lookup)return;
    chainLookup=null;
    setChainLookupBusy(false);
    if(!isWordChainActive())return;
    if(Date.now()>=chainDeadline){
      renderChainClock();
      return;
    }
    if(!entry){
      feedback.textContent=entry===null?'사전에 연결하지 못했어요. 다른 낱말을 써 보세요.':
        '사전에서 한국어 명사로 확인되지 않았어요.';
      if(typed)input.focus();
      if(typed)input.select();
      return;
    }
    chainDictionary.set(word,entry);
  }
  appendChainWord(word,'child');
  input.value='';
  chainCompletedTurns++;
  updateChainProgress();
  if(chainWinMode==='target' && chainCompletedTurns>=chainGoal){
    showChainVictory(chainGoal+'번 이었어요. 목표 달성!');
    return;
  }
  stopChainTimer();
  const lookup=new AbortController();
  chainLookup=lookup;
  setChainLookupBusy(true);
  byId('wordChainClock').textContent='—';
  byId('wordChainClock').classList.remove('urgent');
  const thinking=showChainThinking();
  feedback.textContent='';
  const ready=waitForChainReply(lookup.signal);

  const first=word.slice(-1);
  const level=Number(byId('wordChainLevel').value);
  const replies=[...chainDictionary].filter(([candidate,entry])=>
    candidate.startsWith(first)&&(entry.meaning||entry.online)).map(([candidate])=>candidate);
  let reply=chooseContinuableChainWord(replies,level);
  let entries=null;
  if(!reply){
    const basic=await loadBasicChainNouns(first);
    if(chainLookup!==lookup)return;
    reply=chooseBasicChainReply(basic,first,level);
  }
  if(!reply){
    const timeout=setTimeout(()=>lookup.abort(),6500);
    try{
      entries=await findOnlineChainReplies(first,lookup.signal);
    }catch{
      // 연결 오류와 사전 검색 결과가 없는 경우를 구분한다.
    }finally{
      clearTimeout(timeout);
    }
  }

  await ready;
  if(chainLookup!==lookup||!isWordChainActive())return;
  if(entries){
    for(const {word,meaning} of entries)chainDictionary.set(word,{meaning,online:true});
    const withMeaning=entries.filter(entry=>entry.meaning);
    reply=chooseContinuableChainWord((withMeaning.length?withMeaning:entries).map(entry=>entry.word),level);
  }
  if(!reply){
    if(!entries){
      finishWordChain('사전에 연결하지 못했어요. '+chainCompletedTurns+'번 이었어요.');
    }else if(chainWinMode==='last'){
      showChainVictory('컴퓨터가 이어갈 낱말을 찾지 못했어요.');
    }else{
      finishWordChain('이어갈 낱말을 찾지 못했어요. '+chainCompletedTurns+'번 이었어요.');
    }
    return;
  }
  appendChainWord(reply,'game',thinking);
  feedback.textContent='';
  setChainPrompt(reply);
  speakChainWord(reply);
  if(typed)input.focus();
}

