/* 칭찬 기록의 월 선택과 날짜별 도장 표시. 월 이동은 저장된 원본 도안을 변경하지 않습니다. */
/*
 * 칭찬 기록을 이번 달 기준으로 열고, 올해 기록이 없으면 가장 최근 기록이 있는 월을 선택한다.
 * 연도와 월의 목록은 각 콤보 바로 아래에 열린다. 값을 선택하면 changeMonth로 열린 기록 화면의 년월과 내용만 갱신한다.
 * 연도 선택에는 도장이 기록된 해만 나오고, 월은 1월부터 12월까지 제공한다. 날짜의 도장 설명은 접근성 이름으로 제공한다.
 * changeMonth는 요일별 빈칸과 날짜를 계산하고 하루에 도장이 여러 개면 개수를 붙인다. 과일판은 현재 판 번호와 실제 생성된 전체 판 수를 표시한다.
 */
function openCalendar(){
  byId('calendar').scrollTop=0;
  boardPage=-1;
  const now=new Date();
  month=new Date(now.getFullYear(),now.getMonth(),1);
  prepareRecordDatePickers(now);
  changeMonth();
  byId('calendar').showModal();
}
function prepareRecordDatePickers(now){
  const recordedDates=Object.entries(historyDays)
    .filter(([,counts])=>counts.some(count=>count>0))
    .map(([date])=>date).sort();
  const years=[...new Set(recordedDates.map(date=>Number(date.slice(0,4))))];
  const months=Array.from({length:12},(_,index)=>index+1);
  byId('recordYearPicker').hidden=!years.length;
  byId('recordYearEmpty').hidden=years.length>0;
  if(years.length&&!years.includes(now.getFullYear())){
    const [year,lastMonth]=recordedDates.at(-1).split('-').map(Number);
    month=new Date(year,lastMonth-1,1);
  }

  for(const [part,values,suffix] of [['Year',years,'년'],['Month',months,'월']]){
    const picker=byId('record'+part+'Picker');
    picker.open=false;
    const options=values.map(value=>{
      const button=document.createElement('button');
      button.type='button';
      button.value=String(value);
      button.textContent=value+suffix;
      button.addEventListener('click',()=>{
        if(part==='Year')month.setFullYear(value);
        else month.setMonth(value-1);
        boardPage=-1;
        changeMonth();
        picker.open=false;
        picker.querySelector('summary').focus();
      });
      return button;
    });
    byId('record'+part+'Options').replaceChildren(...options);
  }
}

const calendarDialog=byId('calendar');
for(const picker of calendarDialog.querySelectorAll('.recordDatePicker')){
  picker.addEventListener('toggle',()=>{
    if(!picker.open)return;
    const list=picker.querySelector('.recordDateOptions');
    const selected=list.querySelector('[aria-pressed="true"]');
    if(selected&&selected.offsetTop+selected.offsetHeight>list.scrollTop+list.clientHeight){
      list.scrollTop=selected.offsetTop+selected.offsetHeight-list.clientHeight;
    }
    if(selected&&selected.offsetTop<list.scrollTop)list.scrollTop=selected.offsetTop;
  });
}
calendarDialog.addEventListener('click',event=>{
  const picker=calendarDialog.querySelector('.recordDatePicker[open]');
  if(picker&&!picker.contains(event.target))picker.open=false;
});
calendarDialog.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  const picker=calendarDialog.querySelector('.recordDatePicker[open]');
  if(!picker)return;
  event.preventDefault();
  picker.open=false;
  picker.querySelector('summary').focus();
});

// 연도 목록은 기록이 있는 해만 유지하고, 화살표는 기록 여부와 관계없이 한 달씩 이동한다.
function moveRecordMonth(step){
  month.setMonth(month.getMonth()+step);
  boardPage=-1;
  changeMonth();
}

function changeMonth(){
  syncLimit();
  const y=month.getFullYear(),m=month.getMonth(),today=dayKey(new Date());
  byId('recordYearEmpty').textContent=y+'년';
  for(const [part,selected,suffix] of [['Year',y,'년'],['Month',m+1,'월']]){
    byId('record'+part+'Label').textContent=selected+suffix;
    for(const option of byId('record'+part+'Options').children){
      option.setAttribute('aria-pressed',String(Number(option.value)===selected));
    }
  }
  let grid=Array.from('일월화수목금토',c=>'<b>'+c+'</b>').join('')+'<i></i>'.repeat(month.getDay());
  const marks=(monthBoards[monthId(month)]||[]).flatMap(p=>p.marks);
  let offset=0;
  for(let d=1;d<=new Date(y,m+1,0).getDate();d++){
    const key=dayKey(new Date(y,m,d)),[a,b,w=0]=historyDays[key]||[0,0];
    const total=a+b+w;
    const dayDesign=marks[offset]||calendarMarks[key]?.[0];
    const dayStamp=dayDesign?makeSeal(dayDesign):stamp;
    offset+=total;
    const desc=d+'일 '+(a+b?'가나다 놀이 '+(a+b)+'개, ':'')+'낱말 놀이 '+w+'개';
    grid+=`<div class="${key===today?'today':''}" aria-label="${desc}">${d}<span>${total?dayStamp:''}${total>1?total:''}</span></div>`;
  }
  byId('dates').innerHTML=grid;
  showBoard();
  const storageStatus=byId('storageStatus');
  storageStatus.hidden=storageOK;
  storageStatus.textContent=storageOK?'':'자동 저장이 꺼져 있어요. 닫기 전에 기록을 저장해 주세요.';
}
