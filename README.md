# Wizcord – Discord Activity

Ein server-autoritatives Multiplayer-Kartenspiel (3–6 Spieler) für Discord Activities.
Der Server verwahrt den kompletten Spielzustand; Clients erhalten ausschließlich die eigenen
Handkarten, den Trumpf, den aktuellen Stich sowie Ansagen/Stiche/Punkte aller Spieler.

## Inhaltsverzeichnis

- [Architektur](#architektur)
- [Voraussetzungen](#voraussetzungen)
- [Web-Modus (Standard)](#web-modus-standard)
- [Lokal starten (Web-Modus)](#lokal-starten-web-modus)
- [Tests & Build](#tests--build)
- [Als Website hosten (ohne Discord)](#als-website-hosten-ohne-discord)
- [Discord-App einrichten (optional)](#discord-app-einrichten-optional)
- [Lokales Testen in Discord mit cloudflared](#lokales-testen-in-discord-mit-cloudflared)
- [Produktionsbetrieb](#produktionsbetrieb)
- [Umgebungsvariablen](#umgebungsvariablen)
- [Fehlerbehebung](#fehlerbehebung)

## Architektur

```
zauberer/
├── shared/    # TypeScript-Typen und Konstanten (GameState, ClientGameState, Events)
├── server/    # Express + Socket.io, WizcordEngine, Räume, OAuth-Tausch
└── client/    # Vite + React + Tailwind + @discord/embedded-app-sdk
```

- `server/src/game/WizcordEngine.ts` ist eine reine State-Machine ohne Netzwerkabhängigkeit.
- `server/src/rooms/RoomManager.ts` verwaltet Räume, Sitzungen/Reconnect und sendet pro Socket
  eine gefilterte `ClientGameState`.
- Der autoritative `GameState` (Kartenstapel, fremde Hände, Session-Tokens) verlässt niemals den Server.
- Räume werden über `instanceId` (Discord) oder Raumcode (Web-Modus) zugeordnet.

## Voraussetzungen

- Node.js ≥ 20.19
- npm
- Optional: [cloudflared](https://github.com/cloudflare/cloudflared#installing-cloudflared) für Discord-Proxy-Tests

> **PowerShell-Hinweis:** Falls `npm` wegen einer deaktivierten Execution Policy scheitert
> (`npm.ps1 kann nicht geladen werden`), `npm.cmd` verwenden – oder einmalig pro Sitzung
> `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` ausführen. Die Beispiele unten
> nutzen durchgehend `npm.cmd`.

## Web-Modus (Standard)

Der Client prüft beim Start, ob er in einer Discord-Activity läuft
(URL-Parameter `frame_id` + `instance_id`). Auf einer normalen Website ist das nicht der Fall:
Dann wird automatisch der Web-Modus verwendet. Dort gibst du nur einen Namen ein und teilst
einen Raumcode bzw. den Link mit `?room=XXXX`. **Discord-Zugangsdaten werden dafür nicht benötigt.**

## Lokal starten (Web-Modus)

```powershell
npm.cmd install
Copy-Item .env.example .env
npm.cmd run dev
```

- Client: <http://localhost:5173>
- Server: <http://localhost:3001> (`/api/health`)
- Im Browser erscheint die **Web-Eingabe**: Name eingeben und ggf. Raumcode eintragen.
- Für mehrere Spieler denselben Raumcode eingeben oder den automatisch erzeugten Link
  mit `?room=XXXX` teilen. Der erste Spieler im Raum ist Host und startet die Partie.
- Der Host kann in der Lobby über **„Bot hinzufügen“** bis zu 6 Spieler auffüllen.
  Bots werden vom Server gesteuert (Ansage, Trumpfwahl, Kartenspiel) und können
  über das „X“ am Platz wieder entfernt werden. Sie werden nie Host und erhalten
  keine fremden Karteninformationen.

Der Vite-Dev-Server proxyt `/api`, `/socket.io`, `/.proxy/api` und `/.proxy/socket.io`
an den Backend-Port (Standard `3001`, konfigurierbar via `VITE_DEV_BACKEND_URL`).

## Tests & Build

```powershell
npm.cmd run typecheck   # alle Workspaces
npm.cmd test            # Vitest (Spiellogik, 50 Tests)
npm.cmd run build       # Typecheck + Vite-Build nach client/dist
npm.cmd start           # Server starten (serviert bei vorhandenem Build auch den Client)
```

## Als Website hosten (ohne Discord)

> **Ubuntu 24.04 LTS:** Fertiges Setup-Script und Schritt-für-Schritt-Anleitung liegen in
> [`deploy/UBUNTU.md`](deploy/UBUNTU.md) bzw. [`deploy/setup-ubuntu.sh`](deploy/setup-ubuntu.sh).

Für reines Web-Hosting reicht **ein** Prozess: Der Express-Server liefert nach dem Build
Client, API und Socket.io unter derselben Origin aus. Discord muss dabei nicht konfiguriert
sein; `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` und `VITE_DISCORD_CLIENT_ID` dürfen leer bleiben.

```powershell
npm.cmd ci
npm.cmd run build
$env:PORT=3001
npm.cmd start
```

Danach ist die Seite unter `http://localhost:3001` erreichbar. Im Browser Name eingeben,
Raumcode teilen und losspielen. Der Server übernimmt Reconnect und alle Spiellogik.

### Mit HTTPS / Reverse Proxy empfohlen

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

### Client und API auf getrennten Hosts (optional)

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

## Discord-App einrichten (optional)

1. <https://discord.com/developers/applications> → **New Application** anlegen.
2. **OAuth2** → *Client ID* und *Client Secret* kopieren und in `.env` eintragen:
   `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` (Server) und
   `VITE_DISCORD_CLIENT_ID` (Client – identisch mit der Client ID).
3. **Activities → Settings** → *Enable Activities* aktivieren und unter *Supported Platforms*
   die gewünschten Plattformen (Desktop/Web, iOS, Android) anhaken.
4. **Activities → URL Mappings** anlegen. Für den Betrieb von Client, API und WebSocket auf
   **einem** Host genügt eine Root-Mapping; die `/.proxy/…`-Pfade des Clients werden darüber
   aufgelöst. Wichtig: spezifischere Prefixes immer **vor** dem `/`-Prefix eintragen,
   Targets ohne `https://` und ohne Dateinamen angeben.

   | PREFIX | TARGET | Zweck |
   | --- | --- | --- |
   | `/` | `dein-host.example.com` | Activity, `/api` und `/socket.io` (gleicher Host) |

   Falls API und Client auf getrennten Hosts laufen, zusätzlich (vor `/`) eintragen:

   | PREFIX | TARGET |
   | --- | --- |
   | `/.proxy/api` | `api.example.com` |
   | `/.proxy/socket.io` | `api.example.com` |

   Die Anwendung läuft im iframe unter `https://<CLIENT_ID>.discordsays.com/.proxy/`.
5. Optional unter **Activities → Settings** den *Default Entry Point Command* auf
   `Launch Activity` setzen, damit die Activity direkt aus dem Shelf startet.
6. Discord-Client: **User Settings → App Settings → Advanced → Developer Mode** einschalten,
   einen Sprachkanal betreten und über die Rakete im RTC-Panel die Activity starten.

> Der Token-Austausch läuft über `POST /api/token` auf dem Server – das Client Secret wird
> niemals an den Browser ausgeliefert. Der Client holt nur den OAuth-Code via SDK und
> authentifiziert sich danach mit dem vom Server zurückgegebenen Access Token.

## Lokales Testen in Discord mit cloudflared

Vite blockiert fremde Hostnames per `server.allowedHosts`. Für Quick Tunnels ist
`.trycloudflare.com` bereits in `client/vite.config.ts` erlaubt. Für andere Tunnel-Domains
`__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=dein-tunnel.example.com` setzen.

1. Entwicklungsserver starten:

   ```powershell
   npm.cmd run dev
   ```

2. In einem zweiten Terminal einen HTTPS-Tunnel zum **Vite-Port** öffnen:

   ```powershell
   cloudflared tunnel --url http://localhost:5173
   ```

3. cloudflared gibt eine URL aus, z. B. `https://funky-jogging-bunny.trycloudflare.com`.
   Im Developer Portal **Activities → URL Mappings** den `TARGET` der `/`-Mapping auf
   `funky-jogging-bunny.trycloudflare.com` setzen (ohne `https://`).
4. Vite neu starten, falls die `allowedHosts`-Konfiguration geändert wurde.
5. Activity wie oben über den Developer Activity Shelf starten.
   **Application URL Override darf dabei deaktiviert sein**, sonst wird der Discord-Proxy
   umgangen und `/.proxy/api` funktioniert nicht.
6. Nach dem Test die URL-Mapping wieder auf den Produktionshost zurücksetzen – fremde
   Tunnel-Domains können von Dritten übernommen werden.

Alternativ für einen produktionsnahen Test: `npm.cmd run build && npm.cmd start` und den Tunnel auf
`http://localhost:3001` legen; dann wird alles direkt vom Express-Server ausgeliefert.

## Produktionsbetrieb – Details

Der Express-Server auf Port `PORT` (Standard 3001) liefert nach `npm.cmd run build` gleichzeitig:

- `client/dist` (statische Website/Activity)
- `/api/health`, `/api/token`
- `/socket.io` (WebSocket)

`npm.cmd start` nutzt `tsx`, daher auf dem Host die **vollen** Dependencies installieren
(`npm.cmd ci`, nicht `--omit=dev`). Ein Reverse Proxy mit HTTPS ist empfohlen; für reines
Web-Hosting sind keine Discord-URL-Mappings nötig. Falls zusätzlich Discord unterstützt
wird, den Proxy-Host wie oben beschrieben als `TARGET` für `/` eintragen.

## Umgebungsvariablen

Alle Variablen stehen in einer gemeinsamen `.env` im Repository-Root (Vite lädt nur
`VITE_`-Variablen, der Server lädt die Datei via `dotenv`).

| Variable | Ort | Zweck | Standard |
| --- | --- | --- | --- |
| `PORT` | Server | HTTP-Port | `3001` |
| `HOST` | Server | Bind-Adresse (`127.0.0.1` hinter Reverse Proxy) | `0.0.0.0` |
| `CLIENT_ORIGIN` | Server | Komma-getrennte CORS-Origins | leer = alle erlaubt |
| `DISCORD_CLIENT_ID` | Server | OAuth-Token-Austausch (nur Discord) | leer = Web-Hosting |
| `DISCORD_CLIENT_SECRET` | Server | OAuth-Token-Austausch (nur Discord) | leer = Web-Hosting |
| `VITE_DISCORD_CLIENT_ID` | Client | SDK-Initialisierung (nur Discord) | leer = Web-Hosting |
| `VITE_DEV_BACKEND_URL` | Client | Ziel des Vite-Proxys | `http://localhost:3001` |
| `VITE_SOCKET_PATH` | Client | Socket.io-Pfad überschreiben | automatisch (`/.proxy/socket.io` in Discord, `/socket.io` im Web) |
| `VITE_SOCKET_URL` | Client | Socket.io-URL überschreiben (bei getrenntem API-Host) | `window.location.origin` |

## Fehlerbehebung

| Symptom | Lösung |
| --- | --- |
| `VITE_DISCORD_CLIENT_ID ist nicht gesetzt` | Tritt nur im Discord-iframe auf: `.env` anlegen und Client ID eintragen; Dev-Server neu starten. Für Website-Hosting kann die Meldung ignoriert werden. |
| `blocked:csp` in Discord | Fehlende URL Mapping für `/api` oder `/socket.io`; Pfade mit `/.proxy/…` aufrufen |
| `Blocked request. This host is not allowed` | Tunnel-Host zu `server.allowedHosts` bzw. `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` hinzufügen |
| `blocked:csp` bei Avataren | Discord erlaubt `cdn.discordapp.com` ausnahmsweise; andere Avatar-Hosts müssen gemappt werden |
| Website bleibt bei „Verbinde mit dem Wizcord-Server …“ | Reverse Proxy prüfen: `/socket.io` braucht WebSocket-Upgrade. Bei getrenntem API-Host `VITE_SOCKET_URL` beim Build und `CLIENT_ORIGIN` am Server setzen |
| Raum bleibt bei 1 Spieler hängen | Mindestens 3 Spieler nötig; zweites Fenster mit gleichem Raumcode öffnen |
| `SESSION_INVALID` nach Reconnect | Lokale Session wurde zurückgesetzt – Client tritt automatisch als neuer Spieler bei |
| Token-Austausch schlägt fehl | `DISCORD_CLIENT_ID`/`SECRET` prüfen und sicherstellen, dass `/api/token` durch den Proxy erreichbar ist |
| Activity startet nicht im Shelf | Developer Mode an, Supported Platforms geprüft, Application URL Override aus |
