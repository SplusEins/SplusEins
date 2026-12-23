#!/usr/bin/env bash
# Sets up Dokku with production and staging on an empty Ubuntu. Safe to run again.
set -euo pipefail

: "${SKED_USER:?}" "${SKED_PASSWORD:?}" "${LETSENCRYPT_EMAIL:?}"
: "${DEPLOY_KEY:?public SSH key of GitHub Actions}"
: "${COMMIT:?commit whose images are deployed to new apps}"

DOKKU_VERSION=v0.38.34

if ! command -v dokku >/dev/null; then
  wget -O /tmp/dokku-bootstrap.sh "https://dokku.com/install/$DOKKU_VERSION/bootstrap.sh"
  DOKKU_TAG=$DOKKU_VERSION bash /tmp/dokku-bootstrap.sh
fi

dokku plugin:installed letsencrypt ||
  dokku plugin:install https://github.com/dokku/dokku-letsencrypt.git
dokku letsencrypt:set --global email "$LETSENCRYPT_EMAIL"

dokku ssh-keys:list github >/dev/null 2>&1 || dokku ssh-keys:add github <<<"$DEPLOY_KEY"

dokku network:exists spluseins 2>/dev/null || dokku network:create spluseins

deploy_once() {
  [[ $(dokku ps:report "$1" --deployed) == true ]] ||
    dokku git:from-image "$1" "ghcr.io/spluseins/$2:$COMMIT"
}

setup() {
  local api=api$1 web=web$1
  local mount=/var/lib/dokku/data/storage/spluseins$1-cache:/tmp/spluseins-cache
  shift

  for app in "$api" "$web"; do
    dokku apps:exists "$app" 2>/dev/null || dokku apps:create "$app"
    dokku network:set "$app" attach-post-deploy spluseins
  done

  # only reachable through web
  dokku proxy:disable "$api"
  dokku config:set --no-restart "$api" SKED_USER="$SKED_USER" SKED_PASSWORD="$SKED_PASSWORD"
  install -d -o 1000 -g 1000 "${mount%%:*}"
  [[ $(dokku storage:list "$api") == *"$mount"* ]] || dokku storage:mount "$api" "$mount"

  dokku config:set --no-restart "$web" PORT=5000 API_URL="http://$api.web:5000"
  dokku domains:set "$web" "$@"
  dokku ports:set "$web" http:80:5000 https:443:5000

  deploy_once "$api" server
  deploy_once "$web" web
  dokku letsencrypt:enable "$web"
}

setup "" spluseins.de www.spluseins.de spluseins-i.ostfalia.de
setup -staging staging.spluseins.de

install -d -o dokku -g dokku /home/dokku/web/nginx.conf.d
cat >/home/dokku/web/nginx.conf.d/www.conf <<'EOF'
if ($host = www.spluseins.de) {
  return 301 https://spluseins.de$request_uri;
}
EOF
dokku nginx:reload
dokku letsencrypt:cron-job --add
