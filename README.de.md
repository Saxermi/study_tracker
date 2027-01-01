# StudyTracker

**Kostenloser, lokal laufender Lerntracker im Browser** mit Kanban, eigenständigen Unteraufgaben, Zeitmessung, Pausenprotokoll und Soll-Ist-Analysen. Die Daten können in deinem privaten Polybox-/Nextcloud-Synchronisationsordner liegen. Kein Abonnement, kein Datenbankserver. Python-Standardbibliothek; unter Windows wird für die Zeitzonenfunktionen das Paket `tzdata` benötigt.

**Sprachen:** [Deutsch](README.de.md) · [English](README.md)  
**Agent-Anleitungen:** [Deutsch](AGENTS.de.md) · [English](AGENTS.md)  
**Produktivitätsfunktionen:** [Lernzeit je Fach planen, Wochenplanung, Vorlesungen, Fokus & Erfolge](docs/PRODUCTIVITY.md) · [Wissenschaftliche Studien & Grenzen](docs/PSYCHOLOGY.md)

![StudyTracker Übersicht mit heutigen Lernzeiten](docs/screenshots/folio/01-overview.png)

## Neu: Prüfungsmodus, Lernwand und Design

Mit **Prüfungsmodus** neben der Sprachauswahl wechselst du zwischen Semester und Prüfungsvorbereitung. Übersicht, Heute, Woche, Kanban, Erfolge, Auswertungen und Lernhistorie folgen dem Modus. In den Prüfungen kannst du alte Aufgaben einzeln, blattweise oder alle wiederholen und separate Prüfungsaufgaben importieren. Die Lernwand zeigt farbcodierte Zettel je Fach und Woche; beliebige Aufgaben auswählen, Datum wählen und gemeinsam speichern. Markierungen für Wiederholungen verändern den ursprünglichen Semesterfortschritt nicht.

### Projektmodus mit To-dos

Unter **Prüfungen → + Prüfung oder Abgabe** wählst du **Art → Projekt / Abgabe**. Auch bestehende Termine lassen sich über **Titel, Art oder Datum ändern** umstellen. Ein Fach kann gleichzeitig eine Prüfung und ein Projekt haben.

- **Projekt-To-dos importieren:** GPT-Prompt kopieren, die gewünschte Anzahl Arbeitsblöcke (z. B. 15 Abende à 2–4 Stunden) und die Projektbeschreibung angeben, JSON direkt einfügen oder hochladen. `project_day` bezeichnet den vorgesehenen Arbeitsblock (Ganzzahl 1–366).
- **Vorarbeiten:** Aufgaben aus späteren Blöcken jederzeit zu **Heute** hinzufügen, Fokuszeit starten und **Erledigen**. Die ursprüngliche Blockzuordnung bleibt bestehen, ohne doppelte Aufgaben oder Zeitbuchungen.
- To-dos einzeln hinzufügen, den Block ändern, erledigen oder wieder öffnen. Keine Übungsbewertungen nötig. Bestehende Übungsversuche und Lernzeiten bleiben erhalten.
- Projektfortschritt erscheint separat in den Erfolgen; **Projekt archivieren** und später wiederherstellen. Eine überschrittene Deadline sperrt offene Projekt-To-dos nicht.

**Versuche vergleichen.** Wähle in der Aufgabenliste eine frühere Bewertung aus. Du kannst sie separat ansehen oder erst nach dem Speichern vergleichen. Der neue Versuch startet leer. Unter **Lernwand → Fortschritt** siehst du die Veränderungen. Zufallstipps berücksichtigen explizite Abhängigkeiten über `depends_on`. [Anleitung (EN)](docs/EXAM_PREP.md#compare-practice-attempts)

[Beispiel-JSON](examples/project-task-import.json) · [Ausführliche Anleitung](docs/EXAM_PREP.md#project-mode)

**Einstellungen → Design:** Folio (Standard), Modern oder Legacy (ursprüngliches Layout). Alle Layouts unterstützen den Prüfungsmodus.

**Prüfungsmodus → Prüfungen → Prüfungsplan** öffnet den [Monatskalender](docs/screenshots/phase/month.png). Fach wählen, Tag anklicken und Lernblöcke frei sortieren. Freie Tage, Meilensteine, Prüfungstermine und persönliche Termine aus JSON erscheinen im [A4-Querformat](docs/screenshots/phase/phase.pdf). Die Semesterplanung bleibt getrennt. [Anleitung und Importformat](docs/EXAM_PREP.md#exam-planner)

Die Lernwand startet mit **Nummern** und bündelt mehrere Wochen auf einem Fachzettel. Tippe auf eine Nummer für die Details, auf das Kästchen zum Abhaken oder Wiederöffnen und auf **+** für den Tageszettel. **#** kennzeichnet die Position im Block. Hochgestellte Ziffern unterscheiden gleiche Nummern. [Mit Titeln](docs/screenshots/folio/36-wall-titles.png) zeigt die ausführliche Ansicht. Der Browser merkt sich die Wahl pro Konto.

![Aktuelle Lernwand mit Beispieldaten](docs/screenshots/folio/35-wall-numbers.png)

**Tageszettel und Fokus:** Übersicht und Prüfungen zeigen denselben Tageszettel. Die laufende Fokusaufgabe ist anklickbar; darunter stehen die nächsten Termine aus dem Prüfungsplan. Die Tastaturposition bleibt beim Abhaken, Wiederöffnen und Umordnen erhalten. Im Prüfungs- und Projektmodus speichert **Wo weitermachen?** eine Fortsetzungsnotiz auch bei pausiertem Timer. **Nur Session speichern** lässt die Aufgabe offen; **Aufgabe fertig + speichern** bucht Zeit und erledigt die Aufgabe gemeinsam. Bei Übungen folgt eine sichtbare Leuchtstift-Animation und die eigene Bewertung (optional; Ton standardmässig aus). Abgeschlossene Aufgaben lassen sich über ihre Nummer oder ihren Titel zur Ansicht der Versuche öffnen, ohne sie wieder zu öffnen. [Fortsetzungsnotiz](docs/screenshots/focus/resume.png) · [Fokus](docs/screenshots/focus/focus-ready.png) · [Versuche](docs/screenshots/focus/attempt-history.png).

[Demo-Backup herunterladen](https://raw.githubusercontent.com/Saxermi/study_tracker/main/examples/studytracker-demo.json) · [Sichere Installation und Demo-Anleitung (EN)](README.md#try-the-demo-without-touching-your-data) · [Ausführlicher Prüfungsleitfaden (EN)](docs/EXAM_PREP.md)

**Achtung:** Das Wiederherstellen eines Backups ersetzt das aktuelle Profil. Verwende ausschliesslich einen separaten Testaccount oder eine separate Instanz für die vollständig synthetischen Daten. Die aktualisierten Bildschirmfotos zeigen das englische Folio-Design.

## Funktionen

| Bereich | Möglichkeiten |
|---|---|
| **Kanban** | Geplant → In Arbeit → Erledigt, Drag & Drop, Fächer, Tags, Prioritäten, Fälligkeiten |
| **Unteraufgaben** | B/C/D als eigenständige, sichtbare Kanban-Karten mit Verknüpfung zur Hauptaufgabe |
| **Status-Verknüpfung** | Sind alle Unteraufgaben fertig, wird die Hauptaufgabe erledigt. Hauptaufgabe abhaken/öffnen wirkt auf alle Unteraufgaben; nur eine Unteraufgabe wieder öffnen wirkt auf die Hauptaufgabe |
| **Freie Zeitschätzungen** | Für Haupt- und Unteraufgaben optional; fehlende Schätzungen werden nicht als null Minuten behandelt |
| **Heutige Lernzeit** | Auf Übersicht und Heute die erfasste Lernzeit plus laufenden Fokus sehen; pro Fach auf Heute aufgeschlüsselt |
| **Tagesdiagramme** | In der Übersicht für Lernrhythmus und Fachverteilung *Heute* auswählen |
| **Kanban-Archiv** | Erledigte Aufgaben nach 48 Stunden automatisch im aufklappbaren Archiv; Filter für 10/30 Tage, alle Aufgaben, Fach und Text; jederzeit wieder öffnen |
| **Lernkategorien** | Kategorie je Session auswählen: **Vorlesung**, **Videos**, **Übungen** oder eigene Tags; Auswertung nach Zeitraum und Fach, ohne Doppelzählung |
| **Diagramm-Tooltips** | Modernere Hinweise beim Zeigen auf Balken, Kategorien, Legenden und Soll-Ist-Vergleiche |
| **Für heute** | Ganze Aufgaben oder beliebige einzelne Teile für heute markieren; die Tagesansicht zeigt die Auswahl |
| **Semester** | Semester anlegen, Fächer zuordnen, Fächer auch ohne Semester lassen |
| **Fächerfarben & Ziele** | Gut sichtbare Farbkacheln oder freier Farbwähler; Wochenziele vollständig optional |
| **Timer & Pausen** | Fokuszeit, echte Pausen mit Uhrzeiten, Unterbrechen/Fortsetzen, Session speichern |
| **Statistiken** | Lernzeit pro Fach, Wochen-/Monatsansichten, Soll-Ist-Differenz, kumulierter Verlauf |
| **Benutzer** | Administrator legt weitere lokale Benutzer an; getrennte Profile, Timer und Statistiken |
| **Daten** | JSON-Backup/Wiederherstellung, CSV-Export für Lernzeiten und Aufgaben |
| **Agentenimport** | JSON-Aufgaben aus E-Mails über Upload oder automatischen Polybox-Posteingang, Duplikate werden erkannt |
| **Oberfläche** | Deutsch/Englisch, Hell/Dunkel, Browser-Tab-Icon |

### Neu in Version 4

![Kanban mit Aufgabenarchiv](docs/screenshots/folio/07-archive.png)

[Vollständige aktuelle Bildergalerie (englisches Folio)](docs/SCREENSHOTS.md).

**Kategorien:** Beim Timer und beim manuellen Erfassen/Bearbeiten einer Lerneinheit gibt es ein eigenes Feld *Kategorie*. Im JSON wird die Tag-ID als `category_tag_id` gespeichert. Sonstige Tags bleiben erhalten; pro Session wird die Fokuszeit genau **einer** Kategorie zugeordnet. Bei alten Sessions ohne Feld dient der erste Tag als Rückfallwert. Nicht kategorisierte Lernzeit bleibt sichtbar. Neue und bestehende Profile erhalten einmalig die Tags *Vorlesung* und *Videos* neben *Übungen* (anschließend frei bearbeitbar). Ein gewählter Timer-Kategoriewert ersetzt die automatische Standardkategorie aus der Aufgabe.

**Heute und Mitternacht:** Tageswerte und Stundenbalken werden an der lokalen Mitternacht geteilt. Laufende Fokuszeit zählt auch dann, wenn der Timer gestern gestartet wurde. Pausen zählen nicht zur Lernzeit. Bei älteren Einträgen ohne Fokusintervalle ist die Verteilung nach Uhrzeit eine Näherung.

**Archiv:** Die App berechnet die Archivansicht allein anhand von `status=done` und einem `completed_at`, das mindestens 48 Stunden zurückliegt. Keine Aufgaben werden gelöscht oder aus dem JSON verschoben. Die Verknüpfung von Haupt- und Unteraufgaben bleibt erhalten. Durch Wiederöffnen kehrt eine Aufgabe ins Board zurück. Die Filter beziehen sich auf das Abschlussdatum.


### Lernzeit nach Uhrzeit

![Auswertungen im englischen Folio-Design](docs/screenshots/folio/12-insights.png)

Unter **Auswertungen → Deine Lernzeiten nach Uhrzeit** wählst du **letzte 24 Stunden**, **letzte 48 Stunden**, **typische Woche (Durchschnitt pro aktiver Woche)** oder **Wochenmuster (Gesamt über alle erfassten Wochen)**. Mit dem Fachfilter darüber kannst du beispielsweise NumCSE betrachten. Eine Vorlesung am Freitag von 08:00 bis 10:00 wird in den Freitagsfeldern angezeigt. Vier insgesamt geleistete Stunden zwischen 01:00 und 02:00 werden in der Gesamtansicht addiert. Hover oder Tastaturfokus zeigen die Dauer an. Der Wochendurchschnitt wird durch die Anzahl der Kalenderwochen **mit erfasster Lernzeit** geteilt; die Ansichten für 24/48 Stunden verwenden ein gleitendes Zeitfenster mit ggf. angefangener erster/letzter Stunde. Zeitzone ist die lokale Browser-Zeitzone. Pausen zählen nicht.

Neue Timer-Sessions speichern `focus_intervals` (ISO-8601-Zeitpaare in UTC), damit auch Unterbrechungen und die Grenze um Mitternacht korrekt abgebildet werden. Alte Profile bleiben gültig. Bei älteren Sessions ohne Fokusintervalle ist die stundenweise Zuordnung eine Schätzung anhand von Beginn, Ende, Fokusdauer und dokumentierten Pausen; die Oberfläche weist darauf hin. JSON-Backups enthalten die genauen Fokusintervalle, CSV enthält weiterhin die Gesamtfokuszeit.

### Screenshots

[Alle Funktionen im aktuellen englischen Folio-Design](docs/SCREENSHOTS.md), einschliesslich Prüfungsvorbereitung, Lernwand, Modern und Legacy im Vergleich. Die Bildschirmfotos zeigen die reale Anwendung mit synthetischen Beispieldaten.

## Installation unter Linux, macOS und Windows

Voraussetzung: Python **3.10+**, Git (oder das Repository-ZIP) und ein moderner Browser. Docker, Node.js und ein Datenbankserver sind für den Betrieb nicht nötig.

| Betriebssystem | Kompatibilität und Start |
|---|---|
| Ubuntu / Linux | Hauptentwicklungsplattform und automatisiert getestet: `./start.sh` bzw. `python3 server.py`. |
| macOS | Mit aktuellem Python voraussichtlich lauffähig: `python3 server.py`. Kein separater nativer macOS-Test. |
| Windows | Mit aktuellem Python und `tzdata` voraussichtlich lauffähig: `py -3 server.py` in PowerShell. Kein separater nativer Windows-Test. |

Der Server verwendet plattformübergreifende Funktionen der Python-Standardbibliothek. Die CI- und Browser-Regressionstests laufen auf Linux; die macOS- und Windows-Anleitungen beruhen auf der Prüfung des Quellcodes, nicht auf nativen Testläufen.

**Linux / macOS (Terminal):**

```bash
git clone https://github.com/Saxermi/study_tracker.git
cd study_tracker
python3 --version
python3 server.py
```

Alternativ funktioniert in Linux/macOS auch `chmod +x start.sh && ./start.sh`. Ohne Git kannst du das Repository-ZIP entpacken und ein Terminal im entpackten Ordner öffnen.

**Windows (PowerShell):**

```powershell
git clone https://github.com/Saxermi/study_tracker.git
cd study_tracker
py -3 --version
py -3 -m pip install tzdata
py -3 server.py
```

Falls `py` nicht verfügbar ist, verwende `python` für Python 3, sowohl bei der Installation als auch beim Start. Windows stellt die von [zoneinfo](https://docs.python.org/3/library/zoneinfo.html#data-sources) verwendete IANA-Zeitzonendatenbank meist nicht bereit; `tzdata` liefert diese für wiederkehrende Vorlesungen. Auf Linux/macOS ist normalerweise kein zusätzliches Paket nötig.

Die App erreichst du unter **http://127.0.0.1:8765**. Beim ersten Start richtest du ein Administratorkonto mit mindestens zehn Zeichen Passwort ein. Danach kannst du Fächer, Semester, Aufgaben und Unteraufgaben erstellen. Das Terminal bleibt während der Nutzung offen. Beenden mit Ctrl+C.

```bash
python3 server.py --port 8766       # anderer Port
python3 server.py --no-browser      # Browser nicht automatisch öffnen
```

Unter Windows entsprechend `py -3 server.py --port 8766` oder `py -3 server.py --no-browser`. Updates aus einem Git-Checkout erfolgen mit `git pull --ff-only` und anschliessendem Neustart. Sichere vorher deine privaten Daten; beim ZIP-Update nur Programmdateien ersetzen.

**Update von StudyTracker 2.x:** Sichere zuerst den gesamten Ordner `data/`. Ersetze nur die Programmdateien, nicht deine bestehenden `data/accounts.json` und `data/profiles/`. Die neuen Felder sind rückwärtskompatibel; JSON-Backups verwenden weiterhin `version: 2`.

## Unteraufgaben sinnvoll nutzen

Beispiel: Hauptaufgabe **Aufgabe 1**, Teilaufgaben **B**, **C**, **D**.

1. Hauptaufgabe im Kanban erstellen.
2. Auf **+ Teil** auf ihrer Karte klicken oder beim Anlegen einer Aufgabe die **Hauptaufgabe** auswählen.
3. B/C/D erscheinen **direkt als eigene Kanban-Karten**, nicht versteckt in einem Dialog.
4. Du kannst beispielsweise nur B und C **für heute markieren**, einzeln mit dem Timer bearbeiten oder abhaken. Markierst du stattdessen Aufgabe 1 für heute, erscheinen auch ihre Teilaufgaben in der Tagesansicht.
5. Für jede Aufgabe ist die Zeitschätzung **optional**; auch das Erfassen von Lernzeit ist je Aufgabe separat möglich.
6. Sobald B, C und D erledigt sind, wird automatisch Aufgabe 1 abgeschlossen. Wenn du Aufgabe 1 abhaken willst, werden alle Teilaufgaben abgeschlossen. Wird die Hauptaufgabe wieder geöffnet, werden alle Teilaufgaben auf **Geplant** gesetzt; öffnest du nur C wieder, bleiben B und D erledigt.

Der Einfachheit halber gibt es **eine Unteraufgabenebene**. Haupt- und Unteraufgaben müssen zum gleichen Fach gehören. Wenn du eine Hauptaufgabe löschst, bleiben die Unteraufgaben als eigenständige Aufgaben erhalten.

### Statistiken ohne Doppelzählung

In der Gesamt-Soll-Ist-Auswertung wird jede **Hauptaufgabe/eigenständige Aufgabe nur einmal** gezählt. Die Ist-Zeit einer Hauptaufgabe umfasst ihre eigenen Sessions **und** die der Teilaufgaben. Die Schätzung der Hauptaufgabe dient als Gesamtbudget. Ist sie leer, werden die Schätzungen aller Unteraufgaben addiert, aber nur, wenn **alle** geschätzt wurden. Unbekannte Schätzungen werden aus dem Gesamtvergleich ausgeschlossen. Details der einzelnen Unteraufgaben bleiben in der Tabelle sichtbar. Im CSV stehen direkte Werte und aufsummierte Gesamtwerte getrennt.

Pausen zählen **nicht** als Lernzeit.

## Datenspeicherung und Polybox

Die App speichert ihre Daten standardmäßig unter `data/`:

```text
study_tracker/
├── server.py
├── start.sh
├── static/
├── AGENTS.md                 # Agentenanleitung Englisch
├── AGENTS.de.md              # Agentenanleitung Deutsch
└── data/                     # beim Start erstellt, von Git ignoriert
    ├── accounts.json        # Benutzer und gesalzene Passwort-Hashes
    ├── profiles/<id>.json   # Aufgaben, Semester, Sessions, Pausen pro Person
    └── inbox/<name>/        # Importordner für Agenten
        ├── processed/
        └── rejected/
```

Wenn der Ordner in einem **privaten** Polybox-/Nextcloud-Verzeichnis liegt, synchronisiert dein Client die Dateien. Polybox stellt aber **keinen Webserver** bereit. StudyTracker ist ausschließlich an `127.0.0.1` erreichbar. Verwende denselben Datenbestand **nicht gleichzeitig auf mehreren Computern**; konkurrierende Synchronisationsänderungen können Daten überschreiben. Mehrere Benutzer **innerhalb einer laufenden App** werden unterstützt.

Datenspeicher separat setzen:

```bash
STUDYTRACKER_DATA_DIR="$HOME/Nextcloud/private-study-data" ./start.sh

# Oberfläche bereits angemeldet öffnen (nur für passwortlose Konten):
STUDYTRACKER_AUTO_LOGIN="alex" ./start.sh
```

`STUDYTRACKER_AUTO_LOGIN` erstellt beim Öffnen der App automatisch eine lokale Sitzung, aber nur wenn das genannte Konto existiert und die passwortlose Anmeldung aktiviert ist; sonst erscheint die normale Anmeldeseite.

Windows PowerShell (Beispielpfad anpassen):

```powershell
$env:STUDYTRACKER_DATA_DIR = "$HOME\Nextcloud\private-study-data"
py -3 server.py
# Nach dem Beenden zurücksetzen, falls gewünscht:
Remove-Item Env:STUDYTRACKER_DATA_DIR
```

Zusätzliche tägliche Sicherungen liegen standardmäßig unter `~/.local/share/studytracker/backups/` (maximal 30 pro Benutzer). Bei Bedarf lässt sich das mit `STUDYTRACKER_BACKUP_DIR` ändern. Die Profil-JSON-Dateien sind **nicht verschlüsselt**; nur die Passwörter werden als gesalzene PBKDF2-Hashes gespeichert.

### Git-Sicherheit

Die `.gitignore` schützt insbesondere `/data/`, `/exports/`, `/backups/` und typische persönliche Exportdateien. Vor dem Push:

```bash
git check-ignore -v data/accounts.json
git ls-files data/   # keine Ausgabe erwartet
```

Bereits getrackte Dateien werden durch `.gitignore` nicht nachträglich entfernt. Niemals persönliche JSON-Backups oder CSV-Dateien committen.

## Aufgaben aus E-Mails automatisch importieren

Anleitungen: **[AGENTS.de.md](AGENTS.de.md)** ([English](AGENTS.md)), [Importanleitung](docs/IMPORT.de.md) ([English](docs/IMPORT.md)) und [Agent-Prompt](prompts/email-to-tasks.de.md) ([English](prompts/email-to-tasks.md)). Das maschinenlesbare Format steht in [`schemas/tasks-import.schema.json`](schemas/tasks-import.schema.json), ein Beispiel in [`examples/email-task-import.json`](examples/email-task-import.json).

```json
{
  "format": "studytracker.tasks.v1",
  "batch_id": "mail-analysis-2026-11-08",
  "tasks": [
    {"external_id":"mail-x:1","subject":"Mathematik","semester":"Herbstsemester 2026","title":"Übungsblatt 1","planned_minutes":120},
    {"external_id":"mail-x:1:B","parent_external_id":"mail-x:1","subject":"Mathematik","semester":"Herbstsemester 2026","title":"Teil B","planned_minutes":null},
    {"external_id":"mail-x:1:C","parent_external_id":"mail-x:1","subject":"Mathematik","semester":"Herbstsemester 2026","title":"Teil C","planned_minutes":35}
  ]
}
```

Die Verknüpfung funktioniert unabhängig von der Reihenfolge in der Datei. `batch_id` und `external_id` müssen bei wiederholten Importen gleich bleiben. **Die JSON-Schlüssel sind in beiden Sprachen identisch.**

Die fertige Datei kannst du in `data/inbox/<benutzername>/` ablegen oder über **Einstellungen → Import** hochladen. Die laufende App verarbeitet sie und verschiebt sie nach `processed/` bzw. `rejected/`. **E-Mails selbst werden nicht automatisch gelesen**; dafür brauchst du einen separat autorisierten Agenten/Connector.

## Tests

```bash
python3 -m unittest discover -s tests -v
node --check static/app.js
node --check static/i18n.js
```

**21 erfolgreiche Tests** für Kontentrennung, CSV/JSON, Pausen, sichere Importe, Status-Verknüpfung von Unteraufgaben, Löschen und Backup. Die Oberfläche wurde zusätzlich im Chromium-Browser mit simulierten Daten geprüft.

## Weitere Dokumente

- [API Deutsch](docs/API.de.md) · [API English](docs/API.md)
- [Import Deutsch](docs/IMPORT.de.md) · [Import English](docs/IMPORT.md)
- [Changelog Deutsch](CHANGELOG.de.md) · [Changelog English](CHANGELOG.md)
- [MIT-Lizenz](LICENSE)

## Optionale Exercise-Bewertung (StudyTracker 4.2)

Über **Bewerten** auf einer Kanban-Karte (auch im Archiv) kann jede Aufgabe höchstens **eine Bewertung** erhalten: Schwierigkeit (1–5), Lösungserfolg (richtig/teilweise/falsch), acht mögliche Hauptprobleme, Gesamthilfe (0–5) und ChatGPT-Hilfe (0–5). Alle Angaben sind freiwillig, auch die gesamte Bewertung kann leer bleiben. `0` bedeutet ausdrücklich keine Hilfe, ein leeres Feld **nicht bewertet**. Dies ist **kein** Versuchstagebuch oder Prüfungsmodus.

Im Dialog gibt es einen kopierbaren ChatGPT-Prompt und ein Feld zum Einfügen einer JSON-Antwort. Vorschläge werden erst nach deiner Überprüfung und Bestätigung gespeichert. JSON-Backup und Aufgaben-CSV enthalten die Bewertung. Siehe [Bewertungsformat](docs/EXERCISE_REVIEW.de.md) und [deutscher Prompt](prompts/exercise-review.de.md).


### ChatGPT-Bewertung speichern (Korrektur 4.2.1)

Wenn du eine JSON-Antwort im Bewertungsdialog einfügst, übernimmt **Bewertung speichern** noch nicht angewendete Rückmeldungen direkt. Die Schaltfläche **ChatGPT-Antwort übernehmen** bleibt optional. Fehlende oder `null`-Werte überschreiben keine gespeicherten oder manuell gewählten Angaben; manuelle Werte haben Vorrang. Ungültiges JSON zeigt einen Fehler und verhindert das Speichern. Gespeicherte Bewertungen sind auch auf Aufgabenkarten, in Heute und im Archiv sichtbar.

## 4.3 — Eigene Bewertung und GPT-Feedback getrennt

Im Bewertungsdialog stehen jetzt **Meine Einschätzung** und **ChatGPT-Einschätzung** mit einem direkten Vergleich. Einzelne GPT-Werte kannst du bewusst übernehmen; ohne Klick bleibt deine Bewertung unverändert. Eingefügtes GPT-JSON wird beim Speichern separat gesichert. Alle Angaben sind freiwillig; das JSON-Beispiel im Dialog wird nie automatisch gespeichert. JSON-Backups und Aufgaben-CSV enthalten beide Quellen.

Die Leerlauf-Abfrage überträgt nicht mehr alle fünf Sekunden das ganze Profil. Zusätzlich wird das Rendern großer Datenbestände optimiert. Siehe [Performance-Check](docs/PERFORMANCE.de.md) und [Bewertungsformat](docs/EXERCISE_REVIEW.de.md).

## Import-Assistent (v4.4): verschiedene Quellen, eindeutige IDs

Öffne **Einstellungen → Import → Import-Assistent**. Wähle zuerst das **bestehende Fach/Modul** und optional eine vorhandene **Hauptaufgabe**, dann den Quellentyp. Kopiere die Vorschau direkt als Markdown oder lade die `.md`-Datei herunter. Sie enthält nur IDs deines **eigenen Profils**. Anschliessend fügst du den Quellinhalt bei ChatGPT/einem Agenten hinzu, speicherst dessen reines JSON und importierst es über Einstellungen oder `data/inbox/<username>/`. **StudyTracker liest selbst keine E-Mails.**

Die Anleitungstypen (Deutsch und Englisch als separate Markdown-Dateien) sind:

- [E-Mail](prompts/import/email.de.md)
- [ChatGPT-Aufteilung](prompts/import/chatgpt.de.md)
- [Übungsblatt / PDF](prompts/import/sheet.de.md)
- [Vorlesungsfolien](prompts/import/lecture.de.md)
- [Kursplattform](prompts/import/lms.de.md)
- [Semesterplan](prompts/import/syllabus.de.md)
- [Eigene Notizen](prompts/import/notes.de.md)

Die generierten Aufgaben verwenden `subject_id` (exakte ID, kein Ratespiel). Für neue Hauptaufgaben und ihre Teilaufgaben verwende separate Aufgabenobjekte mit `parent_external_id`. Für Teilaufgaben einer **bestehenden ausgewählten** Hauptaufgabe nutze `parent_id`. Beide Felder dürfen nicht gemeinsam gesetzt werden. Der Server prüft, ob Fach und Hauptaufgabe im angemeldeten Profil existieren und zusammenpassen. Name-basierte ältere JSON-Importe bleiben kompatibel.


## Kopierbare KI-Ausgaben

Gib im Chat einen **kopierbaren JSON-Codeblock** (```json ... ```) ohne weiteren Text zurück. Importdateien enthalten ausschließlich den JSON-Inhalt **ohne** Codezäune.


**New:** Multi-issue feedback, optional concise strength and weakness sentences from user and GPT, skill gap, next action and GPT assistance types. Today tasks stay pinned after midnight. Kanban has an import shortcut. Copyable JSON output is requested in AI prompts.

## Fokusmodus, Tagesprioritäten und Kontoschutz

- **Aufgabe fertig + speichern** im Fokusmodus fragt jetzt nach der eigenen Übungsbewertung, **bevor** der Vorschlag für die nächste Aufgabe erscheint. Speichern oder bewusst überspringen ist möglich; GPT-Feedback bleibt separat.
- Die drei Tagesprioritäten bieten nur offene Aufgaben an, die bereits **Für heute** ausgewählt sind, inklusive Unteraufgaben und aus vorherigen Tagen übernommener Heute-Aufgaben.
- **Erfolge** zeigt einen spielerischen Vergleich der erfassten Fokuszeit mit der ca. 9 Stunden und 18 Minuten langen Herr-der-Ringe-Kinotrilogie; Pausen zählen nicht dazu.
- Unter **Einstellungen → Passwortschutz** kann das eigene Konto nach Eingabe des aktuellen Passworts passwortlos gestellt werden. Ein neues Passwort (10–150 Zeichen) aktiviert den Schutz wieder und meldet andere Sitzungen ab. Bestehende Konten bleiben standardmäßig geschützt. Achtung: Ohne Passwort kann jeder, der die lokale App erreicht, auf das Profil zugreifen.
- Der GPT-Bewertungsprompt berücksichtigt **alle belegten Teile A–D**, mittelt die Hilfebewertungen und unterscheidet Hilfegrad 3 und 5 anhand konkreter Beispiele. Eine reine Überprüfung nach eigenständiger Lösung zählt nicht als Hilfe oder Intervention; inhaltliche Hinweise während der Lösung zählen. Eine korrekte, offiziell akzeptierte Lösung gilt auch dann als bestanden, wenn sie nicht optimal ist. Optimierungsvorschläge bleiben getrennt. Das JSON-Schema bleibt unverändert; `help_total` umfasst alle belegten Hilfsquellen, `help_chatgpt` ausschliesslich ChatGPT.
