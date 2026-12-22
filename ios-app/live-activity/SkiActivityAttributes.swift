// Shared between the app and the SkiLiveActivity widget extension (a copy lives in each).
import ActivityKit
import Foundation

@available(iOS 16.1, *)
struct SkiActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var icon: String        // 🚡 🏂 🚶 🏁
        var title: String       // "Take Télécabine Express"
        var sub: String         // "gondola up to TGV · ~12 min"
        var then: String        // next instruction
        var stop: String        // next stop name
        var stopIdx: Int
        var stops: Int
        var dist: String        // "2.7 km"
        var eta: String         // "12:55"
        var late: Bool
        var progress: Double    // 0...1 along the day's route
        var color: String       // hex tint for the current piste/lift
        var cutLabel: String    // "Lifts close"
        var cutAt: Date?        // countdown target
        var off: Bool           // off the planned route
    }
    var trip: String
}
