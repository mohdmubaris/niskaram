import ManagedSettings
import ManagedSettingsUI
import UIKit

/// The screen a locked app shows, in SalahMate colours. Apple only lets a shield have an icon,
/// a title, a subtitle and two buttons, so the subtitle carries the rest: when the prayer
/// started, a short ayah or hadith that changes through the day, and the emergency minutes left.
/// Cases:
///  - a parent's screen break ("Your parent set a screen break")
///  - the person's own Salah Lock ("Have you prayed Dhuhr?"), with an honest second step
///    ("Did you really pray?") before the apps open
///  - a parent's salah lock ("Time for salah")
/// The buttons work when the shield-button extension (SalahMateAction) is in the build;
/// without it the main button just closes the app.
class SalahShield: ShieldConfigurationDataSource {
    private let green = UIColor(red: 0.02, green: 0.24, blue: 0.15, alpha: 1)
    private let deep = UIColor(red: 0.01, green: 0.16, blue: 0.10, alpha: 1)
    private let gold = UIColor(red: 0.95, green: 0.78, blue: 0.35, alpha: 1)

    /// Short reminders, one shown at a time; it changes every 20 minutes.
    private let reminders: [(String, String)] = [
        ("“Guard strictly the prayers.”", "Qur’an 2:238"),
        ("“Prayer has been decreed on the believers at fixed times.”", "Qur’an 4:103"),
        ("“Seek help through patience and prayer.”", "Qur’an 2:45"),
        ("“Establish prayer for My remembrance.”", "Qur’an 20:14"),
        ("“Prayer keeps one away from indecency and wrongdoing.”", "Qur’an 29:45"),
        ("“Successful indeed are the believers, who are humble in their prayer.”", "Qur’an 23:1–2"),
        ("“Verily, in the remembrance of Allah do hearts find rest.”", "Qur’an 13:28"),
        ("“The first deed a person will be asked about is the prayer.”", "Hadith · Tirmidhi"),
        ("“The coolness of my eyes was placed in prayer.”", "Hadith · Nasa’i"),
        ("“The five prayers wipe away sins as a river washes away dirt.”", "Hadith · Muslim"),
    ]

    private func reminder(_ now: Date) -> String {
        let slot = Int(now.timeIntervalSince1970 / 1200)
        let r = reminders[slot % reminders.count]
        return "\(r.0)\n— \(r.1)"
    }

    /// A round gold badge with a crescent, drawn here so it never shows up as a black symbol.
    private lazy var badge: UIImage = {
        let size = CGSize(width: 96, height: 96)
        return UIGraphicsImageRenderer(size: size).image { ctx in
            let rect = CGRect(origin: .zero, size: size)
            let cg = ctx.cgContext
            let colors = [UIColor(red: 1, green: 0.87, blue: 0.50, alpha: 1).cgColor, gold.cgColor,
                          UIColor(red: 0.80, green: 0.60, blue: 0.20, alpha: 1).cgColor] as CFArray
            if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0, 0.55, 1]) {
                cg.saveGState()
                cg.addEllipse(in: rect)
                cg.clip()
                cg.drawLinearGradient(grad, start: .zero, end: CGPoint(x: size.width, y: size.height), options: [])
                cg.restoreGState()
            }
            UIColor(white: 1, alpha: 0.55).setStroke()
            let ring = UIBezierPath(ovalIn: rect.insetBy(dx: 3, dy: 3))
            ring.lineWidth = 2
            ring.stroke()
            let cfg = UIImage.SymbolConfiguration(pointSize: 40, weight: .semibold)
            if let moon = UIImage(systemName: "moon.stars.fill", withConfiguration: cfg)?
                .withTintColor(deep, renderingMode: .alwaysOriginal) {
                let m = moon.size
                moon.draw(in: CGRect(x: (size.width - m.width) / 2, y: (size.height - m.height) / 2, width: m.width, height: m.height))
            }
        }
    }()

    private func screen(title: String, subtitle: String, primary: String, secondary: String?) -> ShieldConfiguration {
        ShieldConfiguration(
            backgroundBlurStyle: .systemUltraThinMaterialDark,
            backgroundColor: green.withAlphaComponent(0.94),
            icon: badge,
            title: ShieldConfiguration.Label(text: title, color: .white),
            subtitle: ShieldConfiguration.Label(text: subtitle, color: UIColor(white: 1, alpha: 0.86)),
            primaryButtonLabel: ShieldConfiguration.Label(text: primary, color: deep),
            primaryButtonBackgroundColor: gold,
            secondaryButtonLabel: secondary.map { ShieldConfiguration.Label(text: $0, color: gold) })
    }

    private func shortTime(_ d: Date) -> String {
        let f = DateFormatter()
        f.timeStyle = .short
        f.dateStyle = .none
        return f.string(from: d)
    }

    private func time(_ minuteOfDay: Int, _ now: Date) -> String {
        shortTime(Calendar.current.date(bySettingHour: minuteOfDay / 60, minute: minuteOfDay % 60, second: 0, of: now) ?? now)
    }

    private func since(_ minuteOfDay: Int, _ now: Date) -> String {
        let c = Calendar.current.dateComponents([.hour, .minute], from: now)
        let mins = max(0, (c.hour ?? 0) * 60 + (c.minute ?? 0) - minuteOfDay)
        if mins < 1 { return "just now" }
        if mins < 60 { return "\(mins) min ago" }
        return "\(mins / 60) h \(mins % 60) min ago"
    }

    private func make() -> ShieldConfiguration {
        let defaults = SalahLock.defaults
        let buttons = defaults.bool(forKey: "sl.hasAction")
        let now = Date()
        // 1. A parent's screen break wins: nothing to confirm, it ends by itself.
        if let data = defaults.data(forKey: "st.rules"),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let manual = obj["manualUntil"] as? Double, manual > now.timeIntervalSince1970 * 1000 {
            let reason = (obj["reason"] as? String) ?? "Your parent set a screen break."
            return screen(title: "Screen break",
                          subtitle: "\(reason)\n\nYour apps open again at \(shortTime(Date(timeIntervalSince1970: manual / 1000))).",
                          primary: "OK", secondary: nil)
        }
        // 2. Their own Salah Lock
        if let w = SalahLock.lockedPrayer(at: now) {
            let left = SalahLock.emergencyLeft(now)
            let mins = SalahLock.loadConfig()?.emergencyMin ?? 3
            let started = "🕌 \(w.name) began at \(time(w.start, now)) · \(since(w.start, now))"
            if buttons && SalahLock.isConfirming(w.key, now) {
                return screen(title: "Did you really pray \(w.name)?",
                              subtitle: "No one else will know. Only you and Allah.\nHe sees everything, so be honest with yourself 🤍\n\nIf not yet, go and pray now. Your apps will be right here.",
                              primary: "Yes, I prayed", secondary: "Not yet")
            }
            let emergency = left > 0
                ? "Emergency: \(mins) min · \(left) left today"
                : "No emergency minutes left today"
            let whole = SalahLock.hasApps() ? "" : "\nAll apps wait until you pray. Calls still work."
            if buttons {
                return screen(title: "Have you prayed \(w.name)?",
                              subtitle: "\(started)\(whole)\n\n\(reminder(now))\n\n\(emergency)",
                              primary: "I’ve prayed", secondary: left > 0 ? "Emergency" : nil)
            }
            return screen(title: "Have you prayed \(w.name)?",
                          subtitle: "\(started)\(whole)\n\n\(reminder(now))\n\nPray, then open SalahMate and tap “I’ve prayed”.",
                          primary: "I’ll go and pray", secondary: nil)
        }
        // 3. A parent's salah lock
        return screen(title: "Time for salah",
                      subtitle: (buttons ? "Pray first, then tap “I’ve prayed” to open your apps."
                                         : "Pray first, then open SalahMate and mark it to unlock.") + "\n\n\(reminder(now))",
                      primary: buttons ? "I’ve prayed" : "OK", secondary: nil)
    }

    override func configuration(shielding application: Application) -> ShieldConfiguration { make() }
    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration { make() }
    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration { make() }
    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration { make() }
}
