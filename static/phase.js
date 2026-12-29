'use strict';
window.ExamPhase=(()=>{
  const root=$('#page-exams'), h=escapeHtml, path='/api/exam-phase';
  const tr=(de,en)=>StudyI18n.language==='en'?en:de;
  const today=()=>dateKey(new Date());
  const label=d=>new Date(d+'T12:00').toLocaleDateString(StudyI18n.locale());
  const monthIndex=d=>Number(d.slice(0,4))*12+Number(d.slice(5,7))-1;
  const plans=()=>state.exam_phases||[];
  const active=()=>state.exams.filter(e=>StudyDeadlines.isArchived(e,today())===false);
  const blank=()=>({id:Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),start:today(),days:{},aliases:{},revision:0,events:[]});
  const button=(a,text,attrs='')=>`<button type="button" class="btn outline" data-phase="${a}" ${attrs}>${text}</button>`;
  const title=()=>tr('Prüfungsplan','Exam planner');
  let owner,opened=false,id,draft,tool,offset=0,busy=false;
  function entry(el){
    if(ExamSpace.active&&el)el.insertAdjacentHTML('afterbegin',button('open',title()));
  }
  function plan(){
    const p=plans().find(p=>p.id===id)||draft;
    const live=p===draft||p===plans().at(-1);
    const last=active().map(e=>e.deadline).sort().at(-1);
    return {...p,end:live&&last&&last>=today()?last:p.end};
  }
  function alias(sid){
    return planCache.aliases[sid]||subject(sid).name.slice(0,4);
  }
  let planCache;
  const color=sid=>`style="--course:${h(subject(sid).color)}"`;
  function eventText(e){
    return h((e.start?e.start+'–'+e.end+' ':'')+e.title);
  }
  function dayCell(p,d,dates){
    const key=dateKey(d), n=d.getDate(), day=p.days[key]||{};
    if(key<p.start||key>p.end)return `<div class="pc-muted">${n}</div>`;
    const free=tr('Frei','Free');
    const events=dates.get(key)||[];
    return `<div class="pc-cell ${day.free?'pc-free':''} ${key===today()?'pc-today':''}" data-date="${key}">
      <button class="pc-target" data-phase="place" aria-label="${label(key)}"></button>
      <div class="pc-date"><span>${n}</span>${day.free?'<b>'+free+'</b>':''}</div>
      ${events.map(e=>e.deadline?`<div class="pc-exam" ${color(e.subject_id)}>◆ ${h(alias(e.subject_id))} · ${h(e.title)}</div>`:
        `<div class="pc-event ${e.kind==='blocked'?'pc-blocked':''}">${e.kind==='blocked'?'⊘ ':'◷ '}${eventText(e)}</div>`).join('')}
      ${(day.milestones||[]).map((m,i)=>`<button class="pc-mark" data-phase="edit" data-index="${i}" ${color(m.subject)}>⚑ ${h(alias(m.subject))} · ${h(m.text)}</button>`).join('')}
      ${(day.blocks||[]).map((sid,i)=>`<div class="pc-block" ${color(sid)}><span>${i+1} · ${h(alias(sid))}</span>
        <div class="pc-tools">${[['up','↑',tr('Hoch','Up')],['down','↓',tr('Runter','Down')],['remove','×',tr('Entfernen','Remove')]].map(([a,icon,name])=>
          `<button data-phase="${a}" data-index="${i}" aria-label="${name} ${i+1}" ${a==='up'&&!i||a==='down'&&i===day.blocks.length-1?'disabled':''}>${icon}</button>`).join('')}</div></div>`).join('')}
    </div>`;
  }
  function month(p,m,dates,courses){
    const first=new Date(Math.floor(m/12),m%12,1,12);
    const locale=StudyI18n.locale(), skip=(first.getDay()+6)%7;
    const count=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
    const weeks=Math.ceil((skip+count)/7);
    return `<article class="pc-month" data-month="${m}">
      <h2>${first.toLocaleDateString(locale,{month:'long',year:'numeric'})}</h2>
      <div class="pc-legend">${courses.map(s=>`<span ${color(s.id)}>● ${h(alias(s.id))} · ${h(s.name)}</span>`).join('')}</div>
      <div class="pc-grid" style="--weeks:${weeks}">
      ${Array.from({length:7},(_,i)=>`<strong>${new Date(2024,0,i+1).toLocaleDateString(locale,{weekday:'short'})}</strong>`).join('')}
      ${Array.from({length:weeks*7},(_,i)=>i<skip||i>=skip+count?'<div class="pc-muted"></div>':
        dayCell(p,new Date(first.getFullYear(),first.getMonth(),i-skip+1,12),dates)).join('')}
      </div></article>`;
  }
  function totals(p,courses,prefix=''){
    const counts=new Map();
    for(const [date,day] of Object.entries(p.days)){
      if(date<p.start||date>p.end||!date.startsWith(prefix)||day.free)continue;
      for(const sid of day.blocks)counts.set(sid,(counts.get(sid)||0)+1);
    }
    return courses.map(s=>`<div class="block-count" ${color(s.id)}><span>${h(alias(s.id))} · ${h(s.name)}</span><b>${counts.get(s.id)||0}</b></div>`).join('');
  }
  function agenda(){
    const p=plans().at(-1), start=today(), lines=new Map();
    const end=active().map(e=>e.deadline).sort().at(-1)||p?.end;
    const short=sid=>p?.aliases[sid]||subject(sid).name.slice(0,4);
    function add(date,text){
      if(date<start)return;
      if(!lines.has(date))lines.set(date,[]);
      lines.get(date).push(text);
    }
    for(const e of active())add(e.deadline,`<em ${color(e.subject_id)}>◆ ${h(short(e.subject_id))} · ${h(e.title)}</em>`);
    if(p){
      for(const [date,day] of Object.entries(p.days)){
        if(date<p.start||date>end)continue;
        if(day.free)add(date,'<em class="agenda-off">╱ '+tr('Freier Tag','Free day')+'</em>');
        for(const sid of day.blocks)add(date,`<b ${color(sid)}>${h(short(sid))}</b>`);
        for(const m of day.milestones)add(date,`<em ${color(m.subject)}>⚑ ${h(short(m.subject)+' · '+m.text)}</em>`);
      }
      for(const e of p.events)if(e.date>=p.start&&e.date<=end)add(e.date,(e.kind==='blocked'?'⊘ ':'◷ ')+eventText(e));
    }
    const dates=[...lines.keys()].sort().slice(0,5);
    return `<section class="space-view exam-agenda" data-no-translate><div class="space-head">
      <h2>${title()} · ${tr('Nächste Tage','Coming up')}</h2>
      <button class="btn outline" data-space="planner">${tr('Plan öffnen','Open planner')} →</button></div>
      <div>${dates.map(date=>`<article><strong>${new Date(date+'T12:00').toLocaleDateString(StudyI18n.locale(),{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</strong>
        <div>${lines.get(date).map(x=>`<span>${x}</span>`).join('')}</div></article>`).join('')||tr('Noch keine Einträge','No entries yet')}</div></section>`;
  }
  function openLatest(){
    if(!ExamSpace.active)return;
    initialize();
    id=plans().at(-1)?.id;offset=0;opened=true;
    showPage('exams');
  }
  let countMonth='';
  function initialize(){
    if(owner!==accountEpoch){
      owner=accountEpoch;opened=false;id=plans().at(-1)?.id;draft=blank();tool=null;offset=0;countMonth='';
    }
  }
  function render(el){
    initialize();
    if(!ExamSpace.active){opened=false;return false;}
    if(!opened)return false;
    if(id&&!plans().some(p=>p.id===id))id=plans().at(-1)?.id;
    const scroll=new Map($$('.pc-month',el).map(m=>[m.dataset.month,m.scrollLeft]));
    const p=planCache=plan();
    const dates=new Map();
    for(const e of [...state.exams.filter(e=>!e.project_archived),...p.events]){
      const key=e.deadline||e.date;
      if(!dates.has(key))dates.set(key,[]);
      dates.get(key).push(e);
    }
    const used=new Set(Object.values(p.days).flatMap(d=>[...d.blocks,...d.milestones.map(m=>m.subject)]));
    for(const e of state.exams)if(e.deadline>=p.start&&e.deadline<=p.end)used.add(e.subject_id);
    const courses=state.subjects.filter(s=>!s.archived||used.has(s.id));
    if(!['free','mark'].includes(tool)&&!courses.some(s=>s.id===tool))tool=courses[0]?.id||'free';
    const months=p.end?monthIndex(p.end)-monthIndex(p.start)+1:0;
    if(offset>=months)offset=0;
    const valid=p.end&&p.start<=p.end;
    const periods=[...new Set(Object.keys(p.days).filter(d=>d>=p.start&&d<=p.end&&p.days[d].blocks.length).map(d=>d.slice(0,7)))].sort();
    if(!periods.includes(countMonth))countMonth='';
    el.innerHTML=`<section class="phase">
      <header><h1>${title()}</h1>${button('back',tr('Zurück','Back'))}
      <select id="pc-phase" aria-label="${tr('Phase','Phase')}">
        ${plans().map((v,i)=>`<option value="${h(v.id)}" ${v.id===id?'selected':''}>${i+1} · ${label(v.start)}</option>`).join('')}
        <option value="" ${!id?'selected':''}>+ ${tr('Neue Phase','New phase')}</option></select>
      <label>${tr('Beginn','Start')}<input type="date" id="pc-start" min="1000-01-01" value="${p.start}" max="${p.end||'9999-12-31'}"></label>
      ${p.end?'– '+label(p.end):''}
      ${valid?button('import',tr('Termine importieren','Import events'))+button('print',tr('Drucken / PDF','Print / PDF')):''}</header>
      ${!valid?`<p>${tr('Lege zuerst eine aktive Prüfung oder Abgabe an und wähle einen passenden Beginn.','Add an active exam or deadline and choose a start on or before it.')}</p>`:`
      <div class="pc-layout"><aside>
        <h3>${tr('Lernblöcke','Study blocks')}</h3>
        ${courses.map(s=>`<div class="pc-choice" ${color(s.id)}>
          ${button('course',h(alias(s.id))+' · '+h(s.name),`data-sid="${h(s.id)}" aria-pressed="${tool===s.id}"`)}
          ${button('alias','✎',`data-sid="${h(s.id)}" aria-label="${tr('Kürzel','Short name')} ${h(s.name)}"`)}</div>`).join('')}
        ${button('free',tr('╱ Freier Tag','╱ Free day'),`aria-pressed="${tool==='free'}"`)}
        ${button('mark',tr('⚑ Meilenstein','⚑ Milestone'),`aria-pressed="${tool==='mark'}"`)}
        <p>${tr('Werkzeug wählen, dann auf einen Tag klicken. Freie Tage erneut anklicken zum Aufheben.','Pick a tool, then click a day. Click a free day again with the same tool to clear it.')}</p>
        <section class="block-stats"><label>${tr('Blöcke je Fach','Blocks per subject')}
          <select id="block-month"><option value="">${tr('Ganze Phase','Whole phase')}</option>
          ${periods.map(m=>`<option ${m===countMonth?'selected':''}>${m}</option>`).join('')}</select></label>
          ${totals(p,courses,countMonth)}</section>
      </aside><div class="pc-months">
        ${months>12?`<nav>${button('prev','←',offset?'':'disabled')} ${offset+1}–${Math.min(offset+12,months)} / ${months} ${button('next','→',offset+12>=months?'disabled':'')}</nav>`:''}
        ${Array.from({length:Math.min(12,months-offset)},(_,i)=>month(p,monthIndex(p.start)+offset+i,dates,courses)).join('')}
      </div></div>`}</section>`;
    for(const m of $$('.pc-month',el))m.scrollLeft=scroll.get(m.dataset.month)||0;
    return true;
  }
  async function save(p,extra={}){
    if(busy)return;
    busy=true;
    const epoch=accountEpoch,wasNew=!id;
    id=p.id;
    try{
      const result=await mutate(path,'POST',{plan:p,...extra});
      if(!result&&wasNew&&epoch===accountEpoch)id=null;
      if(result&&wasNew)draft=blank();
      return result;
    }finally{busy=false;}
  }
  function milestone(p,key,day,i){
    const mark=day.milestones[i];
    modalOpen('phase-mark',tr('Meilenstein','Milestone'),label(key),`<div class="modal-form">
      <select id="pc-subject">${state.subjects.filter(s=>!s.archived||s.id===mark?.subject).map(s=>
        `<option value="${h(s.id)}" ${s.id===(mark?.subject||tool)?'selected':''}>${h(s.name)}</option>`).join('')}</select>
      <input type="date" id="pc-date" min="${p.start}" max="${p.end}" value="${key}" required>
      <input id="pc-text" maxlength="120" required placeholder="${tr('Kurzer Text','Short text')}" value="${h(mark?.text)}">
      <div class="modal-actions">${mark?button('delete',tr('Löschen','Delete')):''}${button('store',tr('Speichern','Save'))}</div></div>`);
    $('#pc-text').focus();
    $('#modal-content .modal-actions').onclick=async e=>{
      const action=e.target.dataset.phase;
      if(!action)return;
      const date=$('#pc-date'), text=$('#pc-text');
      if(action==='store'&&(!date.reportValidity()||!text.reportValidity()||!text.value.trim()||!$('#pc-subject').value))return;
      const copy=structuredClone(p);
      if(mark)copy.days[key].milestones.splice(i,1);
      if(action==='store')getDay(copy,date.value).milestones.push({subject:$('#pc-subject').value,text:text.value.trim()});
      if(await save(copy))modalClose();
    };
  }
  function getDay(p,key){
    return p.days[key]??={blocks:[],free:false,milestones:[]};
  }
  function importer(p){
    const prompt=tr('Wandle nur meine folgenden persönlichen Termine in JSON um. Keine Lernblöcke oder Prüfungen.','Convert only my supplied personal appointments to JSON. Exclude study blocks and exams.')+
      ` ${p.start} – ${p.end}. `+tr('Nur JSON. Je Datum ein Eintrag, eindeutige stabile ID, kind event oder blocked, Titel bis 100 Zeichen. Ganztags ohne start und end, sonst lokale HH:MM. Nichts erfinden.','Only JSON. One entry per date, unique stable ID, kind event or blocked, title up to 100 characters. Omit start and end for all-day entries, otherwise use local HH:MM. Do not invent details.')+
      '\n'+JSON.stringify({format:'studytracker.calendar.v1',events:[{id:'example-1',date:p.start,kind:'event',title:'…',start:'09:00',end:'10:00'}]});
    modalOpen('phase-import',tr('Termine importieren','Import events'),'ChatGPT · JSON',`<div class="modal-form">
      <p>${tr('Nur eingefügte Daten. Vorhandene Termine und Lernblöcke bleiben erhalten.','Pasted data only. Existing events and study blocks are preserved.')}</p>
      <textarea readonly rows="3" id="pc-prompt">${h(prompt)}</textarea>${button('copy',tr('Prompt kopieren','Copy prompt'))}
      <textarea id="pc-json" rows="5" placeholder="JSON"></textarea>
      <div id="pc-preview" role="status"></div><div class="modal-actions">${button('preview',tr('Vorschau','Preview'))}${button('confirm',tr('Einfügen bestätigen','Confirm insert'),'disabled')}</div></div>`);
    const area=$('#pc-json'), output=$('#pc-preview'), confirm=$('[data-phase=confirm]');
    let prepared;
    area.oninput=()=>{prepared=null;output.textContent='';confirm.disabled=true;};
    $('[data-phase=copy]').onclick=async()=>{
      try{await navigator.clipboard.writeText(prompt);toast(tr('Kopiert','Copied'));}
      catch{$('#pc-prompt').select();}
    };
    $('[data-phase=preview]').onclick=async()=>{
      const raw=area.value;
      area.oninput();
      try{
        const payload=JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi,''));
        const {preview,skipped}=await api(path,'POST',{plan:p,payload});
        if(area.value!==raw)return;
        prepared=payload;
        output.innerHTML=`<strong>${preview.length} ${tr('neu','new')} · ${skipped} ${tr('schon vorhanden','already present')}</strong>`+
          preview.map(e=>`<p>${label(e.date)} · ${e.kind==='blocked'?'⊘ ':'◷ '}${eventText(e)}</p>`).join('');
        confirm.disabled=!preview.length;
      }catch(e){output.textContent=tr('Ungültiger Import','Invalid import')+' · '+e.message;}
    };
    confirm.onclick=async()=>{
      if(prepared&&await save(p,{payload:prepared,confirm:true}))modalClose();
    };
  }
  root.addEventListener('change',async e=>{
    const el=e.target;
    if(busy&&el.closest('.phase')){render(root);return;}
    if(el.id==='block-month'){countMonth=el.value;render(root);return;}
    if(el.id==='pc-phase'){
      countMonth='';
      id=el.value||null;draft=blank();offset=0;render(root);
    }else if(el.id==='pc-start'){
      const p=plan();
      if(!p.end||!el.value||!el.validity.valid){render(root);return;}
      offset=0;
      await save({...p,start:el.value});
    }
  });
  // Serialize placements so consecutive taps use the last saved revision.
  let placements=Promise.resolve();
  function place(key,selected){
    const epoch=accountEpoch, phase=plan().id;
    placements=placements.then(async()=>{
      if(epoch!==accountEpoch||phase!==plan().id||!ExamSpace.active)return;
      const p=structuredClone(plan()), day=getDay(p,key);
      if(selected==='free'){
        if(day.blocks.length)return toast(tr('Zuerst Lernblöcke entfernen.','Remove study blocks first.'),true);
        day.free=!day.free;
      }else{
        if(day.free)return toast(tr('Zuerst freien Tag aufheben.','Clear the free day first.'),true);
        day.blocks.push(selected);
      }
      await save(p);
    }).catch(error=>toast(error.message,true));
  }
  root.addEventListener('click',async e=>{
    const b=e.target.closest('[data-phase]');
    if(!b||!ExamSpace.active)return;
    const {phase:a,sid,index}=b.dataset;
    if(a==='open'||a==='back'){opened=a==='open';renderExams();return;}
    if(a==='prev'||a==='next'){offset+=a==='prev'?-12:12;render(root);return;}
    if(['course','mark','free'].includes(a)){tool=sid||a;render(root);return;}
    if(a==='place'&&tool!=='mark')return place(b.closest('[data-date]').dataset.date,tool);
    if(busy)return;
    if(a==='print'){window.print();return;}
    const p=structuredClone(plan());
    if(a==='import'){importer(p);return;}
    if(a==='alias'){
      const value=prompt(tr('Kürzel, maximal 10 Zeichen','Short name, up to 10 characters'),alias(sid))?.trim();
      if(value){p.aliases[sid]=value;await save(p);}
      return;
    }
    const key=b.closest('[data-date]').dataset.date, day=getDay(p,key), i=Number(index);
    if(a==='edit'||(a==='place'&&tool==='mark')){milestone(p,key,day,i);return;}
    if(a==='remove')day.blocks.splice(i,1);
    else{
      const j=i+(a==='up'?-1:1);
      [day.blocks[i],day.blocks[j]]=[day.blocks[j],day.blocks[i]];
    }
    await save(p);
  });
  // Limit landscape formatting to this view, including browser Ctrl+P.
  const paper=document.createElement("style");
  paper.textContent="@page {size:A4 landscape;margin:9mm}";
  window.addEventListener("beforeprint",()=>{
    if(root.matches(".visible")&&root.querySelector(".phase"))document.head.append(paper);
  });
  window.addEventListener("afterprint",()=>paper.remove());
  return {render,entry,agenda,openLatest,close:()=>{opened=false;}};
})();
