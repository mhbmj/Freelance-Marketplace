from datetime import timedelta

from django import forms
from django.db import transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from .amounts import ProjectAmountField
from .models import Category, Project, ProjectCategory, ProjectSkill, Skill


class ProjectForm(forms.ModelForm):
    category = forms.ModelChoiceField(queryset=Category.objects.all(), required=False)
    budget = ProjectAmountField()

    class Meta:
        model = Project
        fields = ['title', 'description', 'pricing_type', 'budget']

    def clean(self):
        data = super().clean()
        names = [name.strip() for name in self.data.getlist('skills') if name.strip()]
        if len(names) > 5 or any(len(name) > 50 for name in names):
            self.add_error(None, 'حداکثر ۵ مهارت، هر کدام تا ۵۰ کاراکتر وارد کن.')
        elif len({name.casefold() for name in names}) != len(names):
            self.add_error(None, 'مهارت تکراری وارد نکن.')
        data['skills'] = names
        return data


def save_links(project, data):
    category = data['category']
    links = project.projectcategory_set.order_by('pk')
    primary = links.first()
    if primary and primary.category != category:
        primary.delete()
    if category:
        ProjectCategory.objects.get_or_create(project=project, category=category)

    existing = {link.skill.name.casefold(): link.skill for link in project.projectskill_set.select_related('skill')}
    selected = []
    for name in data['skills']:
        skill = existing.get(name.casefold()) or Skill.objects.filter(name__iexact=name).order_by('pk').first()
        if not skill:
            skill = Skill.objects.create(name=name)
        selected.append(skill.pk)
        ProjectSkill.objects.get_or_create(project=project, skill=skill)
    project.projectskill_set.exclude(skill_id__in=selected).delete()


def error(text, status):
    return JsonResponse({'errors': {'__all__': [text]}}, status=status)


@never_cache
@require_http_methods(['GET', 'POST'])
@transaction.atomic
def editor(request, project_id=None):
    if not request.user.is_authenticated:
        return error('ابتدا وارد حساب کاربری شو.', 401)
    project = None
    if project_id is None:
        if request.user.is_staff:
            return error('مدیر سیستم امکان ثبت پروژه ندارد.', 403)
    else:
        owned = Project.objects.filter(employer=request.user)
        if request.method == 'POST':
            owned = owned.select_for_update()
        project = owned.filter(pk=project_id).first() if project_id < 2**63 else None
        if not project:
            return error('پروژه در دسترس نیست.', 404)
        if project.status not in ('DRAFT', 'OPEN'):
            return error('فقط پروژه‌های باز یا پیش‌نویس قابل ویرایش هستند.', 409)

    if request.method == 'GET':
        return JsonResponse({
            'categories': list(Category.objects.order_by('id').values('id', 'name')),
            'skills': list(Skill.objects.order_by('name').values_list('name', flat=True).distinct()),
            'project': {
                'title': project.title, 'description': project.description, 'budget': project.budget,
                'pricing_type': project.pricing_type, 'status': project.status,
                'category': project.projectcategory_set.order_by('pk').values_list('category_id', flat=True).first(),
                'skills': list(project.projectskill_set.order_by('pk').values_list('skill__name', flat=True)),
            } if project else None,
        })

    action = request.POST.get('action')
    if action not in (('save',) if project else ('draft', 'publish')):
        return error('عملیات انتخاب‌شده معتبر نیست.', 400)
    if project and project.proposals.filter(offers__status='PENDING').exists():
        return error('تا تعیین تکلیف پیشنهادهای قرارداد، ویرایش پروژه ممکن نیست.', 409)
    form = ProjectForm(request.POST, instance=project)
    if not form.is_valid():
        return JsonResponse({'errors': dict(form.errors)}, status=400)
    item = form.save(commit=False)
    if not project:
        item.employer = request.user
        item.status = 'DRAFT' if action == 'draft' else 'OPEN'
        item.deadline = timezone.now() + timedelta(days=14)
    item.save()
    save_links(item, form.cleaned_data)
    return JsonResponse({'id': item.pk, 'status': item.status}, status=200 if project else 201)
