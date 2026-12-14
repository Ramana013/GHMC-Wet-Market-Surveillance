from django.contrib import admin
from django import forms
from .models import KoboSubmission, UserProfile, SUPERVISOR_CHOICES, ENUMERATOR_CHOICES

class UserProfileForm(forms.ModelForm):
    class Meta:
        model = UserProfile
        fields = '__all__'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        role = getattr(self.instance, 'role', None)
        if role == 'SUPERVISOR':
            self.fields['display_name'].widget = forms.Select(choices=SUPERVISOR_CHOICES)
        elif role == 'ENUMERATOR':
            self.fields['display_name'].widget = forms.Select(choices=ENUMERATOR_CHOICES)

@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    form = UserProfileForm
    list_display = ('user', 'role', 'display_name', 'is_approved')
    list_editable = ('is_approved',)
    list_filter = ('role', 'is_approved')
    search_fields = ('user__username', 'display_name')

@admin.register(KoboSubmission)
class KoboSubmissionAdmin(admin.ModelAdmin):
    list_display = ('stall_id', 'shop_name', 'zonal_officer', 'risk_level', 'date_of_assessment')
    search_fields = ('stall_id', 'shop_name', 'zonal_officer')
    list_filter = ('risk_level', 'zonal_officer')