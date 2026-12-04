import Foundation
import ActivityKit

/// Starts, updates or ends the prayer Live Activity (Dynamic Island + lock screen)
/// from the latest widget data. Called whenever the app saves widget data, when it
/// becomes active, and after "Mark prayed" is tapped on the island.
///
/// The island only shows inside the window the person chose (e.g. 10 minutes before
/// a prayer, until it's marked or 45 minutes after the adhan). While the app is closed,
/// the server starts it at the right time with a "push to start" (iOS 17.2+) and ends it
/// afterwards, using the tokens reported below.
enum LiveActivityController {
    static func sync() {
        guard #available(iOS 16.2, *) else { return }
        Task { await syncNow() }
    }

    @available(iOS 16.2, *)
    static func syncNow() async {
        let current = Activity<PrayerActivityAttributes>.activities
        guard PrayerLive.liveEnabled(), ActivityAuthorizationInfo().areActivitiesEnabled,
              let now = PrayerLive.compute() else {
            for a in current { await a.end(nil, dismissalPolicy: .immediate) }
            return
        }
        let content = ActivityContent(state: now.0, staleDate: now.1, relevanceScore: 50)
        if let a = current.last {
            await a.update(content)
            for extra in current where extra.id != a.id { await extra.end(nil, dismissalPolicy: .immediate) }
        } else {
            // Only allowed while the app is open; when it's closed the server starts it.
            let attrs = PrayerActivityAttributes(startedAt: Date())
            if let a = try? Activity.request(attributes: attrs, content: content, pushType: .token) {
                watch(a)
            } else {
                _ = try? Activity.request(attributes: attrs, content: content, pushType: nil)
            }
        }
    }

    // MARK: tokens for the server

    private static var watching = Set<String>()

    /// Called once at launch (also when iOS wakes the app in the background after a push started the island).
    static func startObserving() {
        guard #available(iOS 16.2, *) else { return }
        if #available(iOS 17.2, *) {
            Task {
                for await data in Activity<PrayerActivityAttributes>.pushToStartTokenUpdates {
                    let hex = data.map { String(format: "%02x", $0) }.joined()
                    PrayerLive.defaults.set(hex, forKey: "la.startToken")
                    report(["start": hex])
                }
            }
        }
        Task {
            for a in Activity<PrayerActivityAttributes>.activities { watch(a) }
            for await a in Activity<PrayerActivityAttributes>.activityUpdates {
                // A new one (e.g. started by the server): keep only the newest.
                for other in Activity<PrayerActivityAttributes>.activities where other.id != a.id {
                    await other.end(nil, dismissalPolicy: .immediate)
                }
                watch(a)
            }
        }
    }

    @available(iOS 16.2, *)
    private static func watch(_ a: Activity<PrayerActivityAttributes>) {
        guard !watching.contains(a.id) else { return }
        watching.insert(a.id)
        Task {
            for await data in a.pushTokenUpdates {
                let hex = data.map { String(format: "%02x", $0) }.joined()
                let at = a.content.state.at
                report([
                    "update": hex,
                    "endAt": Int(at.addingTimeInterval(PrayerLive.nowWindow).timeIntervalSince1970 * 1000),
                    "slotAt": Int(at.timeIntervalSince1970 * 1000),
                ])
            }
        }
    }

    /// The push-to-start token, for the app to include in its schedule.
    static func startToken() -> String? { PrayerLive.defaults.string(forKey: "la.startToken") }

    private static func report(_ body: [String: Any]) {
        guard let s = PrayerLive.server() else { return }
        var payload = body
        payload["id"] = s.id
        payload["key"] = s.key
        var req = URLRequest(url: s.url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: payload)
        URLSession.shared.dataTask(with: req).resume()
    }
}
