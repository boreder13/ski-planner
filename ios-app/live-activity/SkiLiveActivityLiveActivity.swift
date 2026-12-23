// Lock Screen and Dynamic Island view for Ski Planner's ride directions.
import ActivityKit
import WidgetKit
import SwiftUI

private extension Color {
    init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespacesAndNewlines); if s.hasPrefix("#") { s.removeFirst() }
        var v: UInt64 = 0; Scanner(string: s).scanHexInt64(&v)
        if s.count == 3 { v = ((v & 0xF00) << 12 | (v & 0xF00) << 8) | ((v & 0x0F0) << 8 | (v & 0x0F0) << 4) | ((v & 0x00F) << 4 | (v & 0x00F)) }
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

private func accentColor(_ s: SkiActivityAttributes.ContentState) -> Color {
    if s.off { return .orange }
    let c = Color(hex: s.color.isEmpty ? "#7c3aed" : s.color)
    return s.color.lowercased() == "#0a0a0a" ? .white : c
}

private struct Countdown: View {
    let s: SkiActivityAttributes.ContentState
    var body: some View {
        if let c = s.cutAt, c > Date() {
            HStack(spacing: 4) {
                Image(systemName: "clock")
                Text(s.cutLabel).lineLimit(1)
                Text(timerInterval: Date()...c, countsDown: true).monospacedDigit().frame(maxWidth: 64, alignment: .trailing)
            }
            .font(.caption.weight(.semibold))
            .foregroundStyle(.orange)
        }
    }
}

struct SkiLockScreenView: View {
    let s: SkiActivityAttributes.ContentState
    let trip: String
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                Text(s.icon)
                    .font(.system(size: 26))
                    .frame(width: 46, height: 46)
                    .background(Circle().fill(accentColor(s).opacity(0.28)))
                VStack(alignment: .leading, spacing: 2) {
                    Text(s.title).font(.headline).lineLimit(1)
                    Text(s.sub).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                    if !s.then.isEmpty {
                        Text("Then: \(s.then)").font(.caption).foregroundStyle(.secondary).lineLimit(1)
                    }
                }
                Spacer(minLength: 4)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(s.dist).font(.title3.bold()).monospacedDigit()
                    Text("ETA \(s.eta)").font(.caption.weight(.medium))
                        .foregroundStyle(s.late ? Color.orange : Color.secondary)
                }
            }
            ProgressView(value: max(0, min(1, s.progress))).tint(accentColor(s))
            HStack {
                Text("\(s.stopIdx)/\(s.stops) · \(s.stop)").font(.caption).foregroundStyle(.secondary).lineLimit(1)
                Spacer(minLength: 6)
                Countdown(s: s)
            }
        }
        .padding(14)
    }
}

struct SkiLiveActivityLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SkiActivityAttributes.self) { context in
            SkiLockScreenView(s: context.state, trip: context.attributes.trip)
                .activityBackgroundTint(Color(.systemBackground).opacity(0.75))
                .activitySystemActionForegroundColor(.primary)
        } dynamicIsland: { context in
            let s = context.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(s.icon).font(.system(size: 30)).padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    VStack(alignment: .trailing, spacing: 1) {
                        Text(s.dist).font(.headline).monospacedDigit()
                        Text("ETA \(s.eta)").font(.caption2).foregroundStyle(s.late ? Color.orange : Color.secondary)
                    }.padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(s.title).font(.headline).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(s.sub).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                        ProgressView(value: max(0, min(1, s.progress))).tint(accentColor(s))
                        HStack {
                            Text("Next: \(s.stop)").font(.caption).lineLimit(1)
                            Spacer(minLength: 6)
                            Countdown(s: s)
                        }
                    }
                }
            } compactLeading: {
                Text(s.icon)
            } compactTrailing: {
                Text(s.dist).monospacedDigit().foregroundStyle(accentColor(s))
            } minimal: {
                Text(s.icon)
            }
            .keylineTint(accentColor(s))
        }
    }
}
