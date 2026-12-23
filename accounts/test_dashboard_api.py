from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase

from .models import Message, Project, Proposal, User


class DashboardTests(TestCase):
    url = '/api/dashboard/'

    def setUp(self):
        self.owner, self.worker, self.other = [
            User.objects.create_user(email=name + '@example.com', username=name, role=role)
            for name, role in [('owner', 'EMPLOYER'), ('worker', 'FREELANCER'), ('other', 'FREELANCER')]
        ]
        self.project = Project.objects.create(employer=self.owner, title='Design', pricing_type='HOURLY',
                                              budget=550, status='IN_PROGRESS')
        self.bid = Proposal.objects.create(project=self.project, freelancer=self.worker, bid_amount=550,
                                           status='ACCEPTED', cover_letter='private bid')
        self.client.force_login(self.worker)

    def test_pending_alerts_are_private_and_actionable(self):
        alerts = self.url + 'proposal-alerts/'
        self.assertEqual(Client().get(alerts).status_code, 401)
        project = Project.objects.create(employer=self.owner, title='New', pricing_type='HOURLY',
                                         budget=5000, status='OPEN')
        bid = project.proposals.create(freelancer=self.worker, bid_amount=3000)
        project.proposals.create(freelancer=self.other, status='WITHDRAWN', bid_amount=3000)
        self.assertEqual(self.client.get(alerts).json()['count'], 0)
        self.assertEqual(self.client.get(self.url, {'section': 'announcements'}).json()['pendingProposals'], [])
        self.client.force_login(self.owner)
        self.assertEqual(self.client.get(alerts).json()['count'], 1)
        data = self.client.get(self.url, {'section': 'announcements'}).json()
        self.assertEqual(data['pendingCount'], 1)
        self.assertEqual([item['id'] for item in data['pendingProposals']], [bid.pk])
        self.assertEqual(data['pendingProposals'][0]['projectId'], project.pk)
        bid.status = 'REJECTED'
        bid.save()
        self.assertEqual(self.client.get(alerts).json()['count'], 0)

    def test_alert_summary_tracks_only_incoming_unread_items(self):
        url = self.url + 'proposal-alerts/'
        direct = Message.objects.create(sender=self.owner, receiver=self.worker, content='private')
        update = Message.objects.create(sender=self.owner, receiver=self.worker, message_type='PROJECT_UPDATE')
        Message.objects.create(sender=self.worker, receiver=self.owner, content='outgoing')
        Message.objects.create(sender=self.owner, receiver=self.worker, is_read=True)
        response = self.client.get(url)
        self.assertIn('no-store', response.headers['Cache-Control'])
        self.assertEqual(response.json(), {
            'count': 0, 'proposalId': None, 'messages': 1, 'messageId': direct.pk,
            'updates': 1, 'updateId': update.pk,
        })
        self.client.post(self.url, {'action': 'read', 'id': direct.pk})
        self.assertEqual(self.client.get(url).json()['messages'], 0)
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(url).json()['updates'], 0)

    def test_chat_sync_and_receipts(self):
        url = f'/api/projects/{self.project.pk}/chat/'
        fields = {'partner': self.owner.pk, 'after': 0, 'seen': 0}
        self.assertEqual(Client().post(url, fields).status_code, 401)
        self.assertEqual(self.client.get(url).status_code, 405)
        self.assertEqual(self.client.post(url, dict(fields, after=-1)).status_code, 400)
        self.assertEqual(self.client.post(url, dict(fields, partner=self.other.pk)).status_code, 403)
        owner = Client(enforce_csrf_checks=True)
        owner.force_login(self.owner)
        self.assertEqual(owner.post(url, fields).status_code, 403)
        token = owner.get('/api/auth/session/').json()['csrfToken']
        message = self.project.messages.create(sender=self.owner, receiver=self.worker, content='hello')
        notice = self.project.messages.create(sender=self.owner, receiver=self.worker, message_type='PROJECT_UPDATE')
        self.project.messages.create(sender=self.other, receiver=self.worker, content='unrelated')
        response = self.client.post(url, fields).json()
        self.assertEqual([m['content'] for m in response['messages']], ['hello'])
        self.assertEqual(response['marked'], 0)
        partner = {'partner': self.worker.pk, 'after': message.pk, 'seen': 0}
        status = owner.post(url, partner, HTTP_X_CSRFTOKEN=token).json()
        self.assertTrue(status['online'])
        self.assertEqual(status['unreadSent'], [message.pk])
        later = self.project.messages.create(sender=self.owner, receiver=self.worker, content='new')
        result = self.client.post(url, dict(fields, after=message.pk, seen=later.pk)).json()
        self.assertEqual(result['marked'], 1)
        self.assertEqual([m['id'] for m in result['messages']], [later.pk])
        self.assertEqual(owner.post(url, partner, HTTP_X_CSRFTOKEN=token).json()['unreadSent'], [later.pk])
        notice.refresh_from_db()
        self.assertFalse(notice.is_read)
        self.client.force_login(self.other)
        self.assertEqual(self.client.post(url, fields).status_code, 403)

    def test_workspace_scope(self):
        data = self.client.get(self.url).json()
        self.assertEqual(data['my_projects'], [])
        self.assertEqual(data['proposals'][0]['letter'], 'private bid')
        self.assertTrue(data['in_progress'][0]['workspace'])
        self.client.force_login(self.owner)
        data = self.client.get(self.url).json()
        self.assertEqual(data['my_projects'][0]['bids'], 1)
        self.assertEqual(data['in_progress'][0]['id'], self.project.pk)
        self.client.force_login(self.other)
        response = self.client.get(self.url)
        self.assertNotContains(response, 'Design')
        self.assertNotContains(response, 'private bid')
        self.assertIn('no-store', response.headers['Cache-Control'])

    def test_auth_csrf_and_actions(self):
        self.assertEqual(Client().get(self.url).status_code, 401)
        checked = Client(enforce_csrf_checks=True)
        checked.force_login(self.owner)
        publish = {'action': 'publish', 'id': self.project.pk}
        self.project.status = 'DRAFT'
        self.project.save()
        self.assertEqual(checked.post(self.url, publish).status_code, 403)
        self.assertEqual(self.client.post(self.url, publish).status_code, 409)
        token = checked.get('/api/auth/session/').json()['csrfToken']
        self.assertEqual(checked.post(self.url, publish, HTTP_X_CSRFTOKEN=token).status_code, 200)
        self.project.refresh_from_db()
        self.assertEqual(self.project.status, 'OPEN')
        withdraw = {'action': 'withdraw', 'id': self.bid.pk}
        self.assertEqual(self.client.post(self.url, withdraw).status_code, 409)
        self.bid.status = 'PENDING'
        self.bid.save()
        self.assertEqual(self.client.post(self.url, withdraw).status_code, 200)
        self.bid.refresh_from_db()
        self.assertEqual(self.bid.status, 'WITHDRAWN')

    def test_reply_attachment_and_privacy(self):
        reply = {'action': 'reply', 'id': self.project.pk, 'partner': self.owner.pk, 'content': 'private note'}
        self.assertEqual(self.client.post(self.url, {**reply, 'partner': self.other.pk}).status_code, 403)
        upload = SimpleUploadedFile('brief.txt', b'private file')
        self.assertEqual(self.client.post(self.url, {**reply, 'attachment': upload}).status_code, 200)
        item = Message.objects.get()
        self.assertEqual(item.receiver, self.owner)
        mark = {'action': 'read', 'id': item.pk}
        self.assertEqual(self.client.post(self.url, mark).status_code, 409)
        self.client.force_login(self.other)
        self.assertEqual(self.client.post(self.url, reply).status_code, 403)
        self.assertEqual(self.client.get(self.url, {'section': 'messages'}).json()['threads'], [])
        self.client.force_login(self.owner)
        response = self.client.get(self.url, {'section': 'messages'})
        self.assertNotContains(response, 'private file')
        self.assertTrue(response.json()['canReply'])
        self.assertEqual(response.json()['messages'][0]['file'], 'brief.txt')
        item.refresh_from_db()
        self.assertFalse(item.is_read)
        self.assertEqual(self.client.post(self.url, mark).status_code, 200)
        item.refresh_from_db()
        self.assertTrue(item.is_read)

    def test_notices_and_clinic(self):
        Message.objects.create(sender=self.owner, receiver=self.worker, content='notice', message_type='PROJECT_UPDATE')
        self.assertEqual(self.client.get(self.url, {'section': 'messages'}).json()['messages'], [])
        data = self.client.get(self.url, {'section': 'announcements'}).json()
        self.assertEqual(data['notices'][0]['content'], 'notice')
        self.assertEqual(data['updates'], 1)
        self.assertEqual(self.client.get(self.url, {'section': 'clinic'}).json()['percent'], 45)
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(self.url, {'section': 'announcements'}).json()['notices'], [])
