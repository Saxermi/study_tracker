'use strict';
const test=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync(require.resolve('../static/app.js'),'utf8');
const workspace=fs.readFileSync(require.resolve('../static/workspace.js'),'utf8');
const task={id:'a',title:'KKT',subject_id:'mathe',tags:['exercise'],status:'done'};
const twin={...task,id:'b'};
const exam=(id,ids)=>({id,subject_id:'mathe',title:'Optimization '+id,deadline:'2099-01-28',
 items:ids.map(task_id=>({task_id,selected:true,done:false})),
 wall_rows:ids.map(id=>({id,source:'Week 2',members:[id]}))});
function setup(){
 const state={tasks:[task,twin],exams:[exam('e1',['a','b']),exam('e2',['a'])]};
 const nodes=new Map(),calls=[];
 function $(id){
   if(!nodes.has(id))nodes.set(id,{value:'',options:[],set innerHTML(markup){
     this.html=markup;
     this.options=[...markup.matchAll(/<option value="([^"]*)"/g)].map(m=>({value:m[1].replaceAll('&quot;','"')}));
     this.value=this.options[0]?.value||'';
   }});
   return nodes.get(id);
 }
 $('#timer-subject').value='mathe';$('#timer-title').value='title';
 const c={state,$,escapeHtml:v=>String(v).replaceAll('"','&quot;'),StudyI18n:{language:'en'},dateKey:()=> '2027-01-01',
   taskById:id=>state.tasks.find(t=>t.id===id),ExamSpace:{active:true},mutate:async(path,method,payload)=>{calls.push({path,payload});return null}};
 vm.createContext(c);
 vm.runInContext(app.slice(app.indexOf('function examReference('),app.indexOf('function renderTimer(){')),c);
 vm.runInContext(app.slice(app.indexOf('async function timerAction('),app.indexOf('function renderWeekTotals(')),c);
 return {c,$,state,calls};
}
test('exam timer dropdown offers stable exam/task pairs, including duplicate titles and free choices',async()=>{
 const {c,$,calls}=setup();
 c.renderTimerTasks();
 const values=$('#timer-task').options.map(o=>o.value);
 for(const pair of [['e1','a'],['e1','b'],['e2','a'],['e2',null]])assert.ok(values.includes(JSON.stringify(pair)));
 assert.ok(values.includes(''));
 $('#timer-task').value='["e2","a"]';
 await c.timerAction('start');
 assert.equal(calls[0].payload.exam_id,'e2');
 assert.equal(calls[0].payload.exam_task_id,'a');
 assert.equal(calls[0].payload.task_id,null);
 assert.equal(calls[0].payload.category_tag_id,'exercise');
 $('#timer-task').value='';
 await c.timerAction('start');
 assert.equal(calls[1].payload.exam_id,null);
 assert.equal(calls[1].payload.exam_task_id,null);
});
test('focus button explicitly chooses the same pair and normal timer remains separate',async()=>{
 const {c,$,calls}=setup();
 // Exercise the actual focus-handler block with the same UI stubs.
 c.rows=[{id:'["e1","b"]',title:'KKT',context:{exam:{subject_id:'mathe'}}}];
 c.b={dataset:{ref:'["e1","b"]'}};c.exam_id='e1';c.task_id='b';
 const block=workspace.slice(workspace.indexOf("if(action==='focus'){")+ "if(action==='focus'){".length,workspace.indexOf('    b.disabled=true;'));
 await vm.runInContext('(async()=>{'+block.slice(0,block.lastIndexOf('}'))+'})()',c);
 assert.equal(calls[0].payload.exam_task_id,'b');
 assert.equal(calls[0].payload.exam_id,'e1');
 c.ExamSpace.active=false;
 await c.timerAction('start','a');
 assert.equal(calls[1].payload.task_id,'a');
 assert.equal(calls[1].payload.exam_id,undefined);
});
test('historical exam assignment remains selectable after task removal',()=>{
 const {c,state}=setup();
 state.exams[0].wall_rows=state.exams[0].wall_rows.filter(r=>r.id!=='a');
 const html=c.examSessionOptions('mathe',{historical:{exam_id:'e1',exam_task_id:'a',title:'KKT'},openOnly:false});
 assert.match(html,/Historical/);
 assert.ok(html.includes('&quot;e1&quot;,&quot;a&quot;'));
});

test('project timer offers open project items independently of practice history',()=>{
 const {c,state}=setup();
 state.exams[0].kind='project';
 state.exams[0].deadline='2020-01-01';
 state.exams[0].items[0].done=true;
 state.exams[0].items[1].project_completed_at='2027-01-01T12:00:00Z';
 const html=c.examSessionOptions('mathe');
 assert.ok(html.includes('&quot;e1&quot;,&quot;a&quot;'));
 assert.ok(!html.includes('&quot;e1&quot;,&quot;b&quot;'));
 state.exams[0].project_archived=true;
 assert.ok(!c.examSessionOptions('mathe').includes('&quot;e1&quot;'));
});
