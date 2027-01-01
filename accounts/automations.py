from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from django.db.models import Exists, OuterRef

from .models import Message, Project, database_datetime


def email_after_commit(recipient, subject, project):
    if not recipient.email or not recipient.is_active:
        return
    body = (f'{subject}\nپروژه «{project.title}»\n'
            f'{settings.REACT_ORIGIN}/projects/{project.pk}/')
    address = recipient.email
    # A rollback must never result in mail. SMTP failure cannot undo a saved bid.
    transaction.on_commit(lambda: send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [address]), robust=True)


def send_reminders():
    now = timezone.now()
    due = Project.objects.filter(status__in=['IN_PROGRESS', 'REVISION_REQUESTED'],
                                 deadline__gt=now, deadline__lte=now + timedelta(hours=24))
    sent = Message.objects.filter(project_id=OuterRef('pk'), reminder_for=OuterRef('deadline'))
    due = due.filter(~Exists(sent))
    count = 0
    for pk in due.values_list('pk', flat=True).iterator():
        with transaction.atomic():
            project = due.select_for_update().filter(pk=pk).first()
            if not project:
                continue
            due_at = database_datetime(project.deadline)
            if due_at <= timezone.now():
                continue
            bid = project.proposals.filter(status='ACCEPTED', freelancer__status='ACTIVE').first()
            if not bid:
                continue
            deadline = timezone.localtime(due_at).strftime('%Y-%m-%d %H:%M')
            _, created = Message.objects.get_or_create(
                project=project, receiver_id=bid.freelancer_id, reminder_for=due_at,
                defaults={'message_type': 'PROJECT_UPDATE', 'subject': 'یادآوری مهلت تحویل',
                          'content': f'مهلت تحویل «{project.title}» تا {deadline} به وقت تهران است.'},
            )
            count += created
    return count
