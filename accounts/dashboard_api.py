from django.core.cache import cache
from django.db import transaction
from django.db.models import Count, Exists, Max, OuterRef, Q
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from .account_api import profile_percent
from .models import ACTIVE_PROJECT_STATUSES, Message, Project, Proposal, UserProfile, UserSkill
from .views import dashboard_conversations, send_project_message


def pending_proposals(user):
    return Proposal.objects.filter(project__employer=user, project__status='OPEN', status='PENDING')


@never_cache
@require_http_methods(['GET'])
def proposal_alerts(request):
    if not request.user.is_authenticated:
        return failure('ابتدا وارد حساب شوید.', 401)
    pending = pending_proposals(request.user).aggregate(count=Count('pk'), proposalId=Max('pk'))
    unread = Message.objects.filter(receiver=request.user, is_read=False)
    updates = Q(message_type='PROJECT_UPDATE')
    totals = unread.aggregate(
        messages=Count('pk', filter=~updates), messageId=Max('pk', filter=~updates),
        updates=Count('pk', filter=updates), updateId=Max('pk', filter=updates),
    )
    return JsonResponse({**pending, **totals})


def project_data(project):
    return {
        'id': project.pk, 'title': project.title, 'description': project.description[:240],
        'status': project.status, 'label': project.get_status_display(),
        'active': project.status in ACTIVE_PROJECT_STATUSES,
        'budget': project.budget, 'hourly': project.pricing_type == 'HOURLY',
        'deadline': project.deadline, 'created': project.created_at,
        'employer': project.employer.full_name or project.employer.username,
        'employerId': project.employer_id, 'bids': project.bids, 'workspace': project.workspace,
    }


def workspace(user):
    accepted = Proposal.objects.filter(project_id=OuterRef('pk'), status='ACCEPTED')
    projects = Project.objects.select_related('employer').annotate(
        bids=Count('proposals'), workspace=Exists(accepted),
    ).order_by('-created_at')
    current = projects.filter(status__in=ACTIVE_PROJECT_STATUSES).filter(
        Q(employer=user) | Exists(accepted.filter(freelancer=user))
    ).order_by('-updated_at')
    proposals = Proposal.objects.filter(freelancer=user).select_related('project').order_by('-created_at')
    return {
        'my_projects': [
            {**project_data(p), 'shortlistedCount': p.shortlisted_count}
            for p in projects.filter(employer=user).annotate(
                shortlisted_count=Count('proposals', filter=Q(proposals__shortlisted=True)),
            )
        ],
        'in_progress': [project_data(p) for p in current],
        'explore': [project_data(p) for p in projects.filter(status='OPEN').exclude(employer=user)[:6]],
        'proposals': [{
            'id': bid.pk, 'projectId': bid.project_id, 'title': bid.project.title,
            'amount': bid.bid_amount, 'duration': bid.estimated_duration, 'letter': bid.cover_letter,
            'status': bid.status, 'label': bid.get_status_display(),
        } for bid in proposals],
    }


def message_data(item, user):
    attachment = getattr(item, 'attachment', None)
    return {
        'id': item.pk, 'content': item.content, 'subject': item.subject, 'date': item.created_at,
        'mine': item.sender_id == user.pk, 'read': item.is_read, 'unread': item.receiver_id == user.pk and not item.is_read,
        'file': attachment.filename if attachment else None, 'projectId': item.project_id,
    }


def inbox(user, key):
    threads, selected, can_reply = dashboard_conversations(user, key)
    return {
        'threads': [{
            'key': t['key'], 'partner': t['partner'].full_name or t['partner'].username,
            'partnerId': t['partner'].pk, 'project': t['latest'].project.title if t['latest'].project else None,
            'preview': (t['latest'].subject or t['latest'].content or 'پیوست')[:70],
            'unread': sum(m.receiver_id == user.pk and not m.is_read for m in t['messages']),
        } for t in threads.values()],
        'selected': selected['key'] if selected else None, 'canReply': can_reply,
        'messages': [message_data(m, user) for m in selected['messages']] if selected else [],
    }


def failure(text, status=400):
    return JsonResponse({'error': text}, status=status)


@never_cache
@require_http_methods(['POST'])
def chat(request, project_id):
    user = request.user
    if not user.is_authenticated:
        return failure('ابتدا وارد حساب شوید.', 401)
    partner, after, seen = (request.POST.get(key, '') for key in ('partner', 'after', 'seen'))
    if project_id >= 2**63 or any(not v.isascii() or not v.isdecimal() or len(v) > 19 or int(v) >= 2**63
                                for v in (partner, after, seen)):
        return failure('شناسه معتبر نیست.')
    partner, after, seen = int(partner), int(after), int(seen)
    allowed = Proposal.objects.filter(project_id=project_id, status='ACCEPTED').filter(
        Q(project__employer=user, freelancer_id=partner) | Q(project__employer_id=partner, freelancer=user)
    )
    if not allowed.exists():
        return failure('اجازه دسترسی به این گفتگو را ندارید.', 403)

    thread = Message.objects.filter(project_id=project_id).filter(
        Q(sender=user, receiver_id=partner) | Q(sender_id=partner, receiver=user)
    )
    if request.POST.get('inbox') == '1':
        thread = thread.exclude(message_type='PROJECT_UPDATE')
    else:
        thread = thread.filter(message_type='DIRECT')
    marked = 0
    if seen:
        marked = thread.filter(receiver=user, is_read=False, pk__lte=min(seen, after)).update(is_read=True)
    incoming = thread.filter(pk__gt=after).select_related('attachment').defer('attachment__data').order_by('pk')[:100]
    messages = [message_data(item, user) for item in incoming]
    unread = thread.filter(sender=user, is_read=False).values_list('pk', flat=True)
    prefix = f'chat:{project_id}:'
    cache.set(prefix + str(user.pk), True, timeout=12)
    return JsonResponse({
        'messages': messages, 'unreadSent': list(unread), 'marked': marked,
        'online': bool(cache.get(prefix + str(partner))),
    })


@transaction.atomic
def update(request):
    user = request.user
    action = request.POST.get('action')
    pk = request.POST.get('id', '')
    if not (pk.isascii() and pk.isdecimal() and len(pk) <= 19 and 0 < int(pk) < 2**63):
        return failure('شناسه معتبر نیست.')
    if action == 'publish':
        changed = Project.objects.filter(pk=pk, employer=user, status='DRAFT').update(status='OPEN')
    elif action == 'withdraw':
        changed = Proposal.objects.filter(pk=pk, freelancer=user, status='PENDING').update(status='WITHDRAWN', shortlisted=False)
    elif action == 'read':
        changed = Message.objects.filter(pk=pk, receiver=user).update(is_read=True)
    elif action == 'reply':
        project = Project.objects.select_for_update().filter(pk=pk).first()
        if not project:
            return failure('پروژه پیدا نشد.', 404)
        accepted = project.proposals.filter(status='ACCEPTED')
        if project.employer_id != user.pk:
            accepted = accepted.filter(freelancer=user)
        proposal = accepted.first()
        if not proposal:
            return failure('اجازه ارسال پیام ندارید.', 403)
        partner = proposal.freelancer_id if project.employer_id == user.pk else project.employer_id
        if str(partner) != request.POST.get('partner'):
            return failure('گیرنده پیام معتبر نیست.', 403)
        error = send_project_message(request, project, partner)
        if error:
            return failure(error)
        changed = True
    else:
        return failure('درخواست نامعتبر است.')
    if not changed:
        return failure('این عملیات دیگر در دسترس نیست.', 409)
    return JsonResponse({'saved': True})


@never_cache
@require_http_methods(['GET', 'POST'])
def dashboard(request):
    user = request.user
    if not user.is_authenticated:
        return failure('ابتدا وارد حساب شوید.', 401)
    if request.method == 'POST':
        return update(request)

    profile = UserProfile.objects.filter(user=user).first() or UserProfile(user=user)
    skills = list(UserSkill.objects.filter(user=user).values_list('skill__name', flat=True))
    pending = pending_proposals(user)
    unread = Message.objects.filter(receiver=user, is_read=False)
    data = {
        'name': user.full_name or user.username, 'initials': user.initials,
        'avatar': profile.avatar.url if profile.avatar else None, 'skills': skills,
        'percent': profile_percent(user, profile, skills), 'bio': bool(profile.bio),
        'location': bool(profile.location), 'username': bool(user.username),
        'unread': unread.exclude(message_type='PROJECT_UPDATE').count(),
        'updates': unread.filter(message_type='PROJECT_UPDATE').count(),
        'pendingCount': pending.count(),
    }
    section = request.GET.get('section', 'workspace')
    if section == 'messages':
        data.update(inbox(user, request.GET.get('conversation')))
    elif section == 'announcements':
        data['pendingProposals'] = [{
            'id': bid.pk, 'projectId': bid.project_id, 'title': bid.project.title,
            'name': bid.freelancer.full_name or bid.freelancer.username or 'فریلنسر',
            'date': bid.created_at,
        } for bid in pending.select_related('project', 'freelancer').order_by('-created_at', '-pk')]
        notices = Message.objects.filter(receiver=user, message_type='PROJECT_UPDATE').select_related(
            'attachment'
        ).defer('attachment__data').order_by('-created_at', '-pk')
        data['notices'] = [message_data(m, user) for m in notices]
    elif section == 'workspace':
        data.update(workspace(user))
    elif section != 'clinic':
        return failure('بخش نامعتبر است.')
    return JsonResponse(data)
