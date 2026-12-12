import SwiftUI
import PhotosUI
import CoreLocation

struct PlayView: View {
    @Environment(FestStore.self) private var store
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    TopBar()
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Joacă").font(Theme.display(30))
                        Text("Puncte, premii și amintiri din festival").foregroundStyle(Theme.mute)
                    }
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible())], spacing: 12) {
                        tile("Liga Line-up", "Primul 11 de artiști. \(store.leaguePoints) puncte.", "star.fill", Color(hex: "#a78bfa")) { LeagueView() }.gridCellColumns(2)
                        tile("Quiz", "Cât de bine îi știi?", "questionmark.bubble.fill", Theme.sky) { QuizView() }
                        tile("Fit Check", "Votează ținute. Top 3 câștigă.", "camera.fill", Theme.magenta) { FitCheckView() }
                        tile("Comori", "Ghicitori pe hartă, merch real.", "gift.fill", Color(hex: "#FDE047")) { HuntView() }
                        tile("Cartonașe", "\(store.saved.cards.count)/\(FestData.artists.count) colectate", "rectangle.stack.fill", Theme.amber) { CardsView() }
                        tile("After-movie", "Pozele tale, montate pe ritm.", "film.stack.fill", Color(hex: "#f0abfc")) { AfterMovieView() }.gridCellColumns(2)
                    }
                }
                .padding(.horizontal, 18).padding(.bottom, 110)
            }
            .toolbar(.hidden, for: .navigationBar)
            .background(Theme.ink)
        }
    }
    private func tile<D: View>(_ t: String, _ s: String, _ sym: String, _ c: Color, @ViewBuilder dest: () -> D) -> some View {
        NavigationLink { dest().background(Theme.ink).navigationBarTitleDisplayMode(.inline) } label: {
            VStack(alignment: .leading, spacing: 4) {
                Image(systemName: sym).font(.system(size: 30)).foregroundStyle(c).frame(maxWidth: .infinity, alignment: .trailing)
                Spacer(minLength: 20)
                Text(t).font(Theme.display(18))
                Text(s).font(.system(size: 13)).foregroundStyle(Theme.mute).multilineTextAlignment(.leading)
            }
            .frame(maxWidth: .infinity, minHeight: 130, alignment: .leading)
            .card(24)
        }.buttonStyle(.plain)
    }
}

// MARK: Liga Line-up
struct LeagueView: View {
    @Environment(FestStore.self) private var store
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Alege 11 artiști. Primești puncte după cât public adună la set; căpitanul ia dublu. Top 3 la final câștigă premii.").foregroundStyle(Theme.mute)
                VStack(spacing: 12) {
                    ForEach([[0], [1, 2, 3], [4, 5, 6, 7], [8, 9, 10]], id: \.self) { line in
                        HStack(spacing: 10) {
                            ForEach(line, id: \.self) { i in
                                let a = i < store.saved.picks.count ? store.artist(store.saved.picks[i]) : nil
                                VStack(spacing: 4) {
                                    if let a { PortraitView(artist: a, round: true).frame(width: 50, height: 50).overlay(Circle().stroke(Theme.magenta, lineWidth: 2)) }
                                    else { Circle().stroke(.white.opacity(0.25), style: StrokeStyle(lineWidth: 2, dash: [4])).frame(width: 50, height: 50).overlay(Image(systemName: "plus").foregroundStyle(Theme.mute)) }
                                    Text(a.map { $0.name + (store.saved.captain == $0.id ? " ©" : "") } ?? "Liber").font(.system(size: 10, weight: .semibold)).lineLimit(1)
                                }.frame(width: 64)
                            }
                        }
                    }
                }
                .padding(14).frame(maxWidth: .infinity)
                .background(RadialGradient(colors: [.white.opacity(0.10), Theme.night], center: .top, startRadius: 0, endRadius: 300), in: RoundedRectangle(cornerRadius: 24))
                HStack { VStack(alignment: .leading) { Text("Punctele tale").font(.system(size: 13)).foregroundStyle(Theme.mute); Text("\(store.leaguePoints)").font(Theme.display(34)).contentTransition(.numericText()) }; Spacer(); Pill(text: "\(store.saved.picks.count)/11 artiști") }.card()
                VStack(alignment: .leading, spacing: 8) {
                    Text("Predicția serii").font(Theme.display(16))
                    Text("Care headliner adună cel mai mare public? +15 puncte. Se decide la 02:00.").font(.system(size: 13)).foregroundStyle(Theme.mute)
                    ScrollView(.horizontal) { HStack { ForEach(FestData.artists.filter { $0.tier == .headliner }) { a in
                        Button(a.name) { store.saved.prediction = a.id }.font(.system(size: 13, weight: .semibold)).padding(.horizontal, 12).frame(height: 32)
                            .background(store.saved.prediction == a.id ? Theme.violet.opacity(0.5) : .white.opacity(0.06), in: Capsule())
                    } } }.scrollIndicators(.hidden)
                }.card()
                Text("Alege artiști").font(Theme.display(16))
                ForEach(FestData.artists) { a in
                    let on = store.saved.picks.contains(a.id)
                    HStack(spacing: 10) {
                        PortraitView(artist: a).frame(width: 40, height: 40).clipShape(RoundedRectangle(cornerRadius: 10))
                        VStack(alignment: .leading) { Text(a.name).font(Theme.display(14, .bold)); Text("\(store.stage(a.stage).name) · \(a.genre)").font(.system(size: 12)).foregroundStyle(Theme.mute) }
                        Spacer()
                        if on { Button("Căpitan") { store.saved.captain = a.id }.font(.system(size: 12, weight: .bold)).padding(.horizontal, 10).frame(height: 28).background(store.saved.captain == a.id ? Theme.magenta.opacity(0.5) : .white.opacity(0.06), in: Capsule()) }
                        Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.system(size: 24)).foregroundStyle(on ? Theme.magenta : Theme.mute)
                    }
                    .contentShape(Rectangle())
                    .onTapGesture {
                        if on { store.saved.picks.removeAll { $0 == a.id }; if store.saved.captain == a.id { store.saved.captain = store.saved.picks.first } }
                        else if store.saved.picks.count < 11 { store.saved.picks.append(a.id); if store.saved.captain == nil { store.saved.captain = a.id } }
                        else { store.show("Echipa e completă", "Scoate un artist ca să alegi altul.") }
                    }
                    .sensoryFeedback(.selection, trigger: on)
                }
            }.padding(18)
        }.navigationTitle("Liga Line-up")
    }
}

// MARK: Quiz
/// Întrebările quiz-ului: cele scrise de mână + cele generate din line-up. Fiecare rundă e alt set.
@MainActor enum QuizBank {
    static let length = 8
    static let seconds: Double = 12
    static let countries = ["RO": "România", "UK": "Marea Britanie", "SE": "Suedia", "US": "SUA", "FR": "Franța", "DE": "Germania", "NL": "Olanda", "IT": "Italia", "PL": "Polonia", "ES": "Spania", "BE": "Belgia", "HU": "Ungaria", "NG": "Nigeria", "PT": "Portugalia", "GR": "Grecia", "JP": "Japonia"]
    private static var recent = Set<String>()

    private static func country(_ code: String) -> String { countries[code] ?? code }
    private static func cap(_ s: String) -> String { s.prefix(1).uppercased() + s.dropFirst() }
    private static func unique(_ xs: [String]) -> [String] { var seen = Set<String>(); return xs.filter { seen.insert($0).inserted } }
    /// răspunsul corect + 3 greșite, în ordine aleatoare
    private static func mcq(_ q: String, _ right: String, _ wrong: [String]) -> QuizQ {
        let a = ([right] + unique(wrong).filter { $0 != right }.shuffled().prefix(3)).shuffled()
        return QuizQ(q: q, a: a, c: a.firstIndex(of: right) ?? 0)
    }
    static func pool() -> [QuizQ] {
        let artists = FestData.artists, stages = FestData.stages
        let genres = unique(artists.map { cap($0.genre) }), origins = unique(artists.map { country($0.origin) })
        var out = FestData.quiz
        for a in artists {
            if let st = stages.first(where: { $0.id == a.stage }) { out.append(mcq("Pe ce scenă cântă \(a.name)?", st.name, stages.map(\.name))) }
            out.append(mcq("Ce gen cântă \(a.name)?", cap(a.genre), genres))
            out.append(mcq("De unde e \(a.name)?", country(a.origin), origins))
        }
        for s in stages {
            let here = artists.filter { $0.stage == s.id }, away = artists.filter { $0.stage != s.id }
            if let head = here.first(where: { $0.tier == .headliner }) {
                out.append(mcq("Care artist e headliner pe \(s.name)?", head.name, artists.filter { !($0.stage == s.id && $0.tier == .headliner) }.map(\.name)))
            }
            if here.count >= 3, let odd = away.randomElement() { out.append(mcq("Cine NU cântă pe \(s.name)?", odd.name, here.map(\.name))) }
        }
        var seen = Set<String>()
        return out.filter { seen.insert($0.q).inserted }
    }
    /// o rundă nouă, evitând întrebările din runda trecută
    static func round() -> [QuizQ] {
        let p = pool().shuffled()
        let qs = Array((p.filter { !recent.contains($0.q) } + p.filter { recent.contains($0.q) }).prefix(length))
        recent = Set(qs.map(\.q))
        return qs
    }
}

struct QuizView: View {
    @Environment(FestStore.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.dismiss) private var dismiss
    @State private var qs: [QuizQ] = []
    @State private var i = 0
    @State private var score = 0
    @State private var picked: Int?
    @State private var timedOut = false
    @State private var finished = false
    @State private var start = Date.now
    @State private var round = 0
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if qs.isEmpty {
                EmptyView()
            } else if !finished && i < qs.count {
                let q = qs[i]
                HStack { Pill(text: "Întrebarea \(i + 1)/\(qs.count)"); Spacer(); Text("\(score) p").font(Theme.display(16)).contentTransition(.numericText()) }
                TimelineView(.animation(paused: picked != nil)) { tl in
                    let left = picked == nil ? max(0, 1 - tl.date.timeIntervalSince(start) / QuizBank.seconds) : 0
                    ProgressLine(value: left).onChange(of: left == 0) { _, z in if z && picked == nil { answer(-1, q) } }
                }
                Text(q.q).font(Theme.display(24)).padding(.vertical, 14).id("\(round)-\(i)").transition(.push(from: .trailing))
                ForEach(q.a.indices, id: \.self) { k in
                    Button { answer(k, q) } label: {
                        Text(q.a[k]).font(.system(size: 16, weight: .semibold)).frame(maxWidth: .infinity, alignment: .leading).padding(16)
                            .background(bg(k, q), in: RoundedRectangle(cornerRadius: 16))
                            .overlay(RoundedRectangle(cornerRadius: 16).stroke(picked != nil && k == q.c ? Theme.ok : Theme.line))
                    }.buttonStyle(.plain).disabled(picked != nil)
                }
                if timedOut {
                    Text("Timpul a expirat. Răspunsul corect e marcat cu verde.").font(.footnote).foregroundStyle(Theme.mute)
                        .frame(maxWidth: .infinity).multilineTextAlignment(.center).padding(.top, 6).transition(.opacity)
                }
            } else {
                VStack(spacing: 10) {
                    if timedOut {
                        Text("Timpul a expirat").font(Theme.display(13, .bold)).foregroundStyle(Theme.danger)
                            .padding(.horizontal, 12).padding(.vertical, 6).background(Theme.danger.opacity(0.12), in: Capsule())
                        Text("Ai ajuns la întrebarea \(i + 1)/\(qs.count)").foregroundStyle(Theme.mute)
                    } else {
                        Text("Ai terminat toate întrebările").foregroundStyle(Theme.mute)
                    }
                    Text("Scorul tău").foregroundStyle(Theme.mute)
                    Text("\(score)").font(Theme.display(56))
                    Text("Cel mai bun: \(max(store.saved.quizBest, score))").foregroundStyle(Theme.mute)
                    Text(score >= 700 ? "Ești în top 5% azi. Intri la extragerea pentru meet & greet." : "Mai încearcă: top 3 la finalul zilei primesc merch.").multilineTextAlignment(.center)
                    Button(timedOut ? "Încearcă din nou" : "Joacă din nou") { restart() }.buttonStyle(GradButtonStyle())
                    Button("Înapoi acasă") { dismiss(); withAnimation(.snappy) { nav.tab = .home } }.buttonStyle(GradButtonStyle(ghost: true))
                }.frame(maxWidth: .infinity).card()
                .onAppear { store.saved.quizBest = max(store.saved.quizBest, score) }
            }
            Spacer()
        }
        .padding(18)
        .navigationTitle("Quiz")
        .sensoryFeedback(.success, trigger: score)
        .onAppear { if qs.isEmpty { qs = QuizBank.round(); start = .now } }
    }
    private func bg(_ k: Int, _ q: QuizQ) -> Color {
        guard let p = picked else { return .white.opacity(0.05) }
        if k == q.c { return Theme.ok.opacity(0.18) }
        return k == p ? Theme.danger.opacity(0.18) : .white.opacity(0.05)
    }
    private func answer(_ k: Int, _ q: QuizQ) {
        guard picked == nil, !finished else { return }
        picked = k
        let r = round
        if k == -1 { // timpul a expirat: arătăm răspunsul corect, apoi ecranul de final
            withAnimation { timedOut = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) { guard r == round else { return }; withAnimation(.snappy) { finished = true } }
            return
        }
        if k == q.c { withAnimation { score += 60 + Int(max(0, 1 - Date.now.timeIntervalSince(start) / QuizBank.seconds) * 40) } }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) {
            guard r == round else { return }
            withAnimation(.snappy) { i += 1; picked = nil; start = .now; if i >= qs.count { finished = true } }
        }
    }
    /// rundă nouă: alt set de întrebări, de la 0
    private func restart() {
        withAnimation(.snappy) { round += 1; qs = QuizBank.round(); i = 0; score = 0; picked = nil; timedOut = false; finished = false; start = .now }
    }
}

// MARK: Fit Check
// 3 categorii: SOLO (1 persoană), DUO (2), GRUP (3+). Poza se face doar cu camera, iar locația GPS din momentul pozei
// trebuie să fie în perimetrul festivalului. Nu e nevoie de grup: contul anonim se face din numele tău la primul like.
struct FitCat: Identifiable { let id: String; let label: String; let sub: String; let art: String }
let fitCats = [FitCat(id: "solo", label: "SOLO", sub: "1 persoană", art: "FitCatSolo"),
               FitCat(id: "duo", label: "DUO", sub: "2 persoane", art: "FitCatDuo"),
               FitCat(id: "grup", label: "GRUP", sub: "3+ persoane", art: "FitCatGrup")]

private struct DemoFit { let id: String; let user: String; let votes: Int; let image: String; let category: String }
private let demoFits: [DemoFit] = [
    DemoFit(id: "fit-solo1", user: "ana.mrc", votes: 418, image: "FitSolo1", category: "solo"),
    DemoFit(id: "fit-solo2", user: "vlad.cargo", votes: 377, image: "FitSolo2", category: "solo"),
    DemoFit(id: "fit-solo3", user: "denisa.blue", votes: 351, image: "FitSolo3", category: "solo"),
    DemoFit(id: "fit-solo4", user: "tudor.92", votes: 264, image: "FitSolo4", category: "solo"),
    DemoFit(id: "fit-solo5", user: "rares.linen", votes: 203, image: "FitSolo5", category: "solo"),
    DemoFit(id: "fit-solo6", user: "ilinca.plaid", votes: 171, image: "FitSolo6", category: "solo"),
    DemoFit(id: "fit-duo1", user: "maria&alex", votes: 395, image: "FitDuo1", category: "duo"),
    DemoFit(id: "fit-duo2", user: "bia_si_ioana", votes: 338, image: "FitDuo2", category: "duo"),
    DemoFit(id: "fit-duo3", user: "mihnea.duo", votes: 246, image: "FitDuo3", category: "duo"),
    DemoFit(id: "fit-grup1", user: "gasca_sunset", votes: 402, image: "FitGrup1", category: "grup"),
    DemoFit(id: "fit-grup2", user: "night_crew", votes: 311, image: "FitGrup2", category: "grup"),
    DemoFit(id: "fit-grup3", user: "vyra_squad", votes: 229, image: "FitGrup3", category: "grup"),
]
private struct LocalFit: Identifiable { let id = UUID().uuidString; let category: String; let image: UIImage }
private struct FitItem: Identifiable {
    let id: String; let user: String; let votes: Int; let liked: Bool; let mine: Bool; let remote: Bool
    var asset: String? = nil; var url: URL? = nil; var local: UIImage? = nil
}

struct FitCheckView: View {
    @Environment(FestStore.self) private var store
    @State private var cat: String?
    @State private var remote: [CloudFit] = []
    @State private var mine: [LocalFit] = []
    @State private var camera = false
    @State private var posting = false
    // perimetrul demo VYRA; când serverul răspunde, folosim perimetrul lui (nil = verificare oprită)
    @State private var geofence: FitGeofence? = FitGeofence(lat: 44.2465, lon: 28.6232, r: 1200)
    private let likeRed = Color(hex: "#FF3040")
    private var online: Bool { store.cloud.reachable }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Alege categoria, postează-ți ținuta și dă like celor care îți plac. Top 3 din fiecare categorie la 23:59 câștigă premii.").foregroundStyle(Theme.mute)
                HStack(spacing: 10) { ForEach(fitCats) { c in catCard(c) } }
                if let c = fitCats.first(where: { $0.id == cat }) {
                    HStack(alignment: .top, spacing: 10) {
                        Image(systemName: "mappin.and.ellipse").foregroundStyle(Theme.lime)
                        (Text("Doar poze făcute în festival. ").bold() + Text("Poza se face din aplicație, cu camera, iar locația GPS din momentul pozei trebuie să fie în interiorul festivalului. Pozele din galerie sau din afara festivalului nu sunt eligibile."))
                            .font(.system(size: 13)).fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(12).background(Theme.lime.opacity(0.07), in: RoundedRectangle(cornerRadius: 16)).overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.lime.opacity(0.3), lineWidth: 0.5))
                    Button { openCamera() } label: { Label(posting ? "Se verifică…" : "Postează fit-ul · \(c.label)", systemImage: "camera") }
                        .buttonStyle(GradButtonStyle()).disabled(posting)
                    let list = items(c.id)
                    if list.isEmpty { Text("Încă nu e niciun fit aici. Fii primul.").foregroundStyle(Theme.mute) }
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                        ForEach(Array(list.enumerated()), id: \.element.id) { e in fitCard(e.element, rank: e.offset) }
                    }
                } else {
                    Text("Alege o categorie ca să vezi clasamentul și să-ți postezi fit-ul.").font(.system(size: 13)).foregroundStyle(Theme.mute)
                }
                Text("Moderare: pozele trec printr-un filtru automat și pot fi raportate. Le ștergi oricând; după festival dispar.").font(.system(size: 12)).foregroundStyle(Theme.mute)
            }.padding(18)
        }
        .navigationTitle("Fit Check")
        .task { if online, let g = await store.cloud.fitGeofence() { geofence = g } }
        .task(id: cat) { while !Task.isCancelled { await reload(); try? await Task.sleep(for: .seconds(15)) } }
        .fullScreenCover(isPresented: $camera) { CameraPicker(cameraOnly: true) { img in if let img { Task { await post(img) } } }.ignoresSafeArea() }
    }

    private func catCard(_ c: FitCat) -> some View {
        let on = cat == c.id
        let n = (cat == nil || on) ? demoFits.filter { $0.category == c.id }.count + (on ? remote.count : 0) : 0
        return Button { withAnimation(.snappy) { cat = on ? nil : c.id } } label: {
            Color.clear.aspectRatio(9 / 16, contentMode: .fit)
                .overlay { Image(c.art).resizable().scaledToFill() }
                .overlay(alignment: .bottomLeading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(c.label).font(Theme.display(18, .heavy)).tracking(0.8)
                        Text(c.sub).font(.system(size: 11, weight: .semibold)).opacity(0.85)
                        if n > 0 { Text("\(n) fit-uri").font(.system(size: 10, weight: .semibold)).opacity(0.6) }
                    }.foregroundStyle(.white).padding(10)
                }
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(on ? Theme.lime : .white.opacity(0.16), lineWidth: on ? 2 : 0.5))
                .opacity(cat != nil && !on ? 0.55 : 1)
        }.buttonStyle(.plain).sensoryFeedback(.selection, trigger: cat)
    }

    private func items(_ c: String) -> [FitItem] {
        let live = remote.filter { ($0.category ?? "solo") == c }.sorted { $0.votes > $1.votes }.map {
            FitItem(id: $0.id, user: $0.user, votes: $0.votes, liked: $0.voted, mine: $0.mine, remote: true, url: store.cloud.mediaURL($0.img))
        }
        let local = mine.filter { $0.category == c }.map {
            FitItem(id: $0.id, user: "tu", votes: store.saved.fitVotes[$0.id] == true ? 1 : 0, liked: store.saved.fitVotes[$0.id] == true, mine: true, remote: false, local: $0.image)
        }
        let demo = demoFits.filter { $0.category == c }.map { d -> FitItem in
            let l = store.saved.fitVotes[d.id] == true
            return FitItem(id: d.id, user: d.user, votes: d.votes + (l ? 1 : 0), liked: l, mine: false, remote: false, asset: d.image)
        }
        return live + (local + demo).sorted { $0.votes > $1.votes }
    }

    private func fitCard(_ f: FitItem, rank: Int) -> some View {
        Color.clear.frame(height: 230)
            .overlay {
                if let a = f.asset { Image(a).resizable().scaledToFill() }
                else if let l = f.local { Image(uiImage: l).resizable().scaledToFill() }
                else { AsyncImage(url: f.url) { $0.resizable().scaledToFill() } placeholder: { Theme.night } }
            }
            .overlay(alignment: .bottom) {
                HStack(spacing: 6) {
                    Text("@\(f.user)\(f.mine ? " (tu)" : "")\(f.remote ? "" : " · demo")").font(.system(size: 12, weight: .semibold)).lineLimit(1)
                    Spacer(minLength: 0)
                    Button { like(f) } label: {
                        HStack(spacing: 4) {
                            Image(systemName: f.liked ? "heart.fill" : "heart").foregroundStyle(f.liked ? likeRed : .white).symbolEffect(.bounce, value: f.liked)
                            Text("\(f.votes)").foregroundStyle(.white).monospacedDigit()
                        }
                        .font(.system(size: 12, weight: .bold)).padding(.horizontal, 10).padding(.vertical, 6)
                        .background(.black.opacity(0.35), in: Capsule()).overlay(Capsule().stroke(.white.opacity(0.2), lineWidth: 0.5))
                    }.buttonStyle(.plain).disabled(f.remote && f.mine).sensoryFeedback(.impact, trigger: f.liked)
                }
                .padding(10).padding(.top, 24)
                .background(LinearGradient(colors: [.clear, .black.opacity(0.9)], startPoint: .top, endPoint: .bottom))
            }
            .clipShape(RoundedRectangle(cornerRadius: 20))
            .overlay(alignment: .topLeading) { if rank < 3 { Text("\(rank + 1)").font(Theme.display(13)).foregroundStyle(.black).frame(width: 28, height: 28).background(Theme.amber, in: Circle()).padding(8) } }
            .overlay(alignment: .topTrailing) {
                if f.remote && f.mine {
                    Button("Șterge") { Task { try? await store.cloud.deleteFit(f.id); await reload() } }
                        .font(.system(size: 11, weight: .bold)).foregroundStyle(.white).padding(.horizontal, 9).padding(.vertical, 4).background(.black.opacity(0.7), in: Capsule()).padding(8)
                }
            }
    }

    private func reload() async {
        guard online, let c = cat else { return }
        if let r = try? await store.cloud.fits(category: c) { remote = r }
    }

    private func like(_ f: FitItem) {
        guard f.remote else { store.saved.fitVotes[f.id] = !(store.saved.fitVotes[f.id] ?? false); return }
        Task {
            do {
                try await store.cloud.ensureUser(name: store.saved.displayName)
                let r = try await store.cloud.voteFit(f.id)
                if let i = remote.firstIndex(where: { $0.id == f.id }) { remote[i].votes = r.votes; remote[i].voted = r.voted }
            } catch { store.show("Like-ul nu a mers", error.localizedDescription) }
        }
    }

    private func openCamera() {
        guard UIImagePickerController.isSourceTypeAvailable(.camera) else { store.show("Camera nu e disponibilă", "Fit-urile se fac doar cu camera telefonului, din aplicație."); return }
        store.location.request() // pornim GPS-ul odată cu camera, ca locația să fie cea din momentul pozei
        camera = true
    }

    private func post(_ img: UIImage) async {
        guard let c = cat else { return }
        let takenAt = Date()
        posting = true; defer { posting = false }
        // așteptăm o locație proaspătă (max ~10 s)
        var loc: CLLocation?
        for _ in 0..<20 {
            if let l = store.location.last, Date().timeIntervalSince(l.timestamp) < 120 { loc = l; break }
            try? await Task.sleep(for: .milliseconds(500))
        }
        guard let l = loc else { store.show("Fit-ul nu a fost postat", "Permite accesul la locație: așa confirmăm că poza e făcută în festival."); return }
        if let g = geofence, l.distance(from: CLLocation(latitude: g.lat, longitude: g.lon)) > g.r + min(l.horizontalAccuracy, 50) {
            store.show("Poza nu e eligibilă", "Nu e făcută în interiorul festivalului."); return
        }
        let small = resized(img, limit: 900)
        if online {
            guard let jpeg = small.jpegData(compressionQuality: 0.8) else { return }
            do {
                try await store.cloud.ensureUser(name: store.saved.displayName)
                try await store.cloud.postFit(jpeg: jpeg, category: c, lat: l.coordinate.latitude, lon: l.coordinate.longitude, accuracy: l.horizontalAccuracy, takenAt: takenAt)
                store.show("Fit postat!", "Toți participanții îl pot vedea și îi pot da like.")
                await reload()
            } catch { store.show("Fit-ul nu a fost postat", error.localizedDescription) }
        } else {
            mine.insert(LocalFit(category: c, image: small), at: 0)
            store.show("Fit postat!", "Salvat pe telefon (mod demo, fără server).")
        }
    }
    private func resized(_ img: UIImage, limit: CGFloat) -> UIImage {
        let k = min(1, limit / max(img.size.width, img.size.height))
        guard k < 1 else { return img }
        let size = CGSize(width: img.size.width * k, height: img.size.height * k)
        return UIGraphicsImageRenderer(size: size).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
    }
}

struct CameraPicker: UIViewControllerRepresentable {
    var cameraOnly = false // Fit Check: fără galerie
    var done: (UIImage?) -> Void
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let p = UIImagePickerController()
        p.sourceType = cameraOnly || UIImagePickerController.isSourceTypeAvailable(.camera) ? .camera : .photoLibrary
        if p.sourceType == .camera { p.cameraDevice = .front }
        p.delegate = context.coordinator
        return p
    }
    func updateUIViewController(_ c: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coord { Coord(done: done) }
    final class Coord: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let done: (UIImage?) -> Void
        init(done: @escaping (UIImage?) -> Void) { self.done = done }
        func imagePickerController(_ p: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) { done(info[.originalImage] as? UIImage); p.dismiss(animated: true) }
        func imagePickerControllerDidCancel(_ p: UIImagePickerController) { done(nil); p.dismiss(animated: true) }
    }
}

// MARK: Vânătoarea de comori
struct HuntView: View {
    @Environment(FestStore.self) private var store
    @Environment(Nav.self) private var nav
    var body: some View {
        let _ = store.tick
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let t = store.activeTreasure {
                    let d = store.mePoint.distance(to: CGPoint(x: t.x, y: t.y)) * 0.9
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Ghicitoarea \((FestData.treasures.firstIndex { $0.id == t.id } ?? 0) + 1) din \(FestData.treasures.count)").font(.system(size: 13)).foregroundStyle(Theme.mute)
                        Text("„\(t.riddle)”").font(Theme.display(20))
                        Pill(text: d < 90 ? "Fierbinte! E chiar lângă tine." : d < 220 ? "Cald. Ești aproape." : d < 450 ? "Călduț." : "Rece. E departe.", color: Color(hex: "#FDE047"))
                        Text("Premiu: \(t.prize)").font(.system(size: 13)).foregroundStyle(Theme.mute)
                        Button { nav.focus = CGPoint(x: t.x, y: t.y); nav.tab = .map } label: { Label("Arată zona pe hartă", systemImage: "map") }.buttonStyle(GradButtonStyle(small: true))
                        Button("Demo: mută-mă acolo") { store.moveMe(to: CGPoint(x: t.x, y: t.y)) }.buttonStyle(GradButtonStyle(ghost: true, small: true))
                    }
                    .padding(16)
                    .background(RadialGradient(colors: [Color(hex: "#FDE047").opacity(0.15), Theme.night], center: .topTrailing, startRadius: 0, endRadius: 300), in: RoundedRectangle(cornerRadius: 18))
                    .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color(hex: "#FDE047").opacity(0.5)))
                } else { Text("Ai găsit toate comorile de azi. Revino mâine.").card() }
                Text("Comori găsite").font(Theme.display(16))
                ForEach(FestData.treasures.filter { store.saved.huntFound.contains($0.id) }) { t in
                    HStack(spacing: 14) {
                        QRCode(seed: t.id).frame(width: 110, height: 110)
                        VStack(alignment: .leading) { Text(t.prize).font(Theme.display(15, .bold)); Text("Arată codul la Merch Store.").font(.system(size: 13)).foregroundStyle(Theme.mute) }
                    }.card()
                }
                Text("Locul exact nu apare pe hartă, doar o zonă. Comoara se deblochează când ajungi fizic acolo.").font(.system(size: 12)).foregroundStyle(Theme.mute)
            }.padding(18)
        }.navigationTitle("Comori")
    }
}

struct QRCode: View {
    let seed: String
    var body: some View {
        Canvas { ctx, size in
            let n = 21, c = size.width / CGFloat(n + 2)
            var h: UInt32 = 0; for u in seed.unicodeScalars { h = h &* 31 &+ u.value }
            for y in 0..<n { for x in 0..<n {
                let fx = x % 14, fy = y % 14
                let finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13)
                var on: Bool
                if finder { on = fx == 0 || fx == 6 || fy == 0 || fy == 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4) }
                else { h = h &* 1103515245 &+ 12345; on = (h & 4) != 0 }
                if on { ctx.fill(Path(CGRect(x: CGFloat(x + 1) * c, y: CGFloat(y + 1) * c, width: c, height: c)), with: .color(Theme.ink)) }
            } }
        }.background(.white, in: RoundedRectangle(cornerRadius: 10))
    }
}

// MARK: Cartonașe
struct CardsView: View {
    @Environment(FestStore.self) private var store
    @State private var trading = false
    @State private var flipped: String?
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Primești cartonașul doar dacă ai fost la set. Tot setul = rar. După ora 2 = legendar. Le schimbi cu prietenii, telefon la telefon.").foregroundStyle(Theme.mute)
                HStack { Pill(text: "\(store.saved.cards.count)/\(FestData.artists.count)"); Pill(text: "\(store.saved.cards.filter { $0.rarity == .rare }.count) rare", color: Theme.sky); Pill(text: "\(store.saved.cards.filter { $0.rarity == .legend }.count) legendare", color: Theme.amber) }
                HStack {
                    Button { trading = true } label: { Label("Schimbă", systemImage: "arrow.left.arrow.right") }.buttonStyle(GradButtonStyle(small: true))
                    Button("Demo: am fost la set") { demo() }.buttonStyle(GradButtonStyle(ghost: true, small: true))
                }
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 10) {
                    ForEach(FestData.artists) { a in
                        let c = store.saved.cards.first { $0.artist == a.id }
                        ZStack(alignment: .bottomLeading) {
                            PortraitView(artist: a).frame(height: 150).clipped()
                                .grayscale(c == nil ? 1 : 0).brightness(c == nil ? -0.6 : 0)
                            if let c {
                                Text(a.name).font(Theme.display(11)).padding(6).shadow(radius: 4)
                                Text(c.rarity.label).font(Theme.display(9)).padding(4).background(.black.opacity(0.55), in: RoundedRectangle(cornerRadius: 6)).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing).padding(6)
                            } else { Text("?").font(Theme.display(26)).foregroundStyle(.white.opacity(0.3)).frame(maxWidth: .infinity, maxHeight: .infinity) }
                        }
                        .frame(height: 150).clipShape(RoundedRectangle(cornerRadius: 14))
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(c?.rarity == .legend ? AnyShapeStyle(AngularGradient(colors: [Theme.amber, Theme.magenta, Theme.violet, Color(hex: "#22D3EE"), Theme.amber], center: .center)) : AnyShapeStyle(c?.rarity == .rare ? Theme.sky : Theme.line), lineWidth: c == nil || c?.rarity == .common ? 1 : 2))
                        .phaseAnimator([0, 1], trigger: flipped == a.id) { v, p in v.rotation3DEffect(.degrees(flipped == a.id && p == 1 ? 360 : 0), axis: (0, 1, 0)) } animation: { _ in .spring(duration: 0.9) }
                    }
                }
            }.padding(18)
        }
        .navigationTitle("Cartonașe")
        .sheet(isPresented: $trading) { TradeSheet().presentationDetents([.medium]).presentationBackground(Color(hex: "#120D34")) }
    }
    private func demo() {
        let live = FestData.stages.compactMap { store.playing($0.id) }
        guard let pick = live.first(where: { s in !store.saved.cards.contains { $0.artist == s.artist } }) ?? live.first else { store.show("Nimeni nu cântă acum", "Mută ceasul demo din Squad → Permisiuni."); return }
        let r: Rarity = store.now >= 26 * 60 ? .legend : store.progress(pick) > 0.5 ? .rare : .common
        if !store.award(pick.artist, r) { store.award(pick.artist, r == .common ? .rare : .legend) }
        flipped = pick.artist
    }
}

struct TradeSheet: View {
    @Environment(FestStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var pulse = false
    @State private var selected: String?
    var body: some View {
        VStack(spacing: 16) {
            Text("Schimb de cartonașe").font(Theme.display(22))
            ZStack {
                ForEach(0..<3) { i in Circle().stroke(Theme.violet, lineWidth: 2).frame(width: 150, height: 150).scaleEffect(pulse ? 1.3 : 0.4).opacity(pulse ? 0 : 0.8).animation(.easeOut(duration: 2.4).repeatForever(autoreverses: false).delay(Double(i) * 0.8), value: pulse) }
                Image(systemName: "antenna.radiowaves.left.and.right").font(.system(size: 26)).frame(width: 64, height: 64).background(Theme.grad, in: Circle())
            }.frame(height: 160).onAppear { pulse = true; if !store.saved.buddy { store.startSquad() } }
            if store.peers.connected.isEmpty {
                Text("Ține telefoanele aproape. Caut prieteni FestOS prin Bluetooth/Wi-Fi…").font(.system(size: 14)).foregroundStyle(Theme.mute).multilineTextAlignment(.center)
            } else {
                Text("Conectat cu \(store.peers.connected.joined(separator: ", ")). Alege ce cartonaș trimiți:").font(.system(size: 14)).multilineTextAlignment(.center)
                ScrollView(.horizontal) { HStack { ForEach(store.saved.cards) { c in
                    Button(store.artist(c.artist).name) { selected = c.artist }.font(.system(size: 13, weight: .semibold)).padding(.horizontal, 12).frame(height: 34)
                        .background(selected == c.artist ? Theme.violet.opacity(0.5) : .white.opacity(0.07), in: Capsule())
                } } }
                Button("Trimite") {
                    if let s = selected { store.peers.send(PeerMessage(kind: .cardOffer, artist: s)); store.show("Trimis", "\(store.artist(s).name) a plecat spre prietenul tău."); dismiss() }
                }.buttonStyle(GradButtonStyle()).disabled(selected == nil)
            }
        }.padding(22)
    }
}

// MARK: After-movie (montaj pe ritm din pozele tale)
struct AfterMovieView: View {
    @Environment(FestStore.self) private var store
    @State private var items: [PhotosPickerItem] = []
    @State private var images: [UIImage] = []
    @State private var playing = false
    @State private var t0 = Date.now
    @State private var demoFrames: [(Image, String)] = []
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Adaugă poze din festival. Le montăm pe ritm, cu scenele și orele, într-un video vertical. Totul se face pe telefon.").foregroundStyle(Theme.mute)
                HStack {
                    PhotosPicker(selection: $items, maxSelectionCount: 20, matching: .images) { Label("Alege poze", systemImage: "photo.stack") }.buttonStyle(GradButtonStyle(small: true))
                    Button { t0 = .now; playing = true } label: { Label("Redă montajul", systemImage: "play.fill") }.buttonStyle(GradButtonStyle(ghost: true, small: true))
                }
                TimelineView(.animation(paused: !playing)) { tl in
                    let frames = framesList
                    let D = 2.2, total = Double(frames.count + 2) * D
                    let t = playing ? tl.date.timeIntervalSince(t0) : D * 1.5
                    ZStack(alignment: .bottomLeading) {
                        if t < D || t > total - D || frames.isEmpty {
                            Theme.grad
                            VStack(spacing: 6) { Text(t > total - D ? "Ne vedem la anul!" : FestData.festivalName).font(Theme.display(34)); Text(t > total - D ? "FestOS" : "2027 · amintirile mele").font(Theme.display(18, .bold)) }.frame(maxWidth: .infinity, maxHeight: .infinity)
                        } else {
                            let i = min(frames.count - 1, Int((t - D) / D)), p = ((t - D).truncatingRemainder(dividingBy: D)) / D
                            frames[i].0.resizable().scaledToFill().scaleEffect(1.08 + p * 0.12).offset(x: (p - 0.5) * 20).frame(maxWidth: .infinity, maxHeight: .infinity).clipped()
                            LinearGradient(colors: [.clear, Theme.ink.opacity(0.9)], startPoint: .center, endPoint: .bottom)
                            Text(frames[i].1).font(Theme.display(22)).padding(20)
                            if (t / 0.47).truncatingRemainder(dividingBy: 1) < 0.08 { Theme.magenta.opacity(0.12) }
                        }
                    }
                    .aspectRatio(9 / 16, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: 22))
                    .onChange(of: t > total) { _, end in if end { playing = false } }
                }
                Text("Fără poze proprii, montajul folosește artiștii la care ai fost. Exportul ca fișier video vine în versiunea următoare.").font(.system(size: 12)).foregroundStyle(Theme.mute)
            }.padding(18)
        }
        .navigationTitle("After-movie")
        .onAppear { if demoFrames.isEmpty { demoFrames = buildDemoFrames() } }
        .onChange(of: items) { _, its in Task { var out: [UIImage] = []; for it in its { if let d = try? await it.loadTransferable(type: Data.self), let im = UIImage(data: d) { out.append(im) } }; images = out } }
    }
    private var framesList: [(Image, String)] {
        if !images.isEmpty { return images.enumerated().map { (Image(uiImage: $0.element), "\(FestData.stages[$0.offset % FestData.stages.count].name) · \(FestStore.fmt(Double(20 * 60 + $0.offset * 37)))") } }
        return demoFrames
    }
    private func buildDemoFrames() -> [(Image, String)] {
        let seen = store.saved.cards.isEmpty ? FestData.artists.filter { $0.tier == .headliner } : store.saved.cards.map { store.artist($0.artist) }
        return seen.prefix(6).compactMap { a in
            let r = ImageRenderer(content: PortraitView(artist: a).frame(width: 360, height: 640)); r.scale = 2
            return r.uiImage.map { (Image(uiImage: $0), "\(a.name) · \(store.stage(a.stage).name)") }
        }
    }
}
