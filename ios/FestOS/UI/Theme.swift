import SwiftUI

enum Theme {
    static let ink = Color(hex: "#07051A")
    static let night = Color(hex: "#110C30")
    static let night2 = Color(hex: "#1A1444")
    static let line = Color(hex: "#C4B5FD").opacity(0.14)
    static let text = Color(hex: "#F4F1FF")
    static let mute = Color(hex: "#A9A3CC")
    static let violet = Color(hex: "#6D28F5")
    static let magenta = Color(hex: "#E22BD0")
    static let amber = Color(hex: "#FFB547")
    static let sky = Color(hex: "#38BDF8")
    static let danger = Color(hex: "#FF3B5C")
    static let ok = Color(hex: "#3BF2A5")
    static let grad = LinearGradient(colors: [Color(hex: "#5B21F5"), Color(hex: "#8E24E8"), Color(hex: "#E22BD0")], startPoint: .topLeading, endPoint: .bottomTrailing)

    static func display(_ size: CGFloat, _ weight: Font.Weight = .heavy) -> Font {
        .custom(weight == .bold ? "Montserrat-Bold" : "Montserrat-ExtraBold", size: size)
    }
    static func queueColor(_ m: Int) -> Color { m <= 5 ? ok : m <= 12 ? amber : danger }
}

struct CardBG: ViewModifier {
    var radius: CGFloat = 18
    func body(content: Content) -> some View {
        content.padding(16)
            .background(Theme.night, in: RoundedRectangle(cornerRadius: radius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: radius, style: .continuous).stroke(Theme.line))
    }
}
extension View { func card(_ r: CGFloat = 18) -> some View { modifier(CardBG(radius: r)) } }

struct GradButtonStyle: ButtonStyle {
    var ghost = false
    var small = false
    func makeBody(configuration c: Configuration) -> some View {
        c.label
            .font(Theme.display(small ? 13 : 15, .bold))
            .foregroundStyle(.white)
            .padding(.horizontal, small ? 14 : 20)
            .frame(height: small ? 38 : 50)
            .frame(maxWidth: small ? nil : .infinity)
            .background {
                if ghost { Capsule().fill(.white.opacity(0.07)).overlay(Capsule().stroke(Theme.line)) }
                else { Capsule().fill(Theme.grad).shadow(color: Theme.violet.opacity(0.5), radius: 14, y: 8) }
            }
            .scaleEffect(c.isPressed ? 0.96 : 1)
            .animation(.spring(duration: 0.25, bounce: 0.4), value: c.isPressed)
    }
}

struct LivePill: View {
    var text = "LIVE"
    @State private var on = false
    var body: some View {
        HStack(spacing: 6) {
            Circle().fill(Theme.magenta).frame(width: 6, height: 6).opacity(on ? 0.3 : 1)
                .shadow(color: Theme.magenta, radius: 4)
            Text(text).font(.system(size: 12, weight: .semibold))
        }
        .padding(.horizontal, 10).padding(.vertical, 5)
        .background(Theme.magenta.opacity(0.22), in: Capsule())
        .onAppear { withAnimation(.easeInOut(duration: 0.7).repeatForever()) { on = true } }
    }
}

struct Pill: View {
    let text: String
    var color: Color = .white
    var body: some View {
        Text(text).font(.system(size: 12, weight: .semibold)).foregroundStyle(color)
            .padding(.horizontal, 10).padding(.vertical, 5)
            .background(.white.opacity(0.07), in: Capsule())
    }
}

struct ProgressLine: View {
    let value: Double
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(.white.opacity(0.12))
                Capsule().fill(Theme.grad).frame(width: g.size.width * value)
            }
        }.frame(height: 4)
    }
}

struct SectionHead: View {
    let title: String
    var action: String? = nil
    var onTap: (() -> Void)? = nil
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(Theme.display(21))
            Spacer()
            if let action { Button(action) { onTap?() }.font(.system(size: 14)).foregroundStyle(Theme.mute) }
        }
    }
}
