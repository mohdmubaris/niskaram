import Foundation
import FamilyControls
import ManagedSettings
import DeviceActivity

/// Shared by the app and the Screen Time monitor extension (both read the same App Group).
enum SalahScreenTime {
    static let group = "group.app.niskaram"
    static var defaults: UserDefaults { UserDefaults(suiteName: group) ?? .standard }
    static let store = ManagedSettingsStore(named: ManagedSettingsStore.Name("salah"))

    // MARK: chosen apps (opaque Apple tokens; they never leave this phone)

    static func loadSelection() -> FamilyActivitySelection? {
        guard let data = defaults.data(forKey: "st.selection") else { return nil }
        return try? JSONDecoder().decode(FamilyActivitySelection.self, from: data)
    }

    static func saveSelection(_ s: FamilyActivitySelection) {
        if let data = try? JSONEncoder().encode(s) { defaults.set(data, forKey: "st.selection") }
    }

    // MARK: rules from the parent (mirrors LockRules in native.ts)

    struct Window: Codable { let start: Double; let end: Double; let key: String }
    struct Rules: Codable {
        var enabled: Bool
        var manualUntil: Double
        var unlockUntil: Double
        var windows: [Window]
        var done: [String]
        var reason: String
    }

    static func loadRules() -> Rules? {
        guard let data = defaults.data(forKey: "st.rules") else { return nil }
        return try? JSONDecoder().decode(Rules.self, from: data)
    }

    static func saveRules(_ r: Rules) {
        if let data = try? JSONEncoder().encode(r) { defaults.set(data, forKey: "st.rules") }
    }

    /// Should the chosen apps be locked right now?
    static func shouldLock(_ r: Rules, at now: Date = Date()) -> Bool {
        let ms = now.timeIntervalSince1970 * 1000
        if r.unlockUntil > ms { return false }
        if r.manualUntil > ms { return true }
        guard r.enabled else { return false }
        return r.windows.contains { ms >= $0.start && ms < $0.end && !r.done.contains($0.key) }
    }

    /// Turn Apple's shield on (chosen apps, categories and websites) or off.
    static func applyShield(_ on: Bool) {
        guard on, let s = loadSelection() else { store.clearAllSettings(); return }
        store.shield.applications = s.applicationTokens.isEmpty ? nil : s.applicationTokens
        store.shield.applicationCategories = s.categoryTokens.isEmpty ? nil : .specific(s.categoryTokens)
        store.shield.webDomains = s.webDomainTokens.isEmpty ? nil : s.webDomainTokens
        store.shield.webDomainCategories = s.categoryTokens.isEmpty ? nil : .specific(s.categoryTokens)
    }

    /// Re-check the rules and apply/clear the shield (called by the app and by the monitor extension).
    static func refresh() {
        guard let r = loadRules() else { applyShield(false); return }
        applyShield(shouldLock(r))
    }

    /// Ask iOS to wake the monitor extension at every lock start/end, so locking keeps working
    /// while SalahMate is closed. (Apple allows up to 20 schedules, each at least 15 minutes:
    /// up to 12 here, 6 for Salah Lock.)
    static func schedule(_ r: Rules) {
        let center = DeviceActivityCenter()
        // only this lock's schedules: Salah Lock ("sl-…") keeps its own
        // (an empty list would stop every schedule, so only call it with names)
        let mine = center.activities.filter { $0.rawValue.hasPrefix("salah-") }
        if !mine.isEmpty { center.stopMonitoring(mine) }
        let now = Date().timeIntervalSince1970 * 1000
        var spans: [(Double, Double, String)] = []
        if r.manualUntil > now { spans.append((now, r.manualUntil, "manual")) }
        if r.enabled {
            for w in r.windows where w.end > now && !r.done.contains(w.key) {
                let start = max(w.start, r.unlockUntil, now)
                if w.end > start { spans.append((start, w.end, w.key)) }
            }
        }
        let cal = Calendar.current
        for (i, span) in spans.prefix(12).enumerated() {
            let startMs = max(span.0, now + 1000)
            let endMs = max(span.1, startMs + 15 * 60000) // Apple's minimum interval is 15 minutes
            let comps: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
            let schedule = DeviceActivitySchedule(
                intervalStart: cal.dateComponents(comps, from: Date(timeIntervalSince1970: startMs / 1000)),
                intervalEnd: cal.dateComponents(comps, from: Date(timeIntervalSince1970: endMs / 1000)),
                repeats: false)
            try? center.startMonitoring(DeviceActivityName("salah-\(i)"), during: schedule)
        }
    }
}
