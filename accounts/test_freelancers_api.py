from django.test import Client, TestCase

from .models import Project, Skill, User, UserProfile, UserSkill


class DirectoryTests(TestCase):
    url = '/api/freelancers/'

    def setUp(self):
        self.member = User.objects.create_user(email='a@example.com', username='artist', role='FREELANCER')
        self.owner = User.objects.create_user(email='b@example.com', username='studio', role='EMPLOYER')
        self.project = Project.objects.create(employer=self.owner, title='Design', status='OPEN',
                                              pricing_type='FIXED_PRICE', budget=200)

    def test_public_search(self):
        UserSkill.objects.create(user=self.member, skill=Skill.objects.create(name='React'))
        data = self.client.get(self.url, {'q': 'react'}).json()
        self.assertEqual(data['count'], 1)
        self.assertEqual(data['projects'], [])
        self.assertEqual(data['results'][0]['skills'], ['React'])
        self.assertNotIn('email', data['results'][0])
        self.assertEqual(self.client.get(self.url, {'q': 'studio'}).json()['count'], 0)

    def test_city_filter(self):
        UserProfile.objects.update_or_create(user=self.member, defaults={'location': 'ایران، اهواز'})
        User.objects.create_user(email='d@example.com', username='artist2', role='FREELANCER')
        data = self.client.get(self.url, {'city': ' اهواز '}).json()
        self.assertEqual([item['id'] for item in data['results']], [self.member.pk])
        self.assertEqual(self.client.get(self.url, {'city': 'اهواز', 'q': 'artist'}).json()['count'], 1)
        self.assertEqual(self.client.get(self.url, {'city': 'اهواز', 'q': 'artist2'}).json()['count'], 0)
        self.assertEqual(self.client.get(self.url, {'city': ' '}).json()['count'], 2)

    def test_invite_permissions(self):
        payload = {'freelancer_id': self.member.pk, 'project_id': self.project.pk}
        self.assertEqual(self.client.post(self.url, payload).status_code, 401)
        self.client.force_login(self.member)
        self.assertEqual(self.client.post(self.url, payload).status_code, 400)
        other = User.objects.create_user(email='c@example.com', username='other', role='EMPLOYER')
        self.client.force_login(other)
        self.assertEqual(self.client.post(self.url, payload).status_code, 400)
        self.assertEqual(self.client.get(self.url).json()['projects'], [])
        self.assertFalse(self.member.received_messages.exists())
        self.client = Client(enforce_csrf_checks=True)
        self.client.force_login(self.owner)
        self.assertEqual(self.client.post(self.url, payload).status_code, 403)
        token = self.client.get('/api/auth/session/').json()['csrfToken']
        self.assertTrue(self.client.post(self.url, payload, HTTP_X_CSRFTOKEN=token).json()['sent'])
        self.assertEqual(self.member.received_messages.get().project, self.project)
