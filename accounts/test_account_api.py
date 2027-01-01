import re
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings

from .models import Category, Project, Skill, User, UserSkill, UserProfile


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class AccountTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(email='person@example.org', first_name='Sara', last_name='Test')
        self.client = Client(enforce_csrf_checks=True)
        self.token = self.client.get('/api/auth/session/').json()['csrfToken']

    def post(self, action, **data):
        return self.client.post('/api/auth/profile/', {'action': action, **data}, HTTP_X_CSRFTOKEN=self.token)

    def test_certificate_lifecycle_and_ownership(self):
        self.client.force_login(self.user)
        fields = dict(title='Design', issuing_organization='Institute', issue_date='2024-01-03',
                      credential_url='https://example.org/cert')
        self.assertEqual(self.post('certificate', **fields).status_code, 200)
        row = self.client.get('/api/auth/profile/').json()['certificates'][0]
        self.assertEqual(row, {'id': row['id'], **fields})
        url = f'/api/users/{self.user.pk}/'
        self.assertEqual(Client().get(url).json()['certificates'], [row])
        other = User.objects.create_user(email='other@example.org')
        self.client.force_login(other)
        for action in ('edit_certificate', 'delete_certificate'):
            self.assertEqual(self.post(action, id=row['id'], **fields).status_code, 404)
        self.client.force_login(self.user)
        fields.update(title='UX', credential_url='')
        self.assertEqual(self.post('edit_certificate', id=row['id'], **fields).status_code, 200)
        self.assertEqual(Client().get(url).json()['certificates'][0]['title'], 'UX')
        self.assertEqual(self.post('delete_certificate', id=row['id']).status_code, 200)
        self.assertEqual(Client().get(url).json()['certificates'], [])

    def test_certificate_validation(self):
        self.client.force_login(self.user)
        result = self.post('certificate', title=' ', issuing_organization='', issue_date='2999-01-01',
                           credential_url='javascript:alert(1)')
        self.assertEqual(set(result.json()['errors']), {'title', 'issuing_organization', 'issue_date', 'credential_url'})
        result = self.post('certificate', title='Course', issuing_organization='Uni', issue_date='2023-02-29',
                           credential_url='https://')
        self.assertEqual(set(result.json()['errors']), {'issue_date', 'credential_url'})
        self.assertFalse(self.user.certificates.exists())

    def test_guest_and_csrf(self):
        self.assertEqual(self.client.get('/api/auth/profile/').status_code, 401)
        self.assertEqual(self.post('profile').status_code, 401)
        self.client.force_login(self.user)
        self.assertEqual(self.client.post('/api/auth/profile/', {'action': 'profile'}).status_code, 403)

    def test_role_categories_and_skills(self):
        self.client.force_login(self.user)
        self.assertEqual(self.post('role', role='ADMIN', username='bad').status_code, 400)
        for role in ['EMPLOYER', 'FREELANCER']:
            self.assertEqual(self.post('role', role=role, username='sara_123').status_code, 200)
            self.assertEqual(self.client.get('/api/auth/session/').json()['user']['role'], role)
        category = Category.objects.create(name='Web')
        self.assertEqual(self.post('categories', categories=[category.pk]).status_code, 200)
        skill = Skill.objects.create(name='React')
        UserSkill.objects.create(user=self.user, skill=skill, years_of_experience=4)
        self.assertEqual(self.post('skills', skills=[999]).status_code, 400)
        self.assertEqual(self.post('skills', skills=[skill.pk]).status_code, 200)
        self.assertEqual(UserSkill.objects.get().years_of_experience, 4)
        data = self.client.get('/api/auth/profile/').json()
        self.assertEqual(data['categories'], [category.pk])
        self.assertEqual(data['skills'], [skill.pk])

    def test_profile_and_history(self):
        self.client.force_login(self.user)
        other = User.objects.create_user(email='other@example.org')
        response = self.post('profile', user=other.pk, bio='Hello', professional_title='Designer', location='Tehran')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(UserProfile.objects.get().user_id, self.user.pk)
        self.assertEqual(self.post('experience', title='Design', company='Studio', is_current='on').status_code, 200)
        self.assertEqual(self.post('education', degree='CS', institution='Uni').status_code, 200)
        self.assertEqual(self.post('portfolio', title='App', project_url='https://example.org').status_code, 200)
        data = self.client.get('/api/auth/profile/').json()
        self.assertEqual(data['bio'], 'Hello')
        self.assertTrue(data['experience'][0]['is_current'])
        self.assertEqual(data['education'][0]['degree'], 'CS')
        self.assertEqual(data['portfolio'][0]['title'], 'App')
        self.client.force_login(other)
        self.assertEqual(self.client.get('/api/auth/profile/').json()['experience'], [])

    def test_standalone_portfolio(self):
        url = '/api/auth/portfolio/'
        self.assertEqual(self.client.get(url).status_code, 401)
        self.client.force_login(self.user)
        owner = User.objects.create_user(email='studio@example.org', role='EMPLOYER')
        project = Project.objects.create(employer=owner, title='Store', budget=5000,
                                         pricing_type='FIXED_PRICE', status='COMPLETED')
        project.proposals.create(freelancer=self.user, bid_amount=4500, status='ACCEPTED')
        project.projectskill_set.create(skill=Skill.objects.create(name='React'))
        data = self.client.get(url).json()
        self.assertEqual(data['projects'], [{'id': project.pk, 'title': 'Store', 'skills': ['React']}])
        self.assertEqual(self.client.post(url, {}).status_code, 403)

        def save(**fields):
            return self.client.post(url, fields, HTTP_X_CSRFTOKEN=self.token)

        self.assertEqual(set(save().json()['errors']), {'title', 'user_role', 'description', 'skills', 'service_type'})
        values = dict(title='Store', user_role='Designer', description='Design', skills='React',
                      service_type=data['services'][0], duration_number='2', duration_unit='هفته')
        invalid = save(**values, min_price=20, max_price=10, file=SimpleUploadedFile('wrong.exe', b'x'))
        self.assertEqual(set(invalid.json()['errors']), {'max_price', 'file'})
        self.assertFalse(self.user.portfolios.exists())
        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            response = save(**values, user=owner.pk, file=SimpleUploadedFile('sample.pdf', b'%PDF-1.4'))
            self.assertEqual(response.status_code, 201)
            item = self.user.portfolios.get()
            self.assertEqual(item.duration, '2 هفته')
            self.assertTrue(item.file.name.endswith('.pdf'))
        self.client.force_login(owner)
        self.assertEqual(self.client.get(url).json()['projects'], [])

    def test_avatar(self):
        with TemporaryDirectory() as folder, self.settings(MEDIA_ROOT=folder):
            self.client.force_login(self.user)
            invalid = SimpleUploadedFile('avatar.jpg', b'not an image')
            self.assertEqual(self.post('profile', avatar=invalid).status_code, 400)
            with open('static/images/logo.png', 'rb') as image:
                upload = SimpleUploadedFile('avatar.png', image.read(), 'image/png')
            self.assertEqual(self.post('profile', avatar=upload).status_code, 200)
            self.assertEqual(self.post('profile', bio='New').status_code, 200)
            avatar = UserProfile.objects.get().avatar
            self.assertTrue(avatar)
            self.assertEqual(self.client.get('/api/auth/session/').json()['user']['avatar'], avatar.url)

    def test_avatar_storage_denied(self):
        self.client.force_login(self.user)
        profile = UserProfile.objects.create(user=self.user, bio='Before', avatar='avatars/old.jpg')
        upload = SimpleUploadedFile('new.jpg', b'\xff\xd8\xfftest', 'image/jpeg')
        with patch.object(profile.avatar.storage, 'save', side_effect=PermissionError):
            response = self.post('profile', bio='After', avatar=upload)
        self.assertEqual(response.status_code, 503)
        self.assertIn('avatar', response.json()['errors'])
        profile.refresh_from_db()
        self.assertEqual(profile.bio, 'Before')
        self.assertEqual(profile.avatar.name, 'avatars/old.jpg')
        self.assertEqual(self.post('profile', bio='After').status_code, 200)

    def test_reset_request_limit(self):
        for i in range(6):
            response = self.client.post('/api/auth/forgot-password/', {'email': 'nobody@example.org'},
                                        HTTP_X_CSRFTOKEN=self.token)
            self.assertEqual(response.status_code, 200 if i < 5 else 429)

    def test_reset_once(self):
        headers = {'HTTP_X_CSRFTOKEN': self.token}
        for email in ['absent@example.org', self.user.email]:
            result = self.client.post('/api/auth/forgot-password/', {'email': email}, **headers)
            self.assertEqual(result.json(), {'sent': True})
        self.assertEqual(len(mail.outbox), 1)
        uid, token = re.search(r'/password-reset/#([^/]+)/([^\s]+)', mail.outbox[0].body).groups()
        payload = dict(uid=uid, token=token, new_password='NewPass814', new_password_confirm='NewPass814')
        url = '/api/auth/password-reset/'
        check = {'uid': uid, 'token': token, 'check_only': '1'}
        self.assertEqual(self.client.post(url, check, **headers).json(), {'valid': True})
        self.assertEqual(self.client.post(url, payload).status_code, 403)
        self.assertEqual(self.client.post(url, {**payload, 'new_password_confirm': 'bad'}, **headers).status_code, 400)
        self.assertEqual(self.client.post(url, payload, **headers).status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('NewPass814'))
        self.assertEqual(self.client.post(url, check, **headers).status_code, 400)
        self.assertEqual(self.client.post(url, payload, **headers).status_code, 400)
