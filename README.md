<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/assets/img/logo-white.png">
    <source media="(prefers-color-scheme: light)" srcset="web/assets/img/logo-black.png">
    <img src="web/assets/img/logo-black.png" width="226" alt="FestOS">
  </picture>
</p>

<h1 align="center">One social network for every festival.</h1>

<p align="center">
  <strong>HACKSTAGE 2026 &nbsp;·&nbsp; Live &amp; Festivals</strong>
</p>

<p align="center">
  <a href="https://festos-hackstage-production.up.railway.app/app/"><strong>Try FestOS</strong></a>
  &nbsp; · &nbsp;
  <a href="https://festos-hackstage-production.up.railway.app/site">Product website</a>
  &nbsp; · &nbsp;
  <a href="#demo-guide">Demo guide</a>
  &nbsp; · &nbsp;
  <a href="#run-locally">Run locally</a>
</p>

You meet someone at a set in July. When the next lineup drops, you can already see which festivals they're going to. **FestOS keeps your friends, tickets and festival history in one profile.** Open a ticket and you step into that festival's own app, with its own look, lineup, map, wristband and games.

[![FestOS on mobile. VYRA live stage, Andrei’s festival hub with friends and tickets, and the current 2D venue map.](docs/screens/festos.png)](https://festos-hackstage-production.up.railway.app/app/)

<p align="center"><sub>VYRA Music &amp; Arts Festival 2027 · Fictional demo · 5 stages · 30 artists · 44 points of interest</sub></p>

On the **FestOS home screen**, friends appear above your tickets. Tap a friend to see their plans, or tap **Deschide** on the VYRA pass to see who's playing right now. Inside VYRA, five tabs keep the live show, lineup, map, social features and games within reach. Tap the festival logo to return to the hub.

## From a group chat to a meeting point

**Add friends by @handle.** See who’s going, send friend requests and keep those connections across events. The optional 18+ Discover tab introduces fans who picked the same artists. It hides their locations and unlocks direct messages after both people connect.

**Make a group for the weekend.** Invite friends by link or six-character code. Keep separate chats for your campsite and concert group, send direct messages or join moderated festival channels. Share a set in chat and your friends can add it to their plans.

![A conversation from the Gașca demo group alongside a detail of the VYRA map with CrowdPulse enabled.](docs/screens/meetup.png)

In the demo, Ioana suggests the clock tower at **23:30**. Friends can RSVP in the group and start walking directions straight from her message. A friend on the way can send an ETA.

**Buddy mode** shows friends and group members on the map when they opt in. Share for 15 minutes, an hour or until the current set ends. A one-time “I'm here” pin in chat expires after 15 minutes.

## A map that helps crowds move

[Open the VYRA map](https://festos-hackstage-production.up.railway.app/app/?embed#map) and switch between **2D and 3D**. The 2D map shows the paths, friends, stage logos and wait times at a glance. The 3D view adds stage screens, lighting, landmarks and animated crowds on devices with WebGL support.

- **Find a faster route.** FestOS estimates how much a busy stage slows down nearby paths. It suggests a detour when it saves time and gives directions using landmarks along the way.
- **Compare the entire trip.** Search for food, water, toilets or first aid. Festival Waze ranks results by walking time plus the wait. Reports from visitors update the estimates for everyone. Star a busy stand to get an alert when its wait drops to six minutes or less.
- **Catch the first song.** Save artists to your plan. FestOS uses your current route and a three-minute buffer to tell you when to leave for each stage.

> **A two-minute queue can take half an hour.** At 22:40 in the VYRA demo, Gelato & Churros is a four-minute walk away and Cafenea Camping is 28 minutes away. Both have a two-minute wait. From the same starting point, the totals are **6 and 30 minutes**. As queues change, the ranking can spread demand across nearby vendors.

<details>
<summary><strong>See the full map and a closer look at CrowdPulse</strong></summary>

![The current 2D map of VYRA with scene, friend, food and service filters](docs/screens/venue.jpg)

![The CrowdPulse overlay on the paths between Pulse and Eclipse stages](docs/screens/crowdpulse.jpg)

</details>

The [map and navigation assets](web/sw.js) are cached after the first online visit. Web chat, fresh queue reports and live friend positions require a connection. The optional native iOS interface also supports nearby sharing over Bluetooth and peer-to-peer Wi-Fi.

## Games that start with the lineup

![Three VYRA game screens on phones showing the fantasy lineup, the games hub and Fit Check.](docs/screens/play.png)

| Experience | What fans do | Why they come back |
| --- | --- | --- |
| **Lineup League** | Draft 11 artists and pick a captain for double points. | Scores change as crowds gather at each set. Friends can compare their picks on the leaderboard. |
| **Fit Check** | Enter a solo, duo or group outfit and share a branded story with a voting link. | Friends can open the exact entry, vote and follow the rankings throughout the day. |
| **Artist cards** | Collect cards by attending sets. Stay for the whole performance to earn a rare card. | Fans who saw different shows can trade with each other. Both sides confirm the exchange. |
| **Treasure hunt** | Solve clues and follow the search area on the map. | Each discovery reveals the next clue and gives fans a reason to explore another part of the venue. |
| **Artist quiz** | Answer timed questions about the lineup. | A perfect round unlocks a demo merchandise voucher with a QR code. |
| **Aftermovie** | Choose photos and clips from the weekend. | On supported devices, FestOS cuts them to a generated beat and exports a vertical video to share. |

A Fit Check link can bring a friend into the festival experience from home. A card trade gives two fans a reason to reconnect after their sets. Their profiles stay with them when the next festival opens.

## Tickets, orders and safety

The **wallet** keeps each festival's ticket, wristband balance and transactions together. Fans can browse menus, check allergens, preorder food and collect it with a QR code. The prototype simulates ticket validation, payments and pickup.

**Hydration reminders** use temperature and the last recorded water purchase to suggest a nearby free refill point. **SOS** routes medical alerts to the group and the festival staff console. Security reports go only to staff. The demo does not contact emergency services.

## What organizers can learn

**CrowdPulse** connects the lineup to an hourly heatmap of the five stages. Organizers can compare attendance by genre and explore which artist announcement might appeal to returning fans. The prototype uses stage capacity, simulated occupancy and set progress. Sales scenarios are illustrative.

A first pilot could compare three outcomes across similar sets. Do fans spend less time walking and queuing? How many Fit Check shares lead to a first vote? How many friends who met at one festival attend another together?

## Demo guide

Open **[the app](https://festos-hackstage-production.up.railway.app/app/)** on desktop for the phone preview, or on mobile for the full-screen layout. The interface is in Romanian. Select **Am deja cont** and use the shared demo account below with fictional data.

| Email | Password | Starting point |
| --- | --- | --- |
| `test@festos.app` | `Vyra2027` | Andrei's profile, friends, groups and a VYRA VIP ticket |

1. **FestOS → VYRA → Deschide**. Check the friends row, open the pass and find the next artist under **Planul meu**.
2. **Social → Chat → Gașca**. Open the clock tower meetup and tap **Navighează**. Explore time-limited sharing under **Grupuri**.
3. **Hartă → Straturi și legendă**. Turn on **CrowdPulse**, then use **Caută în VYRA → Mâncare** to compare walks and queues. Tap **3D** on a WebGL-capable device.
4. **Joacă → Fit Check**. Browse entries, then try **Liga Line-up**. Finish with **Acasă → CrowdPulse** for the organizer view.

**Demo scope.** VYRA is the playable event. Other festival listings illustrate how the network expands. The server syncs groups, messages, location sharing, SOS, queue reports, Fit Check posts and votes, trades and leaderboards. The crowd, baseline waits, sample profiles and presentation clock are simulated. Switch **Mod prezentare** off and on in your FestOS profile to return to 22:40.

## Run locally

Use **Node.js 20+**. The server uses Node's built-in modules and the browser libraries are bundled in the repository. No install or build step is required.

```bash
git clone https://github.com/aoloxz/festos-hackstage.git
cd festos-hackstage
npm test
npm start
```

Open [the app](http://localhost:8080/app/) or [the presentation site](http://localhost:8080/site). The [smoke test](server/smoke-test.mjs) starts an isolated server with temporary storage and exercises multi-user flows, including SOS delivery, location expiry, queue reports and voting.

<details>
<summary><strong>Architecture and deployment</strong></summary>

- **[Web app](web/app/)** · JavaScript modules, an SVG map and a Three.js 3D view. [Dijkstra's algorithm](web/app/js/store.js) gives paths near crowded stages a higher travel cost. The [service worker](web/sw.js) caches the app and map assets.
- **[Server](server/server.js)** · Node.js HTTP endpoints and Server-Sent Events deliver group updates, queue reports and alerts. JSON files and uploaded media use a local data directory. Live buddy locations stay in memory.
- **[Railway](railway.json)** · One service runs `node server/server.js` with `/api/health` as its health check. Mount a persistent volume at `/data` to retain accounts and uploads across deployments.
- **Configuration** · `PORT` defaults to 8080. Set `DATA_DIR` to override storage, `FESTOS_STAFF_KEY` to enable `/staff/` and `FESTOS_GEOFENCE` to set the Fit Check perimeter in `latitude,longitude,radius_in_metres`. Optional email delivery uses `SMTP_USER` and `SMTP_PASS`, or `RESEND_API_KEY` and `MAIL_FROM`. Keep credentials in the server environment.

</details>

<details>
<summary><strong>iOS and offline testing</strong></summary>

Open [FestOS.xcodeproj](ios/FestOS.xcodeproj) in Xcode 16+, select a signing team and run on iOS 17+. By default, the [iOS shell](ios/FestOS/Views/WebAppView.swift) loads the hosted web app.

For a nearby-device test, set `FestOSNativeUI` to `YES` in [FestOS-Info.plist](ios/FestOS-Info.plist) on two iPhones. Enable Bluetooth, Wi-Fi and Buddy mode, grant the requested permissions and test without internet access. The [native services](ios/FestOS/Services/Services.swift) use MultipeerConnectivity for encrypted peer sessions and CoreBluetooth for proximity estimates.

After editing the [shared festival data](web/app/js/data.js), run `node tools/gen-swift-data.mjs` to regenerate the Swift dataset.

</details>

## Data, open source and AI

The preview combines the team’s FestOS home screen, [VYRA interface captures](web/assets/screens/) and the current web map. The phone layout adapts the map to a portrait frame. The chat excerpt uses the [sample group conversation](server/server.js).

[HACKSTAGE rules · Articles 5.2 and 9](https://hackstage.ai/rules)

- **Data** · VYRA uses a [fictional venue, schedule and artists](web/app/js/data.js), [sample menus](web/app/js/menu.js) and seeded profiles. [Setlists](web/app/js/setlists.js) are generated from artist names. The demo generates crowd levels and baseline queues locally and accepts live reports from participants.
- **AI-assisted development** · Anthropic Claude assisted with code generation, implementation and debugging across the web app, iOS project and Node.js backend. OpenAI ChatGPT helped develop the pitch and prepare this README.
- **AI-generated visuals** · The team used ChatGPT image generation for fictional [artist portraits](web/assets/artists/), [Fit Check examples](web/assets/fits/) and [festival branding](web/assets/partners/). The screen previews include AI-generated imagery.
- **Libraries and tools** · [Three.js](https://threejs.org/) renders 3D scenes. [Lenis](https://github.com/darkroomengineering/lenis) handles scrolling on the presentation site. [jsQR](https://github.com/cozmo/jsQR) reads QR codes and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) creates them. [esbuild](https://esbuild.github.io/) bundles the [3D modules](tools/build-three.sh).
- **Design assets** · [Lucide](https://lucide.dev/) icons with [Montserrat](https://github.com/JulietaUla/Montserrat) and [Inter](https://rsms.me/inter/) fonts. The presentation site uses a [third-party phone model](web/assets/models/iphone18.glb) obtained as a free public download. The original license has yet to be verified.
