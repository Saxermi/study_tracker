'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync(require.resolve('../static/app.js'),'utf8');
function sessionEditor(session,overrides={}){
 let request;
 const fields={'#f-s-date':'2026-10-25','#f-s-time':'02:30','#f-s-minutes':'46','#f-s-subject':'num','#f-s-task':'','#f-s-title':'Changed note','#f-s-notes':'new text','#f-s-category':'',...overrides};
 const context={Date,modalKind:'session',editId:'one',state:{sessions:[session]},modalTags:new Set(),
 dateKey:d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),
 pad:n=>String(n).padStart(2,'0'),$:id=>({value:fields[id]}),editingExamSession:()=>false,
 mutate:async(path,method,body)=>{request={path,method,body};return true},modalClose(){},toast(){}};
 vm.runInNewContext(app.slice(app.indexOf('function sessionDisplayMinutes('),app.indexOf('function openSession(')),context);
 vm.runInNewContext(app.slice(app.indexOf('async function handleModalSubmit('),app.indexOf('async function importFile(')),context);
 return {fields,context,submit:async()=>{await context.handleModalSubmit({preventDefault(){}});return request.body}};
}
test('session metadata edits retain exact timestamps and focus seconds during the repeated DST hour',async()=>{
 const session={id:'one',subject_id:'num',started_at:'2026-10-25T02:30:23+01:00',duration_seconds:2743};
 const editor=sessionEditor(session);
 let body=await editor.submit();
 assert.equal(body.started_at,session.started_at);
 assert.equal(body.duration_seconds,session.duration_seconds);
 editor.fields['#f-s-minutes']='47';body=await editor.submit();
 assert.equal(body.duration_seconds,2820);assert.equal(body.started_at,session.started_at);
 editor.fields['#f-s-time']='03:30';body=await editor.submit();
 assert.equal(body.started_at,'2026-10-25T02:30:00.000Z');
});
test('subminute sessions can be edited without silently adding focus time',async()=>{
 const session={id:'one',subject_id:'num',started_at:'2026-10-25T02:30:23+01:00',duration_seconds:17};
 const editor=sessionEditor(session,{'#f-s-minutes':'1'});
 assert.equal(editor.context.sessionDisplayMinutes(session),1);
 assert.equal((await editor.submit()).duration_seconds,17);
});
