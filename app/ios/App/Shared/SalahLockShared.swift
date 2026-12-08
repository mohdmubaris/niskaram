import Foundation
import UserNotifications
import FamilyControls
import ManagedSettings

/// "Salah Lock": the person locks their OWN chosen apps at prayer time until they confirm they prayed.
/// Kept apart from the parent's rules (SalahScreenTime): its own apps, its own settings, its own
/// shield store, so a child can have both. Shared by the app, the monitor, the shield screen
/// and the shield buttons (all read the same App Group).
enum SalahLock {
    static let group = "group.app.niskaram"
    static var defaults: UserDefaults { UserDefaults(suiteName: group) ?? .standard }
    static let store = ManagedSettingsStore(named: ManagedSettingsStore.Name("self"))

    // MARK: chosen apps (opaque Apple tokens; they never leave this phone)

    static func loadSelection() -> FamilyActivitySelection? {
        guard let data = defaults.data(forKey: "sl.selection") else { return nil }
        return try? JSONDecoder().decode(FamilyActivitySelection.self, from: data)
    }

    static func saveSelection(_ s: FamilyActivitySelection) {
        if let data = try? JSONEncoder().encode(s) { defaults.set(data, forKey: "sl.selection") }
    }

    static func hasApps() -> Bool {
        guard let s = loadSelection() else { return false }
        return !(s.applicationTokens.isEmpty && s.categoryTokens.isEmpty && s.webDomainTokens.isEmpty)
    }

    /// Something to lock: the chosen apps, or (with the shield buttons in the build, so the person
    /// can always open them again) every app until they choose. Salah Lock never sits there doing
    /// nothing just because the apps weren't picked yet.
    static func canLock() -> Bool { hasApps() || defaults.bool(forKey: "sl.hasAction") }

    // MARK: the honest second step on the shield ("Did you really pray?")

    static func startConfirm(_ key: String, now: Date = Date()) {
        defaults.set("\(key)|\(now.timeIntervalSince1970)", forKey: "sl.confirm")
    }

    static func clearConfirm() { defaults.removeObject(forKey: "sl.confirm") }

    /// True for a minute after the first "I've prayed" tap for this prayer.
    static func isConfirming(_ key: String, _ now: Date = Date()) -> Bool {
        guard let v = defaults.string(forKey: "sl.confirm") else { return false }
        let parts = v.split(separator: "|")
        guard parts.count == 2, String(parts[0]) == key, let t = Double(parts[1]) else { return false }
        return now.timeIntervalSince1970 - t < 60
    }

    // MARK: settings from the app (mirrors SelfLockConfig in native.ts)

    /// One prayer's daily lock: from `start` to `end`, minutes after local midnight.
    struct Window: Codable { let key: String; let name: String; let start: Int; let end: Int }
    struct Config: Codable {
        var on: Bool
        var windows: [Window]
        /// prayers already prayed: "yyyy-MM-dd:dhuhr"
        var done: [String]
        /// a day that doesn't lock (travel, illness, a sister's period): "yyyy-MM-dd"
        var excusedDay: String
        var emergencyMin: Int
        var emergencyPerDay: Int
    }

    static func loadConfig() -> Config? {
        guard let data = defaults.data(forKey: "sl.config") else { return nil }
        return try? JSONDecoder().decode(Config.self, from: data)
    }

    static func saveConfig(_ c: Config) {
        if let data = try? JSONEncoder().encode(c) { defaults.set(data, forKey: "sl.config") }
    }

    static func dayKey(_ d: Date = Date()) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX"); f.calendar = Calendar(identifier: .gregorian); f.dateFormat = "yyyy-MM-dd"
        return f.string(from: d)
    }

    // MARK: emergency minutes (counted per day on this phone)

    static func emergencyUntil() -> Double { defaults.double(forKey: "sl.em.until") }

    static func emergencyUsed(_ now: Date = Date()) -> Int {
        defaults.string(forKey: "sl.em.day") == dayKey(now) ? defaults.integer(forKey: "sl.em.used") : 0
    }

    static func emergencyLeft(_ now: Date = Date()) -> Int {
        max(0, (loadConfig()?.emergencyPerDay ?? 3) - emergencyUsed(now))
    }

    /// Opens the apps for a few minutes. Returns the end time, or nil when none are left today.
    @discardableResult
    static func useEmergency(minutes: Int, now: Date = Date()) -> Date? {
        guard emergencyLeft(now) > 0 else { return nil }
        let until = now.addingTimeInterval(Double(max(1, min(minutes, 10))) * 60)
        defaults.set(dayKey(now), forKey: "sl.em.day")
        defaults.set(emergencyUsed(now) + 1, forKey: "sl.em.used")
        defaults.set(until.timeIntervalSince1970 * 1000, forKey: "sl.em.until")
        return until
    }

    // MARK: marking a prayer from outside the app (the shield's "I've prayed" button)

    /// Same storage as the Dynamic Island's "Prayed" button: the app saves it to the account when it next opens.
    static func markPrayed(key: String, now: Date = Date()) {
        let day = dayKey(now)
        var done = Set(defaults.stringArray(forKey: "la.done.\(day)") ?? [])
        done.insert(key)
        defaults.set(Array(done), forKey: "la.done.\(day)")
        var pending = defaults.stringArray(forKey: "la.pending") ?? []
        if !pending.contains("\(day)|\(key)") { pending.append("\(day)|\(key)") }
        defaults.set(pending, forKey: "la.pending")
        cancelCheck(key: key, day: day)
    }

    /// The app's "Have you prayed X?" notification and its "Going to pray now" follow-up are
    /// pointless once X is marked (ids match checkId / followUpId in native.ts; same as PrayerLive).
    static func cancelCheck(key: String, day: String) {
        let order = ["fajr", "dhuhr", "asr", "maghrib", "isha"]
        guard let i = order.firstIndex(of: key), let dom = Int(day.suffix(2)) else { return }
        let ids = [String(9000 + dom * 10 + i), String(8900 + i)]
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: ids)
        center.removeDeliveredNotifications(withIdentifiers: ids)
    }

    // MARK: is it locked right now?

    /// The prayer whose lock window covers `now` and that hasn't been prayed yet (ignores emergency minutes).
    static func duePrayer(_ c: Config, at now: Date = Date()) -> Window? {
        guard c.on, c.excusedDay != dayKey(now) else { return nil }
        let comps = Calendar.current.dateComponents([.hour, .minute, .second], from: now.addingTimeInterval(20))
        let secs = (comps.hour ?? 0) * 3600 + (comps.minute ?? 0) * 60 + (comps.second ?? 0)
        let today = dayKey(now)
        let marked = Set(defaults.stringArray(forKey: "la.done.\(today)") ?? [])
        return c.windows.first { w in
            secs >= w.start * 60 && secs < w.end * 60 && !c.done.contains("\(today):\(w.key)") && !marked.contains(w.key)
        }
    }

    static func lockedPrayer(at now: Date = Date()) -> Window? {
        guard let c = loadConfig(), canLock() else { return nil }
        if emergencyUntil() - now.timeIntervalSince1970 * 1000 > 5000 { return nil }
        return duePrayer(c, at: now)
    }

    /// Turn this person's own shield on or off to match the settings (called by the app, the monitor and the shield buttons).
    static func refresh() {
        guard lockedPrayer() != nil else { store.clearAllSettings(); return }
        guard let s = loadSelection(), hasApps() else {
            // No apps chosen yet: every app waits (Apple keeps calls and Settings open).
            store.shield.applications = nil
            store.shield.webDomains = nil
            store.shield.applicationCategories = .all()
            store.shield.webDomainCategories = .all()
            return
        }
        store.shield.applications = s.applicationTokens.isEmpty ? nil : s.applicationTokens
        store.shield.applicationCategories = s.categoryTokens.isEmpty ? nil : .specific(s.categoryTokens)
        store.shield.webDomains = s.webDomainTokens.isEmpty ? nil : s.webDomainTokens
        store.shield.webDomainCategories = s.categoryTokens.isEmpty ? nil : .specific(s.categoryTokens)
    }
}
