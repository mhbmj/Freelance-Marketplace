from datetime import datetime, timedelta
from io import StringIO
from unittest import skipUnless

from django.core import mail
from django.core.management import call_command
from django.db import connection, transaction
from django.test import TestCase
from django.utils import timezone

from .automations import send_reminders
from .models import Message, Project
from .test_offers import OfferSetup, sign_contract


class AutomationTests(OfferSetup, TestCase):
    def test_proposal_email_only_once(self):
        self.client.force_login(self.a)
        project = Project.objects.create(employer=self.owner, title='New', status='OPEN', budget=4000)
        url = f'/api/projects/{project.pk}/proposals/'
        with self.captureOnCommitCallbacks(execute=True):
            for expected in (201, 409):
                self.assertEqual(self.client.post(url, {'bid_amount': 3000}).status_code, expected)
            self.assertFalse(mail.outbox)
        self.assertEqual([m.to for m in mail.outbox], [[self.owner.email]])
        self.assertIn(f'/projects/{project.pk}/', mail.outbox[0].body)

    def test_offer_rollback_does_not_email(self):
        with self.captureOnCommitCallbacks(execute=True):
            with transaction.atomic():
                self.issue(self.bids[0])
                transaction.set_rollback(True)
            self.issue(self.bids[1])
        self.assertEqual([m.to for m in mail.outbox], [[self.b.email]])

    def test_acceptance_in_announcements_not_chat(self):
        url = self.issue(self.bids[0])
        self.client.force_login(self.a)
        self.assertEqual(self.client.post(url, {'action': 'accept'}).status_code, 200)
        counts = self.client.get('/api/dashboard/proposal-alerts/').json()
        self.assertEqual((counts['messages'], counts['updates']), (0, 1))
        data = self.client.get('/api/dashboard/', {'section': 'announcements'}).json()
        self.assertIsNone(data['notices'][0]['proposalId'])
        self.assertFalse(data['notices'][1]['unread'])

    def test_read_all_only_own_updates_in_snapshot(self):
        self.issue(self.bids[0])
        self.issue(self.bids[1])
        self.client.force_login(self.a)
        last = Message.objects.latest('pk')
        direct = Message.objects.create(sender=self.owner, receiver=self.a, content='test')
        new = Message.objects.create(sender=self.owner, receiver=self.a, message_type='PROJECT_UPDATE')
        self.client.post('/api/dashboard/', {'action': 'read_notices', 'id': last.pk})
        self.assertCountEqual(Message.objects.filter(is_read=False), [direct, last, new])

    def test_deadline_idempotence_recipient_and_rescheduling(self):
        self.bids[0].shortlisted = False
        self.bids[0].status = 'ACCEPTED'
        self.bids[0].save()
        self.project.status = 'REVISION_REQUESTED'
        self.project.deadline = timezone.now() + timedelta(hours=12)
        self.project.save()
        call_command('send_reminders', stdout=StringIO())
        self.assertEqual(send_reminders(), 0)
        reminder = Message.objects.get()
        self.assertEqual(reminder.receiver, self.a)
        self.assertIsNone(reminder.sender)
        self.project.deadline += timedelta(hours=2)
        self.project.save()
        self.assertEqual(send_reminders(), 1)
        self.client.force_login(self.a)
        self.assertEqual(self.client.get('/api/dashboard/proposal-alerts/').json()['updates'], 2)
        self.assertEqual(self.client.get('/api/dashboard/', {'section': 'messages'}).json()['threads'], [])

    def test_no_reminder_wrong_time_or_status(self):
        self.bids[0].shortlisted = False
        self.bids[0].status = 'ACCEPTED'
        self.bids[0].save()
        for state, hours in [('COMPLETED', 3), ('SUBMITTED', 4), ('IN_PROGRESS', 25), ('IN_PROGRESS', -1)]:
            self.project.status = state
            self.project.deadline = timezone.now() + timedelta(hours=hours)
            self.project.save()
            self.assertEqual(send_reminders(), 0)


@skipUnless(connection.vendor == 'postgresql', 'PostgreSQL legacy timestamp semantics')
class LegacyDeadlineTests(OfferSetup, TestCase):
    @classmethod
    def setUpTestData(cls):
        # This schema change rolls back with the isolated TestCase transaction.
        with connection.cursor() as cursor:
            cursor.execute('ALTER TABLE projects ALTER COLUMN deadline TYPE timestamp without time zone')
            cursor.execute('ALTER TABLE proposals ALTER COLUMN created_at TYPE timestamp without time zone')

    def test_legacy_dates_keep_the_same_instant_in_both_accounts(self):
        data = self.client.get('/api/dashboard/', {'section': 'announcements'}).json()
        bid = self.bids[0]
        item = next(p for p in data['pendingProposals'] if p['id'] == bid.pk)
        self.assertAlmostEqual((datetime.fromisoformat(item['date']) - bid.created_at).total_seconds(),
                               0, delta=0.001)
        sign_contract(self, bid)
        for user in (self.owner, self.a):
            self.client.force_login(user)
            contract = self.client.get(self.base + 'workspace/').json()['contract']
            self.assertEqual(datetime.fromisoformat(contract['deadline']),
                             datetime.fromisoformat(contract['created']) + timedelta(days=7))

    def test_old_timestamp_with_real_command(self):
        self.project.proposals.filter(pk=self.bids[0].pk).update(shortlisted=False, status='ACCEPTED')
        due = timezone.now() + timedelta(hours=12)
        Project.objects.filter(pk=self.project.pk).update(status='IN_PROGRESS', deadline=due)
        self.project.refresh_from_db()
        self.assertTrue(timezone.is_naive(self.project.deadline))
        for expected in (1, 0):
            output = StringIO()
            call_command('send_reminders', stdout=output)
            self.assertIn(f'created: {expected}', output.getvalue())
        reminder = Message.objects.get()
        self.assertEqual(reminder.reminder_for, due)
        self.assertEqual(reminder.receiver, self.a)
        self.assertIn(timezone.localtime(due).strftime('%Y-%m-%d %H:%M'), reminder.content)
