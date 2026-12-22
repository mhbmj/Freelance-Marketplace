from django.test import Client, TestCase

from .models import Category, Project, ProjectCategory, ProjectSkill, Skill, User


class CatalogTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        employer = User.objects.create(first_name='Sara', last_name='Test', username='sara',
                                       email='private@example.com', role='EMPLOYER')
        fields = dict(employer=employer, budget=1000, pricing_type='HOURLY', description='Website')
        cls.project = Project.objects.create(title='Store', status='OPEN', **fields)
        cls.draft = Project.objects.create(title='Secret', status='DRAFT', **fields)
        cls.category = Category.objects.create(name='Web')
        ProjectCategory.objects.create(project=cls.project, category=cls.category)
        ProjectSkill.objects.create(project=cls.project, skill=Skill.objects.create(name='React'))

    def test_guest_catalog(self):
        params = dict(q='react', category=self.category.pk, pricing_type='HOURLY')
        data = self.client.get('/api/projects/', params).json()
        self.assertEqual(data['count'], 1)
        item = data['results'][0]
        self.assertEqual(item['employer'], 'Sara Test')
        self.assertNotIn('private@example.com', str(data))
        self.assertEqual(item['skills'][0]['name'], 'React')
        self.assertEqual(item['categories'], self.client.get('/api/categories/').json())
        self.assertEqual(item, self.client.get(f'/api/projects/{self.project.pk}/').json())

    def test_private_and_read_only(self):
        self.assertEqual(self.client.get('/api/projects/').json()['count'], 1)
        self.assertEqual(self.client.get(f'/api/projects/{self.draft.pk}/').status_code, 404)
        self.assertEqual(self.client.post('/api/projects/').status_code, 405)
        self.assertEqual(self.client.delete(f'/api/projects/{self.project.pk}/').status_code, 405)

    def test_submit_and_view_proposals(self):
        url = f'/api/projects/{self.project.pk}/proposals/'
        member = User.objects.create(username='worker', email='worker@example.org', role='FREELANCER')
        payload = {'bid_amount': '1550.50', 'estimated_duration': '2', 'cover_letter': 'Private'}
        client = Client(enforce_csrf_checks=True)
        client.force_login(member)
        self.assertEqual(client.post(url, payload).status_code, 403)
        info = client.get(url).json()
        self.assertTrue(info['canSubmit'])
        headers = {'HTTP_X_CSRFTOKEN': info['csrfToken']}
        response = client.post(url, payload, **headers)
        self.assertEqual(response.status_code, 201)
        self.assertFalse(response.json()['canSubmit'])
        self.assertEqual(response.json()['results'][0]['duration'], 2)
        self.assertEqual(client.post(url, payload, **headers).status_code, 409)
        self.assertEqual(self.client.get(url).json()['results'], [])
        other = User.objects.create(username='second', email='other@example.org', role='FREELANCER')
        self.client.force_login(other)
        self.assertEqual(self.client.get(url).json()['results'], [])
        self.client.force_login(self.project.employer)
        data = self.client.get(url).json()
        self.assertTrue(data['owner'])
        self.assertEqual(data['results'][0]['letter'], 'Private')
        self.assertEqual(data['count'], 1)

    def test_invalid_proposals(self):
        url = f'/api/projects/{self.project.pk}/proposals/'
        payload = {'bid_amount': '1100'}
        self.assertEqual(self.client.post(url, payload).status_code, 403)
        self.client.force_login(self.project.employer)
        self.assertEqual(self.client.post(url, payload).status_code, 403)
        member = User.objects.create(username='worker', email='worker@example.org', role='FREELANCER')
        self.client.force_login(member)
        response = self.client.post(url, {'bid_amount': '1000', 'estimated_duration': '-1'})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(set(response.json()['errors']), {'bid_amount', 'estimated_duration'})
        self.assertIn('۱٬۰۰۰', response.json()['errors']['bid_amount'][0])
        for invalid in ({'bid_amount': 'NaN'}, {'bid_amount': '0'}, {'estimated_duration': '-1'}):
            self.assertEqual(self.client.post(url, {**payload, **invalid}).status_code, 400)
        draft = f'/api/projects/{self.draft.pk}/proposals/'
        self.assertEqual(self.client.post(draft, payload).status_code, 404)
        self.assertEqual(self.client.get(draft).status_code, 404)
        self.assertFalse(self.project.proposals.exists())

    def test_filters(self):
        for params in ({'category': 999}, {'pricing_type': 'FIXED_PRICE'}, {'q': 'missing'}):
            self.assertEqual(self.client.get('/api/projects/', params).json()['count'], 0)
        for params in ({'category': 'bad'}, {'pricing_type': 'other'}):
            self.assertEqual(self.client.get('/api/projects/', params).status_code, 400)

    def test_pagination(self):
        Project.objects.bulk_create([
            Project(employer=self.project.employer, title=str(i), status='OPEN',
                    budget=10, pricing_type='HOURLY') for i in range(12)
        ])
        first = self.client.get('/api/projects/').json()
        self.assertEqual(len(first['results']), 12)
        self.assertEqual(first['count'], 13)
        self.assertEqual(len(self.client.get('/api/projects/?page=2').json()['results']), 1)
