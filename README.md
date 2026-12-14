# RostKalkIntern – Gitterrost-Kalkulation (IBS)

Internes Web-Tool zum Kalkulieren von Pressrosten: Positionen erfassen, Statik nach den Meiser-Belastungstabellen prüfen,
EK/VK nach der IBS-Preisliste rechnen, mit fortlaufender Nummer (ab 1001) speichern und als PDF (Schwarz-Weiß) drucken.

- Kalkulation: `/` (laden per Nummer oder `/?nr=1001`), Liste: `/gespeichert`, Einstellungen: `/einstellungen`
- Node 22 ohne Zusatzpakete, Daten als JSON in `data/`, Betrieb in Docker (siehe [INSTALL.md](INSTALL.md))
- Rechenkern prüfen: `node tools/test.mjs`; Vorschau ohne Server: `node tools/vorschau.mjs`

## Rechenregeln (aus der IBS-Kalkulation „Kalkulation_Gitterrost_Preis“, Blatt „Ab 01-10-26“)

- Grundpreis = Tragstablänge × Füllstablänge (m²) × €/m² aus der Preisliste (Pressrost feuerverzinkt).
- Zuschläge auf den Grundpreis: Gleitschutz R11 +5 %, R12 +10 %; Mindergröße je Stück ≤ 0,25 m² +50 %, ≤ 0,50 m² +30 %, ≤ 0,70 m² +10 %.
- Aussparungen je Ausschnitt nach Einfassungslänge (innen 2·(b+h), Rand h+2·b): ab 0,5 lfm €/lfm, darunter €/Stk; TS 2–3 mm 22,00 €/lfm bzw. 12,50 €, TS 4–5 mm 33,00 €/lfm bzw. 16,00 €.
- Antrittskante 7,50 €/lfm. Mindestpreis je Stück TS 2–3 mm 39,90 €, TS 4–5 mm 53,00 € (Regel einstellbar: wie Excel nur Mindestpreis, oder Mindestpreis + Aussparungen).
- Verpackung 25,00 € je Auftrag. VK = EK ÷ (1 − 20 % DB), je Stück gerundet.

## Statik (MEISER Belastungstabellen, Pressrost MW 33,3 × 33,3, S235)

- Stützweite = lichte Weite = Tragstablänge − 2 × Auflager (Auflager = Rosthöhe, mind. 30 mm, wenn nicht angegeben); Zwischenwerte → nächstgrößere Spalte.
- Begehbar: FP (200 × 200) ≥ 1,5 kN (Betrieb) bzw. 2,0 kN (Publikum/Gehweg). Befahrbar: erforderlicher Tragstab je Fahrzeug/Stapler.
- Maschen 33×11 / 33×16: Tabelle liegt auf der sicheren Seite. Tragstabteilung 22,2 / 44,4: nur Überschlag (×1,5 / ×0,75), befahrbar bei 44,4 nicht abgedeckt.
- Grenzfall (ACHTUNG): lichte Weite ≤ 50 mm unter einer Spalte, Auflager nur angenommen, oder FP < 15 % über dem Kriterium. Dann rechnet das Tool Variante B (trägt auch bei ungünstiger Annahme) mit Mehrpreis.
- Gewicht je Stück wird aus den Stahlquerschnitten gerechnet (ca.-Wert, +8 % Zink); über 50 kg Hinweis auf Teilung.
