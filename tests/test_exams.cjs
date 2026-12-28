const test = require('node:test');
const assert = require('node:assert/strict');
const {visibleExams,latest,needsReview} = require('../static/exams.js');
const review = require('../static/exercise_review_import.js');

test('deadlines are inclusive, ordered and filtered without deleting',()=>{
  const rows=['2027-02-16','2027-01-28','2027-02-15'].map(deadline=>({deadline}));
  assert.deepEqual(visibleExams(rows,'2027-01-28',false),[rows[1],rows[2],rows[0]]);
  assert.deepEqual(visibleExams(rows,'2027-01-29',true),[rows[1]]);
  assert.deepEqual(visibleExams(rows,'2027-01-29',false),[rows[2],rows[0]]);
  assert.equal(rows.length,3);
});
test('latest observation per source, not an average across attempts',()=>{
  const task={exercise_review:{outcome:'incorrect'},exercise_review_gpt:{help_total:4}};
  const item={attempts:[{self:{outcome:'correct'}},{gpt:null,self:null}]};
  assert.equal(needsReview(latest(task,item,'self')),false);
  assert.equal(needsReview(latest(task,item,'gpt')),true);
  assert.equal(needsReview({help_total:0}),false);
  assert.equal(needsReview({issues:['concept']}),true);
  assert.equal(needsReview(null),false);
});
test('only practice prompts ask for attempt-specific evidence',()=>{
  assert.match(review.buildReviewPrompt({practiceAttempt:true},'en'),/first wrong step/);
  assert.match(review.buildReviewPrompt({practiceAttempt:true},'de'),/ersten falschen Schritt/);
  assert.doesNotMatch(review.buildReviewPrompt({},'en'),/this attempt only/);
});

test('project planning and explicit archive are independent of the deadline',()=>{
  const projects=[{kind:'project',deadline:'2020-01-01'},{kind:'project',deadline:'2099-01-01',project_archived:true}];
  assert.deepEqual(visibleExams(projects,'2027-01-01',false),[projects[0]]);
  assert.deepEqual(visibleExams(projects,'2027-01-01',true),[projects[1]]);
  const wizard=require('../static/import_wizard.js');
  for(const lang of ['de','en']){
    const prompt=wizard.projectPrompt({id:'mathe'},lang,'2027-01-31');
    assert.match(prompt,/project_day/);
    assert.match(prompt,/mathe/);
    assert.match(prompt,/2027-01-31/);
    assert.match(prompt,/To-do|to-do/);
    assert.doesNotMatch(wizard.examPrompt({id:'mathe'},lang),/project_day/);
  }
});
