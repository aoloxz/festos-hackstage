import SwiftUI

enum Theme {
    static let ink = Color(hex: "#08050F")
    static let night = Color(hex: "#130C1F")
    static let night2 = Color(hex: "#1C132B")
    static let line = Color(hex: "#C4A8FF").opacity(0.12)
    static let text = Color(hex: "#F5F5F7")
    static let mute = Color(hex: "#8E8E93")
    // Identitatea VYRA (powered by FestOS): lime pe mov închis. „violet” = mov pentru selecții, „lime” = accentul principal.
    static let violet = Color(hex: "#7B2CF5")
    static let lime = Color(hex: "#D6FF54")
    static let magenta = Color(hex: "#FF375F")
    static let amber = Color(hex: "#FF9F0A")
    static let sky = Color(hex: "#64D2FF")
    static let danger = Color(hex: "#FF453A")
    static let ok = Color(hex: "#30D158")
    static let grad = LinearGradient(colors: [Color(hex: "#3A1670"), Color(hex: "#1C132B")], startPoint: .topLeading, endPoint: .bottomTrailing)

    static func display(_ size: CGFloat, _ weight: Font.Weight = .heavy) -> Font {
        .system(size: size, weight: weight == .bold ? .semibold : .bold)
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
            .foregroundStyle(ghost ? Color.white : Color(hex: "#0B0612"))
            .padding(.horizontal, small ? 14 : 20)
            .frame(height: small ? 38 : 50)
            .frame(maxWidth: small ? nil : .infinity)
            .background {
                if ghost { Capsule().fill(.white.opacity(0.07)).overlay(Capsule().stroke(Theme.line)) }
                else { Capsule().fill(Theme.lime).shadow(color: Theme.lime.opacity(0.35), radius: 16, y: 6) }
            }
            .scaleEffect(c.isPressed ? 0.97 : 1).opacity(c.isPressed ? 0.85 : 1)
            .animation(.spring(duration: 0.3, bounce: 0.2), value: c.isPressed)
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
                Capsule().fill(Theme.lime).frame(width: g.size.width * value)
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
            Text(title).font(Theme.display(21)).tracking(-0.4)
            Spacer()
            if let action { Button(action) { onTap?() }.font(.system(size: 14)).foregroundStyle(Theme.mute) }
        }
    }
}
