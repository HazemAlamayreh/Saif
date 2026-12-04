'use strict';

// Only results from a completed run are written, and only in this browser.
function saveKoalaPractice(profile, set, started, questions, choices) {
  if (!started || choices.length !== questions.length) return true;
  try {
    const key = profile + '-kso-practice-v1';
    // A result has a stable identity for this run, including if the result is opened twice.
    const finished = Date.now();
    const id = set + '-' + started;
    const history = JSON.parse(localStorage.getItem(key) || '[]');
    if (history.some(attempt => attempt.id === id)) return true;
    history.push({
      id, set, finished, duration: Math.max(0, Math.floor((finished - started) / 1000)),
      questions: questions.map(({q, o, a, e}) => ({stem: q, opts: o, answer: a, why: e})),
      answers: choices
    });
    localStorage.setItem(key, JSON.stringify(history));
    return true;
  } catch {
    return false;
  }
}
