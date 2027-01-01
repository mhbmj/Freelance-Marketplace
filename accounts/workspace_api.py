from django.middleware.csrf import get_token

from .models import database_datetime


def member(user):
    return {'id': user.pk, 'name': user.full_name or user.username or 'کاربر'}


def workspace_data(request, project, proposal, submissions, can_submit, can_review, conversation, unread):
    contract = getattr(project, 'contract', None)
    offer = contract.offer if contract else None
    review = project.reviews.filter(author=request.user).first() if project.status == 'COMPLETED' else None
    return {
        'csrfToken': get_token(request),
        'partnerId': proposal.freelancer_id if request.user.pk == project.employer_id else project.employer_id,
        'title': project.title, 'description': project.description,
        'status': project.status, 'label': project.get_status_display(),
        'employer': member(project.employer), 'freelancer': member(proposal.freelancer),
        'contract': {'id': contract.pk, 'created': contract.created_at, 'terms': offer.terms,
                     'deadline': database_datetime(project.deadline)} if contract else None,
        'amount': offer.amount if offer else proposal.bid_amount,
        'duration': offer.duration if offer else proposal.estimated_duration,
        'hourly': (offer.pricing_type if offer else project.pricing_type) == 'HOURLY',
        'canSubmit': can_submit, 'canReview': can_review,
        'submissions': [{
            'id': item.pk, 'description': item.description, 'label': item.get_status_display(),
            'url': item.result_url if item.result_url.lower().startswith(('http://', 'https://')) else '',
            'file': item.attachment_name, 'revision': item.revision_note, 'date': item.created_at,
        } for item in submissions],
        'review': {'rating': review.rating, 'feedback': review.feedback} if review else None,
        'unread': unread,
        'messages': [{
            'id': item.pk, 'content': item.content, 'date': item.created_at,
            'mine': item.sender_id == request.user.pk, 'read': item.is_read,
            'file': item.attachment.filename if hasattr(item, 'attachment') else '',
        } for item in conversation],
    }
