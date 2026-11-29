# Wizcord

> **Disclaimer:** Dieses Projekt wurde größtenteils KI-generiert. Code und Dokumentation sollten entsprechend geprüft werden.

Ein server-autoritatives Multiplayer-Kartenspiel (3–6 Spieler) für den Browser.
Der Server verwahrt den kompletten Spielzustand; Clients erhalten ausschließlich die eigenen
Handkarten, den Trumpf, den aktuellen Stich sowie Ansagen/Stiche/Punkte aller Spieler.

## Inhaltsverzeichnis

- [Architektur](#architektur)
- [Voraussetzungen](#voraussetzungen)
- [Lokal starten](#lokal-starten)
- [Tests & Build](#tests--build)
- [Hosting](#hosting)
- [Mit HTTPS / Reverse Proxy](#mit-https--reverse-proxy)
- [Client und API auf getrennten Hosts](#client-und-api-auf-getrennten-hosts)
- [Produktionsbetrieb – Details](#produktionsbetrieb--details)
- [Umgebungsvariablen](#umgebungsvariablen)
- [Fehlerbehebung](#fehlerbehebung)

## Architektur

```
zauberer/
├── shared/    # TypeScript-Typen und Konstanten (GameState, ClientGameState, Events)
├── server/    # Express + Socket.io, WizcordEngine, Räume, Highscores
└── client/    # Vite + React + Tailwind
```

- `server/src/game/WizcordEngine.ts` ist eine reine State-Machine ohne Netzwerkabhängigkeit.
- `server/src/rooms/RoomManager.ts` verwaltet Räume, Sitzungen/Reconnect und sendet pro Socket
  eine gefilterte `ClientGameState`.
- Der autoritative `GameState` (Kartenstapel, fremde Hände, Session-Tokens) verlässt niemals den Server.
- Räume werden über einen Raumcode zugeordnet; bleibt er leer, erzeugt der Server einen neuen.

## Voraussetzungen

- Node.js ≥ 20.19
- npm

> **PowerShell-Hinweis:** Falls `npm` wegen einer deaktivierten Execution Policy scheitert
> (`npm.ps1 kann nicht geladen werden`), `npm.cmd` verwenden – oder einmalig pro Sitzung
> `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` ausführen. Die Beispiele unten
> nutzen durchgehend `npm.cmd`.

## Lokal starten

```powershell
npm.cmd install
Copy-Item .env.example .env
npm.cmd run dev
```

- Client: <http://localhost:5173>
- Server: <http://localhost:3001> (`/api/health`)
- Im Browser Namen eingeben und ggf. Raumcode eintragen.
- Für mehrere Spieler denselben Raumcode eingeben oder den automatisch erzeugten Link
  mit `?room=XXXX` teilen. Der erste Spieler im Raum ist Host und startet die Partie.
- Der Host kann in der Lobby über **„Bot hinzufügen“** bis zu 6 Spieler auffüllen.
  Bots werden vom Server gesteuert (Ansage, Trumpfwahl, Kartenspiel) und können
  über das „X“ am Platz wieder entfernt werden. Sie werden nie Host und erhalten
  keine fremden Karteninformationen.

Der Vite-Dev-Server proxyt `/api` und `/socket.io` an den Backend-Port
(Standard `3001`, konfigurierbar via `VITE_DEV_BACKEND_URL`).

## Tests & Build

```powershell
npm.cmd run typecheck   # alle Workspaces
npm.cmd test            # Vitest (Spiellogik)
npm.cmd run build       # Typecheck + Vite-Build nach client/dist
npm.cmd start           # Server starten (serviert bei vorhandenem Build auch den Client)
```

## Hosting

> **Ubuntu 24.04 LTS:** Fertiges Setup-Script und Schritt-für-Schritt-Anleitung liegen in
> [`deploy/UBUNTU.md`](deploy/UBUNTU.md) bzw. [`deploy/setup-ubuntu.sh`](deploy/setup-ubuntu.sh).

Für den Betrieb reicht **ein** Prozess: Der Express-Server liefert nach dem Build
Client, API und Socket.io unter derselben Origin aus.

```powershell
npm.cmd ci
npm.cmd run build
$env:PORT=3001
npm.cmd start
```

Danach ist die Seite unter `http://localhost:3001` erreichbar. Im Browser Name eingeben,
Raumcode teilen und losspielen. Der Server übernimmt Reconnect und alle Spiellogik.

## Mit HTTPS / Reverse Proxy

Caddy übernimmt HTTPS und WebSocket-Upgrades automatisch:

```caddyfile
wizcord.example.com {
  reverse_proxy localhost:3001
}
```

Nginx benötigt explizite Upgrade-Header:

```nginx
server {
  listen 443 ssl http2;
  server_name wizcord.example.com;

  ssl_certificate     /pfad/fullchain.pem;
  ssl_certificate_key /pfad/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Wichtig ist der WebSocket-Upgrade für `/socket.io`; ohne ihn verbindet der Client nicht.

## Client und API auf getrennten Hosts

Wenn der Client z. B. auf Netlify/Vercel liegt und nur die API auf einem eigenen Server:

```powershell
$env:VITE_SOCKET_URL="https://api.example.com"
$env:VITE_SOCKET_PATH="/socket.io"
npm.cmd run build
```

Auf dem Server passend die Origin erlauben:

```powershell
$env:CLIENT_ORIGIN="https://wizcord.example.com"
npm.cmd start
```

Die `VITE_`-Variablen müssen beim **Build** gesetzt sein, `CLIENT_ORIGIN` beim **Serverstart**.

## Produktionsbetrieb – Details

Der Express-Server auf Port `PORT` (Standard 3001) liefert nach `npm.cmd run build` gleichzeitig:

- `client/dist` (statische Website)
- `/api/health`, `/api/highscores`
- `/socket.io` (WebSocket)

`npm.cmd start` nutzt `tsx`; daher auf dem Host die **vollen** Dependencies installieren
(`npm.cmd ci`, nicht `--omit=dev`). Ein Reverse Proxy mit HTTPS ist empfohlen.

## Umgebungsvariablen

Alle Variablen stehen in einer gemeinsamen `.env` im Repository-Root (Vite lädt nur
`VITE_`-Variablen, der Server lädt die Datei via `dotenv`).

| Variable | Ort | Zweck | Standard |
| --- | --- | --- | --- |
| `PORT` | Server | HTTP-Port | `3001` |
| `HOST` | Server | Bind-Adresse (`127.0.0.1` hinter Reverse Proxy) | `0.0.0.0` |
| `CLIENT_ORIGIN` | Server | Komma-getrennte CORS-Origins | leer = alle erlaubt |
| `VITE_DEV_BACKEND_URL` | Client | Ziel des Vite-Proxys | `http://localhost:3001` |
| `VITE_SOCKET_PATH` | Client | Socket.io-Pfad überschreiben | `/socket.io` |
| `VITE_SOCKET_URL` | Client | Socket.io-URL überschreiben (bei getrenntem API-Host) | `window.location.origin` |

## Fehlerbehebung

| Symptom | Lösung |
| --- | --- |
| `Blocked request. This host is not allowed` | Host in `server.allowedHosts` in `client/vite.config.ts` ergänzen |
| Website bleibt bei „Verbinde mit dem Wizcord-Server …“ | Reverse Proxy prüfen: `/socket.io` braucht WebSocket-Upgrade. Bei getrenntem API-Host `VITE_SOCKET_URL` beim Build und `CLIENT_ORIGIN` am Server setzen |
| Raum bleibt bei 1 Spieler hängen | Mindestens 3 Spieler nötig; zweites Fenster mit gleichem Raumcode öffnen |
| `SESSION_INVALID` nach Reconnect | Lokale Session wurde zurückgesetzt – Client tritt automatisch als neuer Spieler bei |
