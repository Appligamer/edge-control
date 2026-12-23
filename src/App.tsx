import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {FolderArchive} from 'lucide-react';
import {CalibrationWizard} from './components/CalibrationWizard';
import {ConfiguratorPanel, type ConfigTab} from './components/ConfiguratorPanel';
import {MacMenuBarStage} from './components/MacMenuBarStage';
import {SwiftExportPanel} from './components/SwiftExportPanel';
import {TrackpadSimulator} from './components/TrackpadSimulator';
import {generateSwiftProject} from './generators/swiftProject';
import {useEdgeConfig} from './hooks/useEdgeConfig';
import {
  formatActionSummary,
  type ActionLogEntry,
  type OverlayPayload,
  type TrackpadActionConfig,
  type TriggerSlotId,
  type WindowSnapMode,
  type ZoneId,
} from './types/config';
import {downloadSwiftProjectZip} from './utils/exportZip';

function timeNow(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(
    d.getSeconds()
  ).padStart(2, '0')}`;
}

function slotLabel(slot: TriggerSlotId): string {
  switch (slot) {
    case 'topTrigger':
      return 'Obere Zone';
    case 'topSecondaryAction':
      return 'Obere Zone (Force)';
    case 'topLeftCorner':
      return 'Ecke oben links';
    case 'topRightCorner':
      return 'Ecke oben rechts';
  }
}

export default function App() {
  const {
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
  const [brightness, setBrightness] = useState(82);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [selectedZone, setSelectedZone] = useState<ZoneId>('rightEdge');
  const [activeTab, setActiveTab] = useState<ConfigTab>('zones');
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [snappedWindow, setSnappedWindow] = useState<WindowSnapMode | null>(null);

  const [overlayPayload, setOverlayPayload] = useState<OverlayPayload | null>(null);
  const [overlayVisible, setOverlayVisible] = useState(false);
  const [hapticPulse, setHapticPulse] = useState<{id: number; x: number; y: number} | null>(null);
  const [recentLogs, setRecentLogs] = useState<ActionLogEntry[]>([]);
  const [exportingHeader, setExportingHeader] = useState(false);

  const dismissTimerRef = useRef<number | null>(null);
  const snapTimerRef = useRef<number | null>(null);
  const pulseCounterRef = useRef(0);
  const skipAccumulatorRef = useRef(0);
  const lastDetentRef = useRef<{volume: number; brightness: number; zoom: number}>({
    volume: -1,
    brightness: -1,
    zoom: -1,
  });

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
      if (dismissTimerRef.current) {
        window.clearTimeout(dismissTimerRef.current);
      }
      if (snapTimerRef.current) {
        window.clearTimeout(snapTimerRef.current);
      }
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
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    },
    [config.haptics.enabled, config.haptics.intensity]
  );

  const appendLog = useCallback((zoneLabel: string, summary: string) => {
    setRecentLogs((prev) => [
      {id: `${Date.now()}-${Math.random()}`, zoneLabel, summary, time: timeNow()},
      ...prev.slice(0, 4),
    ]);
  }, []);

  const handleEdgeSwipe = useCallback(
    (zoneId: 'leftEdge' | 'rightEdge', deltaPercent: number, contactX: number, contactY: number) => {
      const role = config.zones[zoneId].role;
      const step = Math.max(1, config.haptics.stepIntervalPercent);

      if (role === 'volume') {
        setVolume((prev) => {
          const next = Math.max(0, Math.min(100, prev + deltaPercent));
          const bucket = Math.floor(Math.round(next) / step);
          if (lastDetentRef.current.volume !== bucket) {
            lastDetentRef.current.volume = bucket;
            fireHapticPulse(contactX, contactY);
          }
          showOverlay({
            kind: 'volume',
            label: 'Lautstärke',
            value: next,
            iconKey: next <= 1 ? 'volumeMute' : next < 45 ? 'volumeLow' : 'volumeHigh',
            timestamp: Date.now(),
          });
          return next;
        });
      } else if (role === 'brightness') {
        setBrightness((prev) => {
          const next = Math.max(10, Math.min(100, prev + deltaPercent));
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
          return next;
        });
      } else if (role === 'zoom') {
        setZoomLevel((prev) => {
          const next = Math.max(50, Math.min(200, prev + deltaPercent * 0.8));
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
          return next;
        });
      } else if (role === 'mediaSkip') {
        skipAccumulatorRef.current += deltaPercent;
        if (Math.abs(skipAccumulatorRef.current) >= 18) {
          const forward = skipAccumulatorRef.current > 0;
          skipAccumulatorRef.current = 0;
          fireHapticPulse(contactX, contactY);
          const title = forward ? 'Nächster Titel' : 'Vorheriger Titel';
          showOverlay({
            kind: 'action',
            label: title,
            detail: 'Medien-Wischen',
            iconKey: forward ? 'nextTrack' : 'previousTrack',
            timestamp: Date.now(),
          });
          appendLog(config.zones[zoneId].label, title);
        }
      }
    },
    [appendLog, config.haptics.stepIntervalPercent, config.zones, fireHapticPulse, showOverlay]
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

      const info = formatActionSummary(action);
      fireHapticPulse(contactX, contactY, slot === 'topSecondaryAction');

      if (action.type === 'windowSnap') {
        setSnappedWindow(action.mode);
        if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = window.setTimeout(() => {
          setSnappedWindow(null);
        }, 3200);
      }

      showOverlay({
        kind: 'action',
        label: info.title,
        detail: info.detail,
        iconKey: info.iconKey,
        timestamp: Date.now(),
      });
      appendLog(slotLabel(slot), info.title);
    },
    [
      appendLog,
      config.topAction,
      config.topLeftAction,
      config.topRightAction,
      config.topSecondaryAction,
      fireHapticPulse,
      showOverlay,
    ]
  );

  const handlePreviewOverlay = useCallback(
    (kind: 'volume' | 'brightness' | 'action', slot?: TriggerSlotId) => {
      if (kind === 'volume') {
        fireHapticPulse(92, 50);
        showOverlay({
          kind: 'volume',
          label: 'Lautstärke',
          value: volume,
          iconKey: volume <= 1 ? 'volumeMute' : volume < 45 ? 'volumeLow' : 'volumeHigh',
          timestamp: Date.now(),
        });
      } else if (kind === 'brightness') {
        fireHapticPulse(8, 50);
        showOverlay({
          kind: 'brightness',
          label: 'Helligkeit',
          value: brightness,
          iconKey: 'brightness',
          timestamp: Date.now(),
        });
      } else {
        handleTriggerSlot(slot ?? 'topTrigger');
      }
    },
    [brightness, fireHapticPulse, handleTriggerSlot, showOverlay, volume]
  );

  const scrollToSection = (id: string, tab?: ConfigTab) => {
    if (tab) setActiveTab(tab);
    document.getElementById(id)?.scrollIntoView({behavior: 'smooth', block: 'start'});
  };

  const handleHeaderExport = async () => {
    setExportingHeader(true);
    try {
      await downloadSwiftProjectZip(swiftFiles, config);
    } finally {
      setExportingHeader(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Einzeilige Kopfzeile */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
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
      </header>

      <main className="mx-auto max-w-[1280px] space-y-16 px-4 pb-20 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <section id="simulator" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <h1 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-semibold leading-[1.12] tracking-tight text-[var(--text-primary)] [text-wrap:balance]">
                Trackpad-Ränder, Ecken &amp; Force Click frei steuern
              </h1>
              <p className="mt-2.5 text-[14px] sm:text-[15px] leading-relaxed text-[var(--text-secondary)]">
                Belege Ränder, obere Ecken und Force Click individuell, kalibriere deinen Greifbereich per Assistent und steuere Fenster oder Medien mit adaptiver Geschwindigkeitskurve — direkt vor dem Export auf dein MacBook Air M5.
              </p>
            </div>
            <p className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
              macOS 14+ · Apple Silicon · ca. 18–35 MB RAM
            </p>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(350px,0.88fr)]">
            <div className="space-y-5">
              <MacMenuBarStage
                config={config}
                isDarkResolved={isDarkResolved}
                brightness={brightness}
                volume={volume}
                zoomLevel={zoomLevel}
                overlayPayload={overlayPayload}
                overlayVisible={overlayVisible}
                popoverOpen={popoverOpen}
                setPopoverOpen={setPopoverOpen}
                onToggleGlobal={(next) => {
                  setEnabled(next);
                  if (!next) setOverlayVisible(false);
                }}
                onToggleZone={(id, next) => updateZone(id, {enabled: next})}
                onOpenSettingsSection={() => scrollToSection('konfigurator', 'zones')}
                onTestTopAction={() => handleTriggerSlot('topTrigger')}
                recentLogs={recentLogs}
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
          appendLog('Kalibrierung', `Ränder ${result.leftWidth}% / ${result.rightWidth}% · ${result.minHoldMs} ms`);
        }}
      />
    </div>
  );
}
