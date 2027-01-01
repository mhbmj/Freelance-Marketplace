from datetime import timedelta

from django.test import Client, TestCase
from django.utils import timezone

from .models import Admin, Category, Project, ProjectSkill, Skill, User


class ProjectEditorTests(TestCase):
    url = '/api/projects/new/'

    def setUp(self):
        self.owner = User.objects.create_user(email='owner@example.com', username='owner')
        self.client = Client(enforce_csrf_checks=True)
        self.client.force_login(self.owner)
        self.token = self.client.get('/api/auth/session/').json()['csrfToken']
        self.category = Category.objects.create(name='Web')
        self.payload = {
            'title': 'طراحی سایت', 'description': 'فروشگاه کتاب', 'budget': '25000000',
            'pricing_type': 'FIXED_PRICE', 'category': self.category.pk,
            'skills': ['React', 'CSS'], 'action': 'draft',
        }

    def post(self, url, **changes):
        return self.client.post(url, {**self.payload, **changes}, HTTP_X_CSRFTOKEN=self.token)

    def test_create_draft_and_edit(self):
        Skill.objects.create(name='React')
        before = timezone.now()
        response = self.post(self.url)
        self.assertEqual(response.status_code, 201)
        project = Project.objects.get()
        self.assertEqual(project.employer, self.owner)
        self.assertEqual(project.status, 'DRAFT')
        self.assertGreaterEqual(project.deadline, before + timedelta(days=14))
        deadline = project.deadline
        url = f'/api/projects/{project.pk}/edit/'
        self.assertEqual(self.client.get(url).json()['project']['skills'], ['React', 'CSS'])
        ProjectSkill.objects.filter(skill__name='React').update(is_required=False)
        response = self.post(url, action='save', title='New', pricing_type='HOURLY', budget='400000',
                             skills=['react', 'Figma'], category='')
        self.assertEqual(response.status_code, 200)
        project.refresh_from_db()
        self.assertEqual(project.title, 'New')
        self.assertEqual(project.status, 'DRAFT')
        self.assertEqual(project.deadline, deadline)
        self.assertEqual(project.budget, 400000)
        self.assertFalse(project.projectcategory_set.exists())
        self.assertFalse(project.projectskill_set.get(skill__name='React').is_required)
        self.assertEqual(set(project.projectskill_set.values_list('skill__name', flat=True)), {'React', 'Figma'})

    def test_open_project_and_status_lock(self):
        self.assertEqual(self.post(self.url, action='publish').json()['status'], 'OPEN')
        project = Project.objects.get()
        url = f'/api/projects/{project.pk}/edit/'
        self.assertEqual(self.post(url, action='save').json()['status'], 'OPEN')
        self.assertEqual(self.post(url, action='draft').status_code, 400)
        project.status = 'IN_PROGRESS'
        project.save()
        self.assertEqual(self.client.get(url).status_code, 409)
        self.assertEqual(self.post(url, action='save').status_code, 409)

    def test_permissions(self):
        self.assertEqual(Client().get(self.url).status_code, 401)
        self.assertEqual(self.client.post(self.url, self.payload).status_code, 403)
        self.post(self.url)
        url = f'/api/projects/{Project.objects.get().pk}/edit/'
        other = User.objects.create_user(email='other@example.com')
        self.client.force_login(other)
        self.token = self.client.get('/api/auth/session/').json()['csrfToken']
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.post(url, action='save').status_code, 404)
        Admin.objects.create(user=other)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.assertEqual(self.post(self.url).status_code, 403)

    def test_invalid_input_never_creates_a_project(self):
        for changes in [{'title': '  '}, {'description': ''}, {'budget': '0'}, {'budget': '1000'}, {'budget': '10000000000'},
                        {'skills': list('abcdef')}, {'skills': ['React', 'react']}, {'category': '99999'},
                        {'pricing_type': 'other'}, {'action': 'unexpected'}]:
            with self.subTest(changes=changes):
                self.assertEqual(self.post(self.url, **changes).status_code, 400)
        self.assertFalse(Project.objects.exists())
