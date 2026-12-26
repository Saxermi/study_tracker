# Exercise ratings (StudyTracker 4.3)

There are **two separate optional ratings per exercise**, not a history of attempts:

- `exercise_review`: **your own** assessment.
- `exercise_review_gpt`: ChatGPT’s **suggested** assessment, saved separately after you paste JSON and click Save.

The dialog labels each source, displays a comparison, and provides **Use GPT** per field. GPT never silently replaces your rating. The copyable prompt is collapsible. The example JSON in the UI is illustrative and **not automatically saved**.

## Example response

```json
{"difficulty":3,"outcome":"partial","issue":"concept","help_total":4,"help_chatgpt":4}
```

All five fields may be left blank, independently: `difficulty` (1–5), `outcome` (`correct|partial|incorrect`), `issue` (one of `concept|approach|calculation|implementation|instructions|careless|time|verification`), `help_total` (0–5), `help_chatgpt` (0–5). `null` means not assessed; `0` means no help. If both help values are known, ChatGPT assistance must not exceed total help.

## API

`PATCH /api/tasks/{id}/review` accepts a combined atomic payload:

```json
{"self":{"difficulty":2},"gpt":{"difficulty":3,"outcome":"partial","issue":"concept","help_total":4,"help_chatgpt":4}}
```

Omit a source to preserve it; explicitly send `null` to clear it. Old clients may still send a flat `{"difficulty":2}` payload; it updates **only** the self-rating. Older profiles lacking `exercise_review_gpt` load normally. Both sources are exported in backups and separate CSV columns. Chat transcripts are not stored.


## Copyable AI output

Return **one copyable fenced JSON code block** (```json ... ```) with no surrounding prose. When saving an import `.json` file, omit the fences and save **only** the JSON content.

Additional optional feedback: `issues` (up to three issue codes); `strength` and `weakness` (one sentence each, max 200 characters); `skill_gap` (max 100); `next_action` (max 160); `chatgpt_interventions` (up to three of `verification`, `hint`, `guiding_questions`, `concept_explanation`, `approach_selection`, `step_by_step`, `debugging`, `calculation`, `code_generation`, `full_solution`, `error_identification`). Existing `issue` remains the primary issue. Sources remain separate and optional. No transcripts or attempt histories.

## Exact JSON output and rating calibration

The [complete English exercise-assessment prompt](../prompts/exercise-review.md) defines **all eleven fields**, their JSON types, exact enums, length/list limits and a calibrated **1–5** difficulty rubric. `difficulty`, `help_total`, and `help_chatgpt` are JSON integers, never strings such as `"high"`. The output must be one copyable fenced `json` block. Missing evidence: `null` for scalars and `[]` for unsupported lists.

## Saving and recognizing GPT assessments

The GPT textarea shows **Saved GPT feedback** when it contains the unchanged assessment already stored for the task. If edited, it shows **Unsaved GPT preview** until saved. Click **Save GPT feedback** directly below the GPT JSON (or the form's Save button). The UI verifies that the response state contains the expected `exercise_review_gpt` fields before reporting success. Clearing feedback requires a separate Save; closing the dialog without saving keeps the previous assessment. A valid JSON object containing only a strength or assistance types can be saved, but the numeric comparison remains `—` for missing fields and now explicitly explains this. No ratings are silently fabricated.

The ChatGPT prompt now provides concrete evidence-based **0–5 help examples**, distinguishing simple verification, one hint, guided steps, substantial solution assistance, and a fully supplied solution. It warns against assigning 4/5 or 5/5 from chat length or post-solution explanations. The same rubric is used by the in-app prompt and standalone English/German prompts. Score examples are fictitious and must not be copied.

## Multi-part assistance averaging

For exercises A–D, the in-app and standalone ChatGPT prompts now evaluate all observable parts before assigning a single `help_chatgpt` score. Each part is scored using the 0–5 anchors, then equally averaged and rounded (0.5 up); unsupported parts are excluded, not treated as zero. Example: A=0, B=1, C=3, D=5 → overall 2/5, **not** 5/5. `help_total` continues to mean assistance from all evidenced sources; `help_chatgpt` means ChatGPT only. The saved JSON remains the same 11-field schema.
