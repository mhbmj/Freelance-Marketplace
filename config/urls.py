from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

urlpatterns = [
    path('api/auth/', include('accounts.session_auth')),
    path('api/auth/', include('accounts.account_api')),
    path('admin/', admin.site.urls),
    path('', include('accounts.urls')),
]

if 'rest_framework' in settings.INSTALLED_APPS:
    urlpatterns.append(path('api/', include('accounts.api')))

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
