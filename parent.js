'use strict';
const $ = selector => document.querySelector(selector);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const requestedLearner = new URLSearchParams(location.search).get('learner');
const sharedView = ['saif','sanad'].includes(requestedLearner);
let selected = sharedView ? requestedLearner : 'saif';
let revision = 0, acts = [];
function wrong(item) { return item && !Array.isArray(item) && typeof item === 'object' && item.question && item.correct === false; }
function render() {
 const host=$('#subjects'), wasOpen=new Set([...host.querySelectorAll('details[open]')].map(x=>x.dataset.subject));
 const subjects=[...new Set(acts.filter(x=>x.kind==='assignment' && x.subject!=='science-language' && (x.answers||[]).some(wrong)).map(x=>x.subject))];
 host.innerHTML=subjects.map((subject,i)=>{
  const attempts=acts.filter(e=>e.subject===subject&&e.kind==='assignment'&&(e.answers||[]).some(wrong)).sort((a,b)=>b.happened_at.localeCompare(a.happened_at));
  const count=attempts.reduce((n,e)=>n+e.answers.filter(wrong).length,0);
  return `<details class="subject" data-subject="${esc(subject)}" ${wasOpen.has(subject)||(!wasOpen.size&&i===0)?'open':''}>
   <summary>${esc(subject.split('-').map(x=>x.charAt(0).toUpperCase()+x.slice(1)).join(' '))} · ${count} incorrect answers</summary>
   ${attempts.length?attempts.map(e=>`<details class="attempt"><summary>${esc(e.activity)} · ${new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Amman'}).format(new Date(e.happened_at))} Jordan</summary>
    <div class="answer-list">${e.answers.filter(wrong).map(item=>`<article class="answer-card"><p><b>Question:</b> ${esc(item.question)}</p><p><b>Learner's incorrect answer:</b> ${esc(item.response||'—')}</p><p><b>Correct answer:</b> ${esc(item.expected||'—')}</p>${item.explanation?`<p><b>Explanation:</b> ${esc(item.explanation)}</p>`:''}</article>`).join('')}</div></details>`).join(''):'<p>No incorrect answers have been saved.</p>'}
  </details>`;
 }).join('')||'<p>No incorrect answers have been saved yet.</p>';
}
async function refresh(){
 const req=++revision,profile=selected;
 try{
  if(lmsProgress.online&&!viewRoles.includes(await lmsProgress.ready))return;
  const result=await lmsProgress.load(profile);if(req!==revision)return;acts=result;render();
  $('#sync-status').textContent=lmsProgress.online?'Synced · '+new Intl.DateTimeFormat('en-GB',{timeStyle:'short',timeZone:'Asia/Amman'}).format(new Date())+' Jordan':'Showing activity saved in this browser only. Cross-device sync is not configured.';
 }catch{if(req===revision)$('#sync-status').textContent='Unable to refresh. Check connection or sign-in.';}
}
const viewRoles=sharedView?['parent','saif','sanad']:['parent'];
lmsProgress.guard(viewRoles);
if(sharedView){document.title='Incorrect answers | عمايرة LMS';$('h1').textContent='Incorrect answers';}
for(const button of document.querySelectorAll('[data-learner]')){
 button.setAttribute('aria-pressed',selected===button.dataset.learner);
 button.addEventListener('click',()=>{if(selected===button.dataset.learner)return;selected=button.dataset.learner;for(const b of document.querySelectorAll('[data-learner]'))b.setAttribute('aria-pressed',selected===b.dataset.learner);$('#subjects').textContent='';refresh();});
}
window.addEventListener('focus',refresh);window.addEventListener('lmsprogress',refresh);window.addEventListener('storage',refresh);
if(lmsProgress.online)setInterval(()=>{if(!document.hidden)refresh();},15000);refresh();
