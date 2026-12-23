from pathlib import Path

from django import forms
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.urls import path
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.debug import sensitive_post_parameters
from django.views.decorators.http import require_http_methods, require_POST

from .forms import RoleSelectionForm
from .models import Category, Certificate, Education, Portfolio, Project, Skill, UserProfile, UserSkill, WorkExperience
from .views import certificate_data, forgot_password_view, reset_password_confirm_view


@never_cache
@require_POST
def forgot(request):
    return forgot_password_view(request, react=True)


@never_cache
@sensitive_post_parameters()
@require_POST
def reset(request):
    return reset_password_confirm_view(request, request.POST.get('uid', ''),
                                       request.POST.get('token', ''), react=True)


class ProfileForm(forms.ModelForm):
    class Meta:
        model = UserProfile
        fields = ('bio', 'professional_title', 'location', 'avatar')

    def clean_avatar(self):
        image = self.files.get('avatar')
        if not image:
            return self.instance.avatar
        if image.size > 5 * 1024 * 1024:
            raise forms.ValidationError('حجم تصویر نباید بیشتر از ۵ مگابایت باشد.')
        header = image.read(12)
        image.seek(0)
        ext = Path(image.name).suffix.lower()
        if not ((ext in ('.jpg', '.jpeg') and header.startswith(b'\xff\xd8\xff'))
                or (ext == '.png' and header.startswith(b'\x89PNG\r\n\x1a\n'))
                or (ext == '.webp' and header.startswith(b'RIFF') and header[8:] == b'WEBP')):
            raise forms.ValidationError('تصویر JPG، PNG یا WebP انتخاب کنید.')
        return image


class CategoriesForm(forms.Form):
    categories = forms.ModelMultipleChoiceField(queryset=Category.objects.all())


class CertificateForm(forms.ModelForm):
    issue_date = forms.DateField(input_formats=['%Y-%m-%d'], error_messages={
        'required': 'تاریخ صدور را انتخاب کنید.',
        'invalid': 'تاریخ صدور معتبر نیست.',
    })
    credential_url = forms.CharField(required=False, max_length=255, error_messages={
        'max_length': 'لینک گواهینامه حداکثر ۲۵۵ کاراکتر است.',
    })

    class Meta:
        model = Certificate
        fields = ('title', 'issuing_organization', 'issue_date', 'credential_url')
        error_messages = {
            'title': {'required': 'عنوان گواهینامه را وارد کنید.', 'max_length': 'حداکثر ۱۵۰ کاراکتر وارد کنید.'},
            'issuing_organization': {'required': 'نام صادرکننده را وارد کنید.', 'max_length': 'حداکثر ۱۵۰ کاراکتر وارد کنید.'},
            'credential_url': {'invalid': 'لینک کامل و معتبر گواهینامه را وارد کنید.'},
        }

    def clean_issue_date(self):
        date = self.cleaned_data['issue_date']
        if date > timezone.localdate():
            raise forms.ValidationError('تاریخ صدور نمی‌تواند در آینده باشد.')
        return date

    def clean_credential_url(self):
        url = self.cleaned_data['credential_url']
        if url and not url.lower().startswith(('http://', 'https://')):
            raise forms.ValidationError('لینک کامل را با https:// یا http:// وارد کنید.')
        return url


@transaction.atomic
def save_certificate(request, action):
    record = None
    if action != 'certificate':
        key = request.POST.get('id', '')
        if key.isascii() and key.isdecimal() and len(key) <= 19 and int(key) < 2**63:
            record = request.user.certificates.select_for_update().filter(pk=key).first()
        if not record:
            return JsonResponse({'errors': {'__all__': ['گواهینامه در دسترس نیست.']}}, status=404)
    if action == 'delete_certificate':
        record.delete()
    else:
        form = CertificateForm(request.POST, instance=record)
        if not form.is_valid():
            return errors(form)
        form.instance.user = request.user
        form.save()
    return JsonResponse({'saved': True, 'certificates': certificate_data(request.user)})


class SkillsForm(forms.Form):
    skills = forms.ModelMultipleChoiceField(queryset=Skill.objects.all())


history_fields = ('start_date', 'end_date', 'is_current', 'description')
record_forms = {
    'experience': forms.modelform_factory(WorkExperience, fields=('title', 'company', *history_fields)),
    'education': forms.modelform_factory(Education, fields=('degree', 'institution', *history_fields)),
    'portfolio': forms.modelform_factory(Portfolio, fields=('title', 'description', 'project_url',
        'service_type', 'user_role', 'skills', 'tags', 'duration', 'min_price', 'max_price', 'file')),
}


def profile_percent(user, profile, skills):
    return 30 + sum(points for value, points in (
        (user.username, 15), (profile.bio, 15), (profile.location, 10), (skills, 15), (profile.avatar, 15)
    ) if value)


def profile_data(request):
    user = request.user
    profile = UserProfile.objects.filter(user=user).first() or UserProfile(user=user)
    skills = list(UserSkill.objects.filter(user=user).values_list('skill_id', flat=True))
    percent = profile_percent(user, profile, skills)
    return JsonResponse({
        'name': f'{user.first_name} {user.last_name}'.strip(),
        'bio': profile.bio, 'professional_title': profile.professional_title,
        'location': profile.location, 'avatar': profile.avatar.url if profile.avatar else None,
        'percent': percent, 'skills': skills, 'userId': user.pk,
        'certificates': certificate_data(user), 'today': timezone.localdate(),
        'categories': [int(i) for i in request.session.get('selected_categories', []) if str(i).isdecimal()],
        'categoryOptions': list(Category.objects.order_by('id').values('id', 'name')),
        'skillOptions': list(Skill.objects.order_by('name').values('id', 'name')),
        'experience': list(user.work_experiences.order_by('-id').values('id', 'title', 'company', *history_fields)),
        'education': list(user.educations.order_by('-id').values('id', 'degree', 'institution', *history_fields)),
        'portfolio': list(user.portfolios.order_by('-id').values('id', 'title', 'description', 'service_type')),
    })


def errors(form):
    return JsonResponse({'errors': dict(form.errors)}, status=400)


@never_cache
@require_http_methods(['GET', 'POST'])
def profile(request):
    user = request.user
    if not user.is_authenticated:
        return JsonResponse({'errors': {'__all__': ['ابتدا وارد حساب شوید.']}}, status=401)
    if request.method == 'GET':
        return profile_data(request)

    action = request.POST.get('action')
    if action == 'role':
        form = RoleSelectionForm(request.POST, user=user)
        if not form.is_valid():
            return errors(form)
        user.username = form.cleaned_data['username']
        user.role = form.cleaned_data['role']
        try:
            with transaction.atomic():
                user.save(update_fields=['role', 'username'])
        except IntegrityError:
            form.add_error('username', 'نام کاربری در دسترس نیست.')
            return errors(form)
    elif action == 'categories':
        form = CategoriesForm(request.POST)
        if not form.is_valid():
            return errors(form)
        request.session['selected_categories'] = [item.pk for item in form.cleaned_data['categories']]
    elif action == 'skills':
        form = SkillsForm(request.POST)
        if not form.is_valid():
            return errors(form)
        ids = {skill.id for skill in form.cleaned_data['skills']}
        with transaction.atomic():
            current = UserSkill.objects.filter(user=user)
            current.exclude(skill_id__in=ids).delete()
            added = ids.difference(current.values_list('skill_id', flat=True))
            UserSkill.objects.bulk_create([UserSkill(user=user, skill_id=i, years_of_experience=1) for i in added])
    elif action == 'profile':
        instance = UserProfile.objects.filter(user=user).first() or UserProfile(user=user)
        form = ProfileForm(request.POST, request.FILES, instance=instance)
        if not form.is_valid():
            return errors(form)
        try:
            with transaction.atomic():
                form.save()
        except OSError:
            if 'avatar' not in request.FILES:
                raise
            return JsonResponse({'errors': {'avatar': [
                'ذخیره عکس روی سرور ممکن نشد. تغییر عکس را لغو کن و دوباره اطلاعات را ذخیره کن.'
            ]}}, status=503)
    elif action in ('certificate', 'edit_certificate', 'delete_certificate'):
        return save_certificate(request, action)
    elif action in record_forms:
        form = record_forms[action](request.POST, request.FILES)
        if not form.is_valid():
            return errors(form)
        record = form.save(commit=False)
        record.user = user
        if action != 'portfolio' and record.is_current:
            record.end_date = 'امروز'
        if action == 'portfolio':
            for field in ('min_price', 'max_price'):
                if (getattr(record, field) or 0) < 0:
                    form.add_error(field, 'مبلغ باید صفر یا بیشتر باشد.')
            if form.errors:
                return errors(form)
            if record.min_price is not None and record.max_price is not None and record.min_price > record.max_price:
                form.add_error('max_price', 'حداکثر مبلغ باید برابر یا بیشتر از حداقل مبلغ باشد.')
                return errors(form)
            if record.file and (record.file.size > 5 * 1024 * 1024 or
                                Path(record.file.name).suffix.lower() not in ('.jpg', '.jpeg', '.png', '.webp', '.pdf')):
                form.add_error('file', 'تصویر یا PDF حداکثر ۵ مگابایت انتخاب کنید.')
                return errors(form)
        record.save()
    else:
        return JsonResponse({'errors': {'__all__': ['درخواست نامعتبر است.']}}, status=400)
    return JsonResponse({'saved': True})


PORTFOLIO_SERVICES = (
    'طراحی رابط کاربری UI/UX', 'برنامه‌نویسی و توسعه وب', 'طراحی اپلیکیشن موبایل',
    'طراحی گرافیک و هویت بصری', 'تولید محتوا و سئو', 'مدل‌سازی و انیمیشن',
    'ترجمه و نگارش', 'مهندسی و معماری',
)
DURATION_UNITS = ('روز', 'هفته', 'ماه', 'ساعت')


class PortfolioForm(record_forms['portfolio']):
    title = forms.CharField(max_length=80)
    service_type = forms.ChoiceField(choices=[(s, s) for s in PORTFOLIO_SERVICES])
    user_role = forms.CharField(max_length=30)
    skills = forms.CharField(max_length=255)
    description = forms.CharField()
    duration_number = forms.IntegerField(required=False, min_value=1, max_value=2147483647)
    duration_unit = forms.ChoiceField(required=False, choices=[(u, u) for u in DURATION_UNITS])
    min_price = forms.IntegerField(required=False, min_value=0, max_value=999999999999)
    max_price = forms.IntegerField(required=False, min_value=0, max_value=999999999999)

    def clean_file(self):
        file = self.cleaned_data.get('file')
        if file and (file.size > 20 * 1024 * 1024 or
                     Path(file.name).suffix.lower() not in ('.jpg', '.jpeg', '.png', '.webp', '.pdf', '.mp4', '.mp3')):
            raise forms.ValidationError('تصویر، PDF، MP4 یا MP3 تا ۲۰ مگابایت انتخاب کنید.')
        return file

    def clean(self):
        data = super().clean()
        low, high = data.get('min_price'), data.get('max_price')
        if low is not None and high is not None and high < low:
            self.add_error('max_price', 'حداکثر مبلغ باید برابر یا بیشتر از حداقل مبلغ باشد.')
        number = data.get('duration_number')
        unit = data.get('duration_unit') or 'روز'
        data['duration'] = f'{number} {unit}' if number else ''
        return data


@never_cache
@require_http_methods(['GET', 'POST'])
def portfolio(request):
    if not request.user.is_authenticated:
        return JsonResponse({'errors': {'__all__': ['ابتدا وارد حساب شوید.']}}, status=401)
    if request.method == 'GET':
        projects = Project.objects.filter(
            status='COMPLETED', proposals__freelancer=request.user, proposals__status='ACCEPTED',
        ).prefetch_related('projectskill_set__skill').order_by('-updated_at')
        return JsonResponse({
            'services': PORTFOLIO_SERVICES, 'units': DURATION_UNITS,
            'projects': [{'id': p.pk, 'title': p.title,
                          'skills': [link.skill.name for link in p.projectskill_set.all()]} for p in projects],
        })
    form = PortfolioForm(request.POST, request.FILES)
    if not form.is_valid():
        return errors(form)
    item = form.save(commit=False)
    item.user = request.user
    try:
        item.save()
    except OSError:
        return JsonResponse({'errors': {'file': ['ذخیره فایل ممکن نشد. دوباره تلاش کنید.']}}, status=503)
    return JsonResponse({'saved': True, 'id': item.pk}, status=201)


urlpatterns = [
    path('portfolio/', portfolio),
    path('forgot-password/', forgot),
    path('password-reset/', reset),
    path('profile/', profile),
]
