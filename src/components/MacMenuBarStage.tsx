import {useEffect, useRef, useState} from 'react';
import {
  BatteryCharging,
  Power,
  Settings2,
  SlidersHorizontal,
  Wifi,
} from 'lucide-react';
import {
  ACCELERATION_META,
  EDGE_ROLE_META,
  formatActionSummary,
  type ActionLogEntry,
  type EdgeControlConfig,
  type OverlayPayload,
  type WindowSnapMode,
  type ZoneId,
} from '../types/config';
import {GlassOverlayHud} from './GlassOverlayHud';
import {MacSwitch} from './MacSwitch';

const LIGHT_WALLPAPER = '/src/assets/images/wallpaper_macos_light_1798053090297.jpg';
const DARK_WALLPAPER = '/src/assets/images/wallpaper_macos_dark_1798053090625.jpg';

interface MacMenuBarStageProps {
  config: EdgeControlConfig;
  isDarkResolved: boolean;
  brightness: number;
  volume: number;
  zoomLevel: number;
  overlayPayload: OverlayPayload | null;
  overlayVisible: boolean;
  popoverOpen: boolean;
  setPopoverOpen: (open: boolean) => void;
  onToggleGlobal: (enabled: boolean) => void;
  onToggleZone: (zoneId: ZoneId, enabled: boolean) => void;
  onOpenSettingsSection: () => void;
  onTestTopAction: () => void;
  recentLogs: ActionLogEntry[];
  snappedWindow: WindowSnapMode | null;
}

function formatMacClock(date: Date): string {
  const days = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
  const day = days[date.getDay()];
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${hh}:${mm}`;
}

export function MacMenuBarStage({
  config,
  isDarkResolved,
  brightness,
  volume,
  zoomLevel,
  overlayPayload,
  overlayVisible,
  popoverOpen,
  setPopoverOpen,
  onToggleGlobal,
  onToggleZone,
  onOpenSettingsSection,
  onTestTopAction,
  recentLogs,
  snappedWindow,
}: MacMenuBarStageProps) {
  const [clock, setClock] = useState(() => formatMacClock(new Date()));
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatMacClock(new Date())), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!popoverOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [popoverOpen, setPopoverOpen]);

  const brightnessFactor = 0.42 + (brightness / 100) * 0.58;
  const topActionSummary = formatActionSummary(config.topAction);
  const leftCornerSummary = formatActionSummary(config.topLeftAction);
  const rightCornerSummary = formatActionSummary(config.topRightAction);
  const leftMeta = EDGE_ROLE_META[config.zones.leftEdge.role] ?? EDGE_ROLE_META.brightness;
  const rightMeta = EDGE_ROLE_META[config.zones.rightEdge.role] ?? EDGE_ROLE_META.volume;
  const curveMeta = ACCELERATION_META[config.smartDetection.accelerationCurve] ?? ACCELERATION_META.adaptive;

  const windowRectClass =
    snappedWindow === 'leftHalf'
      ? 'left-3 top-11 bottom-3 right-[50.8%]'
      : snappedWindow === 'rightHalf'
        ? 'left-[50.8%] top-11 bottom-3 right-3'
        : snappedWindow === 'maximize'
          ? 'left-3 top-11 bottom-3 right-3'
          : snappedWindow === 'center'
            ? 'left-[18%] right-[18%] top-[19%] bottom-[14%]'
            : 'left-[22%] right-[22%] top-[22%] bottom-[17%]';

  return (
    <div className="relative w-full overflow-hidden rounded-[22px] border border-[var(--border-hairline)] shadow-[0_18px_48px_-24px_rgba(15,23,42,0.22)]">
      {/* Simulierte Bildschirmfläche mit dynamischer Helligkeit */}
      <div
        className="relative aspect-[16/7.4] min-h-[260px] w-full overflow-hidden bg-slate-200 dark:bg-slate-900"
        style={{
          filter: `brightness(${brightnessFactor.toFixed(3)})`,
          transition: 'filter 90ms linear',
        }}
      >
        <img
          src={isDarkResolved ? DARK_WALLPAPER : LIGHT_WALLPAPER}
          alt="Simulierter macOS-Schreibtisch für die Milchglas-Overlay-Vorschau"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center select-none"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/18 to-transparent dark:from-black/45"
        />

        {/* Simuliertes App-Fenster für die Live-Vorschau von Window-Snapping */}
        {snappedWindow && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute z-10 flex flex-col overflow-hidden rounded-xl border border-white/55 bg-white/58 shadow-lg backdrop-blur-xl transition-all duration-300 ease-out dark:border-white/15 dark:bg-[#161a24]/68 ${windowRectClass}`}
          >
            <div className="flex h-6 items-center gap-1.5 border-b border-black/[0.06] px-2.5 dark:border-white/[0.08]">
              <span className="h-2 w-2 rounded-full bg-black/20 dark:bg-white/25" />
              <span className="h-2 w-2 rounded-full bg-black/20 dark:bg-white/25" />
              <span className="h-2 w-2 rounded-full bg-black/20 dark:bg-white/25" />
              <span className="ml-2 text-[10px] font-medium text-slate-700 dark:text-white/75">
                {snappedWindow === 'leftHalf'
                  ? 'Linke Hälfte'
                  : snappedWindow === 'rightHalf'
                    ? 'Rechte Hälfte'
                    : snappedWindow === 'maximize'
                      ? 'Maximiert'
                      : 'Zentriert'}
              </span>
            </div>
            <div className="flex-1 p-3">
              <div className="h-2 w-1/3 rounded bg-black/10 dark:bg-white/15" />
              <div className="mt-2 h-2 w-2/3 rounded bg-black/[0.06] dark:bg-white/[0.08]" />
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-4 left-5 hidden sm:flex items-center gap-2 text-[12px] text-slate-900/75 dark:text-white/75">
          <span>Lautstärke</span>
          <span className="font-mono font-medium">{Math.round(volume)}%</span>
          <span aria-hidden="true">·</span>
          <span>Helligkeit</span>
          <span className="font-mono font-medium">{Math.round(brightness)}%</span>
          {zoomLevel !== 100 && (
            <>
              <span aria-hidden="true">·</span>
              <span>Zoom</span>
              <span className="font-mono font-medium">{Math.round(zoomLevel)}%</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>Oben: {topActionSummary.title}</span>
        </div>

        {recentLogs.length > 0 && config.overlay.position !== 'topRight' && (
          <div className="pointer-events-none absolute bottom-4 right-5 hidden md:block text-[11px] font-mono text-slate-900/65 dark:text-white/65">
            {recentLogs[0].summary} · {recentLogs[0].time}
          </div>
        )}
      </div>

      {/* Simulierte macOS-Menüleiste oben */}
      <div
        ref={popoverRef}
        className="absolute inset-x-0 top-0 z-20 flex h-8 items-center justify-between border-b border-black/[0.06] bg-white/65 px-3.5 text-[12px] font-medium text-slate-900 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#14171f]/65 dark:text-white/95"
      >
        <div className="flex items-center gap-3.5 whitespace-nowrap">
          <span className="font-semibold tracking-tight">Finder</span>
          <span className="hidden sm:inline text-slate-700 dark:text-white/70">Ablage</span>
          <span className="hidden sm:inline text-slate-700 dark:text-white/70">Bearbeiten</span>
          <span className="hidden md:inline text-slate-700 dark:text-white/70">Darstellung</span>
        </div>

        <div className="flex items-center gap-2.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => setPopoverOpen(!popoverOpen)}
            aria-expanded={popoverOpen}
            aria-label="EdgeControl-Menüleiste öffnen"
            className={`flex h-6 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              popoverOpen
                ? 'bg-[var(--accent)] text-white'
                : 'hover:bg-black/10 dark:hover:bg-white/15'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {config.enabled ? 'Aktiv' : 'Pausiert'}
            </span>
          </button>

          <Wifi className="hidden sm:block h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          <BatteryCharging className="hidden sm:block h-4 w-4 opacity-80" aria-hidden="true" />
          <span className="font-mono text-[11px] opacity-90">{clock}</span>
        </div>

        {popoverOpen && (
          <div className="mac-glass animate-overlay-in absolute right-3 top-9.5 z-40 w-[274px] rounded-2xl border border-white/65 p-3.5 text-[var(--text-primary)] dark:border-white/15">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
              <div>
                <p className="text-[13px] font-semibold leading-tight">EdgeControl</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {!config.enabled
                    ? 'Erkennung vorübergehend pausiert'
                    : config.overlay.displayMode === 'hidden'
                      ? 'Overlay unsichtbar · nur Haptik'
                      : `Aktiv · ${curveMeta.label}`}
                </p>
              </div>
              <MacSwitch
                checked={config.enabled}
                onChange={onToggleGlobal}
                label="EdgeControl global umschalten"
              />
            </div>

            <div className="space-y-2.5 py-3 border-b border-[var(--border-hairline)]">
              <div className="flex items-center justify-between">
                <div className="min-w-0 pr-2">
                  <p className="text-[12px] font-medium truncate">Linker Rand</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {leftMeta.label}
                  </p>
                </div>
                <MacSwitch
                  checked={config.zones.leftEdge.enabled}
                  disabled={!config.enabled || config.zones.leftEdge.role === 'none'}
                  onChange={(next) => onToggleZone('leftEdge', next)}
                  label="Linke Randzone umschalten"
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="min-w-0 pr-2">
                  <p className="text-[12px] font-medium truncate">Rechter Rand</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {rightMeta.label}
                  </p>
                </div>
                <MacSwitch
                  checked={config.zones.rightEdge.enabled}
                  disabled={!config.enabled || config.zones.rightEdge.role === 'none'}
                  onChange={(next) => onToggleZone('rightEdge', next)}
                  label="Rechte Randzone umschalten"
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="min-w-0 pr-2">
                  <p className="text-[12px] font-medium truncate">Obere Zone</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {topActionSummary.title}
                  </p>
                </div>
                <MacSwitch
                  checked={config.zones.topTrigger.enabled}
                  disabled={!config.enabled}
                  onChange={(next) => onToggleZone('topTrigger', next)}
                  label="Obere Trigger-Zone umschalten"
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="min-w-0 pr-2">
                  <p className="text-[12px] font-medium truncate">Ecke oben links</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {leftCornerSummary.title}
                  </p>
                </div>
                <MacSwitch
                  checked={config.zones.topLeftCorner.enabled}
                  disabled={!config.enabled}
                  onChange={(next) => onToggleZone('topLeftCorner', next)}
                  label="Linke obere Ecke umschalten"
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="min-w-0 pr-2">
                  <p className="text-[12px] font-medium truncate">Ecke oben rechts</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {rightCornerSummary.title}
                  </p>
                </div>
                <MacSwitch
                  checked={config.zones.topRightCorner.enabled}
                  disabled={!config.enabled}
                  onChange={(next) => onToggleZone('topRightCorner', next)}
                  label="Rechte obere Ecke umschalten"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2.5 text-[12px]">
              <button
                type="button"
                onClick={() => {
                  setPopoverOpen(false);
                  onOpenSettingsSection();
                }}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 font-medium text-[var(--text-primary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] whitespace-nowrap"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Einstellungen
              </button>

              <button
                type="button"
                onClick={() => {
                  onTestTopAction();
                  setPopoverOpen(false);
                }}
                disabled={!config.enabled || !config.zones.topTrigger.enabled}
                className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[var(--text-secondary)] hover:bg-black/[0.06] hover:text-[var(--text-primary)] disabled:opacity-40 dark:hover:bg-white/[0.08] whitespace-nowrap"
              >
                <Power className="h-3.5 w-3.5" />
                Testen
              </button>
            </div>
          </div>
        )}
      </div>

      <GlassOverlayHud
        payload={overlayPayload}
        visible={overlayVisible}
        settings={config.overlay}
      />
    </div>
  );
}
