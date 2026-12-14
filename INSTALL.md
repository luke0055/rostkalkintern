# RostKalkIntern installieren

Diese Anleitung richtet RostKalkIntern auf einem Linux-Server mit Docker ein, zum Beispiel auf der gemeinsamen VM „IBS-Tools“ neben GitterBox und GitterPuls. Jedes Tool hat dort seinen eigenen Ordner `/srv/<tool>`, seinen eigenen Port und seinen eigenen Datenordner.

| Tool | Ordner | Port |
|---|---|---|
| GitterBox | `/srv/gitterbox` | 8000 |
| GitterPuls | `/srv/gitterpuls` | 3000 |
| TorKonfigIntern | `/srv/torkonfigintern` | 8100 |
| RostKalkIntern | `/srv/rostkalkintern` | 8200 |

Alles läuft per SSH als normaler Benutzer in der Gruppe `docker`; `sudo` braucht es nur einmal für den Update-Dienst. Danach laufen Updates über den Knopf in RostKalkIntern (Einstellungen → ganz unten „Updates“).

## 1. Voraussetzungen auf der VM

Debian oder Ubuntu mit Docker und Docker Compose, der eigene Benutzer in der Gruppe `docker`, dazu `git`, `curl` und `openssl`. Prüfen:

```sh
docker compose version && git --version && groups | grep -q docker && echo passt
```

```sh
sudo mkdir -p /srv/rostkalkintern && sudo chown "$USER": /srv/rostkalkintern
```

## 2. Lese-Schlüssel für GitHub anlegen

Das Repo ist privat. Die VM bekommt für RostKalkIntern einen eigenen Schlüssel, der nur lesen darf (GitHub erlaubt einen Deploy-Key nur für ein Repo, darum nicht den von GitterBox, GitterPuls oder TorKonfigIntern nehmen):

```sh
ssh-keygen -t ed25519 -N "" -C "rostkalkintern-ibs-tools" -f ~/.ssh/rostkalkintern_deploy
cat >> ~/.ssh/config <<'CFG'
Host github-rostkalkintern
  HostName github.com
  User git
  IdentityFile ~/.ssh/rostkalkintern_deploy
  IdentitiesOnly yes
CFG
cat ~/.ssh/rostkalkintern_deploy.pub
```

Die ausgegebene Zeile (beginnt mit `ssh-ed25519`) auf GitHub eintragen:
Repo **rostkalkintern** → Settings → Deploy keys → Add deploy key, Titel z. B. „IBS-Tools“, **„Allow write access“ nicht ankreuzen**.

## 3. Holen und installieren

```sh
git clone git@github-rostkalkintern:luke0055/rostkalkintern.git /srv/rostkalkintern
cd /srv/rostkalkintern
./deploy/install.sh
```

Das Skript
- legt `.env` aus `.env.example` an (ohne Anmeldung, bleibt nur auf der VM),
- wechselt auf die stabile Version,
- baut und startet den Container `rostkalkintern` (Port 8200, änderbar über `RK_PORT` in `.env`),
- richtet mit `sudo` den Update-Dienst ein (prüft alle 6 Stunden, führt Updates auf Knopfdruck aus; läuft als dein Benutzer).

## 4. Öffnen und einstellen

Im Browser `http://<IP der VM>:8200` öffnen. Eine Anmeldung gibt es nicht; RostKalkIntern darum nur im Firmennetz betreiben.
Wer doch ein Passwort will: in `.env` `APP_PASSWORD=...` setzen und `cd /srv/rostkalkintern && docker compose up -d` (Benutzername beim Login egal).

Oben **Einstellungen**: Preisliste €/m², Zuschläge, Mindestpreise, Verpackung, Deckungsbeitrag und Grenzwerte. Änderungen gelten nach „Speichern“ sofort für alle.

## Bestehende Daten übernehmen (Umzug)

Alles steht im Ordner `data/` (`einstellungen.json`, `kalkulationen.json`). Zum Umziehen den Container stoppen, den Ordner kopieren und auf dem neuen Server `docker compose up -d`.

## Updates

**Einstellungen** → ganz unten **Updates**: zeigt die installierte und die neueste stabile Version samt Änderungen. „Auf x.y.z aktualisieren“ sichert Einstellungen und Kalkulationen (`data/update/vor-update-*.tar.gz`, die letzten 5 bleiben), baut neu und prüft, ob RostKalkIntern wieder antwortet. Klappt das nicht, läuft automatisch die alte Version weiter.

Stabil ist, was auf GitHub im Branch `stabil` liegt (Version steht in `VERSION`). Was nur in `main` liegt, wird nicht installiert.

Von Hand per SSH: `/srv/rostkalkintern/deploy/rostkalkintern-update.sh update` (Protokoll: `data/update/update.log`).

## Was wo liegt

| Pfad | Inhalt | im Repo? |
|---|---|---|
| `server.js`, `public/`, `Dockerfile`, `deploy/` | Programm | ja |
| `.env` | Port, ggf. App-Passwort | **nie** |
| `data/` | Einstellungen, Kalkulationen, Update-Status | **nie** |

Sicherung: `/srv/rostkalkintern/data` und `/srv/rostkalkintern/.env` sichern (die VM-Sicherung deckt das ab).
