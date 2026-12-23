from django.urls import path
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import generics, serializers
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.renderers import JSONRenderer

from .models import Category, Project
from .project_queries import open_projects, visible_projects
from .proposal_api import project_proposals, review_proposal, issue_offer, respond_offer


class ProjectFilters(serializers.Serializer):
    q = serializers.CharField(source="query", required=False, allow_blank=True, max_length=200)
    category = serializers.IntegerField(required=False, min_value=1, max_value=2**63 - 1)
    pricing_type = serializers.ChoiceField(choices=Project.PRICING_TYPES, required=False, allow_blank=True)


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ('id', 'name')


class ProjectSerializer(serializers.ModelSerializer):
    employer = serializers.SerializerMethodField()
    categories = serializers.SerializerMethodField()
    skills = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = ('id', 'title', 'description', 'pricing_type', 'budget', 'status',
                  'created_at', 'deadline', 'employer', 'categories', 'skills')

    def get_employer(self, project):
        user = project.employer
        return f'{user.first_name} {user.last_name}'.strip() or user.username

    def get_categories(self, project):
        return CategorySerializer([link.category for link in project.projectcategory_set.all()], many=True).data

    def get_skills(self, project):
        return [{'id': link.skill_id, 'name': link.skill.name, 'is_required': link.is_required}
                for link in project.projectskill_set.all()]


class PublicCatalog:
    permission_classes = [AllowAny]
    renderer_classes = [JSONRenderer]
    http_method_names = ['get', 'head', 'options']


class ProjectPages(PageNumberPagination):
    page_size = 12


class ProjectList(PublicCatalog, generics.ListAPIView):
    serializer_class = ProjectSerializer
    pagination_class = ProjectPages

    def get_queryset(self):
        filters = ProjectFilters(data=self.request.query_params)
        filters.is_valid(raise_exception=True)
        return open_projects(**filters.validated_data)


@method_decorator(never_cache, name='dispatch')
class ProjectDetail(PublicCatalog, generics.RetrieveAPIView):
    serializer_class = ProjectSerializer

    def get_queryset(self):
        if int(self.kwargs['pk']) > 2**63 - 1:
            return Project.objects.none()
        return (visible_projects(self.request.user).select_related('employer')
                .prefetch_related('projectskill_set__skill', 'projectcategory_set__category'))


class CategoryList(PublicCatalog, generics.ListAPIView):
    serializer_class = CategorySerializer
    queryset = Category.objects.order_by('id')


urlpatterns = [
    path('projects/', ProjectList.as_view(), name='api-projects'),
    path('projects/<int:pk>/', ProjectDetail.as_view(), name='api-project'),
    path('projects/<int:pk>/proposals/<int:proposal_id>/offers/', issue_offer, name='api-offer-create'),
    path('projects/<int:pk>/offers/<int:offer_id>/respond/', respond_offer, name='api-offer-respond'),
    path('projects/<int:pk>/proposals/', project_proposals, name='api-project-proposals'),
    path('projects/<int:pk>/proposals/<int:proposal_id>/review/', review_proposal, name='api-proposal-review'),
    path('categories/', CategoryList.as_view(), name='api-categories'),
]
