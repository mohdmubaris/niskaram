import DeviceActivity
import ManagedSettings

/// Woken by iOS at each scheduled lock start/end, even while SalahMate is closed.
class SalahMonitor: DeviceActivityMonitor {
    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        SalahScreenTime.refresh()
    }

    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        SalahScreenTime.refresh()
    }
}