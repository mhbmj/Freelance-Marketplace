from django.db.models import Q

from .models import Project, ProjectSkill


def visible_projects(user):
    visible = Q(status='OPEN')
    if user.is_authenticated:
        visible |= Q(employer=user) | (Q(proposals__freelancer=user) & ~Q(status='DRAFT'))
    return Project.objects.filter(visible).distinct()


def open_projects(query='', category=None, pricing_type=''):
    projects = (Project.objects.filter(status='OPEN')
                .select_related('employer')
                .prefetch_related('projectskill_set__skill', 'projectcategory_set__category')
                .order_by('-created_at', '-pk'))
    if query:
        skills = ProjectSkill.objects.filter(skill__name__icontains=query).values('project_id')
        projects = projects.filter(
            Q(title__icontains=query) | Q(description__icontains=query)
            | Q(id__in=skills) | Q(employer__username__icontains=query)
            | Q(employer__first_name__icontains=query) | Q(employer__last_name__icontains=query)
        )
    if category is not None:
        projects = projects.filter(projectcategory__category_id=category)
    if pricing_type in ('FIXED_PRICE', 'HOURLY'):
        projects = projects.filter(pricing_type=pricing_type)
    return projects
