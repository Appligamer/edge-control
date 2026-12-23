import {useCallback, useEffect, useState} from 'react';
import {
  DEFAULT_CONFIG,
  EDGE_ROLE_META,
  SMART_PRESETS,
  type EdgeControlConfig,
  type EdgeRole,
  type GestureZoneDefinition,
  type SmartDetectionSettings,
  type SmartPreset,
  type TrackpadActionConfig,
  type ZoneId,
} from '../types/config';

const STORAGE_KEY = 'edgecontrol-config-v1';

const VALID_EDGE_ROLES: EdgeRole[] = ['volume', 'brightness', 'zoom', 'mediaSkip', 'none'];
const VALID_SMART_PRESETS: SmartPreset[] = ['strict', 'balanced', 'responsive', 'custom'];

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

function safeNum(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function mergeWithDefaults(raw: Partial<EdgeControlConfig> | null): EdgeControlConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_CONFIG;

  const rawLeft = raw.zones?.leftEdge;
  const rawRight = raw.zones?.rightEdge;
  const rawTop = raw.zones?.topTrigger;
  const rawSmart = raw.smartDetection;

  const leftRole = safeRole(rawLeft?.role, DEFAULT_CONFIG.zones.leftEdge.role);
  const rightRole = safeRole(rawRight?.role, DEFAULT_CONFIG.zones.rightEdge.role);

  const left: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.leftEdge,
    ...(rawLeft && typeof rawLeft === 'object' ? rawLeft : {}),
    role: leftRole,
    roleDescription: EDGE_ROLE_META[leftRole].label,
    edgeWidthPercent: safeNum(rawLeft?.edgeWidthPercent, DEFAULT_CONFIG.zones.leftEdge.edgeWidthPercent),
    sensitivity: safeNum(rawLeft?.sensitivity, DEFAULT_CONFIG.zones.leftEdge.sensitivity),
    deadzonePercent: safeNum(rawLeft?.deadzonePercent, DEFAULT_CONFIG.zones.leftEdge.deadzonePercent),
  };

  const right: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.rightEdge,
    ...(rawRight && typeof rawRight === 'object' ? rawRight : {}),
    role: rightRole,
    roleDescription: EDGE_ROLE_META[rightRole].label,
    edgeWidthPercent: safeNum(rawRight?.edgeWidthPercent, DEFAULT_CONFIG.zones.rightEdge.edgeWidthPercent),
    sensitivity: safeNum(rawRight?.sensitivity, DEFAULT_CONFIG.zones.rightEdge.sensitivity),
    deadzonePercent: safeNum(rawRight?.deadzonePercent, DEFAULT_CONFIG.zones.rightEdge.deadzonePercent),
  };

  const top: GestureZoneDefinition = {
    ...DEFAULT_CONFIG.zones.topTrigger,
    ...(rawTop && typeof rawTop === 'object' ? rawTop : {}),
    role: 'none',
    zoneHeightPercent: safeNum(rawTop?.zoneHeightPercent, DEFAULT_CONFIG.zones.topTrigger.zoneHeightPercent),
    horizontalSpanPercent: safeNum(
      rawTop?.horizontalSpanPercent,
      DEFAULT_CONFIG.zones.topTrigger.horizontalSpanPercent
    ),
  };

  const smartDetection: SmartDetectionSettings = {
    ...DEFAULT_CONFIG.smartDetection,
    ...(rawSmart && typeof rawSmart === 'object' ? rawSmart : {}),
    preset: safePreset(rawSmart?.preset, DEFAULT_CONFIG.smartDetection.preset),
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
  };

  const safeTopAction: TrackpadActionConfig =
    raw.topAction &&
    typeof raw.topAction === 'object' &&
    'type' in raw.topAction &&
    ['media', 'shortcut', 'hotkey', 'screenshot'].includes(raw.topAction.type)
      ? raw.topAction
      : DEFAULT_CONFIG.topAction;

  return {
    ...DEFAULT_CONFIG,
    ...raw,
    schemaVersion: 2,
    zones: {
      leftEdge: left,
      rightEdge: right,
      topTrigger: top,
    },
    topAction: safeTopAction,
    smartDetection,
    overlay: {
      ...DEFAULT_CONFIG.overlay,
      ...(raw.overlay && typeof raw.overlay === 'object' ? raw.overlay : {}),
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
        if (zoneId !== 'topTrigger' && patch.role) {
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

  const setTopAction = useCallback((action: TrackpadActionConfig) => {
    setConfig((prev) => ({...prev, topAction: action}));
  }, []);

  const updateSmartDetection = useCallback((patch: Partial<SmartDetectionSettings>) => {
    setConfig((prev) => ({
      ...prev,
      smartDetection: {
        ...prev.smartDetection,
        ...patch,
        preset: patch.preset ? safePreset(patch.preset, 'custom') : 'custom',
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
    setTopAction,
    updateSmartDetection,
    applySmartPreset,
    updateOverlay,
    updateHaptics,
    updateSystem,
    resetConfig,
    importConfigJson,
  };
}
