import SwiftUI

struct Stage: Identifiable, Hashable {
    let id: String
    let name: String
    let kind: String
    let x: CGFloat
    let y: CGFloat
    let color: Color
    let color2: Color
    let capacity: Int
    var point: CGPoint { CGPoint(x: x, y: y) }
    /// direcția în care privește scena (grade, 0 = est, 90 = sud pe hartă)
    var facing: Double { ["horizon": 90, "dome": 0, "dune": 180, "lagoon": 215, "sunset": 10][id] ?? 90 }
    static func == (a: Stage, b: Stage) -> Bool { a.id == b.id }
    func hash(into h: inout Hasher) { h.combine(id) }
}

enum Tier: String { case headliner, main, rising }

struct Artist: Identifiable, Hashable {
    let id: String
    let name: String
    let genre: String
    let stage: String
    let tier: Tier
    let origin: String
}

struct Slot: Identifiable, Hashable {
    let id: String
    let artist: String
    let stage: String
    let start: Double
    let end: Double
}

enum POIType: String, CaseIterable {
    case gate, food, bar, water, wc, medic, merch, charge, meet
    var label: String {
        switch self {
        case .gate: "Intrare"
        case .food: "Mâncare"
        case .bar: "Bar"
        case .water: "Apă gratuită"
        case .wc: "Toalete"
        case .medic: "Prim ajutor"
        case .merch: "Merch"
        case .charge: "Încărcare telefon"
        case .meet: "Punct de întâlnire"
        }
    }
    var symbol: String {
        switch self {
        case .gate: "door.left.hand.open"
        case .food: "fork.knife"
        case .bar: "wineglass"
        case .water: "drop.fill"
        case .wc: "toilet"
        case .medic: "cross.case.fill"
        case .merch: "tshirt.fill"
        case .charge: "bolt.fill"
        case .meet: "mappin.and.ellipse"
        }
    }
    var color: Color {
        switch self {
        case .gate: .white
        case .food: Color(hex: "#FFB547")
        case .bar: Color(hex: "#F472B6")
        case .water: Color(hex: "#38BDF8")
        case .wc: Color(hex: "#A3A3C2")
        case .medic: Color(hex: "#F43F5E")
        case .merch: Color(hex: "#C084FC")
        case .charge: Color(hex: "#4ADE80")
        case .meet: Color(hex: "#FDE047")
        }
    }
}

struct POI: Identifiable, Hashable {
    let id: String
    let type: POIType
    let name: String
    let x: CGFloat
    let y: CGFloat
    let baseQueue: Double?
    var point: CGPoint { CGPoint(x: x, y: y) }
}

struct DemoFriend: Identifiable {
    let id: String
    let name: String
    let color: Color
    let x: CGFloat
    let y: CGFloat
}

struct Treasure: Identifiable {
    let id: String
    let riddle: String
    let x: CGFloat
    let y: CGFloat
    let prize: String
}

struct QuizQ {
    let q: String
    let a: [String]
    let c: Int
}

enum Rarity: String, Codable, Comparable {
    case common, rare, legend
    var label: String { switch self { case .common: "Comun"; case .rare: "Rar"; case .legend: "Legendar" } }
    static func < (a: Rarity, b: Rarity) -> Bool { a.order < b.order }
    var order: Int { switch self { case .common: 0; case .rare: 1; case .legend: 2 } }
}

struct OwnedCard: Codable, Identifiable, Hashable {
    var id: String { artist }
    let artist: String
    var rarity: Rarity
    var traded: Bool = false
}

/// Un prieten pe hartă: fie din demo, fie un telefon real găsit prin Multipeer/Bluetooth.
struct SquadMember: Identifiable {
    let id: String
    let name: String
    let color: Color
    var point: CGPoint
    var battery: Int
    var lastSeen: Date
    var isReal: Bool
    var via: String
}

extension Color {
    init(hex: String) {
        let s = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

extension CGPoint {
    func distance(to p: CGPoint) -> CGFloat { hypot(x - p.x, y - p.y) }
}
