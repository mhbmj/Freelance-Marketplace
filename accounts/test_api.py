from django.test import Client, TestCase

from .test_offers import sign_contract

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

    def test_public_skill_directory(self):
        url = '/api/categories/skills/'
        groups = self.client.get(url).json()['groups']
        with self.settings(ROOT_URLCONF='accounts.legacy_urls'):
            self.assertEqual(groups, self.client.get('/categories/').context['categories_data'])
        self.assertEqual(len(groups), 6)
        self.assertEqual(sum(len(group['skills']) for group in groups), 42)
        self.assertEqual(self.client.post(url).status_code, 405)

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

    def test_project_history_visibility(self):
        owner = self.project.employer
        worker = User.objects.create_user(email='selected@example.org')
        other = User.objects.create_user(email='other@example.org')
        base = f'/api/projects/{self.project.pk}/'
        draft = f'/api/projects/{self.draft.pk}/'
        self.project.proposals.create(freelancer=worker, bid_amount=2000, status='ACCEPTED')
        self.project.status = 'COMPLETED'
        self.project.save()
        self.assertEqual(self.client.get(base).status_code, 404)
        self.client.force_login(other)
        self.assertEqual(self.client.get(base).status_code, 404)
        self.assertEqual(self.client.get(base + 'proposals/').status_code, 404)
        self.client.force_login(worker)
        self.assertEqual(self.client.get(draft).status_code, 404)
        self.assertEqual(self.client.get(base).json()['status'], 'COMPLETED')
        data = self.client.get(base + 'proposals/').json()
        self.assertTrue(data['workspace'])
        self.assertFalse(data['canSubmit'])
        self.assertEqual(self.client.post(base + 'proposals/', {'bid_amount': 2500}).status_code, 404)
        self.client.force_login(owner)
        response = self.client.get(draft)
        self.assertEqual(response.json()['status'], 'DRAFT')
        self.assertIn('no-store', response.headers['Cache-Control'])
        self.assertFalse(self.client.get(draft + 'proposals/').json()['canSubmit'])
        self.assertEqual(self.client.get('/api/projects/').json()['count'], 0)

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

    def test_shortlist_is_private_persistent_and_project_specific(self):
        worker = User.objects.create(username='worker', email='worker@example.org', role='FREELANCER')
        other = User.objects.create(username='second', email='second@example.org', role='FREELANCER')
        bid = self.project.proposals.create(freelancer=worker, bid_amount=1500)
        second = self.project.proposals.create(freelancer=other, bid_amount=1800)
        self.draft.status = 'OPEN'
        self.draft.save()
        unrelated = self.draft.proposals.create(freelancer=worker, bid_amount=2200)
        base = f'/api/projects/{self.project.pk}/proposals/'
        url = f'{base}{bid.pk}/review/'
        self.client.force_login(self.project.employer)
        for _ in range(2):
            self.assertEqual(self.client.post(url, {'action': 'shortlist'}).status_code, 200)
        results = self.client.get(base).json()['results']
        self.assertEqual([row['id'] for row in results if row['shortlisted']], [bid.pk])
        self.assertTrue(all(row['status'] == 'PENDING' for row in results))
        self.project.refresh_from_db()
        self.assertEqual(self.project.status, 'OPEN')
        self.assertFalse(self.project.messages.exists())
        unrelated.refresh_from_db()
        self.assertFalse(unrelated.shortlisted)
        self.client.post(f'{base}{second.pk}/review/', {'action': 'shortlist'})
        owned = self.client.get('/api/dashboard/').json()['my_projects']
        self.assertEqual({p['id']: p['shortlistedCount'] for p in owned}, {self.project.pk: 2, self.draft.pk: 0})
        self.client.force_login(worker)
        self.assertNotIn('shortlisted', self.client.get(base).json()['results'][0])
        self.assertNotIn('shortlistedCount', self.client.get('/api/dashboard/').json()['explore'][0])
        self.client.force_login(self.project.employer)
        self.client.post(url, {'action': 'unshortlist'})
        bid.refresh_from_db()
        self.assertFalse(bid.shortlisted)
        self.assertEqual(bid.status, 'PENDING')

    def test_shortlist_permissions_and_stale_bids(self):
        worker = User.objects.create(username='worker', email='worker@example.org')
        bid = self.project.proposals.create(freelancer=worker, bid_amount=1500)
        url = f'/api/projects/{self.project.pk}/proposals/{bid.pk}/review/'
        body = {'action': 'shortlist'}
        self.assertEqual(self.client.post(url, body).status_code, 401)
        self.client.force_login(worker)
        self.assertEqual(self.client.post(url, body).status_code, 404)
        self.client.force_login(self.project.employer)
        self.assertEqual(self.client.post(url.replace(f'projects/{self.project.pk}', f'projects/{self.draft.pk}'),
                                          body).status_code, 409)
        self.project.status = 'COMPLETED'
        self.project.save()
        self.assertEqual(self.client.post(url, body).status_code, 409)
        self.project.status = 'OPEN'
        self.project.save()
        bid.status = 'WITHDRAWN'
        bid.save()
        self.assertEqual(self.client.post(url, body).status_code, 409)
        bid.refresh_from_db()
        self.assertFalse(bid.shortlisted)

    def test_shortlist_cleared_on_withdrawal_and_review(self):
        bids = []
        for i in range(4):
            person = User.objects.create(username=f'user{i}', email=f'u{i}@example.org')
            bids.append(self.project.proposals.create(freelancer=person, bid_amount=1500, shortlisted=True))
        self.client.force_login(bids[0].freelancer)
        response = self.client.post('/api/dashboard/', {'action': 'withdraw', 'id': bids[0].pk})
        self.assertEqual(response.status_code, 200)
        self.client.force_login(self.project.employer)
        url = f'/api/projects/{self.project.pk}/proposals/{bids[1].pk}/review/'
        self.assertEqual(self.client.post(url, {'action': 'reject'}).status_code, 200)
        sign_contract(self, bids[2])
        self.assertFalse(self.project.proposals.filter(shortlisted=True).exists())

    def test_owner_review(self):
        bids = []
        for i in range(4):
            person = User.objects.create(username=f'worker{i}', email=f'w{i}@example.com')
            bids.append(self.project.proposals.create(freelancer=person, bid_amount=1500))
        bids[3].status = 'WITHDRAWN'
        bids[3].save()
        base = f'/api/projects/{self.project.pk}/proposals/'

        def review(index, action):
            return self.client.post(f'{base}{bids[index].pk}/review/', {'action': action})

        self.assertEqual(review(0, 'accept').status_code, 401)
        self.client.force_login(bids[0].freelancer)
        self.assertEqual(review(0, 'accept').status_code, 404)
        self.client.force_login(self.project.employer)
        self.assertEqual(review(0, 'invalid').status_code, 400)
        self.assertEqual(review(3, 'accept').status_code, 409)
        self.assertEqual(review(0, 'reject').json()['projectStatus'], 'OPEN')
        self.assertEqual(review(0, 'accept').status_code, 409)
        self.assertEqual(review(1, 'accept').status_code, 400)
        sign_contract(self, bids[1])
        data = self.client.get(base).json()
        self.assertEqual(data['projectStatus'], 'IN_PROGRESS')
        self.assertEqual({row['id']: row['status'] for row in data['results']}, {
            bids[0].pk: 'REJECTED', bids[1].pk: 'ACCEPTED',
            bids[2].pk: 'REJECTED', bids[3].pk: 'WITHDRAWN',
        })
        self.assertEqual(review(2, 'accept').status_code, 409)
        self.assertEqual(review(1, 'reject').status_code, 409)
        self.assertEqual(self.project.messages.filter(message_type='PROPOSAL_ACCEPTED',
                                                      receiver=bids[1].freelancer).count(), 1)

    def test_review_requires_post_csrf_and_matching_project(self):
        worker = User.objects.create(username='worker', email='worker@example.org')
        bid = self.draft.proposals.create(freelancer=worker, bid_amount=1500)
        url = f'/api/projects/{self.project.pk}/proposals/{bid.pk}/review/'
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.project.employer)
        self.assertEqual(client.get(url).status_code, 405)
        self.assertEqual(client.post(url, {'action': 'accept'}).status_code, 403)
        token = client.get('/api/auth/session/').json()['csrfToken']
        self.assertEqual(client.post(url, {'action': 'accept'}, HTTP_X_CSRFTOKEN=token).status_code, 404)
        bid.refresh_from_db()
        self.assertEqual(bid.status, 'PENDING')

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
