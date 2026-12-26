from rest_framework.routers import DefaultRouter

import metricapi.views

router = DefaultRouter()

router.register("metrics", metricapi.views.MetricViewSet)
router.register("metricvalues", metricapi.views.MetricValuesViewSet)
router.register("category", metricapi.views.CategoryViewSet)
router.register("menu", metricapi.views.MenuViewSet)

urlpatterns = router.urls + []
