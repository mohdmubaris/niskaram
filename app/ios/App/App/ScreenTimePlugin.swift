import Foundation
import SwiftUI
import Capacitor
import FamilyControls
import ManagedSettings

/// JS: ScreenTime.status / authorize / pickApps / setRules (see native.ts).
@objc(ScreenTimePlugin)
public class ScreenTimePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScreenTimePlugin"
    public let jsName = "ScreenTime"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authorize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickApps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setRules", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showApps", returnType: CAPPluginReturnPromise),
    ]

    private func statusObject(error: String? = nil) -> [String: Any] {
        var out: [String: Any] = ["available": true, "apps": 0, "categories": 0, "sites": 0]
        switch AuthorizationCenter.shared.authorizationStatus {
        case .approved: out["status"] = "approved"
        case .denied: out["status"] = "denied"
        default: out["status"] = "notDetermined"
        }
        if let s = SalahScreenTime.loadSelection() {
            out["apps"] = s.applicationTokens.count
            out["categories"] = s.categoryTokens.count
            out["sites"] = s.webDomainTokens.count
        }
        if let error = error { out["error"] = error }
        return out
    }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(statusObject())
    }

    /// Shows Apple's Screen Time permission prompt. Children need a parent to approve with their Apple ID.
    @objc func authorize(_ call: CAPPluginCall) {
        let child = call.getBool("child") ?? false
        Task { @MainActor in
            do {
                try await AuthorizationCenter.shared.requestAuthorization(for: child ? .child : .individual)
                call.resolve(self.statusObject())
            } catch {
                call.resolve(self.statusObject(error: error.localizedDescription))
            }
        }
    }

    /// Opens Apple's app picker; the choice is saved on this phone only.
    @objc func pickApps(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else { call.reject("No screen"); return }
            var host: UIViewController?
            let sheet = AppPickerSheet(initial: SalahScreenTime.loadSelection() ?? FamilyActivitySelection()) { picked in
                host?.dismiss(animated: true)
                if let picked = picked {
                    SalahScreenTime.saveSelection(picked)
                    SalahScreenTime.refresh()
                    if let r = SalahScreenTime.loadRules() { SalahScreenTime.schedule(r) }
                }
                var out = self.statusObject()
                out["saved"] = picked != nil
                call.resolve(out)
            }
            let h = UIHostingController(rootView: sheet)
            host = h
            vc.present(h, animated: true)
        }
    }

    /// Shows the chosen apps with their real names and icons. Apple only lets the app draw them
    /// itself (Label(token)); it never hands the names to us, so this is a native sheet.
    @objc func showApps(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else { call.reject("No screen"); return }
            var host: UIViewController?
            let sheet = LockedAppsSheet(selection: SalahScreenTime.loadSelection() ?? FamilyActivitySelection()) { change in
                host?.dismiss(animated: true)
                call.resolve(["change": change])
            }
            let h = UIHostingController(rootView: sheet)
            host = h
            vc.present(h, animated: true)
        }
    }

    /// The parent's rules (prayer windows, screen breaks, extra minutes) from Firestore.
    @objc func setRules(_ call: CAPPluginCall) {
        let windows: [SalahScreenTime.Window] = (call.getArray("windows") as? [[String: Any]] ?? []).compactMap { w in
            guard let s = w["start"] as? Double, let e = w["end"] as? Double, let k = w["key"] as? String else { return nil }
            return SalahScreenTime.Window(start: s, end: e, key: k)
        }
        let rules = SalahScreenTime.Rules(
            enabled: call.getBool("enabled") ?? false,
            manualUntil: call.getDouble("manualUntil") ?? 0,
            unlockUntil: call.getDouble("unlockUntil") ?? 0,
            windows: windows,
            done: (call.getArray("done") as? [String]) ?? [],
            reason: call.getString("reason") ?? "Time for salah")
        SalahScreenTime.saveRules(rules)
        if AuthorizationCenter.shared.authorizationStatus == .approved {
            SalahScreenTime.refresh()
            SalahScreenTime.schedule(rules)
        }
        call.resolve()
    }
}

/// Apple's FamilyActivityPicker in a sheet with Cancel / Save.
struct AppPickerSheet: View {
    @State private var selection: FamilyActivitySelection
    let onDone: (FamilyActivitySelection?) -> Void

    init(initial: FamilyActivitySelection, onDone: @escaping (FamilyActivitySelection?) -> Void) {
        _selection = State(initialValue: initial)
        self.onDone = onDone
    }

    var body: some View {
        NavigationView {
            FamilyActivityPicker(selection: $selection)
                .navigationTitle("Apps to lock at salah")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { onDone(nil) } }
                    ToolbarItem(placement: .confirmationAction) { Button("Save") { onDone(selection) } }
                }
        }
    }
}

/// The apps / categories / websites that lock at salah, drawn by Apple with their icons and names.
struct LockedAppsSheet: View {
    let selection: FamilyActivitySelection
    let onDone: (Bool) -> Void

    var body: some View {
        NavigationView {
            List {
                if selection.applicationTokens.isEmpty && selection.categoryTokens.isEmpty && selection.webDomainTokens.isEmpty {
                    Text("No apps chosen yet.").foregroundColor(.secondary)
                }
                if !selection.applicationTokens.isEmpty {
                    Section(header: Text("Apps (\(selection.applicationTokens.count))")) {
                        ForEach(Array(selection.applicationTokens), id: \.self) { token in
                            Label(token).labelStyle(.titleAndIcon)
                        }
                    }
                }
                if !selection.categoryTokens.isEmpty {
                    Section(header: Text("Categories (\(selection.categoryTokens.count))")) {
                        ForEach(Array(selection.categoryTokens), id: \.self) { token in
                            Label(token).labelStyle(.titleAndIcon)
                        }
                    }
                }
                if !selection.webDomainTokens.isEmpty {
                    Section(header: Text("Websites (\(selection.webDomainTokens.count))")) {
                        ForEach(Array(selection.webDomainTokens), id: \.self) { token in
                            Label(token).labelStyle(.titleAndIcon)
                        }
                    }
                }
            }
            .navigationTitle("Locked at salah")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Change") { onDone(true) } }
                ToolbarItem(placement: .confirmationAction) { Button("Done") { onDone(false) } }
            }
        }
    }
}
