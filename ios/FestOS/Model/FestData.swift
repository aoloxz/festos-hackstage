// GENERAT de tools/gen-swift-data.mjs din web/app/js/data.js. Nu edita manual.
import SwiftUI

enum FestData {
  static let festivalName = "VYRA"
  static let dates = "8 – 11 iulie 2027"
  static let stages: [Stage] = [
    Stage(id: "horizon", name: "Main Stage", kind: "Scena principală", x: 470, y: 270, color: Color(hex: "#D6FF34"), color2: Color(hex: "#7B2CF5"), capacity: 40000),
    Stage(id: "dome", name: "Pulse Stage", kind: "Techno & house", x: 220, y: 600, color: Color(hex: "#FF55BB"), color2: Color(hex: "#B517C9"), capacity: 12000),
    Stage(id: "dune", name: "Eclipse Stage", kind: "Hip-hop & trap", x: 640, y: 690, color: Color(hex: "#B9ACFF"), color2: Color(hex: "#5B3FD9"), capacity: 18000),
    Stage(id: "lagoon", name: "Wave Stage", kind: "Drum & bass, garage", x: 745, y: 1015, color: Color(hex: "#4FFFD3"), color2: Color(hex: "#1F7BFF"), capacity: 8000),
    Stage(id: "sunset", name: "Solar Stage", kind: "Indie, afro & chill", x: 330, y: 960, color: Color(hex: "#FFAD25"), color2: Color(hex: "#FF4A1C"), capacity: 6000)
  ]
  static let artists: [Artist] = [
    Artist(id: "kairo", name: "KAIRO", genre: "hip-hop", stage: "horizon", tier: .headliner, origin: "RO"),
    Artist(id: "miravolt", name: "Mira Volt", genre: "pop", stage: "horizon", tier: .headliner, origin: "UK"),
    Artist(id: "lunarkids", name: "Lunar Kids", genre: "indie", stage: "horizon", tier: .main, origin: "SE"),
    Artist(id: "ozzyrae", name: "Ozzy Rae", genre: "trap", stage: "horizon", tier: .main, origin: "US"),
    Artist(id: "vela", name: "VELA", genre: "pop", stage: "horizon", tier: .main, origin: "RO"),
    Artist(id: "neonsaints", name: "Neon Saints", genre: "hip-hop", stage: "horizon", tier: .main, origin: "FR"),
    Artist(id: "halcyon", name: "DJ Halcyon", genre: "techno", stage: "dome", tier: .headliner, origin: "DE"),
    Artist(id: "staticbloom", name: "Static Bloom", genre: "house", stage: "dome", tier: .main, origin: "NL"),
    Artist(id: "polarclub", name: "Polar Club", genre: "techno", stage: "dome", tier: .main, origin: "RO"),
    Artist(id: "junonyx", name: "Juno Nyx", genre: "house", stage: "dome", tier: .main, origin: "IT"),
    Artist(id: "aether", name: "Aether 909", genre: "techno", stage: "dome", tier: .rising, origin: "PL"),
    Artist(id: "softwire", name: "Softwire", genre: "house", stage: "dome", tier: .rising, origin: "RO"),
    Artist(id: "ricoblanco", name: "Rico Blanco", genre: "trap", stage: "dune", tier: .headliner, origin: "ES"),
    Artist(id: "ghostline", name: "Ghostline", genre: "hip-hop", stage: "dune", tier: .main, origin: "RO"),
    Artist(id: "yungdelta", name: "Yung Delta", genre: "trap", stage: "dune", tier: .main, origin: "US"),
    Artist(id: "sava", name: "SAVA", genre: "hip-hop", stage: "dune", tier: .main, origin: "RO"),
    Artist(id: "nightcourt", name: "Night Court", genre: "drill", stage: "dune", tier: .rising, origin: "UK"),
    Artist(id: "luxe", name: "Lil Luxe", genre: "trap", stage: "dune", tier: .rising, origin: "RO"),
    Artist(id: "tidewalker", name: "Tidewalker", genre: "drum & bass", stage: "lagoon", tier: .headliner, origin: "UK"),
    Artist(id: "pulsar", name: "Pulsar Twins", genre: "drum & bass", stage: "lagoon", tier: .main, origin: "BE"),
    Artist(id: "garageboy", name: "Garage Boy", genre: "garage", stage: "lagoon", tier: .main, origin: "UK"),
    Artist(id: "liquidmoon", name: "Liquid Moon", genre: "drum & bass", stage: "lagoon", tier: .rising, origin: "RO"),
    Artist(id: "subtera", name: "Subtera", genre: "garage", stage: "lagoon", tier: .rising, origin: "HU"),
    Artist(id: "raveon", name: "Rave-On", genre: "drum & bass", stage: "lagoon", tier: .rising, origin: "RO"),
    Artist(id: "amaraa", name: "Amaraa", genre: "afro", stage: "sunset", tier: .headliner, origin: "NG"),
    Artist(id: "paloma", name: "Paloma Grey", genre: "indie", stage: "sunset", tier: .main, origin: "PT"),
    Artist(id: "coastal", name: "Coastal Kids", genre: "indie", stage: "sunset", tier: .main, origin: "RO"),
    Artist(id: "mellow", name: "Mellow Orbit", genre: "chill", stage: "sunset", tier: .rising, origin: "GR"),
    Artist(id: "kenji", name: "Kenji Sol", genre: "afro", stage: "sunset", tier: .rising, origin: "JP"),
    Artist(id: "iris", name: "Iris Moreau", genre: "chill", stage: "sunset", tier: .rising, origin: "FR")
  ]
  static let schedule: [Slot] = [
    Slot(id: "sunset-0", artist: "mellow", stage: "sunset", start: 990, end: 1050),
    Slot(id: "horizon-0", artist: "lunarkids", stage: "horizon", start: 1020, end: 1100),
    Slot(id: "dune-0", artist: "nightcourt", stage: "dune", start: 1030, end: 1090),
    Slot(id: "dome-0", artist: "aether", stage: "dome", start: 1040, end: 1100),
    Slot(id: "lagoon-0", artist: "liquidmoon", stage: "lagoon", start: 1050, end: 1110),
    Slot(id: "sunset-1", artist: "kenji", stage: "sunset", start: 1070, end: 1130),
    Slot(id: "dune-1", artist: "luxe", stage: "dune", start: 1110, end: 1170),
    Slot(id: "horizon-1", artist: "ozzyrae", stage: "horizon", start: 1120, end: 1200),
    Slot(id: "dome-1", artist: "softwire", stage: "dome", start: 1120, end: 1180),
    Slot(id: "lagoon-1", artist: "subtera", stage: "lagoon", start: 1130, end: 1190),
    Slot(id: "sunset-2", artist: "iris", stage: "sunset", start: 1150, end: 1210),
    Slot(id: "dune-2", artist: "ghostline", stage: "dune", start: 1190, end: 1270),
    Slot(id: "dome-2", artist: "staticbloom", stage: "dome", start: 1200, end: 1280),
    Slot(id: "lagoon-2", artist: "raveon", stage: "lagoon", start: 1210, end: 1270),
    Slot(id: "horizon-2", artist: "vela", stage: "horizon", start: 1220, end: 1300),
    Slot(id: "sunset-3", artist: "paloma", stage: "sunset", start: 1230, end: 1310),
    Slot(id: "dune-3", artist: "yungdelta", stage: "dune", start: 1290, end: 1370),
    Slot(id: "lagoon-3", artist: "pulsar", stage: "lagoon", start: 1290, end: 1370),
    Slot(id: "dome-3", artist: "polarclub", stage: "dome", start: 1300, end: 1380),
    Slot(id: "horizon-3", artist: "kairo", stage: "horizon", start: 1320, end: 1420),
    Slot(id: "sunset-4", artist: "amaraa", stage: "sunset", start: 1330, end: 1430),
    Slot(id: "dune-4", artist: "ricoblanco", stage: "dune", start: 1390, end: 1490),
    Slot(id: "lagoon-4", artist: "tidewalker", stage: "lagoon", start: 1390, end: 1490),
    Slot(id: "dome-4", artist: "halcyon", stage: "dome", start: 1400, end: 1500),
    Slot(id: "horizon-4", artist: "miravolt", stage: "horizon", start: 1440, end: 1540),
    Slot(id: "sunset-5", artist: "coastal", stage: "sunset", start: 1450, end: 1530),
    Slot(id: "dune-5", artist: "sava", stage: "dune", start: 1510, end: 1590),
    Slot(id: "lagoon-5", artist: "garageboy", stage: "lagoon", start: 1510, end: 1590),
    Slot(id: "dome-5", artist: "junonyx", stage: "dome", start: 1520, end: 1600),
    Slot(id: "horizon-5", artist: "neonsaints", stage: "horizon", start: 1560, end: 1640)
  ]
  static let pois: [POI] = [
    POI(id: "g1", type: .gate, name: "Poarta A · Nord", x: 90, y: 1250, baseQueue: 18),
    POI(id: "g2", type: .gate, name: "Poarta B · Sud", x: 470, y: 1345, baseQueue: 6),
    POI(id: "g3", type: .gate, name: "Poarta C · Camping", x: 60, y: 420, baseQueue: 11),
    POI(id: "f1", type: .food, name: "Food Court Central", x: 430, y: 610, baseQueue: 14),
    POI(id: "f2", type: .food, name: "Street Food Eclipse", x: 790, y: 560, baseQueue: 7),
    POI(id: "f3", type: .food, name: "Pizza Wave", x: 590, y: 1110, baseQueue: 4),
    POI(id: "b1", type: .bar, name: "Bar Main Stage", x: 640, y: 330, baseQueue: 12),
    POI(id: "b2", type: .bar, name: "Bar Pulse", x: 330, y: 470, baseQueue: 9),
    POI(id: "b3", type: .bar, name: "Beach Bar", x: 845, y: 820, baseQueue: 3),
    POI(id: "b4", type: .bar, name: "Bar Solar", x: 200, y: 1040, baseQueue: 5),
    POI(id: "w1", type: .water, name: "Apă · Main Stage", x: 330, y: 330, baseQueue: nil),
    POI(id: "w2", type: .water, name: "Apă · Central", x: 520, y: 520, baseQueue: nil),
    POI(id: "w3", type: .water, name: "Apă · Eclipse", x: 770, y: 740, baseQueue: nil),
    POI(id: "w4", type: .water, name: "Apă · Solar", x: 440, y: 1080, baseQueue: nil),
    POI(id: "w5", type: .water, name: "Apă · Pulse", x: 120, y: 760, baseQueue: nil),
    POI(id: "t1", type: .wc, name: "Toalete Nord", x: 250, y: 260, baseQueue: 6),
    POI(id: "t2", type: .wc, name: "Toalete Central", x: 540, y: 860, baseQueue: 10),
    POI(id: "t3", type: .wc, name: "Toalete Sud", x: 280, y: 1220, baseQueue: 3),
    POI(id: "m1", type: .medic, name: "Punct medical", x: 500, y: 960, baseQueue: nil),
    POI(id: "m2", type: .medic, name: "Punct medical Nord", x: 700, y: 180, baseQueue: nil),
    POI(id: "mr", type: .merch, name: "Merch Store", x: 640, y: 1240, baseQueue: 8),
    POI(id: "c1", type: .charge, name: "Stație încărcare", x: 380, y: 760, baseQueue: nil),
    POI(id: "mp1", type: .meet, name: "Turnul cu ceas", x: 450, y: 780, baseQueue: nil),
    POI(id: "mp2", type: .meet, name: "Roata mare", x: 160, y: 900, baseQueue: nil),
    POI(id: "mp3", type: .meet, name: "Steagul FestOS", x: 610, y: 450, baseQueue: nil),
    POI(id: "mp4", type: .meet, name: "Farul de pe plajă", x: 860, y: 1120, baseQueue: nil),
    POI(id: "f4", type: .food, name: "Langoși & Gogoși", x: 420, y: 495, baseQueue: 6),
    POI(id: "f5", type: .food, name: "Shaormeria Plajă", x: 720, y: 825, baseQueue: 5),
    POI(id: "f6", type: .food, name: "Vegan Corner", x: 90, y: 960, baseQueue: 3),
    POI(id: "f7", type: .food, name: "Burger Truck", x: 315, y: 1110, baseQueue: 8),
    POI(id: "f8", type: .food, name: "Gelato & Churros", x: 390, y: 1155, baseQueue: 4),
    POI(id: "f9", type: .food, name: "Wok Station", x: 525, y: 1215, baseQueue: 6),
    POI(id: "f10", type: .food, name: "Cafenea Camping", x: 135, y: 375, baseQueue: 4),
    POI(id: "f11", type: .food, name: "Coffee & Clătite", x: 180, y: 1275, baseQueue: 3),
    POI(id: "b5", type: .bar, name: "Cocktail Lab", x: 735, y: 345, baseQueue: 7),
    POI(id: "b6", type: .bar, name: "Craft Beer Garden", x: 285, y: 750, baseQueue: 5),
    POI(id: "b7", type: .bar, name: "Shot Bar", x: 105, y: 1155, baseQueue: 2),
    POI(id: "b8", type: .bar, name: "Garden Bar", x: 705, y: 1170, baseQueue: 4),
    POI(id: "b9", type: .bar, name: "Lounge Wave", x: 600, y: 930, baseQueue: 6),
    POI(id: "t4", type: .wc, name: "Toalete Camping", x: 225, y: 360, baseQueue: 4),
    POI(id: "t5", type: .wc, name: "Toalete Est", x: 540, y: 1035, baseQueue: 3),
    POI(id: "w6", type: .water, name: "Apă · Parc", x: 75, y: 1050, baseQueue: nil),
    POI(id: "w7", type: .water, name: "Apă · Solar Vest", x: 255, y: 825, baseQueue: nil),
    POI(id: "c2", type: .charge, name: "Încărcare · Intrare Sud", x: 420, y: 1230, baseQueue: nil)
  ]
  static let demoFriends: [DemoFriend] = [
    DemoFriend(id: "radu", name: "Radu", color: Color(hex: "#22D3EE"), x: 610, y: 760),
    DemoFriend(id: "ana", name: "Ana", color: Color(hex: "#F472B6"), x: 300, y: 650),
    DemoFriend(id: "vlad", name: "Vlad", color: Color(hex: "#FDE047"), x: 520, y: 330),
    DemoFriend(id: "ioana", name: "Ioana", color: Color(hex: "#4ADE80"), x: 700, y: 980)
  ]
  static let treasures: [Treasure] = [
    Treasure(id: "tr1", riddle: "Am ace, dar nu cos. Arăt ora, dar nu vorbesc. Găsește-mă unde se întâlnesc prietenii.", x: 450, y: 780, prize: "Tricou Nova Shore ediție limitată"),
    Treasure(id: "tr2", riddle: "Lumina mea ghidează corăbiile, dar azi ghidează raverii. Caută lângă valuri.", x: 860, y: 1120, prize: "Bandană FestOS + 2 jetoane de bar"),
    Treasure(id: "tr3", riddle: "Sub cupola unde basul nu se oprește niciodată, comoara stă la apa rece.", x: 120, y: 760, prize: "Poster semnat de DJ Halcyon")
  ]
  static let quiz: [QuizQ] = [
    QuizQ(q: "Pe ce scenă cântă KAIRO?", a: ["Eclipse Stage","Main Stage","Wave Stage","Pulse Stage"], c: 1),
    QuizQ(q: "Ce gen cântă Tidewalker?", a: ["Afro","Techno","Drum & bass","Indie"], c: 2),
    QuizQ(q: "De unde e DJ Halcyon?", a: ["Germania","Olanda","România","Italia"], c: 0),
    QuizQ(q: "Care artist e headliner pe Solar Stage?", a: ["Paloma Grey","Amaraa","Kenji Sol","Iris Moreau"], c: 1),
    QuizQ(q: "Cine NU cântă pe Eclipse Stage?", a: ["Rico Blanco","SAVA","Ghostline","Static Bloom"], c: 3),
    QuizQ(q: "Mira Volt e cunoscută pentru ce gen?", a: ["Pop","Trap","Garage","Techno"], c: 0),
    QuizQ(q: "Câte scene are VYRA?", a: ["3","4","5","6"], c: 2),
    QuizQ(q: "Ce artist român deschide seara pe Pulse Stage?", a: ["Softwire","Polar Club","VELA","Liquid Moon"], c: 0)
  ]
  static let genres: [String] = ["hip-hop","trap","drill","techno","house","drum & bass","garage","pop","indie","afro","chill"]
  static let nodes: [String: CGPoint] = [
    "n1": CGPoint(x: 470, y: 1300),
    "n2": CGPoint(x: 470, y: 1150),
    "n3": CGPoint(x: 450, y: 990),
    "n4": CGPoint(x: 450, y: 790),
    "n5": CGPoint(x: 460, y: 620),
    "n6": CGPoint(x: 470, y: 440),
    "n7": CGPoint(x: 470, y: 345),
    "n8": CGPoint(x: 295, y: 610),
    "n9": CGPoint(x: 575, y: 705),
    "n10": CGPoint(x: 690, y: 990),
    "n11": CGPoint(x: 395, y: 955),
    "n12": CGPoint(x: 150, y: 1220),
    "n13": CGPoint(x: 110, y: 440),
    "n14": CGPoint(x: 170, y: 880),
    "n15": CGPoint(x: 810, y: 790),
    "n16": CGPoint(x: 835, y: 1100),
    "n17": CGPoint(x: 640, y: 1205),
    "n18": CGPoint(x: 700, y: 410)
  ]
  static let edges: [(String, String)] = [("n1", "n2"), ("n2", "n3"), ("n3", "n4"), ("n4", "n5"), ("n5", "n6"), ("n6", "n7"), ("n5", "n8"), ("n4", "n8"), ("n8", "n13"), ("n13", "n6"), ("n4", "n9"), ("n9", "n15"), ("n15", "n16"), ("n16", "n10"), ("n10", "n3"), ("n9", "n10"), ("n3", "n11"), ("n11", "n14"), ("n14", "n8"), ("n14", "n12"), ("n12", "n1"), ("n1", "n17"), ("n17", "n10"), ("n2", "n17"), ("n6", "n18"), ("n18", "n9"), ("n18", "n15"), ("n11", "n12")]
}
