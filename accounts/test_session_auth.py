from django.core.cache import cache
from django.test import Client, TestCase

from .models import User


class SessionAuthTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client(enforce_csrf_checks=True, HTTP_HOST='127.0.0.1:8002',
                             HTTP_ORIGIN='http://127.0.0.1:5174')
        self.token = self.session()['csrfToken']
        self.fields = dict(first_name='Nila', last_name='Test', email='nila@example.org',
                           password='Sample-9462', password_confirm='Sample-9462')

    def session(self):
        return self.client.get('/api/auth/session/').json()

    def post(self, url, data=None):
        return self.client.post('/api/auth/' + url + '/', data, HTTP_X_CSRFTOKEN=self.token)

    def test_registration_and_logout(self):
        self.assertIsNone(self.session()['user'])
        self.assertEqual(self.client.post('/api/auth/signup/', self.fields).status_code, 403)
        response = self.post('signup', self.fields)
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()['user']['needs_role'])
        self.assertTrue(User.objects.get().check_password(self.fields['password']))
        self.assertEqual(self.session()['user']['name'], 'Nila')
        self.assertEqual(self.client.get('/api/auth/logout/').status_code, 405)
        self.assertEqual(self.post('logout').status_code, 403)
        self.token = response.json()['csrfToken']
        self.assertIsNone(self.post('logout').json()['user'])
        self.assertIsNone(self.session()['user'])

    def test_signup_validation(self):
        result = self.post('signup', {**self.fields, 'password_confirm': 'mismatch'})
        self.assertEqual(result.status_code, 400)
        self.assertIn('password_confirm', result.json()['errors'])
        self.assertFalse(User.objects.exists())

    def test_username_login_remember_and_csrf(self):
        User.objects.create_user(email=self.fields['email'], username='nila', role='EMPLOYER',
                                 password=self.fields['password'])
        data = dict(email='nila', password=self.fields['password'], remember_me='on')
        self.assertEqual(self.client.post('/api/auth/login/', data).status_code, 403)
        response = self.post('login', data)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()['user']['needs_role'])
        self.assertEqual(self.client.session.get_expiry_age(), 30 * 86400)

    def test_login_limit(self):
        User.objects.create_user(email=self.fields['email'], password=self.fields['password'])
        data = dict(email=self.fields['email'], password='wrong')
        for _ in range(4):
            self.assertEqual(self.post('login', data).status_code, 400)
        self.assertEqual(self.post('login', data).status_code, 429)
        self.assertEqual(self.post('login', self.fields).status_code, 429)
