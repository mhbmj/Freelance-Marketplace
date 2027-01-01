from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase

from .models import Project, User


class WorkspaceTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(email='owner@example.com', role='EMPLOYER')
        self.worker = User.objects.create_user(email='worker@example.com', role='FREELANCER')
        self.project = Project.objects.create(employer=self.owner, title='Store', description='Design',
                                              pricing_type='FIXED_PRICE', budget=20000, status='IN_PROGRESS')
        self.project.proposals.create(freelancer=self.worker, bid_amount=15000, status='ACCEPTED')
        self.url = f'/api/projects/{self.project.pk}/workspace/'
        self.client.force_login(self.worker)

    def test_participants_only_and_csrf(self):
        client = Client(enforce_csrf_checks=True)
        self.assertEqual(client.get(self.url).status_code, 401)
        other = User.objects.create_user(email='other@example.com')
        self.project.proposals.create(freelancer=other, bid_amount=13000, status='REJECTED')
        self.client.force_login(other)
        self.assertEqual(self.client.get(self.url).status_code, 404)
        body = {'action': 'send_message', 'content': 'private'}
        self.assertEqual(self.client.post(self.url, body).status_code, 404)
        client.force_login(self.owner)
        self.assertEqual(client.post(self.url, body).status_code, 403)
        token = client.get(self.url).json()['csrfToken']
        self.assertTrue(client.post(self.url, body, HTTP_X_CSRFTOKEN=token).json()['saved'])
        client.force_login(self.worker)
        live = client.get(self.url, {'live': '1'}).json()
        self.assertEqual(live['partnerId'], self.owner.pk)
        self.assertEqual(live['unread'], 1)
        received = client.get(self.url).json()
        self.assertEqual(received['unread'], 1)
        self.assertEqual(received['messages'][0]['content'], 'private')
        self.assertEqual(client.get(self.url).json()['unread'], 0)
        client.force_login(self.owner)
        self.assertTrue(client.get(self.url).json()['messages'][0]['read'])

    def test_delivery_and_review(self):
        self.assertTrue(self.client.get(self.url).json()['canSubmit'])
        delivery = {'action': 'submit', 'description': 'First'}
        self.assertIn('result_url', self.client.post(self.url, delivery).json()['errors'])
        self.assertEqual(self.client.post(self.url, {'action': 'review_project', 'rating': 4}).status_code, 409)
        delivery['result_url'] = 'https://example.com/v1'
        self.assertTrue(self.client.post(self.url, delivery).json()['saved'])
        first = self.project.submissions.get()
        approve = {'action': 'approve', 'submission_id': first.pk}
        self.assertEqual(self.client.post(self.url, approve).status_code, 409)
        self.client.force_login(self.owner)
        self.assertTrue(self.client.get(self.url).json()['canReview'])
        revise = {'action': 'revise', 'submission_id': first.pk}
        self.assertIn('description', self.client.post(self.url, revise).json()['errors'])
        self.assertTrue(self.client.post(self.url, {**revise, 'description': 'Fix'}).json()['saved'])
        self.client.force_login(self.worker)
        self.assertEqual(self.client.get(self.url).json()['submissions'][0]['revision'], 'Fix')
        final = {'action': 'submit', 'description': 'Final', 'attachment': SimpleUploadedFile('work.txt', b'OK')}
        self.assertTrue(self.client.post(self.url, final).json()['saved'])
        self.client.force_login(self.owner)
        self.assertEqual(self.client.post(self.url, approve).status_code, 409)
        latest = self.client.get(self.url).json()['submissions'][0]
        self.assertEqual(latest['file'], 'work.txt')
        approve['submission_id'] = latest['id']
        self.assertTrue(self.client.post(self.url, approve).json()['saved'])
        self.assertEqual(self.client.get(self.url).json()['status'], 'COMPLETED')
        review = {'action': 'review_project', 'rating': 5, 'feedback': 'Great'}
        self.assertIn('rating', self.client.post(self.url, {**review, 'rating': 6}).json()['errors'])
        self.assertTrue(self.client.post(self.url, review).json()['saved'])
        self.assertEqual(self.client.post(self.url, review).status_code, 409)
        self.assertEqual(self.client.get(self.url).json()['review']['rating'], 5)
        self.client.force_login(self.worker)
        self.assertIsNone(self.client.get(self.url).json()['review'])
