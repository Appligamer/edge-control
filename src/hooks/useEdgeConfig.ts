import {useCallback, useEffect, useState} from 'react';
import {
  DEFAULT_CONFIG,
  EDGE_ROLE_META,
  SMART_PRESETS,
  type AccelerationCurve,
  type EdgeControlConfig,
  type EdgeRole,
  type GestureZoneDefinition,
  type MediaCommand,
  type ScreenshotMode,
  type SmartDetectionSettings,
  type SmartPreset,
  type TrackpadActionConfig,
  type TriggerSlotId,
  type WindowSnapMode,
  type ZoneId,
} from '../types/config';

const STORAGE_KEY = 'edgecontrol-config-v1';

const VALID_EDGE_ROLES: EdgeRole[] = ['volume', 'brightness', 'zoom', 'mediaSkip', 'none'];
const VALID_SMART_PRESETS: SmartPreset[] = ['strict', 'balanced', 'responsive', 'custom'];
const VALID_CURVES: AccelerationCurve[] = ['linear', 'precision', 'adaptive'];
const VALID_ACTION_TYPES = ['media', 'shortcut', 'hotkey', 'screenshot', 'windowSnap'];

function safeRole(value: unknown, fallback: EdgeRole): EdgeRole {
  return typeof value === 'string' && VALID_EDGE_ROLES.includes(value as EdgeRole)
    ? (value as EdgeRole)
    : fallback;
}

function safePreset(value: unknown, fallback: SmartPreset): SmartPreset {
  return typeof value === 'string' && VALID_SMART_PRESETS.includes(value as SmartPreset)
    ? (value as SmartPreset)
    : fallback;
}

function safeCurve(value: unknown, fallback: AccelerationCurve): AccelerationCurve {
  return typeof value === 'string' && VALID_CURVES.includes(value as AccelerationCurve)
    ? (value as AccelerationCurve)
    : fallback;
}

function safeNum(value: unknown, fallback: number, min?: number, max?: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  if (typeof min === 'number' && n < min) return min;
  if (typeof max === 'number' && n > max) return max;
  return n;
}

const VALID_APPEARANCES = ['system', 'light', 'dark'];
const VALID_POSITIONS = ['bottomCenter', 'center', 'topRight', 'sideEdges'];
const VALID_INTENSITIES = ['light', 'medium', 'strong'];
const VALID_TRIGGER_MODES = ['swipe', 'tap', 'click'];

function safeAction(value: unknown, fallback: TrackpadActionConfig): TrackpadActionConfig {
  if (!value || typeof value !== 'object' || !('type' in value)) return fallback;
  const raw = value as Record<string, unknown>;
  const type = typeof raw.type === 'string' ? raw.type : '';
  if (!VALID_ACTION_TYPES.includes(type)) return fallback;

  if (type === 'media') {
    const valid = ['playPause', 'nextTrack', 'previousTrack', 'mute'];
    const command =
      typeof raw.command === 'string' && valid.includes(raw.command)
        ? (raw.command as MediaCommand)
        : 'playPause';
    return {type: 'media', command};
  }
  if (type === 'shortcut') {
    return {
      type: 'shortcut',
      mode: raw.mode === 'shellScript' ? 'shellScript' : 'appleShortcut',
      shortcutName: typeof raw.shortcutName === 'string' ? raw.shortcutName : 'Fokus starten',
      scriptPath: typeof raw.scriptPath === 'string' ? raw.scriptPath : '~/Scripts/toggle.sh',
    };
  }
  if (type === 'hotkey') {
    const mods =
      raw.modifiers && typeof raw.modifiers === 'object'
        ? (raw.modifiers as Record<string, unknown>)
        : {};
    return {
      type: 'hotkey',
      keyLabel: typeof raw.keyLabel === 'string' && raw.keyLabel ? raw.keyLabel : 'Leertaste',
      keyCode: safeNum(raw.keyCode, 49, 0, 127),
      modifiers: {
        command: Boolean(mods.command),
        shift: Boolean(mods.shift),
        option: Boolean(mods.option),
        control: Boolean(mods.control),
      },
    };
  }
  if (type === 'screenshot') {
    const valid = ['selection', 'fullScreen', 'recording'];
    const mode =
      typeof raw.mode === 'string' && valid.includes(raw.mode)
        ? (raw.mode as ScreenshotMode)
        : 'selection';
    return {
      type: 'screenshot',
      mode,
      copyToClipboard: typeof raw.copyToClipboard === 'boolean' ? raw.copyToClipboard : true,
    };
  }
  if (type === 'windowSnap') {
    const valid = ['leftHalf', 'rightHalf', 'maximize', 'center'];
    const mode =
      typeof raw.mode === 'string' && valid.includes(raw.mode)
        ? (raw.mode as WindowSnapMode)
        : 'leftHalf';
    return {
      type: 'windowSnap',
      mode,
    };
  }
  return fallback;
}

function mergeWithDefaults(raw: Partial<EdgeControlConfig> | null): EdgeControlConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_CONFIG;

  const rawLeft = raw.zones?.leftEdge;
  const rawRight = raw.zones?.rightEdge;
  const rawTop = raw.zones?.topTrigger;
  const rawTL = raw.zones?.topLeftCorner;
  const rawTR = raw.zones?.topRightCorner;
  const rawSmart = raw.smartDetection;

  const leftRole = safeRole(rawLeft?.role, DEFAULT_CONFIG.zones.leftEdge.role);
  const rightRole = safeRole(rawRight?.role, DEFAULT_CONFIG.zones.rightEdge.role);

  const left: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.leftEdge,
    ...(rawLeft && typeof rawLeft === 'object' ? rawLeft : {}),
    role: leftRole,
    roleDescription: EDGE_ROLE_META[leftRole].label,
    enabled:
      leftRole === 'none'
        ? false
        : typeof rawLeft?.enabled === 'boolean'
          ? rawLeft.enabled
          : true,
    edgeWidthPercent: safeNum(rawLeft?.edgeWidthPercent, DEFAULT_CONFIG.zones.leftEdge.edgeWidthPercent, 5, 22),
    zoneHeightPercent: safeNum(rawLeft?.zoneHeightPercent, DEFAULT_CONFIG.zones.leftEdge.zoneHeightPercent, 40, 92),
    sensitivity: safeNum(rawLeft?.sensitivity, DEFAULT_CONFIG.zones.leftEdge.sensitivity, 0.4, 2.4),
    deadzonePercent: safeNum(rawLeft?.deadzonePercent, DEFAULT_CONFIG.zones.leftEdge.deadzonePercent, 0, 14),
  };

  const right: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.rightEdge,
    ...(rawRight && typeof rawRight === 'object' ? rawRight : {}),
    role: rightRole,
    roleDescription: EDGE_ROLE_META[rightRole].label,
    enabled:
      rightRole === 'none'
        ? false
        : typeof rawRight?.enabled === 'boolean'
          ? rawRight.enabled
          : true,
    edgeWidthPercent: safeNum(rawRight?.edgeWidthPercent, DEFAULT_CONFIG.zones.rightEdge.edgeWidthPercent, 5, 22),
    zoneHeightPercent: safeNum(rawRight?.zoneHeightPercent, DEFAULT_CONFIG.zones.rightEdge.zoneHeightPercent, 40, 92),
    sensitivity: safeNum(rawRight?.sensitivity, DEFAULT_CONFIG.zones.rightEdge.sensitivity, 0.4, 2.4),
    deadzonePercent: safeNum(rawRight?.deadzonePercent, DEFAULT_CONFIG.zones.rightEdge.deadzonePercent, 0, 14),
  };

  const topTriggerMode =
    typeof rawTop?.triggerMode === 'string' && VALID_TRIGGER_MODES.includes(rawTop.triggerMode)
      ? rawTop.triggerMode
      : DEFAULT_CONFIG.zones.topTrigger.triggerMode;

  const top: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.topTrigger,
    ...(rawTop && typeof rawTop === 'object' ? rawTop : {}),
    role: 'none',
    triggerMode: topTriggerMode,
    zoneHeightPercent: safeNum(rawTop?.zoneHeightPercent, DEFAULT_CONFIG.zones.topTrigger.zoneHeightPercent, 8, 26),
    horizontalSpanPercent: safeNum(rawTop?.horizontalSpanPercent, DEFAULT_CONFIG.zones.topTrigger.horizontalSpanPercent, 20, 64),
  };

  const tlMode =
    typeof rawTL?.triggerMode === 'string' && VALID_TRIGGER_MODES.includes(rawTL.triggerMode)
      ? rawTL.triggerMode
      : DEFAULT_CONFIG.zones.topLeftCorner.triggerMode;

  const topLeftCorner: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.topLeftCorner,
    ...(rawTL && typeof rawTL === 'object' ? rawTL : {}),
    role: 'none',
    triggerMode: tlMode,
    edgeWidthPercent: safeNum(rawTL?.edgeWidthPercent, DEFAULT_CONFIG.zones.topLeftCorner.edgeWidthPercent, 8, 24),
    zoneHeightPercent: safeNum(rawTL?.zoneHeightPercent, DEFAULT_CONFIG.zones.topLeftCorner.zoneHeightPercent, 10, 24),
  };

  const trMode =
    typeof rawTR?.triggerMode === 'string' && VALID_TRIGGER_MODES.includes(rawTR.triggerMode)
      ? rawTR.triggerMode
      : DEFAULT_CONFIG.zones.topRightCorner.triggerMode;

  const topRightCorner: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.topRightCorner,
    ...(rawTR && typeof rawTR === 'object' ? rawTR : {}),
    role: 'none',
    triggerMode: trMode,
    edgeWidthPercent: safeNum(rawTR?.edgeWidthPercent, DEFAULT_CONFIG.zones.topRightCorner.edgeWidthPercent, 8, 24),
    zoneHeightPercent: safeNum(rawTR?.zoneHeightPercent, DEFAULT_CONFIG.zones.topRightCorner.zoneHeightPercent, 10, 24),
  };

  const smartDetection: SmartDetectionSettings = {
    ...DEFAULT_CONFIG.smartDetection,
    ...(rawSmart && typeof rawSmart === 'object' ? rawSmart : {}),
    preset: safePreset(rawSmart?.preset, DEFAULT_CONFIG.smartDetection.preset),
    accelerationCurve: safeCurve(rawSmart?.accelerationCurve, DEFAULT_CONFIG.smartDetection.accelerationCurve),
    minHoldMs: safeNum(rawSmart?.minHoldMs, DEFAULT_CONFIG.smartDetection.minHoldMs, 0, 250),
    directionLockRatio: safeNum(rawSmart?.directionLockRatio, DEFAULT_CONFIG.smartDetection.directionLockRatio, 1.0, 3.0),
    maxFingerSize: safeNum(rawSmart?.maxFingerSize, DEFAULT_CONFIG.smartDetection.maxFingerSize, 10, 24),
    typingCooldownMs: safeNum(rawSmart?.typingCooldownMs, DEFAULT_CONFIG.smartDetection.typingCooldownMs, 0, 800),
    multiTouchCooldownMs: safeNum(rawSmart?.multiTouchCooldownMs, DEFAULT_CONFIG.smartDetection.multiTouchCooldownMs, 0, 600),
    minTapMs: safeNum(rawSmart?.minTapMs, DEFAULT_CONFIG.smartDetection.minTapMs, 0, 120),
    maxTapMs: safeNum(rawSmart?.maxTapMs, DEFAULT_CONFIG.smartDetection.maxTapMs, 120, 600),
    forceThreshold: safeNum(rawSmart?.forceThreshold, DEFAULT_CONFIG.smartDetection.forceThreshold, 0.9, 2.2),
    edgeSwitchLock:
      typeof rawSmart?.edgeSwitchLock === 'boolean'
        ? rawSmart.edgeSwitchLock
        : DEFAULT_CONFIG.smartDetection.edgeSwitchLock,
    oppositeEdgeCooldownMs: safeNum(
      rawSmart?.oppositeEdgeCooldownMs,
      DEFAULT_CONFIG.smartDetection.oppositeEdgeCooldownMs,
      0,
      1200
    ),
  };

  const appearance =
    typeof raw.appearance === 'string' && VALID_APPEARANCES.includes(raw.appearance)
      ? raw.appearance
      : DEFAULT_CONFIG.appearance;

  const overlayPosition =
    typeof raw.overlay?.position === 'string' && VALID_POSITIONS.includes(raw.overlay.position)
      ? raw.overlay.position
      : DEFAULT_CONFIG.overlay.position;

  const overlayDisplayMode =
    raw.overlay?.displayMode === 'hidden' ? 'hidden' : 'glass';

  const hapticIntensity =
    typeof raw.haptics?.intensity === 'string' && VALID_INTENSITIES.includes(raw.haptics.intensity)
      ? raw.haptics.intensity
      : DEFAULT_CONFIG.haptics.intensity;

  return {
    ...DEFAULT_CONFIG,
    ...raw,
    schemaVersion: 3,
    appearance,
    zones: {
      leftEdge: left,
      rightEdge: right,
      topTrigger: top,
      topLeftCorner,
      topRightCorner,
    },
    topAction: safeAction(raw.topAction, DEFAULT_CONFIG.topAction),
    topSecondaryEnabled:
      typeof raw.topSecondaryEnabled === 'boolean'
        ? raw.topSecondaryEnabled
        : DEFAULT_CONFIG.topSecondaryEnabled,
    topSecondaryAction: safeAction(raw.topSecondaryAction, DEFAULT_CONFIG.topSecondaryAction),
    topLeftAction: safeAction(raw.topLeftAction, DEFAULT_CONFIG.topLeftAction),
    topRightAction: safeAction(raw.topRightAction, DEFAULT_CONFIG.topRightAction),
    smartDetection,
    overlay: {
      ...DEFAULT_CONFIG.overlay,
      ...(raw.overlay && typeof raw.overlay === 'object' ? raw.overlay : {}),
      displayMode: overlayDisplayMode,
      position: overlayPosition,
      durationMs: safeNum(raw.overlay?.durationMs, DEFAULT_CONFIG.overlay.durationMs, 600, 3000),
    },
    haptics: {
      ...DEFAULT_CONFIG.haptics,
      ...(raw.haptics && typeof raw.haptics === 'object' ? raw.haptics : {}),
      intensity: hapticIntensity,
      stepIntervalPercent: safeNum(
        raw.haptics?.stepIntervalPercent,
        DEFAULT_CONFIG.haptics.stepIntervalPercent,
        5,
        25
      ),
    },
    system: {
      ...DEFAULT_CONFIG.system,
      ...(raw.system && typeof raw.system === 'object' ? raw.system : {}),
    },
  };
}

export function useEdgeConfig() {
  const [config, setConfig] = useState<EdgeControlConfig>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return mergeWithDefaults(JSON.parse(saved) as Partial<EdgeControlConfig>);
      }
    } catch {
      // Ignoriere beschädigte lokale Speicherstände
    }
    return DEFAULT_CONFIG;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Speicherlimit überschritten oder blockiert
    }
  }, [config]);

  const updateZone = useCallback(
    (zoneId: ZoneId, patch: Partial<GestureZoneDefinition>) => {
      setConfig((prev) => {
        const nextZone = {
          ...prev.zones[zoneId],
          ...patch,
        };
        if (zoneId === 'leftEdge' || zoneId === 'rightEdge') {
          if (patch.role) {
            const validRole = safeRole(patch.role, prev.zones[zoneId].role);
            nextZone.role = validRole;
            nextZone.roleDescription = EDGE_ROLE_META[validRole].label;
            if (validRole === 'none') {
              nextZone.enabled = false;
            } else if (prev.zones[zoneId].role === 'none') {
              nextZone.enabled = true;
            }
          } else if (patch.enabled === true && nextZone.role === 'none') {
            const fallbackRole: EdgeRole = zoneId === 'leftEdge' ? 'brightness' : 'volume';
            nextZone.role = fallbackRole;
            nextZone.roleDescription = EDGE_ROLE_META[fallbackRole].label;
          }
        }
        return {
          ...prev,
          zones: {
            ...prev.zones,
            [zoneId]: nextZone,
          },
        };
      });
    },
    []
  );

  const setSlotAction = useCallback((slot: TriggerSlotId, action: TrackpadActionConfig) => {
    setConfig((prev) => {
      if (slot === 'topTrigger') return {...prev, topAction: action};
      if (slot === 'topSecondaryAction') return {...prev, topSecondaryAction: action};
      if (slot === 'topLeftCorner') return {...prev, topLeftAction: action};
      return {...prev, topRightAction: action};
    });
  }, []);

  const setTopSecondaryEnabled = useCallback((topSecondaryEnabled: boolean) => {
    setConfig((prev) => ({...prev, topSecondaryEnabled}));
  }, []);

  const updateSmartDetection = useCallback((patch: Partial<SmartDetectionSettings>) => {
    setConfig((prev) => ({
      ...prev,
      smartDetection: {
        ...prev.smartDetection,
        ...patch,
        preset: patch.preset ? safePreset(patch.preset, prev.smartDetection.preset) : 'custom',
      },
    }));
  }, []);

  const applySmartPreset = useCallback((preset: Exclude<SmartPreset, 'custom'>) => {
    setConfig((prev) => ({
      ...prev,
      smartDetection: {
        ...prev.smartDetection,
        enabled: true,
        preset,
        ...SMART_PRESETS[preset].values,
      },
    }));
  }, []);

  const applyCalibrationResult = useCallback(
    (result: {
      leftWidth?: number;
      rightWidth?: number;
      deadzonePercent?: number;
      directionLockRatio?: number;
      minHoldMs?: number;
      topHeight?: number;
    }) => {
      setConfig((prev) => ({
        ...prev,
        zones: {
          ...prev.zones,
          leftEdge: {
            ...prev.zones.leftEdge,
            edgeWidthPercent: result.leftWidth ?? prev.zones.leftEdge.edgeWidthPercent,
            deadzonePercent: result.deadzonePercent ?? prev.zones.leftEdge.deadzonePercent,
          },
          rightEdge: {
            ...prev.zones.rightEdge,
            edgeWidthPercent: result.rightWidth ?? prev.zones.rightEdge.edgeWidthPercent,
            deadzonePercent: result.deadzonePercent ?? prev.zones.rightEdge.deadzonePercent,
          },
          topTrigger: {
            ...prev.zones.topTrigger,
            zoneHeightPercent: result.topHeight ?? prev.zones.topTrigger.zoneHeightPercent,
          },
        },
        smartDetection: {
          ...prev.smartDetection,
          enabled: true,
          preset: 'custom',
          directionLockRatio:
            result.directionLockRatio ?? prev.smartDetection.directionLockRatio,
          minHoldMs: result.minHoldMs ?? prev.smartDetection.minHoldMs,
        },
      }));
    },
    []
  );

  const updateOverlay = useCallback((patch: Partial<EdgeControlConfig['overlay']>) => {
    setConfig((prev) => ({...prev, overlay: {...prev.overlay, ...patch}}));
  }, []);

  const updateHaptics = useCallback((patch: Partial<EdgeControlConfig['haptics']>) => {
    setConfig((prev) => ({...prev, haptics: {...prev.haptics, ...patch}}));
  }, []);

  const updateSystem = useCallback((patch: Partial<EdgeControlConfig['system']>) => {
    setConfig((prev) => ({...prev, system: {...prev.system, ...patch}}));
  }, []);

  const setEnabled = useCallback((enabled: boolean) => {
    setConfig((prev) => ({...prev, enabled}));
  }, []);

  const setAppearance = useCallback((appearance: EdgeControlConfig['appearance']) => {
    setConfig((prev) => ({...prev, appearance}));
  }, []);

  const resetConfig = useCallback(() => {
    setConfig(DEFAULT_CONFIG);
  }, []);

  const importConfigJson = useCallback((jsonText: string): {ok: boolean; error?: string} => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<EdgeControlConfig>;
      if (!parsed || typeof parsed !== 'object' || !('zones' in parsed)) {
        return {ok: false, error: 'Ungültiges EdgeControl-Format (Zonen fehlen).'};
      }
      setConfig(mergeWithDefaults(parsed));
      return {ok: true};
    } catch {
      return {ok: false, error: 'Die JSON-Datei konnte nicht gelesen werden.'};
    }
  }, []);

  const copyEdgeGeometryToOpposite = useCallback((source: 'leftEdge' | 'rightEdge') => {
    const target: 'leftEdge' | 'rightEdge' = source === 'leftEdge' ? 'rightEdge' : 'leftEdge';
    setConfig((prev) => ({
      ...prev,
      zones: {
        ...prev.zones,
        [target]: {
          ...prev.zones[target],
          edgeWidthPercent: prev.zones[source].edgeWidthPercent,
          zoneHeightPercent: prev.zones[source].zoneHeightPercent,
          sensitivity: prev.zones[source].sensitivity,
          deadzonePercent: prev.zones[source].deadzonePercent,
          invertDirection: prev.zones[source].invertDirection,
        },
      },
    }));
  }, []);

  return {
    config,
    setEnabled,
    setAppearance,
    updateZone,
    copyEdgeGeometryToOpposite,
    setSlotAction,
    setTopSecondaryEnabled,
    updateSmartDetection,
    applySmartPreset,
    applyCalibrationResult,
    updateOverlay,
    updateHaptics,
    updateSystem,
    resetConfig,
    importConfigJson,
  };
}
