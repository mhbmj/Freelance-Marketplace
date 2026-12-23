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

    def test_parallel_local_accounts(self):
        second = Client(enforce_csrf_checks=True, HTTP_HOST='127.0.0.1:8001',
                        HTTP_ORIGIN='http://localhost:5174')
        for client, role in [(self.client, 'EMPLOYER'), (second, 'FREELANCER')]:
            email = role.lower() + '@example.org'
            User.objects.create_user(email=email, username=role.lower(), role=role, password=self.fields['password'])
            token = client.get('/api/auth/session/').json()['csrfToken']
            result = client.post('/api/auth/login/', {'email': email, 'password': self.fields['password']},
                                 HTTP_X_CSRFTOKEN=token)
            self.assertEqual(result.status_code, 200)
        self.assertEqual(self.session()['user']['role'], 'EMPLOYER')
        session = second.get('/api/auth/session/').json()
        self.assertEqual(session['user']['role'], 'FREELANCER')
        self.assertEqual(second.post('/api/auth/logout/', HTTP_X_CSRFTOKEN=session['csrfToken']).status_code, 200)
        self.assertIsNone(second.get('/api/auth/session/').json()['user'])
        self.assertEqual(self.session()['user']['role'], 'EMPLOYER')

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

    def test_private_account_summary(self):
        url = '/api/auth/account/'
        self.assertEqual(self.client.get(url).status_code, 401)
        member = User.objects.create_user(email='member@example.org', username='member',
                                          phone_number='09120000000', role='EMPLOYER')
        other = User.objects.create_user(email='other@example.org')
        self.client.force_login(member)
        response = self.client.get(url, {'user': other.pk})
        self.assertIn('no-store', response.headers['Cache-Control'])
        data = response.json()
        self.assertEqual(set(data), {'name', 'username', 'role', 'status', 'joined', 'email', 'phone'})
        self.assertEqual(data['email'], member.email)
        self.assertEqual(data['phone'], member.phone_number)
        self.assertNotIn('email', self.session()['user'])
        self.assertNotIn('phone', self.session()['user'])
        self.client.logout()
        self.assertEqual(self.client.get(url).status_code, 401)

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
