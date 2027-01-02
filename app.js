
'use strict';

const $ = id => document.getElementById(id);
const STORE = 'dayflow-v1';

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

const parseDate = iso => new Date(`${iso}T12:00:00`);
const toISO = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addDays = (iso,n) => {
  const d = parseDate(iso);
  d.setDate(d.getDate()+n);
  return toISO(d);
};
const fmt = (iso,opts) => new Intl.DateTimeFormat('ko-KR',opts).format(parseDate(iso));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`);

// 데이터 불러오기
function loadData(){
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if(saved && typeof saved === 'object') return saved;
  } catch(e) {
    console.warn('DAYFLOW data could not be read.',e);
  }

  return {
    routines:[
      {id:uid(),name:'물 한 잔 마시기',days:[0,1,2,3,4,5,6]},
      {id:uid(),name:'스트레칭 10분',days:[0,1,2,3,4,5,6]},
      {id:uid(),name:'영어 공부 20분',days:[1,2,3,4,5]},
      {id:uid(),name:'다이어리 작성하기',days:[0,1,2,3,4,5,6]}
    ],
    records:{},
    schedules:[],
    settings:{weekStart:0}
  };
}

let data = loadData();
data.routines ??= [];
data.records ??= {};
data.schedules ??= [];
data.settings ??= {weekStart:0};
data.settings.weekStart = Number(data.settings.weekStart)||0;

data.schedules.forEach(s=>{
  s.id ??= uid();
  s.repeat ??= (s.yearly?'yearly':'none');
  s.type ??= 'other';
});

let selectedDate = todayISO();
let viewMonth = new Date(parseDate(selectedDate).getFullYear(),parseDate(selectedDate).getMonth(),1);
let editingTaskId = null;
let editingEventId = null;
let toastTimer = null;

function save(){
  try {
    localStorage.setItem(STORE,JSON.stringify(data));
  } catch(e) {
    showToast('저장 공간이 부족해요. 데이터를 백업해 주세요.');
  }
}

function showToast(message){
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>el.classList.remove('show'),2300);
}

function activeTasks(date){
  const day = parseDate(date).getDay();
  return data.routines.filter(r=>(r.days||[0,1,2,3,4,5,6]).includes(day));
}

function completedTasks(date){
  const done = data.records[date]||[];
  return activeTasks(date).filter(r=>done.includes(r.id));
}

function eventOccurs(event,date){
  const repeat = event.repeat||(event.yearly?'yearly':'none');

  if(repeat==='yearly') return event.date.slice(5)===date.slice(5);
  if(repeat==='monthly') return Number(event.date.slice(8,10))===Number(date.slice(8,10));

  return event.date===date;
}

function eventsOn(date){
  return data.schedules
    .filter(s=>eventOccurs(s,date))
    .sort((a,b)=>(a.time||'').localeCompare(b.time||''));
}

function eventIcon(type){
  return ({birthday:'🎂',anniversary:'♥',appointment:'✦',trip:'✈',outing:'⌖',other:'＋'})[type]||'＋';
}

function eventTypeName(type){
  return ({birthday:'생일',anniversary:'기념일',appointment:'약속',trip:'여행',outing:'외출',other:'기타'})[type]||'일정';
}

// 페이지 이동
function setPage(page){
  document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===`page-${page}`));
  document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));

  if(page==='calendar') renderCalendar();
  if(page==='today') renderToday();
}

// TODAY 페이지
function renderToday(){
  const today = selectedDate;
  const tasks = activeTasks(today);
  const done = completedTasks(today);
  const count = done.length;
  const percent = tasks.length ? Math.round(count/tasks.length*100) : 0;

  $('todayDate').textContent = fmt(today,{
    year:'numeric',
    month:'long',
    day:'numeric',
    weekday:'long'
  });

  $('todayCount').textContent = `${count} / ${tasks.length}`;
  $('todayPercent').textContent = `${percent}%`;
  $('todayProgressBar').style.width = `${percent}%`;

  $('progressCaption').textContent = tasks.length
    ? (percent===100?'오늘의 목표를 모두 달성했어요!':`${tasks.length-count}개의 할 일이 남아 있어요.`)
    : '오늘의 흐름을 만들어 보세요.';

  const list = $('taskList');
  list.innerHTML = '';
  $('taskEmpty').hidden = tasks.length!==0;

  tasks.forEach(task=>{
    const isDone = (data.records[today]||[]).includes(task.id);
    const row = document.createElement('div');

    row.className = 'task-item'+(isDone?' completed':'');

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'task-check';
    check.checked = isDone;
    check.setAttribute('aria-label',`${task.name} 완료`);

    check.addEventListener('change',()=>{
      data.records[today] ??= [];

      data.records[today] = check.checked
        ? [...new Set([...data.records[today],task.id])]
        : data.records[today].filter(id=>id!==task.id);

      save();
      renderToday();
      renderCalendar();
    });

    const name = document.createElement('span');
    name.className = 'task-name';
    name.textContent = task.name;

    const actions = document.createElement('div');
    actions.className = 'task-actions';

    const edit = document.createElement('button');
    edit.className = 'mini-action';
    edit.type = 'button';
    edit.title = '할 일 수정';
    edit.textContent = '✎';
    edit.addEventListener('click',()=>openTaskModal(task.id));

    const del = document.createElement('button');
    del.className = 'mini-action';
    del.type = 'button';
    del.title = '할 일 삭제';
    del.textContent = '×';
    del.addEventListener('click',()=>deleteTask(task.id));

    actions.append(edit,del);
    row.append(check,name,actions);
    list.append(row);
  });

  renderUpcoming();
}

// 다가오는 일정
function renderUpcoming(){
  const list = $('upcomingList');
  list.innerHTML = '';

  const today = todayISO();
  const items = [];

  for(let offset=0;offset<=365;offset++){
    const date = addDays(today,offset);
    eventsOn(date).forEach(event=>items.push({event,date}));
    if(items.length>=8) break;
  }

  items.sort((a,b)=>a.date.localeCompare(b.date)||(a.event.time||'').localeCompare(b.event.time||''));

  if(!items.length){
    const empty = document.createElement('div');
    empty.className = 'detail-empty';
    empty.innerHTML = '<strong>예정된 일정이 없어요.</strong><p>생일이나 약속을 미리 등록해 보세요.</p>';
    list.append(empty);
    return;
  }

  items.slice(0,5).forEach(({event,date})=>{
    const row = document.createElement('div');
    row.className = 'upcoming-item';

    const mark = document.createElement('div');
    mark.className = 'event-mark';
    mark.textContent = eventIcon(event.type);

    const info = document.createElement('div');
    info.className = 'event-info';

    const title = document.createElement('strong');
    title.textContent = event.name;

    const sub = document.createElement('small');
    sub.textContent = `${fmt(date,{month:'short',day:'numeric',weekday:'short'})}${event.time?' · '+event.time:''}${event.repeat&&event.repeat!=='none'?' · 반복':''}`;

    info.append(title,sub);

    const type = document.createElement('span');
    type.className = 'event-type-label';
    type.textContent = eventTypeName(event.type);

    row.append(mark,info,type);

    row.addEventListener('click',()=>{
      selectedDate = date;
      viewMonth = new Date(parseDate(date).getFullYear(),parseDate(date).getMonth(),1);
      setPage('calendar');
      renderCalendar();
    });

    list.append(row);
  });
}

// CALENDAR 페이지
function renderCalendar(){
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const firstDay = new Date(year,month,1).getDay();
  const offset = (firstDay-Number(data.settings.weekStart||0)+7)%7;
  const last = new Date(year,month+1,0).getDate();

  $('monthTitle').textContent = `${year}년 ${month+1}월`;
  $('calendarGrid').innerHTML = '';

  const total = Math.ceil((offset+last)/7)*7;

  for(let i=0;i<total;i++){
    const day = i-offset+1;
    const cell = document.createElement('button');

    cell.type = 'button';
    cell.className = 'calendar-day';

    if(day<1||day>last){
      cell.classList.add('outside');
      cell.disabled = true;
      $('calendarGrid').append(cell);
      continue;
    }

    const iso = `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;

    if(iso===todayISO()) cell.classList.add('today');
    if(iso===selectedDate) cell.classList.add('selected');

    const number = document.createElement('span');
    number.className = 'day-number';
    number.textContent = day;

    const dots = document.createElement('span');
    dots.className = 'day-dots';

    const tasks = activeTasks(iso);
    const done = completedTasks(iso);
    const events = eventsOn(iso);

    if(done.length){
      const dot = document.createElement('i');
      dot.className = 'day-dot';
      dots.append(dot);
    }

    if(events.length){
      const dot = document.createElement('i');
      dot.className = 'day-dot event';
      dots.append(dot);
    }

    if(tasks.length&&done.length===tasks.length){
      cell.title = '할 일 모두 완료';
    }

    if(events.length){
      cell.title += (cell.title?' · ':'')+events.map(e=>e.name).join(', ');
    }

    cell.append(number,dots);

    cell.addEventListener('click',()=>{
      selectedDate = iso;
      renderCalendar();
    });

    $('calendarGrid').append(cell);
  }

  renderDayDetail();
}

function addDetailGroup(container,title,rows){
  if(!rows.length) return;

  const group = document.createElement('section');
  group.className = 'detail-group';

  const heading = document.createElement('h3');
  heading.className = 'detail-group-title';
  heading.textContent = title;

  group.append(heading);
  rows.forEach(row=>group.append(row));
  container.append(group);
}

// 날짜별 상세 기록
function renderDayDetail(){
  $('selectedDateTitle').textContent = fmt(selectedDate,{
    month:'long',
    day:'numeric',
    weekday:'short'
  });

  const container = $('dailyDetailList');
  container.innerHTML = '';

  let hasContent = false;

  const tasks = activeTasks(selectedDate);
  const doneIds = data.records[selectedDate]||[];

  const completed = tasks.filter(t=>doneIds.includes(t.id));
  const pending = tasks.filter(t=>!doneIds.includes(t.id));

  const taskRows = (items,checked)=>items.map(task=>{
    const row = document.createElement('div');
    row.className = 'detail-row';

    const icon = document.createElement('span');
    icon.className = 'detail-symbol';
    icon.textContent = checked?'✓':'○';

    const copy = document.createElement('div');
    copy.className = 'detail-copy';

    const name = document.createElement('strong');
    name.textContent = task.name;

    copy.append(name);
    row.append(icon,copy);

    return row;
  });

  if(completed.length){
    addDetailGroup(container,`완료한 할 일 · ${completed.length}`,taskRows(completed,true));
    hasContent = true;
  }

  if(pending.length){
    addDetailGroup(container,`남은 할 일 · ${pending.length}`,taskRows(pending,false));
    hasContent = true;
  }

  const events = eventsOn(selectedDate);

  if(events.length){
    const rows = events.map(event=>{
      const row = document.createElement('div');
      row.className = 'detail-row';

      const icon = document.createElement('span');
      icon.className = 'detail-symbol';
      icon.textContent = eventIcon(event.type);

      const copy = document.createElement('div');
      copy.className = 'detail-copy';

      const name = document.createElement('strong');
      name.textContent = event.name;

      const meta = document.createElement('small');
      meta.textContent = [
        eventTypeName(event.type),
        event.time||'시간 미정',
        event.repeat&&event.repeat!=='none'?(event.repeat==='yearly'?'매년 반복':'매월 반복'):'',
        event.memo||''
      ].filter(Boolean).join(' · ');

      copy.append(name,meta);

      const actions = document.createElement('div');
      actions.className = 'detail-actions';

      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = '수정';
      edit.addEventListener('click',()=>openEventModal(event.id));

      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = '삭제';
      del.addEventListener('click',()=>deleteEvent(event.id));

      actions.append(edit,del);
      row.append(icon,copy,actions);

      return row;
    });

    addDetailGroup(container,`일정 및 기념일 · ${events.length}`,rows);
    hasContent = true;
  }

  $('dailyDetailEmpty').hidden = hasContent;
}

// 루틴 추가 및 수정
function openTaskModal(id=null){
  editingTaskId = id;
  $('taskForm').reset();

  const task = id?data.routines.find(t=>t.id===id):null;

  $('taskModalTitle').textContent = task?'할 일 수정':'할 일 추가';
  $('taskName').value = task?.name||'';

  document.querySelectorAll('#weekdayPicker input').forEach(input=>{
    input.checked = task?(task.days||[]).includes(Number(input.value)):true;
  });

  $('taskModal').hidden = false;
  $('taskName').focus();
}

function closeTaskModal(){
  $('taskModal').hidden = true;
  editingTaskId = null;
  $('taskForm').reset();
}

function deleteTask(id){
  const task = data.routines.find(t=>t.id===id);

  if(!task||!confirm(`'${task.name}' 할 일을 삭제할까요?\n과거 완료 기록에서도 이 할 일이 제거됩니다.`)) return;

  data.routines = data.routines.filter(t=>t.id!==id);

  Object.keys(data.records).forEach(date=>{
    data.records[date] = (data.records[date]||[]).filter(x=>x!==id);
  });

  save();
  renderToday();
  renderCalendar();
  showToast('할 일을 삭제했어요.');
}

// 일정 추가 및 수정
function openEventModal(id=null,date=selectedDate){
  editingEventId = id;
  $('eventForm').reset();

  const event = id?data.schedules.find(s=>s.id===id):null;

  $('eventModalTitle').textContent = event?'일정 수정':'새 일정 추가';
  $('eventName').value = event?.name||'';
  $('eventDate').value = event?.date||date;
  $('eventTime').value = event?.time||'';
  $('eventType').value = event?.type||'birthday';
  $('eventRepeat').value = event?.repeat||(event?.yearly?'yearly':'none')||'none';
  $('eventMemo').value = event?.memo||'';

  $('eventModal').hidden = false;
  $('eventName').focus();
}

function closeEventModal(){
  $('eventModal').hidden = true;
  editingEventId = null;
  $('eventForm').reset();
}

function deleteEvent(id){
  const event = data.schedules.find(s=>s.id===id);

  if(!event||!confirm(`'${event.name}' 일정을 삭제할까요?`)) return;

  data.schedules = data.schedules.filter(s=>s.id!==id);

  save();
  renderCalendar();
  renderToday();
  showToast('일정을 삭제했어요.');
}

// Navigation
document.querySelectorAll('[data-page]').forEach(button=>{
  button.addEventListener('click',()=>setPage(button.dataset.page));
});

// 오늘 바로가기
$('todayShortcut').addEventListener('click',()=>{
  selectedDate = todayISO();
  viewMonth = new Date();
  setPage('today');
});

$('addTaskButton').addEventListener('click',()=>openTaskModal());
$('emptyTaskAdd').addEventListener('click',()=>openTaskModal());

$('addEventFromToday').addEventListener('click',()=>openEventModal(null,todayISO()));
$('addEventButton').addEventListener('click',()=>openEventModal());
$('addEventDetail').addEventListener('click',()=>openEventModal());

$('prevMonth').addEventListener('click',()=>{
  viewMonth.setMonth(viewMonth.getMonth()-1);
  renderCalendar();
});

$('nextMonth').addEventListener('click',()=>{
  viewMonth.setMonth(viewMonth.getMonth()+1);
  renderCalendar();
});

$('thisMonth').addEventListener('click',()=>{
  const now = new Date();
  viewMonth = new Date(now.getFullYear(),now.getMonth(),1);
  selectedDate = todayISO();
  renderCalendar();
});

// 모달 닫기
document.querySelectorAll('[data-close]').forEach(button=>{
  button.addEventListener('click',()=>{
    if(button.dataset.close==='taskModal') closeTaskModal();
    else closeEventModal();
  });
});

['taskModal','eventModal'].forEach(id=>{
  $(id).addEventListener('click',e=>{
    if(e.target===$(id)){
      id==='taskModal'?closeTaskModal():closeEventModal();
    }
  });
});

document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    closeTaskModal();
    closeEventModal();
  }
});

// 루틴 저장
$('taskForm').addEventListener('submit',e=>{
  e.preventDefault();

  const name = $('taskName').value.trim();
  const days = [...document.querySelectorAll('#weekdayPicker input:checked')].map(x=>Number(x.value));

  if(!name||!days.length){
    showToast('할 일 이름과 반복 요일을 확인해 주세요.');
    return;
  }

  if(editingTaskId){
    const task = data.routines.find(t=>t.id===editingTaskId);

    if(task){
      task.name = name;
      task.days = days;
    }
  } else {
    data.routines.push({id:uid(),name,days});
  }

  save();
  closeTaskModal();
  renderToday();
  renderCalendar();
  showToast('할 일을 저장했어요.');
});

// 일정 저장
$('eventForm').addEventListener('submit',e=>{
  e.preventDefault();

  const name = $('eventName').value.trim();
  const date = $('eventDate').value;

  if(!name||!date){
    showToast('일정 이름과 날짜를 입력해 주세요.');
    return;
  }

  const eventData = {
    name,
    date,
    time:$('eventTime').value,
    type:$('eventType').value,
    repeat:$('eventRepeat').value,
    memo:$('eventMemo').value.trim()
  };

  if(editingEventId){
    const event = data.schedules.find(s=>s.id===editingEventId);
    if(event) Object.assign(event,eventData);
  } else {
    data.schedules.push({id:uid(),...eventData});
  }

  selectedDate = date;
  viewMonth = new Date(parseDate(date).getFullYear(),parseDate(date).getMonth(),1);

  save();
  closeEventModal();
  renderToday();
  renderCalendar();
  showToast('일정을 저장했어요.');
});

// 설정
$('weekStart').value = String(data.settings.weekStart||0);

$('weekStart').addEventListener('change',()=>{
  data.settings.weekStart = Number($('weekStart').value);
  save();
  renderCalendar();
});

// 데이터 백업
$('exportData').addEventListener('click',()=>{
  const blob = new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');

  a.href = url;
  a.download = `DAYFLOW-backup-${todayISO()}.json`;
  a.click();

  URL.revokeObjectURL(url);
  showToast('백업 파일을 저장했어요.');
});

// 데이터 불러오기
$('importData').addEventListener('change',async e=>{
  const file = e.target.files[0];
  if(!file) return;

  try {
    const imported = JSON.parse(await file.text());

    if(!imported||!Array.isArray(imported.routines)||!imported.records||!Array.isArray(imported.schedules)){
      throw new Error('invalid');
    }

    if(!confirm('현재 DAYFLOW 데이터를 백업 파일의 내용으로 교체할까요?')){
      e.target.value = '';
      return;
    }

    data = imported;
    data.settings ??= {weekStart:0};

    data.schedules.forEach(s=>{
      s.id ??= uid();
      s.repeat ??= (s.yearly?'yearly':'none');
      s.type ??= 'other';
    });

    save();

    $('weekStart').value = String(data.settings.weekStart||0);

    renderToday();
    renderCalendar();
    showToast('백업 데이터를 불러왔어요.');
  } catch(err) {
    alert('올바른 DAYFLOW 백업 파일이 아닙니다.');
  }

  e.target.value = '';
});

// 데이터 초기화
$('resetData').addEventListener('click',()=>{
  if(!confirm('정말 모든 데이터를 삭제할까요?\n할 일, 완료 기록, 일정이 모두 사라집니다.')) return;

  if(!confirm('삭제한 데이터는 복구할 수 없어요. 계속할까요?')) return;

  localStorage.removeItem(STORE);

  data = {
    routines:[],
    records:{},
    schedules:[],
    settings:{weekStart:0}
  };

  $('weekStart').value = '0';

  save();
  renderToday();
  renderCalendar();
  showToast('모든 데이터를 초기화했어요.');
});

// Initial render
save();
renderToday();
renderCalendar();

if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js').catch(()=>{});
  });
}
