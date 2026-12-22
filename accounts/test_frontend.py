from pathlib import Path
from tempfile import TemporaryDirectory

from django.test import SimpleTestCase
from django.urls import resolve

from . import frontend


class ReactPageTests(SimpleTestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.enterContext(self.settings(FRONTEND_DIST=self.root))
        (self.root / 'index.html').write_text('<div id="root"></div>', encoding='utf-8')
        (self.root / 'assets').mkdir()
        (self.root / 'assets' / 'app.js').write_text('export {}', encoding='utf-8')

    def test_direct_navigation_uses_react(self):
        for route in (
            '/', '/login/', '/signup/', '/welcome/', '/coming-soon/', '/select-role/', '/switch-role/',
            '/onboarding/categories/', '/onboarding/skills/', '/profile/', '/profile/portfolio/new/',
            '/users/2/', '/dashboard/', '/dashboard/notifications/', '/dashboard/messages/',
            '/projects/', '/projects/new/', '/projects/2/', '/projects/2/edit/', '/projects/2/workspace/',
            '/projects/2/publish/', '/proposals/3/withdraw/', '/proposals/3/review/', '/categories/',
            '/freelancers/', '/terms/', '/forgot-password/', '/password-reset/', '/password-reset/done/',
            '/logout/',
        ):
            with self.subTest(route=route):
                self.assertIs(resolve(route).func, frontend.page)
                response = self.client.get(route)
                self.assertContains(response, 'id="root"')
                self.assertIn('no-store', response.headers['Cache-Control'])
        self.assertEqual(self.client.post('/projects/2/publish/').status_code, 405)

    def test_assets_and_api_are_not_pages(self):
        response = self.client.get('/assets/app.js')
        self.assertIn('javascript', response.headers['Content-Type'])
        self.assertEqual(b''.join(response.streaming_content), b'export {}')
        self.assertEqual(self.client.get('/assets/missing.js').status_code, 404)
        self.assertEqual(self.client.get('/api/missing/').status_code, 404)
        self.assertIsNone(self.client.get('/api/auth/session/').json()['user'])
        self.assertIsNot(resolve('/admin/').func, frontend.page)

    def test_reset_redirect_and_dev_fallback(self):
        self.assertRedirects(self.client.get('/password-reset/MQ/abc-123/'),
                             '/password-reset/#MQ/abc-123', fetch_redirect_response=False)
        (self.root / 'index.html').unlink()
        with self.settings(DEBUG=True, VITE_DEV_ORIGIN='http://127.0.0.1:5174'):
            self.assertRedirects(self.client.get('/projects/?q=React'), 'http://127.0.0.1:5174/projects/?q=React',
                                 fetch_redirect_response=False)
        with self.settings(DEBUG=False):
            self.assertEqual(self.client.get('/').status_code, 503)
