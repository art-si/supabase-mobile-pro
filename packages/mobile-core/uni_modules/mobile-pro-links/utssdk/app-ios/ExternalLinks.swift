import UIKit

public final class ExternalLinks: NSObject {
    public static func open(_ value: String, _ completion: @escaping (Bool) -> Void) {
        guard let url = URL(string: value),
              let scheme = url.scheme?.lowercased(),
              scheme == "mailto" || (["https", "http"].contains(scheme) && url.host != nil) ||
              (scheme == "baidumap" && url.host == "map" && ["/marker", "/direction", "/geocoder"].contains(url.path)) else {
            completion(false)
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:], completionHandler: completion)
        }
    }
}
