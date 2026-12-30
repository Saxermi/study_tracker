# Exam preparation: a practical guide

[Back to the README](../README.md) · [Download the synthetic demo backup](../examples/studytracker-demo.json) · [Example exam-task import](../examples/exam-task-import.json)

## The two workspaces

Semester mode manages ordinary lectures, coursework, assignments, subtasks and focus time. Exam mode is a separate revision workspace using the same subjects. Turn on **Exam mode** next to the language button. Overview, Today, Week, Kanban, Accomplishments, Insights and Study history now reflect exam preparation. Turn it off to return to the semester. The dedicated **Exam prep** page is accessible in both modes.

| Action | Semester mode | Exam mode |
| --- | --- | --- |
| Finish exercise | Update the ordinary task and parent status | Record a separate practice attempt; do not change original completion |
| Import PDF-derived tasks | Kanban/Settings import or inbox | Exam prep → Import or practice again |
| Today's work | Today pins and optional Top 3 | The dated study-wall note |
| Record time | Semester focus time | Exam focus time |
| See cumulative time | Insights → Include exam time | Insights → Include semester time |

A timer retains the mode it started in. The mode does not move or delete your tasks. Both modes are saved in a full profile backup. The mode switch itself is a browser preference, so enable it again on another browser if needed.

## 1. Define an exam or deadline

Open **Exam prep** and expand the exam/deadline form. Select the course, enter a name and set the date. Add one exam per course, or multiple deadlines when appropriate. Select the type **Exam** or **Project / deliverable**. Dates are local calendar dates, not automatic study schedules. After the deadline, an exam moves to **Archive**; edit its date if you need to bring it back. Projects remain actionable until manually archived.

## Project mode

Choose **Project / deliverable** when creating a deadline, or change the type of an existing deadline. This keeps the same project ID, task IDs and recorded sessions. The project list includes its previously imported to-dos, even those previously deselected for exam practice. Old exam attempts stay in the profile but do not count as project completion. Regular semester tasks are not modified.

1. Copy the **project-specific GPT prompt** under **Import project to-dos**. Describe the project, required deliverables, number of work blocks and estimated time per block. Paste the returned raw or fenced JSON into the panel. File upload still works.
2. `project_day` is an optional ordinal day/block (1–366, or null). Several independent to-dos can share a day. Use stable `external_id` values and one object per actionable step. A block is never an unlock date. Actual calendar dates can be added to `planned_for` when explicitly known; no date is inferred. Existing imports with explicit Day/Night/Tag/Nacht/Block labels can be grouped without reimporting. The work-block field may be edited manually.
3. Use the **next open block** shortcut to add its unfinished to-dos to Today, or select any future task with **+ Today**. The day note tracks actual work, the block tracks original intent. Complete a future task early and it remains marked done when its originally planned block comes up.
4. **Start focus** links a session to the selected project to-do. **Mark done** (or the check on the study wall/Kanban) records completion, not a practice attempt; **Reopen** clears only that completion mark. Reimporting the same IDs leaves completion and focus sessions unchanged. Accomplishments count project completion separately from practice.
5. Add manual to-dos with **+ Add to-do**. You may change each task's intended block. **Archive project** makes it read-only and removes it from active work lists, without deleting anything. **Restore project** returns it to active work. Past due projects remain open unless manually archived.

[Example project-task JSON](../examples/project-task-import.json) targets the synthetic demo's `math` subject ID. To try it, create a project against that subject in an isolated demo account, import the example, complete both Day 2 tasks, then pull Day 3 forward to Today and complete it. Reimporting the example must skip every duplicate.

## 2. Build your practice list

For each exam:

- **All / Open:** select relevant unfinished coursework.
- **Solved:** choose completed assignments, including archived tasks, and select **Practice again**.
- **Import or practice again:** import new exam-specific tasks, or repeat all previously solved tasks or one source sheet in one operation.
- **Selected:** review the resulting practice list. Deselecting an exercise preserves its past attempts.

Importing exam tasks does not add them to the ordinary semester Kanban. Paste raw single-subject JSON or a complete fenced JSON code block and click **Import pasted JSON**. Alternatively, upload a JSON file. Both use the same validation and import only into the selected exam. Keep original exercise numbering and provide `source_week` only when the source states a week or sheet. The app suggests matches for same-subject titles or exercise numbers, but a match is not proof of identity. A genuinely new attempt remains possible; matching import IDs are the mechanism that prevents accidental duplicate imports.

![Exam import and possible matching exercises](screenshots/folio/19-exam-import.png)

*Import example: the user can still practise an exercise previously solved in the semester.*

### Try the demo import

Restore the synthetic demo backup in an isolated instance. Under **Exam prep**, select Numerical Methods exam, expand **Import or practice again**, and paste the contents of [exam-task-import.json](../examples/exam-task-import.json) or upload the file. It contains three tasks: an example with the same title as an existing solved exercise, an explicitly labelled Week 5 exercise and one without week information. It targets the demo's `math` subject ID. For another account, use that account's generated import prompt instead. Reimport the same file to verify duplicate prevention.

## 3. The study wall

![Colour-coded study wall with a daily note and reopened task](screenshots/folio/35-wall-numbers.png)

**Numbers** is the default. Several weeks or project blocks share a note. Select a number to read the task and its parts. During **Select exercises**, tapping the number instead toggles the draft. The day note and suggestions also keep titles hidden. The [**With titles** view](screenshots/folio/36-wall-titles.png) includes **Assign weeks**. Each browser remembers the view per account when local storage is available.

A printed number such as 6-10 or 11.4 comes from the exercise title. **#3** means third in the block, including slots for temporarily deselected tasks. A small superscript distinguishes separate tasks sharing a number in one block. These labels are independent of attempt counts. A lock marks an unmet prerequisite. **Surprise me** skips it, while independent later blocks remain available.

Use **All subjects** to see the papers for every active exam together. Each subject is colour coded. The groups reflect explicit source weeks/sheets; use **Assign weeks** to override a group or return it to its source label. Unlabelled tasks appear under Unassigned. Main exercises count once, even if they have linked parts.

1. Select **Fit all** to see the wall at once, or use the zoom slider, minus/plus and sheet title to zoom in.
2. Click **Select exercises**. Click rows in any order and mix subjects as you like. No automatic scheduling happens and nothing is saved until you choose **Save selection**.
3. Choose **Today**, **Tomorrow** or another date, then save once. The ordered day note is your working shortlist. Cancel discards the unsaved draft.
4. Use the arrows to rearrange the note or the minus button to remove an exercise from that day's note. Removing it does not delete the exercise. **Surprise me** suggests a task but adds nothing until you select it.
5. Mark an exercise as practised using its box, or click its title in **With titles**. A green highlight appears on the wall and day note; an unrated exam attempt is recorded. A repeat makes it open again while retaining prior attempts.

![Today's exam practice note](screenshots/folio/23-exam-today.png)

![Temporary wall selection across subject and source-week groups](screenshots/folio/21-wall-selection.png)

## 4. Work, review and repeat
### Compare practice attempts

In **Exercise list**, pick a source under **Compare after saving**. A **Possible match** is a hint in the same subject. Check the title, task ID suffix, exam, attempt number and time. Select **View previous rating** to inspect it separately, or leave it closed until after saving. Leave **None selected** to skip linking. You can also inspect ratings later in the list, including after a retry.

**Log attempt** starts blank. After a successful save, **Then and now** compares the chosen snapshot with the new rating. Self and GPT stay separate. A dash means no comparable value. Zero help is a real score. **Study wall → Progress → Rating changes** plots each linked attempt once in chronological order. Negative bars mean a lower score on that scale. Outcomes appear as text. Expand **Details** for qualitative feedback. Later edits to semester ratings leave saved comparisons intact. Existing attempts without a link retain their original data.

**Surprise me** and **Another idea** skip finished tasks, tasks already on the selected note and blocked tasks. For project or exam imports, use `"depends_on": ["setup", "mesh"]` with the prerequisite tasks' external IDs in the same deadline. A labelled description line such as `Dependencies: Q3.3` can also reference a unique task title, external ID or leading Q number. Unknown or ambiguous references stay blocked. Work blocks alone never create prerequisites. A prerequisite must be marked complete in this project or practiced in this exam. Adding it to the note is insufficient. Reopen a task to get an empty box again while retaining all earlier attempts.


**Today** shows the current day note. In exam Kanban, the Open, Today and Practiced lanes show current practice status. Start focus on an open exercise or use the general timer. Sessions started from an exam card retain its exam and exercise identity, including across repeated sessions or mode changes. The timer also supports free exam study without an exercise. Save the session when done; use the separate practice/attempt controls to record completion. [See an exam-linked focus session](screenshots/folio/25b-exam-focus.png). A practice attempt is not the same as a correct answer.

Use **Log attempt** in the exercise list to record a self-assessment or paste structured GPT feedback. You can enter one or both. **Errors & help** shows the latest available assessment for each source, including partial/incorrect outcomes, primary issues, skill gaps or substantial help. A rating is optional; an unrated attempt does not erase earlier evidence.

![Exam Kanban with open, today and practised lanes](screenshots/folio/25-exam-kanban.png)

## 5. Allocate time without overplanning

In Exam prep, expand **My time**. Choose a date and set an optional daily capacity (minutes) and weekly subject budget (hours). Save each field separately. Clear it to remove a limit. This changes the manual budget, not the exam date or task order. The weekly budget is shared with the ordinary weekly planner. The exam Week view shows the notes already chosen for each date.

Use **Progress** on the wall or **Accomplishments** to see overall and per-subject practice counts. [View wall progress](screenshots/folio/22-wall-progress.png). One selected main exercise counts once, not once per subpart. Retrying a task reduces the current practised count without discarding its assessment history.

![Progress view by exam](screenshots/folio/26-exam-accomplishments.png)

In **Insights**, use the subject-hours range selector (All time, This week, Today). In exam mode totals show exam time by default. Check **Include semester time** to see combined totals. In semester mode the equivalent control is **Include exam time**. Older unlabelled sessions count as semester time. Breaks are excluded.

![Combined semester and exam focus time](screenshots/folio/28-combined-hours.png)

## Suggested routine

- **Before the exam period:** set dates, select unfinished and previously solved tasks, add mock-exam exercises. Organise papers by their actual source weeks.
- **Evening or morning:** choose a manageable mix of exercises in the wall's selection mode. Save the note for the day you intend to study.
- **While studying:** run focus time where helpful, mark practice, rate difficult attempts and add free study sessions if necessary.
- **After studying:** reopen exercises you want to revisit, glance at the progress and hour summaries, and choose tomorrow's note only if it helps.
- **After the exam:** return to semester mode. The exam will archive after its date; its history remains available.

These tools are optional. The wall is intended to make practice visible, not to predict an exam grade or impose a backward schedule.

## Appearance

**Settings → Design** offers **Folio (default)**, **Modern**, and **Legacy**. Legacy keeps the original layout for users who prefer it; the same exam-mode switch and study data remain available. Language and light/dark mode are independent of the layout. The app runs in a browser and supports narrower screens, not a native phone app.

![Exam Today on a narrow simulated mobile viewport](screenshots/folio/34-folio-mobile.png)

## Documentation and privacy

The screenshots show the real English Folio application connected to an isolated local server. They start from the date-relative synthetic demo and include additional example actions. Labels, dates and numbers may differ when you create a fresh demo. The app's complete backup contains both workspaces and attempt history, but **restore replaces the signed-in profile**. Avoid restoring the sample into a real profile. See the [safe demo setup](../README.md#try-the-demo-without-touching-your-data), [task import guide](IMPORT.md) and [exercise review documentation](EXERCISE_REVIEW.md).

## Exam planner

Turn **Exam mode** on and choose **Exam prep → Exam planner** from either the list or the wall. The planner keeps its own dated blocks in the local profile, separate from semester schedules, time targets, exam attempts and day notes. The default start is today. The latest phase follows the last upcoming active exam or project deadline. Changes to exam dates appear directly in the calendar. Exam records currently store dates only.

![Month and subject palette](screenshots/phase/month.png)

- Choose a subject and click a day once per block. Each row shows its position. Use ↑, ↓ and × to reorder or remove blocks. Repeating a subject is fine. There is no assumed duration. The pencil changes that phase's short name. Colours come from your subjects.
- Select **Free day** and click a day to cross it out. Repeat to reopen. Remove any study blocks first. Deadlines, milestones and appointments remain visible.
- Select **Milestone**, click a date, choose the subject and add a short note. Click a flag to edit, move or delete it.
- Choose **New phase** in the date selector for a fresh plan. The first change saves it. Switch back to earlier phases with the same selector. Earlier phases keep their saved end date. Changing a range hides entries outside it without deleting them. Full JSON backups include all phases.
- **Print / PDF** opens the browser print dialog. Choose A4 landscape and Save as PDF. [Example print page](screenshots/phase/print.png) · [Two-month PDF](screenshots/phase/phase.pdf). More than twelve months are browsed and printed in groups of twelve. Swipe the month horizontally on small screens.

### Personal calendar JSON

Open **Import events**, copy the optional prompt and supply only the appointments you want to share with ChatGPT. Or prepare the JSON yourself. Paste it, review **Preview**, then **Confirm insert**. No service account, calendar permissions or external API are used by StudyTracker. [Preview example](screenshots/phase/import.png)

```json
{
  "format": "studytracker.calendar.v1",
  "events": [
    {"id":"train-2027-01-09","date":"2027-01-09","kind":"event","title":"Train to Zurich","start":"09:00","end":"10:30"},
    {"id":"family-2027-01-14","date":"2027-01-14","kind":"blocked","title":"Family day"}
  ]
}
```

Use 1–250 entries per paste and up to 2,000 per phase. Each entry requires a unique stable string ID and a title (1–100 characters each), a real YYYY-MM-DD within the phase and a kind of **event** or **blocked**. Supply both local times in 24-hour HH:MM order, or omit both for an all-day event. Split overnight events by date. Blocked entries are visual reminders. They never change existing study blocks. Identical repeats are skipped. Conflicting IDs, duplicate IDs within a paste, invalid fields or impossible times reject the entire batch.

Run `python tests/browser_phase.py` with Chromium and Playwright. Set `SCREENSHOTS` to an existing output directory to also capture screenshots and verify the browser PDF with PyMuPDF.

### Focus and progress

Start focus from the Overview day note. The lined [focus note](screenshots/focus/overview.png) mirrors the existing timer and task. Exit the full-screen focus view to see it without stopping the session. The bottom of Overview shows the next five dates with entries from the latest phase or active deadlines. **Open planner** leads back to that phase.

In [Focus Mode](screenshots/focus/focus-ready.png), **Save session only** logs time and leaves the task open. **Complete task + save session** also checks off the wall row. Project tasks need no rating. For an exercise, the [blank assessment](screenshots/focus/focus-review.png) rates the attempt just saved. Skipping keeps the attempt. For grouped parts, the review names the newly completed parent or the first newly completed part if the parent was not open. Choose a previous rating for comparison to see it only after saving.

Click the running note to return to Focus Mode. After a successful completion the [marker swipe](screenshots/focus/focus-swipe.png) runs on the title before the form opens. Marker sound is opt-in for this page. Reduced motion skips both.

Click a completed exercise number or title (↗) on the wall, board or day note to [read saved attempts](screenshots/focus/attempt-history.png). The checkmark or **Open again** starts a retry. Viewing history never starts one.

**Blocks per subject** counts each scheduled block, including repeated subjects on one day. Choose the whole phase or a month with blocks. Subjects retain their own totals even when their abbreviations match. Events, milestones, deadlines and days off add no blocks.

The [Accomplishments stacks](screenshots/focus/accomplishments.png) compare finished and open main exercises and project tasks across active exams and projects. Reopening moves an exercise back to open. Repeating it does not create extra cards. In semester mode, the stacks compare main tasks completed within the selected period with currently open main tasks.
