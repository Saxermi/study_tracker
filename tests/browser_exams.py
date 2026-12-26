"""Optional end-to-end smoke check. Run python tests/browser_exams.py with Playwright and Chromium."""
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright


def exercise(page, url):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda dialog: dialog.accept())
    page.set_default_timeout(8000)
    page.goto(url)
    page.fill("#auth-name", "Demo")
    page.fill("#auth-username", "demo")
    page.fill("#auth-password", "practice-demo-2027")
    page.click("#auth-submit")
    page.wait_for_selector("#app")

    def nav(name):
        if page.is_visible("#mobile-toggle"):
            page.click("#mobile-toggle")
        page.click(f'[data-page="{name}"]')

    def save(selector):
        with page.expect_response(lambda r: r.url.endswith('/api/exams')) as response:
            page.click(selector)
        assert response.value.ok

    for width in (1440, 390):
        page.set_viewport_size(dict(width=width, height=900))
        nav('settings')
        for design in ("legacy", "modern"):
            page.select_option("#design-choice", design)
            page.reload()
            page.wait_for_selector("#app")
            expect(page.locator("html")).to_have_attribute("data-design", design)
            expect(page.locator("#design-choice")).to_have_value(design)
        nav("overview")
        page.click("#timer-start")
        for action in ("pause", "resume", "break-start", "break-end", "discard"):
            page.click(f'[data-productivity-timer-action="{action}"]')
        page.wait_for_selector("#timer-start")

    nav("settings")
    payload = dict(format="studytracker.tasks.v1", batch_id="demo",
                   tasks=[dict(external_id="one", title="KKT", subject="Mathematik")])
    with page.expect_response(lambda r: r.url.endswith('/api/import/tasks')) as response:
        page.set_input_files("#import-task-file", dict(name="demo.json", mimeType="application/json",
                                                     buffer=json.dumps(payload).encode()))
    assert response.value.json()['added'] == 1
    nav("board")
    page.click(".task-card [data-task-check]")
    page.wait_for_selector(".task-card [data-task-start]:disabled")
    nav("exams")
    page.fill("[data-form=create] [name=title]", "Optimization")
    page.fill("[data-form=create] [name=deadline]", "2099-01-28")
    save("[data-form=create] button")
    page.click("[data-id=solved]")
    save("[data-exam=select]")
    page.click("[data-exam=attempt]")
    page.fill("#review-json", '{"outcome":"partial","issue":"approach"}')
    save("#review-save-gpt")
    page.select_option("#exam-source", "gpt")
    page.click("[data-id=review]")
    save("[data-exam=retry]")
    expect(page.locator(".exam-row")).to_have_count(1)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.click(".exam-time summary")
    page.fill("[data-form=budget] input", "3.5")
    save("[data-form=budget] button")
    page.reload()
    page.wait_for_selector(".exam-row")
    expect(page.locator("[data-form=budget] input")).to_have_value("3.5")
    page.click(".exam-work > details > summary")
    page.fill("[data-form=edit] [name=deadline]", "2000-01-28")
    save("[data-form=edit] button")
    page.reload()
    page.wait_for_selector("[data-form=create]")
    expect(page.locator(".exam-row")).to_have_count(0)
    page.click("[data-exam=archive]")
    expect(page.locator(".exam-row")).to_have_count(1)
    nav('board')
    page.wait_for_selector(".task-card [data-task-start]:disabled")
    assert not errors, errors


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as playwright:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        url = f"http://127.0.0.1:{port}"
        env = dict(os.environ, STUDYTRACKER_DATA_DIR=tmp, STUDYTRACKER_BACKUP_DIR=tmp+"/backup")
        server = subprocess.Popen(["bash", "start.sh", "--no-browser", "--port", str(port)],
                                  cwd=Path(__file__).resolve().parents[1], env=env)
        try:
            for _ in range(50):
                if server.poll() is not None:
                    raise RuntimeError("Test server failed to start")
                try:
                    with urlopen(url, timeout=1):
                        break
                except OSError:
                    time.sleep(.1)
            else:
                raise RuntimeError("Test server not ready")
            browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
            exercise(browser.new_page(), url)
            browser.close()
            print("Browser checks passed")
        finally:
            server.terminate()
            server.wait()
