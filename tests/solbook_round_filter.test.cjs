const assert=require('node:assert/strict');
const app=require('./app_vm.cjs')('dist/solbook_question_maker_portable/app/solbook_question_maker.html');
const c=app.context;
c.raw=['topic','title'].flatMap(type=>[null,'easy','hard'].flatMap(difficulty=>[1,2,3].map(round=>({type,difficulty,stem:'Choose.',body:`${type}-${difficulty}-${round}`,answer:'①'}))));
c.state={questions:[],sortMode:'source'};
c.state.questions=[...app.pure('normalizeQuestionsFromPayload(raw,"A.json",0)'),...app.pure('normalizeQuestionsFromPayload(raw,"B.json",1)')];
c.selectedTypes=['topic','title'];
c.elements={roundSelect:{value:'2'},difficultySelect:{value:''},sortModeSelect:{value:'source'},examTitleInput:{value:'QA'},typeFilterOptions:{querySelectorAll:()=>c.selectedTypes.map(value=>({value}))}};
const before=JSON.stringify(c.state.questions);
for(const round of [1,2,3]){
 c.elements.roundSelect.value=String(round);
 const questions=app.pure('getFilteredQuestions()');
 assert.equal(questions.length,12);
 assert(questions.every(q=>q.body.endsWith('-'+round)),'filter must retain the original source round');
 assert.equal(app.pure('getFilteredQuestions({ignoreRound:true}).length'),36);
 const plans=app.pure('buildBatchExamPlans()');
 assert.equal(plans.length,3,'one plan per difficulty for the chosen round');
 assert(plans.every(plan=>plan.filename.includes(round+'차')&&plan.questions.length===4));
 assert(plans.flatMap(plan=>plan.questions).every(q=>q.body.endsWith('-'+round)),'ZIP must not re-index filtered round 2 as round 1');
 assert(app.pure('getSelectionLabel()').includes(round+'차'));
}
c.elements.roundSelect.value='';
assert.equal(app.pure('getFilteredQuestions().length'),36);
assert.equal(app.pure('buildBatchExamPlans().length'),9);
assert.equal(JSON.stringify(c.state.questions),before,'filters and planning never change loaded questions');
c.elements.roundSelect.value='2';c.elements.difficultySelect.value='hard';c.selectedTypes=['title'];
for(const sortMode of ['source','type']){
 c.elements.sortModeSelect.value=sortMode;
 assert.equal(app.pure('getFilteredQuestions().length'),2);
 assert.equal(app.pure('buildBatchExamPlans().length'),1);
 assert(app.pure('getQuestionsForBatchExam("hard",3)').every(q=>q.body.endsWith('-3')),'direct round lookup is independent of the active UI round');
}
c.elements.difficultySelect.value='';c.selectedTypes=['topic','title'];c.elements.roundSelect.value='3';
c.state.questions=c.state.questions.filter(q=>!(q.sourceOrder===0&&q.type==='topic'&&q.difficultyKey==='easy'&&q.body.endsWith('-3')));
assert.equal(app.pure('getFilteredQuestions().length'),11,'a missing third round is omitted without substitution');
assert.equal(app.pure('buildBatchExamPlans().flatMap(plan=>plan.questions).length'),11);
c.elements.roundSelect.value='2';assert.equal(app.pure('getFilteredQuestions().length'),12);
c.elements.roundSelect.value='';assert.equal(app.pure('getFilteredQuestions().length'),35);
console.log('PASS: all/1/2/3 filters, exact source round, difficulty/type/sort combinations, round-specific ZIPs, incomplete groups and nonmutation');
