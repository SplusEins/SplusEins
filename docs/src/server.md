# Server

Beim Server bzw. Backend handelt es sich um eine [NodeJS](https://nodejs.org) Anwendung, welche unter Verwendung des Web-Application-Frameworks [ExpressJS](https://expressjs.com) implementiert wurde.
Als Spracherweiterung zu JS wurde [Typescript](https://www.typescriptlang.org) gewwählt.

## Verzeichnisse und Dateien

- `../shared`: beinhaltet die `timetables.json`, eine JSON-Datei welche alle zur Verfügung stehende Pläne enthält, und in `api.ts` die Typen der API-Antworten
- `/lib`: beinhaltet Implementierung von verschiedenen Tools wie den Parser für die Stundenpläne
- `/controllers`: beinhaltet die Controller für die einzelnen Endpunkte des Servers
- `/model`: beinhaltet die Implementierung des Typescript Interfaces und Klassen
- `/tests`: beinhaltet Unit- und Integrationstests ([Vitest](https://vitest.dev)), `pnpm test` führt sie aus
- `/types`: Typen für Bibliotheken, die selbst keine mitbringen
- `config.ts`: liest alle Umgebungsvariablen, siehe [Konfiguration](konfiguration.md#backend)
- `App.ts`: beinhaltet Implementierung der App-Klasse in welcher die verschiedenen Controller integriert werden
- `server.ts`: Skript welcher eine Instanz der App-Klasse erstellt und startet
- `lib/cache.ts`: speichert Antworten langsamer Anfragen (z.B. an die Ostfalia-Server) als Dateien zwischen
- `lib/dayjs.ts`: konfiguriert die Datumsbibliothek [Day.js](https://day.js.org)

Node führt die TypeScript-Dateien direkt aus, sowohl im Entwicklungsmodus (`pnpm dev`) als auch mit `pnpm start`. Es gibt keinen Build-Schritt, `pnpm typecheck` prüft die Typen.

# API

Die API des Servers wird grundlegend über die Controller, welche sich im `server/controller` Verzeichnis befinden, beeinflusst.
Bei der API handelt es sich um eine REST-Schnittstelle welche mit dem JSON-Format arbeitet.

## Stundenplan

Die Endpunkte zum Abfragen der Stundenpläne durch das Frontend sind in der Datei `controller/splus.ts` definiert.

### GET `/splus/:timetable/:weeks`

**Parameter:**

- timetable: Stundenplan-ID wie in `shared/timetables.json`
- weeks: Eine oder mehrere durch Komma getrennte Kalenderwochen

**Rückgabe:**
Liefert ein Timetable-Objekt (siehe `model/SplusEinsModel.ts`), welche alle Events (Veranstaltungen) in diesem Plan in den angeforderten Wochen enthält.
`weeksWithLectures` enthält für jede Woche des Semesters mit Vorlesungen den Tag der ersten Vorlesung, damit das Frontend bei einer leeren Woche auf die nächsten Vorlesungen hinweisen kann.

`skippedEntries` zählt die Einträge des Plans, die nicht gelesen werden konnten.

Der Server vergleicht jeden neu abgerufenen Plan mit dem vorigen Stand (`lib/changes.ts`). Neue oder verschobene Termine der nächsten zwei Wochen haben bis zu ihrem Beginn `change` (`new`, `time` oder `room`), gestrichene bleiben bis dahin mit `change: 'cancelled'` enthalten.

**Beispiel:**
`/splus/informatik-wpf/33,34`

### GET `/splus/:timetables/:weeks{/:lectures}/:name`

**Parameter:**

- timetables: Eine oder mehrere durch Komma getrennte Stundenplan-IDs wie in `shared/timetables.json`
- weeks: Eine oder mehrere durch Komma getrennte Kalenderwochen
- lectures (optional): Eine oder mehrere durch Komma getrennte Liste von Lecture-IDs wie sie in einem Timetable-Objekt verwendet werden
- name: frei wählbarer Name für einen Stundenplan (für personalierte Pläne)

**Rückgabe:**
Liefert ein Timetable-Objekt (siehe `model/SplusEinsModel.ts`), welche alle Events (Veranstaltungen) oder falls übergeben, nur die angeforderten Veranstaltungen (lectures) enthält.
Der Stundenplan hat den übergebenen Namen.
`weeksWithLectures` berücksichtigt nur die übergebenen Veranstaltungen. `skippedEntries` zählt die nicht lesbaren Einträge aller übergebenen Pläne.
Eine Veranstaltung, die in mehreren der Pläne steht, ist nur einmal enthalten; `sources` nennt die Pläne, in denen sie steht.

**Beispiel:**
`/splus/informatik-wpf,informatik-1/33,34/D123A,GA31R/MeinPlan`

### GET `/splus/:timetable/lectures`

**Parameter:**

- timetable: Stundenplan-ID wie in `shared/timetables.json`

**Rückgabe:**
Liefert ein `Event`-Array (siehe `model/SplusEinsModel.ts`) mit dem ersten Termin jeder Vorlesung dieses Stundenplans. Damit kann herausgefunden werden, welches und wie viele Module es in diesem Plan gibt. Wird im Frontend genutzt, um die Liste zum Personalisieren eines Plans bereitzustellen.

Jede Vorlesung enthält zusätzlich `slots`, die Zeiten, zu denen sie in mindestens zwei Wochen stattfindet, z. B. `{ "day": 1, "start": "08:00", "end": "09:30" }` für montags (Wochentag nach ISO, Uhrzeit in deutscher Zeit). Blockveranstaltungen haben keine. Das Frontend erkennt daran Überschneidungen.

**Beispiel:**
`/splus/informatik-wpf/lectures`

## ICS

Der Endpunkt zum Abfragen der Stundenpläne im [iCalendar](https://de.wikipedia.org/wiki/ICalendar) Format für Kalender-Apps wie Outlook befindet sich in der Datei `controller/ics.ts`.

### GET `/ics/:version/:timetables/:lectures`

**Parameter:**

- version: Versionierung der API, aktuell noch nicht benötigt (zum Beispiel `v1`) verwenden
- timetables: Eine oder mehrere durch Komma getrennte Stundenplan-IDs wie in `shared/timetables.json`
- lectures (optional): Eine oder mehrere durch Komma getrennte Liste von Lecture-IDs wie sie in einem Timetable-Objekt verwendet werden

**Rückgabe:**
Liefert eine ICS-Datei aus, welche alle Events (Verstanstaltungen) oder falls übergeben, nur die angeforderten Veranstaltungen (lectures) enthält.
Die Anzahl der Wochen wird über die Umgebungsvariable `ICS_PRELOAD_WEEKS` bestimmt. Der Standardwert liegt bei 4 Wochen.
Gestrichene Termine haben den Status `CANCELLED` und „Entfällt: “ vor dem Titel.

**Beispiel:**
`/ics/v1/informatik-wpf,informatik-1/D123A,GA31R`

## Mensa

Der Endpunkt zum Abfragen der Mensa-Plan Daten befindet sich in der Datei `controller/mensa.ts`.

### GET `/mensa`

**Parameter:** keine

**Rückgabe:**
Liefert ein Array von Mensa-Objekten mit jeweils bis zu 6 Tagesplänen (siehe `model/SplusEinsModel.ts`), für alle eingetragenen Mensen. Die Daten kommen von der API des Studentenwerks (STW-ON), die Mensa in Wolfenbüttel besitzt dort die ID `130`. Jede Mensa hat zusätzlich einen festen `key` (`wf`, `wob`, `sz`, `sud`), über den das Frontend die gewählte Mensa speichert, und in `url` den Link zur Seite beim Studentenwerk.
Mensen, die nicht geladen werden konnten, fehlen in der Antwort. Konnte keine Mensa geladen werden, antwortet der Server mit `504` (Zeitüberschreitung bei STW-ON) bzw. `500`.

## Bus

Der Endpunkt zum Abfragen der Abfahrten von Bus und Bahn befindet sich in der Datei `controller/bus.ts`, die Haltestellen in `assets/busLocations.ts`: je Standort der Campus und die Ziele. Die Daten werden mit Hilfe des Motis-Clients und der Transitous-API abgerufen.

### GET `/bus/:location`

**Parameter:**

- `location`: Key des Standorts (`wf`, `wob`, `sz`, `sud`)

**Rückgabe:**
Liefert die Abfahrten je Haltestelle, den Campus zuerst: vom Campus zu jedem Ziel und von jedem Ziel zum Campus, je Strecke bis zu 5 nächste Fahrten ohne Umstieg mit Abfahrt (inklusive Verspätung), Verspätung in Minuten (`null` ohne Echtzeitdaten), Ankunft, Linie, Verkehrsmittel und Ziel. Fußwege zu einer Haltestelle in der Nähe sind erlaubt, solange sie nicht länger dauern als die Fahrt, deren Name steht dann in `stop`. Endet die Fahrt an einer Haltestelle in der Nähe des Ziels, steht deren Name in `exitStop`. Rufbusse (Flexo) werden ausgelassen. Unbekannte Standorte liefern `404`.
Die ID einer Haltestelle findet man über `https://api.transitous.org/api/v1/geocode?text=NAME&type=STOP`.

## News

Die Endpunkte zum Abfragen der News-Daten befinden sich in der Datei `controller/news.ts`.

### GET `/news/:newstypes?limit=NUMBER`

**Parameter:**

- newstypes: Komma getrennte Liste von News-Quellen. `campus` liefert die zentralen Nachrichten der Ostfalia-Website, davon die ersten drei Seiten, etwa drei Wochen. Die Fakultäten `b`, `e`, `f`, `g`, `h`, `i`, `k`, `m`, `r`, `s`, `v` und `w` liefern die zentralen Nachrichten, die die jeweilige Fakultät nennen. Die Campus38-News kommen über die WordPress-API mittels `campus38`. Andere Quellen werden mit 404 beantwortet.
- limit: Optional, limitiert die zurückgegebenen News auf diese Anzahl. Maximal zurückgegeben werden die 100 letzten News.

**Rückgabe:**
Liefert ein NewsElement-Array (siehe `model/SplusEinsModel.ts`) mit den ausgewählten News zurück. Die Beschreibungen werden auf 130 Zeichen gekürzt und die News nach Datum sortiert, die neuesten zuerst. `departments` enthält, wer eine Ostfalia-News veröffentlicht hat, z. B. `Fakultät Recht` oder `Sprachenzentrum`, sonst `Ostfalia`.

### GET `/news/:newstypes.rss?limit=NUMBER`

**Parameter:**
Erwartet dieselben Parameter wie die normale News-API.

**Rückgabe:**
Gibt dieselben Daten als RSS-Feed zurück.

## Parser

Der Parser für die Stundenpläne von sked befindet sich im Verzeichnis des Servers unter `/lib/SkedParser.ts`.

In Sked gibt es grundsätzlich drei verschiedene Arten von Stundenplänen. `Listenpläne` als Auflistung der Module, `grafische Pläne` als anschauliche Darstellung (einem Stundenplan nachempfunden) und `CSV-Pläne` (der Fakultät Informatik).
Für alle Versionen hat der Parser eine Implementierung, da es für manche Studiengänge nicht alle Formen gibt.

Die HTML-Parser Funktionen sind `parseSkedList` und `parseSkedGraphical`. `parseSkedGraphical` liest die Tabelle mit `lib/parseTable.ts` in Spalten von Zellen ein. Diese erhalten als Übergabeparameter das HTML der Stundenplanseite als String.
Mithilfe der Bibliothek [cheerio](https://cheerio.js.org/) kann auf die einzelnen Tags des HTML zugegriffen werden. Sie bildet die Grundlage des HTML-Parsers.

In beiden Implementierung wird so der Quelltext der Pläne nach den nötigen Informationen durchsucht.
Leider sind nicht alle Pläne gleich aufgebaut:

- Die Listenpläne haben teilweise eine unterschiedliche Anzahl von Spalten, deshalb legt `LIST_LAYOUTS` je Spaltenanzahl fest, welche Spalte welches Feld enthält.
- Die Texte der Module, welche im grafischen Plan eingetragen sind abhängig von der Fakultät unterschiedlich aufgebaut. So wird als Beispiel manchmal erst der Raum oder erst der Dozent genannt.

Beschäftigt man sich mit dem Parser muss man diese Punkte **zwangsläufig** beachten.

`parseSkedCSV` ist die Funktion für das CSV, hier wird lediglich das CSV eingelesen und anhand der Spaltenüberschriften zugeordnet. Diese Methode ist bevorzugt, da sie am wenigstens Fehler erzeugt.

Alle Implementierung der Parser liefern eine Liste vom Interface _ParsedLecture_ zurück, wie es in `/model/SplusModel.ts` definiert ist.

## Struktur der Stundenpläne

Für jeden Plan muss ein JSON-Objekt in der Datei definiert werden und in `/shared/timetables.json` abgelegt werden.
Diese müssen folgende Struktur besitzen:

```json
{
  "id": "informatik-1",
  "label": "Informatik",
  "faculty": "Informatik",
  "degree": "Bachelor of Science",
  "semester": "1",
  "raumplan": false,
  "type": "list",
  "timetablePath": "https://stundenplan.ostfalia.de/i/Semester/Semester-Liste/I-B.Sc. Informatik 1. Sem.html"
}
```

- `id` ist eine selbstgewählter, lesbarer Identifier welcher im Pfad einer SplusEins URL enthalten ist z.B. `https://spluseins.de/plan/informatik-1`
- `label` ist ein Bezeichner welcher zum Beispiel die Vertiefungsrichtung bzw. Studienrichtung kennzeichnet
- `faculty` gibt die Fakultät an
- `degree` gibt den angestrebten Studienabschluss an
- `semester` gibt über­ra­schen­der­wei­se das Semester an
- `raumplan` ist ein Boolean-Wert welcher angibt, ob es sich um einen Raumplan handelt
- `type` ist ein String welcher angibt, ob es sich um einen grafischen Plan (`graphical`, der häufigste Fall), einen Listenplan (`list`) oder einen CSV-Plan handelt (`csv`)
- `timetablePath` gibt den Pfad an, über welchen der Plan in der Sked Anwendung abgerufen werden kann (z.B. `http://stundenplan.ostfalia.de/i/Semester/Semester-Liste/I-B.Sc. Informatik 1. Sem.html`)
