import Foundation
import ActivityKit

/// Starts, updates or ends the prayer Live Activity (Dynamic Island + lock screen)
/// from the latest widget data. Called whenever the app saves widget data, when it
/// becomes active, and after "Mark prayed" is tapped on the island.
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
        if let a = current.first {
            await a.update(content)
            for extra in current.dropFirst() { await extra.end(nil, dismissalPolicy: .immediate) }
        } else {
            // Only allowed while the app is open; otherwise it simply starts next time.
            _ = try? Activity.request(attributes: PrayerActivityAttributes(startedAt: Date()), content: content, pushType: nil)
        }
    }
}
