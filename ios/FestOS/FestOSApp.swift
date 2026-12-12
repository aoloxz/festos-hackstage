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
        }
    }
}
