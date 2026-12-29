"""Exam phase planner smoke test against a fresh, isolated local profile."""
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
    page.on("pageerror", lambda e: (print(e,flush=True),errors.append(str(e))))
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

    from datetime import date, timedelta
    start=date.today().replace(day=1)+timedelta(days=32)
    start=start.replace(day=1)
    end=(start+timedelta(days=32)).replace(day=18)
    def day(n):
        return start.replace(day=n).isoformat()
    def pick(n, action='place'):
        return f'[data-date="{day(n)}"] [data-phase={action}]'
    def settle():
        for _ in range(100):
            if page.evaluate("pendingMutations===0"):
                return
            page.wait_for_timeout(30)
        raise AssertionError("Save pending")
    def write(selector):
        with page.expect_response(lambda r:r.url.endswith('/api/exam-phase')) as res:
            page.click(selector)
        assert res.value.ok,res.value.text()
        settle()

    page.set_viewport_size(dict(width=1600,height=1000))
    nav('exams')
    page.click('#exam-mode')
    expect(page.locator('[data-phase=open]')).to_have_count(0)
    page.click('#exam-mode')
    for i,(sid,title,deadline) in enumerate([('mathe','Numerical methods',day(19)),('physik','Physics II',end.isoformat())]):
        if i:
            page.click('.exam-create summary')
        page.fill('[data-form=create] [name=title]', title)
        page.select_option('[data-form=create] [name=subject_id]',sid)
        page.fill('[data-form=create] [name=deadline]',deadline)
        save('[data-form=create] button')
    page.click('[data-phase=open]')
    with page.expect_response(lambda r:r.url.endswith('/api/exam-phase')):
        page.fill('#pc-start',day(1))
    settle()
    expect(page.locator('.pc-month')).to_have_count(2)
    expect(page.locator('.pc-exam')).to_have_count(2)
    page.once('dialog',lambda d:d.accept('MKS'))
    write('[data-phase=alias][data-sid=mathe]')
    for sid,days in [('mathe',[2,2,3,6,7,10,13,16,17,18]),('physik',[2,4,6,8,11,13,15,17,21,22,24])]:
        page.click(f'[data-phase=course][data-sid={sid}]')
        for n in days:
            write(pick(n))
    write(pick(2,'up')+'[data-index="2"]')
    write(pick(2,'remove'))
    expect(page.locator('[data-date="'+day(2)+'"] .pc-block')).to_have_count(2)
    write(pick(2,'down')+':enabled')
    expect(page.locator('[data-date="'+day(2)+'"] .pc-block').first).to_contain_text('MKS')
    page.evaluate("""key=>{const cell=document.querySelector(key);cell.click();cell.click()}""",pick(23))
    expect(page.locator('[data-date="'+day(23)+'"] .pc-block')).to_have_count(2)
    page.click('[data-phase=free]')
    for n in (5,12,19,19,19,26):
        write(pick(n))
    expect(page.locator('.pc-free .pc-exam')).to_have_count(1)
    page.click('[data-phase=mark]')
    for n in (10,15):
        page.click(pick(n))
        page.fill('#pc-text','First review')
        write('[data-phase=store]')
    page.click(pick(10,'edit'))
    page.fill('#pc-text','Practice set complete')
    write('[data-phase=store]')
    page.click(pick(15,'edit'))
    write('[data-phase=delete]')
    expect(page.locator('.pc-mark')).to_have_text('⚑ MKS · Practice set complete')
    page.click('[data-phase=import]')
    events=[dict(id='train',date=day(9),kind='event',title='Train to Zurich',start='09:00',end='10:30'),
            dict(id='trip',date=day(14),kind='blocked',title='Family day')]
    payload=json.dumps(dict(format='studytracker.calendar.v1',events=events))
    page.fill('#pc-json',payload.replace('09:00','25:00'))
    page.click('[data-phase=preview]')
    expect(page.locator('#pc-preview')).to_contain_text('Invalid')
    expect(page.locator('[data-phase=confirm]')).to_be_disabled()
    page.fill('#pc-json',payload)
    page.click('[data-phase=preview]')
    expect(page.locator('#pc-preview')).to_contain_text('2 new')
    expect(page.locator('.pc-event')).to_have_count(0)
    out=os.getenv('SCREENSHOTS')
    if out:
        page.screenshot(path=out+'/import.png')
    write('[data-phase=confirm]')
    expect(page.locator('.pc-event')).to_have_count(2)
    expect(page.locator('.block-count b')).to_have_text(['9','0','13'])
    page.click('[data-phase=import]')
    page.fill('#pc-json',payload)
    page.click('[data-phase=preview]')
    expect(page.locator('#pc-preview')).to_contain_text('2 already')
    expect(page.locator('[data-phase=confirm]')).to_be_disabled()
    page.click('#modal-close')
    page.reload()
    page.click('[data-phase=open]')
    expect(page.locator('.pc-event')).to_have_count(2)
    expect(page.locator('.block-count b')).to_have_text(['9','0','13'])
    expect(page.locator('.pc-free')).to_have_count(4)
    if out:
        page.screenshot(path=out+'/month.png')
        page.pdf(path=out+'/phase.pdf',prefer_css_page_size=True,print_background=True)
        import fitz
        with fitz.open(out+'/phase.pdf') as pdf:
            assert len(pdf)==2 and all(840<p.rect.width<844 and 593<p.rect.height<597 for p in pdf)
            text=' '.join(' '.join(p.get_text() for p in pdf).split())
            for word in ['MKS','Numerical','Physics II','Train to','Practice set','FREE','Family day']:
                assert word in text,word
            assert 'Import events' not in text and 'Overview' not in text
            pdf[0].get_pixmap(matrix=fitz.Matrix(1.5,1.5)).save(out+'/print.png')
    page.click('[data-phase=back]')
    page.click('.exam-work > details > summary')
    updated=(end+timedelta(days=31)).isoformat()
    page.fill('[data-form=edit] [name=deadline]',updated)
    save('[data-form=edit] button')
    page.click('[data-phase=open]')
    expect(page.locator('.pc-month')).to_have_count(3)
    expect(page.locator('.pc-exam')).to_have_count(2)
    page.click('.topbar .lang-toggle')
    expect(page.locator('.phase h1')).to_have_text('Prüfungsplan')
    for design,w in [('legacy',1440),('modern',1280),('folio',390)]:
        nav('settings')
        page.select_option('#design-choice',design)
        page.set_viewport_size(dict(width=w,height=850))
        nav('exams')
        expect(page.locator('.pc-grid')).to_have_count(3)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),design
    assert not errors,errors
    print('Phase browser checks passed')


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
