import SwiftUI
import CoreLocation

/// Primul ecran: fiecare permisiune cerută separat, cu motivul spus clar. Nimic nu e obligatoriu.
struct OnboardingView: View {
    @Environment(FestStore.self) private var store

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Image("LogoDark").resizable().scaledToFit().frame(width: 170)
                Text("Festivalul tău,\nfără cozi și fără griji.").font(Theme.display(32)).padding(.top, 26)
                Text("\(FestData.festivalName) 2027 · \(FestData.dates). Alege ce ne lași să folosim; poți schimba oricând din Squad → Permisiuni.")
                    .foregroundStyle(Theme.mute).padding(.top, 10)
                VStack(spacing: 10) { PermissionList() }.padding(.top, 18)
                Button("Intră în festival") { withAnimation { store.saved.onboarded = true } }
                    .buttonStyle(GradButtonStyle()).padding(.top, 24)
                Text("Demo Hackstage · festival, artiști și date fictive").font(.system(size: 12)).foregroundStyle(Theme.mute)
                    .frame(maxWidth: .infinity).padding(.top, 10)
            }
            .padding(22)
        }
        .background(RadialGradient(colors: [Color(hex: "#2a0f6b"), Theme.ink], center: .top, startRadius: 0, endRadius: 600).ignoresSafeArea())
        .preferredColorScheme(.dark)
    }
}

struct PermissionList: View {
    @Environment(FestStore.self) private var store
    var body: some View {
        PermRow(key: "location", symbol: "location.fill", title: "Localizare", text: "Îți arătăm unde ești pe hartă și cel mai scurt drum. Doar cât e aplicația deschisă.") {
            store.location.request(); return true
        }
        PermRow(key: "notifications", symbol: "bell.badge.fill", title: "Notificări", text: "Alertă de caniculă cu cea mai apropiată apă gratuită, SOS de la grup, ghicitori pentru comori.") {
            await store.notifier.request()
        }
        PermRow(key: "camera", symbol: "camera.fill", title: "Cameră", text: "Pentru Fit Check și after-movie. Nimic nu se publică fără să apeși tu.") {
            await CameraPermission.request()
        }
        PermRow(key: "nearby", symbol: "antenna.radiowaves.left.and.right", title: "Prieteni prin Bluetooth", text: "Vă găsiți în grup și fără semnal, telefon la telefon, doar cu acordul fiecăruia.") {
            store.ble.start(name: store.saved.displayName); return true
        }
        PermRow(key: "analytics", symbol: "waveform.path.ecg", title: "CrowdPulse anonim", text: "Prezența ta la scene, agregată și fără nume, ajută festivalul să aleagă line-up-ul de anul viitor.") { true }
    }
}

struct PermRow: View {
    @Environment(FestStore.self) private var store
    let key: String, symbol: String, title: String, text: String
    let ask: () async -> Bool
    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: symbol).font(.system(size: 17, weight: .semibold)).frame(width: 40, height: 40)
                .background(Theme.violet.opacity(0.3), in: RoundedRectangle(cornerRadius: 13, style: .continuous))
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(Theme.display(15, .bold))
                Text(text).font(.system(size: 13)).foregroundStyle(Theme.mute)
                if store.saved.consent[key] == true {
                    Label("Permis", systemImage: "checkmark").font(.system(size: 13, weight: .bold)).foregroundStyle(Theme.ok).padding(.top, 6)
                } else {
                    HStack {
                        Button("Permite") { Task { let ok = await ask(); store.saved.consent[key] = ok } }.buttonStyle(GradButtonStyle(small: true))
                        Text("sau mai târziu").font(.system(size: 13)).foregroundStyle(Theme.mute)
                    }.padding(.top, 8)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(14)
        .background(.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.line))
    }
}
