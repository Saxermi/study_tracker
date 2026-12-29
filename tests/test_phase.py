"""Local phase plans, independent of global semester planning."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import server


class PhaseTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for key in ('DATA_DIR', 'BACKUP_DIR'):
            p = patch.object(server, key, Path(tmp.name) / key)
            p.start()
            self.addCleanup(p.stop)
        self.user = server.create_user(dict(username='tester', display_name='Test',
                                            password='test-password-123'), first=True)['id']
        self.plan = dict(id='jan', start='2028-01-01', end='2028-03-20', revision=0,
                         aliases={'mathe':'MKS'}, events=[], days={
                             '2028-02-29':dict(free=False, blocks=['mathe','physik','mathe'],
                                              milestones=[dict(subject='physik',text='First pass')]),
                             '2028-01-01':dict(free=True,blocks=[],milestones=[])})
        self.event = dict(id='meeting', date='2028-02-29', kind='event', title='Lunch',
                          start='11:00', end='12:45')

    def save(self, **fields):
        return server.mutate(self.user, 'POST', '/api/exam-phase', dict(plan=self.plan, **fields))

    def test_backup_isolation_and_stale_write(self):
        original = server.load_profile(self.user)
        self.assertNotIn('exam_phases', server.validate_backup(original))
        self.save()
        with self.assertRaises(server.ClientError):
            self.save()
        self.plan.update(id='summer',start='2028-06-01',end='2028-07-01',days={})
        state = self.save()['state']
        phases = server.validate_backup(state)['exam_phases']
        self.assertEqual(phases,state['exam_phases'])
        self.assertEqual(len(phases),2)
        self.assertEqual(phases[0]['days']['2028-02-29']['blocks'],['mathe','physik','mathe'])
        self.assertEqual(state['productivity'],original['productivity'])
        self.assertEqual(state['exams'],original['exams'])

    def test_preview_only_then_atomic_append(self):
        payload=dict(format='studytracker.calendar.v1',events=[self.event])
        before=server.load_profile(self.user)
        self.assertEqual(self.save(payload=payload)['preview'],[self.event])
        self.assertEqual(server.load_profile(self.user),before)
        state=self.save(payload=payload,confirm=True)['state']
        self.plan=state['exam_phases'][0]
        self.assertTrue(self.save(payload=payload,confirm=True)['already_imported'])
        payload['events']=[dict(self.event,id='second'),dict(self.event,title='Changed')]
        with self.assertRaises(server.ClientError):
            self.save(payload=payload,confirm=True)
        self.assertEqual(server.load_profile(self.user),state)
        self.assertEqual(server.validate_backup(state)['exam_phases'][0]['events'],[self.event])

    def test_invalid_rows_never_persist(self):
        before=server.load_profile(self.user)
        for bad in [dict(start='24:00'),dict(end='10:00'),dict(end=None),dict(date='2028-02-30'),
                    dict(date='2028-05-01'),dict(kind='exam'),dict(id=' '),dict(extra=True)]:
            with self.subTest(bad=bad), self.assertRaises(server.ClientError):
                self.save(payload=dict(format='studytracker.calendar.v1',events=[dict(self.event,**bad)]),confirm=True)
        with self.assertRaises(server.ClientError):
            self.save(payload=dict(format='studytracker.calendar.v1',events=[self.event]*2))
        self.assertEqual(server.load_profile(self.user),before)
