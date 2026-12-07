import pandas as pd
from django.core.management.base import BaseCommand
from dashboard.models import TargetShop
import os



class Command(BaseCommand):
    help = 'Clears and loads ALL shops from the Excel file'

    def handle(self, *args, **kwargs):
        # Because the file is next to manage.py, we just use the current working directory
        file_path = os.path.join(os.getcwd(), 'Google GHMC wetmarket list (2).xlsx')

        if not os.path.exists(file_path):
            self.stdout.write(self.style.ERROR(f"File not found at: {file_path}"))
            return

        self.stdout.write(f"Reading Excel file from: {file_path}...")

        try:
            xls = pd.ExcelFile(file_path)
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"Failed to open Excel: {e}"))
            return

        total_added = 0
        total_skipped = 0

        # Clear existing data to prevent UNIQUE constraint errors
        self.stdout.write("Clearing existing TargetShop data...")
        TargetShop.objects.all().delete()

        for sheet_name in xls.sheet_names:
            if sheet_name.lower() == 'summary':
                continue

            self.stdout.write(f"Processing sheet: {sheet_name}...")
            df = pd.read_excel(xls, sheet_name=sheet_name)
            df.columns = df.columns.str.strip()

            if 'Shop Name' not in df.columns:
                continue

            for index, row in df.iterrows():
                shop_name = str(row.get('Shop Name', '')).strip()

                # Skip entirely empty rows
                if not shop_name or shop_name.lower() == 'nan':
                    total_skipped += 1
                    continue

                # Safely handle missing coordinates
                lat = row.get('Latitude')
                lon = row.get('Longitude')

                lat_val = float(lat) if pd.notna(lat) else None
                lon_val = float(lon) if pd.notna(lon) else None

                try:
                    # Use .create() instead of .update_or_create() to force new rows
                    TargetShop.objects.create(
                        shop_name=shop_name,
                        zone=str(row.get('Zone', '')).strip() if pd.notna(row.get('Zone')) else '',
                        circle=str(row.get('Circle', '')).strip() if pd.notna(row.get('Circle')) else '',
                        ward_no=str(row.get('Ward No', '')).strip() if pd.notna(row.get('Ward No')) else '',
                        ward_name=str(row.get('Ward Name', '')).strip() if pd.notna(row.get('Ward Name')) else '',
                        shop_type=str(row.get('Type of Shop', '')).strip() if pd.notna(row.get('Type of Shop')) else '',
                        address=str(row.get('Address', '')).strip() if pd.notna(row.get('Address')) else '',
                        latitude=lat_val,
                        longitude=lon_val
                    )
                    total_added += 1
                except Exception as e:
                    self.stdout.write(self.style.WARNING(f" -> Error saving '{shop_name}': {e}"))
                    total_skipped += 1

        self.stdout.write(
            self.style.SUCCESS(f'\nSUCCESS! Loaded {total_added} shops. Skipped {total_skipped} empty rows.')
        )

        final_count = TargetShop.objects.count()
        self.stdout.write(self.style.SUCCESS(f'Total TargetShops in database now: {final_count}'))

