'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');

function loadI18n(language='en'){
  const source=fs.readFileSync(require.resolve('../static/i18n.js'),'utf8');
  const ctx={
    localStorage:{getItem:key=>key==='studytracker.language'?language:null,setItem:()=>{}},
    document:{documentElement:{dataset:{},lang:''},querySelector:()=>null,querySelectorAll:()=>[],
      getElementById:()=>null,body:null,hidden:false,title:'',addEventListener:()=>{}},
    navigator:{language:'en-GB'},location:{search:''},NodeFilter:{SHOW_TEXT:4},
    requestAnimationFrame:()=>{},MutationObserver:class{observe(){}},setTimeout,clearTimeout,console
  };
  ctx.window=ctx;
  vm.createContext(ctx);
  vm.runInContext(source,ctx);
  return ctx.StudyI18n;
}

test('English translations cover static and interpolated UI strings',()=>{
  const i18n=loadI18n('en');
  const t=value=>i18n.translate(value);
  assert.equal(t('Schließe eine Aufgabe mit Schätzung und Lernzeit ab, um die Zeiten zu vergleichen.'),
    'Complete a task with an estimate and tracked time to compare the times.');
  assert.equal(t('Diese Woche: 1 h 30 min Fokuszeit'),'This week: 1 h 30 min focus time');
  assert.equal(t('1 abgeschlossene Ergebnisse'),'1 completed outcome');
  assert.equal(t('2 abgeschlossene Ergebnisse'),'2 completed outcomes');
  assert.equal(t('Geplant: 2 h 30 min · Lernzeit zählt auch bei noch offenen Aufgaben.'),
    'Planned: 2 h 30 min · Study time counts even while tasks remain open.');
  assert.equal(t('2 Aufgaben für heute'),'2 tasks for today');
  assert.equal(t('1 Aufgabe'),'1 task');
  assert.equal(t('3 weitere unbeantwortete Vorlesungen'),'3 more unanswered lectures');
  assert.equal(t('Tag Mathematik löschen? Er wird auch aus bestehenden Einträgen entfernt.'),
    'Delete tag Mathematik? It will also be removed from existing entries.');
  assert.equal(t('2 von 3 Prioritäten erledigt'),'2 of 3 priorities completed');
  assert.equal(t('5 Min. geschätzt · 2 ohne Schätzung · Kapazität 30 Min. · Überplant: 4 Min.'),
    '5 min estimated · 2 without estimate · Capacity 30 min · Overbooked by 4 min');
  assert.equal(t('StudyTracker — Lernstudio'),'StudyTracker — Study space');
});

test('goal, weekly outcome and accomplishment terms stay distinct',()=>{
  const t=loadI18n('en').translate;
  assert.equal(t('Wochenziel'),'Weekly goal');
  assert.equal(t('Wochenziel erreicht!'),'Weekly goal reached!');
  assert.equal(t('Wochenziel (Stunden) · optional'),'Weekly goal (hours) · optional');
  assert.equal(t('Kein Ziel'),'No goal');
  assert.equal(t('Wichtige Wochenziele'),'Important weekly outcomes');
  assert.equal(t('Wochenziel hinzufügen'),'Add weekly outcome');
  assert.equal(t('Keine Wochenziele ausgewählt.'),'No weekly outcomes selected.');
  assert.equal(t('Wochenziel erreicht'),'Weekly outcome achieved');
  assert.equal(t('Erfolge'),'Accomplishments');
  assert.equal(t('Erfolge ansehen'),'View accomplishments');
  assert.equal(t('DEINE ERGEBNISSE'),'YOUR OUTCOMES');
  assert.equal(t('Noch keine abgeschlossenen Ergebnisse im ausgewählten Zeitraum.'),
    'No completed outcomes for the selected period.');
});

test('language selection defaults to German and switches to English',()=>{
  assert.equal(loadI18n('de').language,'de');
  const i18n=loadI18n('en');
  assert.equal(i18n.language,'en');
  i18n.setLanguage('de');
  assert.equal(i18n.language,'de');
});
