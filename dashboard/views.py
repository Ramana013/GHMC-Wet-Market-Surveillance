import pandas as pd
from rest_framework import generics
from rest_framework.views import APIView
from rest_framework.parsers import MultiPartParser, FormParser
from .models import KoboSubmission, TargetShop, SupervisorActionLog
from .serializers import KoboSubmissionSerializer, TargetShopSerializer
import re
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from datetime import datetime, date
from django.utils.dateparse import parse_datetime, parse_date
from django.http import FileResponse, Http404, HttpResponse
import requests
from django.utils import timezone
from io import BytesIO
from openpyxl.utils import get_column_letter
from openpyxl import Workbook
import json
import os
import glob
import threading
from .serializers import KoboSubmissionSerializer
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from django.contrib.auth.models import User
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.authtoken.views import ObtainAuthToken
from rest_framework.authtoken.models import Token
from .models import UserProfile
from django.conf import settings
from django.http import StreamingHttpResponse
from django.db import transaction

EMAIL_REGEX = re.compile(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')

def send_email_async(subject, message, recipient_list):
    def _send():
        api_key = os.environ.get('BREVO_API_KEY', '')
        sender_email = os.environ.get('BREVO_SENDER_EMAIL', 'projectsoham2026@gmail.com')
        sender_name = os.environ.get('BREVO_SENDER_NAME', 'GHMC Dashboard')
        if not api_key or not recipient_list:
            print("[EMAIL] Missing BREVO_API_KEY or recipients")
            return
        url = "https://api.brevo.com/v3/smtp/email"
        headers = {
            "accept": "application/json",
            "content-type": "application/json",
            "api-key": api_key,
        }
        for recipient in recipient_list:
            try:
                res = requests.post(
                    url,
                    json={
                        "sender": {"name": sender_name, "email": sender_email},
                        "to": [{"email": recipient}],
                        "subject": subject,
                        "textContent": message,
                    },
                    headers=headers,
                    timeout=10,
                )
                print(f"[EMAIL] Brevo response {res.status_code}: {res.text[:200]}")
            except Exception as e:
                print(f"[EMAIL] Brevo request failed: {e}")

    threading.Thread(target=_send).start()


# --- 1. AUTHENTICATION (LOGIN) ---
@method_decorator(csrf_exempt, name='dispatch')
class CustomAuthToken(ObtainAuthToken):
    def post(self, request, *args, **kwargs):
        serializer = self.serializer_class(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']

        profile = getattr(user, 'userprofile', None)

        if not user.is_superuser:
            if profile is None or not getattr(profile, 'is_approved', False):
                # THIS is the 403 error that React catches
                return Response({'error': 'Pending Approval'}, status=403)

        token, _ = Token.objects.get_or_create(user=user)
        return Response({
            'token': token.key,
            'username': user.username,
            'role': 'MANAGER' if user.is_superuser else (profile.role if profile else 'ENUMERATOR'),
            'display_name': profile.display_name if profile else user.username,
            'is_superuser': user.is_superuser,
        })

# --- 2. REGISTRATION ---
@csrf_exempt
@api_view(['POST'])
@permission_classes([AllowAny])
def register_user(request):
    data = request.data
    username = data.get('username', '').strip()
    email = data.get('email', '').strip()
    password = data.get('password', '').strip()
    role = data.get('role', 'ENUMERATOR')
    display_name = data.get('display_name', username)
    mobile_number = str(data.get('mobile_number', '')).strip()
    clean_mobile = mobile_number.replace(' ', '')

    if not username or not password or not email:
        return Response({'error': 'Username, email, and password are required.'}, status=400)

    if not clean_mobile or not re.match(r'^[6-9]\d{9}$', clean_mobile):
        return Response(
            {'error': 'Enter a valid 10-digit Indian mobile number starting with 6-9.'},
            status=400
        )

    if not EMAIL_REGEX.match(email):
        return Response({'error': 'Please enter a valid email address.'}, status=400)

    if User.objects.filter(username=username).exists():
        return Response({'error': 'Username already exists.'}, status=400)

    try:
        registered_at = timezone.now()

        with transaction.atomic():
            user = User.objects.create_user(username=username, email=email, password=password)
            profile, _ = UserProfile.objects.get_or_create(user=user)
            profile.role = role
            profile.display_name = display_name
            profile.mobile_number = clean_mobile
            profile.is_approved = False  # Pending by default
            profile.save()

        # --- Notify ONLY Admins (superusers) about new registration requests ---
        try:
            admin_emails = set()

            superusers = User.objects.filter(is_superuser=True, is_active=True)
            for su in superusers:
                if su.email and '@' in su.email:
                    admin_emails.add(su.email.strip())

            # Optional fallback from settings
            fallback_email = getattr(settings, 'FALLBACK_MANAGER_EMAIL', '')
            if fallback_email and '@' in fallback_email:
                admin_emails.add(fallback_email.strip())

            reg_time_str = timezone.localtime(registered_at).strftime('%d-%m-%Y %H:%M:%S')

            if admin_emails:
                subject = "GHMC Dashboard Registration Request"
                message = (
                    f"Hello Admin,\n\n"
                    f"A new user has requested access to the GHMC Dashboard (Project Soham).\n\n"
                    f"--- Registration Details ---\n"
                    f"Username:      {username}\n"
                    f"Display Name:  {display_name}\n"
                    f"Email:         {email}\n"
                    f"Role:          {role}\n"
                    f"Registered At: {reg_time_str}\n"
                    f"----------------------------\n\n"
                    f"Please log in to the dashboard (User Approvals tab) to Approve or Reject this request."
                )
                send_email_async(subject, message, list(admin_emails))
        except Exception as email_err:
            print(f"Admin notification email error: {email_err}")

            reg_time_str = timezone.localtime(registered_at).strftime('%d-%m-%Y %H:%M:%S')

            if manager_emails:
                subject = "GHMC Dashboard Registration Request"
                message = (
                    f"Hello Manager,\n\n"
                    f"A new user has requested access to the GHMC Dashboard (Project Soham).\n\n"
                    f"--- Registration Details ---\n"
                    f"Username:      {username}\n"
                    f"Display Name:  {display_name}\n"
                    f"Email:         {email}\n"
                    f"Role:          {role}\n"
                    f"Registered At: {reg_time_str}\n"
                    f"----------------------------\n\n"
                    f"Please log in to the dashboard (User Approvals tab) or Django Admin to Approve or Reject this request."
                )
                send_email_async(subject, message, list(manager_emails))
        except Exception as email_err:
            print(f"Manager notification email error: {email_err}")

        return Response({'status': 'success', 'message': 'Registered. Wait for admin approval.'}, status=201)

    except Exception as e:
        return Response({'error': str(e)}, status=500)

# --- 3. MY PROFILE (GET / UPDATE) ---
@api_view(['GET', 'PUT', 'PATCH'])
@permission_classes([IsAuthenticated])
def user_profile(request):
    user = request.user
    profile = getattr(user, 'userprofile', None)

    if request.method == 'GET':
        return Response({
            'username': user.username,
            'email': user.email,
            'role': 'MANAGER' if user.is_superuser else (profile.role if profile else 'ENUMERATOR'),
            'display_name': profile.display_name if profile else user.username,
            'mobile_number': profile.mobile_number if profile else '',
        })

    data = request.data
    new_username = data.get('username', '').strip()
    new_email = data.get('email', '').strip()
    new_password = data.get('password', '').strip()
    new_display_name = data.get('display_name', '').strip()
    new_mobile = data.get('mobile_number', None)

    if new_username and new_username != user.username:
        if User.objects.filter(username=new_username).exclude(pk=user.pk).exists():
            return Response({'error': 'Username already taken.'}, status=400)
        user.username = new_username

    if new_email:
        if not EMAIL_REGEX.match(new_email):
            return Response({'error': 'Please enter a valid email address.'}, status=400)
        user.email = new_email

    if new_password:
        user.set_password(new_password)

    # Validate mobile BEFORE any save so an invalid value doesn't leave partial writes
    if new_mobile is not None:
        clean_mobile = str(new_mobile).replace(' ', '').strip()
        if clean_mobile and not re.match(r'^[6-9]\d{9}$', clean_mobile):
            return Response(
                {'mobile_number': ['Enter a valid 10-digit Indian mobile number starting with 6-9.']},
                status=400
            )
        new_mobile = clean_mobile

    user.save()

    if profile:
        if new_display_name:
            profile.display_name = new_display_name
        if new_mobile is not None:
            profile.mobile_number = new_mobile
        profile.save()

    if new_password:
        Token.objects.filter(user=user).delete()
    token, _ = Token.objects.get_or_create(user=user)

    return Response({
        'status': 'success',
        'token': token.key,
        'message': 'Profile updated successfully.'
    })


# --- 4. Admin: PENDING USER APPROVALS ---
def _is_admin(user):
    return user.is_superuser


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def pending_users(request):
    if not _is_admin(request.user):
        return Response({'error': 'Admin access only.'}, status=403)

    pending = UserProfile.objects.filter(is_approved=False).select_related('user')
    data = [
        {
            'id': p.id,
            'username': p.user.username,
            'email': p.user.email,
            'role': p.role,
            'display_name': p.display_name,
        }
        for p in pending
    ]
    return Response(data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def approve_user(request, profile_id):
    if not _is_admin(request.user):
        return Response({'error': 'Admin access only.'}, status=403)
    try:
        p = UserProfile.objects.select_related('user').get(pk=profile_id)
    except UserProfile.DoesNotExist:
        return Response({'error': 'Not found.'}, status=404)

    p.is_approved = True
    p.save()

    # --- Send Approval Email to Registered User ---
    try:
        if p.user.email and '@' in p.user.email:
            subject = "Project Soham Account Approved"
            message = (
                f"Hello {p.display_name or p.user.username},\n\n"
                f"Your Project Soham account ({p.user.username}) has been APPROVED by the Manager.\n"
                f"You can now log in to the dashboard with your credentials.\n\n"
                f"Role: {p.role}\n\n"
                f"Regards,\nProject Soham Team"
            )
            send_email_async(subject, message, [p.user.email.strip()])
    except Exception as email_err:
        print(f"Approval email error: {email_err}")

    return Response({'status': 'approved', 'username': p.user.username})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def reject_user(request, profile_id):
    if not _is_admin(request.user):
        return Response({'error': 'Admin access only.'}, status=403)
    try:
        p = UserProfile.objects.select_related('user').get(pk=profile_id)
    except UserProfile.DoesNotExist:
        return Response({'error': 'Not found.'}, status=404)

    username = p.user.username
    user_email = (p.user.email or '').strip()
    display_name = p.display_name or username

    # --- Send Rejection Email BEFORE Deleting User ---
    try:
        if user_email and '@' in user_email:
            subject = "Project Soham Registration Update"
            message = (
                f"Hello {display_name},\n\n"
                f"Unfortunately, your registration request for Project Soham ({username}) has been REJECTED by the Manager.\n"
                f"If you believe this is a mistake, please contact your administrator.\n\n"
                f"Regards,\nProject Soham Team"
            )
            send_email_async(subject, message, [user_email])
    except Exception as email_err:
        print(f"Rejection email error: {email_err}")

    p.user.delete()
    return Response({'status': 'rejected', 'username': username})


# --- SYNC VIEW (Optimized for Render Memory) ---
def sync_redcap_data(request):
    redcap_url = getattr(settings, 'REDCAP_API_URL', 'https://ssrchappen.care/redcap/api/')
    redcap_token = getattr(settings, 'REDCAP_API_TOKEN', '')

    if not redcap_url or not redcap_token:
        return JsonResponse({"error": "Missing REDCap credentials in .env"}, status=400)

    data = {
        'token': redcap_token, 'content': 'record', 'action': 'export',
        'format': 'json', 'type': 'flat', 'rawOrLabel': 'raw', 'returnFormat': 'json'
    }

    try:
        response = requests.post(redcap_url, data=data, timeout=120)
        response.raise_for_status()
        records = response.json()
    except Exception as e:
        return JsonResponse({"error": f"REDCap Error: {str(e)}"}, status=500)

    existing_ids = set(KoboSubmission.objects.values_list('kobo_id', flat=True))
    redcap_ids = set(str(rec.get('record_id')).strip() for rec in records if rec.get('record_id'))

    deleted_ids = existing_ids - redcap_ids
    if deleted_ids:
        KoboSubmission.objects.filter(kobo_id__in=deleted_ids).delete()

    new_submissions = []
    updated_submissions = []
    ids_to_update = [str(rec.get('record_id')).strip() for rec in records if
                     str(rec.get('record_id')).strip() in existing_ids]

    existing_objs = {}
    chunk_size = 200
    for i in range(0, len(ids_to_update), chunk_size):
        chunk = ids_to_update[i:i + chunk_size]
        for obj in KoboSubmission.objects.filter(kobo_id__in=chunk):
            existing_objs[obj.kobo_id] = obj

    for rec in records:
        record_id = str(rec.get('record_id')).strip()
        if not record_id: continue

        # ... (Keep your existing parsing logic for x1, x2, lat, lon, etc.) ...
        # [I am skipping the long parsing block here to save space, use your exact existing one]

        x1 = rec.get('x1', '')
        x2 = rec.get('x2', '')
        x3 = rec.get('x3', '')
        x10 = rec.get('x10', '')
        x12 = rec.get('x12', '')
        x13 = rec.get('x13', '')
        x16 = rec.get('x16', '')
        x4 = rec.get('x4', '')

        lat_str = rec.get('x18_latitude')
        lon_str = rec.get('x18_longitude')
        lat, lon = None, None
        if lat_str and lon_str:
            try:
                lat, lon = float(lat_str), float(lon_str)
            except ValueError:
                pass

        date_of_assessment = None
        if x4:
            try:
                date_of_assessment = datetime.strptime(x4, '%d-%m-%Y').date()
            except ValueError:
                try:
                    date_of_assessment = datetime.strptime(x4, '%Y-%m-%d').date()
                except ValueError:
                    pass

        risk_level = rec.get('final_class', '')
        x19_file = rec.get('x19', '')
        x11a_file = rec.get('x11a', '')

        x19_ext = os.path.splitext(x19_file)[1] if x19_file else '.jpg'
        x11a_ext = os.path.splitext(x11a_file)[1] if x11a_file else '.jpg'

        stall_url = f"/media/stall_photos/{record_id}{x19_ext}" if x19_file else None
        license_url = f"/media/license_photos/{record_id}{x11a_ext}" if x11a_file else None

        if record_id in existing_ids:
            obj = existing_objs.get(record_id)
            if obj and obj.raw_data:
                if obj.raw_data.get('x19') != x19_file:
                    for old_file in glob.glob(
                            os.path.join(settings.BASE_DIR, 'media', 'stall_photos', f"{record_id}.*")):
                        try:
                            os.remove(old_file)
                        except Exception:
                            pass
                if obj.raw_data.get('x11a') != x11a_file:
                    for old_file in glob.glob(
                            os.path.join(settings.BASE_DIR, 'media', 'license_photos', f"{record_id}.*")):
                        try:
                            os.remove(old_file)
                        except Exception:
                            pass

        raw_data = rec.copy()
        raw_data['_geolocation'] = [lat, lon]

        if record_id in existing_ids and record_id in existing_objs:
            obj = existing_objs[record_id]
            obj.stall_id = str(x1)
            obj.zonal_officer = str(x3)
            obj.enumerator_id = str(x2)
            obj.shop_name = str(x10)
            obj.owner_name = str(x12)
            obj.owner_mobile = str(x13)
            obj.shop_address = str(x16)
            obj.date_of_assessment = date_of_assessment
            obj.risk_level = str(risk_level)
            obj.latitude = lat
            obj.longitude = lon
            obj.submission_time = timezone.now()
            obj.stall_photo_url = stall_url
            obj.license_photo_url = license_url
            obj.raw_data = raw_data
            updated_submissions.append(obj)
        else:
            obj = KoboSubmission(
                kobo_id=record_id, stall_id=str(x1), zonal_officer=str(x3),
                enumerator_id=str(x2), shop_name=str(x10), owner_name=str(x12),
                owner_mobile=str(x13), shop_address=str(x16),
                date_of_assessment=date_of_assessment, risk_level=str(risk_level),
                latitude=lat, longitude=lon, submission_time=timezone.now(),
                stall_photo_url=stall_url, license_photo_url=license_url, raw_data=raw_data
            )
            new_submissions.append(obj)

    with transaction.atomic():
        if new_submissions: KoboSubmission.objects.bulk_create(new_submissions, batch_size=200)
        if updated_submissions:
            KoboSubmission.objects.bulk_update(
                updated_submissions,
                fields=['stall_id', 'zonal_officer', 'enumerator_id', 'shop_name', 'owner_name', 'owner_mobile',
                        'shop_address', 'date_of_assessment', 'risk_level', 'latitude', 'longitude', 'submission_time',
                        'stall_photo_url', 'license_photo_url', 'raw_data'],
                batch_size=200
            )

    return JsonResponse({"status": "success", "created": len(new_submissions), "updated": len(updated_submissions)},
                        status=200)

# ==========================================
# EXACT FIELD CHOICES FROM REDCAP DATA DICTIONARY
# ==========================================
FIELD_CHOICES = {
    "x2": {"1": "mohdsiraj", "2": "haadi_uddin20", "3": "manish_india", "4": "kaajpash", "5": "nagaraju1234",
           "6": "oyemahira00", "7": "bhavani5566", "8": "rathalavathsanthosh", "9": "mounika_shareindia",
           "10": "priyashareindia", "11": "esther_india", "12": "sirishareindia", "13": "sujithshareindia",
           "14": "azeemuddin", "15": "ranjith123", "16": "sampath06", "17": "sai_ganesh", "18": "bharath13",
           "19": "other"},

    "x3": {"1": "Mohammed Nazeem", "2": "K. Murali Mohan", "3": "V. Kranthi Kumar", "4": "Other"},
    "a1": {"1": "Tier 1: Slaughter site (slaughterhouse, slaughterhouse-attached market, or any stall",
           "2": "Tier 2: Wholesale market or cluster (5+ vendors), or poultry shop doing",
           "3": "Tier 3: Individual retail shop (including retail-only poultry)"},
    "a10": {"1": "Yes (shares a wall/building with a dwelling, or opens onto a residential lane)", "2": "No"},
    "a11": {"1": "School (attached to or inside it)", "2": "Hospital/health facility (attached to or inside it)",
            "3": "Food outlet within 7 m", "4": "None"},
    "a13": {"1": "Livestock/poultry facility", "2": "Veterinary facility", "3": "Transport hub", "4": "None"},
    "a12": {"1": "Open drain", "2": "Standing water", "3": "Closed drain", "4": "None"},
    "a9": {"1": "Yes (5 or more customers at once)", "2": "No"},
    "e9": {"1": "Yes (smooth, non-absorbent, no cracks)", "2": "Partial (minor cracks or absorbent patches)",
           "3": "No (broken, bare earth or absorbent)"},
    "e10": {"1": "Yes", "2": "Partial", "3": "No", "4": "N/A (no walls or partitions)"},
    "e12": {"1": "Adequate", "2": "Partial", "3": "Poor"},
    "e13": {"1": "Adequate (open-air, or open on one full side, or fan/exhaust, or vents/windows)",
            "2": "Not adequate"},
    "h12": {"1": "Yes (heavy or clearly dumped)", "2": "Partial (small traces)", "3": "No"},
    "h3": {"1": "Yes (above the rim or spilling, or waste on floor with no container)", "2": "No"},
    "h2": {"1": "Yes (No, leakage)", "2": "No (Leaking or No container)"},
    "h4": {"1": "Yes", "2": "Partial (some separation, no barrier)", "3": "No (or no separate spot)"},
    "h5": {"1": "Yes (enclosed, fenced or covered)", "2": "Partial", "3": "No (open to public/animals, or no area)"},
    "h6": {"1": "Yes (hard, non-absorbent, washable)", "2": "No (bare soil, absorbent, broken, or no area)"},
    "i3": {"1": "Yes (seen entering or feeding)", "2": "Sometimes (nearby but not entering, or vendor says it happens)",
           "3": "No"},
    "i4": {"1": "Yes (seen entering or feeding)", "2": "Sometimes (nearby but not entering, or vendor says it happens)",
           "3": "No"},
    "m1": {"1": "Hand-hygiene", "2": "avoiding Animal contact", "3": "Safe Food-handling",
           "4": "Reporting / Alert Contact"},
    "m2": {"1": "Yes", "2": "Partial", "3": "No"},
    "a7": {"1": "Slaughtered domesticated animals/products only", "2": "Live domesticated animals only",
           "3": "Live and slaughtered both"},
    "b1": {"1": "Yes", "2": "No"},
    "b7": {"1": "Yes", "2": "No"},
    "b9": {"1": "Yes (separate space/barrier away from sale stock)",
           "2": "Partial (separate cage in the same cage set)", "3": "No"},
    "c1": {"1": "Yes", "2": "No"},
    "c2": {"1": "Yes", "2": "Partial (damaged, but animals can't escape or get hurt)",
           "3": "No (animals can escape or get hurt)"},
    "c3": {"1": "Yes (no faeces, urine or feathers built up)", "2": "Partial (some cages)", "3": "No (Most Cages)"},
    "c4": {
        "1": "Yes (animals can't stand, turn and lie down, or birds can't spread wings, without being pressed together)",
        "2": "No"},
    "c5": {"1": "Yes (every cage/pen)", "2": "Partial (Some)", "3": "No"},
    "c8": {"1": "Yes (placed or covered so droppings can't fall in, and water looks clean)", "2": "Partial", "3": "No"},
    "c6": {"1": "Yes", "2": "No", "3": "N/A (no feed given and animals not held beyond the same day)"},
    "c7": {"1": "Yes", "2": "Partial", "3": "No", "4": "N/A (No feed present)"},
    "c9": {"1": "Yes", "2": "Partial (Some Animals Shaded)", "3": "No"},
    "c10": {"1": "Adequate (open-air, or open on one full side, or fan/exhaust, or vents/windows)",
            "2": "Not adequate"},
    "e1": {"1": "Yes (Physical Barrier)", "2": "Partial (a mark, counter edge or distance, no barrier)", "3": "No"},
    "e2": {"1": "Yes", "2": "Partial (a mark, counter edge or distance, no barrier)",
           "3": "N/A (no slaughter or dressing)", "4": "N/A (no meat present)"},
    "e3": {"1": "Yes (Physical Barrier)", "2": "Partial (a mark, counter edge or distance, no barrier)", "3": "No",
           "4": "N/A (no meat present)"},
    "e4": {"1": "Yes (cages on the walkway, or no barrier, e.g. hens caged in front of shop)",
           "2": "Sometimes (cages at side/inside, but customers enter to choose)",
           "3": "No (behind shutter, door, partition or counter)"},
    "e5": {"1": "Yes", "2": "Sometimes", "3": "No", "4": "N/A (no slaughter or dressing)"},
    "e7": {"1": "Yes", "2": "Restricted (only vendor handles, but within arm's reach)", "3": "No (out of reach)"},
    "e11": {"1": "Yes", "2": "Partial", "3": "No (deep grooves, cracks or damage)",
            "4": "N/A (no counter or cutting surface)"},
    "g5": {"1": "Yes", "2": "No"},
    "g6": {"1": "Yes (no visible blood, tissue or residue)", "2": "No",
           "3": "N/A (no hanging/display structure, e.g. live birds only)"},
    "b4": {"1": "Poultry (chicken, hen, ducks, quail, turkey)", "2": "Goat", "3": "Sheep", "4": "Cattle/buffalo",
           "5": "Pig", "6": "Fish (only if sold with other animals)", "7": "Other"},
    "f1": {"1": "Yes", "2": "No", "3": "Could not determine"},
    "f2": {"1": "Yes", "2": "No"},
    "f3": {"1": "Yes (more than 3 m apart, or a barrier)", "2": "No", "3": "N/A (no cutting)"},
    "f5": {"1": "Contained", "2": "Partly contained", "3": "Uncontrolled"},
    "f6": {"1": "Yes (none reaches sales area)", "2": "Partial (spreads beyond work area, not into sales)", "3": "No",
           "4": "N/A (no defeathering)"},
    "f10": {"1": "Yes (all on hooks/rail or raised table/tray)", "2": "No (any on the floor or ground)",
            "3": "N/A (no carcass)"},
    "f11": {"1": "Yes (covered, behind glass/mesh, or under cloth/curtain)", "2": "Partial (some covered)",
            "3": "No (flies on meat, or open to birds, dogs or rodents)", "4": "N/A (no carcass)"},
    "f12": {"1": "Yes", "2": "Partial", "3": "No", "4": "N/A (none present)"},
    "f15": {"1": "Yes", "2": "Partial (wet patches reach the barricade)",
            "3": "No (water crosses and wets customer side)", "4": "N/A (no slaughter or cutting)"},
    "g2": {"1": "Yes (tap runs, or container holds water)", "2": "No"},
    "g3": {"1": "Available", "2": "Partial (container empty, or vendor says not always there)", "3": "Absent"},
    "g10": {"1": "Yes", "2": "Partial", "3": "No", "4": "N/A(no drain)"},
    "i2": {"1": "None", "2": "Some (a few insects)", "3": "Heavy (clusters on meat, waste, blood or drains)"},
    "i7": {"1": "Yes", "2": "No(seen exposed)"},
    "k3": {"1": "Yes", "2": "Partial", "3": "No", "4": "None"},
    "k4": {"1": "Yes", "2": "Partial", "3": "No"},
    "k5": {"1": "Protected", "2": "Partial", "3": "Exposed"},
    "k6": {"1": "Functional (running and cold, or ice around meat)",
           "2": "Marginal (running but not cold, mostly melted ice, or door not sealing)",
           "3": "Absent or not working"},
    "j3": {"1": "Appropriate (clean apron/clothing)", "2": "Inconsistent (some workers, or soiled)", "3": "Not used"},
    "j4": {"1": "Appropriate", "2": "Inconsistent", "3": "Not used (open sandals or barefoot in wet area)"},
    "j5": {"1": "Appropriate", "2": "Inconsistent", "3": "Not used"},
    "j6": {"1": "Yes", "2": "No"},
    "j7": {"1": "Yes (securely covered)", "2": "No"},
    "x11": {"1": "Valid and shown", "2": "Expired/not renewed, shown", "3": "Not shown, or none"},
    "a8": {"1": "Slaughter/killing", "2": "Live holding only", "3": "Carcass cutting only", "4": "Other (specify)"},
    "b2": {"1": "Poultry (chicken, hen, ducks, quail, turkey)", "2": "Goat", "3": "Sheep", "4": "Cattle/buffalo",
           "5": "Pig", "6": "Fish (only if sold with other animals)", "7": "Others (specify)"},
    "b3": {"1": "Yes", "2": "No"},
    "b5": {"1": "Yes", "2": "Partial", "3": "No"},
    "b8": {"1": "None", "2": "Yes, vendor says heat or transport stress", "3": "Yes, other cause or unknown"},
    "c12": {"1": "Yes", "2": "No"},
    "d5": {"1": "Yes (bill, challan, slip or notebook entry seen, with arrival date and source)",
           "2": "Partial (informal notes only, or date without source)", "3": "No"},
    "e6": {"1": "No", "2": "Sometimes", "3": "Yes"},
    "e8": {"1": "Yes (none seen, and a sign/rule exists)",
           "2": "Sometimes (rule exists but behaviour seen, or none seen but no rule)",
           "3": "No (behaviour seen and no rule)", "4": "N/A (no live animals and no slaughter)"},
    "f4": {"1": "Contained", "2": "Partly contained", "3": "Uncontrolled"},
    "f7": {"1": "Yes", "2": "No", "3": "N/A (no slaughter or cutting)"},
    "f8": {"1": "Yes", "2": "Sometimes", "3": "No", "4": "N/A (no slaughter or cutting)"},
    "f9": {"1": "After every animal or batch", "2": "Twice daily", "3": "Once daily", "4": "Less than once daily"},
    "f13": {"1": "Yes (separate container, not sold)", "2": "Partial (set aside but within reach of edible stock)",
            "3": "No (mixed in, or none set aside)", "4": "N/A (none present)"},
    "g1": {"1": "Yes (fixed tap/water point with basin or drained area, within 5 m)",
           "2": "Partial (improvised: bucket/jug/drum, no tap or drain, or tap used for other purposes)",
           "3": "No (nothing within 5 m)"},
    "g7": {"1": "Yes (same tool on both sides, or no separate tools)", "2": "No (separate or marked tools)"},
    "g11": {"1": "Yes (into a drain or sump)", "2": "Partial", "3": "No (onto floor, street or open soil)"},
    "h1": {"1": "Yes (every container covered)", "2": "No (any open, or no container)"},
    "h10": {"1": "Yes", "2": "No"},
    "h11": {"1": "Yes (worker can describe/show steps, and materials are at hand)",
            "2": "Partial (only one of the two)", "3": "No"},
    "i1": {"1": "None", "2": "Some (old droppings, gnaw marks or nests)",
           "3": "Active (live rodents or fresh droppings)"},
    "i6": {"1": "Yes", "2": "Partial", "3": "No", "4": "N/A (none kept)"},
    "i6a": {"1": "Red", "2": "Yellow", "3": "Green"},
    "j1": {"1": "After handling animals or raw meat", "2": "After waste handling", "3": "Before eating"},
    "j2": {"1": "After handling animals or raw meat", "2": "Appropriate", "3": "Inconsistent"},
    "j8": {"1": "Yes (kit seen and reachable)", "2": "No"},
    "j13": {"1": "Yes (seen, valid within 6 months)", "2": "No"},
    "l6": {"1": "Yes (seen, valid within 6 months)", "2": "No"},
    "k1": {"1": "Stored in fridge or ice", "2": "Discarded", "3": "Stored without fridge or ice",
           "4": "Other (specify)"},
    "k2": {"1": "Yes", "2": "No"},
    "k7": {"1": "At or below 4 °C", "2": "Above 4 °C", "3": "Cannot verify"},
    "a2": {"1": "All Days", "2": "Monday", "3": "Tuesday", "4": "Wednesday", "5": "Thursday", "6": "Friday",
           "7": "Saturday", "8": "Sunday"},
    "a4": {"1": "04:00 to 06:00", "2": "06:00 to 12:00", "3": "12:00 to 18:00", "4": "18:00 to 22:00"},
    "a5": {"1": "Yes", "2": "No"},
    "a6": {"1": "Yes", "2": "No"},
    "a6a": {"1": "January", "2": "February", "3": "March", "4": "April", "5": "May", "6": "June", "7": "july",
            "8": "August", "9": "September", "10": "October", "11": "November", "12": "December"},
    "d1": {"1": "1", "2": "2 to 3", "3": "4 or more", "4": "Unknown"},
    "d2": {"1": "Animal market (owner buys live)", "2": "Approved slaughterhouse (carcass brought in)",
           "3": "Trader/agent", "4": "Directly from farm", "5": "Own slaughter", "6": "Other (specify)"},
    "d4": {"1": "Yes", "2": "No", "3": "Unknown"},
    "b6": {"1": "Yes", "2": "No", "3": "Unknown"},
    "c11": {"1": "Same day, not overnight", "2": "1 to 2 nights", "3": "3 or more nights"},
    "b10": {"1": "Yes", "2": "Sometimes", "3": "No"},
    "b11": {"1": "Rendering, incineration or deep burial", "2": "Municipal/GHMC waste collection",
            "3": "Open dumping, drain, open burning, or sold/given away"},
    "f14": {"1": "Rendering, incineration or deep burial", "2": "Municipal/GHMC waste collection",
            "3": "Open dumping, drain, open burning, or sold/given away"},
    "g4": {"1": "Twice or more daily", "2": "Once daily", "3": "Less than once daily"},
    "g8": {"1": "Yes", "2": "No"},
    "g9": {"1": "Yes", "2": "No", "3": "N/A (no disinfectant used)"},
    "h7": {"1": "Twice or more daily", "2": "Once daily", "3": "Every alternate day or less often, or irregularly"},
    "h8": {"1": "Yes (GHMC vehicle/sanitation worker, or licensed contractor)", "2": "No", "3": "Unknown"},
    "h9": {"1": "Twice or more daily", "2": "Once daily", "3": "Every alternate day or less often, or irregularly",
           "4": "N/A (bin goes straight to vehicle)"},
    "h13": {"1": "GHMC sanitation", "2": "Private contractor", "3": "Market association/RWA", "4": "Other (specify)"},
    "i5": {"1": "Yes", "2": "No"},
    "j9": {"1": "Clear (washes with soap and water, covers wound, seeks care or reports)", "2": "Vague", "3": "None"},
    "j10": {"1": "Yes (attended training, or can name a disease and how it spreads)",
            "2": "Partial (heard of it, cannot explain)", "3": "No"},
    "j11": {"1": "Yes", "2": "Only when seriously ill", "3": "No"},
    "j12": {"1": "Proxy worker or shop closed", "2": "Works regardless"},
    "l3": {"1": "Specific", "2": "Vague", "3": "None"},
    "l1": {"1": "Clear action and named contact", "2": "Only one of the two", "3": "Neither"},
    "l2": {"1": "No", "2": "Unknown", "3": "Yes"},
    "l4": {"1": "Yes (all fields)", "2": "Partial (some fields)", "3": "No", "4": "N/A (no incidents)"}
}

MODEL_FIELD_MAP = {
    'x1': 'stall_id', 'x2': 'enumerator_id', 'x3': 'zonal_officer', 'x4': 'date_of_assessment',
    'x10': 'shop_name', 'x12': 'owner_name', 'x13': 'owner_mobile', 'x16': 'shop_address',
    'x18_latitude': 'latitude', 'x18_longitude': 'longitude', 'final_class': 'risk_level',
}

COLUMN_ORDER = [
    "record_id", "x1", "x2", "x2a", "x3", "x3a", "x4", "x5", "x6", "x7", "x8", "x9", "x10", "x12", "x13",
    "x13_mobile_no", "x14", "x15", "x15_mobile_no", "x16", "x17", "x18_latitude", "x18_longitude", "x19", "x20",
    "a1", "a10", "a11", "a13", "a12", "a9", "e9", "e10", "e12", "e13", "h12", "h3", "h2", "h4", "h5", "h6", "i3", "i4",
    "m1", "m2", "a7", "b1", "b7", "b9", "c1", "c2", "c3", "c4", "c5", "c8", "c6", "c7", "c9", "c10", "e1", "e2", "e3",
    "e4", "e5", "e7", "e11", "g5", "g6", "b4", "b4a", "f1", "f2", "f3", "f5", "f6", "f10", "f11", "f12", "f15", "g2",
    "g3", "g10", "i2", "i7", "k3", "k4", "k5", "k6", "j3", "j4", "j5", "j6", "j7", "observe_remarks", "x11", "x11a",
    "x11b", "a8", "a8a", "b2", "b2a", "b3", "b5", "b8", "c12", "d5", "e6", "e8", "f4", "f7", "f8", "f9", "f9a", "f13",
    "g1", "g7", "g11", "h1", "h10", "h11", "i1", "i6", "i6a", "j1", "j2", "j8", "j13", "l6", "k1", "k1a", "k2", "k7",
    "ask_observe_remarks", "a2", "a3", "a4", "a5", "a6", "a6a", "d1", "d2", "d2a", "d3", "d4", "b6", "c11", "b10",
    "b11", "f14", "g4", "g4a", "g8", "g9", "h7", "h8", "h9", "h13", "h13a", "i5", "j9", "j10", "j11", "j12", "l3",
    "l3a", "l1", "l1a", "l2", "l2a", "l4", "l5", "m3", "final_remarks",
    "assessment_end_time", "score_a10", "score_a11", "score_a12", "score_a9", "score_e9", "score_e10", "score_e12",
    "score_e13", "score_h12", "score_h3", "score_h2", "score_h4", "score_h5", "score_h6", "score_i3", "score_i4",
    "score_b1", "score_b7", "score_b9", "score_c1", "score_c2", "score_c3", "score_c4", "score_c5", "score_c8",
    "score_c6", "score_c7", "score_c9", "score_c10", "score_e1", "score_e2", "score_e3", "score_e4", "score_e5",
    "score_e7", "score_e11", "score_g5", "score_g6", "score_b4", "score_f2", "score_f3", "score_f5", "score_f6",
    "score_f10", "score_f11", "score_f12", "score_f15", "score_g2", "score_g3", "score_g10", "score_i2", "score_i7",
    "score_k3", "score_k4", "score_k5", "score_k6", "score_j3", "score_j4", "score_j5", "score_j6", "score_j7",
    "score_x11", "score_a8", "score_b2", "score_b5", "score_b8", "score_c12", "score_d5", "score_e6", "score_e8",
    "score_f4", "score_f7", "score_f8", "score_f9", "score_f13", "score_g1", "score_g7", "score_g11", "score_h1",
    "score_h10", "score_h11", "score_i1", "score_i6", "score_j1", "score_j2", "score_j8", "score_j13", "score_l6",
    "score_k1", "score_k2", "score_k7", "score_a5", "score_d1", "score_b6", "score_c11", "score_b10", "score_b11",
    "score_f14", "score_g4", "score_g8", "score_g9", "score_h7", "score_h8", "score_h9", "score_i5", "score_j9",
    "score_j10", "score_j11", "score_j12", "score_l3", "score_l1", "score_l2", "score_l4",
    "pts_a", "max_a", "pct_a", "pts_b", "max_b", "pct_b", "pts_c", "max_c", "pct_c", "pts_d", "max_d", "pct_d", "pts_e",
    "max_e", "pct_e", "pts_f", "max_f", "pct_f", "pts_g", "max_g", "pct_g", "pts_h", "max_h", "pct_h", "pts_i", "max_i",
    "pct_i", "pts_j", "max_j", "pct_j", "pts_k", "max_k", "pct_k", "pts_l", "max_l", "pct_l", "risk_level_a",
    "risk_level_b", "risk_level_c", "risk_level_d", "risk_level_e", "risk_level_f", "risk_level_g", "risk_level_h",
    "risk_level_i", "risk_level_j", "risk_level_k", "risk_level_l", "wri", "overall_pct", "rf1", "rf2", "rf3", "rf4",
    "rf5", "rf6", "rf7", "rf8", "rf9", "rf10", "rf11", "rf12", "rf13", "rf14", "flag_count", "base_class", "class_step",
    "final_class", "action_priority"
]

FIELD_LABELS = {
    "record_id": "Record ID", "x1": "1. Stall ID", "x2": "2. Enumerator ID", "x2a": "2.a. Other Enumerator",
    "x3": "3. Zonal officer", "x3a": "3.a. Other Zonal Officer", "x4": "4. Date of assessment", "x5": "5. Start time",
    "x6": "5. GHMC zone", "x7": "5. Circle", "x8": "5. Ward number", "x9": "5. Market / locality",
    "x10": "6. Site / shop name", "x12": "7. Owner name", "x13": "8. Owner contact",
    "x13_mobile_no": "8.a Mobile Error", "x14": "9. Respondent name", "x15": "10. Respondent contact",
    "x15_mobile_no": "10.a Mobile Error", "x16": "11. Shop address", "x17": "12. Shop area",
    "x18_latitude": "13. GPS Latitude", "x18_longitude": "13. GPS Longitude", "x19": "14. Stall photograph",
    "x20": "15. Total employees",
    "a1": "16. Type of site", "a10": "17. Residential area", "a11": "18. Attached to school/hospital",
    "a13": "19. Livestock/vet nearby", "a12": "20. Drain/standing water", "a9": "21. Stall crowded",
    "e9": "22. Floors intact", "e10": "23. Walls intact", "e12": "24. Lighting adequate",
    "e13": "25. Ventilation adequate", "h12": "26. Visible animal waste", "h3": "27. Waste overflowing",
    "h2": "28. Waste leak-proof", "h4": "29. Waste storage separated", "h5": "30. Waste storage secured",
    "h6": "31. Waste storage cleanable", "i3": "32. Feral birds", "i4": "33. Stray dogs/cats",
    "m1": "34. Messages displayed", "m2": "35. Messages understandable", "a7": "36. Goods sold",
    "b1": "37. Live animals present", "b7": "38. Signs of illness", "b9": "39. Isolation area",
    "c1": "40. Different species same cage", "c2": "41. Cages intact", "c3": "42. Cages clean",
    "c4": "43. Holding area crowded", "c5": "44. Drinking water reachable", "c8": "45. Drinking water protected",
    "c6": "46. Feed accessible", "c7": "47. Feed protected", "c9": "48. Protected from sun",
    "c10": "49. Ventilation in holding", "e1": "50. Clean/dirty zones separated",
    "e2": "51. Live-animal holding separated", "e3": "52. Live animals physically separated",
    "e4": "53. Customers pass through holding", "e5": "54. Customers pass through slaughter",
    "e7": "55. Customers touch/feed", "e11": "56. Counters intact", "g5": "57. Waste/blood on counter",
    "g6": "58. Hanging structure clean", "b4": "59. Slaughtered species", "b4a": "59.a. Other species",
    "f1": "60. Secret observation slaughter", "f2": "61. Slaughter restricted", "f3": "62. Cutting separated",
    "f5": "63. Viscera contained", "f6": "64. Defeathering avoids contamination",
    "f10": "65. Carcasses protected from floor", "f11": "66. Carcasses protected from pests",
    "f12": "67. Meat protected", "f15": "68. Water kept from clean side", "g2": "69. Wash station functional",
    "g3": "70. Soap available", "g10": "71. Drains free", "i2": "72. Flies/cockroaches present",
    "i7": "73. Dead pests removed", "k3": "74. Fridge surfaces clean", "k4": "75. Utensils clean",
    "k5": "76. Meat in fridge covered", "k6": "77. Refrigeration functional", "j3": "78. Apron used",
    "j4": "79. Closed footwear used", "j5": "80. Face mask used", "j6": "81. Open wounds visible",
    "j7": "82. Wounds covered", "observe_remarks": "Observation - Notes", "x11": "83. GHMC TIN",
    "x11a": "83.a. Upload Picture of GHMC TIN", "x11b": "83.b. GHMC TIN Number", "a8": "84. Animal-related activities",
    "a8a": "84.a. Other activity", "b2": "85. Live species present", "b2a": "85.a. Other species",
    "b3": "86. Meat/carcass present", "b5": "87. GHMC inspection stamp", "b8": "88. Dead/injured animals seen",
    "c12": "89. Movement one way", "d5": "90. Date of arrival recorded", "e6": "91. Waste route crosses",
    "e8": "92. Eating/smoking restricted", "f4": "93. Blood contained", "f7": "94. Clean/dirty tools separate",
    "f8": "95. Knives cleaned", "f9": "96. Table cleaning frequency", "f9a": "96.a. Other cleaning",
    "f13": "97. Abnormal materials kept apart", "g1": "98. Wash station present", "g7": "99. Same brooms used",
    "g11": "100. Wastewater contained", "h1": "101. Waste containers covered", "h10": "102. Open burning",
    "h11": "103. Spill handling knowledge", "i1": "104. Rodent evidence", "i6": "105. Pesticides labelled",
    "i6a": "105.a. Colour code", "j1": "106. Handwashing moments", "j2": "107. Gloves used",
    "j8": "108. First aid available", "j13": "109. Medical certificate", "l6": "110. Vaccinated against zoonoses",
    "k1": "111. Unsold meat storage", "k1a": "111.a. Other storage", "k2": "112. Raw products separated",
    "k7": "113. Fridge temperature", "ask_observe_remarks": "Ask & Observation - Notes", "a2": "114. Days of operation",
    "a3": "115. Operating hours", "a4": "116. Busiest periods", "a5": "117. Trading overnight",
    "a6": "118. Activity increase seasons", "a6a": "119. Peak months", "d1": "120. Distinct suppliers",
    "d2": "121. Source of animals/meat", "d2a": "121.a. Other source", "d3": "122. Source location",
    "d4": "123. Intermediary involved", "b6": "124. Animals mixed", "c11": "125. Unsold animals kept duration",
    "b10": "126. Dead on arrival kept out", "b11": "127. Carcass disposal", "f14": "128. Condemned disposal",
    "g4": "129. Floor cleaning frequency", "g4a": "129.a. Other answer", "g8": "130. Disinfectant used",
    "g9": "131. Blood removed before disinfectant", "h7": "132. Dustbin emptied", "h8": "133. Authorised waste removal",
    "h9": "134. Municipal collector frequency", "h13": "135. Agency responsible", "h13a": "135.a. Other agency",
    "i5": "136. Pest control", "j9": "137. Action after cut/bite", "j10": "138. Aware of zoonoses",
    "j11": "139. Report when ill", "j12": "140. Shop managed if sick", "l3": "141. Whom to call",
    "l3a": "142. Specific contact", "l1": "143. Action if animals sick", "l1a": "144. Action and contact",
    "l2": "145. Unexplained deaths", "l2a": "145.a. Species and date", "l4": "146. Records of illness",
    "l5": "147. Veterinary in-charge", "m3": "148. Market association", "final_remarks": "Final - Notes",
    "wri": "WRI Score", "overall_pct": "Overall %", "base_class": "Base Class", "final_class": "Final Class",
    "action_priority": "Action Priority"
}


# ==========================================
# HELPER FUNCTIONS
# ==========================================
def ray_casting(lon, lat, poly_coords):
    inside = False
    n = len(poly_coords)
    j = n - 1
    for i in range(n):
        xi, yi = poly_coords[i]
        xj, yj = poly_coords[j]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi):
            inside = not inside
        j = i
    return inside



def _send_brevo_sync(subject, message, recipient_list):
    """Send email synchronously via Brevo (no thread)."""
    api_key = os.environ.get('BREVO_API_KEY', '')
    sender_email = os.environ.get('BREVO_SENDER_EMAIL', 'projectsoham2026@gmail.com')
    sender_name = os.environ.get('BREVO_SENDER_NAME', 'GHMC Dashboard')
    if not api_key or not recipient_list:
        print("[EMAIL] Missing BREVO_API_KEY or recipients")
        return
    url = "https://api.brevo.com/v3/smtp/email"
    headers = {
        "accept": "application/json",
        "content-type": "application/json",
        "api-key": api_key,
    }
    for recipient in recipient_list:
        try:
            res = requests.post(
                url,
                json={
                    "sender": {"name": sender_name, "email": sender_email},
                    "to": [{"email": recipient}],
                    "subject": subject,
                    "textContent": message,
                },
                headers=headers,
                timeout=10,
            )
            print(f"[EMAIL] Brevo response {res.status_code}: {res.text[:200]}")
        except Exception as e:
            print(f"[EMAIL] Brevo request failed: {e}")


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def send_sync_notifications(request):
    try:
        # Permission check
        if not request.user.is_superuser and getattr(
            getattr(request.user, 'userprofile', None), 'role', ''
        ) != 'MANAGER':
            return Response({'error': 'Manager or Admin access only.'}, status=403)

        BATCH_SIZE = 5
        unnotified = list(
            KoboSubmission.objects.filter(notified=False).order_by('id')[:BATCH_SIZE]
        )

        sent_count = 0
        skipped_count = 0

        # Load geojson once
        geojson_paths = [
            os.path.join(settings.BASE_DIR, 'media', 'ghmc-wards.geojson'),
            os.path.join(settings.BASE_DIR, 'ghmc-wards.geojson'),
            os.path.join(settings.BASE_DIR, 'ghmc-frontend', 'public', 'ghmc-wards.geojson'),
        ]
        wards_data = None
        for path in geojson_paths:
            if os.path.exists(path):
                with open(path, 'r', encoding='utf-8') as f:
                    wards_data = json.load(f)
                break

        all_targets = list(TargetShop.objects.all())

        for sub in unnotified:
            x2 = str(sub.enumerator_id or '').strip()
            x3 = str(sub.zonal_officer or '').strip()
            enumerator_name = ENUMERATOR_CODES_INV.get(x2, '')
            supervisor_name = ZONAL_OFFICER_CODES_INV.get(x3, '')

            # Resolve zone/ward/circle
            zone, ward, circle = "N/A", "N/A", "N/A"
            raw = sub.raw_data or {}
            try:
                lat = sub.latitude or (float(raw.get('x18_latitude')) if raw.get('x18_latitude') else None)
                lon = sub.longitude or (float(raw.get('x18_longitude')) if raw.get('x18_longitude') else None)
                if lat and lon and wards_data:
                    z, w, c = get_admin_details_py(lat, lon, wards_data)
                    if z and z != "N/A":
                        zone, ward, circle = z, w, c
                if zone == "N/A":
                    z = raw.get('x6') or raw.get('X6')
                    w = raw.get('x8') or raw.get('X8')
                    c = raw.get('x7') or raw.get('X7')
                    if z or w or c:
                        zone, ward, circle = z or "N/A", w or "N/A", c or "N/A"
                if zone == "N/A" and sub.shop_name:
                    s_name = sub.shop_name.lower().strip()
                    for t in all_targets:
                        t_name = (t.shop_name or "").lower().strip()
                        if t_name and s_name and (t_name in s_name or s_name in t_name):
                            zone = t.zone or "N/A"
                            circle = t.circle or "N/A"
                            ward = t.ward_name or t.ward_no or "N/A"
                            break
                if zone == "Airport":
                    zone = "Shamshabad"
            except Exception:
                pass

            email_recipients = set()

            if enumerator_name:
                enumerator_profiles = UserProfile.objects.filter(
                    display_name__iexact=enumerator_name
                ).select_related('user')
                if not enumerator_profiles.exists():
                    enumerator_profiles = UserProfile.objects.filter(
                        user__username__iexact=enumerator_name
                    ).select_related('user')
                for prof in enumerator_profiles:
                    if prof and prof.user.email and '@' in prof.user.email:
                        email_recipients.add(prof.user.email.strip())

            if supervisor_name:
                first_word = supervisor_name.split()[0]
                supervisor_profiles = UserProfile.objects.filter(
                    display_name__iexact=supervisor_name
                ).select_related('user')
                if not supervisor_profiles.exists():
                    supervisor_profiles = UserProfile.objects.filter(
                        display_name__icontains=first_word
                    ).select_related('user')
                for prof in supervisor_profiles:
                    if prof and prof.user.email and '@' in prof.user.email:
                        email_recipients.add(prof.user.email.strip())

            if not email_recipients:
                print(f"[DEBUG SKIP] record={sub.kobo_id} enum='{enumerator_name}' sup='{supervisor_name}'")
                skipped_count += 1
                continue

            if sub.submission_time:
                synced_at_str = timezone.localtime(sub.submission_time).strftime('%d-%m-%Y %H:%M:%S')
            else:
                synced_at_str = "N/A"

            subject = f"GHMC Wet Market Survey – Record Synced – {enumerator_name or 'N/A'}"
            body = (
                f"GHMC Wet Market Survey – Record Synced\n\n"
                f"Record ID:      {sub.kobo_id}\n"
                f"Stall ID:       {sub.stall_id or 'N/A'}\n"
                f"Shop Name:      {sub.shop_name or 'N/A'}\n"
                f"Owner Mobile:   {sub.owner_mobile or 'N/A'}\n"
                f"Enumerator:     {enumerator_name or 'N/A'}\n"
                f"Supervisor:     {supervisor_name or 'N/A'}\n"
                f"Zone:           {zone}\n"
                f"Circle:         {circle}\n"
                f"Ward:           {ward}\n"
                f"Synced At:      {synced_at_str}\n"
            )

            print(f"[DEBUG SEND] record={sub.kobo_id} recipients={list(email_recipients)}")
            _send_brevo_sync(subject, body, list(email_recipients))
            sub.notified = True
            sub.save(update_fields=['notified'])
            sent_count += 1

        remaining = KoboSubmission.objects.filter(notified=False).count()

        return Response({
            'status': 'success',
            'emails_sent_for_records': sent_count,
            'skipped_no_email': skipped_count,
            'remaining': remaining,
            'batch_size': BATCH_SIZE,
        }, status=200)

    except Exception as e:
        import traceback
        traceback.print_exc()
        return Response({
            'status': 'error',
            'error': str(e),
        }, status=500)


def get_admin_details_py(lat, lon, wards_data):
    if not lat or not lon or not wards_data or 'features' not in wards_data:
        return "N/A", "N/A", "N/A"

    for feature in wards_data['features']:
        geom = feature.get('geometry', {})
        if not geom: continue
        coords = geom.get('coordinates', [])
        is_inside = False
        if geom.get('type') == 'Polygon':
            if ray_casting(lon, lat, coords[0]): is_inside = True
        elif geom.get('type') == 'MultiPolygon':
            for poly in coords:
                if ray_casting(lon, lat, poly[0]):
                    is_inside = True
                    break

        if is_inside:
            props = feature.get('properties', {})
            desc = props.get('Description', '')

            def get_val(key):
                match = re.search(f'<td[^>]*>\\s*{key}\\s*<\\/td>\\s*<td[^>]*>\\s*([^<]+)\\s*<\\/td>', desc,
                                  re.IGNORECASE)
                return match.group(1).strip() if match else None

            ward = props.get('Ward_Name') or get_val('Ward_Name') or props.get('Name') or "N/A"
            circle = get_val('Circle_Nam') or get_val('Circle_Name') or props.get('Circle_Name') or "N/A"
            zone = get_val('Zone_Name') or get_val('Zone') or props.get('Zone_Name') or "N/A"
            return zone, ward, circle
    return "N/A", "N/A", "N/A"


def get_field_value(raw_data, key):
    if not raw_data: return ""
    val = raw_data.get(key)
    if val is not None and str(val).strip() != "": return val

    checkbox_vals = []
    for i in range(1, 20):
        ckey = f"{key}___{i}"
        if ckey in raw_data and str(raw_data[ckey]) in ['1', 'True', 'true', 'Yes']:
            checkbox_vals.append(str(i))
    if checkbox_vals: return " ".join(checkbox_vals)

    val = raw_data.get(key.upper())
    if val is not None and str(val).strip() != "": return val
    return ""


def get_readable_value(key, value):
    if value is None or str(value).strip() == '':
        return ''
    if isinstance(value, (datetime, date)):
        return value.strftime('%Y-%m-%d')
    str_val = str(value).strip()

    if key in FIELD_CHOICES:
        choice_dict = FIELD_CHOICES[key]
        parts = re.split(r'[ ,]+', str_val)
        valid_parts = [p for p in parts if p]
        translated = [choice_dict.get(p, p) for p in valid_parts]
        return ", ".join(translated)

    return str_val


def update_target_shops_status():
    kobo_shops = KoboSubmission.objects.exclude(shop_name__isnull=True).values_list('shop_name', flat=True)
    kobo_shops_lower = set(str(s).strip().lower() for s in kobo_shops)
    updated_targets = []
    for target in TargetShop.objects.all():
        is_completed = target.shop_name.strip().lower() in kobo_shops_lower
        if target.is_completed != is_completed:
            target.is_completed = is_completed
            updated_targets.append(target)
    if updated_targets:
        TargetShop.objects.bulk_update(updated_targets, ['is_completed'])


# ==========================================
# API & SYNC VIEWS
# ==========================================


def download_redcap_images(request):
    redcap_url = getattr(settings, 'REDCAP_API_URL')
    redcap_token = getattr(settings, 'REDCAP_API_TOKEN')

    stall_dir = os.path.join(settings.BASE_DIR, 'media', 'stall_photos')
    license_dir = os.path.join(settings.BASE_DIR, 'media', 'license_photos')
    os.makedirs(stall_dir, exist_ok=True)
    os.makedirs(license_dir, exist_ok=True)

    submissions = KoboSubmission.objects.all()
    downloaded = 0

    for sub in submissions:
        record_id = sub.kobo_id
        raw = sub.raw_data or {}

        x19_file = raw.get('x19')
        if x19_file:
            ext = os.path.splitext(x19_file)[1] if x19_file else '.jpg'
            if not ext: ext = '.jpg'
            target_path = os.path.join(stall_dir, f"{record_id}{ext}")

            if not os.path.exists(target_path):
                data = {'token': redcap_token, 'content': 'file', 'action': 'export', 'record': record_id,
                        'field': 'x19', 'returnFormat': 'json'}
                res = requests.post(redcap_url, data=data)
                if res.status_code == 200 and res.headers.get('Content-Type', '').startswith('image'):
                    with open(target_path, 'wb') as f: f.write(res.content)
                    downloaded += 1

        x11a_file = raw.get('x11a')
        if x11a_file:
            ext = os.path.splitext(x11a_file)[1] if x11a_file else '.jpg'
            if not ext: ext = '.jpg'
            target_path = os.path.join(license_dir, f"{record_id}{ext}")

            if not os.path.exists(target_path):
                data = {'token': redcap_token, 'content': 'file', 'action': 'export', 'record': record_id,
                        'field': 'x11a', 'returnFormat': 'json'}
                res = requests.post(redcap_url, data=data)
                if res.status_code == 200 and res.headers.get('Content-Type', '').startswith('image'):
                    with open(target_path, 'wb') as f: f.write(res.content)
                    downloaded += 1

    return JsonResponse({"status": "success", "message": f"Downloaded {downloaded} images from REDCap"})


def fetch_image_bytes(kobo_id, field_name):
    folder = 'stall_photos' if field_name == 'x19' else 'license_photos'
    media_dir = os.path.join(settings.BASE_DIR, 'media', folder)

    if os.path.exists(media_dir):
        for f in os.listdir(media_dir):
            if f.startswith(f"{kobo_id}."):
                with open(os.path.join(media_dir, f), 'rb') as fh:
                    return fh.read()

    redcap_url = getattr(settings, 'REDCAP_API_URL', 'https://ssrchappen.care/redcap/api/')
    redcap_token = getattr(settings, 'REDCAP_API_TOKEN', '')
    data = {'token': redcap_token, 'content': 'file', 'action': 'export', 'record': kobo_id, 'field': field_name}
    try:
        res = requests.post(redcap_url, data=data, timeout=15)
        if res.status_code == 200 and 'application/json' not in res.headers.get('Content-Type', ''):
            os.makedirs(media_dir, exist_ok=True)
            with open(os.path.join(media_dir, f"{kobo_id}.jpg"), 'wb') as f:
                f.write(res.content)
            return res.content
    except:
        pass
    return None


@csrf_exempt
def export_full_excel(request):
    record_ids = None
    filename = "GHMC Wet Market Survey.xlsx"

    if request.method == 'POST':
        try:
            payload = json.loads(request.body)
            record_ids = payload.get('record_ids')
            filename = payload.get('filename', filename)
        except Exception as e:
            return HttpResponse(f"Error parsing payload: {e}", status=400)

    # Fetch submissions safely (role-filtered)
    try:
        user = request.user
        profile = getattr(user, 'userprofile', None)

        if user.is_authenticated:
            if user.is_superuser or (profile and profile.role == 'MANAGER'):
                base_qs = KoboSubmission.objects.all()
            elif profile and profile.role == 'SUPERVISOR' and profile.display_name:
                code = ZONAL_OFFICER_CODES.get(profile.display_name, profile.display_name)
                base_qs = KoboSubmission.objects.filter(zonal_officer=code)
            elif profile and profile.role == 'ENUMERATOR' and profile.display_name:
                code = ENUMERATOR_CODES.get(profile.display_name, profile.display_name)
                base_qs = KoboSubmission.objects.filter(enumerator_id=code)
            else:
                base_qs = KoboSubmission.objects.none()
        else:
            base_qs = KoboSubmission.objects.all()

        if record_ids:
            submissions = []
            chunk_size = 500
            for i in range(0, len(record_ids), chunk_size):
                chunk = record_ids[i:i + chunk_size]
                records = base_qs.filter(kobo_id__in=chunk)
                record_dict = {str(r.kobo_id): r for r in records}
                submissions.extend([record_dict[str(rid)] for rid in chunk if str(rid) in record_dict])
        else:
            submissions = list(base_qs)

        target_shops = list(TargetShop.objects.all())
    except Exception as e:
        return HttpResponse(f"Database Error: {e}", status=500)

    # Load GeoJSON
    geojson_paths = [os.path.join(settings.BASE_DIR, 'media', 'ghmc-wards.geojson'),
                     os.path.join(settings.BASE_DIR, 'ghmc-wards.geojson'),
                     os.path.join(settings.BASE_DIR, 'ghmc-frontend', 'public', 'ghmc-wards.geojson')]
    wards_data = None
    for path in geojson_paths:
        if os.path.exists(path):
            with open(path, 'r', encoding='utf-8') as f:
                wards_data = json.load(f)
            break

    # --- STREAMING EXCEL GENERATION ---
    try:
        wb = Workbook(write_only=True)
        ws = wb.create_sheet(title='Full Data')

        # Write Header
        header_row = []
        for key in COLUMN_ORDER:
            if key in ['x19', 'x11a']:  # Skip image fields
                continue
            header_row.append(FIELD_LABELS.get(key, key))
        ws.append(header_row)

        # Write Rows
        for sub in submissions:
            row_data = []

            # Calculate Zone/Ward/Circle
            zone, ward, circle = "N/A", "N/A", "N/A"
            try:
                if sub.latitude and sub.longitude and wards_data:
                    z, w, c = get_admin_details_py(sub.latitude, sub.longitude, wards_data)
                    if z and z != "N/A":
                        zone, ward, circle = z, w, c

                if (zone == "N/A" or not zone) and sub.raw_data:
                    z = sub.raw_data.get('x6') or sub.raw_data.get('X6')
                    w = sub.raw_data.get('x8') or sub.raw_data.get('X8')
                    c = sub.raw_data.get('x7') or sub.raw_data.get('X7')
                    if z or w or c:
                        zone, ward, circle = z or "N/A", w or "N/A", c or "N/A"

                if (zone == "N/A" or not zone) and sub.shop_name:
                    s_name = sub.shop_name.lower().strip()
                    for t in target_shops:
                        t_name = (t.shop_name or "").lower().strip()
                        if t_name and s_name and (t_name in s_name or s_name in t_name):
                            zone = t.zone or "N/A"
                            circle = t.circle or "N/A"
                            ward = t.ward_name or t.ward_no or "N/A"
                            break

                if zone == "Airport":
                    zone = "Shamshabad"
            except Exception as e:
                print(f"Error calculating admin details for {sub.kobo_id}: {e}")

            # Build row data
            for key in COLUMN_ORDER:
                if key in ['x19', 'x11a']:
                    continue

                if key == 'x6':
                    row_data.append(zone)
                elif key == 'x7':
                    row_data.append(circle)
                elif key == 'x8':
                    row_data.append(ward)
                else:
                    val = None
                    try:
                        model_field = MODEL_FIELD_MAP.get(key)
                        if model_field and hasattr(sub, model_field):
                            model_val = getattr(sub, model_field)
                            if model_val is not None and str(model_val).strip() != '':
                                val = model_val

                        if val is None and sub.raw_data:
                            val = get_field_value(sub.raw_data, key)

                        row_data.append(get_readable_value(key, val))
                    except Exception as e:
                        print(f"Error processing field {key} for {sub.kobo_id}: {e}")
                        row_data.append("")  # Append empty string if a single field fails

            ws.append(row_data)

        # Set column widths
        for col_idx in range(1, len(header_row) + 1):
            col_letter = get_column_letter(col_idx)
            ws.column_dimensions[col_letter].width = 20

        def generate_excel_chunks():
            output = BytesIO()
            wb.save(output)
            output.seek(0)
            CHUNK_SIZE = 64 * 1024
            try:
                while True:
                    chunk = output.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    yield chunk
            finally:
                output.close()

        response = StreamingHttpResponse(
            generate_excel_chunks(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        return response

    except Exception as e:
        # If anything goes wrong, print to logs and return 500
        import traceback
        traceback.print_exc()
        return HttpResponse(f"Excel Generation Error: {e}", status=500)

# ==========================================
# IMAGE PROXY
# ==========================================
def get_redcap_image(request):
    record_id = request.GET.get('record')
    field_name = request.GET.get('field')

    if not record_id or not field_name:
        raise Http404("Missing parameters")

    folder = 'stall_photos' if field_name == 'x19' else 'license_photos'
    media_dir = os.path.join(settings.BASE_DIR, 'media', folder)

    if os.path.exists(media_dir):
        for f in os.listdir(media_dir):
            if f.startswith(f"{record_id}."):
                return FileResponse(open(os.path.join(media_dir, f), 'rb'))

    redcap_url = getattr(settings, 'REDCAP_API_URL', 'https://ssrchappen.care/redcap/api/')
    redcap_token = getattr(settings, 'REDCAP_API_TOKEN', '')

    data = {'token': redcap_token, 'content': 'file', 'action': 'export', 'record': record_id, 'field': field_name}

    try:
        res = requests.post(redcap_url, data=data, timeout=15)
        if res.status_code == 200 and 'application/json' not in res.headers.get('Content-Type', ''):
            os.makedirs(media_dir, exist_ok=True)
            with open(os.path.join(media_dir, f"{record_id}.jpg"), 'wb') as f:
                f.write(res.content)
            return HttpResponse(res.content, content_type=res.headers.get('Content-Type', 'image/jpeg'))
    except Exception as e:
        print(f"REDCap Image Error: {e}")

    raise Http404("Image not found")


# ==========================================
# WEBHOOK & UPLOADERS
# ==========================================
@csrf_exempt
@require_POST
def kobo_webhook(request):
    try:
        payload = json.loads(request.body)
        kobo_id = payload.get('_uuid')

        if not kobo_id:
            return JsonResponse({"status": "error", "message": "No _uuid found"}, status=400)

        stall_id = str(payload.get('X1', '')).strip()
        date_str = payload.get('X4')
        date_of_assessment = parse_date(date_str) if date_str else None

        if not stall_id or not date_of_assessment:
            return JsonResponse({"status": "skipped", "message": "Missing X1 or X4"}, status=200)

        enumerator_id = str(payload.get('enumerator') or payload.get('enumerator_id', ''))
        zonal_officer = str(payload.get('X3', ''))
        shop_name = str(payload.get('X10', ''))
        owner_name = str(payload.get('X12', ''))
        owner_mobile = str(payload.get('X13', ''))
        shop_address = str(payload.get('X16', ''))
        risk_level = str(payload.get('final_class', ''))

        geolocation = payload.get('_geolocation')
        lat, lon = None, None
        if geolocation and isinstance(geolocation, list) and len(geolocation) >= 2:
            try:
                lat = float(geolocation[0]) if geolocation[0] is not None else None
                lon = float(geolocation[1]) if geolocation[1] is not None else None
            except (ValueError, TypeError):
                pass

        submission_time_str = payload.get('_submission_time')
        submission_time = timezone.now()
        if submission_time_str:
            try:
                parsed_time = parse_datetime(submission_time_str)
                if parsed_time:
                    submission_time = parsed_time
                    if timezone.is_naive(submission_time):
                        submission_time = timezone.make_aware(submission_time)
            except Exception:
                pass

        submission, created = KoboSubmission.objects.update_or_create(
            kobo_id=kobo_id,
            defaults={
                'stall_id': stall_id,
                'zonal_officer': zonal_officer,
                'date_of_assessment': date_of_assessment,
                'enumerator_id': enumerator_id,
                'owner_name': owner_name,
                'owner_mobile': owner_mobile,
                'shop_name': shop_name,
                'shop_address': shop_address,
                'risk_level': risk_level,
                'latitude': lat,
                'longitude': lon,
                'submission_time': submission_time,
            }
        )

        update_target_shops_status()

        status_text = "Created" if created else "Updated"
        return JsonResponse({"status": "success", "message": f"Submission {status_text}"}, status=200)

    except json.JSONDecodeError:
        return JsonResponse({"status": "error", "message": "Invalid JSON"}, status=400)
    except Exception as e:
        return JsonResponse({"status": "error", "message": str(e)}, status=500)



ZONAL_OFFICER_CODES = {
    'Mohammed Nazeem': '1',
    'K. Murali Mohan': '2',
    'V. Kranthi Kumar': '3',
    'Other': '4',
}

ENUMERATOR_CODES = {
    'mohdsiraj': '1', 'haadi_uddin20': '2', 'manish_india': '3', 'kaajpash': '4',
    'nagaraju1234': '5', 'oyemahira00': '6', 'bhavani5566': '7',
    'rathalavathsanthosh': '8', 'mounika_shareindia': '9', 'priyashareindia': '10',
    'esther_india': '11', 'sirishareindia': '12', 'sujithshareindia': '13',
    'azeemuddin': '14', 'ranjith123': '15', 'sampath06': '16',
    'sai_ganesh': '17', 'bharath13': '18', 'other': '19',
}
ENUMERATOR_CODES_INV = {v: k for k, v in ENUMERATOR_CODES.items()}
ZONAL_OFFICER_CODES_INV = {v: k for k, v in ZONAL_OFFICER_CODES.items()}


class KoboSubmissionListView(generics.ListAPIView):
    serializer_class = KoboSubmissionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        profile = getattr(user, 'userprofile', None)

        if user.is_superuser or (profile and profile.role == 'MANAGER'):
            return KoboSubmission.objects.all().order_by('-submission_time')

        if profile and profile.role == 'SUPERVISOR' and profile.display_name:
            code = ZONAL_OFFICER_CODES.get(profile.display_name, profile.display_name)
            return KoboSubmission.objects.filter(
                zonal_officer=code
            ).order_by('-submission_time')

        if profile and profile.role == 'ENUMERATOR' and profile.display_name:
            code = ENUMERATOR_CODES.get(profile.display_name, profile.display_name)
            return KoboSubmission.objects.filter(
                enumerator_id=code
            ).order_by('-submission_time')

        return KoboSubmission.objects.none()

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response['Cache-Control'] = 'no-cache, no-store, must-revalidate, max-age=0'
        response['Pragma'] = 'no-cache'
        response['Expires'] = '0'
        return response


class TargetShopListView(generics.ListAPIView):
    queryset = TargetShop.objects.all()
    serializer_class = TargetShopSerializer
    pagination_class = None


class UploadTargetShopsView(APIView):
    parser_classes = (MultiPartParser, FormParser)

    def post(self, request, *args, **kwargs):
        file_obj = request.FILES.get('file')
        if not file_obj:
            return Response({"error": "No file uploaded"}, status=400)

        try:
            xls = pd.ExcelFile(file_obj)
            total_added = 0

            for sheet_name in xls.sheet_names:
                if sheet_name.lower() == 'summary':
                    continue

                df = pd.read_excel(xls, sheet_name=sheet_name)

                # Clean up column names (strip whitespace)
                df.columns = df.columns.str.strip()

                if 'Shop Name' not in df.columns:
                    continue

                for index, row in df.iterrows():
                    shop_name = str(row.get('Shop Name', '')).strip()

                    # Skip entirely empty rows
                    if not shop_name or shop_name.lower() == 'nan':
                        continue

                    # Safely handle Latitude and Longitude (allow null/empty)
                    lat = row.get('Latitude')
                    lon = row.get('Longitude')

                    lat_val = float(lat) if pd.notna(lat) else None
                    lon_val = float(lon) if pd.notna(lon) else None

                    TargetShop.objects.update_or_create(
                        shop_name=shop_name,
                        defaults={
                            'zone': str(row.get('Zone', '')).strip() if pd.notna(row.get('Zone')) else '',
                            'circle': str(row.get('Circle', '')).strip() if pd.notna(row.get('Circle')) else '',
                            'ward_no': str(row.get('Ward No', '')).strip() if pd.notna(row.get('Ward No')) else '',
                            'ward_name': str(row.get('Ward Name', '')).strip() if pd.notna(
                                row.get('Ward Name')) else '',
                            'shop_type': str(row.get('Type of Shop', '')).strip() if pd.notna(
                                row.get('Type of Shop')) else '',
                            'address': str(row.get('Address', '')).strip() if pd.notna(row.get('Address')) else '',
                            'latitude': lat_val,
                            'longitude': lon_val
                        }
                    )
                    total_added += 1

            update_target_shops_status()

            total_targets = TargetShop.objects.count()
            completed_count = TargetShop.objects.filter(is_completed=True).count()

            return Response({
                "status": "success",
                "added": total_added,
                "total": total_targets,
                "completed": completed_count,
                "remaining": total_targets - completed_count
            })

        except Exception as e:
            return Response({"error": str(e)}, status=500)

def index(request):
    index_file_path = os.path.join(settings.REACT_BUILD_DIR, 'index.html')
    if os.path.exists(index_file_path):
        return FileResponse(open(index_file_path, 'rb'))
    else:
        raise Http404("React build not found.")

@csrf_exempt
@require_POST
def redcap_trigger(request):
    try:
        record_id = request.POST.get('record') or request.POST.get('record_id') or ''
        instrument = request.POST.get('instrument', '')
        print(f"[REDCAP TRIGGER] record={record_id} instrument={instrument}")

        if not record_id:
            return JsonResponse({"status": "ignored", "reason": "no record_id"}, status=200)

        redcap_url = getattr(settings, 'REDCAP_API_URL', 'https://ssrchappen.care/redcap/api/')
        redcap_token = getattr(settings, 'REDCAP_API_TOKEN', '')
        if not redcap_url or not redcap_token:
            return JsonResponse({"status": "ignored", "reason": "no REDCap creds"}, status=200)

        api_payload = {
            'token': redcap_token,
            'content': 'record',
            'action': 'export',
            'format': 'json',
            'type': 'flat',
            'rawOrLabel': 'raw',
            'returnFormat': 'json',
            'records[0]': record_id,
        }
        resp = requests.post(redcap_url, data=api_payload, timeout=30)
        if resp.status_code != 200:
            return JsonResponse({"status": "error", "reason": f"REDCap API {resp.status_code}"}, status=200)

        records = resp.json()
        if not records:
            return JsonResponse({"status": "ignored", "reason": "record not found in REDCap"}, status=200)

        rec = records[0]
        x1 = str(rec.get('x1', '')).strip()
        x2 = str(rec.get('x2', '')).strip()
        x3 = str(rec.get('x3', '')).strip()
        x10 = str(rec.get('x10', '')).strip()
        x13 = str(rec.get('x13', '')).strip()

        # Resolve zone/ward/circle
        zone, ward, circle = "N/A", "N/A", "N/A"
        try:
            lat_str = rec.get('x18_latitude')
            lon_str = rec.get('x18_longitude')
            lat = float(lat_str) if lat_str else None
            lon = float(lon_str) if lon_str else None

            if lat and lon:
                geojson_paths = [
                    os.path.join(settings.BASE_DIR, 'media', 'ghmc-wards.geojson'),
                    os.path.join(settings.BASE_DIR, 'ghmc-wards.geojson'),
                    os.path.join(settings.BASE_DIR, 'ghmc-frontend', 'public', 'ghmc-wards.geojson'),
                ]
                wards_data = None
                for path in geojson_paths:
                    if os.path.exists(path):
                        with open(path, 'r', encoding='utf-8') as f:
                            wards_data = json.load(f)
                        break
                if wards_data:
                    z, w, c = get_admin_details_py(lat, lon, wards_data)
                    if z and z != "N/A":
                        zone, ward, circle = z, w, c

            if zone == "N/A":
                z = rec.get('x6') or rec.get('X6')
                w = rec.get('x8') or rec.get('X8')
                c = rec.get('x7') or rec.get('X7')
                if z or w or c:
                    zone, ward, circle = z or "N/A", w or "N/A", c or "N/A"

            if zone == "N/A" and x10:
                s_name = x10.lower().strip()
                for t in TargetShop.objects.all():
                    t_name = (t.shop_name or "").lower().strip()
                    if t_name and s_name and (t_name in s_name or s_name in t_name):
                        zone = t.zone or "N/A"
                        circle = t.circle or "N/A"
                        ward = t.ward_name or t.ward_no or "N/A"
                        break

            if zone == "Airport":
                zone = "Shamshabad"
        except Exception as e:
            print(f"[REDCAP TRIGGER] Zone calculation error: {e}")

        enumerator_name = ENUMERATOR_CODES_INV.get(x2, '')
        supervisor_name = ZONAL_OFFICER_CODES_INV.get(x3, '')

        # Multi-profile recipient lookup (same as send_sync_notifications)
        email_recipients = set()

        if enumerator_name:
            enumerator_profiles = UserProfile.objects.filter(
                display_name__iexact=enumerator_name
            ).select_related('user')
            if not enumerator_profiles.exists():
                enumerator_profiles = UserProfile.objects.filter(
                    user__username__iexact=enumerator_name
                ).select_related('user')
            for prof in enumerator_profiles:
                if prof and prof.user.email and '@' in prof.user.email:
                    email_recipients.add(prof.user.email.strip())

        if supervisor_name:
            first_word = supervisor_name.split()[0]
            supervisor_profiles = UserProfile.objects.filter(
                display_name__iexact=supervisor_name
            ).select_related('user')
            if not supervisor_profiles.exists():
                supervisor_profiles = UserProfile.objects.filter(
                    display_name__icontains=first_word
                ).select_related('user')
            for prof in supervisor_profiles:
                if prof and prof.user.email and '@' in prof.user.email:
                    email_recipients.add(prof.user.email.strip())

        existing_sub = KoboSubmission.objects.filter(kobo_id=record_id).first()
        if existing_sub and existing_sub.submission_time:
            synced_at_str = timezone.localtime(existing_sub.submission_time).strftime('%d-%m-%Y %H:%M:%S')
        else:
            synced_at_str = timezone.localtime(timezone.now()).strftime('%d-%m-%Y %H:%M:%S')

        subject = f"GHMC Wet Market Survey – Record Synced – {enumerator_name or 'N/A'}"
        body = (
            f"GHMC Wet Market Survey – Record Synced\n\n"
            f"Record ID:      {record_id}\n"
            f"Stall ID:       {x1}\n"
            f"Shop Name:      {x10}\n"
            f"Owner Mobile:   {x13}\n"
            f"Enumerator:     {enumerator_name or 'N/A'}\n"
            f"Supervisor:     {supervisor_name or 'N/A'}\n"
            f"Zone:           {zone}\n"
            f"Circle:         {circle}\n"
            f"Ward:           {ward}\n"
            f"Synced At:      {synced_at_str}\n"
        )

        if email_recipients:
            print(f"[REDCAP TRIGGER] record={record_id} recipients={list(email_recipients)}")
            _send_brevo_sync(subject, body, list(email_recipients))
            print(f"[REDCAP TRIGGER] Notified {len(email_recipients)} email(s)")
        else:
            print(f"[REDCAP TRIGGER] SKIP record={record_id} enum='{enumerator_name}' sup='{supervisor_name}'")

        return JsonResponse({"status": "ok", "record": record_id}, status=200)

    except Exception as e:
        print(f"[REDCAP TRIGGER] Error: {e}")
        return JsonResponse({"status": "error", "reason": str(e)}, status=200)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_users_list(request):
    if not request.user.is_superuser:
        return Response({'error': 'Admin access only.'}, status=403)

    profiles = UserProfile.objects.select_related('user').all().order_by('role', 'display_name')
    data = []
    for p in profiles:
        ist_time = timezone.localtime(p.user.date_joined).strftime('%d-%m-%Y %H:%M:%S IST')
        data.append({
            'id': p.id,
            'username': p.user.username,
            'email': p.user.email,
            'role': p.role,
            'display_name': p.display_name,
            'mobile_number': p.mobile_number,
            'is_approved': p.is_approved,
            'is_superuser': p.user.is_superuser,
            'registered_at': ist_time,
        })
    return Response(data)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def admin_create_admin(request):
    if not request.user.is_superuser:
        return Response({'error': 'Admin access only.'}, status=403)

    data = request.data
    username = str(data.get('username', '')).strip()
    email = str(data.get('email', '')).strip()
    password = str(data.get('password', '')).strip()

    if not username or not password:
        return Response({'error': 'Username and password are required.'}, status=400)

    existing = User.objects.filter(username=username).first()

    if existing:
        # Promote existing user to superuser
        existing.set_password(password)
        existing.is_staff = True
        existing.is_superuser = True
        existing.is_active = True
        if email and not existing.email:
            existing.email = email
        existing.save()

        profile, _ = UserProfile.objects.get_or_create(user=existing)
        profile.is_approved = True
        profile.save()

        return Response({
            'status': 'promoted',
            'username': username,
            'message': f'Existing user {username} promoted to admin.'
        }, status=200)

    # Create a brand new admin
    if not email or not EMAIL_REGEX.match(email):
        return Response({'error': 'Please enter a valid email address.'}, status=400)

    try:
        with transaction.atomic():
            user = User.objects.create_user(username=username, email=email, password=password)
            user.is_staff = True
            user.is_superuser = True
            user.save()

            profile, _ = UserProfile.objects.get_or_create(user=user)
            profile.role = 'MANAGER'
            profile.display_name = data.get('display_name', username)
            profile.mobile_number = data.get('mobile_number', '')
            profile.is_approved = True
            profile.save()

        return Response({
            'status': 'created',
            'username': username,
            'message': f'Admin {username} created successfully.'
        }, status=201)
    except Exception as e:
        return Response({'error': str(e)}, status=500)

@api_view(['PUT', 'PATCH'])
@permission_classes([IsAuthenticated])
def admin_update_user(request, profile_id):
    if not request.user.is_superuser:
        return Response({'error': 'Admin access only.'}, status=403)

    try:
        profile = UserProfile.objects.select_related('user').get(pk=profile_id)
    except UserProfile.DoesNotExist:
        return Response({'error': 'User not found.'}, status=404)

    data = request.data
    user = profile.user

    # Update username
    new_username = str(data.get('username', '')).strip()
    if new_username and new_username != user.username:
        if User.objects.filter(username=new_username).exclude(pk=user.pk).exists():
            return Response({'error': 'Username already taken.'}, status=400)
        user.username = new_username

    # Update email
    new_email = str(data.get('email', '')).strip()
    if new_email and new_email != user.email:
        if not EMAIL_REGEX.match(new_email):
            return Response({'error': 'Please enter a valid email address.'}, status=400)
        user.email = new_email

    # Update password if provided
    new_password = str(data.get('password', '')).strip()
    if new_password:
        user.set_password(new_password)

    # Update is_active / is_superuser flags if provided
    if 'is_approved' in data:
        profile.is_approved = bool(data.get('is_approved'))
    if 'is_approved' in data:
        profile.is_approved = bool(data.get('is_approved'))
    if 'is_superuser' in data:
        val = data.get('is_superuser')
        is_su = val if isinstance(val, bool) else str(val).lower() == 'true'
        user.is_superuser = is_su
        user.is_staff = is_su
        user.is_active = True

    user.save()

    # Update profile fields
    new_display_name = str(data.get('display_name', '')).strip()
    if new_display_name:
        profile.display_name = new_display_name

    if 'role' in data and data.get('role'):
        profile.role = data.get('role')

    if 'mobile_number' in data:
        clean_mobile = str(data.get('mobile_number', '')).replace(' ', '').strip()
        if clean_mobile and not re.match(r'^[6-9]\d{9}$', clean_mobile):
            return Response(
                {'error': 'Enter a valid 10-digit Indian mobile number starting with 6-9.'},
                status=400
            )
        profile.mobile_number = clean_mobile

    profile.save()

    return Response({'status': 'updated', 'id': profile.id, 'message': 'User updated successfully.'})



def _is_supervisor_or_admin(user):
    if user.is_superuser:
        return True
    profile = getattr(user, 'userprofile', None)
    return profile is not None and profile.role in ['SUPERVISOR', 'MANAGER']

def _is_supervisor(user):
    profile = getattr(user, 'userprofile', None)
    return profile is not None and profile.role == 'SUPERVISOR'

@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def admin_delete_user(request, profile_id):
    if not request.user.is_superuser:
        return Response({'error': 'Admin access only.'}, status=403)

    try:
        profile = UserProfile.objects.select_related('user').get(pk=profile_id)
    except UserProfile.DoesNotExist:
        return Response({'error': 'User not found.'}, status=404)

    # Prevent deleting yourself
    if profile.user == request.user:
        return Response({'error': 'You cannot delete your own account.'}, status=400)

    username = profile.user.username
    profile.user.delete()  # cascades to profile

    return Response({'status': 'deleted', 'username': username, 'message': f'User {username} deleted successfully.'})

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def supervisor_delete_submission(request, record_id):
    """
    Supervisor-only. Deletes record in REDCap AND soft-deletes locally.
    """
    if not _is_supervisor(request.user):
        return Response({"error": "Supervisor access only."}, status=403)

    try:
        sub = KoboSubmission.objects.get(kobo_id=record_id)
    except KoboSubmission.DoesNotExist:
        return Response({"error": "Record not found."}, status=404)

    old_status = sub.status

    # --- Delete from REDCap ---
    redcap_url = getattr(settings, "REDCAP_API_URL", "")
    redcap_token = getattr(settings, "REDCAP_API_TOKEN", "")
    redcap_error = None

    if redcap_url and redcap_token:
        try:
            resp = requests.post(redcap_url, data={
                "token": redcap_token,
                "action": "delete",
                "content": "record",
                "format": "json",
                "returnFormat": "json",
                "records[0]": str(record_id),
            }, timeout=30)
            print(f"[REDCAP DELETE] record={record_id} status={resp.status_code} body={resp.text[:200]}")
            if resp.status_code != 200 or "error" in resp.text.lower():
                redcap_error = resp.text
        except Exception as e:
            redcap_error = str(e)
            print(f"[REDCAP DELETE] Exception: {e}")

    # --- Soft-delete locally ---
    sub.is_deleted = True
    sub.status = "deleted"
    sub.save()

    # --- Audit log (always attempt, never fail the request) ---
    try:
        profile = getattr(request.user, "userprofile", None)
        if profile is None:
            profile = UserProfile.objects.filter(user=request.user).first()
        SupervisorActionLog.objects.create(
            record=sub,
            supervisor=profile,
            action_type="delete",
            old_status=old_status,
            new_status="deleted",
        )
        print(f"[AUDIT LOG] delete logged record={record_id} supervisor={profile}")
    except Exception as e:
        import traceback
        traceback.print_exc()
        print(f"[AUDIT LOG] Failed: {e}")

    out = {"status": "deleted", "record_id": record_id}
    if redcap_error:
        out["redcap_warning"] = redcap_error
    return Response(out)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_supervisor_progress(request):
    if not request.user.is_superuser:
        return Response({'error': 'Admin access only.'}, status=403)

    from django.db.models import Count
    from collections import defaultdict

    status_counts = dict(
        KoboSubmission.objects.values_list('status').annotate(count=Count('id'))
    )
    total_edits = SupervisorActionLog.objects.filter(action_type='edit').count()
    total_status_changes = SupervisorActionLog.objects.filter(action_type='status_change').count()
    total_deletes = SupervisorActionLog.objects.filter(action_type='delete').count()

    field_edit_counts = {}
    for log in SupervisorActionLog.objects.filter(action_type='edit'):
        for field in (log.fields_changed or {}).keys():
            field_edit_counts[field] = field_edit_counts.get(field, 0) + 1

    # Start with all supervisors so cards show even with 0 actions
    sup_map = {}
    for prof in UserProfile.objects.filter(role='SUPERVISOR').select_related('user'):
        sup_map[prof.id] = {
            'name': prof.display_name or prof.user.username,
            'edits': 0,
            'status_changes': 0,
            'deletes': 0,
        }

    for log in SupervisorActionLog.objects.select_related('supervisor__user'):
        key = log.supervisor_id
        if key not in sup_map:
            name = (log.supervisor.display_name if log.supervisor else 'Unknown')
            sup_map[key] = {'name': name, 'edits': 0, 'status_changes': 0, 'deletes': 0}
        if log.action_type == 'edit':
            sup_map[key]['edits'] += 1
        elif log.action_type == 'status_change':
            sup_map[key]['status_changes'] += 1
        elif log.action_type == 'delete':
            sup_map[key]['deletes'] += 1

    # Detailed activity logs (latest 200), timestamp converted to IST
    logs = []
    for log in SupervisorActionLog.objects.select_related(
        'record', 'supervisor__user'
    ).order_by('-timestamp')[:200]:
        ts = getattr(log, 'timestamp', None)
        ist_time = timezone.localtime(ts).strftime('%d-%m-%Y %H:%M:%S IST') if ts else '—'
        logs.append({
            'id': log.id,
            'record_id': log.record.kobo_id if log.record else '',
            'shop_name': log.record.shop_name if log.record else '',
            'supervisor': log.supervisor.display_name if log.supervisor else 'Unknown',
            'action_type': log.action_type,
            'old_status': log.old_status or '',
            'new_status': log.new_status or '',
            'fields_changed': log.fields_changed or {},
            'timestamp_ist': ist_time,
        })

    return Response({
        'status_counts': status_counts,
        'total_edits': total_edits,
        'total_status_changes': total_status_changes,
        'total_deletes': total_deletes,
        'field_edit_counts': field_edit_counts,
        'supervisor_stats': list(sup_map.values()),
        'logs': logs,
    })



@api_view(['PUT', 'PATCH'])
@permission_classes([IsAuthenticated])
def supervisor_update_submission(request, record_id):
    if not _is_supervisor(request.user):
        return Response({'error': 'Supervisor access only.'}, status=403)

    try:
        sub = KoboSubmission.objects.get(kobo_id=record_id)
    except KoboSubmission.DoesNotExist:
        return Response({'error': 'Record not found.'}, status=404)

    data = request.data
    old_status = sub.status
    fields_changed = {}

    # Update editable fields
    editable_fields = [
        'shop_name', 'owner_name', 'owner_mobile', 'shop_address',
        'risk_level', 'zonal_officer', 'enumerator_id', 'date_of_assessment'
    ]
    for field in editable_fields:
        if field in data:
            old_val = getattr(sub, field, None)
            new_val = data[field]
            if str(old_val) != str(new_val):
                fields_changed[field] = {'old': str(old_val), 'new': str(new_val)}
                setattr(sub, field, new_val)

    # Update status
    new_status = data.get('status')
    if new_status and new_status != old_status:
        sub.status = new_status
        if new_status == 'deleted':
            sub.is_deleted = True

    sub.save()

    # Log the action
    profile = getattr(request.user, 'userprofile', None)
    SupervisorActionLog.objects.create(
        record=sub,
        supervisor=profile,
        action_type='edit' if fields_changed else 'status_change',
        fields_changed=fields_changed,
        old_status=old_status,
        new_status=sub.status,
    )

    # Sync updated field values to REDCap main server
    redcap_url = getattr(settings, 'REDCAP_API_URL', '')
    redcap_token = getattr(settings, 'REDCAP_API_TOKEN', '')
    redcap_fields = {
        'x10': sub.shop_name,
        'x12': sub.owner_name,
        'x13': sub.owner_mobile,
        'x16': sub.shop_address,
        'final_class': sub.risk_level,
        'x3': sub.zonal_officer,
        'x2': sub.enumerator_id,
    }
    if redcap_url and redcap_token:
        payload = {
            'token': redcap_token,
            'content': 'record',
            'action': 'import',
            'format': 'json',
            'type': 'flat',
            'overwriteBehavior': 'overwrite',
            'returnContent': 'count',
            'data': json.dumps([{
                'record_id': record_id,
                **redcap_fields
            }])
        }
        try:
            requests.post(redcap_url, data=payload, timeout=30)
        except Exception as e:
            print(f"[REDCAP UPDATE] Error syncing record {record_id}: {e}")

    return Response({'status': 'updated', 'record_id': record_id, 'message': 'Record updated.'})

# ==========================================
# REDCAP EDIT HELPERS
# ==========================================

_FIELD_LABEL_TO_CODE = {}
for _f, _m in FIELD_CHOICES.items():
    _FIELD_LABEL_TO_CODE[_f] = {}
    for _code, _label in _m.items():
        _FIELD_LABEL_TO_CODE[_f][_label.strip().lower()] = _code

# Manually map final_class (not in FIELD_CHOICES) so "Very High" -> code
_FIELD_LABEL_TO_CODE["final_class"] = {
    "low": "1",
    "moderate": "2",
    "high": "3",
    "very high": "4",
}


def _label_to_code(field_key, value):
    if value is None:
        return None
    s = str(value).strip()
    if s == "":
        return ""

    mapping = _FIELD_LABEL_TO_CODE.get(field_key)
    if not mapping:
        return s

    # Already a code?
    if field_key in FIELD_CHOICES and s in FIELD_CHOICES[field_key]:
        return s
    if field_key == "final_class" and s in ("1", "2", "3", "4"):
        return s

    # Exact label match
    code = mapping.get(s.lower())
    if code is not None:
        return code

    # Partial match fallback
    for lbl, c in mapping.items():
        if s.lower() in lbl or lbl in s.lower():
            return c

    return s


import time

_REDCAP_METADATA_CACHE = {"data": None, "ts": 0}
_REDCAP_METADATA_TTL = 3600  # 1 hour

def _get_redcap_metadata():
    """Fetch REDCap data dictionary and cache for 1 hour."""
    now = time.time()
    if _REDCAP_METADATA_CACHE["data"] and (now - _REDCAP_METADATA_CACHE["ts"] < _REDCAP_METADATA_TTL):
        return _REDCAP_METADATA_CACHE["data"]

    url = getattr(settings, "REDCAP_API_URL", "")
    token = getattr(settings, "REDCAP_API_TOKEN", "")
    if not url or not token:
        return None

    try:
        resp = requests.post(url, data={
            "token": token,
            "content": "metadata",
            "format": "json",
            "returnFormat": "json",
        }, timeout=30)
        if resp.status_code == 200:
            data = resp.json()
            if isinstance(data, list):
                _REDCAP_METADATA_CACHE["data"] = data
                _REDCAP_METADATA_CACHE["ts"] = now
                return data
    except Exception as e:
        print(f"[REDCAP METADATA] Error: {e}")
    return None


def _build_redcap_import_payload(raw_payload):
    metadata = _get_redcap_metadata()

    # Fallback list if REDCap metadata failed to fetch
    # Includes known calculated/non-importable/different-instrument fields
    FALLBACK_SKIP = {
        "record_id", "status", "_status", "is_deleted",
        "x13_mobile_no", "x15_mobile_no",
        "a11", "a13", "a12", "m1", "a8", "b2", "j1", "a2", "a4", "d2",
        "wri", "overall_pct", "base_class", "class_step", "final_class",
        "action_priority", "flag_count",
    }

    if metadata and isinstance(metadata, list):
        # Only real importable fields (skip calc, descriptive, file, signature)
        field_map = {
            f["field_name"]: f
            for f in metadata
            if f.get("field_type") not in ("calc", "descriptive", "file", "signature")
        }
        allowed = set(field_map.keys())
    else:
        allowed = None
        print("[REDCAP METADATA] Failed to fetch metadata, using fallback skip list")

    # Always skip local workflow / derived fields
    SKIP_LOCAL = {
        "record_id", "status", "_status", "is_deleted",
        "wri", "overall_pct", "base_class", "class_step", "final_class",
        "action_priority", "flag_count",
    }
    CALC_PREFIXES = ("score_", "pts_", "max_", "pct_", "risk_level_", "rf")

    out = {}
    for key, value in raw_payload.items():
        if key.startswith("_"):
            continue
        if key in SKIP_LOCAL:
            continue
        if key in FALLBACK_SKIP:
            continue
        if key.startswith(CALC_PREFIXES):
            continue
        if allowed is not None and key not in allowed:
            print(f"[REDCAP SKIP] {key} not in REDCap metadata")
            continue

        # Checkbox sub-fields
        if "___" in key:
            out[key] = "1" if str(value).strip() in ("1", "true", "True", "Yes", "yes") else "0"
            continue

        # Choice fields
        if key in FIELD_CHOICES:
            code = _label_to_code(key, value)
            if code != "" and code is not None:
                out[key] = code
            continue

        # Regular fields
        if value is not None:
            out[key] = str(value) if str(value).strip() != "" else ""

    return out


@api_view(["PUT", "PATCH", "POST"])
@permission_classes([IsAuthenticated])
def update_record(request, record_id):
    print(f"[UPDATE_RECORD CALLED] record_id={record_id} fields={len(request.data or {})}")
    if not _is_supervisor(request.user):
        return Response({"error": "Only supervisors can edit records."}, status=403)

    try:
        obj = KoboSubmission.objects.get(kobo_id=record_id)
    except KoboSubmission.DoesNotExist:
        return Response({"error": "Record not found"}, status=404)

    data = request.data or {}
    if not isinstance(data, dict):
        return Response({"error": "Body must be JSON object"}, status=400)

    old_status = obj.status

    # 1. Build REDCap payload
    redcap_fields = _build_redcap_import_payload(data)

    # 2. Push to REDCap
    redcap_url = getattr(settings, "REDCAP_API_URL", "")
    redcap_token = getattr(settings, "REDCAP_API_TOKEN", "")
    redcap_error = None

    if redcap_url and redcap_token and redcap_fields:
        try:
            payload = {
                "token": redcap_token,
                "content": "record",
                "action": "import",
                "format": "json",
                "type": "flat",
                "overwriteBehavior": "overwrite",
                "returnContent": "count",
                "returnFormat": "json",
                "data": json.dumps([{"record_id": str(record_id), **redcap_fields}]),
            }
            resp = requests.post(redcap_url, data=payload, timeout=30)
            print(f"[REDCAP UPDATE] record={record_id} fields={len(redcap_fields)} status={resp.status_code} body={resp.text[:200]}")
            if resp.status_code != 200 or "error" in resp.text.lower():
                redcap_error = resp.text
        except Exception as e:
            redcap_error = str(e)
            print(f"[REDCAP UPDATE] Exception: {e}")

    # 3. Save editable fields to local raw_data (never overwrite calculated fields)
    CALC_SKIP = {
        "wri", "overall_pct", "base_class", "class_step", "final_class",
        "action_priority", "flag_count", "record_id", "x19", "x11a",
    }
    CALC_PREFIXES = ("score_", "pts_", "max_", "pct_", "risk_level_", "rf")

    raw_data = obj.raw_data or {}
    fields_changed = {}

    for key, value in data.items():
        if key.startswith("_"):
            continue
        if key in CALC_SKIP or any(key.startswith(p) for p in CALC_PREFIXES):
            continue

        stored = redcap_fields[key] if key in redcap_fields else value
        old_val = raw_data.get(key)
        if str(old_val) != str(stored):
            fields_changed[key] = {"old": str(old_val), "new": str(stored)}
        raw_data[key] = stored

    # 4. Mirror top-level model columns (use code/converted value for risk_level consistency)
    top_map = {
        "x1": "stall_id",
        "x2": "enumerator_id",
        "x3": "zonal_officer",
        "x4": "date_of_assessment",
        "x10": "shop_name",
        "x12": "owner_name",
        "x13": "owner_mobile",
        "x16": "shop_address",
        "x18_latitude": "latitude",
        "x18_longitude": "longitude",
        "final_class": "risk_level",
    }
    for src, dst in top_map.items():
        if src in data:
            val = data[src]
            if dst == "date_of_assessment" and val:
                parsed = parse_date(str(val))
                if parsed:
                    setattr(obj, dst, parsed)
            elif dst in ("latitude", "longitude"):
                if val not in (None, ""):
                    try:
                        setattr(obj, dst, float(val))
                    except (ValueError, TypeError):
                        pass
            else:
                # Keep the raw label for display (getReadableValue handles codes/labels),
                # or store converted code if you want strict consistency:
                setattr(obj, dst, str(val) if val is not None else "")

    # 5. Status (local dashboard only — never sent to REDCap)
    new_status = data.get("status") or data.get("_status")
    if new_status:
        obj.status = new_status
        if new_status == "deleted":
            obj.is_deleted = True
        if new_status != old_status:
            fields_changed["status"] = {"old": old_status, "new": new_status}

    obj.raw_data = raw_data
    obj.save()

    # 6. Audit log
    try:
        profile = getattr(request.user, "userprofile", None)
        if profile is None:
            profile = UserProfile.objects.filter(user=request.user).first()
        SupervisorActionLog.objects.create(
            record=obj,
            supervisor=profile,
            action_type="edit" if fields_changed else "status_change",
            fields_changed=fields_changed,
            old_status=old_status,
            new_status=obj.status,
            timestamp=timezone.now(),
        )
        print(f"[AUDIT LOG] edit logged record={record_id} supervisor={profile} fields={len(fields_changed)}")
    except Exception as e:
        print(f"[AUDIT LOG] Failed: {e}")

    return Response({
        "status": "success" if not redcap_error else "partial",
        "record_id": record_id,
        "fields_updated": len(fields_changed),
        "redcap_warning": redcap_error,
    })


