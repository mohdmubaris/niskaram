import Foundation
import DeviceActivity

/// Wakes the monitor extension for Salah Lock while SalahMate is closed. Used by the app and the
/// shield buttons. Prayer windows repeat every day ("sl-fajr" …), so the lock keeps working even
/// if the app isn't opened for a while (times are refreshed each time it is). Apple allows 20
/// schedules per app: 5 here + 2 for emergency minutes, the parent's rules use up to 12.
enum SalahLockSchedule {
    static func apply(_ c: SalahLock.Config) {
        let center = DeviceActivityCenter()
        // (an empty list would stop every schedule, the parent's too, so only call it with names)
        let mine = center.activities.filter { $0.rawValue.hasPrefix("sl-") && !$0.rawValue.hasPrefix("sl-emergency") }
        if !mine.isEmpty { center.stopMonitoring(mine) }
        guard c.on, SalahLock.canLock() else { return }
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

    /// Emergency minutes end on time, even while SalahMate is closed: a schedule that STARTS
    /// the moment they are over wakes the monitor, which locks the apps again. A second one a
    /// minute later is a safety net (iOS can be a few seconds late or round to the minute).
    /// Both last Apple's minimum of 15 minutes; only their start matters.
    static func emergency(until: Date, now: Date = Date()) {
        let center = DeviceActivityCenter()
        let names = [DeviceActivityName("sl-emergency"), DeviceActivityName("sl-emergency-b")]
        center.stopMonitoring(names)
        let cal = Calendar.current
        let comps: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
        let first = max(until, now.addingTimeInterval(5))
        let wholeMinute = cal.date(bySetting: .second, value: 0, of: first.addingTimeInterval(60)) ?? first.addingTimeInterval(60)
        for (name, at) in zip(names, [first, max(wholeMinute, first.addingTimeInterval(20))]) {
            let schedule = DeviceActivitySchedule(
                intervalStart: cal.dateComponents(comps, from: at),
                intervalEnd: cal.dateComponents(comps, from: at.addingTimeInterval(15 * 60)),
                repeats: false)
            try? center.startMonitoring(name, during: schedule)
        }
    }
}
