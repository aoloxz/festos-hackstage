import SwiftUI
import WebKit
import UIKit

/// FestOS în shell nativ: aceeași aplicație ca pe web (hub, cont cu @handle, prieteni pe hartă, VYRA),
/// încărcată pe tot ecranul într-un WKWebView, cu splash, haptic nativ, cameră, locație și link-uri native.
/// Adresa serverului vine din Info.plist (FestOSServerURL); gol = serverul de pe Railway.
enum WebApp {
    static let defaultServer = "https://festos-hackstage-production.up.railway.app"
    static var server: URL {
        let s = (Bundle.main.object(forInfoDictionaryKey: "FestOSServerURL") as? String)?.trimmingCharacters(in: .whitespaces) ?? ""
        return URL(string: s.isEmpty ? defaultServer : s) ?? URL(string: defaultServer)!
    }
    /// ?noframe: pe iPad lat aplicația nu se pune în rama de telefon de pe desktop
    static func appURL(join: String? = nil) -> URL {
        var c = URLComponents(url: server.appendingPathComponent("app/"), resolvingAgainstBaseURL: false)!
        c.queryItems = [URLQueryItem(name: "noframe", value: "1"), URLQueryItem(name: "ios", value: "1")] + (join.map { [URLQueryItem(name: "join", value: $0)] } ?? [])
        return c.url!
    }
}

@MainActor @Observable final class WebAppModel {
    var loaded = false
    var failed: String?
    var pendingURL: URL?
    func open(_ url: URL) { pendingURL = url }
}

struct WebAppView: View {
    @State private var model = WebAppModel()

    var body: some View {
        ZStack {
            Theme.ink.ignoresSafeArea()
            WebAppContainer(model: model).ignoresSafeArea()
                .opacity(model.loaded ? 1 : 0)
            if !model.loaded && model.failed == nil { splash.transition(.opacity) }
            if let err = model.failed { offline(err).transition(.opacity) }
        }
        .animation(.easeOut(duration: 0.35), value: model.loaded)
        .animation(.easeOut(duration: 0.25), value: model.failed)
        .statusBarHidden(false)
        .onOpenURL { url in
            // festos://join/ABC234 -> invitația în grup
            if url.scheme == "festos", url.host == "join" { model.open(WebApp.appURL(join: url.lastPathComponent)) }
            else if url.host == WebApp.server.host { model.open(url) }
        }
    }

    private var splash: some View {
        VStack(spacing: 18) {
            Image("LogoDark").resizable().scaledToFit().frame(width: 150)
            ProgressView().tint(Theme.lime)
        }
    }

    private func offline(_ err: String) -> some View {
        VStack(spacing: 14) {
            Image(systemName: "wifi.slash").font(.system(size: 40, weight: .semibold)).foregroundStyle(Theme.lime)
            Text("Nu ne putem conecta").font(.title2.bold()).foregroundStyle(Theme.text)
            Text(err).font(.subheadline).foregroundStyle(Theme.mute).multilineTextAlignment(.center).padding(.horizontal, 32)
            Button {
                model.failed = nil; model.open(WebApp.appURL())
            } label: {
                Text("Încearcă din nou").font(.headline).foregroundStyle(.black).padding(.horizontal, 28).padding(.vertical, 14).background(Theme.lime, in: Capsule())
            }.padding(.top, 6)
        }
    }
}

struct WebAppContainer: UIViewRepresentable {
    let model: WebAppModel

    func makeCoordinator() -> Coordinator { Coordinator(model: model) }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        // service worker-ul (funcționare fără semnal) merge în WKWebView doar pe domenii din WKAppBoundDomains
        let bound = (Bundle.main.object(forInfoDictionaryKey: "WKAppBoundDomains") as? [String]) ?? []
        cfg.limitsNavigationsToAppBoundDomains = bound.contains(WebApp.server.host ?? "")
        cfg.websiteDataStore = .default()             // contul și biletele rămân salvate între porniri
        let ucc = WKUserContentController()
        ucc.add(context.coordinator, name: "haptic")
        // navigator.vibrate nu există pe iOS: îl trimitem la haptic-ul nativ
        ucc.addUserScript(WKUserScript(source: """
            (function(){ const post = ms => { try { window.webkit.messageHandlers.haptic.postMessage(Array.isArray(ms) ? ms.length : (ms || 10)); } catch(e){} return true; };
              try { Object.defineProperty(navigator, 'vibrate', { value: post, configurable: true }); } catch(e) { navigator.vibrate = post; }
              document.documentElement.classList.add('ios-app'); })();
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController = ucc

        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.isOpaque = false
        wv.backgroundColor = UIColor(red: 0.03, green: 0.02, blue: 0.06, alpha: 1)
        wv.scrollView.backgroundColor = wv.backgroundColor
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.scrollView.bounces = false
        wv.allowsBackForwardNavigationGestures = false
        wv.allowsLinkPreview = false
        wv.navigationDelegate = context.coordinator
        wv.uiDelegate = context.coordinator
        if #available(iOS 16.4, *) { wv.isInspectable = true }
        wv.customUserAgent = nil
        context.coordinator.web = wv
        wv.load(URLRequest(url: WebApp.appURL()))
        return wv
    }

    func updateUIView(_ wv: WKWebView, context: Context) {
        if let url = model.pendingURL {
            DispatchQueue.main.async { model.pendingURL = nil }
            wv.load(URLRequest(url: url))
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        let model: WebAppModel
        weak var web: WKWebView?
        private let light = UIImpactFeedbackGenerator(style: .light)
        private let rigid = UINotificationFeedbackGenerator()
        init(model: WebAppModel) { self.model = model }

        // haptic din JS: un număr = atingere scurtă, un tipar (listă) = notificare
        func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "haptic" else { return }
            let n = (message.body as? Int) ?? 1
            if n > 1 { rigid.notificationOccurred(.warning) } else { light.impactOccurred() }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            Task { @MainActor in model.failed = nil; model.loaded = true }
        }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { fail(error) }
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { fail(error) }
        private func fail(_ error: Error) {
            let e = error as NSError
            if e.code == NSURLErrorCancelled { return }
            Task { @MainActor in
                // dacă pagina e deja încărcată (ex. din cache-ul service worker-ului), rămânem pe ea
                if !model.loaded { model.failed = e.code == NSURLErrorNotConnectedToInternet ? "Nu ai semnal. Prima deschidere are nevoie de internet, apoi aplicația merge și offline." : e.localizedDescription }
            }
        }
        // după ce iOS omoară procesul web (memorie), reîncărcăm aplicația
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

        // link-urile din afara FestOS se deschid în Safari / aplicația lor (tel:, mailto:, hărți)
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { return decisionHandler(.allow) }
            let internal = url.host == WebApp.server.host || url.scheme == "about" || url.scheme == "blob" || url.scheme == "data"
            if internal { return decisionHandler(.allow) }
            if url.scheme == "festos", url.host == "join" { decisionHandler(.cancel); webView.load(URLRequest(url: WebApp.appURL(join: url.lastPathComponent))); return }
            decisionHandler(.cancel)
            UIApplication.shared.open(url)
        }
        // target=_blank
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url {
                if url.host == WebApp.server.host { webView.load(action.request) } else { UIApplication.shared.open(url) }
            }
            return nil
        }
        // camera (Fit Check, scanare bilet): permisiunea de sistem e deja cerută de iOS, nu o mai cerem a doua oară
        @available(iOS 15.0, *)
        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            decisionHandler(origin.host == WebApp.server.host ? .grant : .prompt)
        }
        // alert/confirm din pagină, ca dialoguri native
        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            present(UIAlertController(title: nil, message: message, preferredStyle: .alert), actions: [UIAlertAction(title: "OK", style: .default) { _ in completionHandler() }])
        }
        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            present(UIAlertController(title: nil, message: message, preferredStyle: .alert), actions: [
                UIAlertAction(title: "Renunț", style: .cancel) { _ in completionHandler(false) },
                UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) },
            ])
        }
        private func present(_ a: UIAlertController, actions: [UIAlertAction]) {
            actions.forEach(a.addAction)
            let root = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow?.rootViewController }.first
            var top = root; while let p = top?.presentedViewController { top = p }
            top?.present(a, animated: true)
        }
    }
}
