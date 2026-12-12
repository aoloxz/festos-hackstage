# FestOS · Hackstage 2026 (Live & Festivals)

FestOS e „sistemul de operare” al unui festival: hartă live care merge offline, cozi în timp real (Festival Waze), siguranță (caniculă/apă, SOS, buddy mode), prieteni fără semnal și jocuri (Liga Line-up, quiz, Fit Check, vânătoare de comori, cartonașe de artist, after-movie). Pentru organizatori: **CrowdPulse**, afinitatea publicului pe gen muzical.

Demo-ul folosește un festival fictiv, **Nova Shore 2027**, cu scene și artiști inventați. Datele live (mulțime, cozi, prieteni) sunt simulate local.

| Folder | Ce e |
| --- | --- |
| `web/` | Site-ul de prezentare (`index.html`) + aplicația PWA (`web/app/`), fără build step |
| `ios/` | Aplicația nativă SwiftUI (proiect Xcode) |
| `tools/` | Scripturi: date comune web → Swift, bundle three.js |

## Website + PWA

```bash
cd web && python3 -m http.server 8080
# deschide http://localhost:8080 (site) sau http://localhost:8080/app/ (aplicația)
```

Pe iPhone, PWA-ul are nevoie de HTTPS pentru instalare, offline și notificări. Varianta cea mai simplă: GitHub Pages (workflow inclus în `.github/workflows/pages.yml`, se activează din Settings → Pages → Source: GitHub Actions). Apoi în Safari: Share → **Adaugă pe ecranul principal**.

Ce face PWA-ul:
- **Hartă 2D** vectorială (SVG), 100% offline: pinch/drag, scene cu logo, artistul live pe chip, aglomerare, rute pe alei (Dijkstra), straturi: cozi live, CrowdPulse heatmap, apă, mâncare, prieteni, comoara.
- **Hartă 3D** three.js generată procedural (~150 KB gzip, încărcată doar la cerere): scene cu ecrane, lumini colorate, fascicule animate, public instanțiat, zi/noapte.
- Toate funcțiile din brief, cu permisiuni reale (localizare, notificări, cameră) și ecran de consimțământ.
- Ceas demo (Squad → Permisiuni și date) ca să vezi alte seturi; ×30 viteză.

Limitări oneste ale PWA-ului: Safari pe iPhone **nu are Web Bluetooth**, deci prietenii offline și schimbul de cartonașe sunt simulați în browser (merg real în aplicația iOS). Notificările web pe iPhone merg doar după „Adaugă pe ecranul principal” (iOS 16.4+).

## Aplicația iOS (Xcode)

Necesită Xcode 16+ și iOS 17+.

1. Deschide `ios/FestOS.xcodeproj`.
2. Target **FestOS** → Signing & Capabilities → alege Team (contul tău Apple, merge și cel gratuit). Dacă bundle id-ul `ro.hackstage.festos` e luat, schimbă-l (ex. `ro.hackstage.festos.numele-tau`).
3. Conectează iPhone-ul, alege-l ca destinație, Run. Pe iPhone: Settings → General → VPN & Device Management → Trust (la prima rulare cu cont gratuit); Developer Mode trebuie activat.

Ce face în plus față de PWA:
- **Squad offline real**: MultipeerConnectivity (Bluetooth + Wi-Fi peer-to-peer, fără internet) trimite pozițiile GPS între telefoane; **radar Bluetooth LE** (CoreBluetooth) estimează distanța din RSSI. SOS și cartonașe circulă tot așa.
- Notificări locale (caniculă/apă, favorite, comori, SOS), localizare CoreLocation, cameră + galerie pentru Fit Check / after-movie.
- Hartă 3D în SceneKit (sol = terenul 2D randat ca textură, ecrane cu artistul live, lumini și public animat).

Pentru test cu prieteni: instalează pe 2 telefoane, pornește Buddy mode pe ambele.

## Date comune

`web/app/js/data.js` e sursa unică. După modificări: `node tools/gen-swift-data.mjs` regenerează `ios/FestOS/Model/FestData.swift`.

## Next steps

- Model 3D Blender (glTF/Draco, lumini coapte în textură) încărcat opțional peste scena procedurală.
- Backend real pentru cozi/CrowdPulse (agregare anonimă) și brățări NFC/RFID.
- Export video pentru after-movie pe iOS (AVAssetWriter).
