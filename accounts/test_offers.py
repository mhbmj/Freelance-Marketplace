from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest import skipUnless
from unittest.mock import patch

from django.db import connection, connections
from django.test import Client, TestCase, TransactionTestCase

from .models import Contract, Message, Project, User


def sign_contract(case, bid):
    base = f'/api/projects/{bid.project_id}/'
    case.client.force_login(bid.project.employer)
    result = case.client.post(f'{base}proposals/{bid.pk}/offers/',
                              {'amount': 150000, 'duration': 7, 'terms': 'Final delivery'})
    case.assertEqual(result.status_code, 201)
    offer = bid.offers.get()
    case.client.force_login(bid.freelancer)
    response = case.client.post(f'{base}offers/{offer.pk}/respond/', {'action': 'accept'})
    case.assertEqual(response.status_code, 200)
    case.client.force_login(bid.project.employer)


class OfferSetup:
    def setUp(self):
        self.owner, self.a, self.b = [
            User.objects.create_user(username=n, email=n+'@example.com',
                                     role='EMPLOYER' if n == 'owner' else 'FREELANCER')
            for n in ('owner', 'alice', 'bob')
        ]
        self.project = Project.objects.create(employer=self.owner, title='App', pricing_type='HOURLY',
                                              budget=5000, status='OPEN')
        self.base = f'/api/projects/{self.project.pk}/'
        self.bids = [self.project.proposals.create(freelancer=u, bid_amount=2000, shortlisted=True)
                     for u in (self.a, self.b)]
        self.payload = {'amount': '3200.25', 'duration': 8, 'terms': 'Final requirements'}
        self.client.force_login(self.owner)

    def issue(self, bid):
        url = f'{self.base}proposals/{bid.pk}/offers/'
        self.assertEqual(self.client.post(url, self.payload).status_code, 201)
        return f'{self.base}offers/{bid.offers.first().pk}/respond/'


class OfferTests(OfferSetup, TestCase):
    def test_permissions_validation_and_privacy(self):
        bid = self.bids[0]
        url = f'{self.base}proposals/{bid.pk}/offers/'
        errors = self.client.post(url, {'amount': -1, 'duration': 0, 'terms': ' '}).json()['errors']
        self.assertEqual(set(errors), set(self.payload))
        response = self.issue(bid)
        self.assertEqual(self.client.post(url, self.payload).status_code, 409)
        self.assertEqual(self.client.post(response, {'action': 'accept'}).status_code, 404)
        self.client.force_login(self.b)
        self.assertEqual(self.client.post(url, self.payload).status_code, 404)
        self.assertNotContains(self.client.get(self.base+'proposals/'), self.payload['terms'])
        self.assertEqual(self.client.post(response, {'action': 'accept'}).status_code, 404)
        self.client.force_login(self.a)
        self.assertEqual(self.client.get(self.base+'workspace/').status_code, 404)
        notices = self.client.get('/api/dashboard/', {'section': 'announcements'}).json()['notices']
        self.assertEqual(notices[0]['proposalId'], bid.pk)
        self.assertFalse(Contract.objects.exists())

    def test_decline_reissue_and_accept(self):
        bid, other = self.bids
        first = self.issue(bid)
        competing = self.issue(other)
        self.client.force_login(self.a)
        self.assertEqual(self.client.post(first, {'action': 'reject'}).status_code, 200)
        self.assertEqual(self.client.post(first, {'action': 'accept'}).status_code, 409)
        self.client.force_login(self.owner)
        second = self.issue(bid)
        self.client.force_login(self.a)
        result = self.client.post(second, {'action': 'accept', 'amount': 1})
        self.assertTrue(result.json()['workspace'])
        self.assertEqual(self.client.post(second, {'action': 'accept'}).status_code, 409)
        self.assertEqual(list(bid.offers.values_list('status', flat=True)), ['ACCEPTED', 'REJECTED'])
        bid.refresh_from_db()
        self.assertEqual(bid.bid_amount, 2000)
        data = self.client.get(self.base+'workspace/').json()
        self.assertEqual(data['contract']['terms'], self.payload['terms'])
        self.assertEqual(data['amount'], self.payload['amount'])
        self.assertTrue(data['hourly'])
        self.assertEqual(data['duration'], 8)
        self.assertEqual(other.offers.get().status, 'INVALIDATED')
        self.client.force_login(self.b)
        self.assertEqual(self.client.post(competing, {'action': 'accept'}).status_code, 409)
        self.assertEqual(self.client.get(self.base+'workspace/').status_code, 404)

    def test_reject_bid_invalidates_offer_and_prevents_stale_acceptance(self):
        bid = self.bids[0]
        url = self.issue(bid)
        self.assertEqual(self.client.post(self.base+'edit/', {'action': 'save'}).status_code, 409)
        result = self.client.post(f'{self.base}proposals/{bid.pk}/review/', {'action': 'reject'})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(bid.offers.get().status, 'INVALIDATED')
        self.client.force_login(self.a)
        self.assertEqual(self.client.post(url, {'action': 'accept'}).status_code, 409)

    def test_atomic_failure_and_withdrawal(self):
        bid = self.bids[0]
        url = self.issue(bid)
        self.client.force_login(self.a)
        with patch.object(Message.objects, 'create', side_effect=RuntimeError), self.assertRaises(RuntimeError):
            self.client.post(url, {'action': 'accept'})
        self.project.refresh_from_db()
        self.assertEqual(self.project.status, 'OPEN')
        self.assertFalse(Contract.objects.exists())
        self.assertEqual(bid.offers.get().status, 'PENDING')
        self.assertEqual(self.project.proposals.filter(shortlisted=True).count(), 2)
        self.client.post('/api/dashboard/', {'action': 'withdraw', 'id': bid.pk})
        self.assertEqual(bid.offers.get().status, 'INVALIDATED')
        self.assertEqual(self.client.post(url, {'action': 'accept'}).status_code, 409)


@skipUnless(connection.vendor == 'postgresql', 'Requires PostgreSQL row locks')
class RaceTests(OfferSetup, TransactionTestCase):
    def test_concurrent_signatures(self):
        barrier = Barrier(2)
        urls = [self.issue(bid) for bid in self.bids]

        def sign(index):
            try:
                client = Client()
                client.force_login(self.bids[index].freelancer)
                barrier.wait(timeout=10)
                return client.post(urls[index], {'action': 'accept'}).status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertCountEqual(pool.map(sign, [0, 1]), [200, 409])
        self.assertEqual(Contract.objects.count(), 1)
        self.assertEqual(self.project.proposals.filter(status='ACCEPTED').count(), 1)
