import os
import requests
from django.core.management.base import BaseCommand
from django.conf import settings
from dashboard.models import KoboSubmission


class Command(BaseCommand):
    help = 'Downloads Kobo images and renames them to REDCap Record IDs (starting from 60)'

    def handle(self, *args, **kwargs):
        base_dir = os.path.join(settings.BASE_DIR, 'media')
        stall_dir = os.path.join(base_dir, 'stall_photos')
        license_dir = os.path.join(base_dir, 'license_photos')

        os.makedirs(stall_dir, exist_ok=True)
        os.makedirs(license_dir, exist_ok=True)

        # 🔥 1. The exact Kobo X1 IDs in the order they were imported into REDCap
        kobo_x1_ids = [
            "GHMC-WM-3505185", "GHMC-WM-6672754", "GHMC-WM-9675621", "GHMC-WM-2758925", "GHMC-WM-3199239",
            "GHMC-WM-9306406", "GHMC-WM-8301576", "GHMC-WM-1616693", "GHMC-WM-2851030", "GHMC-WM-3198782",
            "GHMC-WM-8022560", "GHMC-WM-6242881", "GHMC-WM-1353352", "GHMC-WM-1083759", "GHMC-WM-2690150",
            "GHMC-WM-5300768", "GHMC-WM-2179652", "GHMC-WM-8427685", "GHMC-WM-7943867", "GHMC-WM-0151554",
            "GHMC-WM-5327754", "GHMC-WM-7049841", "GHMC-WM-6082422", "GHMC-WM-9321413", "GHMC-WM-6245313",
            "GHMC-WM-5435790", "GHMC-WM-4018225", "GHMC-WM-5022462", "GHMC-WM-3652505", "GHMC-WM-8526992",
            "GHMC-WM-572229E", "GHMC-WM-6057449", "GHMC-WM-2434711", "GHMC-WM-2229494", "GHMC-WM-1672872",
            "GHMC-WM-9794903", "GHMC-WM-6932695", "GHMC-WM-1877173", "GHMC-WM-1988196", "GHMC-WM-8179227",
            "GHMC-WM-3361463", "GHMC-WM-4827421", "GHMC-WM-8694473", "GHMC-WM-8506482", "GHMC-WM-4696495",
            "GHMC-WM-7484604", "GHMC-WM-1842165", "GHMC-WM-9428579", "GHMC-WM-2407222", "GHMC-WM-1205151",
            "GHMC-WM-6876235", "GHMC-WM-9285695", "GHMC-WM-1245197", "GHMC-WM-4045957", "GHMC-WM-2233060",
            "GHMC-WM-9476458", "GHMC-WM-5131729", "GHMC-WM-5530423", "GHMC-WM-9423672", "GHMC-WM-8424394",
            "GHMC-WM-1020170", "GHMC-WM-6973205", "GHMC-WM-1991079", "GHMC-WM-9726280", "GHMC-WM-6008801",
            "GHMC-WM-5560761", "GHMC-WM-0194494", "GHMC-WM-0301548", "GHMC-WM-8730956", "GHMC-WM-6853480",
            "GHMC-WM-3518468", "GHMC-WM-3863425", "GHMC-WM-1358167", "GHMC-WM-6814235", "GHMC-WM-3768440",
            "GHMC-WM-7208326", "GHMC-WM-6907409", "GHMC-WM-5492561", "GHMC-WM-2792060", "GHMC-WM-5692451",
            "GHMC-WM-2846374", "GHMC-WM-1607184", "GHMC-WM-3578253", "GHMC-WM-7083355", "GHMC-WM-6376406",
            "GHMC-WM-4730714", "GHMC-WM-6168854", "GHMC-WM-6998354", "GHMC-WM-7486229", "GHMC-WM-7426314",
            "GHMC-WM-2916305", "GHMC-WM-4351412", "GHMC-WM-7626998", "GHMC-WM-9013432", "GHMC-WM-7866522",
            "GHMC-WM-9777329", "GHMC-WM-6487376", "GHMC-WM-7204862", "GHMC-WM-4640076", "GHMC-WM-4695813",
            "GHMC-WM-2150329", "GHMC-WM-6588218", "GHMC-WM-1723408", "GHMC-WM-5635487", "GHMC-WM-4574309",
            "GHMC-WM-8123735", "GHMC-WM-5260346", "GHMC-WM-0866991", "GHMC-WM-4878914", "GHMC-WM-8367330",
            "GHMC-WM-3239318", "GHMC-WM-8267939", "GHMC-WM-8042772", "GHMC-WM-9694900", "GHMC-WM-1555431",
            "GHMC-WM-0379426", "GHMC-WM-6198945", "GHMC-WM-3117894", "GHMC-WM-5198769", "GHMC-WM-3540497",
            "GHMC-WM-7561272", "GHMC-WM-7108725", "GHMC-WM-3068709", "GHMC-WM-0536150", "GHMC-WM-5997291",
            "GHMC-WM-4429122", "GHMC-WM-4856139", "GHMC-WM-3324710", "GHMC-WM-0951305", "GHMC-WM-2103129",
            "GHMC-WM-2223904", "GHMC-WM-6632986", "GHMC-WM-9731588", "GHMC-WM-4984717", "GHMC-WM-0485946",
            "GHMC-WM-5450432", "GHMC-WM-3613259", "GHMC-WM-9695899", "GHMC-WM-9290587", "GHMC-WM-5287249",
            "GHMC-WM-7372289", "GHMC-WM-0035285", "GHMC-WM-5714552", "GHMC-WM-7329225", "GHMC-WM-5621839",
            "GHMC-WM-3016506", "GHMC-WM-6001304", "GHMC-WM-0566439", "GHMC-WM-5785100", "GHMC-WM-5220556",
            "GHMC-WM-2343817", "GHMC-WM-8712435", "GHMC-WM-5708136", "GHMC-WM-7616146", "GHMC-WM-3623639",
            "GHMC-WM-4380670", "GHMC-WM-4070318", "GHMC-WM-7031967", "GHMC-WM-9210294", "GHMC-WM-5932659",
            "GHMC-WM-6938851", "GHMC-WM-3738835", "GHMC-WM-2742992", "GHMC-WM-6535211", "GHMC-WM-2121584",
            "GHMC-WM-0525060", "GHMC-WM-5077664", "GHMC-WM-9229300", "GHMC-WM-5346142", "GHMC-WM-8204824",
            "GHMC-WM-0870945", "GHMC-WM-8395222", "GHMC-WM-5827210", "GHMC-WM-5649204", "GHMC-WM-8226117",
            "GHMC-WM-7122516", "GHMC-WM-9921536", "GHMC-WM-3840623", "GHMC-WM-0049096", "GHMC-WM-8031023",
            "GHMC-WM-2088305", "GHMC-WM-8966322", "GHMC-WM-6327702", "GHMC-WM-2642610", "GHMC-WM-2677938",
            "GHMC-WM-0833209", "GHMC-WM-4040161", "GHMC-WM-0900008", "GHMC-WM-0461419", "GHMC-WM-0529506",
            "GHMC-WM-5114203", "GHMC-WM-3965700", "GHMC-WM-0979359", "GHMC-WM-5715468", "GHMC-WM-5581949",
            "GHMC-WM-3322783", "GHMC-WM-8726843", "GHMC-WM-4979506", "GHMC-WM-7419450", "GHMC-WM-7883795",
            "GHMC-WM-4143826", "GHMC-WM-3732958", "GHMC-WM-4621371", "GHMC-WM-2060014", "GHMC-WM-3652324",
            "GHMC-WM-8727956", "GHMC-WM-7498050", "GHMC-WM-2936262", "GHMC-WM-1419854", "GHMC-WM-5757778",
            "GHMC-WM-7717805", "GHMC-WM-7469304", "GHMC-WM-9559324", "GHMC-WM-7497923", "GHMC-WM-1675562",
            "GHMC-WM-7876096", "GHMC-WM-6959098", "GHMC-WM-6401119", "GHMC-WM-3692823", "GHMC-WM-7531779",
            "GHMC-WM-9462654", "GHMC-WM-4243768", "GHMC-WM-8709309", "GHMC-WM-2449365", "GHMC-WM-9555859",
            "GHMC-WM-7010920", "GHMC-WM-3366883", "GHMC-WM-1932440", "GHMC-WM-4974955", "GHMC-WM-4073643",
            "GHMC-WM-1485513", "GHMC-WM-3481331", "GHMC-WM-5392562", "GHMC-WM-5648597", "GHMC-WM-2333682",
            "GHMC-WM-2333922", "GHMC-WM-5567626", "GHMC-WM-1879941", "GHMC-WM-8550195", "GHMC-WM-3892936",
            "GHMC-WM-3773213", "GHMC-WM-1048921", "GHMC-WM-8457691", "GHMC-WM-0832211", "GHMC-WM-4733938",
            "GHMC-WM-1273213", "GHMC-WM-3095443", "GHMC-WM-3595747", "GHMC-WM-4228655", "GHMC-WM-9970852",
            "GHMC-WM-2069139", "GHMC-WM-5187677", "GHMC-WM-6181384", "GHMC-WM-0188437", "GHMC-WM-0672647",
            "GHMC-WM-4084647", "GHMC-WM-8013136", "GHMC-WM-5632787", "GHMC-WM-1826479", "GHMC-WM-8946445",
            "GHMC-WM-5593736", "GHMC-WM-5218589"
        ]

        # 🔥 2. Create the mapping dictionary: { "GHMC-WM-3505185": "60", ... }
        kobo_to_redcap = {kobo_id: str(redcap_id) for redcap_id, kobo_id in enumerate(kobo_x1_ids, start=60)}

        submissions = KoboSubmission.objects.exclude(raw_data__isnull=True)
        download_count = 0

        for sub in submissions:
            # Kobo might store the key as 'X1' or 'x1'. Let's check both.
            kobo_id_val = sub.raw_data.get('X1') or sub.raw_data.get('x1')

            if not kobo_id_val:
                self.stdout.write(self.style.WARNING(f"Skipping submission {sub.id}: No X1 field found."))
                continue

            # Clean up the string just in case there are trailing spaces
            kobo_id_val = str(kobo_id_val).strip()

            # Look up the REDCap ID from our dictionary
            redcap_id = kobo_to_redcap.get(kobo_id_val)

            if not redcap_id:
                self.stdout.write(
                    self.style.WARNING(f"Skipping submission {sub.id}: X1 ID '{kobo_id_val}' not found in mapping."))
                continue

            attachments = sub.raw_data.get('_attachments', [])

            for att in attachments:
                q_xpath = att.get('question_xpath', '').lower()
                download_url = att.get('download_url')
                filename = att.get('filename')

                if not download_url or not filename:
                    continue

                # Keep the original extension (.jpg, .png, etc.)
                file_ext = os.path.splitext(os.path.basename(filename))[1]
                # Name the file using the REDCap ID (e.g., "60.jpg")
                new_filename = f"{redcap_id}{file_ext}"

                target_path = None
                if 'site_photo' in q_xpath or 'photo' in q_xpath or 'x19' in q_xpath:
                    target_path = os.path.join(stall_dir, new_filename)
                elif 'license' in q_xpath or 'x11a' in q_xpath:
                    target_path = os.path.join(license_dir, new_filename)

                if target_path and not os.path.exists(target_path):
                    self.stdout.write(f"Downloading {new_filename} (Kobo ID: {kobo_id_val})...")
                    try:
                        response = requests.get(download_url, stream=True, timeout=15)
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