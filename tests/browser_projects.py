"""Project workflow smoke test against a fresh, isolated local profile."""
import json
import os
import re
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
    page.set_default_timeout(8000)
    page.goto(url)
    page.fill("#auth-name", "Demo")
    page.fill("#auth-username", "demo")
    page.fill("#auth-password", "practice-demo-2027")
    page.click("#auth-submit")
    page.wait_for_selector("#app")
    page.click(".topbar .lang-toggle")
    page.click("#exam-mode")

    def nav(name):
        if page.is_visible("#mobile-toggle"):
            page.click("#mobile-toggle")
        page.click(f'[data-page="{name}"]')

    def save(selector):
        with page.expect_response(lambda r: r.url.endswith('/api/exams')) as response:
            page.click(selector)
        assert response.value.ok, response.value.text()
        return response.value.json()

    def paste(payload):
        page.locator('.exam-intake summary').first.click()
        page.fill("#exam-paste-json", json.dumps(payload))
        return save('[data-exam=paste-import]')

    nav('exams')
    page.fill('[data-form=create] [name=title]', 'AISE')
    page.select_option('[data-form=create] [name=subject_id]', 'mathe')
    page.fill('[data-form=create] [name=deadline]', '2099-01-31')
    eid = save('[data-form=create] button')['exam_id']
    legacy = dict(format='studytracker.tasks.v1', batch_id='legacy',
                  tasks=[dict(external_id='night1', subject_id='mathe', title='AISE Night 01 Setup')])
    paste(legacy)
    page.locator('.exam-work > details > summary').first.click()
    page.select_option('[data-form=edit] [name=kind]', 'project')
    save('[data-form=edit] button')
    expect(page.locator('.project-work')).to_be_visible()
    expect(page.locator('.project-block h3')).to_contain_text('Day 1')
    expect(page.locator('[data-exam=attempt]')).to_have_count(0)
    page.locator('.exam-intake summary').first.click()
    expect(page.locator('#exam-prompt')).to_have_value(re.compile('project_day'))
    page.locator('.exam-intake summary').first.click()
    payload = dict(format='studytracker.tasks.v1', batch_id='workblocks',
                   tasks=[dict(external_id='a',subject_id='mathe',title='Task A',project_day=2),
                          dict(external_id='b',subject_id='mathe',title='Task B',project_day=2),
                          dict(external_id='c',subject_id='mathe',title='Task C',project_day=3,planned_minutes=60)])
    assert paste(payload)['added'] == 3
    expect(page.locator('.project-row')).to_have_count(4)

    def row(name):
        return page.locator('.project-row').filter(has_text=name)

    row('AISE Night 01 Setup').locator('[data-exam=project-complete]').click()
    expect(row('AISE Night 01 Setup')).to_contain_text('Done')
    # Two executable tasks, one blocked and one already done. The later day is eligible.
    paste(dict(format='studytracker.tasks.v1', batch_id='dependencies', tasks=[
        dict(external_id='blocked', subject_id='mathe', title='Q3.4 Forward solve',
             project_day=14, depends_on=['a']),
        dict(external_id='later', subject_id='mathe', title='Independent', project_day=15)]))
    page.click('[data-exam=wall]')
    expect(page.locator('.number-block').filter(has_text='Day 14')).to_contain_text('3.4 🔒')
    page.click('[data-wall=suggest]')
    assert 'Forward solve' not in page.locator('.study-wall').inner_html()
    page.click('[data-wall=details]')
    for name in ("Task B","Task C"):
        page.locator(".paper-sheet li").filter(has_text=name).locator("[data-wall=add]").click()
        expect(page.locator(".day-slip")).to_contain_text(name)
    picks=set()
    for _ in range(2):
        page.click('[data-wall=suggest]')
        picks.add(page.locator('.wall-pick [data-wall=add]').inner_text().strip())
    assert picks=={'+ Task A','+ Independent'}, picks
    save('.wall-pick [data-wall=add]')
    page.click('[data-wall=suggest]')
    save('.wall-pick [data-wall=add]')
    expect(page.locator('[data-wall=suggest]')).to_have_count(0)
    expect(page.locator('.day-slip')).to_contain_text('No other ready tasks')
    save('.day-slip [data-wall=remove]')
    save('.day-slip [data-wall=remove]')
    save(".day-slip [data-wall=remove]")
    save(".day-slip [data-wall=remove]")
    page.click('[data-exam=list]')
    save('[data-exam=project-next-today]')
    for name in ('Task A','Task B'):
        expect(row(name)).to_contain_text('Today')
        row(name).locator('[data-exam=project-complete]').click()
        expect(row(name)).to_contain_text('Done')
    # Advance without waiting for a calendar day or changing the original block.
    expect(page.locator('.project-next')).to_contain_text('Day 3')
    row('Task C').locator('[data-exam=project-today-add]').click()
    expect(row('Task C')).to_contain_text('Today')
    row('Task C').locator('[data-exam=project-focus]').click()
    page.wait_for_selector('[data-productivity-timer-action=pause]')
    page.wait_for_timeout(1200)
    page.click('[data-productivity-timer-action=stop]')
    expect(row('Task C').locator('[data-exam=project-focus]')).to_be_visible()
    nav('exams')
    row('Task C').locator('[data-exam=project-complete]').click()
    expect(row('Task C')).to_contain_text('Done')
    day3=page.locator('.project-block').filter(has_text='Day 3')
    expect(day3).to_contain_text('Task C')
    expect(day3).to_contain_text('1/1')
    assert page.evaluate('(eid)=>state.sessions.some(s=>s.exam_id===eid&&s.exam_task_id&&s.duration_seconds>0)',eid)
    assert paste(payload)['skipped'] == 3
    expect(row('Task C')).to_have_count(1)
    expect(row('Task C')).to_contain_text('Done')
    page.reload()
    expect(row('Task C')).to_contain_text('Done')
    nav('today')
    expect(page.locator('.space-task').filter(has_text='Task C')).to_have_count(1)
    nav('done')
    expect(page.locator('.space-report')).to_contain_text('Project to-dos done')
    nav('exams')
    page.locator('.exam-intake summary').nth(1).click()
    page.fill('[data-form=project-create-task] [name=title]','Manual task')
    page.fill('[data-form=project-create-task] [name=project_day]','15')
    save('[data-form=project-create-task] button')
    expect(row('Manual task')).to_be_visible()
    expect(page.locator('.project-block').filter(has_text='Day 15')).to_contain_text('Manual task')
    for design,width in [('legacy',1440),('modern',390),('folio',320)]:
        nav('settings')
        page.select_option('#design-choice',design)
        page.set_viewport_size(dict(width=width,height=850))
        nav('exams')
        expect(row('Task C')).to_contain_text('Done')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),design
    page.set_viewport_size(dict(width=1440,height=900))
    save('[data-exam=archive-project]')
    expect(page.locator('[data-exam=restore-project]')).to_be_visible()
    expect(row('Task C')).to_contain_text('Done')
    save('[data-exam=restore-project]')
    expect(row('Task C')).to_contain_text('Done')
    assert not errors,errors
    print("Project browser checks passed: conversion, paste, early work, timer, duplicate, archive, layouts.")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as playwright:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        url=f"http://127.0.0.1:{port}"
        env=dict(os.environ,STUDYTRACKER_DATA_DIR=tmp,STUDYTRACKER_BACKUP_DIR=tmp+"/backup")
        server=subprocess.Popen(["bash","start.sh","--no-browser","--port",str(port)],
                                cwd=Path(__file__).resolve().parents[1],env=env)
        try:
            for _ in range(50):
                try:
                    with urlopen(url,timeout=1):
                        break
                except OSError:
                    time.sleep(.1)
            else:
                raise RuntimeError("Test server not ready")
            browser=playwright.chromium.launch(executable_path=shutil.which("chromium"))
            exercise(browser.new_page(),url)
            browser.close()
        finally:
            server.terminate()
            server.wait()
