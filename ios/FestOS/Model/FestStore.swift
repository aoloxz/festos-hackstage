import SwiftUI
import CoreLocation
import Observation

/// Starea aplicației + simulările demo (ceas, mulțime, cozi). Aceeași logică ca în PWA (web/app/js/store.js).
@MainActor @Observable
final class FestStore {
    // MARK: date persistate
    struct Saved: Codable {
        var onboarded = false
        var consent: [String: Bool] = [:]
        var favorites: [String] = ["kairo", "halcyon", "tidewalker"]
        var buddy = false
        var demoFriends = true
        var lastWater: Date?
        var cards: [OwnedCard] = []
        var picks: [String] = []
        var captain: String?
        var prediction: String?
        var quizBest = 0
        var huntFound: [String] = []
        var attended: [String: Int] = [:]
        var fitVotes: [String: Bool] = [:]
        var clockBase: Double = 22 * 60 + 40
        var clockAt: Date = .now
        var clockSpeed: Double = 1
        var meX: Double = 470
        var meY: Double = 1290
        var displayName: String = UIDevice.current.name.components(separatedBy: " ").first ?? "Eu"
    }
    var saved: Saved { didSet { persist() } }
    var tick = 0
    var mePoint: CGPoint { CGPoint(x: saved.meX, y: saved.meY) }
    var usingGPS = false
    var gpsAnchor: CLLocation?
    var heading: Double = 0
    var toast: Toast?

    let location = LocationService()
    let notifier = NotificationService()
    let peers = PeerService()
    let ble = BLEProximity()
    let cloud = FestOSCloud()
    /// ultima alertă SOS primită de la grup (afișată în Squad cu ruta)
    var incomingSOS: (name: String, point: CGPoint)?
    var gpsAnchorPoint = CGPoint(x: 470, y: 1290)

    struct Toast: Identifiable, Equatable { let id = UUID(); let title: String; let body: String; var urgent = false }

    private var timer: Timer?

    init() {
        if let d = UserDefaults.standard.data(forKey: "festos.saved"), let s = try? JSONDecoder().decode(Saved.self, from: d) { saved = s } else { saved = Saved() }
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.onTick() }
        }
        location.onUpdate = { [weak self] loc in self?.gpsUpdate(loc) }
        peers.onMessage = { [weak self] msg, from in self?.handlePeer(msg, from: from) }
        if saved.buddy { startSquad() }
        cloud.onEvent = { [weak self] ev, d in self?.handleCloud(ev, d) }
        Task { await cloud.connect() }
    }

    private func persist() { if let d = try? JSONEncoder().encode(saved) { UserDefaults.standard.set(d, forKey: "festos.saved") } }

    // MARK: ceasul festivalului
    var now: Double { saved.clockBase + Date.now.timeIntervalSince(saved.clockAt) / 60 * saved.clockSpeed }
    func setClock(_ minutes: Double, speed: Double? = nil) {
        saved.clockBase = minutes; saved.clockAt = .now
        if let speed { saved.clockSpeed = speed }
        tick += 1
    }
    static func fmt(_ m: Double) -> String {
        let v = ((Int(m) % 1440) + 1440) % 1440
        return String(format: "%02d:%02d", v / 60, v % 60)
    }

    // MARK: lookup
    func stage(_ id: String) -> Stage { FestData.stages.first { $0.id == id }! }
    func artist(_ id: String) -> Artist { FestData.artists.first { $0.id == id }! }
    func playing(_ stage: String, at t: Double? = nil) -> Slot? { let t = t ?? now; return FestData.schedule.first { $0.stage == stage && $0.start <= t && $0.end > t } }
    func upNext(_ stage: String) -> Slot? { let t = now; return FestData.schedule.first { $0.stage == stage && $0.start > t } }
    func progress(_ s: Slot) -> Double { min(1, max(0, (now - s.start) / (s.end - s.start))) }

    // MARK: CrowdPulse
    func crowd(_ stageId: String, at t: Double? = nil) -> Double {
        let t = t ?? now
        let seed = Double(stageId.count) * 1.7
        let noise = (sin(t / 7 + seed) + sin(t / 3.1 + seed * 2.3)) * 0.04
        guard let slot = playing(stageId, at: t) else { return max(0.08, 0.18 + noise) }
        let a = artist(slot.artist)
        let base = a.tier == .headliner ? 0.92 : a.tier == .main ? 0.68 : 0.42
        let p = min(1, max(0, (t - slot.start) / (slot.end - slot.start)))
        let ramp = min(1, p * 4) * (p > 0.9 ? 0.85 : 1)
        return min(1, max(0.1, base * (0.55 + 0.45 * ramp) + noise))
    }
    func people(_ stageId: String) -> Int { Int(crowd(stageId) * Double(stage(stageId).capacity)) }

    // MARK: Festival Waze
    var queueReports: [String: (min: Double, at: Date)] = [:]
    func queue(_ p: POI) -> (min: Int, up: Bool)? {
        guard let q = p.baseQueue else { return nil }
        let t = now
        let seed = Double(Array(p.id.unicodeScalars)[1].value) * 0.9
        var m = q * (1 + 0.45 * sin(t / 11 + seed))
        if p.type == .gate { m *= t > 23 * 60 ? 0.6 : 1.2 }
        if let r = queueReports[p.id], Date.now.timeIntervalSince(r.at) < 1200 { m = m * 0.4 + r.min * 0.6 }
        return (max(1, Int(m.rounded())), cos(t / 11 + seed) > 0)
    }
    func report(_ p: POI, minutes: Double) { queueReports[p.id] = (minutes, .now); tick += 1 }

    // MARK: rutare pe alei (Dijkstra)
    struct Route { let points: [CGPoint]; let meters: Int; var minutes: Int { max(1, Int((Double(meters) / 55).rounded())) } }
    func route(from a: CGPoint, to b: CGPoint) -> Route {
        let nodes = FestData.nodes
        func nearest(_ p: CGPoint) -> String { nodes.min { $0.value.distance(to: p) < $1.value.distance(to: p) }!.key }
        let s = nearest(a), e = nearest(b)
        var dist = nodes.mapValues { _ in CGFloat.infinity }, prev: [String: String] = [:], q = Set(nodes.keys)
        dist[s] = 0
        while !q.isEmpty {
            let u = q.min { dist[$0]! < dist[$1]! }!
            q.remove(u); if u == e { break }
            for (x, y) in FestData.edges {
                let v = x == u ? y : (y == u ? x : nil)
                guard let v, q.contains(v) else { continue }
                let alt = dist[u]! + nodes[u]!.distance(to: nodes[v]!)
                if alt < dist[v]! { dist[v] = alt; prev[v] = u }
            }
        }
        var path = [e]; var c = e
        while let p = prev[c] { path.insert(p, at: 0); c = p }
        let pts = [a] + path.map { nodes[$0]! } + [b]
        var len: CGFloat = 0
        for i in 1..<pts.count { len += pts[i - 1].distance(to: pts[i]) }
        return Route(points: pts, meters: Int(len * 0.9))
    }
    func nearest(_ type: POIType) -> (POI, Route) {
        FestData.pois.filter { $0.type == type }.map { ($0, route(from: mePoint, to: $0.point)) }.min { $0.1.meters < $1.1.meters }!
    }

    // MARK: squad
    var squad: [SquadMember] {
        var list: [SquadMember] = []
        if saved.demoFriends {
            let t = now
            for (i, f) in FestData.demoFriends.enumerated() {
                list.append(SquadMember(id: f.id, name: f.name, color: f.color,
                                        point: CGPoint(x: f.x + sin(t / 4 + Double(i) * 2) * 26, y: f.y + cos(t / 5 + Double(i)) * 22),
                                        battery: 84 - i * 17, lastSeen: i == 3 ? .now.addingTimeInterval(-360) : .now, isReal: false, via: i == 3 ? "Bluetooth" : "demo"))
            }
        }
        // membrii grupului online (server FestOS) care își partajează locația
        let nowMs = Date.now.timeIntervalSince1970 * 1000
        for m in cloud.squad?.members ?? [] where !m.me {
            guard let l = m.loc, nowMs - l.at < 30 * 60_000 else { continue }
            list.append(SquadMember(id: "srv-" + m.id, name: m.name, color: Color(hex: m.color), point: CGPoint(x: l.x, y: l.y),
                                    battery: Int(l.battery ?? 0), lastSeen: Date(timeIntervalSince1970: l.at / 1000), isReal: true, via: "internet"))
        }
        for p in peers.members.values {
            let pt = project(CLLocation(latitude: p.lat, longitude: p.lon)) ?? CGPoint(x: 470, y: 700)
            list.append(SquadMember(id: p.name, name: p.name, color: Color(hex: "#3BF2A5"), point: pt, battery: p.battery, lastSeen: p.seen, isReal: true, via: p.via))
        }
        return list
    }
    func bestMeetingPoint() -> (POI, Int) {
        let pts = [mePoint] + squad.map(\.point)
        let meets = FestData.pois.filter { $0.type == .meet }
        return meets.map { m -> (POI, Int, Double) in
            let worst = pts.map { route(from: $0, to: m.point).minutes }.max() ?? 0
            let crowdNear = FestData.stages.reduce(0.0) { $0 + ($1.point.distance(to: m.point) < 200 ? crowd($1.id) : 0) }
            return (m, worst, Double(worst) + crowdNear * 3)
        }.min { $0.2 < $1.2 }.map { ($0.0, $0.1) }!
    }

    func startSquad() {
        peers.start(name: saved.displayName)
        ble.start(name: saved.displayName)
        location.request()
    }
    func stopSquad() { peers.stop(); ble.stop(); cloud.shareLocation(mePoint, battery: nil, gps: usingGPS, sharing: false) }

    // MARK: grup online (server FestOS)
    func cloudCreate() async throws {
        try await cloud.ensureUser(name: saved.displayName)
        spawnIfNeeded()
        try await cloud.createSquad()
        saved.demoFriends = false
        show("Grup creat", "Trimite linkul sau codul prietenilor.")
    }
    func cloudJoin(_ code: String) async throws {
        try await cloud.ensureUser(name: saved.displayName)
        spawnIfNeeded()
        try await cloud.join(code: code.trimmingCharacters(in: .whitespaces))
        saved.demoFriends = false
        show("Ai intrat în grup", "Pornește buddy mode ca să vă vedeți pe hartă.")
    }
    /// Fiecare telefon pornește din alt punct al festivalului; altfel toți ar fi suprapuși la intrare.
    private func spawnIfNeeded() {
        guard !usingGPS, saved.meX == 470, saved.meY == 1290 else { return }
        let spots = FestData.pois.filter { [.meet, .bar, .food, .water].contains($0.type) }
        if let p = spots.randomElement() { moveMe(to: CGPoint(x: p.point.x + .random(in: -30...30), y: p.point.y + .random(in: -30...30))) }
    }
    var batteryPercent: Int? {
        let l = UIDevice.current.batteryLevel
        return l < 0 ? nil : Int(l * 100)
    }
    private func handleCloud(_ ev: String, _ d: [String: Any]) {
        let who = (d["from"] ?? d["user"] ?? d["by"]) as? [String: Any]
        let from = (who?["name"] as? String) ?? "Cineva"
        let point: CGPoint? = {
            guard let x = d["x"] as? Double, let y = d["y"] as? Double else { return nil }
            return CGPoint(x: x, y: y)
        }()
        switch ev {
        case "joined":
            alert("\(from) a intrat în grup", "Vă vedeți pe hartă când pornește buddy mode.")
        case "ping":
            alert("\(from): \((d["text"] as? String) ?? "")", "Deschide Squad ca să vezi unde e.")
        case "meet":
            alert("Punct de întâlnire: \((d["name"] as? String) ?? "")", "Propus de \(from). Îl găsești pe hartă.")
        case "sos":
            if (d["active"] as? Bool) == false {
                incomingSOS = nil
                alert("\(from) e OK", "Alerta SOS a fost anulată.")
            } else {
                if let point { incomingSOS = (from, point) }
                alert("SOS de la \(from)", "Are nevoie de ajutor. Deschide Squad pentru ruta până la ea/el.", urgent: true)
            }
        case "card":
            guard let c = d["card"] as? [String: Any], let a = c["artist"] as? String, FestData.artists.contains(where: { $0.id == a }) else { return }
            let r = Rarity(rawValue: (c["rarity"] as? String) ?? "") ?? .common
            if let i = saved.cards.firstIndex(where: { $0.artist == a }) {
                if r.order > saved.cards[i].rarity.order { saved.cards[i].rarity = r }
            } else {
                saved.cards.append(OwnedCard(artist: a, rarity: r, traded: true))
            }
            alert("\(from) ți-a trimis un cartonaș", "\(artist(a).name) · \(r.label)")
        default:
            break
        }
    }

    private func handlePeer(_ msg: PeerMessage, from: String) {
        switch msg.kind {
        case .sos: show("SOS de la \(from)", "Atinge Squad ca să vezi unde e.", urgent: true); notifier.send(title: "SOS de la \(from)", body: "Are nevoie de ajutor. Vezi locația în FestOS.")
        case .cardOffer:
            if let a = msg.artist, !saved.cards.contains(where: { $0.artist == a }) {
                saved.cards.append(OwnedCard(artist: a, rarity: .common, traded: true))
                show("Cartonaș primit", "\(from) ți-a trimis \(artist(a).name).")
            }
        case .location: break
        }
    }

    // MARK: GPS → harta demo
    /// Festivalul e fictiv: ancorăm primul fix GPS în punctul tău curent de pe hartă și proiectăm deplasarea reală în metri.
    func project(_ loc: CLLocation) -> CGPoint? {
        guard let a = gpsAnchor else { return nil }
        let dy = (loc.coordinate.latitude - a.coordinate.latitude) * 111_320
        let dx = (loc.coordinate.longitude - a.coordinate.longitude) * 111_320 * cos(loc.coordinate.latitude * .pi / 180)
        return CGPoint(x: gpsAnchorPoint.x + dx / 0.9, y: gpsAnchorPoint.y - dy / 0.9)
    }
    private func gpsUpdate(_ loc: CLLocation) {
        if gpsAnchor == nil { gpsAnchor = loc; gpsAnchorPoint = mePoint }
        usingGPS = true
        if let p = project(loc) { saved.meX = Double(p.x); saved.meY = Double(p.y) }
        if loc.course >= 0 { heading = loc.course }
        if saved.buddy { peers.broadcastLocation(loc, battery: Int((UIDevice.current.batteryLevel < 0 ? 0.8 : UIDevice.current.batteryLevel) * 100)) }
        checkHunt()
    }
    func moveMe(to p: CGPoint) {
        guard !usingGPS else { return }
        saved.meX = Double(min(980, max(20, p.x))); saved.meY = Double(min(1380, max(20, p.y)))
        checkHunt()
    }

    // MARK: notificări în aplicație
    func show(_ title: String, _ body: String, urgent: Bool = false) {
        withAnimation(.spring(duration: 0.45, bounce: 0.3)) { toast = Toast(title: title, body: body, urgent: urgent) }
        let id = toast?.id
        DispatchQueue.main.asyncAfter(deadline: .now() + 4.2) { [weak self] in if self?.toast?.id == id { withAnimation { self?.toast = nil } } }
    }
    func alert(_ title: String, _ body: String, urgent: Bool = false) {
        show(title, body, urgent: urgent)
        notifier.send(title: title, body: body)
    }

    // MARK: siguranță
    var temperature: Int { let h = now.truncatingRemainder(dividingBy: 1440) / 60; return Int(24 + 9 * max(0, sin((h - 9) / 24 * .pi * 2 * 0.9))) }
    private var heatShown = false
    func heatCheck(force: Bool = false) {
        let since = saved.lastWater.map { Date.now.timeIntervalSince($0) / 3600 } ?? 99
        if force || (temperature >= 28 && since >= 4 && !heatShown) {
            heatShown = true
            let (w, r) = nearest(.water)
            alert("\(force ? 34 : temperature)°C și n-ai mai luat apă de 4 ore", "Apă gratuită la \(w.name), \(r.minutes) min de tine.")
        }
    }

    // MARK: vânătoarea de comori
    var activeTreasure: Treasure? { FestData.treasures.first { !saved.huntFound.contains($0.id) } }
    func checkHunt() {
        guard let t = activeTreasure, mePoint.distance(to: CGPoint(x: t.x, y: t.y)) < 60 else { return }
        saved.huntFound.append(t.id)
        alert("Ai găsit comoara! 🎁", "\(t.prize). Codul e în Joacă → Comori.")
    }

    // MARK: cartonașe
    @discardableResult
    func award(_ artistId: String, _ r: Rarity) -> Bool {
        if let i = saved.cards.firstIndex(where: { $0.artist == artistId }) {
            guard saved.cards[i].rarity < r else { return false }
            saved.cards[i].rarity = r
        } else { saved.cards.append(OwnedCard(artist: artistId, rarity: r)) }
        alert("Cartonaș nou: \(artist(artistId).name)", r.label)
        return true
    }

    // MARK: liga
    var leaguePoints: Int {
        let t = now
        var p = 0
        for id in saved.picks {
            for s in FestData.schedule where s.artist == id && s.start < t {
                let prog = min(1, (t - s.start) / (s.end - s.start))
                let k = crowd(s.stage, at: min(t, (s.start + s.end) / 2))
                p += Int((prog * k * 12).rounded()) * (saved.captain == id ? 2 : 1)
            }
        }
        return p
    }

    // MARK: bucla de 1 s
    private var lastMinute = -1
    private func onTick() {
        tick += 1
        cloud.shareLocation(mePoint, battery: batteryPercent, gps: usingGPS, sharing: saved.buddy)
        let m = Int(now)
        guard m != lastMinute else { return }
        lastMinute = m
        cloud.postScores(league: leaguePoints)
        for s in FestData.stages {
            guard let slot = playing(s.id), s.point.distance(to: mePoint) < 170 else { continue }
            let mins = (saved.attended[slot.id] ?? 0) + 1
            saved.attended[slot.id] = mins
            if slot.start >= 26 * 60 && mins >= 15 { award(slot.artist, .legend) }
            else if Double(mins) >= (slot.end - slot.start) * 0.85 { award(slot.artist, .rare) }
            else if mins >= 15 { award(slot.artist, .common) }
        }
        for s in FestData.schedule where saved.favorites.contains(s.artist) && Int(s.start - now) == 10 {
            alert("\(artist(s.artist).name) începe în 10 min", "Pe \(stage(s.stage).name).")
        }
    }
}
