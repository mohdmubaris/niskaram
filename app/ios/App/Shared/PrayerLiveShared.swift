import Foundation
import ActivityKit
import AppIntents
import WidgetKit

/// The Dynamic Island / lock-screen Live Activity: shared by the app (starts and updates it)
/// and the widget extension (draws it). The prayer times come from the same App Group data
/// the home-screen widgets use (WidgetBridge.setData).
@available(iOS 16.1, *)
struct PrayerActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        /// "next" = counting down to `name`; "now" = it is `name` time and it isn't marked yet
        var mode: String
        var key: String
        var name: String
        var at: Date
        var prevAt: Date
        var nextName: String
        var nextAt: Date
        var day: String
        var names: [String]
        var dots: [Bool]
        var city: String
    }
    var startedAt: Date
}

enum PrayerLive {
    static let group = "group.app.niskaram"
    static var defaults: UserDefaults { UserDefaults(suiteName: group) ?? .standard }
    /// Set by the app at launch: refreshes the Live Activity after "Mark prayed" is tapped on it.
    static var onMark: (() async -> Void)?
    /// How long after a prayer starts the island keeps asking "have you prayed?"
    static let nowWindow: TimeInterval = 45 * 60

    private struct P: Codable { let key: String; let name: String; let at: Double; let done: Bool? }
    private struct D: Codable { let times: [P] }
    private struct Data_: Codable { let city: String?; let times: [P]?; let days: [D]?; let live: Bool? }

    private static func load() -> Data_? {
        guard let s = defaults.string(forKey: "widget"), let d = s.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(Data_.self, from: d)
    }

    static func liveEnabled() -> Bool { load()?.live ?? false }

    static func dayKey(_ d: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX"); f.calendar = Calendar(identifier: .gregorian); f.dateFormat = "yyyy-MM-dd"
        return f.string(from: d)
    }

    // MARK: prayers marked from the island (the app saves them to the account when it next opens)

    static func mark(key: String, day: String) {
        var done = Set(defaults.stringArray(forKey: "la.done.\(day)") ?? [])
        done.insert(key)
        defaults.set(Array(done), forKey: "la.done.\(day)")
        var pending = defaults.stringArray(forKey: "la.pending") ?? []
        if !pending.contains("\(day)|\(key)") { pending.append("\(day)|\(key)") }
        defaults.set(pending, forKey: "la.pending")
    }

    static func takePending() -> [[String: String]] {
        let list = defaults.stringArray(forKey: "la.pending") ?? []
        defaults.removeObject(forKey: "la.pending")
        return list.compactMap { s in
            let parts = s.split(separator: "|").map(String.init)
            return parts.count == 2 ? ["day": parts[0], "key": parts[1]] : nil
        }
    }

    // MARK: what the island should show right now

    @available(iOS 16.1, *)
    static func compute(now: Date = Date()) -> (PrayerActivityAttributes.ContentState, Date)? {
        guard let data = load() else { return nil }
        let cal = Calendar.current
        var slots: [(p: P, at: Date)] = []
        for d in data.days ?? [] { for p in d.times { slots.append((p, Date(timeIntervalSince1970: p.at / 1000))) } }
        if slots.isEmpty { for p in data.times ?? [] { slots.append((p, Date(timeIntervalSince1970: p.at / 1000))) } }
        slots.sort { $0.at < $1.at }
        guard let ni = slots.firstIndex(where: { $0.at > now }) else { return nil }
        let next = slots[ni]
        let prev = ni > 0 ? slots[ni - 1] : nil

        let today = dayKey(now)
        let marked = Set(defaults.stringArray(forKey: "la.done.\(today)") ?? [])
        // "done" from the app only counts if that data is for today
        var appDone: [String: Bool] = [:]
        for p in data.times ?? [] where cal.isDate(Date(timeIntervalSince1970: p.at / 1000), inSameDayAs: now) { appDone[p.key] = p.done ?? false }
        let todays = slots.filter { cal.isDate($0.at, inSameDayAs: now) }
        func isDone(_ key: String) -> Bool { appDone[key] == true || marked.contains(key) }

        let names = todays.map { $0.p.name }
        let dots = todays.map { isDone($0.p.key) }
        let city = data.city ?? ""

        if let p = prev, cal.isDate(p.at, inSameDayAs: now), now.timeIntervalSince(p.at) < nowWindow, !isDone(p.p.key) {
            let prevPrev = ni > 1 ? slots[ni - 2].at : p.at.addingTimeInterval(-3600)
            let s = PrayerActivityAttributes.ContentState(mode: "now", key: p.p.key, name: p.p.name, at: p.at, prevAt: prevPrev,
                                                          nextName: next.p.name, nextAt: next.at, day: today, names: names, dots: dots, city: city)
            return (s, min(p.at.addingTimeInterval(nowWindow), next.at))
        }
        let from = prev?.at ?? next.at.addingTimeInterval(-3 * 3600)
        let after = ni + 1 < slots.count ? slots[ni + 1] : next
        let s = PrayerActivityAttributes.ContentState(mode: "next", key: next.p.key, name: next.p.name, at: next.at, prevAt: from,
                                                      nextName: after.p.name, nextAt: after.at, day: dayKey(next.at), names: names, dots: dots, city: city)
        return (s, next.at)
    }
}

/// "✓ Prayed" button on the Live Activity and the "Mark my prayers" widget (iOS 17+). Runs in the app's process.
@available(iOS 17.0, *)
struct MarkPrayedIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Mark prayed"
    static var description = IntentDescription("Marks this prayer as prayed in SalahMate.")

    @Parameter(title: "Prayer") var key: String
    @Parameter(title: "Day") var day: String

    init() {}
    init(key: String, day: String) { self.key = key; self.day = day }

    func perform() async throws -> some IntentResult {
        PrayerLive.mark(key: key, day: day)
        await PrayerLive.onMark?()
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}
