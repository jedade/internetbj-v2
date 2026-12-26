"""Remplaçant minimal de django-extended-choices (abandonné, incompatible avec setuptools récent).

    VISIBILITY = Choices(["PUBLIC", "public", "Public"], ["PRIVATE", "private", "Private"])
    VISIBILITY.PUBLIC          → "public"
    VISIBILITY.values          → {"public": "Public", "private": "Private"}
    models.CharField(choices=VISIBILITY)   # itère sur (valeur, libellé)
"""


class Choices(tuple):
    def __new__(cls, *entries):
        obj = super().__new__(cls, [(value, label) for _, value, label in entries])
        obj.values = {value: label for _, value, label in entries}
        obj.constants = {const: value for const, value, _ in entries}
        for const, value, _ in entries:
            setattr(obj, const, value)
        return obj

    def __getnewargs__(self):  # copie / pickle
        return tuple([c, v, self.values[v]] for c, v in self.constants.items())
