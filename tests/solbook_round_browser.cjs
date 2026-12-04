// Real portable-maker filters and downloads; no user profile or Firebase access.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(path.join(process.env.PDFLAB_NODE_MODULES||'../node_modules','playwright'));
const JSZip=require('../app/vendor/jszip/jszip.min.js');
const root=path.resolve(__dirname,'..'),origin='http://solbook-round.test',maker='dist/solbook_question_maker_portable/app/solbook_question_maker.html',out=path.join(root,'tmp/solbook-round-20261128');
fs.mkdirSync(out,{recursive:true});
const sources=['A.json','B.json'].map(name=>({name,rows:['topic','title'].flatMap(type=>[null,'easy','hard'].flatMap(difficulty=>[1,2,3].map(round=>({type,difficulty,stem:'올바른 답을 고르시오.',body:`ROUND_${round}_ONLY ${name} ${type} ${difficulty||'common'}. This synthetic passage identifies the selected round.`,choices:['Alpha','Beta','Gamma','Delta','Epsilon'],answer:String(round),explanation:`ROUND_${round}_ANSWER 해설입니다.`}))))}));
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1080},acceptDownloads:true});
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
   const file=path.resolve(root,decodeURIComponent(url.pathname).slice(1));
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:''});
   return route.fulfill({body:fs.readFileSync(file),contentType:({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.ttf':'font/ttf'})[path.extname(file)]||'application/octet-stream'});
  });
  const page=await context.newPage(),errors=[],missing=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)missing.push(r.url())});
  await page.goto(origin+'/'+maker);
  await page.locator('#jsonFileInput').setInputFiles(sources.map(s=>({name:s.name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(s.rows))})));
  await page.waitForFunction(()=>state.filtered.length===36);
  const previewLogo = page.getByRole('img',{name:'디알 영어 연구소',exact:true});
  await previewLogo.waitFor({state:'visible'});
  assert.match(await previewLogo.getAttribute('src'),/dr-english-lab-logo\.png$/);
  assert(await previewLogo.evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
  const before=await page.evaluate(()=>JSON.stringify(state.questions));
  assert.equal(await page.getByLabel('출제 차수',{exact:true}).inputValue(),'');
  await page.locator('#includeAnswerInput').check();
  for(const round of [1,2,3]){
   await page.locator('#roundSelect').selectOption(String(round));await page.waitForFunction(round=>state.filtered.length===12&&state.filtered.every(q=>q.body.includes(`ROUND_${round}_ONLY`)),round);
   const preview=await page.locator('#examRoot').innerText();assert(preview.includes(`ROUND_${round}_ONLY`));
   for(const other of [1,2,3].filter(n=>n!==round))assert(!preview.includes(`ROUND_${other}_ONLY`));
   assert.match(await page.locator('#selectionSummary').innerText(),new RegExp(round+'차'));
   const pending=page.waitForEvent('download');await page.locator('#printButton').click();const download=await pending;
   assert(download.suggestedFilename().includes(round+'차'));await download.saveAs(path.join(out,`round-${round}.pdf`));await page.waitForFunction(()=>!state.isSingleBusy);
  }
  await page.locator('#roundSelect').selectOption('2');await page.waitForFunction(()=>getSelectedRound()===2&&state.filtered.length===12);
  const pending=page.waitForEvent('download');await page.locator('#batchZipButton').click();const download=await pending;
  await download.saveAs(path.join(out,'round-2.zip'));await page.waitForFunction(()=>!state.isBatchBusy);
  const zip=await JSZip.loadAsync(fs.readFileSync(path.join(out,'round-2.zip')));const names=Object.keys(zip.files);assert.equal(names.length,3);
  fs.mkdirSync(path.join(out,'zip'),{recursive:true});
  for(const name of names){assert(name.includes('2차'));const data=await zip.file(name).async('nodebuffer');assert.equal(data.subarray(0,5).toString(),'%PDF-');fs.writeFileSync(path.join(out,'zip',name),data)}
  assert.equal(await page.evaluate(()=>JSON.stringify(state.questions)),before,'source rows are never changed by filters/exports');
  assert.equal(await page.evaluate(()=>{setSingleBusy(true);const locked=elements.roundSelect.disabled;setSingleBusy(false);return locked}),true);
  await page.locator('#roundSelect').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'desktop.png')});
  await page.locator('#clearTypesButton').click();await page.locator('#typeFilterOptions input[value="topic"]').check();await page.locator('#difficultySelect').selectOption('hard');
  await page.waitForFunction(()=>state.filtered.length===2&&state.filtered.every(q=>q.type==='topic'&&q.difficultyKey==='hard'&&q.body.includes('ROUND_2_ONLY')));
  // The image-based ZIP uses the same PNG through a separately rendered header.
  await page.locator('#fastZipInput').uncheck();
  page.once('dialog',dialog=>dialog.accept());
  const imageZipPending=page.waitForEvent('download');
  await page.locator('#batchZipButton').click();
  const imageZipDownload=await imageZipPending;
  await imageZipDownload.saveAs(path.join(out,'round-2-image.zip'));
  await page.waitForFunction(()=>!state.isBatchBusy);
  const imageZip=await JSZip.loadAsync(fs.readFileSync(path.join(out,'round-2-image.zip')));
  const imageNames=Object.keys(imageZip.files);
  assert.equal(imageNames.length,1);
  fs.writeFileSync(path.join(out,'round-2-image.pdf'),await imageZip.file(imageNames[0]).async('nodebuffer'));
  await page.pdf({path:path.join(out,'round-2-browser-print.pdf'),preferCSSPageSize:true});
  await page.setViewportSize({width:390,height:844});await page.locator('#roundSelect').scrollIntoViewIfNeeded();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await page.screenshot({path:path.join(out,'mobile.png')});
  await page.locator('#resetButton').click();await page.waitForFunction(()=>state.filtered.length===36);assert.equal(await page.locator('#roundSelect').inputValue(),'');
  assert.equal(await page.evaluate(()=>buildBatchExamPlans().length),9,'all-round ZIP plans remain unchanged');
  await page.evaluate(()=>loadQuestionsFromPayload([{type:'topic',body:'One round only.'}],'single.json'));
  await page.locator('#roundSelect').selectOption('3');await page.waitForFunction(()=>state.filtered.length===0);
  assert(await page.locator('#printButton').isDisabled());assert(await page.locator('#batchZipButton').isDisabled());assert.match(await page.locator('#examRoot').innerText(),/조건에 맞는 문제가 없습니다/);
  assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);
  console.log('PASS: real all/1/2/3 UI and preview, three single PDFs, round-2 ZIP, type/difficulty filters, reset, empty round, busy lock, mobile and original data preserved');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
