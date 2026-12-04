'use strict';
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const requestedLearner = new URLSearchParams(location.search).get('learner');
const sharedView = ['saif','sanad'].includes(requestedLearner);
let selected = sharedView ? requestedLearner : 'saif';
let revision = 0, acts = [];

const ASSIGNED = {
 saif: [
  {subject:'science',activity:'7Ka-practice',read:'7Ka',title:'7Ka · Different Forces'},
  {subject:'science',activity:'7Kb-practice',read:'7Kb',title:'7Kb · Springs'},
  {subject:'science',activity:'7Kc-practice',read:'7Kc',title:'7Kc · Friction'},
  {subject:'science',activity:'7Kd-practice',read:'7Kd',title:'7Kd · Pressure'},
  {subject:'science',activity:'7Ke-practice',read:'7Ke',title:'7Ke · Balanced and Unbalanced Forces'},
  {subject:'science',activity:'achievement-test',read:null,title:'Achievement Test'}
 ],
 sanad: [
  {subject:'math',activity:'simple',read:null,title:'Simple'},
  {subject:'math',activity:'medium',read:null,title:'Medium'},
  {subject:'math',activity:'advanced',read:null,title:'Advanced'}
 ]
};
function isQuestion(item) {
 return item && !item.__lmsSummary && typeof item === 'object' && Boolean(item.question);
}
function answersOf(entry) {
 return Array.isArray(entry?.answers) ? entry.answers.filter(isQuestion) : [];
}
function summaryOf(entry) {
 const saved=(entry?.answers||[]).find(item=>item&&item.__lmsSummary);
 if(saved)return saved;
 const answers=answersOf(entry),graded=answers.filter(item=>typeof item.correct==='boolean');
 return {
  questionCount:answers.length,
  answeredCount:answers.filter(item=>item.response!==undefined&&item.response!==null&&String(item.response).trim()!=='').length,
  correctCount:graded.filter(item=>item.correct===true).length,
  wrongCount:graded.filter(item=>item.correct===false).length,
  gradedCount:graded.length,firstTryCorrectCount:null,firstTryEvaluatedCount:null,
  firstTryWrongCount:null,firstTryPercent:null,legacy:true
 };
}
function latestBy(items,keyFn){
 const map=new Map();
 [...items].sort((a,b)=>new Date(a.happened_at)-new Date(b.happened_at)).forEach(item=>map.set(keyFn(item),item));
 return [...map.values()];
}
function niceActivity(activity){
 return String(activity||'Activity').replace(/-practice$/,'').replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
}
function timeLabel(value){
 const date=new Date(value);
 return Number.isNaN(date.getTime())?'Date unavailable':new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Amman'}).format(date)+' Jordan';
}
function progressFor(item,assignment,read){
 const summary=assignment?summaryOf(assignment):null,total=summary?.questionCount||0,answered=summary?.answeredCount||0;
 const qPct=total?Math.min(100,Math.round(answered/total*100)):(assignment?.completed?100:0);
 const requiresRead=Boolean(item.read);
 const readPart=requiresRead?(read?50:0):0;
 const questionPart=requiresRead?Math.round(qPct/2):qPct;
 const percent=assignment?.completed&&(!requiresRead||read)?100:Math.min(99,readPart+questionPart);
 return {percent,total,answered,read:Boolean(read),submitted:Boolean(assignment?.completed),summary};
}
function buildActivityRows(){
 const assignments=latestBy(acts.filter(x=>x.kind==='assignment'),x=>x.subject+'|'+x.activity);
 const reads=latestBy(acts.filter(x=>x.kind==='lesson_read'),x=>x.subject+'|'+x.activity);
 const assignmentMap=new Map(assignments.map(x=>[x.subject+'|'+x.activity,x]));
 const readMap=new Map(reads.map(x=>[x.subject+'|'+x.activity,x]));
 const definitions=ASSIGNED[selected]||[];
 const rows=definitions.map(item=>{
  const assignment=assignmentMap.get(item.subject+'|'+item.activity)||null;
  const read=item.read?readMap.get(item.subject+'|'+item.read)||null:null;
  return {subject:item.subject,activity:item.activity,title:item.title,assignment,read,progress:progressFor(item,assignment,read)};
 });
 const known=new Set(definitions.map(x=>x.subject+'|'+x.activity));
 assignments.filter(x=>!known.has(x.subject+'|'+x.activity)).forEach(assignment=>{
  const item={subject:assignment.subject,activity:assignment.activity,title:niceActivity(assignment.activity),read:null};
  rows.push({...item,assignment,read:null,progress:progressFor(item,assignment,null)});
 });
 reads.forEach(read=>{
  if(!rows.some(row=>row.subject===read.subject&&row.read?.activity===read.activity)){
   const item={subject:read.subject,activity:read.activity,title:niceActivity(read.activity),read:read};
   rows.push({...item,assignment:null,progress:progressFor(item,null,read)});
  }
 });
 return {rows,assignments};
}
function renderOverview(){
 const {rows,assignments}=buildActivityRows();
 const stats=assignments.map(summaryOf);
 const totalAnswered=stats.reduce((n,x)=>n+(x.answeredCount||0),0);
 const correct=stats.reduce((n,x)=>n+(x.correctCount||0),0);
 const wrong=stats.reduce((n,x)=>n+(x.wrongCount||0),0);
 const firstDenom=stats.reduce((n,x)=>n+(Number.isFinite(x.firstTryEvaluatedCount)?x.firstTryEvaluatedCount:0),0);
 const firstCorrect=stats.reduce((n,x)=>n+(Number.isFinite(x.firstTryCorrectCount)?x.firstTryCorrectCount:0),0);
 const firstPct=firstDenom?Math.round(firstCorrect/firstDenom*100):null;
 const completed=rows.filter(x=>x.progress.percent===100).length;
 const notCompleted=rows.length-completed;
 const overall=rows.length?Math.round(completed/rows.length*100):0;
 const hasLegacy=stats.some(x=>x.legacy);
 $('#overview').innerHTML=`
  <div class="overview-head"><div><h2>${selected==='saif'?'Saif':'Sanad'} · Learning overview</h2><p class="status">Assigned activities, latest progress and first-attempt performance</p></div><span class="overall-pill">${overall}% completed</span></div>
  <div class="kpis">
   <article class="kpi"><span>Assigned lessons / activities</span><strong>${rows.length}</strong></article>
   <article class="kpi"><span>Completed</span><strong>${completed}</strong></article>
   <article class="kpi"><span>Not completed</span><strong>${notCompleted}</strong></article>
   <article class="kpi"><span>Questions answered</span><strong>${totalAnswered}</strong></article>
   <article class="kpi"><span>Correct answers</span><strong>${correct}</strong></article>
   <article class="kpi"><span>Wrong at submission</span><strong>${wrong}</strong></article>
   <article class="kpi"><span>Correct on first attempt</span><strong>${firstPct===null?'—':firstPct+'%'}</strong><small>${firstDenom?firstCorrect+' of '+firstDenom+' auto-marked questions':'No first-attempt data yet'}</small></article>
   <article class="kpi"><span>Missed on first attempt</span><strong>${stats.reduce((n,x)=>n+(x.firstTryWrongCount||0),0)}</strong></article>
  </div>
  ${hasLegacy?'<p class="legacy-note">Some older activity records contain only incorrect answers. Their earlier question totals and first-attempt percentages are not available, so historical statistics may be incomplete.</p>':''}
  <h2 class="table-title">Progress by subject and assigned lesson</h2>
  <div class="table-scroll"><table class="progress-table"><thead><tr><th>Subject</th><th>Lesson / activity</th><th>Progress</th><th>Questions answered</th><th>Correct</th><th>Wrong / first misses</th><th>First-time accuracy</th><th>Status</th></tr></thead><tbody>
   ${rows.map(row=>{
    const s=row.progress.summary||{},a=row.assignment;
    const first=s.firstTryPercent===null||s.firstTryPercent===undefined?'—':s.firstTryPercent+'%';
    const wrongLabel=a?(String(s.wrongCount||0)+' / '+(s.firstTryWrongCount===null||s.firstTryWrongCount===undefined?'—':s.firstTryWrongCount)):'—';
    const status=row.progress.percent===100?'Completed':a?.completed?'Submitted':row.progress.answered?'In progress':row.read?'Read':'Not started';
    return `<tr><td>${esc(niceActivity(row.subject))}</td><td>${esc(row.title)}</td><td><div class="progress-cell"><span>${row.progress.percent}%</span><div class="mini-track"><i style="width:${row.progress.percent}%"></i></div></div></td><td>${row.progress.answered}${row.progress.total?' / '+row.progress.total:''}</td><td>${a?(s.correctCount??0):'—'}</td><td>${wrongLabel}</td><td>${first}</td><td><span class="status-tag ${status==='Completed'?'done':''}">${status}</span></td></tr>`;
   }).join('')}
  </tbody></table></div>`;
}
function renderWrongAnswers(){
 const {assignments}=buildActivityRows();
 const groups=assignments.map(entry=>({entry,wrong:answersOf(entry).filter(item=>item.correct===false||item.firstAttemptCorrect===false)})).filter(group=>group.wrong.length);
 $('#subjects').innerHTML=`
  <h2 class="table-title">Incorrect answers and first-attempt corrections</h2>
  <p class="status">This section highlights answers missed initially or still incorrect when submitted. A corrected answer is clearly marked.</p>
  ${groups.map(({entry,wrong})=>`<details class="subject">
   <summary>${esc(niceActivity(entry.subject))} · ${esc(niceActivity(entry.activity))} · ${wrong.length} to review</summary>
   <p class="attempt-meta">${timeLabel(entry.happened_at)} · ${entry.completed?'Submitted':'In progress'}</p>
   <div class="answer-list">${wrong.map(item=>{
    const corrected=item.correct===true&&item.firstAttemptCorrect===false;
    return `<article class="answer-card"><p><b>Question:</b> ${esc(item.question)}</p><p><b>First answer:</b> ${esc(item.firstResponse??item.response??'—')}</p><p><b>Latest answer:</b> ${esc(item.response||'—')} ${corrected?'<span class="status-tag done">Corrected after retry</span>':item.correct===false?'<span class="status-tag">Still incorrect</span>':''}</p><p><b>Correct answer:</b> ${esc(item.expected||'—')}</p>${item.explanation?`<p><b>Explanation:</b> ${esc(item.explanation)}</p>`:''}</article>`;
   }).join('')}</div>
  </details>`).join('')||'<p>No incorrect or first-time missed answers have been saved yet.</p>'}
 `;
}
function render(){
 renderOverview();
 renderWrongAnswers();
}
async function refresh(){
 const req=++revision,profile=selected;
 try{
  if(lmsProgress.online&&!['parent','saif','sanad'].includes(await lmsProgress.ready))return;
  const result=await lmsProgress.load(profile);if(req!==revision)return;acts=result;render();
  $('#sync-status').textContent=lmsProgress.online?'Synced · '+new Intl.DateTimeFormat('en-GB',{timeStyle:'short',timeZone:'Asia/Amman'}).format(new Date())+' Jordan':'Showing activity saved in this browser only. Cross-device sync is not configured.';
 }catch{if(req===revision)$('#sync-status').textContent='Unable to refresh. Check connection or sign-in.';}
}
const viewRoles=sharedView?['parent','saif','sanad']:['parent'];
lmsProgress.guard(viewRoles);
if(sharedView){document.title='Learning overview | عمايرة LMS';$('h1').textContent='Learning overview';}
for(const button of document.querySelectorAll('[data-learner]')){
 button.setAttribute('aria-pressed',selected===button.dataset.learner);
 button.addEventListener('click',()=>{if(selected===button.dataset.learner)return;selected=button.dataset.learner;for(const b of document.querySelectorAll('[data-learner]'))b.setAttribute('aria-pressed',selected===b.dataset.learner);$('#overview').textContent='';$('#subjects').textContent='';refresh();});
}
window.addEventListener('focus',refresh);window.addEventListener('lmsprogress',refresh);window.addEventListener('storage',refresh);
if(lmsProgress.online)setInterval(()=>{if(!document.hidden)refresh();},15000);refresh();
