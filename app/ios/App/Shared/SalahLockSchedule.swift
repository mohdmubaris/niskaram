import Foundation
import DeviceActivity

/// Wakes the monitor extension for Salah Lock while SalahMate is closed. Used by the app and the
/// shield buttons. Prayer windows repeat every day ("sl-fajr" …), so the lock keeps working even
/// if the app isn't opened for a while (times are refreshed each time it is). Apple allows 20
/// schedules per app: 5 here + 1 emergency, the parent's rules use up to 12.
enum SalahLockSchedule {
    static func apply(_ c: SalahLock.Config) {
        let center = DeviceActivityCenter()
        // (an empty list would stop every schedule, the parent's too, so only call it with names)
        let mine = center.activities.filter { $0.rawValue.hasPrefix("sl-") && $0.rawValue != "sl-emergency" }
        if !mine.isEmpty { center.stopMonitoring(mine) }
        guard c.on, SalahLock.hasApps() else { return }
        for w in c.windows.prefix(5) {
            let start = max(0, min(w.start, 1439)), end = max(0, min(w.end, 1439))
            guard end - start >= 15 else { continue } // Apple's minimum is 15 minutes
            let schedule = DeviceActivitySchedule(
                intervalStart: DateComponents(hour: start / 60, minute: start % 60),
                intervalEnd: DateComponents(hour: end / 60, minute: end % 60),
                repeats: true)
            try? center.startMonitoring(DeviceActivityName("sl-\(w.key)"), during: schedule)
        }
    }

    /// Emergency minutes: Apple's shortest schedule is 15 minutes, so this runs 15 minutes and
    /// asks for an early warning when the emergency minutes are over; that re-locks the apps.
    static func emergency(until: Date, now: Date = Date()) {
        let center = DeviceActivityCenter()
        let name = DeviceActivityName("sl-emergency")
        center.stopMonitoring([name])
        let cal = Calendar.current
        let comps: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
        let start = now.addingTimeInterval(1)
        let mins = max(1, min(14, Int((until.timeIntervalSince(now) / 60).rounded())))
        let schedule = DeviceActivitySchedule(
            intervalStart: cal.dateComponents(comps, from: start),
            intervalEnd: cal.dateComponents(comps, from: start.addingTimeInterval(15 * 60)),
            repeats: false,
            warningTime: DateComponents(minute: 15 - mins))
        try? center.startMonitoring(name, during: schedule)
    }
}
