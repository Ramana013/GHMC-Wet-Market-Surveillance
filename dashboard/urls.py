from django.urls import path
from . import views
from .views import (
    KoboSubmissionListView,
    TargetShopListView,
    UploadTargetShopsView,
    kobo_webhook,
    CustomAuthToken,
    register_user,
)
from .views import user_profile, pending_users, approve_user, reject_user, redcap_trigger, admin_users_list, admin_create_admin


urlpatterns = [
    # auth  (root adds /api/ → these become /api/auth/login/ and /api/auth/register/)
    path('auth/login/', CustomAuthToken.as_view(), name='api_token_auth'),
    path('auth/register/', register_user, name='api_register'),

    # data
    path('submissions/', KoboSubmissionListView.as_view(), name='submission-list'),
    path('target-shops/', TargetShopListView.as_view(), name='target-shops'),
    path('upload-targets/', UploadTargetShopsView.as_view(), name='upload-targets'),
    path('kobo-webhook/', kobo_webhook, name='kobo-webhook'),
    path('kobo-sync/', views.sync_redcap_data, name='kobo-sync'),
    path('export-full-excel/', views.export_full_excel, name='export-full-excel'),
    path('download-redcap-images/', views.download_redcap_images, name='download-redcap-images'),
    path('get-redcap-image/', views.get_redcap_image, name='get_redcap_image'),
    path('auth/profile/', user_profile, name='user-profile'),
    path('auth/pending-users/', pending_users, name='pending-users'),
    path('auth/approve/<int:profile_id>/', approve_user, name='approve-user'),
    path('auth/reject/<int:profile_id>/', reject_user, name='reject-user'),
    path('redcap-trigger/', redcap_trigger, name='redcap-trigger'),
    path('admin/users/', views.admin_users_list, name='admin-users'),
    path('admin/create-admin/', views.admin_create_admin, name='admin-create-admin'),
    path('admin/users/<int:profile_id>/update/', views.admin_update_user, name='admin-update-user'),
    path('admin/users/<int:profile_id>/delete/', views.admin_delete_user, name='admin-delete-user'),
]