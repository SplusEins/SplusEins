# Betrieb

## Deployment

`server/Dockerfile` und `web/Dockerfile` bauen je ein Image. GitHub Actions lädt sie in die GitHub Container Registry (`ghcr.io/spluseins/server` und `web`, für Staging dieselben Images) und lässt sie von [Dokku](https://dokku.com) mit `git:from-image` deployen. Auf dem Server wird nichts gebaut.

`deploy.yml` deployt bei jedem Push auf `master` die Apps `api` und `web`, `deploy-dev.yml` (manuell) die Apps `api-staging` und `web-staging`. Ein bereits gebautes Image kann auch von Hand deployt werden, z.B. `dokku git:from-image api ghcr.io/spluseins/server:COMMIT_SHA`.

Das Web-Image liefert die gebaute App mit [Caddy](https://caddyserver.com) aus (`web/Caddyfile`) und leitet `/api` weiter. Es liest zur Laufzeit:

- `PORT`: Port (Default: `5000`)
- `API_URL`: URL der API ohne Pfad (z.B. `http://api.web:5000`)

Beim Bauen in GitHub Actions werden fest eingebaut:

- `PROTECTED_INFORMATION`: Namen der Team-Mitglieder für Impressum und Datenschutz (Secret)
- `GIT_REV`: Git-Commit des Builds, wird auf Staging verlinkt

Die Variablen der API stehen in der [README](../README.md#setup-backend).

### Aufsetzen des Dokku-Servers

[`setup.sh`](../setup.sh) richtet auf einem leeren Ubuntu Dokku mit Production und Staging ein und kann jederzeit erneut laufen.

1. Die Domains müssen auf den Server zeigen und die Ports 80 und 443 offen sein, sonst gibt es keine SSL-Zertifikate.
2. In GitHub die Secrets `PRIVATE_KEY` (SSH-Key für den `dokku`-Benutzer) und `PROTECTED_INFORMATION` setzen. Die Packages in der GitHub Container Registry müssen öffentlich sein, damit Dokku sie ohne Login laden kann.
3. Als root ausführen, `DEPLOY_KEY` ist der öffentliche Teil von `PRIVATE_KEY` und `COMMIT` ein Commit von `master`, dessen Images schon gebaut sind:
   ```bash
   export SKED_USER=... SKED_PASSWORD=... LETSENCRYPT_EMAIL=... DEPLOY_KEY="ssh-ed25519 ..." COMMIT=...
   ./setup.sh
   ```

## Wartung

### Semesterwechsel

Zum Semesterwechsel ist keine manuelle Anpassung nötig. `sked_parser` leitet das Semester aus dem Datum ab (ab Januar `ss{yy}`, ab Juli `ws{yy}`) und überspringt Pläne anderer Semester. Es muss nur der PR mit den neuen Plänen gemerged werden.

Danach sollte von jeder Fakultät mindestens ein Stundenplan in der App angeschaut werden: Sind alle Studiengänge da, werden die Dozierenden zensiert und die Räume richtig angezeigt? Fehlen Pläne, ist eventuell eine Übersichts-URL in [`timetable-config.yaml`](../timetable-config.yaml) veraltet. Zeigt SplusEins gar keine Termine, die Ostfalia aber schon, muss eventuell der Parser (`server/lib/SkedParser.ts`) angepasst werden.

### Aktualisierung der Pläne

Ändern sich die Pläne oder deren URLs, erstellt eine tägliche GitHub Action mit [sked_parser](../sked_parser) einen PR, der `shared/timetables.json` aktualisiert. Er sollte grob überprüft und zeitnah gemerged werden. Neue Pläne ohne anstehende Termine nimmt sie erst auf, sobald die Fakultät sie füllt. Zu Semesterbeginn kann der PR noch alte Pläne von Fakultäten enthalten, die ihre neuen noch nicht veröffentlicht haben.

Die Action kann [hier](https://github.com/SplusEins/SplusEins/actions/workflows/timetables.yml) mit `Run workflow` manuell gestartet werden. In Forks braucht sie `OSTFALIA_USER` und `OSTFALIA_PASS` als Repository Secrets, sonst kann sie nur die Pläne der Fakultät I abrufen.

### Dependencies

Der Renovate-Bot öffnet PRs für Updates. Sie können gemerged werden, solange der Changelog in der PR-Beschreibung keine kritischen Breaking Changes zeigt.

### Ubuntu-Server

Der Server der Fakultät I sollte gelegentlich mit `apt-get dist-upgrade` aktualisiert werden, Sicherheitsupdates installiert er automatisch. Abfragen vom `dokku`-Paket können meist mit dem Default bestätigt werden, danach muss der Server neu gestartet werden. Alle paar Jahre muss außerdem die Ubuntu-Version mit `do-release-upgrade` aktualisiert werden.
