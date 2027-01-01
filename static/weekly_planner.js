/* Optional weekly scheduling, recurring lectures and meaningful accomplishments.
   Runs entirely in the browser; no OS integration, notifications or background work. */
'use strict';
(function () {
  const $w=s=>document.querySelector(s);
  const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const localDate=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const midday=key=>{const [y,m,d]=key.split('-').map(Number);return new Date(y,m-1,d,12)};
  const offsetDay=(key,n)=>{const d=midday(key);d.setDate(d.getDate()+n);return localDate(d)};
  const monday=day=>{const d=midday(day);d.setDate(d.getDate()-(d.getDay()+6)%7);return localDate(d)};
  const datesInWeek=week=>Array.from({length:7},(_,i)=>offsetDay(week,i));
  const fmtFocus=seconds=>{const m=Math.round(Math.max(0,seconds)/60);return m>=60?Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':''):m+' min'};
  const timeAnalysis=typeof module==='object'&&module.exports?require('./time_analysis.js'):StudyTime;
  function weeklyFocusBySubject(sessions,week,active,now){
    const begin=midday(week),end=midday(offsetDay(week,7));
    begin.setHours(0,0,0,0);end.setHours(0,0,0,0);
    // Local calendar boundaries (including DST); never count time after now,
    // even when browsing a future week or a still-running timer.
    const from=begin.getTime(),to=Math.min(end.getTime(),Number(now));
    const totals=new Map();
    if(!(from<to))return totals;
    const rows=timeAnalysis.completedInWindow(sessions||[],from,to);
    const live=timeAnalysis.clipSession(active,from,to);
    if(live)rows.push(live);
    for(const row of rows)totals.set(row.subject_id,(totals.get(row.subject_id)||0)+row.duration_seconds);
    return totals;
  }
  function subjectFocusSeconds(sessions,id,week,active=null,now=new Date()){
    return weeklyFocusBySubject(sessions,week,active,now).get(id)||0;
  }
  function subjectWeekStats(subjects,sessions,week,targets={},active=null,now=new Date()){
    const totals=weeklyFocusBySubject(sessions,week,active,now);
    const rows=subjects.map(subject=>({subject,target:targets[subject.id]??null,seconds:totals.get(subject.id)||0}));
    return {rows,plannedMinutes:rows.reduce((n,r)=>n+(r.target||0),0),seconds:rows.reduce((n,r)=>n+r.seconds,0)};
  }
  function weekBudget(week){
    return subjectWeekStats(state.subjects,state.sessions,week,stateForWeek(week).subject_minutes||{},state.active_timer?.exam_time?null:state.active_timer);
  }
  const budgetPercent=r=>r.target?Math.min(100,Math.round(r.seconds/(r.target*60)*100)):0;
  const dayLabels=()=>StudyI18n?.language==='en'?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['Mo','Di','Mi','Do','Fr','Sa','So'];
  const dateLabel=day=>midday(day).toLocaleDateString(StudyI18n?.language==='en'?'en-GB':'de-CH',{day:'2-digit',month:'short'});
  const zoneFormatters=new Map();
  function currentAtZone(zone,when=new Date()){
    if(!zoneFormatters.has(zone)){if(zoneFormatters.size>=32)zoneFormatters.clear();zoneFormatters.set(zone,new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}))}
    const parts=zoneFormatters.get(zone).formatToParts(when);
    const d=Object.fromEntries(parts.map(p=>[p.type,p.value]));
    return {day:d.year+'-'+d.month+'-'+d.day,clock:d.hour+':'+d.minute};
  }
  function lectureOccurs(lecture,day){
    return day>=lecture.first_date&&(!lecture.last_date||day<=lecture.last_date)&&midday(day).getDay()===(lecture.weekday+1)%7;
  }
  function lecturePassed(lecture,day,when=new Date()){
    if(!lectureOccurs(lecture,day))return false;
    const z=currentAtZone(lecture.timezone,when);
    return z.day>day||(z.day===day&&z.clock>=lecture.end_time);
  }
  function outstandingLectures(productivity,when=new Date(),maxDays=14){
    const pending=[],zones=new Map();
    for(const lecture of productivity?.lectures||[]){
      if(!zones.has(lecture.timezone))zones.set(lecture.timezone,currentAtZone(lecture.timezone,when));
      const z=zones.get(lecture.timezone),today=z.day;
      const oldest=offsetDay(today,-maxDays);
      for(let day=oldest;day<=today;day=offsetDay(day,1)){
        if(lectureOccurs(lecture,day)&&(today>day||z.clock>=lecture.end_time)&&!lecture.attendance?.[day])pending.push({lecture,day});
      }
    }
    pending.sort((a,b)=>b.day.localeCompare(a.day)||a.lecture.start_time.localeCompare(b.lecture.start_time));
    return pending;
  }
  const stateForWeek=(week)=>state?.productivity?.weekly_plans?.[week]||{outcome_ids:[],days:{},subject_minutes:{}};
  let currentWeek=monday(localDate(new Date()));
  let chosenWeek=currentWeek;
  let doneRange='week';
  let lastAttendanceCheck=0;
  const deferredAttendance=new Set();
  function renderWeeklyPlanner(){
    const root=$w('#weekly-planner-root');
    if(!root||!state)return;
    const actualWeek=monday(localDate(new Date()));
    if(chosenWeek===currentWeek)chosenWeek=actualWeek;
    currentWeek=actualWeek;
    const plan=stateForWeek(chosenWeek);
    const days=datesInWeek(chosenWeek);
    const openTasks=state.tasks.filter(t=>t.status!=='done');
    const taskOptions=openTasks.map(t=>'<option value="'+h(t.id)+'">'+h(t.title)+'</option>').join('');
    const outcomes=(plan.outcome_ids||[]).map(id=>state.tasks.find(t=>t.id===id)).filter(Boolean);
    const lectureOptions=state.subjects.filter(s=>!s.archived).map(x=>'<option value="'+h(x.id)+'">'+h(x.name)+'</option>').join('');
    const lectures=state.productivity?.lectures||[];
    const budget=weekBudget(chosenWeek);
    const budgetRows=budget.rows.filter(r=>!r.subject.archived||r.target!=null||r.seconds>0);
    const defaultGoals=state.subjects.filter(s=>!s.archived&&s.weekly_goal_minutes);
    root.innerHTML='<section class="panel weekly-header"><div><strong>'+h(dateLabel(days[0]))+' – '+h(dateLabel(days[6]))+'</strong><p class="inside-hint">Du kannst die Wochenplanung jederzeit ignorieren. Vorhandene Heute-Markierungen bleiben unabhängig.</p></div>'+
      '<div class="weekly-nav"><button type="button" class="btn outline" data-week-shift="-7" aria-label="Vorherige Woche">‹</button><button type="button" class="btn outline" data-week-current>Heute</button><button type="button" class="btn outline" data-week-shift="7" aria-label="Nächste Woche">›</button></div></section>'+
      '<div id="weekly-attendance" class="weekly-attendance"></div>'+
      '<section class="panel weekly-subject-budget"><div class="weekly-budget-heading"><div><span class="eyebrow">ZEIT ZUERST PLANEN</span><h3>Lernzeit pro Fach</h3><p class="inside-hint">Plane verfügbare Fokuszeit, nicht zwangsläufig die Zahl erledigter Aufgaben. Auch lange schwierige Aufgaben zählen. Die Planung bleibt optional.</p></div>'+
      '<div class="weekly-budget-total"><strong>'+fmtFocus(budget.seconds)+'</strong><small>investiert · '+fmtFocus(budget.plannedMinutes*60)+' geplant</small></div></div>'+
      '<form id="weekly-subject-budget-form"><div class="weekly-subject-budget-rows">'+budgetRows.map(r=>{
        const target=r.target||0,pct=budgetPercent(r);
        return '<div class="weekly-subject-budget-row"><div class="weekly-budget-name"><span class="weekly-color-dot" style="background:'+h(r.subject.color)+'"></span><strong>'+h(r.subject.name)+'</strong></div>'+
        '<label>Stunden pro Woche <input type="number" data-subject-budget="'+h(r.subject.id)+'" min="0" max="168" step="any" value="'+(target?target/60:'')+'" placeholder="z. B. 4" aria-label="Geplante Stunden für '+h(r.subject.name)+'"></label>'+
        '<div class="weekly-budget-result"><strong>'+fmtFocus(r.seconds)+' investiert</strong><small>'+(target?'von '+fmtFocus(target*60)+' geplant':'Ohne Zeitvorgabe')+'</small>'+
        '<div class="weekly-budget-progress" role="progressbar" aria-label="Zeitbudget '+h(r.subject.name)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><div style="width:'+pct+'%;background:'+h(r.subject.color)+'"></div></div></div></div>';
      }).join('')+'</div><div class="weekly-plan-actions"><button class="btn primary" type="submit">Fachzeitbudget speichern</button>'+
      (defaultGoals.length?'<button class="btn outline" type="button" id="weekly-use-default-goals">Fach-Standardziele übernehmen</button>':'')+
      '<small class="inside-hint">Nur Timer- und Session-Fokuszeit, ohne Pausen. Vorlesungsanwesenheit wird nicht automatisch als Lernzeit gezählt.</small></div></form></section>'+
      '<section class="panel weekly-goals"><h3>Wichtige Wochenziele <small>(max. 3, optional)</small></h3><div class="weekly-goal-items">'+
      (outcomes.map(t=>'<div class="weekly-goal-item"><span class="'+(t.status==='done'?'weekly-finished':'')+'">'+h(t.title)+(t.status==='done'?' ✓':'')+'</span><button class="btn outline" type="button" data-week-goal-remove="'+h(t.id)+'">Entfernen</button></div>').join('')||'<p class="inside-hint">Keine Wochenziele ausgewählt.</p>')+
      '</div><form id="weekly-goal-form" class="weekly-inline"><label>Wochenziel hinzufügen<select id="weekly-goal-task" required><option value="">Aufgabe wählen</option>'+taskOptions+'</select></label><button class="btn primary" type="submit" '+(outcomes.length>=3?'disabled':'')+'>Hinzufügen</button></form></section>'+
      '<div class="weekly-days">'+days.map((day,i)=>{
        const planned=(plan.days?.[day]||[]).map(id=>state.tasks.find(t=>t.id===id)).filter(Boolean);
        const events=lectures.filter(l=>lectureOccurs(l,day)).sort((a,b)=>a.start_time.localeCompare(b.start_time));
        return '<section class="panel weekly-day"><div class="weekly-day-head"><h3>'+dayLabels()[i]+' <small>'+h(dateLabel(day))+'</small></h3><span class="inside-hint">'+planned.length+' Aufgaben</span></div>'+
          '<div class="weekly-day-events">'+events.map(l=>'<div class="weekly-lecture"><strong>'+h(l.start_time)+'–'+h(l.end_time)+' · '+h(l.title)+'</strong><small>'+h(state.subjects.find(x=>x.id===l.subject_id)?.name||'')+'</small>'+
          (l.attendance?.[day]?'<span class="weekly-status">'+h(({attended:'Besucht',missed:'Nicht besucht',excused:'Entschuldigt'})[l.attendance[day]])+'</span>':'')+
          (lecturePassed(l,day)?'<details class="weekly-lecture-confirm"><summary>Anwesenheit '+(l.attendance?.[day]?'ändern':'bestätigen')+'</summary><div class="weekly-attendance-actions">'+
          [['attended','Ja'],['missed','Nein'],['excused','Entschuldigt']].map(([status,label])=>'<button type="button" class="btn outline" data-attendance-id="'+h(l.id)+'" data-attendance-day="'+h(day)+'" data-attendance-status="'+status+'">'+label+'</button>').join('')+'</div></details>':'')+'</div>').join('')+
          planned.map(t=>'<div class="weekly-task"><span class="'+(t.status==='done'?'weekly-finished':'')+'">'+h(t.title)+(t.status==='done'?' ✓':'')+'</span><button class="weekly-remove" type="button" data-week-remove="'+h(day)+'" data-week-task="'+h(t.id)+'" title="Aus diesem Tag entfernen">×</button></div>').join('')+'</div>'+
          '<form class="weekly-inline weekly-add-form" data-week-day="'+h(day)+'"><label>Aufgabe planen<select name="task" required><option value="">Aufgabe wählen</option>'+taskOptions+'</select></label><button type="submit" class="btn outline">+</button></form></section>';
      }).join('')+'</div>'+
      '<section class="panel weekly-lecture-settings"><h3>Wiederkehrende Vorlesungen</h3><p class="inside-hint">Einmal eintragen: Die Vorlesung erscheint an jedem passenden Wochentag ab Startdatum. Keine Kalenderberechtigung erforderlich.</p>'+
      '<form id="weekly-lecture-form" class="weekly-lecture-form"><label>Titel<input name="title" maxlength="140" placeholder="Analysis II" required></label>'+
      '<label>Fach<select name="subject_id" required>'+lectureOptions+'</select></label>'+
      '<label>Wochentag<select name="weekday">'+dayLabels().map((d,i)=>'<option value="'+i+'">'+d+'</option>').join('')+'</select></label>'+
      '<label>Beginn<input name="start_time" type="time" value="10:00" required></label><label>Ende<input name="end_time" type="time" value="11:30" required></label>'+
      '<label>Ab<input name="first_date" type="date" value="'+h(chosenWeek)+'" required></label>'+
      '<label>Bis (optional)<input name="last_date" type="date"></label>'+
      '<button type="submit" class="btn primary">Vorlesung speichern</button></form>'+
      '<div class="weekly-lecture-list">'+lectures.map(l=>'<div class="weekly-lecture-row"><div><strong>'+h(l.title)+'</strong><small>'+dayLabels()[l.weekday]+' · '+h(l.start_time)+'–'+h(l.end_time)+' · '+h(l.first_date)+(l.last_date?(StudyI18n.language==='en'?' until ':' bis ')+h(l.last_date):'')+'</small></div><button class="btn outline" type="button" data-lecture-delete="'+h(l.id)+'">Löschen</button></div>').join('')+'</div></section>';
    renderAttendance();
  }
  function renderTodayStudyTime(){
    const root=$w('#today-subject-study-time');
    if(!root||!state)return;
    const week=monday(localDate(new Date()));
    const stats=weekBudget(week);
    const planned=stats.rows.filter(r=>r.target!=null);
    if(!planned.length){root.innerHTML='';root.hidden=true;return}
    root.hidden=false;
    root.innerHTML='<section class="panel weekly-today-budget"><div><span class="eyebrow">LERNZEIT DIESE WOCHE</span>'+
      '<h3>'+fmtFocus(stats.seconds)+' investiert</h3><p class="inside-hint">Geplant: '+fmtFocus(stats.plannedMinutes*60)+
      ' · Lernzeit zählt auch bei noch offenen Aufgaben.</p></div><div class="weekly-today-budget-list">'+
      planned.map(r=>'<span class="weekly-today-budget-chip"><i style="background:'+h(r.subject.color)+'"></i>'+h(r.subject.name)+' <strong>'+fmtFocus(r.seconds)+' / '+fmtFocus(r.target*60)+'</strong></span>').join('')+
      '</div></section>';
  }
  const attendanceMarkup=new WeakMap();
  function renderAttendance(){
    if(document.hidden||!['today','week'].includes(currentPage))return;
    lastAttendanceCheck=Date.now();
    const pending=outstandingLectures(state?.productivity||{}).filter(p=>!deferredAttendance.has(p.lecture.id+':'+p.day));
    for(const selector of [currentPage==='week'?'#weekly-attendance':'#today-lecture-attendance']){
      const el=$w(selector);
      if(!el)continue;
      if(!pending.length){if(el.innerHTML)el.innerHTML='';attendanceMarkup.delete(el);el.hidden=true;continue}
      el.hidden=false;
      const shown=pending.slice(0,3);
      const markup='<section class="panel weekly-attendance-box"><div><strong>Warst du bei dieser Vorlesung?</strong><p class="inside-hint">Nur im StudyTracker gefragt, wenn du die App öffnest. Nicht automatisch als besucht markieren.</p></div>'+
        shown.map(p=>'<div class="weekly-attendance-row"><div><strong>'+h(p.lecture.title)+'</strong><small>'+h(p.day)+' · '+h(p.lecture.start_time)+'–'+h(p.lecture.end_time)+'</small></div>'+
          '<div class="weekly-attendance-actions">'+[['attended','Ja'],['missed','Nein'],['excused','Entschuldigt']].map(([status,label])=>'<button type="button" class="btn outline" data-attendance-id="'+h(p.lecture.id)+'" data-attendance-day="'+h(p.day)+'" data-attendance-status="'+status+'">'+label+'</button>').join('')+'</div></div>').join('')+
        (pending.length>shown.length?'<small class="inside-hint">'+(pending.length-shown.length)+' weitere unbeantwortete Vorlesungen</small>':'')+
        '<button type="button" class="btn outline" data-attendance-later>Später erinnern</button></section>';
      if(attendanceMarkup.get(el)!==markup){el.innerHTML=markup;attendanceMarkup.set(el,markup)}
    }
  }
  async function patchWeek(plan){
    const r=await mutate('/api/productivity/weekly-plan','PATCH',{week_start:chosenWeek,...plan});
    if(r)renderWeeklyPlanner();
  }
  function bindWeeklyPlanner(){
    const root=$w('#weekly-planner-root');
    if(!root)return;
    root.addEventListener('click',async e=>{
      const el=e.target.closest('button');if(!el)return;
      if(el.hasAttribute('data-week-shift')){chosenWeek=offsetDay(chosenWeek,Number(el.dataset.weekShift));renderWeeklyPlanner();return}
      if(el.hasAttribute('data-week-current')){chosenWeek=monday(localDate(new Date()));renderWeeklyPlanner();return}
      if(el.id==='weekly-use-default-goals'){
        const plan=structuredClone(stateForWeek(chosenWeek));
        plan.subject_minutes??={};
        for(const sub of state.subjects)if(!sub.archived&&sub.weekly_goal_minutes)plan.subject_minutes[sub.id]=sub.weekly_goal_minutes;
        await patchWeek(plan);return;
      }
      if(el.hasAttribute('data-week-goal-remove')){
        const plan=structuredClone(stateForWeek(chosenWeek));
        plan.outcome_ids=plan.outcome_ids.filter(id=>id!==el.dataset.weekGoalRemove);
        await patchWeek(plan);return;
      }
      if(el.hasAttribute('data-week-remove')){
        const plan=structuredClone(stateForWeek(chosenWeek)),day=el.dataset.weekRemove;
        plan.days[day]=(plan.days[day]||[]).filter(id=>id!==el.dataset.weekTask);
        await patchWeek(plan);return;
      }
      if(el.hasAttribute('data-lecture-delete')){
        if(!confirm(StudyI18n.language==='en'?'Delete this recurring lecture and all its attendance records?':'Diese wiederkehrende Vorlesung und ihre Anwesenheitseinträge löschen?'))return;
        await mutate('/api/productivity/lectures/'+el.dataset.lectureDelete,'DELETE',{});return;
      }
    });
    root.addEventListener('submit',async e=>{
      e.preventDefault();
      const form=e.target;
      if(form.id==='weekly-subject-budget-form'){
        const plan=structuredClone(stateForWeek(chosenWeek)),targets={};
        for(const input of form.querySelectorAll('[data-subject-budget]')){
          if(input.value==='')continue;
          const hours=Number(input.value),minutes=Math.round(hours*60);
          if(!Number.isFinite(hours)||hours<0||hours>168||Math.abs(hours*60-minutes)>0.00001){
            toast('Bitte gültige Stundenwerte eingeben.',true);return;
          }
          if(minutes)targets[input.dataset.subjectBudget]=minutes;
        }
        // Preserve archived subjects with prior budgets (not shown in the form).
        const visible=new Set([...form.querySelectorAll('[data-subject-budget]')].map(i=>i.dataset.subjectBudget));
        for(const [id,minutes] of Object.entries(plan.subject_minutes||{}))if(!visible.has(id))targets[id]=minutes;
        plan.subject_minutes=targets;
        await patchWeek(plan);return;
      }
      if(form.id==='weekly-goal-form'){
        const id=$w('#weekly-goal-task').value;if(!id)return;
        const plan=structuredClone(stateForWeek(chosenWeek));
        if(!plan.outcome_ids.includes(id))plan.outcome_ids.push(id);
        await patchWeek(plan);return;
      }
      if(form.classList.contains('weekly-add-form')){
        const day=form.dataset.weekDay,id=form.elements.task.value;if(!id)return;
        const plan=structuredClone(stateForWeek(chosenWeek));
        plan.days[day]??=[];
        if(!plan.days[day].includes(id))plan.days[day].push(id);
        await patchWeek(plan);return;
      }
      if(form.id==='weekly-lecture-form'){
        const body=Object.fromEntries(new FormData(form).entries());
        body.weekday=Number(body.weekday);
        body.last_date=body.last_date||null;
        body.timezone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
        const r=await mutate('/api/productivity/lectures','POST',body);
        if(r)toast('Vorlesung wurde als wöchentlicher Termin gespeichert.');
      }
    });
    document.addEventListener('click',async e=>{
      if(e.target.closest('[data-attendance-later]')){
        for(const entry of outstandingLectures(state?.productivity||{}).filter(p=>!deferredAttendance.has(p.lecture.id+':'+p.day)).slice(0,3))
          deferredAttendance.add(entry.lecture.id+':'+entry.day);
        renderAttendance();return;
      }
      const b=e.target.closest('[data-attendance-id]');if(!b)return;
      const result=await mutate('/api/productivity/lectures/'+b.dataset.attendanceId+'/attendance','PATCH',{
        date:b.dataset.attendanceDay,status:b.dataset.attendanceStatus});
      if(result)toast('Vorlesungsanwesenheit gespeichert.');
    });
  }
  const LOTR_THEATRICAL_TRILOGY_MINUTES=558; // Approximate 9 h 18 min, three theatrical films.
  function focusFilmComparison(seconds, language='de'){
    const minutes=Math.max(0,Number(seconds)||0)/60;
    const equivalent=minutes/LOTR_THEATRICAL_TRILOGY_MINUTES;
    const formatted=equivalent.toLocaleString(language==='en'?'en-GB':'de-CH',{minimumFractionDigits:1,maximumFractionDigits:1});
    return language==='en'
      ? 'Your recorded focus time could have played The Lord of the Rings theatrical trilogy about '+formatted+' times (approx. 9 h 18 min per trilogy).'
      : 'In deiner erfassten Fokuszeit hättest du die Herr-der-Ringe-Kinotrilogie etwa '+formatted+'-mal schauen können (ca. 9 h 18 min pro Trilogie).';
  }
  function accomplishmentsEffort(week){
    const effort=weekBudget(week);
    const effortRows=effort.rows.filter(r=>r.target!=null||r.seconds>0);
    return '<section class="panel accomplishments-effort"><span class="eyebrow">AUFWAND ZÄHLT AUCH OHNE ABSCHLUSS</span><h3>Diese Woche: '+fmtFocus(effort.seconds)+' Fokuszeit</h3>'+
      '<p class="inside-hint">Wirklich investierte Zeit — unabhängig davon, ob eine Aufgabe abgeschlossen ist. Zeit allein garantiert keinen Lernerfolg.</p>'+
      '<div class="accomplishments-effort-list">'+effortRows.map(r=>'<div class="accomplishments-effort-row"><span>'+h(r.subject.name)+'</span><strong>'+fmtFocus(r.seconds)+(r.target!=null?' / '+fmtFocus(r.target*60)+' geplant':'')+'</strong></div>').join('')+'</div></section>';
  }
  function refreshSubjectStudyTime(){
    if(currentPage==='today'){renderTodayStudyTime();return}
    if(currentPage==='done'){
      const panel=$w('.accomplishments-effort');
      if(panel)panel.outerHTML=accomplishmentsEffort(monday(localDate(new Date())));
      return;
    }
    if(currentPage!=='week')return;
    const root=$w('#weekly-planner-root');
    if(!root)return;
    const budget=weekBudget(chosenWeek),total=root.querySelector('.weekly-budget-total strong');
    if(total)total.textContent=fmtFocus(budget.seconds);
    const rows=new Map(budget.rows.map(r=>[r.subject.id,r]));
    // Refresh only time readouts, preserving unsaved budget inputs and other forms.
    for(const input of root.querySelectorAll('[data-subject-budget]')){
      const r=rows.get(input.dataset.subjectBudget);
      if(!r)continue;
      const row=input.closest('.weekly-subject-budget-row'),progress=row.querySelector('[role="progressbar"]'),pct=budgetPercent(r);
      row.querySelector('.weekly-budget-result strong').textContent=fmtFocus(r.seconds)+' investiert';
      progress.setAttribute('aria-valuenow',pct);
      progress.firstElementChild.style.width=pct+'%';
    }
  }
  function renderAccomplishments(){
    const root=$w('#accomplishments-root');
    if(!root||!state)return;
    const today=localDate(new Date()),week=monday(today);
    const end=doneRange==='week'?week:doneRange==='month'?offsetDay(today,-29):'0000-01-01';
    const completed=state.tasks.filter(t=>t.status==='done'&&t.completed_at&&localDate(new Date(t.completed_at))>=end);
    // Avoid counting a parent and its completed children as separate final outcomes.
    const visible=completed.filter(t=>!t.parent_id||!completed.some(parent=>parent.id===t.parent_id));
    const goals=new Set(state.productivity?.weekly_plans?.[week]?.outcome_ids||[]);
    visible.sort((a,b)=>Number(goals.has(b.id))-Number(goals.has(a.id))||new Date(b.completed_at)-new Date(a.completed_at));
    const subjects=state.subjects;
    const start=doneRange==='all'?null:midday(end);
    if(start)start.setHours(0,0,0,0);
    const recorded= start ? StudyTime.completedInWindow(state.sessions,start.getTime(),Date.now()) : state.sessions;
    const focusedSeconds=recorded.reduce((sum,s)=>sum+(Number(s.duration_seconds)||0),0);
    const focusComparison=focusedSeconds>0?'<div class="accomplishment-fun panel"><strong>'+
      (StudyI18n.language==='en'?'A different kind of marathon':'Dein Lernmarathon')+
      '</strong><p>'+h(focusFilmComparison(focusedSeconds,StudyI18n.language))+'</p></div>':'';
    const cards=visible.slice(0,80).map(t=>{
      const sub=subjects.find(s=>s.id===t.subject_id);
      const used=secondsByTask(t.id);
      return '<article class="panel accomplishment-card"><div class="accomplishment-check">✓</div><div><strong>'+h(t.title)+'</strong><div class="accomplishment-meta">'+h(sub?.name||'')+StudyI18n.separator()+h(localDate(new Date(t.completed_at)))+
        (goals.has(t.id)?StudyI18n.separator()+(StudyI18n.language==='en'?'Weekly outcome achieved':'Wochenziel erreicht'):'')+(used>0?StudyI18n.separator()+Math.round(used/60)+(StudyI18n.language==='en'?' min focus':' min Fokus'):'')+'</div></div></article>';
    }).join('');
    const pile=window.ExamSpace?.stacks?.(visible.filter(t=>!t.parent_id).length,state.tasks.filter(t=>!t.parent_id&&t.status!=='done').length)||'';
    root.innerHTML=accomplishmentsEffort(week)+
      '<section class="panel accomplishments-intro"><div><span class="eyebrow">DEINE ERGEBNISSE</span><h3>'+visible.length+' abgeschlossene Ergebnisse</h3>'+
      '<p class="inside-hint">Abschlüsse werden aus deinen existierenden Aufgaben automatisch übernommen. Erledigte Unteraufgaben zählen nicht zusätzlich, wenn ihre Hauptaufgabe ebenfalls abgeschlossen ist.</p></div>'+
      '<div class="accomplishment-filters">'+[['week','Diese Woche'],['month','30 Tage'],['all','Alle']].map(([key,label])=>'<button type="button" class="btn '+(doneRange===key?'primary':'outline')+'" data-done-range="'+key+'">'+label+'</button>').join('')+'</div></section>'+pile+
      focusComparison+
      '<div class="accomplishment-list">'+(cards||'<div class="panel today-empty">Noch keine abgeschlossenen Ergebnisse im ausgewählten Zeitraum.</div>')+'</div>';
  }
  function bindAccomplishments(){
    $w('#accomplishments-root')?.addEventListener('click',e=>{
      const el=e.target.closest('[data-done-range]');
      if(!el)return;
      doneRange=el.dataset.doneRange;renderAccomplishments();
    });
  }
  function init(){
    const today=$w('#page-today');
    if(today){
      const node=document.createElement('div');
      node.id='today-lecture-attendance';node.hidden=true;
      today.insertBefore(node,today.querySelector('.today-summary'));
      const effort=document.createElement('div');
      effort.id='today-subject-study-time';effort.hidden=true;
      today.insertBefore(effort,today.querySelector('.today-summary'));
    }
    if(typeof state!=='undefined'&&state)renderAttendance();
    bindWeeklyPlanner();
    bindAccomplishments();
  }
  if(typeof window!=='undefined'){
    window.renderWeeklyPlanner=()=>{if(state&&$w('#weekly-planner-root'))renderWeeklyPlanner();};
    window.renderAccomplishments=()=>{if(state&&$w('#accomplishments-root'))renderAccomplishments();};
    window.renderSubjectStudyTime=()=>{if(state)refreshSubjectStudyTime();};
    window.renderLectureAttendance=(force=false)=>{
      if(!state||document.hidden||!['today','week'].includes(currentPage))return;
      if(force||Date.now()-lastAttendanceCheck>=60000)renderAttendance();
    };
  }
  if(typeof window!=="undefined")window.StudyWeek={localDate,monday,subjectFocusSeconds,fmtFocus};
  if(typeof module==='object'&&module.exports)module.exports={localDate,monday,offsetDay,datesInWeek,lectureOccurs,lecturePassed,outstandingLectures,focusFilmComparison,subjectFocusSeconds,subjectWeekStats,fmtFocus};
  if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',init);
})();