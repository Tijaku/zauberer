# Wizcord auf Ubuntu 24.04.4 LTS als Website installieren

Dieses Setup benötigt **kein Discord**. Der Server liefert Client, API und WebSocket unter
einer Origin aus. Discord-Zugangsdaten bleiben leer.

## Voraussetzungen

- Ubuntu 24.04.4 LTS mit einem Benutzer, der `sudo` nutzen darf
- Frisch aktualisiertes System (das Script macht `apt-get update` selbst)
- Optional: eine Domain mit A/AAAA-Record auf die Server-IP, falls HTTPS gewünscht ist

## Variante A – Projektordner hochladen und Script ausführen

Auf dem lokalen Rechner (PowerShell):

```powershell
scp -r . benutzer@SERVER_IP:/tmp/wizcord
```

Auf dem Server:

```bash
cd /tmp/wizcord
sudo bash deploy/setup-ubuntu.sh
```

Ohne Domain ist danach `http://SERVER_IP:3001` erreichbar.

Mit automatischem HTTPS über Caddy (DNS muss bereits auf den Server zeigen):

```bash
cd /tmp/wizcord
sudo env DOMAIN=wizcord.example.com bash deploy/setup-ubuntu.sh
```

Danach: `https://wizcord.example.com`

## Variante B – direkt aus Git installieren

```bash
sudo env REPO_URL=https://github.com/DEIN_USER/DEIN_REPO.git \
  bash /tmp/setup-ubuntu.sh
```

Mit Domain kombinieren:

```bash
sudo env REPO_URL=https://github.com/DEIN_USER/DEIN_REPO.git \
  DOMAIN=wizcord.example.com \
  bash /tmp/setup-ubuntu.sh
```

Das Script legt standardmäßig `/opt/wizcord` an, erstellt den Systembenutzer `wizcord`,
installiert Node.js 22, führt `npm ci` und `npm run build` aus und registriert einen
systemd-Dienst namens `wizcord`.

## Nützliche Optionen

| Variable | Standard | Zweck |
| --- | --- | --- |
| `APP_DIR` | `/opt/wizcord` | Installationsverzeichnis |
| `APP_USER` | `wizcord` | Systembenutzer für den Dienst |
| `PORT` | `3001` | Port des Express-Servers |
| `DOMAIN` | leer | Domain für Caddy/HTTPS; leer = direkter HTTP-Zugriff |
| `REPO_URL` | leer | Git-Repo klonen/updaten statt lokal kopieren |
| `NODE_MAJOR` | `22` | Node.js-Major-Version via NodeSource |

Beispiel mit eigenem Port:

```bash
sudo env PORT=3010 bash deploy/setup-ubuntu.sh
```

## Was das Script konkret macht

1. Installiert `curl`, `git`, `rsync`, `gnupg`, `ufw` und bei Bedarf Node.js 22.
2. Erstellt den Benutzer `wizcord` ohne Login-Shell und übernimmt `/opt/wizcord`.
3. Kopiert das Projekt (ohne `.git`, `node_modules`, `dist`, `.env`) bzw. klont/updated das Repo.
4. Schreibt `.env` mit `PORT`, `HOST`, optional `CLIENT_ORIGIN` und leeren Discord-Werten.
   - Mit `DOMAIN`: `HOST=127.0.0.1` → der Port ist nur lokal erreichbar, Caddy proxies davor.
   - Ohne `DOMAIN`: `HOST=0.0.0.0` → direkter Zugriff auf Port 3001.
5. Führt `npm ci` und `npm run build` als Benutzer `wizcord` aus.
6. Installiert `/etc/systemd/system/wizcord.service` und startet ihn.
7. Installiert und konfiguriert Caddy, falls `DOMAIN` gesetzt ist. Eine bestehende
   `/etc/caddy/Caddyfile` wird vorher mit Zeitstempel gesichert.
8. Erlaubt bei aktiver UFW `OpenSSH` sowie `80/443` (mit Domain) bzw. den gewählten Port.
9. Prüft `http://127.0.0.1:3001/api/health`.

> UFW wird **nicht** automatisch aktiviert, damit die SSH-Verbindung nicht unterbrochen wird.

## Betrieb & Update

```bash
systemctl status wizcord
journalctl -u wizcord -f
sudo systemctl restart wizcord
```

Update bei Git-Installation: Setup-Script einfach erneut mit denselben Variablen ausführen.
Es pullt, installiert Dependencies neu, baut den Client und startet den Dienst.

Ohne Git, z. B. nach manuellen Dateiänderungen:

```bash
sudo -u wizcord bash -c 'cd /opt/wizcord && npm ci && npm run build'
sudo systemctl restart wizcord
```

## Spiel starten

1. Website öffnen.
2. Namen eingeben.
3. Raumcode eingeben oder leer lassen → es wird ein neuer Raum erzeugt.
4. Der erzeugte Link enthält automatisch `?room=XXXX`; diesen an Freunde teilen.
5. Mindestens 3 Spieler nötig – der Host kann in der Lobby Bots hinzufügen.

## Fehlerbehebung

| Symptom | Prüfung |
| --- | --- |
| Seite lädt nicht | `systemctl status wizcord`, `journalctl -u wizcord -n 50` |
| WebSocket verbindet nicht | Bei Caddy: `curl -I https://DOMAIN/socket.io/`; Upgrade-Header müssen ankommen |
| `502 Bad Gateway` von Caddy | Läuft der Dienst? Lauscht er auf `127.0.0.1:PORT`? |
| HTTPS-Zertifikat fehlt | DNS zeigt noch nicht auf den Server oder Port 80 ist blockiert |
| Node zu alt | `node --version` muss ≥ 20.19 sein; Script mit `NODE_MAJOR=22` erneut ausführen |
| Port bereits belegt | `sudo ss -tulpn | grep :3001`, dann `#` anderes `PORT` verwenden |
| `npm ci` schlägt fehl | `package-lock.json` muss im Projekt vorhanden sein |

## Manuelle Deinstallation

```bash
sudo systemctl disable --now wizcord
sudo rm -f /etc/systemd/system/wizcord.service
sudo systemctl daemon-reload
sudo userdel wizcord
sudo rm -rf /opt/wizcord
# Falls Caddy nur für Wizcord installiert wurde:
sudo apt purge -y caddy
sudo rm -f /etc/apt/sources.list.d/caddy-stable.list /usr/share/keyrings/caddy-stable-archive-keyring.gpg
```
