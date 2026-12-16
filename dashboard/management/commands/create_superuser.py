from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from django.db import transaction
import os

class Command(BaseCommand):
    help = 'Create superuser from environment variables'

    def handle(self, *args, **options):
        username = os.environ.get('DJANGO_SUPERUSER_USERNAME')
        email = os.environ.get('DJANGO_SUPERUSER_EMAIL', '')
        password = os.environ.get('DJANGO_SUPERUSER_PASSWORD')

        if not username or not password:
            self.stdout.write('Missing DJANGO_SUPERUSER_USERNAME or DJANGO_SUPERUSER_PASSWORD, skipping.')
            return

        if User.objects.filter(username=username).exists():
            self.stdout.write(f'Superuser {username} already exists, skipping.')
            return

        with transaction.atomic():
            User.objects.create_superuser(username=username, email=email, password=password)
        self.stdout.write(f'Superuser {username} created successfully.')