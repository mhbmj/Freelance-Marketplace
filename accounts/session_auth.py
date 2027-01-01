from django.contrib.auth import login, logout
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.urls import path
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST

from .forms import LoginForm, SignupForm
from .rate_limit import (
    LOGIN_MAX_FAILED_ATTEMPTS, is_login_rate_limited,
    record_login_failed_attempt, reset_login_attempts,
)

REMEMBER_SECONDS = 30 * 24 * 60 * 60


def sign_in(request, form):
    """Apply the same attempt limit and session lifetime to both clients."""
    email = form.account.email.lower() if form.account else ''
    if email and is_login_rate_limited(email):
        return 429
    if not form.is_valid():
        if email and form.cleaned_data.get('password'):
            if record_login_failed_attempt(email) >= LOGIN_MAX_FAILED_ATTEMPTS:
                return 429
        return 400
    reset_login_attempts(email)
    login(request, form.cleaned_data['user'])
    request.session.set_expiry(REMEMBER_SECONDS if request.POST.get('remember_me') else 0)
    return 200


def session_response(request, status=200):
    user = request.user
    profile = None
    if user.is_authenticated:
        profile = {
            'name': user.first_name or user.username,
            'avatar': user.avatar_url,
            'username': user.username,
            'role': user.role, 'isAdmin': user.is_staff, 'id': user.pk,
            'needs_role': not (user.username and user.role),
        }
    return JsonResponse({'user': profile, 'csrfToken': get_token(request)}, status=status)


@never_cache
@require_GET
def session(request):
    return session_response(request)


@never_cache
@require_GET
def account_summary(request):
    user = request.user
    if not user.is_authenticated:
        return JsonResponse({'error': 'ابتدا وارد حساب شوید.'}, status=401)
    return JsonResponse({
        'name': user.full_name or user.username or '',
        'username': user.username, 'role': user.get_role_display() if user.role else '',
        'status': user.get_status_display(), 'joined': user.created_at,
        'email': user.email, 'phone': user.phone_number,
    })


@never_cache
@require_POST
def authenticate_form(request, signup=False):
    if request.user.is_authenticated:
        return session_response(request)
    if signup:
        form = SignupForm(request.POST)
        if form.is_valid():
            login(request, form.save())
            return session_response(request, 201)
    else:
        form = LoginForm(request.POST)
        status = sign_in(request, form)
        if status == 200:
            return session_response(request)
        if status == 429:
            return JsonResponse({'errors': {'__all__': ['۵ دقیقه دیگر دوباره تلاش کن.']}}, status=429)
    return JsonResponse({'errors': dict(form.errors)}, status=400)


@never_cache
@require_POST
def sign_out(request):
    logout(request)
    return session_response(request)


urlpatterns = [
    path('session/', session),
    path('account/', account_summary),
    path('login/', authenticate_form),
    path('signup/', authenticate_form, {'signup': True}),
    path('logout/', sign_out),
]
