#!/bin/bash
# Update-Dienst für RostKalkIntern am Docker-Host einrichten (einmalig, mit sudo).
# Der Dienst läuft als der Benutzer, dem der RostKalkIntern-Ordner gehört (braucht die Gruppe docker
# und den GitHub-Lese-Schlüssel in seinem ~/.ssh).
#  - prüft alle 6 Stunden, ob es auf GitHub eine neue stabile Version gibt
#  - führt Updates aus, wenn in RostKalkIntern auf „Jetzt aktualisieren“ geklickt wird
set -euo pipefail
DIR="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
[ "$(id -u)" = 0 ] || { echo "Bitte mit sudo starten: sudo $0"; exit 1; }
RUNAS=$(stat -c %U "$DIR")
sudo -u "$RUNAS" mkdir -p "$DIR/data/update"
cat > /etc/systemd/system/rostkalkintern-update.service <<UNIT
[Unit]
Description=RostKalkIntern Update
After=docker.service network-online.target
[Service]
Type=oneshot
User=$RUNAS
Environment=ROSTKALKINTERN_DIR=$DIR
ExecStart=$DIR/deploy/rostkalkintern-update.sh request
TimeoutStartSec=4h
UNIT
cat > /etc/systemd/system/rostkalkintern-update.path <<UNIT
[Unit]
Description=RostKalkIntern Update-Wunsch aus der Weboberfläche
[Path]
PathExists=$DIR/data/update/request
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/rostkalkintern-update-check.service <<UNIT
[Unit]
Description=RostKalkIntern nach neuer Version suchen
After=network-online.target
[Service]
Type=oneshot
User=$RUNAS
Environment=ROSTKALKINTERN_DIR=$DIR
ExecStart=$DIR/deploy/rostkalkintern-update.sh check
UNIT
cat > /etc/systemd/system/rostkalkintern-update-check.timer <<UNIT
[Unit]
Description=RostKalkIntern alle 6 Stunden nach neuer Version suchen
[Timer]
OnBootSec=5min
OnUnitActiveSec=6h
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now rostkalkintern-update.path rostkalkintern-update-check.timer
sudo -u "$RUNAS" ROSTKALKINTERN_DIR="$DIR" "$DIR/deploy/rostkalkintern-update.sh" check || true
echo "Update-Dienst eingerichtet für $DIR (läuft als $RUNAS)"
