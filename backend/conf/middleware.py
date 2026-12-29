"""Garde-fous appliqués avant toute vue."""
from django.conf import settings
from django.http import JsonResponse


class BodySizeLimitMiddleware:
    """Refuse (413) les corps de requête trop gros avant de les lire.

    DRF lit le JSON directement dans le flux : DATA_UPLOAD_MAX_MEMORY_SIZE ne s'y applique pas.
    L'administration garde une limite plus haute (import de fichiers). Traefik applique la même
    limite en amont ; celle-ci protège aussi un accès direct au conteneur.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        is_admin = request.path_info.startswith("/" + settings.ADMIN_URL)
        limit = settings.ADMIN_MAX_BODY_BYTES if is_admin else settings.API_MAX_BODY_BYTES
        try:
            length = int(request.META.get("CONTENT_LENGTH") or 0)
        except ValueError:
            length = 0
        if length > limit:
            return JsonResponse({"detail": "Requête trop volumineuse."}, status=413)
        if not is_admin and "chunked" in request.META.get("HTTP_TRANSFER_ENCODING", "").lower():
            # sans Content-Length, la taille est inconnue avant lecture (Traefik en ajoute toujours un)
            return JsonResponse({"detail": "Content-Length requis."}, status=411)
        return self.get_response(request)
