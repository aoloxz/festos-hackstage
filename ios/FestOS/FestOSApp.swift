import SwiftUI
import UserNotifications

@main
struct FestOSApp: App {
    @State private var store = FestStore()
    static let native = Bundle.main.object(forInfoDictionaryKey: "FestOSNativeUI") as? Bool == true
    init() {
        UNUserNotificationCenter.current().delegate = ForegroundNotifications.shared
        UIDevice.current.isBatteryMonitoringEnabled = true
    }
    var body: some Scene {
        WindowGroup {
            Group {
                // FestOSNativeUI = YES în Info.plist pornește ecranele SwiftUI vechi (Bluetooth, Multipeer);
                // implicit aplicația e FestOS-ul complet (hub, conturi, prieteni, VYRA) într-un shell nativ
                if Self.native { RootView() } else { WebAppView() }
            }
                .environment(store)
                .preferredColorScheme(.dark)
                .tint(Theme.lime)
                // invitație: festos://join/ABC234 (din pagina web a invitației)
                .onOpenURL { url in
                    guard Self.native, url.scheme == "festos", url.host == "join" else { return } // în shell-ul web o preia WebAppView
                    let code = url.lastPathComponent
                    Task {
                        do { try await store.cloudJoin(code) } catch { store.show("Invitația nu a mers", error.localizedDescription) }
                    }
                }
        }
    }
}
