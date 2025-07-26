import csv
from django.core.management.base import BaseCommand
from users.models import College

class Command(BaseCommand):
    help = 'Import colleges from CSV'

    def handle(self, *args, **kwargs):
        path = 'data/colleges.csv'  # Update if different filename
        created = 0
        with open(path, newline='', encoding='utf-8') as csvfile:
            reader = csv.DictReader(csvfile)
            for row in reader:
                name = row.get('Institute', row.get('Name', '')).strip()
                city = row.get('City', '') or ''
                if name:
                    _, was_created = College.objects.get_or_create(name=name, defaults={'city': city})
                    if was_created:
                        created += 1
        self.stdout.write(self.style.SUCCESS(f'Successfully imported {created} colleges'))
