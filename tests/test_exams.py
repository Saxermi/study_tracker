"""Exam attempts are independent of board completion and weekly task plans."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import server


class ExamTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for key in ('DATA_DIR', 'BACKUP_DIR'):
            p = patch.object(server, key, Path(tmp.name) / key)
            p.start()
            self.addCleanup(p.stop)
        self.user = server.create_user(dict(username='tester', display_name='Test',
                                            password='test-password-123'), first=True)['id']
        self.tid = self.api('/api/tasks', dict(subject_id='mathe', title='KKT'))['task_id']
        self.eid = self.api('/api/exams', dict(action='create', title='Optimization',
                                               subject_id='mathe', deadline='2027-01-28'))['exam_id']

    def api(self, path, fields, method='POST'):
        return server.mutate(self.user, method, path, fields)

    def change(self, action, /, **kwargs):
        return self.api('/api/exams', dict(action=action, exam_id=self.eid,
                                            task_id=self.tid, **kwargs))['state']

    def test_attempts_do_not_reopen_or_change_ratings(self):
        path = '/api/tasks/' + self.tid
        self.api(path, {'status': 'done'}, 'PATCH')
        base = self.api(path + '/review', {'self': {'outcome': 'correct'},
                                           'gpt': {'issue': 'approach'}}, 'PATCH')['state']
        self.change('select')
        self.change('attempt', **{'self': {'difficulty': 2}, 'gpt': {'issue': 'concept'}})
        with self.assertRaises(server.ClientError):
            self.change('attempt')
        self.change('remove')
        self.change('select')
        self.change('attempt')
        state = self.change('retry')
        self.assertEqual(base['tasks'], state['tasks'])
        self.assertEqual(base['sessions'], state['sessions'])
        item = state['exams'][0]['items'][0]
        self.assertFalse(item['done'])
        self.assertEqual(len(item['attempts']), 2)
        self.assertEqual(item['attempts'][0]['self']['difficulty'], 2)
        self.assertEqual(item['attempts'][0]['gpt']['issue'], 'concept')
        self.assertEqual(server.validate_backup(state)['exams'], state['exams'])
        state.pop('exams')
        self.assertEqual(server.validate_backup(state)['exams'], [])

    def test_budget_preserves_other_subjects_days_and_priorities(self):
        week = '2027-01-04'
        self.api('/api/productivity/weekly-plan', dict(week_start=week,
                 days={week: [self.tid]}, subject_minutes={'info': 90}), 'PATCH')
        self.api('/api/productivity/daily-plan', dict(date=week, priority_ids=[self.tid]), 'PATCH')
        self.api('/api/productivity/daily-plan', dict(date=week, capacity_minutes=45), 'PATCH')
        prod = self.change('budget', week_start=week, minutes=120)['productivity']
        plan = prod['weekly_plans'][week]
        self.assertEqual(plan['subject_minutes'], {'mathe': 120, 'info': 90})
        self.assertEqual(plan['days'], {week: [self.tid]})
        self.assertEqual(prod['daily_plans'][week], dict(priority_ids=[self.tid], capacity_minutes=45))
        with self.assertRaises(server.ClientError):
            self.change('budget', week_start=week, minutes=10081)

    def test_selection_is_individual_and_validated(self):
        self.api('/api/tasks', dict(subject_id='mathe', title='Newton'))
        self.change('select')
        state = self.change('select')
        self.assertEqual(len(state['exams'][0]['items']), 1)
        with self.assertRaises(server.ClientError):
            self.change('attempt', gpt={'help_total': 2, 'help_chatgpt': 4})
        with self.assertRaises(server.ClientError):
            self.change('edit', deadline='2027-02-31', title='X')
        expired = self.change('edit', deadline='2020-01-01', title='X')
        self.assertEqual(expired['tasks'], state['tasks'])
        self.assertEqual(expired['exams'][0]['items'], state['exams'][0]['items'])
        state['exams'][0]['items'][0]['task_id'] = 'unknown'
        with self.assertRaises(server.ClientError):
            server.validate_backup(state)
