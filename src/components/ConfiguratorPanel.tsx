import {useEffect, useRef, useState, type ChangeEvent} from 'react';
import {
  Camera,
  Command,
  Copy,
  Crosshair,
  Download,
  Minus,
  PanelLeft,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  ACCELERATION_META,
  EDGE_ROLE_META,
  SMART_PRESETS,
  formatActionSummary,
  formatHotkeyString,
  type AccelerationCurve,
  type AppearanceMode,
  type EdgeControlConfig,
  type EdgeRole,
  type GestureZoneDefinition,
  type HapticIntensity,
  type HotkeyActionConfig,
  type MediaCommand,
  type OverlayDisplayMode,
  type OverlayPosition,
  type ScreenshotMode,
  type SmartDetectionSettings,
  type SmartPreset,
  type TrackpadActionConfig,
  type TriggerSlotId,
  type WindowSnapMode,
  type ZoneId,
} from '../types/config';
import {downloadConfigJson} from '../utils/exportZip';
import {MacSwitch} from './MacSwitch';

export type ConfigTab = 'zones' | 'actions' | 'detection' | 'overlay' | 'system';

interface ConfiguratorPanelProps {
  config: EdgeControlConfig;
  activeTab: ConfigTab;
  onTabChange: (tab: ConfigTab) => void;
  selectedZone: ZoneId;
  onSelectZone: (zone: ZoneId) => void;
  onUpdateZone: (zoneId: ZoneId, patch: Partial<GestureZoneDefinition>) => void;
  onCopyEdgeGeometry: (source: 'leftEdge' | 'rightEdge') => void;
  onSetSlotAction: (slot: TriggerSlotId, action: TrackpadActionConfig) => void;
  onSetTopSecondaryEnabled: (enabled: boolean) => void;
  onUpdateSmartDetection: (patch: Partial<SmartDetectionSettings>) => void;
  onApplySmartPreset: (preset: Exclude<SmartPreset, 'custom'>) => void;
  onUpdateOverlay: (patch: Partial<EdgeControlConfig['overlay']>) => void;
  onUpdateHaptics: (patch: Partial<EdgeControlConfig['haptics']>) => void;
  onUpdateSystem: (patch: Partial<EdgeControlConfig['system']>) => void;
  onSetAppearance: (appearance: AppearanceMode) => void;
  onResetConfig: () => void;
  onImportJson: (text: string) => {ok: boolean; error?: string};
  onPreviewOverlay: (kind: 'volume' | 'brightness' | 'action', slot?: TriggerSlotId) => void;
  onOpenCalibration: () => void;
}

const KEY_CODE_FALLBACK: Record<string, number> = {
  Space: 49,
  Enter: 36,
  Tab: 48,
  Escape: 53,
  A: 0, S: 1, D: 2, F: 3, H: 4, G: 5, Z: 6, X: 7, C: 8, V: 9, B: 11, Q: 12, W: 13, E: 14, R: 15,
  Y: 16, T: 17, O: 31, U: 32, I: 34, P: 35, L: 37, J: 38, K: 40, N: 45, M: 46,
};

function labelFromKeyEvent(e: KeyboardEvent): string {
  if (e.code === 'Space') return 'Leertaste';
  if (e.key === 'Escape') return 'Esc';
  if (e.key === 'Enter') return 'Return';
  if (e.key === 'ArrowUp') return '↑';
  if (e.key === 'ArrowDown') return '↓';
  if (e.key === 'ArrowLeft') return '←';
  if (e.key === 'ArrowRight') return '→';
  if (e.key.length === 1) return e.key.toUpperCase();
  return e.key;
}

function getSlotAction(config: EdgeControlConfig, slot: TriggerSlotId): TrackpadActionConfig {
  if (slot === 'topTrigger') return config.topAction;
  if (slot === 'topSecondaryAction') return config.topSecondaryAction;
  if (slot === 'topLeftCorner') return config.topLeftAction;
  return config.topRightAction;
}

function AccelerationCurvePreview({curve}: {curve: AccelerationCurve}) {
  const path =
    curve === 'linear'
      ? 'M 6 44 L 154 8'
      : curve === 'precision'
        ? 'M 6 44 Q 95 40 154 20'
        : 'M 6 44 C 52 43, 86 33, 154 6';

  return (
    <svg
      viewBox="0 0 160 50"
      aria-hidden="true"
      className="h-12 w-full rounded-xl bg-black/[0.03] px-1 dark:bg-white/[0.04]"
    >
      <line x1="6" y1="44" x2="154" y2="44" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" />
      <line x1="6" y1="26" x2="154" y2="26" stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" strokeWidth="1" />
      <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
      <text x="8" y="13" fontSize="7" fill="currentColor" opacity="0.55">
        Tempo →
      </text>
    </svg>
  );
}

interface PrecisionSliderProps {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  onChange: (next: number) => void;
  hint?: string;
}

function PrecisionSlider({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  disabled = false,
  onChange,
  hint,
}: PrecisionSliderProps) {
  const decimals = step < 0.1 ? 2 : step < 1 ? 1 : 0;
  const clampStep = (delta: number) => {
    const raw = value + delta;
    const rounded = Number(Math.max(min, Math.min(max, raw)).toFixed(decimals));
    onChange(rounded);
  };

  return (
    <div className={disabled ? 'opacity-45' : ''}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[12px]">
        <span className="text-[var(--text-secondary)] truncate">{label}</span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={disabled || value <= min}
            onClick={() => clampStep(-step)}
            aria-label={`${label} verringern`}
            className="flex h-5 w-5 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-black/[0.03] text-[var(--text-secondary)] transition-colors hover:bg-black/[0.07] hover:text-[var(--text-primary)] disabled:opacity-35 dark:bg-white/[0.04] dark:hover:bg-white/[0.1]"
          >
            <Minus className="h-2.5 w-2.5" />
          </button>
          <span className="min-w-[54px] text-center font-mono text-[11px] font-medium text-[var(--text-primary)]">
            {valueLabel}
          </span>
          <button
            type="button"
            disabled={disabled || value >= max}
            onClick={() => clampStep(step)}
            aria-label={`${label} erhöhen`}
            className="flex h-5 w-5 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-black/[0.03] text-[var(--text-secondary)] transition-colors hover:bg-black/[0.07] hover:text-[var(--text-primary)] disabled:opacity-35 dark:bg-white/[0.04] dark:hover:bg-white/[0.1]"
          >
            <Plus className="h-2.5 w-2.5" />
          </button>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mac-range"
      />
      {hint && <p className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

export function ConfiguratorPanel({
  config,
  activeTab,
  onTabChange,
  selectedZone,
  onSelectZone,
  onUpdateZone,
  onCopyEdgeGeometry,
  onSetSlotAction,
  onSetTopSecondaryEnabled,
  onUpdateSmartDetection,
  onApplySmartPreset,
  onUpdateOverlay,
  onUpdateHaptics,
  onUpdateSystem,
  onSetAppearance,
  onResetConfig,
  onImportJson,
  onPreviewOverlay,
  onOpenCalibration,
}: ConfiguratorPanelProps) {
  const [actionSlot, setActionSlot] = useState<TriggerSlotId>('topTrigger');
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [importStatus, setImportStatus] = useState<{ok: boolean; text: string} | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectedZone === 'topTrigger' || selectedZone === 'topLeftCorner' || selectedZone === 'topRightCorner') {
      setActionSlot(selectedZone);
    }
  }, [selectedZone]);

  const zone = config.zones[selectedZone];
  const smart = config.smartDetection;
  const currentAction = getSlotAction(config, actionSlot);
  const isEdgeZone = selectedZone === 'leftEdge' || selectedZone === 'rightEdge';
  const isCornerZone = selectedZone === 'topLeftCorner' || selectedZone === 'topRightCorner';

  useEffect(() => {
    if (!recordingHotkey) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      if (['Meta', 'Shift', 'Alt', 'Control'].includes(e.key)) return;
      const keyLabel = labelFromKeyEvent(e);
      const lookup = keyLabel === 'Leertaste' ? 'Space' : keyLabel;
      const next: HotkeyActionConfig = {
        type: 'hotkey',
        keyLabel,
        keyCode: KEY_CODE_FALLBACK[lookup] ?? 49,
        modifiers: {
          command: e.metaKey,
          shift: e.shiftKey,
          option: e.altKey,
          control: e.ctrlKey,
        },
      };
      onSetSlotAction(actionSlot, next);
      setRecordingHotkey(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [actionSlot, recordingHotkey, onSetSlotAction]);

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportJson(String(reader.result ?? ''));
      setImportStatus(
        result.ok
          ? {ok: true, text: 'Profil erfolgreich geladen.'}
          : {ok: false, text: result.error ?? 'Import fehlgeschlagen.'}
      );
      window.setTimeout(() => setImportStatus(null), 4000);
    };
    reader.onerror = () => {
      setImportStatus({ok: false, text: 'Die Datei konnte nicht gelesen werden.'});
      window.setTimeout(() => setImportStatus(null), 4000);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const tabs: {id: ConfigTab; label: string}[] = [
    {id: 'zones', label: 'Zonen'},
    {id: 'actions', label: 'Aktionen'},
    {id: 'detection', label: 'Erkennung'},
    {id: 'overlay', label: 'Overlay'},
    {id: 'system', label: 'System'},
  ];

  const zoneButtons: {id: ZoneId; label: string}[] = [
    {id: 'leftEdge', label: 'Links'},
    {id: 'rightEdge', label: 'Rechts'},
    {id: 'topLeftCorner', label: 'Ecke L'},
    {id: 'topTrigger', label: 'Oben'},
    {id: 'topRightCorner', label: 'Ecke R'},
  ];

  const slotButtons: {id: TriggerSlotId; label: string}[] = [
    {id: 'topTrigger', label: 'Oben · Tap'},
    {id: 'topSecondaryAction', label: 'Oben · Force'},
    {id: 'topLeftCorner', label: 'Ecke links'},
    {id: 'topRightCorner', label: 'Ecke rechts'},
  ];

  const actionTypes: {id: TrackpadActionConfig['type']; label: string; icon: typeof Play}[] = [
    {id: 'media', label: 'Medien', icon: Play},
    {id: 'windowSnap', label: 'Fenster', icon: PanelLeft},
    {id: 'shortcut', label: 'Shortcut / Skript', icon: Sparkles},
    {id: 'hotkey', label: 'Hotkey', icon: Command},
    {id: 'screenshot', label: 'Screenshot', icon: Camera},
  ];

  const edgeRoles: EdgeRole[] = ['volume', 'brightness', 'zoom', 'mediaSkip', 'none'];

  return (
    <section className="mac-surface flex h-full flex-col rounded-[22px] p-5">
      {/* Segmentierte Navigation */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`flex-1 rounded-lg px-2 py-1.5 text-[12px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              activeTab === tab.id
                ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab-Inhalt */}
      <div className="mt-5 flex-1 space-y-5">
        {activeTab === 'zones' && (
          <>
            <div className="grid grid-cols-5 gap-1 rounded-xl bg-black/[0.03] p-1 dark:bg-white/[0.04]">
              {zoneButtons.map((item) => {
                const active = selectedZone === item.id;
                const z = config.zones[item.id];
                const enabled = z.enabled;
                const sub =
                  item.id === 'leftEdge' || item.id === 'rightEdge'
                    ? (EDGE_ROLE_META[z.role]?.shortLabel ?? '')
                    : item.id === 'topTrigger'
                      ? 'Tap'
                      : 'Ecke';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectZone(item.id)}
                    className={`rounded-lg px-1 py-1.5 text-center transition-colors ${
                      active
                        ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                        : enabled
                          ? 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] line-through'
                    }`}
                  >
                    <span className="block text-[11px] font-medium leading-tight whitespace-nowrap">
                      {item.label}
                    </span>
                    <span className="mt-0.5 block truncate text-[9px] text-[var(--text-muted)]">
                      {sub}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pb-3.5 border-b border-[var(--border-hairline)]">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {zone.label}
                </h3>
                <p className="text-[12px] text-[var(--text-muted)]">
                  {isEdgeZone
                    ? (EDGE_ROLE_META[zone.role]?.description ?? 'Wähle eine Funktion aus.')
                    : 'Aktion unter „Aktionen“ frei belegbar'}
                </p>
              </div>
              <MacSwitch
                checked={zone.enabled}
                onChange={(next) => onUpdateZone(selectedZone, {enabled: next})}
                label={`${zone.label} aktivieren`}
              />
            </div>

            {isEdgeZone ? (
              <div className="space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                    Funktion dieser Randzone
                  </span>
                  <select
                    value={zone.role}
                    onChange={(e) =>
                      onUpdateZone(selectedZone, {role: e.target.value as EdgeRole})
                    }
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-[13px] font-medium text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    {edgeRoles.map((roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {EDGE_ROLE_META[roleKey].label}
                      </option>
                    ))}
                  </select>
                </label>

                <PrecisionSlider
                  label="Randzonenbreite"
                  valueLabel={`${zone.edgeWidthPercent}%`}
                  value={zone.edgeWidthPercent}
                  min={5}
                  max={22}
                  step={1}
                  disabled={!zone.enabled}
                  onChange={(next) => onUpdateZone(selectedZone, {edgeWidthPercent: next})}
                />

                <PrecisionSlider
                  label="Vertikale Zonenhöhe"
                  valueLabel={`${zone.zoneHeightPercent}%`}
                  value={zone.zoneHeightPercent}
                  min={40}
                  max={92}
                  step={2}
                  disabled={!zone.enabled}
                  onChange={(next) => onUpdateZone(selectedZone, {zoneHeightPercent: next})}
                  hint="Mittig ausgerichtet — kleinere Höhe vermeidet Ecken- & Handballen-Kontakte."
                />

                <PrecisionSlider
                  label="Empfindlichkeit"
                  valueLabel={`${zone.sensitivity.toFixed(1)}×`}
                  value={zone.sensitivity}
                  min={0.4}
                  max={2.4}
                  step={0.1}
                  disabled={!zone.enabled}
                  onChange={(next) => onUpdateZone(selectedZone, {sensitivity: next})}
                />

                <PrecisionSlider
                  label="Totzone gegen Fehleingaben"
                  valueLabel={`${zone.deadzonePercent}%`}
                  value={zone.deadzonePercent}
                  min={0}
                  max={14}
                  step={1}
                  disabled={!zone.enabled}
                  onChange={(next) => onUpdateZone(selectedZone, {deadzonePercent: next})}
                />

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <p className="text-[13px] font-medium text-[var(--text-primary)]">
                      Wischrichtung invertieren
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Nach unten erhöht den Wert
                    </p>
                  </div>
                  <MacSwitch
                    checked={zone.invertDirection}
                    disabled={!zone.enabled}
                    onChange={(next) => onUpdateZone(selectedZone, {invertDirection: next})}
                    label="Wischrichtung invertieren"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onCopyEdgeGeometry(selectedZone as 'leftEdge' | 'rightEdge')}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-black/[0.03] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.05]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Werte auf {selectedZone === 'leftEdge' ? 'rechten' : 'linken'} Rand kopieren
                </button>
              </div>
            ) : isCornerZone ? (
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-[12px] text-[var(--text-secondary)]">Auslösungsart</p>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                    {(['tap', 'click'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateZone(selectedZone, {triggerMode: mode})}
                        className={`rounded-lg py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                          zone.triggerMode === mode
                            ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {mode === 'tap' ? 'Leichtes Tippen' : 'Fester Klick'}
                      </button>
                    ))}
                  </div>
                </div>

                <PrecisionSlider
                  label="Eckenbreite"
                  valueLabel={`${zone.edgeWidthPercent}%`}
                  value={zone.edgeWidthPercent}
                  min={8}
                  max={24}
                  step={1}
                  disabled={!zone.enabled}
                  onChange={(next) =>
                    onUpdateZone(selectedZone, {
                      edgeWidthPercent: next,
                      horizontalSpanPercent: next,
                    })
                  }
                />

                <PrecisionSlider
                  label="Eckenhöhe"
                  valueLabel={`${zone.zoneHeightPercent}%`}
                  value={zone.zoneHeightPercent}
                  min={10}
                  max={24}
                  step={1}
                  disabled={!zone.enabled}
                  onChange={(next) => onUpdateZone(selectedZone, {zoneHeightPercent: next})}
                />

                <button
                  type="button"
                  onClick={() => {
                    setActionSlot(selectedZone);
                    onTabChange('actions');
                  }}
                  className="w-full rounded-xl border border-[var(--border-hairline)] px-4 py-2 text-[12px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)] whitespace-nowrap"
                >
                  Aktion für diese Ecke wählen →
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-[12px] text-[var(--text-secondary)]">Auslösungsart</p>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                    {(['tap', 'click'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateZone('topTrigger', {triggerMode: mode})}
                        className={`rounded-lg py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                          zone.triggerMode === mode
                            ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {mode === 'tap' ? 'Leichtes Tippen' : 'Fester Klick'}
                      </button>
                    ))}
                  </div>
                </div>

                <PrecisionSlider
                  label="Zonenhöhe oben"
                  valueLabel={`${zone.zoneHeightPercent}%`}
                  value={zone.zoneHeightPercent}
                  min={8}
                  max={26}
                  step={1}
                  disabled={!zone.enabled}
                  onChange={(next) => onUpdateZone('topTrigger', {zoneHeightPercent: next})}
                />

                <div>
                  <PrecisionSlider
                    label="Zonenbreite (zentriert)"
                    valueLabel={`${zone.horizontalSpanPercent}%`}
                    value={zone.horizontalSpanPercent}
                    min={20}
                    max={64}
                    step={2}
                    disabled={!zone.enabled}
                    onChange={(next) => onUpdateZone('topTrigger', {horizontalSpanPercent: next})}
                  />
                  {(() => {
                    const leftReserve = config.zones.topLeftCorner.enabled
                      ? config.zones.topLeftCorner.edgeWidthPercent
                      : 0;
                    const rightReserve = config.zones.topRightCorner.enabled
                      ? config.zones.topRightCorner.edgeWidthPercent
                      : 0;
                    const maxAvailable = Math.max(12, 100 - leftReserve - rightReserve);
                    if (zone.horizontalSpanPercent > maxAvailable) {
                      return (
                        <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                          Effektiv {maxAvailable}% breit, damit beide oberen Ecken frei bleiben.
                        </p>
                      );
                    }
                    return null;
                  })()}
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] px-3.5 py-2.5">
                  <div className="pr-2">
                    <p className="text-[12px] font-medium text-[var(--text-primary)]">
                      Force Click für Sekundär-Aktion
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Starkes Drücken löst eine zweite Aktion aus
                    </p>
                  </div>
                  <MacSwitch
                    checked={config.topSecondaryEnabled}
                    disabled={!zone.enabled}
                    onChange={onSetTopSecondaryEnabled}
                    label="Force Click aktivieren"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActionSlot('topTrigger');
                      onTabChange('actions');
                    }}
                    className="flex-1 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-[12px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)] whitespace-nowrap"
                  >
                    Tap-Aktion →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionSlot('topSecondaryAction');
                      onTabChange('actions');
                    }}
                    disabled={!config.topSecondaryEnabled}
                    className="flex-1 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-[12px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)] disabled:opacity-45 whitespace-nowrap"
                  >
                    Force-Aktion →
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-3 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={onOpenCalibration}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[12px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Kalibrierungs-Assistent starten
              </button>
              <button
                type="button"
                onClick={() =>
                  onPreviewOverlay(
                    isEdgeZone
                      ? zone.role === 'brightness'
                        ? 'brightness'
                        : 'volume'
                      : 'action',
                    isEdgeZone ? undefined : selectedZone
                  )
                }
                className="w-full rounded-xl border border-[var(--border-strong)] px-4 py-2 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06] whitespace-nowrap"
              >
                Zone testen
              </button>
            </div>
          </>
        )}

        {activeTab === 'actions' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
              {slotButtons.map((slot) => {
                const summary = formatActionSummary(getSlotAction(config, slot.id));
                const slotDisabled =
                  slot.id === 'topSecondaryAction' && !config.topSecondaryEnabled;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => {
                      setRecordingHotkey(false);
                      setActionSlot(slot.id);
                    }}
                    className={`rounded-lg px-2.5 py-2 text-left transition-colors ${
                      actionSlot === slot.id
                        ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="block text-[11px] font-medium whitespace-nowrap">
                      {slot.label}
                    </span>
                    <span className="mt-0.5 block truncate text-[10px] text-[var(--text-muted)]">
                      {slotDisabled ? 'Deaktiviert' : summary.title}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {actionTypes.map(({id, label, icon: Icon}) => {
                const active = currentAction.type === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setRecordingHotkey(false);
                      if (id === 'media') onSetSlotAction(actionSlot, {type: 'media', command: 'playPause'});
                      if (id === 'windowSnap')
                        onSetSlotAction(actionSlot, {type: 'windowSnap', mode: 'leftHalf'});
                      if (id === 'shortcut')
                        onSetSlotAction(actionSlot, {
                          type: 'shortcut',
                          mode: 'appleShortcut',
                          shortcutName: 'Fokus starten',
                          scriptPath: '~/Scripts/toggle.sh',
                        });
                      if (id === 'hotkey')
                        onSetSlotAction(actionSlot, {
                          type: 'hotkey',
                          keyLabel: 'Leertaste',
                          keyCode: 49,
                          modifiers: {command: true, shift: false, option: false, control: false},
                        });
                      if (id === 'screenshot')
                        onSetSlotAction(actionSlot, {
                          type: 'screenshot',
                          mode: 'selection',
                          copyToClipboard: true,
                        });
                    }}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[12px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-3 pt-3 border-t border-[var(--border-hairline)]">
              {currentAction.type === 'media' && (
                <div className="space-y-2">
                  <p className="text-[12px] text-[var(--text-secondary)]">Medienbefehl</p>
                  {(
                    [
                      {id: 'playPause', label: 'Play / Pause'},
                      {id: 'nextTrack', label: 'Nächster Titel'},
                      {id: 'previousTrack', label: 'Vorheriger Titel'},
                      {id: 'mute', label: 'Ton stummschalten'},
                    ] as {id: MediaCommand; label: string}[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSetSlotAction(actionSlot, {type: 'media', command: item.id})}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-[13px] transition-colors ${
                        currentAction.type === 'media' && currentAction.command === item.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {currentAction.type === 'windowSnap' && (
                <div className="space-y-2">
                  <p className="text-[12px] text-[var(--text-secondary)]">
                    Fenster-Anordnung (benötigt Bedienungshilfen auf dem Mac)
                  </p>
                  {(
                    [
                      {id: 'leftHalf', label: 'Fenster links'},
                      {id: 'rightHalf', label: 'Fenster rechts'},
                      {id: 'maximize', label: 'Fenster ausfüllen'},
                      {id: 'center', label: 'Fenster zentrieren'},
                    ] as {id: WindowSnapMode; label: string}[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSetSlotAction(actionSlot, {type: 'windowSnap', mode: item.id})}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-[13px] transition-colors ${
                        currentAction.type === 'windowSnap' && currentAction.mode === item.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {currentAction.type === 'shortcut' && (() => {
                const shortcutAction = currentAction;
                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                      {(['appleShortcut', 'shellScript'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onSetSlotAction(actionSlot, {...shortcutAction, mode: m})}
                          className={`rounded-lg py-1.5 text-[12px] font-medium whitespace-nowrap ${
                            shortcutAction.mode === m
                              ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {m === 'appleShortcut' ? 'Apple Shortcut' : 'Shell-Skript'}
                        </button>
                      ))}
                    </div>

                    {shortcutAction.mode === 'appleShortcut' ? (
                      <label className="block space-y-1.5">
                        <span className="text-[12px] text-[var(--text-secondary)]">
                          Exakter Name des Shortcuts
                        </span>
                        <input
                          type="text"
                          value={shortcutAction.shortcutName}
                          onChange={(e) =>
                            onSetSlotAction(actionSlot, {...shortcutAction, shortcutName: e.target.value})
                          }
                          placeholder="z. B. Fokus starten"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-transparent px-3 py-2 text-[13px] text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                        />
                      </label>
                    ) : (
                      <label className="block space-y-1.5">
                        <span className="text-[12px] text-[var(--text-secondary)]">
                          Pfad zum ausführbaren Skript
                        </span>
                        <input
                          type="text"
                          value={shortcutAction.scriptPath}
                          onChange={(e) =>
                            onSetSlotAction(actionSlot, {...shortcutAction, scriptPath: e.target.value})
                          }
                          placeholder="~/Scripts/mein-skript.sh"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-transparent px-3 py-2 font-mono text-[12px] text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                        />
                      </label>
                    )}
                  </div>
                );
              })()}

              {currentAction.type === 'hotkey' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setRecordingHotkey((prev) => !prev)}
                    className={`w-full rounded-xl border px-4 py-3 text-center transition-colors ${
                      recordingHotkey
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <p className="font-mono text-[16px] font-semibold">
                      {recordingHotkey
                        ? 'Taste drücken…'
                        : formatHotkeyString(currentAction)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {recordingHotkey
                        ? 'Warte auf Tastenkombination'
                        : 'Klicken zum Neuaufnehmen'}
                    </p>
                  </button>

                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        {key: 'control', label: '⌃ Ctrl'},
                        {key: 'option', label: '⌥ Opt'},
                        {key: 'shift', label: '⇧ Shift'},
                        {key: 'command', label: '⌘ Cmd'},
                      ] as const
                    ).map((mod) => {
                      const active =
                        currentAction.type === 'hotkey' && currentAction.modifiers[mod.key];
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          onClick={() => {
                            if (currentAction.type !== 'hotkey') return;
                            onSetSlotAction(actionSlot, {
                              ...currentAction,
                              modifiers: {
                                ...currentAction.modifiers,
                                [mod.key]: !currentAction.modifiers[mod.key],
                              },
                            });
                          }}
                          className={`rounded-lg border py-1.5 font-mono text-[11px] whitespace-nowrap transition-colors ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {mod.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {currentAction.type === 'screenshot' && (() => {
                const shotAction = currentAction;
                return (
                  <div className="space-y-3">
                    <div className="space-y-2">
                      {(
                        [
                          {id: 'selection', label: 'Bereichs-Screenshot'},
                          {id: 'fullScreen', label: 'Vollbild-Screenshot'},
                          {id: 'recording', label: 'Bildschirmaufnahme'},
                        ] as {id: ScreenshotMode; label: string}[]
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSetSlotAction(actionSlot, {...shotAction, mode: item.id})}
                          className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-[13px] transition-colors ${
                            shotAction.mode === item.id
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]'
                              : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>

                    {shotAction.mode !== 'recording' && (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[12px] text-[var(--text-secondary)]">
                          Direkt in Zwischenablage kopieren
                        </span>
                        <MacSwitch
                          checked={shotAction.copyToClipboard}
                          onChange={(next) =>
                            onSetSlotAction(actionSlot, {...shotAction, copyToClipboard: next})
                          }
                          label="Screenshot in Zwischenablage"
                        />
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
              {actionSlot === 'topSecondaryAction' && !config.topSecondaryEnabled && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Force Click ist aktuell deaktiviert. Aktiviere es unter „Zonen → Oben“.
                </p>
              )}
              <button
                type="button"
                disabled={actionSlot === 'topSecondaryAction' && !config.topSecondaryEnabled}
                onClick={() => onPreviewOverlay('action', actionSlot)}
                className="w-full rounded-xl bg-[var(--accent)] px-4 py-2 text-[12px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45 whitespace-nowrap"
              >
                Diese Aktion auslösen
              </button>
            </div>
          </div>
        )}

        {activeTab === 'detection' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Smarte Rand-Erkennung
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Unterscheidet Berührung von bewusster Eingabe
                </p>
              </div>
              <MacSwitch
                checked={smart.enabled}
                onChange={(next) =>
                  onUpdateSmartDetection({enabled: next, preset: smart.preset})
                }
                label="Smarte Rand-Erkennung aktivieren"
              />
            </div>

            {/* Geschwindigkeitskurve */}
            <div className="space-y-2 pb-3 border-b border-[var(--border-hairline)]">
              <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                Geschwindigkeitskurve
              </p>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                {(['linear', 'precision', 'adaptive'] as AccelerationCurve[]).map((curve) => (
                  <button
                    key={curve}
                    type="button"
                    onClick={() =>
                      onUpdateSmartDetection({accelerationCurve: curve, preset: smart.preset})
                    }
                    className={`rounded-lg py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors ${
                      smart.accelerationCurve === curve
                        ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {ACCELERATION_META[curve].label}
                  </button>
                ))}
              </div>
              <AccelerationCurvePreview curve={smart.accelerationCurve} />
              <p className="text-[11px] text-[var(--text-muted)]">
                {(ACCELERATION_META[smart.accelerationCurve] ?? ACCELERATION_META.adaptive).description}
              </p>
            </div>

            {/* Profil-Auswahl */}
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                {(['strict', 'balanced', 'responsive'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={!smart.enabled}
                    onClick={() => onApplySmartPreset(key)}
                    className={`rounded-lg py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors disabled:opacity-45 ${
                      smart.preset === key
                        ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {SMART_PRESETS[key].label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                {smart.preset === 'custom'
                  ? 'Individuell angepasste Schwellenwerte.'
                  : (SMART_PRESETS[smart.preset]?.description ??
                    'Individuell angepasste Schwellenwerte.')}
              </p>
            </div>

            <div className={`space-y-4 ${!smart.enabled ? 'opacity-45 pointer-events-none' : ''}`}>
              {/* Seitenwechsel-Sperre prominent */}
              <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-black/[0.015] p-3.5 dark:bg-white/[0.02]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-medium text-[var(--text-primary)]">
                      Ein-Seiten-Sperre (Links ↔ Rechts)
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Kein versehentlicher Wechsel von Helligkeit zu Lautstärke
                    </p>
                  </div>
                  <MacSwitch
                    checked={smart.edgeSwitchLock}
                    onChange={(next) => onUpdateSmartDetection({edgeSwitchLock: next})}
                    label="Seitenwechsel-Sperre aktivieren"
                  />
                </div>

                <PrecisionSlider
                  label="Sperrzeit nach Randwechsel"
                  valueLabel={`${smart.oppositeEdgeCooldownMs} ms`}
                  value={smart.oppositeEdgeCooldownMs}
                  min={0}
                  max={1200}
                  step={25}
                  disabled={!smart.edgeSwitchLock}
                  onChange={(next) => onUpdateSmartDetection({oppositeEdgeCooldownMs: next})}
                  hint="So lange bleibt die Gegenseite gesperrt, nachdem du einen Rand loslässt."
                />
              </div>

              <PrecisionSlider
                label="Mindest-Haltezeit"
                valueLabel={`${smart.minHoldMs} ms`}
                value={smart.minHoldMs}
                min={0}
                max={250}
                step={5}
                onChange={(next) => onUpdateSmartDetection({minHoldMs: next})}
              />

              <PrecisionSlider
                label="Richtungs-Sperre (steil hoch/runter)"
                valueLabel={`${smart.directionLockRatio.toFixed(2)}×`}
                value={smart.directionLockRatio}
                min={1.0}
                max={3.0}
                step={0.05}
                onChange={(next) => onUpdateSmartDetection({directionLockRatio: next})}
              />

              <PrecisionSlider
                label="Schreib-Sperre nach Tastendruck"
                valueLabel={`${smart.typingCooldownMs} ms`}
                value={smart.typingCooldownMs}
                min={0}
                max={800}
                step={25}
                onChange={(next) => onUpdateSmartDetection({typingCooldownMs: next})}
              />

              <PrecisionSlider
                label="Multi-Touch-Nachlaufzeit"
                valueLabel={`${smart.multiTouchCooldownMs} ms`}
                value={smart.multiTouchCooldownMs}
                min={0}
                max={600}
                step={20}
                onChange={(next) => onUpdateSmartDetection({multiTouchCooldownMs: next})}
              />

              <PrecisionSlider
                label="Max. Fingergröße (Handballen)"
                valueLabel={`${smart.maxFingerSize.toFixed(1)}`}
                value={smart.maxFingerSize}
                min={10}
                max={24}
                step={0.5}
                disabled={!smart.palmRejection}
                onChange={(next) => onUpdateSmartDetection({maxFingerSize: next})}
              />

              <PrecisionSlider
                label="Force-Click-Schwelle (oben)"
                valueLabel={`${smart.forceThreshold.toFixed(2)}`}
                value={smart.forceThreshold}
                min={0.9}
                max={2.2}
                step={0.05}
                onChange={(next) => onUpdateSmartDetection({forceThreshold: next})}
              />

              <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] text-[var(--text-primary)]">
                    Handballen-Filter aktiv
                  </span>
                  <MacSwitch
                    checked={smart.palmRejection}
                    onChange={(next) => onUpdateSmartDetection({palmRejection: next})}
                    label="Handballen-Filter"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] text-[var(--text-primary)]">
                    Mehr-Finger-Sperre (Scrollen/Zoomen)
                  </span>
                  <MacSwitch
                    checked={smart.multiTouchLock}
                    onChange={(next) => onUpdateSmartDetection({multiTouchLock: next})}
                    label="Mehr-Finger-Sperre"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] text-[var(--text-primary)]">
                    Abbruch bei Cursor-Drift nach innen
                  </span>
                  <MacSwitch
                    checked={smart.cursorDriftCancel}
                    onChange={(next) => onUpdateSmartDetection({cursorDriftCancel: next})}
                    label="Abbruch bei Cursor-Drift"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenCalibration}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-4 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
            >
              <Crosshair className="h-3.5 w-3.5" />
              Werte per Assistent kalibrieren
            </button>
          </div>
        )}

        {activeTab === 'overlay' && (
          <div className="space-y-5">
            <div className="space-y-3">
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Overlay-Stil
              </h3>

              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                {(
                  [
                    {id: 'glass', label: 'Milchglas-Overlay'},
                    {id: 'hidden', label: 'Unsichtbar (Haptik)'},
                  ] as {id: OverlayDisplayMode; label: string}[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdateOverlay({displayMode: mode.id})}
                    className={`rounded-lg py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors ${
                      config.overlay.displayMode === mode.id
                        ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {config.overlay.displayMode === 'hidden' && (
                <p className="text-[12px] text-[var(--text-muted)]">
                  Es erscheint kein Fenster auf dem Bildschirm — du spürst jede Stufe und Aktion ausschließlich über die Taptic Engine.
                </p>
              )}

              <div
                className={`space-y-3 ${
                  config.overlay.displayMode === 'hidden' ? 'opacity-45 pointer-events-none' : ''
                }`}
              >
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      {id: 'bottomCenter', label: 'Unten mittig'},
                      {id: 'center', label: 'Zentriert'},
                      {id: 'topRight', label: 'Oben rechts'},
                      {id: 'sideEdges', label: 'An den Seiten'},
                    ] as {id: OverlayPosition; label: string}[]
                  ).map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => {
                        onUpdateOverlay({position: pos.id});
                        onPreviewOverlay('volume');
                      }}
                      className={`rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors whitespace-nowrap ${
                        config.overlay.position === pos.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>

                <PrecisionSlider
                  label="Anzeigedauer"
                  valueLabel={`${(config.overlay.durationMs / 1000).toFixed(1)} s`}
                  value={config.overlay.durationMs}
                  min={600}
                  max={3000}
                  step={100}
                  onChange={(next) => onUpdateOverlay({durationMs: next})}
                />

                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-[var(--text-primary)]">Prozentwert anzeigen</span>
                  <MacSwitch
                    checked={config.overlay.showPercent}
                    onChange={(next) => onUpdateOverlay({showPercent: next})}
                    label="Prozentwert im Overlay anzeigen"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-[var(--text-primary)]">Kompakte Größe</span>
                  <MacSwitch
                    checked={config.overlay.compactMode}
                    onChange={(next) => onUpdateOverlay({compactMode: next})}
                    label="Kompaktes Overlay"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-[var(--border-hairline)]">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Haptisches Feedback
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Force-Touch-Klick bei Schwellenwerten
                  </p>
                </div>
                <MacSwitch
                  checked={config.haptics.enabled}
                  onChange={(next) => onUpdateHaptics({enabled: next})}
                  label="Haptisches Feedback aktivieren"
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                {(
                  [
                    {id: 'light', label: 'Leicht'},
                    {id: 'medium', label: 'Mittel'},
                    {id: 'strong', label: 'Stark'},
                  ] as {id: HapticIntensity; label: string}[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!config.haptics.enabled}
                    onClick={() => onUpdateHaptics({intensity: item.id})}
                    className={`rounded-lg py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors disabled:opacity-45 ${
                      config.haptics.intensity === item.id
                        ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <PrecisionSlider
                label="Rast-Intervall"
                valueLabel={`alle ${config.haptics.stepIntervalPercent}%`}
                value={config.haptics.stepIntervalPercent}
                min={5}
                max={25}
                step={5}
                disabled={!config.haptics.enabled}
                onChange={(next) => onUpdateHaptics({stepIntervalPercent: next})}
              />
            </div>
          </div>
        )}

        {activeTab === 'system' && (
          <div className="space-y-5">
            <div>
              <h3 className="mb-2 text-[14px] font-semibold text-[var(--text-primary)]">
                Erscheinungsbild
              </h3>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                {(
                  [
                    {id: 'system', label: 'System'},
                    {id: 'light', label: 'Hell'},
                    {id: 'dark', label: 'Dunkel'},
                  ] as {id: AppearanceMode; label: string}[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSetAppearance(item.id)}
                    className={`rounded-lg py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors ${
                      config.appearance === item.id
                        ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3.5 pt-4 border-t border-[var(--border-hairline)]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[13px] font-medium text-[var(--text-primary)]">
                    Ohne Dock-Icon starten
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Setzt LSUIElement in der exportierten App
                  </p>
                </div>
                <MacSwitch
                  checked={config.system.hideDockIcon}
                  onChange={(next) => onUpdateSystem({hideDockIcon: next})}
                  label="Ohne Dock-Icon im Hintergrund ausführen"
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[13px] font-medium text-[var(--text-primary)]">
                    Autostart beim Anmelden
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Nutzt natives macOS SMAppService
                  </p>
                </div>
                <MacSwitch
                  checked={config.system.launchAtLogin}
                  onChange={(next) => onUpdateSystem({launchAtLogin: next})}
                  label="Beim Anmelden starten"
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[13px] font-medium text-[var(--text-primary)]">
                    Zonen dauerhaft einblenden
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Hilfslinien im Simulator immer sichtbar
                  </p>
                </div>
                <MacSwitch
                  checked={config.system.showZoneGuidesOnHover}
                  onChange={(next) => onUpdateSystem({showZoneGuidesOnHover: next})}
                  label="Zonengrenzen im Simulator anzeigen"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-[var(--border-hairline)]">
              <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                Konfiguration sichern oder laden
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadConfigJson(config)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  JSON sichern
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  JSON laden
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>
              {importStatus && (
                <p
                  className={`text-[12px] ${
                    importStatus.ok ? 'text-[var(--accent)]' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {importStatus.text}
                </p>
              )}
              <button
                type="button"
                onClick={onResetConfig}
                className="inline-flex items-center gap-1.5 pt-1 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Standardwerte wiederherstellen
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
