import SwiftUI

struct SquadView: View {
    @Environment(FestStore.self) private var store
    @Environment(Nav.self) private var nav
    @State private var askBuddy = false
    @State private var sosActive = false
    @State private var showSettings = false

    var body: some View {
        let _ = store.tick
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                TopBar()
                VStack(alignment: .leading, spacing: 4) {
                    Text("Squad").font(Theme.display(30))
                    Text("Grupul tău: \(store.squad.count + 1) persoane").foregroundStyle(Theme.mute)
                }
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
                    store.alert("Ne vedem la \(m.name)", "Toți ajung în maxim \(worst) min.")
                } label: { Label("Găsește punct de întâlnire", systemImage: "mappin.and.ellipse") }.buttonStyle(GradButtonStyle())
            }
        }.card()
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
                Button("Anulează SOS") { dismiss(); store.show("SOS anulat", "Grupul a fost anunțat că ești OK.") }.buttonStyle(GradButtonStyle(ghost: true))
            }
            Text("Demo: alerta nu pleacă la un dispecerat real. În producție merge la centrul de comandă al festivalului.").font(.system(size: 12)).foregroundStyle(Theme.mute)
        }
        .padding(22)
        .onAppear {
            store.peers.send(PeerMessage(kind: .sos, lat: store.location.last?.coordinate.latitude, lon: store.location.last?.coordinate.longitude))
            store.alert("SOS trimis", "Echipa medicală și grupul au primit locația. Cel mai apropiat punct medical: \(m.name).", urgent: true)
        }
        .sensoryFeedback(.error, trigger: true)
    }
}

struct SettingsView: View {
    @Environment(FestStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var clock: Double = 0
    var body: some View {
        NavigationStack {
            Form {
                Section("Numele tău în squad") {
                    TextField("Nume", text: Binding(get: { store.saved.displayName }, set: { store.saved.displayName = $0 }))
                }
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
        .onAppear { clock = store.now }
        .preferredColorScheme(.dark)
    }
}
