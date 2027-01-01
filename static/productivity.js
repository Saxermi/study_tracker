/* Optional execution workflow: daily top three, capacity, focus and weekly review.
   Local-first, no telemetry, and independent from legacy planned_for pins. */
'use strict';
(function () {
  let focusBusy=false;
  const $p = selector => document.querySelector(selector);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const localDay = value => {
    const d = new Date(value);
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  };
  const weekMonday = value => {
    const d = new Date(value);
    d.setHours(12,0,0,0);
    d.setDate(d.getDate()-(d.getDay()+6)%7);
    return localDay(d);
  };
  function plannedMinutes(tasks, ids) {
    const byId = new Map(tasks.map(t=>[t.id,t]));
    const selected = ids.map(id=>byId.get(id)).filter(Boolean);
    // A selected parent already includes its children's estimated effort.
    const unique = selected.filter(t=>!t.parent_id||!ids.includes(t.parent_id));
    let known = 0, unknown = 0;
    for(const t of unique) {
      const n = taskEstimate(t);
      if(n == null) unknown++; else known += n;
    }
    return {known, unknown};
  }
  let draftTask = null, draftNote = '';
  let pendingFinishedReviewId = null;
  let shellReady = false;
  let displayedDay = null;
  function eligibleTodayPriorityTasks(tasks,today=localDay(new Date())){
    const pinned=new Set(tasks.filter(t=>t.planned_for&&t.planned_for<=today).map(t=>t.id));
    return tasks.filter(t=>t.status!=='done'&&(pinned.has(t.id)||(t.parent_id&&pinned.has(t.parent_id))));
  }
  const openTasks = () => eligibleTodayPriorityTasks(state?.tasks||[]);
  function ensureShell() {
    if(shellReady) return;
    const today = $p('#page-today');
    if(!today) return;
    const panel = document.createElement('article');
    panel.className = 'panel productivity-plan';
    panel.id = 'productivity-plan';
    panel.innerHTML = `
      <div class="productivity-plan-heading">
        <div><span class="eyebrow">BEWUSST PLANEN</span><h3>Deine drei Tagesprioritäten</h3>
        <p class="inside-hint">Wähle bis zu drei Prioritäten aus deinen bereits für heute markierten Aufgaben. Unerledigte Heute-Aufgaben bleiben nach Mitternacht sichtbar.</p></div>
        <button type="button" class="btn outline" id="productivity-review-open">Wochenreview</button>
      </div>
      <form id="productivity-plan-form">
        <div id="productivity-priorities" class="productivity-priorities"></div>
        <div class="productivity-budget">
          <label>Heute verfügbare Minuten (optional)
            <input id="productivity-capacity" type="number" min="1" max="1440" step="1" placeholder="z. B. 150">
          </label>
          <div id="productivity-budget-summary" role="status" aria-live="polite"></div>
        </div>
        <div class="productivity-plan-actions">
          <button type="submit" class="btn primary">Tagesplan speichern</button>
          <span id="productivity-plan-progress" class="inside-hint"></span>
        </div>
      </form><div id="productivity-plan-entries" class="productivity-plan-entries"></div>`;
    const anchor = today.querySelector('.today-summary');
    today.insertBefore(panel,anchor);
    const focus = document.createElement('div');
    focus.id = 'productivity-focus-overlay';
    focus.className = 'productivity-focus-overlay';
    focus.hidden = true;
    focus.innerHTML = `<div class="productivity-focus-panel" role="dialog" aria-modal="true" aria-label="Fokusmodus">
      <div class="productivity-focus-header"><span class="eyebrow">FOKUSMODUS</span>
        <button type="button" class="btn outline" id="productivity-focus-exit">Ansicht verlassen</button></div>
      <label id="marker-sound" hidden><input type="checkbox"> <span></span></label>
      <h2 id="productivity-focus-title">Fokus</h2>
      <p id="productivity-focus-next" class="productivity-focus-next"></p>
      <div id="productivity-focus-clock" data-no-translate class="productivity-focus-clock" aria-label="Fokuszeit">00:00:00</div>
      <p id="productivity-focus-status" class="inside-hint"></p>
      <div id="productivity-focus-actions" class="productivity-focus-actions"></div>
      <label class="productivity-resume-label">Wo weitermachen? (optional)
        <textarea id="productivity-resume-note" maxlength="400" rows="3" placeholder="z. B. Bei Aufgabe B, Randbedingungen überprüfen"></textarea>
      </label><button type="button" class="btn outline" id="productivity-resume-save">Notiz speichern</button>
      <small class="inside-hint">Die Notiz erscheint beim nächsten Start dieser Aufgabe. Die Ansicht kannst du ohne Timer-Stopp verlassen.</small>
    </div>`;
    document.body.appendChild(focus);
    const completed=document.createElement('dialog');
    completed.id='productivity-next-dialog';
    completed.className='productivity-review-dialog';
    completed.innerHTML='<div class="productivity-next-modal"><div class="accomplishment-check">✓</div><h2>Aufgabe abgeschlossen!</h2><p class="inside-hint">Deine Fokuszeit ist gespeichert und die Aufgabe ist auf Erledigt gesetzt.</p><div id="productivity-next-suggestion"></div><div class="productivity-next-actions"><button type="button" class="btn primary" id="productivity-next-start">Nächste Aufgabe starten</button><button type="button" class="btn outline" id="productivity-next-done">Erfolge ansehen</button><button type="button" class="btn outline" id="productivity-next-dismiss">Schließen</button></div></div>';
    document.body.appendChild(completed);
    completed.addEventListener('click',e=>{
      const id=e.target.id;
      if(id==='productivity-next-dismiss'){completed.close();return;}
      if(id==='productivity-next-done'){completed.close();showPage('done');return;}
      if(id==='productivity-next-start'){
        const taskId=completed.dataset.suggested;
        completed.close();
        if(taskId)timerAction('start',taskId);
      }
    });
    const reopen=document.createElement('button');
    reopen.type='button';
    reopen.id='productivity-focus-reopen';
    reopen.className='btn white';
    reopen.textContent='Fokusansicht';
    reopen.hidden=true;
    $p('.timer-buttons')?.appendChild(reopen);
    reopen.addEventListener('click',openFocus);
    const review = document.createElement('dialog');
    review.id = 'productivity-review-dialog';
    review.className = 'productivity-review-dialog';
    review.innerHTML = `<form id="productivity-review-form" class="productivity-review-form">
       <div class="productivity-plan-heading"><div><span class="eyebrow">WOCHENREVIEW</span><h3>Planung verbessern</h3></div>
       <button type="button" class="btn outline" id="productivity-review-close">Schließen</button></div>
       <p class="inside-hint">Nur bei Bedarf. Keine Pflichtreflexion nach jeder Session.</p>
       <label>Was hat diese Woche funktioniert?<textarea id="productivity-worked" maxlength="1000" rows="2"></textarea></label>
       <label>Welches Hindernis ist aufgetreten?<textarea id="productivity-obstacle" maxlength="1000" rows="2"></textarea></label>
       <label>Was planst du nächste Woche anders?<textarea id="productivity-adjustment" maxlength="1000" rows="2"></textarea></label>
       <label>Wenn-dann-Plan (optional)<textarea id="productivity-if-then" maxlength="400" rows="2" placeholder="Wenn ich feststecke, dann ..."></textarea></label>
       <div class="productivity-plan-actions"><button class="btn primary" type="submit">Review speichern</button></div>
      </form>`;
    document.body.appendChild(review);
    const settings = $p('#page-settings');
    if(settings){
      const option=document.createElement('article');
      option.className='panel productivity-setting';
      option.innerHTML='<label><input id="productivity-focus-enabled" type="checkbox" checked> Fokusmodus beim Timerstart automatisch öffnen</label>';
      settings.appendChild(option);
      option.addEventListener('change',async e=>{
        if(e.target.id!=='productivity-focus-enabled')return;
        const wanted=e.target.checked;
        const r=await mutate('/api/settings','PATCH',{focus_mode_enabled:wanted});
        if(!r)e.target.checked=!wanted;
      });
    }
    $p('#productivity-plan-form').addEventListener('submit', savePlan);
    $p('#productivity-plan-form').addEventListener('input', updateBudget);
    $p('#productivity-review-open').addEventListener('click', openWeeklyReview);
    $p('#productivity-review-close').addEventListener('click', ()=>$p('#productivity-review-dialog').close());
    $p('#productivity-review-form').addEventListener('submit', saveWeeklyReview);
    $p('#productivity-focus-exit').addEventListener('click', closeFocus);
    $p('#productivity-resume-save').addEventListener('click',()=>saveResume());
    $p('#productivity-resume-note').addEventListener('input',e=>{draftNote=e.target.value;});
    $p('#productivity-focus-actions').addEventListener('click',async e=>{
      const button=e.target.closest('[data-productivity-timer-action]');
      if(!button||focusBusy)return;
      const action=button.dataset.productivityTimerAction;
      focusBusy=true;
      try{
        if(action==='finish'){
          if(state.active_timer?.exam_time)await finishExamFocus(state.active_timer);
          else await finishFocusedTask();
        }else{
          if(action==='stop' && !(await saveResume(true)))return;
          await timerAction(action);
        }
      }finally{
        focusBusy=false;
      }
      renderFocus();
      if(state?.active_timer)$p('#productivity-focus-actions button')?.focus();
    });
    document.addEventListener('studytracker:assessment-closed',e=>{
      if(!pendingFinishedReviewId||e.detail?.taskId!==pendingFinishedReviewId)return;
      const completedId=pendingFinishedReviewId;
      pendingFinishedReviewId=null;
      showNextSuggestion(completedId);
    });
    document.addEventListener('keydown',e=>{
      const overlay=$p('#productivity-focus-overlay');
      if(!overlay||overlay.hidden)return;
      if(e.key==='Escape'){e.preventDefault();closeFocus();return}
      if(e.key==='Tab'){
        const items=[...overlay.querySelectorAll('button:not([disabled]):not([hidden]),textarea:not([disabled])')];
        const first=items[0],last=items[items.length-1];
        if(!first)return;
        if(e.shiftKey && document.activeElement===first){e.preventDefault();last.focus()}
        else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first.focus()}
      }
    });
    shellReady=true;
  }
  function renderProductivity() {
    if(!state)return;
    ensureShell();
    if(!shellReady||document.hidden)return;
    const opener=$p('#productivity-focus-reopen');
    if(opener)opener.hidden=!state.active_timer;
    const setting=$p('#productivity-focus-enabled');
    if(setting)setting.checked=state.settings?.focus_mode_enabled!==false;
    renderFocus();
    if(currentPage!=='today'||window.ExamSpace?.active)return;
    const day = localDay(new Date());
    displayedDay = day;
    const plan = state.productivity?.daily_plans?.[day] || {priority_ids:[],capacity_minutes:null};
    const candidates = openTasks();
    const selected = (plan.priority_ids || []).filter(id=>state.tasks.some(t=>t.id===id));
    const target = $p('#productivity-priorities');
    target.innerHTML = [0,1,2].map((idx)=>{
      const id = selected[idx] || '';
      const options = candidates.concat((id&&!candidates.some(t=>t.id===id))?[state.tasks.find(t=>t.id===id)]:[]).filter(Boolean);
      return '<label>Priorität '+(idx+1)+'<select class="productivity-choice" aria-label="Priorität '+(idx+1)+'"><option value="">Keine Auswahl</option>'+
        options.map(t=>'<option value="'+safe(t.id)+'" '+(id===t.id?'selected':'')+'>'+safe(t.title)+(t.status==='done'?(StudyI18n.language==='en'?' (done)':' (erledigt)'):'')+'</option>').join('')+
        '</select></label>';
    }).join('');
    $p('#productivity-capacity').value=plan.capacity_minutes??'';
    const finished = selected.filter(id=>state.tasks.find(t=>t.id===id)?.status==='done').length;
    $p('#productivity-plan-progress').textContent=selected.length?finished+' von '+selected.length+' Prioritäten erledigt':'Noch keine Prioritäten ausgewählt';
    $p('#productivity-plan-entries').innerHTML=selected.map(id=>{
      const task=state.tasks.find(t=>t.id===id);
      if(!task)return '';
      return '<div class="productivity-priority-row"><div><strong>'+safe(task.title)+'</strong>'+
        (task.next_action?'<small>→ '+safe(task.next_action)+'</small>':'')+'</div>'+
        (task.status==='done'?'<span class="productivity-done">Erledigt ✓</span>':
          '<button type="button" class="btn outline" data-task-start="'+safe(task.id)+'" '+(state.active_timer?'disabled':'')+'>Start</button>')+'</div>';
    }).join('');
    updateBudget();
  }
  function selectedIds() {
    return [...$p('#productivity-priorities').querySelectorAll('select')].map(s=>s.value).filter(Boolean);
  }
  function updateBudget() {
    if(!shellReady||!state)return;
    const ids=selectedIds(),estimate=plannedMinutes(state.tasks,ids),value=$p('#productivity-capacity').value;
    const capacity=value===''?null:Number(value);
    const msg=estimate.known+' Min. geschätzt'+(estimate.unknown?' · '+estimate.unknown+' ohne Schätzung':'');
    const target=$p('#productivity-budget-summary');
    target.textContent=msg+(capacity!=null && Number.isFinite(capacity)?' · Kapazität '+capacity+' Min.':'');
    target.classList.toggle('productivity-overbooked',capacity!=null&&Number.isFinite(capacity)&&estimate.known>capacity);
    if(capacity!=null&&Number.isFinite(capacity)&&estimate.known>capacity)target.textContent+=' · Überplant: '+(estimate.known-capacity)+' Min.';
  }
  async function savePlan(e) {
    e.preventDefault();
    const ids=selectedIds();
    if(new Set(ids).size!==ids.length){toast('Bitte eine Aufgabe nicht mehrfach auswählen.',true);return}
    const raw=$p('#productivity-capacity').value;
    const capacity=raw===''?null:Number(raw);
    const result=await mutate('/api/productivity/daily-plan','PATCH',{
      date:localDay(new Date()),priority_ids:ids,capacity_minutes:capacity});
    if(result)toast('Tagesprioritäten gespeichert.');
  }
  function openWeeklyReview(){
    const monday=weekMonday(new Date());
    const review=state.productivity?.weekly_reviews?.[monday]||{};
    $p('#productivity-review-dialog').dataset.week=monday;
    for(const key of ['worked','obstacle','adjustment','if_then']){
      $p('#productivity-'+(key==='if_then'?'if-then':key)).value=review[key]||'';
    }
    $p('#productivity-review-dialog').showModal();
  }
  async function saveWeeklyReview(e){
    e.preventDefault();
    const body={week_start:$p('#productivity-review-dialog').dataset.week};
    for(const key of ['worked','obstacle','adjustment','if_then'])
      body[key]=$p('#productivity-'+(key==='if_then'?'if-then':key)).value;
    const result=await mutate('/api/productivity/weekly-review','PATCH',body);
    if(result){$p('#productivity-review-dialog').close();toast('Wochenreview gespeichert.');}
  }
  function openExamTask(timer){
    if(!timer.exam_time||!timer.exam_task_id)return false;
    const exam=state.exams.find(e=>e.id===timer.exam_id);
    if(!exam||exam.project_archived)return false;
    const members=exam.wall_rows.find(row=>row.id===timer.exam_task_id)?.members||[timer.exam_task_id];
    return exam.items.some(i=>members.includes(i.task_id)&&i.selected&&
      !(exam.kind==='project'?i.project_completed_at:i.done));
  }
  // A local, opt-in pencil sound. Start the context in the click gesture.
  function markerAudio(){
    if(!$p('#marker-sound input').checked||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    try{
      const ctx=new AudioContext();
      const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.92),ctx.sampleRate);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      noise.buffer=buffer;
      filter.type='bandpass';
      filter.frequency.value=1700;
      noise.connect(filter).connect(gain).connect(ctx.destination);
      const close=()=>ctx.close().catch(()=>{});
      noise.onended=close;
      return play=>{
        if(!play||ctx.state!=='running')return close();
        try{
          const t=ctx.currentTime;
          gain.gain.setValueAtTime(0,t);
          gain.gain.linearRampToValueAtTime(.056,t+.32);
          gain.gain.linearRampToValueAtTime(0,t+.91);
          filter.frequency.linearRampToValueAtTime(900,t+.87);
          noise.start();
        }catch{close()}
      };
    }catch{} // Sound is optional even in browsers without Web Audio.
  }
  async function finishExamFocus(timer){
    if(!openExamTask(timer)||!(await saveResume(true)))return;
    const sound=markerAudio();
    const result=await mutate('/api/timer/stop','POST',{complete_task:true});
    const animate=result&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    sound?.(animate);
    if(!result)return;
    const title=$p('#productivity-focus-title');
    if(animate){
      // renderAll runs during the stop request. focusBusy keeps the original dialog mounted.
      const ink=document.createElement('span');
      ink.textContent=title.textContent;
      title.replaceChildren(ink);
      title.classList.add('focus-completed');
      title.scrollIntoView({block:'nearest'});
      const [swipe]=ink.getAnimations();
      if(swipe)await swipe.finished.catch(()=>{});
      await new Promise(resolve=>setTimeout(resolve,swipe?260:950));
      title.classList.remove('focus-completed');
      title.textContent=ink.textContent;
    }
    closeFocus();
    toast('Aufgabe abgeschlossen und Session gespeichert.');
    const attempt=result.focus_attempt;
    if(attempt)window.openExamAttempt(timer.exam_id,attempt.task_id,null,attempt);
  }
  async function finishFocusedTask(){
    if(!state?.active_timer?.task_id){toast('Zum Abschließen muss eine Aufgabe ausgewählt sein.',true);return false}
    if(!(await saveResume(true)))return false;
    const finishedId=state.active_timer.task_id;
    const stopped=await mutate('/api/timer/stop','POST',{complete_task:true});
    if(!stopped)return false;
    toast('Aufgabe abgeschlossen und Session gespeichert.');
    pendingFinishedReviewId=finishedId;
    if(typeof openTaskReview==='function'&&state.tasks.some(t=>t.id===finishedId))
      openTaskReview(finishedId);
    else {pendingFinishedReviewId=null;showNextSuggestion(finishedId)}
    return true;
  }
  function resumeTarget(a){
    if(!a)return null;
    if(!a.exam_time)return state.tasks.find(t=>t.id===a.task_id);
    const exam=state.exams.find(e=>e.id===a.exam_id);
    const id=a.exam_task_id;
    if(!exam||!id)return null;
    return {id,exam_id:exam.id,resume_note:exam.resume_notes?.[id]||''};
  }
  function renderFocus(){
    const overlay=$p('#productivity-focus-overlay');
    if(!overlay||overlay.hidden)return;
    const a=state?.active_timer;
    if(!a){if(!focusBusy)closeFocus();return}
    $p('#marker-sound').hidden=!openExamTask(a)||matchMedia('(prefers-reduced-motion: reduce)').matches;
    $p('#marker-sound span').textContent=StudyI18n.language==='de'?'Stiftgeräusch':'Marker sound';
    const task=resumeTarget(a);
    const key=JSON.stringify([task?.exam_id,task?.id,a.first_started_at]);
    if(draftTask!==key){draftTask=key;draftNote=task?.resume_note||''}
    $p('#productivity-focus-title').textContent=task?.title||a.title||'Freie Lerneinheit';
    $p('#productivity-focus-next').textContent=task?.next_action?'Nächster Schritt: '+task.next_action:'';
    const field=$p('#productivity-resume-note');
    if(field.value!==draftNote)field.value=draftNote;
    field.disabled=!task;
    $p('#productivity-resume-save').disabled=!task;
    const actions = a.mode==='focus'?[['pause','Unterbrechen'],['break-start','Pause'],['stop','Nur Session speichern'],['finish','Aufgabe fertig + speichern'],['discard','Timer verwerfen']]:
      a.mode==='break'?[['break-end','Pause beenden'],['stop','Nur Session speichern'],['finish','Aufgabe fertig + speichern'],['discard','Timer verwerfen']]:
      [['resume','Fortsetzen'],['stop','Nur Session speichern'],['finish','Aufgabe fertig + speichern'],['discard','Timer verwerfen']];
    $p('#productivity-focus-actions').innerHTML=actions.map(([action,label])=>
      '<button class="btn '+(action==='finish'?'primary':'outline')+'" type="button" data-productivity-timer-action="'+action+'" '+((action==='finish'&&!task&&!openExamTask(a))?'disabled':'')+'>'+label+'</button>').join('');
    $p('#productivity-focus-status').textContent={focus:'Fokus läuft',break:'Pause läuft',paused:'Unterbrochen'}[a.mode]||'';
    updateProductivityClock();
  }
  function suggestedNextTask(excludedId){
    const today=localDay(new Date()),week=weekMonday(new Date());
    const dayPriority=state.productivity?.daily_plans?.[today]?.priority_ids||[];
    const weekPriority=state.productivity?.weekly_plans?.[week]?.outcome_ids||[];
    const ready=state.tasks.filter(t=>t.id!==excludedId&&t.status!=='done'&&!subject(t.subject_id)?.archived);
    ready.sort((a,b)=>{
      const rank=t=>dayPriority.includes(t.id)?0:weekPriority.includes(t.id)?1:
        (t.planned_for&&t.planned_for<=today)?2:t.status==='doing'?3:t.priority==='high'?4:5;
      return rank(a)-rank(b)||(a.due_date||'9999').localeCompare(b.due_date||'9999')||a.title.localeCompare(b.title);
    });
    return ready[0]||null;
  }
  function showNextSuggestion(completedId){
    const dialog=$p('#productivity-next-dialog'),candidate=suggestedNextTask(completedId);
    dialog.dataset.suggested=candidate?.id||'';
    $p('#productivity-next-suggestion').innerHTML=candidate?
      '<div class="productivity-suggested"><strong>Vorschlag für deine nächste Aufgabe</strong><p>'+safe(candidate.title)+'</p>'+
      (candidate.next_action?'<small>→ '+safe(candidate.next_action)+'</small>':'')+'</div>':
      '<p class="inside-hint">Keine weitere offene Aufgabe vorhanden. Gute Arbeit!</p>';
    $p('#productivity-next-start').hidden=!candidate;
    dialog.showModal();
  }
  function updateProductivityClock(){
    if(document.hidden)return;
    const el=$p('#productivity-focus-clock');
    if(!el||$p('#productivity-focus-overlay')?.hidden||!state?.active_timer)return;
    const seconds=timerTime('focus');
    const pad=n=>String(n).padStart(2,'0');
    const value=pad(Math.floor(seconds/3600))+':'+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60);
    if(el.textContent!==value)el.textContent=value;
  }
  function openFocus(){
    if(!state?.active_timer)return;
    ensureShell();
    $p('#productivity-focus-overlay').hidden=false;
    $p('#productivity-focus-exit').focus();
    renderFocus();
    if(typeof syncClock==='function')syncClock();
  }
  function closeFocus(){
    const el=$p('#productivity-focus-overlay');
    if(el)el.hidden=true;
    draftTask=null;draftNote='';
    if(typeof updateClock==='function')updateClock();
    if(typeof syncClock==='function')syncClock();
  }
  async function saveResume(silent=false){
    const target=resumeTarget(state?.active_timer);
    if(!target||target.resume_note===draftNote)return true;
    const r=target.exam_id
      ?await mutate('/api/exams','POST',{action:'resume-note',exam_id:target.exam_id,task_id:target.id,resume_note:draftNote})
      :await mutate('/api/tasks/'+target.id,'PATCH',{resume_note:draftNote});
    if(r&&!silent)toast('Wiederaufnahme-Notiz gespeichert.');
    return !!r;
  }
  if(typeof window!=='undefined'){
    window.renderProductivity = renderProductivity;
    window.updateProductivityClock = updateProductivityClock;
    window.openProductivityFocus = openFocus;
    window.closeProductivityFocus = closeFocus;
  }
  if(typeof module==='object'&&module.exports)module.exports={localDay,weekMonday,plannedMinutes,eligibleTodayPriorityTasks};
})();