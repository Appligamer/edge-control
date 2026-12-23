import {useEffect, useRef, useState, type ChangeEvent} from 'react';
import {
  Camera,
  Command,
  Download,
  Play,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  EDGE_ROLE_META,
  SMART_PRESETS,
  formatHotkeyString,
  type AppearanceMode,
  type EdgeControlConfig,
  type EdgeRole,
  type GestureZoneDefinition,
  type HapticIntensity,
  type HotkeyActionConfig,
  type MediaCommand,
  type OverlayPosition,
  type ScreenshotMode,
  type SmartDetectionSettings,
  type SmartPreset,
  type TrackpadActionConfig,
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
  onSetTopAction: (action: TrackpadActionConfig) => void;
  onUpdateSmartDetection: (patch: Partial<SmartDetectionSettings>) => void;
  onApplySmartPreset: (preset: Exclude<SmartPreset, 'custom'>) => void;
  onUpdateOverlay: (patch: Partial<EdgeControlConfig['overlay']>) => void;
  onUpdateHaptics: (patch: Partial<EdgeControlConfig['haptics']>) => void;
  onUpdateSystem: (patch: Partial<EdgeControlConfig['system']>) => void;
  onSetAppearance: (appearance: AppearanceMode) => void;
  onResetConfig: () => void;
  onImportJson: (text: string) => {ok: boolean; error?: string};
  onPreviewOverlay: (kind: 'volume' | 'brightness' | 'action') => void;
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

export function ConfiguratorPanel({
  config,
  activeTab,
  onTabChange,
  selectedZone,
  onSelectZone,
  onUpdateZone,
  onSetTopAction,
  onUpdateSmartDetection,
  onApplySmartPreset,
  onUpdateOverlay,
  onUpdateHaptics,
  onUpdateSystem,
  onSetAppearance,
  onResetConfig,
  onImportJson,
  onPreviewOverlay,
}: ConfiguratorPanelProps) {
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [importStatus, setImportStatus] = useState<{ok: boolean; text: string} | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const zone = config.zones[selectedZone];
  const smart = config.smartDetection;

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
      onSetTopAction(next);
      setRecordingHotkey(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [recordingHotkey, onSetTopAction]);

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

  const actionTypes: {id: TrackpadActionConfig['type']; label: string; icon: typeof Play}[] = [
    {id: 'media', label: 'Medien', icon: Play},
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
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.03] p-1 dark:bg-white/[0.04]">
              {(['leftEdge', 'rightEdge', 'topTrigger'] as ZoneId[]).map((id) => {
                const item = config.zones[id];
                const active = selectedZone === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectZone(id)}
                    className={`rounded-lg px-2 py-2 text-[12px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {id === 'leftEdge' ? 'Links' : id === 'rightEdge' ? 'Rechts' : 'Oben'}
                    {!item.enabled && <span className="ml-1 text-[var(--text-muted)]">· Aus</span>}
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
                  {selectedZone === 'topTrigger'
                    ? 'Aktion unter „Aktionen“ belegbar'
                    : (EDGE_ROLE_META[zone.role]?.description ?? 'Wähle eine Funktion aus.')}
                </p>
              </div>
              <MacSwitch
                checked={zone.enabled}
                onChange={(next) => onUpdateZone(selectedZone, {enabled: next})}
                label={`${zone.label} aktivieren`}
              />
            </div>

            {selectedZone !== 'topTrigger' ? (
              <div className="space-y-4">
                {/* Freie Funktionsauswahl für diese Randzone */}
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

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-[var(--text-secondary)]">Randzonenbreite</span>
                    <span className="font-mono font-medium text-[var(--text-primary)]">
                      {zone.edgeWidthPercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={22}
                    step={1}
                    value={zone.edgeWidthPercent}
                    disabled={!zone.enabled}
                    onChange={(e) =>
                      onUpdateZone(selectedZone, {edgeWidthPercent: Number(e.target.value)})
                    }
                    className="mac-range"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-[var(--text-secondary)]">Empfindlichkeit</span>
                    <span className="font-mono font-medium text-[var(--text-primary)]">
                      {zone.sensitivity.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.4}
                    step={0.1}
                    value={zone.sensitivity}
                    disabled={!zone.enabled}
                    onChange={(e) =>
                      onUpdateZone(selectedZone, {sensitivity: Number(e.target.value)})
                    }
                    className="mac-range"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-[var(--text-secondary)]">Totzone gegen Fehleingaben</span>
                    <span className="font-mono font-medium text-[var(--text-primary)]">
                      {zone.deadzonePercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={14}
                    step={1}
                    value={zone.deadzonePercent}
                    disabled={!zone.enabled}
                    onChange={(e) =>
                      onUpdateZone(selectedZone, {deadzonePercent: Number(e.target.value)})
                    }
                    className="mac-range"
                  />
                </div>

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

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-[var(--text-secondary)]">Zonenhöhe oben</span>
                    <span className="font-mono font-medium text-[var(--text-primary)]">
                      {zone.zoneHeightPercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={26}
                    step={1}
                    value={zone.zoneHeightPercent}
                    disabled={!zone.enabled}
                    onChange={(e) =>
                      onUpdateZone('topTrigger', {zoneHeightPercent: Number(e.target.value)})
                    }
                    className="mac-range"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-[var(--text-secondary)]">Zonenbreite (zentriert)</span>
                    <span className="font-mono font-medium text-[var(--text-primary)]">
                      {zone.horizontalSpanPercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={80}
                    step={2}
                    value={zone.horizontalSpanPercent}
                    disabled={!zone.enabled}
                    onChange={(e) =>
                      onUpdateZone('topTrigger', {horizontalSpanPercent: Number(e.target.value)})
                    }
                    className="mac-range"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onTabChange('actions')}
                  className="w-full rounded-xl border border-[var(--border-hairline)] px-4 py-2 text-[12px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)] whitespace-nowrap"
                >
                  Aktion für oben auswählen →
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() =>
                  onPreviewOverlay(
                    selectedZone === 'topTrigger'
                      ? 'action'
                      : zone.role === 'brightness'
                        ? 'brightness'
                        : 'volume'
                  )
                }
                className="w-full rounded-xl border border-[var(--border-strong)] px-4 py-2 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06] whitespace-nowrap"
              >
                Overlay für diese Zone testen
              </button>
            </div>
          </>
        )}

        {activeTab === 'actions' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Belegung der oberen Zone
              </h3>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Die Ränder stellst du direkt unter „Zonen“ frei auf Lautstärke, Helligkeit, Zoom oder Medien-Skip ein.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {actionTypes.map(({id, label, icon: Icon}) => {
                const active = config.topAction.type === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setRecordingHotkey(false);
                      if (id === 'media') onSetTopAction({type: 'media', command: 'playPause'});
                      if (id === 'shortcut')
                        onSetTopAction({
                          type: 'shortcut',
                          mode: 'appleShortcut',
                          shortcutName: 'Fokus starten',
                          scriptPath: '~/Scripts/toggle.sh',
                        });
                      if (id === 'hotkey')
                        onSetTopAction({
                          type: 'hotkey',
                          keyLabel: 'Leertaste',
                          keyCode: 49,
                          modifiers: {command: true, shift: false, option: false, control: false},
                        });
                      if (id === 'screenshot')
                        onSetTopAction({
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
              {config.topAction.type === 'media' && (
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
                      onClick={() => onSetTopAction({type: 'media', command: item.id})}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-[13px] transition-colors ${
                        config.topAction.type === 'media' && config.topAction.command === item.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {config.topAction.type === 'shortcut' && (() => {
                const shortcutAction = config.topAction;
                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                      {(['appleShortcut', 'shellScript'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onSetTopAction({...shortcutAction, mode: m})}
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
                            onSetTopAction({...shortcutAction, shortcutName: e.target.value})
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
                            onSetTopAction({...shortcutAction, scriptPath: e.target.value})
                          }
                          placeholder="~/Scripts/mein-skript.sh"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-transparent px-3 py-2 font-mono text-[12px] text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                        />
                      </label>
                    )}
                  </div>
                );
              })()}

              {config.topAction.type === 'hotkey' && (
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
                        : formatHotkeyString(config.topAction)}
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
                        config.topAction.type === 'hotkey' &&
                        config.topAction.modifiers[mod.key];
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          onClick={() => {
                            if (config.topAction.type !== 'hotkey') return;
                            onSetTopAction({
                              ...config.topAction,
                              modifiers: {
                                ...config.topAction.modifiers,
                                [mod.key]: !config.topAction.modifiers[mod.key],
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

              {config.topAction.type === 'screenshot' && (() => {
                const shotAction = config.topAction;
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
                          onClick={() => onSetTopAction({...shotAction, mode: item.id})}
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
                            onSetTopAction({...shotAction, copyToClipboard: next})
                          }
                          label="Screenshot in Zwischenablage"
                        />
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => onPreviewOverlay('action')}
                className="w-full rounded-xl bg-[var(--accent)] px-4 py-2 text-[12px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap"
              >
                Aktuelle Aktion auslösen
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

            <div className={`space-y-3.5 ${!smart.enabled ? 'opacity-45 pointer-events-none' : ''}`}>
              <div>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)]">Mindest-Haltezeit</span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">
                    {smart.minHoldMs} ms
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={250}
                  step={5}
                  value={smart.minHoldMs}
                  onChange={(e) => onUpdateSmartDetection({minHoldMs: Number(e.target.value)})}
                  className="mac-range"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)]">Richtungs-Sperre (steil hoch/runter)</span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">
                    {smart.directionLockRatio.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={3.0}
                  step={0.05}
                  value={smart.directionLockRatio}
                  onChange={(e) =>
                    onUpdateSmartDetection({directionLockRatio: Number(e.target.value)})
                  }
                  className="mac-range"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)]">Schreib-Sperre nach Tastendruck</span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">
                    {smart.typingCooldownMs} ms
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={800}
                  step={25}
                  value={smart.typingCooldownMs}
                  onChange={(e) =>
                    onUpdateSmartDetection({typingCooldownMs: Number(e.target.value)})
                  }
                  className="mac-range"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)]">Max. Kontaktgröße (Handballen-Grenze)</span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">
                    {smart.maxFingerSize.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={24}
                  step={0.5}
                  value={smart.maxFingerSize}
                  onChange={(e) =>
                    onUpdateSmartDetection({maxFingerSize: Number(e.target.value)})
                  }
                  className="mac-range"
                />
              </div>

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
          </div>
        )}

        {activeTab === 'overlay' && (
          <div className="space-y-5">
            <div className="space-y-3">
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Milchglas-Overlay
              </h3>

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

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)]">Anzeigedauer</span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">
                    {(config.overlay.durationMs / 1000).toFixed(1)} s
                  </span>
                </div>
                <input
                  type="range"
                  min={600}
                  max={3000}
                  step={100}
                  value={config.overlay.durationMs}
                  onChange={(e) => onUpdateOverlay({durationMs: Number(e.target.value)})}
                  className="mac-range"
                />
              </div>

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

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)]">Rast-Intervall</span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">
                    alle {config.haptics.stepIntervalPercent}%
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={25}
                  step={5}
                  value={config.haptics.stepIntervalPercent}
                  disabled={!config.haptics.enabled}
                  onChange={(e) =>
                    onUpdateHaptics({stepIntervalPercent: Number(e.target.value)})
                  }
                  className="mac-range"
                />
              </div>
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
