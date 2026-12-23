import type {EdgeControlConfig, TrackpadActionConfig} from '../types/config';

export interface GeneratedSwiftFile {
  path: string;
  title: string;
  summary: string;
  language: 'swift' | 'xml' | 'bash' | 'markdown';
  code: string;
}

function escapeSwiftString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function swiftActionExpr(action: TrackpadActionConfig): string {
  switch (action.type) {
    case 'media':
      return `.media(command: .${action.command})`;
    case 'shortcut':
      return `.shortcut(mode: .${action.mode}, shortcutName: "${escapeSwiftString(
        action.shortcutName || 'Fokus starten'
      )}", scriptPath: "${escapeSwiftString(action.scriptPath || '~/Scripts/toggle.sh')}")`;
    case 'hotkey':
      return `.hotkey(keyLabel: "${escapeSwiftString(action.keyLabel || 'Space')}", keyCode: ${
        action.keyCode
      }, command: ${action.modifiers.command}, shift: ${action.modifiers.shift}, option: ${
        action.modifiers.option
      }, control: ${action.modifiers.control})`;
    case 'screenshot':
      return `.screenshot(mode: .${action.mode}, copyToClipboard: ${action.copyToClipboard})`;
    case 'windowSnap':
      return `.windowSnap(mode: .${action.mode})`;
  }
}

export function generateSwiftProject(config: EdgeControlConfig): GeneratedSwiftFile[] {
  const left = config.zones.leftEdge;
  const right = config.zones.rightEdge;
  const top = config.zones.topTrigger;
  const topLeft = config.zones.topLeftCorner;
  const topRight = config.zones.topRightCorner;
  const sd = config.smartDetection;
  const durationSeconds = (config.overlay.durationMs / 1000).toFixed(2);

  return [
    {
      path: 'Package.swift',
      title: 'Package Manifest',
      summary: 'SwiftPM-Definition ohne externe Abhängigkeiten (macOS 14+, Apple Silicon).',
      language: 'swift',
      code: `// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "EdgeControl",
    platforms: [
        .macOS(.v14)
    ],
    products: [
        .executable(name: "EdgeControl", targets: ["EdgeControl"])
    ],
    targets: [
        .executableTarget(
            name: "EdgeControl",
            path: "Sources/EdgeControl",
            linkerSettings: [
                .linkedFramework("AppKit"),
                .linkedFramework("SwiftUI"),
                .linkedFramework("CoreAudio"),
                .linkedFramework("AudioToolbox"),
                .linkedFramework("ServiceManagement"),
                .linkedFramework("ApplicationServices")
            ]
        )
    ]
)
`,
    },
    {
      path: 'Sources/EdgeControl/Models/Configuration.swift',
      title: 'Konfiguration & Schema',
      summary: '5 Trackpad-Zonen, Force Click, Window-Snapping, Beschleunigungskurve, Overlay-Modus & Haptik.',
      language: 'swift',
      code: `import Foundation
import Combine

public enum AppearanceMode: String, Codable, CaseIterable {
    case system, light, dark
}

public enum TriggerMode: String, Codable, CaseIterable {
    case swipe, tap, click
}

public enum EdgeRole: String, Codable, CaseIterable, Identifiable {
    case volume, brightness, zoom, mediaSkip, none

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .volume: return "Lautstärke"
        case .brightness: return "Helligkeit"
        case .zoom: return "Zoom (⌘+/⌘−)"
        case .mediaSkip: return "Medien wechseln"
        case .none: return "Deaktiviert"
        }
    }
}

public enum MediaCommand: String, Codable, CaseIterable, Identifiable {
    case playPause, nextTrack, previousTrack, mute

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .playPause: return "Play / Pause"
        case .nextTrack: return "Nächster Titel"
        case .previousTrack: return "Vorheriger Titel"
        case .mute: return "Stummschalten"
        }
    }
}

public enum ShortcutMode: String, Codable, CaseIterable {
    case appleShortcut, shellScript
}

public enum ScreenshotMode: String, Codable, CaseIterable {
    case selection, fullScreen, recording
}

public enum WindowSnapMode: String, Codable, CaseIterable, Identifiable {
    case leftHalf, rightHalf, maximize, center

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .leftHalf: return "Fenster links"
        case .rightHalf: return "Fenster rechts"
        case .maximize: return "Fenster ausfüllen"
        case .center: return "Fenster zentrieren"
        }
    }
}

public enum HapticIntensity: String, Codable, CaseIterable {
    case light, medium, strong
}

public enum OverlayPosition: String, Codable, CaseIterable {
    case bottomCenter, center, topRight, sideEdges
}

public enum OverlayDisplayMode: String, Codable, CaseIterable, Identifiable {
    case glass, hidden

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .glass: return "Milchglas-Overlay"
        case .hidden: return "Unsichtbar (nur Haptik)"
        }
    }
}

public enum AccelerationCurve: String, Codable, CaseIterable, Identifiable {
    case linear, precision, adaptive

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .linear: return "Linear"
        case .precision: return "Feinfühlig"
        case .adaptive: return "Adaptiv"
        }
    }
}

public enum SmartPreset: String, Codable, CaseIterable {
    case strict, balanced, responsive, custom
}

public struct ZoneConfig: Codable, Equatable {
    public var role: EdgeRole
    public var enabled: Bool
    public var triggerMode: TriggerMode
    public var edgeWidthPercent: Double
    public var zoneHeightPercent: Double
    public var horizontalSpanPercent: Double
    public var sensitivity: Double
    public var deadzonePercent: Double
    public var invertDirection: Bool
}

public struct SmartDetectionConfig: Codable, Equatable {
    public var enabled: Bool
    public var preset: SmartPreset
    public var accelerationCurve: AccelerationCurve
    public var minHoldMs: Double
    public var directionLockRatio: Double
    public var palmRejection: Bool
    public var maxFingerSize: Double
    public var typingCooldownMs: Double
    public var multiTouchLock: Bool
    public var multiTouchCooldownMs: Double
    public var cursorDriftCancel: Bool
    public var minTapMs: Double
    public var maxTapMs: Double
    public var forceThreshold: Double

    public static func presetValues(_ preset: SmartPreset, keeping curve: AccelerationCurve = .adaptive) -> SmartDetectionConfig {
        switch preset {
        case .strict:
            return SmartDetectionConfig(
                enabled: true,
                preset: .strict,
                accelerationCurve: curve,
                minHoldMs: 130,
                directionLockRatio: 2.1,
                palmRejection: true,
                maxFingerSize: 13.5,
                typingCooldownMs: 550,
                multiTouchLock: true,
                multiTouchCooldownMs: 360,
                cursorDriftCancel: true,
                minTapMs: 45,
                maxTapMs: 240,
                forceThreshold: 1.55
            )
        case .responsive:
            return SmartDetectionConfig(
                enabled: true,
                preset: .responsive,
                accelerationCurve: curve,
                minHoldMs: 35,
                directionLockRatio: 1.25,
                palmRejection: true,
                maxFingerSize: 18.0,
                typingCooldownMs: 160,
                multiTouchLock: true,
                multiTouchCooldownMs: 140,
                cursorDriftCancel: true,
                minTapMs: 20,
                maxTapMs: 340,
                forceThreshold: 1.15
            )
        default:
            return SmartDetectionConfig(
                enabled: true,
                preset: .balanced,
                accelerationCurve: curve,
                minHoldMs: 85,
                directionLockRatio: 1.65,
                palmRejection: true,
                maxFingerSize: 15.5,
                typingCooldownMs: 350,
                multiTouchLock: true,
                multiTouchCooldownMs: 260,
                cursorDriftCancel: true,
                minTapMs: 35,
                maxTapMs: 280,
                forceThreshold: 1.35
            )
        }
    }
}

public enum TrackpadAction: Codable, Equatable {
    case media(command: MediaCommand)
    case shortcut(mode: ShortcutMode, shortcutName: String, scriptPath: String)
    case hotkey(keyLabel: String, keyCode: UInt16, command: Bool, shift: Bool, option: Bool, control: Bool)
    case screenshot(mode: ScreenshotMode, copyToClipboard: Bool)
    case windowSnap(mode: WindowSnapMode)

    public var summaryTitle: String {
        switch self {
        case .media(let command):
            return command.displayName
        case .shortcut(let mode, let name, let path):
            if mode == .appleShortcut {
                return name.isEmpty ? "Apple Shortcut" : name
            }
            return URL(fileURLWithPath: path).lastPathComponent
        case .hotkey(let label, _, let cmd, let shift, let opt, let ctrl):
            var prefix = ""
            if ctrl { prefix += "⌃" }
            if opt { prefix += "⌥" }
            if shift { prefix += "⇧" }
            if cmd { prefix += "⌘" }
            return prefix + label
        case .screenshot(let mode, _):
            switch mode {
            case .selection: return "Bereichs-Screenshot"
            case .fullScreen: return "Vollbild-Screenshot"
            case .recording: return "Bildschirmaufnahme"
            }
        case .windowSnap(let mode):
            return mode.displayName
        }
    }
}

public struct OverlayConfig: Codable, Equatable {
    public var displayMode: OverlayDisplayMode
    public var position: OverlayPosition
    public var durationSeconds: Double
    public var showPercent: Bool
    public var compactMode: Bool
}

public struct HapticConfig: Codable, Equatable {
    public var enabled: Bool
    public var intensity: HapticIntensity
    public var stepIntervalPercent: Int
}

public struct SystemConfig: Codable, Equatable {
    public var hideDockIcon: Bool
    public var launchAtLogin: Bool
}

public struct EdgeControlConfig: Codable, Equatable {
    public var enabled: Bool
    public var appearance: AppearanceMode
    public var leftEdge: ZoneConfig
    public var rightEdge: ZoneConfig
    public var topTrigger: ZoneConfig
    public var topLeftCorner: ZoneConfig
    public var topRightCorner: ZoneConfig
    public var topAction: TrackpadAction
    public var topSecondaryEnabled: Bool
    public var topSecondaryAction: TrackpadAction
    public var topLeftAction: TrackpadAction
    public var topRightAction: TrackpadAction
    public var smartDetection: SmartDetectionConfig
    public var overlay: OverlayConfig
    public var haptics: HapticConfig
    public var system: SystemConfig

    /// Generiert aus deinen aktuellen EdgeControl-Web-Einstellungen.
    public static let defaultPreset = EdgeControlConfig(
        enabled: ${config.enabled},
        appearance: .${config.appearance},
        leftEdge: ZoneConfig(
            role: .${left.role},
            enabled: ${left.enabled},
            triggerMode: .${left.triggerMode},
            edgeWidthPercent: ${left.edgeWidthPercent},
            zoneHeightPercent: ${left.zoneHeightPercent},
            horizontalSpanPercent: ${left.horizontalSpanPercent},
            sensitivity: ${left.sensitivity.toFixed(2)},
            deadzonePercent: ${left.deadzonePercent},
            invertDirection: ${left.invertDirection}
        ),
        rightEdge: ZoneConfig(
            role: .${right.role},
            enabled: ${right.enabled},
            triggerMode: .${right.triggerMode},
            edgeWidthPercent: ${right.edgeWidthPercent},
            zoneHeightPercent: ${right.zoneHeightPercent},
            horizontalSpanPercent: ${right.horizontalSpanPercent},
            sensitivity: ${right.sensitivity.toFixed(2)},
            deadzonePercent: ${right.deadzonePercent},
            invertDirection: ${right.invertDirection}
        ),
        topTrigger: ZoneConfig(
            role: .none,
            enabled: ${top.enabled},
            triggerMode: .${top.triggerMode},
            edgeWidthPercent: ${top.edgeWidthPercent},
            zoneHeightPercent: ${top.zoneHeightPercent},
            horizontalSpanPercent: ${top.horizontalSpanPercent},
            sensitivity: ${top.sensitivity.toFixed(2)},
            deadzonePercent: ${top.deadzonePercent},
            invertDirection: ${top.invertDirection}
        ),
        topLeftCorner: ZoneConfig(
            role: .none,
            enabled: ${topLeft.enabled},
            triggerMode: .${topLeft.triggerMode},
            edgeWidthPercent: ${topLeft.edgeWidthPercent},
            zoneHeightPercent: ${topLeft.zoneHeightPercent},
            horizontalSpanPercent: ${topLeft.edgeWidthPercent},
            sensitivity: 1.0,
            deadzonePercent: ${topLeft.deadzonePercent},
            invertDirection: false
        ),
        topRightCorner: ZoneConfig(
            role: .none,
            enabled: ${topRight.enabled},
            triggerMode: .${topRight.triggerMode},
            edgeWidthPercent: ${topRight.edgeWidthPercent},
            zoneHeightPercent: ${topRight.zoneHeightPercent},
            horizontalSpanPercent: ${topRight.edgeWidthPercent},
            sensitivity: 1.0,
            deadzonePercent: ${topRight.deadzonePercent},
            invertDirection: false
        ),
        topAction: ${swiftActionExpr(config.topAction)},
        topSecondaryEnabled: ${config.topSecondaryEnabled},
        topSecondaryAction: ${swiftActionExpr(config.topSecondaryAction)},
        topLeftAction: ${swiftActionExpr(config.topLeftAction)},
        topRightAction: ${swiftActionExpr(config.topRightAction)},
        smartDetection: SmartDetectionConfig(
            enabled: ${sd.enabled},
            preset: .${sd.preset},
            accelerationCurve: .${sd.accelerationCurve},
            minHoldMs: ${sd.minHoldMs},
            directionLockRatio: ${sd.directionLockRatio.toFixed(2)},
            palmRejection: ${sd.palmRejection},
            maxFingerSize: ${sd.maxFingerSize.toFixed(1)},
            typingCooldownMs: ${sd.typingCooldownMs},
            multiTouchLock: ${sd.multiTouchLock},
            multiTouchCooldownMs: ${sd.multiTouchCooldownMs},
            cursorDriftCancel: ${sd.cursorDriftCancel},
            minTapMs: ${sd.minTapMs},
            maxTapMs: ${sd.maxTapMs},
            forceThreshold: ${sd.forceThreshold.toFixed(2)}
        ),
        overlay: OverlayConfig(
            displayMode: .${config.overlay.displayMode},
            position: .${config.overlay.position},
            durationSeconds: ${durationSeconds},
            showPercent: ${config.overlay.showPercent},
            compactMode: ${config.overlay.compactMode}
        ),
        haptics: HapticConfig(
            enabled: ${config.haptics.enabled},
            intensity: .${config.haptics.intensity},
            stepIntervalPercent: ${config.haptics.stepIntervalPercent}
        ),
        system: SystemConfig(
            hideDockIcon: ${config.system.hideDockIcon},
            launchAtLogin: ${config.system.launchAtLogin}
        )
    )
}

@MainActor
public final class ConfigStore: ObservableObject {
    @Published public var config: EdgeControlConfig {
        didSet { save() }
    }

    private let fileURL: URL

    public init() {
        let supportDir = FileManager.default
            .urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("EdgeControl", isDirectory: true)
        try? FileManager.default.createDirectory(at: supportDir, withIntermediateDirectories: true)
        self.fileURL = supportDir.appendingPathComponent("config.json")

        if let data = try? Data(contentsOf: fileURL),
           let decoded = try? JSONDecoder().decode(EdgeControlConfig.self, from: data) {
            self.config = decoded
        } else {
            self.config = .defaultPreset
        }
    }

    public func save() {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        if let data = try? encoder.encode(config) {
            try? data.write(to: fileURL, options: .atomic)
        }
    }

    public func resetToPreset() {
        config = .defaultPreset
    }
}
`,
    },
    {
      path: 'Sources/EdgeControl/EdgeControlApp.swift',
      title: 'Menüleisten-Agent & Start',
      summary: 'Steuert Ränder, obere Ecken, Force Click, Overlay-Modus (Milchglas/Unsichtbar) und Autostart.',
      language: 'swift',
      code: `import SwiftUI
import AppKit
import ServiceManagement

@main
struct EdgeControlApp: App {
    @StateObject private var coordinator = AppCoordinator()

    var body: some Scene {
        MenuBarExtra {
            MenuBarPopoverView(coordinator: coordinator, store: coordinator.store)
        } label: {
            Image(systemName: coordinator.store.config.enabled ? "rectangle.and.hand.point.up.left.filled" : "hand.raised.slash")
                .symbolRenderingMode(.hierarchical)
        }
        .menuBarExtraStyle(.window)

        Settings {
            SettingsView(store: coordinator.store, onApplySystem: coordinator.syncSystemSettings)
                .frame(width: 520, height: 620)
        }
    }
}

@MainActor
final class AppCoordinator: ObservableObject {
    let store = ConfigStore()
    let overlay = GlassOverlayController()
    let haptics = HapticService()
    let actionRegistry = ActionRegistry()
    private let inputEngine = TrackpadInputEngine()
    private var zoomAccumulator: Double = 0
    private var skipAccumulator: Double = 0

    init() {
        syncSystemSettings()
        wireInputEngine()
        if store.config.enabled {
            inputEngine.start()
        }
    }

    func toggleEnabled() {
        store.config.enabled.toggle()
        if store.config.enabled {
            inputEngine.start()
        } else {
            inputEngine.stop()
            overlay.hideImmediately()
        }
    }

    func syncSystemSettings() {
        let policy: NSApplication.ActivationPolicy = store.config.system.hideDockIcon ? .accessory : .regular
        NSApp.setActivationPolicy(policy)

        do {
            if store.config.system.launchAtLogin {
                try SMAppService.mainApp.register()
            } else {
                try SMAppService.mainApp.unregister()
            }
        } catch {
            NSLog("EdgeControl Autostart konnte nicht aktualisiert werden: \\(error.localizedDescription)")
        }
    }

    private func wireInputEngine() {
        inputEngine.configProvider = { [weak self] in
            self?.store.config ?? .defaultPreset
        }

        inputEngine.onZoneDelta = { [weak self] zone, deltaY in
            guard let self, self.store.config.enabled else { return }
            let cfg = self.store.config
            let zoneCfg = zone == .leftEdge ? cfg.leftEdge : cfg.rightEdge
            guard zoneCfg.enabled, zoneCfg.role != .none else { return }

            let direction = zoneCfg.invertDirection ? -deltaY : deltaY
            let scaled = direction * zoneCfg.sensitivity
            self.applyEdgeRole(zoneCfg.role, zone: zone, deltaNormalized: scaled, config: cfg)
        }

        inputEngine.onTopTrigger = { [weak self] in
            guard let self, self.store.config.enabled, self.store.config.topTrigger.enabled else { return }
            self.runAction(self.store.config.topAction, strongHaptic: false)
        }

        inputEngine.onTopSecondaryTrigger = { [weak self] in
            guard let self,
                  self.store.config.enabled,
                  self.store.config.topTrigger.enabled,
                  self.store.config.topSecondaryEnabled else { return }
            self.runAction(self.store.config.topSecondaryAction, strongHaptic: true)
        }

        inputEngine.onCornerTrigger = { [weak self] zone in
            guard let self, self.store.config.enabled else { return }
            if zone == .topLeftCorner && self.store.config.topLeftCorner.enabled {
                self.runAction(self.store.config.topLeftAction, strongHaptic: false)
            } else if zone == .topRightCorner && self.store.config.topRightCorner.enabled {
                self.runAction(self.store.config.topRightAction, strongHaptic: false)
            }
        }
    }

    private func runAction(_ action: TrackpadAction, strongHaptic: Bool) {
        if strongHaptic {
            haptics.triggerStrong(config: store.config.haptics)
        } else {
            haptics.triggerSingle(config: store.config.haptics)
        }
        let feedback = actionRegistry.execute(action)
        overlay.show(
            kind: .action,
            title: feedback.title,
            valuePercent: nil,
            detail: feedback.detail,
            symbol: feedback.symbol,
            config: store.config
        )
    }

    private func applyEdgeRole(_ role: EdgeRole, zone: GestureZone, deltaNormalized: Double, config: EdgeControlConfig) {
        switch role {
        case .volume:
            let next = SystemVolumeController.adjust(by: deltaNormalized)
            haptics.triggerDetentIfNeeded(for: zone, valuePercent: next, config: config.haptics)
            overlay.show(
                kind: .volume,
                title: "Lautstärke",
                valuePercent: next,
                symbol: next <= 0 ? "speaker.slash.fill" : (next < 45 ? "speaker.wave.1.fill" : "speaker.wave.3.fill"),
                config: config
            )

        case .brightness:
            let next = SystemBrightnessController.adjust(by: deltaNormalized)
            haptics.triggerDetentIfNeeded(for: zone, valuePercent: next, config: config.haptics)
            overlay.show(
                kind: .brightness,
                title: "Helligkeit",
                valuePercent: next,
                symbol: "sun.max.fill",
                config: config
            )

        case .zoom:
            zoomAccumulator += deltaNormalized
            if abs(zoomAccumulator) >= 0.08 {
                let zoomIn = zoomAccumulator > 0
                zoomAccumulator = 0
                let feedback = SystemZoomController.step(zoomIn: zoomIn)
                haptics.triggerSingle(config: config.haptics)
                overlay.show(
                    kind: .action,
                    title: feedback.title,
                    valuePercent: nil,
                    detail: feedback.detail,
                    symbol: feedback.symbol,
                    config: config
                )
            }

        case .mediaSkip:
            skipAccumulator += deltaNormalized
            if abs(skipAccumulator) >= 0.16 {
                let forward = skipAccumulator > 0
                skipAccumulator = 0
                let feedback = MediaActionExecutor.run(forward ? .nextTrack : .previousTrack)
                haptics.triggerSingle(config: config.haptics)
                overlay.show(
                    kind: .action,
                    title: feedback.title,
                    valuePercent: nil,
                    detail: feedback.detail,
                    symbol: feedback.symbol,
                    config: config
                )
            }

        case .none:
            break
        }
    }
}

struct MenuBarPopoverView: View {
    @ObservedObject var coordinator: AppCoordinator
    @ObservedObject var store: ConfigStore
    @Environment(\\.openSettings) private var openSettings

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("EdgeControl")
                    .font(.headline)
                Spacer()
                Toggle("", isOn: Binding(
                    get: { store.config.enabled },
                    set: { _ in coordinator.toggleEnabled() }
                ))
                .toggleStyle(.switch)
                .labelsHidden()
            }

            Divider()

            VStack(spacing: 8) {
                Toggle("Links · \\(store.config.leftEdge.role.displayName)", isOn: $store.config.leftEdge.enabled)
                Toggle("Rechts · \\(store.config.rightEdge.role.displayName)", isOn: $store.config.rightEdge.enabled)
                Toggle("Oben · \\(store.config.topAction.summaryTitle)", isOn: $store.config.topTrigger.enabled)
                Toggle("Ecke links · \\(store.config.topLeftAction.summaryTitle)", isOn: $store.config.topLeftCorner.enabled)
                Toggle("Ecke rechts · \\(store.config.topRightAction.summaryTitle)", isOn: $store.config.topRightCorner.enabled)
            }
            .font(.subheadline)
            .disabled(!store.config.enabled)

            VStack(alignment: .leading, spacing: 2) {
                if store.config.topSecondaryEnabled {
                    Text("Force Click oben: \\(store.config.topSecondaryAction.summaryTitle)")
                }
                if store.config.overlay.displayMode == .hidden {
                    Text("Overlay unsichtbar · nur Haptik aktiv")
                } else if store.config.smartDetection.enabled {
                    Text("Smarte Erkennung · \\(store.config.smartDetection.accelerationCurve.displayName)")
                }
            }
            .font(.caption)
            .foregroundColor(.secondary)

            Divider()

            HStack {
                Button("Einstellungen…") {
                    openSettings()
                    NSApp.activate(ignoringOtherApps: true)
                }
                Spacer()
                Button("Beenden") {
                    NSApp.terminate(nil)
                }
                .foregroundColor(.secondary)
            }
            .buttonStyle(.plain)
            .font(.subheadline)
        }
        .padding(14)
        .frame(width: 286)
    }
}
`,
    },
    {
      path: 'Sources/EdgeControl/Core/TrackpadInputEngine.swift',
      title: 'Smarte Multitouch-Engine',
      summary: 'Randzonen, obere Ecken, Force Click, Geschwindigkeitskurve & 7-stufige Zufallsfilter.',
      language: 'swift',
      code: `import Foundation
import Darwin
import ApplicationServices

public enum GestureZone {
    case leftEdge
    case rightEdge
    case topTrigger
    case topLeftCorner
    case topRightCorner
}

private struct MTPoint {
    var x: Float
    var y: Float
}

private struct MTVector {
    var position: MTPoint
    var velocity: MTPoint
}

private struct MTTouch {
    var frame: Int32
    var timestamp: Double
    var pathIndex: Int32
    var state: UInt32
    var fingerID: Int32
    var handID: Int32
    var normalizedVector: MTVector
    var zTotal: Float
    var field9: Int32
    var angle: Float
    var majorAxis: Float
    var minorAxis: Float
    var absoluteVector: MTVector
    var field14: Int32
    var field15: Int32
    var zDensity: Float
}

private typealias MTContactCallback = @convention(c) (UnsafeMutableRawPointer?, UnsafeMutableRawPointer?, Int32, Double, Int32) -> Int32
private typealias MTDeviceCreateListFn = @convention(c) () -> Unmanaged<CFArray>?
private typealias MTRegisterCallbackFn = @convention(c) (UnsafeMutableRawPointer, MTContactCallback) -> Void
private typealias MTUnregisterCallbackFn = @convention(c) (UnsafeMutableRawPointer, MTContactCallback) -> Void
private typealias MTDeviceStartFn = @convention(c) (UnsafeMutableRawPointer, Int32) -> Void
private typealias MTDeviceStopFn = @convention(c) (UnsafeMutableRawPointer) -> Void

private enum FingerPhase {
    case candidate
    case engaged
    case rejected
}

private struct TrackedFinger {
    let zone: GestureZone
    var phase: FingerPhase
    let startX: Double
    let startY: Double
    var lastY: Double
    var lastTimestamp: TimeInterval
    var totalDeltaX: Double
    var totalDeltaY: Double
    var peakForce: Float
    let startTime: TimeInterval
}

private func applyAccelerationCurve(rawDelta: Double, speedPerSec: Double, curve: AccelerationCurve) -> Double {
    switch curve {
    case .linear:
        return rawDelta
    case .precision:
        let gain = 0.52 + min(0.65, speedPerSec * 0.45)
        return rawDelta * gain
    case .adaptive:
        let clampedSpeed = max(0.0, min(2.6, speedPerSec))
        let gain = 0.45 + pow(clampedSpeed, 1.35) * 0.58
        return rawDelta * min(2.25, gain)
    }
}

/// Hardwarenahes Modul für MultitouchSupport.framework (Apple Silicon).
/// Erkennt linke/rechte Ränder, obere Ecken, Force Click auf der oberen Zone
/// sowie die Geschwindigkeitskurve (langsam fein, schnell grob) in O(1)-Float-Code.
public final class TrackpadInputEngine {
    public var configProvider: () -> EdgeControlConfig = { .defaultPreset }
    public var onZoneDelta: ((GestureZone, Double) -> Void)?
    public var onTopTrigger: (() -> Void)?
    public var onTopSecondaryTrigger: (() -> Void)?
    public var onCornerTrigger: ((GestureZone) -> Void)?

    private static weak var sharedInstance: TrackpadInputEngine?

    private var frameworkHandle: UnsafeMutableRawPointer?
    private var devices: [UnsafeMutableRawPointer] = []
    private var trackedFingers: [Int32: TrackedFinger] = [:]
    private var lastMultiTouchTimestamp: TimeInterval = -100
    private var running = false

    public init() {
        Self.sharedInstance = self
    }

    public func start() {
        guard !running else { return }
        guard let handle = dlopen("/System/Library/PrivateFrameworks/MultitouchSupport.framework/MultitouchSupport", RTLD_NOW) else {
            NSLog("EdgeControl: MultitouchSupport konnte nicht geladen werden.")
            return
        }
        frameworkHandle = handle

        guard
            let createListSym = dlsym(handle, "MTDeviceCreateList"),
            let registerSym = dlsym(handle, "MTRegisterContactFrameCallback"),
            let startSym = dlsym(handle, "MTDeviceStart")
        else { return }

        let createList = unsafeBitCast(createListSym, to: MTDeviceCreateListFn.self)
        let registerCallback = unsafeBitCast(registerSym, to: MTRegisterCallbackFn.self)
        let startDevice = unsafeBitCast(startSym, to: MTDeviceStartFn.self)

        guard let cfArray = createList()?.takeRetainedValue() else { return }
        let count = CFArrayGetCount(cfArray)
        devices = []

        for idx in 0..<count {
            if let devicePtr = CFArrayGetValueAtIndex(cfArray, idx) {
                let device = UnsafeMutableRawPointer(mutating: devicePtr)
                registerCallback(device, Self.frameCallback)
                startDevice(device, 0)
                devices.append(device)
            }
        }
        running = true
    }

    public func stop() {
        guard running, let handle = frameworkHandle else { return }
        if let unregSym = dlsym(handle, "MTUnregisterContactFrameCallback"),
           let stopSym = dlsym(handle, "MTDeviceStop") {
            let unregister = unsafeBitCast(unregSym, to: MTUnregisterCallbackFn.self)
            let stopDevice = unsafeBitCast(stopSym, to: MTDeviceStopFn.self)
            for device in devices {
                unregister(device, Self.frameCallback)
                stopDevice(device)
            }
        }
        devices.removeAll()
        trackedFingers.removeAll()
        running = false
    }

    private func isTypingRecently(cooldownMs: Double) -> Bool {
        guard cooldownMs > 0 else { return false }
        let sinceKey = CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: .keyDown)
        return sinceKey < (cooldownMs / 1000.0)
    }

    private static let frameCallback: MTContactCallback = { _, rawTouches, count, timestamp, _ in
        guard let engine = TrackpadInputEngine.sharedInstance, let rawTouches else { return 0 }
        let cfg = engine.configProvider()
        guard cfg.enabled else { return 0 }

        let smart = cfg.smartDetection
        let activeCount = Int(count)

        if smart.enabled && smart.multiTouchLock && activeCount >= 2 {
            engine.lastMultiTouchTimestamp = timestamp
            for id in engine.trackedFingers.keys {
                engine.trackedFingers[id]?.phase = .rejected
            }
            return 0
        }

        let inMultiTouchCooldown = smart.enabled
            && smart.multiTouchLock
            && (timestamp - engine.lastMultiTouchTimestamp) < (smart.multiTouchCooldownMs / 1000.0)

        let touches = rawTouches.assumingMemoryBound(to: MTTouch.self)

        for i in 0..<activeCount {
            let touch = touches[i]
            let x = Double(touch.normalizedVector.position.x)
            let y = Double(touch.normalizedVector.position.y)
            guard x.isFinite, y.isFinite else { continue }
            let id = touch.fingerID
            let isStart = (touch.state == 3 || touch.state == 4)
            let isEnd = (touch.state >= 5 || touch.state == 0)

            if engine.trackedFingers[id] == nil && isStart {
                guard let zone = engine.detectZone(x: x, y: y, config: cfg) else {
                    continue
                }

                let palmBlocked = smart.enabled && smart.palmRejection && Double(touch.majorAxis) > smart.maxFingerSize
                let typingBlocked = smart.enabled && engine.isTypingRecently(cooldownMs: smart.typingCooldownMs)

                let initialPhase: FingerPhase
                if palmBlocked || typingBlocked || inMultiTouchCooldown {
                    initialPhase = .rejected
                } else {
                    initialPhase = smart.enabled ? .candidate : .engaged
                }

                engine.trackedFingers[id] = TrackedFinger(
                    zone: zone,
                    phase: initialPhase,
                    startX: x,
                    startY: y,
                    lastY: y,
                    lastTimestamp: timestamp,
                    totalDeltaX: 0,
                    totalDeltaY: 0,
                    peakForce: touch.zTotal,
                    startTime: timestamp
                )
                continue
            }

            guard var tracked = engine.trackedFingers[id] else { continue }
            if touch.zTotal > tracked.peakForce {
                tracked.peakForce = touch.zTotal
            }

            if touch.state == 4 {
                let deltaY = y - tracked.lastY
                let dt = max(0.004, timestamp - tracked.lastTimestamp)
                let speedPerSec = abs(deltaY) / dt
                tracked.lastY = y
                tracked.lastTimestamp = timestamp
                tracked.totalDeltaX = x - tracked.startX
                tracked.totalDeltaY = y - tracked.startY

                if smart.enabled && smart.palmRejection && Double(touch.majorAxis) > smart.maxFingerSize {
                    tracked.phase = .rejected
                }

                if tracked.zone == .leftEdge || tracked.zone == .rightEdge {
                    let zoneCfg = tracked.zone == .leftEdge ? cfg.leftEdge : cfg.rightEdge
                    let deadzone = zoneCfg.deadzonePercent / 100.0
                    let absDX = abs(tracked.totalDeltaX)
                    let absDY = abs(tracked.totalDeltaY)

                    let edgeWidth = zoneCfg.edgeWidthPercent / 100.0
                    let driftedInward = smart.enabled && smart.cursorDriftCancel && (
                        (tracked.zone == .leftEdge && x > edgeWidth * 1.45) ||
                        (tracked.zone == .rightEdge && x < 1.0 - edgeWidth * 1.45)
                    )

                    if driftedInward {
                        tracked.phase = .rejected
                    }

                    if tracked.phase == .candidate {
                        let holdMs = (timestamp - tracked.startTime) * 1000.0
                        let ratio = absDY / max(absDX, 0.0005)

                        if absDX > 0.02 && ratio < smart.directionLockRatio * 0.72 {
                            tracked.phase = .rejected
                        } else if holdMs >= smart.minHoldMs && absDY >= deadzone && ratio >= smart.directionLockRatio {
                            tracked.phase = .engaged
                        }
                    }

                    if tracked.phase == .engaged && abs(deltaY) > 0.0008 {
                        let zone = tracked.zone
                        let curvedDelta = applyAccelerationCurve(
                            rawDelta: deltaY,
                            speedPerSec: speedPerSec,
                            curve: smart.accelerationCurve
                        )
                        DispatchQueue.main.async {
                            engine.onZoneDelta?(zone, curvedDelta)
                        }
                    }
                }

                engine.trackedFingers[id] = tracked
            }

            if isEnd {
                if tracked.phase != .rejected {
                    let durationMs = (timestamp - tracked.startTime) * 1000.0
                    let travel = hypot(tracked.totalDeltaX, tracked.totalDeltaY)
                    let minTap = smart.enabled ? smart.minTapMs : 0
                    let maxTap = smart.enabled ? smart.maxTapMs : 420

                    if tracked.zone == .topTrigger {
                        let isForceClick = cfg.topSecondaryEnabled && Double(tracked.peakForce) >= smart.forceThreshold && travel < 0.055
                        let wantsClick = cfg.topTrigger.triggerMode == .click
                        let validTap = !wantsClick && durationMs >= minTap && durationMs <= maxTap && travel < 0.045
                        let validClick = wantsClick && Double(tracked.peakForce) > 1.05 && travel < 0.055

                        if isForceClick {
                            DispatchQueue.main.async {
                                engine.onTopSecondaryTrigger?()
                            }
                        } else if validTap || validClick {
                            DispatchQueue.main.async {
                                engine.onTopTrigger?()
                            }
                        }
                    } else if tracked.zone == .topLeftCorner || tracked.zone == .topRightCorner {
                        let cornerCfg = tracked.zone == .topLeftCorner ? cfg.topLeftCorner : cfg.topRightCorner
                        let wantsClick = cornerCfg.triggerMode == .click
                        let validTap = !wantsClick && durationMs >= minTap && durationMs <= maxTap && travel < 0.05
                        let validClick = wantsClick && Double(tracked.peakForce) > 1.05 && travel < 0.055
                        if validTap || validClick {
                            let zone = tracked.zone
                            DispatchQueue.main.async {
                                engine.onCornerTrigger?(zone)
                            }
                        }
                    }
                }
                engine.trackedFingers.removeValue(forKey: id)
            }
        }
        return 0
    }

    private func detectZone(x: Double, y: Double, config: EdgeControlConfig) -> GestureZone? {
        // Obere Ecken zuerst prüfen, damit sie nicht von den Randzonen überdeckt werden.
        if config.topLeftCorner.enabled {
            let cornerW = config.topLeftCorner.edgeWidthPercent / 100.0
            let cornerH = config.topLeftCorner.zoneHeightPercent / 100.0
            if x <= cornerW && y >= (1.0 - cornerH) {
                return .topLeftCorner
            }
        }
        if config.topRightCorner.enabled {
            let cornerW = config.topRightCorner.edgeWidthPercent / 100.0
            let cornerH = config.topRightCorner.zoneHeightPercent / 100.0
            if x >= (1.0 - cornerW) && y >= (1.0 - cornerH) {
                return .topRightCorner
            }
        }

        let topStart = 1.0 - (config.topTrigger.zoneHeightPercent / 100.0)
        let halfSpan = (config.topTrigger.horizontalSpanPercent / 100.0) / 2.0
        if config.topTrigger.enabled && y >= topStart && abs(x - 0.5) <= halfSpan {
            return .topTrigger
        }

        let leftWidth = config.leftEdge.edgeWidthPercent / 100.0
        let rightStart = 1.0 - (config.rightEdge.edgeWidthPercent / 100.0)
        if config.leftEdge.enabled && config.leftEdge.role != .none && x <= leftWidth && y < 0.94 && y > 0.06 {
            return .leftEdge
        }
        if config.rightEdge.enabled && config.rightEdge.role != .none && x >= rightStart && y < 0.94 && y > 0.06 {
            return .rightEdge
        }
        return nil
    }

    deinit {
        stop()
    }
}
`,
    },
    {
      path: 'Sources/EdgeControl/Core/HapticService.swift',
      title: 'Haptisches Feedback',
      summary: 'Force-Touch-Taptic-Engine inkl. stärkerem Sekundär-Impuls für Force Click.',
      language: 'swift',
      code: `import AppKit

public final class HapticService {
    private var lastDetentBucket: [GestureZone: Int] = [:]

    public init() {}

    public func triggerDetentIfNeeded(for zone: GestureZone, valuePercent: Double, config: HapticConfig) {
        guard config.enabled else { return }
        let step = max(1, config.stepIntervalPercent)
        let bucket = Int(valuePercent.rounded()) / step
        if lastDetentBucket[zone] != bucket {
            lastDetentBucket[zone] = bucket
            perform(intensity: config.intensity)
        }
    }

    public func triggerSingle(config: HapticConfig) {
        guard config.enabled else { return }
        perform(intensity: config.intensity)
    }

    public func triggerStrong(config: HapticConfig) {
        guard config.enabled else { return }
        perform(intensity: .strong)
    }

    private func perform(intensity: HapticIntensity) {
        let pattern: NSHapticFeedbackManager.FeedbackPattern
        switch intensity {
        case .light:
            pattern = .generic
        case .medium:
            pattern = .alignment
        case .strong:
            pattern = .levelChange
        }
        NSHapticFeedbackManager.defaultPerformer.perform(pattern, performanceTime: .now)
    }
}
`,
    },
    {
      path: 'Sources/EdgeControl/Actions/ActionRegistry.swift',
      title: 'Aktionen & Fenster-Snapping',
      summary: 'Lautstärke, Helligkeit, Zoom, Medien, Shortcuts, Hotkeys, Screenshots & AX-Fenster-Snapping.',
      language: 'swift',
      code: `import Foundation
import AppKit
import CoreAudio
import AudioToolbox
import ApplicationServices

public struct ActionFeedback {
    public let title: String
    public let detail: String
    public let symbol: String
}

/// Schnittstelle für zukünftige Erweiterungs-Module.
public protocol ActionExecutable {
    func execute() -> ActionFeedback
}

public final class ActionRegistry {
    public init() {}

    public func execute(_ action: TrackpadAction) -> ActionFeedback {
        switch action {
        case .media(let command):
            return MediaActionExecutor.run(command)
        case .shortcut(let mode, let shortcutName, let scriptPath):
            return ShortcutActionExecutor.run(mode: mode, shortcutName: shortcutName, scriptPath: scriptPath)
        case .hotkey(let keyLabel, let keyCode, let cmd, let shift, let option, let control):
            return HotkeyActionExecutor.run(
                label: keyLabel,
                keyCode: keyCode,
                command: cmd,
                shift: shift,
                option: option,
                control: control
            )
        case .screenshot(let mode, let copyToClipboard):
            return ScreenshotActionExecutor.run(mode: mode, copyToClipboard: copyToClipboard)
        case .windowSnap(let mode):
            return WindowSnapExecutor.run(mode)
        }
    }
}

public enum SystemVolumeController {
    private static func defaultOutputDevice() -> AudioDeviceID {
        var deviceID = AudioDeviceID(0)
        var size = UInt32(MemoryLayout<AudioDeviceID>.size)
        var address = AudioObjectPropertyAddress(
            mSelector: kAudioHardwarePropertyDefaultOutputDevice,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &address, 0, nil, &size, &deviceID)
        return deviceID
    }

    public static func currentVolume() -> Double {
        let device = defaultOutputDevice()
        var volume = Float32(0.5)
        var size = UInt32(MemoryLayout<Float32>.size)
        var address = AudioObjectPropertyAddress(
            mSelector: kAudioHardwareServiceDeviceProperty_VirtualMainVolume,
            mScope: kAudioDevicePropertyScopeOutput,
            mElement: kAudioObjectPropertyElementMain
        )
        AudioObjectGetPropertyData(device, &address, 0, nil, &size, &volume)
        return Double(volume) * 100.0
    }

    @discardableResult
    public static func adjust(by deltaNormalized: Double) -> Double {
        let device = defaultOutputDevice()
        let nextPercent = min(100.0, max(0.0, currentVolume() + deltaNormalized * 100.0))
        var nextFloat = Float32(nextPercent / 100.0)
        let size = UInt32(MemoryLayout<Float32>.size)
        var address = AudioObjectPropertyAddress(
            mSelector: kAudioHardwareServiceDeviceProperty_VirtualMainVolume,
            mScope: kAudioDevicePropertyScopeOutput,
            mElement: kAudioObjectPropertyElementMain
        )
        AudioObjectSetPropertyData(device, &address, 0, nil, size, &nextFloat)
        return nextPercent
    }

    public static func toggleMute() -> Bool {
        let device = defaultOutputDevice()
        var muted: UInt32 = 0
        var size = UInt32(MemoryLayout<UInt32>.size)
        var address = AudioObjectPropertyAddress(
            mSelector: kAudioDevicePropertyMute,
            mScope: kAudioDevicePropertyScopeOutput,
            mElement: kAudioObjectPropertyElementMain
        )
        AudioObjectGetPropertyData(device, &address, 0, nil, &size, &muted)
        var nextMuted: UInt32 = muted == 0 ? 1 : 0
        AudioObjectSetPropertyData(device, &address, 0, nil, size, &nextMuted)
        return nextMuted == 1
    }
}

public enum SystemBrightnessController {
    private typealias GetBrightnessFn = @convention(c) (CGDirectDisplayID, UnsafeMutablePointer<Float>) -> Int32
    private typealias SetBrightnessFn = @convention(c) (CGDirectDisplayID, Float) -> Int32

    private static var cachedValue: Double = 70.0
    private static let handle = dlopen("/System/Library/PrivateFrameworks/DisplayServices.framework/DisplayServices", RTLD_NOW)

    @discardableResult
    public static func adjust(by deltaNormalized: Double) -> Double {
        let displayID = CGMainDisplayID()
        var current: Float = Float(cachedValue / 100.0)

        if let handle,
           let getSym = dlsym(handle, "DisplayServicesGetBrightness"),
           let setSym = dlsym(handle, "DisplayServicesSetBrightness") {
            let getFn = unsafeBitCast(getSym, to: GetBrightnessFn.self)
            let setFn = unsafeBitCast(setSym, to: SetBrightnessFn.self)
            _ = getFn(displayID, &current)
            let next = min(1.0, max(0.05, current + Float(deltaNormalized)))
            _ = setFn(displayID, next)
            cachedValue = Double(next) * 100.0
            return cachedValue
        }

        cachedValue = min(100.0, max(5.0, cachedValue + deltaNormalized * 100.0))
        return cachedValue
    }
}

public enum SystemZoomController {
    public static func step(zoomIn: Bool) -> ActionFeedback {
        let keyCode: UInt16 = zoomIn ? 24 : 27
        let source = CGEventSource(stateID: .hidSystemState)
        if let down = CGEvent(keyboardEventSource: source, virtualKey: keyCode, keyDown: true),
           let up = CGEvent(keyboardEventSource: source, virtualKey: keyCode, keyDown: false) {
            down.flags = .maskCommand
            up.flags = .maskCommand
            down.post(tap: .cghidEventTap)
            up.post(tap: .cghidEventTap)
        }
        return ActionFeedback(
            title: zoomIn ? "Vergrößern (⌘+)" : "Verkleinern (⌘−)",
            detail: "Ansichts-Zoom",
            symbol: zoomIn ? "plus.magnifyingglass" : "minus.magnifyingglass"
        )
    }
}

enum MediaActionExecutor {
    static func run(_ command: MediaCommand) -> ActionFeedback {
        if command == .mute {
            let isMuted = SystemVolumeController.toggleMute()
            return ActionFeedback(
                title: isMuted ? "Ton aus" : "Ton an",
                detail: "Systemton umgeschaltet",
                symbol: isMuted ? "speaker.slash.fill" : "speaker.wave.2.fill"
            )
        }

        let keyType: Int32
        let feedback: ActionFeedback
        switch command {
        case .playPause:
            keyType = 16
            feedback = ActionFeedback(title: "Play / Pause", detail: "Mediensteuerung", symbol: "playpause.fill")
        case .nextTrack:
            keyType = 17
            feedback = ActionFeedback(title: "Nächster Titel", detail: "Mediensteuerung", symbol: "forward.fill")
        case .previousTrack:
            keyType = 18
            feedback = ActionFeedback(title: "Vorheriger Titel", detail: "Mediensteuerung", symbol: "backward.fill")
        case .mute:
            keyType = 7
            feedback = ActionFeedback(title: "Stummschalten", detail: "Mediensteuerung", symbol: "speaker.slash.fill")
        }
        sendMediaKey(keyType)
        return feedback
    }

    private static func sendMediaKey(_ key: Int32) {
        let flagsDown = NSEvent.ModifierFlags(rawValue: 0xa00)
        let flagsUp = NSEvent.ModifierFlags(rawValue: 0xb00)
        let dataDown = Int((key << 16) | (0xa << 8))
        let dataUp = Int((key << 16) | (0xb << 8))

        if let down = NSEvent.otherEvent(
            with: .systemDefined,
            location: .zero,
            modifierFlags: flagsDown,
            timestamp: 0,
            windowNumber: 0,
            context: nil,
            subtype: 8,
            data1: dataDown,
            data2: -1
        ) {
            down.cgEvent?.post(tap: .cghidEventTap)
        }
        if let up = NSEvent.otherEvent(
            with: .systemDefined,
            location: .zero,
            modifierFlags: flagsUp,
            timestamp: 0,
            windowNumber: 0,
            context: nil,
            subtype: 8,
            data1: dataUp,
            data2: -1
        ) {
            up.cgEvent?.post(tap: .cghidEventTap)
        }
    }
}

enum ShortcutActionExecutor {
    static func run(mode: ShortcutMode, shortcutName: String, scriptPath: String) -> ActionFeedback {
        let process = Process()
        if mode == .appleShortcut {
            process.executableURL = URL(fileURLWithPath: "/usr/bin/shortcuts")
            process.arguments = ["run", shortcutName]
            try? process.run()
            return ActionFeedback(title: shortcutName, detail: "Apple Shortcut gestartet", symbol: "sparkles")
        } else {
            let expanded = (scriptPath as NSString).expandingTildeInPath
            process.executableURL = URL(fileURLWithPath: "/bin/zsh")
            process.arguments = [expanded]
            try? process.run()
            let label = URL(fileURLWithPath: expanded).lastPathComponent
            return ActionFeedback(title: label, detail: "Shell-Skript ausgeführt", symbol: "terminal")
        }
    }
}

enum HotkeyActionExecutor {
    static func run(label: String, keyCode: UInt16, command: Bool, shift: Bool, option: Bool, control: Bool) -> ActionFeedback {
        var flags: CGEventFlags = []
        var display = ""
        if control { flags.insert(.maskControl); display += "⌃" }
        if option { flags.insert(.maskAlternate); display += "⌥" }
        if shift { flags.insert(.maskShift); display += "⇧" }
        if command { flags.insert(.maskCommand); display += "⌘" }
        display += label

        let source = CGEventSource(stateID: .hidSystemState)
        if let down = CGEvent(keyboardEventSource: source, virtualKey: keyCode, keyDown: true),
           let up = CGEvent(keyboardEventSource: source, virtualKey: keyCode, keyDown: false) {
            down.flags = flags
            up.flags = flags
            down.post(tap: .cghidEventTap)
            up.post(tap: .cghidEventTap)
        }
        return ActionFeedback(title: display, detail: "Tastenkombination gesendet", symbol: "command")
    }
}

enum ScreenshotActionExecutor {
    static func run(mode: ScreenshotMode, copyToClipboard: Bool) -> ActionFeedback {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
        var args: [String] = []
        switch mode {
        case .selection:
            args.append("-i")
        case .fullScreen:
            break
        case .recording:
            args.append("-v")
        }
        if copyToClipboard && mode != .recording {
            args.append("-c")
        } else {
            let desktop = (NSHomeDirectory() as NSString).appendingPathComponent("Desktop/EdgeControl-\\(Int(Date().timeIntervalSince1970)).png")
            args.append(desktop)
        }
        process.arguments = args
        try? process.run()

        let title: String
        switch mode {
        case .selection: title = "Bereichs-Screenshot"
        case .fullScreen: title = "Vollbild-Screenshot"
        case .recording: title = "Bildschirmaufnahme"
        }
        return ActionFeedback(title: title, detail: copyToClipboard ? "In Zwischenablage" : "Auf Schreibtisch", symbol: "camera.viewfinder")
    }
}

enum WindowSnapExecutor {
    static func run(_ mode: WindowSnapMode) -> ActionFeedback {
        guard let app = NSWorkspace.shared.frontmostApplication,
              let screen = NSScreen.main else {
            return ActionFeedback(title: mode.displayName, detail: "Kein aktives Fenster", symbol: "macwindow")
        }

        let appElement = AXUIElementCreateApplication(app.processIdentifier)
        var focusedValue: CFTypeRef?
        guard AXUIElementCopyAttributeValue(appElement, kAXFocusedWindowAttribute as CFString, &focusedValue) == .success,
              let focusedValue else {
            return ActionFeedback(title: mode.displayName, detail: "Bedienungshilfen nötig", symbol: "lock.shield")
        }

        let windowElement = focusedValue as! AXUIElement
        let visible = screen.visibleFrame
        let primaryHeight = NSScreen.screens.first?.frame.height ?? screen.frame.height
        let axTopY = primaryHeight - (visible.origin.y + visible.height)

        var targetRect: CGRect
        switch mode {
        case .leftHalf:
            targetRect = CGRect(x: visible.minX, y: axTopY, width: visible.width / 2.0, height: visible.height)
        case .rightHalf:
            targetRect = CGRect(x: visible.minX + visible.width / 2.0, y: axTopY, width: visible.width / 2.0, height: visible.height)
        case .maximize:
            targetRect = CGRect(x: visible.minX, y: axTopY, width: visible.width, height: visible.height)
        case .center:
            let w = visible.width * 0.72
            let h = visible.height * 0.76
            targetRect = CGRect(x: visible.minX + (visible.width - w) / 2.0, y: axTopY + (visible.height - h) / 2.0, width: w, height: h)
        }

        var origin = CGPoint(x: targetRect.origin.x, y: targetRect.origin.y)
        var size = CGSize(width: targetRect.size.width, height: targetRect.size.height)

        if let posValue = AXValueCreate(.cgPoint, &origin),
           let sizeValue = AXValueCreate(.cgSize, &size) {
            AXUIElementSetAttributeValue(windowElement, kAXPositionAttribute as CFString, posValue)
            AXUIElementSetAttributeValue(windowElement, kAXSizeAttribute as CFString, sizeValue)
        }

        let detail: String
        switch mode {
        case .leftHalf: detail = "Linke Bildschirmhälfte"
        case .rightHalf: detail = "Rechte Bildschirmhälfte"
        case .maximize: detail = "Arbeitsbereich ausgefüllt"
        case .center: detail = "Mittig ausgerichtet"
        }

        return ActionFeedback(title: mode.displayName, detail: detail, symbol: "rectangle.split.2x1")
    }
}
`,
    },
    {
      path: 'Sources/EdgeControl/UI/GlassOverlayPanel.swift',
      title: 'Milchglas-Overlay (NSPanel)',
      summary: 'Klick-durchlässiges macOS-HUD; kann optional komplett unsichtbar geschaltet werden.',
      language: 'swift',
      code: `import AppKit
import SwiftUI

public enum OverlayKind {
    case volume, brightness, action
}

@MainActor
public final class GlassOverlayController {
    private var panel: NSPanel?
    private var dismissWorkItem: DispatchWorkItem?

    public func show(
        kind: OverlayKind,
        title: String,
        valuePercent: Double?,
        detail: String? = nil,
        symbol: String,
        config: EdgeControlConfig
    ) {
        if config.overlay.displayMode == .hidden {
            hideImmediately()
            return
        }

        let width: CGFloat = config.overlay.compactMode ? 196 : 236
        let height: CGFloat = valuePercent != nil ? (config.overlay.compactMode ? 52 : 64) : 56

        if panel == nil {
            let newPanel = NSPanel(
                contentRect: NSRect(x: 0, y: 0, width: width, height: height),
                styleMask: [.nonactivatingPanel, .borderless],
                backing: .buffered,
                defer: false
            )
            newPanel.isOpaque = false
            newPanel.backgroundColor = .clear
            newPanel.level = .floating
            newPanel.hasShadow = true
            newPanel.ignoresMouseEvents = true
            newPanel.collectionBehavior = [.canJoinAllSpaces, .transient, .fullScreenAuxiliary]
            panel = newPanel
        }

        guard let panel else { return }
        let hosting = NSHostingView(
            rootView: GlassHUDView(
                kind: kind,
                title: title,
                valuePercent: valuePercent,
                detail: detail,
                symbol: symbol,
                showPercent: config.overlay.showPercent,
                compact: config.overlay.compactMode
            )
        )
        panel.setContentSize(NSSize(width: width, height: height))
        panel.contentView = hosting
        position(panel: panel, mode: config.overlay.position, kind: kind)

        panel.alphaValue = 1
        panel.orderFrontRegardless()

        dismissWorkItem?.cancel()
        let item = DispatchWorkItem { [weak self] in
            NSAnimationContext.runAnimationGroup { ctx in
                ctx.duration = 0.22
                self?.panel?.animator().alphaValue = 0
            } completionHandler: {
                Task { @MainActor [weak self] in
                    if self?.panel?.alphaValue == 0 {
                        self?.panel?.orderOut(nil)
                    }
                }
            }
        }
        dismissWorkItem = item
        DispatchQueue.main.asyncAfter(deadline: .now() + config.overlay.durationSeconds, execute: item)
    }

    public func hideImmediately() {
        dismissWorkItem?.cancel()
        panel?.orderOut(nil)
    }

    private func position(panel: NSPanel, mode: OverlayPosition, kind: OverlayKind) {
        guard let screen = NSScreen.main else { return }
        let frame = screen.visibleFrame
        let size = panel.frame.size
        let origin: NSPoint

        switch mode {
        case .bottomCenter:
            origin = NSPoint(x: frame.midX - size.width / 2, y: frame.minY + 46)
        case .center:
            origin = NSPoint(x: frame.midX - size.width / 2, y: frame.midY - size.height / 2)
        case .topRight:
            origin = NSPoint(x: frame.maxX - size.width - 24, y: frame.maxY - size.height - 24)
        case .sideEdges:
            if kind == .brightness {
                origin = NSPoint(x: frame.minX + 24, y: frame.midY - size.height / 2)
            } else if kind == .volume {
                origin = NSPoint(x: frame.maxX - size.width - 24, y: frame.midY - size.height / 2)
            } else {
                origin = NSPoint(x: frame.midX - size.width / 2, y: frame.minY + 46)
            }
        }
        panel.setFrameOrigin(origin)
    }
}

private struct GlassHUDView: View {
    let kind: OverlayKind
    let title: String
    let valuePercent: Double?
    let detail: String?
    let symbol: String
    let showPercent: Bool
    let compact: Bool

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.system(size: compact ? 16 : 19, weight: .semibold))
                .foregroundColor(kind == .brightness ? .orange : .accentColor)
                .frame(width: 24)

            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text(title)
                        .font(.system(size: 12, weight: .semibold))
                    Spacer()
                    if let valuePercent, showPercent {
                        Text("\\(Int(valuePercent.rounded()))%")
                            .font(.system(size: 12, weight: .medium, design: .monospaced))
                            .foregroundColor(.secondary)
                    }
                }

                if let valuePercent {
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Capsule()
                                .fill(Color.primary.opacity(0.12))
                            Capsule()
                                .fill(kind == .brightness ? Color.orange : Color.accentColor)
                                .frame(width: max(0, geo.size.width * CGFloat(valuePercent / 100.0)))
                        }
                    }
                    .frame(height: 5)
                } else if let detail {
                    Text(detail)
                        .font(.system(size: 11))
                        .foregroundColor(.secondary)
                }
            }
        }
        .padding(.horizontal, compact ? 14 : 16)
        .padding(.vertical, compact ? 10 : 12)
        .background(VisualEffectGlass())
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(Color.white.opacity(0.24), lineWidth: 1)
        )
    }
}

private struct VisualEffectGlass: NSViewRepresentable {
    func makeNSView(context: Context) -> NSVisualEffectView {
        let view = NSVisualEffectView()
        view.material = .hudWindow
        view.blendingMode = .behindWindow
        view.state = .active
        return view
    }

    func updateNSView(_ nsView: NSVisualEffectView, context: Context) {}
}
`,
    },
    {
      path: 'Sources/EdgeControl/UI/SettingsView.swift',
      title: 'Einstellungsfenster',
      summary: 'Konfiguration aller 5 Zonen, Force Click, Window-Snapping, Geschwindigkeitskurve & Overlay-Stil.',
      language: 'swift',
      code: `import SwiftUI

private enum ActionSlot: String, CaseIterable, Identifiable {
    case topPrimary
    case topSecondary
    case topLeft
    case topRight

    var id: String { rawValue }

    var label: String {
        switch self {
        case .topPrimary: return "Oben (Tap)"
        case .topSecondary: return "Oben (Force Click)"
        case .topLeft: return "Ecke links"
        case .topRight: return "Ecke rechts"
        }
    }
}

struct SettingsView: View {
    @ObservedObject var store: ConfigStore
    var onApplySystem: () -> Void
    @State private var selectedSlot: ActionSlot = .topPrimary

    var body: some View {
        TabView {
            zonesTab
                .tabItem { Label("Zonen", systemImage: "rectangle.and.hand.point.up.left") }

            actionsTab
                .tabItem { Label("Aktionen", systemImage: "bolt") }

            smartDetectionTab
                .tabItem { Label("Erkennung", systemImage: "hand.raised") }

            systemTab
                .tabItem { Label("System", systemImage: "gearshape") }
        }
        .padding(8)
    }

    private var selectedActionBinding: Binding<TrackpadAction> {
        Binding(
            get: {
                switch selectedSlot {
                case .topPrimary: return store.config.topAction
                case .topSecondary: return store.config.topSecondaryAction
                case .topLeft: return store.config.topLeftAction
                case .topRight: return store.config.topRightAction
                }
            },
            set: { newValue in
                switch selectedSlot {
                case .topPrimary: store.config.topAction = newValue
                case .topSecondary: store.config.topSecondaryAction = newValue
                case .topLeft: store.config.topLeftAction = newValue
                case .topRight: store.config.topRightAction = newValue
                }
            }
        )
    }

    private var zonesTab: some View {
        Form {
            Section("Linker Rand") {
                Toggle("Aktiv", isOn: $store.config.leftEdge.enabled)
                Picker("Funktion", selection: $store.config.leftEdge.role) {
                    ForEach(EdgeRole.allCases) { role in
                        Text(role.displayName).tag(role)
                    }
                }
                Slider(value: $store.config.leftEdge.edgeWidthPercent, in: 5...22, step: 1) {
                    Text("Breite: \\(Int(store.config.leftEdge.edgeWidthPercent))%")
                }
                Slider(value: $store.config.leftEdge.sensitivity, in: 0.4...2.4, step: 0.1) {
                    Text("Tempo: \\(String(format: "%.1f", store.config.leftEdge.sensitivity))×")
                }
                Toggle("Richtung invertieren", isOn: $store.config.leftEdge.invertDirection)
            }

            Section("Rechter Rand") {
                Toggle("Aktiv", isOn: $store.config.rightEdge.enabled)
                Picker("Funktion", selection: $store.config.rightEdge.role) {
                    ForEach(EdgeRole.allCases) { role in
                        Text(role.displayName).tag(role)
                    }
                }
                Slider(value: $store.config.rightEdge.edgeWidthPercent, in: 5...22, step: 1) {
                    Text("Breite: \\(Int(store.config.rightEdge.edgeWidthPercent))%")
                }
                Slider(value: $store.config.rightEdge.sensitivity, in: 0.4...2.4, step: 0.1) {
                    Text("Tempo: \\(String(format: "%.1f", store.config.rightEdge.sensitivity))×")
                }
                Toggle("Richtung invertieren", isOn: $store.config.rightEdge.invertDirection)
            }

            Section("Obere Zone & Force Click") {
                Toggle("Aktiv", isOn: $store.config.topTrigger.enabled)
                Picker("Auslösung", selection: $store.config.topTrigger.triggerMode) {
                    Text("Leichtes Tippen").tag(TriggerMode.tap)
                    Text("Fester Klick").tag(TriggerMode.click)
                }
                Slider(value: $store.config.topTrigger.zoneHeightPercent, in: 8...26, step: 1) {
                    Text("Höhe oben: \\(Int(store.config.topTrigger.zoneHeightPercent))%")
                }
                Slider(value: $store.config.topTrigger.horizontalSpanPercent, in: 20...80, step: 2) {
                    Text("Breite mittig: \\(Int(store.config.topTrigger.horizontalSpanPercent))%")
                }
                Toggle("Force Click für Sekundär-Aktion", isOn: $store.config.topSecondaryEnabled)
            }

            Section("Obere Ecken") {
                Toggle("Ecke oben links aktiv", isOn: $store.config.topLeftCorner.enabled)
                Slider(value: $store.config.topLeftCorner.edgeWidthPercent, in: 8...24, step: 1) {
                    Text("Breite links: \\(Int(store.config.topLeftCorner.edgeWidthPercent))%")
                }
                Toggle("Ecke oben rechts aktiv", isOn: $store.config.topRightCorner.enabled)
                Slider(value: $store.config.topRightCorner.edgeWidthPercent, in: 8...24, step: 1) {
                    Text("Breite rechts: \\(Int(store.config.topRightCorner.edgeWidthPercent))%")
                }
            }
        }
        .formStyle(.grouped)
    }

    private var actionsTab: some View {
        let actionBinding = selectedActionBinding
        let actionKind = Binding<String>(
            get: {
                switch actionBinding.wrappedValue {
                case .media: return "media"
                case .shortcut: return "shortcut"
                case .hotkey: return "hotkey"
                case .screenshot: return "screenshot"
                case .windowSnap: return "windowSnap"
                }
            },
            set: { newValue in
                switch newValue {
                case "media":
                    actionBinding.wrappedValue = .media(command: .playPause)
                case "shortcut":
                    actionBinding.wrappedValue = .shortcut(mode: .appleShortcut, shortcutName: "Fokus starten", scriptPath: "~/Scripts/toggle.sh")
                case "hotkey":
                    actionBinding.wrappedValue = .hotkey(keyLabel: "Space", keyCode: 49, command: true, shift: false, option: false, control: false)
                case "screenshot":
                    actionBinding.wrappedValue = .screenshot(mode: .selection, copyToClipboard: true)
                case "windowSnap":
                    actionBinding.wrappedValue = .windowSnap(mode: .leftHalf)
                default:
                    break
                }
            }
        )

        return Form {
            Section("Ziel-Zone") {
                Picker("Trigger", selection: $selectedSlot) {
                    ForEach(ActionSlot.allCases) { slot in
                        Text(slot.label).tag(slot)
                    }
                }
                Picker("Aktionstyp", selection: actionKind) {
                    Text("Medien").tag("media")
                    Text("Fenster").tag("windowSnap")
                    Text("Shortcut / Skript").tag("shortcut")
                    Text("Tastenkombination").tag("hotkey")
                    Text("Screenshot").tag("screenshot")
                }
            }

            Section("Details") {
                switch actionBinding.wrappedValue {
                case .media(let command):
                    Picker("Befehl", selection: Binding(
                        get: { command },
                        set: { actionBinding.wrappedValue = .media(command: $0) }
                    )) {
                        ForEach(MediaCommand.allCases) { cmd in
                            Text(cmd.displayName).tag(cmd)
                        }
                    }

                case .windowSnap(let mode):
                    Picker("Anordnung", selection: Binding(
                        get: { mode },
                        set: { actionBinding.wrappedValue = .windowSnap(mode: $0) }
                    )) {
                        ForEach(WindowSnapMode.allCases) { snap in
                            Text(snap.displayName).tag(snap)
                        }
                    }

                case .shortcut(let mode, let name, let path):
                    Picker("Ausführung", selection: Binding(
                        get: { mode },
                        set: { actionBinding.wrappedValue = .shortcut(mode: $0, shortcutName: name, scriptPath: path) }
                    )) {
                        Text("Apple Shortcut").tag(ShortcutMode.appleShortcut)
                        Text("Shell-Skript").tag(ShortcutMode.shellScript)
                    }
                    if mode == .appleShortcut {
                        TextField("Shortcut-Name", text: Binding(
                            get: { name },
                            set: { actionBinding.wrappedValue = .shortcut(mode: mode, shortcutName: $0, scriptPath: path) }
                        ))
                    } else {
                        TextField("Skript-Pfad", text: Binding(
                            get: { path },
                            set: { actionBinding.wrappedValue = .shortcut(mode: mode, shortcutName: name, scriptPath: $0) }
                        ))
                    }

                case .hotkey(let label, let code, let cmd, let shift, let opt, let ctrl):
                    TextField("Taste (z. B. Space, L, M)", text: Binding(
                        get: { label },
                        set: { actionBinding.wrappedValue = .hotkey(keyLabel: $0, keyCode: code, command: cmd, shift: shift, option: opt, control: ctrl) }
                    ))
                    Toggle("Command (⌘)", isOn: Binding(
                        get: { cmd },
                        set: { actionBinding.wrappedValue = .hotkey(keyLabel: label, keyCode: code, command: $0, shift: shift, option: opt, control: ctrl) }
                    ))
                    Toggle("Shift (⇧)", isOn: Binding(
                        get: { shift },
                        set: { actionBinding.wrappedValue = .hotkey(keyLabel: label, keyCode: code, command: cmd, shift: $0, option: opt, control: ctrl) }
                    ))
                    Toggle("Option (⌥)", isOn: Binding(
                        get: { opt },
                        set: { actionBinding.wrappedValue = .hotkey(keyLabel: label, keyCode: code, command: cmd, shift: shift, option: $0, control: ctrl) }
                    ))
                    Toggle("Control (⌃)", isOn: Binding(
                        get: { ctrl },
                        set: { actionBinding.wrappedValue = .hotkey(keyLabel: label, keyCode: code, command: cmd, shift: shift, option: opt, control: $0) }
                    ))

                case .screenshot(let mode, let copy):
                    Picker("Modus", selection: Binding(
                        get: { mode },
                        set: { actionBinding.wrappedValue = .screenshot(mode: $0, copyToClipboard: copy) }
                    )) {
                        Text("Bereich").tag(ScreenshotMode.selection)
                        Text("Vollbild").tag(ScreenshotMode.fullScreen)
                        Text("Bildschirmaufnahme").tag(ScreenshotMode.recording)
                    }
                    if mode != .recording {
                        Toggle("In Zwischenablage", isOn: Binding(
                            get: { copy },
                            set: { actionBinding.wrappedValue = .screenshot(mode: mode, copyToClipboard: $0) }
                        ))
                    }
                }
            }
        }
        .formStyle(.grouped)
    }

    private var smartDetectionTab: some View {
        Form {
            Section("Geschwindigkeitskurve") {
                Picker("Verlauf", selection: $store.config.smartDetection.accelerationCurve) {
                    ForEach(AccelerationCurve.allCases) { curve in
                        Text(curve.displayName).tag(curve)
                    }
                }
            }

            Section("Intelligente Rand-Erkennung") {
                Toggle("Zufallsberührungen automatisch filtern", isOn: $store.config.smartDetection.enabled)
                Picker("Profil", selection: Binding(
                    get: { store.config.smartDetection.preset },
                    set: { preset in
                        if preset != .custom {
                            store.config.smartDetection = .presetValues(
                                preset,
                                keeping: store.config.smartDetection.accelerationCurve
                            )
                        }
                    }
                )) {
                    Text("Streng").tag(SmartPreset.strict)
                    Text("Ausgewogen").tag(SmartPreset.balanced)
                    Text("Direkt").tag(SmartPreset.responsive)
                    Text("Eigene Werte").tag(SmartPreset.custom)
                }
            }

            Section("Schutzregeln & Force Click") {
                Toggle("Handballen-Filter (Kontaktgröße)", isOn: $store.config.smartDetection.palmRejection)
                Slider(value: $store.config.smartDetection.maxFingerSize, in: 10...24, step: 0.5) {
                    Text("Max. Fingergröße: \\(String(format: "%.1f", store.config.smartDetection.maxFingerSize))")
                }
                Slider(value: $store.config.smartDetection.minHoldMs, in: 0...250, step: 5) {
                    Text("Mindest-Haltezeit: \\(Int(store.config.smartDetection.minHoldMs)) ms")
                }
                Slider(value: $store.config.smartDetection.directionLockRatio, in: 1.0...3.0, step: 0.05) {
                    Text("Richtungs-Sperre: \\(String(format: "%.2f", store.config.smartDetection.directionLockRatio))×")
                }
                Slider(value: $store.config.smartDetection.typingCooldownMs, in: 0...800, step: 25) {
                    Text("Schreib-Sperre: \\(Int(store.config.smartDetection.typingCooldownMs)) ms")
                }
                Slider(value: $store.config.smartDetection.forceThreshold, in: 0.9...2.2, step: 0.05) {
                    Text("Force-Click-Schwelle: \\(String(format: "%.2f", store.config.smartDetection.forceThreshold))")
                }
                Toggle("Mehr-Finger-Sperre (Scroll/Zoom)", isOn: $store.config.smartDetection.multiTouchLock)
                Toggle("Abbruch bei Cursor-Drift nach innen", isOn: $store.config.smartDetection.cursorDriftCancel)
            }
            .disabled(!store.config.smartDetection.enabled)
        }
        .formStyle(.grouped)
    }

    private var systemTab: some View {
        Form {
            Section("Overlay & Haptik") {
                Picker("Overlay-Stil", selection: $store.config.overlay.displayMode) {
                    ForEach(OverlayDisplayMode.allCases) { mode in
                        Text(mode.displayName).tag(mode)
                    }
                }
                if store.config.overlay.displayMode == .glass {
                    Picker("Overlay-Position", selection: $store.config.overlay.position) {
                        Text("Unten mittig").tag(OverlayPosition.bottomCenter)
                        Text("Zentriert").tag(OverlayPosition.center)
                        Text("Oben rechts").tag(OverlayPosition.topRight)
                        Text("An den Seiten").tag(OverlayPosition.sideEdges)
                    }
                    Slider(value: $store.config.overlay.durationSeconds, in: 0.6...3.0, step: 0.1) {
                        Text("Anzeigedauer: \\(String(format: "%.1f", store.config.overlay.durationSeconds)) s")
                    }
                    Toggle("Prozentwert anzeigen", isOn: $store.config.overlay.showPercent)
                    Toggle("Kompaktes Overlay", isOn: $store.config.overlay.compactMode)
                }
                Toggle("Haptisches Feedback", isOn: $store.config.haptics.enabled)
                Picker("Stärke", selection: $store.config.haptics.intensity) {
                    Text("Leicht").tag(HapticIntensity.light)
                    Text("Mittel").tag(HapticIntensity.medium)
                    Text("Stark").tag(HapticIntensity.strong)
                }
            }

            Section("Hintergrund & Start") {
                Toggle("Ohne Dock-Icon im Hintergrund", isOn: $store.config.system.hideDockIcon)
                    .onChange(of: store.config.system.hideDockIcon) { _, _ in onApplySystem() }
                Toggle("Beim Anmelden starten", isOn: $store.config.system.launchAtLogin)
                    .onChange(of: store.config.system.launchAtLogin) { _, _ in onApplySystem() }
                Button("Auf Export-Preset zurücksetzen") {
                    store.resetToPreset()
                }
            }
        }
        .formStyle(.grouped)
    }
}
`,
    },
    {
      path: 'Resources/Info.plist',
      title: 'App-Manifest (Info.plist)',
      summary: 'Konfiguriert LSUIElement für den stillen Hintergrund-Betrieb ohne Dock-Icon.',
      language: 'xml',
      code: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleExecutable</key>
    <string>EdgeControl</string>
    <key>CFBundleIdentifier</key>
    <string>local.edgecontrol.app</string>
    <key>CFBundleName</key>
    <string>EdgeControl</string>
    <key>CFBundleDisplayName</key>
    <string>EdgeControl</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>1.2.0</string>
    <key>LSMinimumSystemVersion</key>
    <string>14.0</string>
    <key>LSUIElement</key>
    <${config.system.hideDockIcon ? 'true' : 'false'}/>
    <key>NSHighResolutionCapable</key>
    <true/>
</dict>
</plist>
`,
    },
    {
      path: 'build.sh',
      title: 'Build-Skript (Apple Silicon)',
      summary: 'Kompiliert EdgeControl.app lokal für arm64 ohne kostenpflichtigen Developer-Account.',
      language: 'bash',
      code: `#!/usr/bin/env bash
set -euo pipefail

APP_NAME="EdgeControl"
APP_BUNDLE="\${APP_NAME}.app"
CONTENTS="\${APP_BUNDLE}/Contents"

echo "Kompiliere \${APP_NAME} für Apple Silicon (arm64)..."
swift build -c release --arch arm64

rm -rf "\${APP_BUNDLE}"
mkdir -p "\${CONTENTS}/MacOS" "\${CONTENTS}/Resources"

cp ".build/release/\${APP_NAME}" "\${CONTENTS}/MacOS/\${APP_NAME}"
cp "Resources/Info.plist" "\${CONTENTS}/Info.plist"
chmod +x "\${CONTENTS}/MacOS/\${APP_NAME}"

# Lokale Ad-hoc-Signierung für deinen eigenen Mac
codesign --force --deep --sign - "\${APP_BUNDLE}"

echo "Fertig! Starte die App mit: open \${APP_BUNDLE}"
echo "Danach optional nach /Applications verschieben."
`,
    },
    {
      path: 'README.md',
      title: 'Einrichtung & Architektur',
      summary: 'Kurzanleitung inkl. Berechtigungen, Fenster-Snapping, Force Click und Smart-Detection.',
      language: 'markdown',
      code: `# EdgeControl für MacBook Air M5

Schlanke, modulare macOS-Menüleisten-Utility (~18–35 MB RAM) mit 5 frei belegbaren Trackpad-Zonen, Force-Click-Sekundäraktion, adaptiver Geschwindigkeitskurve, Fenster-Snapping und optional unsichtbarem Haptik-Modus.

## 1. Bauen & Starten (einmalig)

\`\`\`bash
xcode-select --install
chmod +x build.sh
./build.sh
mv EdgeControl.app /Applications/
open /Applications/EdgeControl.app
\`\`\`

## 2. Berechtigungen freigeben

- **Systemeinstellungen → Datenschutz & Sicherheit → Bedienungshilfen** → \`EdgeControl\` aktivieren (nötig für Fenster-Snapping & Hotkeys)
- **Systemeinstellungen → Datenschutz & Sicherheit → Eingabeüberwachung** → \`EdgeControl\` aktivieren

## 3. Wie die smarte Erkennung arbeitet

1. **Handballen-Filter**: Ignoriert breite Kontaktflächen (\`majorAxis > maxFingerSize\`).
2. **Mehr-Finger-Sperre**: 2+ Finger (Scrollen/Zoomen) beenden Randgesten sofort inklusive Nachlaufzeit.
3. **Schreib-Sperre**: Prüft über \`CGEventSource.secondsSinceLastEventType(.keyDown)\` ohne Tasten mitzulesen.
4. **Origin-Lock & Cursor-Drift**: Bricht ab, sobald ein Finger vom Rand Richtung Mitte wandert.
5. **Haltezeit & Richtungs-Sperre**: Aktiviert erst nach \`minHoldMs\`, Deadzone und steilem Vertikalwinkel (\`|dy| / |dx|\`).
6. **Geschwindigkeitskurve**: \`adaptive\` skaliert langsame Züge fein und schnelle Bewegungen grob.
7. **Obere Ecken & Force Click**: Ecken haben Vorrang vor den Rändern; starkes Drücken (\`zTotal >= forceThreshold\`) löst die Sekundär-Aktion aus.
`,
    },
  ];
}
