import Foundation
import CoreLocation
import CoreBluetooth
import MultipeerConnectivity
import UserNotifications
import AVFoundation
import Observation
import UIKit

// MARK: - Localizare (când e aplicația deschisă)
@Observable
final class LocationService: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    var status: CLAuthorizationStatus = .notDetermined
    var last: CLLocation?
    @ObservationIgnored var onUpdate: ((CLLocation) -> Void)?

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.distanceFilter = 3
        status = manager.authorizationStatus
    }
    func request() {
        if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() }
        else if granted { manager.startUpdatingLocation() }
    }
    var granted: Bool { status == .authorizedWhenInUse || status == .authorizedAlways }
    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        status = m.authorizationStatus
        if granted { m.startUpdatingLocation() }
    }
    func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        guard let l = locs.last, l.horizontalAccuracy >= 0, l.horizontalAccuracy < 80 else { return }
        last = l
        DispatchQueue.main.async { self.onUpdate?(l) }
    }
}

// MARK: - Notificări locale
@Observable
final class NotificationService {
    var granted = false
    init() { UNUserNotificationCenter.current().getNotificationSettings { s in DispatchQueue.main.async { self.granted = s.authorizationStatus == .authorized } } }
    func request() async -> Bool {
        let ok = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        await MainActor.run { granted = ok }
        return ok
    }
    func send(title: String, body: String, after: TimeInterval = 0.5) {
        guard granted else { return }
        let c = UNMutableNotificationContent()
        c.title = title; c.body = body; c.sound = .default
        let r = UNNotificationRequest(identifier: UUID().uuidString, content: c, trigger: UNTimeIntervalNotificationTrigger(timeInterval: max(0.5, after), repeats: false))
        UNUserNotificationCenter.current().add(r)
    }
}

/// Arată notificările și când aplicația e deschisă.
final class ForegroundNotifications: NSObject, UNUserNotificationCenterDelegate {
    static let shared = ForegroundNotifications()
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification) async -> UNNotificationPresentationOptions { [.banner, .sound] }
}

// MARK: - Cameră
enum CameraPermission {
    static func request() async -> Bool { await AVCaptureDevice.requestAccess(for: .video) }
}

// MARK: - Mesaje între telefoane
struct PeerMessage: Codable {
    enum Kind: String, Codable { case location, sos, cardOffer }
    var kind: Kind
    var lat: Double?
    var lon: Double?
    var battery: Int?
    var artist: String?
}

/// Squad offline: MultipeerConnectivity folosește Bluetooth și Wi-Fi peer-to-peer, fără internet și fără router.
@Observable
final class PeerService: NSObject, MCSessionDelegate, MCNearbyServiceAdvertiserDelegate, MCNearbyServiceBrowserDelegate {
    static let serviceType = "festos-squad"
    struct Member { var name: String; var lat: Double; var lon: Double; var battery: Int; var seen: Date; var via: String }

    var members: [String: Member] = [:]
    var connected: [String] = []
    var running = false
    @ObservationIgnored var onMessage: ((PeerMessage, String) -> Void)?

    @ObservationIgnored private var peerID: MCPeerID?
    @ObservationIgnored private var session: MCSession?
    @ObservationIgnored private var advertiser: MCNearbyServiceAdvertiser?
    @ObservationIgnored private var browser: MCNearbyServiceBrowser?

    func start(name: String) {
        guard !running else { return }
        let id = MCPeerID(displayName: String(name.prefix(30)))
        let s = MCSession(peer: id, securityIdentity: nil, encryptionPreference: .required)
        s.delegate = self
        let adv = MCNearbyServiceAdvertiser(peer: id, discoveryInfo: ["app": "festos"], serviceType: Self.serviceType)
        adv.delegate = self; adv.startAdvertisingPeer()
        let br = MCNearbyServiceBrowser(peer: id, serviceType: Self.serviceType)
        br.delegate = self; br.startBrowsingForPeers()
        peerID = id; session = s; advertiser = adv; browser = br
        running = true
    }
    func stop() {
        advertiser?.stopAdvertisingPeer(); browser?.stopBrowsingForPeers(); session?.disconnect()
        advertiser = nil; browser = nil; session = nil
        running = false; connected = []
    }
    func send(_ m: PeerMessage) {
        guard let s = session, !s.connectedPeers.isEmpty, let d = try? JSONEncoder().encode(m) else { return }
        try? s.send(d, toPeers: s.connectedPeers, with: .reliable)
    }
    func broadcastLocation(_ l: CLLocation, battery: Int) {
        send(PeerMessage(kind: .location, lat: l.coordinate.latitude, lon: l.coordinate.longitude, battery: battery))
    }

    // MCSessionDelegate
    func session(_ s: MCSession, peer: MCPeerID, didChange state: MCSessionState) {
        DispatchQueue.main.async { self.connected = s.connectedPeers.map(\.displayName) }
    }
    func session(_ s: MCSession, didReceive data: Data, fromPeer peer: MCPeerID) {
        guard let m = try? JSONDecoder().decode(PeerMessage.self, from: data) else { return }
        DispatchQueue.main.async {
            if m.kind == .location, let lat = m.lat, let lon = m.lon {
                self.members[peer.displayName] = Member(name: peer.displayName, lat: lat, lon: lon, battery: m.battery ?? 0, seen: .now, via: "Bluetooth/Wi-Fi direct")
            }
            self.onMessage?(m, peer.displayName)
        }
    }
    func session(_ s: MCSession, didReceive stream: InputStream, withName: String, fromPeer: MCPeerID) {}
    func session(_ s: MCSession, didStartReceivingResourceWithName: String, fromPeer: MCPeerID, with: Progress) {}
    func session(_ s: MCSession, didFinishReceivingResourceWithName: String, fromPeer: MCPeerID, at: URL?, withError: Error?) {}

    // Advertiser: acceptăm doar telefoane FestOS (în producție: cod de grup + confirmare în UI)
    func advertiser(_ a: MCNearbyServiceAdvertiser, didReceiveInvitationFromPeer peer: MCPeerID, withContext: Data?, invitationHandler: @escaping (Bool, MCSession?) -> Void) {
        invitationHandler(true, session)
    }
    // Browser: invităm automat; cel cu numele "mai mic" invită, ca să nu se dubleze conexiunea
    func browser(_ b: MCNearbyServiceBrowser, foundPeer peer: MCPeerID, withDiscoveryInfo info: [String: String]?) {
        guard let s = session, let me = peerID, me.displayName < peer.displayName || me.displayName == peer.displayName else { return }
        b.invitePeer(peer, to: s, withContext: nil, timeout: 20)
    }
    func browser(_ b: MCNearbyServiceBrowser, lostPeer peer: MCPeerID) {}
}

// MARK: - Bluetooth LE: radar de proximitate (cât de aproape e un prieten, din puterea semnalului)
@Observable
final class BLEProximity: NSObject, CBCentralManagerDelegate, CBPeripheralManagerDelegate {
    static let service = CBUUID(string: "6E1B0001-F35C-4A4B-9C1A-F357F00D0A10")
    var nearby: [String: (rssi: Int, seen: Date)] = [:]
    var state: CBManagerState = .unknown
    @ObservationIgnored private var central: CBCentralManager?
    @ObservationIgnored private var peripheral: CBPeripheralManager?
    @ObservationIgnored private var name = "FestOS"

    func start(name: String) {
        self.name = "FO-" + String(name.prefix(12))
        if central == nil { central = CBCentralManager(delegate: self, queue: nil) }
        if peripheral == nil { peripheral = CBPeripheralManager(delegate: self, queue: nil) }
    }
    func stop() { central?.stopScan(); peripheral?.stopAdvertising(); central = nil; peripheral = nil; nearby = [:] }

    func centralManagerDidUpdateState(_ c: CBCentralManager) {
        state = c.state
        if c.state == .poweredOn { c.scanForPeripherals(withServices: [Self.service], options: [CBCentralManagerScanOptionAllowDuplicatesKey: true]) }
    }
    func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData ad: [String: Any], rssi: NSNumber) {
        let n = (ad[CBAdvertisementDataLocalNameKey] as? String) ?? p.name ?? "FestOS"
        guard rssi.intValue < 0 else { return }
        nearby[n.replacingOccurrences(of: "FO-", with: "")] = (rssi.intValue, .now)
    }
    func peripheralManagerDidUpdateState(_ p: CBPeripheralManager) {
        if p.state == .poweredOn {
            p.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [Self.service], CBAdvertisementDataLocalNameKey: name])
        }
    }
    /// estimare grosieră a distanței în metri (model log-distance, putere de referință -59 dBm la 1 m)
    static func meters(_ rssi: Int) -> Double { pow(10, Double(-59 - rssi) / 20) }
}
