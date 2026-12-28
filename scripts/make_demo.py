#!/usr/bin/env python3
"""Generate a fresh synthetic StudyTracker backup. Never reads or writes a profile."""
import argparse
import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server


def make_demo():
    today = date.today()
    now = datetime.now(timezone.utc)
    week = today - timedelta(days=today.weekday())
    day = lambda offset: (today + timedelta(days=offset)).isoformat()
    stamp = lambda days, hours=0: (now - timedelta(days=days, hours=hours)).isoformat(timespec="seconds")
    s = server.blank_profile()
    s["semesters"] = [{"id": "demo-term", "name": "Demo semester"}]
    courses = [
        ("math", "Numerical Methods", "#5478C8", 420, ["Interpolation", "Quadrature", "Newton iteration", "Linear systems", "Error bounds", "Stability"]),
        ("cs", "Software Engineering", "#D78151", 300, ["State models", "Unit testing", "Interfaces", "Invariants", "Code review", "Regression tests"]),
        ("physics", "Computational Physics", "#399780", 360, ["Particle motion", "Monte Carlo", "Time integration", "Diffusion", "Energy conservation", "Boundary conditions"]),
    ]
    s["subjects"] = [dict(id=sid, name=name, color=color, weekly_goal_minutes=goal, semester_id="demo-term", archived=False)
                     for sid, name, color, goal, _ in courses]
    for tag, name in zip(s["tags"], ["Exercises", "Reading", "Revision", "Exam prep", "Lectures", "Videos"]):
        tag["name"] = name
    s["settings"]["weekly_goal_minutes"] = 1080
    s["exams"] = []
    s["wall_order"] = {}
    note = []
    open_ids = []
    for n, (sid, name, color, goal, titles) in enumerate(courses):
        eid = f"demo-exam-{sid}"
        exam = dict(id=eid, title=name + " exam", subject_id=sid, deadline=day(23 + n*7), items=[])
        s["exams"].append(exam)
        for i, title in enumerate(titles):
            tid = f"demo-{sid}-{i+1}"
            complete = i < 3
            review = dict(difficulty=3, outcome="partial", issue="approach", help_total=3,
                          weakness="Choosing the method", next_action="Explain the assumptions first") if i == 1 else None
            s["tasks"].append(dict(id=tid, subject_id=sid, title=f"{i+1}. {title}", source_week=f"Week {i//3+3}",
                                   status="done" if complete else ("doing" if i == 3 else "todo"),
                                   priority="high" if i == 3 else "normal", planned_minutes=30+i*5,
                                   planned_for=day(0) if i == 3 else None, due_date=day(6+n),
                                   tags=["uebungen"], next_action="Write down the key assumptions",
                                   created_at=stamp(15), updated_at=stamp(1), completed_at=stamp(1, 1) if complete else None,
                                   exercise_review=review))
            server.change_exam(s, dict(action="select", exam_id=eid, task_id=tid))
            if i in (0, 2):
                server.change_exam(s, dict(action="attempt", exam_id=eid, task_id=tid, self={"difficulty":2,"outcome":"correct"}))
            if i == 1:
                server.change_exam(s, dict(action="attempt", exam_id=eid, task_id=tid, self={"difficulty":3,"outcome":"partial","issue":"approach"}))
                server.change_exam(s, dict(action="retry", exam_id=eid, task_id=tid))
            if i == 3:
                note.append([eid, tid])
                open_ids.append(tid)
            if i == 0 and n == 0:
                note.append([eid, tid])
        # Extra exam-only exercise, not present on the ordinary semester board.
        server.change_exam(s, dict(action="import", exam_id=eid, payload={
            "format":"studytracker.tasks.v1", "batch_id":f"demo-mock-{sid}",
            "tasks":[{"external_id":f"mock-{sid}", "title":"Mock exam: mixed practice", "source_week":"Mock exam", "planned_minutes":60}]}))
        for j in range(9):
            duration = (35 + ((j+n)*13)%45)*60
            start = now - timedelta(days=j, hours=2+n*2)
            fields = server.session_fields(s, dict(subject_id=sid, title=titles[j%len(titles)],
                task_id=f"demo-{sid}-{j%len(titles)+1}" if j>=4 else None,
                started_at=start.isoformat(), duration_seconds=duration, exam_time=j<4,
                category_tag_id="wiederholen" if j<4 else "uebungen"))
            s["sessions"].append(dict(id=f"demo-session-{sid}-{j}", **fields, source="manual", created_at=stamp(j)))
    server.change_exam(s, dict(action="wall-append", date=day(0), today=day(0), refs=note))
    s["productivity"]["daily_plans"][day(0)] = dict(priority_ids=open_ids, capacity_minutes=180)
    s["productivity"]["weekly_plans"][week.isoformat()] = dict(outcome_ids=open_ids, days={day(0):open_ids},
        subject_minutes={sid:goal for sid, _, _, goal, _ in courses})
    return {"app":"StudyTracker", "version":2, "exported_at":now.isoformat(timespec="seconds"),
            "data":server.validate_backup(s)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("studytracker-demo.json"))
    args = parser.parse_args()
    # Exclusive creation prevents accidental replacement of another backup.
    demo = make_demo()
    with args.output.open("x", encoding="utf-8") as f:
        json.dump(demo, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"Created {args.output}")
