import WidgetKit
import SwiftUI
import AppIntents

// More SalahMate widgets:
//  • Adhan countdown  - a ring that fills up to the next adhan (home + lock screen)
//  • Mark my prayers  - today's 5 prayers; tap one to mark it prayed (iOS 17+)
//  • Ayah of hope     - a short Qur'an verse of trust and comfort, new every 12 hours, at 6 AM and 6 PM (lock + home screen)

// MARK: - Done state (from the app, plus anything ticked on a widget or the Dynamic Island today)

func doneKeys(_ data: WData?, now: Date) -> Set<String> {
    var keys = Set(PrayerLive.defaults.stringArray(forKey: "la.done.\(PrayerLive.dayKey(now))") ?? [])
    for p in data?.times ?? [] where p.done == true && Calendar.current.isDate(Date(timeIntervalSince1970: p.at / 1000), inSameDayAs: now) {
        keys.insert(p.key)
    }
    return keys
}

// MARK: - Adhan countdown

struct AdhanRing: View {
    let e: Entry
    var lineWidth: CGFloat = 9
    var body: some View {
        if let n = e.next, let p = e.prev {
            ZStack {
                Circle().stroke(Color.white.opacity(0.15), lineWidth: lineWidth)
                Circle()
                    .trim(from: 0, to: min(1, max(0.02, e.date.timeIntervalSince(p.at) / max(1, n.at.timeIntervalSince(p.at)))))
                    .stroke(LinearGradient(colors: [mint, gold], startPoint: .top, endPoint: .bottom), style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                VStack(spacing: 1) {
                    Text(emoji[n.key] ?? "🕌").font(.system(size: 18))
                    Text(n.name).font(.system(size: 13, weight: .heavy, design: .rounded)).foregroundColor(.white)
                    Text(n.at, style: .timer).font(.system(size: 15, weight: .heavy, design: .rounded)).monospacedDigit()
                        .foregroundColor(gold).multilineTextAlignment(.center).lineLimit(1).minimumScaleFactor(0.6)
                }
                .padding(.horizontal, lineWidth + 6)
            }
        } else {
            VStack(spacing: 4) { Text("🕌").font(.title2); Text("Open SalahMate once").font(.caption2).foregroundColor(.white) }
        }
    }
}

/// Same data as the main widget, but an entry every 10 minutes so the ring keeps filling.
struct RingProvider: TimelineProvider {
    let base = Provider()
    func placeholder(in context: Context) -> Entry { base.placeholder(in: context) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { base.getSnapshot(in: context, completion: completion) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let data = Shared.load(), now = Date()
        let entries = (0..<36).map { base.entry(at: now.addingTimeInterval(Double($0) * 600), data: data) }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

struct AdhanCountdownView: View {
    @Environment(\.widgetFamily) var family
    let e: Entry
    var body: some View {
        if family == .accessoryCircular {
            if let n = e.next {
                VStack(spacing: 0) {
                    Text(emoji[n.key] ?? "🕌").font(.system(size: 12))
                    Text(n.at, style: .timer).font(.system(size: 12, weight: .bold)).monospacedDigit().multilineTextAlignment(.center).minimumScaleFactor(0.5)
                }
                .widgetBG()
            } else { Text("🕌").widgetBG() }
        } else {
            VStack(spacing: 6) {
                Text("ADHAN IN").font(.system(size: 9, weight: .heavy)).kerning(0.8).foregroundColor(mint)
                AdhanRing(e: e)
            }
            .widgetBG()
        }
    }
}

struct AdhanCountdownWidget: Widget {
    var families: [WidgetFamily] {
        [.systemSmall, .accessoryCircular]
    }
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SalahMateAdhanCountdown", provider: RingProvider()) { e in AdhanCountdownView(e: e) }
            .configurationDisplayName("Adhan countdown")
            .description("A ring that fills up until the next adhan.")
            .supportedFamilies(families)
    }
}

// MARK: - Mark my prayers (interactive on iOS 17+)

struct PrayerChip: View {
    let s: Slot
    let done: Bool
    let isNext: Bool
    let past: Bool
    var body: some View {
        VStack(spacing: 3) {
            ZStack {
                Circle().fill(done ? mint : Color.white.opacity(isNext ? 0.25 : 0.12)).frame(width: 34, height: 34)
                if done { Image(systemName: "checkmark").font(.system(size: 14, weight: .black)).foregroundColor(green) }
                else { Text(emoji[s.key] ?? "🕌").font(.system(size: 16)).opacity(past || isNext ? 1 : 0.55) }
            }
            .overlay(Circle().stroke(isNext ? gold : .clear, lineWidth: 2).frame(width: 38, height: 38))
            Text(s.name).font(.system(size: 11, weight: .bold)).foregroundColor(.white).lineLimit(1).minimumScaleFactor(0.7)
            Text(s.at, style: .time).font(.system(size: 9, weight: .semibold)).foregroundColor(.white.opacity(0.7))
        }
        .frame(maxWidth: .infinity)
    }
}

struct MarkPrayersView: View {
    let e: Entry
    var body: some View {
        let today = todaySlots(e.data, now: e.date)
        let done = doneKeys(e.data, now: e.date)
        let day = PrayerLive.dayKey(e.date)
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("TODAY’S SALAH").font(.system(size: 10, weight: .heavy)).kerning(0.6).foregroundColor(mint)
                Spacer()
                Text("\(today.filter { done.contains($0.key) }.count)/\(max(5, today.count)) prayed").font(.system(size: 11, weight: .heavy)).foregroundColor(gold)
            }
            HStack(spacing: 4) {
                ForEach(today, id: \.self) { s in
                    let past = s.at <= e.date
                    let chip = PrayerChip(s: s, done: done.contains(s.key), isNext: s == e.next, past: past)
                    if past && !done.contains(s.key) {
                        if #available(iOS 17.0, *) {
                            Button(intent: MarkPrayedIntent(key: s.key, day: day)) { chip }.buttonStyle(.plain)
                        } else { chip }
                    } else {
                        chip
                    }
                }
            }
            Text(footer(today: today, done: done)).font(.system(size: 10, weight: .semibold)).foregroundColor(.white.opacity(0.75)).lineLimit(1)
        }
        .widgetBG()
    }

    func footer(today: [Slot], done: Set<String>) -> String {
        if today.isEmpty { return "Open SalahMate once to load prayer times" }
        if today.allSatisfy({ done.contains($0.key) }) { return "All five today. Alhamdulillah 💚" }
        if #available(iOS 17.0, *) { return "Tap a prayer once you’ve prayed it" }
        return "Open SalahMate to mark your prayers"
    }
}

struct MarkPrayersWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SalahMateMarkPrayers", provider: Provider()) { e in MarkPrayersView(e: e) }
            .configurationDisplayName("Mark my prayers")
            .description("Today’s five prayers. Tap one to mark it prayed.")
            .supportedFamilies([.systemMedium])
    }
}

// MARK: - Ayah of hope

struct Ayah { let ar: String?; let en: String; let ref: String }

/// Short verses of trust, hope and nearness to Allah. Meanings written simply for the app.
let HOPE: [Ayah] = [
    Ayah(ar: "إِنَّ مَعَ الْعُسْرِ يُسْرًا", en: "Indeed, with hardship comes ease.", ref: "Ash-Sharh 94:6"),
    Ayah(ar: "إِنَّ اللَّهَ مَعَ الصَّابِرِينَ", en: "Indeed, Allah is with the patient.", ref: "Al-Baqarah 2:153"),
    Ayah(ar: "وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ", en: "Whoever puts their trust in Allah, He is enough for them.", ref: "At-Talaq 65:3"),
    Ayah(ar: "لَا تَحْزَنْ إِنَّ اللَّهَ مَعَنَا", en: "Do not be sad. Indeed, Allah is with us.", ref: "At-Tawbah 9:40"),
    Ayah(ar: "أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ", en: "In the remembrance of Allah, hearts find rest.", ref: "Ar-Ra‘d 13:28"),
    Ayah(ar: "فَاذْكُرُونِي أَذْكُرْكُمْ", en: "Remember Me, and I will remember you.", ref: "Al-Baqarah 2:152"),
    Ayah(ar: "لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ", en: "Never lose hope in the mercy of Allah.", ref: "Az-Zumar 39:53"),
    Ayah(ar: "إِنَّ رَبِّي مَعِي سَيَهْدِينِ", en: "My Lord is with me. He will guide me.", ref: "Ash-Shu‘ara 26:62"),
    Ayah(ar: "وَهُوَ مَعَكُمْ أَيْنَ مَا كُنتُمْ", en: "He is with you wherever you are.", ref: "Al-Hadid 57:4"),
    Ayah(ar: "حَسْبِيَ اللَّهُ عَلَيْهِ تَوَكَّلْتُ", en: "Allah is enough for me. Upon Him I rely.", ref: "At-Tawbah 9:129"),
    Ayah(ar: nil, en: "I am near. I answer the call of whoever calls on Me.", ref: "Al-Baqarah 2:186"),
    Ayah(ar: nil, en: "Allah does not burden a soul with more than it can bear.", ref: "Al-Baqarah 2:286"),
    Ayah(ar: nil, en: "Your Lord has not left you, and He is not displeased with you.", ref: "Ad-Duha 93:3"),
    Ayah(ar: nil, en: "Soon your Lord will give you, and you will be content.", ref: "Ad-Duha 93:5"),
    Ayah(ar: nil, en: "Call on Me, and I will answer you.", ref: "Ghafir 40:60"),
    Ayah(ar: nil, en: "Allah is the best of planners.", ref: "Al-Anfal 8:30"),
    Ayah(ar: nil, en: "Allah is enough for us, and He is the best to rely on.", ref: "Al ‘Imran 3:173"),
    Ayah(ar: nil, en: "Indeed, Allah loves those who put their trust in Him.", ref: "Al ‘Imran 3:159"),
    Ayah(ar: nil, en: "We are closer to him than his jugular vein.", ref: "Qaf 50:16"),
    Ayah(ar: nil, en: "Seek help through patience and prayer.", ref: "Al-Baqarah 2:45"),
    Ayah(ar: nil, en: "Perhaps you dislike something, and it is good for you.", ref: "Al-Baqarah 2:216"),
    Ayah(ar: nil, en: "Allah is gentle with His servants.", ref: "Ash-Shura 42:19"),
    Ayah(ar: nil, en: "Whoever is mindful of Allah, He will make a way out for them.", ref: "At-Talaq 65:2"),
    Ayah(ar: nil, en: "Surely, the help of Allah is near.", ref: "Al-Baqarah 2:214"),
    Ayah(ar: nil, en: "So be patient. The promise of Allah is true.", ref: "Ar-Rum 30:60"),
    Ayah(ar: nil, en: "My mercy embraces all things.", ref: "Al-A‘raf 7:156"),
    Ayah(ar: nil, en: "Do not lose heart and do not grieve; you will rise high if you believe.", ref: "Al ‘Imran 3:139"),
    Ayah(ar: nil, en: "And put your trust in Allah. Allah is enough as a Guardian.", ref: "Al-Ahzab 33:3"),
    Ayah(ar: nil, en: "He found you lost and guided you.", ref: "Ad-Duha 93:7"),
    Ayah(ar: nil, en: "So remember Me in the morning and the evening.", ref: "Al-Insan 76:25"),
]

/// A new verse every 12 hours, at 6 AM and 6 PM local time. Steps through the list in a mixed
/// order (7 and the list size share no factor), so every verse comes round before any repeats.
let hopeSlot: TimeInterval = 12 * 3600
func hopeSlotStart(_ d: Date) -> Date {
    let off = TimeInterval(TimeZone.current.secondsFromGMT(for: d)) - 6 * 3600
    return Date(timeIntervalSince1970: floor((d.timeIntervalSince1970 + off) / hopeSlot) * hopeSlot - off)
}
func hopeIndex(_ d: Date) -> Int {
    let off = TimeInterval(TimeZone.current.secondsFromGMT(for: d)) - 6 * 3600
    let slot = Int(floor((d.timeIntervalSince1970 + off) / hopeSlot))
    let n = HOPE.count
    let step = n % 7 == 0 ? 1 : 7
    return (((slot * step) % n) + n) % n
}

struct HopeEntry: TimelineEntry { let date: Date; let ayah: Ayah }

struct HopeProvider: TimelineProvider {
    func placeholder(in context: Context) -> HopeEntry { HopeEntry(date: Date(), ayah: HOPE[0]) }
    func getSnapshot(in context: Context, completion: @escaping (HopeEntry) -> Void) { completion(entry(Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<HopeEntry>) -> Void) {
        let now = Date()
        let start = hopeSlotStart(now)
        // Two days ahead, so the verse changes on time even if the app isn't opened.
        let entries = [entry(now)] + (1...4).map { entry(start.addingTimeInterval(Double($0) * hopeSlot)) }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
    func entry(_ d: Date) -> HopeEntry { HopeEntry(date: d, ayah: HOPE[hopeIndex(d)]) }
}

struct HopeView: View {
    @Environment(\.widgetFamily) var family
    let e: HopeEntry
    var body: some View {
        if family == .accessoryRectangular {
            VStack(alignment: .leading, spacing: 1) {
                Text("🤲 Tawakkaltu ‘ala Allah").font(.system(size: 11, weight: .heavy)).lineLimit(1)
                Text(e.ayah.en).font(.system(size: 13, weight: .semibold)).lineLimit(2).minimumScaleFactor(0.8)
                Text(e.ayah.ref).font(.system(size: 10, weight: .medium)).opacity(0.75).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .widgetBG()
        } else if family == .accessoryInline {
            Text("🤲 \(e.ayah.en)").widgetBG()
        } else if family == .accessoryCircular {
            VStack(spacing: 0) {
                Text("🤲").font(.system(size: 14))
                Text("Allah is").font(.system(size: 9, weight: .bold))
                Text("with you").font(.system(size: 9, weight: .bold))
            }
            .widgetBG()
        } else {
            VStack(alignment: .leading, spacing: 6) {
                Text("AYAH OF HOPE").font(.system(size: 10, weight: .heavy)).kerning(0.6).foregroundColor(mint)
                if let ar = e.ayah.ar, family != .systemSmall {
                    Text(ar).font(.system(size: 20, weight: .semibold)).foregroundColor(gold).lineLimit(1).minimumScaleFactor(0.6)
                        .frame(maxWidth: .infinity, alignment: .trailing)
                }
                Text("“\(e.ayah.en)”").font(.system(size: family == .systemSmall ? 14 : 16, weight: .bold, design: .serif))
                    .foregroundColor(.white).lineLimit(family == .systemSmall ? 5 : 3).minimumScaleFactor(0.75)
                Spacer(minLength: 0)
                HStack {
                    Text(e.ayah.ref).font(.system(size: 10, weight: .semibold)).foregroundColor(.white.opacity(0.75))
                    Spacer()
                    if family != .systemSmall { Text("Tawakkaltu ‘ala Allah 🤲").font(.system(size: 10, weight: .heavy)).foregroundColor(mint) }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .widgetBG()
        }
    }
}

struct AyahOfHopeWidget: Widget {
    var families: [WidgetFamily] {
        [.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline, .accessoryCircular]
    }
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SalahMateAyahOfHope", provider: HopeProvider()) { e in HopeView(e: e) }
            .configurationDisplayName("Ayah of hope")
            .description("A short verse of trust in Allah, new every morning and evening. Allah is with you.")
            .supportedFamilies(families)
    }
}
