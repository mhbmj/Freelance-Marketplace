from django.test import Client, TestCase

from .models import Admin, Category, Contract, Offer, Project, Skill, User, UserSkill, ViolationReport


class ManagementTests(TestCase):
    def setUp(self):
        self.manager, self.member, self.other = [
            User.objects.create_user(username=n, email=n + '@example.org') for n in ('manager', 'member', 'other')
        ]
        Admin.objects.create(user=self.manager)
        self.client.force_login(self.manager)
        self.regular = Client()
        self.regular.force_login(self.member)
        self.report_url = f'/api/users/{self.other.pk}/reports/'

    def change(self, section, **data):
        return self.client.post(f'/api/management/{section}/change/', data)

    def test_backend_guards(self):
        for url in ['/management/'] + [f'/api/management/{k}/' for k in
                                       ('overview', 'reports', 'users', 'categories', 'skills')]:
            self.assertEqual(Client().get(url).status_code, 401)
            self.assertEqual(self.regular.get(url).status_code, 403)
        for k in ('reports', 'users', 'skills', 'categories'):
            self.assertEqual(self.regular.post(f'/api/management/{k}/change/', {}).status_code, 403)
        checked = Client(enforce_csrf_checks=True)
        checked.force_login(self.manager)
        self.assertEqual(checked.post('/api/management/categories/change/', {}).status_code, 403)
        self.assertTrue(self.client.get('/api/auth/session/').json()['user']['isAdmin'])
        self.assertFalse(self.regular.get('/api/auth/session/').json()['user']['isAdmin'])

    def test_counts_and_charts(self):
        project = Project.objects.create(employer=self.other, status='IN_PROGRESS', title='Demo',
                                         budget=5000, pricing_type='HOURLY')
        bid = project.proposals.create(freelancer=self.member, status='ACCEPTED', bid_amount=3000)
        offer = Offer.objects.create(proposal=bid, amount=3000, pricing_type='HOURLY',
                                     status='ACCEPTED', duration=7, terms='Terms')
        Contract.objects.create(offer=offer, project=project)
        data = self.client.get('/api/management/overview/').json()
        self.assertEqual(data['totals'], dict(users=3, contracts=1, projects=1, proposals=1))
        for key, rows in data['charts'].items():
            self.assertEqual(sum(r['value'] for r in rows), data['totals'][key])

    def test_accounts(self):
        url = '/api/management/users/'
        rows = self.client.get(url, {'q': 'MEMBER@'}).json()['results']
        self.assertEqual([row['id'] for row in rows], [self.member.pk])
        self.assertNotIn('password', rows[0])
        targeted = self.client.get(url, {'user': self.other.pk}).json()['results']
        self.assertEqual([row['id'] for row in targeted], [self.other.pk])
        self.assertEqual(self.change('users', action='status', id=self.manager.pk, status='INACTIVE').status_code, 403)
        self.assertEqual(self.change('users', action='status', id=self.member.pk, status='ADMIN').status_code, 400)
        for status in ('SUSPENDED', 'INACTIVE', 'ACTIVE'):
            response = self.change('users', action='status', id=self.member.pk, status=status)
            self.assertEqual(response.status_code, 200)
            self.member.refresh_from_db()
            self.assertEqual(self.member.status, status)
            if status != 'ACTIVE':
                self.assertIsNone(self.regular.get('/api/auth/session/').json()['user'])

    def test_catalog_crud(self):
        for section, model in [('skills', Skill), ('categories', Category)]:
            self.assertEqual(self.change(section, action='create', name=' ').status_code, 400)
            self.assertEqual(self.change(section, action='create', name='Design').status_code, 200)
            self.assertEqual(self.change(section, action='create', name='design').status_code, 400)
            item = model.objects.get(name='Design')
            self.change(section, action='edit', id=item.pk, name='UX', description='Demo')
            rows = self.client.get(f'/api/management/{section}/', {'q': 'ux'}).json()['results']
            self.assertEqual(rows[0]['description'], 'Demo')
            self.assertEqual(self.change(section, action='delete', id=item.pk).status_code, 200)
            self.assertFalse(model.objects.filter(pk=item.pk).exists())
        skill = Skill.objects.create(name='React')
        UserSkill.objects.create(user=self.member, skill=skill)
        self.assertEqual(self.change('skills', action='delete', id=skill.pk).status_code, 409)
        self.assertTrue(UserSkill.objects.filter(skill=skill).exists())

    def test_reports(self):
        self.assertEqual(Client().post(self.report_url).status_code, 401)
        self.assertEqual(self.regular.post(f'/api/users/{self.member.pk}/reports/').status_code, 400)
        self.assertEqual(self.regular.post(self.report_url, {'details': ' '}).status_code, 400)
        body = {'details': 'Private report', 'reporter': self.other.pk, 'status': 'RESOLVED'}
        self.assertEqual(self.regular.post(self.report_url, body).status_code, 201)
        self.assertEqual(self.regular.post(self.report_url, body).status_code, 409)
        report = ViolationReport.objects.get()
        self.assertEqual(report.reporter, self.member)
        self.assertNotContains(self.regular.get(f'/api/users/{self.other.pk}/'), 'Private report')
        self.assertEqual(self.client.get('/api/management/overview/').json()['pending'], 1)
        change = dict(action='review', status='RESOLVED', id=report.pk)
        self.assertEqual(self.change('reports', **change).status_code, 400)
        self.assertEqual(self.change('reports', **change, note='Reviewed').status_code, 200)
        self.assertEqual(self.change('reports', **change, note='Repeated').status_code, 409)
        row = self.client.get('/api/management/reports/?status=RESOLVED').json()['results'][0]
        self.assertEqual(row['reviewer']['id'], self.manager.pk)
        self.assertEqual(row['note'], 'Reviewed')
