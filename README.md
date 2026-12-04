# عمايرة LMS

Open the GitHub Pages homepage and choose Saif, Sanad, or Parent.

| Page | Level | Contents |
| --- | --- | --- |
| `saif.html` | Grades 5–6, KSO C | Existing study hub: 46 learning cards, 210 original questions |
| `sanad-koala.html` | Grades 7–8, KSO D | Sanad’s Koala Science study hub |
| `parent.html` | Parent | Learner progress by subject, completed assignments and topic-level answer counts |

Both hubs include a diagnostic test, seven study days, an exam-day checklist, three core and two advanced timed 25-question simulations, and timed Monster Level challenges (four for Saif and two for Sanad, 10 questions and 20 minutes each), a mistake notebook, readiness criteria and progress export/import. The three core simulations still determine simulation scores for My Readiness. Monster Level completion is tracked alongside that score. Worked review is available after submission. All content is in English.

## Publishing

GitHub Pages uses the `main` branch and `/ (root)`. `index.html` is the learner selector. No build tools or external scripts are required.

## Progress compatibility

Saif keeps the existing browser storage key, so progress from the previous homepage remains available on `saif.html` at the same origin. Sanad uses a separate key. Backup files carry a learner profile; a backup for the other learner is rejected. Legacy unlabelled Saif backups remain supported by Saif’s page.

The learner study hubs retain their own browser history. Parent tracks newly completed activities and does not import the previous practice files. Topic summaries use the latest completed attempt per assignment, count unanswered questions separately, and show a strength or review signal after at least three graded answers.

### Shared Family progress

Use a dedicated Supabase project. Run `supabase/family-progress.sql` once, provision the three accounts in Supabase Auth using email/password, and assign each account's Auth UUID to its role in `public.family_lms_access` (`saif`, `sanad`, or `parent`). Disable public sign-ups for the project. Set the project URL and public browser API keys in `progress-config.js`. The family invitation page uses the public anon token for Edge gateway verification. The service-role key stays in the Edge environment. Apply `supabase/family-invites.sql` and deploy `supabase/functions/family-signup` for one-time learner invitations. Store only their SHA-256 hashes in the private schema, and pass the random 32-byte tokens in the invitation URL fragment. Invitations expire after seven days. Signed-in family members can review both learners' progress. Each learner account can submit activity for its own profile. Until configuration is provided, Parent shows only new activity from this browser.

## Research and scope

Sanad’s course maps all 50 questions from the two supplied Level D papers and includes verified educational references from Koala, ACARA, ACS, NASA, NHGRI and USGS. References and the source comparison are available in **Sources & Settings**. Questions in the hub are newly written; original copyrighted papers are not republished.

The site is independent preparation, not an official Koala exam or a guarantee of rank. Answers are present in client-side study material; this is not a secure examination platform.
