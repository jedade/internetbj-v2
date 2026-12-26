from rest_framework.routers import DefaultRouter

import mesureapi.views

router = DefaultRouter()

router.register("url-test", mesureapi.views.UrlTestViewset)
urlpatterns = router.urls + []
