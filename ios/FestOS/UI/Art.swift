import SwiftUI

/// Portret stilizat, generat din id-ul artistului (aceeași idee ca în PWA): artiștii sunt fictivi, deci fără poze reale.
struct PortraitView: View {
    let artist: Artist
    var round = false

    private var h: UInt32 {
        var v: UInt32 = 2166136261
        for c in artist.id.unicodeScalars { v ^= c.value; v = v &* 16777619 }
        return v
    }
    var body: some View {
        let st = FestData.stages.first { $0.id == artist.stage }!
        GeometryReader { g in
            let s = min(g.size.width, g.size.height) / 200
            ZStack {
                LinearGradient(colors: [st.color2, Color(hex: "#0a0722")], startPoint: .topLeading, endPoint: .bottomTrailing)
                Circle().fill(st.color.opacity(0.35)).frame(width: 140 * s, height: 140 * s)
                    .position(x: CGFloat(60 + Int(h % 80)) * s, y: CGFloat(50 + Int((h >> 7) % 60)) * s)
                Canvas { ctx, size in
                    for y in stride(from: 0.0, to: size.height, by: 8 * s) { for x in stride(from: 0.0, to: size.width, by: 8 * s) {
                        ctx.fill(Path(ellipseIn: CGRect(x: x + 3 * s, y: y + 3 * s, width: 2.6 * s, height: 2.6 * s)), with: .color(.white.opacity(0.18)))
                    } }
                }
                let body = LinearGradient(colors: [.white, st.color, st.color2], startPoint: .top, endPoint: .bottom)
                ZStack {
                    Ellipse().fill(body).frame(width: 144 * s, height: 136 * s).position(x: 100 * s, y: 210 * s)
                    RoundedRectangle(cornerRadius: 10 * s).fill(body).frame(width: 28 * s, height: 36 * s).position(x: 100 * s, y: 130 * s)
                    Ellipse().fill(body).frame(width: 68 * s, height: 80 * s).position(x: 100 * s, y: 86 * s)
                    hair(s, st)
                    if (h >> 3) % 3 == 0 {
                        Capsule().fill(Color(hex: "#0b0820")).frame(width: 52 * s, height: 12 * s).position(x: 100 * s, y: 84 * s)
                        Capsule().fill(st.color).frame(width: 18 * s, height: 6 * s).position(x: 87 * s, y: 83 * s)
                    }
                }
                .rotationEffect(.degrees(Double(Int((h >> 5) % 11) - 5)), anchor: UnitPoint(x: 0.5, y: 0.6))
                Canvas { ctx, size in
                    for y in stride(from: 0.0, to: size.height, by: 4 * s) { ctx.fill(Path(CGRect(x: 0, y: y, width: size.width, height: 1.4 * s)), with: .color(Color(hex: "#0a0722").opacity(0.35))) }
                }
            }
            .frame(width: g.size.width, height: g.size.height)
        }
        .aspectRatio(1, contentMode: .fill)
        .clipShape(round ? AnyShape(Circle()) : AnyShape(Rectangle()))
        .accessibilityLabel(artist.name)
    }

    @ViewBuilder private func hair(_ s: CGFloat, _ st: Stage) -> some View {
        let dark = Color(hex: "#0b0820")
        switch h % 5 {
        case 0: Ellipse().fill(dark).frame(width: 76 * s, height: 44 * s).position(x: 100 * s, y: 56 * s)
        case 1:
            Capsule().fill(dark).frame(width: 84 * s, height: 40 * s).position(x: 100 * s, y: 52 * s)
            Capsule().fill(dark).frame(width: 70 * s, height: 9 * s).position(x: 79 * s, y: 67 * s)
        case 2: Circle().fill(dark).frame(width: 80 * s).position(x: 100 * s, y: 60 * s)
        case 3: Ellipse().fill(dark).frame(width: 90 * s, height: 70 * s).position(x: 100 * s, y: 66 * s).mask(Rectangle().frame(width: 200 * s, height: 64 * s).position(x: 100 * s, y: 52 * s))
        default:
            Ellipse().fill(dark).frame(width: 72 * s, height: 28 * s).position(x: 100 * s, y: 52 * s)
            Triangle().fill(st.color).frame(width: 16 * s, height: 14 * s).position(x: 100 * s, y: 26 * s)
        }
    }
}

struct Triangle: Shape {
    func path(in r: CGRect) -> Path { Path { p in p.move(to: CGPoint(x: r.midX, y: r.minY)); p.addLine(to: CGPoint(x: r.maxX, y: r.maxY)); p.addLine(to: CGPoint(x: r.minX, y: r.maxY)); p.closeSubpath() } }
}

/// Emblema (logo-ul) fiecărei scene, desenată vectorial.
struct StageLogo: View {
    let stage: Stage
    var size: CGFloat = 56
    var body: some View {
        Canvas { ctx, sz in
            let k = sz.width / 100
            func P(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * k, y: y * k) }
            let w = StrokeStyle(lineWidth: 5 * k, lineCap: .round)
            switch stage.id {
            case "horizon":
                var a = Path(); a.addArc(center: P(50, 62), radius: 32 * k, startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
                ctx.stroke(a, with: .color(.white), style: w)
                var r = Path(); r.move(to: P(50, 18)); r.addLine(to: P(50, 26)); r.move(to: P(26, 28)); r.addLine(to: P(32, 34)); r.move(to: P(74, 28)); r.addLine(to: P(68, 34))
                ctx.stroke(r, with: .color(.white), style: StrokeStyle(lineWidth: 3 * k, lineCap: .round))
                var l = Path(); l.move(to: P(12, 72)); l.addLine(to: P(88, 72)); l.move(to: P(24, 80)); l.addLine(to: P(76, 80))
                ctx.stroke(l, with: .color(.white.opacity(0.7)), style: StrokeStyle(lineWidth: 3 * k, lineCap: .round))
            case "dome":
                var d = Path(); d.addArc(center: P(50, 72), radius: 34 * k, startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false); d.closeSubpath()
                ctx.stroke(d, with: .color(.white), style: StrokeStyle(lineWidth: 4.5 * k))
                var g = Path(); g.move(to: P(50, 38)); g.addLine(to: P(50, 72)); g.move(to: P(30, 46)); g.addLine(to: P(50, 72)); g.addLine(to: P(70, 46)); g.move(to: P(22, 60)); g.addLine(to: P(78, 60))
                ctx.stroke(g, with: .color(.white.opacity(0.8)), style: StrokeStyle(lineWidth: 2.5 * k))
            case "dune":
                var d = Path(); d.move(to: P(10, 70)); d.addQuadCurve(to: P(50, 66), control: P(30, 44)); d.addQuadCurve(to: P(90, 70), control: P(70, 38))
                ctx.stroke(d, with: .color(.white), style: w)
                ctx.fill(Path(ellipseIn: CGRect(x: 57 * k, y: 23 * k, width: 18 * k, height: 18 * k)), with: .color(.white))
            case "lagoon":
                ctx.fill(Path(ellipseIn: CGRect(x: 40 * k, y: 40 * k, width: 20 * k, height: 20 * k)), with: .color(.white))
                ctx.stroke(Path(ellipseIn: CGRect(x: 28 * k, y: 28 * k, width: 44 * k, height: 44 * k)), with: .color(.white), lineWidth: 4 * k)
                ctx.stroke(Path(ellipseIn: CGRect(x: 16 * k, y: 16 * k, width: 68 * k, height: 68 * k)), with: .color(.white.opacity(0.6)), lineWidth: 2.5 * k)
            default:
                var sun = Path(); sun.addArc(center: P(50, 62), radius: 30 * k, startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false); sun.closeSubpath()
                ctx.fill(sun, with: .color(.white))
                ctx.fill(Path(CGRect(x: 18 * k, y: 48 * k, width: 64 * k, height: 3.5 * k)), with: .color(stage.color2))
                ctx.fill(Path(CGRect(x: 18 * k, y: 55 * k, width: 64 * k, height: 3.5 * k)), with: .color(stage.color2))
                var l = Path(); l.move(to: P(14, 72)); l.addLine(to: P(86, 72)); l.move(to: P(26, 80)); l.addLine(to: P(74, 80))
                ctx.stroke(l, with: .color(.white.opacity(0.7)), style: StrokeStyle(lineWidth: 3 * k, lineCap: .round))
            }
        }
        .frame(width: size, height: size)
        .background(LinearGradient(colors: [stage.color, stage.color2], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: size * 0.28, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: size * 0.28, style: .continuous).stroke(.white.opacity(0.35), lineWidth: 1))
    }
}
