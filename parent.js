'use strict';
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const requestedLearner = new URLSearchParams(location.search).get('learner');
const sharedView = ['saif','sanad'].includes(requestedLearner);
let selected = sharedView ? requestedLearner : 'saif';
let revision = 0, acts = [];

function isQuestion(item) {
  return item && !item.__lmsSummary && typeof item === 'object' && Boolean(item.question);
}
function answersOf(entry) {
  return Array.isArray(entry.answers) ? entry.answers.filter(isQuestion) : [];
}
function summaryOf(entry) {
  const saved = (entry.answers || []).find(item => item && item.__lmsSummary);
  if (saved) return saved;
  const answers = answersOf(entry);
  const graded = answers.filter(item => typeof item.correct === 'boolean');
  return {
    questionCount: answers.length,
    answeredCount: answers.filter(item => item.response !== undefined && item.response !== null && String(item.response).trim() !== '').length,
    correctCount: graded.filter(item => item.correct === true).length,
    wrongCount: graded.filter(item => item.correct === false).length,
    gradedCount: graded.length,
    firstTryCorrectCount: null,
    firstTryEvaluatedCount: null,
    firstTryWrongCount: null,
    firstTryPercent: null,
    legacy: true
  };
}
function latestBy(items, keyFn) {
  const map = new Map();
  [...items].sort((a,b) => new Date(a.happened_at) - new Date(b.happened_at)).forEach(item => map.set(keyFn(item), item));
  return [...map.values()];
}
function baseActivity(activity) {
  return String(activity || 'Activity').replace(/-practice$/, '');
}
function niceActivity(activity) {
  return String(activity || 'Activity').replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
}
function timeLabel(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Amman'}).format(date) + ' Jordan';
}
function progressFor(subject, assignment, read) {
  const summary = assignment ? summaryOf(assignment) : null;
  const total = summary?.questionCount || 0;
  const answered = summary?.answeredCount || 0;
  const questionPct = total ? Math.min(100, Math.round(answered / total * 100)) : (assignment?.completed ? 100 : 0);
  const needsReading = subject === 'science';
  const readPct = read ? 50 : 0;
  const questionPart = needsReading ? Math.round(questionPct / 2) : questionPct;
  const percent = assignment?.completed && (!needsReading || read) ? 100 : Math.min(99, readPct + questionPart);
  return {percent, total, answered, read: Boolean(read), submitted: Boolean(assignment?.completed), summary};
}
function renderOverview(subjects) {
  const currentAssignments = latestBy(acts.filter(x => x.kind === 'assignment'), x => x.subject + '|' + x.activity);
  const data = currentAssignments.map(entry => summaryOf(entry));
  const totalAnswered = data.reduce((n,x)=>n+(x.answeredCount||0),0);
  const totalCorrect = data.reduce((n,x)=>n+(x.correctCount||0),0);
  const totalWrong = data.reduce((n,x)=>n+(x.wrongCount||0),0);
  const firstDenom = data.reduce((n,x)=>n+(Number.isFinite(x.firstTryEvaluatedCount)?x.firstTryEvaluatedCount:0),0);
  const firstCorrect = data.reduce((n,x)=>n+(Number.isFinite(x.firstTryCorrectCount)?x.firstTryCorrectCount:0),0);
  const firstPct = firstDenom ? Math.round(firstCorrect/firstDenom*100) : null;
  const readRows = latestBy(acts.filter(x=>x.kind==='lesson_read'), x=>x.subject+'|'+x.activity);
  const readMap = new Map(readRows.map(x=>[x.subject+'|'+x.activity,x]));
  const lessonRows = [];
  currentAssignments.forEach(entry=>{
    const base = baseActivity(entry.activity);
    const read = readMap.get(entry.subject+'|'+base);
    const progress = progressFor(entry.subject,entry,read);
    lessonRows.push({subject:entry.subject,activity:entry.activity,progress,entry,read});
  });
  readRows.forEach(read=>{
    if(!currentAssignments.some(entry=>entry.subject===read.subject && baseActivity(entry.activity)===read.activity)){
      lessonRows.push({subject:read.subject,activity:read.activity,progress:progressFor(read.subject,null,read),entry:null,read});
    }
  });
  const totalActivities = lessonRows.length;
  const completedActivities = lessonRows.filter(row=>row.progress.percent===100).length;
  const overall = totalActivities ? Math.round(completedActivities/totalActivities*100) : 0;
  const hasLegacy = data.some(x=>x.legacy);
  $('#overview').innerHTML = `
    <div class="overview-head"><div><h2>${esc(selected==='saif'?'Saif':'Sanad')} · Learning overview</h2><p class="status">Latest submitted or in-progress activity in each assigned lesson / quiz</p></div><span class="overall-pill">${overall}% activities completed</span></div>
    <div class="kpis">
      <article class="kpi"><span>Activities completed</span><strong>${completedActivities} / ${totalActivities}</strong></article>
      <article class="kpi"><span>Questions answered</span><strong>${totalAnswered}</strong></article>
      <article class="kpi"><span>Correct answers</span><strong>${totalCorrect}</strong></article>
      <article class="kpi"><span>Wrong at submission</span><strong>${totalWrong}</strong></article>
      <article class="kpi"><span>Correct on first attempt</span><strong>${firstPct===null?'—':firstPct+'%'}</strong><small>${firstDenom?firstCorrect+' of '+firstDenom+' auto-marked questions':'No first-attempt data yet'}</small></article>
      <article class="kpi"><span>First-attempt misses</span><strong>${data.reduce((n,x)=>n+(x.firstTryWrongCount||0),0)}</strong></article>
    </div>
    ${hasLegacy?'<p class="legacy-note">Some older attempts were saved before question-level tracking was added, so their totals may be partial.</p>':''}
    <h2 class="table-title">Progress by subject and assigned lesson</h2>
    <div class="table-scroll"><table class="progress-table"><thead><tr><th>Subject</th><th>Lesson / activity</th><th>Progress</th><th>Questions answered</th><th>Correct</th><th>Wrong</th><th>First-time accuracy</th><th>Status</th></tr></thead><tbody>
      ${lessonRows.map(row=>{
        const s=row.progress.summary||{}, assignment=row.entry;
        const first=s.firstTryPercent===null||s.firstTryPercent===undefined?'—':s.firstTryPercent+'%';
        const status=row.progress.percent===100?'Completed':assignment?.completed?'Submitted':row.progress.answered?'In progress':row.read?'Read':'Not started';
        return `<tr><td>${esc(niceActivity(row.subject))}</td><td>${esc(niceActivity(baseActivity(row.activity)))}</td><td><div class="progress-cell"><span>${row.progress.percent}%</span><div class="mini-track"><i style="width:${row.progress.percent}%"></i></div></div></td><td>${row.progress.answered}${row.progress.total?' / '+row.progress.total:''}</td><td>${assignment?s.correctCount??0:'—'}</td><td>${assignment?s.wrongCount??0:'—'}</td><td>${first}</td><td><span class="status-tag ${status==='Completed'?'done':''}">${status}</span></td></tr>`;
      }).join('')||'<tr><td colspan="8">No assigned activity has recorded progress yet.</td></tr>'}
    </tbody></table></div>
  `;
}
function renderWrongAnswers(subjects) {
  const latestAssignments=latestBy(acts.filter(x=>x.kind==='assignment'),x=>x.subject+'|'+x.activity);
  const groups = latestAssignments.map(entry=>({entry,wrong:answersOf(entry).filter(item=>item.correct===false)})).filter(group=>group.wrong.length);
  $('#subjects').innerHTML = `
    <h2 class="table-title">Incorrect answers to review</h2>
    <p class="status">Only questions that were still incorrect when the activity was submitted are listed below.</p>
    ${groups.map(({entry,wrong})=>`<details class="subject" data-subject="${esc(entry.subject)}">
      <summary>${esc(niceActivity(entry.subject))} · ${esc(niceActivity(entry.activity))} · ${wrong.length} incorrect</summary>
      <p class="attempt-meta">${timeLabel(entry.happened_at)} · ${entry.completed?'Submitted':'In progress'}</p>
      <div class="answer-list">${wrong.map(item=>`<article class="answer-card"><p><b>Question:</b> ${esc(item.question)}</p><p><b>Learner's answer:</b> ${esc(item.response||'—')}</p><p><b>Correct answer:</b> ${esc(item.expected||'—')}</p>${item.explanation?`<p><b>Explanation:</b> ${esc(item.explanation)}</p>`:''}</article>`).join('')}</div>
    </details>`).join('')||'<p>No incorrect answers have been saved for the latest attempts.</p>'}
  `;
}
function render() {
  const subjects=[...new Set(acts.filter(x=>x.kind==='assignment'||x.kind==='lesson_read').map(x=>x.subject).filter(x=>x&&x!=='science-language'))];
  renderOverview(subjects);
  renderWrongAnswers(subjects);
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
