'use strict';
// The wall and the day slip project the same exam links. Only view preferences
// live in the browser. Every practice mark is backed by existing attempts.
window.StudyWall = (() => {
  const h = escapeHtml;
  const tr = (de,en) => StudyI18n.language === 'en' ? en : de;
  const root = document.querySelector('#page-exams');
  let storageKey, preferred, tomorrow, editing, suggestion;
  function open(id) {
    preferred = id;
    tomorrow = editing = false;
    suggestion = null;
    try {
      if (id) sessionStorage.setItem(storageKey,id);
      else sessionStorage.removeItem(storageKey);
    } catch { /* The view still works without session storage. */ }
  }
  function reset(owner) {
    storageKey = 'studytracker.wall.' + owner;
    preferred = null;
    tomorrow = editing = false;
    suggestion = null;
    try { preferred = sessionStorage.getItem(storageKey); } catch { /* default list */ }
  }
  function date(offset) {
    const d = new Date();
    d.setHours(12,0,0,0);
    d.setDate(d.getDate()+offset);
    return StudyWeek.localDate(d);
  }
  function rowsFor(exam) {
    const items = new Map(exam.items.map(i=>[i.task_id,i]));
    const groups = new Map(), byId = new Map();
    for (const row of exam.wall_rows) {
      const task = taskById(row.id);
      const members = row.members.map(id=>items.get(id));
      const done = members.every(i=>i.done);
      const practiced = members.every(i=>i.attempts.length);
      const manual = exam.wall?.groups?.[row.id];
      const group = manual ?? row.source;
      const entry = {id:row.id,title:task.title,manual,group,done,practiced,
        partial:!practiced && members.some(i=>i.attempts.length)};
      byId.set(row.id,entry);
      if(!groups.has(group)) groups.set(group,[]);
      groups.get(group).push(entry);
    }
    return {groups,byId};
  }
  function control(action,id,symbol,label,disabled=false) {
    return `<button type="button" data-wall="${action}" data-key="${h(id)}" title="${h(label)}"
      aria-label="${h(label)}" ${disabled?'disabled':''}>${symbol}</button>`;
  }
  const heading = group => group || tr('Ohne Woche','Unassigned');
  function line(row, ids, daily=false) {
    const {id,title,group,manual,done,practiced,partial} = row;
    const pos = ids.indexOf(id);
    const action = done ? 'retry' : 'mark';
    const label = done ? tr('Erneut öffnen','Retry') : tr('Als geübt markieren','Mark practiced');
    const status = done ? tr('Geübt','Practiced') : practiced ? tr('Wieder offen','Open again') :
      partial ? tr('Teilweise geübt','Partly practiced') : tr('Offen','Open');
    const add = pos<0 ? tr('Auf den Tageszettel','Add to day note') : tr('Vom Tageszettel nehmen','Remove from day note');
    const titleButton = `<button type="button" class="wall-title" data-wall="${action}" data-key="${h(id)}"
        title="${label}" aria-label="${h(title)} — ${status}. ${label}">
        <span class="wall-tick" aria-hidden="true">${done?'✓':practiced?'↻':''}</span>
        <span><span class="ink">${h(title)}</span>${!done&&(practiced||partial)?`<small>${status}</small>`:''}</span>
      </button>`;
    const remove = control('remove',id,'−',add+' — '+title);
    if(daily) return `<li class="wall-line ${practiced?'marked':''}">
      <small>${h(heading(group))}</small>${titleButton}
      <div class="slip-tools">
      ${control('up',id,'↑',tr('Nach oben','Move up')+' — '+title,pos===0)}
      ${control('down',id,'↓',tr('Nach unten','Move down')+' — '+title,pos===ids.length-1)}
      ${remove}</div></li>`;
    if(editing) return `<li class="wall-edit"><form data-key="${h(id)}">
      <label>${h(title)}<input list="wall-labels" maxlength="48" placeholder="${tr('Ohne Woche','Unassigned')}" value="${h(group)}"></label>
      <button type="submit">${tr('Speichern','Save')}</button>
      ${manual!==undefined?control('reset',id,tr('Quelle','Source'),tr('Manuelle Zuordnung entfernen','Remove override')):''}
      </form></li>`;
    return `<li class="wall-line ${practiced?'marked':''}">${titleButton}
      ${pos<0?control('add',id,'+',add+' — '+title):remove}</li>`;
  }

  function render(host,exam,exams) {
    const {groups,byId} = rowsFor(exam);
    const day = date(tomorrow?1:0);
    const note = d => (exam.wall?.days?.[d]||[]).filter(id=>byId.has(id));
    const ids = note(day);
    const candidates = [...byId.values()].filter(row=>!row.done&&!ids.includes(row.id));
    const pick = !editing && candidates.find(row=>row.id===suggestion);
    const previous = note(date(tomorrow?0:-1)).filter(id=>!ids.includes(id)&&!byId.get(id).done);
    const labels = [...groups.keys()].sort((a,b)=>!a?1:!b?-1:a.localeCompare(b,StudyI18n.locale(),{numeric:true}));
    const today = tr('Heute','Today'), next = tr('Morgen','Tomorrow');
    host.innerHTML = `<section class="study-wall" data-exam-id="${h(exam.id)}" data-day="${day}">
      <header class="wall-head"><h1>${tr('Lernwand','Study wall')}</h1>
        <select id="wall-exam" aria-label="${tr('Prüfung','Exam')}">${exams.map(e=>
          `<option value="${h(e.id)}" ${exam.id===e.id?'selected':''}>${h(e.title)}</option>`).join('')}</select>
        <button class="btn outline" data-exam="list">${tr('Aufgabenliste','Exercise list')}</button>
      </header>
      <div class="wall-guide"><span>${editing?
        tr('Blatt oder Woche eintragen. Leer speichern für „Ohne Woche“.','Enter a sheet or week. Save blank to ungroup.'):
        tr('Mit + frei aus allen Blättern wählen. Aufgabe antippen zum Markieren, Haken zum Wiederholen.',
           'Pick from any sheet with +. Tap a title to highlight it or a check to retry.')}</span>
        ${control('edit','',editing?tr('Fertig','Done'):tr('Wochen zuordnen','Assign weeks'),tr('Wochen zuordnen','Assign weeks'))}
      </div>
      <div class="paper-board">
        <aside class="day-slip">
          <div class="day-switch"><button data-wall="today" aria-pressed="${!tomorrow}">${today}</button>
            <button data-wall="tomorrow" aria-pressed="${tomorrow}">${next}</button></div>
          <h2>${tr('Mein Tageszettel','My day note')}</h2>
          <time datetime="${day}">${new Date(day+'T12:00').toLocaleDateString(StudyI18n.locale(),{weekday:'long',day:'numeric',month:'long'})}</time>
          <ol>${ids.map(id=>line(byId.get(id),ids,true)).join('')}</ol>
          ${ids.length?'':`<p>${tr('Welche Aufgaben passen in deinen Tag?','What fits into your day?')}</p>`}
          ${candidates.length&&!editing?`<div class="wall-pick">
            <button type="button" data-wall="suggest">${pick?tr('Anderer Vorschlag','Another idea'):tr('Zufallstipp','Surprise me')}</button>
            ${pick?`<div><small>${h(heading(pick.group))}</small>
              ${control('add',pick.id,'+ '+h(pick.title),tr('Auf den Zettel','Add to note')+' — '+pick.title)}</div>`:''}
          </div>`:''}
          ${previous.length?`<details><summary>${tomorrow?tr('Von heute übernehmen','Carry from today'):tr('Von gestern übernehmen','Carry from yesterday')}</summary>
            ${previous.map(id=>control('add',id,'+ '+h(byId.get(id).title),tr('Übernehmen','Carry over')+' — '+byId.get(id).title)).join('')}</details>`:''}
        </aside>
        <div class="wall-sheets">${labels.map(g=>`<article class="paper-sheet"><h2>${h(heading(g))}</h2>
          <ul>${groups.get(g).map(row=>line(row,ids)).join('')}</ul></article>`).join('')||
          `<p>${tr('Wähle zuerst Aufgaben in der Aufgabenliste aus.','Select exercises from the exercise list first.')}</p>`}</div>
      </div>
      <datalist id="wall-labels">${labels.map(g=>`<option value="${h(g)}"></option>`).join('')}</datalist>
      <span class="wall-live" role="status"></span>
    </section>`;
  }

  async function change(target,action,key,label) {
    const host=target.closest('.study-wall');
    const daily=!!target.closest('.day-slip');
    if(action==='suggest'){
      const ids=[...host.querySelectorAll('.wall-sheets [data-wall=add]')]
        .filter(b=>b.closest('li').querySelector('[data-wall=mark]')).map(b=>b.dataset.key);
      const options=ids.length>1?ids.filter(id=>id!==suggestion):ids;
      suggestion=options[Math.floor(Math.random()*options.length)];
      window.renderExams();
    }else if(action==='edit'||action==='today'||action==='tomorrow'){
      suggestion=null;
      if(action==='edit') editing=!editing;
      else tomorrow=action==='tomorrow';
      window.renderExams();
    }else{
      if(action==='add')suggestion=null;
      const line=target.closest('.wall-line');
      line?.classList.add('pressing');
      const result=await mutate('/api/exams','POST',{exam_id:host.dataset.examId,
        action:'wall-'+action,task_id:key,date:host.dataset.day,label});
      line?.classList.remove('pressing');
      if(!result)return;
    }
    const next=root.querySelector('.study-wall');
    if(!next||next.dataset.examId!==host.dataset.examId)return;
    const buttons=[...next.querySelectorAll('[data-wall]')];
    if(action==='mark'||action==='add'){
      for(const b of buttons.filter(b=>b.dataset.key===key&&b.classList.contains('wall-title'))){
        b.closest('li').classList.add(action==='mark'?'just-marked':'just-added');
      }
    }
    const same=buttons.filter(b=>b.dataset.key===key && !!b.closest('.day-slip')===daily);
    const focus=same.find(b=>b.dataset.wall===action&&!b.disabled) ||
      same.find(b=>b.dataset.wall===({mark:'retry',retry:'mark',add:'remove',remove:'add'})[action]) ||
      same[0] || buttons.find(b=>b.dataset.key===key) || next.querySelector('[data-wall=today]');
    focus?.focus({preventScroll:true});
    next.querySelector('.wall-live').textContent=action==='suggest'?next.querySelector('.wall-pick')?.innerText:action==='mark'?tr('Versuch gespeichert','Attempt saved'):
      action==='retry'?tr('Wieder offen','Open again'):tr('Aktualisiert','Updated');
  }
  root.addEventListener('click',event=>{
    const b=event.target.closest('[data-wall]');
    if(b)change(b,b.dataset.wall,b.dataset.key,b.dataset.wall==='reset'?null:undefined);
  });
  root.addEventListener('submit',event=>{
    const form=event.target.closest('.wall-edit form');
    if(!form)return;
    event.preventDefault();
    change(form,'group',form.dataset.key,form.querySelector('input').value.trim());
  });
  return {render,reset,open,preferred:()=>preferred};
})();
