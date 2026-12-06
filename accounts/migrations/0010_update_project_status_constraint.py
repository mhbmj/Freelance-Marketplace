from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ('accounts', '0009_project_review'),
    ]

    operations = [
        migrations.RunSQL(
            sql="""
                ALTER TABLE projects
                    DROP CONSTRAINT IF EXISTS projects_status_check,
                    ADD CONSTRAINT projects_status_check CHECK (
                        status IN ('DRAFT', 'OPEN', 'IN_PROGRESS', 'SUBMITTED',
                                   'REVISION_REQUESTED', 'COMPLETED', 'CANCELLED')
                    );
            """,
            reverse_sql="""
                ALTER TABLE projects
                    DROP CONSTRAINT IF EXISTS projects_status_check,
                    ADD CONSTRAINT projects_status_check CHECK (
                        status IN ('DRAFT', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')
                    );
            """,
        ),
    ]
