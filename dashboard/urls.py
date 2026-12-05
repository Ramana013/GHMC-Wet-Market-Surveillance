from django.urls import path
from .views import KoboSubmissionListView, TargetShopListView, UploadTargetShopsView, kobo_webhook
from . import views

urlpatterns = [
    path('submissions/', KoboSubmissionListView.as_view(), name='submission-list'),
    path('target-shops/', TargetShopListView.as_view(), name='target-shops'),
    path('upload-targets/', UploadTargetShopsView.as_view(), name='upload-targets'),
    path('kobo-webhook/', kobo_webhook, name='kobo-webhook'),
    # REMOVED the 'api/' prefix from these two so they match React's axios calls
    path('kobo-sync/', views.sync_redcap_data, name='kobo-sync'),
    path('export-full-excel/', views.export_full_excel, name='export-full-excel'),
    path('download-redcap-images/', views.download_redcap_images, name='download-redcap-images'),
    path('api/get-redcap-image/', views.get_redcap_image, name='get_redcap_image'),
    # path('api/image/<str:record_id>/<str:field_type>/', views.get_image),
]