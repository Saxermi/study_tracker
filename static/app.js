'use strict';
// StudyTracker v4: plain JavaScript, no external packages, no telemetry.
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const fmt = seconds => {let n = Math.max(0, Number(seconds)||0); return n>=3600 ? `${(n/3600).toLocaleString(StudyI18n.locale(),{maximumFractionDigits:1})} h` : `${Math.round(n/60)} min`};
const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const isoDate = value => value ? dateKey(new Date(value)) : '';
const formatDate = value => value ? new Date(value).toLocaleDateString(StudyI18n.locale(),{day:'2-digit',month:'short',year:'numeric'}) : '–';
const COLORS = ['#7065EF','#1AA59A','#F4A35D','#488FDD','#CE6A98','#9A78D5'];
const svg = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const ICONS = {
 dashboard:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 columns:'<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="16" rx="1.5"/><rect x="17" y="4" width="4" height="16" rx="1.5"/>',
 chart:'<path d="M3 20V12m6 8V5m6 15v-9m6 9V7"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',layers:'<path d="m12 3-9 5 9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.9 1.9 0 0 0 .38 2.09l-2.6 2.6a1.9 1.9 0 0 0-2.08-.38 1.9 1.9 0 0 0-1.1 1.69h-3.7a1.9 1.9 0 0 0-1.1-1.69 1.9 1.9 0 0 0-2.08.38l-2.6-2.6A1.9 1.9 0 0 0 4.9 15 1.9 1.9 0 0 0 3.2 14v-3.7A1.9 1.9 0 0 0 4.9 9.2a1.9 1.9 0 0 0-.38-2.08l2.6-2.6A1.9 1.9 0 0 0 9.2 4.9a1.9 1.9 0 0 0 1.1-1.7H14a1.9 1.9 0 0 0 1.1 1.7 1.9 1.9 0 0 0 2.08-.38l2.6 2.6a1.9 1.9 0 0 0-.38 2.08 1.9 1.9 0 0 0 1.7 1.1V14a1.9 1.9 0 0 0-1.7 1Z"/>',
 cloud:'<path d="M8 18h10a4 4 0 0 0 0-8h-1a6 6 0 0 0-11.5 1.8A3 3 0 0 0 8 18Z"/>',logout:'<path d="M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4m6-4 4-4-4-4m4 4H9"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',plus:'<path d="M12 5v14M5 12h14"/>',timer:'<circle cx="12" cy="13" r="8"/><path d="M9 2h6m-3 11 3-3"/>',target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 play:'<path d="m8 5 11 7-11 7V5Z"/>',pause:'<path d="M8 5v14m8-14v14"/>',coffee:'<path d="M4 8h13v5a6.5 6.5 0 0 1-13 0V8Zm13 1h2a2 2 0 0 1 0 4h-2M3 20h17"/>',check:'<path d="m4 12 5 5L20 6"/>',trash:'<path d="M4 7h16m-13 0 1 13h8l1-13M9 7V4h6v3m-5 3v7m4-7v7"/>',flame:'<path d="M12 22c6 0 8-4 8-9 0-3-2-6-5-8 0 4-2 5-3 6-1-4-3-7-4-8C8 8 4 11 4 15c0 4 3 7 8 7Z"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',checklist:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m7 9 2 2 3-3m2 1h4M7 16h11"/>',trend:'<path d="m3 17 6-7 4 4 8-9m-6 0h6v6"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',download:'<path d="M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3"/>',upload:'<path d="M12 17V4M7 9l5-5 5 5M4 17v4h16v-4"/>',tag:'<path d="M12 3H4v8l9 9 8-8-9-9ZM8 8h.01"/>',users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m3-15a3 3 0 0 1 0 6m1 9v-2a6 6 0 0 0-3-5.2"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',sparkles:'<path d="m12 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6Zm7 14v5m-3-2.5h6"/>',shield:'<path d="m12 2 9 4v6c0 5-3 8-9 10-6-2-9-5-9-10V6l9-4Zm-4 10 3 3 5-5"/>',x:'<path d="M6 6l12 12M18 6 6 18"/>',edit:'<path d="M4 20h4l12-12-4-4L4 16v4Z"/>',book:'<path d="M4 4h7c2 0 3 1 3 3v14c0-2-1-3-3-3H4V4Zm10 3c0-2 1-3 3-3h3v14h-3c-2 0-3 1-3 3"/>',chevron:'<path d="m9 6 6 6-6 6"/>'
};
const icon = name => svg(ICONS[name] || ICONS.check);
const hydrateIcons = () => $$('[data-icon]').forEach(el=>{if(el.dataset.iconRendered!==el.dataset.icon){el.innerHTML=icon(el.dataset.icon);el.dataset.iconRendered=el.dataset.icon}});
let state = null, user = null, currentPage = 'overview', editId = null, modalKind = null, modalTags = new Set(), modalColor = COLORS[0], taskDefaultStatus = 'todo';
let lastOverviewMinute=null, renderIndex=null, indexedState=null;
let lastUiMinute=null,lastCalendarDay=null,renderPending=false,importNoticePending=false,profileEpoch=0,accountEpoch=0,pendingMutations=0;
const htmlSources=new WeakMap();
function setText(id,value){const el=$(id);if(!el)return;const text=String(value);if(el.textContent!==text&&(StudyI18n.language!=='en'||el.textContent!==StudyI18n.translate?.(text)))el.textContent=text}
function setHTML(id,value){const el=$(id);if(!el)return;if(htmlSources.get(el)!==value){el.innerHTML=value;htmlSources.set(el,value)}}
let reviewDraft = null, reviewPrompt = '', reviewAppliedJson = '';
let reviewManualFields = new Set();
let reviewGptDraft=null, reviewGptCleared=false, reviewGptOriginalText='', reviewSaving=false, profileRevision=null;

const api = async (path, method='GET', body=null, signal=null) => {
 const opts={method,credentials:'same-origin',headers:body===null?{}:{'Content-Type':'application/json'}};if(signal)opts.signal=signal;
 if(body!==null)opts.body=JSON.stringify(body);
 const res=await fetch(path,opts);let data;
 try{data=await res.json()}catch{throw new Error('Unerwartete Serverantwort')}
 if(!res.ok){const error=new Error(data.error || `HTTP ${res.status}`);error.status=res.status;throw error}
 return data;
};
let toastTimeout;
function toast(message, error=false){const el=$('#toast');el.textContent=message;el.classList.toggle('error',error);el.classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.classList.remove('show'),4000)}
async function mutate(path,method='POST',body={}){const owner=accountEpoch;profileEpoch++;pendingMutations++;try{
 if(path==='/api/timer/start'||(path==='/api/sessions'&&method==='POST'))body={...body,exam_time:!!globalThis.ExamSpace?.active};
 const result=await api(path,method,body);if(owner!==accountEpoch)return null;if(result.state){state=result.state;profileRevision=result.revision??profileRevision;renderAll()}return result}catch(e){toast(e.message,true);return null}finally{pendingMutations--;profileEpoch++}}
async function refresh(){const r=await api('/api/state');state=r.state;user=r.user;profileRevision=r.revision??null;renderAll()}
function buildRenderIndex(){
 const byTask=new Map(),children=new Map(),seconds=new Map(),bySubject=new Map(),byTag=new Map();
 for(const t of state.tasks){byTask.set(t.id,t);if(t.parent_id){const c=children.get(t.parent_id)||[];c.push(t);children.set(t.parent_id,c)}}
 for(const r of state.sessions){if(r.task_id)seconds.set(r.task_id,(seconds.get(r.task_id)||0)+(Number(r.duration_seconds)||0))}
 for(const x of state.subjects)bySubject.set(x.id,x);
 for(const x of state.tags)byTag.set(x.id,x);
 return {byTask,children,seconds,bySubject,byTag};
}
function subject(id){return renderIndex?.bySubject.get(id) ?? state?.subjects.find(s=>s.id===id)}
function taskById(id){return renderIndex?.byTask.get(id) ?? state?.tasks.find(t=>t.id===id) ?? state?.exam_tasks?.find(t=>t.id===id)}
function tagById(id){return renderIndex?.byTag.get(id) ?? state?.tags.find(t=>t.id===id)}
function activeSubjects(){return state.subjects.filter(s=>!s.archived)}
function secondsByTask(id){return renderIndex?.seconds.get(id) ?? state.sessions.filter(s=>s.task_id===id).reduce((n,s)=>n+s.duration_seconds,0)}
function childrenOf(id){return renderIndex?.children.get(id) ?? state.tasks.filter(t=>t.parent_id===id)}
function rootTasks(){return state.tasks.filter(t=>!t.parent_id)}
function taskEstimate(t){if(t.planned_minutes!=null)return t.planned_minutes;const children=childrenOf(t.id);return children.length&&children.every(c=>c.planned_minutes!=null)?children.reduce((n,c)=>n+c.planned_minutes,0):null}
function taskSeconds(t){return secondsByTask(t.id)+childrenOf(t.id).reduce((n,c)=>n+secondsByTask(c.id),0)}
function taskEstimateText(t){const n=taskEstimate(t);return n==null?'Ohne Schätzung':fmt(n*60)}
function taskParentText(t){const parent=t.parent_id?taskById(t.parent_id):null;return parent?`<div class="parent-breadcrumb">${icon('layers')} ${escapeHtml(parent.title)} <span>· Teilaufgabe</span></div>`:''}
function completedRootTasks(){return rootTasks().filter(t=>t.status==='done'&&taskEstimate(t)!=null&&taskSeconds(t)>0)}
function dateCutoff(days){if(days==='today')return new Date(new Date().setHours(0,0,0,0));if(days==='all')return new Date('2000-01-01');let d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-Number(days)+1);return d}
function recentSessions(days){const cutoff=dateCutoff(days);return state.sessions.filter(s=>new Date(s.started_at)>=cutoff)}
function sessionsInWindow(from,includeActive=true,end=Date.now()){
 const rows=StudyTime.completedInWindow(state.sessions,from,end);
 if(includeActive&&state.active_timer&&(!globalThis.ExamSpace||globalThis.ExamSpace.matches(state.active_timer))){const live=StudyTime.clipSession({...state.active_timer,live:true},from,end);if(live)rows.push(live)}
 return rows;
}
function todaySessions(includeActive=true){
 const end=Date.now(),begin=new Date(end);begin.setHours(0,0,0,0);
 return sessionsInWindow(begin.getTime(),includeActive,end);
}
function periodSessions(period, live=true){return period==='today'?todaySessions(live):period==='week'?sessionForWeek(live):recentSessions(period)}
function totalSeconds(sessions,field='duration_seconds'){return sessions.reduce((n,s)=>n+(Number(s[field])||0),0)}
function sessionCategory(s){return Object.prototype.hasOwnProperty.call(s,'category_tag_id')?s.category_tag_id:((s.tags||[])[0]||null)}
const isArchivedTask=t=>t.status==='done'&&!!t.completed_at&&Date.now()-new Date(t.completed_at).getTime()>=48*3600000;
function niceTooltip(text){return escapeHtml(text)}
function weekStart(now=Date.now()){const d=new Date(now);d.setHours(0,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return d}
function sessionForWeek(includeActive=true){const end=Date.now();return sessionsInWindow(weekStart(end).getTime(),includeActive,end)}
function localTimestamp(){let d=new Date();return dateKey(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes())}
function showPage(page){if(!['overview','today','week','exams','done','board','insights','history','subjects','settings'].includes(page))page='overview';currentPage=page;$$('.page').forEach(p=>p.classList.toggle('visible',p.id==='page-'+page));$$('.nav-link').forEach(b=>b.classList.toggle('active',b.dataset.page===page));$('#crumb-current').textContent={overview:'Übersicht',today:'Heute',week:'Woche',exams:'Prüfungen',done:'Erfolge',board:'Kanban-Board',insights:'Auswertungen',history:'Lernhistorie',subjects:'Fächer & Ziele',settings:'Einstellungen'}[page];$('#sidebar').classList.remove('open');$('#mobile-toggle').setAttribute('aria-expanded','false');if(location.hash.slice(1)!==page)history.replaceState(null,'','#'+page);renderVisiblePage()}
function renderVisiblePage(){
 if(!state)return;
 if(document.hidden){renderPending=true;return}
 if(globalThis.ExamSpace?.render()){window.renderProductivity?.();syncClock();return}
 if(currentPage==='overview'){renderTimer();renderOverview()}
 else if(currentPage==='today')renderToday();
 else if(currentPage==='board')renderBoard();
 else if(currentPage==='insights'){renderInsights();renderTiming()}
 else if(currentPage==='history')renderHistory();
 else if(currentPage==='subjects')renderSubjects();
 else if(currentPage==='settings')renderSettings();
 else if(currentPage==='exams')window.renderExams?.();
 else if(currentPage==='week')window.renderWeeklyPlanner?.();
 else if(currentPage==='done')window.renderAccomplishments?.();
 window.renderProductivity?.();
 if(currentPage==='today'){window.renderSubjectStudyTime?.();window.renderLectureAttendance?.(true)}
 if(modalKind==='agent-import')renderAgentBuilder();
 syncClock();
}
function renderAll(){
 if(!state)return;
 globalThis.ExamSpace?.prepare();
 if(indexedState!==state){renderIndex=null;indexedState=null}
 if(document.hidden){renderPending=true;syncClock();return}
 if(indexedState!==state){renderIndex=buildRenderIndex();indexedState=state}
 renderPending=false;
 lastCalendarDay=dateKey(new Date());lastUiMinute=Math.floor(Date.now()/60000);
 setText('#today',new Date().toLocaleDateString(StudyI18n.locale(),{weekday:'long',day:'numeric',month:'long',year:'numeric'}));
 renderSide();renderSelects();renderVisiblePage();hydrateIcons();
}
function renderSide(){const open=state.tasks.filter(t=>t.status!=='done').length;$('#board-side-count').textContent=open;$('#today-side-count').textContent=state.tasks.filter(t=>t.status!=='done'&&isTodayPinned(t)).length;$('#sidebar-subjects').innerHTML=activeSubjects().map(s=>`<div class="sidebar-subject">${escapeHtml(s.name)}</div>`).join('')||`<div class="sidebar-subject">${StudyI18n.language==='en'?'No subjects yet':'Noch keine Fächer'}</div>`;$('#user-name').textContent=user.display_name;$('#user-role').textContent=user.role==='admin'?'Administrator':'Benutzerkonto';$('#avatar').textContent=user.display_name.slice(0,1).toUpperCase()}
function setSelect(id,options,all=false){const select=$(id),prev=select.value;select.innerHTML=(all?'<option value="all">Alle Fächer</option>':'')+options.map(s=>`<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');if([...select.options].some(o=>o.value===prev))select.value=prev}
function renderSelects(){setSelect('#timer-subject',activeSubjects());setSelect('#archive-subject',state.subjects,true);renderCategorySelect();setSelect('#task-filter-subject',state.subjects,true);setSelect('#insights-subject',state.subjects,true);setSelect('#history-subject',state.subjects,true);renderTimerTasks()}
function renderCategorySelect(){const el=$('#timer-category');if(!el)return;const old=el.value;el.innerHTML='<option value="">Automatisch (Aufgaben-Tag)</option><option value="__none__">Ohne Kategorie</option>'+state.tags.map(t=>`<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('');if([...el.options].some(o=>o.value===old))el.value=old}
// Exam references are pairs, not semester task IDs or titles.
function examReference(value){try{const pair=JSON.parse(value);if(Array.isArray(pair)&&pair.length===2)return {exam_id:pair[0],exam_task_id:pair[1]}}catch{}return {exam_id:null,exam_task_id:null}}
function examReferenceValue(row){return row?.exam_id?JSON.stringify([row.exam_id,row.exam_task_id||null]):''}
function examSessionOptions(subjectId,{historical=null,openOnly=true}={}){
 const en=StudyI18n.language==='en', label=(de,eng)=>en?eng:de;
 const examGroups=(state.exams||[]).filter(e=>e.subject_id===subjectId&&((e.kind==='project'?!e.project_archived:e.deadline>=dateKey(new Date()))||!openOnly||e.id===historical?.exam_id)).map(e=>{
   const options=[{value:JSON.stringify([e.id,null]),label:e.kind==='project'?label('Freie Projektzeit','Free project time'):label('Freie Lernzeit für diese Prüfung','Free study for this exam')}];
   const items=new Map(e.items.map(i=>[i.task_id,i]));
   for(const row of e.wall_rows||[]){
     if(openOnly&&row.members.every(id=>e.kind==='project'?!!items.get(id)?.project_completed_at:items.get(id)?.done))continue;
     const task=taskById(row.id);if(!task)continue;
     options.push({value:JSON.stringify([e.id,row.id]),label:[e.wall?.groups?.[row.id]??row.source,task.title].filter(Boolean).join(' · ')});
   }
   if(historical?.exam_id===e.id&&historical.exam_task_id&&!options.some(o=>o.value===examReferenceValue(historical))){
     options.push({value:examReferenceValue(historical),label:(taskById(historical.exam_task_id)?.title||historical.title||label('Frühere Aufgabe','Earlier task'))+' · '+label('Historisch','Historical')});
   }
   const labelCounts=new Map();
   for(const o of options)labelCounts.set(o.label,(labelCounts.get(o.label)||0)+1);
   return '<optgroup label="'+escapeHtml(e.title+' · '+e.deadline)+'">'+options.map(o=>'<option value="'+escapeHtml(o.value)+'">'+escapeHtml(o.label+(labelCounts.get(o.label)>1?' · '+(JSON.parse(o.value)[1]||'').slice(-6):''))+'</option>').join('')+'</optgroup>';
 });
 return '<option value="">'+label('Ohne Prüfungszuordnung','No exam assignment')+'</option>'+examGroups.join('');
}
function renderTimerTasks(){
 const chosen=$('#timer-subject').value,select=$('#timer-task'),prev=select.value;
 if(globalThis.ExamSpace?.active)select.innerHTML=examSessionOptions(chosen);
 else select.innerHTML='<option value="">Ohne Aufgabe</option>'+state.tasks.filter(t=>t.subject_id===chosen&&t.status!=='done').map(t=>`<option value="${escapeHtml(t.id)}">${t.parent_id?'↳ ':''}${escapeHtml(t.title)}</option>`).join('');
 if([...select.options].some(o=>o.value===prev))select.value=prev;
}
function sessionAssignment(s){
 const task=s.exam_task_id?taskById(s.exam_task_id):s.task_id?taskById(s.task_id):null;
 const exam=s.exam_id?(state.exams||[]).find(e=>e.id===s.exam_id):null;
 return [exam?.title,task?.title].filter(Boolean).join(' · ')||(StudyI18n.language==='en'?'No task':'Ohne Aufgabe');
}
function renderTimer(){const a=state.active_timer;const mode=a?.mode,en=StudyI18n.language==='en';$('#focus-heading').innerHTML=!a?'Bereit für deine<br><em>nächste Session?</em>':mode==='break'?'Gönn dir eine<br><em>bewusste Pause.</em>':mode==='paused'?'Kurz unterbrochen.<br><em>Weiter, wenn du willst.</em>':'Du bist im Fokus.<br><em>Bleib dran!</em>';$('#timer-inputs').hidden=!!a;$('#timer-active-label').hidden=!a;if(a){const sub=subject(a.subject_id),task=taskById(a.exam_task_id||a.task_id),exam=(state.exams||[]).find(e=>e.id===a.exam_id);const kind=a.exam_time?(en?'Exam':'Prüfung'):'Semester';const subjectName=sub?.name||(en?'Unknown':'Unbekannt');const taskName=task?.title||a.title||(en?'Free study session':'Freie Lerneinheit');const stateName=mode==='break'?(en?'Break running':'Pause läuft'):mode==='paused'?(en?'Paused':'Unterbrochen'):(en?'Focus running':'Fokus läuft');$('#timer-active-label').textContent=`${kind} · ${subjectName} · ${exam?exam.title+' · ':''}${taskName} · ${stateName}`}
 for(const id of ['start','break','break-end','pause','resume','stop','discard'])$('#timer-'+id).hidden = (id==='start'?!!a:id==='break'?!a||mode!=='focus':id==='break-end'?!a||mode!=='break':id==='pause'?!a||mode!=='focus':id==='resume'?!a||mode!=='paused':!a);
 updateClock()}
function timerTime(mode){const t=state?.active_timer;if(!t)return 0;let seconds=Number(t[mode==='focus'?'focus_seconds':'break_seconds'])||0;if(t.mode===mode&&t.mode_since){seconds+=Math.max(0,Math.floor((Date.now()-new Date(t.mode_since).getTime())/1000))}return seconds}
function focusOverlayVisible(){const overlay=$('#productivity-focus-overlay');return !!overlay&&!overlay.hidden}
function movingTimer(){return state?.active_timer?.mode==='focus'||state?.active_timer?.mode==='break'}
function updateClock(){
 if(!state||document.hidden)return;
 if(currentPage==='overview'&&!focusOverlayVisible()){
  const focus=timerTime('focus'),br=timerTime('break'),n=state.active_timer?.mode==='break'?br:focus;
  setText('#focus-clock',pad(Math.floor(n/3600))+':'+pad(Math.floor(n/60)%60)+':'+pad(n%60));
  if(state.active_timer?.exam_time&&$('#paper-clock'))setText('#paper-clock',$('#focus-clock').textContent);
  setText('#focus-amount',fmt(focus));setText('#break-amount',fmt(br));
 }
 if(focusOverlayVisible())window.updateProductivityClock?.();
}
function syncClock(){uiClock.sync()}
function refreshVisibleTime(force=false){
 if(!state||document.hidden)return;
 const now=Date.now(),minute=Math.floor(now/60000);
 if(!force&&minute===lastUiMinute)return;
 lastUiMinute=minute;
 const day=dateKey(new Date(now));
 if(day!==lastCalendarDay){renderAll();return}
 const moving=movingTimer();
 if(globalThis.ExamSpace?.active&&['today','week','overview','insights','done','board'].includes(currentPage)){
   if(moving||force)globalThis.ExamSpace.refreshTime();
   return;
 }
 // Only inexpensive time-sensitive work on idle ticks; full lists are not
 // rebuilt unless their contents actually become stale.
 if(currentPage==='overview'&&(moving||force)){
  renderTodayTotals();renderWeekTotals();
  const range=$('#overview-subject-range').value;
  if(range==='today'||range==='week')renderDistribution();
  if($('#overview-range').value==='today')renderActivity();
 }
 if(currentPage==='today'){
  if(now>=renderToday.nextExpiry)renderToday();
  else if(moving||force)renderTodayTotals();
 }
 if(['today','week','done'].includes(currentPage)&&(moving||force))window.renderSubjectStudyTime?.();
 if(currentPage==='insights'&&(moving||force)){renderTiming();globalThis.ExamSpace?.refreshTime()}
 if(currentPage==='today'||currentPage==='week')window.renderLectureAttendance?.(force);
}
async function timerAction(action,taskId=null){if(action==='discard'&&!confirm(StudyI18n.language==='en'?'Discard the timer without saving?':'Timer ohne Speichern verwerfen?'))return;let payload={};if(action==='start'){
 const examMode=!!globalThis.ExamSpace?.active;
 const chosen=$('#timer-task').value;
 if(examMode){
   const ref=examReference(chosen);
   payload={subject_id:$('#timer-subject').value,...ref,task_id:null,title:$('#timer-title').value};
 }else if(taskId)payload.task_id=taskId;
 else payload={subject_id:$('#timer-subject').value,task_id:chosen||null,title:$('#timer-title').value};
 const tracked=taskById(examMode?payload.exam_task_id:(taskId||chosen));
 payload.category_tag_id=$('#timer-category').value==='__none__'?null:($('#timer-category').value||tracked?.tags?.[0]||null);
 }const result=await mutate('/api/timer/'+action,'POST',payload);if(result){const messages={start:'Fokuszeit gestartet.',pause:'Timer unterbrochen.',resume:'Fokuszeit fortgesetzt.','break-start':'Pause gestartet.','break-end':'Pause beendet. Zurück zum Lernen!',stop:'Session gespeichert – inklusive deiner Pausen.',discard:'Timer verworfen.'};toast(messages[action]);if(action==='stop'||action==='discard')$('#timer-title').value='';if(action==='start'){if(state.settings.focus_mode_enabled!==false&&typeof window.openProductivityFocus==='function')window.openProductivityFocus();else showPage('overview')}if(!state.active_timer&&typeof window.closeProductivityFocus==='function')window.closeProductivityFocus()}}
function renderWeekTotals(){lastOverviewMinute=Math.floor(Date.now()/60000);const week=sessionForWeek();const focus=week.reduce((n,s)=>n+s.duration_seconds,0),br=week.reduce((n,s)=>n+(s.break_seconds||0),0),goal=(state.settings.weekly_goal_minutes||0)*60,progress=goal?Math.min(100,focus/goal*100):0;setText('#goal-value',fmt(focus));$('.goal-number').classList?.toggle('no-target',!goal);setText('#goal-target',goal?fmt(goal):'–');setText('#goal-percent',goal?`${Math.round(progress)} % erreicht`:'Ohne Wochenziel');setText('#goal-remain',goal?(focus<goal?`${fmt(goal-focus)} offen`:'Wochenziel erreicht!'):'Frei einteilbar');const width=(goal?progress:0)+'%';if($('#goal-bar').style.width!==width)$('#goal-bar').style.width=width;setText('#days-week',`${new Set(week.flatMap(s=>s.focus_days)).size} Tage`);const completed=state.tasks.filter(t=>t.status==='done'&&t.completed_at&&new Date(t.completed_at)>=weekStart()).length;setText('#completed-week',`${completed} Aufgaben`);
 setText('#kpi-week',fmt(focus));setText('#kpi-break',fmt(br));
}
function renderOverview(){renderWeekTotals();$('#kpi-today').textContent=fmt(totalSeconds(todaySessions()));$('#kpi-tasks').textContent=state.tasks.filter(t=>t.status!=='done').length;
 const done=completedRootTasks();const plan=done.reduce((n,t)=>n+taskEstimate(t)*60,0),actual=done.reduce((n,t)=>n+taskSeconds(t),0);$('#kpi-variance').textContent=done.length&&plan?`${actual>plan?'+':''}${Math.round((actual-plan)/plan*100)} %`:'–';
 const available=state.tasks.filter(t=>t.status!=='done').slice().sort((a,b)=>(a.planned_for===dateKey(new Date())?-3:0)-(b.planned_for===dateKey(new Date())?-3:0)||(a.status==='doing'?-2:0)-(b.status==='doing'?-2:0)).slice(0,3);
 const subjectFallback=StudyI18n.language==='en'?'Subject':'Fach';
 $('#overview-task-list').innerHTML=available.map(t=>`<div class="preview-row"><span class="preview-icon">${icon('checklist')}</span><div class="preview-main"><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(subject(t.subject_id)?.name||subjectFallback)}${StudyI18n.separator()}<span>${taskEstimateText(t)}${taskEstimate(t)==null?'':' geschätzt'}</span></small></div><span class="preview-value">${fmt(t.parent_id?secondsByTask(t.id):taskSeconds(t))}</span></div>`).join('')||'<div class="empty">Noch keine Aufgaben. Erstelle deine erste Karte im Kanban-Board.</div>';
 $('#recent-sessions').innerHTML=state.sessions.slice().sort((a,b)=>b.started_at.localeCompare(a.started_at)).slice(0,3).map(s=>`<div class="preview-row"><span class="preview-icon">${icon('clock')}</span><div class="preview-main"><strong>${escapeHtml(s.title||taskById(s.task_id)?.title||'Lerneinheit')}</strong><small>${escapeHtml(subject(s.subject_id)?.name||subjectFallback)}${StudyI18n.separator()}${formatDate(s.started_at)}</small></div><span class="preview-value">${fmt(s.duration_seconds)}</span></div>`).join('')||'<div class="empty">Noch keine Lernzeiten gespeichert.</div>';
 renderActivity();renderDistribution()}
function renderActivity(){const n=$('#overview-range').value;const sessions=state.sessions;let bars=[];let label='';if(n==='today'){label='Heute · nach tatsächlicher Fokuszeit';
   const now=Date.now(),start=new Date(now);start.setHours(0,0,0,0);
   const completed=StudyTime.completedCandidates(state.sessions,start.getTime(),now);
   const model=StudyTime.accumulate([...completed,...(state.active_timer&&(!globalThis.ExamSpace||globalThis.ExamSpace.matches(state.active_timer))?[state.active_timer]:[])],'today',now);
   bars=model.values.map((secs,h)=>({label:`${pad(h)}h`,secs}));
 }
 else if(n==='365') {label='Letzte 12 Monate';for(let i=11;i>=0;i--){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);const k=`${d.getFullYear()}-${pad(d.getMonth()+1)}`;bars.push({label:d.toLocaleDateString(StudyI18n.locale(),{month:'short'}),secs:sessions.filter(s=>isoDate(s.started_at).startsWith(k)).reduce((a,s)=>a+s.duration_seconds,0)})}}
 else if(n==='90'){label='Letzte 13 Wochen';const start=weekStart();for(let i=12;i>=0;i--){const beginning=new Date(start);beginning.setDate(beginning.getDate()-7*i);const end=new Date(beginning);end.setDate(end.getDate()+7);bars.push({label:`${StudyI18n.language==='en'?'W':'KW'} ${Math.ceil(((beginning-new Date(beginning.getFullYear(),0,1))/86400000+new Date(beginning.getFullYear(),0,1).getDay()+1)/7)}`,secs:sessions.filter(s=>{const date=new Date(s.started_at);return date>=beginning&&date<end}).reduce((a,s)=>a+s.duration_seconds,0)})}}
 else {label=`Letzte ${n} Tage`;for(let i=Number(n)-1;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const key=dateKey(d);bars.push({label:n==='30'?`${d.getDate()}.`:d.toLocaleDateString(StudyI18n.locale(),{weekday:'short'}).slice(0,2),secs:sessions.filter(s=>isoDate(s.started_at)===key).reduce((a,s)=>a+s.duration_seconds,0)})}}
 $('#activity-chart').style.gridTemplateColumns=`repeat(${bars.length},minmax(0,1fr))`;let max=Math.max(...bars.map(b=>b.secs),3600);$('#activity-chart').innerHTML=bars.map(b=>`<div class="chart-bar-wrap" tabindex="0" data-chart-tip="${niceTooltip(b.label+' · '+fmt(b.secs))}"><div class="chart-bar ${b.secs?'':'empty'}" style="height:${Math.max(b.secs/max*150,4)}px"></div><div class="chart-day">${escapeHtml(b.label)}</div></div>`).join('');$('#chart-description').textContent=label}
function renderDistribution(){const range=$('#overview-subject-range').value;const sessions=periodSessions(range);let sum=0;const totals=new Map();for(const r of sessions)totals.set(r.subject_id,(totals.get(r.subject_id)||0)+r.duration_seconds);let parts=state.subjects.map(s=>{const sec=totals.get(s.id)||0;sum+=sec;return {subject:s,sec}}).filter(x=>x.sec).sort((a,b)=>b.sec-a.sec);setText('#donut-total',fmt(sum));let at=0;const gradient=parts.map(p=>{const from=at;at+=p.sec/Math.max(sum,1)*100;return `${p.subject.color} ${from}% ${at}%`}).join(', ');const background=sum?`conic-gradient(${gradient})`:'#eeedf7';if($('#donut').style.background!==background)$('#donut').style.background=background;setHTML('#subject-legend',parts.map(p=>`<div class="legend-line" tabindex="0" data-chart-tip="${niceTooltip(p.subject.name+' · '+fmt(p.sec)+' · '+(100*p.sec/sum).toFixed(1)+' %')}"><i style="background:${p.subject.color}"></i><span>${escapeHtml(p.subject.name)}</span><b>${fmt(p.sec)}</b></div>`).join('')||'<p class="empty">Noch keine Lernzeit.</p>')}
function renderTodayTotals(){
 if(!state)return;const sessions=todaySessions(),focus=totalSeconds(sessions);
 if(currentPage==='overview'){setText('#kpi-today',fmt(focus));return}
 if(currentPage!=='today')return;
 setText('#today-focus-total',fmt(focus));setText('#today-break-total',fmt(totalSeconds(sessions,'break_seconds'))+' Pausen');
 const bySubject=new Map();
 for(const s of sessions)bySubject.set(s.subject_id,(bySubject.get(s.subject_id)||0)+s.duration_seconds);
 const summary=state.subjects.map(s=>({name:s.name,color:s.color,time:bySubject.get(s.id)||0})).filter(s=>s.time>0).sort((a,b)=>b.time-a.time)
   .map(s=>'<span class="today-subject-pill"><i style="background:'+s.color+'"></i>'+escapeHtml(s.name)+' <strong>'+fmt(s.time)+'</strong></span>').join('')||'<span class="muted">Noch keine Lernzeit heute.</span>';
 setHTML('#today-subject-summary',summary);
}
function isTodayPinned(t){return !!t?.planned_for && t.planned_for<=dateKey(new Date())}
// Keep incomplete selected work across midnight, but only keep completions on Today for 24 hours.
// The saved pin stays in the profile so reopening a task restores it to Today.
function isRecentlyCompleted(t,now=Date.now()){
 if(t.status!=='done'||!t.completed_at)return false;
 const completed=new Date(t.completed_at).getTime(),elapsed=now-completed;
 return Number.isFinite(completed)&&elapsed>=0&&elapsed<24*60*60*1000;
}
function todayTaskGroups(tasks,now=Date.now()){
 const picked=tasks.filter(t=>isTodayPinned(t));
 const inherited=tasks.filter(t=>t.parent_id&&isTodayPinned(taskById(t.parent_id)));
 const selected=[...new Map([...picked,...inherited].map(t=>[t.id,t])).values()];
 return {
  pending:selected.filter(t=>t.status!=='done'),
  recentDone:selected.filter(t=>isRecentlyCompleted(t,now)).sort((a,b)=>new Date(b.completed_at)-new Date(a.completed_at))
 };
}
function todayButton(t){const active=isTodayPinned(t);return `<button type="button" class="today-chip ${active?'is-today':''}" data-task-today="${escapeHtml(t.id)}" aria-pressed="${active}">${icon('calendar')} ${active?'Für heute ✓':'Für heute'}</button>`}
function renderToday(){
 renderTodayTotals();
 const {pending,recentDone}=todayTaskGroups(state.tasks);
 renderToday.nextExpiry=recentDone.reduce((earliest,t)=>Math.min(earliest,new Date(t.completed_at).getTime()+86400000),Infinity);
 const forEstimate=pending.filter(t=>!t.parent_id||!isTodayPinned(taskById(t.parent_id)));
 const minutes=forEstimate.reduce((a,t)=>a+(taskEstimate(t)||0),0);
 const en=StudyI18n.language==='en';
 $('#today-progress-heading').textContent=en?`${pending.length} active tasks for today`:`${pending.length} offene Aufgaben für heute`;
 $('#today-progress-detail').textContent=en?`${recentDone.length} completed in the last 24 hours · ${pending.length} open`:`${recentDone.length} in den letzten 24 Stunden erledigt · ${pending.length} offen`;
 $('#today-estimate').textContent=`${fmt(minutes*60)} geplant`;
 const todayCard=(t,completed=false)=>`<article class="today-task panel ${completed?'is-recently-completed':''}"><div class="today-task-icon" style="background:${subject(t.subject_id)?.color||COLORS[0]}">${escapeHtml((subject(t.subject_id)?.name||'F')[0])}</div><div class="today-task-body"><div class="today-task-subject">${escapeHtml(subject(t.subject_id)?.name||'Fach')}</div>${taskParentText(t)}<h3 class="${t.status==='done'?'struck':''}">${escapeHtml(t.title)}</h3><p><span>${taskEstimateText(t)}${taskEstimate(t)==null?'':' geschätzt'}</span> · <span>${fmt(t.parent_id?secondsByTask(t.id):taskSeconds(t))} erfasst</span></p>${t.next_action?`<p class="productivity-next">Nächster Schritt: ${escapeHtml(t.next_action)}</p>`:''}${reviewSummary(t)}</div><div class="today-task-actions">${todayButton(t)}<button class="btn outline" data-task-check="${escapeHtml(t.id)}">${t.status==='done'?'↶':'✓'} ${t.status==='done'?'Öffnen':'Erledigen'}</button><button class="btn outline" data-task-edit="${escapeHtml(t.id)}" aria-label="Aufgabe bearbeiten">Bearbeiten</button><button class="btn outline" data-task-review="${escapeHtml(t.id)}">Bewerten</button>${t.status!=='done'?`<button class="btn primary" data-task-start="${escapeHtml(t.id)}">${icon('play')} Start</button>`:''}</div></article>`;
 $('#today-task-list').innerHTML=pending.length?pending.map(t=>todayCard(t)).join(''):(en?'<div class="panel today-empty">No unfinished tasks selected. Choose a task on Kanban.</div>':'<div class="panel today-empty">Keine offenen Aufgaben ausgewählt. Markiere eine Aufgabe im Kanban-Board.</div>');
 const completedSection=$('#today-completed-section');
 completedSection.hidden=recentDone.length===0;
 $('#today-completed-count').textContent=`(${recentDone.length})`;
 $('#today-completed-list').innerHTML=recentDone.map(t=>todayCard(t,true)).join('');
}
function taskCard(t){
 const children=childrenOf(t.id),used=t.parent_id?secondsByTask(t.id):taskSeconds(t),estimate=taskEstimate(t),planned=estimate==null?null:estimate*60;
 const percent=planned?Math.min(100,used/planned*100):0,delta=planned==null?null:(used-planned)/60,sub=subject(t.subject_id);
 const tagHtml=t.tags.map(id=>`<span class="small-tag">${escapeHtml(tagById(id)?.name||'Tag')}</span>`).join('');
 const deltaText=t.status==='done'&&used&&delta!=null?`<span class="task-variance ${delta<=0?'fast':'slow'}">${delta>0?'+':''}${Math.round(delta)} min</span>`:'';
 const doneChildren=children.filter(c=>c.status==='done').length;
 const relation=children.length?`<div class="subtasks-summary">${icon('checklist')} ${doneChildren} / ${children.length} Teilaufgaben erledigt</div>`:taskParentText(t);
 return `<article class="task-card ${t.parent_id?'is-child-task':'is-parent-task'}" draggable="true" data-task-card="${escapeHtml(t.id)}"><div class="task-top"><span class="task-subject"><i class="subject-dot" style="background:${sub?.color||COLORS[0]}"></i>${escapeHtml(sub?.name||'Fach')}</span><span class="task-priority ${t.priority}">${{high:'Wichtig',normal:'Normal',low:'Niedrig'}[t.priority]}</span></div><h3>${escapeHtml(t.title)}</h3>${relation}${t.next_action?`<p class="productivity-next">→ ${escapeHtml(t.next_action)}</p>`:''}${t.description?`<p class="task-desc">${escapeHtml(t.description)}</p>`:''}<div class="task-tags">${tagHtml}</div><div class="task-today-row">${todayButton(t)}</div>${reviewSummary(t)}<div class="task-meta"><span>${icon('clock')} ${planned==null?'Ohne Schätzung':fmt(planned)+' geplant'}</span><span>${icon('timer')} ${fmt(used)} ist</span></div>${planned!=null?`<div class="task-progress"><div style="width:${percent}%"></div></div>`:''}<div class="task-bottom"><div class="mini-actions"><button class="mini-btn task-check-btn" data-task-check="${escapeHtml(t.id)}" title="${t.status==='done'?'Wieder öffnen':'Erledigen'}">${icon(t.status==='done'?'chevron':'check')} ${t.status==='done'?'Öffnen':'Fertig'}</button><button class="mini-btn" data-task-start="${escapeHtml(t.id)}" ${t.status==='done'?'disabled':''}>${icon('play')} Start</button><button class="mini-btn secondary" data-task-edit="${escapeHtml(t.id)}" aria-label="Aufgabe bearbeiten">${icon('edit')}</button><button class="mini-btn secondary" data-task-review="${escapeHtml(t.id)}" title="Exercise bewerten">${icon('checklist')} ${t.exercise_review||t.exercise_review_gpt?'Bewertet':'Bewerten'}</button>${!t.parent_id?`<button class="mini-btn secondary" data-add-child="${escapeHtml(t.id)}" title="Teilaufgabe hinzufügen">${icon('plus')} Teil</button>`:''}</div>${deltaText}</div></article>`;
}

function renderBoard(){const filter=$('#task-filter-subject').value,search=$('#task-search').value.trim().toLocaleLowerCase('de-CH');const matched=state.tasks.filter(t=>!isArchivedTask(t)&&(filter==='all'||t.subject_id===filter)&&(!search||(t.title+' '+t.description+' '+(subject(t.subject_id)?.name||'')).toLocaleLowerCase('de-CH').includes(search)));for(const status of ['todo','doing','done']){const list=matched.filter(t=>t.status===status).sort((a,b)=>Number(!!a.parent_id)-Number(!!b.parent_id));$('#count-'+status).textContent=list.length;$('#list-'+status).innerHTML=list.map(taskCard).join('')||'<div class="task-placeholder">'+(status==='todo'?'Plane deine nächste Aufgabe.':status==='doing'?'Hier erscheinen aktive Aufgaben.':'Hier landen erledigte Aufgaben.')+'</div>'}renderArchive()}
function renderArchive(){if(!state)return;const archived=state.tasks.filter(isArchivedTask);
 $('#archive-count').textContent=archived.length;
 if($('#archive-content').hidden){$('#archive-results').replaceChildren();return;}
 const days=$('#archive-range').value,cutoff=dateCutoff(days),sid=$('#archive-subject').value,q=$('#archive-search').value.trim().toLocaleLowerCase();
 const filtered=archived.filter(t=>(days==='all'||new Date(t.completed_at)>=cutoff)&&(sid==='all'||t.subject_id===sid)&&(!q||[t.title,t.description,subject(t.subject_id)?.name,...(t.tags||[]).map(id=>tagById(id)?.name)].join(' ').toLocaleLowerCase().includes(q))).sort((a,b)=>b.completed_at.localeCompare(a.completed_at));
 $('#archive-results').innerHTML=filtered.map(t=>`<article class="archived-task"><div><div class="archive-meta"><span class="subject-dot" style="background:${subject(t.subject_id)?.color||COLORS[0]}"></span>${escapeHtml(subject(t.subject_id)?.name||(StudyI18n.language==='en'?'Subject':'Fach'))} · ${formatDate(t.completed_at)}${t.parent_id?' · ↳ '+escapeHtml(taskById(t.parent_id)?.title||(StudyI18n.language==='en'?'Subtask':'Teilaufgabe')):''}</div><h4>${escapeHtml(t.title)}</h4><div class="archive-tags">${t.tags.map(id=>`<span class="small-tag">${escapeHtml(tagById(id)?.name||'')}</span>`).join('')}</div>${reviewSummary(t)}<small>${taskEstimate(t)==null?'Ohne Schätzung':fmt(taskEstimate(t)*60)+' geplant'} · ${fmt(t.parent_id?secondsByTask(t.id):taskSeconds(t))} erfasst</small></div><div class="archive-actions"><button class="btn outline" data-task-edit="${escapeHtml(t.id)}" aria-label="Aufgabe bearbeiten">Bearbeiten</button><button class="btn outline" data-task-review="${escapeHtml(t.id)}">Bewertung</button><button class="btn outline" data-task-check="${escapeHtml(t.id)}">↶ Öffnen</button></div></article>`).join('')||'<div class="empty">Keine abgeschlossenen Aufgaben für diese Filter.</div>';}
function completedForInsights(){const days=$('#insights-range').value, selected=$('#insights-subject').value, cutoff=dateCutoff(days);return rootTasks().filter(t=>t.status==='done'&&t.completed_at&&new Date(t.completed_at)>=cutoff&&(selected==='all'||t.subject_id===selected))}
/* Local-time study pattern. New timer sessions provide exact focus intervals;
   for older sessions without intervals the model excludes known breaks and
   marks hourly placement as estimated. All filtering is client-side. */
function renderTiming(){
 const container=$('#timing-heatmap');if(!container||!state||!window.StudyTime)return;
 const view=$('#timing-view').value,subjectId=$('#insights-subject').value;
 const sessions=state.sessions.filter(s=>subjectId==='all'||s.subject_id===subjectId);
 const active=state.active_timer;
 if(active&&(!globalThis.ExamSpace||globalThis.ExamSpace.matches(active))&&(subjectId==='all'||active.subject_id===subjectId))sessions.push(active);
 const model=StudyTime.accumulate(sessions,view,Date.now());
 const english=StudyI18n.language==='en';
 const raw=view==='week-average'?model.values:model.totals;
 const maximum=Math.max(...raw,60),whole=raw.reduce((a,b)=>a+b,0);
 $('#timing-total').textContent=fmt(whole);
 $('#timing-subtitle').textContent=view==='week-average'?(english?`per active week · ${model.weekCount} week(s)`:`pro aktive Woche · ${model.weekCount} Woche(n)`):view==='week-total'?(english?'across all recorded weeks':'über alle erfassten Wochen'):(english?`within the last ${view} hours`:`in den letzten ${view} Stunden`);
 const labelHour=h=>`${pad(h)}:00`;
 const dayNames=english?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['Mo','Di','Mi','Do','Fr','Sa','So'];
 const cell=(v,info)=>{
   const level=v>0?Math.min(.98,.12+.85*Math.sqrt(v/maximum)):0;
   const tooltip=`${info} · ${fmt(v)}`+(view==='week-average'?(english?' / active week':' / aktive Woche'):'');
   return `<button type="button" class="timing-cell ${v?'has-time':''}" style="--heat-level:${level.toFixed(3)}" tabindex="0" data-chart-tip="${niceTooltip(tooltip)}" aria-label="${niceTooltip(tooltip)}"></button>`;
 };
 let html=`<div class="timing-row timing-hours"><span class="timing-day">${english?'Day':'Tag'}</span>`;
 for(let h=0;h<24;h++)html+=`<span class="timing-hour-label">${h%3===0?pad(h):''}</span>`;
 html+='</div>';
 if(view.startsWith('week')){
   for(let day=0;day<7;day++){
     html+=`<div class="timing-row"><span class="timing-day">${dayNames[day]}</span>`;
     for(let hour=0;hour<24;hour++)html+=cell(raw[day*24+hour],`${dayNames[day]} ${labelHour(hour)}–${labelHour((hour+1)%24)}`);
     html+='</div>';
   }
 }else{
   const groups=new Map();
   model.values.forEach((v,i)=>{
     const d=new Date(model.startHour+i*3600000);const key=dateKey(d);
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key).push({hour:d.getHours(),index:i,date:d});
   });
   for(const [key,slots] of groups){
     const first=slots[0].date;
     const label=first.toLocaleDateString(StudyI18n.locale(),{weekday:'short',day:'numeric',month:'short'});
     html+=`<div class="timing-row"><span class="timing-day">${escapeHtml(label)}</span>`;
     for(let h=0;h<24;h++){
       const entries=slots.filter(s=>s.hour===h);
       if(!entries.length){html+='<span class="timing-cell is-outside" aria-hidden="true"></span>';continue}
       const total=entries.reduce((n,e)=>n+raw[e.index],0);
       html+=cell(total,`${label} ${labelHour(h)}–${labelHour((h+1)%24)}`);
     }
     html+='</div>';
   }
 }
 container.innerHTML=html;
 $('#timing-note').textContent=model.estimated?
   (english?'Some older sessions only have start, duration and breaks; their hourly allocation is approximate. Newly tracked focus intervals are exact.':
     'Bei älteren Sessions ohne genaue Fokusintervalle ist die Verteilung nach Stunden näherungsweise. Neue Timer-Sessions sind genau.'):
   (english?'Focus time only. Breaks and pauses are excluded. Hover over a square for the duration.':
     'Nur Fokuszeit. Pausen und Unterbrechungen sind ausgeschlossen. Für die Dauer ein Feld berühren oder fokussieren.');
}
function renderInsights(){
 if(!state)return;
 renderCategoryInsights();
 const list=completedForInsights(), measured=list.filter(t=>taskEstimate(t)!=null&&taskSeconds(t)>0);
 const planned=measured.reduce((a,t)=>a+taskEstimate(t)*60,0), actual=measured.reduce((a,t)=>a+taskSeconds(t),0),diff=actual-planned;
 $('#ins-plan').textContent=fmt(planned);$('#ins-actual').textContent=fmt(actual);
 $('#ins-diff').textContent=measured.length?`${diff>0?'+':diff<0?'−':''}${fmt(Math.abs(diff))}`:'–';
 $('#ins-diff').style.color=diff<0?'#20ac92':diff>0?'#df906e':'';
 $('#ins-diff-caption').textContent=measured.length?`${Math.abs(Math.round(diff/Math.max(planned,1)*100))} % ${diff<=0?'schneller als geplant':'langsamer als geplant'}`:'Noch keine gemessenen Aufgaben';
 const days=$('#insights-range').value,subjectId=$('#insights-subject').value;
 $('#ins-breaks').textContent=fmt(recentSessions(days).filter(s=>subjectId==='all'||s.subject_id===subjectId).reduce((a,s)=>a+(s.break_seconds||0),0));
 const top=measured.slice().sort((a,b)=>b.completed_at.localeCompare(a.completed_at)).slice(0,6), max=Math.max(60,...top.map(t=>Math.max(taskEstimate(t)*60,taskSeconds(t))));
 $('#task-comparison').innerHTML=top.map(t=>`<div class="compare-row"><div class="compare-row-head"><strong>${escapeHtml(t.title)}</strong><span>${fmt(taskEstimate(t)*60)} / ${fmt(taskSeconds(t))}</span></div><div class="compare-bars"><div class="compare-track" tabindex="0" data-chart-tip="${niceTooltip('Schätzung: '+fmt(taskEstimate(t)*60))}"><div style="width:${taskEstimate(t)*60/max*100}%"></div></div><div class="compare-track actual" tabindex="0" data-chart-tip="${niceTooltip('Tatsächlich: '+fmt(taskSeconds(t)))}"><div style="width:${taskSeconds(t)/max*100}%"></div></div></div></div>`).join('')||'<div class="empty">Schließe eine Aufgabe mit Schätzung und Lernzeit ab, um die Zeiten zu vergleichen.</div>';
 const sorted=measured.slice().sort((a,b)=>a.completed_at.localeCompare(b.completed_at));let cumulative=0;
 const points=sorted.map(t=>{cumulative+=taskSeconds(t)-taskEstimate(t)*60;return {v:cumulative,t}});
 const trend=$('#accuracy-trend');
 if(!points.length){trend.innerHTML='<div class="empty">Hier wächst deine langfristige Planungskurve.</div>';$('#accuracy-explanation').textContent='';}
 else {const values=[0,...points.map(p=>p.v/60)],min=Math.min(...values),maxv=Math.max(...values),padY=Math.max(20,(maxv-min)*.12),lo=min-padY,hi=maxv+padY;
 const X=i=>25+(i/Math.max(points.length-1,1))*490,Y=v=>184-((v-lo)/(hi-lo))*160;
 const zeroY=Y(0),coord=points.map((p,i)=>`${X(i)},${Y(p.v/60)}`).join(' ');
 trend.innerHTML=`<svg viewBox="0 0 540 218" preserveAspectRatio="none" role="img" aria-label="Kumulierte Soll-Ist-Abweichung der Aufgaben"><line x1="24" y1="${zeroY}" x2="519" y2="${zeroY}" stroke="var(--line)" stroke-dasharray="5 6"/>${points.length>1?`<polyline points="${coord}" fill="none" stroke="var(--primary)" stroke-width="3" stroke-linecap="round"/>`:''}${points.map((p,i)=>`<circle cx="${X(i)}" cy="${Y(p.v/60)}" r="5" fill="var(--primary)" stroke="var(--surface)" stroke-width="2" tabindex="0" data-chart-tip="${niceTooltip(p.t.title+': '+Math.round(p.v/60)+' min kumuliert')}"></circle>`).join('')}<text x="25" y="209" fill="var(--muted)" font-size="11">${escapeHtml(formatDate(points[0].t.completed_at))}</text><text text-anchor="end" x="520" y="209" fill="var(--muted)" font-size="11">${escapeHtml(formatDate(points.at(-1).t.completed_at))}</text></svg>`;
 $('#accuracy-explanation').textContent=StudyI18n.language==='en'
  ?`${points.length} parent/standalone task${points.length===1?'':'s'} with tracked time · total ${fmt(Math.abs(diff))} ${diff<=0?'saved':'more used'}.`
  :`${points.length} Hauptaufgaben/eigenständige Aufgaben mit Zeiterfassung · insgesamt ${diff<=0?fmt(-diff)+' Zeit gespart':fmt(diff)+' mehr gebraucht'}.`;}
 // Show individual subtasks as well as roll-up parents, but use only root totals for aggregate KPIs.
 const rows=state.tasks.filter(t=>t.status==='done'&&t.completed_at&&new Date(t.completed_at)>=dateCutoff(days)&&(subjectId==='all'||t.subject_id===subjectId)).sort((a,b)=>b.completed_at.localeCompare(a.completed_at));
 $('#insights-table').innerHTML=rows.map(t=>{const used=t.parent_id?secondsByTask(t.id):taskSeconds(t), estimate=taskEstimate(t), delta=estimate==null?null:used-estimate*60, hasTime=used>0;
 return `<tr><td><strong>${escapeHtml(t.title)}</strong>${t.parent_id?`<br><small>↳ ${escapeHtml(taskById(t.parent_id)?.title||(StudyI18n.language==='en'?'Parent task':'Hauptaufgabe'))} · Teilaufgabe</small>`:''}</td><td>${escapeHtml(subject(t.subject_id)?.name||'')}</td><td>${estimate==null?'–':fmt(estimate*60)}</td><td>${hasTime?fmt(used):'Nicht erfasst'}</td><td>${hasTime&&delta!=null?`<span class="delta ${delta<=0?'fast':'slow'}">${delta>0?'+':delta<0?'−':''}${fmt(Math.abs(delta))}</span>`:'–'}</td><td><span class="badge done">Erledigt</span></td></tr>`}).join('')||'<tr><td colspan="6" class="empty">Noch keine abgeschlossenen Aufgaben im Zeitraum.</td></tr>';
}

function renderCategoryInsights(){const range=$('#insights-range').value,subjectId=$('#insights-subject').value;
 const en=StudyI18n.language==='en',sessions=periodSessions(range).filter(s=>subjectId==='all'||s.subject_id===subjectId);
 const counts=new Map();for(const s of sessions){const key=sessionCategory(s)||'__none__';counts.set(key,(counts.get(key)||0)+(Number(s.duration_seconds)||0))}
 const total=totalSeconds(sessions);const entries=[...counts].map(([id,sec])=>({id,sec,label:id==='__none__'?(en?'Uncategorized':'Ohne Kategorie'):(tagById(id)?.name||(en?'Deleted category':'Gelöschte Kategorie')),color:id==='__none__'?'#96a0b5':tagById(id)?.color||'#96a0b5'})).sort((a,b)=>b.sec-a.sec);
 $('#category-total').textContent=fmt(total)+' erfasst';$('#category-breakdown').innerHTML=entries.map(item=>`<div class="category-row" tabindex="0" data-chart-tip="${niceTooltip(item.label+' · '+fmt(item.sec)+' · '+(total?Math.round(item.sec/total*100):0)+' %')}"><div class="category-name"><span class="category-dot" style="background:${item.color}"></span><strong>${escapeHtml(item.label)}</strong><b>${fmt(item.sec)}</b><small>${total?Math.round(item.sec/total*100):0} %</small></div><div class="category-track"><div style="width:${total?item.sec/total*100:0}%;background:${item.color}"></div></div></div>`).join('')||'<div class="empty">Noch keine Lernzeiten in diesem Zeitraum.</div>'}
function historyActions(s){
 return `<span class="history-actions"><button class="tiny-icon-btn" data-session-edit="${escapeHtml(s.id)}" title="Eintrag bearbeiten">${icon('edit')}</button>
 <button type="button" class="tiny-icon-btn" data-session-delete="${escapeHtml(s.id)}" title="Eintrag löschen" aria-label="Eintrag löschen">${icon('trash')}</button></span>`
}
async function deleteSession(id){
 const s=state.sessions.find(row=>row.id===id);
 if(!s)return false;
 const question='Lerneinheit dauerhaft löschen?';
 const title=s.title||taskById(s.task_id)?.title||subject(s.subject_id)?.name;
 const time=new Date(s.started_at).toLocaleTimeString(StudyI18n.locale(),{hour:'2-digit',minute:'2-digit'});
 if(!confirm(`${StudyI18n.language==='en'?StudyI18n.translate(question):question}\n${title} · ${formatDate(s.started_at)} ${time} · ${fmt(s.duration_seconds)}`))return false;
 if(!await mutate('/api/sessions/'+encodeURIComponent(id),'DELETE',{expected_user_id:user.id}))return false;
 toast('Lernzeit gelöscht.');
 return true;
}
function renderHistory(){const filter=$('#history-subject').value,range=$('#history-range').value,q=$('#session-search').value.trim().toLowerCase();const entries=recentSessions(range).filter(s=>(filter==='all'||s.subject_id===filter)&&(!q||(s.title+' '+s.notes+' '+sessionAssignment(s)).toLowerCase().includes(q))).sort((a,b)=>b.started_at.localeCompare(a.started_at));$('#history-count').textContent=`${entries.length} Sessions`;$('#history-total').textContent=fmt(entries.reduce((a,s)=>a+s.duration_seconds,0));$('#history-table').innerHTML=entries.map(s=>`<tr><td><strong>${escapeHtml(s.title||taskById(s.task_id)?.title||'Lerneinheit')}</strong><br><small>${escapeHtml(sessionAssignment(s))}${s.tags.length?' · '+s.tags.map(id=>escapeHtml(tagById(id)?.name||'')).join(', '):''}</small>${historyActions(s)}</td><td>${escapeHtml(subject(s.subject_id)?.name||'Unbekannt')}</td><td>${formatDate(s.started_at)}</td><td><strong>${fmt(s.duration_seconds)}</strong></td><td>${fmt(s.break_seconds||0)}</td><td>${historyActions(s)}</td></tr>`).join('')||'<tr><td colspan="6" class="empty">Noch keine Lerneinheiten.</td></tr>'}
function renderSubjects(){const weeks=sessionForWeek();const groupBySem=[...state.semesters.map(x=>({id:x.id,name:x.name})),{id:null,name:'Ohne Semester'}];$('#semester-groups').innerHTML=groupBySem.map(group=>{const list=state.subjects.filter(s=>(s.semester_id||null)===group.id);if(!list.length&&group.id===null&&state.semesters.length)return '';const cards=list.map(s=>{const time=weeks.filter(x=>x.subject_id===s.id).reduce((a,x)=>a+x.duration_seconds,0),goal=(s.weekly_goal_minutes||0)*60,done=state.tasks.filter(t=>t.subject_id===s.id&&t.status==='done').length,total=state.tasks.filter(t=>t.subject_id===s.id).length;return `<article class="subject-card"><div class="subject-card-head"><span class="subject-symbol" style="background:${s.color}">${escapeHtml(s.name.charAt(0))}</span><button class="tiny-icon-btn" data-subject-edit="${escapeHtml(s.id)}" title="Bearbeiten">${icon('edit')}</button></div><h3>${escapeHtml(s.name)} ${s.archived?`<span class="badge">${StudyI18n.language==='en'?'Archived':'Archiviert'}</span>`:''}</h3><p>${done} von ${total} Aufgaben abgeschlossen</p><div class="subject-info"><span>${goal?'Wochenfortschritt':'Diese Woche'}</span><strong>${fmt(time)}${goal?' / '+fmt(goal):''}</strong></div>${goal?`<div class="progress-line"><div style="width:${Math.min(100,time/goal*100)}%;background:${s.color}"></div></div>`:''}<div class="subject-footer"><span>Gesamte Lernzeit</span><strong>${fmt(state.sessions.filter(x=>x.subject_id===s.id).reduce((a,x)=>a+x.duration_seconds,0))}</strong></div></article>`}).join('');return `<div class="semester-block"><div class="semester-heading"><div><span class="eyebrow">SEMESTER</span><h2>${escapeHtml(group.name)}</h2><small>${list.length} Fächer</small></div>${group.id?`<div class="semester-actions"><button class="btn outline" data-semester-edit="${escapeHtml(group.id)}">Bearbeiten</button><button class="tiny-icon-btn" title="Semester entfernen (Fächer bleiben erhalten)" data-semester-delete="${escapeHtml(group.id)}">${icon('trash')}</button></div>`:''}</div><div class="subject-cards">${cards||'<div class="empty">Noch keine Fächer zugeordnet.</div>'}</div></div>`}).join('')}

// Import assistant selects internal IDs from the signed-in user's current profile.
// Source-specific instructions are constructed locally and never sent to an AI service.
function renderAgentBuilder(){
 const W=window.StudyImportWizard, panel=$('#agent-import-panel');if(!W||!panel||!state)return;
 const de=StudyI18n.language!=='en',lang=de?'de':'en';
 const subjectSelect=$('#agent-subject'),parentSelect=$('#agent-parent'),sourceSelect=$('#agent-source');
 const oldSubject=subjectSelect.value,oldParent=parentSelect.value,oldSource=sourceSelect.value||'email';
 const available=state.subjects.slice().sort((a,b)=>a.name.localeCompare(b.name));
 subjectSelect.innerHTML=`<option value="">${de?'Fach wählen …':'Choose a subject…'}</option>`+available.map(s=>`<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}${s.semester_id?' · '+escapeHtml(state.semesters.find(x=>x.id===s.semester_id)?.name||''):''}</option>`).join('');
 subjectSelect.value=available.some(s=>s.id===oldSubject)?oldSubject:'';
 const selected=available.find(s=>s.id===subjectSelect.value);
 const parents=selected?state.tasks.filter(t=>t.subject_id===selected.id&&!t.parent_id):[];
 parentSelect.innerHTML=`<option value="">${de?'Keine – neue Hauptaufgabe oder einzelne Tasks':'None – create a new parent or standalone tasks'}</option>`+parents.map(t=>`<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)}</option>`).join('');
 parentSelect.disabled=!selected;
 parentSelect.value=parents.some(t=>t.id===oldParent)?oldParent:'';
 sourceSelect.innerHTML=W.sourceOptions(lang).map(t=>`<option value="${escapeHtml(t.id)}">${escapeHtml(t.label)}</option>`).join('');
 sourceSelect.value=W.sourceKeys.includes(oldSource)?oldSource:'email';
 const labels=de?{title:'Import-Assistent · Agentenanleitung',sub:'Fach und optional Hauptaufgabe wählen. Quelle auswählen und die Anleitung kopieren.',subject:'Ziel-Fach / Modul',parent:'Bestehende Hauptaufgabe (optional)',source:'Quelle / Anleitungstyp',preview:'Agentenanleitung (Markdown)',copy:'Anleitung kopieren',download:'Markdown speichern',hint:'Antwort unten direkt einfügen, als JSON-Datei hochladen oder in den Polybox-Eingangsordner legen. Kein automatischer Zugriff auf E-Mails.',missing:'Wähle ein bestehendes Fach, damit der Agent eine gültige ID erhält.'}:{title:'Import assistant · Agent instructions',sub:'Choose a subject and optionally an existing parent task, then copy the source-specific instructions.',subject:'Target subject / module',parent:'Existing parent task (optional)',source:'Source / instruction type',preview:'Agent instructions (Markdown)',copy:'Copy instructions',download:'Save Markdown',hint:'Paste the response below, upload a JSON file or use your private Polybox inbox. Emails are not fetched automatically.',missing:'Select an existing subject so the agent receives a valid ID.'};
 for(const [id,key] of [['agent-title','title'],['agent-subtitle','sub'],['agent-subject-label','subject'],['agent-parent-label','parent'],['agent-source-label','source'],['agent-preview-label','preview'],['agent-import-hint','hint']])$('#'+id).textContent=labels[key];
 $('#agent-copy').textContent=labels.copy;$('#agent-download').textContent=labels.download;
 $('#agent-paste-title').textContent=de?'Bot-Antwort direkt einfügen':'Paste agent response';
 $('#agent-paste-hint').textContent=de?'Rohes JSON oder den vollständigen JSON-Codeblock einfügen. Es gilt dieselbe Importprüfung wie beim Datei-Upload.':'Paste raw JSON or the complete JSON code block. The same validation as file upload applies.';
 $('#agent-paste-json').placeholder=de?'JSON-Antwort hier einfügen …':'Paste JSON response here…';
 $('#agent-paste-submit').textContent=de?'JSON direkt importieren':'Import pasted JSON';
 const parent=parents.find(t=>t.id===parentSelect.value)||null;
 const semester=state.semesters.find(x=>x.id===selected?.semester_id)||null;
 $('#agent-selected-context').textContent=selected?`${de?'Fach-ID':'Subject ID'}: ${selected.id}${parent?'  ·  '+(de?'Hauptaufgaben-ID':'Parent task ID')+': '+parent.id:''}`:labels.missing;
 const ready=!!selected;$('#agent-copy').disabled=!ready;$('#agent-download').disabled=!ready;
 $('#agent-instructions').value=ready?W.build({lang,source:sourceSelect.value,subject:selected,parent,semester}):'';
}
async function copyAgentInstructions(){
 const text=$('#agent-instructions').value;if(!text)return;
 try{await navigator.clipboard.writeText(text)}catch{const field=$('#agent-instructions');field.focus();field.select();if(!document.execCommand('copy')){toast('Clipboard unavailable',true);return}}
 toast(StudyI18n.language==='en'?'Agent instructions copied.':'Agentenanleitung kopiert.');
}
function downloadAgentInstructions(){
 const content=$('#agent-instructions').value;if(!content)return;
 const source=$('#agent-source').value,lang=StudyI18n.language==='en'?'en':'de';
 const blob=new Blob([content],{type:'text/markdown;charset=utf-8'}),url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=`studytracker-import-${source}-${lang}.md`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function importPastedTasks(){
 const field=$('#agent-paste-json'),button=$('#agent-paste-submit'),status=$('#agent-paste-status');
 if(button.disabled||!user)return;
 const original=field.value,owner=user.id??user.username;
 const en=StudyI18n.language==='en';
 let body;
 try{body=StudyImportWizard.parseTaskImport(original)}
 catch(e){status.textContent=(en?'Invalid JSON: ':'Ungültiges JSON: ')+e.message;status.dataset.error='true';return}
 button.disabled=true;field.readOnly=true;status.dataset.error='false';status.textContent=en?'Importing…':'Import läuft …';
 try{
  const result=await mutate('/api/import/tasks','POST',body);
  if((user?.id??user?.username)!==owner)return;
  if(!result){status.dataset.error='true';status.textContent=en?'Import failed. See the error message; your JSON was kept.':'Import fehlgeschlagen. Siehe Fehlermeldung; dein JSON bleibt erhalten.';return}
  if(field.value===original)field.value='';
  const message=en?result.added+' tasks imported, '+result.skipped+' duplicates skipped.':result.added+' Aufgaben importiert, '+result.skipped+' Duplikate übersprungen.';
  status.textContent=message;toast(message);
 }finally{button.disabled=false;field.readOnly=false}
}
function showPasswordControls(){
 const checkbox=$('#account-password-required');if(!checkbox||!user)return;
 const current=!!user.password_required,wants=checkbox.checked,changing=wants!==current;
 const oldWrap=$('#account-password-current-wrap'),newWrap=$('#account-password-new-wrap');
 oldWrap.hidden=!changing||wants;newWrap.hidden=!changing||!wants;
 $('#account-password-current').required=changing&&!wants;
 $('#account-password-new').required=changing&&wants;
 const en=StudyI18n.language==='en';
 $('#account-security-current').textContent=en
  ?(current?'Your account currently requires a password.':'Your account currently allows sign-in without a password.')
  :(current?'Dieses Konto ist momentan mit Passwort geschützt.':'Dieses Konto kann momentan ohne Passwort geöffnet werden.');
 $('#account-password-warning').textContent=en
  ?'Without a password, anyone who can reach this local app can access your profile. Polybox files are not encrypted by this setting.'
  :'Ohne Passwort kann jeder mit Zugriff auf diese lokale App dein Profil öffnen. Polybox-Dateien werden durch diese Einstellung nicht verschlüsselt.';
}
async function savePasswordChoice(event){
 event.preventDefault();
 if(!user)return;
 const checkbox=$('#account-password-required'),desired=checkbox.checked;
 if(desired===!!user.password_required){toast(StudyI18n.language==='en'?'No change to save.':'Keine Änderung zu speichern.');return}
 const body={password_required:desired};
 if(desired)body.new_password=$('#account-password-new').value;
 else body.current_password=$('#account-password-current').value;
 const button=$('#account-password-form button[type="submit"]');button.disabled=true;
 try{
  const result=await api('/api/auth/password','PATCH',body);
  user={...user,...result.user};
  $('#account-password-current').value='';$('#account-password-new').value='';
  checkbox.checked=!!user.password_required;
  showPasswordControls();
  toast(StudyI18n.language==='en'?'Sign-in protection updated.':'Anmeldeschutz aktualisiert.');
 }catch(e){toast(e.message,true)}
 finally{button.disabled=false}
}
async function renderSettings(){
 $('#account-password-required').checked=!!user.password_required;showPasswordControls();
 $('#weekly-goal').value=state.settings.weekly_goal_minutes==null?'':state.settings.weekly_goal_minutes/60;$('#tags-container').innerHTML=state.tags.map(t=>`<div class="tag-item">${escapeHtml(t.name)}<button data-tag-delete="${t.id}" title="Tag löschen">×</button></div>`).join('')||'<span class="tiny-note">Noch keine Tags.</span>';$('#inbox-path').textContent=`data/inbox/${user.username}/`;
 $('#user-create-form').hidden=user.role!=='admin';$('#admin-hint').hidden=user.role==='admin';if(user.role==='admin'){try{const {users}=await api('/api/users');$('#user-list').innerHTML=users.map(u=>`<div class="user-item"><span class="user-circle">${escapeHtml(u.display_name[0])}</span><strong>${escapeHtml(u.display_name)}</strong><span>@${escapeHtml(u.username)}</span><span class="badge">${u.role==='admin'?'Admin':'User'}</span></div>`).join('')}catch(e){$('#user-list').textContent=e.message}}else $('#user-list').innerHTML=`<div class="user-item"><span class="user-circle">${escapeHtml(user.display_name[0])}</span><strong>${escapeHtml(user.display_name)}</strong><span>@${escapeHtml(user.username)}</span></div>`;renderAgentBuilder();}
function modalClose(){
 const finishedReview=modalKind==='exercise-review'?editId:null;
 $('#modal-layer').hidden=true;$('#modal-content').innerHTML='';modalKind=null;editId=null;
 if(finishedReview&&typeof CustomEvent==='function'&&typeof document.dispatchEvent==='function')
  document.dispatchEvent(new CustomEvent('studytracker:assessment-closed',{detail:{taskId:finishedReview}}));
}
function modalOpen(kind,title,eyebrow,html){modalKind=kind;$('#modal-title').textContent=title;$('#modal-eyebrow').textContent=eyebrow;$('#modal-content').innerHTML=html;$('#modal-layer').hidden=false}
function subjectOptions(selected=null){return activeSubjects().concat(state.subjects.filter(s=>s.archived&&s.id===selected)).map(s=>`<option value="${escapeHtml(s.id)}" ${s.id===selected?'selected':''}>${escapeHtml(s.name)}</option>`).join('')}
function modalTagHtml(){return state.tags.map(t=>`<button type="button" class="tag-select ${modalTags.has(t.id)?'selected':''}" data-modal-tag="${t.id}">${escapeHtml(t.name)}</button>`).join('')||'<small>Noch keine Tags vorhanden.</small>'}
function parentOptions(subjectId, selected=null, exclude=null){return '<option value="">Eigenständige Aufgabe</option>'+state.tasks.filter(t=>t.subject_id===subjectId&&!t.parent_id&&t.id!==exclude).map(t=>`<option value="${escapeHtml(t.id)}" ${selected===t.id?'selected':''}>${escapeHtml(t.title)}</option>`).join('')}
function refreshParentOptions(){const el=$('#f-parent');if(!el)return;const prev=el.value;el.innerHTML=parentOptions($('#f-subject').value,prev,editId);if(![...el.options].some(o=>o.value===prev))el.value=''}
// Exercise assessment is a single optional record on the task, NOT one per attempt.
const REVIEW_FIELDS = ['difficulty','outcome','issue','help_total','help_chatgpt'];
const REVIEW_ISSUES = ['concept','approach','calculation','implementation','instructions','careless','time','verification'];
const REVIEW_TEXT = {
 de:{title:'Exercise bewerten',hint:'Alles ist freiwillig. Lass einzelne Felder oder die gesamte Bewertung leer.',difficulty:'Wie schwierig war die Aufgabe?',outcome:'Konntest du die Aufgabe korrekt lösen?',issue:'Was war das Hauptproblem?',help_total:'Wie viel Hilfe hast du insgesamt gebraucht?',help_chatgpt:'Wie viel davon kam von ChatGPT?',skip:'Überspringen',save:'Bewertung speichern',copy:'Prompt kopieren',apply:'ChatGPT-Antwort übernehmen',paste:'ChatGPT-Antwort hier als JSON einfügen (optional)',prompt:'ChatGPT zur Einschätzung nutzen',unknown:'Keine Angabe',zero:'Keine',correct:'Vollständig richtig',partial:'Teilweise richtig',incorrect:'Nicht richtig',issues:['Konzept nicht verstanden','Lösungsansatz nicht gefunden','Rechenfehler','Implementierungsfehler','Aufgabenstellung missverstanden','Flüchtigkeitsfehler','Zeitmanagement / zu langsam','Lösung nicht überprüft'],note:'ChatGPT bewertet nur, was aus dem Chatverlauf belegbar ist. Du bestätigst alle Werte selbst.'},
 en:{title:'Rate exercise',hint:'Every field is optional, including the entire assessment.',difficulty:'How difficult was the exercise?',outcome:'Did you solve it correctly?',issue:'What was the main problem?',help_total:'How much help did you need overall?',help_chatgpt:'How much of that help came from ChatGPT?',skip:'Skip',save:'Save assessment',copy:'Copy prompt',apply:'Apply ChatGPT response',paste:'Paste ChatGPT JSON response here (optional)',prompt:'Ask ChatGPT to assess your independence',unknown:'Not rated',zero:'None',correct:'Completely correct',partial:'Partially correct',incorrect:'Incorrect',issues:['Concept not understood','Could not find an approach','Calculation error','Implementation error','Misread instructions','Careless mistake','Time management / too slow','Did not verify the solution'],note:'ChatGPT should only infer what the conversation supports. Review all suggestions yourself.'}
};
function reviewLang(){return REVIEW_TEXT[StudyI18n.language==='en'?'en':'de']}
function scoreButtons(field, start, lang){
 const chosen=reviewDraft[field];
 const opts=[null,...Array.from({length:6-start},(_,i)=>i+start)];
 return `<div class="review-score-group" role="group" aria-label="${escapeHtml(lang[field])}">${opts.map(v=>`<button type="button" class="review-score ${chosen===v?'selected':''}" data-review-score="${field}" data-review-value="${v===null?'':v}" aria-pressed="${chosen===v}">${v===null?'—':v}</button>`).join('')}</div><div class="review-ends"><small>${start===0?escapeHtml(lang.zero):'1'}</small><small>${start===0?'5':'5'}</small></div>`;
}
function reviewPromptFor(t,lang){return StudyExerciseReview.buildReviewPrompt(t,StudyI18n.language)}
function renderReviewControls(){
 const l=reviewLang(), host=$('#review-fields');if(!host)return;
 host.innerHTML=`<label class="review-field">${l.difficulty}${scoreButtons('difficulty',1,l)}</label>
 <label class="review-field">${l.outcome}<select id="review-outcome"><option value="">${l.unknown}</option>${['correct','partial','incorrect'].map(x=>`<option value="${x}" ${reviewDraft.outcome===x?'selected':''}>${l[x]}</option>`).join('')}</select></label>
 <label class="review-field">${l.issue}<select id="review-issue"><option value="">${l.unknown}</option>${REVIEW_ISSUES.map((x,i)=>`<option value="${x}" ${reviewDraft.issue===x?'selected':''}>${l.issues[i]}</option>`).join('')}</select></label>
 <label class="review-field">${l.help_total}${scoreButtons('help_total',0,l)}</label>
 <label class="review-field">${l.help_chatgpt}${scoreButtons('help_chatgpt',0,l)}</label>`;
}

/* v4.3: human answers and GPT suggestions remain distinct. */
function gptAssessmentFromDialog(){
 const raw=$('#review-json')?.value.trim()||'';
 if(!raw)return {data:reviewGptCleared?null:reviewGptDraft,error:null,saved:!reviewGptCleared&&!!reviewGptDraft};
 try{return {data:StudyExerciseReview.parseFeedback(raw),error:null,saved:!!reviewGptDraft&&!reviewGptCleared&&raw===reviewGptOriginalText}}
 catch(e){return {data:null,error:e.message,saved:false}}
}
function assessmentLabel(key,value){
 const en=StudyI18n.language==='en';
 if(value==null)return '—';
 if(key==='outcome')return (en?{correct:'Correct',partial:'Partially correct',incorrect:'Incorrect'}:{correct:'Richtig',partial:'Teilweise richtig',incorrect:'Falsch'})[value]||value;
 if(key==='issue'){const n=REVIEW_ISSUES.indexOf(value);return reviewLang().issues[n]||value}
 return value+'/5';
}
function renderReviewComparison(){
 const host=$('#review-source-comparison');if(!host||!reviewDraft)return;
 const en=StudyI18n.language==='en',g=gptAssessmentFromDialog();
 const source=$('#review-gpt-status');
 if(source){
  const entered=!!$('#review-json')?.value.trim(),corePresent=REVIEW_FIELDS.some(k=>g.data?.[k]!=null);
  let message=g.error?(en?'JSON error: ':'JSON-Fehler: ')+g.error
   :reviewGptCleared&&!entered?(en?'GPT feedback will be removed when you save.':'GPT-Feedback wird beim Speichern gelöscht.')
   :g.saved?(en?'Saved GPT feedback — stored separately from yours.':'Gespeichertes GPT-Feedback – getrennt von deiner Bewertung.')
   :entered?(en?'Unsaved GPT preview — click Save GPT feedback below.':'Ungesicherte GPT-Vorschau – unten GPT-Feedback speichern.')
   :g.data?(en?'Saved GPT feedback.':'Gespeichertes GPT-Feedback.')
   :(en?'No GPT feedback yet.':'Noch kein GPT-Feedback.');
  if(!g.error&&g.data&&!corePresent)message+=' '+(en?'No difficulty, outcome, issue or help ratings were supplied; those comparison cells are blank. Other feedback can still be saved.':'Keine Schwierigkeit, kein Ergebnis, Hauptproblem oder Hilfebewertungen vorhanden; diese Vergleichsfelder bleiben leer. Andere Angaben lassen sich trotzdem speichern.');
  if(source.textContent!==message)source.textContent=message;
  source.classList.toggle('error',!!g.error);
 }
 const keys=REVIEW_FIELDS,labels=reviewLang();const cols=en?['My rating','ChatGPT rating']:['Meine Bewertung','ChatGPT-Bewertung'];
 host.innerHTML='<h3>'+(en?'Compare assessments':'Bewertungen vergleichen')+'</h3><div class="review-compare-head"><span></span><strong>'+cols[0]+'</strong><strong>'+cols[1]+'</strong><span></span></div>'+keys.map(k=>{
  const mine=reviewDraft[k],other=g.data?.[k]??null;
  const canUse=!g.error&&other!=null&&mine!==other;
  return '<div class="review-compare-row"><span>'+escapeHtml(labels[k])+'</span><strong>'+escapeHtml(assessmentLabel(k,mine))+'</strong><strong class="review-gpt-value">'+escapeHtml(assessmentLabel(k,other))+'</strong><span>'+(canUse?'<button type="button" class="review-use" data-review-use="'+k+'">'+(en?'Use GPT':'Übernehmen')+'</button>':'')+'</span></div>';
 }).join('');
}
function enhanceReviewDialog(task){
 const en=StudyI18n.language==='en',form=$('#review-form');if(!form)return;
 const rating=$('#review-fields');
 rating.insertAdjacentHTML('beforebegin','<div class="review-source-header"><span class="review-source-number">1</span><div><h3>'+(en?'My assessment':'Meine Einschätzung')+'</h3><small>'+(en?'Your personal rating; every field is optional.':'Deine eigene Einschätzung; alles freiwillig.')+'</small></div></div>');
 rating.classList.add('review-self-fields');
 const ai=form.querySelector('.review-ai');ai.open=true;
 ai.querySelector('summary').textContent=en?'2 · ChatGPT’s assessment':'2 · ChatGPT-Einschätzung';
 const old=ai.querySelector('.inside-hint');if(old)old.textContent=en?'GPT feedback is saved separately after clicking Save. Your own rating is never replaced automatically.':'GPT-Feedback wird erst nach Klick auf Speichern separat abgelegt; deine Bewertung bleibt unverändert.';
 const prompt=$('#review-prompt');const details=document.createElement('details');details.className='review-prompt-details';
 const summary=document.createElement('summary');summary.textContent=en?'Show copyable prompt':'Kopierbaren Prompt anzeigen';details.append(summary);prompt.before(details);details.append(prompt);
 const paste=$('#review-json');paste.placeholder=en?'Paste actual ChatGPT JSON here…':'Tatsächliches ChatGPT-JSON hier einfügen…';
 const sample=JSON.stringify({difficulty:3,outcome:'partial',issue:'approach',issues:['approach'],help_total:2,help_chatgpt:2,chatgpt_interventions:['hint']},null,2);
 paste.parentElement.insertAdjacentHTML('afterend','<div id="review-gpt-status" role="status" aria-live="polite"></div><div class="review-gpt-actions"><button type="submit" class="btn primary" id="review-save-gpt">'+(en?'Save GPT feedback':'GPT-Feedback speichern')+'</button><button type="button" class="btn outline" id="review-clear-gpt">'+(en?'Clear saved GPT feedback':'GPT-Feedback löschen')+'</button></div><details class="review-example"><summary>'+(en?'Example JSON (not saved)':'JSON-Beispiel (nicht gespeichert)')+'</summary><pre>'+escapeHtml(sample)+'</pre></details>');
 const apply=$('#review-apply');if(apply)apply.remove();
 form.querySelector('.modal-actions').insertAdjacentHTML('beforebegin','<section id="review-source-comparison" class="review-source-comparison"></section>');
 reviewGptDraft=task.exercise_review_gpt||null;reviewGptCleared=false;
 reviewGptOriginalText=reviewGptDraft?JSON.stringify(reviewGptDraft,null,2):'';
 if(reviewGptDraft)paste.value=reviewGptOriginalText;
 renderReviewComparison();
}

function openTaskReview(id, source=taskById(id)){
 const t=source;if(!t)return;
 const l=reviewLang();editId=id;reviewDraft=Object.fromEntries(REVIEW_FIELDS.map(k=>[k,t.exercise_review?.[k]??null]));reviewPrompt=reviewPromptFor(t,l);reviewAppliedJson='';reviewManualFields=new Set();
 modalOpen('exercise-review',l.title,'EXERCISE · REVIEW',`<form class="modal-form" id="review-form"><p class="inside-hint">${l.hint}</p><div id="review-fields"></div><div class="review-copy-shortcut"><span>${l.prompt}</span><button class="btn outline" type="button" id="review-copy">${icon('copy')} ${l.copy}</button></div><details class="review-ai"><summary>${StudyI18n.language==='en'?'Show prompt and paste response':'Prompt anzeigen und Antwort einfügen'}</summary><p class="inside-hint">${l.note} ${StudyI18n.language==='en'?'Pasted JSON is also included when you click Save; manual choices take precedence.':'Eingefügtes JSON wird auch beim Speichern übernommen; manuelle Angaben haben Vorrang.'}</p><textarea id="review-prompt" readonly rows="7">${escapeHtml(reviewPrompt)}</textarea><label>${l.paste}<textarea id="review-json" rows="5" placeholder='{"difficulty": null, "outcome": null, "issue": null, "help_total": null, "help_chatgpt": null}'></textarea></label><button class="btn outline" type="button" id="review-apply">${l.apply}</button></details><div class="modal-actions"><span class="spacer"></span><button class="btn outline" type="button" data-modal-cancel>${l.skip}</button><button class="btn primary" type="submit">${l.save}</button></div></form>`);
 renderReviewControls();enhanceReviewDialog(t);
}
function parseReviewJson(text){
 return StudyExerciseReview.applySuggestion(text,reviewDraft,reviewManualFields);
}
function reviewSummary(t){
 const en=StudyI18n.language==='en',result=[];
 for(const [name,r] of [[en?'Mine':'Ich',t.exercise_review],['GPT',t.exercise_review_gpt]]){
  if(!r)continue;const details=[];
  if(r.difficulty!=null)details.push((en?'Difficulty ':'Schwierigkeit ')+r.difficulty+'/5');
  if(r.outcome)details.push(assessmentLabel('outcome',r.outcome));
  if(r.help_total!=null)details.push((en?'Help ':'Hilfe ')+r.help_total+'/5');
  if(r.help_chatgpt!=null)details.push('ChatGPT '+r.help_chatgpt+'/5');
  result.push('<span class="review-summary-part"><strong>'+name+':</strong> '+escapeHtml(details.join(' · ')||'—')+'</span>');
 }
 return result.length?'<div class="task-review-summary">'+icon('checklist')+' '+result.join(' ')+'</div>':'';
}

function openTask(id=null,status='todo',defaultParentId=null){const t=id?taskById(id):null;if(id&&!t)return;editId=id;taskDefaultStatus=status;modalTags=new Set(t?.tags||[]);
 const parent=defaultParentId?taskById(defaultParentId):null, defaultSubject=t?.subject_id||parent?.subject_id||activeSubjects()[0]?.id;
 const form=`<form id="task-form" class="modal-form"><div class="form-grid"><label class="form-full">Aufgabentitel<input id="f-title" required maxlength="180" placeholder="z. B. Übungsblatt 5 – Teil B" value="${escapeHtml(t?.title||'')}"></label><label>Fach<select id="f-subject">${subjectOptions(defaultSubject)}</select></label><label>Hauptaufgabe (optional)<select id="f-parent">${parentOptions(defaultSubject,t?.parent_id||parent?.id||null,t?.id||null)}</select></label><label>Geschätzte Dauer (Minuten) · optional<input id="f-estimate" type="number" min="1" max="100000" value="${t?.planned_minutes??''}" placeholder="Keine Schätzung"></label><label>Status<select id="f-status"><option value="todo">Geplant</option><option value="doing">In Arbeit</option><option value="done">Erledigt</option></select></label><label>Priorität<select id="f-priority"><option value="low">Niedrig</option><option value="normal">Normal</option><option value="high">Wichtig</option></select></label><label>Fällig am (optional)<input id="f-due" type="date" value="${escapeHtml(t?.due_date||'')}"></label><label class="form-full checkbox-row"><input id="f-today" type="checkbox" ${isTodayPinned(t)?'checked':''}> Für heute markieren</label><label class="form-full">Nächster konkreter Schritt (optional)<input id="f-next-action" maxlength="200" value="${escapeHtml(t?.next_action||'')}" placeholder="z. B. Datei öffnen und Aufgabe B lesen"></label><label class="form-full">Beschreibung<textarea id="f-description" maxlength="3000" placeholder="Was ist konkret zu erledigen?">${escapeHtml(t?.description||'')}</textarea></label><div class="form-full"><label>Tags</label><div id="modal-tags" class="modal-tag-list">${modalTagHtml()}</div></div></div><p class="subtask-help">Teilaufgaben erscheinen als eigenständige Karten im Board. Du kannst sie separat für heute markieren, timen und erledigen. Wenn alle erledigt sind, ist die Hauptaufgabe erledigt.</p><div class="modal-actions">${t?`<button type="button" class="btn outline" data-task-review="${escapeHtml(t.id)}">Exercise bewerten</button><button type="button" class="btn danger" id="delete-modal-task">Löschen</button>`:''}<span class="spacer"></span><button type="button" class="btn outline" data-modal-cancel>Abbrechen</button><button type="submit" class="btn primary">${t?'Änderungen speichern':'Aufgabe erstellen'}</button></div></form>`;
 modalOpen('task',t?'Aufgabe bearbeiten':parent?'Neue Teilaufgabe':'Neue Aufgabe','KANBAN · AUFGABE',form);
 $('#f-status').value=t?.status||status;$('#f-priority').value=t?.priority||'normal';$('#f-title').focus();
}

function semesterOptions(selected){return `<option value="">Ohne Semester</option>`+state.semesters.map(x=>`<option value="${escapeHtml(x.id)}" ${x.id===selected?'selected':''}>${escapeHtml(x.name)}</option>`).join('')}
function openSemester(id=null){const sem=id?state.semesters.find(x=>x.id===id):null;editId=id;modalOpen('semester',sem?'Semester bearbeiten':'Neues Semester','SEMESTER',`<form id="semester-form" class="modal-form"><label>Semestername<input id="f-sem-name" required maxlength="80" value="${escapeHtml(sem?.name||'')}" placeholder="z. B. Herbstsemester 2026"></label><div class="modal-actions"><span class="spacer"></span><button type="button" class="btn outline" data-modal-cancel>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></div></form>`);$('#f-sem-name').focus()}
function markColor(color){modalColor=color;$$('[data-color]').forEach(el=>{const selected=el.dataset.color.toUpperCase()===modalColor.toUpperCase();el.classList.toggle('selected',selected);el.setAttribute('aria-pressed',selected?'true':'false')});if($('#f-custom-color'))$('#f-custom-color').value=color}
function openSubject(id=null){const s=id?subject(id):null;editId=id;modalColor=s?.color||COLORS[state.subjects.length%COLORS.length];modalOpen('subject',s?'Fach bearbeiten':'Neues Fach','MEIN LERNBEREICH',`<form id="subject-form" class="modal-form"><label>Fachname<input id="f-sub-name" value="${escapeHtml(s?.name||'')}" required maxlength="60" placeholder="z. B. Elektrotechnik"></label><label>Semester<select id="f-sub-semester">${semesterOptions(s?.semester_id||null)}</select></label><label>Wochenziel (Stunden) · optional<input id="f-sub-goal" type="number" value="${s?.weekly_goal_minutes==null?'':s.weekly_goal_minutes/60}" min="0" max="168" step="0.5" placeholder="Kein Ziel"></label><div><label>Fachfarbe</label><div class="color-picker-row"><div class="modal-color-list" id="color-options">${COLORS.map(c=>`<button type="button" class="color-chip" data-color="${c}" aria-label="Farbe ${c}" title="${c}" style="background-color:${c}"></button>`).join('')}</div><label class="custom-color-label">Eigene Farbe <input type="color" id="f-custom-color" value="${modalColor}"></label></div></div>${s?`<label class="checkbox-row"><input id="f-sub-archive" type="checkbox" ${s.archived?'checked':''}> Fach archivieren</label>`:''}<div class="modal-actions"><span class="spacer"></span><button type="button" class="btn outline" data-modal-cancel>Abbrechen</button><button class="btn primary" type="submit">Speichern</button></div></form>`);markColor(modalColor)}

function sessionDisplayMinutes(s){return Math.min(1440,Math.max(1,Math.round(s.duration_seconds/60)))}
function sessionTimingFields(previous,d,date,time,minutes){
 const oldStart=previous?new Date(previous.started_at):null;
 const sameStart=oldStart&&dateKey(oldStart)===date&&`${pad(oldStart.getHours())}:${pad(oldStart.getMinutes())}`===time;
 const sameDuration=previous&&sessionDisplayMinutes(previous)===Number(minutes);
 return {started_at:sameStart?previous.started_at:d.toISOString(),
         duration_seconds:sameDuration?previous.duration_seconds:Number(minutes)*60};
}
function openSession(id=null){const s=id?state.sessions.find(x=>x.id===id):null;editId=id;modalTags=new Set(s?.tags||[]);const start=s?new Date(s.started_at):new Date(),date=dateKey(start),time=`${pad(start.getHours())}:${pad(start.getMinutes())}`;modalOpen('session',s?'Lerneinheit bearbeiten':'Zeit nachtragen','DEIN LERNJOURNAL',`<form id="session-form" class="modal-form"><div class="form-grid"><label>Fach<select id="f-s-subject">${subjectOptions(s?.subject_id||activeSubjects()[0]?.id)}</select></label><label>Aufgabe (optional)<select id="f-s-task"></select></label><label class="form-full">Titel<input id="f-s-title" value="${escapeHtml(s?.title||'')}" maxlength="180" placeholder="Was hast du gelernt?"></label><label>Datum<input id="f-s-date" type="date" required value="${date}"></label><label>Startzeit<input id="f-s-time" type="time" required value="${time}"></label><label>Fokus-Minuten<input id="f-s-minutes" type="number" required min="1" max="1440" value="${s?sessionDisplayMinutes(s):45}"></label><label>Kategorie<select id="f-s-category"><option value="">Ohne Kategorie</option>${state.tags.map(t=>`<option value="${escapeHtml(t.id)}" ${(s?(Object.prototype.hasOwnProperty.call(s,'category_tag_id')?s.category_tag_id:(s.tags||[])[0]):null)===t.id?'selected':''}>${escapeHtml(t.name)}</option>`).join('')}</select></label><div class="form-full"><label>Tags</label><div class="modal-tag-list" id="modal-tags">${modalTagHtml()}</div></div><label class="form-full">Notizen<textarea id="f-s-notes" maxlength="3000">${escapeHtml(s?.notes||'')}</textarea></label></div>${s?.break_seconds?`<div class="break-detail"><strong>${s.breaks?.length||0} Lernpause(n) · ${fmt(s.break_seconds)} gesamt</strong>${(s.breaks||[]).map((b,i)=>`<div><span>Pause ${i+1}</span><span>${new Date(b.started_at).toLocaleTimeString('de-CH',{hour:'2-digit',minute:'2-digit'})} – ${new Date(b.ended_at).toLocaleTimeString('de-CH',{hour:'2-digit',minute:'2-digit'})}</span><b>${fmt(b.duration_seconds)}</b></div>`).join('')}<small>Beim Bearbeiten bleiben diese Pausen unverändert.</small></div>`:''}<div class="modal-actions">${s?'<button type="button" class="btn danger" id="delete-modal-session">Löschen</button>':''}<span class="spacer"></span><button type="button" class="btn outline" data-modal-cancel>Abbrechen</button><button class="btn primary" type="submit">Speichern</button></div></form>`);populateSessionTasks(s?.exam_time?examReferenceValue(s):s?.task_id||null);$('#f-s-title').focus()}
function editingExamSession(){const prior=editId?state.sessions.find(s=>s.id===editId):null;return prior?!!prior.exam_time:!!globalThis.ExamSpace?.active}
function populateSessionTasks(selected=null){
 const sid=$('#f-s-subject')?.value;if(!sid)return;
 const select=$('#f-s-task'),previous=editId?state.sessions.find(s=>s.id===editId):null;
 if(editingExamSession())select.innerHTML=examSessionOptions(sid,{historical:previous,openOnly:false});
 else select.innerHTML='<option value="">Ohne Aufgabe</option>'+state.tasks.filter(t=>t.subject_id===sid).map(t=>`<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)}</option>`).join('');
 if(selected&&[...select.options].some(o=>o.value===selected))select.value=selected;
}
async function saveExerciseReview(){
 if(reviewSaving)return false;
 const g=gptAssessmentFromDialog(),en=StudyI18n.language==='en';
 if(g.error){renderReviewComparison();toast((en?'Cannot save GPT feedback: ':'GPT-Feedback kann nicht gespeichert werden: ')+g.error,true);return false}
 reviewSaving=true;
 const buttons=[...document.querySelectorAll('#review-form button[type="submit"]')];
 buttons.forEach(el=>{el.disabled=true});
 const taskId=editId;
 try{
  const form=$('#review-form'),examId=form?.dataset?.examId;
  const focus=JSON.parse(form?.dataset?.focus||'null');
  const result=examId
    ? await mutate('/api/exams','POST',{action:focus?'rate-focus':'attempt',exam_id:examId,task_id:taskId,...focus,
        compare:JSON.parse(form.querySelector('.baseline-choice select')?.value||form.dataset.compare||'null'),self:reviewDraft,gpt:g.data})
    : await mutate('/api/tasks/'+taskId+'/review','PATCH',{self:reviewDraft,gpt:g.data});
  if(!result)return false;
  const saved=examId ? result.attempt?.gpt : result.state?.tasks?.find(t=>t.id===taskId)?.exercise_review_gpt??null;
  if(!StudyExerciseReview.matchesPersistedFeedback(g.data,saved)){
   const message=en?'GPT assessment was not confirmed in the saved task. Keep this dialog open and retry or report the error.':'GPT-Einschätzung wurde in der gespeicherten Aufgabe nicht bestätigt. Dialog geöffnet lassen und erneut versuchen oder Fehler melden.';
   const source=$('#review-gpt-status');if(source){source.textContent=message;source.classList.add('error')}
   toast(message,true);return false;
  }
  reviewGptDraft=saved;reviewGptOriginalText=saved?JSON.stringify(saved,null,2):'';reviewGptCleared=false;
  modalClose();toast(examId?(en?'Attempt saved.':'Versuch gespeichert.'):en?'Assessments saved and GPT feedback verified.':'Bewertungen gespeichert und GPT-Feedback überprüft.');
  if(examId&&result.attempt?.baseline)ExamHistory.saved(result.attempt,taskId);
  return true;
 }finally{
  reviewSaving=false;
  buttons.forEach(el=>{el.disabled=false});
 }
}
async function handleModalSubmit(e){e.preventDefault();if(modalKind==='exercise-review'){
   await saveExerciseReview();return;
 }if(modalKind==='semester'){if(await mutate(editId?'/api/semesters/'+editId:'/api/semesters',editId?'PATCH':'POST',{name:$('#f-sem-name').value})){modalClose();toast('Semester gespeichert.')}}
 else if(modalKind==='task'){const body={title:$('#f-title').value,description:$('#f-description').value,next_action:$('#f-next-action').value,subject_id:$('#f-subject').value,planned_minutes:$('#f-estimate').value===''?null:Number($('#f-estimate').value),parent_id:$('#f-parent').value||null,status:$('#f-status').value,priority:$('#f-priority').value,due_date:$('#f-due').value||null,planned_for:$('#f-today').checked?(isTodayPinned(taskById(editId))?taskById(editId).planned_for:dateKey(new Date())):null,tags:[...modalTags]};if(await mutate(editId?'/api/tasks/'+editId:'/api/tasks',editId?'PATCH':'POST',body)){modalClose();toast(editId?'Aufgabe aktualisiert.':'Aufgabe erstellt.')}}
 else if(modalKind==='subject'){const body={name:$('#f-sub-name').value,semester_id:$('#f-sub-semester').value||null,weekly_goal_minutes:$('#f-sub-goal').value===''?null:Math.round(Number($('#f-sub-goal').value)*60),color:modalColor};if(editId)body.archived=$('#f-sub-archive').checked;if(await mutate(editId?'/api/subjects/'+editId:'/api/subjects',editId?'PATCH':'POST',body)){modalClose();toast('Fach gespeichert.')}}
 else if(modalKind==='session'){const d=new Date($('#f-s-date').value+'T'+$('#f-s-time').value);if(Number.isNaN(+d)){toast('Ungültiger Zeitpunkt.',true);return}const examMode=editingExamSession(),previous=editId?state.sessions.find(s=>s.id===editId):null,choice=$('#f-s-task').value;const body={subject_id:$('#f-s-subject').value,...(examMode?{...examReference(choice),task_id:(!choice&&previous?.subject_id===$('#f-s-subject').value&&!previous?.exam_id?previous?.task_id:null)||null}:{task_id:choice||null}),title:$('#f-s-title').value,notes:$('#f-s-notes').value,...sessionTimingFields(previous,d,$('#f-s-date').value,$('#f-s-time').value,$('#f-s-minutes').value),category_tag_id:$('#f-s-category').value||null,tags:[...modalTags]};if(await mutate(editId?'/api/sessions/'+editId:'/api/sessions',editId?'PATCH':'POST',body)){modalClose();toast('Lernzeit gespeichert.')}}}
async function importFile(file,kind){if(!file)return;if(file.size>8*1024*1024){toast('Datei zu groß.',true);return}const en=StudyI18n.language==='en';try{const body=JSON.parse(await file.text());if(kind==='backup'&&!confirm(en?'Warning: This backup will overwrite the entire profile. Continue?':'Achtung: Das komplette Profil wird mit diesem Backup überschrieben. Fortfahren?'))return;const result=await mutate(kind==='tasks'?'/api/import/tasks':'/api/import/backup','POST',body);if(result)toast(kind==='tasks'?`${result.added} Aufgaben importiert, ${result.skipped} Duplikate übersprungen.`:'Backup wiederhergestellt.')}catch(e){toast((en?'Could not read JSON: ':'JSON konnte nicht gelesen werden: ')+e.message,true)}}
function download(path){const a=document.createElement('a');a.href=path;document.body.appendChild(a);a.click();a.remove()}
async function showAuth(){accountEpoch++;profileEpoch++;profilePoller.stop();uiClock.stop();const status=await api('/api/auth/status');if(status.user){user=status.user;$('#app').hidden=false;$('#auth-screen').hidden=true;await refresh();showPage(location.hash.slice(1)||'overview');profilePoller.start()}else {user=null;state=null;renderIndex=null;indexedState=null;renderPending=false;importNoticePending=false;window.closeProductivityFocus?.();$('#agent-paste-json').value='';$('#agent-paste-status').textContent='';$('#app').hidden=true;$('#auth-screen').hidden=false;const setup=status.setup_required;$('#auth-title').innerHTML=setup?'Starte dein <span>Lernstudio.</span>':'Schön, dass du da bist<span>.</span>';$('#auth-subtitle').textContent=setup?'Erstelle das erste Administratorkonto. Deine Daten bleiben lokal.':'Melde dich an und mach dort weiter, wo du aufgehört hast.';$('#auth-name-wrap').hidden=!setup;$('#auth-name').required=setup;$('#auth-submit').innerHTML=setup?'Konto anlegen →':'Anmelden →';$('#auth-form').dataset.setup=setup?'1':'0';$('#auth-password').autocomplete=setup?'new-password':'current-password';$('#auth-password').required=setup;$('#auth-password').placeholder=setup?'Mindestens 10 Zeichen':'Nur bei geschütztem Konto erforderlich'}}
function positionChartTooltip(event){const tip=$('#chart-tooltip');if(!tip||tip.hidden)return;const x=event.clientX??window.innerWidth/2,y=event.clientY??window.innerHeight/2;tip.style.left=Math.max(12,Math.min(window.innerWidth-tip.offsetWidth-12,x+15))+'px';tip.style.top=Math.max(12,Math.min(window.innerHeight-tip.offsetHeight-12,y-45))+'px'}
function bindChartTooltips(){const tip=$('#chart-tooltip');document.addEventListener('pointerover',e=>{const el=e.target.closest?.('[data-chart-tip]');if(!el)return;tip.textContent=el.dataset.chartTip;tip.hidden=false;positionChartTooltip(e)});document.addEventListener('pointermove',e=>{if(!tip.hidden)positionChartTooltip(e)});document.addEventListener('pointerout',e=>{if(e.target.closest?.('[data-chart-tip]')&&!e.relatedTarget?.closest?.('[data-chart-tip]'))tip.hidden=true});document.addEventListener('focusin',e=>{const el=e.target.closest?.('[data-chart-tip]');if(!el)return;tip.textContent=el.dataset.chartTip;tip.hidden=false;const r=el.getBoundingClientRect();positionChartTooltip({clientX:r.left+r.width/2,clientY:r.top})});document.addEventListener('focusout',e=>{if(e.target.closest?.('[data-chart-tip]'))tip.hidden=true});}
function bind(){bindChartTooltips();hydrateIcons();StudyI18n.bind();$$('.nav-link').forEach(el=>el.addEventListener('click',()=>showPage(el.dataset.page)));const menu=$('#mobile-toggle'), sidebar=$('#sidebar');
 menu.addEventListener('click',()=>{
   const open=sidebar.classList.toggle('open');
   menu.setAttribute('aria-expanded',String(open));
   if(open && document.documentElement.dataset.design==='folio')sidebar.querySelector('.active')?.focus();
 });
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape' && !modalKind && sidebar.classList.contains('open')){
     sidebar.classList.remove('open');
     menu.setAttribute('aria-expanded','false');
     menu.focus();
   }
 });
 $('#auth-form').addEventListener('submit',async e=>{e.preventDefault();const setup=e.currentTarget.dataset.setup==='1';const data={username:$('#auth-username').value,password:$('#auth-password').value};if(setup)data.display_name=$('#auth-name').value;try{await api(setup?'/api/auth/setup':'/api/auth/login','POST',data);$('#auth-password').value='';await showAuth()}catch(e){toast(e.message,true)}});
 $('#logout-btn').addEventListener('click',async()=>{try{await api('/api/auth/logout','POST',{});await showAuth()}catch(e){toast(e.message,true)}});
 ['timer-start','timer-pause','timer-resume','timer-stop','timer-discard'].forEach(id=>$('#'+id).addEventListener('click',()=>timerAction(id.replace('timer-',''))));$('#timer-break').addEventListener('click',()=>timerAction('break-start'));$('#timer-break-end').addEventListener('click',()=>timerAction('break-end'));
 $('#timer-subject').addEventListener('change',renderTimerTasks);
 $('#overview-range').addEventListener('change',renderActivity);$('#overview-subject-range').addEventListener('change',renderDistribution);
 $('#overview-entry').addEventListener('click',()=>openSession());$('#history-add').addEventListener('click',()=>openSession());$('#subject-add').addEventListener('click',()=>openSubject());$('#quick-subject').addEventListener('click',()=>openSubject());$('#task-add').addEventListener('click',()=>openTask());$('#today-add').addEventListener('click',()=>openTask());$('#semester-add').addEventListener('click',()=>openSemester());
 $('#archive-toggle').addEventListener('click',()=>{const open=$('#archive-content').hidden;$('#archive-content').hidden=!open;$('#archive-toggle').setAttribute('aria-expanded',String(open));if(open)renderArchive()});['archive-search','archive-range','archive-subject'].forEach(id=>$('#'+id).addEventListener(id==='archive-search'?'input':'change',renderArchive));
 ['task-search','task-filter-subject'].forEach(id=>$('#'+id).addEventListener(id==='task-search'?'input':'change',renderBoard));['insights-range','insights-subject'].forEach(id=>$('#'+id).addEventListener('change',()=>{renderInsights();renderTiming()}));$('#timing-view').addEventListener('change',renderTiming);['session-search','history-subject','history-range'].forEach(id=>$('#'+id).addEventListener(id==='session-search'?'input':'change',renderHistory));
 $('#modal-close').addEventListener('click',modalClose);$('#modal-layer').addEventListener('mousedown',e=>{if(e.target===$('#modal-layer'))modalClose()});document.addEventListener('keydown',e=>{if(e.key==='Escape')modalClose()});
 $('#modal-content').addEventListener('submit',handleModalSubmit);$('#modal-content').addEventListener('input',e=>{if(e.target.id==='review-json')renderReviewComparison()});$('#modal-content').addEventListener('change',e=>{if(e.target.id==='review-outcome'){reviewDraft.outcome=e.target.value||null;renderReviewComparison()}if(e.target.id==='review-issue'){reviewDraft.issue=e.target.value||null;renderReviewComparison()}if(e.target.id==='f-s-subject')populateSessionTasks();if(e.target.id==='f-subject')refreshParentOptions();if(e.target.id==='f-custom-color')markColor(e.target.value)});
 document.addEventListener('click',async e=>{const target=e.target;
  let b=target.closest('[data-goto]');if(b)showPage(b.dataset.goto);
  b=target.closest('[data-add-status]');if(b)openTask(null,b.dataset.addStatus);
  b=target.closest('[data-task-edit]');if(b)openTask(b.dataset.taskEdit);
  b=target.closest('[data-task-review]');if(b)openTaskReview(b.dataset.taskReview);
  b=target.closest('[data-add-child]');if(b)openTask(null,'todo',b.dataset.addChild);
  b=target.closest('[data-task-check]');if(b){const t=taskById(b.dataset.taskCheck);if(t){const completing=t.status!=='done',shouldOffer=completing&&!t.exercise_review&&t.tags?.some(tagId=>/übungen|exercise|exercises|übung/i.test(tagById(tagId)?.name||''));if(await mutate('/api/tasks/'+t.id,'PATCH',{status:completing?'done':'todo'})){toast(completing?'Aufgabe abgeschlossen.':'Aufgabe wieder geöffnet.');if(shouldOffer)openTaskReview(t.id);}}}
  b=target.closest('[data-task-start]');if(b){if(state.active_timer)toast('Bitte zuerst den laufenden Timer abschließen.',true);else timerAction('start',b.dataset.taskStart)}
  b=target.closest('[data-session-delete]');if(b)return deleteSession(b.dataset.sessionDelete);
  b=target.closest('[data-session-edit]');if(b)openSession(b.dataset.sessionEdit);
  b=target.closest('[data-subject-edit]');if(b)openSubject(b.dataset.subjectEdit);
  b=target.closest('[data-semester-edit]');if(b)openSemester(b.dataset.semesterEdit);
  b=target.closest('[data-semester-delete]');if(b&&confirm(StudyI18n.language==='en'?'Delete this semester? Subjects are kept and assigned to “No semester”.':'Semester löschen? Die Fächer bleiben erhalten und werden „Ohne Semester“ zugeordnet.')){if(await mutate('/api/semesters/'+b.dataset.semesterDelete,'DELETE',{}))toast('Semester entfernt.')}
  b=target.closest('[data-task-today]');if(b){const t=taskById(b.dataset.taskToday);if(t){const value=isTodayPinned(t)?null:dateKey(new Date());if(await mutate('/api/tasks/'+t.id,'PATCH',{planned_for:value}))toast(value?'Für heute markiert.':'Heute-Markierung entfernt.')}}
  b=target.closest('[data-review-score]');if(b){reviewDraft[b.dataset.reviewScore]=b.dataset.reviewValue===''?null:Number(b.dataset.reviewValue);reviewManualFields.add(b.dataset.reviewScore);renderReviewControls();renderReviewComparison();}
  if(target.closest('#review-copy')){try{await navigator.clipboard.writeText(reviewPrompt);toast(StudyI18n.language==='en'?'Prompt copied.':'Prompt kopiert.')}catch{const f=$('#review-prompt');f.select();document.execCommand('copy');toast('Prompt kopiert.')}}
  b=target.closest('[data-review-use]');if(b){const v=gptAssessmentFromDialog();if(!v.error&&v.data?.[b.dataset.reviewUse]!=null){reviewDraft[b.dataset.reviewUse]=v.data[b.dataset.reviewUse];renderReviewControls();renderReviewComparison()}}
  if(target.closest('#review-clear-gpt')){reviewGptCleared=true;$('#review-json').value='';renderReviewComparison()}
  b=target.closest('[data-modal-cancel]');if(b)modalClose();
  b=target.closest('[data-modal-tag]');if(b){const id=b.dataset.modalTag;if(modalTags.has(id))modalTags.delete(id);else modalTags.add(id);b.classList.toggle('selected',modalTags.has(id))}
  b=target.closest('[data-color]');if(b)markColor(b.dataset.color);
  b=target.closest('[data-tag-delete]');if(b){const t=tagById(b.dataset.tagDelete);if(confirm(StudyI18n.language==='en'?`Delete tag ${t?.name}? It will also be removed from existing entries.`:`Tag ${t?.name} löschen? Er wird auch aus bestehenden Einträgen entfernt.`))if(await mutate('/api/tags/'+b.dataset.tagDelete,'DELETE',{}))toast('Tag gelöscht.')}
  if(target.closest('#delete-modal-task')){if(confirm(StudyI18n.language==='en'?'Delete this task? Study sessions stay saved but lose their task link.':'Aufgabe löschen? Verknüpfte Lernzeiten bleiben bestehen, verlieren aber ihre Aufgabenverknüpfung.'))if(await mutate('/api/tasks/'+editId,'DELETE',{})){modalClose();toast('Aufgabe gelöscht.')}}
  if(target.closest('#delete-modal-session')&&await deleteSession(editId))modalClose();
 });
 // Native HTML5 drag & drop supports mouse/trackpad, edit dialog supports touch/keyboard.
 $('#kanban').addEventListener('dragstart',e=>{const card=e.target.closest('[data-task-card]');if(!card)return;e.dataTransfer.setData('text/plain',card.dataset.taskCard);e.dataTransfer.effectAllowed='move';card.classList.add('dragging')});
 $('#kanban').addEventListener('dragend',()=>{$$('.task-card.dragging').forEach(c=>c.classList.remove('dragging'));$$('.kanban-column').forEach(c=>c.classList.remove('drop-target'))});
 $('#kanban').addEventListener('dragover',e=>{const col=e.target.closest('[data-status]');if(col){e.preventDefault();e.dataTransfer.dropEffect='move';$$('.kanban-column').forEach(c=>c.classList.toggle('drop-target',c===col))}});
 $('#kanban').addEventListener('drop',async e=>{const col=e.target.closest('[data-status]');if(!col)return;e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(taskById(id))await mutate('/api/tasks/'+id,'PATCH',{status:col.dataset.status});$$('.kanban-column').forEach(c=>c.classList.remove('drop-target'))});
 $('#tag-form').addEventListener('submit',async e=>{e.preventDefault();const v=$('#tag-input').value.trim();if(v&&await mutate('/api/tags','POST',{name:v,color:COLORS[state.tags.length%COLORS.length]})){$('#tag-input').value='';toast('Tag erstellt.')}});
 $('#goal-form').addEventListener('submit',async e=>{e.preventDefault();if(await mutate('/api/settings','PATCH',{weekly_goal_minutes:$('#weekly-goal').value===''?null:Math.round(Number($('#weekly-goal').value)*60)}))toast('Ziel gespeichert.')});
 $('#account-password-required').addEventListener('change',showPasswordControls);
 $('#account-password-form').addEventListener('submit',savePasswordChoice);
 $('#user-create-form').addEventListener('submit',async e=>{e.preventDefault();const data={display_name:$('#new-displayname').value,username:$('#new-username').value,password:$('#new-password').value};try{await api('/api/users','POST',data);$('#user-create-form').reset();await renderSettings();toast('Neues Benutzerkonto angelegt.')}catch(e){toast(e.message,true)}});
 $('#export-json').addEventListener('click',()=>download('/api/export?format=json'));$('#export-sessions').addEventListener('click',()=>download('/api/export?format=csv&kind=sessions'));$('#export-tasks').addEventListener('click',()=>download('/api/export?format=csv&kind=tasks'));$('#insights-export').addEventListener('click',()=>download('/api/export?format=csv&kind=tasks'));
 $('#import-task-button').addEventListener('click',()=>$('#import-task-file').click());$('#import-backup-button').addEventListener('click',()=>$('#import-backup-file').click());$('#import-task-file').addEventListener('change',async e=>{await importFile(e.target.files[0],'tasks');e.target.value=''});$('#import-backup-file').addEventListener('change',async e=>{await importFile(e.target.files[0],'backup');e.target.value=''});
 $('#agent-subject').addEventListener('change',()=>{ $('#agent-parent').value='';renderAgentBuilder(); });
 $('#agent-parent').addEventListener('change',renderAgentBuilder);
 $('#agent-source').addEventListener('change',renderAgentBuilder);
 $('#agent-copy').addEventListener('click',copyAgentInstructions);
 $('#agent-download').addEventListener('click',downloadAgentInstructions);
 $('#agent-paste-submit').addEventListener('click',importPastedTasks);
 $('#agent-paste-json').addEventListener('input',()=>{$('#agent-paste-status').textContent='';});
 $('#copy-inbox').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('#inbox-path').textContent);toast('Relativen Inbox-Pfad kopiert.')}catch{toast($('#inbox-path').textContent)}});
 window.addEventListener('hashchange',()=>{if(user)showPage(location.hash.slice(1))});
}
// Timestamp-based synchronization: an old GET must not overwrite a mutation
// or another authenticated user's state. No polling while signed out.
async function pollProfile(){
 refreshVisibleTime();
 if(!user||!state||pendingMutations)return;
 const epoch=profileEpoch,owner=accountEpoch;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
 try{
  const revision=await api('/api/profile/revision','GET',null,controller.signal);
  if(epoch!==profileEpoch||owner!==accountEpoch||pendingMutations||revision.revision===profileRevision)return;
  const r=await api('/api/state','GET',null,controller.signal);
  if(epoch!==profileEpoch||owner!==accountEpoch||pendingMutations)return;
  if(r.user.id!==user.id){await showAuth();return}
  const incoming=r.state.imports||[],previous=state.imports||[];
  const imported=incoming.length!==previous.length||incoming.at(-1)?.batch_id!==previous.at(-1)?.batch_id;
  state=r.state;profileRevision=r.revision;renderAll();
  if(imported){if(document.hidden)importNoticePending=true;else toast('Neue Aufgaben aus der Polybox-Inbox importiert.')}
 }catch(e){if(e.status===401&&owner===accountEpoch){await showAuth();return}throw e}
 finally{clearTimeout(timeout)}
}
const uiClock=StudyPerformance.createClock({
 shouldRun:()=>!!state&&!document.hidden&&movingTimer()&&(currentPage==='overview'||focusOverlayVisible()),
 tick:()=>{updateClock();refreshVisibleTime()}
});
const profilePoller=StudyPerformance.createPoller({run:pollProfile,visible:()=>!document.hidden,enabled:()=>!!user&&!!state});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){uiClock.stop();profilePoller.visibilityChanged();return}
 if(renderPending)renderAll();
 else {refreshVisibleTime(true);updateClock()}
 if(importNoticePending&&user){importNoticePending=false;toast('Neue Aufgaben aus der Polybox-Inbox importiert.')}
 syncClock();profilePoller.visibilityChanged();
});
(async()=>{bind();try{await showAuth()}catch(e){toast(e.message,true)}})();
