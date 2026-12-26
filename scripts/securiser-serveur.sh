#!/usr/bin/env bash
# Ubuntu/Debian : pare-feu (SSH, 80, 443), fail2ban sur SSH, mises à jour de sécurité automatiques.
# Usage : sudo ./scripts/securiser-serveur.sh
# Garder la session SSH ouverte et tester une seconde connexion avant de la fermer.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "À lancer avec sudo."; exit 1; }

# ports SSH réellement configurés, pour ne pas se couper l'accès
PORTS=$(sshd -T | awk '$1=="port"{print $2}' | sort -u)
[ -n "$PORTS" ] || { echo "Port SSH introuvable : arrêt sans rien changer."; exit 1; }

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y ufw fail2ban unattended-upgrades python3-systemd

for p in $PORTS; do ufw allow "$p/tcp"; done
ufw allow 80/tcp
ufw allow 443
ufw default deny incoming
ufw default allow outgoing
ufw --force enable

cat > /etc/fail2ban/jail.d/internetbj.local <<JAIL
[sshd]
enabled = true
backend = systemd
port = $(paste -sd, - <<<"$PORTS")
maxretry = 5
findtime = 10m
bantime = 1h
JAIL
systemctl enable fail2ban
systemctl restart fail2ban

cat > /etc/apt/apt.conf.d/20auto-upgrades <<APT
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT

ufw status verbose
echo "Terminé. Conseillé ensuite : connexion SSH par clé, puis « PasswordAuthentication no »."
