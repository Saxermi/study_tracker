"""Overview and accomplishments smoke test against a fresh, isolated local profile."""
import json
from datetime import date, timedelta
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
    page.fill('[data-form=create] [name=title]', 'Numerical Methods')
    page.select_option('[data-form=create] [name=subject_id]', 'mathe')
    page.fill('[data-form=create] [name=deadline]', (date.today()+timedelta(days=24)).isoformat())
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
    # The same numbered exercise feeds the day note, focus timer and progress.
    page.set_viewport_size(dict(width=1440,height=1050))
    nav('done')
    expect(page.locator('.paper-count p')).to_contain_text('0 / 24')
    nav('exams')
    for _ in range(8):
        save('.paper-sheet li:not(.marked) [data-wall=mark]')
    save('.paper-sheet li:not(.marked) [data-wall=add]')
    # Follow the same task to the end of the note and remove its neighbour.
    save('.paper-sheet li:not(.marked) [data-wall=add]')
    nav('overview')
    slip=page.locator('.overview-slip')
    first=slip.locator('[data-wall=down]').first
    task=first.get_attribute('data-key')
    first.press('Enter')
    moved=slip.locator('[data-wall=up]').last
    expect(moved).to_have_attribute('data-key',task)
    expect(moved).to_be_focused()
    slip.locator('[data-wall=remove]').first.press('Enter')
    expect(slip.locator('[data-wall=remove]')).to_have_count(1)
    expect(slip.locator('[data-wall=remove]')).to_be_focused()
    page.click('[data-space=planner]')
    expect(page.locator('.pc-grid').first).to_be_visible()
    page.click('[data-phase=course][data-sid=mathe]')
    for i in range(2):
        page.locator('.pc-target').nth(0).click()
        expect(page.locator('.block-count b').first).to_have_text(str(i+1))
    page.click('[data-phase=course][data-sid=physik]')
    page.locator('.pc-target').nth(1).click()
    expect(page.locator('.pc-block')).to_have_count(3)
    page.select_option('#block-month',index=1)
    expect(page.locator('.block-count b').first).to_have_text('2')
    # Navigate via the regular sidebar.
    nav('overview')
    expect(page.locator('.exam-agenda b')).to_have_count(3)
    out=os.getenv('SCREENSHOTS')
    if out:
        page.wait_for_selector('#toast.show',state='detached')
        page.screenshot(path=Path(out)/'daily-overview.png',full_page=True)
    page.press('.overview-slip [data-wall=mark]', 'Enter')
    expect(page.locator('.overview-slip [data-wall=retry]')).to_be_focused()
    expect(page.locator('.overview-slip .marked')).to_have_count(1)
    page.click('.overview-slip [data-space=wall]')
    page.press('#page-exams .day-slip [data-wall=retry]', 'Enter')
    expect(page.locator('#page-exams .day-slip [data-wall=mark]')).to_be_focused()
    if out:
        page.wait_for_selector('#toast.show',state='detached')
        page.screenshot(path=Path(out)/'daily-wall.png')
    nav('overview')
    expect(page.locator('.overview-slip .reopened')).to_have_count(1)
    ref=page.locator('[data-space=focus]').get_attribute('data-ref')
    page.click('[data-space=focus]')
    expect(page.locator('.focus-paper')).to_contain_text('Problem 3-3')
    assert page.evaluate('[state.active_timer.exam_id,state.active_timer.exam_task_id]')==json.loads(ref)
    expect(page.locator('#productivity-focus-title')).to_contain_text('Problem 3-3')
    finish=page.locator('[data-productivity-timer-action=finish]')
    expect(finish).to_be_enabled(timeout=1000)
    note=page.locator('#productivity-resume-note')
    expect(note).to_be_editable(timeout=1200)
    note.press_sequentially('Continue at part B')
    def save_note():
        with page.expect_response(lambda r:r.url.endswith('/api/exams')) as response:
            page.click('#productivity-resume-save')
        assert response.value.ok
    save_note()
    note.press('End')
    note.press_sequentially(' - check indices')
    page.click('[data-productivity-timer-action=pause]')
    expect(note).to_have_value('Continue at part B - check indices')
    save_note()
    if os.getenv('SCREENSHOTS'):
        page.wait_for_selector('#toast.show',state='detached')
        page.screenshot(path=Path(os.environ['SCREENSHOTS'])/'resume.png')
    page.reload()
    page.click('.focus-paper')
    expect(note).to_have_value('Continue at part B - check indices')
    page.click('[data-productivity-timer-action=resume]')
    page.click('#productivity-focus-exit')
    page.wait_for_timeout(1200)
    expect(page.locator('#paper-clock')).not_to_have_text('00:00:00')
    out=os.getenv('SCREENSHOTS')
    if out:
        page.wait_for_selector('#toast.show',state='detached')
        page.screenshot(path=Path(out)/'overview.png',full_page=True)
    page.click('.focus-paper')
    expect(finish).to_be_visible()
    assert page.evaluate('state.sessions.length')==0
    note.press('End')
    note.press_sequentially(' first')
    page.click('[data-productivity-timer-action=stop]')
    expect(page.locator('.focus-paper')).to_have_count(0)
    assert page.evaluate('state.sessions.filter(s=>s.exam_task_id).length')==1
    page.reload()
    expect(page.locator('.overview-slip [data-wall=mark]')).to_have_count(1)
    page.click('[data-space=focus]')
    page.wait_for_timeout(1200)
    if out:
        page.wait_for_selector('#toast.show',state='detached')
    expect(note).to_have_value('Continue at part B - check indices first')
    expect(page.locator('#marker-sound input')).not_to_be_checked()
    page.check('#marker-sound input')
    if out:
        page.screenshot(path=Path(out)/'focus-ready.png')
    page.evaluate("""()=>{
      window.framesSeen=[];
      const start=AudioBufferSourceNode.prototype.start;
      window.markerStarts=0;
      AudioBufferSourceNode.prototype.start=function(...args){
        window.markerStarts++;
        return start.apply(this,args);
      };
      function sample(t){
        const ink=document.querySelector('#productivity-focus-title.focus-completed span');
        if(document.querySelector('#review-form'))return;
        if(ink){
          const rect=ink.getBoundingClientRect(),style=getComputedStyle(ink);
          framesSeen.push([t,parseFloat(style.backgroundSize),
            document.elementFromPoint(rect.x+8,rect.y+rect.height/2)===ink,
            style.backgroundImage.includes('linear-gradient')]);
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }""")
    finish.dblclick()
    expect(page.locator('#productivity-focus-title.focus-completed span')).to_be_visible()
    page.wait_for_timeout(470)
    if out:
        page.screenshot(path=Path(out)/'focus-swipe.png')
    expect(page.locator('#review-json')).to_have_value('')
    samples=page.evaluate('framesSeen')
    assert samples[-1][0]-samples[0][0]>=650 and all(f[2] and f[3] for f in samples)
    assert samples[0][1]<20 and samples[-1][1]>95 and any(20<f[1]<90 for f in samples)
    print('Marker audio starts:',page.evaluate('markerStarts'))
    print('Visible marker ms:',samples[-1][0]-samples[0][0])
    if out:
        page.wait_for_selector('#toast.show',state='detached')
        page.screenshot(path=Path(out)/'focus-review.png')
    page.fill('#review-json','{"outcome":"partial","difficulty":5,"strength":"Prior marker"}')
    save('#review-save-gpt')
    attempts='state.exams[0].items.find(i=>i.task_id==='+json.dumps(json.loads(ref)[1])+').attempts'
    assert len(page.evaluate(attempts))==2
    assert page.evaluate('state.sessions.filter(s=>s.exam_task_id).length')==2
    def history(selector):
        page.click(selector)
        expect(page.locator('#modal-content')).to_contain_text('Prior marker')
        expect(page.locator('#review-form')).to_have_count(0)
        if out and selector.startswith('.overview-slip'):
            page.screenshot(path=Path(out)/'attempt-history.png')
        page.click('#modal-close')
        assert len(page.evaluate(attempts))==2
    history('.overview-slip [data-wall=reveal]')
    nav('board')
    history('#page-board [data-space=history][data-ref=\''+ref+'\']')
    nav('exams')
    history('#page-exams .day-slip [data-wall=reveal]')
    history('#page-exams .paper-sheet [data-wall=reveal][data-key=\''+ref+'\']')
    page.click('[data-wall=details]')
    history('#page-exams .day-slip [data-wall=reveal]')
    page.click('[data-wall=numbers]')
    nav('overview')
    page.click('.overview-slip [data-wall=retry]')
    page.click('.topbar .lang-toggle')
    page.emulate_media(reduced_motion='reduce')
    page.click('[data-space=focus]')
    expect(finish).to_contain_text('Aufgabe')
    page.wait_for_timeout(1200)
    expect(page.locator('#marker-sound')).to_be_hidden()
    page.evaluate('window.framesSeen=[]')
    page.evaluate("document.addEventListener('animationstart',e=>framesSeen.push(e.animationName))")
    finish.click()
    expect(page.locator('#review-form')).not_to_contain_text('Prior marker')
    expect(page.locator('#review-json')).to_have_value('')
    assert 'focus-marker' not in page.evaluate('framesSeen')
    page.select_option('#review-form .baseline-choice select',index=1)
    page.fill('#review-json','{"outcome":"correct","difficulty":3}')
    save('#review-save-gpt')
    expect(page.locator('#modal-content')).to_contain_text('Prior marker')
    page.click('#modal-close')
    assert len(page.evaluate(attempts))==3
    page.click('.topbar .lang-toggle')
    page.click('.overview-slip [data-wall=retry]')
    page.press('.overview-slip [data-wall=remove]', 'Enter')
    expect(page.locator('.overview-slip [data-space=wall]')).to_be_focused()
    expect(page.locator('.overview-slip li')).to_have_count(0)
    nav('exams')
    expect(page.locator('#page-exams .day-slip li')).to_have_count(0)
    nav('done')
    expect(page.locator('.paper-count p')).to_contain_text('8 / 24')
    if out:
        page.wait_for_timeout(350)
        page.wait_for_selector('#toast.show',state='detached')
        page.screenshot(path=Path(out)/'accomplishments.png')
    for width in (390,1280):
        page.set_viewport_size(dict(width=width,height=850))
        for route in ('overview','done'):
            nav(route)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(route,width)
    assert not errors, errors
    print('Overview checks passed')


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
