import DeviceActivity
import ManagedSettings

/// Woken by iOS at each scheduled lock start/end, even while SalahMate is closed.
/// "salah-…" = the parent's rules, "sl-…" = the person's own Salah Lock.
class SalahMonitor: DeviceActivityMonitor {
    private func update(_ activity: DeviceActivityName) {
        if activity.rawValue.hasPrefix("sl-") { SalahLock.refresh() } else { SalahScreenTime.refresh() }
    }

    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        update(activity)
    }

    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        update(activity)
    }

    /// Emergency minutes are shorter than Apple's 15-minute minimum, so they end on this early warning.
    override func intervalWillEndWarning(for activity: DeviceActivityName) {
        super.intervalWillEndWarning(for: activity)
        update(activity)
    }
}
