import ManagedSettings
import ManagedSettingsUI
import UIKit

/// The screen a locked app shows: "Time for salah", like Opal's shield, in SalahMate colours.
class SalahShield: ShieldConfigurationDataSource {
    private func make() -> ShieldConfiguration {
        let defaults = UserDefaults(suiteName: "group.app.niskaram")
        var reason = "Pray first, then open SalahMate and mark it to unlock."
        if let data = defaults?.data(forKey: "st.rules"),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let manual = obj["manualUntil"] as? Double, manual > Date().timeIntervalSince1970 * 1000 {
            reason = (obj["reason"] as? String) ?? "Your parent set a screen break."
        }
        return ShieldConfiguration(
            backgroundBlurStyle: .systemUltraThinMaterialDark,
            backgroundColor: UIColor(red: 0.02, green: 0.24, blue: 0.15, alpha: 0.92),
            icon: UIImage(systemName: "moon.stars.fill"),
            title: ShieldConfiguration.Label(text: "Time for salah 🕌", color: .white),
            subtitle: ShieldConfiguration.Label(text: reason, color: UIColor(white: 1, alpha: 0.85)),
            primaryButtonLabel: ShieldConfiguration.Label(text: "OK", color: UIColor(red: 0.02, green: 0.24, blue: 0.15, alpha: 1)),
            primaryButtonBackgroundColor: UIColor(red: 0.95, green: 0.78, blue: 0.35, alpha: 1),
            secondaryButtonLabel: nil)
    }

    override func configuration(shielding application: Application) -> ShieldConfiguration { make() }
    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration { make() }
    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration { make() }
    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration { make() }
}