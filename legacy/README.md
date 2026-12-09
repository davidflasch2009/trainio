# Trainio

link: https://davidflasch2009.github.io/trainio/

Workout-Tracker, Trainingsplan-Builder und Progress-Tracker als PWA ohne Build-Step
(`index.html` + `css/*.css` + `js/*.js`, direkt so auslieferbar).

- Läuft sofort im **lokalen Modus** (Daten im Browser), auch ohne Firebase. In mehreren Tabs gleichzeitig offen?
  Kein Problem – Änderungen aus allen Tabs werden zusammengeführt, keiner überschreibt den anderen.
- Mit Firebase: Anmeldung mit Google oder GitHub + Sync zwischen iPhone und Laptop (Firestore, offline-fähig).
- Diagramme: Chart.js 4 · PDF-Export: jsPDF 2 · beide lazy per CDN geladen.

> **Lizenz: Alle Rechte vorbehalten.** Der Code ist zum Ansehen öffentlich, und die App darf unter dem Link
> oben privat genutzt werden. Fehler und Ideen gern als [Issue](https://github.com/davidflasch2009/trainio/issues).
> Kopieren, Verändern, Weitergeben, selbst Hosten oder kommerzielle Nutzung nur mit Erlaubnis – siehe [LICENSE](LICENSE).

## App-Icons

Unter **Mehr → Darstellung → App-Icon** gibt es 6 Icons (ohne Namen, nur das Bild): das Original-Logo,
ein silbernes T, ein T mit Wellenlinien, Känguru, Panther und Widder.
**Weitere Icons einsetzen:** neuen Ordner `icons/<Nummer>/` mit denselben Dateien wie die anderen anlegen
(`manifest.json` aus einem anderen Icon-Ordner kopieren): `icon-192.png`, `icon-512.png` (abgerundete Kachel,
Rand transparent), `icon-maskable-192.png`, `icon-maskable-512.png` (vollflächig, Motiv in den inneren 80 %),
`apple-touch-icon.png` (180 × 180, vollflächig). Dann die Nummer in `js/core.js` bei `APP_ICONS`, die Anzahl in
`sw.js` und die erlaubten Nummern im Kopf-Skript von `index.html` ergänzen. Danach `python3 tools/release.py <version>`.

- **Sofort:** Browser-Tab und Seitenleiste.
- **iPhone:** Das Icon wird beim Hinzufügen zum Home-Bildschirm festgelegt. In der Home-Bildschirm-App führt
  „Auf dem Home-Bildschirm übernehmen“ durch: Safari mit `?icon=N` öffnen → Teilen → Zum Home-Bildschirm → neue
  App prüfen → alte löschen (vorher anmelden oder Backup, sonst gehen lokale Daten verloren).
- **Android:** Jedes Icon hat ein eigenes Manifest mit derselben App-Identität; Chrome übernimmt das neue Icon
  meist innerhalb eines Tages (evtl. mit Rückfrage), sofort bei Neuinstallation.

## Workout-Score

Kraftworkouts erhalten einen Workout-Score. Cardio-Einheiten bleiben ohne Bewertung.
Bei gemischten Workouts zählen nur die Kraftübungen.

Nach einem bewerteten Workout füllt sich ein Ring in der Akzentfarbe, in der Mitte zählt der **Score (0–100)** hoch –
je höher der Score, desto länger dauert es und desto stärker bremst die Zahl am Ende ab. **Bei 100** wird der
Ring golden, leuchtet auf und die Zahl springt, dazu Konfetti und Vibration (im Workout-Detail nur der
Gold-Ring). Im Ring steht nur die Zahl. **Ring antippen** klappt die Aufschlüsselung auf (eingeklappt sieht man
Dauer, Volumen, Sätze und RPE):
- **Fortschritt (45):** pro Übung der Vergleich mit dem letzten Mal (60 % e1RM + 40 % Volumen). Deutlich besser (≥ +2,5 %)
  volle Punkte, etwas besser 85 %, gleich 60 %, etwas schlechter 35 %,
  bis −8 % 15 %, darunter 0. Ein besseres e1RM zählt mindestens wie „gleich“.
- **Erledigt (35):** erledigte Arbeitssätze ÷ geplante.
- **Anstrengung (20):** RPE je Satz, volle Punkte bei RPE 7–9.
- **e1RM-Bonus:** +3 je neuem e1RM-Rekord, höchstens +9 (Score bleibt bei max. 100). Andere PRs (Gewicht, Volumen,
  Wiederholungen) erscheinen in der Liste „Neue PRs“, zählen aber nicht für den Bonus.

Fehlt ein Teil (kein Vergleich, kein RPE), wird auf 100 hochgerechnet. Der Score wird aus den gespeicherten
Workouts berechnet – das gilt auch für alte und importierte Einheiten. Zu sehen beim Abschluss, im Workout-Detail und als
Verlauf in Fortschritt → Übersicht („Workout-Score“).

## Workout teilen

Der Teilen-Knopf (beim Abschluss und im Workout-Detail) erstellt ein **Bild im Story-Format 9:16**
(1080 × 1920) im eigenen Design – Farben, Akzent und Schrift des gewählten Themes.
Liquid Glass zeigt zum Beispiel den Aurora-Hintergrund. Darauf: Name, Datum, Score-Ring (bei 100 in Gold),
Dauer, Volumen, Sätze, PRs und je Übung der beste Satz – PRs mit Pokal. Bei vielen Übungen wird der Ring
kleiner; was nicht passt, steht als „+ N weitere“. In der Vorschau: **Bild teilen** (Teilen-Menü, dort auch
„Bild sichern“) bzw. **Bild speichern**, wo der Browser keine Bilder teilen kann, oder **Als Text** (wie bisher).

## App-Start

Während die App lädt, macht eine kleine Strichfigur Klimmzüge. Mit reduzierter oder ausgeschalteter Bewegung steht sie still. Der Ladebildschirm hat den Hintergrund deines Designs, die Figur die Akzentfarbe – so gibt es beim Erscheinen der App keinen Farbsprung. Die Farben merkt sich die App beim Start je Hell/Dunkel bzw. Tageszeit (Tag & Nacht); beim allerersten Start ist er schlicht dunkel oder hell. Sobald die lokale Ansicht bereit ist, verschwindet sie. Nach vollständiger Offline-Installation öffnet Trainio die gespeicherte Startseite direkt, auch bei schwacher Verbindung.

## Meldungen

Unter **Mehr → Meldungen → Meldungen anzeigen** lassen sich alle kurzen Meldungen am oberen Bildschirmrand ausschalten, auch im Workout. Damit entfällt auch der Knopf „Rückgängig“ in den Meldungen. Bei eingeschalteten Meldungen gibt es Gruppen für Bestätigungen
(„Gespeichert", „Gelöscht" … – standardmäßig aus), Workout-Ablauf, PRs & Ziele, Verbindung & Sync, App-Updates.
Fehler, Hinweise („Bitte ein Gewicht eintragen") und Meldungen mit Knopf („Rückgängig") sind bei eingeschaltetem Hauptschalter gruppenunabhängig sichtbar. Jede Meldung
schließt sich per Antippen oder **Wegwischen** (nach oben oder zur Seite; kurzes Ziehen federt zurück).

**Rückgängig statt Rückfrage** (wie bei iOS): Löschen und Zurücksetzen passiert sofort, die Meldung bietet einige
Sekunden lang **„Rückgängig“** an und stellt dann alles genau wieder her. Das gilt für Workouts (samt Plan-Tagen),
Pläne (samt aktivem Plan), Workouts im Verlauf (Bestwerte werden neu berechnet), Übungen (samt ihren Plätzen in deinen
Workouts), Körper-Einträge mit Foto, Phasen, Ruhepuls-/VO2max-Einträge, den Herz-Plan, „Darstellung zurücksetzen“
sowie im Workout für „Übung entfernen“ und „Workout abbrechen“ (die Meldung bleibt hier länger stehen). Weiter
nachgefragt wird nur bei Unumkehrbarem und bei Konto-Aktionen: alle Daten löschen, Backup einspielen, Import
zurücknehmen, Abmelden/Anmeldung trennen und beim Beenden des Workouts (einstellbar).

## Animationen

Ruhig wie iOS. Alle Animationen folgen **Mehr → Darstellung → Animationen** (Voll / Reduziert / Aus) und
„Bewegung reduzieren“ des Systems:
- **Tab-Wechsel** sind wie bei iOS sofort da – ohne Überblenden, nichts zuckt. Nur das Tab-Symbol hüpft kurz.
- **Antippen:** Knöpfe, Karten, Listen und die Tab-Leiste geben wie bei iOS nach einem Wimpernschlag leicht nach und
  federn weich zurück; ein schneller Tipp ist kurz sichtbar, beim Losscrollen zuckt nichts.
- **Unterseiten:** Gruppen im Mehr-Tab (und die Übungs-Bibliothek über Mehr) gleiten sanft von rechts herein,
  zurück von links – sofort beim Antippen, ohne Verzögerung (bewusst ohne View Transitions, die in Safari vor jedem
  Wechsel erst ein Bild der alten Seite anfertigen). Ist der große Titel weggescrollt, steht er klein
  in der oberen Leiste. In der installierten iPhone-App: **vom linken Rand nach rechts wischen** = zurück, die Seite
  folgt dem Finger, darunter liegt schon die echte Übersicht (kurz ziehen und loslassen = bleiben). Auf dem iPhone legt
  Trainio dafür keine Verlaufs-Einträge an – sonst wischt iOS zusätzlich selbst durch den Verlauf (auch vorwärts). Weil nur eine Kopie
  der Seite weggezogen wird, muss am Ende nichts ausgetauscht werden – nichts flackert.
- **Menüs von unten** (Workout starten, ⋯ usw.) kommen mit einer weichen iOS-Feder hoch, die Seite dahinter wird leicht
  abgedunkelt und bleibt gleich groß. Wegwischen folgt dem Finger (nach oben nur mit Widerstand); ein schneller
  Schnipp oder weit genug ziehen schließt – das Fenster gleitet mit Fingertempo hinaus –, sonst federt es zurück.
- **Rückfragen** („Workout beenden?“, „Löschen?“ …) erscheinen mittig wie iOS-Alerts; bei langen Beschriftungen
  stehen die Knöpfe untereinander.
- **Haptik auf dem iPhone:** Web-Apps können dort nicht vibrieren – ab iOS 18 gibt ein unsichtbarer iOS-Schalter
  ein kurzes Tippen (Satz abhaken, Stepper, Schalter in den Einstellungen). Abschaltbar über „Vibration“.
- **Details** (Workout aus Startseite/Verlauf, Übung) kommen als Fenster von unten. **Workout starten** zoomt ins
  Workout, **Beenden** wieder heraus.
- **Design wechseln:** Alles stellt sich in einem Schritt um (keine halb umgefärbten Flächen).
- **Scrollen:** Am Anfang und Ende gibt die Seite wie bei iOS etwas nach; die Fortschritt-Leiste haftet genau dort,
  wo sie steht.
- **Wischen zwischen Bereichen:** Im Fortschritt (Übersicht, Kraft, Volumen …) und im Training (Pläne, Verlauf)
  seitwärts wischen – der Inhalt folgt dem Finger, am ersten/letzten Bereich federt er nur nach. Auf Diagrammen,
  Chips, Tabellen und im Kalender behalten die eigenen Gesten Vorrang.
- **Zahlen zählen hoch** (Startseite, Fortschritt, Workout-Abschluss) und **rollen bei + und −** wie ein Zählwerk.
- **Diagramme** werden beim Öffnen sofort und in voller Bildschirmschärfe gezeichnet (nie mitten im Scrollen –
  das machte sie auf dem iPhone unscharf) und bauen sich dabei kurz auf.
- **Workout:** Beim Abhaken zeichnet sich das Häkchen selbst, die Zähler (Übung „1/3 → 2/3“ und Sätze oben) rollen
  eine Stelle weiter (beim Zurücknehmen zurück). Fertige Übungen klappen sanft zu, die nächste sanft auf, die Karten
  darunter gleiten mit; der Fortschrittsbalken füllt sich weich und leuchtet bei 100 % auf.
- **Pausen-Leiste:** gleitet von unten herein, Ring läuft ab, die letzten 3 Sekunden pulsieren, am Ende stupst sie
  einmal sanft an; beim Beenden gleitet sie nach unten weg.
  Läge der nächste Satz (mit „Satz erledigt“) darunter, rückt die Ansicht ihn knapp darüber (wenn „Scrollen“ an ist).
- **Workout-Abschluss:** Abzeichen springt, Haken zeichnet sich, die Werte-Kacheln erscheinen nacheinander, neue PRs
  mit Glanz.

## Designs & Darstellung

Unter **Mehr → Darstellung** gibt es 7 Designs, jedes in **Hell und Dunkel**
(oder automatisch nach System / Uhrzeit) – nur „Tag & Nacht“ wechselt von selbst mit dem Sonnenstand:

| Design | Look |
| --- | --- |
| Trainio | Nachtblau & Kreide wie ein Vereinstrikot, Gold für Rekorde, feine doppelte Nadelstreifen; Zahlen in einer schmalen Sportschrift (Standard) |
| Liquid Glass | Glas-Material mit Unschärfe & Wallpaper, wie iOS 26 |
| Pure | Reines Schwarz & Weiß, Systemschrift, Buttons schwarz/weiß, Akzent nur wo nötig |
| Plakat | Schweizer Sportplakat: strenges Raster, große Grotesk-Zahlen (Helvetica Neue auf iPhone/Mac, sonst Archivo), Schwarz-Weiß & Signalrot. Linien statt Karten, eckig, keine Schatten, keine Verläufe; Auswahl schwarz, Rot nur für Aktionen. Auch das Teilen-Bild im Plakat-Stil. Ecken, Akzentfarbe, Schrift, Dichte, Kontrast und Tab-Leiste lassen sich trotzdem frei einstellen |
| Fokus | Schwarz-weiß und ruhig: nur Schwarz, Weiß und Grau (auch Knöpfe, Diagramme und Konfetti), Systemschrift, keine Effekte – Farbe tragen nur Signale wie Rot/Grün für schlechter/besser und Fehler. Im Workout **Spotlight**: nur die aktuelle Übung ist voll da (die anderen treten zurück, antippen holt sie nach vorn), der nächste offene Satz hat eine feine Linie, erledigte Sätze sind gedimmt |
| Schlicht | Extrem schlicht in reinem Schwarz & Weiß, in der ganzen App: keine Karten, Flächen und Schatten – Gliederung nur durch Abstand und feine Linien, Aktionen als Text statt farbiger Knöpfe. Auswahl (Umschalter, Filter, Tabs) als Text, fett mit Linie darunter; Eingabefelder nur mit Linie; keine Symbol-Kästchen und keine Versal-Beschriftungen. Die Startseite zeigt die Kennzahlen als Textzeilen und die letzten Workouts als einfache Liste, die Tab-Leiste nur die Namen. Konfetti und Teilen-Bild ebenfalls schwarz-weiß |
| Tag & Nacht | Der Himmel als Hintergrund, in vier Phasen: **Dämmerung** (Lavendel & Pfirsich), **Tag** (Himmelblau, Sonnengelb), **Sonnenuntergang** (Violett & Orange, dunkel) und **Nacht** (Nachtblau, Mondsilber, Sterne). Siehe unten |

**Tag & Nacht** im Detail:
- **Wechselt von selbst** mit dem echten Sonnenstand: Sonnenauf- und -untergang werden aus Datum und Zeitzone
  berechnet (ohne Standort-Abfrage; z. B. Europe/Vienna → Wien). Dämmerung ab 45 min vor Sonnenaufgang, Tag ab
  60 min danach, Sonnenuntergang ab 50 min vor dem Untergang, Nacht ab 45 min danach. Hell/Dunkel ergibt sich daraus –
  statt „Modus“ zeigt die Darstellung deshalb **Tageszeit**: ein Farbband über 24 Stunden mit „jetzt“-Markierung,
  die vier Phasen mit Uhrzeit, Sonnenauf-/-untergang und Mondphase.
- **Der Himmel wandert fließend** mit der Uhrzeit: Farbverlauf, Sonne auf ihrem Tagesbogen (im Winter flacher),
  Mond mit **echter Mondphase**, funkelnde Sterne und gelegentlich eine Sternschnuppe, ziehende Wolken und Berge am
  Horizont, hinter denen die Sonne untergeht. Jede Himmelsfarbe wird so weit aufgehellt bzw. abgedunkelt, dass Text
  darauf immer lesbar bleibt (oben mindestens 7:1).
- Phasenwechsel ohne Neustart (jede Minute und beim Zurückkehren in die App, sanft überblendet – nicht mitten in
  einer Eingabe). **Zeitraffer** unter Darstellung → Tageszeit: ein ganzer Tag in 12 Sekunden.
- Weich & rund: Milchglas-Karten, schwebende Tab-Leiste, Titel und große Zahlen in der weichen Fraunces,
  auf der Startseite der nächste Sonnenauf- oder -untergang. Auch das Teilen-Bild zeigt den Himmel von jetzt.
- Ecken, Akzentfarbe, Schrift, Dichte, Kontrast und Tab-Leiste lassen sich wie überall frei einstellen.

Wer vorher eines der entfernten Designs (Lernio, Mono, Brutal, Soft, Neon, Terminal, Paper, Iron, Carbon) genutzt
hat, landet automatisch bei Trainio.

Dazu einstellbar: Akzentfarbe (12 Vorgaben oder eigene Farbe – Kontrast wird automatisch
angepasst), Glas-Hintergrund & Unschärfe, Ecken, Schrift, Textgröße, Dichte, hoher Kontrast,
Tab-Leiste (klassisch/schwebend, mit/ohne Beschriftung), Start-Tab, Animationen, Vibration,
Konfetti und Inhalte der Startseite. Diese Einstellungen gelten in jedem Design – auch dort, wo das Design selbst
etwas vorgibt (z. B. „Ecken: Rund“ im eckigen Plakat).
**Lesbarkeit:** Jeder Text erreicht in allen Designs und Modi mindestens den WCAG-Kontrast 4,5:1, auch blasse
Nebeninfos und Haupt-Buttons. Auf 320 px schmalen Displays mit Text XL ragt nichts über den Rand, und Dialoge
lassen sich vollständig mit der Tastatur bedienen: Fokus im Dialog, Escape schließt zuerst nur die offene Auswahl.

**Startseite** (Mehr → Darstellung → Startseite): Statistik-Kacheln frei wählen und sortieren (je zwei nebeneinander,
beliebig viele), die Karte „Herz diese Woche“ ein-/ausblenden und die Zahl der letzten Workouts. 17 Kacheln:
- **Training:** Streak, Volumen, Sätze und Trainingszeit (diese Woche, Vergleich mit der Vorwoche bis zum gleichen Tag),
  Workouts gesamt, Workouts im Monat (mit Vormonat), Letztes Workout (antippen öffnet es), Nächstes Training
  (antippen startet), Konsistenz (Wochenziel erreicht in den letzten 8 Wochen), Ø Score.
- **Kraft & Körper:** PRs der letzten 30 Tage, **Kraft einer Übung** (geschätztes 1RM einer frei wählbaren Übung,
  Veränderung in 4 Wochen – Übung über „Übung“ in der Auswahl ändern), Körpergewicht (Veränderung in 4 Wochen).
- **Cardio & Herz:** Cardio-Minuten der Woche, Ruhepuls (antippen = messen), VO2max mit Einordnung, Herz-Woche
  (Herz-Plan: Einheiten, Zone 2, hart).
Kacheln mit Ziel springen beim Antippen in den passenden Fortschritt-Bereich.

## Workout-Ansicht

- **Ziel** pro Übung unter dem Namen („2 × 4–8 · 80 kg“, ein ↑ heißt: die App schlägt mehr Gewicht vor) –
  antippen öffnet den Ziel-Editor (Satzanzahl, Wdh.-Bereich, Gewicht, Pause, Notiz – optional auf alle offenen
  Sätze übertragen). Notizen aus „Meine Workouts“ stehen direkt unter der Übung.
- **Liste** (alle Übungen) oder **Fokus** (eine Übung, große Eingaben mit ±, vor/zurück).
- **Übersicht**: alle Übungen mit Ziel & erledigten Sätzen, umsortieren, Ziele ändern.
- **Satz-Typen**: Aufwärmen (W), Drop-Satz (D), bis Muskelversagen (F).

## Meine Workouts & Trainingsplan

- Es gibt keine vorgegebenen Pläne – alles erstellst du selbst unter **Training**.
- **Meine Workouts**: Name + Übungen (Sätze, Wdh., Pause, Notiz), z. B. „Push", „Beine".
- **Trainingsplan**: für jeden Wochentag eines deiner Workouts oder Ruhetag. Start und
  „Nächstes Training" richten sich danach; die Konsistenz zählt die geplanten Tage.
- **Starten** nur über den Start-Tab („Workout starten“): nächstes Plan-Workout, eines deiner
  Workouts, Übungen wählen, leeres Workout oder letztes wiederholen. Jedes Workout lässt sich
  über ⋯ → „Als Workout speichern" unter „Meine Workouts" ablegen.

## Aufwärmsätze & Scheibenrechner

- **Mehr → Training → Aufwärmsätze**: Prozent vom Arbeitsgewicht und Wdh. pro Aufwärmsatz frei
  einstellen (bis zu 6 Stufen, Vorlagen Kurz/Standard/Kraft, optional zuerst leere Stange).
- **Mehr → Training → Scheiben & Stange**: verfügbare Scheiben (kg/lb) und Stangengewicht festlegen.
- Der **Scheibenrechner** zeigt die Beladung pro Seite mit Anzahl je Scheibe, Zielgewicht mit
  ±-Tasten und – falls nicht exakt ladbar – das nächste machbare Gewicht.
- **Im Workout** öffnet er sich mit dem **aktuellen Satz** (erster offener Satz der Übung): Ist bei Bankdrücken
  Satz 1 erledigt, steht sofort das Gewicht von Satz 2 drin – eingetragen, sonst wie im Feld vorgeschlagen
  (letztes Mal, Ziel, Satz davor). Mit ‹ › wechselst du den Satz, „… für Satz 2 übernehmen“ trägt ein
  geändertes Gewicht direkt ein. Gilt für ⋯ → „Sätze & Pause“ an der Übung, „Scheiben“ am Satz und **Mehr → Tools**, solange ein
  Workout läuft.

## Workout-Eingabe

- **Eine klare Eingabe:** pro Satz nur Gewicht, Wdh. und Haken. Über ⋯ lassen sich Aufwärmsätze hinzufügen,
  das Trainingsziel ändern und Werte vom letzten Mal übernehmen (wenn verfügbar). „Details & Verlauf“ steht unter
  „Übung verwalten“. Weitere Aktionen stehen unter
  „Sätze & Pause“, „Notizen & Technik“ und „Übung verwalten“. Bei Cardio gibt es die Gruppen „Notizen“ und
  „Übung verwalten“. Die Gruppen gleiten beim Öffnen und Schließen kurz auf und zu, wenn volle Animationen aktiviert sind. Die frühere „ausführliche Eingabe“ gibt es nicht mehr – wer dort
  RPE eingetragen hat, bekommt automatisch die RPE-Spalte (Mehr → Workout → RPE-Spalte).
- **Eigene Zahlentastatur** (Handy/Tablet mit Touch): Ein Tipp auf Gewicht, Wdh., Sekunden oder einen Cardio-Wert
  öffnet statt der Handy-Tastatur eine große Zahlentastatur:
  - **± passend zum Feld**: Gewicht in deinem Gewichtsschritt (z. B. ±2,5 kg), Wdh. ±1, Sekunden ±5 s,
    Cardio-Dauer ±1 min (Komma-Taste wird zu „:“ für 30:15), Distanz ±0,5 km.
  - **„Weiter“** springt Gewicht → Wdh. (→ rechts); im letzten Feld heißt die Taste **„Abhaken“**: Satz erledigt,
    Pause startet, und die Tastatur steht gleich im nächsten Satz der Übung.
  - Der **erste Tipp ersetzt** den Wert im Feld (82,5 → „8“ ergibt 8, nicht 82,58). ⌫ löscht eine Stelle,
    gedrückt halten löscht alles.
  - Schließen mit ⌄, Tipp daneben oder nach unten wischen – die Tastatur folgt dabei dem Finger und federt bei
    kurzem Ziehen zurück. Die Pausen-Leiste rückt über die Tastatur, der aktive Satz bleibt sichtbar. Schließt sich
    die Tastatur nach „Abhaken“ (nächste Übung), gleitet die Leiste gleich mit nach unten.
  - Bewegung wie auf dem iPhone: Die Tastatur federt herein wie die Fenster der App, Seite und Pausen-Leiste gleiten
    im selben Takt mit, Tasten leuchten sofort beim Antippen auf, bei ± rollt die Zahl, und „Weiter“ blendet weich
    zu „Abhaken“ über. Bei „Animationen: Reduziert/Aus“ entsprechend ruhiger. Passt sich jedem Design an.
  - Ausschalten: **Mehr → Workout → Eigene Zahlentastatur**. Am Computer (Maus) gibt es sie nicht.
- **Letztes Mal als Platzhalter**: Was du beim letzten Mal pro Satz gemacht hast, steht grau in den
  Feldern (nicht als Text, keine zusätzliche „Letztes Mal“-Zeile). Der Pfeil-Knopf neben dem Satz übernimmt die
  Werte als Text, ⋯ → „Letztes Mal übernehmen“ macht das für alle leeren Sätze der Übung. Der Haken übernimmt leere Felder
  ebenfalls automatisch.
  Wer lieber alles direkt als Text vorausgefüllt haben will: **Mehr → Workout → Werte als Text vorausfüllen**.
- **Einseitige Übungen (links/rechts)**: z. B. Bulgarian Split Squat oder einarmiges Rudern. Pro Satz
  gibt es dann ein Feld für links und eins für rechts – rechts leer lassen = wie links. Einstellbar im
  Workout über ⋯ → „Sätze & Pause“ → „Einseitig", in „Meine Workouts" über den L/R-Schalter und beim Bearbeiten einer Übung.
  Volumen zählt beide Seiten, Kraftwerte (e1RM, PRs) die schwächere Seite.
- **Nur aktuelle Übung offen** (Standard): fertige und kommende Übungen sind zugeklappt
  (Name + Sätze bzw. Ziel). Ist eine Übung fertig, klappt sie zu und die nächste öffnet sich;
  antippen öffnet jede Übung direkt. Abschaltbar unter **Mehr → Workout**.

## Cardio

- **Eigener Übungstyp**: Statt Sätze × Sekunden gibt es pro Cardio-Übung einen Block mit
  **Dauer + Distanz (km)**. Die Geschwindigkeit in **km/h** rechnet die App aus. Optional kommt **Stufe** bzw.
  beim Laufband **Steigung (%)** dazu. Geräte ohne Distanz (Stepper, HIIT, Seilspringen …) haben
  **Dauer + Stufe**, Sportarten (Fußball, Tennis, Klettern …) nur die **Dauer**. Über „+ Abschnitt“ kannst du mehrere
  Teile eintragen (z. B. 5 min warm, 20 min schnell).
- **Dauer eingeben**: `30` = 30 min, `30,5` = 30:30, `30:15` = 30 min 15 s, `1:05:00` = 1 h 5 min.
- **Letztes Mal** steht als Platzhalter in den Feldern, „Übernehmen“ trägt es ein.
- **Cardio** über „Workout starten“ auf dem Start-Tab (eigene Einheit, direkt unter dem heutigen Workout)
  bzw. **Cardio**-Knopf im laufenden Workout
  (z. B. nach dem Krafttraining). Zuletzt genutzte Arten stehen oben.
- **48 Cardio-Arten**: Laufband, draußen laufen, Gehen, Wandern, Nordic Walking, Rad (Ergometer, draußen,
  Spinning, MTB), Rudern, SkiErg, Crosstrainer, Stepper, Schwimmen, Kajak/SUP, Inliner, Langlauf, HIIT,
  Tabata, Boxen, Tanzen, Klettern, Ballsportarten u. v. m. Eigene Cardio-Übungen: Erfassung „Cardio“
  und Felder wählen (Dauer + Distanz / Dauer + Stufe / nur Dauer).
- **Fortschritt → Cardio**: Minuten & km pro Woche, Tempo-Verlauf (km/h) je Art mit Trend,
  Verteilung nach Art und Bestleistungen (längste Einheit, weiteste Distanz, schnellstes Tempo).
  Neue Bestleistungen werden nach dem Workout gefeiert.
- **Getrennt von Kraft**: Cardio zählt nicht in Volumen, Satzanzahl, Muskel-Heatmap oder Push/Pull.
  Reine Cardio-Tage zählen nicht für Streak, Wochenziel und Konsistenz.

## Herz & Ausdauer

Fürs Herztraining (besserer Ruhepuls, höhere VO2max) – ganz ohne Uhr oder Brustgurt. Eine Web-App darf
Apple Health nicht lesen, deshalb misst bzw. schätzt Trainio selbst. Alles unter **Fortschritt → Herz & Cardio**,
abschaltbar unter Mehr → Tabs & Funktionen („Herz & Ausdauer“).
- **Ruhepuls messen** (morgens nach dem Aufwachen, im Liegen): **im Takt tippen** – bei jedem ertasteten Schlag
  auf den großen Kreis tippen, nach 20 Schlägen steht der Wert (Doppel-Tipper und verpasste Schläge werden
  herausgerechnet) – oder **30 Sekunden zählen**: Ton, 30 s Countdown, Ton, gezählte Schläge eintragen (× 2).
  Oder den Wert direkt eintragen. Ein Wert pro Tag, alle Werte unter „Alle Werte“ (löschbar).
  Verlauf als Ø der letzten 7 Tage plus einzelne Messungen, optional mit Ziel-Linie.
- **VO2max** ohne Uhr geschätzt nach Uth et al. (2004): 15,3 × Maximalpuls ÷ Ruhepuls (Ø 7 Tage) – ein Richtwert
  (etwa ±10 %), der Trend zählt. Gemessene Werte (z. B. Leistungsdiagnostik) lassen sich eintragen und haben
  Vorrang. Einordnung von „sehr niedrig“ bis „ausgezeichnet“ nach Alter und Geschlecht (Shvartz & Reibold).
- **Pulszonen** 1–5 aus Maximal- und Ruhepuls (Karvonen) mit Gefühl („ganze Sätze sprechen“ = Zone 2).
  Maximalpuls aus dem Alter geschätzt (208 − 0,7 × Alter, Tanaka) oder selbst eingetragen
  (**Mehr → Konto & Profil**: Geburtsjahr, Maximalpuls).
- **Intensität im Workout**: Bei jeder Cardio-Übung **locker / mittel / hart** und optional **Ø Puls**
  (z. B. vom Griff-Sensor am Gerät) – dann steht die Zone daneben. Fortschritt: **Intensität pro Woche**
  (Minuten locker / mittel / hart) und Anteil locker – bewährt sind etwa 80 % locker, 20 % hart.
- **Intervall-Timer** („Intervalle“ unten in der Cardio-Übung oder „Intervall-Timer“ im Herz-Bereich):
  Vorlagen **4 × 4 min** (norwegisch), **8 × 1 min**, **10 × 30 s** oder eigene Zeiten (Aufwärmen, hart, locker,
  Runden, Abwärmen). Großer Countdown mit farbigem Ring, Phasen-Leiste, Ton + Vibration beim Wechsel, kurze Töne in
  den letzten 3 Sekunden, Pause, „Nächste Phase“. Läuft weiter, wenn das Fenster zu ist (Anzeige in der Karte)
  und auch nach dem Neuladen. Am Ende wird die Zeit als erledigter Abschnitt eingetragen und die Übung als
  „hart“ markiert.
- **Herz-Plan** (erst da, wenn du ihn aktivierst – im Herz-Bereich oder unter Mehr → Training): Wochenziel aus
  Einheiten (Cardio ab 10 min), davon hart und Minuten locker (Zone 2), optional Ziel-Ruhepuls und Ziel-VO2max
  (als Linie in den Diagrammen). Fortschritt der Woche auf der Startseite („Herz diese Woche“) mit Knöpfen für
  Ruhepuls und Intervalle. Beenden jederzeit, die Werte bleiben.
- **Startseite** (Mehr → Darstellung → Startseite): Kacheln „Ruhepuls“, „VO2max“ und „Herz-Woche“; die Karte
  „Herz diese Woche“ lässt sich ausblenden (auch im Herz-Plan: „Auf der Startseite zeigen“).

## Form-Fix

Wer bewusst mit weniger Gewicht trainiert, um die Technik zu verbessern (z. B. 80 statt 90 kg, dafür sauber), wird
dafür nicht bestraft: im Workout bei der Übung **⋯ → Notizen & Technik → Form-Fix** (optional mit Notiz, z. B. „tiefer, Rücken gerade“).
- **Workout-Score:** Die Übung zählt in diesem Workout neutral („gleich geblieben“) statt als Rückschritt.
- **PRs starten neu:** Das Workout mit dem Form-Fix setzt neue Startwerte, danach wird jede Steigerung wieder als PR
  gefeiert (82,5 kg mit guter Form = PR). Die alten Bestwerte bleiben als „vor Form-Fix“ auf der Übungs-Seite sichtbar.
- **Fortschritt → Kraft:** Alle Werte bleiben sichtbar, Werte vor dem Fix blass, beim Fix eine Linie „Form-Fix“.
  Bestes 1RM, Veränderung, Trend, Kraftzuwachs, Vergleich, Rep-Maxima, Intensität und „Tage seit letztem PR“ rechnen
  ab dem Form-Fix. Auch Kraftziele zählen ab dort.
- Der Steigerungs-Vorschlag der Übung verschwindet beim Setzen; „Form-Fix entfernen“ im selben Menü nimmt ihn
  zurück (auch nachträglich über „Bearbeiten“ im Workout). Im Workout-Detail steht ein „Form-Fix“-Abzeichen.
- **Nur ein Satz:** Satznummer antippen → **Form-Fix (nur dieser Satz)** – z. B. Satz 2 bewusst leichter und sauber.
  Der Satz zählt als erledigt und im Volumen, aber nicht gegen dich: nicht beim Vergleich mit dem letzten Mal im Score
  (Volumen wird dann pro normalem Satz verglichen), nicht bei 1RM, Max-Gewicht, Rep-Maxima, PRs und
  Steigerungs-Vorschlag. Die Satznummer bekommt einen orangen Rand, darunter steht „Form-Fix bei Satz 2“.

## Phasen & Ziele

- **Fortschritt:** Der aktive Tab ist fett und unterstrichen. Unter den Tabs öffnet die Zeile „Zeitraum“ die
  Auswahl für feste Zeiträume, einen eigenen Datumsbereich oder eine Trainingsphase. Beim Tabwechsel bleibt die Auswahl erhalten.
- **Phasen** (Fortschritt → Zeitraum → Neue Phase): Name, Typ (Bulk / Cut / Erhalt / Sonstiges), Start und optional Ende.
  Eine gewählte Phase begrenzt die Auswertungen auf ihren Zeitraum. Die Zeitraumwahl ist schlicht wie die Tab-Zeile:
  oben eine Zeile 4 W · 3 M · 6 M · 1 J · Alles · Eigener…, darunter die Phasen mit farbigem Punkt. Die Auswahl ist fett;
  nur die gewählte Phase hat den Stift zum Bearbeiten.
- **Kraftziele** (Start → „+ Ziel“) in zwei Arten:
  - **Gewicht × Wdh.**, z. B. Bankdrücken 8 × 100 kg: erreicht, sobald ein echter Arbeitssatz mit mindestens
    100 kg und 8 Wdh. dabei ist (100 × 7 oder 95 × 10 zählen nicht). Fortschritt = schwerster Satz mit 8+ Wdh.
    Vorschlag beim Anlegen: etwas mehr als dein bester passender Satz, sonst aus dem e1RM zurückgerechnet.
  - **e1RM**, z. B. 100 kg 1RM: geschätzt mit der eingestellten 1RM-Formel aus allen gespeicherten Sätzen –
    80 kg × 11 ≈ 109 kg zählt also als erreicht.

  Fortschrittsbalken auf dem Start-Tab; erreichte Ziele werden nach dem Workout mit Konfetti gefeiert.

## Meilensteine

Fortschritt → Übersicht → **Meilensteine**: 15 Meilensteine mit je 5 Stufen
(Bronze → Silber → Gold → Platin → Diamant) in den Gruppen Training (Workouts, Streak, Workouts pro Monat,
Trainingszeit, verschiedene Übungen), Volumen (Tonnage, Sätze, Wiederholungen, PRs), Kraft (geschätztes 1RM
Bank/Kniebeuge/Kreuzheben, Big-3-Total) und Cardio (Zeit, Distanz) – jeweils mit Fortschrittsbalken
„noch X bis Gold“. Dazu Spezial-Abzeichen (Frühaufsteher, Nachteule, Marathon).

## Wischgesten im Workout

Satz-Zeile **nach rechts wischen = abhaken** (bzw. zurücksetzen, wenn schon erledigt), **nach links = löschen** –
mit „Rückgängig“ im Hinweis unten. Ab etwa einem Viertel der Breite rastet die Aktion ein; kürzer loslassen
bricht ab. Gilt in der Listen-Ansicht und bei Cardio-Abschnitten.

## Dauerhafte Übungs-Notiz

Im Workout in der Notizgruppe unter ⋯ → **„Dauerhafte Notiz“** (oder in den Übungs-Details) z. B. „Sitzhöhe 4, Griff eng“ hinterlegen.
Die Notiz hängt an der Übung und erscheint als 📌-Hinweis in jedem zukünftigen Workout – antippen zum Ändern.
„Notiz nur für heute“ gilt weiterhin nur für das aktuelle Workout.

## Mehr-Tab (Einstellungen)

Oben ein **Suchfeld** („pause", „rpe", „backup" …): Treffer erscheinen sofort und lassen sich direkt dort
umstellen. Darunter die Konto-Karte und die Gruppen – jede öffnet sich als eigene Seite (zurück über
„‹ Mehr" oben, die Zurück-Taste/-Geste oder erneutes Tippen auf „Mehr"; beim Wechsel auf einen anderen Tab
schließt sich die Gruppe und die Suche wird geleert). Aufgeräumt: Erklärungen stehen nicht als Text unter den
Einstellungen, sondern im **(i)** neben dem Titel – überall **höchstens 2 kurze Sätze** (auch in Fenstern wie Herz-Plan, Phase oder Aufwärmsätze) – die Suche
findet sie trotzdem. Sichtbar bleiben nur echte Infos wie aktuelle Werte, Zeiten oder Zustände; Design-Kacheln zeigen
nur Vorschau und Namen, Menüs nur ihre Titel:

| Gruppe | Inhalt |
| --- | --- |
| Konto & Profil | Anmeldung (Google, GitHub), **Anmeldewege verknüpfen/trennen**, Sync-Status, Name, Geschlecht, **Geburtsjahr**, **Maximalpuls** (für Pulszonen & VO2max) |
| Training | aktiver Plan, Wochenziel, Wochenstart, **Herz-Plan**, Ruhepuls messen, Einheit, Gewichts-Inkrement, Stange, Scheiben, Aufwärmsätze, **1RM-Formel** (Epley/Brzycki/Mittelwert – wirkt auf Diagramme, PRs und Score), **Zeitraum im Fortschritt** (4W … Alles oder eine Phase – bei jedem Öffnen des Fortschritts ausgewählt; gelöschte Phase → Alles) |
| Workout | Vorausfüllen, Letztes Mal, RPE-Spalte, **eigene Zahlentastatur**, **nächsten Satz vorbelegen**, **Standard-Sätze/-Wdh. für neue Übungen**, Ansicht, Zuklappen, Scrollen, Bildschirm an, **Nachfrage beim Beenden** (immer / bei offenen Sätzen / nie) |
| Pause & Timer | Standard-Pause, **Pausen-Timer** an/aus (startet nach jedem Satz), Benachrichtigung, Ton, **Pausen-Ton** (Piep/Doppelton/Gong/Glocke, Probehören), **Vorwarnung** (5/10/15 s), **Pause nach Aufwärmsätzen**, **Pause vor einem Drop-Satz** |
| Darstellung | Vorschau, Design, Modus, Akzentfarbe, Glas-Hintergrund, Ecken, Schrift, Textgröße, Dichte, Kontrast, Tab-Leiste, Animationen, Startseite, **App-Icon**, **Startseiten-Kacheln** (17 zur Auswahl, Reihenfolge), Karte „Herz diese Woche“ an/aus |
| Meldungen | Hinweise oben ein-/ausschalten: Bestätigungen (Standard aus), Workout-Ablauf, PRs & Ziele, Verbindung & Sync, App-Updates |
| Tabs & Funktionen | Tabs, Körper-Tab, Auswertungen (inkl. **Workout-Score**) und Workout-Funktionen ein-/ausschalten |
| Daten | Arrow-Import, Gewicht importieren, Rückgängig, Export CSV/PDF, Backup, Restore, Alle Daten löschen |
| Tools | Scheibenrechner, 1RM-Rechner (wenn eingeschaltet) |
| App & Hilfe | Installieren, Updates, Fehlerprotokoll, Repository, Kontakt |

Ist der Übungen-Tab ausgeblendet, steht die Übungs-Bibliothek direkt auf der Mehr-Übersicht.

**Auswahl-Felder** (Sortierung, Einheit, 1RM-Formel, RPE …) öffnen in jedem Browser dasselbe Dropdown im
Design der App direkt unter dem Feld; Datum- und Uhrzeit-Felder sehen aus wie die übrigen Eingaben.

**Training → Verlauf**: Monat und Jahr oben im Kalender per Dropdown wählen (die Pfeile blättern weiter
monatsweise). Jedes Workout bekommt einen eigenen Punkt am Tag (bis 3, dann „+“) – bei mehreren Workouts an
einem Tag fragt die App beim Antippen, welches geöffnet werden soll.

Übungen-Tab und Übungs-Auswahl filtern nach **Muskelgruppe** (Brust, Rücken, Schultern, Arme, Beine, Core,
Cardio) statt nach Push/Pull/Legs – das passt zu jedem Plan. Es zählt der Hauptmuskel (erster Eintrag),
z. B. steht Enges Bankdrücken unter Arme. Design und App-Icon in **Darstellung** sind Reihen zum Seitwärts-Wischen.

## Tabs ein-/ausblenden

**Mehr → Tabs & Funktionen**: Übungen- und Fortschritt-Tab ein- oder ausblenden. Ist der Übungen-Tab aus, bleibt die Bibliothek unter **Mehr → Übungs-Bibliothek**
und beim Hinzufügen von Übungen erreichbar.

## Funktionen ein-/ausschalten

**Mehr → Tabs & Funktionen**: Übungen- und Fortschritt-Tab, einzelne Auswertungen,
Aufwärmsätze, Scheibenrechner, Progressions-Vorschläge, PR-Feiern, Satz-Typen, Fokus-Modus,
Workout-Notizen, Cardio-Auswertungen, Herz & Ausdauer, Arrow-Import und Tools – alles einzeln abschaltbar.

## Plan-Analyse

Beim Erstellen/Bearbeiten eines Trainingsplans steht unten eine **Live-Analyse**, die sich bei jeder
Tag-Zuweisung aktualisiert; „Ganze Analyse" öffnet die Übersicht (auch über Training → „Analyse" oder
Plan-Menü → „Plan analysieren"). Grundlage sind die geplanten Arbeitssätze der Workouts (ohne Cardio):

- **Push / Pull** – Pull-Sätze ÷ Push-Sätze, ausgewogen 0,8–1,2
- **Beine / Oberkörper** – Bein-Sätze ÷ (Push + Pull), ausgewogen 0,4–0,8
- **Frequenz** – an wie vielen Tagen ein Muskel als Hauptmuskel trainiert wird (Brust, Rücken, Schulter,
  Bizeps, Trizeps, Quadrizeps, Beinbeuger sollten 2× pro Woche vorkommen)
- **Erholung** – Warnung, wenn derselbe Muskel an zwei Tagen hintereinander je 3+ Sätze bekommt
  (auch So → Mo; Bauch, Unterarme und Waden ausgenommen)
- **Umfang & Dauer** – Tage, Sätze, Übungen und Minuten pro Workout; Warnung ohne Ruhetag oder bei
  Workouts über 25 Sätze bzw. 90 min

Jeder Punkt bekommt ✓ oder ⚠, bei ⚠ mit einem konkreten Tipp (z. B. „Ca. 9 Bein-Sätze mehr pro Woche").

## Im Workout

- **Drop-Satz:** ⋯ an der Übung → „Sätze & Pause“ → „Drop-Satz hinzufügen“ hängt einen Satz mit „D“ an, Gewicht ca. 20 % unter
  dem letzten Satz (abgerundet aufs Gewichts-Inkrement). „Bis zum Muskelversagen“ gibt es über die Satznummer.
- **Workout beenden:** Sobald alle Sätze abgehakt sind, erscheint unten ein großer „Workout beenden“-Knopf
  mit automatischem Scrollen dorthin.

## Workouts nachträglich bearbeiten

Workout öffnen (z. B. unter „Letzte Workouts") → **Bearbeiten**:
- **Datum, Uhrzeit & Dauer** – auch Name, Körpergewicht und Notiz. Datum/Uhrzeit oder Dauer kann man
  im Workout-Detail auch direkt antippen.
- **Sätze & Übungen** – öffnet das Workout im Editor (Gewichte, Wiederholungen, Übungen).
- **Workout löschen** – entfernt die Einheit aus dem Verlauf. Über „Rückgängig“ in der Meldung lassen sich die Einheit und ihre Bestwerte wiederherstellen.

Bei Zeitübungen wie Planks zeigt das Workout-Detail die abgeschlossenen Arbeitssätze als „3 × 45 s“ oder bei verschiedenen Haltezeiten als Gesamtzeit. Die Tabelle zeigt Zeit und gegebenenfalls Zusatzgewicht. In reinen Cardio-Monaten fasst der Verlauf die erfasste Strecke oder, wenn keine Strecke vorliegt, die Cardiozeit zusammen. Auch das Teilen-Bild zeigt die Distanz nur bei erfasster Strecke.

## Körper-Tab

Standardmäßig nur das **Gewicht**: Schnelleingabe für heute (nur Feld und „Speichern“; ein neuer Wert ersetzt den von heute),
andere Tage über „+ Eintrag“ am Verlauf, Verlauf mit 7-Tage-Durchschnitt, Trend pro
Woche, optionales **Zielgewicht** (mit geschätztem Datum), Veränderung pro Woche und Kennzahlen im Zeitraum.
**Wochenziel:** Pro Phase (Fortschritt → Zeitraum → Neue Phase: Bulk, Cut, Erhalt …) oder allgemein im Körper-Tab
(„Wochenziel festlegen": Zunehmen / Abnehmen / Halten) legst du fest, wie stark sich dein Wochendurchschnitt
verändern darf, z. B. 0 bis +200 g. In „Veränderung pro Woche" sind Wochen im Bereich grün, darüber oder
darunter orange; ein blasses Band zeigt den erlaubten Bereich. In einer Phase gilt deren Bereich, sonst die
allgemeine Einstellung. Ein Tipp auf den angezeigten Bereich öffnet das dazugehörige Ziel. Während einer Phase
mit eigenem Bereich erreichst du das allgemeine Wochenziel über die zweite Schaltfläche.
**Gewicht importieren:** Mehr → Daten → Gewicht importieren. Funktioniert
mit CSV-Exporten aus Waagen-/Gewichts-Apps wie Better Weight, Withings oder Libra – Datum- und Gewichtsspalte
werden erkannt (Semikolon/Komma, deutsches Dezimalkomma, kg oder lb). Vorschau mit Zeitraum, vorhandene Tage
werden übersprungen oder auf Wunsch überschrieben; „Letzten Import rückgängig machen" nimmt alles wieder zurück.
Körperfett, Umfänge und Fotos lassen sich unter **Mehr → Tabs & Funktionen** (oder im Körper-Tab über
„Anzeige anpassen") einschalten – vorhandene Daten bleiben erhalten.
**Plausible Werte:** Gewicht 20–400 kg (in lb dieselbe Spanne, erst umgerechnet, dann geprüft), Umfänge 1–300 cm,
Körperfett 0–70 %, kein Datum in der Zukunft – ungültige Eingaben werden mit Hinweis zurückgewiesen.

## Diagramme

Ruhige, einheitliche Darstellung (eine Farbe pro Kennzahl, Mehrfarbig nur beim Vergleich), Hilfslinie beim
Antippen, jedes Diagramm im Vollbild mit Tabelle. Die **laufende Woche** (bzw. der laufende Monat) ist blass
bzw. gestrichelt und zählt nicht in Durchschnittslinien – so sieht eine halbe Woche nicht wie ein Einbruch aus.

- **Übersicht**: Streak, Workouts gesamt, **Wochenvergleich** und **Monatsrückblick** (jeweils bis zum gleichen
  Tag der Vorperiode; der heutige Tag zählt erst, wenn heute ein Workout gespeichert ist – vorher wird bis
  gestern verglichen, auch bei der Volumen-Kachel auf der Startseite), Trainingstage im Monat, Push/Pull/Legs, PR-Angriff, aktive PRs, letzte 7 Tage,
  Jahres-Kalender; darunter immer sichtbar „Mehr Stats" (Lieblings-Übung, Workout-Dauer, Sätze pro Workout,
  PRs pro Monat, Rekord-Workout, Gesamt bewegt, Erste-Hilfe-Ampel) und die Meilensteine.
- **Wenig Kleintext:** Unter Zahlen steht nur, was man zum Verstehen braucht. Erklärungen (z. B. bis wann
  verglichen wird, die ganze Vorwoche, ausgewogene Bereiche in der Plan-Analyse) stecken im ⓘ der Karte; ein
  Vergleichspfeil erscheint nur, wenn es einen Vergleichswert gibt. Ebenso schlank: Startseite (keine Satz-/RPE-Angaben
  in „Letzte Workouts“), Workout-Karten in „Meine Workouts“ ohne Übungsliste, Übungsliste ohne „noch nie“ und ohne Gesamtzahl.
  Keine Legenden, wo Farben oder Abzeichen schon sprechen (Konsistenz, Meilensteine), keine Zahl, die direkt daneben
  schon zu sehen ist (Tage der Woche unter den Streak-Punkten, Trainings-/Ruhetage über der Wochenleiste, „1/3“ neben
  den Satz-Punkten). Die Pausen-Leiste zeigt nur Zeit und „Als Nächstes“; Formel im 1RM-Rechner und Ziel-Erklärung
  stehen im ⓘ.
- **Kennzahl-Kacheln gleichmäßig** (Zusammenfassung, Workout-Detail): „Ø RPE“ erscheint nur mit eingetragenem RPE.
  Bleiben drei Kacheln, stehen sie nebeneinander (Dauer kurz als „64 min“), sonst zwei Spalten; eine übrige letzte
  Kachel geht über die ganze Breite. Beschriftung und Wert stehen in allen Kennzahl-Kacheln zentriert.
  Die Satz-Tabellen im Workout-Detail zeigen die Spalte „RPE“ nur, wenn im Workout irgendwo ein RPE eingetragen ist.
- **Kraft** mit Filter **Gesamt / Pro Übung / Pro Muskelgruppe**: Gesamt und Muskelgruppe zeigen den
  **Kraftzuwachs in %** (kg verschiedener Übungen lassen sich nicht addieren), **Top-Aufsteiger**,
  Kraft im Vergleich, PRs pro Woche und Tage seit dem letzten PR. Pro Übung: geschätztes 1RM, Rep-Maxima,
  Max-Gewicht, Intensität, relative Kraft, **Gewicht vs. Kraft** (Körpergewicht und e1RM in einem Diagramm),
  PR-Timeline. Kraftzuwachs, Top-Aufsteiger, Kraft im Vergleich und die Kraft-Veränderung bei „Gewicht vs. Kraft“
  rechnen **robust mit Wochenwerten**: je Übung und Woche das beste e1RM, Bezug ist der Median der ersten 2–3
  Wochen im Zeitraum (ab dem letzten Form-Fix), der aktuelle Wert ein gleitender Median der letzten 2–3 Wochen
  (3 ab 6 Trainingswochen). Eine Übung zählt ab **4 Trainingswochen** im Zeitraum. So zeigen Tagesform-Schwankungen
  (± 2–4 %) keinen Scheinzuwachs – das frühere laufende Maximum gegen die erste Session ergab dabei +3–6 %; der Index
  der Karte „Kraftzuwachs“ verkettet die Übungen über das geometrische Mittel und kann auch ins Minus gehen.
  Hinweis: Wer mitten im Zeitraum deutlich öfter pro Woche trainiert, sieht wegen „bestes e1RM der Woche“ einen
  kleinen Scheinzuwachs (bei 1 → 3 Sessions etwa +2–3 %). „Tage seit letztem PR“ färbt sich nicht mehr rot.
- **Volumen**: Tonnage, Sätze und Wiederholungen pro Woche, Volumen pro Workout, **Volumen pro Workout-Typ**
  (nach Workout-Name, z. B. „Push A" und „Push B" getrennt), Trainingsdichte, Wochentage, Top-Übungen,
  Trend pro Übung, Intensitäts-Mix, Jahresvergleich.
- **Muskeln**: Body-Heatmap, Sätze pro Muskelgruppe, Verteilung, Push vs. Pull, Beine vs. Oberkörper,
  vernachlässigte Muskeln, Muskel-Fortschritt, **Muskeln über Zeit** (gestapelt), Übungs-Vielfalt.
- **Direkte vs. mitgeholfene Sätze**: Ein Satz zählt direkt für den Hauptmuskel der Übung (erster
  Muskel), für die übrigen nur als „mitgeholfen“ (z. B. Bizeps beim Klimmzug). Sätze pro Muskelgruppe
  und Muskel-Fortschritt zeigen direkt kräftig und mitgeholfen blass (volle Länge). Für die Bereiche und
  „Vernachlässigt“ zählen mitgeholfene Sätze halb, ebenso leichte Sätze mit eingetragenem RPE 5 oder weniger. Verteilung, Muskeln über Zeit,
  Übungs-Vielfalt sowie Kraft/Volumen „Pro Muskelgruppe“ zählen nur Übungen mit diesem Hauptmuskel.
- **Sätze pro Muskel und Woche – Bereiche nach der Forschung** (Recherche:
  [docs/recherche/saetze-pro-woche.md](docs/recherche/saetze-pro-woche.md)): unter 4 **wenig**
  (reicht eher zum Halten), 4–10 **wirksam** (Muskel wächst messbar), 10–20 **viel** (mehr Wachstum, jeder Satz bringt
  etwas weniger), über 20 **sehr viel** (kaum Zusatznutzen, mehr Ermüdung). Linien bei 4, 10 und 20 statt der früheren
  Coaching-Werte MEV/MAV/MRV, keine Warnfarbe – eine feste Obergrenze ist nicht belegt. „Vernachlässigt“ heißt: unter
  4 Sätzen pro Woche. Kniebeugen zählen nicht mehr für Beinbeuger und unteren Rücken (die wachsen dabei kaum mit).
- **Körper → Umfänge**: Veränderung in cm seit Zeitraumbeginn statt flacher Linien auf einer Skala.

## Übungen & Muskel-Diagramm

- Über 320 Übungen inkl. Maschinen, Kabel, Multipresse (Smith Machine), Plate-Loaded, Kettlebell, Core & Cardio –
  gängige englische Gerätenamen sind als Suchbegriffe hinterlegt. Bestehende Konten bekommen
  neue Übungen automatisch ergänzt.
- Die Body-Heatmap zählt ab dem eingestellten Wochenstart (Montag oder Sonntag). Karte, Regionen-Liste und Muskel-Details zeigen die laufende Woche. Die weiteren Diagramme folgen dem gewählten Zeitraum.
- Anatomische Vorder- und Rückansicht mit 36 Muskelregionen plus sortierte Regionen-Liste (eingeklappt unter „Alle Muskeln“, der Zustand
  bleibt gemerkt), u. a. Brust oben/mitte/unten,
  Sägemuskel, vordere/seitliche/hintere Schulter, Rotatorenmanschette, Bizeps & Brachialis,
  Trizeps langer/seitlicher Kopf, Unterarm-Beuger/-Strecker, Trapez oben/mitte/unten, Rhomboiden,
  Latissimus, Teres, obere/untere Bauchmuskeln, Rectus femoris / Vastus lateralis / Vastus medialis,
  Beinbeuger außen/innen, Soleus und Tibialis. Welche Region eine Übung trifft, ergibt sich aus
  Muskelgruppe + Name (z. B. Hammer-Curls → Brachialis, Trizeps über Kopf → langer Kopf).

## Dateien

| Datei | Zweck |
| --- | --- |
| `index.html` | Grundgerüst; lädt CSS + Skripte (Reihenfolge wichtig) |
| `css/tokens.css` | Design-Tokens: Farben, Schrift, Maße – Grundwerte und je Design |
| `css/base.css` | Basis und App-Layout (Tab-Leiste mobil, Seitenleiste ab 900 px) |
| `css/components.css` | Komponenten: Karten, Knöpfe, Listen, Menüs, Toasts, Pausen-Leiste … |
| `css/screens.css` | Ansichten: Start, Training, Workout, Übungen, Fortschritt, Verlauf, Mehr |
| `css/designs.css` | Design-Materialien je Design, Nutzer-Feinanpassung, Design-Auswahl |
| `css/motion.css` | Bewegung: Rückmeldung bei Berührung, Seitenwechsel, Sheets |
| `css/heart-keypad.css` | Herz & Ausdauer, eigene Zahlentastatur im Workout |
| `js/config.js` | Firebase-Konfiguration |
| `js/core.js` | Konstanten, App-Version, Hilfsfunktionen |
| `js/seeds.js` | Übungs-Bibliothek (Seed-Daten) |
| `js/store.js` | Datenspeicher (lokal + Firestore) und Google-Anmeldung |
| `js/ui.js` | UI-Kern: Toasts, Dialoge, Navigation, Designs |
| `js/sky.js` | Design „Tag & Nacht“: Sonnenstand, Phasen, Himmel (Sonne, Mond, Sterne), Zeitraffer |
| `js/analytics.js` | Übungs-Helfer, Auswertungen, Rekorde |
| `js/workout.js` | Workout-Engine (aktives Workout) |
| `js/start.js` | Start-Tab (Dashboard, Kacheln, Workout starten) und Ziele pro Übung |
| `js/training.js` | Training-Tab: Workouts, Trainingsplan, Plan-Analyse |
| `js/history.js` | Verlauf: Monate, Kalender, Workout-Detail, Teilen |
| `js/workout-ui.js` | Aktives Workout: Ansicht (Sätze, Cardio, Fokus, Übersicht, Ziel-Editor) |
| `js/workout-actions.js` | Aktives Workout: Bedienung (Eingaben, Haken, Menüs, Wischgesten, Abschluss) |
| `js/workout-summary.js` | Aktives Workout: Zusammenfassung und Score |
| `js/keypad.js` | Eigene Zahlentastatur im Workout (Touch): Ziffern, ± je Feld, Weiter/Abhaken |
| `js/exercises.js` | Übungs-Auswahl, Tools, Übungs-Bibliothek |
| `js/charts.js` | Diagramm-Bausteine (Chart.js) |
| `js/progress.js` | Fortschritt-Tab: Rahmen, Zeitraum, Phasen, Übersicht, Meilensteine |
| `js/progress-strength.js` | Fortschritt: Kraft und Volumen |
| `js/progress-muscles.js` | Fortschritt: Muskeln (Regionen, Körperkarte, Sätze pro Woche) |
| `js/progress-cardio.js` | Fortschritt: Cardio |
| `js/progress-body.js` | Fortschritt: Körper (Gewicht, Wochenziel, CSV-Import, Körpermaße, Fotos) |
| `js/heart.js` | Herz & Ausdauer: Ruhepuls, VO2max, Pulszonen, Intervall-Timer, Herz-Plan |
| `js/more.js` | Mehr-Tab: Gruppen-Seiten, Einstellungs-Suche, Konto, Daten (Export CSV/PDF/JSON) |
| `js/import.js` | Arrow-Import |
| `js/boot.js` | Start der App |
| `sw.js` | Service Worker (Offline-Cache) |
| `tools/release.py` | Version für ein Deploy hochsetzen (siehe unten) |
| `tests/run.js` | Automatischer Test (`npm test`, läuft auch bei jedem Push auf GitHub): startet die Abläufe der Reihe nach |
| `tests/static.js` | Prüfungen ohne Browser: Syntax, Versionen, App-Icons, Kontrast |
| `tests/e2e/*.js` | Je ein Ablauf im Browser, z. B. `verlauf.js`, `tastatur.js`, `offline.js` |
| `tests/lib/harness.js` | Gemeinsame Test-Hilfen: Prüfen, lokaler Webserver, App öffnen, Touch |
| `package.json` | Nur für den Test (Playwright) – die App selbst braucht keinen Build |
| `manifest.json` | PWA-Manifest |
| `icon.svg` | Logo „Progress-Kettlebell“ als Vektor (Favicon) |
| `icons/1/` … `icons/6/` | App-Icons zur Auswahl (je 192/512, maskable 192/512, iPhone 180 + Manifest) |

## 1. Firebase einrichten (einmalig)

1. In der [Firebase Console](https://console.firebase.google.com) ein **neues Projekt** anlegen (z. B. `gymlog-xxxxx`).
2. **Firestore Database** → Datenbank erstellen → *Native Mode*, Region `eur3 (Europe)`.
3. **Authentication** → *Sign-in method* → **Google** aktivieren.
4. **Authentication → Settings → Authorized domains** → `davidflasch2009.github.io` hinzufügen.
5. **Firestore → Regeln** ersetzen durch:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId}/{document=**} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```

6. **Projekteinstellungen → Allgemein → Deine Apps → Web-App (`</>`)** registrieren und die
   `firebaseConfig` kopieren.
7. In `js/config.js` die Platzhalter in `const FIREBASE_CONFIG = { … }`
   durch die echten Werte ersetzen.

Solange dort noch `DEINE_API_KEY` steht, läuft die App im lokalen Modus. Daten, die du lokal
erfasst hast (Workouts, Pläne, eigene Übungen, Körper- und Herzwerte wie der Ruhepuls), kannst du beim ersten
Login ins Konto übernehmen. Beim **Abmelden** werden die Daten und persönlichen Angaben (Name, Geburtsjahr,
Körper- und Herzwerte, Ziele) vom Gerät entfernt – sie bleiben im Konto; Design und Bedienung bleiben eingestellt.

### Anmelden mit GitHub (einmalig)

1. GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**:
   - *Homepage URL:* `https://davidflasch2009.github.io/trainio/`
   - *Authorization callback URL:* `https://trainio-32d4b.firebaseapp.com/__/auth/handler`
     (steht auch in Firebase beim GitHub-Anbieter)
2. Client ID kopieren und ein **Client Secret** erzeugen.
3. Firebase → **Authentication → Sign-in method → Neuen Anbieter hinzufügen → GitHub** → aktivieren,
   Client ID + Secret eintragen, speichern.
4. Welche Anmeldewege die App anbietet, steht in `js/config.js` bei `AUTH_PROVIDERS` (`['google', 'github']`).

Jeder Anmeldeweg ist ein eigenes Konto. Angemeldet lassen sich unter **Mehr → Konto & Profil → Anmeldewege**
weitere Wege **verknüpfen** (führen dann zu denselben Daten) oder wieder trennen. Meldet sich jemand mit GitHub an,
dessen E-Mail schon ein Konto hat (Firebase-Standard „ein Konto pro E-Mail“), bietet die App an, sich wie bisher
anzumelden und GitHub dabei zu verknüpfen. Ein GitHub-Konto, das schon ein eigenes Trainio-Konto hat, lässt sich
nicht nachträglich verknüpfen (Daten würden sonst vermischt).

## 2. Deployment (GitHub Pages)

1. Repo → **Settings → Pages** → *Source* → **GitHub Actions**. Die Action `.github/workflows/pages.yml`
   veröffentlicht bei jedem Push `main`.
   Vorher laufen die Tests (`test.yml`) für genau diesen Stand – schlagen sie fehl, bleibt die alte Version online.
2. Live-URL: `https://davidflasch2009.github.io/trainio/`
3. Änderungen veröffentlichen:

   ```bash
   git add . && git commit -m "…" && git push
   ```

> **Wichtig:** Vor jedem Deploy `python3 tools/release.py <version>` ausführen
> (z. B. `python3 tools/release.py 1.11.1`). Das setzt die App-Version in `js/core.js`,
> hängt `?v=<version>` an alle CSS/JS-Links in `index.html` und zählt `CACHE` in `sw.js`
> hoch. Sonst zeigt das iPhone noch die alte Version (oder alte und neue Dateien gemischt).
> Neue Versionen spielen sich von selbst ein: beim Öffnen der App (auch aus dem Hintergrund), solange noch nichts
> angetippt ist, sonst beim nächsten Verlassen der App (wenn kein Fenster offen ist). Bis dahin erscheint
> „Neue Version verfügbar – Neu laden“. Daten und ein laufendes Workout sind vorher gesichert.

### Installieren

- **iPhone (Safari):** Teilen → *Zum Home-Bildschirm*.
- **Windows (Chrome/Edge):** Install-Symbol in der Adressleiste oder *Mehr → App & Hilfe → App installieren*.

## 3. Arrow-Import

1. Screenshots der Arrow-History machen.
2. In der App: **Mehr → Daten → 🏹 Arrow-Import → „Prompt für Claude kopieren“**.
3. Prompt + Screenshots an Claude schicken, den zurückgegebenen JSON-Block in das Textfeld
   einfügen (oder als `.json` hochladen).
4. **Validieren & Vorschau** → prüfen → **Import bestätigen**.

Duplikate (gleiches Datum + gleiche Sätze) werden übersprungen, englische Arrow-Namen
(„Bench Press“, „Lat Pulldown“ …) automatisch auf die Bibliothek gemappt, `weightLb` wird in
kg umgerechnet. Der letzte Import lässt sich unter **Mehr → Daten → Letzten Import rückgängig machen**
komplett zurücknehmen.

**Korrigierte Datei erneut importieren:** Gibt es schon einen Arrow-Import, bietet die Vorschau
„Alten Arrow-Import ersetzen“ an (vorausgewählt). Dann werden die Workouts des alten Imports durch
die neue Datei ersetzt – nichts wird doppelt. Selbst eingetragene Workouts und andere Importe
(z. B. Gewicht aus CSV) bleiben unverändert; vom alten Import angelegte Übungen werden
weiterverwendet, wenn die neue Datei sie enthält.

## Fehlerprotokoll

Geht in der App etwas schief, erscheint eine Meldung „Da ist etwas schiefgelaufen …“ mit **Details**.
Alle Fehler (höchstens 30) stehen unter **Mehr → App & Hilfe → Fehlerprotokoll**; „Kopieren“ erzeugt einen Bericht mit
Version, Gerät/Browser und Fehlermeldung (ohne Trainingsdaten) zum Weiterschicken. Netzwerk- und
Offline-Abbrüche werden nur protokolliert, nicht eingeblendet.

## Lokal testen

```bash
python -m http.server 8000
# → http://localhost:8000
```

Der Service Worker läuft nur über `http://localhost` oder `https://`, nicht über `file://`.

### Automatischer Test

```bash
npm install                        # einmalig
npx playwright install chromium    # einmalig
npm test
ONLY=tastatur,kleintext npm test   # nur einzelne Abläufe (Dateinamen aus tests/e2e/)
BROWSER=webkit npm test            # in WebKit, der Engine von Safari (einmalig: npx playwright install --with-deps webkit)
```

Auf GitHub laufen alle Abläufe in **Chromium und WebKit**; veröffentlicht wird nur, wenn beide grün sind.
WebKit unter Linux läuft ohne Grafikkarte – dort sind CSS-Übergänge im Test aus (sonst stürzt es zufällig ab), und
`tastatur` sowie `offline` laufen nur in Chromium (simuliertes Tippen bzw. Offline mit Service Worker gehen dort nicht).
`offline` prüft mit echtem Service Worker: Start ohne Netz, Update beim Start und „Neue Version verfügbar → Neu laden“,
jeweils ohne Datenverlust.

Prüft Syntax, Versionen und App-Icons und klickt die App im Browser durch (Handy- und Desktop-Größe):
alle Tabs, Workout starten, Satz abhaken, Pausen-Timer, Scheibenrechner, Workout speichern mit Score, Fortschritt,
Verlauf, Übungssuche, alle Einstellungs-Gruppen, Zurück-Wischen, Neuladen mit laufendem Workout, Datenwege
(Backup/Restore, Arrow-Import, Gewichts-CSV), Design-Wechsel bei gezeichneten Diagrammen, Herz & Ausdauer
(Ruhepuls tippen/eintragen, VO2max-Schätzung, Herz-Plan, Intensität, Intervall-Timer bis zum Eintrag) und Form-Fix
(Score neutral, PRs neu, Kraft ab dem Fix). Außerdem alle 18 Befunde aus dem Prüfbericht zu 1.33.8: zwei Tabs
gleichzeitig, Gastübernahme mit Ruhepuls, Abmelden, alternative Übungsnamen, umbenannte Plan-Workouts,
Cardio-PDF, Tastatur (Fokus bleibt im Dialog, Escape, Reiter mit Pfeiltasten), Kontrast aller 14 Designzustände
(Text ≥ 4,5:1), 320 px breite Displays mit Text XL, Körper-Eingaben, 1RM-Formel und Fotovergleich. Die eigene
Zahlentastatur wird per Touch durchgespielt: Tippen, Komma-Regeln, ±, Weiter → Abhaken → nächster Satz, fehlendes
Gewicht, Links/Rechts, Cardio-Dauer, Tipp daneben, Fokus-Ansicht, Ausschalten und volle Animationen (Feld bleibt
sichtbar, Ziehen/Wischen). „Rückgängig statt Rückfrage“ wird für alle 11 Stellen geprüft: löschen ohne Rückfrage,
Rückgängig stellt Daten, Plan-Tage, aktiven Plan, Fotos, Bestwerte und laufendes Workout exakt wieder her. Firebase und CDNs sind
dabei gesperrt – nur Chart.js kommt aus `node_modules` (`npm install`), damit die Diagramme echt gezeichnet werden.
Derselbe Test läuft bei jedem Push als GitHub-Action („Test“); bei Fehlern gibt es dort Screenshots.

## Lizenz

Alle Rechte vorbehalten – Details in [LICENSE](LICENSE). Erlaubt sind Ansehen des Codes, private Nutzung der
App unter https://davidflasch2009.github.io/trainio/ und Issues mit Fehlern oder Vorschlägen; alles andere
(kopieren, verändern, weitergeben, selbst hosten, kommerziell nutzen) nur mit Erlaubnis.
