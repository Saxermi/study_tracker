'use strict';
// The wall and the day slip project the same exam links. Only view preferences
// live in the browser. Every practice mark is backed by existing attempts.
window.StudyWall = (() => {
  const h = escapeHtml;
  const tr = (de,en) => StudyI18n.language === 'en' ? en : de;
  const root = document.querySelector('#page-exams');
  let compact=true;
  let candidateIds=[];
  let storageKey, preferred, chosenDay, progress, editing, suggestion;
  let draft=null, saving=false;
  function pending(day) {
    const saved=new Set();
    for(const e of state.exams){
      for(const id of e.wall?.days?.[day]||[])saved.add(ref(e.id,id));
    }
    return [...draft].filter(key=>!saved.has(key));
  }
  function countLabel(n){
    return tr(n+' ausgewählt',n+' selected');
  }
  function currentDay(){return chosenDay||date(0);}
  function datePicker(){
    return `<input class="wall-date" type="date" value="${currentDay()}" max="9999-12-31"
      aria-label="${tr('Datum des Tageszettels','Day note date')}">`;
  }
  function selectionBar() {
    if(editing)return '';
    if(!draft)return `<button data-wall="choose">${tr('Aufgaben auswählen','Select exercises')}</button>`;
    const count=pending(currentDay()).length;
    return `<div class="wall-selection">
      <button data-wall="today" aria-pressed="${currentDay()===date(0)}">${tr('Heute','Today')}</button>
      <button data-wall="tomorrow" aria-pressed="${currentDay()===date(1)}">${tr('Morgen','Tomorrow')}</button>
      ${datePicker()}
      <strong role="status">${countLabel(count)}</strong>
      <button data-wall="commit" ${count&&!saving?'':'disabled'}>${tr('Auswahl speichern','Save selection')}</button>
      <button data-wall="clear" ${draft.size?'':'disabled'}>${tr('Leeren','Clear')}</button>
      <button data-wall="cancel">${tr('Abbrechen','Cancel')}</button>
    </div>`;
  }
  // null means the task list. The empty string selects all active exams.
  const ref = (examId,taskId) => JSON.stringify([examId,taskId]);
  function open(id,keepDay=false) {
    if(!keepDay)draft=null;
    preferred = id;
    if(!keepDay){chosenDay=null;progress=false;}
    editing=false;
    suggestion = null;
    try {
      if (id!==null) sessionStorage.setItem(storageKey,id);
      else sessionStorage.removeItem(storageKey);
    } catch { /* The view still works without session storage. */ }
  }
  // A preference belongs to this tab and account, never to the study data.
  let zoom = 100, fit = false, layoutFrame;
  function loadZoom() {
    zoom=100;
    fit=false;
    try {
      const saved=sessionStorage.getItem(storageKey+'.zoom');
      fit=saved==='fit';
      if(Number(saved)>=1 && Number(saved)<=160)zoom=Number(saved);
    } catch { /* Browser storage is optional. */ }
  }

  function zoomBar() {
    const label=tr('Zoom der Lernwand','Study wall zoom');
    return `<div class="wall-zoom" role="group" aria-label="${label}">
      <button type="button" data-zoom="less" aria-label="${tr('Verkleinern','Zoom out')}">−</button>
      <input type="range" aria-label="${label}" min="1" max="160" value="${zoom}">
      <button type="button" data-zoom="more" aria-label="${tr('Vergrößern','Zoom in')}">+</button>
      <output aria-live="polite">${zoom}%</output>
      <button type="button" data-zoom="reset" aria-label="${tr('Auf 100 Prozent zurücksetzen','Reset to 100 percent')}">100%</button>
      <button type="button" data-zoom="fit">${tr('Alles einpassen','Fit all')}</button>
      ${selectionBar()}

    </div>`;
  }

  function layout(reveal=false) {
    const view=root.querySelector('.wall-viewport');
    if(!view?.clientWidth)return;
    const board=view.querySelector('.paper-board');
    const frame=view.firstElementChild;
    const bar=root.querySelector('.wall-zoom');
    const width=view.clientWidth;
    const top=view.getBoundingClientRect().top+window.scrollY;
    // On shallow screens leave the toolbar visible, even if the page title
    // has to scroll out of view. Zoom never changes the browser's own scale.
    const inset=Math.min(top,Math.max(bar.offsetHeight+6,innerHeight*.46));
    const available=Math.max(1,innerHeight-inset-14);
    function measure(percent) {
      const scale=percent/100;
      const logicalWidth=Math.floor(width/scale);
      view.classList.toggle('is-small',percent<100);
      view.classList.toggle('is-large',percent>100);
      board.classList.toggle('wide-board',percent<100 && logicalWidth>=650);
      board.classList.toggle('narrow-board',logicalWidth<650);
      board.style.width=percent===100?'':logicalWidth+'px';
      board.style.transform=percent===100?'':`scale(${scale})`;
      return Math.ceil(board.offsetHeight*scale);
    }
    if(fit) {
      // Probe the actual wrapped rows and daily slip at each candidate size.
      let low=1, high=100;
      while(low<high){
        const mid=Math.ceil((low+high)/2);
        if(measure(mid)<=available)low=mid;
        else high=mid-1;
      }
      zoom=low;
    }
    const height=measure(zoom);
    frame.style.height=zoom===100?'':height+'px';
    frame.style.width='';
    if(zoom<=100){ view.scrollLeft=0;view.scrollTop=0; }
    bar.querySelector('output').textContent=zoom+'%';
    const slider=bar.querySelector('input[type=range]');
    slider.value=zoom;
    slider.setAttribute('aria-valuetext',zoom+'%');
    bar.querySelector('[data-zoom=less]').disabled=zoom<=1;
    bar.querySelector('[data-zoom=more]').disabled=zoom>=160;
    bar.querySelector('[data-zoom=fit]').setAttribute('aria-pressed',String(fit));
    if(fit && reveal)window.scrollTo(0,Math.ceil(top-inset));
  }
  function setZoom(value) {
    fit=value==='fit';
    if(!fit)zoom=Math.min(160,Math.max(1,value));
    try { sessionStorage.setItem(storageKey+'.zoom',fit?'fit':String(zoom)); }
    catch { /* Current tab still works. */ }
    layout(true);
  }
  function scheduleLayout(){
    cancelAnimationFrame(layoutFrame);
    layoutFrame=requestAnimationFrame(()=>layout(fit));
  }
  window.addEventListener('resize',scheduleLayout);
  document.fonts?.addEventListener('loadingdone',scheduleLayout);
  root.addEventListener('toggle',event=>{
    if(event.target.closest('.paper-board'))scheduleLayout();
  },true);
  root.addEventListener('input',event=>{
    if(event.target.matches('.wall-zoom input[type=range]'))setZoom(Number(event.target.value));
  });
  root.addEventListener('click',event=>{
    const control=event.target.closest('[data-zoom]');
    if(!control)return;
    const action=control.dataset.zoom;
    if(action==='note'){
      const note=control.closest('.paper-sheet,.day-slip');
      setZoom(100);
      note.scrollIntoView({block:'center',inline:'nearest'});
      note.querySelector('.wall-title, input, button:not([data-zoom])')?.focus({preventScroll:true});
    }else if(action==='fit')setZoom('fit');
    else if(action==='reset')setZoom(100);
    else if(action==='less')setZoom(Math.floor((zoom-1)/10)*10);
    else if(action==='more')setZoom(Math.ceil((zoom+1)/10)*10);
  });

  function reset(owner) {
    storageKey = 'studytracker.wall.' + owner;
    draft=null; saving=false;
    compact=true;
    try { compact=localStorage.getItem(storageKey+'.view')!=='details'; } catch {}
    loadZoom();
    preferred = null;
    chosenDay=null; progress=editing=false;
    suggestion = null;
    try { preferred = sessionStorage.getItem(storageKey); } catch { /* default list */ }
  }
  function date(offset) {
    const d = new Date();
    d.setHours(12,0,0,0);
    d.setDate(d.getDate()+offset);
    return StudyWeek.localDate(d);
  }
  function rowsFor(exam,context) {
    const items = new Map(exam.items.map(i=>[i.task_id,i]));
    const groups = new Map(), byId = new Map();
    for (const row of exam.wall_rows) {
      const task = taskById(row.id);
      const members = row.members.map(id=>items.get(id));
      const project=exam.kind==='project';
      const done = members.every(i=>project?!!i.project_completed_at:i.done);
      const practiced = !project&&members.every(i=>i.attempts.length);
      const manual = project?undefined:exam.wall?.groups?.[row.id];
      const group = manual ?? row.source;
      const entry = {id:ref(exam.id,row.id),context,blocked:row.blocked,number:row.number,suffix:row.occurrence,title:task.title,manual,group,done,practiced,project,
        partial:!project&&!practiced && members.some(i=>i.attempts.length)};
      byId.set(entry.id,entry);
      if(!groups.has(group)) groups.set(group,[]);
      groups.get(group).push(entry);
    }
    return {groups,byId};
  }
  function control(action,id,symbol,label,disabled=false) {
    return `<button type="button" data-wall="${action}" data-key="${h(id)}" title="${h(label)}"
      aria-label="${h(label)}" ${disabled?'disabled':''}>${symbol}</button>`;
  }
  const heading = group => /^Day \d+$/.test(group)?tr('Tag ','Day ')+group.slice(4):group || tr('Ohne Woche','Unassigned');
  // Only change the wall's local projection. Workspace cards keep their titles.
  function numberSheets(sheets){
    const blocks=new Map();
    for(const sheet of sheets){
      const {exam}=sheet.context;
      if(!blocks.has(exam.id))blocks.set(exam.id,new Map());
      const seen=blocks.get(exam.id);
      const label=sheet.group.match(/^(?:(?:exercise\s+)?sheet|übungsblatt|blatt|sw|woche|week|day|tag|block)\s*[:#-]?\s*\d+(?:[-–/]\d+)?\b|^\d+$/i)?.[0]
        || (sheet.group?'§'+(seen.size+1):'');
      seen.set(label,(seen.get(label)||0)+1);
      sheet.group=label+(seen.get(label)>1?' · '+seen.get(label):'');
      for(const row of sheet.entries){
        row.group=sheet.group;
        row.title=row.number+(row.suffix?' · '+row.suffix:'');
      }
    }
  }

  function compactPapers(sheets,ids){
    const notes=[];
    let note;
    for(const {context,group,entries} of sheets){
      // Pack small weeks together. A long block may wrap, but is never split.
      const weight=Math.max(1,Math.ceil(entries.length/4));
      if(!note||note.context!==context||note.weight+weight>11){
        note={context,weight:0,parts:[]};
        notes.push(note);
      }
      note.weight+=weight;
      note.parts.push(`<section class="number-block"><h3>${h(heading(group))}</h3>
        <ul>${entries.map(row=>line(row,ids)).join('')}</ul></section>`);
    }
    return notes.map(({context,parts})=>`<article class="paper-sheet" style="--subject:${context.color}">
      <h2><button data-zoom="note" type="button">${h(context.label)}</button></h2>
      <div class="number-groups">${parts.join('')}</div></article>`).join('');
  }

  function numberLine(row,ids,daily){
    const {id,title,done,blocked,project,practiced,partial}=row;
    const status=done?tr('Erledigt','Done'):blocked?tr('Voraussetzung offen','Blocked'):
      practiced?tr('Wieder offen','Open again'):partial?tr('Teilweise geübt','Partly practiced'):tr('Offen','Open');
    const source=row.context.label+' / '+heading(row.group);
    const name=source+' / '+title+' · '+status;
    const pos=ids.indexOf(id);
    const number=h(row.number)+(row.suffix?'<sup>'+row.suffix+'</sup>':'');
    const ink=`<span class="ink">${number}</span>${blocked&&!done?' 🔒':''}`;
    const stateClass=done?'marked':practiced?'reopened':partial?'partly-marked':'';
    if(draft&&!daily){
      const selected=pos<0&&draft.has(id);
      return `<li class="wall-line draft-line ${stateClass}"><button class="wall-title" data-wall="toggle"
        data-key="${h(id)}" aria-label="${h(name)}" aria-pressed="${selected}" ${pos>=0?'disabled':''}>
        ${ink}<b>${selected?'✓':pos>=0?'':'+'}</b></button></li>`;
    }
    const check=done?tr('Wieder öffnen','Reopen'):project?tr('Erledigen','Mark done'):tr('Als geübt markieren','Mark practiced');
    const add=pos<0?tr('Auf den Tageszettel','Add to day note'):tr('Entfernen','Remove');
    return `<li class="wall-line ${stateClass}">
      ${daily?`<small class="slip-source" style="--subject:${row.context.color}">${h(source)}</small>`:''}
      <div class="number-tools">
        ${control(done?'retry':'mark',id,`<span class="wall-tick">${done?'✓':''}</span>`,check+' · '+name)}
        ${control('reveal',id,ink+(done&&!project?' ↗':''),(done&&!project?tr('Versuche ansehen','View attempts'):tr('Aufgabe ansehen','View task'))+' · '+name)}
        ${daily?control('up',id,'↑',tr('Nach oben','Move up')+' · '+name,pos===0)+
          control('down',id,'↓',tr('Nach unten','Move down')+' · '+name,pos===ids.length-1):''}
        ${control(pos<0?'add':'remove',id,pos<0?'+':'−',add+' · '+name)}
      </div></li>`;
  }

  function line(row, ids, daily=false) {
    if(compact)return numberLine(row,ids,daily);
    const {id,title,group,manual,done,practiced,partial} = row;
    const pos = ids.indexOf(id);
    const description = row.context.label+' / '+heading(group)+' / '+title;
    const action = done ? 'retry' : 'mark';
    const label = done ? (row.project?tr('Wieder öffnen','Reopen'):tr('Erneut öffnen','Retry')) : row.project?tr('Erledigen','Mark done'):tr('Als geübt markieren','Mark practiced');
    const status = done ? (row.project?tr('Erledigt','Done'):tr('Geübt','Practiced')) : practiced ? tr('Wieder offen','Open again') :
      partial ? tr('Teilweise geübt','Partly practiced') : tr('Offen','Open');
    const add = pos<0 ? tr('Auf den Tageszettel','Add to day note') : tr('Vom Tageszettel nehmen','Remove from day note');
    const titleButton = done&&!row.project ?
      '<span class="saved-line">'+control('retry',id,'✓',label+' — '+description)+
      `<button type="button" class="wall-title" data-wall="reveal" data-key="${h(id)}">
        <span><span class="ink">${h(title)}</span><small>${tr('Versuche ansehen','View attempts')} ↗</small></span></button></span>` :
      `<button type="button" class="wall-title" data-wall="${action}" data-key="${h(id)}"
        title="${label}" aria-label="${h(description)} — ${status}. ${label}">
        <span class="wall-tick" aria-hidden="true">${done?'✓':''}</span>
        <span><span class="ink">${h(title)}</span>${!done&&(practiced||partial)?`<small>${status}</small>`:''}</span>
      </button>`;
    const remove = control('remove',id,'−',add+' — '+description);
    if(draft && !daily){
      const saved=pos>=0;
      const selected=!saved&&draft.has(id);
      const onNote=tr('Auf dem Zettel','On note');
      return `<li class="wall-line draft-line ${done?'marked':practiced?'reopened':''}">
        <button class="wall-title" data-wall="toggle" data-key="${h(id)}" aria-pressed="${selected}"
          aria-label="${h(description)} — ${status}${saved?' / '+onNote:''}" ${saved?'disabled':''}>
          <span class="wall-tick" aria-hidden="true">${done?'✓':''}</span>
          <span><span class="ink">${h(title)}</span>${saved?`<small>${onNote}</small>`:practiced&&!done||partial?`<small>${status}</small>`:''}</span>
          <b aria-hidden="true">${selected?'✓':saved?'':'+'}</b>
        </button></li>`;
    }
    if(daily) return `<li class="wall-line ${done?'marked':practiced?'reopened':''}">
      <small class="slip-source" style="--subject:${row.context.color}">${h(row.context.label)} / ${h(heading(group))}</small>${titleButton}
      <div class="slip-tools">
      ${control('up',id,'↑',tr('Nach oben','Move up')+' — '+description,pos===0)}
      ${control('down',id,'↓',tr('Nach unten','Move down')+' — '+description,pos===ids.length-1)}
      ${remove}</div></li>`;
    if(editing&&row.project)return `<li class="wall-line">${h(title)} <small>${tr('Block in der Projektliste ändern','Change block in the project list')}</small></li>`;
    if(editing) return `<li class="wall-edit"><form data-key="${h(id)}">
      <label>${h(title)}<input list="wall-labels" maxlength="48" placeholder="${tr('Ohne Woche','Unassigned')}" value="${h(group)}"></label>
      <button type="submit">${tr('Speichern','Save')}</button>
      ${manual!==undefined?control('reset',id,tr('Quelle','Source'),tr('Manuelle Zuordnung entfernen','Remove override')):''}
      </form></li>`;
    return `<li class="wall-line ${done?'marked':practiced?'reopened':''}">${titleButton}
      ${pos<0?control('add',id,'+',add+' — '+description):remove}</li>`;
  }

  function contextsFor(exams) {
    const counts = new Map();
    for(const e of exams){
      const name=subject(e.subject_id).name;
      counts.set(name,(counts.get(name)||0)+1);
    }
    const labels = new Map();
    return exams.map(e=>{
      const course=subject(e.subject_id);
      const name=course.name;
      const dateLabel=new Date(e.deadline+'T12:00').toLocaleDateString(StudyI18n.locale());
      const base=name+(compact&&!progress?'':' / '+e.title)+' / '+dateLabel;
      const n=(labels.get(base)||0)+1;
      labels.set(base,n);
      const full=base+(n>1?' ('+n+')':'');
      const label=counts.get(name)>1?full:name;
      return {exam:e,label,full,color:/^#[0-9a-f]{6}$/i.test(course.color)?course.color:'#eeb532'};
    });
  }

  function progressView(rows) {
    const subjects=new Map();
    for(const row of rows){
      const id=row.project?"project:"+row.context.exam.id:"exam:"+row.context.exam.subject_id;
      if(!subjects.has(id))subjects.set(id,new Map());
      const weeks=subjects.get(id);
      if(!weeks.has(row.group))weeks.set(row.group,[]);
      weeks.get(row.group).push(row);
    }
    function meter(title,entries,kind){
      const done=entries.filter(r=>r.done).length;
      const onlyProject=entries.length>0&&entries.every(r=>r.project);
      const retry=entries.filter(r=>r.practiced&&!r.done).length;
      const partial=entries.filter(r=>r.partial).length;
      return `<div class="practice-meter ${kind}">
        <strong>${h(title)}</strong>
        <progress aria-label="${h(title)}" value="${done}" max="${entries.length||1}"></progress>
        <span>${done} ${onlyProject?tr('erledigt','done'):tr('geübt','practiced')} / ${entries.length-done} ${tr('offen','open')}
        ${retry?`<small>${retry} ${tr('davon wieder offen','reopened')}</small>`:''}
        ${partial?`<small>${partial} ${tr('davon teilweise geübt','partly practiced')}</small>`:''}</span>
      </div>`;
    }
    return `<section class="practice-report">
      <h2>${rows.some(r=>r.project)?tr('Arbeitsfortschritt','Work progress'):tr('Übungsfortschritt','Practice progress')}</h2>
      <p>${tr('Jede Hauptaufgabe zählt einmal pro Prüfung. Wiederholungen zählen als offen. Die Balken zeigen Übung, keine Bewertung.',
        'Each main exercise counts once per exam. Retries count as open. Bars show practice, not mastery.') } ${rows.some(r=>r.project)?tr('Projekt-To-dos werden separat als erledigt gezählt.','Project to-dos count separately as done.'):''}</p>
      ${meter(tr('Gesamt','Overall'),rows.filter(r=>!r.project),'overall')}
      ${rows.some(r=>r.project)?meter(tr('Projekte','Projects'),rows.filter(r=>r.project),'overall-project'):''}
      <div class="practice-subjects">${[...subjects].map(([id,weeks])=>`
        <section>${meter(id.startsWith('project:')?rows.find(r=>r.context.exam.id===id.slice(8)).context.label:subject(id.slice(5)).name,[...weeks.values()].flat(),'course')}
        ${[...weeks].sort(([a],[b])=>Number(!a)-Number(!b)||a.localeCompare(b,StudyI18n.locale(),{numeric:true}))
          .map(([group,list])=>meter(heading(group),list,'sheet')).join('')}</section>`).join('')}</div>
      </section>`;
  }

  function daySlip(day,ids,byId,overview,controls='',footer=''){
    function dailyRow(row){
      const html=line(row,ids,true);
      if(!overview||state.active_timer||row.done)return html;
      return html.replace('</li>',`<button class="note-focus" data-space="focus" data-ref="${h(row.id)}">▷ ${tr('Fokus starten','Start focus')}</button></li>`);
    }
    return `<aside class="day-slip" ${!overview&&draft?'data-preview':''}>
          ${controls}
          <h2><button ${overview?'data-space="wall"':'data-zoom="note"'} type="button" aria-label="${tr('Mein Tageszettel','My day note')}${overview?'':' — 100%'}">${tr('Mein Tageszettel','My day note')}</button></h2>
          <time datetime="${day}">${new Date(day+'T12:00').toLocaleDateString(StudyI18n.locale(),{weekday:'long',day:'numeric',month:'long'})}</time>
          <ol>${ids.map(id=>dailyRow(byId.get(id))).join('')}</ol>
          ${ids.length?'':`<p>${tr('Welche Aufgaben passen in deinen Tag?','What fits into your day?')}</p>`}
          ${footer}</aside>`;
  }

  function render(host,exam,exams,overview=false) {
    if(overview&&storageKey!=='studytracker.wall.'+user.id)reset(user.id);
    const contexts=contextsFor(exams);
    const sheets=[],byId=new Map();
    const shown=contexts.filter(c=>!exam||c.exam.id===exam.id);
    for(const context of shown){
      const rows=rowsFor(context.exam,context);
      for(const [key,row] of rows.byId)byId.set(key,row);
      for(const [group,entries] of rows.groups)sheets.push({group,entries,context});
    }
    const header=`<section class="study-wall ${compact?'compact-wall':''}" data-exam-id="${h(exam?.id||'')}" data-day="${currentDay()}">
      <header class="wall-head"><h1>${tr('Lernwand','Study wall')}</h1>
        <select id="wall-exam" aria-label="${tr('Prüfung','Exam')}">
          <option value="">${tr('Alle Fächer','All subjects')}</option>
          ${contexts.map(c=>`<option value="${h(c.exam.id)}" ${exam===c.exam?'selected':''}>${h(c.full)}</option>`).join('')}</select>
        ${progress?'':`<div class="wall-mode">
          <button class="btn outline" data-wall="numbers" aria-pressed="${compact}">${tr('Nummern','Numbers')}</button>
          <button class="btn outline" data-wall="details" aria-pressed="${!compact}">${tr('Mit Titeln','With titles')}</button></div>`}
        <button class="btn outline" data-wall="progress">${progress?tr('Zurück zur Wand','Back to wall'):tr('Fortschritt','Progress')}</button>
        <button class="btn outline" data-exam="list">${tr('Aufgabenliste','Exercise list')}</button>
      </header>`;
    if(progress&&!overview){
      host.innerHTML=header+progressView([...byId.values()])+ExamHistory.graph(shown.map(c=>c.exam))+'</section>';
      return;
    }
    const compare=(a,b)=>a.localeCompare(b,StudyI18n.locale(),{numeric:true});
    sheets.sort((a,b)=>compare(a.context.label,b.context.label) ||
      Number(!a.group)-Number(!b.group) || compare(a.group,b.group));
    if(compact)numberSheets(sheets);
    const labels=[...new Set(sheets.map(s=>s.group))];
    const missing=exam?[]:activeSubjects().filter(course=>!exams.some(e=>e.subject_id===course.id));
    const day=overview?date(0):currentDay(), tomorrow=day===date(1);
    function note(d) {
      // Old profiles have no interleaving. Match the server's creation order.
      const active=new Set(shown.map(c=>c.exam.id));
      const keys=new Set();
      for(const e of state.exams){
        if(!active.has(e.id))continue;
        for(const id of e.wall?.days?.[d]||[]){
          const key=ref(e.id,id);
          if(byId.has(key))keys.add(key);
        }
      }
      const saved=(state.wall_order?.[d]||[]).map(([e,t])=>ref(e,t)).filter(key=>keys.has(key));
      return [...new Set([...saved,...keys])];
    }
    const ids = note(day);
    if(overview)return `<section class="study-wall overview-slip ${compact?'compact-wall':''}" data-day="${day}">
      <div class="paper-board">${daySlip(day,ids,byId,true)}</div></section>`;
    const stacks=new Map();
    for(const {group,entries,context} of sheets){
      if(compact)break;
      const sid=context.exam.subject_id;
      if(!stacks.has(sid))stacks.set(sid,[]);
      stacks.get(sid).push(`<article class="paper-sheet" style="--subject:${context.color}">
        <strong class="sheet-subject">${h(context.label)}</strong><h2><button data-zoom="note" type="button" aria-label="${h(context.label+' / '+heading(group))} — 100%">${h(heading(group))}</button></h2>
        <ul>${entries.map(row=>line(row,ids)).join('')}</ul></article>`);
    }
    const papers=compact?compactPapers(sheets,ids):[...stacks.values()].map(notes=>stacks.size===1?notes.join(''):
      `<div class="course-stack">${notes.join('')}</div>`).join('');
    const candidates = [...byId.values()].filter(row=>!row.done&&!row.blocked&&!ids.includes(row.id));
    candidateIds=candidates.map(row=>row.id);
    const pick = !editing && candidates.find(row=>row.id===suggestion);
    const previous = !tomorrow && day!==date(0)?[]:note(date(tomorrow?0:-1)).filter(id=>!ids.includes(id)&&!byId.get(id).done);
    const today = tr('Heute','Today'), next = tr('Morgen','Tomorrow');
    const previousView=host.querySelector('.wall-viewport');
    const left=previousView?.scrollLeft, top=previousView?.scrollTop;
    host.innerHTML = `${header}
      ${draft?`<div class="wall-guide">${tr('Zeilen antippen, auch in anderen Fächern. Speichern ergänzt den Tageszettel in deiner Reihenfolge.','Tap rows across subjects. Save appends them to the day note in your chosen order.')}</div>`:`
      <div class="wall-guide"><span>${compact?
        tr('Nummer öffnet die Aufgabe · Kästchen markiert · + zum Tageszettel · # Position im Block · 🔒 Voraussetzung offen',
           'Number opens task · Box marks it · + adds to day note · # position in block · 🔒 prerequisite open'):editing?
        tr('Blatt oder Woche eintragen. Leer speichern für „Ohne Woche“.','Enter a sheet or week. Save blank to ungroup.'):
        shown.some(c=>c.exam.kind==='project')?tr('Mit + Aufgaben aus beliebigen Blöcken vorziehen. Projekthaken erledigen To-dos; Prüfungshaken markieren Übung.','Use + to pull tasks from any block. Project checks complete to-dos; exam checks mark practice.'):tr('Mit + frei aus allen Blättern wählen. Aufgabe antippen zum Markieren, Haken zum Wiederholen.',
           'Pick from any sheet with +. Tap a title to highlight it or a check to retry.')}</span>
        ${compact?'':control('edit','',editing?tr('Fertig','Done'):tr('Wochen zuordnen','Assign weeks'),tr('Wochen zuordnen','Assign weeks'))}
      </div>`}
      ${zoomBar()}
      <div class="wall-viewport"><div class="wall-frame"><div class="paper-board">
        ${daySlip(day,ids,byId,false,`          <div class="day-switch"><button data-wall="today" aria-pressed="${currentDay()===date(0)}">${today}</button>
            <button data-wall="tomorrow" aria-pressed="${currentDay()===date(1)}">${next}</button>${draft?'':datePicker()}</div>
`,`          ${candidates.length&&!editing&&!draft?`<div class="wall-pick">
            <button type="button" data-wall="suggest">${pick?tr('Anderer Vorschlag','Another idea'):tr('Zufallstipp','Surprise me')}</button>
            ${pick?`<div><small>${h(pick.context.label+" / "+heading(pick.group))}</small>
              ${control('add',pick.id,'+ '+h(pick.title),tr('Auf den Zettel','Add to note')+' — '+pick.title)}</div>`:''}
          </div>`:''}
          ${!candidates.length&&!editing&&!draft?`<p>${tr('Keine weitere ausführbare Aufgabe.','No other ready tasks.')}</p>`:''}
          ${previous.length&&!draft?`<details><summary>${tomorrow?tr('Von heute übernehmen','Carry from today'):tr('Von gestern übernehmen','Carry from yesterday')}</summary>
            ${previous.map(id=>control('add',id,'+ '+h(byId.get(id).context.label+' / '+heading(byId.get(id).group)+' / '+byId.get(id).title),tr('Übernehmen','Carry over')+' — '+byId.get(id).context.label+' / '+byId.get(id).title)).join('')}</details>`:''}
`)}
        <div class="wall-sheets">${papers||
          `<p>${tr('Wähle zuerst Aufgaben in der Aufgabenliste aus.','Select exercises from the exercise list first.')}</p>`}</div>
      </div></div></div>
      ${missing.length?`<div class="wall-missing"><span>${tr('Ohne aktuellen Termin','No active deadline')}</span>
        ${missing.map(s=>`<button class="btn outline" data-exam="add-subject" data-id="${h(s.id)}">+ ${h(s.name)} — ${tr('Termin anlegen','Add deadline')}</button>`).join('')}</div>`:''}
      <datalist id="wall-labels">${labels.map(g=>`<option value="${h(g)}"></option>`).join('')}</datalist>
      <span class="wall-live" role="status"></span>
    </section>`;
    if(draft){
      host.querySelectorAll('.day-slip [data-wall]').forEach(b=>b.disabled=true);
    }
    layout(fit);
    if(previousView && zoom>100)host.querySelector('.wall-viewport').scrollTo(left,top);
  }

  async function change(target,action,key,label) {
    const host=target.closest('.study-wall');
    const daily=!!target.closest('.day-slip');
    const overview=host.classList.contains('overview-slip');
    const rowIndex=daily&&action==='remove'?[...host.querySelectorAll('.day-slip li')].indexOf(target.closest('li')):-1;
    if(saving)return;
    if(action==='numbers'||action==='details'){
      compact=action==='numbers';
      editing=false;
      try { localStorage.setItem(storageKey+'.view',action); } catch {}
      window.renderExams();
      root.querySelector('[data-wall="'+action+'"]')?.focus({preventScroll:true});
      return;
    }
    if(action==='reveal'){
      const [eid,tid]=JSON.parse(key);
      const exam=state.exams.find(e=>e.id===eid);
      const row=exam?.wall_rows.find(r=>r.id===tid);
      if(!row)return;
      if(exam.kind!=='project'&&row.members.every(id=>exam.items.find(i=>i.task_id===id)?.done))
        return ExamHistory.showRow(eid,tid);
      const task=taskById(tid);
      const details=[...new Set([tid,...row.members])].map(id=>{
        const t=taskById(id);
        return (id===tid?'':'<h3>'+h(t.title)+'</h3>')+'<p>'+h(t.description||'')+'</p>';
      }).join('');
      modalOpen('wall-task',task.title,tr('Aufgabe','Task'),'<div class="modal-form wall-details">'+details+'</div>');
      document.querySelector('#modal-close').focus();
      return;
    }
    if(action==='progress'){
      progress=!progress;
      window.renderExams();
      root.querySelector('[data-wall=progress]')?.focus({preventScroll:true});
      return;
    }
    if(action==='toggle' && draft){
      if(draft.has(key))draft.delete(key);
      else draft.add(key);
      target.setAttribute('aria-pressed',String(draft.has(key)));
      target.querySelector('b').textContent=draft.has(key)?'✓':'+';
      const n=pending(host.dataset.day).length;
      host.querySelector('.wall-selection strong').textContent=countLabel(n);
      host.querySelector('[data-wall=commit]').disabled=!n;
      host.querySelector('[data-wall=clear]').disabled=!draft.size;
      return;
    }
    if(['choose','cancel','clear','commit'].includes(action)){
      if(action==='commit'){
        const current=draft;
        const refs=pending(host.dataset.day).map(key=>JSON.parse(key));
        if(!refs.length)return;
        saving=true;
        target.disabled=true;
        const result=await mutate('/api/exams','POST',{action:'wall-append',refs,date:host.dataset.day,today:date(0)});
        saving=false;
        if(current!==draft)return;
        if(!result){target.disabled=false;return;}
      }
      draft=['choose','clear'].includes(action)?new Set():null;
      suggestion=null;
      window.renderExams();
      root.querySelector(draft?'[data-wall=today]':'[data-wall=choose]')?.focus({preventScroll:true});
      if(action==='commit')toast(tr('Aufgaben zum Tageszettel hinzugefügt','Added to day note'));
      return;
    }
    if(action==='suggest'){
      if(!candidateIds.length)return;
      const options=candidateIds.length>1?candidateIds.filter(id=>id!==suggestion):candidateIds;
      suggestion=options[Math.floor(Math.random()*options.length)];
      window.renderExams();
    }else if(action==='edit'||action==='today'||action==='tomorrow'){
      suggestion=null;
      if(action==='edit') editing=!editing;
      else chosenDay=action==='tomorrow'?date(1):null;
      window.renderExams();
    }else{
      if(action==='add')suggestion=null;
      const line=target.closest('.wall-line');
      line?.classList.add('pressing');
      const [examId,taskId]=JSON.parse(key);
      const result=await mutate('/api/exams','POST',{exam_id:examId,task_id:taskId,
        all_subjects:!host.dataset.examId,today:date(0),action:'wall-'+(action==='reset'?'group':action),date:host.dataset.day,label});
      line?.classList.remove('pressing');
      if(!result)return;
    }
    const next=overview?document.querySelector('#page-overview .overview-slip'):root.querySelector('.study-wall');
    if(!next||next.dataset.examId!==host.dataset.examId)return;
    if(daily&&(!next.closest('.page.visible')||next.dataset.day!==host.dataset.day))return;
    const buttons=[...next.querySelectorAll('[data-wall]')];
    if(action==='mark'||action==='add'){
      for(const b of buttons.filter(b=>b.dataset.key===key&&b.classList.contains('wall-title'))){
        b.closest('li').classList.add(action==='mark'?'just-marked':'just-added');
      }
    }
    const same=buttons.filter(b=>b.dataset.key===key && !!b.closest('.day-slip')===daily);
    // Removal leaves a copy on the wall. Keep keyboard navigation inside the note.
    let neighbor;
    if(rowIndex>=0){
      const remaining=next.querySelectorAll('.day-slip [data-wall=remove]');
      neighbor=remaining[Math.min(rowIndex,remaining.length-1)]||next.querySelector('.day-slip h2 button');
    }
    const focus=neighbor||(action==='suggest'&&next.querySelector('[data-wall=suggest]')) || same.find(b=>b.dataset.wall===action&&!b.disabled) ||
      same.find(b=>b.dataset.wall===({mark:'retry',retry:'mark',up:'down',down:'up',add:'remove',remove:'add'})[action]) ||
      same[0] || buttons.find(b=>b.dataset.key===key) || next.querySelector('[data-wall=today]');
    focus?.focus({preventScroll:true});
    if(overview)return;
    next.querySelector('.wall-live').textContent=action==='suggest'?next.querySelector('.wall-pick')?.innerText:action==='mark'?tr('Versuch gespeichert','Attempt saved'):
      action==='retry'?tr('Wieder offen','Open again'):tr('Aktualisiert','Updated');
  }
  document.addEventListener('click',event=>{
    const b=event.target.closest('.study-wall [data-wall]');
    if(b)change(b,b.dataset.wall,b.dataset.key,b.dataset.wall==='reset'?null:undefined);
  });
  root.addEventListener('change',event=>{
    const input=event.target;
    if(!input.matches('.wall-date')||!input.validity.valid||!input.value||saving)return;
    chosenDay=input.value;
    suggestion=null;
    window.renderExams();
    root.querySelector('.wall-date')?.focus({preventScroll:true});
  });
  root.addEventListener('submit',event=>{
    const form=event.target.closest('.wall-edit form');
    if(!form)return;
    event.preventDefault();
    change(form,'group',form.dataset.key,form.querySelector('input').value.trim());
  });
  return {render,reset,open,rowsFor,overview:exams=>render(null,null,exams,true),preferred:()=>preferred};
})();
