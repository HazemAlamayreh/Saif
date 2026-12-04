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
    const subject = set.startsWith('language') ? 'science-language' : 'science';
    const topic = subject === 'science-language' ? 'Understanding question wording'
      : ['saif3', 'saif4'].includes(set) ? 'Speed and distance' : 'Mixed science practice';
    window.lmsProgress.record(profile, 'assignment', subject, set,
      questions.map((question, i) => ({
        topic,
        question: question.q,
        response: question.o?.[choices[i]] ?? 'No answer',
        expected: question.o?.[question.a] ?? String(question.a),
        status: choices[i] === question.a ? 'Correct' : 'Incorrect',
        questionType: 'Multiple choice',
        correct: choices[i] === question.a,
        explanation: question.e
      })));
    return true;
  } catch {
    return false;
  }
}
