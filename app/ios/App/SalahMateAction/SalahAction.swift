import ManagedSettings
import Foundation

/// The buttons on a locked app's screen (see SalahShield):
///   main button   = "I've prayed": marks the prayer (saved to the account when SalahMate next opens) and opens the apps
///   second button = "Emergency · 3 min": opens the apps for a few minutes, a few times a day
class SalahAction: ShieldActionDelegate {
    private func handle(_ action: ShieldAction, _ done: @escaping (ShieldActionResponse) -> Void) {
        let now = Date()
        let nowMs = now.timeIntervalSince1970 * 1000
        let parentRules = SalahScreenTime.loadRules()
        // A parent's screen break can't be opened from here.
        if let r = parentRules, r.manualUntil > nowMs, r.unlockUntil <= nowMs { done(.close); return }

        switch action {
        case .primaryButtonPressed:
            // Own Salah Lock: the first tap asks "Did you really pray?"; the second opens the apps.
            if let w = SalahLock.lockedPrayer(at: now), !SalahLock.isConfirming(w.key, now) {
                SalahLock.startConfirm(w.key, now: now)
                done(.defer)
                return
            }
            SalahLock.clearConfirm()
            var prayer: String?
            if let w = SalahLock.lockedPrayer(at: now) { prayer = w.key }
            // the parent's salah lock for the same moment (keys look like "2026-12-04:dhuhr")
            if var r = parentRules, r.enabled,
               let w = r.windows.first(where: { nowMs >= $0.start && nowMs < $0.end && !r.done.contains($0.key) }) {
                r.done.append(w.key)
                SalahScreenTime.saveRules(r)
                prayer = prayer ?? w.key.split(separator: ":").last.map(String.init)
            }
            if let p = prayer { SalahLock.markPrayed(key: p, now: now) }
            SalahLock.refresh()
            SalahScreenTime.refresh()
            done(.defer)
        case .secondaryButtonPressed:
            // "Not yet" on the second step: back to the first screen.
            if let w = SalahLock.lockedPrayer(at: now), SalahLock.isConfirming(w.key, now) {
                SalahLock.clearConfirm()
                done(.close)
                return
            }
            let mins = SalahLock.loadConfig()?.emergencyMin ?? 3
            if SalahLock.lockedPrayer(at: now) != nil, let until = SalahLock.useEmergency(minutes: mins, now: now) {
                SalahLockSchedule.emergency(until: until, now: now)
                SalahLock.refresh()
                done(.defer)
            } else {
                done(.close)
            }
        @unknown default:
            done(.close)
        }
    }

    override func handle(action: ShieldAction, for application: ApplicationToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        handle(action, completionHandler)
    }

    override func handle(action: ShieldAction, for webDomain: WebDomainToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        handle(action, completionHandler)
    }

    override func handle(action: ShieldAction, for category: ActivityCategoryToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        handle(action, completionHandler)
    }
}
