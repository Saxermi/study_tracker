'use strict';
(() => {
  const isProject = e => e?.kind==='project';
  const isArchived = (e,today) => isProject(e)?!!e.project_archived:e.deadline<today;
  const visibleExams = (exams, today, archived) => exams
    .filter(e => isArchived(e,today) === archived)
    .sort((a,b) => a.deadline.localeCompare(b.deadline) * (archived ? -1 : 1));

  // Each source retains its own latest observation. No rating means unknown.
  function latest(task, item, source) {
    const attempt = item?.attempts.slice().reverse().find(a => a[source]);
    return attempt?.[source] || task[source === 'self' ? 'exercise_review' : 'exercise_review_gpt'];
  }
  const needsReview = r => !!(r && (['incorrect','partial'].includes(r.outcome) ||
    r.issues?.length || r.issue || r.skill_gap || r.help_total >= 3 || r.help_chatgpt >= 3));

  if (typeof module !== 'undefined') module.exports = {visibleExams,latest,needsReview,isProject,isArchived};
  if (typeof document === 'undefined') return;

  window.StudyDeadlines={isProject,isArchived,visibleExams};
  const root = document.querySelector('#page-exams');
  const {localDate,monday,subjectFocusSeconds,fmtFocus} = window.StudyWeek;
  const h = escapeHtml;
  const tr = (de,en) => StudyI18n.language === 'en' ? en : de;
  const dateLabel = d => new Date(d+'T12:00').toLocaleDateString(StudyI18n.locale(),{day:'numeric',month:'short',year:'numeric'});
  let owner, selected, archived=false, filter='all', source='self', day, query='';
  const button = (action,label,id='',style='outline') =>
    `<button type="button" class="btn ${style}" data-exam="${action}" data-id="${h(id)}">${label}</button>`;
  const send = (action,fields={}) => mutate('/api/exams','POST',{action,exam_id:selected,...fields});
  const current = () => state.exams.find(e => e.id===selected);

  function editor(e) {
    const title=tr('Prüfung oder Abgabe','Exam or deadline');
    return `<form class="exam-form" data-form="${e?'edit':'create'}">
      <label>${title}<input required name="title" maxlength="140" value="${h(e?.title||'')}"></label>
      ${e?'':`<label>${tr('Fach','Subject')}<select name="subject_id" required>
      ${activeSubjects().map(s=>`<option value="${h(s.id)}">${h(s.name)}</option>`).join('')}</select></label>`}
      <label>${tr('Art','Type')}<select name="kind"><option value="exam" ${!isProject(e)?'selected':''}>${tr('Prüfung','Exam')}</option><option value="project" ${isProject(e)?'selected':''}>${tr('Projekt / Abgabe','Project / deliverable')}</option></select></label>
      <label>${tr('Datum','Date')}<input required type="date" name="deadline" value="${h(e?.deadline||'')}"></label>
      <button class="btn primary">${tr('Speichern','Save')}</button></form>`;
  }

  // Keep punctuation in user-entered text untouched.
  const separator = StudyI18n.separator;

  function availability(e) {
    const week=monday(day), sid=e.subject_id;
    const capacity=state.productivity.daily_plans[day]?.capacity_minutes;
    const budget=state.productivity.weekly_plans[week]?.subject_minutes?.[sid];
    const expanded=root.querySelector('.exam-time')?.open ?? matchMedia("(min-width:1151px)").matches;
    const focus=subjectFocusSeconds(state.sessions,sid,week,state.active_timer);
    return `<details class="panel exam-time" ${expanded?"open":""}>
      <summary>${tr('Meine Zeit','My time')}${separator()}${budget?fmtFocus(budget*60):tr('optional','optional')}</summary>
      <p>${tr('Optional, mit Heute und Woche geteilt. Keine automatische Planung.','Optional, shared with Today and Week. No automatic scheduling.')}</p>
      <label>${tr('Tag wählen','Choose day')}<input id="exam-day" type="date" value="${day}"></label>
      <form data-form="daily"><label>${tr('Verfügbar für alle Fächer (min)','Available for all subjects (min)')}
        <input name="minutes" type="number" min="1" max="1440" placeholder="—" value="${capacity??''}"></label>
        <button class="btn outline">${tr('Tag speichern','Save day')}</button></form>
      <form data-form="budget"><label>${h(subject(sid)?.name)}${separator()}${tr('Woche ab','week of')} ${dateLabel(week)} (h)
        <input name="hours" type="number" min="0" max="168" step="any" placeholder="—" value="${budget?budget/60:''}"></label>
        <button class="btn outline">${tr('Woche speichern','Save week')}</button></form>
      <p>${fmtFocus(focus)} ${tr('Fokuszeit','focus time')}${budget?' / '+fmtFocus(budget*60):''}</p>
      </details>`;
  }

  function evidence(r) {
    if(!r)return '';
    const codes=r.issues?.length?r.issues:r.issue?[r.issue]:[];
    const labels=codes.map(c=>reviewLang().issues[StudyExerciseReview.ISSUES.indexOf(c)]);
    const summary=[r.outcome && assessmentLabel('outcome',r.outcome),...labels,r.skill_gap,
      r.help_total!=null?tr('Hilfe ','Help ')+r.help_total+'/5':''].filter(Boolean);
    return `<p>${h(summary.join(separator()))}</p>${r.weakness?`<p>${h(r.weakness)}</p>`:''}
      ${r.next_action?`<strong>→ ${h(r.next_action)}</strong>`:''}`;
  }

  let repeated=new Set();
  const intakeDrafts=new Map();
  const intakeDraft=id=>{
    if(!intakeDrafts.has(id))intakeDrafts.set(id,{text:'',error:'',pending:false});
    return intakeDrafts.get(id);
  };
  // Both sources use the same parser, exam-scoped endpoint and result handling.
  async function importExamTasks(exam_id,draft,readText,pasted){
    if(draft.pending)return;
    const epoch=accountEpoch;
    draft.pending=true;draft.error='';
    const updateControls=()=>{
      if(epoch!==accountEpoch||selected!==exam_id)return;
      const field=root.querySelector('#exam-paste-json');
      const submit=root.querySelector('[data-exam="paste-import"]');
      const file=root.querySelector('#exam-file');
      const status=root.querySelector('#exam-paste-status');
      if(field)field.readOnly=draft.pending;
      if(submit)submit.disabled=draft.pending;
      if(file)file.disabled=draft.pending;
      if(status){
        status.dataset.error=String(!!draft.error);
        status.textContent=draft.error||(draft.pending?tr('Import läuft …','Importing…'):'');
      }
    };
    updateControls();
    try{
      const raw=await readText();
      if(epoch!==accountEpoch)return;
      const payload=StudyImportWizard.parseTaskImport(raw);
      const ids=new Set(payload.tasks.map(t=>t?.external_id?.trim?.()));
      const known=(state.exam_tasks||[]).filter(t=>t.exam_id===exam_id&&ids.has(t.external_id));
      const result=await send('import',{exam_id,payload});
      if(epoch!==accountEpoch)return;
      if(!result){
        draft.error=tr('Import fehlgeschlagen. JSON bleibt erhalten.','Import failed. Pasted JSON was kept.');
        return;
      }
      if(pasted)draft.text='';
      draft.pending=false;
      if(selected===exam_id){
        repeated=new Set(known.map(t=>t.id));
        filter=isProject(current())?'all':result.skipped?'all':'selected';query='';render();
      }
      toast(result.added+tr(' importiert, ',' imported, ')+result.skipped+tr(' übersprungen',' skipped'));
    }catch(error){
      draft.error=error.message;
      if(epoch===accountEpoch)toast(error.message,true);
    }finally{
      draft.pending=false;
      updateControls();
    }
  }
  function taskRow(t,item,byTask) {
    const id=t.id, included=item?.selected;
    const history=item?.attempts||[];
    const match=t.possible_match;
    const reason=match && {solved:tr('im Semester gelöst','solved in semester'),
      practiced:tr('früher geübt','practiced before'),known:tr('bereits im Prüfungsbereich','already in exam prep')}[match.kind];
    return `<article class="exam-row" data-search="${h([t.title,t.description].join(' ').toLowerCase())}">
      <div><h4>${h(t.title)}</h4>
      <small>${t.exam_id?tr('Prüfungsaufgabe','Exam task'):t.status==='done'?tr('Bereits gelöst','Previously completed'):tr('Offene Aufgabe','Open task')}
      ${included?separator()+(item.done?tr('Geübt ✓','Practiced ✓'):history.length?tr('Wieder offen','Open again'):tr('Ausgewählt','Selected')):''}</small>
      ${repeated.has(t.id)?`<small> · ${tr('Bereits importiert','Already imported')}</small>`:''}
      ${t.source_week?`<small> · ${h(t.source_week)}</small>`:''}
      ${match?`<p class="exam-match">${tr('Möglicher Treffer','Possible match')} · ${reason} — ${h(match.title)}</p>`:''}
      ${ExamHistory.picker(t,!archived&&included&&!item.done,byTask)}
      ${t.description?`<details><summary>${tr('Beschreibung','Description')}</summary><p>${h(t.description)}</p></details>`:''}
      ${history.length?`<details><summary>${tr('Versuche','Attempts')} (${history.length})</summary>
        ${history.slice().reverse().map(a=>`<p>${new Date(a.at).toLocaleString(StudyI18n.locale())}</p>
          ${ExamHistory.comparison(a)}${!a.baseline&&a.self?tr('Selbst','Self')+evidence(a.self):''}${!a.baseline&&a.gpt?'GPT'+evidence(a.gpt):''}`).join('')}</details>`:''}</div>
      <div class="exam-actions">${archived?'':included?
        (item.done?button('retry',tr('Noch einmal','Retry'),id):button('attempt',tr('Versuch erfassen','Log attempt'),id,'primary'))+
        button('remove',tr('Abwählen','Deselect'),id):
        button('select',t.status==='done'?tr('Wiederholen','Practice again'):tr('Auswählen','Select'),id)}</div></article>`;
  }

  function project(e) {
    const items=new Map(e.items.map(i=>[i.task_id,i]));
    const tasks=(e.wall_rows||[]).map(r=>({row:r,task:taskById(r.id),done:!!items.get(r.id)?.project_completed_at}));
    const completed=tasks.filter(x=>x.done).length, today=localDate(new Date());
    const onToday=new Set(e.wall?.days?.[today]||[]);
    const ordered=tasks.slice().sort((a,b)=>(a.row.project_day??Infinity)-(b.row.project_day??Infinity));
    const next=ordered.find(x=>!x.done&&!x.row.blocked), nextBlock=next?.row.project_day;
    const suggested=next?ordered.filter(x=>!x.done&&!x.row.blocked&&x.row.project_day===nextBlock&&!onToday.has(x.row.id)):[];
    const groups=new Map();
    const mode=['all','open','solved','selected'].includes(filter)?filter:'all';
    for(const x of ordered){
      if(mode==='open'&&x.done||mode==='solved'&&!x.done||mode==='selected'&&!onToday.has(x.row.id))continue;
      const key=x.row.project_day??null;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(x);
    }
    const blockLabel=n=>n==null?tr('Ohne Block','Unassigned'):tr('Tag ','Day ')+n;
    function todo(x){
      const {row,task:t,done}=x;
      return `<article class="exam-row project-row" data-search="${h([t.title,t.description].join(' ').toLowerCase())}">
        <div><h4>${h(t.title)}</h4><small>${done?tr('Erledigt ✓','Done ✓'):tr('Offen','Open')}${onToday.has(row.id)?' · '+tr('Heute','Today'):''}${t.planned_minutes?' · '+t.planned_minutes+' min':''}${t.planned_for?' · '+dateLabel(t.planned_for):''} · ${tr('Fokuszeit','Focus time')}: ${fmtFocus(ExamSpace.focusSeconds(e.id,row.id))}</small>
        ${t.description?`<details><summary>${tr('Beschreibung','Description')}</summary><p>${h(t.description)}</p></details>`:''}
        ${archived?'':`<details><summary>${tr('Arbeitsblock ändern','Change work block')}</summary><form class="exam-form" data-form="project-plan-task"><input type="hidden" name="task_id" value="${h(row.id)}"><label>${tr('Tag / Block','Day / block')}<input type="number" min="1" max="366" name="project_day" value="${row.project_day??''}"></label><button class="btn outline">${tr('Speichern','Save')}</button></form></details>`}</div>
        <div class="exam-actions">${archived?'':button(done?'project-reopen':'project-complete',done?tr('Wieder öffnen','Reopen'):tr('Erledigen','Mark done'),row.id,done?'outline':'primary')+
          (!done?button(onToday.has(row.id)?'project-today-remove':'project-today-add',onToday.has(row.id)?tr('Von heute entfernen','Remove from today'):tr('+ Heute','+ Today'),row.id):'')+
          (!state.active_timer&&!done&&ExamSpace.active?button('project-focus',tr('Fokus starten','Start focus'),row.id):'')}</div>
      </article>`;
    }
    return `<div class="exam-grid"><div class="panel exam-work project-work">
      <span class="eyebrow">${h(subject(e.subject_id).name)}${separator()}${tr('Projekt','Project')}${separator()}${dateLabel(e.deadline)}</span>
      <h2>${h(e.title)}</h2>
      <details><summary>${tr('Titel, Art oder Datum ändern','Edit title, type or date')}</summary>${editor(e)}</details>
      ${archived?button('restore-project',tr('Projekt wiederherstellen','Restore project')):button('archive-project',tr('Projekt archivieren','Archive project'))}
      ${!archived&&e.deadline<today?`<p class="exam-match">${tr('Abgabetermin überschritten; offene To-dos bleiben verfügbar.','Deadline passed; open to-dos remain available.')}</p>`:''}
      ${archived?'':ExamSpace.intake(e,intakeDraft(e.id))}
      ${archived?'':`<details class="exam-intake"><summary>+ ${tr('To-do hinzufügen','Add to-do')}</summary><form class="project-create-task" data-form="project-create-task">
        <label>${tr('Titel','Title')}<input name="title" required maxlength="180"></label>
        <label>${tr('Beschreibung (optional)','Description (optional)')}<textarea name="description" rows="3" maxlength="3000"></textarea></label>
        <label>${tr('Tag / Block (optional)','Day / block (optional)')}<input type="number" name="project_day" min="1" max="366"></label>
        <label>${tr('Geschätzte Minuten (optional)','Estimated minutes (optional)')}<input type="number" name="planned_minutes" min="1" max="100000"></label>
        <button class="btn primary">${tr('To-do hinzufügen','Add to-do')}</button></form></details>`}
      <p>${completed} ${tr('erledigt','done')}${separator()}${tasks.length-completed} ${tr('offen','remaining')}</p>
      <progress aria-label="${tr('Erledigt','Done')}" value="${completed}" max="${tasks.length||1}"></progress>
      <p>${tr('Arbeitsblöcke sind eine Reihenfolge, keine Sperre. Du kannst jederzeit spätere To-dos vorziehen. Der ursprüngliche Block bleibt erhalten.','Work blocks are a suggested sequence, not a lock. Pull future to-dos forward at any time; their original block is retained.')}</p>
      ${!archived&&next?`<div class="project-next"><strong>${tr('Nächster offener Block','Next open block')}: ${h(blockLabel(nextBlock))}</strong>
        ${suggested.length?button('project-next-today',tr('Offene To-dos dieses Blocks zu Heute','Add open to-dos in this block to Today')):''}</div>`:''}
      <div class="exam-tabs">${[['all',tr('Alle','All'),tasks.length],['selected',tr('Heute','Today'),tasks.filter(x=>onToday.has(x.row.id)).length],['open',tr('Offen','Open'),tasks.length-completed],['solved',tr('Erledigt','Done'),completed]].map(([v,l,count])=>`<button class="btn outline" data-exam="filter" data-id="${v}" aria-pressed="${mode===v}">${l} (${count})</button>`).join('')}</div>
      <input id="exam-search" type="search" value="${h(query)}" placeholder="${tr('To-dos durchsuchen','Search to-dos')}" aria-label="${tr('Suche','Search')}">
      ${[...groups].map(([key,list])=>`<section class="project-block"><h3>${h(blockLabel(key))} <small>${list.filter(x=>x.done).length}/${list.length}</small></h3>${list.map(todo).join('')}</section>`).join('')}
      <p id="exam-empty">${tr('Keine passenden To-dos.','No matching to-dos.')}</p></div>${archived?'':availability(e)}</div>`;
  }

  function practice(e) {
    const byTask=ExamHistory.indexAttempts();
    const links=new Map(e.items.map(i=>[i.task_id,i]));
    const tasks=state.tasks.filter(t=>links.has(t.id)||t.subject_id===e.subject_id).concat((state.exam_tasks||[]).filter(t=>t.exam_id===e.id));
    const chosen=tasks.filter(t=>links.get(t.id)?.selected);
    const done=chosen.filter(t=>links.get(t.id).done).length;
    const list=archived?chosen:tasks;
    const flagged=list.filter(t=>needsReview(latest(t,links.get(t.id),source)));
    const groups={
      all:[tr('Alle','All'),list], selected:[tr('Auswahl','Selected'),chosen],
      review:[tr('Fehler & Hilfe','Errors & help'),flagged],
      open:[tr('Offen','Open'),list.filter(t=>t.status!=='done')],
      solved:[tr('Gelöst','Solved'),list.filter(t=>t.status==='done')]
    };
    const field=source==='self'?'exercise_review':'exercise_review_gpt';
    const summary=StudyFeedbackPatterns.summarize(flagged.map(t=>({[field]:latest(t,links.get(t.id),source)})),{source});
    const patterns=summary.issues.slice(0,3).map(i=>reviewLang().issues[StudyExerciseReview.ISSUES.indexOf(i.name)]+' × '+i.count);
    return `<div class="exam-grid"><div class="panel exam-work">
      <span class="eyebrow">${h(subject(e.subject_id)?.name)}${separator()}${dateLabel(e.deadline)}</span>
      <h2>${h(e.title)}</h2>
      <details><summary>${tr('Titel, Art oder Datum ändern','Edit title, type or date')}</summary>${editor(e)}</details>
      ${archived?'':ExamSpace.intake(e,intakeDraft(e.id))}
      <p>${done} ${tr('geübt','practiced')}${separator()}${chosen.length-done} ${tr('verbleibend','remaining')}</p>
      <progress aria-label="${tr('Geübt','Practiced')}" value="${done}" max="${chosen.length||1}"></progress>
      <p>${tr('Ein Versuch zählt als geübt. Die ursprüngliche Aufgabe bleibt unverändert.','One attempt counts as practiced. The original task stays unchanged.')}</p>
      <div class="exam-tabs">${Object.entries(groups).map(([key,[label,rows]])=>
        `<button class="btn outline" data-exam="filter" data-id="${key}" aria-pressed="${filter===key}">${label} (${rows.length})</button>`).join('')}</div>
      <div class="exam-tools"><input id="exam-search" type="search" value="${h(query)}" placeholder="${tr('Aufgaben durchsuchen','Search tasks')}" aria-label="${tr('Suche','Search')}">
      <label>${tr('Bewertung','Feedback')} <select id="exam-source"><option value="self">${tr('Selbst','Self')}</option><option value="gpt" ${source==='gpt'?'selected':''}>GPT</option></select></label></div>
      ${filter==='review'?`<p>${tr('Teilweise oder falsch, Problem, Lernlücke oder Hilfe ab 3/5.','Partial or incorrect, issue, skill gap or help of 3/5 or more.')} ${h(patterns.join(separator()))}</p>`:''}
      ${groups[filter][1].map(t=>taskRow(t,links.get(t.id),byTask)).join('')}
      <p id="exam-empty">${tr('Keine passenden Aufgaben.','No matching tasks.')}</p>
      </div>${archived?'':availability(e)}</div>`;
  }

  function search() {
    let count=0;
    root.querySelectorAll('.exam-row').forEach(row=>{
      row.hidden=!row.dataset.search.includes(query.toLowerCase());
      if(!row.hidden)count++;
    });
    const empty=root.querySelector('#exam-empty');
    if(empty)empty.hidden=count>0;
  }

  function render() {
    if(owner!==accountEpoch){
      root.replaceChildren();
      StudyWall.reset(user.id);
      repeated.clear();intakeDrafts.clear();
      owner=accountEpoch;selected=null;archived=false;filter='all';source='self';query='';day=localDate(new Date());
    }
    const rows=visibleExams(state.exams||[],localDate(new Date()),archived);
    if(!selected && !archived)selected=StudyWall.preferred();
    const e=rows.find(x=>x.id===selected)||rows[0];
    if(e?.id!==selected){
      filter=!isProject(e)&&e?.items.some(item=>item.selected)?'selected':'all';
      query='';
    }
    selected=e?.id;
    root.dataset.noTranslate='';
    if(window.ExamPhase?.render(root))return;
    if(!archived && (StudyWall.preferred()==='' || (e && StudyWall.preferred()===e.id))){
      StudyWall.render(root,StudyWall.preferred()===''?null:e,rows);
      window.ExamPhase?.entry(root.querySelector('.wall-head'));
      return;
    }
    root.innerHTML=`<div class="page-heading"><div><span class="eyebrow">${tr('IN DEINEM TEMPO','AT YOUR PACE')}</span>
      <h1>${tr('Prüfungen','Exam prep')}</h1><p>${tr('Prüfungen üben und Projekte erledigen.','Practice for exams and complete project to-dos.')}</p></div>
      <div class="exam-view-switch">${!archived?button('wall',tr('Lernwand','Study wall'),'','primary'):''}
      ${button('archive',archived?tr('Aktuell','Upcoming'):tr('Archiv','Archive'))}</div></div>
      ${archived?'':`<details class="panel exam-create" ${e?'':'open'}><summary>+ ${tr('Prüfung oder Abgabe','Exam or deadline')}</summary>${editor()}</details>`}
      <div class="exam-tabs">${rows.map(x=>`<button class="btn outline" data-exam="pick" data-id="${h(x.id)}" aria-pressed="${x===e}"><span>${h(x.title)}${isProject(x)?' · '+tr('Projekt','Project'):''}</span><time datetime="${x.deadline}">${dateLabel(x.deadline)}</time></button>`).join('')}</div>
      ${e?(isProject(e)?project(e):practice(e)):archived?tr('Noch keine vergangenen Termine.','No past dates yet.'):''}`;
    window.ExamPhase?.entry(root.querySelector(".exam-view-switch"));
    search();
  }
  window.openExamAttempt=(examId,id,compare,focus)=>{
      const t=taskById(id);
      openTaskReview(id,{...t,practiceAttempt:true,exercise_review:null,exercise_review_gpt:null});
      if(compare)document.querySelector('#review-form').dataset.compare=compare;
      document.querySelector('#review-form').dataset.examId=examId;
      document.querySelector('#review-form .modal-actions [type=submit]').textContent=tr('Versuch speichern','Save attempt');
      document.querySelector('.modal-header h2').textContent=tr('Neuer Versuch','New attempt')+separator()+t.title;
      if(focus){
        const form=document.querySelector('#review-form');
        form.dataset.focus=JSON.stringify({index:focus.index,at:focus.at});
        form.querySelector('.modal-actions').insertAdjacentHTML('beforebegin',ExamHistory.picker(t,true,ExamHistory.indexAttempts(),false));
      }
  };
  window.renderExams=render;
  window.openPrep=(wall=false)=>{
    window.ExamPhase?.close();
    archived=false;
    StudyWall.open(wall?'':null);
    showPage('exams');
  };
  root.addEventListener('input',event=>{
    if(event.target.id==='exam-search'){query=event.target.value;search()}
    if(event.target.id==='exam-paste-json'&&selected){
      const draft=intakeDraft(selected);
      draft.text=event.target.value;draft.error='';
      const status=root.querySelector('#exam-paste-status');
      status.textContent='';status.dataset.error='false';
    }
  });
  root.addEventListener('change',async event=>{
    if(event.target.matches('.baseline-choice select')){
      event.target.closest('.baseline-choice').querySelector('button').disabled=!event.target.value;
      return;
    }
    const {id,value}=event.target;
    if(id==='exam-file'){
      const file=event.target.files[0];
      if(!file)return;
      const exam_id=selected;
      await importExamTasks(exam_id,intakeDraft(exam_id),async()=>{
        if(file.size>8*1024*1024)throw Error(tr('Datei zu groß','File too large'));
        return file.text();
      },false);
      event.target.value='';
      return;
    }
    if(id==='wall-exam'){
      if(value)selected=value;
      StudyWall.open(value,true);render();
      root.querySelector('#wall-exam')?.focus({preventScroll:true});
      return;
    }
    if(id==='exam-source'){source=value;render()}
    if(id==='exam-day'&&value){day=value;render()}
  });
  root.addEventListener('submit',async event=>{
    if(event.target.closest('.study-wall'))return;
    event.preventDefault();
    const action=event.target.dataset.form;
    const data=Object.fromEntries(new FormData(event.target));
    if(action==='daily'){
      if(await mutate('/api/productivity/daily-plan','PATCH',{date:day,capacity_minutes:data.minutes?Number(data.minutes):null}))toast(tr('Tag gespeichert','Day saved'));
    }else if(action==='budget'){
      if(await send('budget',{week_start:monday(day),minutes:Math.round(Number(data.hours)*60)}))toast(tr('Woche gespeichert','Week saved'));
    }else if(action==='project-create-task'||action==='project-plan-task'){
      const form=event.target, submit=form.querySelector('button[type=submit],button:not([type])');
      if(submit?.disabled)return;
      if(submit)submit.disabled=true;
      try{
        if(await send(action,data)){filter='all';query='';render();toast(tr('To-do gespeichert','To-do saved'));}
      }finally{if(submit)submit.disabled=false;}
    }else{
      const id=selected;
      const result=await send(action,data);
      if(!result)return;
      selected=result.exam_id||id;archived=isArchived(current(),localDate(new Date()));filter='all';query='';render();
    }
  });
  root.addEventListener('click',async event=>{
    const b=event.target.closest('[data-exam]');
    if(!b)return;
    const {exam:action,id}=b.dataset;
    if(action==='archive-project'||action==='restore-project'){
      const id=selected;
      if(await send(action)){selected=id;archived=action==='archive-project';filter='all';query='';render();}
      return;
    }
    if(action==='project-today-add'||action==='project-today-remove'){
      const date=localDate(new Date());
      await send(action==='project-today-add'?'wall-add':'wall-remove',{task_id:id,date,today:date});
      return;
    }
    if(action==='project-next-today'){
      const e=current(), links=new Map(e.items.map(i=>[i.task_id,i]));
      const open=e.wall_rows.filter(r=>!r.blocked&&!links.get(r.id)?.project_completed_at)
        .sort((a,b)=>(a.project_day??Infinity)-(b.project_day??Infinity));
      if(!open.length)return;
      const date=localDate(new Date());
      const refs=open.filter(r=>r.project_day===open[0].project_day).map(r=>[e.id,r.id]);
      await mutate('/api/exams','POST',{action:'wall-append',refs,date,today:date});
      return;
    }
    if(action==='project-focus'){
      const e=current();
      $('#timer-subject').value=e.subject_id;renderTimerTasks();
      $('#timer-task').value=JSON.stringify([e.id,id]);
      if(!$('#timer-task').value)return toast(tr('Aufgabe nicht verfügbar.','Task unavailable.'),true);
      $('#timer-title').value=taskById(id).title.slice(0,180);
      return timerAction('start');
    }
    if(action==='paste-import'){
      const exam_id=selected;
      const draft=intakeDraft(exam_id);
      draft.text=root.querySelector('#exam-paste-json').value;
      return importExamTasks(exam_id,draft,()=>draft.text,true);
    }
    if(action==='copy-import'){
      const field=root.querySelector('#exam-prompt');
      try{
        await navigator.clipboard.writeText(field.value);
        toast(tr('Prompt kopiert','Prompt copied'));
      }catch{
        field.hidden=false;field.select();
        toast(tr('Markierten Prompt kopieren','Copy the selected prompt'));
      }
      return;
    }
    if(action==='repeat-group'){
      const task_ids=ExamSpace.repeatIds(current(),root.querySelector('#repeat-source').value);
      if(task_ids.length && await send('practice-again',{task_ids})){
        filter='selected';query='';render();
        toast(tr('Zum Üben geöffnet','Opened for practice'));
      }
      return;
    }
    if(action==='add-subject'){
      StudyWall.open(null);
      render();
      const create=root.querySelector('.exam-create');
      create.open=true;
      create.querySelector('[name=subject_id]').value=id;
      create.querySelector('[name=title]').focus();
      return;
    }
    if(action==='wall'||action==='list'){
      StudyWall.open(action==='wall'?id:null);
      filter=!isProject(current())&&current()?.items.some(item=>item.selected)?'selected':'all';query='';
      render();
      root.querySelector('[data-exam="'+(action==='wall'?'list':'wall')+'"]')?.focus({preventScroll:true});
    }
    else if(action==='archive'){archived=!archived;selected=null;filter='all';query='';render()}
    else if(action==='pick'){selected=id;filter=!isProject(current())&&current().items.some(item=>item.selected)?'selected':'all';query='';render()}
    else if(action==='filter'){filter=id;query='';render()}
    else if(action==='previous'){
      ExamHistory.preview(taskById(id),b.closest('.baseline-choice').querySelector('select'));
    }
    else if(action==='attempt'){
      const compare=b.closest('.exam-row').querySelector('.baseline-choice select')?.value;
      window.openExamAttempt(current().id,id,compare);
    }else {
      const result=await send(action,{task_id:id});
      if(result && action==='remove' && filter==='selected' && !current()?.items.some(item=>item.selected)){
        filter='all';render();
      }
    }
  });
})();
