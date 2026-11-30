'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const productivity=require('../static/productivity.js');
const planner=require('../static/weekly_planner.js');
const exercise=require('../static/exercise_review_import.js');
const app=fs.readFileSync(require.resolve('../static/app.js'),'utf8');
const focus=fs.readFileSync(require.resolve('../static/productivity.js'),'utf8');
const html=fs.readFileSync(require.resolve('../static/index.html'),'utf8');
function clip(src,start,end){
 const a=src.indexOf(start),b=src.indexOf(end,a);
 assert.ok(a>=0&&b>a,'Cannot isolate '+start);
 return src.slice(a,b);
}
test('Today priority chooser allows only Today-pinned unfinished tasks, including inherited subtasks',()=>{
 const tasks=[
  {id:'today',title:'A',planned_for:'2026-11-30',status:'todo'},
  {id:'carry',title:'B',planned_for:'2026-11-15',status:'doing'},
  {id:'child',title:'A.1',parent_id:'today',status:'todo'},
  {id:'future',title:'C',planned_for:'2026-12-01',status:'todo'},
  {id:'other',title:'D',status:'todo'},
  {id:'completed',title:'E',planned_for:'2026-11-30',status:'done'}
 ];
 assert.deepEqual(productivity.eligibleTodayPriorityTasks(tasks,'2026-11-30').map(t=>t.id),
  ['today','carry','child']);
 assert.match(focus,/const candidates = openTasks\(\)/);
 // Previously selected priorities are retained for safe removal, not silently lost.
 assert.match(focus,/selected\[idx\]/);
 assert.match(focus,/options = candidates\.concat/);
});
test('Focus Mode saves time, then opens assessment BEFORE suggesting next task',async()=>{
 const seen=[];
 const c={state:{active_timer:{task_id:'exercise'},tasks:[{id:'exercise'}]},
  pendingFinishedReviewId:null,saveResume:async()=>{seen.push('resume note');return true},
  mutate:async(path,method,body)=>{seen.push('stop timer');assert.equal(path,'/api/timer/stop');assert.equal(method,'POST');assert.deepEqual(JSON.parse(JSON.stringify(body)),{complete_task:true});return {ok:true}},
  toast:()=>{},openTaskReview:id=>seen.push('assessment '+id),
  showNextSuggestion:id=>seen.push('next '+id)};
 vm.runInNewContext(clip(focus,'  async function finishFocusedTask(){','  function renderFocus(){'),c);
 assert.equal(await c.finishFocusedTask(),true);
 assert.deepEqual(seen,['resume note','stop timer','assessment exercise']);
 assert.equal(c.pendingFinishedReviewId,'exercise');
 const listeners={};
 c.document={addEventListener(name,fn){listeners[name]=fn}};
 vm.runInNewContext(clip(focus,"    document.addEventListener('studytracker:assessment-closed'","    document.addEventListener('keydown'"),c);
 listeners['studytracker:assessment-closed']({detail:{taskId:'different'}});
 assert.equal(seen.length,3,'unrelated assessments do not advance Focus Mode');
 listeners['studytracker:assessment-closed']({detail:{taskId:'exercise'}});
 assert.equal(c.pendingFinishedReviewId,null);
 assert.deepEqual(seen.at(-1),'next exercise');
 listeners['studytracker:assessment-closed']({detail:{taskId:'exercise'}});
 assert.equal(seen.filter(x=>x==='next exercise').length,1,'only one follow-up prompt');
});
test('Failed timer stop never opens the assessment or next-task dialog',async()=>{
 for(const failedStep of ['resume','timer']){
  let reviews=0,next=0,stops=0;
  const c={state:{active_timer:{task_id:'exercise'},tasks:[{id:'exercise'}]},pendingFinishedReviewId:null,
   saveResume:async()=>failedStep!=='resume',mutate:async()=>{stops++;return null},
   toast(){},openTaskReview(){reviews++},showNextSuggestion(){next++}};
  vm.runInNewContext(clip(focus,'  async function finishFocusedTask(){','  function renderFocus(){'),c);
  assert.equal(await c.finishFocusedTask(),false);
  assert.equal(reviews,0);assert.equal(next,0);assert.equal(c.pendingFinishedReviewId,null);
  assert.equal(stops,failedStep==='resume'?0:1);
 }
});
test('Saving or skipping an exercise review emits exactly one close event after the modal closes',()=>{
 const events=[],elements={'#modal-layer':{hidden:false},'#modal-content':{innerHTML:'content'}};
 const c={$:id=>elements[id],modalKind:'exercise-review',editId:'exercise',CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail}},
  document:{dispatchEvent:e=>events.push(e)}};
 vm.runInNewContext(clip(app,'function modalClose(){','function modalOpen('),c);
 c.modalClose();
 assert.equal(events.length,1);
 assert.deepEqual(JSON.parse(JSON.stringify(events[0].detail)),{taskId:'exercise'});
 assert.equal(elements['#modal-layer'].hidden,true);
 assert.equal(c.modalKind,null);
 c.modalClose();assert.equal(events.length,1);
});
test('Accomplishments offer a playful film comparison based on recorded focus only',()=>{
 assert.match(planner.focusFilmComparison(558*60,'en'),/Lord of the Rings theatrical trilogy/);
 assert.match(planner.focusFilmComparison(558*60,'en'),/1[.,]0 times/);
 assert.match(planner.focusFilmComparison(0,'de'),/Herr-der-Ringe/);
 assert.match(fs.readFileSync(require.resolve('../static/weekly_planner.js'),'utf8'),/StudyTime\.completedInWindow\(state\.sessions/);
});
test('Account settings have reversible opt-in passwordless controls but setup still requires a password',()=>{
 assert.match(html,/id="account-password-form"/);
 assert.match(html,/id="account-password-required"/);
 assert.match(html,/id="account-password-current"/);
 assert.match(html,/id="account-password-new"/);
 const c={user:{password_required:true},StudyI18n:{language:'en'},elements:{}};
 c.$=id=>(c.elements[id]??={checked:true,required:false,hidden:false,textContent:'',value:''});
 vm.runInNewContext(clip(app,'function showPasswordControls(){','async function savePasswordChoice('),c);
 c.showPasswordControls();
 assert.equal(c.$('#account-password-current').required,false);
 c.$('#account-password-required').checked=false;c.showPasswordControls();
 assert.equal(c.$('#account-password-current').required,true);
 assert.equal(c.$('#account-password-new').required,false);
 c.user={password_required:false};c.$('#account-password-required').checked=true;c.showPasswordControls();
 assert.equal(c.$('#account-password-new').required,true);
 assert.match(app,/auth-password'\)\.required=setup/);
 assert.doesNotMatch(html,/id="auth-password"[^>]* required /);
});
test('The decorative online and sidebar dots have been removed without hiding task colors',()=>{
 assert.doesNotMatch(html,/class="online-dot"/);
 assert.doesNotMatch(app,/sidebar-subject"><i class="subject-dot"/);
 assert.match(app,/today-task-icon/,'Today tasks still retain subject color');
});
test('Both Markdown and in-app GPT prompts assess and average all exercise parts A–D',()=>{
 for(const lang of ['en','de']){
  const prompt=exercise.buildReviewPrompt({title:'Worksheet A–D'},lang);
  const md=fs.readFileSync(require.resolve('../prompts/exercise-review'+(lang==='de'?'.de':'')+'.md'),'utf8');
  for(const text of [prompt,md]){
   assert.match(text,/\(0\+1\+3\+5\)\/4/);
   assert.match(text,/help_chatgpt/);
   assert.match(text,/help_total/);
   assert.match(text,lang==='de'?/Unbekannt bedeutet NICHT Null/:/Unknown parts are NOT zero/);
   assert.match(text,lang==='de'?/arithmetischen Mittelwert/:/arithmetic mean/);
   assert.match(text,lang==='de'?/nicht automatisch|NICHT automatisch|NICHT 5/:/NOT 5|not imply 5/);
  }
 }
});
