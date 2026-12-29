"""Protection des exports contre l'injection de formules (Excel, LibreOffice)."""

FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def safe_cell(value):
    """Une cellule texte qui commence par = + - @ (ex. « =HYPERLINK(…) » envoyé par un visiteur)
    est préfixée d'une apostrophe : le tableur l'affiche au lieu de l'exécuter."""
    if isinstance(value, str) and value.startswith(FORMULA_START):
        return "'" + value
    return value


class SafeExportMixin:
    """Pour les ressources django-import-export dont des champs texte viennent des visiteurs (export seulement)."""

    def export_field(self, field, instance, **kwargs):
        value = super().export_field(field, instance, **kwargs)
        # un nombre négatif exporté en texte n'est pas une formule
        try:
            float(value)
        except (TypeError, ValueError):
            return safe_cell(value)
        return value
