import Foundation
import Security
import WebKit

public final class SecureItems: NSObject {
    private static func query(_ key: String) -> [String: Any] {
        // The previous Capacitor adapter used KeychainSwift's default generic-password service.
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "",
            kSecAttrAccount as String: key,
            kSecAttrSynchronizable as String: false
        ]
    }

    public static func read(_ key: String) -> String {
        var request = query(key)
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecItemNotFound { return "{\"ok\":true,\"value\":null}" }
        guard status == errSecSuccess, let data = result as? Data,
              let value = String(data: data, encoding: .utf8),
              let encoded = try? JSONSerialization.data(withJSONObject: ["ok": true, "value": value]),
              let envelope = String(data: encoded, encoding: .utf8) else { return "{\"ok\":false}" }
        return envelope
    }

    public static func write(_ key: String, _ value: String) -> Bool {
        let attributes: [String: Any] = [
            kSecValueData as String: Data(value.utf8),
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        let request = query(key)
        let status = SecItemUpdate(request as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            return SecItemAdd(request.merging(attributes) { _, new in new } as CFDictionary, nil) == errSecSuccess
        }
        return status == errSecSuccess
    }

    public static func remove(_ key: String) -> Bool {
        let status = SecItemDelete(query(key) as CFDictionary)
        return status == errSecSuccess || status == errSecItemNotFound
    }

    public static func prepare(_ prefix: String, _ legacyKey: String, _ completion: @escaping (Bool) -> Void) {
        DispatchQueue.main.async {
            do {
                let support = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                           appropriateFor: nil, create: true)
                var directory = support.appendingPathComponent("MobileProInstall", isDirectory: true)
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                var attributes = URLResourceValues()
                attributes.isExcludedFromBackup = true
                try directory.setResourceValues(attributes)
                let name = Data(prefix.utf8).base64EncodedString().replacingOccurrences(of: "/", with: "_")
                let marker = directory.appendingPathComponent(name)
                if FileManager.default.fileExists(atPath: marker.path) { completion(true); return }
                LegacyInstallMarker.read(legacyKey) { existed in
                    guard let existed = existed else { completion(false); return }
                    if !existed && (!remove(prefix + "session") || !remove(prefix + "password-login")) {
                        completion(false)
                        return
                    }
                    do {
                        try Data([1]).write(to: marker, options: [.atomic, .completeFileProtection])
                        completion(true)
                    } catch { completion(false) }
                }
            } catch { completion(false) }
        }
    }
}

// Read the one nonsecret installation marker from this app's former Capacitor WebView.
// A read failure leaves Keychain untouched and can be retried after unlocking.
private final class LegacyInstallMarker: NSObject, WKURLSchemeHandler, WKNavigationDelegate {
    private static let origin = URL(string: "capacitor://localhost/__mobile_install_check")!
    private let key: String
    private var callback: ((Bool?) -> Void)?
    private var view: WKWebView?
    private var owner: LegacyInstallMarker?

    private init(_ key: String, _ callback: @escaping (Bool?) -> Void) {
        self.key = key
        self.callback = callback
    }

    static func read(_ key: String, _ callback: @escaping (Bool?) -> Void) {
        let probe = LegacyInstallMarker(key, callback)
        probe.owner = probe
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.setURLSchemeHandler(probe, forURLScheme: "capacitor")
        let view = WKWebView(frame: .zero, configuration: config)
        probe.view = view
        view.navigationDelegate = probe
        view.load(URLRequest(url: origin))
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak probe] in probe?.finish(nil) }
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard urlSchemeTask.request.url == Self.origin else {
            urlSchemeTask.didFailWithError(URLError(.unsupportedURL))
            return
        }
        let data = Data("<!doctype html><meta http-equiv='Content-Security-Policy' content=\"default-src 'none'\">".utf8)
        urlSchemeTask.didReceive(URLResponse(url: Self.origin, mimeType: "text/html", expectedContentLength: data.count, textEncodingName: "utf-8"))
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView.url == Self.origin, let json = try? JSONSerialization.data(withJSONObject: [key]),
              let keys = String(data: json, encoding: .utf8) else { finish(nil); return }
        let script = """
        (() => {
          const raw = localStorage.getItem(\(keys)[0]);
          if (raw === null) return false;
          const stored = JSON.parse(raw);
          return stored === true || (stored !== null && stored.data === true);
        })()
        """
        webView.evaluateJavaScript(script) { [weak self] value, error in
            self?.finish(error == nil ? value as? Bool : nil)
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { finish(nil) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { finish(nil) }

    private func finish(_ result: Bool?) {
        guard let callback = callback else { return }
        self.callback = nil
        view?.navigationDelegate = nil
        view = nil
        owner = nil
        callback(result)
    }
}
