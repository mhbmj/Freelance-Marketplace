from django.test import TestCase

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
