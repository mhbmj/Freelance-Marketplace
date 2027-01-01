from urllib.parse import quote

from django.conf import settings
from django.http import FileResponse, Http404, HttpResponse
from django.shortcuts import redirect
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_safe


@never_cache
@require_safe
def page(request, **params):
    """Serve the Vite shell only on known UI routes, never over API or media paths."""
    if 'uidb64' in params:
        return redirect('/password-reset/#' + quote(params['uidb64'], safe='') + '/' + quote(params['token'], safe=''))
    index = settings.FRONTEND_DIST / 'index.html'
    if index.is_file():
        return HttpResponse(index.read_bytes(), content_type='text/html; charset=utf-8')
    if settings.DEBUG and settings.VITE_DEV_ORIGIN != request.build_absolute_uri('/').rstrip('/'):
        return redirect(settings.VITE_DEV_ORIGIN + request.get_full_path())
    return HttpResponse('ابتدا بیلد فرانت‌اند را اجرا کنید.', status=503)


@require_safe
def asset(request, filename):
    root = (settings.FRONTEND_DIST / 'assets').resolve()
    file = (root / filename).resolve()
    if file.parent != root or not file.is_file():
        raise Http404
    response = FileResponse(file.open('rb'), content_type='text/javascript' if file.suffix == '.js' else None)
    response['Cache-Control'] = 'public, max-age=31536000, immutable'
    return response
