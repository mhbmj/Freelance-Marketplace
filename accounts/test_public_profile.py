from django.test import TestCase
from django.urls import reverse

from .models import Portfolio, Project, ProjectReview, User, UserProfile, WorkExperience


class PublicProfileTests(TestCase):
    def setUp(self):
        self.member = User.objects.create_user(email='member@example.com', username='artist',
                                               first_name='مریم', last_name='رضایی', phone_number='09120000123')
        self.url = reverse('api-public-profile', args=[self.member.pk])

    def test_public_details_and_reviews_without_contact_information(self):
        author = User.objects.create_user(email='client@example.com', role='EMPLOYER')
        project = Project.objects.create(employer=author, title='Demo', pricing_type='HOURLY',
                                         budget=200, status='COMPLETED')
        ProjectReview.objects.create(project=project, author=author, recipient=self.member, rating=4)
        UserProfile.objects.create(user=self.member, location='تهران')
        WorkExperience.objects.create(user=self.member, title='طراح', company='Studio')
        Portfolio.objects.create(user=self.member, title='Design', project_url='javascript:invalid')
        response = self.client.get(self.url)
        data = response.json()
        self.assertEqual(data['name'], 'مریم رضایی')
        self.assertEqual(data['location'], 'تهران')
        self.assertEqual(data['experience'][0]['title'], 'طراح')
        self.assertEqual(data['reviews'][0]['authorId'], author.pk)
        self.assertEqual(data['rating'], 4)
        self.assertIsNone(data['portfolio'][0]['url'])
        for private in (author.email, self.member.email, self.member.phone_number, 'password'):
            self.assertNotContains(response, private)
        self.assertEqual(self.client.get(reverse('api-public-profile', args=[author.pk])).json()['completed'], 1)

    def test_completed_work_only_for_participants(self):
        owner = User.objects.create_user(email='owner@example.com')
        for status, bid in [('COMPLETED', 'ACCEPTED'), ('COMPLETED', 'REJECTED'), ('IN_PROGRESS', 'ACCEPTED')]:
            project = Project.objects.create(employer=owner, title=status + bid, pricing_type='HOURLY',
                                             description='Private scope', budget=2000, status=status)
            project.proposals.create(freelancer=self.member, status=bid, bid_amount=2000)
        self.member.certificates.create(title='Award', issuing_organization='Uni', issue_date='2024-01-01',
                                        credential_url='javascript:invalid')
        data = self.client.get(self.url).json()
        self.assertIsNone(data['certificates'][0]['credential_url'])
        self.assertEqual(data['completed'], 1)
        item = data['completedProjects'][0]
        self.assertEqual(item, {'title': 'COMPLETEDACCEPTED', 'asEmployer': False, 'id': item['id']})
        owned = self.client.get(reverse('api-public-profile', args=[owner.pk])).json()['completedProjects']
        self.assertEqual(len(owned), 2)
        self.assertTrue(all(p['asEmployer'] for p in owned))

    def test_visibility(self):
        self.assertEqual(self.client.post(self.url).status_code, 405)
        for status in ('SUSPENDED', 'INACTIVE'):
            self.member.status = status
            self.member.save(update_fields=['status'])
            self.assertEqual(self.client.get(self.url).status_code, 404)
            self.assertEqual(self.client.get('/api/freelancers/').json()['count'], 0)
