import time

from django.core.management.base import BaseCommand, CommandError
from django.db import close_old_connections

from accounts.automations import send_reminders


class Command(BaseCommand):
    help = 'Send deadline reminders once, or repeat every N seconds.'

    def add_arguments(self, parser):
        parser.add_argument('--interval', type=int, default=0)

    def handle(self, *args, interval, **options):
        if interval < 0:
            raise CommandError('interval must be non-negative')
        while True:
            self.stdout.write(f'Deadline reminders created: {send_reminders()}')
            if not interval:
                return
            close_old_connections()
            time.sleep(interval)
