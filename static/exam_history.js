// A comparison belongs to the new attempt. Never follow a live title or a
// mutable semester rating when rendering saved comparisons.
window.ExamHistory = (() => {
  const tr = (de,en) => StudyI18n.language==='en'?en:de;
  const h = value => escapeHtml(String(value));
  const stamp = at => new Date(at).toLocaleString(StudyI18n.locale());
  function label(a) {
    const origin=a.exam_id ? a.exam_title+' · #'+(a.index+1)+' · '+stamp(a.at) : tr('Semester','Semester');
    return [a.title,origin,'ID '+a.task_id.slice(-8)].join(' · ');
  }

  function indexAttempts(){
    const byTask=new Map();
    for(const exam of state.exams){
      if(exam.kind==='project')continue;
      for(const item of exam.items){
        if(!item.attempts.length)continue;
        if(!byTask.has(item.task_id))byTask.set(item.task_id,[]);
        byTask.get(item.task_id).push({exam,item});
      }
    }
    return byTask;
  }
  function choices(t,byTask) {
    const options=[];
    for(const task_id of new Set([t.id,...(t.match_ids||[])])){
      const source=taskById(task_id);
      if(!source)continue;
      const title=source.title;
      if(source.exercise_review||source.exercise_review_gpt){
        options.push({title,task_id,self:source.exercise_review,gpt:source.exercise_review_gpt});
      }
      for(const {exam,item} of byTask.get(task_id)||[]){
        item.attempts.forEach(({at,self,gpt},index)=>{
          if(self||gpt)options.push({title,task_id,exam_id:exam.id,exam_title:exam.title,index,at,self,gpt});
        });
      }
    }
    return options;
  }

  function picker(t,canCompare,byTask,previewEnabled=true) {
    const rows=choices(t,byTask);
    if(!rows.length)return t.possible_match?`<small>${tr('Keine frühere Bewertung','No previous rating')}</small>`:'';
    return `<div class="baseline-choice"><label>${canCompare?tr('Vergleich nach dem Speichern','Compare after saving'):tr('Frühere Bewertung','Previous rating')}
      <select><option value="">${tr('Keine Auswahl','None selected')}</option>
      ${rows.map(a=>`<option value="${h(JSON.stringify({task_id:a.task_id,exam_id:a.exam_id,index:a.index}))}">${h(label(a))}</option>`).join('')}
      </select></label>
      ${previewEnabled?`<button type="button" class="btn outline" data-exam="previous" data-id="${h(t.id)}" disabled>${tr('Frühere Bewertung ansehen','View previous rating')}</button>`:''}</div>`;
  }

  function fields(){
    return {outcome:tr('Ergebnis','Outcome'),difficulty:tr('Schwierigkeit','Difficulty'),
      help_total:tr('Hilfe','Help'),help_chatgpt:'ChatGPT',issue:tr('Hauptproblem','Main issue'),issues:tr('Probleme','Issues'),
      chatgpt_interventions:tr('Hilfsarten','Help types'),strength:tr('Stärke','Strength'),
      weakness:tr('Schwäche','Weakness'),skill_gap:tr('Lernlücke','Skill gap'),next_action:tr('Nächster Schritt','Next step')};
  }
  function format(k,v){
    if(v==null)return '—';
    if(k==='issue')return assessmentLabel(k,v);
    if(k==='issues')return v.map(x=>assessmentLabel('issue',x)).join(', ');
    if(Array.isArray(v))return v.join(', ');
    return typeof v==='number'||k==='outcome'?assessmentLabel(k,v):v;
  }
  function difference(a,b){
    if(typeof a!=='number'||typeof b!=='number')return '—';
    const d=b-a;
    return `${d>0?'+':''}${d}<span class="delta" aria-hidden="true"><i style="margin-left:${50+Math.min(0,d)*10}%;width:${Math.abs(d)*10}%"></i></span>`;
  }
  function table(before,after,single=false){
    return ['self','gpt'].map(key=>{
      const a=before[key], b=after?.[key];
      if(!a&&!b)return '';
      const rows=Object.entries(fields()).filter(([k])=>a?.[k]!=null||b?.[k]!=null);
      return `<h4>${key==='self'?tr('Selbst','Self'):'GPT'}</h4><table>
        <thead><tr><th></th><th>${single?tr('Bewertung','Rating'):tr('Damals','Then')}</th>${after?`<th>${tr('Jetzt','Now')}</th><th>Δ</th>`:''}</tr></thead>
        <tbody>${rows.map(([k,name])=>`<tr><th>${name}</th><td>${h(format(k,a?.[k]))}</td>
          ${after?`<td>${h(format(k,b?.[k]))}</td><td>${difference(a?.[k],b?.[k])}</td>`:''}</tr>`).join('')}</tbody></table>`;
    }).join('');
  }
  function comparison(a){
    return a.baseline?`<div class="attempt-history"><p>${h(label(a.baseline))}</p>${table(a.baseline,a)}</div>`:'';
  }
  // Each source and dimension has its own scale. Keep categorical outcomes
  // as transitions instead of assigning arbitrary points to partial success.
  function bars(a) {
    return ['self','gpt'].map(key=>{
      const old=a.baseline[key], now=a[key];
      if(!old||!now)return '';
      const metrics=['difficulty','help_total','help_chatgpt'].filter(k=>old[k]!=null&&now[k]!=null);
      const outcome=old.outcome&&now.outcome?
        h(format('outcome',old.outcome))+' → '+h(format('outcome',now.outcome)):'';
      if(!metrics.length&&!outcome)return '';
      return `<h4>${key==='self'?tr('Selbst','Self'):'GPT'} · ${outcome}</h4>
        ${metrics.map(k=>`<div class="rating-bar"><span>${fields()[k]}</span>
          <span>${old[k]} → ${now[k]}</span>${difference(old[k],now[k])}</div>`).join('')}`;
    }).join('');
  }
  function graph(exams){
    const pairs=[];
    for(const exam of exams){
      for(const item of exam.items){
        item.attempts.forEach((a,index)=>{
          if(a.baseline)pairs.push({a,index,exam,task:item.task_id});
        });
      }
    }
    if(!pairs.length)return '';
    pairs.sort((x,y)=>new Date(x.a.at)-new Date(y.a.at));
    return `<section class="practice-report attempt-history"><h2>${tr('Bewertungsverlauf','Rating changes')}</h2>
      <p>${tr('Δ = jetzt minus damals. Links weniger, rechts mehr. — bedeutet kein Zahlenvergleich.','Δ = now minus then. Left means less, right means more. — means no numeric comparison.')}</p>
      ${pairs.map(({a,index,exam,task})=>`<article><strong>${h(exam.title)} · ${h(taskById(task).title)} · #${index+1} · ${stamp(a.at)}</strong>
        <p>${tr('Verglichen mit','Compared with')} ${h(label(a.baseline))}</p>
        ${bars(a)||`<p>${tr('Keine gemeinsamen Skalen','No shared scales')}</p>`}
        <details><summary>${tr('Einzelheiten','Details')}</summary>${comparison(a)}</details></article>`).join('')}</section>`;
  }
  function preview(t,select){
    const ref=JSON.parse(select.value);
    const a=choices(t,indexAttempts()).find(row=>row.task_id===ref.task_id&&row.exam_id===ref.exam_id&&row.index===ref.index);
    if(a)modalOpen('previous',tr('Frühere Bewertung','Previous rating'),t.title,
      `<div class="modal-form attempt-history"><p>${h(label(a))}</p>${table(a)}</div>`);
  }
  function saved(a,taskId){
    modalOpen('comparison',tr('Damals und jetzt','Then and now'),taskById(taskId).title+' · '+stamp(a.at),
      `<div class="modal-form">${comparison(a)}</div>`);
  }
  function showRow(examId,taskId){
    const exam=state.exams.find(e=>e.id===examId);
    const row=exam?.wall_rows.find(r=>r.id===taskId);
    if(!row||exam.kind==='project')return;
    const items=new Map(exam.items.map(i=>[i.task_id,i]));
    const entries=row.members.flatMap(id=>items.get(id).attempts.map((a,index)=>({a,id,index})));
    entries.sort((x,y)=>y.a.at.localeCompare(x.a.at)||y.index-x.index);
    const history=entries.map(({a,id,index},n)=>`<details ${n?'':'open'}>
      <summary>${h(taskById(id).title)} · #${index+1} · ${h(stamp(a.at))}</summary>
      ${table(a,null,true)||`<p>${tr('Ohne Bewertung','No rating')}</p>`}
      ${a.baseline?`<details><summary>${tr('Vergleich','Comparison')}</summary>${comparison(a)}</details>`:''}
      </details>`).join('');
    modalOpen('attempts',tr('Gespeicherte Versuche','Saved attempts'),exam.title,
      `<div class="modal-form attempt-history">${history}<p>${h(taskById(taskId).description||'')}</p></div>`);
    document.querySelector('#modal-close').focus();
  }
  return {indexAttempts,picker,preview,saved,comparison,graph,showRow};
})();
