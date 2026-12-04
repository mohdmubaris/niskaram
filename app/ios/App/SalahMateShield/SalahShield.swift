import ManagedSettings
import ManagedSettingsUI
import UIKit

/// The screen a locked app shows, in SalahMate colours. Three cases:
///  - a parent's screen break ("Your parent set a screen break")
///  - the person's own Salah Lock ("Have you prayed Dhuhr?")
///  - a parent's salah lock ("Time for salah")
/// The buttons work when the shield-button extension (SalahMateAction) is in the build;
/// without it the main button just closes the app.
class SalahShield: ShieldConfigurationDataSource {
    private let green = UIColor(red: 0.02, green: 0.24, blue: 0.15, alpha: 1)
    private let gold = UIColor(red: 0.95, green: 0.78, blue: 0.35, alpha: 1)

    private func screen(title: String, subtitle: String, primary: String, secondary: String?) -> ShieldConfiguration {
        ShieldConfiguration(
            backgroundBlurStyle: .systemUltraThinMaterialDark,
            backgroundColor: green.withAlphaComponent(0.92),
            icon: UIImage(systemName: "moon.stars.fill"),
            title: ShieldConfiguration.Label(text: title, color: .white),
            subtitle: ShieldConfiguration.Label(text: subtitle, color: UIColor(white: 1, alpha: 0.85)),
            primaryButtonLabel: ShieldConfiguration.Label(text: primary, color: green),
            primaryButtonBackgroundColor: gold,
            secondaryButtonLabel: secondary.map { ShieldConfiguration.Label(text: $0, color: UIColor(white: 1, alpha: 0.9)) })
    }

    private func make() -> ShieldConfiguration {
        let defaults = SalahLock.defaults
        let buttons = defaults.bool(forKey: "sl.hasAction")
        let now = Date()
        // 1. A parent's screen break wins: nothing to confirm, it ends by itself.
        if let data = defaults.data(forKey: "st.rules"),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let manual = obj["manualUntil"] as? Double, manual > now.timeIntervalSince1970 * 1000 {
            return screen(title: "Screen break ⏸️", subtitle: (obj["reason"] as? String) ?? "Your parent set a screen break.",
                          primary: "OK", secondary: nil)
        }
        // 2. Their own Salah Lock
        if let w = SalahLock.lockedPrayer(at: now) {
            let left = SalahLock.emergencyLeft(now)
            let mins = SalahLock.loadConfig()?.emergencyMin ?? 3
            if buttons {
                return screen(title: "Have you prayed \(w.name)? 🕌",
                              subtitle: "This app opens again after you pray. Only tap “I’ve prayed” when it’s true. Allah sees everything 🤍",
                              primary: "✅ I’ve prayed \(w.name)",
                              secondary: left > 0 ? "Emergency · \(mins) min (\(left) left today)" : nil)
            }
            return screen(title: "Have you prayed \(w.name)? 🕌",
                          subtitle: "This app opens again after you pray. Open SalahMate and tap “I’ve prayed”. Allah sees everything 🤍",
                          primary: "OK, I’ll go and pray", secondary: nil)
        }
        // 3. A parent's salah lock
        return screen(title: "Time for salah 🕌",
                      subtitle: buttons ? "Pray first, then tap “I’ve prayed” to open your apps. Allah sees everything 🤍"
                                        : "Pray first, then open SalahMate and mark it to unlock.",
                      primary: buttons ? "✅ I’ve prayed" : "OK", secondary: nil)
    }

    override func configuration(shielding application: Application) -> ShieldConfiguration { make() }
    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration { make() }
    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration { make() }
    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration { make() }
}
