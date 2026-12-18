import Foundation
import UserNotifications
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
        /// When this prayer's own time ends (Fajr: sunrise; others: the next prayer). Older states
        /// and the server's "push to start" leave it out; the widget then works it out from the saved times.
        var endsAt: Date? = nil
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
    private struct D: Codable { let times: [P]; let sunrise: Double? }
    private struct Data_: Codable {
        let city: String?; let times: [P]?; let days: [D]?; let live: Bool?
        /// minutes before a prayer the island starts (−1 = always); which prayers get it
        let liveLead: Int?; let livePrayers: [String]?
        /// this iPhone's id + secret for reporting Live Activity tokens to the server
        let lid: String?; let lkey: String?; let lurl: String?
    }

    private static func load() -> Data_? {
        guard let s = defaults.string(forKey: "widget"), let d = s.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(Data_.self, from: d)
    }

    static func liveEnabled() -> Bool { load()?.live ?? false }

    /// When the prayer that started at `at` ends: Fajr at sunrise, Isha after 4 hours (or at
    /// midnight, whichever is first), the others when the next prayer starts. Read from the
    /// 7 days of times the app saved, so it also works for a Live Activity the server started.
    static func endOf(key: String, at: Date) -> Date {
        let cal = Calendar.current
        let d = load()
        var slots: [Date] = []
        for day in d?.days ?? [] {
            let ts = day.times.map { Date(timeIntervalSince1970: $0.at / 1000) }
            if key == "fajr", let sr = day.sunrise, let f = ts.first, cal.isDate(f, inSameDayAs: at) {
                return Date(timeIntervalSince1970: sr / 1000)
            }
            slots += ts
        }
        if key == "isha" {
            let midnight = cal.startOfDay(for: at.addingTimeInterval(86400))
            return min(at.addingTimeInterval(4 * 3600), max(midnight, at.addingTimeInterval(3600)))
        }
        if let n = slots.sorted().first(where: { $0 > at.addingTimeInterval(60) }) { return n }
        // no saved data: Fajr lasts about 80 minutes, the others until the island's window ends
        return at.addingTimeInterval(key == "fajr" ? 80 * 60 : nowWindow)
    }

    /// Where to report Live Activity push tokens (so the server can start / end the island).
    static func server() -> (url: URL, id: String, key: String)? {
        guard let d = load(), let u = d.lurl, let url = URL(string: u), url.scheme == "https",
              let id = d.lid, let key = d.lkey else { return nil }
        return (url, id, key)
    }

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
        cancelCheck(key: key, day: day)
    }

    /// The app's "Have you prayed X?" notification and its "Going to pray now" follow-up are
    /// pointless once X is marked here (ids match checkId / followUpId in native.ts).
    static func cancelCheck(key: String, day: String) {
        let order = ["fajr", "dhuhr", "asr", "maghrib", "isha"]
        guard let i = order.firstIndex(of: key), let dom = Int(day.suffix(2)) else { return }
        let ids = ["\(9000 + dom * 10 + i)", "\(8900 + i)"]
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: ids)
        center.removeDeliveredNotifications(withIdentifiers: ids)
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
        let lead = data.liveLead ?? 10
        let chosen = Set(data.livePrayers ?? ["fajr", "dhuhr", "asr", "maghrib", "isha"])
        var slots: [(p: P, at: Date)] = []
        for d in data.days ?? [] { for p in d.times { slots.append((p, Date(timeIntervalSince1970: p.at / 1000))) } }
        if slots.isEmpty { for p in data.times ?? [] { slots.append((p, Date(timeIntervalSince1970: p.at / 1000))) } }
        slots.sort { $0.at < $1.at }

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
        func after(_ i: Int) -> (p: P, at: Date) { i + 1 < slots.count ? slots[i + 1] : slots[i] }

        // 1. It's prayer time (a chosen prayer started less than 45 minutes ago and isn't marked yet)
        if let pi = slots.lastIndex(where: { $0.at <= now }) {
            let p = slots[pi]
            if chosen.contains(p.p.key), cal.isDate(p.at, inSameDayAs: now), now.timeIntervalSince(p.at) < nowWindow, !isDone(p.p.key) {
                let n = after(pi)
                let ends = endOf(key: p.p.key, at: p.at)
                if now < ends {
                    let s = PrayerActivityAttributes.ContentState(mode: "now", key: p.p.key, name: p.p.name, at: p.at, prevAt: p.at,
                                                                  nextName: n.p.name, nextAt: n.at, day: today, names: names, dots: dots, city: city, endsAt: ends)
                    return (s, min(p.at.addingTimeInterval(nowWindow), ends))
                }
            }
        }
        // 2. Counting down to the next chosen prayer, only inside the chosen window (e.g. 10 minutes before)
        guard let ni = slots.firstIndex(where: { $0.at > now && chosen.contains($0.p.key) }) else { return nil }
        let next = slots[ni]
        let from: Date
        if lead >= 0 {
            if next.at.timeIntervalSince(now) > Double(lead) * 60 { return nil }
            from = next.at.addingTimeInterval(-Double(lead) * 60)
        } else {
            from = ni > 0 ? slots[ni - 1].at : next.at.addingTimeInterval(-3 * 3600)
        }
        let n = after(ni)
        let s = PrayerActivityAttributes.ContentState(mode: "next", key: next.p.key, name: next.p.name, at: next.at, prevAt: from,
                                                      nextName: n.p.name, nextAt: n.at, day: dayKey(next.at), names: names, dots: dots, city: city,
                                                      endsAt: endOf(key: next.p.key, at: next.at))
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
