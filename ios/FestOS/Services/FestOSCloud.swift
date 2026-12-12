import Foundation
import Observation
import SwiftUI

// Conexiunea cu serverul FestOS (același backend ca PWA-ul, ex. pe Railway):
// cont anonim (doar nume), grupuri cu cod de invitație, locații live, SOS, punct de întâlnire, ping-uri, cartonașe.
// Fără server, aplicația merge mai departe offline prin MultipeerConnectivity + Bluetooth.

struct CloudLoc: Codable, Equatable { var x: Double; var y: Double; var at: Double; var battery: Double?; var mode: String? }
struct CloudMember: Codable, Identifiable, Equatable { var id: String; var name: String; var color: String; var me: Bool; var online: Bool; var loc: CloudLoc? }
struct CloudSquad: Codable, Equatable { var code: String; var name: String; var owner: String; var members: [CloudMember] }
struct CloudUser: Codable, Equatable { var id: String; var name: String; var color: String; var token: String? }

struct CloudError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

private struct HealthResp: Decodable { let name: String }
private struct UserResp: Decodable { let user: CloudUser }
private struct MeResp: Decodable { let user: CloudUser; let squad: CloudSquad? }
private struct SquadResp: Decodable { let squad: CloudSquad? }
private struct OKResp: Decodable {}

@MainActor @Observable
final class FestOSCloud {
    private(set) var serverURL: String
    private(set) var user: CloudUser?
    private(set) var squad: CloudSquad?
    private(set) var reachable = false
    private(set) var live = false

    @ObservationIgnored var onEvent: ((String, [String: Any]) -> Void)?
    @ObservationIgnored private var streamTask: Task<Void, Never>?
    @ObservationIgnored private var lastSent = Date.distantPast
    @ObservationIgnored private var lastPos = ""

    init() {
        let fromPlist = (Bundle.main.object(forInfoDictionaryKey: "FestOSServerURL") as? String) ?? ""
        serverURL = UserDefaults.standard.string(forKey: "festos.server") ?? fromPlist
        if let d = UserDefaults.standard.data(forKey: "festos.cloudUser"), let u = try? JSONDecoder().decode(CloudUser.self, from: d) { user = u }
    }

    var base: String {
        var s = serverURL.trimmingCharacters(in: .whitespacesAndNewlines)
        while s.hasSuffix("/") { s.removeLast() }
        if !s.isEmpty && !s.hasPrefix("http") { s = "https://" + s }
        return s
    }
    var configured: Bool { !base.isEmpty }
    var inviteURL: URL? { squad.flatMap { URL(string: "\(base)/j/\($0.code)") } }

    func setServer(_ url: String) async {
        serverURL = url
        UserDefaults.standard.set(url, forKey: "festos.server")
        stopStream()
        await connect()
    }
    private func persistUser() {
        if let user, let d = try? JSONEncoder().encode(user) { UserDefaults.standard.set(d, forKey: "festos.cloudUser") }
        else { UserDefaults.standard.removeObject(forKey: "festos.cloudUser") }
    }

    // MARK: HTTP
    private func request<T: Decodable>(_ path: String, method: String = "GET", body: [String: Any]? = nil) async throws -> T {
        guard configured, let url = URL(string: base + path) else { throw CloudError(message: "Setează adresa serverului FestOS în Permisiuni și date.") }
        var req = URLRequest(url: url, timeoutInterval: 12)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token = user?.token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body { req.httpBody = try JSONSerialization.data(withJSONObject: body) }
        let data: Data, resp: URLResponse
        do { (data, resp) = try await URLSession.shared.data(for: req) }
        catch { throw CloudError(message: "Serverul FestOS nu răspunde. Verifică semnalul.") }
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else {
            let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            if code == 401 { user = nil; squad = nil; persistUser() }
            throw CloudError(message: (json?["error"] as? String) ?? "Eroare \(code)")
        }
        return try JSONDecoder().decode(T.self, from: data)
    }
    private func fire(_ path: String, _ body: [String: Any]) {
        guard reachable, user != nil else { return }
        Task { let _: OKResp? = try? await request(path, method: "POST", body: body) }
    }

    // MARK: cont și grup
    func connect() async {
        guard configured else { reachable = false; return }
        if let h: HealthResp = try? await request("/api/health") { reachable = h.name == "FestOS" } else { reachable = false }
        guard reachable, user != nil else { return }
        if let me: MeResp = try? await request("/api/me") {
            user = CloudUser(id: me.user.id, name: me.user.name, color: me.user.color, token: user?.token)
            squad = me.squad; persistUser()
        }
        startStream()
    }
    func ensureUser(name: String) async throws {
        if user != nil { return }
        if !reachable { await connect() }
        let r: UserResp = try await request("/api/users", method: "POST", body: ["name": name])
        user = r.user; persistUser(); startStream()
    }
    func createSquad() async throws {
        let r: SquadResp = try await request("/api/squads", method: "POST", body: [:])
        squad = r.squad; lastPos = ""
    }
    func join(code: String) async throws {
        let r: SquadResp = try await request("/api/squads/join", method: "POST", body: ["code": code.uppercased()])
        squad = r.squad; lastPos = ""
    }
    func leave() async throws {
        let _: OKResp = try await request("/api/squads/leave", method: "POST", body: [:])
        squad = nil
    }
    func refresh() async {
        if let r: SquadResp = try? await request("/api/squad") { squad = r.squad }
    }
    func deleteAccount() async throws {
        let _: OKResp = try await request("/api/me", method: "DELETE")
        stopStream(); user = nil; squad = nil; persistUser()
    }

    // MARK: acțiuni
    /// Trimite poziția doar membrilor grupului, doar cât e pornit buddy mode (throttling: max o dată la 3 s).
    func shareLocation(_ p: CGPoint, battery: Int?, gps: Bool, sharing: Bool) {
        guard reachable, user != nil, squad != nil else { return }
        if !sharing {
            if lastPos != "off" { lastPos = "off"; fire("/api/location", ["sharing": false]) }
            return
        }
        let key = "\(Int(p.x)),\(Int(p.y))"
        let since = Date.now.timeIntervalSince(lastSent)
        if since < 3 || (key == lastPos && since < 25) { return }
        lastSent = .now; lastPos = key
        var body: [String: Any] = ["x": Double(p.x), "y": Double(p.y), "mode": gps ? "gps" : "demo"]
        if let battery { body["battery"] = battery }
        fire("/api/location", body)
    }
    func sos(at p: CGPoint, active: Bool) { fire("/api/sos", ["x": Double(p.x), "y": Double(p.y), "active": active]) }
    func meet(name: String, at p: CGPoint) { if squad != nil { fire("/api/meet", ["name": name, "x": Double(p.x), "y": Double(p.y)]) } }
    func ping(_ kind: String, to: String? = nil) {
        var body: [String: Any] = ["kind": kind]
        if let to { body["to"] = to }
        fire("/api/ping", body)
    }
    func sendCard(to: String, artist: String, rarity: Rarity) { fire("/api/cards/send", ["to": to, "artist": artist, "rarity": rarity.rawValue]) }
    func postScores(league: Int? = nil, quiz: Int? = nil) {
        var body: [String: Any] = [:]
        if let league { body["league"] = league }
        if let quiz { body["quiz"] = quiz }
        if !body.isEmpty { fire("/api/scores", body) }
    }

    // MARK: realtime (Server-Sent Events)
    private func startStream() {
        guard streamTask == nil, configured, let token = user?.token,
              let url = URL(string: "\(base)/api/stream?token=\(token)") else { return }
        streamTask = Task { [weak self] in
            var delay: UInt64 = 2
            while !Task.isCancelled {
                do {
                    var req = URLRequest(url: url)
                    req.timeoutInterval = 90 // serverul trimite ping la 20 s
                    let (bytes, resp) = try await URLSession.shared.bytes(for: req)
                    guard (resp as? HTTPURLResponse)?.statusCode == 200 else { throw CloudError(message: "stream") }
                    self?.live = true
                    delay = 2
                    var event = "message"
                    // AsyncLineSequence sare peste liniile goale, așa că tratăm fiecare „data:” imediat (datele noastre sunt pe o linie)
                    for try await line in bytes.lines {
                        if line.hasPrefix("event: ") { event = String(line.dropFirst(7)) }
                        else if line.hasPrefix("data: ") {
                            let obj = (try? JSONSerialization.jsonObject(with: Data(line.dropFirst(6).utf8))) as? [String: Any]
                            self?.handle(event, obj ?? [:])
                            event = "message"
                        }
                    }
                } catch { }
                self?.live = false
                if Task.isCancelled { break }
                try? await Task.sleep(nanoseconds: delay * 1_000_000_000)
                delay = min(30, delay * 2)
            }
        }
    }
    private func stopStream() { streamTask?.cancel(); streamTask = nil; live = false }

    private func handle(_ event: String, _ d: [String: Any]) {
        switch event {
        case "hello", "squad":
            Task { await refresh() }
        case "loc":
            guard let id = d["id"] as? String, var s = squad, let i = s.members.firstIndex(where: { $0.id == id }) else {
                Task { await refresh() }; return
            }
            if let l = d["loc"] as? [String: Any], let x = l["x"] as? Double, let y = l["y"] as? Double {
                s.members[i].loc = CloudLoc(x: x, y: y, at: (l["at"] as? Double) ?? Date.now.timeIntervalSince1970 * 1000,
                                            battery: l["battery"] as? Double, mode: l["mode"] as? String)
            } else {
                s.members[i].loc = nil
            }
            s.members[i].online = true
            squad = s
        case "joined":
            Task { await refresh() }
            onEvent?(event, d)
        default:
            onEvent?(event, d)
        }
    }
}
