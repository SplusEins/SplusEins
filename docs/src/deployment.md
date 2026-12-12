# Deployment

## Dokku

Die Ordner `server/`, `web/` und `docs/` enthalten jeweils ein `Dockerfile`. GitHub Actions baut daraus die Images, lädt sie in die GitHub Container Registry (`ghcr.io/spluseins/server`, `web` und `docs`, für Staging dieselben Images) und lässt sie von [Dokku](https://dokku.viewdocs.io) mit `git:from-image` deployen. Auf dem Server wird nichts gebaut.

`deploy.yml` deployt bei jedem Push auf `master` die Apps `api`, `web` und `docs`, `deploy-dev.yml` (manuell) die Apps `api-staging` und `web-staging`. Ein bereits gebautes Image kann auch von Hand deployt werden, z.B. `dokku git:from-image api ghcr.io/spluseins/server:COMMIT_SHA`.

### Aufsetzen des Dokku-Servers

1. Installation von Dokku [nach Anleitung](http://dokku.viewdocs.io/dokku/getting-started/installation/). Im anschließenden Web-Setup **VHOSTS aktivieren**.
2. Apps anlegen: `dokku apps:create api`, ebenso für `web`, `docs`, `api-staging` und `web-staging`.
3. In GitHub die Secrets `PRIVATE_KEY` (SSH-Key für den `dokku`-Benutzer) und `PROTECTED_INFORMATION` (siehe [Umgebungsvariablen](./konfiguration.md#umgebungsvariablen)) setzen. Die Packages in der GitHub Container Registry müssen öffentlich sein, damit Dokku sie ohne Login laden kann.
4. Netzwerk-Konfiguration für Dokku anlegen, damit die Container untereinander kommunizieren können.
   ```bash
   dokku network:create spluseins
   dokku network:set web attach-post-deploy spluseins
   dokku network:set api attach-post-deploy spluseins
   dokku network:set docs attach-post-deploy spluseins
   dokku network:rebuildall
   dokku ps:restart web
   dokku ps:restart api
   dokku ps:restart docs
   ```
5. Setzen der Umgebungsvariablen für die Module, siehe [Umgebungsvariablen](./konfiguration.md#umgebungsvariablen). Besonders wichtig sind die Variablen `HOST` (für `api`) und `API_URL` (für `web`), diese müssen wie folgt **auf dem Server** gesetzt werden:
   ```bash
   dokku domains:add web spluseins.de spluseins-i.ostfalia.de
   dokku config:set web API_URL=http://api.web:5000/ DOCS_URL=http://docs.web:5000/
   ```
   Die Variablen `PROTECTED_INFORMATION` und `GIT_REV` werden beim Bauen in GitHub Actions fest in das Frontend eingebaut. Nach einer Änderung muss der Deploy-Workflow erneut laufen.
   Der Cache der API enthält auch den vorigen Stand jedes Plans für die Änderungsmarkierungen und muss Deployments überstehen:
   ```bash
   dokku storage:ensure-directory spluseins-cache
   chown 1000:1000 /var/lib/dokku/data/storage/spluseins-cache
   dokku storage:mount api /var/lib/dokku/data/storage/spluseins-cache:/tmp/spluseins-cache
   ```
   Für `api-staging` genauso mit `spluseins-staging-cache`.
   ::: tip
   Port 5000 ist der Standard für die Anwendung **innerhalb** des Dokku-Containers, welcher mit `APP_NAME.web` angesprochen werden kann. Die `web`-Anwendung bringt einen Proxy mit (`web/server.ts`), der dann Requests von `/api` und `/docs` auf die URLs in den Umgebungsvariablen weiterleitet.
   :::
6. SSL-Zertifikat angelegen:
   ```bash
   dokku domains:add frontend www.spluseins.de # wichig für redirect im nächsten schritt
   dokku letsencrypt:enable frontend
   dokku domains:remove frontend www.spluseins.de # domain wieder entfernen
   dokku letsencrypt:cron-job --add
   ```
7. Nginx: Weiterleitungen von www auf non-www anlegen, außerdem Catch-All hinzufügen. Dafür folgende Datei anlegen `/etc/nginx/conf.d/00-default-vhost.conf` mit Inhalt:

   ```nginx
   server {
       listen 80 default_server;
       listen [::]:80 default_server;

       server_name _;
       access_log off;
       return 410;
   }

   server {
       listen 443 ssl;
       listen [::]:443 ssl;

       server_name _;
       ssl_certificate /home/dokku/web/letsencrypt/certs/current/certificates/spluseins.de.crt;
       ssl_certificate_key /home/dokku/web/letsencrypt/certs/current/certificates/spluseins.de.key;
       return 410;
   }

   server {
       listen 80;
       listen [::]:80;

       server_name www.spluseins.de;
       return 301 https://spluseins.de$request_uri;
   }

   server {
       listen 443 ssl;
       listen [::]:443 ssl;

       server_name www.spluseins.de;
       ssl_certificate /home/dokku/web/letsencrypt/certs/current/certificates/spluseins.de.crt;
       ssl_certificate_key /home/dokku/web/letsencrypt/certs/current/certificates/spluseins.de.key;
       return 301 https://spluseins.de$request_uri;
   }
   ```

## Manuell

[Siehe README](https://github.com/SplusEins/SplusEins) zum Ausführen der Module im Development-Modus. Die Dokumentation der einzelnen Umgebungsvariablen befindet sich im [Konfiguration-Abschnitt](konfiguration.md#umgebungsvariablen) bzw. in der vorherigen Anleitung zu Dokku.

Alle Module (`docs`, `server`, `web`) können dazu **jeweils** mit den folgenden Befehlen in den produktiven Betrieb gebracht werden:

```bash
# Install all modules
npm install
# build (not needed for server) and launch
npm run build
npm start
```
