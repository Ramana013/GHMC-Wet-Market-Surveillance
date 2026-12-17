from rest_framework import serializers
from .models import KoboSubmission, TargetShop, UserProfile

class KoboSubmissionSerializer(serializers.ModelSerializer):
    # Translate Enumerator ID to Name
    submitted_by = serializers.SerializerMethodField()
    # Translate Officer ID to Name
    zonal_officer_name = serializers.SerializerMethodField()

    class Meta:
        model = KoboSubmission
        fields = [
            'kobo_id', 'stall_id', 'zonal_officer_name', 'date_of_assessment',
            'submitted_by', 'owner_name', 'owner_mobile', 'shop_name',
            'shop_address', 'risk_level', 'latitude', 'longitude',
            'submission_time', 'raw_data', 'stall_photo_url', 'license_photo_url',
            'status', 'is_deleted'
        ]

    def get_submitted_by(self, obj):
        enumerator_map = {
            '1': 'mohdsiraj', '2': 'haadi_uddin20', '3': 'manish_india', '4': 'kaajpash',
            '5': 'nagaraju1234', '6': 'oyemahira00', '7': 'bhavani5566', '8': 'rathalavathsanthosh',
            '9': 'mounika_shareindia', '10': 'priyashareindia', '11': 'esther_india',
            '12': 'sirishareindia', '13': 'sujithshareindia', '14': 'azeemuddin',
            '15': 'ranjith123', '16': 'sampath06', '17': 'sai_ganesh', '18': 'bharath13',
            '19': 'Other'
        }
        val = str(obj.enumerator_id) if obj.enumerator_id else ''
        return enumerator_map.get(val, val)

    def get_zonal_officer_name(self, obj):
        officer_mapping = {
            '1': 'Mohammed Nazeem', '2': 'K. Murali Mohan', '3': 'V. Kranthi Kumar', '4': 'Other'
        }
        val = str(obj.zonal_officer) if obj.zonal_officer else ''
        return officer_mapping.get(val, val)

class TargetShopSerializer(serializers.ModelSerializer):
    class Meta:
        model = TargetShop
        fields = '__all__'

class UserProfileSerializer(serializers.ModelSerializer):
    mobile_number = serializers.CharField(required=False, allow_blank=True)

    class Meta:
        model = UserProfile
        fields = ['role', 'display_name', 'mobile_number', 'is_approved']
        read_only_fields = ['role', 'is_approved']