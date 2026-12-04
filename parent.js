'use strict';

const profiles = {saif: 'Saif', sanad: 'Sanad'};
const exams = {
  diag: 'Diagnostic Test',
  sim1: 'Simulation Test 1',
  sim2: 'Simulation Test 2',
  sim3: 'Simulation Test 3',
  adv1: 'Advanced Simulation 1',
  adv2: 'Advanced Simulation 2',
  monster1: 'The Monster Level 1',
  monster2: 'The Monster Level 2',
  monster3: 'The Monster Level 3',
  monster4: 'The Monster Level 4'
};
const domains = ['inquiry', 'bio', 'matter', 'physics', 'earth'];
const core = ['sim1', 'sim2', 'sim3'];
const journeys = {saif: 'saif.html', sanad: 'sanad-koala.html'};
const practiceExams = {
  saif: {
    saif1: 'Exam Tomorrow 1', saif2: 'Exam Tomorrow 2',
    saif3: 'Speed & Distance 1', saif4: 'Speed & Distance 2',
    saif5: 'General Science 1', saif6: 'General Science 2',
    saif7: 'General Science Challenge 1', saif8: 'General Science Challenge 2',
    language1: 'Science Language Practice 1', language2: 'Science Language Practice 2'
  },
  sanad: {sanad1: 'Exam Tomorrow 1', sanad2: 'Exam Tomorrow 2'}
};
const practiceKey = profile => profile + '-kso-practice-v1';
const trackedExams = profile => Object.fromEntries(Object.entries(exams).filter(([set]) =>
  profile === 'saif' || !['monster3', 'monster4'].includes(set)
));
const isMonster = set => set.startsWith('monster');
const banks = {};
const dates = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Amman'
});
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, mark =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[mark]
);
const liveKey = profile => profile + '-kso-study-v1';
const backupKey = profile => profile + '-kso-parent-v1';
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const fmt = value => Number.isInteger(value) ? String(value) : value.toFixed(1);
let selected = 'saif';

async function loadBank(profile) {
  const response = await fetch(journeys[profile]);
  if (!response.ok) throw new Error('Course unavailable');
  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const course = JSON.parse(page.getElementById('course-data').textContent);
  return new Map(course.questions.map(question => [question.id, question]));
}

function validAttempt(attempt, bank) {
  if (!record(attempt) || !Object.hasOwn(exams, attempt.set)
      || typeof attempt.id !== 'string' || !Number.isFinite(attempt.finished)
      || !Number.isFinite(attempt.duration) || attempt.duration < 0
      || Math.abs(attempt.finished) > 8.64e15 || !record(attempt.answers)
      || !Array.isArray(attempt.qids)) return false;
  const expected = isMonster(attempt.set) ? 10 : 25;
  return attempt.qids.length === expected && new Set(attempt.qids).size === expected
    && attempt.qids.every(id => bank.has(id) && (
      attempt.answers[id] === undefined
      || (Number.isInteger(attempt.answers[id]) && attempt.answers[id] >= 0 && attempt.answers[id] < 4)
    ));
}

function validPractice(attempt, profile) {
  return record(attempt) && Object.hasOwn(practiceExams[profile], attempt.set)
    && typeof attempt.id === 'string' && Number.isFinite(attempt.finished)
    && Math.abs(attempt.finished) <= 8.64e15 && Number.isFinite(attempt.duration)
    && attempt.duration >= 0 && Array.isArray(attempt.questions)
    && attempt.questions.length > 0 && attempt.questions.length <= 25
    && Array.isArray(attempt.answers) && attempt.answers.length === attempt.questions.length
    && attempt.questions.every((q, i) => record(q) && typeof q.stem === 'string'
      && typeof q.why === 'string' && Array.isArray(q.opts) && q.opts.length === 4
      && q.opts.every(option => typeof option === 'string')
      && [q.answer, attempt.answers[i]].every(choice => Number.isInteger(choice) && choice >= 0 && choice < 4));
}

function saved(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function combine(profile, sources) {
  const attempts = new Map();
  const done = new Set();
  const practice = new Map();
  for (const source of sources) {
    if (source?.version !== 1 || (source.profile ?? 'saif') !== profile) continue;
    for (const domain of domains) if (source.done?.[domain] === true) done.add(domain);
    for (const attempt of Array.isArray(source.practice) ? source.practice : []) {
      if (validPractice(attempt, profile)) practice.set(attempt.id, attempt);
    }
    if (!Array.isArray(source.attempts)) continue;
    for (const attempt of source.attempts) {
      if (validAttempt(attempt, banks[profile])) attempts.set(attempt.id, attempt);
    }
  }
  return {
    version: 1, profile, done: Object.fromEntries([...done].map(domain => [domain, true])),
    attempts: [...attempts.values()].sort((a, b) => a.finished - b.finished),
    practice: [...practice.values()].sort((a, b) => a.finished - b.finished)
  };
}

function progress(profile) {
  const live = saved(liveKey(profile));
  // The learner’s current state takes precedence when an imported attempt has the same ID.
  const localPractice = {version: 1, profile, practice: saved(practiceKey(profile))};
  const summary = combine(profile, [saved(backupKey(profile)), live, localPractice]);
  return {...summary, active: (live?.profile ?? 'saif') === profile ? live?.active : null};
}

function questions(attempt, bank) {
  return attempt.questions
    ?? attempt.qids.map(id => bank.get(id));
}

function answers(attempt) {
  return attempt.questions ? attempt.answers : attempt.qids.map(id => attempt.answers[id]);
}

function score(attempt, bank) {
  const items = questions(attempt, bank);
  const choices = answers(attempt);
  const correct = items.filter((question, i) => choices[i] === question.answer).length;
  return 100 * correct / items.length;
}

function overviewCard(profile) {
  const summary = progress(profile);
  const submitted = new Set(summary.attempts.map(attempt => attempt.set));
  const firsts = core.map(set => summary.attempts.find(attempt => attempt.set === set)).filter(Boolean);
  const final = firsts.length === core.length
    ? fmt(firsts.reduce((total, attempt) => total + score(attempt, banks[profile]), 0) / core.length) + '/100'
    : 'Pending';
  const monster = Object.keys(trackedExams(profile)).filter(isMonster);
  const extras = new Set(summary.practice.map(attempt => attempt.set));
  const active = Object.hasOwn(exams, summary.active?.set) ? exams[summary.active.set] : null;
  return `<article class="card"><h2>${profiles[profile]}</h2>
    <dl class="scores"><div><dt>Lessons</dt><dd>${Object.keys(summary.done).length}/5</dd></div>
    <div><dt>Study-hub exams</dt><dd>${submitted.size}/${Object.keys(trackedExams(profile)).length}</dd></div>
    <div><dt>Final score</dt><dd>${final}</dd></div></dl>
    <p><small>Final score uses the first attempts in Simulation Tests 1–3 (${firsts.length}/3 submitted).</small></p>
    <p><small>Monster Level: ${monster.filter(set => submitted.has(set)).length}/${monster.length} completed. Extra practice: ${extras.size}/${Object.keys(practiceExams[profile]).length} completed.${active ? ' In progress: ' + active + '.' : ''}</small></p>
    <a href="${journeys[profile]}">Open ${profiles[profile]}’s journey →</a></article>`;
}

function dataTable(visual) {
  if (!visual) return '';
  const headers = visual.headers ?? [visual.xLabel || 'Label', visual.unit || 'Value'];
  const rows = visual.rows ?? visual.labels.map((label, index) => [label, visual.values[index]]);
  return `<div class="chart"><table>${visual.title ? `<caption>${esc(visual.title)}</caption>` : ''}
    <thead><tr>${headers.map(header => `<th scope="col">${esc(header)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

function questionReview(question, answer, index) {
  const outcome = answer === question.answer ? 'correct' : answer === undefined ? 'unanswered' : 'wrong';
  const label = {correct: 'Correct', unanswered: 'Unanswered', wrong: 'Incorrect'}[outcome];
  const option = choice => 'ABCD'[choice] + '. ' + esc(question.opts[choice]);
  const choiceReason = outcome === 'wrong' && question.optionWhy?.[answer];
  return `<details class="question"><summary data-outcome="${outcome}">Question ${index + 1} · ${label}</summary>
    <p><b>${esc(question.stem)}</b></p>${dataTable(question.visual)}
    <p><b>Learner’s answer</b> · ${answer === undefined ? 'No answer' : option(answer)}</p>
    ${choiceReason ? `<p><b>Why this choice doesn’t fit</b> · ${esc(choiceReason)}</p>` : ''}
    <p><b>Correct answer</b> · ${option(question.answer)}</p>
    <p><b>Explanation</b> · ${esc(question.why)}</p>
  </details>`;
}

function testDetails() {
  const {attempts, practice, active} = progress(selected);
  const bank = banks[selected];
  const examList = {...trackedExams(selected), ...practiceExams[selected]};
  const histories = new Map(Object.keys(examList).map(set => [
    set, [...attempts, ...practice].filter(attempt => attempt.set === set)
  ]));
  $('#exams').innerHTML = Object.entries(examList).map(([set, title]) => {
    const history = histories.get(set);
    const last = history.at(-1);
    const status = last
      ? fmt(score(last, bank)) + '/100 latest · ' + history.length + (history.length === 1 ? ' attempt' : ' attempts')
      : active?.set === set ? 'In progress' : 'No submitted results';
    const category = Object.hasOwn(practiceExams[selected], set) ? ' <small>· Extra practice</small>' : '';
    return `<details class="exam" data-set="${set}">
      <summary>${title}${category}<span class="exam-score">${status}</span></summary>
      ${history.length ? history.map((attempt, index) => {
        const items = questions(attempt, bank);
        const choices = answers(attempt);
        const correct = items.filter((question, i) => choices[i] === question.answer).length;
        const unanswered = items.filter((_, i) => choices[i] === undefined).length;
        const time = Math.floor(attempt.duration / 60) + 'm ' + Math.floor(attempt.duration % 60) + 's';
        return `<details class="attempt"><summary>${index === 0 ? 'First attempt' : 'Retake ' + index} · ${fmt(score(attempt, bank))}/100</summary>
          <p class="muted">${dates.format(attempt.finished)} (Jordan) · ${time}${attempt.timedOut ? ' · Time expired' : ''}</p>
          <p>${correct} correct · ${items.length - correct - unanswered} incorrect · ${unanswered} unanswered</p>
          <div class="attempt-review"></div>
        </details>`;
      }).join('') : '<p class="muted">Feedback is available after the exam is submitted.</p>'}
    </details>`;
  }).join('');
  // Render question feedback only as attempts are opened.
  for (const exam of $('#exams').children) {
    const history = histories.get(exam.dataset.set);
    [...exam.querySelectorAll('.attempt')].forEach((section, index) => {
      section.addEventListener('toggle', () => {
        const review = section.querySelector('.attempt-review');
        if (!section.open || review.firstChild) return;
        const attempt = history[index];
        const choices = answers(attempt);
        review.innerHTML = questions(attempt, bank).map((question, i) =>
          questionReview(question, choices[i], i)
        ).join('');
      });
    });
  }
}

function render() {
  $('#overview').innerHTML = Object.keys(profiles).map(overviewCard).join('');
  for (const button of document.querySelectorAll('[data-learner]')) {
    button.setAttribute('aria-pressed', button.dataset.learner === selected);
  }
  $('#download').textContent = 'Download ' + profiles[selected] + '’s backup';
  testDetails();
}

async function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;
  const notice = $('#notice');
  try {
    if (file.size > 8 * 1024 * 1024) throw new Error('Choose a progress file under 8 MB.');
    const source = JSON.parse(await file.text());
    const profile = source?.profile ?? 'saif';
    if (!Object.hasOwn(profiles, profile) || source?.version !== 1
        || !record(source.done) || !Array.isArray(source.attempts)
        || !source.attempts.every(attempt => validAttempt(attempt, banks[profile]))
        || (source.practice !== undefined && (!Array.isArray(source.practice)
          || !source.practice.every(attempt => validPractice(attempt, profile))))) {
      throw new Error('Choose a valid Saif or Sanad progress backup.');
    }
    const merged = combine(profile, [saved(backupKey(profile)), source]);
    localStorage.setItem(backupKey(profile), JSON.stringify(merged));
    selected = profile;
    render();
    notice.textContent = profiles[profile] + '’s backup was added to this dashboard.';
  } catch (error) {
    notice.textContent = error instanceof SyntaxError ? 'Choose a valid JSON progress backup.'
      : error instanceof DOMException ? 'This browser could not save the backup.' : error.message;
  } finally {
    event.target.value = '';
  }
}

function downloadBackup() {
  const {active, ...summary} = progress(selected);
  const blob = new Blob([JSON.stringify(summary)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = profiles[selected] + '_Koala_Parent_Progress.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function start() {
  try {
    await Promise.all(Object.keys(profiles).map(async profile => {
      banks[profile] = await loadBank(profile);
    }));
    render();
    $('#download').disabled = false;
    $('#download').addEventListener('click', downloadBackup);
    $('#backup').disabled = false;
    $('#backup').addEventListener('change', importBackup);
    for (const button of document.querySelectorAll('[data-learner]')) {
      button.addEventListener('click', () => {
        selected = button.dataset.learner;
        render();
      });
    }
    window.addEventListener('storage', event => {
      if (event.key === null || Object.keys(profiles).some(profile =>
        event.key === liveKey(profile) || event.key === backupKey(profile) || event.key === practiceKey(profile)
      )) render();
    });
  } catch {
    $('#overview').innerHTML = '<p>Results couldn’t load. Reload the dashboard to try again.</p>';
  }
}

start();
