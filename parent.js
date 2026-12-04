'use strict';

const scienceTopics = {
  inquiry: 'Experiments and data',
  bio: 'Biology and environment',
  matter: 'Matter and chemistry',
  physics: 'Physics and energy',
  earth: 'Earth and space'
};
const lessonIds = Object.keys(scienceTopics);
const coreTests = ['diag', 'sim1', 'sim2', 'sim3', 'adv1', 'adv2', 'monster1', 'monster2'];
const practiceIds = lessonIds.map(topic => 'practice-' + topic);
const science = (monster, extra) => ({
  title: 'Koala Science',
  lessons: lessonIds,
  assignmentIds: [...coreTests, ...monster, ...practiceIds, ...extra],
  topics: lessonIds
});
const subjects = {
  saif: {
    science: science(['monster3', 'monster4'], Array.from({length: 8}, (_, i) => 'saif' + (i + 1))),
    'science-language': {title: 'Science Language Practice', assignmentIds: ['language1', 'language2']}
  },
  sanad: {
    science: science([], ['sanad1', 'sanad2']),
    math: {title: 'Math', assignmentIds: ['simple', 'medium', 'advanced']}
  }
};

const $ = selector => document.querySelector(selector);
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const requestedLearner = new URLSearchParams(location.search).get('learner');
const sharedView = Object.hasOwn(subjects, requestedLearner);
let selected = sharedView ? requestedLearner : 'saif';
let revision = 0;
let acts = [];
let shownProfile;

function summarize(subject, config) {
  const latestLessons = new Map();
  const latestAssignments = new Map();
  const started = new Set();
  const sorted = acts.filter(event => event.subject === subject)
    .sort((a, b) => a.happened_at.localeCompare(b.happened_at) || a.id.localeCompare(b.id));
  for (const event of sorted) {
    if (event.kind === 'lesson' && config.lessons?.includes(event.activity)) {
      latestLessons.set(event.activity, event.completed);
    }
    if (event.kind === 'assignment' && config.assignmentIds.includes(event.activity)) {
      started.add(event.activity);
      if (event.completed) latestAssignments.set(event.activity, event);
    }
  }
  const topics = new Map((config.topics ?? []).map(topic => [topic, {correct: 0, wrong: 0, skipped: 0}]));
  for (const assignment of latestAssignments.values()) {
    for (const answer of assignment.answers) {
      if (!Array.isArray(answer) || typeof answer[0] !== 'string') continue;
      const [topic, correct] = answer;
      if (correct !== true && correct !== false && correct !== null) continue;
      if (!topics.has(topic)) topics.set(topic, {correct: 0, wrong: 0, skipped: 0});
      topics.get(topic)[correct === true ? 'correct' : correct === false ? 'wrong' : 'skipped']++;
    }
  }
  return {
    lessons: [...latestLessons.values()].filter(Boolean).length,
    assignments: latestAssignments.size,
    started: [...started].filter(id => !latestAssignments.has(id)).length,
    topics
  };
}

function topicTable(topics) {
  if (!topics.size) return '<p>No answers recorded yet for this subject.</p>';
  const rows = [...topics].map(([topic, {correct, wrong, skipped}]) => {
    const answered = correct + wrong;
    const rate = answered ? 100 * correct / answered : null;
    const [className, signal] = answered === 0 ? ['limit', 'No answers yet']
      : answered < 3 ? ['limit', 'Too few answers']
      : rate >= 80 ? ['strong', 'Strength']
      : rate < 70 ? ['review', 'Needs review'] : ['limit', 'Developing'];
    const name = Object.hasOwn(scienceTopics, topic) ? scienceTopics[topic] : topic;
    return `<tr><th scope="row">${esc(name)}</th><td>${correct}</td><td>${wrong}</td>
      <td>${skipped}</td><td>${rate === null ? '—' : Math.round(rate) + '%'}</td>
      <td class="signal ${className}">${signal}</td></tr>`;
  });
  return `<div class="table-scroll"><table><thead><tr><th scope="col">Topic</th>
    <th scope="col">Correct</th><th scope="col">Wrong</th><th scope="col">Skipped</th>
    <th scope="col">Accuracy</th><th scope="col">Progress signal</th></tr></thead>
    <tbody>${rows.join('')}</tbody></table></div>
    <small>Uses the latest completed attempt per assignment. A topic needs at least 3 answers for a signal. Strength: 80% or higher. Needs review: below 70%.</small>`;
}

function render() {
  const host = $('#subjects');
  const previouslyOpen = new Set([...host.querySelectorAll('details[open]')].map(item => item.dataset.subject));
  const preserve = shownProfile === selected;
  shownProfile = selected;
  host.innerHTML = Object.entries(subjects[selected]).map(([subject, config], i) => {
    const summary = summarize(subject, config);
    const open = preserve ? previouslyOpen.has(subject) : i === 0;
    return `<details class="subject" data-subject="${subject}" ${open ? 'open' : ''}>
      <summary>${config.title}<span class="total">${summary.assignments}/${config.assignmentIds.length} assignments complete</span></summary>
      ${config.lessons ? `<p>${summary.lessons}/${config.lessons.length} lessons complete</p>` : ''}
      ${summary.started ? `<p>${summary.started} started and awaiting submission.</p>` : ''}
      ${summary.assignments ? '' : '<p>No new assignments have been submitted for this subject yet.</p>'}
      ${topicTable(summary.topics)}</details>`;
  }).join('');
}

async function refresh() {
  const request = ++revision;
  const profile = selected;
  try {
    if (lmsProgress.online && !viewRoles.includes(await lmsProgress.ready)) return;
    const result = await lmsProgress.load(profile);
    if (request !== revision) return;
    acts = result;
    render();
    $('#sync-status').textContent = lmsProgress.online
      ? 'Synced · ' + new Intl.DateTimeFormat('en-GB', {timeStyle: 'short', timeZone: 'Asia/Amman'}).format(new Date()) + ' Jordan'
      : 'Showing new activity from this browser. Cross-device sync is awaiting setup.';
  } catch {
    if (request !== revision) return;
    $('#sync-status').textContent = 'Unable to refresh progress. Check your connection or sign-in.';
  }
}

const viewRoles = sharedView ? ['parent', 'saif', 'sanad'] : ['parent'];
lmsProgress.guard(viewRoles);
if (sharedView) {
  document.title = 'Family progress | عمايرة LMS';
  $('h1').textContent = 'Family progress';
  lmsProgress.ready.then(role => {
    if (!['saif', 'sanad'].includes(role)) return;
    const link = document.createElement('a');
    link.href = role + '.html';
    link.textContent = 'Open my learning page';
    $('nav').append(link);
  }).catch(() => {});
}
for (const button of document.querySelectorAll('[data-learner]')) {
  button.setAttribute('aria-pressed', selected === button.dataset.learner);
  button.addEventListener('click', () => {
    if (selected === button.dataset.learner) return;
    selected = button.dataset.learner;
    for (const other of document.querySelectorAll('[data-learner]')) {
      other.setAttribute('aria-pressed', other === button);
    }
    $('#subjects').textContent = '';
    refresh();
  });
}
window.addEventListener('focus', refresh);
window.addEventListener('lmsprogress', refresh);
window.addEventListener('storage', event => {
  if (event.key?.startsWith('amyreh-progress-v1-')) refresh();
});
if (lmsProgress.online) setInterval(() => { if (!document.hidden) refresh(); }, 15000);
refresh();
