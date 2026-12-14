# RostKalkIntern – IBS Gitterrost-Kalkulation

Pressroste kalkulieren (Statik nach Meiser, Preise nach IBS-Preisliste), mit Nummer speichern, PDF drucken.
Lukas (IBS GesmbH, ibs-gitter.at) programmiert nicht selbst: Schritte und Befehle einfach und vollständig erklären, auf Deutsch.

## Aufbau
- `server.js`: Node 22 ohne Zusatzpakete. Liefert `public/` aus, speichert `data/einstellungen.json` und `data/kalkulationen.json` (Nr. ab 1001), Update-Schnittstelle wie GitterPuls/TorKonfigIntern.
- `public/daten.js`: Werkswerte (`DEF`: Preisliste, Zuschläge, Marge) und Meiser-Tabellen (`STATIK`, fest).
- `public/calc.js`: Rechenkern (Statik, Grenzfälle, Preis), läuft auch in Node: `node tools/test.mjs` nach jeder Änderung.
- `public/app.js` (Kalkulation), `gespeichert.js`, `einstellungen.js`, `common.js`: Oberfläche mit Preact (`public/vendor/preact.mjs`), kein Build-Schritt.
- PDF = Browser-Druck (`@media print` in `app.css`), nur Schwarz-Weiß (IBS hat nur einen s/w-Drucker), max. 2 Seiten.
- `tools/vorschau.mjs`: eine HTML-Datei ohne Server (für Artifact-Vorschau).
- Quelle der Regeln: Account-Skill „gitterrost-kalkulation“ von Lukas. Ändert sich der Skill, Werte hier nachziehen.

## Betrieb
- Docker auf der VM „IBS-Tools“, `/srv/rostkalkintern`, Port 8200 (`RK_PORT`), Branch `main` = Arbeitsstand,
  `stabil` = installierbar, Version in `VERSION`, Update-Knopf (Einstellungen → Updates) über `deploy/rostkalkintern-update.sh`.
- Keine Anmeldung (nur Firmennetz); optional `APP_PASSWORD` in `.env`.
