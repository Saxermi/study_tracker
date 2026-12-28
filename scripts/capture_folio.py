"""Capture the real English StudyTracker interface using a fresh disposable profile.

Requires Playwright and Chromium. Run from the repository root:
  python -m playwright install chromium
  python scripts/capture_folio.py --output /tmp/studytracker-gallery
"""
import argparse
import json
import os
import shutil
import socket
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def capture(output):
    output.mkdir(parents=True, exist_ok=True)
    errors, shots = [], []
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        tmp = Path(tmp)
        # Use a fresh date-relative fixture, independent of any personal profile.
        fixture = tmp / "demo.json"
        subprocess.run(["python3", str(ROOT/"scripts/make_demo.py"), "--output", str(fixture)], check=True)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        url = f"http://127.0.0.1:{port}"
        env = dict(os.environ, STUDYTRACKER_DATA_DIR=str(tmp/"data"), STUDYTRACKER_BACKUP_DIR=str(tmp/"backups"))
        with (tmp/"server.log").open("w") as log:
            server = subprocess.Popen(["python3","server.py","--no-browser","--port",str(port)], cwd=ROOT, env=env, stdout=log, stderr=log)
            try:
                for _ in range(100):
                    try:
                        urlopen(url, timeout=1).close()
                        break
                    except OSError:
                        time.sleep(.1)
                else:
                    raise RuntimeError("Could not start demo")
                browser = pw.chromium.launch()
                page = browser.new_page(viewport={"width":1440,"height":1080}, timezone_id="Europe/Zurich", device_scale_factor=1)
                page.set_default_timeout(10000)
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("dialog", lambda d: d.accept())
                page.add_init_script("localStorage.setItem('studytracker.language','en');")
                page.goto(url)
                page.fill("#auth-name", "Demo Student")
                page.fill("#auth-username", "demo")
                page.fill("#auth-password", "local-demo-example-only")
                page.click("#auth-submit")
                expect(page.locator("#app")).to_be_visible()
                expect(page.locator("html")).to_have_attribute("lang", "en")

                def nav(route):
                    if page.locator("#mobile-toggle").is_visible():
                        page.click("#mobile-toggle")
                    page.locator(f'[data-page="{route}"]').click()
                    expect(page.locator("#page-"+route)).to_be_visible()
                    page.evaluate("window.scrollTo(0,0)")

                def shot(name, *, full=False, locator=None):
                    expect(page.locator("html")).to_have_attribute("lang", "en")
                    page.evaluate("document.fonts.ready")
                    expect(page.locator("#toast.show")).to_have_count(0, timeout=6500)
                    page.wait_for_timeout(250)
                    dest = output/(name+".png")
                    if locator is None:
                        page.evaluate("window.scrollTo(0,0)")
                        page.screenshot(path=str(dest), full_page=full, animations="disabled")
                    else:
                        locator.scroll_into_view_if_needed()
                        locator.screenshot(path=str(dest), animations="disabled")
                    shots.append(name)
                    print("CAPTURED:", name, flush=True)

                nav("settings")
                expect(page.locator("html")).to_have_attribute("data-design","folio")
                with page.expect_response(lambda r:r.url.endswith("/api/import/backup")) as result:
                    page.set_input_files("#import-backup-file", str(fixture))
                assert result.value.ok, result.value.text()
                state = result.value.json()["state"]
                assert len(state["tasks"]) == 18 and len(state["exam_tasks"]) == 3
                assert len(state["exams"]) == 3 and len(state["sessions"]) == 27

                # Add a small parent/subtask example, an archived task and a lecture
                # through the authenticated API. No personal data is loaded.
                def api(path, data):
                    response=page.request.post(url+path, data=data)
                    assert response.ok, response.text()
                    return response.json()

                parent=api("/api/tasks",{"title":"Practice sheet 7","subject_id":"math","planned_minutes":90})["task_id"]
                api("/api/tasks",{"title":"Part A: set up the equations","subject_id":"math","parent_id":parent,"status":"done","planned_minutes":30})
                api("/api/tasks",{"title":"Part B: compare convergence","subject_id":"math","parent_id":parent,"status":"todo","planned_minutes":60})
                # Existing completed semester tasks show an archive after 48h.
                data=page.request.get(url+"/api/export?format=json").json()
                from datetime import datetime,timedelta,timezone
                for t in data["data"]["tasks"]:
                    if t["id"]=="demo-cs-1":
                        t["completed_at"]=(datetime.now(timezone.utc)-timedelta(days=5)).isoformat(timespec="seconds")
                api("/api/import/backup",data)
                # Current-week examples keep the tour informative even on a Monday.
                for i, (sid, title, minutes) in enumerate([
                    ("math", "Linear systems revision", 50),
                    ("cs", "Reading interface specifications", 35),
                    ("physics", "Particle motion lecture", 45),
                ]):
                    start = datetime.now(timezone.utc) - timedelta(hours=4-i)
                    api("/api/sessions", {"subject_id":sid,"title":title,"started_at":start.isoformat(),
                        "duration_seconds":minutes*60,"category_tag_id": ["uebungen","lesen","vorlesung"][i]})
                day=time.strftime("%Y-%m-%d")
                api("/api/productivity/lectures", {"title":"Numerical Methods lecture","subject_id":"math","weekday":0,
                    "start_time":"10:00","end_time":"12:00","first_date":day,"timezone":"Europe/Zurich"})
                page.reload()
                expect(page.locator("#app")).to_be_visible()

                nav("overview"); shot("01-overview",full=True)
                nav("today"); shot("02-today",full=True)
                nav("week"); shot("03-week",full=True)
                nav("board"); shot("04-kanban",full=True)
                # Show relationship controls and a task review.
                page.locator("[data-task-card]").filter(has_text="Practice sheet 7").first.locator("[data-task-edit]").click()
                shot("05-task-editor")
                page.click("#modal-close")
                page.locator('[data-task-card="demo-math-2"] [data-task-review]').click()
                shot("06-exercise-review")
                page.locator("#review-json").fill(json.dumps({"difficulty":3,"outcome":"partial","issue":"approach","help_total":2,"help_chatgpt":2}))
                page.locator("#review-json").scroll_into_view_if_needed()
                shot("06b-gpt-assessment")
                page.click("#modal-close")
                page.click("#archive-toggle")
                shot("07-archive",locator=page.locator("#archive-content"))
                page.click("#archive-toggle")
                # Focus mode and actual timer transitions.
                page.locator('[data-task-card="demo-math-4"] [data-task-start]').click()
                expect(page.locator("#productivity-focus-overlay")).to_be_visible()
                page.wait_for_timeout(1100)
                shot("08-focus")
                page.click('[data-productivity-timer-action="break-start"]')
                shot("09-break")
                page.click('[data-productivity-timer-action="break-end"]')
                page.wait_for_timeout(1300)  # allow a nonzero focus interval at second precision
                page.click('[data-productivity-timer-action="stop"]')
                expect(page.locator("#productivity-focus-overlay")).to_be_hidden()

                nav("history"); shot("10-history",full=True)
                page.click("#history-add"); shot("11-manual-session"); page.click("#modal-close")
                nav("insights"); page.check("#hours-mixed"); shot("12-insights",full=True)
                nav("done"); shot("13-accomplishments",full=True)
                nav("subjects"); shot("14-subjects",full=True)
                nav("settings"); shot("15-settings",full=True)
                page.select_option("#agent-subject","math")
                shot("16-import-assistant",locator=page.locator(".agent-import-panel"))

                # Global exam workspace, selection and progress.
                page.click("#exam-mode")
                expect(page.locator("#exam-mode")).to_have_attribute("aria-checked","true")
                nav("overview"); shot("17-exam-overview")
                nav("exams")
                if page.locator('[data-exam="list"]').is_visible():
                    page.click('[data-exam="list"]')
                shot("18-exam-prep",full=True)
                page.locator(".exam-intake summary").click()
                with page.expect_response(lambda r:r.url.endswith("/api/exams")) as result:
                    page.set_input_files("#exam-file",str(ROOT/"examples/exam-task-import.json"))
                assert result.value.ok, result.value.text()
                expect(page.locator(".exam-row").filter(has_text="Compare Newton and bisection")).to_be_visible()
                # Re-open intake if the mutation replaced the details node.
                if not page.locator("#exam-file").is_visible():
                    page.locator(".exam-intake summary").click()
                shot("19-exam-import",full=True)
                page.click('[data-exam="wall"]')
                page.click('[data-zoom="fit"]')
                shot("20-study-wall")
                page.click('[data-wall="choose"]')
                choices=page.locator('[data-wall="toggle"]:not(:disabled)')
                choices.first.click()
                choices.last.click()
                shot("21-wall-selection")
                with page.expect_response(lambda r:r.url.endswith("/api/exams")) as result:
                    page.click('[data-wall="commit"]')
                assert result.value.ok
                page.click('[data-wall="progress"]')
                shot("22-wall-progress",full=True)
                page.click('[data-wall="progress"]')
                nav("today"); shot("23-exam-today")
                nav("week"); shot("24-exam-week",full=True)
                nav("board"); shot("25-exam-kanban",full=True)
                page.locator('[data-space="focus"]').first.click()
                expect(page.locator("#productivity-focus-overlay")).to_be_visible()
                page.wait_for_timeout(1300)
                shot("25b-exam-focus")
                page.click('[data-productivity-timer-action="stop"]')
                expect(page.locator("#productivity-focus-overlay")).to_be_hidden()
                saved = page.request.get(url+"/api/export?format=json").json()["data"]["sessions"]
                assert any(s.get("exam_id") and s.get("exam_task_id") for s in saved), "Exam task not linked to focus session"
                nav("done"); shot("26-exam-accomplishments",full=True)
                nav("insights"); shot("27-exam-insights")
                page.check("#hours-mixed"); shot("28-combined-hours")
                nav("history"); shot("29-exam-history",full=True)

                # Matched overview comparison: same data, viewport and theme.
                page.click("#exam-mode")
                for design in ("modern","legacy"):
                    nav("settings")
                    page.select_option("#design-choice",design)
                    expect(page.locator("html")).to_have_attribute("data-design",design)
                    nav("overview")
                    shot("30-"+design if design=="modern" else "31-"+design)
                nav("settings")
                page.select_option("#design-choice","folio")
                nav("overview")
                shot("32-folio-comparison")
                page.locator(".topbar .theme-toggle").click()
                shot("33-folio-dark")
                page.locator(".topbar .theme-toggle").click()
                page.set_viewport_size({"width":390,"height":844})
                page.click("#exam-mode")
                nav("today"); shot("34-folio-mobile")
                assert not errors, errors
                # Full export/restore after interacting with the fixture.
                data=page.request.get(url+"/api/export?format=json").json()
                assert api("/api/import/backup",data)["ok"]
                print("Verified",len(shots),"screenshots; demo restored, timer and exam selection saved.")
                browser.close()
            finally:
                server.terminate()
                server.wait()


if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--output",type=Path,required=True)
    capture(p.parse_args().output)
