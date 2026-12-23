import {useCallback, useEffect, useState} from 'react';
import {
  DEFAULT_CONFIG,
  EDGE_ROLE_META,
  SMART_PRESETS,
  type AccelerationCurve,
  type EdgeControlConfig,
  type EdgeRole,
  type GestureZoneDefinition,
  type SmartDetectionSettings,
  type SmartPreset,
  type TrackpadActionConfig,
  type TriggerSlotId,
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

function safeNum(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function safeAction(value: unknown, fallback: TrackpadActionConfig): TrackpadActionConfig {
  if (
    value &&
    typeof value === 'object' &&
    'type' in value &&
    typeof (value as {type?: unknown}).type === 'string' &&
    VALID_ACTION_TYPES.includes((value as {type: string}).type)
  ) {
    return value as TrackpadActionConfig;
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
    edgeWidthPercent: safeNum(
      rawLeft?.edgeWidthPercent,
      DEFAULT_CONFIG.zones.leftEdge.edgeWidthPercent
    ),
    sensitivity: safeNum(rawLeft?.sensitivity, DEFAULT_CONFIG.zones.leftEdge.sensitivity),
    deadzonePercent: safeNum(
      rawLeft?.deadzonePercent,
      DEFAULT_CONFIG.zones.leftEdge.deadzonePercent
    ),
  };

  const right: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.rightEdge,
    ...(rawRight && typeof rawRight === 'object' ? rawRight : {}),
    role: rightRole,
    roleDescription: EDGE_ROLE_META[rightRole].label,
    edgeWidthPercent: safeNum(
      rawRight?.edgeWidthPercent,
      DEFAULT_CONFIG.zones.rightEdge.edgeWidthPercent
    ),
    sensitivity: safeNum(rawRight?.sensitivity, DEFAULT_CONFIG.zones.rightEdge.sensitivity),
    deadzonePercent: safeNum(
      rawRight?.deadzonePercent,
      DEFAULT_CONFIG.zones.rightEdge.deadzonePercent
    ),
  };

  const top: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.topTrigger,
    ...(rawTop && typeof rawTop === 'object' ? rawTop : {}),
    role: 'none',
    zoneHeightPercent: safeNum(
      rawTop?.zoneHeightPercent,
      DEFAULT_CONFIG.zones.topTrigger.zoneHeightPercent
    ),
    horizontalSpanPercent: safeNum(
      rawTop?.horizontalSpanPercent,
      DEFAULT_CONFIG.zones.topTrigger.horizontalSpanPercent
    ),
  };

  const topLeftCorner: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.topLeftCorner,
    ...(rawTL && typeof rawTL === 'object' ? rawTL : {}),
    role: 'none',
    edgeWidthPercent: safeNum(
      rawTL?.edgeWidthPercent,
      DEFAULT_CONFIG.zones.topLeftCorner.edgeWidthPercent
    ),
    zoneHeightPercent: safeNum(
      rawTL?.zoneHeightPercent,
      DEFAULT_CONFIG.zones.topLeftCorner.zoneHeightPercent
    ),
  };

  const topRightCorner: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.topRightCorner,
    ...(rawTR && typeof rawTR === 'object' ? rawTR : {}),
    role: 'none',
    edgeWidthPercent: safeNum(
      rawTR?.edgeWidthPercent,
      DEFAULT_CONFIG.zones.topRightCorner.edgeWidthPercent
    ),
    zoneHeightPercent: safeNum(
      rawTR?.zoneHeightPercent,
      DEFAULT_CONFIG.zones.topRightCorner.zoneHeightPercent
    ),
  };

  const smartDetection: SmartDetectionSettings = {
    ...DEFAULT_CONFIG.smartDetection,
    ...(rawSmart && typeof rawSmart === 'object' ? rawSmart : {}),
    preset: safePreset(rawSmart?.preset, DEFAULT_CONFIG.smartDetection.preset),
    accelerationCurve: safeCurve(
      rawSmart?.accelerationCurve,
      DEFAULT_CONFIG.smartDetection.accelerationCurve
    ),
    minHoldMs: safeNum(rawSmart?.minHoldMs, DEFAULT_CONFIG.smartDetection.minHoldMs),
    directionLockRatio: safeNum(
      rawSmart?.directionLockRatio,
      DEFAULT_CONFIG.smartDetection.directionLockRatio
    ),
    maxFingerSize: safeNum(rawSmart?.maxFingerSize, DEFAULT_CONFIG.smartDetection.maxFingerSize),
    typingCooldownMs: safeNum(
      rawSmart?.typingCooldownMs,
      DEFAULT_CONFIG.smartDetection.typingCooldownMs
    ),
    multiTouchCooldownMs: safeNum(
      rawSmart?.multiTouchCooldownMs,
      DEFAULT_CONFIG.smartDetection.multiTouchCooldownMs
    ),
    minTapMs: safeNum(rawSmart?.minTapMs, DEFAULT_CONFIG.smartDetection.minTapMs),
    maxTapMs: safeNum(rawSmart?.maxTapMs, DEFAULT_CONFIG.smartDetection.maxTapMs),
    forceThreshold: safeNum(
      rawSmart?.forceThreshold,
      DEFAULT_CONFIG.smartDetection.forceThreshold
    ),
  };

  const overlayDisplayMode =
    raw.overlay?.displayMode === 'hidden' ? 'hidden' : 'glass';

  return {
    ...DEFAULT_CONFIG,
    ...raw,
    schemaVersion: 3,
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
      durationMs: safeNum(raw.overlay?.durationMs, DEFAULT_CONFIG.overlay.durationMs),
    },
    haptics: {
      ...DEFAULT_CONFIG.haptics,
      ...(raw.haptics && typeof raw.haptics === 'object' ? raw.haptics : {}),
      stepIntervalPercent: safeNum(
        raw.haptics?.stepIntervalPercent,
        DEFAULT_CONFIG.haptics.stepIntervalPercent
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
        if ((zoneId === 'leftEdge' || zoneId === 'rightEdge') && patch.role) {
          const validRole = safeRole(patch.role, prev.zones[zoneId].role);
          nextZone.role = validRole;
          nextZone.roleDescription = EDGE_ROLE_META[validRole].label;
          if (validRole === 'none') {
            nextZone.enabled = false;
          } else if (prev.zones[zoneId].role === 'none') {
            nextZone.enabled = true;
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

  return {
    config,
    setEnabled,
    setAppearance,
    updateZone,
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
