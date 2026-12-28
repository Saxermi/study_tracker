# StudyTracker visual tour

[README](../README.md) · [Exam preparation guide](EXAM_PREP.md) · [Try the demo](../README.md#try-the-demo-without-touching-your-data)

A complete walk through the current application, using **English Folio** as the main layout. All 36 captures are from the actual browser UI connected to the local Python server, not mock-ups. The account and data are synthetic; dates are generated relative to capture day. The demo begins with three subjects, a dated practice note and focus history, then adds a parent exercise with subtasks, a recurring lecture, additional sample focus history, a timed session and extra exam exercises.

## Semester workspace

### Overview, today and weekly planning

![Overview, timer, weekly summaries and time by subject](screenshots/folio/01-overview.png)

The dashboard is the starting point for tracking focus and reviewing weekly activity. Today contains the selected tasks, optional priorities and day budget. Week allocates time by subject and shows selected outcomes, scheduled tasks and recurring lectures.

| View | Screenshot |
| --- | --- |
| Today and daily priorities | [02 · Today](screenshots/folio/02-today.png) |
| Week, subject budgets, outcomes and lecture schedule | [03 · Week](screenshots/folio/03-week.png) |

### Assignments, subtasks, completion and assessment

![Folio semester Kanban](screenshots/folio/04-kanban.png)

Arrange tasks by status. Each child is independently trackable. Open a task to change its estimates, deadline, priority and next action. An optional assessment records what you understood and where you needed help.

| View | Screenshot |
| --- | --- |
| Edit a parent task and its settings | [05 · Task editor](screenshots/folio/05-task-editor.png) |
| Personal and GPT assessment fields | [06 · Exercise review](screenshots/folio/06-exercise-review.png) · [GPT assessment](screenshots/folio/06b-gpt-assessment.png) |
| Completed-task archive | [07 · Archive](screenshots/folio/07-archive.png) |

### Focus and study history

![Focus overlay for an active task](screenshots/folio/08-focus.png)

Record focus with pause and break controls. The separate History page lets you inspect or manually add sessions.

| View | Screenshot |
| --- | --- |
| Break in progress | [09 · Break](screenshots/folio/09-break.png) |
| Session history | [10 · History](screenshots/folio/10-history.png) |
| Manual time entry | [11 · Manual session](screenshots/folio/11-manual-session.png) |

### Insights, accomplishments and subjects

![Folio Insights](screenshots/folio/12-insights.png)

Look at focus hours per subject, categories, time-of-day patterns, estimations and exercise feedback. Accomplishments show completed tasks and outcomes rather than just hours. Subjects & Goals manages semesters, colours and optional targets.

| View | Screenshot |
| --- | --- |
| Completed outcomes | [13 · Accomplishments](screenshots/folio/13-accomplishments.png) |
| Subjects, semesters and goals | [14 · Subjects](screenshots/folio/14-subjects.png) |

### Settings and imports

Manage local data, export backups and CSVs, set preferences and generate task-import instructions for external AI tools. No API subscription is required.

| View | Screenshot |
| --- | --- |
| Design, local accounts, backups and import controls | [15 · Settings](screenshots/folio/15-settings.png) |
| Agent import prompt, subject selection and JSON | [16 · Import assistant](screenshots/folio/16-import-assistant.png) |

## Exam workspace

![Exam mode overview](screenshots/folio/17-exam-overview.png)

Toggle Exam mode in the header. Semester status is preserved; the workspace now helps select and revisit exercises associated with deadlines.

| View | Screenshot |
| --- | --- |
| Exam deadlines and selected exercises | [18 · Exam prep](screenshots/folio/18-exam-prep.png) |
| Importing more exam work and identifying possible matches | [19 · Exam import](screenshots/folio/19-exam-import.png) |

### Study wall

![Colour-coded exam papers and the daily note](screenshots/folio/20-study-wall.png)

Choose any mix of whole exercises from the papers and collect them on one dated note. Fit the full wall on screen or zoom into a single sheet.

![Selection mode before committing to the daily note](screenshots/folio/21-wall-selection.png)

The selection is only a draft until you press Save selection. Use Progress for counts by exam and source sheet.

| View | Screenshot |
| --- | --- |
| Overall and per-subject/sheet progress | [22 · Wall progress](screenshots/folio/22-wall-progress.png) |
| Daily exam note | [23 · Exam Today](screenshots/folio/23-exam-today.png) |
| Planned notes by day | [24 · Exam Week](screenshots/folio/24-exam-week.png) |
| Open, Today and Practiced lanes | [25 · Exam Kanban](screenshots/folio/25-exam-kanban.png) |
| Linked exam exercise focus timer | [25b · Exam focus](screenshots/folio/25b-exam-focus.png) |
| Practice totals | [26 · Exam accomplishments](screenshots/folio/26-exam-accomplishments.png) |
| Exam-only time | [27 · Exam insights](screenshots/folio/27-exam-insights.png) |
| Combined semester and exam hours | [28 · Combined hours](screenshots/folio/28-combined-hours.png) |
| Exam-only session history | [29 · Exam history](screenshots/folio/29-exam-history.png) |

## Appearance

Switch designs under **Settings → Design**. The following comparison uses the same account, example data, screen size and light theme. All three designs can access both workspaces.

| Default Folio | Modern | Legacy |
| --- | --- | --- |
| [![Folio](screenshots/folio/32-folio-comparison.png)](screenshots/folio/32-folio-comparison.png) | [![Modern](screenshots/folio/30-modern.png)](screenshots/folio/30-modern.png) | [![Legacy](screenshots/folio/31-legacy.png)](screenshots/folio/31-legacy.png) |

[Dark Folio](screenshots/folio/33-folio-dark.png) · [Narrow Folio exam Today (390 px)](screenshots/folio/34-folio-mobile.png)

## Reproduce the captures

The optional [capture script](../scripts/capture_folio.py) creates a temporary demo profile and starts a local server. It needs Playwright and Chromium solely for browser testing, not for ordinary app use.

```bash
python3 -m pip install playwright
python3 -m playwright install chromium
python3 scripts/capture_folio.py --output /tmp/studytracker-gallery
```

The regular app remains dependency-free. A few labels in the current English interface are still untranslated; the captures show the actual interface as it exists. Historical screenshots are kept separately in the repository for reference and are not the current visual guide.
