import SwiftUI

struct SquadView: View {
    @Environment(FestStore.self) private var store
    @Environment(Nav.self) private var nav
    @State private var askBuddy = false
    @State private var sosActive = false
    @State private var showSettings = false
    @State private var askJoin = false
    @State private var joinCode = ""

    var body: some View {
        let _ = store.tick
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                TopBar()
                VStack(alignment: .leading, spacing: 4) {
                    Text("Squad").font(Theme.display(30))
                    Text("Grupul tău: \(store.squad.count + 1) persoane").foregroundStyle(Theme.mute)
                }
                if let sos = store.incomingSOS { incoming(sos) }
                online
                buddy
                SOSButton { sosActive = true }
                radar
                safety
                Text("Fără semnal, pozițiile circulă direct telefon la telefon prin MultipeerConnectivity (Bluetooth + Wi-Fi peer-to-peer). Radarul Bluetooth LE estimează cât de aproape e un prieten din puterea semnalului.")
                    .font(.system(size: 12)).foregroundStyle(Theme.mute).padding(12)
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.line, style: StrokeStyle(dash: [4, 4])))
                Button { showSettings = true } label: { Label("Permisiuni și date", systemImage: "gearshape") }.buttonStyle(GradButtonStyle(ghost: true))
            }
            .padding(.horizontal, 18).padding(.bottom, 110)
        }
        .sheet(isPresented: $askBuddy) { buddyConsent.presentationDetents([.medium]).presentationBackground(Color(hex: "#120D34")) }
        .sheet(isPresented: $sosActive) { SOSSheet().presentationDetents([.medium, .large]).presentationBackground(Color(hex: "#2a0a1e")) }
        .sheet(isPresented: $showSettings) { SettingsView().presentationBackground(Theme.ink) }
    }

    private var buddy: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    Text("Buddy mode").font(Theme.display(16))
                    Text("Vă vedeți pe hartă doar cât e pornit, doar cu acordul fiecăruia.").font(.system(size: 13)).foregroundStyle(Theme.mute)
                }
                Spacer()
                Toggle("", isOn: Binding(get: { store.saved.buddy }, set: { on in
                    if on { askBuddy = true } else { store.saved.buddy = false; store.stopSquad() }
                })).labelsHidden().tint(Theme.violet)
            }
            if store.saved.buddy {
                if store.peers.connected.isEmpty == false {
                    Label("Conectat direct cu: \(store.peers.connected.joined(separator: ", "))", systemImage: "antenna.radiowaves.left.and.right").font(.system(size: 13)).foregroundStyle(Theme.ok)
                } else {
                    Label("Caut telefoane FestOS în apropiere…", systemImage: "dot.radiowaves.left.and.right").font(.system(size: 13)).foregroundStyle(Theme.mute)
                }
                ForEach(store.squad) { f in
                    let r = store.route(from: store.mePoint, to: f.point)
                    Button { nav.go(to: f.point, color: f.color) } label: {
                        HStack(spacing: 12) {
                            Text(String(f.name.prefix(1))).font(Theme.display(17)).foregroundStyle(f.color).frame(width: 44, height: 44).background(f.color.opacity(0.15), in: Circle())
                            VStack(alignment: .leading, spacing: 2) {
                                Text(f.name + (f.isReal ? "" : " (demo)")).font(Theme.display(15, .bold))
                                Text("\(r.meters) m · \(f.lastSeen.formatted(.relative(presentation: .named))) · \(f.via)").font(.system(size: 12)).foregroundStyle(Theme.mute)
                            }
                            Spacer()
                            Pill(text: "\(f.battery)%")
                        }
                    }.buttonStyle(.plain)
                }
                Toggle("Arată prieteni demo", isOn: Binding(get: { store.saved.demoFriends }, set: { store.saved.demoFriends = $0 })).font(.system(size: 13)).tint(Theme.violet)
                Button {
                    let (m, worst) = store.bestMeetingPoint()
                    nav.go(to: m.point, color: Color(hex: "#FDE047"))
                    store.cloud.meet(name: m.name, at: m.point)
                    store.alert("Ne vedem la \(m.name)", "Toți ajung în maxim \(worst) min.")
                } label: { Label("Găsește punct de întâlnire", systemImage: "mappin.and.ellipse") }.buttonStyle(GradButtonStyle())
            }
        }.card()
    }

    private func incoming(_ sos: (name: String, point: CGPoint)) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("SOS de la \(sos.name)").font(Theme.display(18)).foregroundStyle(Color(hex: "#FF7B92"))
            let r = store.route(from: store.mePoint, to: sos.point)
            Text("La \(r.meters) m de tine (\(r.minutes) min). Echipa medicală a primit și ea alerta.").font(.system(size: 13))
            HStack {
                Button("Mergi la ea/el") { nav.go(to: sos.point, color: Color(hex: "#FF4D6D")) }.buttonStyle(GradButtonStyle(small: true))
                Link(destination: URL(string: "tel:112")!) { Text("Sună 112") }.buttonStyle(GradButtonStyle(ghost: true, small: true))
                Button("Închide") { store.incomingSOS = nil }.buttonStyle(GradButtonStyle(ghost: true, small: true))
            }
        }
        .card()
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color(hex: "#FF4D6D"), lineWidth: 1.5))
    }

    private struct PingKind: Identifiable { let id: String; let label: String }
    private let pings = [PingKind(id: "where", label: "Unde ești?"), PingKind(id: "coming", label: "Vin spre tine"), PingKind(id: "ok", label: "Sunt OK")]

    private func run(_ work: @escaping () async throws -> Void) {
        Task { do { try await work() } catch { store.show("Nu a mers", error.localizedDescription) } }
    }

    /// Grup online prin serverul FestOS (ex. Railway): invitație cu link sau cod, funcționează la orice distanță.
    private var online: some View {
        let cloud = store.cloud
        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Grup online").font(Theme.display(16))
                Spacer()
                if cloud.live { Label("live", systemImage: "circle.fill").font(.system(size: 11, weight: .semibold)).foregroundStyle(Theme.ok) }
            }
            if !cloud.configured {
                Text("Pune adresa serverului FestOS (ex. de pe Railway) în Permisiuni și date ca să creezi grupuri cu prietenii, la orice distanță.").font(.system(size: 13)).foregroundStyle(Theme.mute)
                Button("Setează serverul") { showSettings = true }.buttonStyle(GradButtonStyle(ghost: true, small: true))
            } else if !cloud.reachable {
                Text("Serverul nu răspunde acum. Grupul offline prin Bluetooth merge în continuare.").font(.system(size: 13)).foregroundStyle(Theme.mute)
                Button("Reîncearcă") { Task { await cloud.connect() } }.buttonStyle(GradButtonStyle(ghost: true, small: true))
            } else if let s = cloud.squad {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.name).font(Theme.display(15, .bold))
                        Text("\(s.members.count) în grup").font(.system(size: 12)).foregroundStyle(Theme.mute)
                    }
                    Spacer()
                    Text(s.code).font(Theme.display(17)).tracking(3).padding(.horizontal, 12).padding(.vertical, 8)
                        .background(.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 12))
                        .textSelection(.enabled)
                }
                if let url = cloud.inviteURL {
                    ShareLink(item: url, subject: Text("FestOS"), message: Text("Intră în grupul meu FestOS ca să ne vedem pe hartă. Cod: \(s.code)")) {
                        Label("Invită prieteni", systemImage: "person.badge.plus")
                    }.buttonStyle(GradButtonStyle())
                }
                ForEach(s.members) { m in
                    HStack(spacing: 10) {
                        Circle().fill(Color(hex: m.color)).frame(width: 10, height: 10)
                        Text(m.name + (m.me ? " (tu)" : "")).font(.system(size: 14, weight: .semibold))
                        Spacer()
                        Text(m.me ? (store.saved.buddy ? "partajezi locația" : "locație ascunsă") : m.loc != nil ? "pe hartă" : m.online ? "online" : "offline")
                            .font(.system(size: 12)).foregroundStyle(Theme.mute)
                    }
                }
                if s.members.count > 1 {
                    HStack {
                        ForEach(pings) { p in
                            Button(p.label) { cloud.ping(p.id); store.show("Trimis", "„\(p.label)” a ajuns la grup.") }.buttonStyle(GradButtonStyle(ghost: true, small: true))
                        }
                    }
                }
                Button("Părăsește grupul") { run { try await cloud.leave() } }.buttonStyle(GradButtonStyle(ghost: true, small: true))
            } else {
                Text("Creezi un grup, trimiți linkul, iar prietenii apar pe hartă din telefonul lor (iPhone sau browser).").font(.system(size: 13)).foregroundStyle(Theme.mute)
                HStack {
                    Button("Creează grup") { run { try await store.cloudCreate() } }.buttonStyle(GradButtonStyle(small: true))
                    Button("Am un cod") { askJoin = true }.buttonStyle(GradButtonStyle(ghost: true, small: true))
                }
            }
        }
        .card()
        .alert("Intră într-un grup", isPresented: $askJoin) {
            TextField("Cod (6 caractere)", text: $joinCode).textInputAutocapitalization(.characters).autocorrectionDisabled()
            Button("Intră") { let c = joinCode; joinCode = ""; run { try await store.cloudJoin(c) } }
            Button("Anulează", role: .cancel) { }
        } message: { Text("Scrie codul primit de la prieteni.") }
    }

    private var buddyConsent: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Pornești buddy mode?").font(Theme.display(22))
            Text("Prietenii din grup îți vor vedea poziția pe hartă, iar tu pe a lor. Fiecare persoană acceptă separat, pe telefonul ei. Poți opri oricând; nimic nu rămâne salvat după festival.").foregroundStyle(Theme.mute)
            Text("Telefonul va cere acces la rețeaua locală și la Bluetooth: așa vă găsiți fără semnal.").font(.system(size: 13)).padding(12).background(.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 14))
            Button("Accept și pornesc") { store.saved.buddy = true; store.startSquad(); askBuddy = false; store.show("Buddy mode pornit", "Telefoanele FestOS din apropiere se conectează automat.") }.buttonStyle(GradButtonStyle())
        }.padding(22)
    }

    private var radar: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Radar Bluetooth").font(Theme.display(16))
            if store.ble.nearby.isEmpty {
                Text(store.saved.buddy ? "Niciun telefon FestOS în raza Bluetooth încă. Deschide aplicația și pe al doilea telefon." : "Pornește buddy mode ca să cauți prieteni prin Bluetooth.").font(.system(size: 13)).foregroundStyle(Theme.mute)
            }
            ForEach(store.ble.nearby.sorted { $0.value.rssi > $1.value.rssi }, id: \.key) { item in
                let name = item.key, v = item.value
                let m = BLEProximity.meters(v.rssi)
                HStack {
                    Image(systemName: "dot.radiowaves.right").foregroundStyle(Theme.sky)
                    Text(name).font(Theme.display(14, .bold))
                    Spacer()
                    Text(m < 2 ? "chiar lângă tine" : m < 8 ? String(format: "~%.0f m, aproape", m) : String(format: "~%.0f m", m)).font(.system(size: 13)).foregroundStyle(m < 8 ? Theme.ok : Theme.mute)
                }
            }
        }.card()
    }

    private var safety: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Siguranță automată").font(Theme.display(16))
            Text("Pe baza temperaturii și a ultimei achiziții de apă cu brățara, primești notificare cu cea mai apropiată apă gratuită.").font(.system(size: 13)).foregroundStyle(Theme.mute)
            HStack {
                Button { store.saved.lastWater = .now.addingTimeInterval(-4.2 * 3600); store.heatCheck(force: true) } label: { Label("Simulează caniculă", systemImage: "sun.max.fill") }.buttonStyle(GradButtonStyle(ghost: true, small: true))
                Button { store.saved.lastWater = .now; store.show("Notat", "Îți amintim din nou peste 2 ore.") } label: { Label("Am băut apă", systemImage: "drop") }.buttonStyle(GradButtonStyle(ghost: true, small: true))
            }
        }.card()
    }
}

/// SOS: ține apăsat 2 secunde (evită apăsările din greșeală).
struct SOSButton: View {
    var onFire: () -> Void
    @State private var progress: CGFloat = 0
    @State private var pressing = false
    var body: some View {
        VStack(spacing: 10) {
            Text("SOS").font(Theme.display(16))
            Text("Ține apăsat 2 secunde. Trimite locația ta echipei medicale și grupului.").font(.system(size: 13)).foregroundStyle(Theme.mute).multilineTextAlignment(.center)
            ZStack {
                Circle().fill(RadialGradient(colors: [Color(hex: "#ff6b85"), Color(hex: "#d1163f")], center: UnitPoint(x: 0.35, y: 0.3), startRadius: 4, endRadius: 110))
                    .shadow(color: Theme.danger.opacity(0.6), radius: 24, y: 12)
                Circle().trim(from: 0, to: progress).stroke(.white, style: StrokeStyle(lineWidth: 5, lineCap: .round)).rotationEffect(.degrees(-90)).padding(-10)
                VStack(spacing: 2) { Text("SOS").font(Theme.display(34, .heavy)); Text("ține apăsat").font(.system(size: 11)) }
            }
            .frame(width: 160, height: 160)
            .scaleEffect(pressing ? 0.95 : 1)
            .onLongPressGesture(minimumDuration: 2, maximumDistance: 40) {
                progress = 0; onFire()
            } onPressingChanged: { p in
                pressing = p
                withAnimation(p ? .linear(duration: 2) : .easeOut(duration: 0.2)) { progress = p ? 1 : 0 }
            }
            .sensoryFeedback(.impact(weight: .heavy), trigger: pressing)
            Link("Sună direct la 112", destination: URL(string: "tel:112")!).font(Theme.display(13, .bold)).foregroundStyle(Theme.mute)
        }
        .frame(maxWidth: .infinity).card()
    }
}

struct SOSSheet: View {
    @Environment(FestStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        let (m, r) = store.nearest(.medic)
        VStack(alignment: .leading, spacing: 14) {
            Text("SOS activ").font(Theme.display(26)).foregroundStyle(Color(hex: "#FF7B92"))
            Text("Locația ta a fost trimisă echipei medicale a festivalului și grupului tău. Rămâi unde ești dacă poți.")
            HStack(spacing: 8) { stat("~3 min", "sosire echipă"); stat("\(r.minutes) min", m.name); stat("\(store.squad.count)", "prieteni anunțați") }
            HStack {
                Link(destination: URL(string: "tel:112")!) { Text("Sună 112") }.buttonStyle(GradButtonStyle())
                Button("Anulează SOS") { dismiss(); store.cloud.sos(at: store.mePoint, active: false); store.show("SOS anulat", "Grupul a fost anunțat că ești OK.") }.buttonStyle(GradButtonStyle(ghost: true))
            }
            Text(store.cloud.reachable ? "Alerta a plecat la grup (online și prin Bluetooth) și la dispeceratul festivalului (/staff). Demo: nu e conectat la un serviciu medical real." : "Demo: alerta pleacă la telefoanele din apropiere prin Bluetooth. Cu serverul FestOS ajunge și la grupul online și la dispecerat.").font(.system(size: 12)).foregroundStyle(Theme.mute)
        }
        .padding(22)
        .onAppear {
            store.peers.send(PeerMessage(kind: .sos, lat: store.location.last?.coordinate.latitude, lon: store.location.last?.coordinate.longitude))
            store.cloud.sos(at: store.mePoint, active: true)
            store.alert("SOS trimis", "Echipa medicală și grupul au primit locația. Cel mai apropiat punct medical: \(m.name).", urgent: true)
        }
        .sensoryFeedback(.error, trigger: true)
    }
}

struct SettingsView: View {
    @Environment(FestStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var clock: Double = 0
    @State private var server = ""
    var body: some View {
        NavigationStack {
            Form {
                Section("Numele tău în squad") {
                    TextField("Nume", text: Binding(get: { store.saved.displayName }, set: { store.saved.displayName = $0 }))
                }
                Section {
                    TextField("https://festos.up.railway.app", text: $server)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    Button("Conectează") { Task { await store.cloud.setServer(server) } }
                    Text(store.cloud.reachable ? "Conectat\(store.cloud.live ? " · live" : "")\(store.cloud.user.map { " · ești \($0.name)" } ?? "")" : store.cloud.configured ? "Serverul nu răspunde" : "Nesetat: grupurile merg doar offline (Bluetooth)")
                        .font(.system(size: 13)).foregroundStyle(store.cloud.reachable ? Theme.ok : Theme.mute)
                    if store.cloud.user != nil {
                        Button("Șterge-mă de pe server", role: .destructive) { Task { try? await store.cloud.deleteAccount() } }
                    }
                } header: { Text("Server FestOS") } footer: { Text("Același server ca site-ul și aplicația web. Locația ta pleacă doar la grupul tău, doar cât e pornit buddy mode, și nu se salvează.") }
                Section("Permisiuni") { PermissionList().listRowBackground(Color.clear).listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0)) }
                Section("Ceasul demo") {
                    Text("Ora festivalului: \(FestStore.fmt(clock))")
                    Slider(value: $clock, in: Double(17 * 60)...Double(29 * 60), step: 5) { _ in store.setClock(clock) }
                    Button("Timp real") { store.setClock(store.now, speed: 1) }
                    Button("×30 mai rapid") { store.setClock(store.now, speed: 30) }
                }
                Section { Button("Deschide setările iOS") { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } } }
                Section { Button("Șterge toate datele mele", role: .destructive) { store.saved = .init(); store.saved.onboarded = true; dismiss() } }
            }
            .scrollContentBackground(.hidden)
            .navigationTitle("Permisiuni și date")
            .toolbar { Button("Gata") { dismiss() } }
        }
        .onAppear { clock = store.now; server = store.cloud.serverURL }
        .preferredColorScheme(.dark)
    }
}
