import WidgetKit
import SwiftUI
import UIKit
import CoreLocation

// MARK: - Data the app shares (see CapacitorView.swift / native.ts pushWidgetData)

struct WPrayer: Codable { let key: String; let name: String; let at: Double; let done: Bool? }
struct WDay: Codable { let sunrise: Double?; let times: [WPrayer] }
struct WData: Codable {
    let city: String?
    let hijri: String?
    let times: [WPrayer]?
    let days: [WDay]?
    let done: Int?
    let ayah: String?
    let ayahRef: String?
    let lat: Double?
    let lng: Double?
    let updated: Double?
}

enum Shared {
    static let group = "group.app.niskaram"
    static func load() -> WData? {
        guard let s = UserDefaults(suiteName: group)?.string(forKey: "widget"), let d = s.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(WData.self, from: d)
    }
}

struct Slot: Hashable { let key: String; let name: String; let at: Date }

/// All upcoming prayers from the shared data; if there is none (first run), calculate from the location.
func upcomingSlots(_ data: WData?, from now: Date) -> [Slot] {
    var all: [Slot] = []
    if let days = data?.days, !days.isEmpty {
        for d in days { for p in d.times { all.append(Slot(key: p.key, name: p.name, at: Date(timeIntervalSince1970: p.at / 1000))) } }
    } else if let t = data?.times {
        for p in t { all.append(Slot(key: p.key, name: p.name, at: Date(timeIntervalSince1970: p.at / 1000))) }
    }
    if all.isEmpty, let loc = fallbackLocation(data) {
        for i in 0..<3 { all += PrayerCalc.times(for: Calendar.current.date(byAdding: .day, value: i, to: now)!, lat: loc.0, lng: loc.1) }
    }
    return all.sorted { $0.at < $1.at }
}

func fallbackLocation(_ data: WData?) -> (Double, Double)? {
    if let la = data?.lat, let ln = data?.lng { return (la, ln) }
    if let l = CLLocationManager().location { return (l.coordinate.latitude, l.coordinate.longitude) }
    return nil
}

func todaySlots(_ data: WData?, now: Date) -> [Slot] {
    let cal = Calendar.current
    let all = upcomingSlots(data, from: cal.startOfDay(for: now))
    let today = all.filter { cal.isDate($0.at, inSameDayAs: now) }
    return today.isEmpty ? Array(all.prefix(5)) : today
}

// MARK: - Simple prayer time calculation (fallback only: Muslim World League, Shafi'i Asr)

enum PrayerCalc {
    static func times(for date: Date, lat: Double, lng: Double) -> [Slot] {
        let cal = Calendar.current
        let tz = Double(TimeZone.current.secondsFromGMT(for: date)) / 3600
        let jd = julian(date)
        let d = jd - 2451545.0
        let g = fix(357.529 + 0.98560028 * d), q = fix(280.459 + 0.98564736 * d)
        let L = fix(q + 1.915 * sin(rad(g)) + 0.020 * sin(rad(2 * g)))
        let e = 23.439 - 0.00000036 * d
        let RA = deg(atan2(cos(rad(e)) * sin(rad(L)), cos(rad(L)))) / 15
        let decl = deg(asin(sin(rad(e)) * sin(rad(L))))
        let eqt = q / 15 - fixHour(RA)
        let noon = 12 + tz - lng / 15 - eqt
        func ha(_ angle: Double) -> Double {
            let v = (-sin(rad(angle)) - sin(rad(decl)) * sin(rad(lat))) / (cos(rad(decl)) * cos(rad(lat)))
            return deg(acos(max(-1, min(1, v)))) / 15
        }
        let asrAngle = -deg(atan(1 / (1 + tan(rad(abs(lat - decl))))))
        let hours: [(String, String, Double)] = [
            ("fajr", "Fajr", noon - ha(18)),
            ("dhuhr", "Dhuhr", noon + 2.0 / 60),
            ("asr", "Asr", noon + ha(asrAngle)),
            ("maghrib", "Maghrib", noon + ha(0.833)),
            ("isha", "Isha", noon + ha(17)),
        ]
        let start = cal.startOfDay(for: date)
        return hours.map { Slot(key: $0.0, name: $0.1, at: start.addingTimeInterval($0.2 * 3600)) }
    }
    static func julian(_ date: Date) -> Double {
        let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
        var y = Double(c.year!), m = Double(c.month!); let day = Double(c.day!)
        if m <= 2 { y -= 1; m += 12 }
        let A = floor(y / 100), B = 2 - A + floor(A / 4)
        return floor(365.25 * (y + 4716)) + floor(30.6001 * (m + 1)) + day + B - 1524.5
    }
    static func rad(_ d: Double) -> Double { d * .pi / 180 }
    static func deg(_ r: Double) -> Double { r * 180 / .pi }
    static func fix(_ a: Double) -> Double { let v = a.truncatingRemainder(dividingBy: 360); return v < 0 ? v + 360 : v }
    static func fixHour(_ a: Double) -> Double { let v = a.truncatingRemainder(dividingBy: 24); return v < 0 ? v + 24 : v }
}

// MARK: - Timeline

struct Entry: TimelineEntry {
    let date: Date
    let data: WData?
    let next: Slot?
    let prev: Slot?
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry {
        let now = Date()
        return Entry(date: now, data: nil, next: Slot(key: "asr", name: "Asr", at: now.addingTimeInterval(4800)), prev: Slot(key: "dhuhr", name: "Dhuhr", at: now.addingTimeInterval(-6000)))
    }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(entry(at: Date(), data: Shared.load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let data = Shared.load()
        let now = Date()
        let slots = upcomingSlots(data, from: now).filter { $0.at > now }
        // One entry now, then one at every upcoming prayer, so "next prayer" flips on time.
        var entries = [entry(at: now, data: data)]
        for s in slots.prefix(12) { entries.append(entry(at: s.at.addingTimeInterval(1), data: data)) }
        let refresh = slots.dropFirst(12).first?.at ?? now.addingTimeInterval(6 * 3600)
        completion(Timeline(entries: entries, policy: .after(refresh)))
    }
    func entry(at date: Date, data: WData?) -> Entry {
        let all = upcomingSlots(data, from: Calendar.current.date(byAdding: .day, value: -1, to: date)!)
        return Entry(date: date, data: data, next: all.first { $0.at > date }, prev: all.last { $0.at <= date })
    }
}

// MARK: - Look

let emoji: [String: String] = ["fajr": "🌅", "dhuhr": "☀️", "asr": "🌤️", "maghrib": "🌇", "isha": "🌙"]

/// The app's look (Classic / Black / Golden, light or dark, and the chosen colour), sent by the app
/// with the widget data. Each colour has a light and a dark version; iOS picks the one that matches
/// (for "System" they differ, for a fixed Light or Dark choice they are the same).
struct WPal: Codable { let bg: [String]; let ink: String; let sub: String; let hi: String; let done: String }
struct WThemeData: Codable { let light: WPal; let dark: WPal }
private struct WThemeHolder: Codable { let theme: WThemeData? }

enum WTheme {
    private static var raw: String?
    private static var cached: WThemeData?
    static func data() -> WThemeData? {
        let s = UserDefaults(suiteName: Shared.group)?.string(forKey: "widget")
        if s != raw {
            raw = s
            cached = s.flatMap { $0.data(using: .utf8) }.flatMap { try? JSONDecoder().decode(WThemeHolder.self, from: $0) }?.theme
        }
        return cached
    }
    static func ui(_ hex: String) -> UIColor? {
        var h = hex.trimmingCharacters(in: .whitespaces)
        if h.hasPrefix("#") { h.removeFirst() }
        guard h.count == 6, let v = UInt32(h, radix: 16) else { return nil }
        return UIColor(red: CGFloat((v >> 16) & 0xff) / 255, green: CGFloat((v >> 8) & 0xff) / 255, blue: CGFloat(v & 0xff) / 255, alpha: 1)
    }
    static func color(_ pick: (WPal) -> String, _ fallback: Color) -> Color {
        guard let d = data(), let l = ui(pick(d.light)), let k = ui(pick(d.dark)) else { return fallback }
        return Color(UIColor { $0.userInterfaceStyle == .dark ? k : l })
    }
}

/// main text
var ink: Color { WTheme.color({ $0.ink }, .white) }
/// small labels ("NEXT PRAYER")
var mint: Color { WTheme.color({ $0.sub }, Color(red: 0.53, green: 0.86, blue: 0.69)) }
/// highlights (countdown, Arabic)
var gold: Color { WTheme.color({ $0.hi }, Color(red: 0.95, green: 0.78, blue: 0.35)) }
/// the tick inside a "prayed" circle
var green: Color { WTheme.color({ $0.done }, Color(red: 0.06, green: 0.42, blue: 0.27)) }

struct Background: View {
    var body: some View {
        LinearGradient(colors: (0..<3).map { i in
            WTheme.color({ $0.bg.count > i ? $0.bg[i] : ($0.bg.last ?? "#0f6b45") },
                         [Color(red: 0.04, green: 0.24, blue: 0.15), Color(red: 0.06, green: 0.42, blue: 0.27), Color(red: 0.13, green: 0.65, blue: 0.42)][i])
        }, startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

extension View {
    @ViewBuilder func widgetBG() -> some View {
        if #available(iOS 17.0, *) { self.containerBackground(for: .widget) { Background() } }
        else { self.background(Background()) }
    }
}

struct SmallView: View {
    let e: Entry
    var body: some View { SmallContent(e: e).widgetBG() }
}

struct SmallContent: View {
    let e: Entry
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text("NEXT PRAYER").font(.system(size: 10, weight: .heavy)).foregroundColor(mint).kerning(0.6)
            if let n = e.next {
                Text("\(emoji[n.key] ?? "🕌") \(n.name)").font(.system(size: 22, weight: .bold, design: .rounded)).foregroundColor(ink).minimumScaleFactor(0.6).lineLimit(1)
                Text(n.at, style: .time).font(.system(size: 13, weight: .semibold)).foregroundColor(ink.opacity(0.85))
                Spacer(minLength: 2)
                Text(n.at, style: .timer).font(.system(size: 24, weight: .heavy, design: .rounded)).monospacedDigit().foregroundColor(gold).lineLimit(1).minimumScaleFactor(0.6)
            } else {
                Text("Open SalahMate").font(.headline).foregroundColor(ink)
                Text("once to load prayer times").font(.caption).foregroundColor(ink.opacity(0.8))
            }
            if let c = e.data?.city, !c.isEmpty { Text(c).font(.system(size: 10, weight: .semibold)).foregroundColor(ink.opacity(0.7)).lineLimit(1) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

struct MediumView: View {
    let e: Entry
    var body: some View { MediumContent(e: e).widgetBG() }
}

struct MediumContent: View {
    let e: Entry
    var body: some View {
        let today = todaySlots(e.data, now: e.date)
        HStack(spacing: 14) {
            SmallContent(e: e).frame(maxWidth: .infinity)
            VStack(spacing: 4) {
                ForEach(today, id: \.self) { s in
                    let isNext = s == e.next
                    HStack {
                        Text("\(emoji[s.key] ?? "") \(s.name)").font(.system(size: 12, weight: isNext ? .heavy : .semibold))
                        Spacer()
                        Text(s.at, style: .time).font(.system(size: 12, weight: isNext ? .heavy : .regular)).monospacedDigit()
                    }
                    .padding(.horizontal, 8).padding(.vertical, 3)
                    .background(RoundedRectangle(cornerRadius: 8).fill(isNext ? ink.opacity(0.22) : Color.clear))
                    .foregroundColor(s.at < e.date ? ink.opacity(0.55) : ink)
                }
            }
            .frame(maxWidth: .infinity)
        }
    }
}

struct LargeView: View {
    let e: Entry
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            MediumContent(e: e).frame(height: 150)
            if let a = e.data?.ayah, !a.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text("“\(a)”").font(.system(size: 13, weight: .medium)).foregroundColor(ink).lineLimit(4)
                    if let r = e.data?.ayahRef { Text(r).font(.system(size: 11, weight: .semibold)).foregroundColor(mint) }
                }
                .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 14).fill(ink.opacity(0.08)))
            }
            if let h = e.data?.hijri { Text(h).font(.system(size: 11, weight: .semibold)).foregroundColor(ink.opacity(0.75)) }
        }
        .widgetBG()
    }
}

@available(iOSApplicationExtension 16.0, *)
struct LockRect: View {
    let e: Entry
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            if let n = e.next {
                Text("\(emoji[n.key] ?? "🕌") \(n.name) · \(n.at.formatted(date: .omitted, time: .shortened))").font(.headline).lineLimit(1)
                Text(n.at, style: .relative).font(.caption).lineLimit(1)
            } else { Text("SalahMate").font(.headline) }
        }
        .widgetBG()
    }
}

@available(iOSApplicationExtension 16.0, *)
struct LockCircle: View {
    let e: Entry
    var body: some View {
        if let n = e.next, let p = e.prev {
            let total = max(1, n.at.timeIntervalSince(p.at)), gone = e.date.timeIntervalSince(p.at)
            Gauge(value: min(1, max(0, gone / total))) { Text(emoji[n.key] ?? "🕌") } currentValueLabel: { Text(String(n.name.prefix(3))) }
                .gaugeStyle(.accessoryCircular).widgetBG()
        } else { Text("🕌").widgetBG() }
    }
}

struct SalahMateWidgetView: View {
    @Environment(\.widgetFamily) var family
    let e: Entry
    var body: some View {
        switch family {
        case .systemMedium: MediumView(e: e)
        case .systemLarge: LargeView(e: e)
        default:
            if #available(iOSApplicationExtension 16.0, *) {
                switch family {
                case .accessoryRectangular: LockRect(e: e)
                case .accessoryCircular: LockCircle(e: e)
                case .accessoryInline:
                    if let n = e.next { Text("\(emoji[n.key] ?? "🕌") \(n.name) \(n.at.formatted(date: .omitted, time: .shortened))") } else { Text("SalahMate") }
                default: SmallView(e: e)
                }
            } else { SmallView(e: e) }
        }
    }
}

struct SalahMateWidget: Widget {
    var families: [WidgetFamily] {
        var f: [WidgetFamily] = [.systemSmall, .systemMedium, .systemLarge]
        if #available(iOSApplicationExtension 16.0, *) { f += [.accessoryRectangular, .accessoryCircular, .accessoryInline] }
        return f
    }
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SalahMateNextPrayer", provider: Provider()) { e in SalahMateWidgetView(e: e) }
            .configurationDisplayName("Next prayer")
            .description("Live countdown to the next salah, today's times and the ayah of the day.")
            .supportedFamilies(families)
    }
}

@main
struct SalahMateWidgets: WidgetBundle {
    var body: some Widget {
        SalahMateWidget()
        AdhanCountdownWidget()
        MarkPrayersWidget()
        AyahOfHopeWidget()
        SalahMateLiveActivity()
    }
}
