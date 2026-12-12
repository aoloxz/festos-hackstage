# FestOS · Hackstage 2026 (Live & Festivals)

FestOS e „sistemul de operare” al unui festival: hartă live care merge offline, cozi în timp real (Festival Waze), siguranță (caniculă/apă, SOS, buddy mode), prieteni fără semnal și jocuri (Liga Line-up, quiz, Fit Check, vânătoare de comori, cartonașe de artist, after-movie). Pentru organizatori: **CrowdPulse**, afinitatea publicului pe gen muzical.

Demo-ul folosește un festival fictiv, **VYRA Music & Arts Festival 2027** (powered by FestOS), cu 5 scene (Main, Pulse, Eclipse, Wave, Solar) și artiști inventați. Logo-urile VYRA sunt în `web/assets/vyra/`, pozele artiștilor în `web/assets/artists/` (`<id>.webp` pătrat și `<id>-wide.webp` banner). Mulțimea și ceasul festivalului sunt simulate; **grupurile cu prietenii, SOS-ul, Fit Check, clasamentele și cozile raportate sunt reale**, prin serverul FestOS.

| Folder | Ce e |
| --- | --- |
| `server/` | Backend Node fără dependențe: servește site-ul + PWA-ul și API-ul realtime (grupuri, SOS, Fit Check, clasamente, cozi) |
| `web/` | Site-ul de prezentare (`index.html`) + aplicația PWA (`web/app/`) + dispeceratul (`web/staff/`), fără build step |
| `ios/` | Aplicația nativă SwiftUI (proiect Xcode) |
| `tools/` | Scripturi: date comune web → Swift, bundle three.js |

## Deploy pe Railway (site + aplicație + backend, un singur serviciu)

1. [railway.com](https://railway.com) → **New Project → Deploy from GitHub repo** → `aoloxz/festos-hackstage` (branch-ul dorit). Railway citește `railway.json` și `package.json`: pornește `node server/server.js`, verifică `/api/health`. Nu e nevoie de build.
2. În serviciu → **Settings → Networking → Generate Domain**. Primești ceva de genul `https://festos-production.up.railway.app`.
3. (Recomandat) **Variables**: `FESTOS_STAFF_KEY` = o parolă lungă, pentru dispeceratul de la `/staff/`.
4. **Fit Check, perimetrul festivalului**: variabila `FESTOS_GEOFENCE` = `lat,lon,rază_în_metri` (ex. `44.2465,28.6232,1200`, perimetrul demo VYRA, folosit implicit). Doar pozele făcute cu camera din aplicație, cu GPS-ul în acest cerc, sunt eligibile. Pentru teste de acasă pune `FESTOS_GEOFENCE=off`.
5. **Add Volume** montat la `/data` (serverul îl găsește singur prin `RAILWAY_VOLUME_MOUNT_PATH`). Fără volum, conturile, grupurile și fit-urile se resetează la fiecare deploy.

6. **Email de verificare și parolă uitată**, două variante:
   - **Gmail (recomandat pentru demo)**: `SMTP_USER` = adresa Gmail, `SMTP_PASS` = o *parolă de aplicație* Google (contul are nevoie de verificare în 2 pași; o generezi la myaccount.google.com/apppasswords). Codurile pleacă de pe adresa ta către orice email. Merge pe Railway Pro (SMTP e blocat pe planurile Free/Hobby). Opțional `SMTP_HOST`/`SMTP_PORT` pentru alt furnizor (implicit smtp.gmail.com:465).
   - **Resend**: `RESEND_API_KEY`; fără domeniu verificat, expeditorul `onboarding@resend.dev` trimite doar pe emailul contului Resend. Opțional `MAIL_FROM` = `FestOS <noreply@domeniul-tau.ro>` după ce verifici domeniul.
   - Dacă sunt setate amândouă, se folosește SMTP. Fără niciuna, conturile se creează fără verificare.

Pentru demo:
- **Contul de test** `test@festos.app` / `Vyra2027` are bilet VIP la VYRA, 240 lei și prietenii demo (Ioana, Vlad, Ana, Radu) care se mișcă pe hartă.
- **Mod prezentare** (Profil → Mod prezentare): ora festivalului sare la 22:40 cu seturi live, iar prietenii demo apar pe hartă. Oprit, aplicația merge pe ora reală și doar cu prietenii tăi. Conturile noi pornesc cu el oprit.
- **Bilet de test**: [`web/assets/demo/bilet-vyra-test.png`](web/assets/demo/bilet-vyra-test.png), QR cu codul `VYRA-27-FP-7Q4K` (se scanează și pe iPhone, cu jsQR).

Linkuri după deploy:
- `/` deschide aplicația (login FestOS); `/site` site-ul de prezentare
- `/app/` aplicația (pe iPhone: Safari → Share → **Adaugă pe ecranul principal**)
- `/j/COD` link de invitație în grup (îl generează butonul „Invită prieteni”)
- `/staff/` dispeceratul: alertele SOS live pe hartă (cere `FESTOS_STAFF_KEY`)

În aplicația iOS: Squad → Permisiuni și date → **Server FestOS** → pune domeniul Railway → Conectează. Sau completează cheia `FestOSServerURL` din `ios/FestOS-Info.plist` înainte de build.

### Testat cu prietenii

1. Tu: deschizi `/app/`, Social → **Creează grup** (îți alegi un nume) → **Invită prieteni** (link sau cod de 6 caractere).
2. Ei: deschid linkul pe telefon (browser sau aplicația iOS), își aleg un nume, intră în grup.
3. Toți: pornesc **Buddy mode**. Vă vedeți pe hartă live; cu GPS pornit, deplasarea reală se proiectează pe harta demo.
4. Merg live între voi: ping-uri („Unde ești?”), punct de întâlnire, SOS (ajunge la grup + `/staff/`), cartonașe trimise, Fit Check cu voturi, clasamentele Ligii și ale quiz-ului, cozile raportate.

## Rulare locală

```bash
npm start            # http://localhost:8080 (site), /app/ (aplicația), /staff/ (dispecerat)
npm test             # test API cu doi utilizatori simulați
```

Fără server (ex. GitHub Pages, `python3 -m http.server` în `web/`), aplicația merge în continuare în modul demo/offline, cu prieteni simulați.

Privacy: profilul de pe server e doar un nume + culoare (fără email/telefon). Locația pleacă doar la membrii grupului, doar cât e pornit buddy mode, și stă doar în memoria serverului (nu se scrie pe disc). Din Permisiuni și date îți ștergi profilul, fit-urile și scorurile.

Ce face PWA-ul:
- **Hartă 2D** vectorială (SVG) în stilul Apple Maps, 100% offline: clădiri pseudo-3D pentru scene, baruri, food court, toalete, puncte medicale, apă, intrări și repere (turnul cu ceas, roata mare, farul); pinii rămân de aceeași mărime la orice zoom, iar detaliile (mese, umbrele, cabine, numele aleilor) apar doar de aproape. Straturi: cozi live, CrowdPulse heatmap, apă, mâncare, prieteni, comoara.
- **Navigare pas cu pas, ca în Waze**: săgeată în locul punctului, harta se rotește în direcția de mers și se înclină în perspectivă; instrucțiuni cu repere („Fă la dreapta la Turnul cu ceas”), ETA și ora sosirii, coada de la destinație, urmărire cu „Recentrează”, traseu roz în stilul GTA 6, simulare de mers pentru demo, scurtături la sosire (ex. meniul barului).
- **Căutare** în stilul Apple Maps: locuri, scene, artiști și produse din meniuri („mojito” îți arată barurile care îl au); pe categorii, locurile sunt ordonate după timpul total (mers + coadă). Straturile hărții sunt într-un singur buton.
- **Rute care ocolesc mulțimea**: Dijkstra penalizează aleile din fața scenelor pline (după CrowdPulse) și alege ocolul doar când chiar ajungi mai repede; navigarea îți spune ce ai ocolit.
- **„E timpul să pleci”**: pentru artiștii din plan, aplicația calculează când trebuie să pornești (după drumul de acum) și îți propune navigarea.
- **Comandă fără coadă**: coș în meniu, plată simulată (brățară / card), confirmare 18+ pentru alcool, cod + QR de ridicare la ghișeul Pre-order, status live și notificare când e gata, card pe Acasă.
- **Meniuri** pentru baruri și locurile cu mâncare (generate după tipul locației): prețuri, etichete (vegan, picant, fără gluten), alergeni UE, kcal și valori nutriționale, filtre, plus „Alergiile mele” care marchează automat produsele periculoase.
- **Hartă 3D** three.js generată procedural (~150 KB gzip, încărcată doar la cerere): scene cu ecrane, lumini colorate, fascicule animate, public instanțiat, zi/noapte.
- Toate funcțiile din brief, cu permisiuni reale (localizare, notificări, cameră) și ecran de consimțământ.
- Ceas demo (Social → Permisiuni și date) ca să vezi alte seturi; ×30 viteză.

Limitări oneste ale PWA-ului: Safari pe iPhone **nu are Web Bluetooth**, deci fără semnal prietenii sunt simulați în browser (cu semnal merg real prin server; offline merg real în aplicația iOS). Notificările apar cât aplicația e deschisă sau în fundal recent; push cu aplicația închisă ar cere Web Push/APNs (nu e în demo). Pe iPhone, notificările web merg doar după „Adaugă pe ecranul principal” (iOS 16.4+).

## Aplicația iOS (Xcode)

Necesită Xcode 16+ și iOS 17+.

1. Deschide `ios/FestOS.xcodeproj`.
2. Target **FestOS** → Signing & Capabilities → alege Team (contul tău Apple, merge și cel gratuit). Dacă bundle id-ul `ro.hackstage.festos` e luat, schimbă-l (ex. `ro.hackstage.festos.numele-tau`).
3. Conectează iPhone-ul, alege-l ca destinație, Run. Pe iPhone: Settings → General → VPN & Device Management → Trust (la prima rulare cu cont gratuit); Developer Mode trebuie activat.

Implicit, aplicația iOS pornește **FestOS-ul complet** (hub, cont cu @handle, prieteni pe hartă, VYRA, quiz, Fit Check) într-un shell nativ (`ios/FestOS/Views/WebAppView.swift`): WKWebView pe tot ecranul, splash, haptic nativ, cameră, locație, link-uri de invitație `festos://join/COD`, ecran „Încearcă din nou” fără semnal. Serverul e cel de pe Railway; altul se pune în `FestOSServerURL` (și în `WKAppBoundDomains`, pentru funcționarea offline). Orice schimbare pe web apare imediat și în aplicație.

Ecranele SwiftUI vechi rămân în proiect: pune `FestOSNativeUI` = YES în `ios/FestOS-Info.plist` ca să pornească pe ele. Ce fac în plus față de PWA:
- **Squad offline real**: MultipeerConnectivity (Bluetooth + Wi-Fi peer-to-peer, fără internet) trimite pozițiile GPS între telefoane; **radar Bluetooth LE** (CoreBluetooth) estimează distanța din RSSI. SOS și cartonașe circulă tot așa.
- Notificări locale (caniculă/apă, favorite, comori, SOS), localizare CoreLocation, cameră + galerie pentru Fit Check / after-movie.
- Hartă 3D în SceneKit (sol = terenul 2D randat ca textură, ecrane cu artistul live, lumini și public animat).

Pentru test cu prieteni: cu semnal, setează serverul FestOS și intrați în același grup (iOS și browser se văd între ei). Fără semnal, instalează pe 2 iPhone-uri și pornește Buddy mode pe ambele: se găsesc prin Bluetooth/Wi-Fi direct. Cu cont Apple gratuit, aplicația instalată din Xcode expiră după 7 zile.

## Date comune

`web/app/js/data.js` e sursa unică. După modificări: `node tools/gen-swift-data.mjs` regenerează `ios/FestOS/Model/FestData.swift`.

## FestOS Hub (v4)

FestOS e hub-ul, iar festivalurile partenere au fiecare aplicația lor pe platformă (VYRA e primul partener, restul sunt fictive și „în curând”).
- Cont FestOS (nume, email, poză opțională), apoi **Adaugă bilet**: scanezi QR-ul (camera, `BarcodeDetector` unde există; pe iPhone scrii codul) sau scrii codul (orice cod `VYRA-27-…` valid ca format, ex. `VYRA-27-GA-4H2P`).
- **Rețeaua FestOS**: cont cu email, parolă (scrypt pe server) și **@handle unic** verificat live. Profil „Contul meu” cu festivalurile la care ai fost (logo-uri), statistici, editare. Cauți prieteni după @handle, trimiți sau accepți cereri, vezi la ce festival merg și, la festival, unde sunt pe hartă (doar cu buddy mode pornit de ambele părți). În aplicația VYRA, Social → „Prieteni la VYRA”. API: `/api/auth/signup|login`, `/api/handles/:h`, `/api/people?q=`, `/api/friends`.
- **Cont de test**: `test@festos.app` / `Vyra2027`, deja înscris la VYRA cu bilet VIP, brățară legată și 240 lei sold. Pe desktop, `/app/` se deschide într-o ramă de iPhone (`?noframe` o dezactivează).
- Contul la festival: îl legi pe cel existent (email + cod) sau îți faci unul nou cu poza ta (pentru intrare și plata cu brățara).
- Portofel per festival: sold, top-up (Apple Pay / card, simulate), istoric, bilet cu QR. Comenzile din meniu se plătesc din sold.
- Acasă are un hero „video” live (canvas: poza artistului de pe scenă, lumini, fum, public), care se rotește între scenele live. Line-up-ul are carduri mari cu poze.
- Totul e în `web/app/js/hub.js`. `?hub` deschide hub-ul direct, `?embed` îl sare (pentru capturi).

## Design (v3)

Stil monocrom, alb pe negru, inspirat de Apple/OpenAI: font Montserrat (variabil, inclus local, merge offline); iconuri liniare Lucide; un singur accent roșu pentru „live” și SOS.
Site-ul de prezentare are un iPhone 3D (GLB) fixat pe scroll: ecranul arată capturi reale din PWA (`web/assets/screens/`), schimbate pe capitole. Scroll fin cu Lenis.
Capturile se refac din aplicație în modul `?embed` (1170×2532).

## Credite

- [Lucide](https://lucide.dev) iconuri, licență ISC.
- [Lenis](https://github.com/darkroomengineering/lenis) smooth scroll, MIT.
- [Montserrat](https://github.com/JulietaUla/Montserrat) font, SIL Open Font License (`web/assets/fonts/Montserrat-OFL.txt`).
- [Inter](https://rsms.me/inter/) font (rezervă), SIL Open Font License.
- [three.js](https://threejs.org) MIT (bundle-uri în `web/vendor/`, construite cu `tools/`).
- Modelul 3D de iPhone (`web/assets/models/iphone18.glb`) a fost furnizat de echipă; verificați licența modelului înainte de folosire publică.

## Next steps

- Model 3D Blender (glTF/Draco, lumini coapte în textură) încărcat opțional peste scena procedurală.
- Push cu aplicația închisă (Web Push + APNs), bază de date Postgres pentru volume mari, brățări NFC/RFID pentru CrowdPulse.
- Export video pentru after-movie pe iOS (AVAssetWriter).
