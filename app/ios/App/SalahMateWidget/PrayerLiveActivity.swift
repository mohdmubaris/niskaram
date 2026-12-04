import ActivityKit
import WidgetKit
import SwiftUI
import AppIntents

// The prayer Live Activity: Dynamic Island (compact, minimal, expanded) and the lock-screen card.

private let deep = Color(red: 0.02, green: 0.16, blue: 0.10)
private let glow = Color(red: 1.0, green: 0.86, blue: 0.48)

/// What to show, given the saved state and whether its time has passed (`stale`).
private struct Phase {
    /// The chosen window is over: keep the island almost invisible until the app tidies it away.
    let hidden: Bool
    let isNow: Bool
    let key: String
    let name: String
    let at: Date
    let from: Date

    init(_ s: PrayerActivityAttributes.ContentState, stale: Bool) {
        if s.mode == "next" && !stale { hidden = false; isNow = false; key = s.key; name = s.name; at = s.at; from = s.prevAt }
        else if s.mode == "next" && s.holdAfter { hidden = false; isNow = true; key = s.key; name = s.name; at = s.at; from = s.at }
        else if s.mode == "now" && !stale { hidden = false; isNow = true; key = s.key; name = s.name; at = s.at; from = s.at }
        else { hidden = true; isNow = false; key = ""; name = s.nextName; at = s.nextAt; from = s.at }
    }
    var icon: String { emoji[key] ?? "🕌" }
    var range: ClosedRange<Date> { min(from, at.addingTimeInterval(-60))...at }
    var sinceRange: ClosedRange<Date> { at...at.addingTimeInterval(6 * 3600) }
}

private struct Countdown: View {
    let ph: Phase
    var size: CGFloat = 15
    var body: some View {
        if ph.isNow {
            Text(timerInterval: ph.sinceRange, countsDown: false).font(.system(size: size, weight: .bold, design: .rounded)).monospacedDigit().foregroundColor(glow)
        } else {
            Text(timerInterval: ph.range, countsDown: true).font(.system(size: size, weight: .bold, design: .rounded)).monospacedDigit().foregroundColor(.white)
        }
    }
}

private struct Dots: View {
    let s: PrayerActivityAttributes.ContentState
    let current: String
    var body: some View {
        HStack(spacing: 6) {
            ForEach(Array(s.names.enumerated()), id: \.offset) { i, n in
                let done = i < s.dots.count && s.dots[i]
                VStack(spacing: 3) {
                    ZStack {
                        Circle().fill(done ? mint : Color.white.opacity(0.14)).frame(width: 12, height: 12)
                        if done { Image(systemName: "checkmark").font(.system(size: 7, weight: .black)).foregroundColor(deep) }
                    }
                    .overlay(Circle().stroke(n == current ? glow : .clear, lineWidth: 1.5).frame(width: 16, height: 16))
                    Text(String(n.prefix(3))).font(.system(size: 9, weight: .semibold)).foregroundColor(.white.opacity(done ? 0.95 : 0.55))
                }
                .frame(maxWidth: .infinity)
            }
        }
    }
}

@available(iOS 16.2, *)
private struct PrayedButton: View {
    let s: PrayerActivityAttributes.ContentState
    let ph: Phase
    var body: some View {
        if #available(iOS 17.0, *) {
            if ph.isNow && !ph.key.isEmpty {
                Button(intent: MarkPrayedIntent(key: ph.key, day: s.day)) {
                    Label("Prayed", systemImage: "checkmark").font(.system(size: 13, weight: .heavy))
                        .padding(.horizontal, 12).padding(.vertical, 7)
                }
                .buttonStyle(.plain).foregroundColor(deep)
                .background(Capsule().fill(LinearGradient(colors: [glow, gold], startPoint: .topLeading, endPoint: .bottomTrailing)))
            }
        }
    }
}

@available(iOS 16.2, *)
private struct Headline: View {
    let ph: Phase
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            if ph.isNow {
                Text("It’s \(ph.name) time").font(.system(size: 17, weight: .heavy, design: .rounded)).foregroundColor(.white)
                Text("Allahu Akbar · come to prayer").font(.system(size: 12, weight: .semibold)).foregroundColor(glow)
            } else {
                Text("\(ph.name) at \(ph.at.formatted(date: .omitted, time: .shortened))").font(.system(size: 17, weight: .heavy, design: .rounded)).foregroundColor(.white)
                Text("Next salah").font(.system(size: 12, weight: .semibold)).foregroundColor(mint)
            }
        }
    }
}

@available(iOS 16.2, *)
private struct LockCard: View {
    let s: PrayerActivityAttributes.ContentState
    let ph: Phase
    var body: some View {
        VStack(spacing: 10) {
            HStack(alignment: .center, spacing: 12) {
                ZStack {
                    Circle().fill(ph.isNow ? glow.opacity(0.25) : Color.white.opacity(0.1)).frame(width: 44, height: 44)
                    Circle().stroke(ph.isNow ? glow : mint.opacity(0.5), lineWidth: 1.5).frame(width: 44, height: 44)
                    Text(ph.icon).font(.system(size: 22))
                }
                Headline(ph: ph)
                Spacer(minLength: 4)
                VStack(alignment: .trailing, spacing: 2) {
                    Countdown(ph: ph, size: 22).multilineTextAlignment(.trailing).frame(maxWidth: 96, alignment: .trailing)
                    Text(ph.isNow ? "since adhan" : "left").font(.system(size: 10, weight: .semibold)).foregroundColor(.white.opacity(0.6))
                }
            }
            if !ph.isNow {
                // Fills by itself from the last prayer to the next one, like the sky brightening.
                ProgressView(timerInterval: ph.range, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
                    .tint(glow)
            }
            HStack(spacing: 10) {
                Dots(s: s, current: ph.name)
                PrayedButton(s: s, ph: ph)
            }
        }
        .padding(16)
    }
}

@available(iOS 16.2, *)
struct SalahMateLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: PrayerActivityAttributes.self) { ctx in
            let ph = Phase(ctx.state, stale: ctx.isStale)
            Group {
                if ph.hidden {
                    HStack { Text("🕌"); Text("Next: \(ph.name) at \(ph.at.formatted(date: .omitted, time: .shortened))").font(.system(size: 14, weight: .semibold)).foregroundColor(.white.opacity(0.8)); Spacer() }.padding(12)
                } else { LockCard(s: ctx.state, ph: ph) }
            }
                .activityBackgroundTint(ph.isNow ? Color(red: 0.10, green: 0.22, blue: 0.10) : deep)
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { ctx in
            let ph = Phase(ctx.state, stale: ctx.isStale)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 6) {
                        Text(ph.icon).font(.system(size: 24))
                        VStack(alignment: .leading, spacing: 0) {
                            Text(ph.name).font(.system(size: 16, weight: .heavy, design: .rounded)).foregroundColor(.white)
                            Text(ph.isNow ? "Now" : ph.at.formatted(date: .omitted, time: .shortened)).font(.system(size: 11, weight: .semibold)).foregroundColor(ph.isNow ? glow : mint)
                        }
                    }
                    .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Countdown(ph: ph, size: 22).multilineTextAlignment(.trailing).frame(maxWidth: 92, alignment: .trailing).padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    if ph.isNow { Text("Allahu Akbar").font(.system(size: 12, weight: .bold)).foregroundColor(glow) }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 8) {
                        if !ph.isNow {
                            ProgressView(timerInterval: ph.range, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
                                .tint(glow)
                        }
                        HStack(spacing: 10) {
                            Dots(s: ctx.state, current: ph.name)
                            PrayedButton(s: ctx.state, ph: ph)
                        }
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                if ph.hidden { EmptyView() } else {
                HStack(spacing: 3) {
                    Text(ph.icon).font(.system(size: 14))
                    Text(String(ph.name.prefix(ph.isNow ? 8 : 3))).font(.system(size: 12, weight: .heavy, design: .rounded)).foregroundColor(ph.isNow ? glow : mint)
                }
                }
            } compactTrailing: {
                if ph.hidden {
                    EmptyView()
                } else if ph.isNow {
                    Text("Now").font(.system(size: 13, weight: .heavy, design: .rounded)).foregroundColor(glow)
                } else {
                    Countdown(ph: ph, size: 13).multilineTextAlignment(.trailing).frame(maxWidth: 46)
                }
            } minimal: {
                if ph.hidden { EmptyView() } else { Text(ph.icon).font(.system(size: 13)) }
            }
            .keylineTint(ph.isNow ? glow : mint)
        }
    }
}
