import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {FolderArchive, Moon, Sun} from 'lucide-react';
import {CalibrationWizard} from './components/CalibrationWizard';
import {ConfiguratorPanel, type ConfigTab} from './components/ConfiguratorPanel';
import {MacMenuBarStage, type MediaPlaybackState} from './components/MacMenuBarStage';
import {SwiftExportPanel} from './components/SwiftExportPanel';
import {TrackpadSimulator} from './components/TrackpadSimulator';
import {generateSwiftProject} from './generators/swiftProject';
import {useEdgeConfig} from './hooks/useEdgeConfig';
import {
  formatActionSummary,
  type OverlayPayload,
  type TrackpadActionConfig,
  type TriggerSlotId,
  type WindowSnapMode,
  type ZoneId,
} from './types/config';
import {downloadSwiftProjectZip} from './utils/exportZip';

const DEMO_TRACKS: ReadonlyArray<{title: string; artist: string}> = [
  {title: 'Morgenlicht über Berlin', artist: 'Lukas Brenner'},
  {title: 'Klavier im Regen', artist: 'Nordic Sketch'},
  {title: 'Späte Autobahn', artist: 'Klangwerk 04'},
];

export default function App() {
  const {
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
  } = useEdgeConfig();

  const [prefersDark, setPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setPrefersDark(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  const isDarkResolved =
    config.appearance === 'dark' || (config.appearance === 'system' && prefersDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkResolved);
  }, [isDarkResolved]);

  const [volume, setVolume] = useState(58);
  const [muted, setMuted] = useState(false);
  const [brightness, setBrightness] = useState(82);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [media, setMedia] = useState<MediaPlaybackState>({
    playing: true,
    trackIndex: 0,
    title: DEMO_TRACKS[0].title,
    artist: DEMO_TRACKS[0].artist,
  });
  const [selectedZone, setSelectedZone] = useState<ZoneId>('rightEdge');
  const [activeTab, setActiveTab] = useState<ConfigTab>('zones');
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [snappedWindow, setSnappedWindow] = useState<WindowSnapMode | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);

  const [overlayPayload, setOverlayPayload] = useState<OverlayPayload | null>(null);
  const [overlayVisible, setOverlayVisible] = useState(false);
  const [hapticPulse, setHapticPulse] = useState<{id: number; x: number; y: number} | null>(null);
  const [exportingHeader, setExportingHeader] = useState(false);

  const dismissTimerRef = useRef<number | null>(null);
  const shutterTimerRef = useRef<number | null>(null);
  const pulseCounterRef = useRef(0);
  const skipAccumulatorRef = useRef(0);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const brightnessRef = useRef(brightness);
  const zoomRef = useRef(zoomLevel);
  const mediaRef = useRef(media);
  const lastDetentRef = useRef<{volume: number; brightness: number; zoom: number}>({
    volume: -1,
    brightness: -1,
    zoom: -1,
  });

  volumeRef.current = volume;
  mutedRef.current = muted;
  brightnessRef.current = brightness;
  zoomRef.current = zoomLevel;
  mediaRef.current = media;

  const swiftFiles = useMemo(() => generateSwiftProject(config), [config]);

  const showOverlay = useCallback(
    (payload: OverlayPayload) => {
      if (config.overlay.displayMode === 'hidden') {
        setOverlayVisible(false);
        return;
      }
      setOverlayPayload(payload);
      setOverlayVisible(true);
      if (dismissTimerRef.current) {
        window.clearTimeout(dismissTimerRef.current);
      }
      dismissTimerRef.current = window.setTimeout(() => {
        setOverlayVisible(false);
      }, config.overlay.durationMs);
    },
    [config.overlay.displayMode, config.overlay.durationMs]
  );

  useEffect(() => {
    if (config.overlay.displayMode === 'hidden') {
      setOverlayVisible(false);
    }
  }, [config.overlay.displayMode]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) window.clearTimeout(dismissTimerRef.current);
      if (shutterTimerRef.current) window.clearTimeout(shutterTimerRef.current);
    };
  }, []);

  const fireHapticPulse = useCallback(
    (x: number, y: number, strong = false) => {
      if (!config.haptics.enabled) return;
      pulseCounterRef.current += 1;
      setHapticPulse({id: pulseCounterRef.current, x, y});

      const ms = strong
        ? 28
        : config.haptics.intensity === 'light'
          ? 8
          : config.haptics.intensity === 'medium'
            ? 14
            : 22;
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(ms);
        }
      } catch {
        // Vibration kann in Desktop-Browsern oder iFrames blockiert sein
      }
    },
    [config.haptics.enabled, config.haptics.intensity]
  );

  const handleToggleMute = useCallback(
    (contactX = 92, contactY = 50) => {
      const nextMuted = !mutedRef.current;
      mutedRef.current = nextMuted;
      setMuted(nextMuted);
      fireHapticPulse(contactX, contactY);
      showOverlay({
        kind: 'volume',
        label: nextMuted ? 'Stumm' : 'Lautstärke',
        value: nextMuted ? 0 : volumeRef.current,
        iconKey: nextMuted
          ? 'volumeMute'
          : volumeRef.current < 45
            ? 'volumeLow'
            : 'volumeHigh',
        timestamp: Date.now(),
      });
    },
    [fireHapticPulse, showOverlay]
  );

  const handleMediaControl = useCallback(
    (command: 'playPause' | 'nextTrack' | 'previousTrack', contactX = 50, contactY = 8) => {
      const current = mediaRef.current;
      let next: MediaPlaybackState = current;
      let label = '';
      let detail = '';
      let iconKey: OverlayPayload['iconKey'] = 'playPause';

      if (command === 'playPause') {
        const playing = !current.playing;
        next = {...current, playing};
        label = playing ? 'Wiedergabe' : 'Pause';
        detail = current.title;
        iconKey = 'playPause';
      } else {
        const delta = command === 'nextTrack' ? 1 : -1;
        const idx = (current.trackIndex + delta + DEMO_TRACKS.length) % DEMO_TRACKS.length;
        const track = DEMO_TRACKS[idx];
        next = {
          playing: true,
          trackIndex: idx,
          title: track.title,
          artist: track.artist,
        };
        label = command === 'nextTrack' ? 'Nächster Titel' : 'Vorheriger Titel';
        detail = `${track.title} · ${track.artist}`;
        iconKey = command === 'nextTrack' ? 'nextTrack' : 'previousTrack';
      }

      mediaRef.current = next;
      setMedia(next);
      fireHapticPulse(contactX, contactY);
      showOverlay({
        kind: 'action',
        label,
        detail,
        iconKey,
        timestamp: Date.now(),
      });
    },
    [fireHapticPulse, showOverlay]
  );

  const handleSnapWindow = useCallback((mode: WindowSnapMode | null) => {
    setSnappedWindow((prev) => (mode !== null && prev === mode ? null : mode));
  }, []);

  const triggerShutterFlash = useCallback(() => {
    setShutterFlash(true);
    if (shutterTimerRef.current) window.clearTimeout(shutterTimerRef.current);
    shutterTimerRef.current = window.setTimeout(() => {
      setShutterFlash(false);
    }, 220);
  }, []);

  const handleEdgeSwipe = useCallback(
    (zoneId: 'leftEdge' | 'rightEdge', deltaPercent: number, contactX: number, contactY: number) => {
      const role = config.zones[zoneId].role;
      const step = Math.max(1, config.haptics.stepIntervalPercent);

      if (role === 'volume') {
        const next = Math.max(0, Math.min(100, volumeRef.current + deltaPercent));
        volumeRef.current = next;
        setVolume(next);
        const nextMuted = next <= 0.5;
        if (mutedRef.current !== nextMuted) {
          mutedRef.current = nextMuted;
          setMuted(nextMuted);
        }
        const bucket = Math.floor(Math.round(next) / step);
        if (lastDetentRef.current.volume !== bucket) {
          lastDetentRef.current.volume = bucket;
          fireHapticPulse(contactX, contactY);
        }
        showOverlay({
          kind: 'volume',
          label: nextMuted ? 'Stumm' : 'Lautstärke',
          value: next,
          iconKey: nextMuted ? 'volumeMute' : next < 45 ? 'volumeLow' : 'volumeHigh',
          timestamp: Date.now(),
        });
      } else if (role === 'brightness') {
        const next = Math.max(10, Math.min(100, brightnessRef.current + deltaPercent));
        brightnessRef.current = next;
        setBrightness(next);
        const bucket = Math.floor(Math.round(next) / step);
        if (lastDetentRef.current.brightness !== bucket) {
          lastDetentRef.current.brightness = bucket;
          fireHapticPulse(contactX, contactY);
        }
        showOverlay({
          kind: 'brightness',
          label: 'Helligkeit',
          value: next,
          iconKey: 'brightness',
          timestamp: Date.now(),
        });
      } else if (role === 'zoom') {
        const next = Math.max(50, Math.min(200, zoomRef.current + deltaPercent * 0.8));
        zoomRef.current = next;
        setZoomLevel(next);
        const bucket = Math.floor(Math.round(next) / 10);
        if (lastDetentRef.current.zoom !== bucket) {
          lastDetentRef.current.zoom = bucket;
          fireHapticPulse(contactX, contactY);
        }
        showOverlay({
          kind: 'zoom',
          label: 'Zoom',
          value: ((next - 50) / 150) * 100,
          detail: `${Math.round(next)}%`,
          iconKey: 'zoom',
          timestamp: Date.now(),
        });
      } else if (role === 'mediaSkip') {
        skipAccumulatorRef.current += deltaPercent;
        if (Math.abs(skipAccumulatorRef.current) >= 18) {
          const forward = skipAccumulatorRef.current > 0;
          skipAccumulatorRef.current = 0;
          handleMediaControl(forward ? 'nextTrack' : 'previousTrack', contactX, contactY);
        }
      }
    },
    [config.haptics.stepIntervalPercent, config.zones, fireHapticPulse, handleMediaControl, showOverlay]
  );

  const handleTriggerSlot = useCallback(
    (slot: TriggerSlotId, contactX = 50, contactY = 8) => {
      const action: TrackpadActionConfig =
        slot === 'topTrigger'
          ? config.topAction
          : slot === 'topSecondaryAction'
            ? config.topSecondaryAction
            : slot === 'topLeftCorner'
              ? config.topLeftAction
              : config.topRightAction;

      if (action.type === 'media') {
        if (action.command === 'mute') {
          handleToggleMute(contactX, contactY);
        } else {
          handleMediaControl(action.command, contactX, contactY);
        }
        return;
      }

      const info = formatActionSummary(action);
      fireHapticPulse(contactX, contactY, slot === 'topSecondaryAction');

      if (action.type === 'windowSnap') {
        handleSnapWindow(action.mode);
      } else if (action.type === 'screenshot') {
        triggerShutterFlash();
      }

      showOverlay({
        kind: 'action',
        label: info.title,
        detail: info.detail,
        iconKey: info.iconKey,
        timestamp: Date.now(),
      });
    },
    [
      config.topAction,
      config.topLeftAction,
      config.topRightAction,
      config.topSecondaryAction,
      fireHapticPulse,
      handleMediaControl,
      handleSnapWindow,
      handleToggleMute,
      showOverlay,
      triggerShutterFlash,
    ]
  );

  const handlePreviewOverlay = useCallback(
    (kind: 'volume' | 'brightness' | 'action', slot?: TriggerSlotId) => {
      if (kind === 'volume') {
        fireHapticPulse(92, 50);
        showOverlay({
          kind: 'volume',
          label: mutedRef.current ? 'Stumm' : 'Lautstärke',
          value: mutedRef.current ? 0 : volumeRef.current,
          iconKey: mutedRef.current
            ? 'volumeMute'
            : volumeRef.current < 45
              ? 'volumeLow'
              : 'volumeHigh',
          timestamp: Date.now(),
        });
      } else if (kind === 'brightness') {
        fireHapticPulse(8, 50);
        showOverlay({
          kind: 'brightness',
          label: 'Helligkeit',
          value: brightnessRef.current,
          iconKey: 'brightness',
          timestamp: Date.now(),
        });
      } else {
        handleTriggerSlot(slot ?? 'topTrigger');
      }
    },
    [fireHapticPulse, handleTriggerSlot, showOverlay]
  );

  const scrollToSection = (id: string, tab?: ConfigTab) => {
    if (tab) setActiveTab(tab);
    document.getElementById(id)?.scrollIntoView({behavior: 'smooth', block: 'start'});
  };

  const handleHeaderExport = async () => {
    setExportingHeader(true);
    try {
      await downloadSwiftProjectZip(swiftFiles, config);
    } catch (err) {
      console.error('Export fehlgeschlagen:', err);
    } finally {
      setExportingHeader(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Einzeilige Kopfzeile */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <a
            href="#simulator"
            className="font-display text-[17px] font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            EdgeControl
          </a>

          <nav className="hidden md:flex items-center gap-6 text-[13px] font-medium text-[var(--text-secondary)]">
            <a
              href="#simulator"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Simulator
            </a>
            <button
              type="button"
              onClick={() => scrollToSection('konfigurator', 'zones')}
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Zonen
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('konfigurator', 'detection')}
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Erkennung
            </button>
            <a
              href="#swift-export"
              className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Swift-Export
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAppearance(isDarkResolved ? 'light' : 'dark')}
              aria-label={isDarkResolved ? 'Helles Design aktivieren' : 'Dunkles Design aktivieren'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-black/[0.04] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.06]"
            >
              {isDarkResolved ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleHeaderExport}
              disabled={exportingHeader}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-[12px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <FolderArchive className="h-3.5 w-3.5" />
              {exportingHeader ? 'Exportiere…' : 'Swift-ZIP laden'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] space-y-16 px-4 pb-20 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <section id="simulator" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <h1 className="font-display text-[clamp(1.75rem,3vw,2.4rem)] font-semibold leading-[1.12] tracking-tight text-[var(--text-primary)] [text-wrap:balance]">
                Trackpad-Ränder &amp; Ecken frei steuern
              </h1>
              <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-secondary)]">
                Teste Gesten, Medien, Zoom und Fenster-Snapping direkt live und lade anschließend dein fertiges macOS-Projekt herunter.
              </p>
            </div>
            <p className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
              macOS 14+ · Apple Silicon
            </p>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(350px,0.88fr)]">
            <div className="space-y-5">
              <MacMenuBarStage
                config={config}
                isDarkResolved={isDarkResolved}
                brightness={brightness}
                volume={volume}
                muted={muted}
                zoomLevel={zoomLevel}
                media={media}
                shutterFlash={shutterFlash}
                overlayPayload={overlayPayload}
                overlayVisible={overlayVisible}
                popoverOpen={popoverOpen}
                setPopoverOpen={setPopoverOpen}
                onToggleGlobal={(next) => {
                  setEnabled(next);
                  if (!next) setOverlayVisible(false);
                }}
                onToggleZone={(id, next) => updateZone(id, {enabled: next})}
                onToggleMute={() => handleToggleMute()}
                onMediaControl={(cmd) => handleMediaControl(cmd)}
                onSnapWindow={handleSnapWindow}
                onOpenSettingsSection={() => scrollToSection('konfigurator', 'zones')}
                onTestTopAction={() => handleTriggerSlot('topTrigger')}
                onSelectZone={(zone) => {
                  setSelectedZone(zone);
                  setActiveTab('zones');
                }}
                snappedWindow={snappedWindow}
              />

              <TrackpadSimulator
                config={config}
                selectedZone={selectedZone}
                onSelectZone={setSelectedZone}
                volume={volume}
                brightness={brightness}
                zoomLevel={zoomLevel}
                onEdgeSwipe={handleEdgeSwipe}
                onTriggerSlot={handleTriggerSlot}
                onOpenCalibration={() => setCalibrationOpen(true)}
                hapticPulse={hapticPulse}
              />
            </div>

            <div id="konfigurator" className="scroll-mt-24 lg:sticky lg:top-22">
              <ConfiguratorPanel
                config={config}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                selectedZone={selectedZone}
                onSelectZone={setSelectedZone}
                onUpdateZone={updateZone}
                onCopyEdgeGeometry={copyEdgeGeometryToOpposite}
                onSetSlotAction={setSlotAction}
                onSetTopSecondaryEnabled={setTopSecondaryEnabled}
                onUpdateSmartDetection={updateSmartDetection}
                onApplySmartPreset={applySmartPreset}
                onUpdateOverlay={updateOverlay}
                onUpdateHaptics={updateHaptics}
                onUpdateSystem={updateSystem}
                onSetAppearance={setAppearance}
                onResetConfig={resetConfig}
                onImportJson={importConfigJson}
                onPreviewOverlay={handlePreviewOverlay}
                onOpenCalibration={() => setCalibrationOpen(true)}
              />
            </div>
          </div>
        </section>

        <SwiftExportPanel config={config} />
      </main>

      <footer className="border-t border-[var(--border-hairline)]">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-2 px-4 py-6 text-[12px] text-[var(--text-muted)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <span>EdgeControl · Modulares Trackpad-Utility für MacBook Air M5</span>
          <span>Alle Einstellungen bleiben lokal in deinem Browser gespeichert</span>
        </div>
      </footer>

      <CalibrationWizard
        open={calibrationOpen}
        config={config}
        onClose={() => setCalibrationOpen(false)}
        onApply={(result) => {
          applyCalibrationResult(result);
          showOverlay({
            kind: 'action',
            label: 'Kalibrierung übernommen',
            detail: `Ränder ${result.leftWidth}% / ${result.rightWidth}% · ${result.minHoldMs} ms`,
            iconKey: 'shortcut',
            timestamp: Date.now(),
          });
        }}
      />
    </div>
  );
}
