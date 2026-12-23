from functools import wraps

from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Count, Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods, require_POST

from . import frontend
from .models import Category, Contract, Project, Proposal, Skill, User, ViolationReport


CATALOG = {'categories': Category, 'skills': Skill}


def error(message, status=400, field=None):
    return JsonResponse({'errors': {field: [message]}} if field else {'error': message}, status=status)


def admin_only(view):
    @wraps(view)
    @never_cache
    def guarded(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return error('ابتدا وارد حساب شوید.', 401)
        if not request.user.is_active or not request.user.is_staff:
            return error('دسترسی فقط برای مدیران فعال است.', 403)
        return view(request, *args, **kwargs)
    return guarded


@admin_only
def panel(request):
    return frontend.page(request)


@never_cache
@require_POST
@transaction.atomic
def report_user(request, user_id):
    user = request.user
    if not user.is_authenticated or not user.is_active:
        return error('ابتدا وارد حساب شوید.', 401)
    if user.pk == user_id:
        return error('گزارش حساب خودتان ممکن نیست.')
    if user_id >= 2**63:
        return error('کاربر پیدا نشد.', 404)
    target = get_object_or_404(User, pk=user_id, status='ACTIVE')
    details = request.POST.get('details', '').strip()
    if not 1 <= len(details) <= 2000:
        return error('شرح تخلف را در ۱ تا ۲٬۰۰۰ کاراکتر وارد کنید.', field='details')
    report, created = ViolationReport.objects.get_or_create(
        reporter=user, target=target, status='OPEN', defaults={'details': details},
    )
    if not created:
        return error('گزارش قبلی شما درباره این کاربر در حال بررسی است.', 409)
    return JsonResponse({'id': report.pk}, status=201)


def distribution(model):
    counts = dict(model.objects.values_list('status').annotate(total=Count('pk')))
    return [{'label': label, 'value': counts.get(key, 0)} for key, label in model.STATUS_CHOICES]


def person(user):
    return {'id': user.pk, 'name': user.full_name or user.username or user.email}


def page_data(query, params, serialize):
    page = Paginator(query, 15).get_page(params.get('page', '1')[:8])
    return JsonResponse({'results': [serialize(row) for row in page], 'count': page.paginator.count,
                         'page': page.number, 'pages': page.paginator.num_pages})


def user_data(user):
    return {**person(user), 'username': user.username, 'email': user.email, 'joined': user.created_at,
            'status': user.status, 'admin': hasattr(user, 'admin'), 'role': user.role}


def report_data(row):
    return {'id': row.pk, 'target': person(row.target), 'reporter': person(row.reporter),
            'details': row.details, 'status': row.status, 'created': row.created_at, 'note': row.note,
            'reviewer': person(row.reviewer) if row.reviewer_id else None, 'reviewed': row.reviewed_at}


@admin_only
@require_http_methods(['GET'])
def browse(request, section):
    params = request.GET
    q = params.get('q', '').strip()[:150]
    if section == 'overview':
        return JsonResponse({
            'totals': {'users': User.objects.count(), 'projects': Project.objects.count(),
                       'proposals': Proposal.objects.count(), 'contracts': Contract.objects.count()},
            'pending': ViolationReport.objects.filter(status='OPEN').count(),
            'charts': {'projects': distribution(Project), 'users': distribution(User),
                       'proposals': distribution(Proposal)},
        })
    if section == 'users':
        rows = User.objects.select_related('admin').order_by('-id')
        key = params.get('user', '')
        if key.isascii() and key.isdecimal() and len(key) <= 19 and int(key) < 2**63:
            rows = rows.filter(pk=int(key))
        for word in q.split()[:6]:
            rows = rows.filter(Q(first_name__icontains=word) | Q(last_name__icontains=word)
                               | Q(username__icontains=word) | Q(email__icontains=word))
        if params.get('status') in dict(User.STATUS_CHOICES):
            rows = rows.filter(status=params['status'])
        return page_data(rows, params, user_data)
    if section == 'reports':
        rows = ViolationReport.objects.select_related('reporter', 'target', 'reviewer').order_by('-id')
        if params.get('status') in ViolationReport.Status.values:
            rows = rows.filter(status=params['status'])
        return page_data(rows, params, report_data)
    if section in CATALOG:
        rows = CATALOG[section].objects.filter(name__icontains=q).order_by('name', 'pk')
        return page_data(rows, params, lambda row: {'id': row.pk, 'name': row.name, 'description': row.description})
    return error('بخش پیدا نشد.', 404)


@admin_only
@require_POST
@transaction.atomic
def manage(request, section):
    data = request.POST
    action = data.get('action')
    raw = data.get('id', '')
    pk = int(raw) if raw.isascii() and raw.isdecimal() and len(raw) <= 19 else 0
    if not 0 < pk < 2**63 and not (section in CATALOG and action == 'create'):
        return error('شناسه معتبر نیست.')
    status = data.get('status')
    if section == 'users' and action == 'status' and status in dict(User.STATUS_CHOICES):
        member = get_object_or_404(User.objects.select_for_update(), pk=pk)
        if member.pk == request.user.pk or member.is_staff:
            return error('تغییر وضعیت حساب مدیر مجاز نیست.', 403)
        member.status = status
        member.save(update_fields=['status', 'updated_at'])
    elif section == 'reports' and action == 'review' and status in ('RESOLVED', 'DISMISSED'):
        row = get_object_or_404(ViolationReport.objects.select_for_update(), pk=pk)
        if row.status != 'OPEN':
            return error('این گزارش قبلاً بررسی شده است.', 409)
        if request.user.pk in (row.target_id, row.reporter_id):
            return error('گزارش مرتبط با شما باید توسط مدیر دیگری بررسی شود.', 403)
        note = data.get('note', '').strip()
        if not 1 <= len(note) <= 1000:
            return error('نتیجه بررسی را در ۱ تا ۱٬۰۰۰ کاراکتر بنویسید.', field='note')
        row.status, row.reviewer, row.reviewed_at, row.note = status, request.user, timezone.now(), note
        row.save(update_fields=['status', 'reviewer', 'reviewed_at', 'note'])
    elif section in CATALOG and action in ('create', 'edit', 'delete'):
        model = CATALOG[section]
        row = model() if action == 'create' else get_object_or_404(model.objects.select_for_update(), pk=pk)
        if action == 'delete':
            if any(getattr(row, rel.get_accessor_name()).exists() for rel in model._meta.related_objects):
                return error('این مورد در حال استفاده است و امکان حذف آن وجود ندارد.', 409)
            row.delete()
        else:
            name = data.get('name', '').strip()
            if not 1 <= len(name) <= 50:
                return error('نام باید بین ۱ تا ۵۰ کاراکتر باشد.', field='name')
            if model.objects.filter(name__iexact=name).exclude(pk=row.pk).exists():
                return error('این نام قبلاً ثبت شده است.', field='name')
            row.name = name
            row.description = data.get('description', '').strip()
            row.save()
    else:
        return error('درخواست معتبر نیست.')
    return JsonResponse({'saved': True})
