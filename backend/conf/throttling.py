"""Limites de fréquence par adresse IP, que la personne soit connectée ou non.

`AnonRateThrottle` (DRF) ne limite pas les comptes connectés : un compte gratuit suffisait pour
contourner les limites des routes sensibles. En IPv6, la limite porte sur le réseau /64 : un
abonné dispose de milliards d'adresses dans son /64.
"""
import hashlib
import ipaddress

from rest_framework.throttling import SimpleRateThrottle


def network_key(ip):
    """Adresse IPv4 telle quelle, réseau /64 pour une adresse IPv6."""
    try:
        addr = ipaddress.ip_address((ip or "").strip())
    except ValueError:
        return ip or ""
    if addr.version == 6:
        if addr.ipv4_mapped:
            return str(addr.ipv4_mapped)
        return str(ipaddress.ip_network(f"{addr}/64", strict=False))
    return str(addr)


class IPRateThrottle(SimpleRateThrottle):
    """À dériver avec `scope` et `rate`."""

    scope = "ip"
    rate = "300/min"

    def get_cache_key(self, request, view):
        ident = network_key(self.get_ident(request))
        # l'adresse n'est pas écrite en clair dans le cache
        return self.cache_format % {"scope": self.scope, "ident": hashlib.sha256(ident.encode()).hexdigest()[:32]}


class DefaultThrottle(IPRateThrottle):
    """Limite par défaut de toute l'API (vues qui n'en déclarent pas d'autre)."""

    scope = "default_ip"
    rate = "300/min"


class TargetEmailThrottle(SimpleRateThrottle):
    """Limite le nombre d'e-mails déclenchés vers une même adresse, quelle que soit l'IP."""

    scope = "target_email"
    rate = "5/hour"

    def get_cache_key(self, request, view):
        data = request.data if hasattr(request.data, "get") else {}
        email = data.get("email")
        if not isinstance(email, str) or not email.strip():
            return None
        ident = hashlib.sha256(email.strip().lower().encode()).hexdigest()[:32]
        return self.cache_format % {"scope": self.scope, "ident": ident}
