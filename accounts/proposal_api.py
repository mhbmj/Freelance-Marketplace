from datetime import timedelta

from django import forms
from django.utils import timezone
from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from .automations import email_after_commit
from .amounts import ProjectAmountField
from .models import Contract, Message, Offer, Project, Proposal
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
        'hourly': project.pricing_type == 'HOURLY', 'projectStatus': project.status, 'count': bids.count(), 'owner': owner, 'csrfToken': get_token(request),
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
            'offers': [{
                'id': o.pk, 'amount': o.amount, 'hourly': o.pricing_type == 'HOURLY',
                'duration': o.duration, 'terms': o.terms, 'status': o.status,
                'label': o.get_status_display(), 'created': o.created_at, 'responded': o.responded_at,
            } for o in bid.offers.all()],
        } for bid in visible.prefetch_related('offers')],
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
        email_after_commit(project.employer, 'پیشنهاد همکاری جدید دریافت کردید', project)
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

    if action == 'accept':
        raise ValidationError('شروع پروژه به تأیید قرارداد توسط فریلنسر نیاز دارد.', code='invalid')
    proposal.shortlisted = False
    proposal.status = 'REJECTED'
    proposal.save(update_fields=['status', 'shortlisted'])
    proposal.offers.filter(status='PENDING').update(status='INVALIDATED')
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


@transaction.atomic
def withdraw_bid(user, pk):
    bids = Proposal.objects.filter(pk=pk, freelancer=user, status='PENDING')
    project_id = bids.values_list('project_id', flat=True).first()
    if not project_id:
        return False
    Project.objects.select_for_update().get(pk=project_id)
    changed = bids.update(status='WITHDRAWN', shortlisted=False)
    if changed:
        Offer.objects.filter(proposal_id=pk, status='PENDING').update(status='INVALIDATED')
    return changed


class OfferForm(forms.Form):
    amount = ProjectAmountField()
    duration = forms.IntegerField(min_value=1, max_value=36500, error_messages={
        'required': 'مدت انجام را وارد کنید.',
        'invalid': 'مدت انجام باید تعداد روز کامل باشد.',
        'min_value': 'مدت انجام باید حداقل یک روز باشد.',
        'max_value': 'مدت انجام نباید بیشتر از ۳۶٬۵۰۰ روز باشد.',
    })
    terms = forms.CharField(max_length=4000, error_messages={
        'required': 'شرایط و توضیحات قرارداد را بنویسید.',
        'max_length': 'متن قرارداد حداکثر ۴٬۰۰۰ کاراکتر است.',
    })


def notify(offer, sender, receiver, subject, kind='PROJECT_UPDATE'):
    project = offer.proposal.project
    Message.objects.create(project=project, offer=offer, sender=sender, receiver=receiver,
                           subject=subject, content=f'{subject} — پروژه «{project.title}»', message_type=kind)


@never_cache
@require_http_methods(['POST'])
@transaction.atomic
def issue_offer(request, pk, proposal_id):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'ابتدا وارد حساب شوید.'}, status=401)
    if max(pk, proposal_id) >= 2**63:
        return JsonResponse({'error': 'پیشنهاد پیدا نشد.'}, status=404)
    project = get_object_or_404(Project.objects.select_for_update(), pk=pk, employer=request.user)
    bid = get_object_or_404(project.proposals.select_for_update(), pk=proposal_id)
    if project.status != 'OPEN' or bid.status != 'PENDING' or bid.freelancer_id == request.user.pk:
        return JsonResponse({'error': 'ارسال قرارداد برای این پیشنهاد ممکن نیست.'}, status=409)
    if bid.offers.filter(status='PENDING').exists():
        return JsonResponse({'error': 'هنوز پاسخ پیشنهاد قرارداد قبلی دریافت نشده است.'}, status=409)
    form = OfferForm(request.POST)
    if not form.is_valid():
        return JsonResponse({'errors': dict(form.errors)}, status=400)
    offer = bid.offers.create(pricing_type=project.pricing_type, **form.cleaned_data)
    notify(offer, request.user, bid.freelancer, 'پیشنهاد قرارداد جدید دریافت کردید')
    email_after_commit(bid.freelancer, 'پیشنهاد قرارداد جدید دریافت کردید', project)
    return JsonResponse(proposal_data(request, project), status=201)


@never_cache
@require_http_methods(['POST'])
@transaction.atomic
def respond_offer(request, pk, offer_id):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'ابتدا وارد حساب شوید.'}, status=401)
    if max(pk, offer_id) >= 2**63:
        return JsonResponse({'error': 'قرارداد پیدا نشد.'}, status=404)
    # Serialize competing decisions on the same project before reading offer state.
    project = get_object_or_404(Project.objects.select_for_update(), pk=pk)
    offer = get_object_or_404(Offer.objects.select_for_update().select_related('proposal'),
                              pk=offer_id, proposal__project=project, proposal__freelancer=request.user)
    bid = offer.proposal
    if (offer.status != 'PENDING' or bid.status != 'PENDING' or project.status != 'OPEN'
            or project.employer_id == request.user.pk or hasattr(project, 'contract')):
        return JsonResponse({'error': 'این پیشنهاد قرارداد دیگر قابل پاسخ نیست.'}, status=409)
    action = request.POST.get('action')
    if action not in ('accept', 'reject'):
        return JsonResponse({'error': 'پاسخ معتبر نیست.'}, status=400)
    offer.status = 'ACCEPTED' if action == 'accept' else 'REJECTED'
    offer.responded_at = timezone.now()
    Message.objects.filter(offer=offer, receiver=request.user, message_type='PROJECT_UPDATE').update(is_read=True)
    offer.save(update_fields=['status', 'responded_at'])
    if action == 'accept':
        contract = Contract.objects.create(project=project, offer=offer)
        project.status = 'IN_PROGRESS'
        project.deadline = contract.created_at + timedelta(days=offer.duration)
        project.save(update_fields=['status', 'deadline', 'updated_at'])
        bid.status, bid.shortlisted = 'ACCEPTED', False
        bid.save(update_fields=['status', 'shortlisted'])
        project.proposals.filter(status='PENDING').update(status='REJECTED', shortlisted=False)
        Offer.objects.filter(proposal__project=project, status='PENDING').update(status='INVALIDATED')
        notify(offer, project.employer, request.user, 'پیشنهاد قرارداد پذیرفته شد', 'PROPOSAL_ACCEPTED')
        notify(offer, request.user, project.employer, 'فریلنسر قرارداد را پذیرفت و پروژه شروع شد')
    else:
        notify(offer, request.user, project.employer, 'فریلنسر پیشنهاد قرارداد را رد کرد')
    return JsonResponse(proposal_data(request, project))
