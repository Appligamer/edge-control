import {useEffect, useRef, useState} from 'react';
import {
  BatteryCharging,
  Maximize2,
  Minimize2,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Power,
  Settings2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import {
  ACCELERATION_META,
  EDGE_ROLE_META,
  formatActionSummary,
  type EdgeControlConfig,
  type OverlayPayload,
  type WindowSnapMode,
  type ZoneId,
} from '../types/config';
import {GlassOverlayHud} from './GlassOverlayHud';
import {MacSwitch} from './MacSwitch';

import lightWallpaper from '../assets/images/wallpaper_macos_light_1798053090297.jpg';
import darkWallpaper from '../assets/images/wallpaper_macos_dark_1798053090625.jpg';

const LIGHT_WALLPAPER = lightWallpaper;
const DARK_WALLPAPER = darkWallpaper;

export interface MediaPlaybackState {
  playing: boolean;
  trackIndex: number;
  title: string;
  artist: string;
}

interface MacMenuBarStageProps {
  config: EdgeControlConfig;
  isDarkResolved: boolean;
  brightness: number;
  volume: number;
  muted: boolean;
  zoomLevel: number;
  media: MediaPlaybackState;
  shutterFlash: boolean;
  overlayPayload: OverlayPayload | null;
  overlayVisible: boolean;
  popoverOpen: boolean;
  setPopoverOpen: (open: boolean) => void;
  onToggleGlobal: (enabled: boolean) => void;
  onToggleZone: (zoneId: ZoneId, enabled: boolean) => void;
  onToggleMute: () => void;
  onMediaControl: (command: 'playPause' | 'nextTrack' | 'previousTrack') => void;
  onSnapWindow: (mode: WindowSnapMode | null) => void;
  onOpenSettingsSection: () => void;
  onTestTopAction: () => void;
  onSelectZone: (zone: ZoneId) => void;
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
  muted,
  zoomLevel,
  media,
  shutterFlash,
  overlayPayload,
  overlayVisible,
  popoverOpen,
  setPopoverOpen,
  onToggleGlobal,
  onToggleZone,
  onToggleMute,
  onMediaControl,
  onSnapWindow,
  onOpenSettingsSection,
  onTestTopAction,
  onSelectZone,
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

  const brightnessFactor = 0.44 + (brightness / 100) * 0.56;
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
          : 'left-[17%] right-[17%] top-[16%] bottom-[13%]';

  const zoomScale = Math.max(0.75, Math.min(1.22, zoomLevel / 100));

  const VolumeIcon = muted || volume <= 1 ? VolumeX : volume < 45 ? Volume1 : Volume2;

  return (
    <div className="relative w-full overflow-hidden rounded-[22px] border border-[var(--border-hairline)] shadow-[0_18px_48px_-26px_rgba(15,23,42,0.22)]">
      {/* Simulierte Bildschirmfläche mit dynamischer Helligkeit */}
      <div
        className="relative aspect-[16/8.2] min-h-[290px] w-full overflow-hidden bg-slate-200 dark:bg-slate-900"
        style={{
          filter: `brightness(${brightnessFactor.toFixed(3)})`,
          transition: 'filter 90ms linear',
        }}
      >
        <img
          src={isDarkResolved ? DARK_WALLPAPER : LIGHT_WALLPAPER}
          alt="Simulierter macOS-Schreibtisch"
          referrerPolicy="no-referrer"
          onClick={() => setPopoverOpen(false)}
          className="h-full w-full object-cover object-center select-none transition-transform duration-300 ease-out"
        />

        {/* Interaktives Beispiel-Fenster (reagiert auf Window-Snap, Zoom, Medien & Lautstärke) */}
        <div
          className={`absolute z-10 flex flex-col overflow-hidden rounded-2xl border border-white/60 bg-white/76 shadow-[0_18px_40px_-20px_rgba(15,23,42,0.38)] backdrop-blur-2xl transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] dark:border-white/14 dark:bg-[#141821]/78 ${windowRectClass}`}
        >
          {/* Fenster-Kopfzeile mit direkten Snap-Buttons */}
          <div className="flex h-8 shrink-0 items-center justify-between border-b border-black/[0.06] px-3 dark:border-white/[0.08]">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]/90" aria-hidden="true" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]/90" aria-hidden="true" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]/90" aria-hidden="true" />
              <span className="ml-2 text-[11px] font-medium text-slate-700 dark:text-white/75 truncate">
                Musik &amp; Arbeitsbereich
              </span>
            </div>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => onSnapWindow(snappedWindow === 'leftHalf' ? null : 'leftHalf')}
                aria-label="Fenster links ausrichten"
                title="Links"
                className={`rounded p-1 transition-colors ${
                  snappedWindow === 'leftHalf'
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-slate-600 hover:bg-black/[0.08] dark:text-white/65 dark:hover:bg-white/[0.12]'
                }`}
              >
                <PanelLeft className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onSnapWindow(snappedWindow === 'rightHalf' ? null : 'rightHalf')}
                aria-label="Fenster rechts ausrichten"
                title="Rechts"
                className={`rounded p-1 transition-colors ${
                  snappedWindow === 'rightHalf'
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-slate-600 hover:bg-black/[0.08] dark:text-white/65 dark:hover:bg-white/[0.12]'
                }`}
              >
                <PanelRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onSnapWindow(snappedWindow === 'maximize' ? null : 'maximize')}
                aria-label="Fenster maximieren"
                title="Ausfüllen"
                className={`rounded p-1 transition-colors ${
                  snappedWindow === 'maximize'
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-slate-600 hover:bg-black/[0.08] dark:text-white/65 dark:hover:bg-white/[0.12]'
                }`}
              >
                {snappedWindow === 'maximize' ? (
                  <Minimize2 className="h-3 w-3" />
                ) : (
                  <Maximize2 className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>

          {/* Fenster-Inhalt skaliert live mit der Zoom-Randgeste */}
          <div className="flex flex-1 flex-col justify-between overflow-hidden p-4">
            <div
              className="origin-top-left transition-transform duration-150"
              style={{transform: `scale(${zoomScale})`}}
            >
              <p className="text-[11px] font-medium text-slate-500 dark:text-white/50">
                {media.playing ? 'Läuft gerade' : 'Pausiert'}
              </p>
              <p className="mt-0.5 text-[16px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                {media.title}
              </p>
              <p className="text-[12px] text-slate-600 dark:text-white/65 truncate">
                {media.artist}
              </p>

              <div className="mt-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onMediaControl('previousTrack')}
                  aria-label="Vorheriger Titel"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-700 hover:bg-black/[0.07] dark:text-white/80 dark:hover:bg-white/[0.1]"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onMediaControl('playPause')}
                  aria-label={media.playing ? 'Pausieren' : 'Abspielen'}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-sm hover:bg-[var(--accent-hover)]"
                >
                  {media.playing ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onMediaControl('nextTrack')}
                  aria-label="Nächster Titel"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-700 hover:bg-black/[0.07] dark:text-white/80 dark:hover:bg-white/[0.1]"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Ruhige Direkt-Anzeige der Live-Systemwerte */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-black/[0.06] pt-2.5 text-[11px] text-slate-600 dark:border-white/[0.08] dark:text-white/65">
              <button
                type="button"
                onClick={() => onSelectZone('leftEdge')}
                className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
              >
                <Sun className="h-3 w-3 text-[var(--amber-accent)]" />
                <span className="font-mono">{Math.round(brightness)}%</span>
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
              >
                <VolumeIcon className="h-3 w-3 text-[var(--accent)]" />
                <span className="font-mono">{muted ? 'Aus' : `${Math.round(volume)}%`}</span>
              </button>
              {zoomLevel !== 100 && (
                <span className="font-mono text-slate-700 dark:text-white/80">
                  Zoom {Math.round(zoomLevel)}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Screenshot-Auslöser-Blitz */}
        {shutterFlash && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 bg-white/85 transition-opacity duration-200"
          />
        )}
      </div>

      {/* Simulierte macOS-Menüleiste oben */}
      <div
        ref={popoverRef}
        className="absolute inset-x-0 top-0 z-20 flex h-8 items-center justify-between border-b border-black/[0.06] bg-white/70 px-3.5 text-[12px] font-medium text-slate-900 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#14171f]/70 dark:text-white/95"
      >
        <div className="flex items-center gap-3.5 whitespace-nowrap">
          <span className="font-semibold tracking-tight">Finder</span>
          <span className="hidden sm:inline text-slate-700 dark:text-white/70">Ablage</span>
          <span className="hidden sm:inline text-slate-700 dark:text-white/70">Bearbeiten</span>
          <span className="hidden md:inline text-slate-700 dark:text-white/70">Darstellung</span>
        </div>

        <div className="flex items-center gap-2 whitespace-nowrap">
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

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Ton einschalten' : 'Stummschalten'}
            className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-black/10 dark:hover:bg-white/15"
          >
            <VolumeIcon className="h-3.5 w-3.5 opacity-85" />
          </button>

          <Wifi className="hidden sm:block h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          <BatteryCharging className="hidden sm:block h-4 w-4 opacity-80" aria-hidden="true" />
          <span className="font-mono text-[11px] opacity-90">{clock}</span>
        </div>

        {popoverOpen && (
          <div className="mac-glass animate-overlay-in absolute right-3 top-9.5 z-40 w-[278px] rounded-2xl border border-white/65 p-3.5 text-[var(--text-primary)] dark:border-white/15">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
              <div>
                <p className="text-[13px] font-semibold leading-tight">EdgeControl</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {!config.enabled
                    ? 'Erkennung pausiert'
                    : config.overlay.displayMode === 'hidden'
                      ? 'Unsichtbar · nur Haptik'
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
                  <p className="text-[11px] text-[var(--text-muted)] truncate">{leftMeta.label}</p>
                </div>
                <MacSwitch
                  checked={config.zones.leftEdge.enabled}
                  disabled={!config.enabled}
                  onChange={(next) => onToggleZone('leftEdge', next)}
                  label="Linke Randzone umschalten"
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="min-w-0 pr-2">
                  <p className="text-[12px] font-medium truncate">Rechter Rand</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">{rightMeta.label}</p>
                </div>
                <MacSwitch
                  checked={config.zones.rightEdge.enabled}
                  disabled={!config.enabled}
                  onChange={(next) => onToggleZone('rightEdge', next)}
                  label="Rechte Randzone umschalten"
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="min-w-0 pr-2">
                  <p className="text-[12px] font-medium truncate">Obere Zone</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">{topActionSummary.title}</p>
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
                  <p className="text-[11px] text-[var(--text-muted)] truncate">{leftCornerSummary.title}</p>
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
                  <p className="text-[11px] text-[var(--text-muted)] truncate">{rightCornerSummary.title}</p>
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
