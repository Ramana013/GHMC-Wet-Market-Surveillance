import os
import requests
from django.core.management.base import BaseCommand
from django.conf import settings
from dashboard.models import KoboSubmission


class Command(BaseCommand):
    help = 'Downloads Kobo images and renames them to REDCap Record IDs'

    def handle(self, *args, **kwargs):
        base_dir = os.path.join(settings.BASE_DIR, 'media')
        stall_dir = os.path.join(base_dir, 'stall_photos')
        license_dir = os.path.join(base_dir, 'license_photos')

        os.makedirs(stall_dir, exist_ok=True)
        os.makedirs(license_dir, exist_ok=True)

        # 🔥 1. The exact Kobo X1 IDs in the order they were imported into REDCap
        kobo_x1_ids = [
            "GHMC-WM-2731744", "GHMC-WM-7743856", "GHMC-WM-9728355", "GHMC-WM-0540248", "GHMC-WM-2483475",
            "GHMC-WM-2798677", "GHMC-WM-6786694", "GHMC-WM-6287668", "GHMC-WM-9144129", "GHMC-WM-9595342",
            "GHMC-WM-7314030", "GHMC-WM-1912858", "GHMC-WM-1608183", "GHMC-WM-9716976", "GHMC-WM-3242741",
            "GHMC-WM-8834270", "GHMC-WM-0618975", "GHMC-WM-2677578", "GHMC-WM-3517317", "GHMC-WM-9619637",
            "GHMC-WM-6847170", "GHMC-WM-7819313", "GHMC-WM-7572066", "GHMC-WM-5647351", "GHMC-WM-3085849",
            "GHMC-WM-5476310", "GHMC-WM-8192271", "GHMC-WM-8705207", "GHMC-WM-1665804", "GHMC-WM-6507235",
            "GHMC-WM-5564255", "GHMC-WM-8778572", "GHMC-WM-2084742", "GHMC-WM-3290719", "GHMC-WM-1289706",
            "GHMC-WM-7764883", "GHMC-WM-8515436", "GHMC-WM-2933285", "GHMC-WM-8307774", "GHMC-WM-4466473",
            "GHMC-WM-7904397", "GHMC-WM-6858731", "GHMC-WM-1683318", "GHMC-WM-7934048", "GHMC-WM-8306137",
            "GHMC-WM-0489440", "GHMC-WM-8284329", "GHMC-WM-5017427", "GHMC-WM-5220801", "GHMC-WM-4605289",
            "GHMC-WM-1536293", "GHMC-WM-4627303", "GHMC-WM-4096528", "GHMC-WM-9866518", "GHMC-WM-1374104",
            "GHMC-WM-1894620", "GHMC-WM-4852101", "GHMC-WM-5721099", "GHMC-WM-5601259", "GHMC-WM-9407751",
            "GHMC-WM-4858115", "GHMC-WM-7603849", "GHMC-WM-6593927", "GHMC-WM-7477265", "GHMC-WM-3886030",
            "GHMC-WM-5374371", "GHMC-WM-1519480", "GHMC-WM-1242241", "GHMC-WM-7302205", "GHMC-WM-8357750",
            "GHMC-WM-6614950", "GHMC-WM-9180018", "GHMC-WM-4181384", "GHMC-WM-5664655", "GHMC-WM-4322254",
            "GHMC-WM-1728133", "GHMC-WM-2413677", "GHMC-WM-7054304", "GHMC-WM-0033098", "GHMC-WM-0440828",
            "GHMC-WM-6610635", "GHMC-WM-3566182", "GHMC-WM-4587624", "GHMC-WM-9483496", "GHMC-WM-5192522",
            "GHMC-WM-9262681", "GHMC-WM-6325871", "GHMC-WM-8877473", "GHMC-WM-3451747", "GHMC-WM-7667081",
            "GHMC-WM-9907076"
        ]

        # 🔥 2. The respective REDCap Record IDs in the exact sequence
        redcap_ids = [
            "1", "2", "3", "4", "45", "46", "47", "48", "49", "50", "51", "52", "53", "54", "55",
            "56", "57", "58", "59", "384", "385", "410", "418", "419", "420", "494", "495", "453",
            "406", "404", "383", "558", "559", "560", "561", "562", "563", "564", "565", "566",
            "567", "568", "569", "570", "571", "572", "573", "574", "575", "576", "577", "578",
            "579", "580", "581", "582", "583", "584", "585", "586", "587", "588", "589", "590",
            "591", "592", "593", "594", "595", "596", "597", "598", "599", "600", "601", "602",
            "603", "604", "605", "606", "607", "608", "609", "610", "611", "612", "613", "614",
            "615", "616", "617"
        ]

        # 🔥 3. Create the mapping dictionary: { "GHMC-WM-2731744": "1", ... }
        kobo_to_redcap = dict(zip(kobo_x1_ids, redcap_ids))
        target_x1_set = set(kobo_x1_ids)

        # 🔥 4. Hardcoded Kobo API credentials (corrected UID from URL)
        kobo_token = "490e1541a2696c836d8a6a5c68aee756ad7a3e20"
        kobo_uid = "aQRLoeLb7KzfKuub26mtmu"
        kobo_url = "https://kf.kobotoolbox.org"

        api_url = f"{kobo_url}/api/v2/assets/{kobo_uid}/data/"
        headers = {"Authorization": f"Token {kobo_token}"}

        submissions = []
        next_url = api_url
        while next_url:
            resp = requests.get(next_url, headers=headers, timeout=60)
            if resp.status_code != 200:
                self.stdout.write(self.style.ERROR(f"Kobo API error {resp.status_code}: {resp.text[:300]}"))
                return
            payload = resp.json()
            submissions.extend(payload.get('results', []))
            next_url = payload.get('next')

        self.stdout.write(f"Total Kobo submissions fetched: {len(submissions)}")
        download_count = 0

        for sub in submissions:
            # Check Kobo keys (X1 / x1)
            kobo_id_val = sub.get('X1') or sub.get('x1')
            if isinstance(kobo_id_val, list) and kobo_id_val:
                kobo_id_val = kobo_id_val[0]

            if not kobo_id_val:
                continue

            kobo_id_val = str(kobo_id_val).strip()
            if kobo_id_val not in target_x1_set:
                continue

            redcap_id = kobo_to_redcap.get(kobo_id_val)
            if not redcap_id:
                continue

            attachments = sub.get('_attachments', [])

            for att in attachments:
                q_xpath = (att.get('question_xpath') or '').lower()
                download_url = att.get('download_url') or att.get('url')
                filename = att.get('filename')

                if not download_url or not filename:
                    continue

                if download_url.startswith('/'):
                    download_url = f"{kobo_url}{download_url}"

                file_ext = os.path.splitext(os.path.basename(filename))[1] or '.jpg'
                new_filename = f"{redcap_id}{file_ext}"

                target_path = None
                if 'site_photo' in q_xpath or 'photo' in q_xpath or 'x19' in q_xpath:
                    target_path = os.path.join(stall_dir, new_filename)
                elif 'license' in q_xpath or 'x11a' in q_xpath:
                    target_path = os.path.join(license_dir, new_filename)

                if target_path and not os.path.exists(target_path):
                    self.stdout.write(f"Downloading {new_filename} (Kobo ID: {kobo_id_val})...")
                    try:
                        response = requests.get(download_url, headers=headers, stream=True, timeout=30)
                        if response.status_code != 200:
                            response = requests.get(download_url, stream=True, timeout=30)

                        if response.status_code == 200:
                            with open(target_path, 'wb') as f:
                                for chunk in response.iter_content(chunk_size=8192):
                                    f.write(chunk)
                            download_count += 1
                        else:
                            self.stdout.write(
                                self.style.WARNING(f"Failed {new_filename}: HTTP {response.status_code}"))
                    except Exception as e:
                        self.stdout.write(self.style.ERROR(f"Error {new_filename}: {e}"))

        self.stdout.write(self.style.SUCCESS(f"Successfully downloaded and renamed {download_count} images."))