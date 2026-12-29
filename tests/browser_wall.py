"""Wall and linked rating smoke test against a fresh, isolated local profile."""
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
    save('[data-form=create] button')['exam_id']
    topics = ['Interpolation','Convergence of Chebychev Interpolants','Numerical stability']
    tasks = [dict(external_id=str(i), subject_id='mathe',
                  title=f'Problem {i//3+1}-{i%3+1} · {topics[i%3]}',
                  source_week=f'Week {i//3+1}') for i in range(24)]
    tasks[1]['title']='Problem 1-1 · Other topic'
    tasks[2]['title']='No number here'
    tasks[3]['title']='11.4 Hidden topic'
    tasks[4]['title']='Problem 6-10 Interpolation'
    tasks[5]['depends_on']=['0']
    paste(dict(format='studytracker.tasks.v1',batch_id='wall',tasks=tasks))
    page.click('[data-exam=wall]')
    expect(page.locator('[data-wall=numbers]')).to_have_attribute('aria-pressed','true')
    expect(page.locator('.number-block')).to_have_count(8)
    assert page.locator('.paper-sheet').count()<8
    expect(page.locator('.number-block sup')).to_have_count(2)
    numbers=page.locator('.number-block [data-wall=reveal]')
    expect(numbers.nth(2)).to_have_text('#3')
    expect(numbers.nth(3)).to_have_text('11.4')
    expect(numbers.nth(4)).to_have_text('6-10')
    expect(numbers.nth(5)).to_contain_text('🔒')
    numbers.first.click()
    expect(page.locator('#modal-title')).to_contain_text('Interpolation')
    page.click('#modal-close')
    save('.paper-sheet [data-wall=mark]')
    expect(numbers.nth(5)).not_to_contain_text('🔒')
    save('.paper-sheet [data-wall=retry]')
    save('.paper-sheet [data-wall=add]')
    expect(numbers.nth(5)).to_contain_text('🔒')
    page.click('[data-wall=suggest]')
    def blind():
        html=page.locator('.study-wall').inner_html()
        assert all(word not in html for word in topics+['Hidden topic','Other topic','No number here'])
    blind()
    page.click('[data-wall=choose]')
    blind()
    page.click('[data-wall=cancel]')
    page.click('[data-wall=details]')
    page.reload()
    expect(page.locator('[data-wall=details]')).to_have_attribute('aria-pressed','true')
    expect(page.locator('.paper-sheet').first).to_contain_text('Interpolation')
    page.set_viewport_size(dict(width=1440,height=900))
    if os.getenv('SCREENSHOTS'):
        page.evaluate('document.fonts.ready')
        page.screenshot(path=Path(os.environ['SCREENSHOTS'])/'titles.png')
    page.click('[data-wall=numbers]')
    page.reload()
    expect(page.locator('[data-wall=numbers]')).to_have_attribute('aria-pressed','true')
    blind()
    if os.getenv('SCREENSHOTS'):
        page.evaluate('document.fonts.ready')
        page.screenshot(path=Path(os.environ['SCREENSHOTS'])/'numbers.png')
    for design in ('folio','modern','legacy'):
        if design!='folio':
            nav('settings')
            page.select_option('#design-choice',design)
            nav('exams')
        for w,h in [(2048,1120),(1280,720),(390,844)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.click('[data-zoom=fit]' if w>400 else '[data-zoom=reset]')
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(350)
            assert page.evaluate("""document.documentElement.scrollWidth<=innerWidth &&
              [...document.querySelectorAll('.paper-sheet,.day-slip')].every(el=>{
                const box=el.getBoundingClientRect();
                return box.left>=0 && box.right<=innerWidth && (innerWidth<400 || box.bottom<=innerHeight);
              })"""), (design,w)
            if design=='folio':
                assert page.locator('.study-wall').bounding_box()['width']>=.92*w
                if os.getenv('SCREENSHOTS'):
                    page.screenshot(path=Path(os.environ['SCREENSHOTS'])/f'after-{w}.png')
            page.locator('.wall-zoom input[type=range]').fill('103')
            assert page.evaluate("""document.querySelector('.day-slip').getBoundingClientRect().right<=innerWidth
                && document.documentElement.scrollWidth<=innerWidth""")
    page.set_viewport_size(dict(width=1280,height=720))
    nav('settings')
    page.select_option('#design-choice','folio')
    nav('exams')
    page.click('[data-zoom=reset]')
    expect(page.locator('.reopened .wall-tick:empty')).to_have_count(2)
    save('.day-slip [data-wall=mark]')
    save('.day-slip [data-wall=retry]')
    page.click('[data-exam=list]')
    page.click('[data-exam=attempt]')
    page.fill('#review-json','{"outcome":"partial","difficulty":5,"help_total":4,"strength":"Prior marker"}')
    save('#review-save-gpt')
    paste(dict(format='studytracker.tasks.v1',batch_id='repeat',tasks=[dict(tasks[0],external_id='repeat')]))
    row=page.locator('.exam-row').filter(has_text='Possible match').last
    expect(row.locator('select')).to_have_value('')
    row.locator('select').select_option(index=1)
    row.locator('[data-exam=previous]').click()
    expect(page.locator('#modal-content')).to_contain_text('Prior marker')
    page.click('#modal-close')
    row.locator('[data-exam=attempt]').click()
    expect(page.locator('#review-json')).to_have_value('')
    expect(page.locator('#review-form')).not_to_contain_text('Prior marker')
    page.fill('#review-json','{"outcome":"correct","difficulty":3,"help_total":0}')
    save('#review-save-gpt')
    expect(page.locator('#modal-content')).to_contain_text('Prior marker')
    expect(page.locator('#modal-content')).to_contain_text('-4')
    if os.getenv('SCREENSHOTS'):
        page.screenshot(path=Path(os.environ['SCREENSHOTS'])/'comparison.png')
    page.click('#modal-close')
    page.click('[data-exam=wall]')
    page.reload()
    page.click('[data-wall=progress]')
    expect(page.locator('.practice-report.attempt-history article')).to_have_count(1)
    expect(page.locator('.practice-report.attempt-history')).to_contain_text('-2')
    if os.getenv('SCREENSHOTS'):
        page.locator('.practice-report.attempt-history').screenshot(path=Path(os.environ['SCREENSHOTS'])/'progress.png')
    assert not errors, errors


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
