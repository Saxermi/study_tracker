# StudyTracker

**A local-first workspace for the semester and exam season.**

StudyTracker is a free, local-first study planner and time tracker that runs in a browser with a local Python server. Organize courses, break assignments into independently trackable exercises, plan your day and week, record real focus time and reflect on what you learned — all in one browser-based workspace.

No subscription or database server required. The application uses the Python standard library; Windows (and systems without IANA time-zone data) need the `tzdata` package for timezone-aware lecture scheduling. Your study records stay in local JSON files, optionally in your private Polybox or Nextcloud folder.

[Deutsch](README.de.md) · [Quick start](#quick-start) · [Try the demo](#try-the-demo-without-touching-your-data) · [Exam mode](#exam-mode) · [Study workflows](#1-organize-assignments-and-courses) · [Data & privacy](#data-and-privacy) · [Documentation](#documentation)

![StudyTracker's English Folio dashboard with focus timer, weekly activity and subject totals](docs/screenshots/folio/01-overview.png)

*Folio, the default layout. All current images were captured in Chromium with an isolated, synthetic demo profile, using the real Python server.*

### Two ways to study

| Semester | Exam season |
| --- | --- |
| Plan courses, assignments, lectures and focus time. | Build a revision list from old and new exercises, track practice and repeat difficult problems. |
| Kanban, Today, Week and Insights help organise coursework. | Study wall, daily notes and exam-focused views help choose what to practise. |
| Original task status and assessments stay intact. | Separate attempts retain their own history. |

No account on an external service is needed. English/German, light/dark themes, and three layouts (Folio, Modern, Legacy) are included. Optional AI prompts work through copy/paste and JSON; the app itself does not call an AI service.

## Quick start

**Requirements:** Python 3.10+, Git (or the repository ZIP) and a modern browser. No Docker, Node.js, or database server is required to run StudyTracker.

| Platform | Status and start command |
| --- | --- |
| Ubuntu / other Linux | Primary development and automated test platform; `./start.sh` or `python3 server.py`. |
| macOS | Expected to work with Python 3.10+ and a modern browser; use `python3 server.py`. Not separately tested on macOS. |
| Windows | Expected to work with Python 3.10+, IANA time-zone data (`tzdata`) and a modern browser; use `py -3 server.py` from PowerShell. Not separately tested on Windows. |

The backend uses standard-library HTTP, JSON and filesystem APIs rather than Linux-specific services. The current CI and browser regression tests run on Linux; the macOS and Windows instructions are based on source inspection, not verified native-platform test runs.

**Linux / macOS (Terminal):**

```bash
git clone https://github.com/Saxermi/study_tracker.git
cd study_tracker
python3 --version
python3 server.py
```

On Linux or macOS, `chmod +x start.sh && ./start.sh` is the equivalent convenience script. If Git is unavailable, download and extract the repository ZIP and open a terminal in the extracted folder.

**Windows (PowerShell):**

```powershell
git clone https://github.com/Saxermi/study_tracker.git
cd study_tracker
py -3 --version
py -3 -m pip install tzdata
py -3 server.py
```

Use `python` in place of `py -3` if your Python 3 installation is accessible through that command instead. Keep the package installation and server launch on the same interpreter. Windows commonly lacks the IANA timezone database used by Python's [zoneinfo](https://docs.python.org/3/library/zoneinfo.html#data-sources); the first-party `tzdata` package supplies it for recurring lectures and timezone-aware scheduling. On other platforms, install it with `python3 -m pip install tzdata` only if your interpreter lacks the system data (use a virtual environment if your Python installation requires one).

Open [http://127.0.0.1:8765](http://127.0.0.1:8765) if the browser does not open automatically. Create your first local administrator account with a password of at least 10 characters. Switch the UI language using the language button in the top bar (EN switches to English; DE switches to German).

**Your first study session:**

1. Open **Subjects & goals** and create a subject, such as Linear Algebra.
2. Open **Kanban board**, create an assignment and optionally add individual exercises as subtasks.
3. Mark the tasks you want to tackle **For today**. On **Today**, optionally choose up to three priorities and enter your available time.
4. Click **Start** on a task, study, and use the timer's break and pause controls as needed.
5. Save the session or finish the task and save. Optionally rate your exercise and inspect your progress in **Insights**.

Optional launch settings (Linux/macOS):

```bash
./start.sh --port 8766
./start.sh --no-browser

# Keep personal data outside the source checkout:
STUDYTRACKER_DATA_DIR="$HOME/Nextcloud/private-study-data" ./start.sh

# Open the UI already signed in (only works for passwordless accounts):
STUDYTRACKER_AUTO_LOGIN="alex" ./start.sh
```

`STUDYTRACKER_AUTO_LOGIN` automatically creates a local session when the app is opened, but only if the named account exists and has passwordless sign-in enabled; otherwise the normal login screen is shown.

Windows PowerShell equivalents (replace the example path with your own private folder):

```powershell
py -3 server.py --port 8766
py -3 server.py --no-browser

$env:STUDYTRACKER_DATA_DIR = "$HOME\Nextcloud\private-study-data"
py -3 server.py
# After stopping the server, reset this terminal's override if desired:
Remove-Item Env:STUDYTRACKER_DATA_DIR
```

The server listens only on localhost; leave the terminal open while using it, and stop it with Ctrl+C before updating or switching computers.

## Try the demo without touching your data

**[Download the ready-to-import demo JSON](https://raw.githubusercontent.com/Saxermi/study_tracker/main/examples/studytracker-demo.json)** (or open the [file in GitHub](examples/studytracker-demo.json)).

The fictional profile includes three courses, 21 tasks (including exam-only practice), three upcoming exams, 27 recorded study sessions, assessments, weekly budgets, and a populated daily note. No personal records or credentials are included.

> **Important:** restoring a JSON backup replaces the signed-in profile, not just its tasks. Run the example in a separate instance, or a separate test account. Never restore it over study data you want to keep.

From the cloned repository, create a fresh temporary directory for the demo (Linux/macOS):

```bash
DEMO_DIR="$(mktemp -d)"
STUDYTRACKER_DATA_DIR="$DEMO_DIR/data" \
STUDYTRACKER_BACKUP_DIR="$DEMO_DIR/backups" \
./start.sh --no-browser --port 8766
```

On Windows, open a separate PowerShell window in the checkout and run:

```powershell
$demoDir = Join-Path ([System.IO.Path]::GetTempPath()) ("studytracker-demo-" + [guid]::NewGuid())
$env:STUDYTRACKER_DATA_DIR = Join-Path $demoDir "data"
$env:STUDYTRACKER_BACKUP_DIR = Join-Path $demoDir "backups"
py -3 server.py --no-browser --port 8766
```

Close that PowerShell window after stopping the demo server so these temporary environment variables do not affect your normal profile.

1. Open [http://127.0.0.1:8766](http://127.0.0.1:8766). Create a **new local demo account** (choose your own password).
2. Open **Settings → Import → Restore backup** and select `examples/studytracker-demo.json` or the downloaded file. Confirm replacement of this empty demo profile.
3. Switch language to English if desired, then explore Overview, Week, Kanban and Insights.
4. Enable **Exam mode** beside the language button. Open **Exam prep → Study wall**, press **Fit all**, select exercises, choose Today or Tomorrow, and save the selection.
5. Mark a task as practised, reopen it, and look at **Accomplishments** and **Insights**. Toggle back to semester mode to see the original coursework preserved.

The download is a dated snapshot; its prefilled Today note is dated 28 December 2026. If you open the demo later, choose exercises on the wall and save a note for today's date, or generate a fresh copy (including a populated note dated today):

```bash
python3 scripts/make_demo.py --output fresh-demo.json
```

On Windows use `py -3 scripts/make_demo.py --output fresh-demo.json`. The generator creates a new, validated backup without reading your personal profile. It refuses to overwrite an existing file. Import the fresh file the same way. See the [exam walkthrough](docs/EXAM_PREP.md) for an additional task-import example.

## Exam mode

[Overview and Accomplishments](docs/EXAM_PREP.md#focus-and-progress) show the same daily study note as Exam prep, an active focus note you can click to return to Focus Mode, upcoming plan dates and progress stacks. The planner counts study blocks by subject for the phase or month. Keyboard focus stays on the corresponding daily-note controls when exercises are marked, reopened, rearranged or removed.

**Exam mode → Exam prep → Exam planner** opens a [monthly exam calendar](docs/EXAM_PREP.md#exam-planner) with one-click study blocks, free days, milestones, live deadlines and optional personal-calendar JSON import. Print the phase as [A4 landscape PDF](docs/screenshots/phase/phase.pdf). Semester planning stays separate.

The default **Numbers** view groups multiple weeks on each subject note. Tap a number to reveal the task, its box to mark or reopen it, and **+** to add it to the day note. **#** indicates a position within a block. Small superscripts distinguish repeated numbers. [With titles](docs/screenshots/folio/36-wall-titles.png) restores the detailed view. The browser remembers your choice per account.

![Colour-coded study wall showing open and practised exercises and a day note](docs/screenshots/folio/35-wall-numbers.png)

The **Exam mode** switch in the top bar changes Overview, Today, Week, Kanban, Accomplishments, Insights and Study history. It works in all three layouts. The dedicated Exam prep page is always available.

**A revision workflow in five steps:**

1. Add an exam under **Exam prep**, choose **Type: Exam**, select a subject and set the date. Exams move into Archive after their deadline and can be brought back by editing their date. For deliverables choose **Project / deliverable** instead (see below).
2. Select open coursework, or use **Solved → Practice again** to revisit completed exercises. Use **Import or practice again** to import new exam-only tasks or repeat everything or a source sheet. These actions do not undo semester completion.
3. Open **Study wall**. Papers are grouped by subject and source week. Select any mix of exercises across all subjects without committing each click. Choose a date and save the selection to produce a daily note.
4. Mark practice with a green highlight. Reopen a task to clear the mark, preserving attempts. Click a completed number or title to inspect saved ratings without reopening it. In the exercise list, **Log attempt** accepts optional self/GPT assessments; **Errors & help** helps identify weaknesses. **Surprise me** excludes exercises with unfinished prerequisites.
5. Use the separate **Progress** view and Accomplishments to track main exercise counts. In **Insights**, view focus time per subject and optionally include the other workspace.

![Exam Kanban shows open exercises, today's note and practised exercises](docs/screenshots/folio/25-exam-kanban.png)

Exam time and semester time are accounted for separately. A timer retains the mode in which it was started. Starting focus from an exam card keeps the exam and exercise assignment with the session, including repeat attempts. Free exam study is still possible. Marking practice is independent of the original semester task; recording time is not a practice assessment. Use **My time** to set an optional daily capacity and weekly subject budgets. No automatic backward scheduling is imposed.

**Focus sessions in exam and project mode.** Leave a resume note from a running or paused timer and save it without completing the task. It is stored against the linked exercise or project to-do and reappears on the next focus session. **Save session only** keeps the task open; **Complete task + save session** logs the time and completes the linked task in one action. An exercise then opens its blank assessment after a visible marker swipe (optional sound; reduced-motion settings are respected). Project to-dos are completed without an exercise rating.

[Saved resume note](docs/screenshots/focus/resume.png) · [Focus panel](docs/screenshots/focus/focus-ready.png) · [Attempt history](docs/screenshots/focus/attempt-history.png)

**Practice comparisons.** Choose a previous rating in the exercise list and optionally inspect it separately. Rate the new attempt from scratch. After saving, compare both ratings and see the changes under **Study wall → Progress**. [How matching and prerequisites work](docs/EXAM_PREP.md#compare-practice-attempts)

[Detailed exam guide](docs/EXAM_PREP.md) · [Source-week grouping](docs/screenshots/folio/20-study-wall.png) · [Import matching](docs/screenshots/folio/19-exam-import.png) · [Progress](docs/screenshots/folio/26-exam-accomplishments.png) · [Mobile view](docs/screenshots/folio/34-folio-mobile.png)

### Project mode: work blocks and real to-dos

In **Exam prep → + Exam or deadline**, choose **Type → Project / deliverable**. You can also change an existing deadline via **Edit title, type or date**. A course can have both a project and an exam. Existing imported tasks, sessions and practice attempts are retained; prior practice marks are not treated as project completion.

- **Import project to-dos:** copy the project-specific GPT prompt, give it your assignment and your available blocks (e.g. 15 nights of 2–4 hours), then paste its JSON or upload the file. The optional integer `project_day` groups to-dos by planned work block. Every to-do can be independently completed, reopened or manually assigned to a different block.
- **Work ahead:** the next unfinished block is suggested, but nothing is locked. Finish Day 2 early, add Day 3 to **Today**, start focus and mark it **Done**. It remains in its original Day 3 group, already completed. There is no second task, artificial attempt or double-counted focus time.
- **Track execution:** use **+ Today**, **Start focus**, **Mark done**, the project list, the study wall, Kanban and Accomplishments. Project completion is separate from exam review ratings. Imported tasks are scoped to their project, and the same stable IDs can be reimported without duplicates or progress loss.
- **Archive project** when finished, and restore it from Archive if needed. A missed deadline does not close an unfinished project.

Try the [synthetic project-task import](examples/project-task-import.json) with a demo project for the `math` subject, or use the generated prompt for your own subject ID. See the [project workflow](docs/EXAM_PREP.md#project-mode) for details.

### Choose your preferred layout

In **Settings → Design**, select:

- **Folio** (default): compact top navigation, a quieter workspace and subject colours alongside tasks.
- **Modern**: the alternative modern workspace.
- **Legacy**: the original layout, for users who prefer the classic interface.

| Modern | Legacy |
| --- | --- |
| [![Modern layout](docs/screenshots/folio/30-modern.png)](docs/screenshots/folio/30-modern.png) | [![Legacy layout](docs/screenshots/folio/31-legacy.png)](docs/screenshots/folio/31-legacy.png) |

*Same demo dashboard and screen size. [Compare with Folio](docs/screenshots/folio/32-folio-comparison.png).*

All three share the same data and can use the Exam mode switch and Study wall. Switch back at any time; choosing a design never changes tasks, progress, or saved sessions. Design and language preferences are stored in your browser; the account and profile remain local. Light and dark themes are independent of the selected design.

## Features at a glance

| Workspace | What you can do |
| --- | --- |
| **Overview** | Check today's focus time, weekly goal, recent sessions and study-time charts. |
| **Today** | Pin individual tasks, pick a daily Top 3, compare estimates with available minutes and record a weekly reflection. |
| **Week** | Plan study time per subject, choose weekly outcomes, assign tasks to days, schedule recurring lectures and confirm attendance. |
| **Kanban board** | Manage assignments and standalone subtasks, deadlines, priorities, tags, estimates and completed work. |
| **Exam prep** | Set deadlines, import revision tasks, repeat completed exercises, use a colour-coded study wall and log separate attempts. |
| **Focus Mode** | Work in a quiet overlay, track breaks, leave a resume note and optionally finish a task with feedback. |
| **Study history** | Review, add, edit or delete sessions and inspect recorded breaks. |
| **Insights** | Compare estimates with actual time, explore categories and hourly heatmaps, and review recurring exercise difficulties. |
| **Accomplishments** | Review completed outcomes without counting a finished assignment and its children as separate accomplishments. |
| **Subjects & goals** | Organize semesters and subjects, pick colors and set optional weekly study targets. |
| **Settings** | Switch Folio, Modern or Legacy; manage tags, focus preferences, accounts, imports, exports and password protection. |

## 1. Organize assignments and courses

### Subjects, semesters and goals

Create a subject for each course, assign a color and optionally group it under a semester. Set a global weekly focus-time target, individual subject targets, both or neither. [See the subjects and goals view](docs/screenshots/folio/14-subjects.png). There is no required study quota. Use reusable tags to organize assignments, such as Lecture, Exercises or Revision.

### Kanban and independent subtasks

![English Folio Kanban showing assignments and independently trackable subtasks](docs/screenshots/folio/04-kanban.png)

*Parent and child cards can be worked on independently. [Task editor](docs/screenshots/folio/05-task-editor.png).*

Tasks move through **Planned → In progress → Done**. Drag cards between columns or use their controls. Each task supports a subject, description, priority, due date, tags, optional duration estimate and a short **next action** (what to physically do next).

For an assignment with parts A–D, create one parent task and use **+ Subtask** to create four independent cards. Each child can have its own estimate, timer and Today selection. You can work on B without starting A, and the parent displays overall progress.

Completion stays consistent:

- Finishing every child automatically finishes its parent; finishing the parent explicitly finishes all children.
- Reopening a parent resets its children to Planned; reopening one child reopens the parent without undoing the other completed children.
- Deleting a parent detaches its children rather than deleting them. Only one level of subtasks is supported, within the same subject.

Time recorded directly on a parent and on its children is rolled up without double counting. If a parent has no estimate, its children's estimates are combined only if all children have estimates.

### Completed-task archive

[View the archive](docs/screenshots/folio/07-archive.png).

Completed cards move out of the active board after 48 hours. Search the archive or filter by subject and completion period (10 days, 30 days or all time). Reopen an archived task to continue working on it. Archiving changes visibility, not the stored task, reviews or session history.

## 2. Plan your day and week

### Today: a shortlist, not another backlog

![Today's plans and priorities](docs/screenshots/folio/02-today.png)

Mark a task **For today** on Kanban to include it in Today. Pin a parent to include its group, or select just the individual parts you want to work on. Unfinished pins remain visible across midnight until removed. Completed work appears in a collapsed recently completed section for 24 hours. Daily focus totals still reset at local midnight.

Three optional planning tools help you turn that shortlist into a realistic day:

- **Daily Top 3:** select up to three unfinished, already-pinned tasks (including inherited subtasks). Priorities belong to the current date and do not automatically carry over; pins are separate.
- **Time budget:** enter how many minutes you have available. StudyTracker compares the selected priorities with your available time, flags overbooking and lists missing estimates rather than treating them as zero. Parent/child estimates are not counted twice.
- **Next action:** give a task a concrete starting point, such as “write the first constraint” rather than “do the exercise”.

### Week: plan outcomes and recurring lectures

![Weekly planning, goals, subject budgets and lectures](docs/screenshots/folio/03-week.png)

The optional **Week** page provides a Monday–Sunday plan. Choose up to three desired weekly outcomes, then assign open tasks to individual days. Weekly scheduling does not change Kanban status or automatically pin tasks to Today.

For the selected week, you can set a **time budget per subject** in hours, even without assigning tasks. For example, if you plan four hours for mathematics and spend 90 minutes working on an unfinished problem, those 90 minutes count toward your budget. Breaks are excluded. **Today** shows progress for the current week.

Add a recurring lecture once with its course, weekday, start/end time, first date, optional end date and timezone. Its occurrences appear in the weekly timetable. After an occurrence ends, the app can ask whether you attended, missed it or were excused. Attendance is never inferred from a calendar entry; prompts are shown inside StudyTracker, not via operating-system notifications.

At the end of the week, use the **Weekly review** on Today to note what worked, what got in the way and one adjustment for next week, optionally with an if-then plan.

See [Productivity workflow](docs/PRODUCTIVITY.md) and [the research behind the design](docs/PSYCHOLOGY.md). All these planning tools are optional.

## 3. Focus, take breaks and resume work

Start a timer from a task or from Overview. Choose a subject, optionally a task, and a primary study category. You can also track a free study session without a task.

![Folio focus overlay with the active task and resume-note controls](docs/screenshots/folio/08-focus.png)

*The [break state](docs/screenshots/folio/09-break.png) has its own timer and is excluded from study totals.*

**Focus Mode** opens a task-focused overlay when a timer starts by default; this can be disabled in Settings. It shows your current task and next action and gives access to pause, resume and break controls. Closing the overlay does not stop the timer.

When interrupted, leave a **resume note**, for example “restart from equation 4”. The note stays attached to the task for the next session. In exam and project focus, **Save note** persists it against the exact linked exercise or to-do even while paused; saving time without completing keeps that note available when you return.

At the end of a session, choose:

- **Save session only:** record focus time without completing the assignment.
- **Finish task + save:** record the session and complete the linked task; optionally save or skip a personal exercise assessment before seeing a next-task suggestion. Starting that suggestion always requires your choice.
- **Discard:** discard unsaved time after confirmation.

Pauses and breaks do not inflate focus totals. Each session has at most one primary study category, so time is counted once in category statistics even when a task has multiple tags.

### Study history

![English study history listing focus and break durations](docs/screenshots/folio/10-history.png)

*Study history: recorded sessions. [Add a manual session](docs/screenshots/folio/11-manual-session.png).*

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

![Folio Insights, subject totals, categories, heatmap and estimated vs actual](docs/screenshots/folio/12-insights.png)

*Cumulative weekly focus pattern and category totals. The heatmap has four modes: last 24 hours, last 48 hours, typical week (average across weeks with recorded focus) and weekly pattern (total).*

New timer sessions preserve exact focus intervals, allowing hours, pauses and midnight boundaries to be allocated correctly in the browser's local timezone. Older sessions without those intervals may only have approximate hourly placement; the heatmap indicates this limitation. Chart tooltips can be inspected with a mouse or keyboard.

### Accomplishments

[View accomplishments](docs/screenshots/folio/13-accomplishments.png).

See what you finished this week, during the last 30 days or across all time. User-chosen weekly outcomes appear first. A completed parent and its completed children are not counted as separate outcomes when both are present in the selected period.

A lighthearted comparison expresses your recorded focus time in equivalents of the approximately 9 h 18 min theatrical Lord of the Rings trilogy. It excludes breaks and has no effect on your statistics. No XP, streaks or productivity scores are assigned.

## 5. Reflect on exercises

Time invested and learning quality are different things. Use **Rate** on a task in Kanban, Today or the archive, or optionally review it after finishing it in Focus Mode.

Each semester task can store two **independent, optional** assessments: your own rating and a ChatGPT-suggested rating. These ordinary task assessments are not an attempt history. Exam preparation separately stores practice attempts with optional ratings.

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

![Exercise assessment dialog with personal rating](docs/screenshots/folio/06-exercise-review.png)

[View the separate GPT assessment panel](docs/screenshots/folio/06b-gpt-assessment.png).

1. In the rating dialog, enter your own assessment if desired.
2. Copy the generated assessment prompt into ChatGPT, together with the exercise, your solution and relevant conversation.
3. Paste the returned JSON into the separate GPT section, inspect the preview and save it. The saved-state display distinguishes persisted feedback from unsaved suggestions.
4. Optionally copy individual GPT fields into your own rating with **Use GPT**. Your personal assessment is never automatically overwritten.

The prompt asks for evidence across all observable exercise parts, averages observed per-part help and distinguishes guided reasoning (3/5) from a near-complete supplied solution (5/5). Checking a completed independent solution does not count as help or an intervention; hints or corrections that contribute before completion do. An officially accepted, technically correct solution remains correct even if inefficient; optional optimisations are separate. Unsupported observations should remain empty, not be invented. GPT feedback is a suggestion, not a verified grade.

For the exact JSON fields and constraints, see [Exercise reviews](docs/EXERCISE_REVIEW.md) and [the assessment prompt](prompts/exercise-review.md).

#### Turn emails, exercise sheets and notes into tasks

[See the import assistant](docs/screenshots/folio/16-import-assistant.png).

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

![English Settings interface with export, backup and import panels](docs/screenshots/folio/15-settings.png)

*Account and data management in Folio. Settings also includes the import assistant, focus preferences and password protection.*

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

## Full visual walkthrough

[Open the complete feature gallery](docs/SCREENSHOTS.md). The primary screenshots use English Folio with the same synthetic profile; Modern and Legacy are included only for a brief matched comparison. Dark theme and a narrow-screen view are also demonstrated.

The gallery documents the actual local app, not design mock-ups. The data is fictional and begins with the generated demo backup; additional example subtasks, lecture, timer and practice actions are made during the walkthrough.

## Updating and troubleshooting

Back up your profile and accounts before updating. From an existing checkout on the main branch:

```bash
git pull --ff-only
python3 server.py
```

On Windows run `git pull --ff-only` followed by `py -3 server.py` in PowerShell. If updating from a downloaded ZIP, replace only program files and keep your existing data directory and backups. Stop any existing instance before restarting; refresh the browser with Ctrl+Shift+R if old controls remain. Do not delete or overwrite your private data directory.

| Problem | What to check |
| --- | --- |
| Server does not start | Check Python 3.10+, writable data/backup directories and port 8765; try `python3 server.py --port 8766` or `py -3 server.py --port 8766` on Windows. |
| Unknown time zone when scheduling a lecture | Check IANA timezone data: install `tzdata` into the same Python interpreter, especially on Windows. |
| Import rejected | Validate JSON, remove Markdown fences, use real subject/parent IDs and read the error. |
| GPT feedback missing | Paste actual JSON, save the GPT assessment and reopen it to confirm persistence. |
| Today priorities missing | Pin unfinished tasks first; daily priorities reset by date, while unfinished Today pins carry over. |
| Sync conflicts | Stop concurrent writers, preserve both copies and recover from a verified backup. |

## Development and tests

The app itself uses the Python standard library; install `tzdata` on systems without IANA timezone data as described in Quick start. Node.js is needed only for JavaScript tests. For the optional browser regression suite, install Python Playwright and Chromium, then run `python3 tests/browser_exams.py` using an isolated temporary profile.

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
| [Visual tour](docs/SCREENSHOTS.md) | Screenshots of the semester workspace, exam workspace, settings and layout comparison |
| [Exam preparation](docs/EXAM_PREP.md) · [Demo dataset](examples/studytracker-demo.json) | Mode switch, study wall, repeated practice, imports and combined hours |
| [Productivity](docs/PRODUCTIVITY.md) · [Psychology](docs/PSYCHOLOGY.md) | Planning, focus, lecture attendance and evidence limitations |
| [Import guide](docs/IMPORT.md) · [Agent instructions](AGENTS.md) | Valid task JSON and AI-agent workflow |
| [Exercise reviews](docs/EXERCISE_REVIEW.md) | Feedback fields, validation and persistence |
| [API](docs/API.md) | Local HTTP endpoints and data model |
| [Performance](docs/PERFORMANCE.md) | Background activity, benchmarks and audit tools |
| [Changelog](CHANGELOG.md) | Changes across releases |
| [German README](README.de.md) · [German agent instructions](AGENTS.de.md) | German-language documentation |

**Scope and limitations:** No built-in email reader, autonomous cloud AI, native mobile application, or spaced-repetition engine. Planning tools are optional, and time tracked is not a validated measure of learning quality. The app is intended for local, single-writer use.

Contributions are welcome via [issues](https://github.com/Saxermi/study_tracker/issues) and pull requests. Licensed under the [MIT License](LICENSE).
