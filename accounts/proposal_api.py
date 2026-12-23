from django import forms
from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from .amounts import ProjectAmountField
from .models import Message, Project
from .project_queries import visible_projects


class ProposalForm(forms.Form):
    bid_amount = ProjectAmountField()
    estimated_duration = forms.IntegerField(required=False, min_value=1, max_value=2147483647, error_messages={
        'invalid': 'مدت انجام را به تعداد روز کامل وارد کنید.',
        'min_value': 'مدت انجام باید حداقل ۱ روز باشد.',
        'max_value': 'مدت انجام نباید بیشتر از ۲٬۱۴۷٬۴۸۳٬۶۴۷ روز باشد.',
    })
    cover_letter = forms.CharField(required=False)


def proposal_data(request, project):
    user = request.user
    owner = project.employer_id == user.pk
    bids = project.proposals.select_related('freelancer').order_by('-created_at')
    visible = bids if owner else bids.filter(freelancer_id=user.pk)
    return {
        'projectStatus': project.status, 'count': bids.count(), 'owner': owner, 'csrfToken': get_token(request),
        'guest': not user.is_authenticated, 'projectLabel': project.get_status_display(),
        'workspace': visible.filter(status='ACCEPTED').exists(),
        'canSubmit': (project.status == 'OPEN' and user.is_authenticated and user.role == 'FREELANCER'
                      and not owner and not visible.exists()),
        'results': [{
            'id': bid.pk, 'status': bid.status, 'freelancerId': bid.freelancer_id,
            'name': bid.freelancer.full_name or bid.freelancer.username,
            'amount': bid.bid_amount, 'duration': bid.estimated_duration,
            'letter': bid.cover_letter, 'label': bid.get_status_display(),
            **({'shortlisted': bid.shortlisted} if owner else {}),
        } for bid in visible],
    }


@never_cache
@require_http_methods(['GET', 'POST'])
def project_proposals(request, pk):
    if pk > 2**63 - 1:
        return JsonResponse({'error': 'پروژه پیدا نشد.'}, status=404)
    projects = Project.objects.filter(status='OPEN')
    if request.method == 'GET':
        return JsonResponse(proposal_data(request, get_object_or_404(visible_projects(request.user), pk=pk)))

    user = request.user
    if not user.is_authenticated or user.role != 'FREELANCER':
        return JsonResponse({'error': 'برای ثبت پیشنهاد با حساب فریلنسری وارد شوید.'}, status=403)
    form = ProposalForm(request.POST)
    if not form.is_valid():
        return JsonResponse({'errors': dict(form.errors)}, status=400)
    with transaction.atomic():
        project = get_object_or_404(projects.select_for_update(), pk=pk)
        if project.employer_id == user.pk:
            return JsonResponse({'error': 'برای پروژه خودتان نمی‌توانید پیشنهاد بدهید.'}, status=403)
        if project.proposals.filter(freelancer=user).exists():
            return JsonResponse({'error': 'قبلاً برای این پروژه پیشنهاد داده‌اید.'}, status=409)
        project.proposals.create(freelancer=user, **form.cleaned_data)
    return JsonResponse(proposal_data(request, project), status=201)


@transaction.atomic
def decide_proposal(user, project_id, proposal_id, action):
    if action not in ('accept', 'reject', 'shortlist', 'unshortlist'):
        raise ValidationError('عملیات بررسی پیشنهاد معتبر نیست.', code='invalid')
    project = get_object_or_404(Project.objects.select_for_update(), pk=project_id, employer=user)
    if project.status != 'OPEN':
        raise ValidationError('پروژه دیگر باز نیست.')
    proposal = get_object_or_404(project.proposals.select_for_update(), pk=proposal_id)
    if proposal.status != 'PENDING':
        raise ValidationError('فقط پیشنهادهای در انتظار قابل بررسی هستند.')

    if action in ('shortlist', 'unshortlist'):
        proposal.shortlisted = action == 'shortlist'
        proposal.save(update_fields=['shortlisted'])
        return project

    proposal.shortlisted = False
    proposal.status = 'ACCEPTED' if action == 'accept' else 'REJECTED'
    proposal.save(update_fields=['status', 'shortlisted'])
    if action == 'accept':
        project.status = 'IN_PROGRESS'
        project.save(update_fields=['status'])
        project.proposals.filter(status='PENDING').update(status='REJECTED', shortlisted=False)
        Message.objects.create(
            project=project,
            sender=user,
            receiver=proposal.freelancer,
            subject=f'پذیرش پیشنهاد شما برای پروژه «{project.title}»',
            content=(
                f'سلام {proposal.freelancer.first_name or proposal.freelancer.username} عزیز،\n'
                f'پیشنهاد شما برای پروژه «{project.title}» به مبلغ {proposal.bid_amount:,} تومان توسط کارفرما پذیرفته شد '
                f'و پروژه وارد فاز در حال انجام گردید. می‌توانید گفت‌وگو و هماهنگی‌های لازم را از همین بخش پیگیری نمایید.'
            ),
            message_type='PROPOSAL_ACCEPTED',
            is_read=False,
        )
    return project


@never_cache
@require_http_methods(['POST'])
def review_proposal(request, pk, proposal_id):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'ابتدا وارد حساب شوید.'}, status=401)
    if max(pk, proposal_id) > 2**63 - 1:
        return JsonResponse({'error': 'پیشنهاد پیدا نشد.'}, status=404)
    try:
        project = decide_proposal(request.user, pk, proposal_id, request.POST.get('action'))
    except ValidationError as error:
        return JsonResponse({'error': error.messages[0]}, status=400 if error.code == 'invalid' else 409)
    return JsonResponse(proposal_data(request, project))
