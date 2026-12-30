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

    def test_wall_numbers_keep_deselected_slots_and_ignore_topic_numbers(self):
        titles = ['Problem 6-10 A', 'Problem 6-10 B', 'Interpolation 2025', '11.4 Iteration', 'AISE Q3.4 Solver']
        state = self.change('import', payload=dict(format='studytracker.tasks.v1', batch_id='numbers',
                            tasks=[dict(subject_id='mathe', title=t, external_id=str(i), source_week='SW1')
                                   for i,t in enumerate(titles)]))
        exam = state['exams'][0]
        rows = server.wall_view(state)['exams'][0]['wall_rows']
        self.assertEqual([r['number'] for r in rows], ['6-10','6-10','#3','11.4','3.4'])
        self.assertEqual([r['occurrence'] for r in rows[:2]], [1,2])
        exam['items'][0]['selected'] = False
        self.assertEqual(server.wall_view(state)['exams'][0]['wall_rows'], rows[1:])
        self.assertNotIn('number', exam['items'][0])

    def test_snapshot_is_explicit_stable_and_non_recursive(self):
        path = '/api/tasks/' + self.tid
        self.api(path, dict(status='done'), 'PATCH')
        self.api(path+'/review', dict(self={'help_total': 0}), 'PATCH')
        view = self.change('import', payload=dict(format='studytracker.tasks.v1', batch_id='tests',
                           tasks=[dict(subject_id='mathe', external_id=k, title='KKT') for k in ('a','b')]))
        one, two = [i['task_id'] for i in view['exams'][0]['items']]

        def attempt(tid, **fields):
            return self.api('/api/exams', dict(action='attempt', exam_id=self.eid, task_id=tid,
                                               self={'help_total': 2}, **fields))['attempt']

        self.assertNotIn('baseline', attempt(one))
        hints = server.wall_view(server.load_profile(self.user))['exam_tasks']
        self.assertEqual(set(hints[1]['match_ids']), {self.tid, one})
        first = attempt(two, compare=dict(task_id=self.tid))
        self.api(path+'/review', dict(self={'help_total': 4}), 'PATCH')
        self.api('/api/exams', dict(action='wall-retry', exam_id=self.eid, task_id=two))
        repeat = attempt(two, compare=dict(task_id=two, exam_id=self.eid, index=0))
        self.assertNotIn('baseline', repeat['baseline'])
        self.assertEqual(repeat['baseline']['self']['help_total'], 2)
        restored = server.validate_backup(server.load_profile(self.user))
        history = restored['exams'][0]['items'][1]['attempts']
        self.assertEqual(history, [first, repeat])
        self.assertEqual(history[0]['baseline']['self']['help_total'], 0)
        self.assertIsNone(history[0]['baseline']['gpt'])

    def test_exam_import_isolated_retry_and_restore(self):
        payload = dict(format='studytracker.tasks.v1', batch_id='shared', tasks=[
            dict(title='Week 4', external_id='parent', subject_id='mathe'),
            dict(title='Exercise 1', external_id='child', parent_external_id='parent', subject_id='mathe')])
        self.api('/api/import/tasks', payload)
        state = self.change('import', payload=payload)
        self.assertEqual(len(server.wall_view(state)['exam_tasks']), 2)
        self.assertEqual(len(server.wall_view(state)['tasks']), 3)
        exam = state['exams'][0]
        tid = exam['items'][1]['task_id']
        self.assertEqual(server.wall_rows(state, exam)[tid]['source'], 'Week 4')
        self.api('/api/exams', dict(action='attempt', exam_id=self.eid, task_id=tid))
        state = self.change('practice-again', task_ids=[tid, tid])
        restored = server.validate_backup(state)
        self.assertEqual(len(server.wall_view(restored)['exam_tasks']), 2)
        link = restored['exams'][0]['items'][1]
        self.assertFalse(link['done'])
        self.assertEqual(len(link['attempts']), 1)
        self.assertTrue(server.change_exam(restored, dict(action='import', exam_id=self.eid,
                                                        payload=payload))['already_imported'])
        bad = dict(payload, batch_id='other', tasks=[
            dict(title='Leak', external_id='oops', parent_id=self.tid, subject_id='mathe')])
        with self.assertRaises(server.ClientError):
            self.change('import', payload=bad)

    def test_week_and_possible_matches_are_only_hints(self):
        def upload(key, title, **fields):
            payload = dict(format='studytracker.tasks.v1', batch_id=key, tasks=[
                dict(subject_id='mathe', external_id=key, title=title, **fields)])
            return server.wall_view(self.change('import', payload=payload))

        self.api('/api/tasks/'+self.tid, dict(status='done', title='NumCSE 7.4.3'), 'PATCH')
        self.api('/api/tasks', dict(subject_id='info', title='Exercise 9.1.2', status='done'))
        view = upload('first', 'Übung 7.4.3 – Iteration', source_week='Woche 4')
        new = view['exam_tasks'][0]
        self.assertEqual(new['possible_match']['id'], self.tid)
        self.assertEqual(new['possible_match']['kind'], 'solved')
        self.assertNotEqual(new['id'], self.tid)
        self.assertFalse(view['exams'][0]['items'][0]['done'])
        self.assertEqual(view['exams'][0]['wall_rows'][0]['source'], 'Woche 4')
        self.api('/api/exams', dict(action='attempt', exam_id=self.eid, task_id=new['id'],
                                    self={'outcome':'partial'}))
        view = upload('second', 'ÜBUNG 7.4.3: Iteration', due_date='2027-01-28')
        self.assertEqual(view['exam_tasks'][1]['possible_match']['kind'], 'practiced')
        self.assertEqual(view['exams'][0]['wall_rows'][1]['source'], '')
        view = upload('third', 'Exercise 9.1.2')
        self.assertNotIn('possible_match', view['exam_tasks'][2])
        view = upload('first', 'Different', source_week='Week 20')
        self.assertEqual(len(view['exam_tasks']), 3)
        restored = server.validate_backup(server.load_profile(self.user))
        self.assertEqual(server.task(restored,new['id'])['source_week'], 'Woche 4')
        self.assertEqual(server.task(restored,self.tid)['status'], 'done')
        self.assertEqual(restored['exams'][0]['items'][0]['attempts'][0]['self']['outcome'], 'partial')
        with self.assertRaises(server.ClientError):
            upload('bad','Task',source_week=['Week 4'])

    def test_session_keeps_mode_on_edit_and_backup(self):
        state = self.api('/api/sessions', dict(subject_id='mathe', started_at=server.iso(),
                         duration_seconds=3600, exam_time=True))['state']
        session = state['sessions'][0]
        state = self.api('/api/sessions/'+session['id'], dict(exam_time=False, title='Edit'), 'PATCH')['state']
        self.assertTrue(server.validate_backup(state)['sessions'][0]['exam_time'])
        del state['sessions'][0]['exam_time']
        self.assertFalse(server.validate_backup(state)['sessions'][0]['exam_time'])

    def run_exam_timer(self, eid, tid, *, title="Free session"):
        from datetime import timedelta
        start = self.api('/api/timer/start', dict(subject_id='mathe', exam_time=True,
                         exam_id=eid, exam_task_id=tid, title=title))['state']
        self.assertEqual(start['active_timer']['exam_id'], eid)
        self.assertEqual(start['active_timer']['exam_task_id'], tid)
        self.assertIsNone(start['active_timer']['task_id'])
        with patch.object(server, 'now', return_value=server.now()+timedelta(seconds=65)):
            # A changed view must not affect the mode or identity captured at start.
            result = self.api('/api/timer/stop', dict(exam_time=False, exam_id='ignored'))
        return result['state']['sessions'][-1]

    def test_resume_note_is_scoped_to_active_exam_and_restored(self):
        self.api('/api/tasks/'+self.tid, {'resume_note':'Semester'}, 'PATCH')
        self.change('select')
        self.change('attempt', gpt={'outcome':'correct'})
        before=self.change('retry')
        self.api('/api/timer/start', dict(subject_id='mathe', exam_time=True,
                 exam_id=self.eid, exam_task_id=self.tid))
        with self.assertRaises(server.ClientError):
            self.api('/api/exams', dict(action='resume-note',exam_id=self.eid,task_id='wrong',resume_note='X'))
        state=self.change('resume-note', resume_note='Part B')
        self.assertEqual(state['exams'][0]['items'],before['exams'][0]['items'])
        self.assertEqual(state['sessions'],[])
        self.assertEqual(server.task(state,self.tid)['resume_note'],'Semester')
        backup=server.validate_backup(server.load_profile(self.user))
        self.assertEqual(backup['exams'][0]['resume_notes'],{self.tid:'Part B'})
        self.assertEqual(self.change('resume-note', resume_note='')['exams'][0]['resume_notes'],{})

    def test_exam_timer_repeated_and_identical_titles(self):
        self.api('/api/tasks/'+self.tid, {'status':'done'}, 'PATCH')
        self.change('select')
        twin = self.api('/api/tasks', dict(subject_id='mathe', title='KKT'))['task_id']
        another = self.api('/api/exams', dict(action='create', title='Other exam',
                           subject_id='mathe', deadline='2027-02-16'))['exam_id']
        self.api('/api/exams', dict(action='select', exam_id=another, task_id=self.tid))
        self.api('/api/exams', dict(action='select', exam_id=self.eid, task_id=twin))
        original = server.load_profile(self.user)['tasks']
        a = self.run_exam_timer(self.eid, self.tid)
        self.change('attempt')
        self.change('retry')
        b = self.run_exam_timer(self.eid, self.tid)
        c = self.run_exam_timer(self.eid, twin)
        d = self.run_exam_timer(another, self.tid)
        self.assertEqual(len({x['id'] for x in (a,b,c,d)}),4)
        self.assertEqual([x['title'] for x in (a,b,c,d)], ['KKT']*4)
        self.assertEqual([(x['exam_id'],x['exam_task_id']) for x in (a,b,c,d)],
                         [(self.eid,self.tid),(self.eid,self.tid),(self.eid,twin),(another,self.tid)])
        state = server.load_profile(self.user)
        self.assertEqual(state['tasks'],original)
        self.assertEqual(len(state['exams'][0]['items'][0]['attempts']),1)
        self.assertFalse(state['exams'][0]['items'][0]['done'])
        self.assertEqual(server.validate_backup(state)['sessions'],state['sessions'])
        backup = self.api('/api/import/backup', dict(app='StudyTracker',version=2,data=state))['state']
        self.assertEqual(backup['sessions'],state['sessions'])
        edited = self.api('/api/sessions/'+a['id'],dict(title='Renamed',exam_time=False),'PATCH')['state']['sessions'][0]
        self.assertEqual((edited['exam_id'],edited['exam_task_id']),(self.eid,self.tid))
        self.assertTrue(edited['exam_time'])

    def test_exam_timer_free_legacy_and_invalid_references(self):
        self.change('select')
        free = self.run_exam_timer(None,None)
        self.assertIsNone(free['exam_task_id'])
        exam_only = self.run_exam_timer(self.eid,None)
        self.assertEqual(exam_only['exam_id'],self.eid)
        wrong = self.api('/api/tasks',dict(subject_id='info',title='KKT'))['task_id']
        for fields in (
            dict(exam_time=False,exam_id=self.eid,exam_task_id=self.tid),
            dict(exam_time=True,exam_task_id=self.tid),
            dict(exam_time=True,exam_id=self.eid,exam_task_id=wrong),
            dict(exam_time=True,exam_id='missing',exam_task_id=self.tid),
            dict(exam_time=True,task_id=self.tid),
        ):
            with self.assertRaises(server.ClientError):
                self.api('/api/timer/start',dict(subject_id='mathe',**fields))
        state=server.load_profile(self.user)
        self.assertIsNone(state['active_timer'])
        for key in ('exam_id','exam_task_id'):
            state['sessions'][0].pop(key)
        restored=server.validate_backup(state)
        self.assertTrue(restored['sessions'][0]['exam_time'])
        self.assertIsNone(restored['sessions'][0]['exam_id'])

    def test_exam_timer_pauses_and_backup_after_edit(self):
        from datetime import timedelta
        self.change('select')
        base=server.now()
        for offset,path,body in [
            (0,'start',dict(exam_time=True,subject_id='mathe',exam_id=self.eid,exam_task_id=self.tid)),
            (20,'break-start',{}),(50,'break-end',{}),(80,'pause',{}),(90,'resume',{}),
            (120,'stop',{'complete_task':True})
        ]:
            with patch.object(server,'now',return_value=base+timedelta(seconds=offset)):
                result=self.api('/api/timer/'+path,body)
        entry=result['state']['sessions'][0]
        ref=result['focus_attempt']
        self.assertEqual(ref['task_id'], self.tid)
        with self.assertRaises(server.ClientError):
            self.api('/api/timer/stop', {'complete_task':True})
        rating=dict(action='rate-focus',exam_id=self.eid,**ref,gpt={'outcome':'correct'})
        self.api('/api/exams', rating)
        with self.assertRaises(server.ClientError):
            self.api('/api/exams', dict(rating,gpt={'outcome':'partial'}))
        self.change('retry')
        self.change('attempt')
        with self.assertRaises(server.ClientError):
            self.api('/api/exams', rating)
        state=server.load_profile(self.user)
        self.assertEqual(len(state['sessions']),1)
        attempts=state['exams'][0]['items'][0]['attempts']
        self.assertEqual(len(attempts),2)
        self.assertEqual(attempts[0]['gpt']['outcome'],'correct')
        self.assertIsNone(attempts[1]['gpt'])
        self.assertEqual(entry['duration_seconds'],80)
        self.assertEqual(entry['break_seconds'],30)
        result=self.api('/api/sessions/'+entry['id'],{'notes':'Edited'},'PATCH')['state']
        saved=result['sessions'][0]
        self.assertEqual(saved['exam_task_id'],self.tid)
        self.assertEqual(saved['ended_at'],entry['ended_at'])
        self.assertEqual(saved['focus_intervals'],entry['focus_intervals'])
        self.assertEqual(server.validate_backup(result)['sessions'][0],saved)
        self.assertEqual(server.task(result,self.tid)['status'],'todo')

    def test_exam_timer_wall_parent_and_historical_removal(self):
        child=self.api('/api/tasks',dict(subject_id='mathe',title='Part a',parent_id=self.tid))['task_id']
        self.api('/api/exams',dict(action='select',exam_id=self.eid,task_id=child))
        linked=self.run_exam_timer(self.eid,self.tid)
        # Removing the selected child must not lose the historical session reference.
        self.api('/api/exams',dict(action='remove',exam_id=self.eid,task_id=child))
        state=server.load_profile(self.user)
        self.assertEqual(server.validate_backup(state)['sessions'][0]['exam_task_id'],self.tid)
        with self.assertRaises(server.ClientError):
            self.api('/api/tasks/'+self.tid,dict(subject_id='info'),'PATCH')
        self.api('/api/tasks/'+self.tid,{},'DELETE')
        restored=server.validate_backup(server.load_profile(self.user))
        self.assertIsNone(restored['sessions'][0]['exam_task_id'])
        self.assertEqual(restored['sessions'][0]['exam_id'],self.eid)
        self.assertEqual(restored['sessions'][0]['duration_seconds'],linked['duration_seconds'])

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

    def test_wall_groups_parts_and_preserves_board_and_history(self):
        path = '/api/tasks/' + self.tid
        self.api(path, {'title': 'Blatt 3 – Aufgabe 1'}, 'PATCH')
        children = [self.api('/api/tasks', dict(subject_id='mathe', title=c,
                         parent_id=self.tid))['task_id'] for c in 'abc']
        second = self.api('/api/tasks', dict(subject_id='mathe',
                          title='Blatt 3 – Aufgabe 2'))['task_id']
        self.api(path, {'status': 'done'}, 'PATCH')
        self.api(path+'/review', {'self': {'outcome': 'partial'}, 'gpt': {'difficulty': 3}}, 'PATCH')
        for key in [self.tid, *children, second]:
            state = self.api('/api/exams', dict(action='select', task_id=key, exam_id=self.eid))['state']
        exam = state['exams'][0]
        self.assertEqual(list(server.wall_rows(state, exam)), [self.tid, second])
        self.assertEqual(server.wall_rows(state, exam)[self.tid]['source'], 'Blatt 3')
        self.assertTrue(all(not i['done'] for i in exam['items']))
        self.assertEqual(server.task(state, self.tid)['status'], 'done')
        self.change('wall-add', date='2027-01-05')
        self.change('wall-add', date='2027-01-05')
        self.change('wall-mark')
        self.change('wall-mark')
        after = self.change('wall-retry')
        self.assertEqual(state['tasks'], after['tasks'])
        self.assertEqual(state['sessions'], after['sessions'])
        exam = after['exams'][0]
        self.assertEqual(exam['wall']['days']['2027-01-05'], [self.tid])
        for i in exam['items']:
            self.assertFalse(i['done'])
            self.assertEqual(len(i['attempts']), int(i['task_id'] != second))
        self.assertEqual(server.validate_backup(after)['exams'], after['exams'])
        self.assertNotIn('wall_rows', exam)
        removed = self.change('remove')
        self.assertEqual(list(server.wall_rows(removed, removed['exams'][0])), [self.tid, second])

    def test_wall_no_date_inference_manual_groups_and_notes(self):
        self.api('/api/tasks/'+self.tid, dict(due_date='2027-01-01', planned_for='2026-12-01'), 'PATCH')
        state = self.change('select')
        self.assertEqual(server.wall_rows(state, state['exams'][0])[self.tid]['source'], '')
        self.change('wall-group', label='Woche 7')
        self.change('wall-add', date='2027-01-01')
        other = self.api('/api/tasks', dict(subject_id='mathe', title='Teil 2'))['task_id']
        with self.assertRaises(server.ClientError):
            self.api('/api/exams', dict(action='wall-mark', exam_id=self.eid, task_id=other))
        for action in ('select', 'wall-add', 'wall-up'):
            state = self.api('/api/exams', dict(action=action, exam_id=self.eid, task_id=other,
                                               date='2027-01-01'))['state']
        wall = state['exams'][0]['wall']
        self.assertEqual(wall['days'], {'2027-01-01': [other, self.tid]})
        self.assertEqual(wall['groups'], {self.tid: 'Woche 7'})
        self.assertEqual(server.validate_backup(state)['exams'], state['exams'])
        wall['days']['2027-01-01'].append(other)
        with self.assertRaises(server.ClientError):
            server.validate_backup(state)
        self.change('wall-remove', date='2027-01-01')
        state = self.api('/api/tasks/'+self.tid, {}, 'DELETE')['state']
        self.assertEqual(state['exams'][0]['wall'], dict(groups={}, days={'2027-01-01': [other]}))

    def test_sheet_parent_and_tag_are_explicit_sources(self):
        self.api('/api/tasks/'+self.tid, {'title': 'Blatt 3'}, 'PATCH')
        self.change('select')
        children = []
        for number in (1, 2):
            tid = self.api('/api/tasks', dict(subject_id='mathe', parent_id=self.tid,
                           title=f'Aufgabe {number}'))['task_id']
            children.append(tid)
            state = self.api('/api/exams', dict(action='select', exam_id=self.eid, task_id=tid))['state']
        rows = server.wall_rows(state, state['exams'][0])
        self.assertEqual(list(rows), children)
        self.assertEqual({r['source'] for r in rows.values()}, {'Blatt 3'})

    def test_mixed_day_order_and_independent_attempts(self):
        day = '2027-01-05'
        parser_task = self.api('/api/tasks', dict(subject_id='info', title='Parser'))['task_id']
        def create(title, subject='mathe', deadline='2027-01-28'):
            return self.api('/api/exams', dict(action='create', title=title,
                            subject_id=subject, deadline=deadline))['exam_id']

        def action(ref, name):
            return self.api('/api/exams', dict(action=name, exam_id=ref[0], task_id=ref[1],
                            date=day, today=day, all_subjects=True))['state']

        a = (self.eid, self.tid)
        old = (create('Old', deadline='2026-12-01'), self.tid)
        b = (create('Software', 'info'), parser_task)
        c = (create('Second exam'), self.tid)
        for pair in (a, old, b, c):
            action(pair, 'select')
            if pair in (a, old):
                state = action(pair, 'wall-add')
        batch = dict(action='wall-append', date=day, today=day)
        for invalid in (old, (self.eid, 'missing'), ['broken']):
            with self.assertRaises(server.ClientError):
                server.change_exam(state, dict(batch, refs=[list(b), list(invalid)]))
            self.assertEqual(server.wall_order(state, day), [a, old])
        for _ in range(2):
            state = self.api('/api/exams', dict(batch, refs=list(map(list, [b, a, b, c]))))['state']
            self.assertEqual(server.wall_order(state, day), [a, old, b, c])
        state.pop('wall_order')  # original per-exam-only JSON backup
        restored = server.validate_backup(state)
        self.assertEqual(server.wall_order(restored, day), [a, old, b, c])
        state = action(b, 'wall-up')
        self.assertEqual(server.wall_order(state, day), [b, old, a, c])
        state = action(a, 'wall-add')
        self.assertEqual(server.wall_order(state, day), [b, old, a, c])
        state = action(a, 'wall-mark')
        self.assertEqual([e['items'][0]['done'] for e in state['exams']], [True, False, False, False])
        state = action(a, 'wall-retry')
        self.assertEqual([len(e['items'][0]['attempts']) for e in state['exams']], [1, 0, 0, 0])
        state = action(c, 'wall-remove')
        self.assertEqual(server.wall_order(server.validate_backup(state), day), [b, old, a])
        self.assertEqual(len(state['tasks']), 2)
        state['wall_order'][day].append(list(a))
        with self.assertRaises(server.ClientError):
            server.validate_backup(state)
        state = action(a, 'remove')
        self.assertEqual(server.wall_order(server.validate_backup(state), day), [b, old])
