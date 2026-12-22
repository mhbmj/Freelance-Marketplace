from django import forms
from django.db import transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from .amounts import ProjectAmountField
from .models import Project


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
        'count': bids.count(), 'owner': owner, 'csrfToken': get_token(request),
        'guest': not user.is_authenticated,
        'canSubmit': user.is_authenticated and user.role == 'FREELANCER' and not owner and not visible.exists(),
        'results': [{
            'id': bid.pk, 'freelancerId': bid.freelancer_id,
            'name': bid.freelancer.full_name or bid.freelancer.username,
            'amount': bid.bid_amount, 'duration': bid.estimated_duration,
            'letter': bid.cover_letter, 'label': bid.get_status_display(),
        } for bid in visible],
    }


@never_cache
@require_http_methods(['GET', 'POST'])
def project_proposals(request, pk):
    if pk > 2**63 - 1:
        return JsonResponse({'error': 'پروژه پیدا نشد.'}, status=404)
    projects = Project.objects.filter(status='OPEN')
    if request.method == 'GET':
        return JsonResponse(proposal_data(request, get_object_or_404(projects, pk=pk)))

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
