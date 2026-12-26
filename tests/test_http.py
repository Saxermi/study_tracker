"""Full local HTTP handler integration tests without external Python dependencies."""
from __future__ import annotations
import json
import tempfile
import threading
import urllib.error
import urllib.request
from http.cookiejar import CookieJar
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import TestCase, mock
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server

class HTTPTests(TestCase):
    def test_delete_one_session_is_profile_scoped(self):
        owner = self.login_admin()['user']['id']
        for seconds in (900, 1800):
            status, result = self.request('/api/sessions', 'POST', {
                'subject_id': 'mathe', 'started_at': server.iso(), 'duration_seconds': seconds})
            self.assertEqual(status, 200)
        selected, kept = result['state']['sessions']
        path = '/api/sessions/' + selected['id']
        credentials = {'username': 'sam', 'password': 'sam-password-1234'}
        self.request('/api/users', 'POST', dict(credentials, display_name='Sam'))
        other = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
        sam = self.request('/api/auth/login', 'POST', credentials, client=other)[1]['user']
        self.assertEqual(self.request(path, 'DELETE', {}, client=other)[0], 404)
        self.assertEqual(self.request(path, 'DELETE', {'expected_user_id': sam['id']})[0], 409)
        self.assertEqual(self.request('/api/state')[1]['state']['sessions'], [selected, kept])
        self.assertEqual(self.request(path, 'DELETE', {'expected_user_id': owner})[0], 200)
        self.assertEqual(self.request('/api/state')[1]['state']['sessions'], [kept])
        self.assertEqual(self.request('/api/state', client=other)[1]['state']['sessions'], [])

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.data_patch = mock.patch.object(server,'DATA_DIR',Path(self.tmp.name)/'data')
        self.backup_patch = mock.patch.object(server,'BACKUP_DIR',Path(self.tmp.name)/'backup')
        self.data_patch.start();self.backup_patch.start()
        server.SESSIONS.clear()
        self.http = ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        self.port = self.http.server_port
        self.thread = threading.Thread(target=self.http.serve_forever,daemon=True)
        self.thread.start()
        self.client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))

    def tearDown(self):
        self.http.shutdown();self.http.server_close();self.thread.join(4)
        self.data_patch.stop();self.backup_patch.stop()
        server.SESSIONS.clear();self.tmp.cleanup()

    def request(self,path,method='GET',body=None,client=None,origin=None):
        hdr={}
        if body is not None:
            hdr['Content-Type']='application/json'
        if origin:
            hdr['Origin']=origin
        req=urllib.request.Request(f'http://127.0.0.1:{self.port}{path}', method=method,
            data=json.dumps(body).encode() if body is not None else None, headers=hdr)
        opener=client or self.client
        try:
            with opener.open(req) as r:
                raw=r.read()
                return r.status, json.loads(raw.decode()) if 'json' in r.headers.get('Content-Type','') else raw
        except urllib.error.HTTPError as e:
            raw=e.read()
            return e.code,json.loads(raw.decode()) if raw else {}

    def login_admin(self):
        s,data=self.request('/api/auth/setup','POST',{'display_name':'Alex','username':'alex','password':'very-secure-password'})
        self.assertEqual(s,200)
        return data

    def test_auth_and_data_isolation(self):
        st, info=self.request('/api/auth/status')
        self.assertTrue(info['setup_required'])
        self.assertEqual(self.request('/api/state')[0],401)
        self.login_admin()
        self.assertEqual(self.request('/api/state')[0],200)
        self.assertEqual(self.request('/api/users')[0],200)
        st, u2=self.request('/api/users','POST',{'display_name':'Sam','username':'sam','password':'sam-password-1234'})
        self.assertEqual(st,200)
        st, task=self.request('/api/tasks','POST',{'title':'Meine Aufgabe','subject_id':'mathe','planned_minutes':60})
        self.assertEqual(st,200)
        self.assertEqual(len(task['state']['tasks']),1)
        other=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
        self.assertEqual(self.request('/api/state',client=other)[0],401)
        self.assertEqual(self.request('/api/auth/login','POST',{'username':'sam','password':'sam-password-1234'},client=other)[0],200)
        st, state2=self.request('/api/state',client=other)
        self.assertEqual(state2['state']['tasks'],[])
        self.assertEqual(self.request('/api/users',client=other)[0],403)
        self.assertEqual(self.request('/api/users','POST',{'display_name':'X','username':'something','password':'strong-password'},client=other)[0],403)

    def test_passwordless_toggle_is_opt_in_reversible_and_account_scoped(self):
        self.assertEqual(self.request('/api/auth/password','PATCH',
                                      {'password_required':False})[0],401)
        self.login_admin()
        before=self.request('/api/state')[1]['revision']
        code, user=self.request('/api/auth/status')
        self.assertTrue(user['user']['password_required'])
        code, task=self.request('/api/tasks','POST',
                               {'title':'Retained study task','subject_id':'mathe'})
        self.assertEqual(code,200)
        original_rev=task['revision']
        code, failure=self.request('/api/auth/password','PATCH',
                                   {'password_required':False,'current_password':'bad-password'})
        self.assertEqual(code,403)
        self.assertTrue(self.request('/api/auth/status')[1]['user']['password_required'])
        code, changed=self.request('/api/auth/password','PATCH',
                                   {'password_required':False,'current_password':'very-secure-password'})
        self.assertEqual(code,200)
        self.assertFalse(changed['user']['password_required'])
        self.assertEqual(self.request('/api/profile/revision')[1]['revision'],original_rev)
        self.assertEqual(self.request('/api/auth/logout','POST',{})[0],200)
        self.assertEqual(self.request('/api/state')[0],401)
        # An omitted password is valid ONLY after explicit opt-in.
        code, signed=self.request('/api/auth/login','POST',{'username':'alex'})
        self.assertEqual(code,200)
        self.assertFalse(signed['user']['password_required'])
        other=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
        self.assertEqual(self.request('/api/auth/login','POST',
                         {'username':'alex','password':''},client=other)[0],200)
        self.assertEqual(self.request('/api/state',client=other)[0],200)
        self.assertEqual(self.request('/api/auth/password','PATCH',
                         {'password_required':True,'new_password':'short'})[0],400)
        self.assertFalse(self.request('/api/auth/status')[1]['user']['password_required'])
        code, changed=self.request('/api/auth/password','PATCH',
                                   {'password_required':True,'new_password':'new-secure-password'})
        self.assertEqual(code,200)
        self.assertTrue(changed['user']['password_required'])
        self.assertEqual(self.request('/api/state',client=other)[0],401)
        self.assertEqual(self.request('/api/auth/logout','POST',{})[0],200)
        self.assertEqual(self.request('/api/auth/login','POST',{'username':'alex'})[0],401)
        self.assertEqual(self.request('/api/auth/login','POST',
                         {'username':'alex','password':'very-secure-password'})[0],401)
        self.assertEqual(self.request('/api/auth/login','POST',
                         {'username':'alex','password':'new-secure-password'})[0],200)
        self.assertEqual(self.request('/api/state')[1]['state']['tasks'][0]['title'],
                         'Retained study task')
        # Other newly created accounts stay password-protected by default.
        code, created=self.request('/api/users','POST',
                                   {'display_name':'Sam','username':'sam',
                                    'password':'sam-secure-password'})
        self.assertEqual(code,200)
        self.assertTrue(created['user']['password_required'])
        self.assertEqual(self.request('/api/auth/login','POST',
                         {'username':'sam','password':''},client=other)[0],401)

    def test_review_sources_and_revision(self):
        self.assertEqual(self.request('/api/profile/revision')[0],401)
        self.login_admin()
        _,first=self.request('/api/state')
        self.assertIsInstance(first['revision'],str)
        code,created=self.request('/api/tasks','POST',{'title':'Simplex','subject_id':'mathe'})
        self.assertEqual(code,200)
        tid=created['task_id']
        code,updated=self.request('/api/tasks/'+tid+'/review','PATCH',
            {'self':{'difficulty':2},'gpt':{'difficulty':3,'outcome':'partial','help_total':4,'help_chatgpt':4}})
        self.assertEqual(code,200)
        self.assertEqual(updated['state']['tasks'][0]['exercise_review']['difficulty'],2)
        self.assertEqual(updated['state']['tasks'][0]['exercise_review_gpt']['difficulty'],3)
        self.assertEqual(self.request('/api/profile/revision')[1]['revision'],updated['revision'])
        self.assertNotEqual(first['revision'],updated['revision'])
        self.assertEqual(self.request('/api/state')[1]['state']['tasks'][0]['exercise_review_gpt']['help_chatgpt'],4)

    def test_exports_task_import_and_csrf(self):
        self.login_admin()
        self.assertEqual(self.request('/api/import/tasks','POST',{'format':'studytracker.tasks.v1','batch_id':'mail-1','tasks':[{'external_id':'mail-1:1','subject':'Mathematik','title':'Kapitel lesen','planned_minutes':40} ]})[0],200)
        status,backup=self.request('/api/export?format=json')
        self.assertEqual(status,200)
        parsed=backup if isinstance(backup,dict) else json.loads(backup)
        self.assertEqual(parsed['data']['tasks'][0]['title'],'Kapitel lesen')
        status,csv=self.request('/api/export?format=csv&kind=tasks')
        self.assertEqual(status,200)
        self.assertIn(b'40',csv)
        self.assertEqual(self.request('/api/settings','PATCH',{'weekly_goal_minutes':60},origin='http://attacker.invalid')[0],403)
        self.assertEqual(self.request('/api/import/backup','POST',parsed)[0],200)

    def test_optional_weekly_routes_and_public_assets(self):
        # Assets are served without granting OS or calendar access.
        for asset in ('/weekly_planner.js','/weekly_planner.css'):
            status, raw = self.request(asset)
            self.assertEqual(status, 200)
            self.assertGreater(len(raw), 100)
        self.assertEqual(self.request('/api/productivity/lectures','POST',{})[0],401)
        self.login_admin()
        status, created=self.request('/api/tasks','POST',{'title':'Worksheet','subject_id':'mathe'})
        self.assertEqual(status,200)
        tid=created['task_id']
        code, plan=self.request('/api/productivity/weekly-plan','PATCH',{
            'week_start':'2026-11-16','outcome_ids':[tid], 'days':{'2026-11-18':[tid]}})
        self.assertEqual(code,200)
        self.assertEqual(plan['state']['productivity']['weekly_plans']['2026-11-16']['outcome_ids'],[tid])
        code, lecture=self.request('/api/productivity/lectures','POST',{
            'title':'Analysis','subject_id':'mathe','weekday':0,
            'start_time':'09:00','end_time':'10:30',
            'first_date':'2026-11-02','last_date':'2026-11-30',
            'timezone':'Europe/Zurich'})
        self.assertEqual(code,200)
        ident=lecture['lecture_id']
        from datetime import datetime, timezone
        with mock.patch.object(server,'now',return_value=datetime(2026,11,16,9,0,tzinfo=timezone.utc)):
            self.assertEqual(self.request('/api/productivity/lectures/'+ident+'/attendance','PATCH',
                {'date':'2026-11-16','status':'attended'})[0],400)
        with mock.patch.object(server,'now',return_value=datetime(2026,11,16,10,0,tzinfo=timezone.utc)):
            self.assertEqual(self.request('/api/productivity/lectures/'+ident+'/attendance','PATCH',
                {'date':'2026-11-16','status':'attended'})[0],200)
        self.assertEqual(self.request('/api/state')[1]['state']['productivity']['lectures'][0]['attendance']['2026-11-16'],'attended')
        self.assertEqual(self.request('/api/productivity/lectures/'+ident,'DELETE',{})[0],200)

if __name__=='__main__':
    import unittest
    unittest.main()
