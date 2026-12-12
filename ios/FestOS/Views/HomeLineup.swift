import SwiftUI

struct HomeView: View {
    @Environment(FestStore.self) private var store
    @Environment(Nav.self) private var nav
    @State private var showPulse = false

    var body: some View {
        let _ = store.tick
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                TopBar(sos: { nav.tab = .squad })
                VStack(alignment: .leading, spacing: 6) {
                    Text("Bună seara la\n\(FestData.festivalName).").font(Theme.display(30))
                    Text("\(FestData.dates) · ziua 2 din 4").foregroundStyle(Theme.mute)
                }
                nowPlaying
                safety
                queues
                plan
                Button { showPulse = true } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Image(systemName: "waveform.path.ecg").font(.system(size: 30)).foregroundStyle(Theme.magenta).frame(maxWidth: .infinity, alignment: .trailing)
                        Text("CrowdPulse").font(Theme.display(18))
                        Text("Ce gen muzical preferă publicul, live, din prezența pe scene. Pentru organizatori și line-up-ul de anul viitor.").font(.system(size: 13)).foregroundStyle(Theme.mute).multilineTextAlignment(.leading)
                    }.card(24)
                }.buttonStyle(.plain)
            }
            .padding(.horizontal, 18).padding(.bottom, 110)
        }
        .scrollIndicators(.hidden)
        .sheet(isPresented: $showPulse) { NavigationStack { CrowdPulseView() }.presentationBackground(Theme.ink) }
    }

    private var nowPlaying: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHead(title: "Acum pe scene", action: "Vezi pe hartă") { nav.tab = .map }
            ScrollView(.horizontal) {
                HStack(spacing: 12) {
                    ForEach(FestData.stages) { s in
                        if let slot = store.playing(s.id) {
                            let a = store.artist(slot.artist)
                            Button { nav.stageSheet = s } label: {
                                ZStack(alignment: .bottomLeading) {
                                    PortraitView(artist: a).frame(width: 270, height: 216).clipped()
                                    LinearGradient(colors: [.clear, Theme.ink.opacity(0.95)], startPoint: .center, endPoint: .bottom)
                                    HStack(spacing: 8) { StageLogo(stage: s, size: 26); Text(s.name).font(Theme.display(12, .bold)) }
                                        .padding(4).padding(.trailing, 6).background(.ultraThinMaterial, in: Capsule())
                                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).padding(12)
                                    VStack(alignment: .leading, spacing: 8) {
                                        LivePill(text: "LIVE · \(FestStore.fmt(slot.start))–\(FestStore.fmt(slot.end))")
                                        Text(a.name).font(Theme.display(22))
                                        ProgressLine(value: store.progress(slot))
                                    }.padding(14)
                                }
                                .frame(width: 270, height: 216)
                                .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
                                .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).stroke(Theme.line))
                            }
                            .buttonStyle(.plain)
                            .scrollTransition { c, p in c.scaleEffect(p.isIdentity ? 1 : 0.94).opacity(p.isIdentity ? 1 : 0.7) }
                        }
                    }
                }.scrollTargetLayout()
            }
            .scrollTargetBehavior(.viewAligned)
            .scrollIndicators(.hidden)
            .contentMargins(.horizontal, 18).padding(.horizontal, -18)
        }
    }

    private var safety: some View {
        let (w, r) = store.nearest(.water)
        let since = store.saved.lastWater.map { Int(Date.now.timeIntervalSince($0) / 60) }
        return VStack(alignment: .leading, spacing: 12) {
            Text("Siguranță · hidratare").font(.system(size: 13)).foregroundStyle(Theme.mute)
            HStack(spacing: 12) {
                Text("\(store.temperature)°C").font(Theme.display(34))
                VStack(alignment: .leading) {
                    Text(since == nil ? "Nu ai înregistrat apă azi." : "Ultima apă acum \(since!) min.").font(.system(size: 14))
                    Text("Apă gratuită: \(w.name), \(r.minutes) min pe jos").font(.system(size: 13)).foregroundStyle(Theme.mute)
                }
            }
            HStack {
                Button { nav.go(to: w.point, color: POIType.water.color) } label: { Label("Du-mă la apă", systemImage: "figure.walk") }.buttonStyle(GradButtonStyle(small: true))
                Button { store.saved.lastWater = .now; store.show("Notat", "Îți amintim din nou peste 2 ore dacă e cald.") } label: { Label("Am băut apă", systemImage: "drop") }.buttonStyle(GradButtonStyle(ghost: true, small: true))
            }
        }
        .padding(16)
        .background(LinearGradient(colors: [.white.opacity(0.08), .white.opacity(0.03)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.sky.opacity(0.35)))
    }

    private var queues: some View {
        let list = FestData.pois.compactMap { p -> (POI, Int, Bool)? in guard p.type != .gate, let q = store.queue(p) else { return nil }; return (p, q.min, q.up) }.sorted { $0.1 < $1.1 }.prefix(3)
        return VStack(alignment: .leading, spacing: 12) {
            SectionHead(title: "Cele mai scurte cozi", action: "Festival Waze") { nav.tab = .map }
            VStack(spacing: 0) {
                ForEach(Array(list), id: \.0.id) { item in
                    let (p, m, up) = item
                    Button { nav.poiSheet = p } label: {
                        HStack(spacing: 12) {
                            Image(systemName: p.type.symbol).foregroundStyle(p.type.color).frame(width: 44, height: 44).background(.white.opacity(0.06), in: Circle())
                            VStack(alignment: .leading) {
                                Text(p.name).font(Theme.display(15, .bold))
                                Text("\(store.route(from: store.mePoint, to: p.point).minutes) min de mers · \(up ? "crește" : "scade")").font(.system(size: 13)).foregroundStyle(Theme.mute)
                            }
                            Spacer()
                            Text("\(m)′").font(Theme.display(18)).foregroundStyle(Theme.queueColor(m)).contentTransition(.numericText())
                        }.padding(.vertical, 10)
                    }.buttonStyle(.plain)
                    if p.id != list.last?.0.id { Divider().overlay(Theme.line) }
                }
            }.card()
        }
    }

    private var plan: some View {
        let next = FestData.schedule.filter { store.saved.favorites.contains($0.artist) && $0.end > store.now }.prefix(3)
        return VStack(alignment: .leading, spacing: 12) {
            SectionHead(title: "Planul meu", action: "Line-up") { nav.tab = .lineup }
            VStack(spacing: 0) {
                if next.isEmpty { Text("Adaugă artiști la favorite din Line-up și îi vezi aici.").foregroundStyle(Theme.mute) }
                ForEach(Array(next)) { s in
                    let a = store.artist(s.artist)
                    Button { nav.artistSheet = a } label: {
                        HStack(spacing: 12) {
                            PortraitView(artist: a).frame(width: 44, height: 44).clipShape(RoundedRectangle(cornerRadius: 12))
                            VStack(alignment: .leading) { Text(a.name).font(Theme.display(15, .bold)); Text("\(store.stage(s.stage).name) · \(FestStore.fmt(s.start))").font(.system(size: 13)).foregroundStyle(Theme.mute) }
                            Spacer()
                            if s.start <= store.now { LivePill() } else { Pill(text: "în \(Int(s.start - store.now)) min") }
                        }.padding(.vertical, 8)
                    }.buttonStyle(.plain)
                }
            }.card()
        }
    }
}

struct LineupView: View {
    @Environment(FestStore.self) private var store
    @Environment(Nav.self) private var nav
    @State private var filter = "all"
    var body: some View {
        let _ = store.tick
        let list = FestData.schedule.filter { filter == "all" || (filter == "fav" ? store.saved.favorites.contains($0.artist) : $0.stage == filter) }
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0, pinnedViews: [.sectionHeaders]) {
                TopBar().padding(.bottom, 18)
                Text("Line-up").font(Theme.display(30))
                Text("Vineri, 9 iulie · \(FestData.schedule.count) seturi pe \(FestData.stages.count) scene").foregroundStyle(Theme.mute).padding(.top, 4)
                Section {
                    ForEach(list) { s in row(s) }
                } header: {
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) {
                            chip("all", "Toate", nil)
                            chip("fav", "★ Favoriți", nil)
                            ForEach(FestData.stages) { chip($0.id, $0.name, $0.color) }
                        }.padding(.vertical, 10)
                    }.scrollIndicators(.hidden).background(Theme.ink)
                }
            }
            .padding(.horizontal, 18).padding(.bottom, 110)
        }
    }
    private func chip(_ id: String, _ label: String, _ c: Color?) -> some View {
        Button { withAnimation(.snappy) { filter = id } } label: {
            HStack(spacing: 6) { if let c { Circle().fill(c).frame(width: 8, height: 8) }; Text(label) }
                .font(.system(size: 13, weight: .semibold)).padding(.horizontal, 13).frame(height: 34)
                .foregroundStyle(filter == id ? .white : Theme.mute)
                .background(filter == id ? Theme.violet.opacity(0.35) : Theme.night, in: Capsule())
                .overlay(Capsule().stroke(filter == id ? Color(hex: "#c48cff").opacity(0.6) : Theme.line))
        }.buttonStyle(.plain)
    }
    private func row(_ s: Slot) -> some View {
        let a = store.artist(s.artist), st = store.stage(s.stage)
        let live = s.start <= store.now && s.end > store.now, past = s.end <= store.now
        let fav = store.saved.favorites.contains(a.id)
        return HStack(spacing: 12) {
            Text(FestStore.fmt(s.start)).font(Theme.display(14, .bold)).monospacedDigit().frame(width: 48, alignment: .leading)
            Button { nav.artistSheet = a } label: {
                HStack(spacing: 12) {
                    PortraitView(artist: a).frame(width: 44, height: 44).clipShape(RoundedRectangle(cornerRadius: 12))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(a.name).font(Theme.display(15, .bold))
                        HStack(spacing: 6) { StageLogo(stage: st, size: 16); Text("\(st.name) · \(a.genre)") }.font(.system(size: 13)).foregroundStyle(Theme.mute)
                    }
                    Spacer()
                }
            }.buttonStyle(.plain)
            if live { LivePill() }
            Button {
                if fav { store.saved.favorites.removeAll { $0 == a.id } } else { store.saved.favorites.append(a.id) }
            } label: { Image(systemName: fav ? "star.fill" : "star").foregroundStyle(fav ? Color(hex: "#FFC83D") : Theme.mute).font(.system(size: 20)) }
                .sensoryFeedback(.impact(weight: .light), trigger: fav)
        }
        .padding(.vertical, 10)
        .opacity(past ? 0.45 : 1)
        .overlay(alignment: .bottom) { Divider().overlay(Theme.line) }
    }
}
