"""
URL configuration for ghmc_dashboard project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path, include, re_path
from dashboard.views import KoboSubmissionListView, UploadTargetShopsView, TargetShopListView
from django.views.static import serve
from django.conf import settings
import os
from dashboard import views
from django.conf.urls.static import static


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('dashboard.urls')),
 path('api/get-redcap-image/', views.get_redcap_image),
    path('api/submissions/', views.KoboSubmissionListView.as_view()),
    path('api/target-shops/', views.TargetShopListView.as_view()),
    path('api/kobo-sync/', views.sync_redcap_data),
    path('api/export-full-excel/', views.export_full_excel),
    # Serve React static files during development (DEBUG=True)
    re_path(r'^static/(?P<path>.*)$', serve, {
        'document_root': os.path.join(settings.REACT_BUILD_DIR, 'static')
    }),
    re_path(r'^(?P<path>ghmc-wards\.geojson)$', serve, {
        'document_root': settings.REACT_BUILD_DIR
    }),
    path('', views.index, name='index'),

    # Catch-all for React Router
    re_path(r'^.*$', views.index),

]
if settings.DEBUG:
    from django.contrib.staticfiles.urls import staticfiles_urlpatterns
    urlpatterns += staticfiles_urlpatterns()
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
