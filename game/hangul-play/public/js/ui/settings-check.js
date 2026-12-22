/* 설정 진입 문제와 화면 전환. 정답 확인 후에만 설정 입력 필드를 채웁니다. */
let month;
let settingsCheckAnswer=null;

/*
 * 설정에 들어가기 전에 사칙연산 문제를 무작위로 하나 만든다. 뺄셈은 음수 결과가 나오지 않게 순서를 정하고, 나눗셈은 나누어떨어지게 구성한다.
 * 곱셈은 한 자리 수를 적어도 하나 포함한다. 팝업을 닫은 뒤 정답일 때만 설정 화면으로 전환한다.
 */
function makeSettingsQuestion(){
  const randomInteger=(min,max)=>min+Math.floor(Math.random()*(max-min+1));
  const operator=['+','−','×','÷'][randomInteger(0,3)];
  if(operator==='÷'){
    const divisor=randomInteger(2,12);
    const quotient=randomInteger(2,Math.floor(99/divisor));
    return {text:`${divisor*quotient} ÷ ${divisor} = ?`,answer:quotient};
  }

  let left=randomInteger(2,99);
  let right=randomInteger(2,operator==='×'&&left>=10?9:99);
  if(operator==='×'&&Math.random()<.5)[left,right]=[right,left];
  if(operator==='−' && left<right)[left,right]=[right,left];
  const answer=operator==='+' ? left+right : operator==='−' ? left-right : left*right;
  return {text:`${left} ${operator} ${right} = ?`,answer};
}

function openSettingsCheck(){
  const question=makeSettingsQuestion();
  settingsCheckAnswer=question.answer;
  byId('settingsCheckQuestion').textContent=question.text;
  byId('settingsCheckAnswer').value='';
  byId('settingsCheck').showModal();
}

function closeSettings(){
  settingsCheckAnswer=null;
  switchScreen(homeScreen);
  byId('homeSettingsBtn').focus({preventScroll:true});
}

function checkSettingsAnswer(event){
  event.preventDefault();
  const dialog=byId('settingsCheck');
  if(!dialog.open||settingsCheckAnswer===null)return;
  const value=byId('settingsCheckAnswer').value.trim();
  const correct=/^[0-9]{1,4}$/.test(value)&&Number(value)===settingsCheckAnswer;
  settingsCheckAnswer=null;
  dialog.close();
  if(!correct)return;

  byId('childName').value=childName;
  byId('playerAge').value=playerAge===null?'':String(playerAge);
  byId('sealMessage').textContent='';
  byId('boardSizeHint').textContent='10개부터 100개까지 입력할 수 있어요.';
  const now=new Date();
  boardPage=-1;
  month=new Date(now.getFullYear(),now.getMonth(),1);
  changeMonth();
  switchScreen(byId('settingsScreen'));
  byId('settingsTitle').focus();
}

