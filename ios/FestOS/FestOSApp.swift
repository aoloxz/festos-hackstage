import SwiftUI
import UserNotifications

@main
struct FestOSApp: App {
    @State private var store = FestStore()
    init() {
        UNUserNotificationCenter.current().delegate = ForegroundNotifications.shared
        UIDevice.current.isBatteryMonitoringEnabled = true
    }
    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .preferredColorScheme(.dark)
                .tint(Theme.magenta)
                // invitație: festos://join/ABC234 (din pagina web a invitației)
                .onOpenURL { url in
                    guard url.scheme == "festos", url.host == "join" else { return }
                    let code = url.lastPathComponent
                    Task {
                        do { try await store.cloudJoin(code) } catch { store.show("Invitația nu a mers", error.localizedDescription) }
                    }
                }
        }
    }
}
