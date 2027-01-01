import datetime
from pathlib import PurePath
from django import forms
from django.core.paginator import Paginator
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods
from django.core.exceptions import ValidationError
from django.utils import timezone
from django.shortcuts import render, redirect, get_object_or_404
from django.http import HttpResponse, HttpResponseNotAllowed, JsonResponse
from django.utils.http import content_disposition_header
from django.contrib.auth import login, logout
from django.contrib.auth.decorators import login_required
from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from django.utils.encoding import force_bytes, force_str
from django.core.mail import send_mail
from django.urls import reverse
from django.contrib import messages
from django.conf import settings
from django.db import transaction
from .proposal_api import decide_proposal, withdraw_bid
from .workspace_api import workspace_data
from django.db.models import Avg, Count, Exists, OuterRef, Prefetch, Q

from .models import (
    User, Category, Skill, UserSkill, Project, Proposal, UserProfile,
    Portfolio, Certificate, WorkExperience, Education, ProjectCategory, ProjectSkill,
    Message, MessageAttachment, ProjectReview, ProjectSubmission, ACTIVE_PROJECT_STATUSES
)
from .forms import LoginForm, SignupForm, ForgotPasswordForm, ResetPasswordForm, RoleSelectionForm
from .project_queries import open_projects
from .session_auth import REMEMBER_SECONDS, sign_in
from .rate_limit import (
    reset_login_attempts,
    check_forgot_password_rate_limit,
)


def home_view(request):
    """صفحه اصلی و لندینگ پیج پلتفرم فریلنسری (Home Page)"""
    latest_projects = Project.objects.filter(status='OPEN').order_by('-created_at')[:8]

    initials = "MA"
    if request.user.is_authenticated and request.user.first_name and request.user.last_name:
        initials = (request.user.first_name[0] + request.user.last_name[0]).upper()

    return render(request, 'accounts/home.html', {
        'latest_projects': latest_projects,
        'user_initials': initials,
    })


def login_view(request):
    if request.user.is_authenticated:
        return redirect('home')
    remembered_email = request.COOKIES.get('remembered_email', '')
    form = LoginForm(request.POST if request.method == 'POST' else None,
                     initial={'email': remembered_email})
    if request.method == 'POST':
        status = sign_in(request, form)
        if status == 429:
            return render(request, 'accounts/429.html', {
                'message': 'شما ۵ بار متوالی رمز عبور را اشتباه وارد کردید. دسترسی به مدت ۵ دقیقه مسدود گردید.',
                'wait_minutes': 5,
            }, status=429)
        if status == 200:
            user = request.user
            response = redirect('home' if user.username and user.role else 'select_role')
            if request.POST.get('remember_me'):
                response.set_cookie('remembered_email', user.email, max_age=REMEMBER_SECONDS)
            return response
    return render(request, 'accounts/login.html', {'form': form, 'remembered_email': remembered_email})


def signup_view(request):
    if request.user.is_authenticated:
        return redirect('dashboard')
    form = SignupForm(request.POST if request.method == 'POST' else None)
    if request.method == 'POST' and form.is_valid():
        login(request, form.save())
        return redirect('select_role')
    return render(request, 'accounts/signup.html', {'form': form})


@login_required
def select_role_view(request):
    """صفحه تکمیل حساب کاربری و انتخاب نقش فریلنسر / کارفرما مطابق پونیشا"""
    user = request.user
    if request.method == 'POST':
        form = RoleSelectionForm(request.POST, user=user)
        if form.is_valid():
            user.username = form.cleaned_data['username']
            user.role = form.cleaned_data['role']
            user.save()
            if user.role == 'FREELANCER':
                return redirect('onboarding_categories')
            else:
                return redirect('home')
    else:
        form = RoleSelectionForm(user=user, initial={
            'username': user.username or '',
            'role': user.role or 'FREELANCER',
        })

    return render(request, 'accounts/select_role.html', {'form': form, 'user': user})


@login_required
def onboarding_categories_view(request):
    """مرحله ۱ از ۲: انتخاب حوزه‌های فعالیت فریلنسر (Multi-select)"""
    categories = Category.objects.all().order_by('id')
    if request.method == 'POST':
        selected_ids = request.POST.getlist('categories')
        if not selected_ids:
            messages.error(request, 'لطفاً حداقل یک حوزه فعالیت را انتخاب نمایید.')
        else:
            request.session['selected_categories'] = selected_ids
            return redirect('onboarding_skills')

    selected_ids = request.session.get('selected_categories', [])
    return render(request, 'accounts/onboarding_categories.html', {
        'categories': categories,
        'selected_ids': [int(x) for x in selected_ids if str(x).isdigit()]
    })


@login_required
def onboarding_skills_view(request):
    """مرحله ۲ از ۲: انتخاب مهارت‌های تخصصی با بازگشت به صفحه مبدا (پروفایل یا داشبورد)"""
    skills = Skill.objects.all().order_by('name')
    user = request.user

    # دریافت صفحه مبدا (next) برای بازگشت به همان صفحه قبلی کاربر
    next_url = request.POST.get('next') or request.GET.get('next')
    if not next_url:
        referer = request.META.get('HTTP_REFERER', '')
        if referer and 'onboarding' not in referer and 'login' not in referer:
            next_url = referer

    if request.method == 'POST':
        selected_skill_ids = request.POST.getlist('skills')
        if not selected_skill_ids:
            messages.error(request, 'لطفاً حداقل یک مهارت را انتخاب کنید.')
        else:
            # ذخیره در دیتابیس در جدول user_skills
            UserSkill.objects.filter(user=user).delete()
            for s_id in selected_skill_ids:
                try:
                    skill_obj = Skill.objects.get(id=s_id)
                    UserSkill.objects.create(user=user, skill=skill_obj, years_of_experience=1)
                except Skill.DoesNotExist:
                    pass

            # بازگشت به صفحه قبلی کاربر (پروفایل یا داشبورد) یا صفحه اصلی
            if next_url:
                return redirect(next_url)
            return redirect('home')

    user_skills_ids = list(UserSkill.objects.filter(user=user).values_list('skill_id', flat=True))
    return render(request, 'accounts/onboarding_skills.html', {
        'skills': skills,
        'next_url': next_url,
        'user_skills_ids': user_skills_ids,
    })


@login_required
def switch_role_view(request):
    """تغییر نقش کاربر بین فریلنسر و کارفرما با پاسخ JSON"""
    if request.method == 'POST':
        role = request.POST.get('role', '').strip().upper()
        if role in ['FREELANCER', 'EMPLOYER']:
            request.user.role = role
            request.user.save(update_fields=['role'])
            return JsonResponse({'status': 'ok', 'role': role})
    return JsonResponse({'status': 'error', 'message': 'درخواست نامعتبر است.'}, status=400)


def project_chat_mode(user, project_id, partner_id, *, lock=False):
    """Only the project owner may initiate a pending proposal's negotiation."""
    if not project_id or user.pk == partner_id:
        return None
    bids = Proposal.objects.filter(project_id=project_id).filter(
        Q(project__employer=user, freelancer_id=partner_id)
        | Q(project__employer_id=partner_id, freelancer=user)
    )
    if lock:
        bids = bids.select_for_update()
    bid = bids.values('status', 'project__status', 'project__employer_id').first()
    if not bid:
        return None
    if bid['status'] == 'ACCEPTED':
        return 'workspace'
    if bid['status'] != 'PENDING' or bid['project__status'] != 'OPEN':
        return None
    if bid['project__employer_id'] == user.pk or Message.objects.filter(
        project_id=project_id, sender_id=partner_id, receiver=user, message_type='DIRECT',
    ).exists():
        return 'negotiation'
    return None


def dashboard_conversations(user, selected_key, *, exclude_types=('PROJECT_UPDATE',)):
    conversations = {}
    inbox = Message.objects.filter(Q(receiver=user) | Q(sender=user)).exclude(
        message_type__in=exclude_types,
    ).select_related(
        'sender', 'receiver', 'project', 'attachment'
    ).defer('attachment__data').order_by('-created_at', '-pk')
    for message in inbox:
        partner = message.receiver if message.sender_id == user.pk else message.sender
        key = f'{message.project_id or 0}-{partner.pk}'
        if key not in conversations:
            conversations[key] = {'key': key, 'partner': partner, 'latest': message, 'messages': []}
        conversations[key]['messages'].append(message)
    selected_conversation = conversations.get(selected_key)
    if selected_conversation is None:
        selected_conversation = next(iter(conversations.values()), None)
    can_reply_to_conversation = False
    if selected_conversation:
        selected_conversation['messages'].reverse()
        project_id = selected_conversation['latest'].project_id
        partner_id = selected_conversation['partner'].pk
        selected_conversation['mode'] = project_chat_mode(user, project_id, partner_id)
        can_reply_to_conversation = bool(selected_conversation['mode'])

    return conversations, selected_conversation, can_reply_to_conversation


@login_required
def dashboard_view(request):
    """داشبورد اصلی پلتفرم فریلنسری: نمایش پروژه‌های من (با وضعیت پیش‌نویس/باز)، پیشنهادات و اتاق کار"""
    user = request.user
    user_skills = UserSkill.objects.filter(user=user).select_related('skill')

    # تب فعال (پروژه‌های من / پیشنهادات / محصولات)
    active_tab = request.GET.get('tab', 'my_projects')
    active_subtab = request.GET.get('subtab', 'all' if active_tab == 'my_projects' else 'active')

    # ۱. پروژه‌های ثبت‌شده توسط خود کاربر (بند ۵.۲: My Projects / Employer Dashboard)
    my_projects = Project.objects.filter(employer=user).prefetch_related('proposals', 'projectskill_set__skill').order_by('-created_at')

    # فیلتر جستجو در پروژه‌های من
    query = request.GET.get('q', '').strip()
    if query:
        my_projects = my_projects.filter(title__icontains=query)

    drafts_count = Project.objects.filter(employer=user, status='DRAFT').count()
    open_count = Project.objects.filter(employer=user, status='OPEN').count()
    employer_in_progress_count = Project.objects.filter(employer=user, status__in=ACTIVE_PROJECT_STATUSES).count()
    total_my_projects = Project.objects.filter(employer=user).count()

    if active_tab == 'my_projects':
        if active_subtab == 'draft':
            my_projects = my_projects.filter(status='DRAFT')
        elif active_subtab == 'open':
            my_projects = my_projects.filter(status='OPEN')
        elif active_subtab == 'in_progress':
            my_projects = my_projects.filter(status__in=ACTIVE_PROJECT_STATUSES)
        elif active_subtab == 'completed':
            my_projects = my_projects.filter(status='COMPLETED')

    # ۲. پیشنهادهای ثبت‌شده توسط کاربر در نقش فریلنسر (بند ۷.۲: My Proposals)
    user_proposals = Proposal.objects.filter(freelancer=user).select_related('project')
    if active_tab == 'proposals':
        if active_subtab == 'active':
            user_proposals = user_proposals.filter(status__in=['PENDING', 'ACCEPTED'])
        elif active_subtab == 'inactive':
            user_proposals = user_proposals.filter(status__in=['REJECTED', 'WITHDRAWN'])

    # ۳. جدیدترین پروژه‌های عمومی برای نمایش جهت پیشنهاددهی
    explore_projects = Project.objects.filter(status='OPEN').exclude(employer=user).order_by('-created_at')[:6]

    # ۴. پروژه‌های در حال انجام (هم در نقش فریلنسر با پیشنهاد پذیرفته‌شده و هم در نقش کارفرما)
    in_progress_projects = Project.objects.filter(
        Q(proposals__freelancer=user, proposals__status='ACCEPTED', status__in=ACTIVE_PROJECT_STATUSES) |
        Q(employer=user, status__in=ACTIVE_PROJECT_STATUSES)
    ).annotate(
        has_workspace=Exists(Proposal.objects.filter(project_id=OuterRef('pk'), status='ACCEPTED'))
    ).distinct().select_related('employer').prefetch_related('proposals__freelancer', 'projectskill_set__skill').order_by('-updated_at')
    in_progress_count = in_progress_projects.count()

    active_section = request.GET.get('section', 'workspace')
    project_announcements = ()
    if active_section == 'announcements':
        project_announcements = Message.objects.filter(
            receiver=user, message_type='PROJECT_UPDATE',
        ).select_related('project').order_by('-created_at', '-pk')
    conversations, selected_conversation, can_reply_to_conversation = {}, None, False
    if active_section == 'messages':
        conversations, selected_conversation, can_reply_to_conversation = dashboard_conversations(
            user, request.GET.get('conversation')
        )

    profile, _ = UserProfile.objects.get_or_create(user=user)
    initials = user.initials

    profile_percent = 30
    if user.username:
        profile_percent += 15
    if profile.bio:
        profile_percent += 15
    if profile.location:
        profile_percent += 10
    if user_skills.exists():
        profile_percent += 15
    if profile.avatar:
        profile_percent += 15

    # بخش فعال سایدبار (اتاق کار / اطلاعیه‌ها / پیام‌ها / کلینیک)

    return render(request, 'accounts/dashboard.html', {
        'user': user,
        'profile': profile,
        'user_skills': user_skills,
        'my_projects': my_projects,
        'explore_projects': explore_projects,
        'user_proposals': user_proposals,
        'in_progress_projects': in_progress_projects,
        'in_progress_count': in_progress_count,
        'user_conversations': conversations.values(),
        'selected_conversation': selected_conversation,
        'can_reply_to_conversation': can_reply_to_conversation,
        'employer_in_progress_count': employer_in_progress_count,
        'query': query,
        'active_section': active_section,
        'project_announcements': project_announcements,
        'active_tab': active_tab,
        'active_subtab': active_subtab,
        'drafts_count': drafts_count,
        'open_count': open_count,
        'total_my_projects': total_my_projects,
        'user_initials': initials,
        'profile_percent': profile_percent,
        'remaining_proposals': 5,
        'remaining_days': 0,
    })


@login_required
def publish_project_view(request, project_id):
    """انتشار پروژه پیش‌نویس (Draft) توسط کارفرما (بند ۵.۲)"""
    project = get_object_or_404(Project, id=project_id, employer=request.user)
    if project.status != 'DRAFT':
        messages.warning(request, 'این پروژه قبلاً منتشر شده است.')
    else:
        project.status = 'OPEN'
        project.save(update_fields=['status'])
        messages.success(request, f'پروژه «{project.title}» با موفقیت با نشان "باز" منتشر گردید!')
    return redirect(f"{reverse('dashboard')}?tab=my_projects&subtab=open")


@login_required
def project_edit_view(request, project_id):
    """ویرایش پروژه توسط مالک آن در وضعیت مجاز (بند ۴.۲ و ۵.۲)"""
    project = get_object_or_404(Project, id=project_id, employer=request.user)
    if project.status not in ['DRAFT', 'OPEN']:
        messages.error(request, 'پروژه‌های در حال انجام یا تکمیل‌شده قابل ویرایش نیستند.')
        return redirect('dashboard')

    categories = Category.objects.all().order_by('id')
    skills = Skill.objects.all().order_by('name')

    if request.method == 'POST':
        title = request.POST.get('title', '').strip()
        description = request.POST.get('description', '').strip()
        budget_str = request.POST.get('budget', '').strip().replace(',', '')
        pricing_type = request.POST.get('pricing_type', project.pricing_type).strip()

        if title and description:
            project.title = title
            project.description = description
            if budget_str and budget_str.isdigit() and float(budget_str) > 0:
                project.budget = float(budget_str)
            project.pricing_type = pricing_type
            project.save()
            messages.success(request, 'تغییرات پروژه با موفقیت ذخیره شد.')
            return redirect('dashboard')
        else:
            messages.error(request, 'عنوان و توضیحات پروژه الزامی است.')

    initials = "MA"
    if request.user.first_name and request.user.last_name:
        initials = (request.user.first_name[0] + request.user.last_name[0]).upper()

    return render(request, 'accounts/project_edit.html', {
        'project': project,
        'categories': categories,
        'skills': skills,
        'user_initials': initials,
    })


@login_required
def withdraw_proposal_view(request, proposal_id):
    """انصراف فریلنسر از پیشنهاد در وضعیت Pending (بند ۷.۲)"""
    proposal = get_object_or_404(Proposal, id=proposal_id, freelancer=request.user)
    if not withdraw_bid(request.user, proposal.pk):
        messages.error(request, 'تنها پیشنهادهای در انتظار (Pending) قابل انصراف هستند.')
    else:
        messages.success(request, f'پیشنهاد شما برای پروژه «{proposal.project.title}» با موفقیت پس گرفته شد (انصراف).')
    return redirect(f"{reverse('dashboard')}?tab=proposals&subtab=inactive")


@login_required
@require_http_methods(['POST'])
def review_proposal_view(request, proposal_id):
    proposal = get_object_or_404(Proposal, pk=proposal_id, project__employer=request.user)
    action = request.POST.get('action')
    try:
        decide_proposal(request.user, proposal.project_id, proposal_id, action)
    except ValidationError as error:
        messages.error(request, error.messages[0])
    else:
        messages.success(request, {
            'reject': 'پیشنهاد رد شد.',
            'shortlist': 'به فهرست منتخب اضافه شد.',
            'unshortlist': 'از فهرست منتخب حذف شد.',
        }[action])
    return redirect('project_detail', project_id=proposal.project_id)


def is_valid_project_attachment(attachment):
    return 0 < attachment.size <= 20 * 1024 * 1024 and PurePath(attachment.name).suffix.lower() in {
        '.pdf', '.docx', '.xlsx', '.pptx', '.txt', '.zip', '.png', '.jpg', '.jpeg', '.webp',
    }


def send_project_message(request, project, partner_id):
    content = request.POST.get('content', '').strip()
    attachment = request.FILES.get('attachment')
    if len(content) > 4000 or not (content or attachment):
        return 'متن پیام تا ۴۰۰۰ حرف یا یک فایل پیوست وارد کنید.'
    if attachment and not is_valid_project_attachment(attachment):
        return 'نوع فایل مجاز نیست یا حجم فایل بیشتر از ۲۰ مگابایت است.'
    message = project.messages.create(
        sender=request.user, receiver_id=partner_id, content=content, message_type='DIRECT',
    )
    if attachment:
        MessageAttachment.objects.create(message=message, filename=attachment.name, data=attachment.read())


@login_required
def project_workspace_view(request, project_id):
    return _workspace(request, project_id, react=False)


@never_cache
@require_http_methods(['GET', 'POST'])
def workspace_api(request, project_id):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'ابتدا وارد حساب شوید.'}, status=401)
    if project_id > 2**63 - 1:
        return JsonResponse({'error': 'پروژه پیدا نشد.'}, status=404)
    return _workspace(request, project_id, react=True)


def _workspace(request, project_id, *, react):
    def fail(text, field='__all__', status=400):
        if react:
            return JsonResponse({'errors': {field: [text]}}, status=status)
        messages.error(request, text)
        return redirect('project_workspace', project_id=project_id)

    def saved(text='', anchor=''):
        if react:
            return JsonResponse({'saved': True})
        if text:
            messages.success(request, text)
        return redirect(reverse('project_workspace', args=[project_id]) + anchor)

    with transaction.atomic():
        projects = Project.objects.all()
        if request.method == 'POST':
            projects = projects.select_for_update()
        project = get_object_or_404(projects, pk=project_id)
        accepted = project.proposals.filter(status='ACCEPTED').select_related('freelancer')
        is_employer = project.employer_id == request.user.pk
        if not is_employer:
            accepted = accepted.filter(freelancer=request.user)
        proposal = get_object_or_404(accepted)
        partner_id = proposal.freelancer_id if is_employer else project.employer_id

        if request.method == 'POST' and request.POST.get('action') == 'review_project':
            feedback = request.POST.get('feedback', '').strip()
            rating = request.POST.get('rating')
            if project.status != 'COMPLETED' or partner_id == request.user.pk:
                return fail('ثبت نظر فقط پس از تکمیل پروژه امکان‌پذیر است.', status=409)
            if rating not in ('1', '2', '3', '4', '5'):
                return fail('امتیاز باید بین ۱ تا ۵ باشد.', 'rating')
            if len(feedback) > 2000:
                return fail('متن نظر حداکثر ۲۰۰۰ حرف است.', 'feedback')
            _, created = ProjectReview.objects.get_or_create(
                project=project, author=request.user,
                defaults={'recipient_id': partner_id, 'rating': int(rating), 'feedback': feedback},
            )
            if not created:
                return fail('قبلاً برای این پروژه نظر ثبت کرده‌اید.', status=409)
            return saved('نظر شما ثبت شد.', '#project-review')

        if request.method == 'POST' and request.POST.get('action') == 'send_message':
            error = send_project_message(request, project, partner_id)
            if error:
                return fail(error, 'attachment' if 'attachment' in request.FILES and
                            len(request.POST.get('content', '').strip()) <= 4000 else 'content')
            if not react and request.POST.get('source') == 'dashboard':
                return redirect(f"{reverse('dashboard')}?section=messages&conversation={project.pk}-{partner_id}#messages-detail-box")
            return saved(anchor='#project-conversation')

        submissions = project.submissions.defer('attachment_data')
        latest = submissions.first()
        can_submit = not is_employer and project.status in ('IN_PROGRESS', 'REVISION_REQUESTED')
        can_review = (
            is_employer and project.status == 'SUBMITTED'
            and latest is not None and latest.status == ProjectSubmission.Status.PENDING
        )

        if request.method == 'POST':
            action = request.POST.get('action')
            description = request.POST.get('description', '').strip()
            next_status = None

            if action == 'submit' and can_submit:
                attachment = request.FILES.get('attachment')
                try:
                    result_url = forms.URLField(required=False, assume_scheme='https', max_length=1000).clean(
                        request.POST.get('result_url', '').strip()
                    )
                    if result_url and not result_url.lower().startswith(('http://', 'https://')):
                        raise ValidationError('Invalid result URL scheme')
                except ValidationError:
                    return fail('لینک معتبر خروجی کار را وارد کنید.', 'result_url')
                else:
                    if not description:
                        return fail('توضیحات کار انجام‌شده را وارد کنید.', 'description')
                    elif not (result_url or attachment):
                        return fail('لینک خروجی یا فایل تحویل را وارد کنید.', 'result_url')
                    elif attachment and not is_valid_project_attachment(attachment):
                        return fail('فایل تحویل باید از نوع مجاز و حداکثر ۲۰ مگابایت باشد.', 'attachment')
                    else:
                        project.submissions.create(
                            description=description, result_url=result_url,
                            attachment_name=attachment.name if attachment else '',
                            attachment_data=attachment.read() if attachment else None,
                        )
                        next_status = 'SUBMITTED'
            elif can_review and request.POST.get('submission_id') == str(latest.pk):
                if action == 'approve':
                    latest.status = ProjectSubmission.Status.APPROVED
                    next_status = 'COMPLETED'
                elif action == 'revise' and description:
                    latest.status = ProjectSubmission.Status.REVISION_REQUESTED
                    latest.revision_note = description
                    next_status = 'REVISION_REQUESTED'
                else:
                    return fail('برای درخواست اصلاح، توضیحات را وارد کنید.', 'description')
                if next_status:
                    latest.reviewed_at = timezone.now()
                    latest.save(update_fields=['status', 'revision_note', 'reviewed_at'])
            else:
                return fail('این عملیات برای نقش شما یا وضعیت فعلی پروژه مجاز نیست.', status=409)

            if next_status:
                project.status = next_status
                project.save(update_fields=['status', 'updated_at'])
                if next_status == 'SUBMITTED':
                    subject = 'خروجی پروژه تحویل داده شد'
                    content = f'خروجی پروژه «{project.title}» آمادهٔ بررسی است.'
                elif next_status == 'REVISION_REQUESTED':
                    subject = 'برای تحویل پروژه درخواست اصلاح ثبت شد'
                    content = f'کارفرما برای پروژه «{project.title}» درخواست اصلاح ثبت کرد. توضیحات در فضای کاری است.'
                else:
                    subject = 'تحویل نهایی پروژه تأیید شد'
                    content = f'کارفرما تحویل نهایی پروژه «{project.title}» را تأیید کرد و پروژه تکمیل شد.'
                project.messages.create(
                    sender=request.user, receiver_id=partner_id,
                    message_type='PROJECT_UPDATE', subject=subject, content=content,
                )
                return saved('وضعیت پروژه به‌روزرسانی شد.')

    conversation = project.messages.filter(message_type='DIRECT').filter(
        Q(sender=request.user, receiver_id=partner_id) | Q(sender_id=partner_id, receiver=request.user)
    )
    conversation_messages = list(conversation.select_related('sender', 'attachment')
                                 .defer('attachment__data').order_by('created_at', 'pk'))
    unread_ids = [message.pk for message in conversation_messages
                  if message.receiver_id == request.user.pk and not message.is_read]
    # The live chat acknowledges messages once the conversation is visible.
    if unread_ids and not (react and request.GET.get('live') == '1'):
        conversation.filter(pk__in=unread_ids, receiver=request.user).update(is_read=True)

    if react:
        return JsonResponse(workspace_data(request, project, proposal, submissions, can_submit,
                                           can_review, conversation_messages, len(unread_ids)))

    return render(request, 'accounts/project_workspace.html', {
        'project': project,
        'proposal': proposal,
        'submissions': submissions,
        'latest': latest,
        'can_submit': can_submit,
        'can_review': can_review,
        'conversation_messages': conversation_messages,
        'own_review': project.reviews.filter(author=request.user).first() if project.status == 'COMPLETED' else None,
        'conversation_unread_count': len(unread_ids),
    })


@login_required
def download_message_attachment(request, message_id):
    attachment = get_object_or_404(
        MessageAttachment.objects.filter(
            Q(message__sender=request.user) | Q(message__receiver=request.user),
        ),
        message_id=message_id,
    )
    return private_attachment_response(attachment.data, attachment.filename)


@login_required
def download_submission_attachment(request, submission_id):
    accepted_projects = Proposal.objects.filter(
        status='ACCEPTED', freelancer=request.user,
    ).values('project_id')
    submissions = ProjectSubmission.objects.filter(attachment_data__isnull=False).filter(
        Q(project__employer=request.user) | Q(project_id__in=accepted_projects),
    )
    submission = get_object_or_404(submissions, pk=submission_id)
    return private_attachment_response(submission.attachment_data, submission.attachment_name)


def private_attachment_response(data, filename):
    response = HttpResponse(bytes(data), content_type='application/octet-stream')
    response.headers['Content-Disposition'] = content_disposition_header(True, filename)
    response.headers['Cache-Control'] = 'private, no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    return response


@login_required
def notifications_redirect_view(request):
    """هدایت مستقیم به بخش اطلاعیه‌های داشبورد"""
    return redirect(f"{reverse('dashboard')}?section=announcements")


@login_required
def messages_redirect_view(request):
    """هدایت مستقیم به بخش پیام‌های داشبورد"""
    return redirect(f"{reverse('dashboard')}?section=messages")


@login_required
def open_received_message(request, message_id):
    if request.method != 'POST':
        return HttpResponseNotAllowed(['POST'])
    message = get_object_or_404(Message, pk=message_id, receiver=request.user)
    if not message.is_read:
        message.is_read = True
        message.save(update_fields=['is_read'])
    conversation = f'{message.project_id or 0}-{message.sender_id}'
    return redirect(f"{reverse('dashboard')}?section=messages&conversation={conversation}#messages-detail-box")


def certificate_data(member):
    rows = member.certificates.order_by('-issue_date', '-pk').values(
        'id', 'title', 'issuing_organization', 'issue_date', 'credential_url',
    )
    for row in rows:
        if not (row['credential_url'] or '').lower().startswith(('https://', 'http://')):
            row['credential_url'] = None
    return list(rows)


@require_http_methods(['GET', 'HEAD'])
def public_profile_view(request, user_id, *, react=False):
    if user_id > 2**63 - 1:
        return HttpResponse(status=404)
    member = get_object_or_404(User.objects.select_related('userprofile'), pk=user_id, status='ACTIVE')
    reviews = member.received_reviews.select_related('author', 'project')
    completed = Project.objects.filter(status='COMPLETED').filter(
        Q(employer=member) | Exists(Proposal.objects.filter(
            project_id=OuterRef('pk'), freelancer=member, status='ACCEPTED',
        ))
    ).order_by('-updated_at', '-pk')
    projects = [
        {'id': p.pk, 'title': p.title, 'asEmployer': p.employer_id == member.pk}
        for p in completed.only('title', 'employer_id')
    ] if react else []
    context = {
        'member': member,
        'member_reviews': reviews,
        'average_rating': reviews.aggregate(average=Avg('rating'))['average'],
        'member_profile': getattr(member, 'userprofile', None),
        'member_skills': UserSkill.objects.filter(user=member).select_related('skill').order_by('skill__name'),
        'completed_count': len(projects) if react else completed.count(),
    }

    if not react:
        return render(request, 'accounts/public_profile.html', context)

    profile = context['member_profile']
    history = ('id', 'start_date', 'end_date', 'is_current', 'description')
    return JsonResponse({
        'name': member.full_name or member.username or 'کاربر پروژه',
        'username': member.username, 'initials': member.initials, 'avatar': member.avatar_url,
        'title': profile.professional_title if profile else '',
        'location': profile.location if profile else '', 'bio': profile.bio if profile else '',
        'skills': [link.skill.name for link in context['member_skills']],
        'completedProjects': projects,
        'completed': context['completed_count'], 'rating': context['average_rating'],
        'experience': list(member.work_experiences.values('title', 'company', *history)),
        'education': list(member.educations.values('degree', 'institution', *history)),
        'certificates': certificate_data(member),
        'portfolio': [{
            'id': item.pk, 'title': item.title, 'role': item.user_role,
            'description': item.description, 'skills': item.skills,
            'url': item.project_url if (item.project_url or '').startswith(('https://', 'http://')) else None,
            'document': item.file.url if item.file and PurePath(item.file.name).suffix.lower()
                        in ('.pdf', '.mp3', '.mp4') else None,
            'image': item.file.url if item.file and PurePath(item.file.name).suffix.lower()
                     in ('.jpg', '.jpeg', '.webp', '.png', '.gif') else None,
        } for item in member.portfolios.all()],
        'reviews': [{
            'id': review.pk, 'rating': review.rating, 'date': review.created_at,
            'feedback': review.feedback, 'authorId': review.author_id,
            'author': review.author.full_name or review.author.username or 'کاربر پروژه',
        } for review in reviews],
    })


@login_required
def profile_view(request):
    """صفحه پروفایل کاربر مطابق اسکرین‌شات پونیشا با قابلیت ثبت درباره من و نمونه‌کارها"""
    user = request.user
    profile, _ = UserProfile.objects.get_or_create(user=user)
    user_skills = UserSkill.objects.filter(user=user).select_related('skill')
    portfolios = Portfolio.objects.filter(user=user).order_by('-created_at')
    work_experiences = user.work_experiences.all()
    educations = user.educations.all()

    if request.method == 'POST':
        action = request.POST.get('action')
        if action == 'update_bio':
            bio_text = request.POST.get('bio', '').strip()
            profile.bio = bio_text
            profile.save()
            messages.success(request, 'بخش درباره من با موفقیت به‌روزرسانی شد.')
        elif action == 'update_location':
            loc = request.POST.get('location', '').strip()
            profile.location = loc
            profile.save()
            messages.success(request, 'موقعیت مکانی شما با موفقیت ذخیره شد.')
        elif action == 'add_portfolio':
            title = request.POST.get('portfolio_title', '').strip()
            desc = request.POST.get('portfolio_desc', '').strip()
            url = request.POST.get('portfolio_url', '').strip()
            if title:
                Portfolio.objects.create(user=user, title=title, description=desc, project_url=url)
                messages.success(request, 'نمونه‌کار جدید با موفقیت اضافه شد.')
        elif action == 'add_experience':
            title = request.POST.get('title', '').strip()
            company = request.POST.get('company', '').strip()
            start_date = request.POST.get('start_date', '').strip()
            end_date = request.POST.get('end_date', '').strip()
            is_current = request.POST.get('is_current') == 'on'
            description = request.POST.get('description', '').strip()
            if title and company:
                WorkExperience.objects.create(
                    user=user,
                    title=title,
                    company=company,
                    start_date=start_date,
                    end_date='امروز' if is_current else end_date,
                    is_current=is_current,
                    description=description
                )
                messages.success(request, 'سابقه کاری جدید با موفقیت اضافه شد.')
            else:
                messages.error(request, 'لطفاً عنوان سمت و نام شرکت را وارد نمایید.')
        elif action == 'add_education':
            degree = request.POST.get('degree', '').strip()
            institution = request.POST.get('institution', '').strip()
            start_date = request.POST.get('start_date', '').strip()
            end_date = request.POST.get('end_date', '').strip()
            is_current = request.POST.get('is_current') == 'on'
            description = request.POST.get('description', '').strip()
            if degree and institution:
                Education.objects.create(
                    user=user,
                    degree=degree,
                    institution=institution,
                    start_date=start_date,
                    end_date='امروز' if is_current else end_date,
                    is_current=is_current,
                    description=description
                )
                messages.success(request, 'سابقه تحصیلی جدید با موفقیت اضافه شد.')
            else:
                messages.error(request, 'لطفاً مدرک و نام آموزشگاه را وارد نمایید.')
        elif action == 'upload_avatar':
            avatar_file = request.FILES.get('avatar_file')
            if not avatar_file:
                messages.error(request, 'لطفاً یک فایل تصویر برای پروفایل انتخاب کنید.')
            elif avatar_file.size > 5 * 1024 * 1024:
                messages.error(request, 'حجم فایل بیشتر از ۵ مگابایت است. لطفاً فایل کم‌حجم‌تری انتخاب نمایید.')
            else:
                import os
                ext = os.path.splitext(avatar_file.name)[1].lower()
                if ext not in ['.jpg', '.jpeg', '.png', '.webp']:
                    messages.error(request, 'فرمت فایل معتبر نیست؛ فقط فایل‌های تصویری با فرمت jpeg، jpg، png و webp مجاز هستند.')
                else:
                    profile.avatar = avatar_file
                    profile.save()
                    messages.success(request, 'تصویر پروفایل شما با موفقیت ذخیره شد!')
        return redirect('profile')

    initials = "MA"
    if user.first_name and user.last_name:
        initials = (user.first_name[0] + user.last_name[0]).upper()

    profile_percent = 30
    if user.username:
        profile_percent += 15
    if profile.bio:
        profile_percent += 15
    if profile.location:
        profile_percent += 10
    if user_skills.exists():
        profile_percent += 15
    if profile.avatar:
        profile_percent += 15

    # پروژه‌های کاربر در نقش فریلنسر (پروژه‌های در حال انجام و پایان‌یافته مطابق تصویر ۶۷)
    user_in_progress_projects = Project.objects.filter(
        proposals__freelancer=user,
        proposals__status='ACCEPTED',
        status__in=ACTIVE_PROJECT_STATUSES
    ).distinct().select_related('employer').order_by('-updated_at')

    user_completed_projects = Project.objects.filter(
        proposals__freelancer=user,
        proposals__status='ACCEPTED',
        status='COMPLETED'
    ).distinct().select_related('employer').order_by('-updated_at')

    return render(request, 'accounts/profile.html', {
        'user': user,
        'profile': profile,
        'user_skills': user_skills,
        'portfolios': portfolios,
        'work_experiences': work_experiences,
        'educations': educations,
        'user_in_progress_projects': user_in_progress_projects,
        'user_completed_projects': user_completed_projects,
        'in_progress_count': user_in_progress_projects.count(),
        'completed_count': user_completed_projects.count(),
        'user_initials': initials,
        'profile_percent': min(profile_percent, 100),
    })


@login_required
def portfolio_create_view(request):
    """صفحه ایجاد نمونه کار جامع مطابق با تصاویر ۴۳ و ۴۴ پونیشا"""
    user = request.user

    # پروژه‌های انجام‌شده کاربر در پلتفرم برای بخش «پروژه انجام شده مرتبط در پونیشا»
    completed_projects = Project.objects.filter(
        proposals__freelancer=user,
        proposals__status='ACCEPTED'
    ).distinct()

    if request.method == 'POST':
        title = request.POST.get('title', '').strip()
        service_type = request.POST.get('service_type', '').strip()
        user_role = request.POST.get('user_role', '').strip()
        description = request.POST.get('description', '').strip()
        skills = request.POST.get('skills', '').strip()
        tags = request.POST.get('tags', '').strip()
        duration_number = request.POST.get('duration_number', '').strip()
        duration_unit = request.POST.get('duration_unit', 'روز').strip()
        min_price_str = request.POST.get('min_price', '').strip().replace(',', '')
        max_price_str = request.POST.get('max_price', '').strip().replace(',', '')
        project_url = request.POST.get('project_url', '').strip()
        uploaded_file = request.FILES.get('portfolio_file')

        if not title:
            messages.error(request, 'عنوان نمونه‌کار الزامی است.')
            return redirect('portfolio_create')

        min_price = float(min_price_str) if min_price_str and min_price_str.isdigit() else None
        max_price = float(max_price_str) if max_price_str and max_price_str.isdigit() else None
        duration = f"{duration_number} {duration_unit}" if duration_number else None

        portfolio = Portfolio.objects.create(
            user=user,
            title=title,
            service_type=service_type or 'طراحی و توسعه نرم‌افزار',
            user_role=user_role,
            description=description,
            skills=skills,
            tags=tags,
            duration=duration,
            min_price=min_price,
            max_price=max_price,
            project_url=project_url,
            file=uploaded_file
        )

        messages.success(request, 'نمونه‌کار جدید با موفقیت ایجاد و ثبت گردید!')
        return redirect('profile')

    initials = "MA"
    if user.first_name and user.last_name:
        initials = (user.first_name[0] + user.last_name[0]).upper()

    return render(request, 'accounts/portfolio_create.html', {
        'user': user,
        'user_initials': initials,
        'completed_projects': completed_projects,
    })


@login_required
def project_create_view(request):
    """صفحه ایجاد و ثبت پروژه جدید (مراحل ۱ و ۲) مطابق تصاویر ۴۶، ۵۱ تا ۵۶ پونیشا با تم پاستلی"""
    user = request.user

    # قاعده بیزینسی ۳: حساب Admin مجاز به ثبت پروژه نیست
    if user.is_staff:
        messages.error(request, 'حساب‌های مدیر سیستم (Admin) مجاز به ثبت پروژه نیستند.')
        return redirect('dashboard')

    categories = Category.objects.all().order_by('id')
    skills = Skill.objects.all().order_by('name')

    step = request.GET.get('step', '1')

    if request.method == 'POST':
        title = request.POST.get('title', '').strip()
        description = request.POST.get('description', '').strip()
        category_id = request.POST.get('category_id', '').strip()
        selected_skills = request.POST.getlist('skills')
        min_budget_str = request.POST.get('budget_min', '').strip().replace(',', '')
        max_budget_str = request.POST.get('budget_max', '').strip().replace(',', '')
        preset_budget = request.POST.get('preset_budget', '').strip()
        pricing_type = request.POST.get('pricing_type', 'FIXED_PRICE').strip()
        action = request.POST.get('submit_action', 'publish').strip()

        if not title:
            messages.error(request, 'عنوان پروژه الزامی است.')
            return redirect(f"{reverse('project_create')}?step=2")

        if not description:
            messages.error(request, 'توضیحات کامل پروژه الزامی است.')
            return redirect(f"{reverse('project_create')}?step=2")

        # محاسبه بودجه معتبر و مثبت
        budget = 0
        if max_budget_str and max_budget_str.isdigit():
            budget = float(max_budget_str)
        elif min_budget_str and min_budget_str.isdigit():
            budget = float(min_budget_str)
        elif preset_budget and preset_budget.isdigit():
            budget = float(preset_budget)
        else:
            budget = 25000000.0  # مقدار پیش‌فرض منطقی برای بازه‌های از پیش‌تعیین‌شده

        if budget <= 0:
            messages.error(request, 'مبلغ بودجه وارد شده نامعتبر است؛ بودجه پروژه باید یک عدد مثبت باشد.')
            return redirect(f"{reverse('project_create')}?step=2")

        status = 'DRAFT' if action == 'draft' else 'OPEN'

        project = Project.objects.create(
            employer=user,
            title=title,
            description=description,
            pricing_type=pricing_type if pricing_type in ['FIXED_PRICE', 'HOURLY'] else 'FIXED_PRICE',
            budget=budget,
            deadline=timezone.now() + datetime.timedelta(days=14),
            status=status
        )

        # اتصال دسته‌بندی
        if category_id and category_id.isdigit():
            cat = Category.objects.filter(id=int(category_id)).first()
            if cat:
                ProjectCategory.objects.create(project=project, category=cat)

        # اتصال مهارت‌ها
        for s_item in selected_skills[:5]:
            s_item = s_item.strip()
            if s_item:
                skill_obj, _ = Skill.objects.get_or_create(name=s_item)
                ProjectSkill.objects.get_or_create(project=project, skill=skill_obj)

        if status == 'DRAFT':
            messages.success(request, 'پروژه شما با موفقیت به عنوان پیش‌نویس (Draft) ذخیره شد.')
            return redirect('dashboard')
        else:
            messages.success(request, 'پروژه جدید شما با موفقیت ثبت و با نشان "باز" منتشر گردید!')
            return redirect('project_detail', project_id=project.id)

    initials = "MA"
    if user.first_name and user.last_name:
        initials = (user.first_name[0] + user.last_name[0]).upper()

    return render(request, 'accounts/project_create.html', {
        'user': user,
        'user_initials': initials,
        'categories': categories,
        'skills': skills,
        'step': step,
    })


@login_required
def welcome_view(request):
    """ریدایرکت به داشبورد اصلی"""
    return redirect('dashboard')


def projects_list_view(request):
    """صفحه لیست تمام پروژه‌های باز با نوار افقی فیلتر و قابلیت جستجو"""
    query = request.GET.get('q', '').strip()
    raw_category = request.GET.get('category', '').strip()
    category_id = int(raw_category) if raw_category.isdecimal() and len(raw_category) <= 18 else None
    pricing_type = request.GET.get('pricing_type', '').strip()
    projects = open_projects(query, category_id, pricing_type)

    categories = Category.objects.all().order_by('id')

    initials = "MA"
    if request.user.is_authenticated and request.user.first_name and request.user.last_name:
        initials = (request.user.first_name[0] + request.user.last_name[0]).upper()

    return render(request, 'accounts/projects_list.html', {
        'projects': projects,
        'categories': categories,
        'query': query,
        'selected_category': category_id,
        'selected_pricing_type': pricing_type,
        'search_skills': Skill.objects.filter(projectskill__project__status='OPEN').order_by('name').distinct(),
        'total_count': projects.count(),
        'user_initials': initials,
    })


def project_detail_view(request, project_id):
    """صفحه جزئیات پروژه و ثبت پیشنهاد (Proposal) مطابق تصاویر ۲۳، ۲۴ و ۲۵ پونیشا"""
    project = get_object_or_404(
        Project.objects.select_related('employer').prefetch_related('projectskill_set__skill', 'projectcategory_set__category'),
        pk=project_id
    )

    project_skills = project.projectskill_set.all()
    project_categories = project.projectcategory_set.all()
    proposals = project.proposals.select_related('freelancer').annotate(
        average_rating=Avg('freelancer__received_reviews__rating'),
        rating_count=Count('freelancer__received_reviews'),
    ).order_by('-created_at')

    user = request.user
    user_proposal = None
    if user.is_authenticated:
        user_proposal = proposals.filter(freelancer=user).first()

    if request.method == 'POST':
        if not user.is_authenticated:
            messages.error(request, 'برای ارسال پیشنهاد، ابتدا باید وارد حساب کاربری خود شوید.')
            return redirect('login')

        if project.employer_id == user.id:
            messages.error(request, 'کارفرما نمی‌تواند برای پروژه‌ای که خودش ثبت کرده پیشنهاد ثبت کند.')
            return redirect('project_detail', project_id=project.id)

        if project.status != 'OPEN':
            messages.error(request, 'ارسال پیشنهاد فقط برای پروژه‌های باز امکان‌پذیر است.')
            return redirect('project_detail', project_id=project.id)

        bid_amount_str = request.POST.get('bid_amount', '').strip().replace(',', '')
        estimated_duration = request.POST.get('estimated_duration', '').strip()
        cover_letter = request.POST.get('cover_letter', '').strip()

        if not bid_amount_str:
            messages.error(request, 'لطفاً مبلغ پیشنهادی خود را وارد کنید.')
            return redirect('project_detail', project_id=project.id)

        try:
            bid_amount = float(bid_amount_str)
            if bid_amount <= 0:
                raise ValueError
        except ValueError:
            messages.error(request, 'مبلغ پیشنهادی باید یک عدد معتبر و بزرگتر از صفر باشد.')
            return redirect('project_detail', project_id=project.id)

        duration = None
        if estimated_duration and estimated_duration.isdigit():
            duration = int(estimated_duration)

        if not cover_letter:
            cover_letter = 'پیشنهاد انجام پروژه مطابق با الزامات کارفرما با بهترین کیفیت و در موعد مقرر.'

        with transaction.atomic():
            project = Project.objects.select_for_update().get(pk=project.pk)
            if project.status != 'OPEN':
                messages.error(request, 'ارسال پیشنهاد فقط برای پروژه‌های باز امکان‌پذیر است.')
                return redirect('project_detail', project_id=project.id)

            if project.proposals.filter(freelancer=user).exists():
                messages.warning(request, 'شما قبلاً برای این پروژه پیشنهاد ارسال کرده‌اید.')
                return redirect('project_detail', project_id=project.id)

            Proposal.objects.create(
                project=project,
                freelancer=user,
                bid_amount=bid_amount,
                estimated_duration=duration,
                cover_letter=cover_letter,
                status='PENDING',
            )

        messages.success(request, 'پیشنهاد شما با موفقیت برای این پروژه ثبت شد!')
        return redirect('project_detail', project_id=project.id)

    initials = "MA"
    if user.is_authenticated and user.first_name and user.last_name:
        initials = (user.first_name[0] + user.last_name[0]).upper()

    return render(request, 'accounts/project_detail.html', {
        'project': project,
        'project_skills': project_skills,
        'project_categories': project_categories,
        'proposals': proposals,
        'proposals_count': proposals.count(),
        'user_proposal': user_proposal,
        'can_open_workspace': user.is_authenticated and proposals.filter(status='ACCEPTED').filter(
            Q(project__employer=user) | Q(freelancer=user)
        ).exists(),
        'user_initials': initials,
    })


@require_http_methods(['GET', 'HEAD'])
def categories_view(request, *, react=False):
    """صفحه لیست دسته‌بندی‌ها و مهارت‌ها مطابق با تصویر ۲۸ پونیشا (ponisha.ir/categories)"""
    categories_data = [
        {
            'name': 'طراحی و خلاقیت',
            'icon': '✒️',
            'skills': [
                'طراحی گرافیک',
                'تصویرسازی',
                'طراحی بنر و بیلبورد',
                'طراحی کاتالوگ و بروشور',
                'طراحی رابط کاربری UI/UX',
                'تولید و ویرایش ویدیو',
                'عکاسی و ادیت تصویر',
                'طراحی پست و استوری',
            ]
        },
        {
            'name': 'توسعه نرم‌افزار و آی‌تی',
            'icon': '💻',
            'skills': [
                'طراحی سایت',
                'طراحی اپلیکیشن موبایل',
                'اسکریپت‌نویسی و اتوماسیون',
                'برنامه‌نویسی و توسعه نرم‌افزار',
                'طراحی فروشگاه آنلاین',
                'طراحی قالب وردپرس',
                'توسعه وب، سرور و امنیت',
                'طراحی و توسعه بازی',
            ]
        },
        {
            'name': 'بازاریابی و فروش',
            'icon': '🎯',
            'skills': [
                'سئو SEO',
                'تبلیغات اینترنتی',
                'دیجیتال مارکتینگ',
                'پشتیبانی مشتریان',
                'تحقیقات بازار و استراتژی',
                'ادمین اینستاگرام و شبکه‌ها',
                'ورود اطلاعات در وبسایت',
                'استخراج داده و جستجو',
            ]
        },
        {
            'name': 'محتوا و ترجمه',
            'icon': '📄',
            'skills': [
                'ترجمه تخصصی',
                'پژوهش و مقاله‌نویسی',
                'تایپ و رونویسی',
                'ویراستاری و نگارش',
                'تولید محتوا برای سایت',
                'کپی‌رایتینگ و نگارش تبلیغاتی',
            ]
        },
        {
            'name': 'مالی و کسب‌وکار',
            'icon': '💼',
            'skills': [
                'تجزیه و تحلیل کسب‌وکار',
                'طرح کسب‌وکار و مدل مالی',
                'حسابداری و امور مالی',
                'مشاوره استارتاپ و رشد',
                'مشاوره حقوقی و قراردادها',
                'مدیریت پروژه و برنامه‌ریزی',
            ]
        },
        {
            'name': 'مهندسی و معماری',
            'icon': '🏛️',
            'skills': [
                'طراحی معماری و دکوراسیون',
                'مدل‌سازی سه‌بعدی و رندر',
                'نقشه‌کشی اتوکد صنعتی',
                'مهندسی برق و الکترونیک',
                'شبیه‌سازی و مهندسی مکانیک',
                'برنامه‌نویسی سخت‌افزار و اینترنت اشیاء',
            ]
        },
    ]

    if react:
        return JsonResponse({'groups': categories_data})

    initials = "MA"
    if request.user.is_authenticated and request.user.first_name and request.user.last_name:
        initials = (request.user.first_name[0] + request.user.last_name[0]).upper()

    return render(request, 'accounts/categories.html', {
        'categories_data': categories_data,
        'user_initials': initials,
    })


def freelancer_summary(member, viewer):
    profile = getattr(member, 'userprofile', None)
    return {
        'id': member.pk, 'name': member.full_name or member.username,
        'username': member.username, 'initials': member.initials, 'avatar': member.avatar_url,
        'title': profile.professional_title if profile else '',
        'location': profile.location if profile else '',
        'bio': (profile.bio or '')[:180] if profile else '',
        'rating': member.average_rating, 'reviews': member.rating_count,
        'skills': [link.skill.name for link in member.userskill_set.all()],
        'images': [{'url': item.file.url, 'title': item.title} for item in member.image_portfolios[:8]],
        'self': member.pk == viewer.pk,
    }


@never_cache
@require_http_methods(['GET', 'POST'])
def freelancers_list_view(request, *, react=False):
    """صفحه لیست تمام فریلنسرهای فعال در دیتابیس با امکان جستجو، مشاهده مهارت‌ها و دعوت به همکاری"""
    freelancers = User.objects.filter(role='FREELANCER', status='ACTIVE').select_related('userprofile').prefetch_related('userskill_set__skill').order_by('-id')
    freelancers = freelancers.annotate(
        average_rating=Avg('received_reviews__rating'),
        rating_count=Count('received_reviews', distinct=True),
    )
    freelancers = freelancers.prefetch_related(Prefetch(
        'portfolios',
        queryset=Portfolio.objects.filter(file__iregex=r'\.(png|jpe?g|webp|gif)$'),
        to_attr='image_portfolios',
    ))

    # جستجو بر اساس نام، نام کاربری، عنوان شغلی، بیوگرافی یا نام مهارت
    query = request.GET.get('q', '').strip()
    if query:
        freelancers = freelancers.filter(
            Q(first_name__icontains=query) |
            Q(last_name__icontains=query) |
            Q(username__icontains=query) |
            Q(userprofile__professional_title__icontains=query) |
            Q(userprofile__bio__icontains=query) |
            Q(userskill__skill__name__icontains=query)
        ).distinct()

    city = request.GET.get('city', '').strip()
    if city:
        freelancers = freelancers.filter(userprofile__location__icontains=city)

    # مدیریت ارسال دعوت‌نامه همکاری
    if request.method == 'POST':
        if not request.user.is_authenticated:
            if react:
                return JsonResponse({'error': 'ابتدا وارد حساب خود شوید.'}, status=401)
            messages.error(request, 'برای ارسال دعوت‌نامه همکاری، ابتدا وارد حساب کاربری خود شوید.')
            return redirect('login')

        freelancer_id = request.POST.get('freelancer_id')
        if not (freelancer_id and freelancer_id.isascii() and freelancer_id.isdecimal()
                and len(freelancer_id) <= 19 and int(freelancer_id) < 2**63):
            return JsonResponse({'error': 'شناسه فریلنسر نامعتبر است.'}, status=400)
        target_freelancer = User.objects.filter(pk=freelancer_id, role='FREELANCER', status='ACTIVE').first()
        if not target_freelancer:
            return JsonResponse({'error': 'فریلنسر پیدا نشد.'}, status=404)

        if request.user.id == target_freelancer.id:
            if react:
                return JsonResponse({'error': 'امکان دعوت از خودتان وجود ندارد.'}, status=400)
            messages.warning(request, 'شما نمی‌توانید برای خودتان دعوت‌نامه همکاری ارسال کنید.')
            return redirect('freelancers_list')

        project_id = request.POST.get('project_id')
        project = None
        if project_id:
            if project_id.isascii() and project_id.isdecimal() and len(project_id) <= 19 and int(project_id) < 2**63:
                project = Project.objects.filter(pk=project_id, employer=request.user, status='OPEN').first()
            if project is None:
                if react:
                    return JsonResponse({'error': 'یکی از پروژه‌های باز خودتان را انتخاب کنید.'}, status=400)
                messages.error(request, 'برای دعوت، یکی از پروژه‌های باز خودتان را انتخاب کنید.')
                return redirect('freelancers_list')

        Message.objects.create(
            sender=request.user,
            receiver=target_freelancer,
            project=project,
            subject='دعوت به همکاری',
            content=request.POST.get('message', '').strip() or 'از شما برای همکاری دعوت شده است.',
            message_type='SYSTEM',
        )
        if react:
            return JsonResponse({'sent': True})
        messages.success(request, f'دعوت‌نامه همکاری با موفقیت برای {target_freelancer.full_name or target_freelancer.username} ارسال شد!')

        return redirect('freelancers_list')

    # پروژه‌های باز کارفرما برای انتخاب در مودال دعوت به همکاری
    employer_projects = []
    if request.user.is_authenticated:
        employer_projects = Project.objects.filter(employer=request.user, status='OPEN')

    if react:
        page = Paginator(freelancers, 12).get_page(request.GET.get('page'))
        return JsonResponse({
            'count': page.paginator.count, 'page': page.number, 'pages': page.paginator.num_pages,
            'results': [freelancer_summary(member, request.user) for member in page],
            'projects': list(employer_projects.values('id', 'title')) if request.user.is_authenticated else [],
        })

    initials = "MA"
    if request.user.is_authenticated and request.user.first_name and request.user.last_name:
        initials = (request.user.first_name[0] + request.user.last_name[0]).upper()

    return render(request, 'accounts/freelancers_list.html', {
        'freelancers': freelancers,
        'query': query,
        'city': city,
        'total_count': freelancers.count(),
        'employer_projects': employer_projects,
        'user_initials': initials,
    })


def terms_view(request):
    """صفحه قوانین و مقررات پلتفرم فریلنسری مطابق استاندارد پونیشا"""
    initials = "MA"
    if request.user.is_authenticated and request.user.first_name and request.user.last_name:
        initials = (request.user.first_name[0] + request.user.last_name[0]).upper()

    return render(request, 'accounts/terms.html', {
        'user_initials': initials,
    })


def forgot_password_view(request, *, react=False):
    """درخواست بازیابی رمز عبور با محدودیت نرخ درخواست (Rate Limit - HTTP 429) و پیام امن"""
    if request.user.is_authenticated:
        if react:
            return JsonResponse({'errors': {'__all__': ['ابتدا از حساب خارج شوید.']}}, status=400)
        return redirect('welcome')

    if request.method == 'POST':
        email = request.POST.get('email', '').strip().lower()

        # بررسی محدودیت نرخ ۵ بار درخواست برای بازیابی رمز عبور
        if email and check_forgot_password_rate_limit(request, email):
            if react:
                return JsonResponse({'errors': {'__all__': ['۵ دقیقه دیگر دوباره تلاش کنید.']}}, status=429)
            return render(request, 'accounts/429.html', {
                'message': 'تعداد درخواست‌های بازیابی رمز عبور بیش از حد مجاز (۵ درخواست) بوده است.',
                'wait_minutes': 5
            }, status=429)

        form = ForgotPasswordForm(request.POST)
        if form.is_valid():
            email = form.cleaned_data['email']
            user = User.objects.filter(email=email).first()

            dev_reset_link = None
            if user:
                # تولید توکن اختصاصی، زمان‌دار و یک‌بار مصرف
                token = default_token_generator.make_token(user)
                uidb64 = urlsafe_base64_encode(force_bytes(user.pk))
                if react:
                    reset_url = f"{settings.REACT_ORIGIN}/password-reset/#{uidb64}/{token}"
                else:
                    reset_url = request.build_absolute_uri(
                        reverse('reset_password', kwargs={'uidb64': uidb64, 'token': token})
                    )
                dev_reset_link = reset_url

                # ارسال ایمیل به کنسول جهت تست در محیط توسعه
                email_subject = 'بازیابی رمز عبور در سامانه فریلنسری'
                email_body = f"""با سلام {user.first_name} عزیز،
جهت تعیین رمز عبور جدید برای حساب کاربری خود، روی لینک زیر کلیک کنید:
{reset_url}

این لینک تا ۳۰ دقیقه معتبر بوده و تنها یک‌بار قابل استفاده است.
اگر شما این درخواست را نداده‌اید، این پیام را نادیده بگیرید."""

                send_mail(
                    subject=email_subject,
                    message=email_body,
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[user.email],
                    fail_silently=True,
                )

            # پیام خنثی طبق نیازمندی: نباید وجود یا عدم وجود ایمیل را افشا کند
            if react:
                return JsonResponse({'sent': True})
            request.session['reset_email_sent'] = True
            request.session['dev_reset_link'] = dev_reset_link if settings.DEBUG else None
            return redirect('password_reset_done')
    else:
        form = ForgotPasswordForm()

    if react:
        return JsonResponse({'errors': dict(form.errors)}, status=400)
    return render(request, 'accounts/forgot_password.html', {'form': form})


def password_reset_done_view(request):
    """صفحه تأیید ارسال درخواست بازیابی رمز عبور"""
    dev_reset_link = request.session.pop('dev_reset_link', None)
    return render(request, 'accounts/password_reset_done.html', {
        'dev_reset_link': dev_reset_link
    })


@transaction.atomic
def reset_password_confirm_view(request, uidb64, token, *, react=False):
    """فرم تعیین رمز عبور جدید با اعتبارسنجی لینک و توکن"""
    user = None
    try:
        uid = force_str(urlsafe_base64_decode(uidb64))
        user = User.objects.select_for_update().get(pk=uid)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        user = None

    # بررسی صحت و عدم انقضا یا مصرف قبلی توکن
    if user is None or not default_token_generator.check_token(user, token):
        if react:
            return JsonResponse({'errors': {'__all__': ['لینک بازیابی نامعتبر یا منقضی شده است.']}}, status=400)
        return render(request, 'accounts/reset_password_invalid.html')

    if react and request.POST.get('check_only') == '1':
        return JsonResponse({'valid': True})

    if request.method == 'POST':
        form = ResetPasswordForm(request.POST)
        if form.is_valid():
            new_password = form.cleaned_data['new_password']
            # ذخیره امن رمز عبور جدید با الگوریتم PBKDF2
            user.set_password(new_password)
            user.save()
            reset_login_attempts(user.email)  # رفع قفل احتمالی حساب
            if react:
                return JsonResponse({'reset': True})
            messages.success(
                request,
                'رمز عبور شما با موفقیت تغییر کرد! اکنون می‌توانید با رمز جدید وارد شوید.'
            )
            return redirect('login')
    else:
        form = ResetPasswordForm()

    if react:
        return JsonResponse({'errors': dict(form.errors)}, status=400)
    return render(request, 'accounts/reset_password.html', {'form': form, 'user_target': user})


@login_required
def welcome_view(request):
    """صفحه موقت خوش‌آمدید پس از ورود موفق با حفظ وضعیت نشست"""
    return render(request, 'accounts/welcome.html', {
        'user': request.user
    })


@login_required
def coming_soon_view(request):
    """صفحه موقت به زودی برای فازهای بعدی پلتفرم"""
    return render(request, 'accounts/coming_soon.html', {
        'user': request.user
    })


def logout_view(request):
    """خروج از سامانه و ابطال سشن"""
    logout(request)
    messages.info(request, 'شما با موفقیت از حساب کاربری خود خارج شدید.')
    return redirect('login')
