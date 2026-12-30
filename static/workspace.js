'use strict';
// A view of the existing exam links and notes. No course task is moved or copied.
window.ExamSpace=(()=>{
  const tr=(de,en)=>StudyI18n.language==='en'?en:de;
  const h=escapeHtml, toggle=$('#exam-mode');
  let owner,active=false,mixed=false,period='all',snapshot,allSessions=[],rows=[],examSeconds=new Map();
  const matches=s=>!!s.exam_time===active;
  const key=()=> 'studytracker.exam-mode.'+user.id;
  function prepare(){
    if(owner!==accountEpoch){
      owner=accountEpoch;active=mixed=false;period='all';
      try{active=localStorage.getItem(key())==='1'}catch{}
    }
    if(snapshot!==state){
      snapshot=state;
      allSessions=state.sessions;
      examSeconds=new Map();
      for(const session of allSessions){if(session.exam_id&&session.exam_task_id){const ref=JSON.stringify([session.exam_id,session.exam_task_id]);examSeconds.set(ref,(examSeconds.get(ref)||0)+session.duration_seconds)}}
      state.sessions=allSessions.filter(matches);
    }
    toggle.textContent=tr('Prüfungsmodus','Exam mode');
    toggle.setAttribute('aria-checked',String(active));
    document.documentElement.classList.toggle('exam-mode',active);
  }
  toggle.onclick=()=>{
    active=!active;mixed=false;
    try{localStorage.setItem(key(),active?'1':'0')}catch{}
    state.sessions=allSessions.filter(matches);
    indexedState=null;
    renderAll();
  };

  function repeatGroups(e){
    const groups=new Map(), links=new Map(e.items.map(i=>[i.task_id,i]));
    for(const r of [...state.solved_rows,...e.wall_rows]){
      const t=taskById(r.id);
      if(t.subject_id!==e.subject_id || (t.exam_id&&t.exam_id!==e.id))continue;
      const source=e.wall?.groups?.[r.id]??r.source;
      if(!groups.has(source))groups.set(source,new Set());
      for(const id of r.members){
        if(taskById(id).status==='done'||links.get(id)?.attempts.length)groups.get(source).add(id);
      }
    }
    return [...groups].filter(([,ids])=>ids.size);
  }
  function repeatIds(e,index){
    return [...new Set(repeatGroups(e).flatMap(([,ids],i)=>index==='all'||i===Number(index)?[...ids]:[]))];
  }
  function intake(e,draft={}){
    const project=e.kind==='project';
    const groups=project?[]:repeatGroups(e);
    return `<details class="exam-intake" ${draft.text||draft.error||draft.pending?'open':''}><summary>${project?tr('Projekt-To-dos importieren','Import project to-dos'):tr('Aufgaben importieren oder wiederholen','Import or practice again')}</summary>
      <p>${project?tr('Nur für dieses Projekt. Verwende To-do-JSON für','Only for this project. Use to-do JSON for'):tr('Nur für diese Prüfung. Verwende die gewohnte Aufgaben-JSON für','Only for this exam. Use the usual task JSON for')} ${h(subject(e.subject_id).name)}.</p>
      <button type="button" class="btn outline" data-exam="copy-import">${tr('GPT-Prompt kopieren','Copy GPT prompt')}</button>
      <textarea id="exam-prompt" readonly hidden aria-label="GPT prompt">${h(project?StudyImportWizard.projectPrompt(subject(e.subject_id),StudyI18n.language,e.deadline):StudyImportWizard.examPrompt(subject(e.subject_id),StudyI18n.language))}</textarea>
      <label for="exam-paste-json">${tr('JSON direkt einfügen','Paste JSON directly')}</label>
      <p id="exam-paste-hint">${tr('Rohes JSON oder den vollständigen JSON-Codeblock einfügen.','Paste raw JSON or the complete JSON code block.')}</p>
      <textarea id="exam-paste-json" rows="5" spellcheck="false" aria-describedby="exam-paste-hint" placeholder="${tr('JSON-Antwort hier einfügen …','Paste JSON response here…')}" ${draft.pending?'readonly':''}>${h(draft.text||'')}</textarea>
      <button type="button" class="btn primary" data-exam="paste-import" ${draft.pending?'disabled':''}>${tr('JSON direkt importieren','Import pasted JSON')}</button>
      <p id="exam-paste-status" role="status" aria-live="polite" data-error="${!!draft.error}">${h(draft.error|| (draft.pending?tr('Import läuft …','Importing…'):''))}</p>
      <label for="exam-file">${tr('Oder JSON-Datei hochladen','Or upload a JSON file')}</label>
      <input type="file" accept=".json" id="exam-file" aria-label="${tr('Prüfungsaufgaben importieren','Import exam tasks')}" ${draft.pending?'disabled':''}>
      ${groups.length?`<div><select id="repeat-source" aria-label="${tr('Gelöste Aufgaben','Solved tasks')}">
      <option value="all">${tr('Alle gelösten Aufgaben','All solved tasks')}</option>
      ${groups.map(([g],i)=>`<option value="${i}">${h(g||tr('Ohne Woche','Unassigned'))}</option>`).join('')}</select>
      <button class="btn outline" data-exam="repeat-group">${tr('Erneut üben','Practice again')}</button></div>`:''}</details>`;
  }
  function collect(){
    const today=dateKey(new Date()), result=[];
    for(const exam of state.exams||[]){
      if(StudyDeadlines.isArchived(exam,today))continue;
      const context={exam,label:subject(exam.subject_id).name};
      const onNote=exam.wall?.days?.[today]||[];
      for(const row of StudyWall.rowsFor(exam,context).byId.values()){
        row.today=onNote.includes(JSON.parse(row.id)[1]);
        result.push(row);
      }
    }
    return result;
  }
  function meter(label,n,total){
    return `<div class="space-meter"><span>${h(label)}</span><strong>${n} / ${total}</strong>
      <progress aria-label="${h(label)}" value="${n}" max="${total||1}"></progress></div>`;
  }
  function stacks(done,open){
    const total=done+open;
    const pile=(n,label)=>`<div><div class="paper-level" aria-hidden="true"><i style="height:${total?n*100/total:0}%"></i></div>
      <strong>${n}</strong> ${label}</div>`;
    return `<section class="paper-count" data-no-translate>
      <h2>${active?tr('Aktive Prüfungen und Projekte','Active exams and projects'):tr('Hauptaufgaben · Erledigt im Zeitraum und aktuell offen','Main tasks · Completed in range and currently open')}</h2>
      <div class="paper-pair">${pile(done,tr('Erledigt','Done'))}${pile(open,tr('Offen','Open'))}</div>
      <p>${total?done+' / '+total+' · '+Math.round(100*done/total)+'%':tr('Keine Aufgaben','No tasks')}</p></section>`;
  }
  function focusNote(){
    const timer=state.active_timer;
    if(!timer?.exam_time)return '';
    const exam=state.exams.find(e=>e.id===timer.exam_id);
    const task=timer.exam_task_id&&taskById(timer.exam_task_id);
    const mode=timer.mode==='paused'?tr('Unterbrochen','Paused'):timer.mode==='break'?tr('Pause','Break'):tr('Im Fokus','In focus');
    return `<button type="button" class="focus-paper" data-space="resume-focus"><span><small>${mode} · ${h(subject(timer.subject_id)?.name)}${exam?' / '+h(exam.title):''}</small>
      <strong>${h(task?.title||timer.title||tr('Freies Lernen','Free study'))}</strong></span><span><time id="paper-clock"></time><small>${tr('Fokus öffnen','Open focus')} ↗</small></span></button>`;
  }
  function achievements(){
    const main=rootTasks();
    const exams=[...new Set(rows.map(r=>r.context.exam))], practice=rows.filter(r=>!r.project), projects=rows.filter(r=>r.project);
    return `<article class="panel space-report"><h2>${tr('Hauptaufgaben im Überblick','Main exercises at a glance')}</h2>
      ${active?'':meter(tr('Semester abgeschlossen','Semester tasks completed'),main.filter(t=>t.status==='done').length,main.length)}
      ${meter(tr('Für Prüfungen geübt','Practiced for exams'),practice.filter(r=>r.done).length,practice.length)}
      ${projects.length?meter(tr('Projekt-To-dos erledigt','Project to-dos done'),projects.filter(r=>r.done).length,projects.length):''}
      ${exams.map(e=>{const list=rows.filter(r=>r.context.exam===e);return meter(e.title,list.filter(r=>r.done).length,list.length)}).join('')}</article>`;
  }
  function hours(){
    const end=Date.now(),start=period==='week'?+weekStart(end):period==='today'?+dateCutoff('today'):0;
    const data=mixed?allSessions:state.sessions;
    const sessions=StudyTime.completedInWindow(data,start,end).slice();
    const timer=state.active_timer;
    if(timer&&(mixed||matches(timer))){
      const live=StudyTime.clipSession({...timer,live:true},start,end);
      if(live)sessions.push(live);
    }
    const totals=new Map();
    for(const s of sessions)totals.set(s.subject_id,(totals.get(s.subject_id)||0)+s.duration_seconds);
    const max=Math.max(1,...totals.values());
    const hoursText=n=>(n/3600).toLocaleString(StudyI18n.locale(),{minimumFractionDigits:2,maximumFractionDigits:2})+' h';
    return `<article class="space-hours panel"><div class="space-head"><h2>${tr('Fokuszeit pro Fach','Focus hours by subject')}</h2>
      <select id="hours-period" aria-label="${tr('Zeitraum','Range')}">${[['all',tr('Gesamte Zeit','All time')],['week',tr('Diese Woche','This week')],['today',tr('Heute','Today')]].map(([v,l])=>`<option value="${v}" ${v===period?'selected':''}>${l}</option>`).join('')}</select></div>
      <label><input id="hours-mixed" type="checkbox" ${mixed?'checked':''}> ${active?tr('Semesterzeiten einbeziehen','Include semester time'):tr('Prüfungszeiten einbeziehen','Include exam time')}</label>
      ${state.subjects.filter(s=>totals.has(s.id)||!s.archived).map(s=>`<div class="space-meter" style="--tone:${h(s.color)}"><span>${h(s.name)}</span><strong data-seconds="${Math.round(totals.get(s.id)||0)}">${hoursText(totals.get(s.id)||0)}</strong><progress aria-label="${h(s.name)}" max="${max}" value="${totals.get(s.id)||0}"></progress></div>`).join('')}
      <b>${tr('Gesamt','Total')} · ${hoursText(totalSeconds(sessions))}</b></article>`;
  }
  function card(r){
    const e=r.context.exam;
    return `<article class="space-task" style="--tone:${h(subject(e.subject_id).color)}">
      <small>${h(e.title)} / ${h(r.group||tr('Ohne Woche','Unassigned'))}</small>
      ${r.done&&!r.project?`<button class="saved-review" data-space="history" data-ref="${h(r.id)}"><strong>${h(r.title)}</strong> · ${tr('Versuche','Attempts')} ↗</button>`:`<strong>${h(r.title)}</strong>`}
      <small data-exam-focus-seconds="${(examSeconds.get(r.id)||0)}">${tr('Fokuszeit','Focus time')} · ${fmt((examSeconds.get(r.id)||0))}</small>
      ${r.practiced&&!r.done?`<small>↻ ${tr('Wieder offen','Open again')}</small>`:''}
      <div><button data-space="${r.done?'retry':'mark'}" data-ref="${h(r.id)}">${r.done?tr('Wieder öffnen','Open again'):r.project?tr('Erledigen','Mark done'):tr('Als geübt markieren','Mark practiced')}</button>
      ${r.done?'':`<button data-space="${r.today?'remove':'add'}" data-ref="${h(r.id)}">${r.today?tr('Von heute entfernen','Remove from today'):tr('+ Heute','+ Today')}</button>`}
      ${state.active_timer||r.done?'':`<button data-space="focus" data-ref="${h(r.id)}">${tr('Fokus starten','Start focus')}</button>`}</div></article>`;
  }
  function lane(title,list){
    return `<section class="space-lane"><h3>${title} <small>${list.length}</small></h3>${list.map(card).join('')||'—'}</section>`;
  }
  function content(){
    const today=dateKey(new Date());
    const order=(state.wall_order?.[today]||[]).map(pair=>JSON.stringify(pair));
    const daily=rows.filter(r=>r.today).sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
    const open=rows.filter(r=>!r.done),done=rows.filter(r=>r.done);
    const note=lane(tr('Mein Tageszettel','My day note'),daily);
    switch(currentPage){
      case 'board':return `<div class="space-columns">${lane(tr('Offen','Open'),open.filter(r=>!r.today))}${lane(tr('Heute','Today'),daily.filter(r=>!r.done))}${lane(tr('Erledigt / geübt','Done / practiced'),done)}</div>`;
      case 'today':return note;
      case 'week':return Array.from({length:7},(_,i)=>{
        const d=weekStart();d.setDate(d.getDate()+i);
        const day=dateKey(d),list=rows.filter(r=>r.context.exam.wall?.days?.[day]?.includes(JSON.parse(r.id)[1]));
        return list.length?lane(formatDate(d),list):'';
      }).join('')||tr('Noch keine Tageszettel diese Woche.','No notes this week yet.');
      case 'done':return stacks(done.length,open.length)+achievements()+lane(tr('Erledigt / geübt','Done / practiced'),done);
      case 'insights':return hours()+achievements();
      default:return `${focusNote()}<div class="space-columns summary">${StudyWall.overview(StudyDeadlines.visibleExams(state.exams,today,false))}${achievements()}</div>`;
    }
  }
  function render(){
    const page=$('#page-'+currentPage);
    $$('.space-view').forEach(el=>el.remove());
    rows=active||currentPage==='done'?collect():[];
    if(active){
      $('#board-side-count').textContent=rows.filter(r=>!r.done).length;
      $('#today-side-count').textContent=rows.filter(r=>r.today&&!r.done).length;
    }
    const titles={overview:tr('Übersicht','Overview'),today:tr('Heute','Today'),week:tr('Woche','Week'),board:'Kanban',done:tr('Erfolge','Accomplishments'),insights:tr('Auswertungen','Insights')};
    if(!titles[currentPage])return false;
    const view=document.createElement('div');
    view.className='space-view';view.dataset.noTranslate='';
    if(!active){
      if(['insights','done'].includes(currentPage)){
        view.innerHTML=currentPage==='insights'?hours():achievements();
        page.querySelector('.page-heading').after(view);
      }
      return false;
    }
    view.innerHTML=`<div class="space-head"><div><small>${tr('PRÜFUNGSVORBEREITUNG','EXAM PREP')}</small><h1>${titles[currentPage]}</h1></div>
      <div><button class="btn outline" data-space="prep">${tr('Prüfungen','Exam prep')}</button>
      <button class="btn primary" data-space="wall">${tr('Lernwand','Study wall')}</button></div></div>
      ${content()}`;
    page.prepend(view);
    if(currentPage==='overview'){
      renderTimer();
      page.insertAdjacentHTML('beforeend',ExamPhase.agenda());
    }
    return true;
  }
  function refreshTime(){
    const panel=$('.space-hours');
    if(panel)panel.outerHTML=hours();
  }
  document.addEventListener('change',event=>{
    if(event.target.id==='hours-period')period=event.target.value;
    else if(event.target.id==='hours-mixed')mixed=event.target.checked;
    else return;
    refreshTime();
    $('#'+event.target.id)?.focus({preventScroll:true});
  });
  document.addEventListener('click',async event=>{
    const b=event.target.closest('[data-space]');
    if(!b)return;
    const action=b.dataset.space;
    if(action==='resume-focus')return window.openProductivityFocus();
    if(action==='history')return ExamHistory.showRow(...JSON.parse(b.dataset.ref));
    if(action==='planner')return ExamPhase.openLatest();
    if(action==='prep'||action==='wall')return openPrep(action==='wall');
    const [exam_id,task_id]=JSON.parse(b.dataset.ref);
    if(action==='focus'){
      const row=rows.find(r=>r.id===b.dataset.ref);
      $('#timer-subject').value=row.context.exam.subject_id;
      renderTimerTasks();
      $('#timer-task').value=JSON.stringify([exam_id,task_id]);
      if(!$('#timer-task').value)return toast(tr('Aufgabe nicht verfügbar.','Task unavailable.'),true);
      $('#timer-title').value=row.title.slice(0,180);
      return timerAction('start');
    }
    b.disabled=true;
    const day=dateKey(new Date());
    await mutate('/api/exams','POST',{action:'wall-'+action,exam_id,task_id,date:day,today:day});
    b.disabled=false;
  });
  return {stacks,get active(){return active},matches,prepare,render,refreshTime,intake,repeatIds,focusSeconds:(eid,tid)=>examSeconds.get(JSON.stringify([eid,tid]))||0};
})();
