"""Optional end-to-end smoke check. Run python tests/browser_exams.py with Playwright and Chromium; --through-import stops after validating both exam import methods."""
import json
import re
import os
from pathlib import Path
import shutil
import socket
import sys
import subprocess
import tempfile
import time
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright


def exercise(page, url, through_import=False):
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

    expect(page.locator("html")).to_have_attribute("data-design", "folio")
    for width in (1440, 390):
        page.set_viewport_size(dict(width=width, height=900))
        nav('settings')
        for design in ("legacy", "modern", "folio"):
            page.select_option("#design-choice", design)
            page.reload()
            page.wait_for_selector("#app")
            expect(page.locator("html")).to_have_attribute("data-design", design)
            expect(page.locator("#design-choice")).to_have_value(design)
        page.click(".topbar .theme-toggle")
        page.reload()
        page.wait_for_selector("#app")
        expect(page.locator("html")).to_have_attribute("data-theme", "dark")
        page.click(".topbar .theme-toggle")
        expect(page.locator("html")).to_have_attribute("data-theme", "light")
        nav("overview")
        expect(page.locator(".focus-label i")).to_be_hidden()
        if width == 390:
            page.click("#mobile-toggle")
            page.keyboard.press("Escape")
            expect(page.locator("#sidebar")).to_be_hidden()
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
    expect(page.locator(".status-dot").first).to_be_hidden()
    expect(page.locator(".task-subject .subject-dot")).to_be_visible()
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
    for width in (320, 768, 1101, 1440, 390):
        page.set_viewport_size(dict(width=width, height=900))
        for route in ("board", "settings", "overview", "exams"):
            nav(route)
            expect(page.locator("#page-" + route)).to_be_visible()
            assert page.url.endswith("#" + route)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (route, width)
        expect(page.locator(".exam-row")).to_have_count(1)
    # The original exercise is solved on the board and has a past exam
    # attempt. A retry clears the ink and retains its history.
    page.click('[data-exam=wall]')
    expect(page.locator('[data-wall=numbers]')).to_have_text('Nummern')
    expect(page.locator('.study-wall')).not_to_contain_text('KKT')
    page.click('[data-wall=details]')
    expect(page.locator('.paper-sheet h2')).to_have_text("Ohne Woche")
    expect(page.locator('.paper-sheet .reopened [data-wall=mark]')).to_have_count(1)
    page.click('[data-wall=progress]')
    expect(page.locator('.practice-meter.overall')).to_contain_text('1 davon wieder offen')
    page.click('[data-wall=progress]')
    page.click('[data-wall=edit]')
    page.fill('.wall-edit input', 'Blatt 3')
    save('.wall-edit [type=submit]')
    page.click('[data-wall=edit]')
    expect(page.locator('.paper-sheet h2')).to_have_text('Blatt 3')
    page.click('[data-wall=tomorrow]')
    save('.paper-sheet [data-wall=add]')
    expect(page.locator('.day-slip li')).to_have_count(1)
    page.click('[data-wall=today]')
    expect(page.locator('.day-slip li')).to_have_count(0)
    page.click('[data-wall=suggest]')
    expect(page.locator('.day-slip li')).to_have_count(0)
    save('.wall-pick [data-wall=add]')
    expect(page.locator('.day-slip li')).to_have_count(1)
    expect(page.locator('.paper-sheet li')).to_have_count(1)
    with page.expect_response(lambda r: r.url.endswith('/api/exams')) as response:
        page.locator('.day-slip [data-wall=mark]').press('Enter')
    assert response.value.ok
    page.reload()
    page.wait_for_selector('.paper-sheet .marked [data-wall=retry]')
    expect(page.locator('.day-slip .marked')).to_have_count(1)
    save('.day-slip [data-wall=retry]')
    expect(page.locator('.paper-sheet .reopened [data-wall=mark]')).to_have_count(1)
    page.reload()
    expect(page.locator('.day-slip .reopened')).to_have_count(1)
    expect(page.locator('.marked')).to_have_count(0)
    save('.day-slip [data-wall=remove]')
    expect(page.locator('.day-slip li')).to_have_count(0)
    page.click('[data-exam=list]')
    page.click(".exam-work > details > summary")
    page.fill("[data-form=edit] [name=deadline]", "2000-01-28")
    save("[data-form=edit] button")
    page.reload()
    page.wait_for_selector("[data-form=create]")
    expect(page.locator(".exam-row")).to_have_count(0)
    page.click("[data-exam=archive]")
    expect(page.locator(".exam-row")).to_have_count(1)
    page.click("[data-exam=archive]")
    page.click("[data-exam=wall]")
    expect(page.locator('#wall-exam')).to_have_value('')
    expect(page.locator('.paper-sheet')).to_have_count(0)
    expect(page.locator('#wall-exam option')).to_have_count(1)
    page.click('[data-exam=add-subject][data-id=info]')
    expect(page.locator('[data-form=create] [name=subject_id]')).to_have_value('info')
    expect(page.locator('[data-form=create] [name=deadline]')).to_have_value('')
    # Reuse the same task for two active exams without reviving its archived marks.
    for title in ('Exam A', 'Exam B'):
        if not page.is_visible('[data-form=create]'):
            page.click('.exam-create summary')
        page.select_option('[data-form=create] [name=subject_id]', 'mathe')
        page.fill('[data-form=create] [name=title]', title)
        page.fill('[data-form=create] [name=deadline]', '2099-01-28')
        save('[data-form=create] button')
        save('[data-exam=select]')
    page.click('[data-exam=wall]')
    expect(page.locator('.paper-sheet')).to_have_count(2)
    expect(page.locator('.marked')).to_have_count(0)
    expect(page.locator('.sheet-subject').first).to_contain_text('Exam A')
    page.click('[data-zoom=fit]')
    expect(page.locator('[data-zoom=fit]')).to_have_attribute('aria-pressed', 'true')
    for width, height in ((1440, 900), (390, 844)):
        page.set_viewport_size(dict(width=width, height=height))
        page.click('[data-zoom=fit]')
        assert page.evaluate('''[...document.querySelectorAll('.paper-sheet,.day-slip')].every(el=>{
          const box=el.getBoundingClientRect();
          return box.top>=document.querySelector('.wall-zoom').getBoundingClientRect().bottom-1
            && box.bottom<=innerHeight && box.left>=0 && box.right<=innerWidth;
        })''')
    page.locator('.wall-zoom input[type=range]').fill('55')
    page.locator('.wall-zoom input[type=range]').press('ArrowRight')
    expect(page.locator('.wall-zoom output')).to_have_text('56%')
    requests = []
    page.on('request', lambda r: requests.append(r) if r.url.endswith('/api/exams') else None)
    page.click('[data-wall=choose]')
    choices = page.locator('[data-wall=toggle]')
    page.fill('.wall-date', '2098-12-23')
    expect(page.locator('.wall-zoom output')).to_have_text('56%')
    page.click('.wall-selection [data-wall=today]')
    choices.first.press('Enter')
    choices.first.press('Space')
    expect(choices.first).to_have_attribute('aria-pressed', 'false')
    choices.last.click()
    page.click('[data-wall=clear]')
    expect(page.locator('[data-wall=commit]')).to_be_disabled()
    choices.first.click()
    page.click('[data-wall=cancel]')
    expect(page.locator('.day-slip li')).to_have_count(0)
    page.click('[data-wall=choose]')
    choices.first.click()
    page.select_option('#wall-exam', index=2)
    choices.last.click()
    page.select_option('#wall-exam', '')
    expect(page.locator('[data-wall=toggle][aria-pressed=true]')).to_have_count(2)
    expect(page.locator('.day-slip li')).to_have_count(0)
    assert not requests
    save('[data-wall=commit]')
    expect(page.locator('[data-wall=choose]')).to_be_visible()
    assert len(requests) == 1
    page.click('[data-wall=choose]')
    expect(page.locator('[data-wall=toggle]:disabled')).to_have_count(2)
    page.click('[data-wall=cancel]')
    expect(page.locator('.day-slip li')).to_have_count(2)
    save('.day-slip li:first-child [data-wall=mark]')
    page.reload()
    expect(page.locator('.wall-zoom output')).to_have_text('56%')
    page.click('[data-zoom=more]')
    expect(page.locator('.wall-zoom output')).to_have_text('60%')
    page.locator('.paper-sheet [data-zoom=note]').last.press('Enter')
    expect(page.locator('.wall-zoom output')).to_have_text('100%')
    expect(page.locator('.paper-sheet .marked')).to_have_count(1)
    expect(page.locator('.day-slip .marked')).to_have_count(1)
    page.select_option('#wall-exam', index=2)
    expect(page.locator('.paper-sheet')).to_have_count(1)
    expect(page.locator('.day-slip li')).to_have_count(1)
    expect(page.locator('.marked')).to_have_count(0)
    page.select_option('#wall-exam', '')
    expect(page.locator('.day-slip li')).to_have_count(2)
    page.click('[data-wall=progress]')
    for kind in ('overall', 'course', 'sheet'):
        expect(page.locator('.practice-meter.' + kind)).to_contain_text('1 geübt / 1 offen')
    page.select_option('#wall-exam', index=2)
    expect(page.locator('.practice-meter.overall')).to_contain_text('0 geübt / 1 offen')
    # Three linked parts create just one additional main exercise.
    page.evaluate('''async () => {
      const exam_id = document.querySelector('#wall-exam').value;
      const create = async fields => (await api('/api/tasks','POST',{subject_id:'mathe',...fields})).task_id;
      const parent_id = await create({title:'Aufgabe 4'});
      for(const title of ['a','b','c']){
        const task_id=await create({title,parent_id});
        await api('/api/exams','POST',{action:'select',exam_id,task_id});
      }
    }''')
    page.reload()
    expect(page.locator('.paper-sheet li')).to_have_count(2)
    save('.paper-sheet li:last-child [data-wall=mark]')
    page.click('[data-wall=progress]')
    expect(page.locator('.practice-meter.overall')).to_contain_text('1 geübt / 1 offen')
    nav('board')
    page.wait_for_selector(".task-card [data-task-start]:disabled")
    # Workspaces share exam references, never course completion or time totals.
    nav('exams')
    page.click('[data-wall=progress]')
    page.click('[data-exam=list]')
    page.click('[data-exam=pick]')  # first active exam
    exam_payload = dict(format='studytracker.tasks.v1', batch_id='demo',
                        tasks=[dict(external_id='one', title='Exam only', subject_id='mathe', source_week='Week 2')])
    page.click('.exam-intake summary')
    expect(page.locator('#exam-prompt')).to_have_value(re.compile('source_week'))
    paste = page.locator('#exam-paste-json')
    submit = page.locator('[data-exam=paste-import]')
    # Invalid JSON must remain editable and switching exams must not mix drafts.
    paste.fill('not JSON')
    submit.click()
    expect(page.locator('#exam-paste-status')).to_have_attribute('data-error','true')
    expect(paste).to_have_value('not JSON')
    page.locator('[data-exam=pick]').nth(1).click()
    page.click('.exam-intake summary')
    expect(paste).to_have_value('')
    page.locator('[data-exam=pick]').first.click()
    expect(paste).to_have_value('not JSON')
    expect(paste).to_be_visible()
    # Valid JSON but wrong exam subject must be rejected by the server.
    wrong = json.dumps(dict(exam_payload, tasks=[dict(external_id='bad', title='Wrong subject', subject_id='info')]))
    paste.fill(wrong)
    with page.expect_response(lambda r: r.url.endswith('/api/exams')) as response:
        submit.click()
    assert not response.value.ok
    expect(paste).to_have_value(wrong)
    expect(page.locator('#exam-paste-status')).to_have_attribute('data-error','true')
    expect(page.locator('.exam-row').filter(has_text='Wrong subject')).to_have_count(0)
    # Raw JSON and a whole Markdown fence use the same exam import path.
    for index, raw in enumerate((json.dumps(exam_payload), '\x60\x60\x60json\n'+json.dumps(exam_payload)+'\n\x60\x60\x60')):
        if index:
            page.click('.exam-intake summary')
        paste.fill(raw)
        with page.expect_response(lambda r: r.url.endswith('/api/exams')) as response:
            submit.click()
        assert response.value.ok
        assert response.value.json()['added'] == (1 if index == 0 else 0)
        assert response.value.json()['skipped'] == index
        expect(paste).to_have_value('')
        expect(page.locator('.exam-row').filter(has_text='Exam only')).to_have_count(1)
    # File upload is still available and shares duplicate detection.
    page.click('.exam-intake summary')
    with page.expect_response(lambda r: r.url.endswith('/api/exams')) as response:
        page.set_input_files('#exam-file', dict(name='exam.json', mimeType='application/json',
                                                buffer=json.dumps(exam_payload).encode()))
    assert response.value.ok and response.value.json()['skipped'] == 1
    expect(page.locator('.exam-row').filter(has_text='Exam only')).to_have_count(1)
    assert page.evaluate("state.exam_tasks.filter(t=>t.title==='Exam only').length") == 1
    assert page.evaluate("state.tasks.filter(t=>t.title==='Exam only').length") == 0
    expect(page.locator('.exam-row').filter(has_text='Exam only')).to_contain_text('Bereits importiert')
    if through_import:
        assert not errors, errors
        print("Exam JSON paste, validation, scope and file upload passed")
        return
    page.click('[data-exam=wall]')
    sheet = page.locator('.paper-sheet').filter(has_text='Exam only')
    expect(sheet.locator('h2')).to_have_text('Week 2')
    page.click('[data-wall=edit]')
    form = page.locator('.wall-edit').filter(has_text='Exam only')
    form.locator('input').fill('Blatt 8')
    form.locator('[type=submit]').click()
    expect(sheet.locator('h2')).to_have_text('Blatt 8')
    page.reload()
    expect(sheet.locator('h2')).to_have_text('Blatt 8')
    page.click('[data-wall=edit]')
    form.locator('[data-wall=reset]').click()
    expect(sheet.locator('h2')).to_have_text('Week 2')
    page.click('[data-exam=list]')
    page.evaluate("""async () => {
      for(const exam_time of [false,true]){
        await api('/api/sessions','POST',{subject_id:'mathe',exam_time,
          started_at:new Date(Date.now()-86400000).toISOString(),duration_seconds:exam_time?3600:7200});
      }
    }""")
    page.reload()
    nav('insights')
    expect(page.locator('[data-seconds="7200"]')).to_have_count(1)
    page.check('#hours-mixed')
    expect(page.locator('[data-seconds="10800"]')).to_have_count(1)
    for design, width in [('legacy', 1440), ('modern', 390), ('folio', 320)]:
        nav('settings')
        page.select_option('#design-choice', design)
        page.set_viewport_size(dict(width=width,height=850))
        page.click('#exam-mode')
        page.reload()
        expect(page.locator('#exam-mode')).to_have_attribute('aria-checked','true')
        nav('insights')
        expect(page.locator('[data-seconds="3600"]')).to_have_count(1)
        page.check('#hours-mixed')
        expect(page.locator('[data-seconds="10800"]')).to_have_count(1)
        for route in ['overview','today','week','done','board']:
            nav(route)
            expect(page.locator('.space-view')).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), (design,route)
        task = page.locator('.space-task').filter(has_text='Exam only')
        task.locator('[data-space=mark]').click()
        expect(task.locator('[data-space=retry]')).to_be_visible()
        nav('exams')
        page.click('.exam-intake summary')
        page.select_option('#repeat-source', label='Week 2')
        save('[data-exam=repeat-group]')
        page.click('.exam-intake summary')
        save('[data-exam=repeat-group]')
        page.click('[data-exam=wall]')
        expect(page.locator('.reopened').filter(has_text='Exam only')).to_have_count(1)
        page.click('[data-exam=list]')
        nav('board')
        expect(task.locator('[data-space=mark]')).to_be_visible()
        page.click('#exam-mode')
        expect(page.locator('#kanban')).to_be_visible()
        expect(page.locator('.task-card').filter(has_text='Exam only')).to_have_count(0)
    nav('overview')
    page.click('#exam-mode')
    nav('board')
    exam_card=page.locator('.space-task').filter(has_text='Exam only')
    ref=json.loads(exam_card.locator('[data-space=focus]').get_attribute('data-ref'))
    exam_card.locator('[data-space=focus]').click()
    page.wait_for_selector('[data-productivity-timer-action=pause]')
    assert page.evaluate('[state.active_timer.exam_id,state.active_timer.exam_task_id]')==ref
    assert page.evaluate('state.active_timer.task_id') is None
    expect(page.locator('[data-productivity-timer-action=finish]')).to_be_disabled()
    page.click('#productivity-focus-exit')
    page.click('#exam-mode')
    page.reload()
    nav('overview')
    page.wait_for_timeout(1200)
    page.click('#timer-stop')
    expect(page.locator('#timer-start')).to_be_visible()
    assert not page.evaluate('state.sessions.some(s=>s.source==="timer"&&s.exam_time)')
    page.click('#exam-mode')
    saved=page.evaluate('state.sessions.find(s=>s.source==="timer"&&s.exam_time)')
    assert [saved['exam_id'],saved['exam_task_id']]==ref
    nav('board')
    expect(exam_card.locator('[data-exam-focus-seconds]')).to_have_attribute('data-exam-focus-seconds',str(saved['duration_seconds']))
    nav('overview')
    page.select_option('#timer-subject','mathe')
    page.select_option('#timer-task',json.dumps(ref,separators=(',',':')))
    page.click('#timer-start')
    page.wait_for_selector('[data-productivity-timer-action=pause]')
    assert page.evaluate('[state.active_timer.exam_id,state.active_timer.exam_task_id]')==ref
    page.wait_for_timeout(1200)
    page.click('[data-productivity-timer-action=stop]')
    expect(page.locator('#timer-start')).to_be_visible()
    assert page.evaluate('state.sessions.filter(s=>s.source==="timer"&&s.exam_task_id).length')==2
    page.select_option('#timer-task','')
    page.click('#timer-start')
    page.wait_for_selector('[data-productivity-timer-action=pause]')
    assert page.evaluate('[state.active_timer.exam_id,state.active_timer.exam_task_id]')==[None,None]
    page.wait_for_timeout(1200)
    page.click('[data-productivity-timer-action=stop]')
    expect(page.locator('#timer-start')).to_be_visible()
    assert page.evaluate('state.sessions.some(s=>s.source==="timer"&&s.exam_time&&!s.exam_id)')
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
            exercise(browser.new_page(), url, through_import="--through-import" in sys.argv)
            browser.close()
            print("Browser checks passed")
        finally:
            server.terminate()
            server.wait()
