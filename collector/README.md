# Rung stats collector

Receives anonymous play events from the game and shows a summary.

## Where it runs

- VPS `wassim-vps`, folder `~/rung-stats` (Docker Compose project `rung-stats`).
- Container listens on `127.0.0.1:19300` only. nginx serves it at
  `https://rung.167-86-86-226.sslip.io` (file `/etc/nginx/sites-available/rung-stats.conf`).
- Certificate: certbot webroot (`/var/www/html`), renewed by the system's certbot timer;
  `/etc/letsencrypt/renewal-hooks/deploy/90-rung-stats-nginx` reloads nginx afterwards.
- Data: `~/rung-stats/data/stats.db` (SQLite). Secrets: `~/rung-stats/.env` (mode 600).

## Location

The game sends the device's time zone (for example `Africa/Tunis`); `zones.json` turns it into a country. IP addresses are never used. `zones.json` was built from the VPS's `/usr/share/zoneinfo/zone.tab` plus the old-name links in `tzdata.zi`.

## Look at the stats

Open `https://rung.167-86-86-226.sslip.io/dash`, user `rung`, password from
`~/rung-stats/.env` (`DASH_PASSWORD`). `/summary` gives the same as JSON.

## Update the code

After changing levels or their text, run `node collector/make-labels.mjs` so the dashboard shows the right names.

```sh
scp collector/server.mjs collector/dash.mjs collector/labels.json collector/zones.json collector/Dockerfile wassim-vps:rung-stats/
ssh wassim-vps 'cd ~/rung-stats && sudo docker compose -p rung-stats up -d --build'
```

## Remove it completely

```sh
ssh wassim-vps
cd ~/rung-stats && sudo docker compose -p rung-stats down
sudo rm /etc/nginx/sites-enabled/rung-stats.conf /etc/nginx/sites-available/rung-stats.conf
sudo nginx -t && sudo systemctl reload nginx
sudo certbot delete --cert-name rung.167-86-86-226.sslip.io
sudo rm /etc/letsencrypt/renewal-hooks/deploy/90-rung-stats-nginx
```
