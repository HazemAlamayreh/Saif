# عمايرة LMS — Standard Lesson & Assessment Structure

This file documents the required structure for every new subject, lesson, quiz, and exam added to the learning platform.

## 1. Student navigation

- Each learner landing page groups assigned activities into subject cards.
- Each subject card displays the number of assigned activities, average progress, completed count, and activities still in progress.
- Opening a subject shows one card per assigned lesson or assessment, with its title, short description, progress percentage, questions answered, and status.
- A lesson that has a reading stage is complete only when the learner has both marked the reading stage and submitted the questions.
- An assessment without a reading stage is complete only after it has been submitted.
- An activity may reach 99% while all questions have been answered, but it must not display 100% until it is submitted.

## 2. Parent / Admin overview

For the selected learner, the dashboard shows:
- Number of assigned activities, completed activities, and activities not yet complete.
- Total questions answered, auto-marked correct answers, and questions still incorrect at submission.
- First-attempt accuracy percentage and number of questions missed on the first attempt.
- A progress table with one row per assigned lesson or assessment.
- A review section showing first answers, latest answers, correct answers, explanations, and whether an initial error was corrected on retry.

Written-response questions that are not automatically marked count as answered but are excluded from correct / incorrect and first-attempt accuracy calculations.

## 3. Data standard for every question

Every saved question object should include:
- `question`: question text.
- `response`: learner's latest response.
- `expected`: expected answer or marking guidance.
- `correct`: `true`, `false`, or `null` when it is not auto-marked.
- `firstAttemptCorrect`: first-attempt result when auto-marked.
- `firstResponse`: learner's first response.
- `attemptCount`: number of attempts.
- `explanation`: explanation or model-answer guidance.

Use `lmsProgress.record(profile, 'assignment', subject, activity, questionResults, completed, totalQuestions)` for both progress updates and final submission. Pass the full latest question set, not just incorrect answers. The progress service appends a summary record to the answers array; dashboard code recognises it separately from question objects.

For a reading stage, record:
`lmsProgress.record(profile, 'lesson_read', subject, lessonId, [], true, 0)`.

## 4. Register every new assigned activity

Add each new assigned lesson, quiz, or exam to `lms-catalog.js` under `saif` or `sanad`. Include:
- `subject`: stable subject key, e.g. `science` or `math`.
- `course`: subject label shown on the learner page.
- `url`: subject learning page.
- `activity`: stable activity identifier used in progress records.
- `read`: lesson ID when a reading stage exists; otherwise `null`.
- `title`: title shown in the Admin progress table.

For a new subject, its first catalog item must include the subject-page `url`. Additional lessons in that same subject use the same course name and subject-page route.

## 5. Reporting and data integrity

- Keep activity identifiers stable after publishing; do not rename an activity once learners have started it.
- Do not delete old progress rows to change a dashboard display.
- Older records that contain only incorrect answers cannot provide complete historical totals or first-attempt accuracy. They remain visible as legacy data where applicable.
- Parent review should distinguish current wrong answers from answers that were initially wrong but were later corrected.

## 6. Mandatory full synchronization — all learners and all assessments

This is a standing, non-optional requirement for every new or modified lesson, quiz, practice activity, simulation, and exam for both Sanad and Saif.

- Every activity must use the shared `lmsProgress` service and the learner's correct profile (`sanad` or `saif`). Never implement a separate local-only progress store for an assessment.
- Save progress automatically as the learner answers or changes an answer, not only when the learner presses the final Submit button. Also save on submission and when an answer is corrected or retried.
- Every progress update must send the complete current question set for that activity, not only the last answer or incorrect answers. Preserve the stable activity identifier across revisions.
- Each question record must retain, wherever applicable: question text, selected/written response, first response, latest response, expected answer or marking guidance, correctness or manual-review status, first-attempt correctness, attempt count, explanation/feedback, and any relevant question metadata.
- Include activity-level information needed for reporting: learner profile, subject, activity identifier, completion/submission status, total question count, answered count, score/accuracy where applicable, and timestamp. Keep written responses for parent review even when they cannot be auto-marked.
- Use the shared pending-sync queue and retry behavior in `progress.js`. Show a clear saved/synced/pending/error status to the learner. Never tell the learner or parent that data is synced until Supabase confirms the write.
- Parent/Admin must be able to retrieve and review the full saved response history for both learners, including correct answers, incorrect answers, retries, and written answers. Dashboard filters and summaries must not discard the underlying response records.
- Before publishing any new or modified assessment, verify that its subject is permitted by the database constraints, that its activity identifier is registered in `lms-catalog.js`, and that its records appear in the Parent/Admin dashboard after a real test submission.
- When introducing a new subject key, update the database constraint and all relevant catalog/dashboard mappings in the same change. Do not leave a subject that saves locally but is rejected by Supabase.
- Do not clear browser storage, pending queues, or historical progress as part of routine fixes. Preserve unsynced data and retry it after fixing the underlying issue.

