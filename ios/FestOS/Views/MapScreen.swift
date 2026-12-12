import SwiftUI

struct MapScreen: View {
    @Environment(FestStore.self) private var store
    @Environment(Nav.self) private var nav
    @State private var mode3D = false
    @State private var route: [CGPoint] = []
    @State private var routeColor: Color = .white
    @State private var layers: Set<String> = ["queues", "water", "food", "services", "friends", "hunt"]
    private let layerUI: [(String, String, Color)] = [("queues", "Cozi live", Theme.amber), ("heat", "CrowdPulse", Theme.magenta), ("water", "Apă", Theme.sky), ("food", "Mâncare & bar", Color(hex: "#F472B6")), ("friends", "Prieteni", Color(hex: "#4ADE80")), ("services", "Servicii", Color(hex: "#A3A3C2")), ("hunt", "Comoara", Color(hex: "#FDE047"))]

    var body: some View {
        @Bindable var nav = nav
        ZStack(alignment: .top) {
            if mode3D {
                Map3DView { nav.stageSheet = $0 }.ignoresSafeArea().transition(.opacity)
            } else {
                FestivalMap2D(routePath: $route, routeColor: $routeColor, focus: $nav.focus, layers: layers,
                              onStage: { nav.stageSheet = $0 }, onPOI: { nav.poiSheet = $0 })
                    .ignoresSafeArea().transition(.opacity)
            }
            VStack(spacing: 10) {
                HStack {
                    Image("OSMark").resizable().scaledToFit().frame(height: 18)
                    Text(FestData.festivalName).font(Theme.display(17))
                    Spacer()
                    Picker("Mod hartă", selection: $mode3D.animation(.smooth)) { Text("2D").tag(false); Text("3D").tag(true) }
                        .pickerStyle(.segmented).frame(width: 110)
                }
                ScrollView(.horizontal) {
                    HStack(spacing: 8) {
                        ForEach(layerUI, id: \.0) { item in
                            let (k, l, c) = item
                            Button {
                                withAnimation(.snappy) { if layers.contains(k) { layers.remove(k) } else { layers.insert(k) } }
                            } label: {
                                HStack(spacing: 6) { Circle().fill(c).frame(width: 8, height: 8); Text(l) }
                                    .font(.system(size: 13, weight: .semibold)).padding(.horizontal, 12).frame(height: 32)
                                    .foregroundStyle(layers.contains(k) ? .white : Theme.mute)
                                    .background(layers.contains(k) ? AnyShapeStyle(Theme.violet.opacity(0.4)) : AnyShapeStyle(.ultraThinMaterial), in: Capsule())
                                    .overlay(Capsule().stroke(Theme.line))
                            }.buttonStyle(.plain)
                        }
                    }
                }.scrollIndicators(.hidden)
            }
            .padding(.horizontal, 14).padding(.bottom, 14)
            .background(LinearGradient(colors: [Theme.ink.opacity(0.95), Theme.ink.opacity(0)], startPoint: .top, endPoint: .bottom).ignoresSafeArea())

            VStack {
                Spacer()
                HStack {
                    Spacer()
                    Button {
                        store.location.request()
                        nav.focus = store.mePoint
                    } label: {
                        Image(systemName: store.usingGPS ? "location.fill" : "location").font(.system(size: 18, weight: .semibold))
                            .frame(width: 46, height: 46).background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }.padding(.trailing, 14)
                }
                rail
            }
            .padding(.bottom, 92)
        }
        .onAppear { applyRoute() }
        .onChange(of: nav.routeTo) { _, _ in applyRoute() }
    }

    private func applyRoute() {
        guard let to = nav.routeTo else { return }
        mode3D = false
        let r = store.route(from: store.mePoint, to: to)
        routeColor = nav.routeColor
        withAnimation { route = r.points }
        store.show("Ruta e pe hartă", "\(r.minutes) min · \(r.meters) m pe aleile cele mai libere")
        nav.routeTo = nil
    }

    private var rail: some View {
        let _ = store.tick
        return ScrollView(.horizontal) {
            HStack(spacing: 10) {
                ForEach(FestData.stages) { s in
                    let slot = store.playing(s.id)
                    Button { nav.stageSheet = s } label: {
                        HStack(spacing: 10) {
                            ZStack(alignment: .bottomTrailing) {
                                if let slot { PortraitView(artist: store.artist(slot.artist)).frame(width: 54, height: 54).clipShape(RoundedRectangle(cornerRadius: 16)) }
                                else { StageLogo(stage: s, size: 54) }
                                StageLogo(stage: s, size: 22).offset(x: 4, y: 4)
                            }
                            VStack(alignment: .leading, spacing: 3) {
                                Text(slot.map { store.artist($0.artist).name } ?? s.name).font(Theme.display(15)).lineLimit(1)
                                Text(slot.map { "\(s.name) · până la \(FestStore.fmt($0.end))" } ?? "Urmează \(store.upNext(s.id).map { store.artist($0.artist).name } ?? "—")")
                                    .font(.system(size: 12)).foregroundStyle(Theme.mute).lineLimit(1)
                                ProgressLine(value: slot.map { store.progress($0) } ?? 0).padding(.top, 3)
                            }
                        }
                        .padding(10).frame(width: 250)
                        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(Theme.line))
                    }.buttonStyle(.plain)
                }
            }.scrollTargetLayout()
        }
        .scrollTargetBehavior(.viewAligned).contentMargins(.horizontal, 14).scrollIndicators(.hidden)
    }
}

// MARK: - Sheet scenă
struct StageSheet: View {
    @Environment(FestStore.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.dismiss) private var dismiss
    let stage: Stage
    @State private var appear = false
    var body: some View {
        let slot = store.playing(stage.id), nx = store.upNext(stage.id)
        let a = (slot ?? nx).map { store.artist($0.artist) }
        let r = store.route(from: store.mePoint, to: stage.point)
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                ZStack(alignment: .bottomLeading) {
                    if let a { PortraitView(artist: a).frame(height: 230).frame(maxWidth: .infinity).clipped() }
                    LinearGradient(colors: [.clear, Theme.ink.opacity(0.96)], startPoint: .top, endPoint: .bottom)
                    HStack(spacing: 10) {
                        StageLogo(stage: stage, size: 40)
                        VStack(alignment: .leading) { Text(stage.name).font(Theme.display(15)); Text(stage.kind).font(.system(size: 12)).foregroundStyle(Theme.mute) }
                    }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).padding(14)
                    VStack(alignment: .leading, spacing: 8) {
                        if let slot { LivePill(text: "LIVE acum · până la \(FestStore.fmt(slot.end))") } else { Pill(text: "Urmează la \(nx.map { FestStore.fmt($0.start) } ?? "—")") }
                        Text(a?.name ?? "Pauză").font(Theme.display(30))
                        if let slot { ProgressLine(value: store.progress(slot)) }
                    }.padding(16)
                }
                .frame(height: 230)
                .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
                .scaleEffect(appear ? 1 : 0.96).opacity(appear ? 1 : 0)

                HStack(spacing: 8) {
                    stat("\(Int(store.crowd(stage.id) * 100))%", "aglomerare")
                    stat(String(format: "%.1fk", Double(store.people(stage.id)) / 1000), "oameni acum")
                    stat("\(r.minutes) min", "\(r.meters) m de tine")
                }
                HStack {
                    Button { dismiss(); nav.go(to: stage.point, color: stage.color) } label: { Label("Navighează", systemImage: "figure.walk") }.buttonStyle(GradButtonStyle())
                    if let a { Button("Profil artist") { dismiss(); DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { nav.artistSheet = a } }.buttonStyle(GradButtonStyle(ghost: true)) }
                }
                Text("Mai târziu pe \(stage.name)").font(Theme.display(16)).padding(.top, 6)
                ForEach(FestData.schedule.filter { $0.stage == stage.id && $0.end > store.now && $0.id != slot?.id }.prefix(4)) { s in
                    let ar = store.artist(s.artist)
                    HStack(spacing: 12) {
                        PortraitView(artist: ar).frame(width: 44, height: 44).clipShape(RoundedRectangle(cornerRadius: 12))
                        VStack(alignment: .leading) { Text(ar.name).font(Theme.display(15, .bold)); Text("\(FestStore.fmt(s.start)) – \(FestStore.fmt(s.end)) · \(ar.genre)").font(.system(size: 13)).foregroundStyle(Theme.mute) }
                        Spacer()
                    }
                }
            }.padding(18)
        }
        .onAppear { withAnimation(.spring(duration: 0.55, bounce: 0.3)) { appear = true } }
    }
}

func stat(_ v: String, _ l: String) -> some View {
    VStack(alignment: .leading, spacing: 2) {
        Text(v).font(Theme.display(18)).monospacedDigit()
        Text(l).font(.system(size: 12)).foregroundStyle(Theme.mute)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 12).padding(.vertical, 10)
    .background(.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
}

// MARK: - Sheet punct de interes (Festival Waze)
struct POISheet: View {
    @Environment(FestStore.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.dismiss) private var dismiss
    let poi: POI
    var body: some View {
        let q = store.queue(poi), r = store.route(from: store.mePoint, to: poi.point)
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Image(systemName: poi.type.symbol).font(.system(size: 22)).foregroundStyle(poi.type.color).frame(width: 54, height: 54).background(.white.opacity(0.06), in: Circle())
                VStack(alignment: .leading) { Text(poi.type.label).font(.system(size: 13)).foregroundStyle(Theme.mute); Text(poi.name).font(Theme.display(21)) }
            }
            HStack(spacing: 8) {
                if let q { stat("\(q.min) min", "coadă \(q.up ? "↑ crește" : "↓ scade")") } else { stat(poi.type == .water ? "Gratuit" : "Deschis", "non-stop") }
                stat("\(r.minutes) min", "de mers")
                stat("\(r.minutes + (q?.min ?? 0)) min", "total estimat")
            }
            if q != nil {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Cât e coada acum?").font(Theme.display(15))
                    Text("Raportările voastre corectează estimarea pentru toată lumea, ca în Waze.").font(.system(size: 13)).foregroundStyle(Theme.mute)
                    HStack { ForEach([(3.0, "Mică"), (10.0, "Medie"), (22.0, "Mare")], id: \.1) { item in let (m, l) = item; Button(l) { store.report(poi, minutes: m); store.show("Mulțumim!", "Raportul tău a actualizat coada pentru toți."); dismiss() }.buttonStyle(GradButtonStyle(ghost: true, small: true)) } }
                }.card()
            }
            Button { dismiss(); nav.go(to: poi.point, color: poi.type.color) } label: { Label("Navighează", systemImage: "figure.walk") }.buttonStyle(GradButtonStyle())
            Spacer()
        }.padding(18).padding(.top, 10)
    }
}

// MARK: - Sheet artist
struct ArtistSheet: View {
    @Environment(FestStore.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.dismiss) private var dismiss
    let artist: Artist
    var body: some View {
        let st = store.stage(artist.stage)
        let slot = FestData.schedule.first { $0.artist == artist.id }!
        let fav = store.saved.favorites.contains(artist.id)
        let card = store.saved.cards.first { $0.artist == artist.id }
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                ZStack(alignment: .bottomLeading) {
                    PortraitView(artist: artist).frame(height: 300).frame(maxWidth: .infinity).clipped()
                    LinearGradient(colors: [.clear, Theme.ink.opacity(0.96)], startPoint: .center, endPoint: .bottom)
                    VStack(alignment: .leading, spacing: 8) { Pill(text: "\(artist.genre) · \(artist.origin)"); Text(artist.name).font(Theme.display(34)) }.padding(16)
                }.frame(height: 300).clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
                HStack(spacing: 8) { stat(FestStore.fmt(slot.start), "început"); stat("\(Int(slot.end - slot.start)) min", "durată set"); stat(card?.rarity.label ?? "—", "cartonaș") }
                Text("Artist fictiv pentru demo. Aici apar bio-ul, piesele de top și linkurile de streaming.").font(.system(size: 14)).foregroundStyle(Theme.mute)
                HStack {
                    Button { if fav { store.saved.favorites.removeAll { $0 == artist.id } } else { store.saved.favorites.append(artist.id) } } label: { Label { Text(fav ? "În plan" : "Adaugă în plan") } icon: { Image(systemName: fav ? "star.fill" : "star").foregroundStyle(fav ? Color(hex: "#FFC83D") : .white).symbolEffect(.bounce, value: fav) } }.buttonStyle(GradButtonStyle(ghost: true))
                    Button { dismiss(); nav.go(to: st.point, color: st.color) } label: { Label("Spre \(st.name)", systemImage: "figure.walk") }.buttonStyle(GradButtonStyle())
                }
            }.padding(18)
        }
    }
}
