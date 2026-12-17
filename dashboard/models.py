from django.db import models
from django.db import models
from django.contrib.auth.models import User
from django.db.models.signals import post_save
from django.dispatch import receiver



# --- DROPDOWN CHOICES (Must match REDCap exactly) ---
SUPERVISOR_CHOICES = (
    ('Mohammed Nazeem', 'Mohammed Nazeem'),
    ('K. Murali Mohan', 'K. Murali Mohan'),
    ('V. Kranthi Kumar', 'V. Kranthi Kumar'),
    ('Other', 'Other'),
)

ENUMERATOR_CHOICES = (
    ('nagaraju1234', 'nagaraju1234'),
    ('sirishareindia', 'sirishareindia'),
    ('mounika_shareindia', 'mounika_shareindia'),
    ('mohdsiraj', 'mohdsiraj'),
    ('haadi_uddin20', 'haadi_uddin20'),
    ('manish_india', 'manish_india'),
    ('kaajpash', 'kaajpash'),
    ('oyemahira00', 'oyemahira00'),
    ('bhavani5566', 'bhavani5566'),
    ('rathalavathsanthosh', 'rathalavathsanthosh'),
    ('priyashareindia', 'priyashareindia'),
    ('esther_india', 'esther_india'),
    ('sujithshareindia', 'sujithshareindia'),
    ('azeemuddin', 'azeemuddin'),
    ('ranjith123', 'ranjith123'),
    ('sampath06', 'sampath06'),
    ('sai_ganesh', 'sai_ganesh'),
    ('bharath13', 'bharath13'),
    ('Other', 'Other'),
)

ROLE_CHOICES = (
    ('MANAGER', 'Manager'),
    ('SUPERVISOR', 'Supervisor'),
    ('ENUMERATOR', 'Enumerator'),
)

class UserProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='ENUMERATOR')
    mobile_number = models.CharField(max_length=20, default='', blank=False)
    display_name = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        help_text="Select your name. This MUST match the REDCap data exactly."
    )
    is_approved = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.user.username} - {self.get_role_display()}"

# Automatically create/save UserProfile when a User is created
@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):
    if created:
        UserProfile.objects.create(user=instance)

@receiver(post_save, sender=User)
def save_user_profile(sender, instance, **kwargs):
    instance.userprofile.save()




class KoboSubmission(models.Model):
    # Kobo's internal unique ID for the submission
    kobo_id = models.CharField(max_length=255, unique=True, db_index=True)

    # Base assessment fields
    stall_id = models.CharField(max_length=255, blank=True, null=True)
    zonal_officer = models.CharField(max_length=255, blank=True, null=True)
    date_of_assessment = models.DateField(blank=True, null=True)

    # New fields requested
    enumerator_id = models.CharField(max_length=255, blank=True, null=True)
    owner_name = models.CharField(max_length=255, blank=True, null=True)
    owner_mobile = models.CharField(max_length=255, blank=True, null=True)
    shop_name = models.CharField(max_length=255, blank=True, null=True)
    shop_address = models.TextField(blank=True, null=True)  # Using TextField for potentially long addresses
    risk_level = models.CharField(max_length=255, blank=True, null=True)
    notified = models.BooleanField(default=False)

    STATUS_CHOICES = [
        ('submitted', 'Submitted'),
        ('completed', 'Completed'),
        ('in_progress', 'In Progress'),
        ('on_hold', 'On Hold'),
        ('approve', 'Approve'),
        ('reject', 'Reject'),
        ('deleted', 'Deleted'),
    ]
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='submitted')
    is_deleted = models.BooleanField(default=False)
    raw_data = models.JSONField(default=dict)


    # Geographical coordinates
    latitude = models.FloatField(blank=True, null=True)
    longitude = models.FloatField(blank=True, null=True)

    # Timestamps
    submission_time = models.DateTimeField(blank=True, null=True)
    last_updated = models.DateTimeField(auto_now=True)
    raw_data = models.JSONField(null=True, blank=True)
    # NEW: Store image URLs extracted from Kobo
    stall_photo_url = models.URLField(max_length=1000, blank=True, null=True)
    license_photo_url = models.URLField(max_length=1000, blank=True, null=True)


    def __str__(self):
        return f"{self.stall_id} - {self.shop_name} ({self.zonal_officer})"

class SupervisorActionLog(models.Model):
    record = models.ForeignKey(KoboSubmission, on_delete=models.CASCADE, related_name='action_logs')
    supervisor = models.ForeignKey(UserProfile, on_delete=models.SET_NULL, null=True, blank=True)
    action_type = models.CharField(max_length=20)  # 'edit', 'status_change', 'delete'
    fields_changed = models.JSONField(default=dict, blank=True)  # {"field": {"old": ..., "new": ...}}
    old_status = models.CharField(max_length=20, blank=True)
    new_status = models.CharField(max_length=20, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-timestamp']


class TargetShop(models.Model):
    zone = models.CharField(max_length=255, blank=True, null=True)
    circle = models.CharField(max_length=255, blank=True, null=True)
    ward_no = models.CharField(max_length=50, blank=True, null=True)
    ward_name = models.CharField(max_length=255, blank=True, null=True)
    shop_name = models.CharField(max_length=255)
    shop_type = models.CharField(max_length=255, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    latitude = models.FloatField(blank=True, null=True)
    longitude = models.FloatField(blank=True, null=True)

    # This will be calculated by comparing with Kobo surveys
    is_completed = models.BooleanField(default=False)

    def __str__(self):
        return self.shop_name



