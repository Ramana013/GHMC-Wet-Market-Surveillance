import requests
from django.core.management.base import BaseCommand
from django.conf import settings
from dashboard.models import KoboSubmission


class Command(BaseCommand):
    help = 'Fetches ALL data and images from Kobo'

    def handle(self, *args, **kwargs):
        server_url = settings.KOBO_SERVER_URL
        api_key = settings.KOBO_API_KEY
        asset_uid = settings.KOBO_ASSET_UID

        if not all([server_url, api_key, asset_uid]):
            self.stdout.write(self.style.ERROR("Missing Kobo credentials. Check .env file."))
            return

        url = f"{server_url}/api/v2/assets/{asset_uid}/data/?format=json"
        headers = {"Authorization": f"Token {api_key}"}

        total_saved = 0
        total_updated = 0

        while url:
            self.stdout.write(f"Fetching: {url}")
            response = requests.get(url, headers=headers)

            if response.status_code != 200:
                self.stdout.write(self.style.ERROR(f"Failed. Status: {response.status_code}"))
                self.stdout.write(response.text)
                break

            data = response.json()
            for record in data.get('results', []):
                kobo_id = record.get('_uuid')

                # Extract images from attachments
                stall_url = None
                license_url = None
                for att in record.get('_attachments', []):
                    xpath = att.get('question_xpath', '')
                    if 'site_photo' in xpath or 'X19' in xpath:
                        stall_url = att.get('download_url')
                    elif 'X11a' in xpath or 'license' in xpath.lower():
                        license_url = att.get('download_url')

                # Safe geolocation
                geo = record.get('_geolocation', [None, None])
                lat = geo[0] if len(geo) > 0 else None
                lon = geo[1] if len(geo) > 1 else None

                # Save
                obj, created = KoboSubmission.objects.update_or_create(
                    kobo_id=kobo_id,
                    defaults={
                        'stall_id': str(record.get('X1', '')),
                        'shop_name': str(record.get('X10', '')),
                        'latitude': lat,
                        'longitude': lon,
                        'risk_level': str(record.get('final_class', '')),
                        'raw_data': record,  # Saves ALL fields
                        'stall_photo_url': stall_url,
                        'license_photo_url': license_url,
                    }
                )
                if created:
                    total_saved += 1
                else:
                    total_updated += 1

            url = data.get('next')

        self.stdout.write(self.style.SUCCESS(f"Sync Complete! Created: {total_saved}, Updated: {total_updated}"))