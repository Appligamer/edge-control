export type AppearanceMode = 'system' | 'light' | 'dark';

export type ZoneId =
  | 'leftEdge'
  | 'rightEdge'
  | 'topTrigger'
  | 'topLeftCorner'
  | 'topRightCorner';

export type TriggerSlotId =
  | 'topTrigger'
  | 'topSecondaryAction'
  | 'topLeftCorner'
  | 'topRightCorner';

export type TriggerMode = 'swipe' | 'tap' | 'click';

export type EdgeRole = 'volume' | 'brightness' | 'zoom' | 'mediaSkip' | 'none';

export type MediaCommand = 'playPause' | 'nextTrack' | 'previousTrack' | 'mute';

export type ScreenshotMode = 'selection' | 'fullScreen' | 'recording';

export type WindowSnapMode = 'leftHalf' | 'rightHalf' | 'maximize' | 'center';

export type HapticIntensity = 'light' | 'medium' | 'strong';

export type OverlayPosition = 'bottomCenter' | 'center' | 'topRight' | 'sideEdges';

export type OverlayDisplayMode = 'glass' | 'hidden';

export type AccelerationCurve = 'linear' | 'precision' | 'adaptive';

export type TrackpadActionType =
  | 'media'
  | 'shortcut'
  | 'hotkey'
  | 'screenshot'
  | 'windowSnap';

export type SmartPreset = 'strict' | 'balanced' | 'responsive' | 'custom';

export type SimulatedTouchKind = 'finger' | 'forceClick' | 'palm' | 'twoFinger' | 'typing';

export type DetectionPhase = 'idle' | 'candidate' | 'engaged' | 'rejected';

export interface DetectionFeedback {
  phase: DetectionPhase;
  reason: string;
  angleDeg?: number;
  holdProgress?: number;
}

export interface MediaActionConfig {
  type: 'media';
  command: MediaCommand;
}

export interface ShortcutActionConfig {
  type: 'shortcut';
  mode: 'appleShortcut' | 'shellScript';
  shortcutName: string;
  scriptPath: string;
}

export interface HotkeyActionConfig {
  type: 'hotkey';
  keyLabel: string;
  keyCode: number;
  modifiers: {
    command: boolean;
    shift: boolean;
    option: boolean;
    control: boolean;
  };
}

export interface ScreenshotActionConfig {
  type: 'screenshot';
  mode: ScreenshotMode;
  copyToClipboard: boolean;
}

export interface WindowSnapActionConfig {
  type: 'windowSnap';
  mode: WindowSnapMode;
}

export type TrackpadActionConfig =
  | MediaActionConfig
  | ShortcutActionConfig
  | HotkeyActionConfig
  | ScreenshotActionConfig
  | WindowSnapActionConfig;

export interface GestureZoneDefinition {
  id: ZoneId;
  label: string;
  roleDescription: string;
  /** Frei wählbare Funktion für linke oder rechte Randzone */
  role: EdgeRole;
  enabled: boolean;
  triggerMode: TriggerMode;
  /** Breite der linken/rechten Randzone oder Ecke in Prozent der Trackpad-Breite */
  edgeWidthPercent: number;
  /** Höhe der oberen Trigger-Zone oder Ecke in Prozent der Trackpad-Höhe */
  zoneHeightPercent: number;
  /** Horizontale Breite der oberen Trigger-Zone (zentriert) in Prozent */
  horizontalSpanPercent: number;
  /** Empfindlichkeitsfaktor für Wischgesten (0.4 - 2.4) */
  sensitivity: number;
  /** Totzone gegen versehentliches Auslösen in Prozent der Bewegung (0 - 15) */
  deadzonePercent: number;
  invertDirection: boolean;
}

export interface SmartDetectionSettings {
  enabled: boolean;
  preset: SmartPreset;
  /** Geschwindigkeitskurve: langsam fein, schnell grob */
  accelerationCurve: AccelerationCurve;
  /** Mindest-Haltezeit bevor eine Randberührung als bewusste Geste zählt (ms) */
  minHoldMs: number;
  /** Verhältnis |dy| / |dx| für vertikale Richtungs-Sperre (1.0 = 45°, 1.8 = ca. 61°) */
  directionLockRatio: number;
  /** Handballen-Filter über Kontaktellipsen-Größe (majorAxis) */
  palmRejection: boolean;
  /** Maximale zulässige Fingergröße (majorAxis in mm-Äquivalent, 10 - 24) */
  maxFingerSize: number;
  /** Schreib-Sperre nach dem letzten Tastendruck (ms, 0 = aus) */
  typingCooldownMs: number;
  /** Mehr-Finger-Ausschluss (2+ Finger deaktivieren Randgesten sofort) */
  multiTouchLock: boolean;
  /** Nachlaufzeit nach Mehr-Finger-Gesten (ms) */
  multiTouchCooldownMs: number;
  /** Sofort abbrechen, wenn Finger aus der Randzone Richtung Mitte wandert */
  cursorDriftCancel: boolean;
  /** Mindestdauer eines bewussten Taps oben (ms) */
  minTapMs: number;
  /** Maximaldauer eines bewussten Taps oben (ms) */
  maxTapMs: number;
  /** Force-Click-Schwelle (zTotal) für Sekundär-Aktion */
  forceThreshold: number;
  /** Sperrt die gegenüberliegende Randzone während und kurz nach einer Randgeste */
  edgeSwitchLock: boolean;
  /** Wartezeit nach Verlassen eines Randes, bevor der andere Rand reagiert (ms, 0 - 1200) */
  oppositeEdgeCooldownMs: number;
}

export interface OverlaySettings {
  displayMode: OverlayDisplayMode;
  position: OverlayPosition;
  durationMs: number;
  showPercent: boolean;
  compactMode: boolean;
}

export interface HapticSettings {
  enabled: boolean;
  intensity: HapticIntensity;
  stepIntervalPercent: number;
}

export interface SystemSettings {
  hideDockIcon: boolean;
  launchAtLogin: boolean;
  showZoneGuidesOnHover: boolean;
}

export interface EdgeControlConfig {
  schemaVersion: number;
  enabled: boolean;
  appearance: AppearanceMode;
  zones: Record<ZoneId, GestureZoneDefinition>;
  topAction: TrackpadActionConfig;
  topSecondaryEnabled: boolean;
  topSecondaryAction: TrackpadActionConfig;
  topLeftAction: TrackpadActionConfig;
  topRightAction: TrackpadActionConfig;
  smartDetection: SmartDetectionSettings;
  overlay: OverlaySettings;
  haptics: HapticSettings;
  system: SystemSettings;
}

export interface OverlayPayload {
  kind: 'volume' | 'brightness' | 'action' | 'zoom';
  label: string;
  value?: number;
  detail?: string;
  iconKey:
    | 'volumeHigh'
    | 'volumeLow'
    | 'volumeMute'
    | 'brightness'
    | 'zoom'
    | 'playPause'
    | 'nextTrack'
    | 'previousTrack'
    | 'shortcut'
    | 'hotkey'
    | 'screenshot'
    | 'windowSnap';
  timestamp: number;
}

export interface ActionLogEntry {
  id: string;
  zoneLabel: string;
  summary: string;
  time: string;
}

export const EDGE_ROLE_META: Record<
  EdgeRole,
  {label: string; shortLabel: string; description: string}
> = {
  volume: {
    label: 'Systemlautstärke',
    shortLabel: 'Lautstärke',
    description: 'Steuert die Mac-Ausgabelautstärke stufenlos',
  },
  brightness: {
    label: 'Bildschirmhelligkeit',
    shortLabel: 'Helligkeit',
    description: 'Regelt die Display-Helligkeit des MacBook Air',
  },
  zoom: {
    label: 'Zoom / Schriftgröße',
    shortLabel: 'Zoom',
    description: 'Sendet ⌘+ / ⌘− im aktiven Fenster',
  },
  mediaSkip: {
    label: 'Medien wechseln',
    shortLabel: 'Medien-Skip',
    description: 'Hoch: Nächster Titel · Runter: Vorheriger Titel',
  },
  none: {
    label: 'Deaktiviert',
    shortLabel: 'Aus',
    description: 'Keine Aktion bei Wischen an diesem Rand',
  },
};

export const ACCELERATION_META: Record<
  AccelerationCurve,
  {label: string; description: string}
> = {
  linear: {
    label: 'Linear',
    description: 'Gleichbleibendes Tempo unabhängig von der Wischgeschwindigkeit.',
  },
  precision: {
    label: 'Feinfühlig',
    description: 'Sehr sanfte Schritte für exaktes Einpegeln auf kleinstem Raum.',
  },
  adaptive: {
    label: 'Adaptiv',
    description: 'Langsam wischen regelt fein, ein schneller Schwung deckt den ganzen Bereich ab.',
  },
};

export const SMART_PRESETS: Record<
  Exclude<SmartPreset, 'custom'>,
  {
    label: string;
    description: string;
    values: Omit<SmartDetectionSettings, 'enabled' | 'preset' | 'accelerationCurve'>;
  }
> = {
  strict: {
    label: 'Streng',
    description: 'Ideal beim vielen Tippen — blockiert nahezu jede Zufallsberührung.',
    values: {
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
      forceThreshold: 1.55,
      edgeSwitchLock: true,
      oppositeEdgeCooldownMs: 650,
    },
  },
  balanced: {
    label: 'Ausgewogen',
    description: 'Sicherer Alltagsmix aus schnellem Ansprechen und zuverlässigem Schutz.',
    values: {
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
      forceThreshold: 1.35,
      edgeSwitchLock: true,
      oppositeEdgeCooldownMs: 420,
    },
  },
  responsive: {
    label: 'Direkt',
    description: 'Reagiert sofort bei kurzer Randbewegung, mit leichtem Basisschutz.',
    values: {
      minHoldMs: 35,
      directionLockRatio: 1.25,
      palmRejection: true,
      maxFingerSize: 18,
      typingCooldownMs: 160,
      multiTouchLock: true,
      multiTouchCooldownMs: 140,
      cursorDriftCancel: true,
      minTapMs: 20,
      maxTapMs: 340,
      forceThreshold: 1.15,
      edgeSwitchLock: true,
      oppositeEdgeCooldownMs: 220,
    },
  },
};

export function applyAccelerationCurve(
  rawDelta: number,
  speedPerSec: number,
  curve: AccelerationCurve
): number {
  if (curve === 'linear') return rawDelta;
  if (curve === 'precision') {
    const gain = 0.52 + Math.min(0.65, speedPerSec * 0.45);
    return rawDelta * gain;
  }
  // Adaptive: langsam sehr fein (0.45x), schneller Wisch bis ~2.1x
  const clampedSpeed = Math.max(0, Math.min(2.6, speedPerSec));
  const gain = 0.45 + Math.pow(clampedSpeed, 1.35) * 0.58;
  return rawDelta * Math.min(2.25, gain);
}

export const DEFAULT_CONFIG: EdgeControlConfig = {
  schemaVersion: 3,
  enabled: true,
  appearance: 'system',
  zones: {
    leftEdge: {
      id: 'leftEdge',
      label: 'Linker Rand',
      roleDescription: 'Bildschirmhelligkeit',
      role: 'brightness',
      enabled: true,
      triggerMode: 'swipe',
      edgeWidthPercent: 11,
      zoneHeightPercent: 78,
      horizontalSpanPercent: 100,
      sensitivity: 1.2,
      deadzonePercent: 4,
      invertDirection: false,
    },
    rightEdge: {
      id: 'rightEdge',
      label: 'Rechter Rand',
      roleDescription: 'Systemlautstärke',
      role: 'volume',
      enabled: true,
      triggerMode: 'swipe',
      edgeWidthPercent: 11,
      zoneHeightPercent: 78,
      horizontalSpanPercent: 100,
      sensitivity: 1.2,
      deadzonePercent: 4,
      invertDirection: false,
    },
    topTrigger: {
      id: 'topTrigger',
      label: 'Obere Zone',
      roleDescription: 'Schnell-Aktion',
      role: 'none',
      enabled: true,
      triggerMode: 'tap',
      edgeWidthPercent: 10,
      zoneHeightPercent: 14,
      horizontalSpanPercent: 46,
      sensitivity: 1,
      deadzonePercent: 2,
      invertDirection: false,
    },
    topLeftCorner: {
      id: 'topLeftCorner',
      label: 'Ecke oben links',
      roleDescription: 'Schnell-Aktion',
      role: 'none',
      enabled: true,
      triggerMode: 'tap',
      edgeWidthPercent: 15,
      zoneHeightPercent: 17,
      horizontalSpanPercent: 15,
      sensitivity: 1,
      deadzonePercent: 2,
      invertDirection: false,
    },
    topRightCorner: {
      id: 'topRightCorner',
      label: 'Ecke oben rechts',
      roleDescription: 'Schnell-Aktion',
      role: 'none',
      enabled: true,
      triggerMode: 'tap',
      edgeWidthPercent: 15,
      zoneHeightPercent: 17,
      horizontalSpanPercent: 15,
      sensitivity: 1,
      deadzonePercent: 2,
      invertDirection: false,
    },
  },
  topAction: {
    type: 'media',
    command: 'playPause',
  },
  topSecondaryEnabled: true,
  topSecondaryAction: {
    type: 'media',
    command: 'mute',
  },
  topLeftAction: {
    type: 'windowSnap',
    mode: 'leftHalf',
  },
  topRightAction: {
    type: 'windowSnap',
    mode: 'rightHalf',
  },
  smartDetection: {
    enabled: true,
    preset: 'balanced',
    accelerationCurve: 'adaptive',
    ...SMART_PRESETS.balanced.values,
  },
  overlay: {
    displayMode: 'glass',
    position: 'bottomCenter',
    durationMs: 1400,
    showPercent: true,
    compactMode: false,
  },
  haptics: {
    enabled: true,
    intensity: 'medium',
    stepIntervalPercent: 10,
  },
  system: {
    hideDockIcon: true,
    launchAtLogin: true,
    showZoneGuidesOnHover: true,
  },
};

export function formatActionSummary(action: TrackpadActionConfig): {
  title: string;
  detail: string;
  iconKey: OverlayPayload['iconKey'];
} {
  switch (action.type) {
    case 'media': {
      const map: Record<
        MediaCommand,
        {title: string; detail: string; iconKey: OverlayPayload['iconKey']}
      > = {
        playPause: {
          title: 'Play / Pause',
          detail: 'Medienwiedergabe umgeschaltet',
          iconKey: 'playPause',
        },
        nextTrack: {title: 'Nächster Titel', detail: 'Mediensteuerung', iconKey: 'nextTrack'},
        previousTrack: {
          title: 'Vorheriger Titel',
          detail: 'Mediensteuerung',
          iconKey: 'previousTrack',
        },
        mute: {title: 'Stummschalten', detail: 'Systemton umgeschaltet', iconKey: 'volumeMute'},
      };
      return map[action.command] ?? map.playPause;
    }
    case 'shortcut': {
      if (action.mode === 'appleShortcut') {
        const name = (action.shortcutName ?? '').trim() || 'Fokus starten';
        return {
          title: name,
          detail: 'Apple Shortcut',
          iconKey: 'shortcut',
        };
      }
      const script = (action.scriptPath ?? '').trim() || '~/Scripts/toggle.sh';
      return {
        title: script.split('/').pop() || script,
        detail: 'Shell-Skript',
        iconKey: 'shortcut',
      };
    }
    case 'hotkey': {
      const mods = action.modifiers ?? {
        command: false,
        shift: false,
        option: false,
        control: false,
      };
      const parts: string[] = [];
      if (mods.control) parts.push('⌃');
      if (mods.option) parts.push('⌥');
      if (mods.shift) parts.push('⇧');
      if (mods.command) parts.push('⌘');
      parts.push(action.keyLabel || 'Leertaste');
      return {
        title: parts.join(''),
        detail: 'Tastenkombination',
        iconKey: 'hotkey',
      };
    }
    case 'screenshot': {
      const modes: Record<ScreenshotMode, {title: string; detail: string}> = {
        selection: {
          title: 'Bereichs-Screenshot',
          detail: action.copyToClipboard ? 'In Zwischenablage' : 'Auf Schreibtisch',
        },
        fullScreen: {
          title: 'Vollbild-Screenshot',
          detail: action.copyToClipboard ? 'In Zwischenablage' : 'Auf Schreibtisch',
        },
        recording: {
          title: 'Bildschirmaufnahme',
          detail: 'macOS-Aufnahmeleiste geöffnet',
        },
      };
      return {
        ...(modes[action.mode] ?? modes.selection),
        iconKey: 'screenshot',
      };
    }
    case 'windowSnap': {
      const modes: Record<WindowSnapMode, {title: string; detail: string}> = {
        leftHalf: {title: 'Fenster links', detail: 'Linke Bildschirmhälfte'},
        rightHalf: {title: 'Fenster rechts', detail: 'Rechte Bildschirmhälfte'},
        maximize: {title: 'Fenster ausfüllen', detail: 'Arbeitsbereich maximiert'},
        center: {title: 'Fenster zentrieren', detail: 'Mittige Komfortgröße'},
      };
      return {
        ...(modes[action.mode] ?? modes.leftHalf),
        iconKey: 'windowSnap',
      };
    }
    default:
      return {
        title: 'Play / Pause',
        detail: 'Medienwiedergabe umgeschaltet',
        iconKey: 'playPause',
      };
  }
}

export function formatHotkeyString(action: HotkeyActionConfig): string {
  const mods = action.modifiers ?? {
    command: false,
    shift: false,
    option: false,
    control: false,
  };
  const parts: string[] = [];
  if (mods.control) parts.push('⌃');
  if (mods.option) parts.push('⌥');
  if (mods.shift) parts.push('⇧');
  if (mods.command) parts.push('⌘');
  parts.push(action.keyLabel || 'Space');
  return parts.join('');
}
