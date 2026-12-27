# StudyTracker

**Plan your studies, focus on one task at a time, and understand where your study time goes.**

StudyTracker is a free, local-first study planner and time tracker for Ubuntu/Linux. Organize courses, break assignments into independently trackable exercises, plan your day and week, record real focus time and reflect on what you learned — all in one browser-based workspace.

No subscription, database server or Python packages required. Your study records stay in local JSON files, optionally in your private Polybox or Nextcloud folder.

[Deutsch](README.de.md) · [Quick start](#quick-start) · [Features](#features-at-a-glance) · [AI workflows](#ai-assisted-workflows) · [Data and privacy](#data-and-privacy) · [Documentation](#documentation)

![StudyTracker dashboard in English dark mode, showing focus timer, weekly progress and study charts](docs/screenshots/11-Timer-Dark.png)

*Overview with an active timer, weekly progress and subject breakdown. The screenshots in this README are existing demonstration captures with primarily English interface labels; they show earlier releases, and some sample task names or untranslated strings are German. The descriptions below cover the current main-branch features, including newer views not pictured.*

## Quick start

**Requirements:** Ubuntu or another Linux distribution, Python 3.10+, Git (to clone the repository) and a modern browser.

```bash
git clone https://github.com/Saxermi/study_tracker.git
cd study_tracker
chmod +x start.sh
./start.sh
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765) if the browser does not open automatically. Create your first local administrator account with a password of at least 10 characters. Switch the UI language using the language button in the top bar (EN switches to English; DE switches to German).

**Your first study session:**

1. Open **Subjects & goals** and create a subject, such as Linear Algebra.
2. Open **Kanban board**, create an assignment and optionally add individual exercises as subtasks.
3. Mark the tasks you want to tackle **For today**. On **Today**, optionally choose up to three priorities and enter your available time.
4. Click **Start** on a task, study, and use the timer's break and pause controls as needed.
5. Save the session or finish the task and save. Optionally rate your exercise and inspect your progress in **Insights**.

Optional launch settings:

```bash
./start.sh --port 8766
./start.sh --no-browser

# Keep personal data outside the source checkout:
STUDYTRACKER_DATA_DIR="$HOME/Nextcloud/private-study-data" ./start.sh
```

## Features at a glance

| Workspace | What you can do |
| --- | --- |
| **Overview** | Check today's focus time, weekly goal, recent sessions and study-time charts. |
| **Today** | Pin individual tasks, pick a daily Top 3, compare estimates with available minutes and record a weekly reflection. |
| **Week** | Plan study time per subject, choose weekly outcomes, assign tasks to days, schedule recurring lectures and confirm attendance. |
| **Kanban board** | Manage assignments and standalone subtasks, deadlines, priorities, tags, estimates and completed work. |
| **Focus Mode** | Work in a quiet overlay, track breaks, leave a resume note and optionally finish a task with feedback. |
| **Study history** | Review, add, edit or delete sessions and inspect recorded breaks. |
| **Insights** | Compare estimates with actual time, explore categories and hourly heatmaps, and review recurring exercise difficulties. |
| **Accomplishments** | Review completed outcomes without counting a finished assignment and its children as separate accomplishments. |
| **Subjects & goals** | Organize semesters and subjects, pick colors and set optional weekly study targets. |
| **Settings** | Customize language, theme, tags, focus behavior, accounts, imports, exports and password protection. |

## 1. Organize assignments and courses

### Subjects, semesters and goals

Create a subject for each course, assign a color and optionally group it under a semester. Set a global weekly focus-time target, individual subject targets, both or neither. There is no required study quota. Use reusable tags to organize assignments, such as Lecture, Exercises or Revision.

### Kanban and independent subtasks

![English Kanban interface in dark mode showing assignments and individual exercise cards](docs/screenshots/10-Kanban-Dark.png)

*Earlier demo: parent and child cards can be worked on independently.*

Tasks move through **Planned → In progress → Done**. Drag cards between columns or use their controls. Each task supports a subject, description, priority, due date, tags, optional duration estimate and a short **next action** (what to physically do next).

For an assignment with parts A–D, create one parent task and use **+ Subtask** to create four independent cards. Each child can have its own estimate, timer and Today selection. You can work on B without starting A, and the parent displays overall progress.

Completion stays consistent:

- Finishing every child automatically finishes its parent; finishing the parent explicitly finishes all children.
- Reopening a parent resets its children to Planned; reopening one child reopens the parent without undoing the other completed children.
- Deleting a parent detaches its children rather than deleting them. Only one level of subtasks is supported, within the same subject.

Time recorded directly on a parent and on its children is rolled up without double counting. If a parent has no estimate, its children's estimates are combined only if all children have estimates.

### Completed-task archive

Completed cards move out of the active board after 48 hours. Search the archive or filter by subject and completion period (10 days, 30 days or all time). Reopen an archived task to continue working on it. Archiving changes visibility, not the stored task, reviews or session history.

## 2. Plan your day and week

### Today: a shortlist, not another backlog

Mark a task **For today** on Kanban to include it in Today. Pin a parent to include its group, or select just the individual parts you want to work on. Unfinished pins remain visible across midnight until removed. Completed work appears in a collapsed recently completed section for 24 hours. Daily focus totals still reset at local midnight.

Three optional planning tools help you turn that shortlist into a realistic day:

- **Daily Top 3:** select up to three unfinished, already-pinned tasks (including inherited subtasks). Priorities belong to the current date and do not automatically carry over; pins are separate.
- **Time budget:** enter how many minutes you have available. StudyTracker compares the selected priorities with your available time, flags overbooking and lists missing estimates rather than treating them as zero. Parent/child estimates are not counted twice.
- **Next action:** give a task a concrete starting point, such as “write the first constraint” rather than “do the exercise”.

### Week: plan outcomes and recurring lectures

The optional **Week** page provides a Monday–Sunday plan. Choose up to three desired weekly outcomes, then assign open tasks to individual days. Weekly scheduling does not change Kanban status or automatically pin tasks to Today.

For the selected week, you can set a **time budget per subject** in hours, even without assigning tasks. For example, if you plan four hours for mathematics and spend 90 minutes working on an unfinished problem, those 90 minutes count toward your budget. Breaks are excluded. **Today** shows progress for the current week.

Add a recurring lecture once with its course, weekday, start/end time, first date, optional end date and timezone. Its occurrences appear in the weekly timetable. After an occurrence ends, the app can ask whether you attended, missed it or were excused. Attendance is never inferred from a calendar entry; prompts are shown inside StudyTracker, not via operating-system notifications.

At the end of the week, use the **Weekly review** on Today to note what worked, what got in the way and one adjustment for next week, optionally with an if-then plan.

See [Productivity workflow](docs/PRODUCTIVITY.md) and [the research behind the design](docs/PSYCHOLOGY.md). All these planning tools are optional.

## 3. Focus, take breaks and resume work

Start a timer from a task or from Overview. Choose a subject, optionally a task, and a primary study category. You can also track a free study session without a task.

![English dashboard showing a break in progress](docs/screenshots/13-Break-Dark.png)

*Earlier demo: a break has its own timer and is excluded from study totals.*

**Focus Mode** opens a task-focused overlay when a timer starts by default; this can be disabled in Settings. It shows your current task and next action and gives access to pause, resume and break controls. Closing the overlay does not stop the timer.

When interrupted, leave a **resume note**, for example “restart from equation 4”. The note stays attached to the task for the next session.

At the end of a session, choose:

- **Save session only:** record focus time without completing the assignment.
- **Finish task + save:** record the session and complete the linked task; optionally save or skip a personal exercise assessment before seeing a next-task suggestion. Starting that suggestion always requires your choice.
- **Discard:** discard unsaved time after confirmation.

Pauses and breaks do not inflate focus totals. Each session has at most one primary study category, so time is counted once in category statistics even when a task has multiple tags.

### Study history

![English study history listing focus and break durations](docs/screenshots/14-History-Dark.png)

*Earlier demo: session dates, subjects and recorded durations.*

Forgot to start the timer? Add a session manually. Study history lets you review, edit or delete individual sessions, filter by subject/date and inspect saved break times.

## 4. Understand your progress

**Overview** shows today's recorded and running focus time, the current weekly goal, recent sessions, study rhythm and time by subject. The weekly goal and subject chart default to the same current-week period; break time is separate.

**Insights** lets you examine study habits rather than just collecting hours:

| Analysis | How to use it |
| --- | --- |
| Time by subject | Identify which courses received your attention. |
| Time by category | Compare lectures, exercises, videos and custom study methods; uncategorized time is shown separately. |
| Estimated vs. actual | See how long completed tasks really took and improve future estimates. Missing estimates are not treated as zero. |
| Estimating accuracy | Follow cumulative differences between estimates and recorded focus time. |
| Time-of-day heatmap | Find your actual study rhythm with recent-hour and weekly views. |
| Feedback insights | Review recurring issues, skill gaps and suggested next actions from saved Self or GPT assessments. |

![English Insights interface with study categories and a weekly time-of-day heatmap](docs/screenshots/v4/10-Heatmap-English-Dark.png)

*Earlier demo: cumulative weekly focus pattern and category totals. The heatmap has four modes: last 24 hours, last 48 hours, typical week (average across weeks with recorded focus) and weekly pattern (total).*

New timer sessions preserve exact focus intervals, allowing hours, pauses and midnight boundaries to be allocated correctly in the browser's local timezone. Older sessions without those intervals may only have approximate hourly placement; the heatmap indicates this limitation. Chart tooltips can be inspected with a mouse or keyboard.

### Accomplishments

See what you finished this week, during the last 30 days or across all time. User-chosen weekly outcomes appear first. A completed parent and its completed children are not counted as separate outcomes when both are present in the selected period.

A lighthearted comparison expresses your recorded focus time in equivalents of the approximately 9 h 18 min theatrical Lord of the Rings trilogy. It excludes breaks and has no effect on your statistics. No XP, streaks or productivity scores are assigned.

## 5. Reflect on exercises

Time invested and learning quality are different things. Use **Rate** on a task in Kanban, Today or the archive, or optionally review it after finishing it in Focus Mode.

Each task can store two **independent, optional** assessments: your own rating and a ChatGPT-suggested rating. They are not an attempt history.

| Assessment field | What it tells you |
| --- | --- |
| Difficulty (1–5) | How challenging the exercise was. |
| Outcome | Correct, partially correct or incorrect. |
| Issues (up to 3) | Concept, approach, calculation, implementation, instructions, carelessness, time or verification. |
| Total help (0–5) | How much assistance you needed from all sources. |
| ChatGPT help (0–5) | How much of that assistance came from ChatGPT. |
| Strength and weakness | A short, concrete positive observation and a difficulty. |
| Skill gap and next action | What to practice next and a specific way to practice it. |
| ChatGPT interventions | Up to three types of help, such as a hint, guiding questions, debugging or a full solution. |

All fields can be left empty. Zero help means **no help**, while an empty value means **not assessed**. If both help scores are present, ChatGPT help cannot exceed total help.

### AI-assisted workflows

#### Get a second assessment from ChatGPT

1. In the rating dialog, enter your own assessment if desired.
2. Copy the generated assessment prompt into ChatGPT, together with the exercise, your solution and relevant conversation.
3. Paste the returned JSON into the separate GPT section, inspect the preview and save it. The saved-state display distinguishes persisted feedback from unsaved suggestions.
4. Optionally copy individual GPT fields into your own rating with **Use GPT**. Your personal assessment is never automatically overwritten.

The prompt asks for evidence across all observable exercise parts, averages observed per-part help and distinguishes guided reasoning (3/5) from a near-complete supplied solution (5/5). Unsupported observations should remain empty, not be invented. GPT feedback is a suggestion, not a verified grade.

For the exact JSON fields and constraints, see [Exercise reviews](docs/EXERCISE_REVIEW.md) and [the assessment prompt](prompts/exercise-review.md).

#### Turn emails, exercise sheets and notes into tasks

Use **Import tasks** on Kanban or the import assistant in Settings. Select an existing subject and, optionally, an existing parent assignment. StudyTracker generates English or German Markdown instructions with the correct subject and parent IDs.

Choose one of seven source types: email, ChatGPT task breakdown, exercise sheet/PDF, lecture notes/slides, course-platform announcement, syllabus/semester plan or personal notes.

Copy or download the instructions, provide them and the relevant source material to an authorized AI assistant, then import its JSON output. The resulting tasks enter the Planned column as separate cards. A new parent and its children can be imported together.

Example (replace the placeholder with the real ID supplied by your import assistant):

```json
{
  "format": "studytracker.tasks.v1",
  "batch_id": "example-sheet-4",
  "tasks": [
    {
      "external_id": "sheet4",
      "subject_id": "YOUR_EXISTING_SUBJECT_ID",
      "title": "Exercise sheet 4"
    },
    {
      "external_id": "sheet4:B",
      "parent_external_id": "sheet4",
      "subject_id": "YOUR_EXISTING_SUBJECT_ID",
      "title": "Solve part B",
      "planned_minutes": 40
    }
  ]
}
```

Save only the JSON contents (without Markdown fences). Imports accept 1–150 tasks per file, up to 1 MiB. Stable batch and external IDs prevent duplicate tasks on retries; invalid batches are rejected atomically. Existing parent IDs and new parent external IDs are alternative ways to link children, not fields to combine.

You can also put a completed JSON file into `data/inbox/<username>/` while the app runs, or use:

```bash
python3 scripts/add_tasks.py --user alex --file ~/Downloads/tasks.json
```

Successful inbox files move to `processed/`; rejected files move to `rejected/` with an explanation. See [Import guide](docs/IMPORT.md), [schema](schemas/tasks-import.schema.json), [example](examples/targeted-task-import.json) and [agent contract](AGENTS.md).

**AI is entirely optional.** StudyTracker does not contact ChatGPT, retrieve emails, access course platforms or execute instructions from imported JSON. Sending course material to an external assistant is your separate choice.

## Data and privacy

![English Settings interface with export, backup and import panels](docs/screenshots/09-Settings-English.png)

*Earlier demo: account and data management. The current Settings page also includes the newer import assistant, focus preferences and password protection.*

StudyTracker runs a Python standard-library HTTP server bound to localhost (`127.0.0.1`) and a vanilla JavaScript frontend. Each local account has a separate profile, study history, task data, timer and settings. The first account is an administrator and can create other users.

- **Account protection:** passwords use salted PBKDF2 hashes. Accounts are password-protected by default. A signed-in user can explicitly disable their own password protection after verifying the current password; re-enable it with a new password (10–150 characters), which revokes other sessions. Passwordless access lets anyone who can reach the local app open that account.
- **Local files:** profile JSON is not encrypted. Protect your computer, sync folder and backups. Do not expose the server to untrusted networks.
- **Portability:** export a full profile as JSON or tasks and sessions as CSV (UTF-8 BOM, semicolon-separated, suitable for LibreOffice). JSON restore replaces the current profile, so export a backup first.
- **Automatic backups:** up to 30 daily backups per profile in `~/.local/share/studytracker/backups/` by default. Override with `STUDYTRACKER_BACKUP_DIR`.
- **Polybox/Nextcloud:** sync files rather than the running application. Never run two server instances writing to the same synchronized profile simultaneously.

Default private storage (excluded by Git):

```text
data/
├── accounts.json
├── profiles/<user-id>.json
└── inbox/<username>/
    ├── processed/
    └── rejected/
```

Keep this directory out of Git. Verify with `git check-ignore -v data/accounts.json` and `git ls-files data/` (the latter should print nothing).

### Lightweight operation

The browser uses revision-based polling, visibility-aware timers, indexed lookups and lazy rendering of the archive to reduce unnecessary background work. Idle and active inbox scans use different intervals. Large histories still require full JSON serialization on profile writes. See [Performance](docs/PERFORMANCE.md) for synthetic benchmarks and the local size audit (`python3 scripts/memory_audit.py`).

## Screenshots

The inline screenshots show existing English-mode demonstration profiles, not private student data. They predate the newest planning, feedback and import features, and some strings are still German. The full historical [screenshot gallery](docs/screenshots/) also contains German examples.

Additional views: [category insights](docs/screenshots/v4/05-Insights-Dark-English.png) · [responsive mobile layout](docs/screenshots/v4/06-Mobile-Dark.png) · [chart tooltip](docs/screenshots/v4/07-Tooltip-Dark.png).

English and German UI and light/dark themes are independent preferences. The application supports smaller browser widths but is not a native mobile app.

## Updating and troubleshooting

Back up your profile and accounts before updating. From an existing checkout on the main branch:

```bash
git pull --ff-only
./start.sh
```

Stop any existing instance before restarting; refresh the browser with Ctrl+Shift+R if old controls remain. Do not delete or overwrite your private data directory.

| Problem | What to check |
| --- | --- |
| Server does not start | Python 3.10+, permissions and port 8765; try `./start.sh --port 8766`. |
| Import rejected | Validate JSON, remove Markdown fences, use real subject/parent IDs and read the error. |
| GPT feedback missing | Paste actual JSON, save the GPT assessment and reopen it to confirm persistence. |
| Today priorities missing | Pin unfinished tasks first; daily priorities reset by date, while unfinished Today pins carry over. |
| Sync conflicts | Stop concurrent writers, preserve both copies and recover from a verified backup. |

## Development and tests

No package installation is required to run the app. Node.js is needed only for JavaScript tests.

```bash
python3 -m unittest discover -s tests -v
python3 -m py_compile server.py scripts/add_tasks.py
for file in static/*.js; do node --check "$file" || exit 1; done
TZ=Europe/Zurich node --test tests/*.cjs
```

See the [GitHub Actions test workflow](.github/workflows/tests.yml). Tests cover the server, HTTP endpoints, import validation, reviews, time analysis and planning logic.

## Documentation

| Guide | Contents |
| --- | --- |
| [Productivity](docs/PRODUCTIVITY.md) · [Psychology](docs/PSYCHOLOGY.md) | Planning, focus, lecture attendance and evidence limitations |
| [Import guide](docs/IMPORT.md) · [Agent instructions](AGENTS.md) | Valid task JSON and AI-agent workflow |
| [Exercise reviews](docs/EXERCISE_REVIEW.md) | Feedback fields, validation and persistence |
| [API](docs/API.md) | Local HTTP endpoints and data model |
| [Performance](docs/PERFORMANCE.md) | Background activity, benchmarks and audit tools |
| [Changelog](CHANGELOG.md) | Changes across releases |
| [German README](README.de.md) · [German agent instructions](AGENTS.de.md) | German-language documentation |

**Scope and limitations:** No built-in email reader, autonomous cloud AI, native mobile application, or spaced-repetition engine. Planning tools are optional, and time tracked is not a validated measure of learning quality. The app is intended for local, single-writer use.

Contributions are welcome via [issues](https://github.com/Saxermi/study_tracker/issues) and pull requests. Licensed under the [MIT License](LICENSE).

### Exam prep and appearance

Select **Settings → Design** to switch between Folio, Modern and Legacy. Folio is the default for browsers without a saved preference. It places navigation above the workspace on desktop, stacks board columns on phones and keeps subject colors as narrow bars next to their labels. The choice is stored in this browser, independently of language, account data and light/dark mode.

The **Exam mode** switch beside the language control changes the workspace for this account and browser. Exam prep remains available in either mode. Today follows the wall note, Week shows manually chosen notes, and Kanban groups active main exercises by open, today and practiced. Timer starts and manual sessions inherit the current mode. Switching while a timer runs leaves it in the original mode. Old records count as semester time. The subject-hours panel has its own all-time, week and day filters and can include both modes.

In **Exam prep → Import or practice again**, use a standard single-subject studytracker.tasks.v1 file. The target exam supplies the subject ID if omitted. Batch and external IDs are scoped to this exam. Existing solved work can be reopened for practice individually, by source sheet or all at once. Exam imports stay out of the semester board. Settings imports and watched-folder imports continue to target the semester.

In **Exam prep** add an exam or project deadline for a subject. Select individual open tasks or choose **Solved → Practice again**, including archived completed tasks. **Selected** is your practice list. **Errors & help** uses the latest available assessment per source for each problem. Choose Self or GPT to see partial or incorrect outcomes, issues, skill gaps and help ratings of at least 3/5. An unassessed attempt does not clear earlier evidence.

Use **Log attempt** to save an optional assessment with the existing copy/paste prompt. Saving advances the practice count, even for a partial answer. **Retry** puts it back in the remaining count. Deselecting keeps prior attempts. Board completion, original ratings, sessions and parent status stay unchanged. Deleting the underlying task also removes its exam links and attempts. Full JSON backups include exams and attempts. Full backups and exports are not limited to the current workspace.

**Copy GPT prompt** in the exam import panel includes the selected subject ID. For example, a task may include `"title": "NumCSE 7.4.3", "source_week": "Week 4"` if the material explicitly names Week 4. Omit the field when unknown. The wall uses this label before legacy tags or title prefixes. **Assign weeks** overrides it, and **Source** restores the original. A possible match is a same-subject hint based on a normalized title or compound exercise number. Only scoped import IDs suppress duplicates. Use **Retry** to reopen a practiced item without losing its assessments.

**My time** edits the shared daily capacity and weekly subject budget. Pick a day to choose the week. Save each field separately and clear it to remove a limit. No sessions are scheduled. Exams stay visible through their local deadline, then appear in **Archive**. Edit the date there to bring one back.

Optional browser regression check with Python Playwright and Chromium installed: run `python tests/browser_exams.py`. The test starts a separate local instance with temporary profile and backup folders.

### Study wall (Lernwand)

Open **Exam prep → Study wall**. **All subjects** shows selected exercises from every active exam or deadline. Each subject uses its name and a soft version of its existing color. A subject without an active deadline has an **Add deadline** shortcut. Ordinary board tasks are never added automatically.

**Fit all** measures the current sheets and daily note again when the viewport or selection changes. Use the slider or −/+ for manual zoom (1–160%). Select a sheet title to return to that sheet at 100%. The zoom setting survives reloads in the same tab for the same account. Browser zoom stays independent.

**Select exercises** starts a temporary selection. Tap whole rows across sheets and filters, choose today, tomorrow or a date, then **Save selection** to append new entries in click order in one request. Blue outlines distinguish the draft from green practice marks. Cancel or reload discards the draft.

**Progress** summarizes current practice by subject and source sheet within the active filter. Each main exercise counts once per exam. Reopened exercises count as open and keep their attempt history.

The daily note combines the existing notes for the chosen day. Every reference identifies both an exam and a main exercise. If two exams use the same exercise, their attempts stay independent. Filtering by exam narrows both the sheets and the daily note while preserving other entries. Past exams disappear from both views but keep their notes and attempts in the archive. Full JSON backups also store the cross-subject order. Switch exams with the dropdown. **Exercise list** takes you back to detailed assessments and task selection.

- The wall groups linked parts under their main exercise. A sheet header such as “Blatt 3” with explicitly numbered “Aufgabe 1” and “Aufgabe 2” children is a container. Free-standing titles are not automatically linked as parts. Use the regular parent field for parts a/b/c.
- Explicit labels at the start of an exercise tag or title, such as “Blatt 3”, “Week 5” or “Exercise sheet 7”, supply the grouping. No planner, deadline or activity dates are used. **Assign weeks** lets you set any short label, save an empty label for **Unassigned**, or return to the source label. Overrides apply only to this exam.
- Pick **Today** or **Tomorrow** at any time. Use + on any sheet, then the arrows or minus on the daily note. Each date holds ordered references. You can bring over individual open rows from the preceding day. **Surprise me** suggests one open exercise outside the note. Only pressing + adds it.
- Tap an exercise title or press Enter/Space to record an unrated exam attempt for each still-open selected member of that row. This leaves the board, session history and previous ratings alone. A check reopens the row for practice. The green stroke clears on both notes. A return arrow indicates previous practice. Individual parts and detailed assessments remain available in the exercise list.
- Full JSON backups preserve the day references, manual grouping and existing exam attempt history. Older profiles require no conversion. The wall is derived at display time. No second completion history is stored.

The handwritten typeface is Kalam Latin 400 from @fontsource/kalam 6.0.0, served locally under the [SIL Open Font License](static/Kalam-OFL.txt).
