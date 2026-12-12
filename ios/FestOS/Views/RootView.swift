import SwiftUI

enum Tab: String, CaseIterable { case home, lineup, map, squad, play
    var label: String { switch self { case .home: "Acasă"; case .lineup: "Line-up"; case .map: "Hartă"; case .squad: "Squad"; case .play: "Joacă" } }
    var symbol: String { switch self { case .home: "house"; case .lineup: "music.note.list"; case .map: "map"; case .squad: "person.3"; case .play: "trophy" } }
}

/// Navigare între tab-uri + rute cerute din alte ecrane.
@MainActor @Observable final class Nav {
    var tab: Tab = .home
    var routeTo: CGPoint?
    var routeColor: Color = .white
    var focus: CGPoint?
    var stageSheet: Stage?
    var poiSheet: POI?
    var artistSheet: Artist?
    func go(to p: CGPoint, color: Color = .white) { routeTo = p; routeColor = color; withAnimation(.snappy) { tab = .map } }
}

struct RootView: View {
    @Environment(FestStore.self) private var store
    @State private var nav = Nav()
    @Namespace private var ns

    var body: some View {
        ZStack(alignment: .bottom) {
            Theme.ink.ignoresSafeArea()
            Group {
                switch nav.tab {
                case .home: HomeView()
                case .lineup: LineupView()
                case .map: MapScreen()
                case .squad: SquadView()
                case .play: PlayView()
                }
            }
            .transition(.opacity.combined(with: .scale(scale: 0.99)))
            tabBar
            if let t = store.toast {
                ToastView(toast: t).frame(maxHeight: .infinity, alignment: .top).padding(.top, 4)
                    .transition(.move(edge: .top).combined(with: .opacity)).zIndex(10)
                    .onTapGesture { withAnimation { store.toast = nil } }
            }
        }
        .sheet(item: $nav.stageSheet) { StageSheet(stage: $0).presentationDetents([.medium, .large]).presentationDragIndicator(.visible).presentationBackground(Color(hex: "#120D34")) }
        .sheet(item: $nav.poiSheet) { POISheet(poi: $0).presentationDetents([.medium]).presentationDragIndicator(.visible).presentationBackground(Color(hex: "#120D34")) }
        .sheet(item: $nav.artistSheet) { ArtistSheet(artist: $0).presentationDetents([.large]).presentationDragIndicator(.visible).presentationBackground(Color(hex: "#120D34")) }
        .fullScreenCover(isPresented: .constant(!store.saved.onboarded)) { OnboardingView() }
        .task {
            try? await Task.sleep(for: .seconds(60))
            store.heatCheck()
        }
        .environment(nav)
    }

    private var tabBar: some View {
        HStack(spacing: 0) {
            ForEach(Tab.allCases, id: \.self) { t in
                Button {
                    withAnimation(.spring(duration: 0.45, bounce: 0.35)) { nav.tab = t }
                } label: {
                    VStack(spacing: 4) {
                        Image(systemName: nav.tab == t && t != .lineup ? t.symbol + ".fill" : t.symbol).font(.system(size: 19, weight: .semibold))
                        Text(t.label).font(Theme.display(11, .bold))
                    }
                    .foregroundStyle(nav.tab == t ? .white : Theme.mute)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background {
                        if nav.tab == t {
                            RoundedRectangle(cornerRadius: 22, style: .continuous)
                                .fill(LinearGradient(colors: [Color(hex: "#5B21F5").opacity(0.6), Theme.magenta.opacity(0.45)], startPoint: .topLeading, endPoint: .bottomTrailing))
                                .matchedGeometryEffect(id: "tab", in: ns)
                        }
                    }
                }
                .sensoryFeedback(.selection, trigger: nav.tab)
            }
        }
        .padding(8)
        .frame(height: 72)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 30, style: .continuous).stroke(Theme.line))
        .padding(.horizontal, 12)
        .padding(.bottom, 4)
    }
}

struct ToastView: View {
    let toast: FestStore.Toast
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image("OSMark").resizable().scaledToFit().frame(width: 28, height: 28)
            VStack(alignment: .leading, spacing: 2) {
                Text(toast.title).font(Theme.display(14, .bold))
                Text(toast.body).font(.system(size: 13)).foregroundStyle(Color(hex: "#d7d0ff"))
            }
            Spacer(minLength: 0)
        }
        .padding(14)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(toast.urgent ? Theme.danger : Theme.line))
        .padding(.horizontal, 12)
        .sensoryFeedback(toast.urgent ? .warning : .success, trigger: toast.id)
    }
}

/// Bara de sus comună: logo + ceasul festivalului.
struct TopBar: View {
    @Environment(FestStore.self) private var store
    var sos: (() -> Void)? = nil
    var body: some View {
        let _ = store.tick
        HStack {
            Image("LogoDark").resizable().scaledToFit().frame(height: 22)
            Spacer()
            if let sos {
                Button(action: sos) { Label("SOS", systemImage: "exclamationmark.triangle.fill").font(Theme.display(13, .bold)) }
                    .foregroundStyle(Color(hex: "#FF7B92")).padding(.horizontal, 12).padding(.vertical, 8)
                    .background(Theme.danger.opacity(0.14), in: Capsule()).overlay(Capsule().stroke(Theme.danger.opacity(0.35)))
            }
            HStack(spacing: 7) {
                Circle().fill(Theme.ok).frame(width: 7, height: 7).shadow(color: Theme.ok, radius: 4)
                Text(FestStore.fmt(store.now)).font(Theme.display(13, .bold)).monospacedDigit()
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .background(Theme.night2, in: Capsule()).overlay(Capsule().stroke(Theme.line))
        }
    }
}
