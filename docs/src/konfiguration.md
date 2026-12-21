# Konfiguration

## Umgebungsvariablen

Sowohl Frontend als auch Backend können bzw. müssen über Umgebungsvariablen konfiguriert werden.

### Frontend

Das Frontend ist eine Single-Page-App (Vue 3, gebaut mit Vite). `npm run build` erzeugt statische Dateien in `web/dist/`. Im Docker-Image liefert [Caddy](https://caddyserver.com) (`web/Caddyfile`) diese Dateien und die gebaute Dokumentation unter `/docs` aus und leitet `/api` weiter.

Zur Laufzeit:

- `PORT`: Port des Servers (Default: `3000` mit Vite, `5000` im Docker-Image)
- `API_URL`: URL der API ohne `/api` Suffix und ohne Pfad (z.B. `http://localhost:50001`), alle Requests zu `/api` werden zu dieser URL weitergeleitet.
- `DOCS_URL`: Nur für `npm run dev`: URL der Dokumentation (z.B. `http://localhost:50002/`), alle Requests zu `/docs` werden zu dieser URL weitergeleitet.

Beim Bauen (`npm run build`), da diese Werte fest in die App eingebaut werden:

- `PROTECTED_INFORMATION`: Namen der Team-Mitglieder für das Impressum und die Datenschutz-Seite
- `GIT_REV`: Git-Commit des Builds, wird auf dem Staging-Server verlinkt

### Backend

- `HOST`: Host (Domain oder IP) des Servers (Default: `127.0.0.1`)
- `PORT`: Port des Servers (Default: `3001`)
- `SKED_USER`: stundenplan.ostfalia.de Benutzername
- `SKED_PASSWORD`: stundenplan.ostfalia.de Passwort
- `CACHE_PATH`: Pfad welcher angibt wo gecachte Daten gespeichert werden sollen (Default: `/tmp/spluseins-cache`)
- `CACHE_DISABLE`: Wenn gesetzt (z.B. `true`), wird nichts zwischengespeichert (Default: Cache aktiv)
- `API_PREFIX`: Optionales Präfix des Servers z.B. `/api`
- `ICS_PRELOAD_WEEKS`: Anzahl der Wochen, welche bei ICS-Kalenderabfragen zurückgeliefert werden (Default: `4`)
- `NEWS_CACHE_SECONDS`: Cache-Dauer in Sekunden für News-Abfragen (Default: `10800`)
- `MENSA_CACHE_SECONDS`: Cache-Dauer in Sekunden für Mensa-Abfragen (Default: `7200`)
- `SPLUS_CACHE_SECONDS`: Cache-Dauer in Sekunden für Stundenplan-Abfragen (Default: `10800`)
- `BUS_CACHE_SECONDS`: Cache-Dauer in Sekunden für Bus-Abfragen (Default: `60`)
- `CENSOR_DISABLE`: Wenn gesetzt, werden die Namen der Dozenten nicht abgekürzt

Alle Variablen werden in `server/config.ts` gelesen. Ist eine Zahl ungültig, startet der Server nicht.
