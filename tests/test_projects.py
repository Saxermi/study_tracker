"""Project to-dos stay independent from exam attempts and soft work blocks."""
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

import server


class ProjectTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for key in ('DATA_DIR', 'BACKUP_DIR'):
            p = patch.object(server, key, Path(tmp.name) / key)
            p.start()
            self.addCleanup(p.stop)
        self.user = server.create_user(dict(username='tester', display_name='Test',
                                            password='test-password-123'), first=True)['id']
        self.eid = self.call('create', kind='project', title='AISE', subject_id='mathe',
                             deadline='2027-01-31')['exam_id']

    def call(self, action, /, **fields):
        return server.mutate(self.user, 'POST', '/api/exams', dict(action=action, **fields))

    def project(self, action, /, **fields):
        return self.call(action, exam_id=self.eid, **fields)

    def add(self, rows, batch='plan'):
        return self.project('import', payload=dict(format='studytracker.tasks.v1', batch_id=batch,
                            tasks=[dict(subject_id='mathe', **r) for r in rows]))

    def test_focus_completion_is_a_project_check_not_an_attempt(self):
        tid=self.add([dict(external_id='a',title='Setup',project_day=1)])['state']['exams'][0]['items'][0]['task_id']
        server.mutate(self.user,'POST','/api/timer/start',dict(subject_id='mathe',exam_time=True,
                      exam_id=self.eid,exam_task_id=tid))
        with patch.object(server,'now',return_value=server.now()+timedelta(seconds=60)):
            result=server.mutate(self.user,'POST','/api/timer/stop',dict(complete_task=True))
        item=result['state']['exams'][0]['items'][0]
        self.assertTrue(item['project_completed_at'])
        self.assertEqual(item['attempts'],[])
        self.assertNotIn('focus_attempt',result)
        self.assertEqual(result['state']['sessions'][0]['exam_task_id'],tid)

    def test_ready_tasks_ignore_block_order_and_follow_reopening(self):
        state = self.add([dict(external_id='a', title='Q3.3 Setup', project_day=1),
                          dict(external_id='b', title='Q3.4 Solve', depends_on=['a'], project_day=14),
                          dict(external_id='c', title='Legacy', description='Dependencies: Q3.3'),
                          dict(external_id='d', title='Independent', project_day=15),
                          dict(external_id='e', title='Missing', depends_on=['missing'])])['state']
        tid = state['exams'][0]['items'][0]['task_id']

        def blocked(state):
            rows = server.wall_view(server.validate_backup(state))['exams'][0]['wall_rows']
            return [i for i,r in enumerate(rows) if r.get('blocked')]

        self.assertEqual(blocked(state), [1,2,4])
        self.assertEqual(blocked(self.project('project-complete', task_id=tid)['state']), [4])
        self.assertEqual(blocked(self.project('project-reopen', task_id=tid)['state']), [1,2,4])

    def test_future_block_pull_forward_completion_and_duplicate(self):
        rows = [dict(external_id='a', title='A', project_day=2), dict(external_id='b', title='B', project_day=2),
                dict(external_id='c', title='C', project_day=3, planned_minutes=60)]
        view = self.add(rows)['state']
        exam = view['exams'][0]
        a,b,c = [i['task_id'] for i in exam['items']]
        self.project('wall-add', task_id=a, date='2027-01-02')
        self.project('project-complete', task_id=a)
        self.project('project-complete', task_id=b)
        # Pull forward C while still on the date intended for block two.
        self.project('wall-add', task_id=c, date='2027-01-02')
        base=server.now()
        server.mutate(self.user,'POST','/api/timer/start',dict(subject_id='mathe',exam_time=True,
                      exam_id=self.eid,exam_task_id=c,title='C'))
        with patch.object(server,'now',return_value=base+timedelta(seconds=60)):
            server.mutate(self.user,'POST','/api/timer/stop',{})
        self.project('wall-mark',task_id=c)
        state=server.load_profile(self.user)
        items=state['exams'][0]['items']
        self.assertTrue(all(i['project_completed_at'] for i in items))
        self.assertTrue(all(not i['done'] and not i['attempts'] for i in items))
        self.assertEqual(server.task(state,c)['project_day'],3)
        self.assertEqual(state['sessions'][-1]['exam_task_id'],c)
        self.assertEqual(state['exams'][0]['wall']['days']['2027-01-02'],[a,c])
        self.assertEqual(self.add(rows)['skipped'],3)
        self.assertEqual(self.add(rows,'new-batch')['skipped'],3)
        restored=server.validate_backup(server.load_profile(self.user))
        self.assertEqual(restored['exams'],state['exams'])
        self.assertEqual(restored['sessions'],state['sessions'])
        self.assertEqual(len(server.wall_rows(restored,restored['exams'][0])),3)
        self.project('project-reopen',task_id=c)
        self.assertFalse(server.load_profile(self.user)['exams'][0]['items'][2]['project_completed_at'])
        self.assertEqual(len(server.load_profile(self.user)['sessions']),1)

    def test_conversion_preserves_practice_history_and_original_label(self):
        self.project('edit',title='AISE',deadline='2027-01-31',kind='exam')
        self.add([dict(external_id='night2',title='AISE Night 02 — work')])
        tid=server.load_profile(self.user)['exams'][0]['items'][0]['task_id']
        self.project('attempt',task_id=tid,self={'outcome':'correct'})
        original=server.load_profile(self.user)['exams'][0]['items'][0]
        self.project('edit',title='AISE',deadline='2027-01-31',kind='project')
        state=server.load_profile(self.user)
        self.assertEqual(server.wall_rows(state,state['exams'][0])[tid]['project_day'],2)
        self.project('project-complete',task_id=tid)
        self.project('edit',title='AISE',deadline='2027-01-31',kind='exam')
        item=server.load_profile(self.user)['exams'][0]['items'][0]
        self.assertEqual(item['attempts'],original['attempts'])
        self.assertEqual(item['done'],original['done'])
        self.project('edit',title='AISE',deadline='2027-01-31',kind='project')
        self.assertTrue(server.load_profile(self.user)['exams'][0]['items'][0]['project_completed_at'])

    def test_archive_manual_create_and_validation(self):
        self.project('project-create-task',title='Manual',description='',project_day=15)
        state=server.load_profile(self.user)
        exam=state['exams'][0]
        tid=exam['items'][0]['task_id']
        self.assertTrue(server.exam_active(exam,'2099-02-01'))
        self.project('project-plan-task',task_id=tid,project_day=14)
        self.assertEqual(server.task(server.load_profile(self.user),tid)['project_day'],14)
        with self.assertRaises(server.ClientError):
            self.add([dict(external_id='bad',title='Invalid block',project_day=0)])
        with self.assertRaises(server.ClientError):
            self.project('attempt',task_id=tid)
        self.project('archive-project')
        archived=server.load_profile(self.user)
        self.assertFalse(server.exam_active(archived['exams'][0],'2027-01-01'))
        self.assertTrue(server.validate_backup(archived)['exams'][0]['project_archived'])
        with self.assertRaises(server.ClientError):
            self.project('project-complete',task_id=tid)
        self.project('restore-project')
        self.project('project-complete',task_id=tid)
        self.assertTrue(server.load_profile(self.user)['exams'][0]['items'][0]['project_completed_at'])
