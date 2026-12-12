import SwiftUI

/// Terenul hărții (mare, plajă, alei, camping, copaci), desenat vectorial: merge offline, fără tile-uri de descărcat.
struct TerrainCanvas: View {
    var heat: [String: Double] = [:]
    var body: some View {
        Canvas { ctx, size in
            ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(Color(hex: "#17113a")))
            // marea + plaja
            var sea = MapGeo.coast(dx: 0); sea.addLine(to: CGPoint(x: 1400, y: 1400)); sea.addLine(to: CGPoint(x: 1400, y: 0)); sea.closeSubpath()
            var sand = MapGeo.coast(dx: -48); sand.addLine(to: CGPoint(x: 1400, y: 1400)); sand.addLine(to: CGPoint(x: 1400, y: 0)); sand.closeSubpath()
            ctx.fill(sand, with: .color(Color(hex: "#3a2a52")))
            ctx.fill(sea, with: .linearGradient(Gradient(colors: [Color(hex: "#123a7a"), Color(hex: "#071430")]), startPoint: CGPoint(x: 850, y: 0), endPoint: CGPoint(x: 1000, y: 0)))
            for i in 0..<3 { ctx.stroke(MapGeo.coast(dx: CGFloat(26 + i * 24)), with: .color(Color(hex: "#5fb4ff").opacity(0.2 - Double(i) * 0.05)), style: StrokeStyle(lineWidth: 2, dash: [40, 26])) }
            // gardul incintei
            ctx.stroke(Path(roundedRect: CGRect(x: 30, y: 110, width: 798, height: 1220), cornerRadius: 30), with: .color(Color(hex: "#8B5CF6").opacity(0.35)), style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: [2, 10]))
            // camping
            ctx.fill(Path(roundedRect: CGRect(x: 45, y: 125, width: 170, height: 230), cornerRadius: 26), with: .color(Color(hex: "#1c1648")))
            let tents: [Color] = [Color(hex: "#8B5CF6"), Color(hex: "#E22BD0"), Color(hex: "#22D3EE"), Color(hex: "#FFB547")]
            for r in 0..<6 { for c in 0..<4 {
                let x = CGFloat(70 + c * 40 + (r % 2) * 12), y = CGFloat(150 + r * 34)
                var t = Path(); t.move(to: CGPoint(x: x, y: y + 14)); t.addLine(to: CGPoint(x: x + 10, y: y - 2)); t.addLine(to: CGPoint(x: x + 20, y: y + 14)); t.closeSubpath()
                ctx.fill(t, with: .color(tents[(r + c) % 4].opacity(0.55)))
            } }
            // copaci
            for (i, p) in MapGeo.trees.enumerated() {
                let r = CGFloat(16 + (i % 3) * 4)
                ctx.fill(Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2)), with: .color(Color(hex: "#173b3a")))
            }
            // alei
            var walk = Path()
            for (a, b) in FestData.edges { walk.move(to: FestData.nodes[a]!); walk.addLine(to: FestData.nodes[b]!) }
            ctx.stroke(walk, with: .color(Color(hex: "#1f1950")), style: StrokeStyle(lineWidth: 24, lineCap: .round))
            ctx.stroke(walk, with: .color(Color(hex: "#2a2365")), style: StrokeStyle(lineWidth: 15, lineCap: .round))
            // CrowdPulse heat
            for s in FestData.stages {
                guard let k = heat[s.id] else { continue }
                let a = s.facing * .pi / 180
                let c = CGPoint(x: s.x + cos(a) * 85, y: s.y + sin(a) * 85)
                let r = 40 + k * 110
                ctx.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)),
                         with: .radialGradient(Gradient(colors: [Color(hex: "#FF3D7F").opacity(0.75 * k + 0.15), Color(hex: "#E22BD0").opacity(0.35 * k), .clear]), center: c, startRadius: 0, endRadius: r))
            }
            // zonele publicului
            for s in FestData.stages {
                let a = s.facing * .pi / 180
                var t = ctx; t.translateBy(x: s.x + cos(a) * 80, y: s.y + sin(a) * 80); t.rotate(by: .radians(a))
                t.fill(Path(ellipseIn: CGRect(x: -62, y: -90, width: 124, height: 180)), with: .color(s.color.opacity(0.08)))
                t.stroke(Path(ellipseIn: CGRect(x: -62, y: -90, width: 124, height: 180)), with: .color(s.color.opacity(0.3)), style: StrokeStyle(lineWidth: 1.5, dash: [3, 6]))
            }
        }
        .frame(width: 1000, height: 1400)
    }
}

enum MapGeo {
    /// Linia țărmului (aceeași curbă ca în PWA: comenzile SVG C/S convertite în curbe Bézier)
    static func coast(dx: CGFloat) -> Path {
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x + dx, y: y) }
        var path = Path()
        path.move(to: p(865, 0))
        path.addCurve(to: p(845, 420), control1: p(830, 180), control2: p(880, 300))
        path.addCurve(to: p(880, 820), control1: p(810, 540), control2: p(905, 690))
        path.addCurve(to: p(900, 1200), control1: p(855, 950), control2: p(850, 1080))
        path.addCurve(to: p(925, 1400), control1: p(950, 1320), control2: p(935, 1340))
        return path
    }
    static let trees: [CGPoint] = [[70, 520], [95, 560], [60, 640], [90, 1000], [60, 1080], [110, 1120], [250, 1300], [300, 1290], [600, 150], [650, 160], [380, 170], [340, 140], [560, 1310], [700, 1300], [760, 200]].map { CGPoint(x: $0[0], y: $0[1]) }
}

/// Harta 2D interactivă: pinch, drag, tap pe scene/POI, rută animată.
struct FestivalMap2D: View {
    @Environment(FestStore.self) private var store
    @Binding var routePath: [CGPoint]
    @Binding var routeColor: Color
    @Binding var focus: CGPoint?
    var layers: Set<String>
    var onStage: (Stage) -> Void
    var onPOI: (POI) -> Void

    @State private var scale: CGFloat = 0.6
    @State private var offset: CGSize = .zero
    @State private var baseScale: CGFloat = 0.6
    @State private var baseOffset: CGSize = .zero
    @State private var pinching = false
    @State private var didFit = false

    var body: some View {
        GeometryReader { geo in
            let _ = store.tick
            let inv = 1 / scale
            ZStack(alignment: .topLeading) {
                TerrainCanvas(heat: layers.contains("heat") ? Dictionary(uniqueKeysWithValues: FestData.stages.map { ($0.id, store.crowd($0.id)) }) : [:])
                    .onTapGesture(coordinateSpace: .local) { p in withAnimation(.smooth) { store.moveMe(to: p) } }

                // rută
                if routePath.count > 1 {
                    TimelineView(.animation) { tl in
                        let phase = tl.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1) * -15
                        Path { p in p.addLines(routePath) }
                            .stroke(routeColor, style: StrokeStyle(lineWidth: 6 * max(1, inv * 0.7), lineCap: .round, lineJoin: .round, dash: [1, 14 * max(1, inv * 0.7)], dashPhase: phase * max(1, inv * 0.7)))
                    }
                    .allowsHitTesting(false)
                }

                // comoara (doar zona aproximativă)
                if layers.contains("hunt"), let t = store.activeTreasure {
                    let c = CGPoint(x: t.x + sin(t.x) * 40, y: t.y + cos(t.y) * 40)
                    Circle().stroke(Color(hex: "#FDE047"), style: StrokeStyle(lineWidth: 2.5, dash: [8, 8]))
                        .background(Circle().fill(Color(hex: "#FDE047").opacity(0.08)))
                        .frame(width: 190, height: 190).position(c).allowsHitTesting(false)
                }

                // puncte de interes
                ForEach(FestData.pois) { p in
                    if showPOI(p) {
                        POIMarker(poi: p, queue: layers.contains("queues") ? store.queue(p)?.min : nil, showLabel: scale > 1.1)
                            .scaleEffect(inv)
                            .position(p.point)
                            .onTapGesture { onPOI(p) }
                    }
                }
                // scene
                ForEach(FestData.stages) { s in
                    StageMarker(stage: s)
                        .scaleEffect(inv * 1.05)
                        .position(x: s.x, y: s.y - 20)
                        .onTapGesture { onStage(s); fly(to: s.point, zoom: 1.2, in: geo.size) }
                }
                // prieteni
                if store.saved.buddy && layers.contains("friends") {
                    ForEach(store.squad) { f in
                        FriendDot(member: f).scaleEffect(inv).position(f.point)
                            .animation(.linear(duration: 1), value: f.point)
                    }
                }
                // eu
                MeDot(gps: store.usingGPS, heading: store.heading).scaleEffect(inv).position(store.mePoint)
                    .animation(.smooth(duration: 0.8), value: store.mePoint)
            }
            .frame(width: 1000, height: 1400)
            .scaleEffect(scale, anchor: .topLeading)
            .offset(offset)
            .frame(width: geo.size.width, height: geo.size.height, alignment: .topLeading)
            .contentShape(Rectangle())
            .gesture(drag.simultaneously(with: magnify))
            .clipped()
            .onAppear {
                guard !didFit else { return }
                didFit = true
                let s = geo.size.width / 700
                scale = s; baseScale = s
                offset = CGSize(width: -120 * s, height: geo.size.height / 2 - 690 * s); baseOffset = offset
            }
            .onChange(of: focus) { _, p in if let p { fly(to: p, zoom: 1.0, in: geo.size); focus = nil } }
            .onChange(of: routePath) { _, pts in
                guard pts.count > 1 else { return }
                let xs = pts.map(\.x), ys = pts.map(\.y)
                let w = max(420, xs.max()! - xs.min()! + 200), h = ys.max()! - ys.min()! + 320
                let z = min(geo.size.width / w, geo.size.height / h)
                fly(to: CGPoint(x: (xs.min()! + xs.max()!) / 2, y: (ys.min()! + ys.max()!) / 2 + 40), zoom: z, in: geo.size)
            }
        }
    }

    private func showPOI(_ p: POI) -> Bool {
        switch p.type {
        case .water: layers.contains("water")
        case .food, .bar: layers.contains("food")
        default: layers.contains("services")
        }
    }

    private var drag: some Gesture {
        DragGesture(minimumDistance: 3)
            .onChanged { v in
                guard !pinching else { return }
                offset = CGSize(width: baseOffset.width + v.translation.width, height: baseOffset.height + v.translation.height)
            }
            .onEnded { _ in baseOffset = offset }
    }
    private var magnify: some Gesture {
        MagnifyGesture()
            .onChanged { v in
                pinching = true
                let ns = min(3.2, max(0.3, baseScale * v.magnification))
                let a = v.startLocation
                let mx = (a.x - baseOffset.width) / baseScale, my = (a.y - baseOffset.height) / baseScale
                scale = ns
                offset = CGSize(width: a.x - mx * ns, height: a.y - my * ns)
            }
            .onEnded { _ in baseScale = scale; baseOffset = offset; pinching = false }
    }
    func fly(to p: CGPoint, zoom: CGFloat, in size: CGSize) {
        withAnimation(.spring(duration: 0.7, bounce: 0.15)) {
            scale = zoom
            offset = CGSize(width: size.width / 2 - p.x * zoom, height: size.height * 0.38 - p.y * zoom)
        }
        baseScale = zoom
        baseOffset = CGSize(width: size.width / 2 - p.x * zoom, height: size.height * 0.38 - p.y * zoom)
    }
}

struct StageMarker: View {
    @Environment(FestStore.self) private var store
    let stage: Stage
    @State private var pulse = false
    var body: some View {
        let slot = store.playing(stage.id)
        VStack(spacing: 6) {
            if let slot {
                let a = store.artist(slot.artist)
                HStack(spacing: 8) {
                    PortraitView(artist: a, round: true).frame(width: 30, height: 30)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(a.name).font(Theme.display(13)).lineLimit(1)
                        Text("LIVE acum").font(.system(size: 10, weight: .semibold)).foregroundStyle(Color(hex: "#c9b8ff"))
                    }
                    Circle().fill(Theme.magenta).frame(width: 7, height: 7).shadow(color: Theme.magenta, radius: 4)
                }
                .padding(.leading, 4).padding(.trailing, 12).padding(.vertical, 4)
                .background(Color(hex: "#0b0820").opacity(0.9), in: Capsule())
                .overlay(Capsule().stroke(.white.opacity(0.18)))
                .transition(.scale.combined(with: .opacity))
            }
            ZStack {
                Circle().stroke(stage.color, lineWidth: 3).frame(width: 74, height: 74)
                    .scaleEffect(pulse ? 1.7 : 0.8).opacity(pulse ? 0 : 0.9)
                StageLogo(stage: stage, size: 54).shadow(color: stage.color.opacity(0.7), radius: 14)
            }
            Text(stage.name).font(Theme.display(14)).shadow(color: .black, radius: 3)
        }
        .onAppear { withAnimation(.easeOut(duration: 2.4).repeatForever(autoreverses: false)) { pulse = true } }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }
}

struct POIMarker: View {
    let poi: POI
    var queue: Int?
    var showLabel: Bool
    var body: some View {
        VStack(spacing: 3) {
            ZStack(alignment: .topTrailing) {
                Image(systemName: poi.type.symbol).font(.system(size: 13, weight: .semibold)).foregroundStyle(poi.type.color)
                    .frame(width: 32, height: 32)
                    .background(Color(hex: "#140f38"), in: Circle())
                    .overlay(Circle().stroke(poi.type.color, lineWidth: 2))
                if let q = queue {
                    Text("\(q) min").font(Theme.display(10)).foregroundStyle(Theme.queueColor(q))
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(Color(hex: "#0b0820"), in: Capsule()).overlay(Capsule().stroke(Theme.queueColor(q), lineWidth: 1.2))
                        .offset(x: 30, y: -12).fixedSize()
                }
            }
            if showLabel { Text(poi.name).font(.system(size: 10, weight: .semibold)).shadow(color: .black, radius: 2).fixedSize() }
        }
        .accessibilityLabel(poi.name)
    }
}

struct FriendDot: View {
    let member: SquadMember
    var body: some View {
        VStack(spacing: 2) {
            Text(String(member.name.prefix(1))).font(Theme.display(13)).foregroundStyle(member.color)
                .frame(width: 30, height: 30).background(Color(hex: "#0b0820"), in: Circle())
                .overlay(Circle().stroke(member.color, lineWidth: 3))
                .background(Circle().fill(member.color.opacity(0.2)).frame(width: 46, height: 46))
            Text(member.name).font(.system(size: 10, weight: .bold)).shadow(color: .black, radius: 2)
        }
    }
}

struct MeDot: View {
    var gps: Bool
    var heading: Double
    @State private var breathe = false
    var body: some View {
        ZStack {
            Circle().fill(Color.blue.opacity(0.15)).frame(width: 70, height: 70).scaleEffect(breathe ? 1.15 : 0.9)
            if gps {
                Path { p in p.move(to: CGPoint(x: 30, y: 30)); p.addLine(to: CGPoint(x: 18, y: 0)); p.addLine(to: CGPoint(x: 42, y: 0)); p.closeSubpath() }
                    .fill(Color.blue.opacity(0.3)).frame(width: 60, height: 60).rotationEffect(.degrees(heading))
            }
            Circle().fill(.white).frame(width: 22, height: 22)
            Circle().fill(Color(hex: "#3B82F6")).frame(width: 15, height: 15)
        }
        .onAppear { withAnimation(.easeInOut(duration: 1.6).repeatForever()) { breathe = true } }
        .allowsHitTesting(false)
    }
}
