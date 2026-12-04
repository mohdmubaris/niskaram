import SwiftUI
import Capacitor
import WidgetKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        SalahMateBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Registers the app's own native plugins (they live in the app target, not in npm packages).
class SalahMateBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(WidgetBridgePlugin())
        bridge?.registerPluginInstance(ScreenTimePlugin())
    }
}

/// Shared with the widget extension through the App Group.
enum WidgetStore {
    static let group = "group.app.niskaram"
    static let key = "widget"
}

/// JS: WidgetBridge.setData({ json }) → saves the widget data and refreshes every SalahMate widget.
@objc(WidgetBridgePlugin)
public class WidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetBridgePlugin"
    public let jsName = "WidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setData", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takeMarks", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveTokens", returnType: CAPPluginReturnPromise)
    ]

    @objc func setData(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else { call.reject("json missing"); return }
        UserDefaults(suiteName: WidgetStore.group)?.set(json, forKey: WidgetStore.key)
        UserDefaults.standard.set(json, forKey: WidgetStore.key)
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        LiveActivityController.sync()
        call.resolve()
    }

    /// Prayers marked with "✓ Prayed" on the Dynamic Island while the app was closed.
    @objc func takeMarks(_ call: CAPPluginCall) {
        call.resolve(["marks": PrayerLive.takePending()])
    }

    /// The Dynamic Island "push to start" token (iOS 17.2+), for the server schedule.
    @objc func liveTokens(_ call: CAPPluginCall) {
        var r: [String: Any] = [:]
        if #available(iOS 17.2, *) {
            r["supported"] = true
            if let t = LiveActivityController.startToken() { r["start"] = t }
        } else {
            r["supported"] = false
        }
        call.resolve(r)
    }
}
