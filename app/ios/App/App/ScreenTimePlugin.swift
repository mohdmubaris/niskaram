import Foundation
import SwiftUI
import Capacitor
import FamilyControls
import ManagedSettings

/// JS: ScreenTime.status / authorize / pickApps / setRules / showApps (see native.ts).
/// scope "self" = the person's own Salah Lock apps; anything else = the apps a parent locks.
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
        CAPPluginMethod(name: "setSelfLock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "selfEmergency", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "selfState", returnType: CAPPluginReturnPromise),
    ]

    public override func load() {
        // Tells the lock screen whether its "I've prayed" / "Emergency" buttons can work in this build.
        let appex = Bundle.main.builtInPlugInsURL?.appendingPathComponent("SalahMateAction.appex")
        SalahLock.defaults.set(appex.map { FileManager.default.fileExists(atPath: $0.path) } ?? false, forKey: "sl.hasAction")
        SalahLock.refresh()
    }

    private func isSelf(_ call: CAPPluginCall) -> Bool { call.getString("scope") == "self" }
    private func selection(_ own: Bool) -> FamilyActivitySelection? { own ? SalahLock.loadSelection() : SalahScreenTime.loadSelection() }

    private func statusObject(error: String? = nil, own: Bool = false) -> [String: Any] {
        var out: [String: Any] = ["available": true, "apps": 0, "categories": 0, "sites": 0]
        switch AuthorizationCenter.shared.authorizationStatus {
        case .approved: out["status"] = "approved"
        case .denied: out["status"] = "denied"
        default: out["status"] = "notDetermined"
        }
        out["buttons"] = SalahLock.defaults.bool(forKey: "sl.hasAction")
        if let s = selection(own) {
            out["apps"] = s.applicationTokens.count
            out["categories"] = s.categoryTokens.count
            out["sites"] = s.webDomainTokens.count
        }
        if let error = error { out["error"] = error }
        return out
    }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(statusObject(own: isSelf(call)))
    }

    /// Shows Apple's Screen Time permission prompt. Children need a parent to approve with their Apple ID.
    @objc func authorize(_ call: CAPPluginCall) {
        let child = call.getBool("child") ?? false
        let own = isSelf(call)
        Task { @MainActor in
            do {
                try await AuthorizationCenter.shared.requestAuthorization(for: child ? .child : .individual)
                call.resolve(self.statusObject(own: own))
            } catch {
                call.resolve(self.statusObject(error: error.localizedDescription, own: own))
            }
        }
    }

    /// Opens Apple's app picker; the choice is saved on this phone only.
    @objc func pickApps(_ call: CAPPluginCall) {
        let own = isSelf(call)
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else { call.reject("No screen"); return }
            var host: UIViewController?
            let sheet = AppPickerSheet(initial: self.selection(own) ?? FamilyActivitySelection(),
                                       title: own ? "Apps to lock until I pray" : "Apps to lock at salah") { picked in
                host?.dismiss(animated: true)
                if let picked = picked {
                    if own {
                        SalahLock.saveSelection(picked)
                        if let c = SalahLock.loadConfig() { SalahLockSchedule.apply(c) }
                        SalahLock.refresh()
                    } else {
                        SalahScreenTime.saveSelection(picked)
                        SalahScreenTime.refresh()
                        if let r = SalahScreenTime.loadRules() { SalahScreenTime.schedule(r) }
                    }
                }
                var out = self.statusObject(own: own)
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
        let own = isSelf(call)
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else { call.reject("No screen"); return }
            var host: UIViewController?
            let sheet = LockedAppsSheet(selection: self.selection(own) ?? FamilyActivitySelection(),
                                        title: own ? "Locked until I pray" : "Locked at salah",
                                        canChange: call.getBool("canChange") ?? true) { change in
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

extension ScreenTimePlugin {
    /// Salah Lock settings from the app (see SelfLockConfig in native.ts).
    @objc func setSelfLock(_ call: CAPPluginCall) {
        let windows: [SalahLock.Window] = (call.getArray("windows") as? [[String: Any]] ?? []).compactMap { w in
            guard let k = w["key"] as? String, let n = w["name"] as? String,
                  let s = (w["start"] as? NSNumber)?.intValue, let e = (w["end"] as? NSNumber)?.intValue else { return nil }
            return SalahLock.Window(key: k, name: n, start: s, end: e)
        }
        let c = SalahLock.Config(
            on: call.getBool("on") ?? false,
            windows: windows,
            done: (call.getArray("done") as? [String]) ?? [],
            excusedDay: call.getString("excusedDay") ?? "",
            emergencyMin: call.getInt("emergencyMin") ?? 3,
            emergencyPerDay: call.getInt("emergencyPerDay") ?? 3)
        SalahLock.saveConfig(c)
        if AuthorizationCenter.shared.authorizationStatus == .approved {
            SalahLockSchedule.apply(c)
            SalahLock.refresh()
        }
        call.resolve(selfStateObject())
    }

    /// Opens the person's own locked apps for a few minutes (counted per day).
    @objc func selfEmergency(_ call: CAPPluginCall) {
        let mins = call.getInt("minutes") ?? (SalahLock.loadConfig()?.emergencyMin ?? 3)
        var out = selfStateObject()
        if let until = SalahLock.useEmergency(minutes: mins) {
            SalahLockSchedule.emergency(until: until)
            SalahLock.refresh()
            out = selfStateObject()
            out["ok"] = true
        } else {
            out["ok"] = false
        }
        call.resolve(out)
    }

    @objc func selfState(_ call: CAPPluginCall) {
        SalahLock.refresh()
        call.resolve(selfStateObject())
    }

    private func selfStateObject() -> [String: Any] {
        var out: [String: Any] = [
            "emergencyUntil": SalahLock.emergencyUntil(),
            "emergencyLeft": SalahLock.emergencyLeft(),
            "buttons": SalahLock.defaults.bool(forKey: "sl.hasAction"),
        ]
        if let w = SalahLock.lockedPrayer() { out["locked"] = w.key } else { out["locked"] = "" }
        return out
    }
}

/// Apple's FamilyActivityPicker in a sheet with Cancel / Save.
struct AppPickerSheet: View {
    @State private var selection: FamilyActivitySelection
    let title: String
    let onDone: (FamilyActivitySelection?) -> Void

    init(initial: FamilyActivitySelection, title: String, onDone: @escaping (FamilyActivitySelection?) -> Void) {
        _selection = State(initialValue: initial)
        self.title = title
        self.onDone = onDone
    }

    var body: some View {
        NavigationView {
            FamilyActivityPicker(selection: $selection)
                .navigationTitle(title)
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
    let title: String
    let canChange: Bool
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
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Change") { onDone(true) }.disabled(!canChange) }
                ToolbarItem(placement: .confirmationAction) { Button("Done") { onDone(false) } }
            }
        }
    }
}
