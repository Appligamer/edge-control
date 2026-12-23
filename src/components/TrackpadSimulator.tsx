import {useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import {Search, SkipForward, Sun, Volume2, Zap} from 'lucide-react';
import {
  EDGE_ROLE_META,
  formatActionSummary,
  type DetectionFeedback,
  type EdgeControlConfig,
  type EdgeRole,
  type SimulatedTouchKind,
  type ZoneId,
} from '../types/config';

interface TrackpadSimulatorProps {
  config: EdgeControlConfig;
  selectedZone: ZoneId;
  onSelectZone: (zone: ZoneId) => void;
  volume: number;
  brightness: number;
  zoomLevel: number;
  onEdgeSwipe: (
    zone: 'leftEdge' | 'rightEdge',
    deltaPercent: number,
    contactX: number,
    contactY: number
  ) => void;
  onTriggerTopAction: (contactX: number, contactY: number) => void;
  hapticPulse: {id: number; x: number; y: number} | null;
}

interface ActiveDrag {
  zone: ZoneId;
  phase: 'candidate' | 'engaged' | 'rejected';
  startX: number;
  startY: number;
  lastY: number;
  startTime: number;
  rejectReason?: string;
}

function renderEdgeIcon(role: EdgeRole, className: string) {
  switch (role) {
    case 'brightness':
      return <Sun className={className} />;
    case 'volume':
      return <Volume2 className={className} />;
    case 'zoom':
      return <Search className={className} />;
    case 'mediaSkip':
      return <SkipForward className={className} />;
    case 'none':
      return null;
  }
}

function edgeValueLabel(
  role: EdgeRole,
  volume: number,
  brightness: number,
  zoomLevel: number
): string {
  switch (role) {
    case 'volume':
      return `${Math.round(volume)}`;
    case 'brightness':
      return `${Math.round(brightness)}`;
    case 'zoom':
      return `${Math.round(zoomLevel)}%`;
    case 'mediaSkip':
      return 'Skip';
    case 'none':
      return '';
  }
}

export function TrackpadSimulator({
  config,
  selectedZone,
  onSelectZone,
  volume,
  brightness,
  zoomLevel,
  onEdgeSwipe,
  onTriggerTopAction,
  hapticPulse,
}: TrackpadSimulatorProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<ActiveDrag | null>(null);
  const lastKeyTimestampRef = useRef<number>(-10000);

  const [touchKind, setTouchKind] = useState<SimulatedTouchKind>('finger');
  const [activeZone, setActiveZone] = useState<ZoneId | null>(null);
  const [hoverZone, setHoverZone] = useState<ZoneId | null>(null);
  const [cursor, setCursor] = useState<{x: number; y: number} | null>(null);
  const [isHovering, setIsHovering] = useState(false);
  const [detection, setDetection] = useState<DetectionFeedback>({
    phase: 'idle',
    reason: 'Bereit',
  });

  useEffect(() => {
    const onKeyDown = () => {
      lastKeyTimestampRef.current = performance.now();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const leftZone = config.zones.leftEdge;
  const rightZone = config.zones.rightEdge;
  const topZone = config.zones.topTrigger;
  const actionSummary = formatActionSummary(config.topAction);
  const smart = config.smartDetection;

  const resolveZone = (nx: number, ny: number): ZoneId | null => {
    const leftEnd = leftZone.edgeWidthPercent / 100;
    const rightStart = 1 - rightZone.edgeWidthPercent / 100;
    const topEnd = topZone.zoneHeightPercent / 100;
    const halfSpan = topZone.horizontalSpanPercent / 200;

    if (topZone.enabled && ny <= topEnd && Math.abs(nx - 0.5) <= halfSpan) {
      return 'topTrigger';
    }
    if (leftZone.enabled && leftZone.role !== 'none' && nx <= leftEnd && ny >= 0.06 && ny <= 0.94) {
      return 'leftEdge';
    }
    if (
      rightZone.enabled &&
      rightZone.role !== 'none' &&
      nx >= rightStart &&
      ny >= 0.06 &&
      ny <= 0.94
    ) {
      return 'rightEdge';
    }
    return null;
  };

  const getNormalizedCoords = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return {nx, ny};
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const coords = getNormalizedCoords(e);
    if (!coords) return;
    setCursor({x: coords.nx * 100, y: coords.ny * 100});

    if (!config.enabled) return;

    const hit = resolveZone(coords.nx, coords.ny);
    if (!hit) {
      setDetection({phase: 'idle', reason: 'Mitte · normaler Mauszeiger'});
      return;
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Einige Touch-/Synthetic-Events unterstützen kein Pointer-Capture
    }
    onSelectZone(hit);
    setActiveZone(hit);

    const now = performance.now();
    const realTyping =
      smart.typingCooldownMs > 0 && now - lastKeyTimestampRef.current < smart.typingCooldownMs;

    // Ebene 1–3: Sofort-Filter
    if (smart.enabled) {
      if (smart.multiTouchLock && touchKind === 'twoFinger') {
        dragRef.current = {
          zone: hit,
          phase: 'rejected',
          startX: coords.nx,
          startY: coords.ny,
          lastY: coords.ny,
          startTime: now,
          rejectReason: 'Verworfen: 2-Finger-Scroll/Zoom aktiv',
        };
        setDetection({phase: 'rejected', reason: 'Verworfen: 2-Finger-Scroll/Zoom aktiv'});
        return;
      }

      if (smart.palmRejection && touchKind === 'palm' && 21 > smart.maxFingerSize) {
        dragRef.current = {
          zone: hit,
          phase: 'rejected',
          startX: coords.nx,
          startY: coords.ny,
          lastY: coords.ny,
          startTime: now,
          rejectReason: `Verworfen: Handballen (${21} > ${smart.maxFingerSize.toFixed(1)})`,
        };
        setDetection({
          phase: 'rejected',
          reason: `Verworfen: Handballen (Größe > ${smart.maxFingerSize.toFixed(1)})`,
        });
        return;
      }

      if (smart.typingCooldownMs > 0 && (touchKind === 'typing' || realTyping)) {
        dragRef.current = {
          zone: hit,
          phase: 'rejected',
          startX: coords.nx,
          startY: coords.ny,
          lastY: coords.ny,
          startTime: now,
          rejectReason: 'Verworfen: Schreib-Sperre nach Tastendruck',
        };
        setDetection({phase: 'rejected', reason: 'Verworfen: Schreib-Sperre nach Tastendruck'});
        return;
      }
    }

    const initialPhase = smart.enabled ? 'candidate' : 'engaged';
    dragRef.current = {
      zone: hit,
      phase: initialPhase,
      startX: coords.nx,
      startY: coords.ny,
      lastY: coords.ny,
      startTime: now,
    };

    if (hit === 'topTrigger') {
      setDetection({
        phase: 'candidate',
        reason: 'Prüfe Tap / Klick…',
      });
    } else if (initialPhase === 'candidate') {
      setDetection({
        phase: 'candidate',
        reason: 'Prüfe Absicht (Haltezeit & Winkel)…',
      });
    } else {
      const role = hit === 'leftEdge' ? leftZone.role : rightZone.role;
      setDetection({
        phase: 'engaged',
        reason: `Aktiv · ${EDGE_ROLE_META[role]?.shortLabel ?? role}`,
      });
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const coords = getNormalizedCoords(e);
    if (!coords) return;
    setCursor({x: coords.nx * 100, y: coords.ny * 100});

    const drag = dragRef.current;
    if (!drag || !config.enabled) {
      setHoverZone(config.enabled ? resolveZone(coords.nx, coords.ny) : null);
      return;
    }

    if (drag.phase === 'rejected') return;

    const deltaY = drag.lastY - coords.ny; // Nach oben ziehen = positiv
    drag.lastY = coords.ny;

    if (drag.zone === 'leftEdge' || drag.zone === 'rightEdge') {
      const zoneCfg = drag.zone === 'leftEdge' ? leftZone : rightZone;
      const totalDX = Math.abs(coords.nx - drag.startX);
      const totalDY = Math.abs(coords.ny - drag.startY);
      const deadzone = zoneCfg.deadzonePercent / 100;
      const edgeWidth = zoneCfg.edgeWidthPercent / 100;

      // Ebene 4: Cursor-Drift Richtung Mitte
      const driftedInward =
        smart.enabled &&
        smart.cursorDriftCancel &&
        ((drag.zone === 'leftEdge' && coords.nx > edgeWidth * 1.45) ||
          (drag.zone === 'rightEdge' && coords.nx < 1 - edgeWidth * 1.45));

      if (driftedInward) {
        drag.phase = 'rejected';
        drag.rejectReason = 'Verworfen: Cursor-Drift nach innen';
        setDetection({phase: 'rejected', reason: 'Verworfen: Cursor-Drift nach innen'});
        return;
      }

      // Ebene 5: Haltezeit + Deadzone + vertikale Richtungs-Sperre
      if (drag.phase === 'candidate') {
        const holdMs = performance.now() - drag.startTime;
        const ratio = totalDY / Math.max(totalDX, 0.0005);
        const angleDeg = Math.round((Math.atan2(totalDY, totalDX) * 180) / Math.PI);

        if (totalDX > 0.025 && ratio < smart.directionLockRatio * 0.72) {
          drag.phase = 'rejected';
          drag.rejectReason = `Verworfen: zu flacher Winkel (${angleDeg}°)`;
          setDetection({
            phase: 'rejected',
            reason: `Verworfen: zu flacher Winkel (${angleDeg}°)`,
            angleDeg,
          });
          return;
        }

        if (holdMs >= smart.minHoldMs && totalDY >= deadzone && ratio >= smart.directionLockRatio) {
          drag.phase = 'engaged';
          setDetection({
            phase: 'engaged',
            reason: `Aktiv · ${EDGE_ROLE_META[zoneCfg.role]?.shortLabel ?? zoneCfg.role}`,
            angleDeg,
          });
        } else {
          setDetection({
            phase: 'candidate',
            reason: `Prüfe (${Math.min(Math.round(holdMs), smart.minHoldMs)}/${smart.minHoldMs} ms · ${angleDeg}°)`,
            angleDeg,
          });
          return;
        }
      }

      if (drag.phase === 'engaged') {
        const signed = zoneCfg.invertDirection ? -deltaY : deltaY;
        const percentDelta = signed * 115 * zoneCfg.sensitivity;
        if (Math.abs(percentDelta) > 0.05) {
          onEdgeSwipe(drag.zone, percentDelta, coords.nx * 100, coords.ny * 100);
        }
      }
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const coords = getNormalizedCoords(e);

    if (drag && config.enabled) {
      if (drag.zone === 'topTrigger' && drag.phase !== 'rejected') {
        const durationMs = performance.now() - drag.startTime;
        const travel = coords
          ? Math.hypot(coords.nx - drag.startX, coords.ny - drag.startY)
          : 0;
        const minTap = smart.enabled ? smart.minTapMs : 0;
        const maxTap = smart.enabled ? smart.maxTapMs : 450;

        if (durationMs < minTap) {
          setDetection({
            phase: 'rejected',
            reason: `Verworfen: zu kurz (${Math.round(durationMs)} ms)`,
          });
        } else if (durationMs > maxTap && topZone.triggerMode === 'tap') {
          setDetection({
            phase: 'rejected',
            reason: `Verworfen: Finger lag zu lange auf (${Math.round(durationMs)} ms)`,
          });
        } else if (travel >= 0.05) {
          setDetection({phase: 'rejected', reason: 'Verworfen: zu viel Bewegung beim Tippen'});
        } else if (coords) {
          onTriggerTopAction(coords.nx * 100, coords.ny * 100);
          setDetection({phase: 'engaged', reason: `Ausgelöst · ${actionSummary.title}`});
        }
      } else if (drag.phase === 'candidate') {
        setDetection({phase: 'rejected', reason: 'Verworfen: zu kurze Randberührung'});
      } else if (drag.phase === 'engaged') {
        setDetection({phase: 'idle', reason: 'Bereit'});
      }
    }

    if (drag) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignoriere fehlenden Pointer-Capture
      }
    }

    dragRef.current = null;
    setActiveZone(null);
  };

  const showGuides = config.system.showZoneGuidesOnHover || isHovering || activeZone !== null;
  const topLeftPercent = (100 - topZone.horizontalSpanPercent) / 2;
  const leftIsAmber = leftZone.role === 'brightness';
  const rightIsAmber = rightZone.role === 'brightness';

  const statusColorClass =
    detection.phase === 'engaged'
      ? 'text-[var(--accent)] font-medium'
      : detection.phase === 'rejected'
        ? 'text-[var(--amber-accent)] font-medium'
        : 'text-[var(--text-secondary)]';

  const testModes: {id: SimulatedTouchKind; label: string}[] = [
    {id: 'finger', label: 'Finger'},
    {id: 'palm', label: 'Handballen'},
    {id: 'twoFinger', label: '2 Finger'},
    {id: 'typing', label: 'Beim Tippen'},
  ];

  return (
    <div className="space-y-3">
      <div className="rounded-[24px] border border-[var(--border-hairline)] bg-[#e3e5e9] p-3.5 sm:p-5 dark:bg-[#1a1d24]">
        <div
          ref={padRef}
          onPointerEnter={() => setIsHovering(true)}
          onPointerLeave={() => {
            setIsHovering(false);
            setHoverZone(null);
            if (!dragRef.current) setCursor(null);
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative mx-auto aspect-[16/10] max-w-[660px] touch-none select-none overflow-hidden rounded-[18px] border border-black/10 bg-[#f7f8fa] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_8px_rgba(15,23,42,0.06)] transition-opacity duration-200 dark:border-white/10 dark:bg-[#11141a] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_4px_14px_rgba(0,0,0,0.4)] ${
            config.enabled ? 'cursor-crosshair' : 'cursor-not-allowed opacity-60'
          }`}
        >
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            {config.enabled ? (
              <>
                <p className="font-display text-[14px] sm:text-[15px] font-semibold tracking-tight text-[var(--text-primary)]/75">
                  Force-Touch-Trackpad testen
                </p>
                <p className="mt-1 max-w-[320px] text-[12px] text-[var(--text-muted)]">
                  Ziehe am Rand nach oben/unten oder teste unten Fehleingaben wie Handballen &amp; Cursor-Drift.
                </p>
              </>
            ) : (
              <>
                <p className="font-display text-[14px] font-semibold text-[var(--text-primary)]/70">
                  EdgeControl ist pausiert
                </p>
                <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                  Aktiviere den Modus oben in der Menüleiste
                </p>
              </>
            )}
          </div>

          {/* Linke Randzone */}
          <div
            aria-hidden="true"
            style={{width: `${leftZone.edgeWidthPercent}%`}}
            className={`pointer-events-none absolute inset-y-[6%] left-0 rounded-r-xl transition-all duration-150 flex flex-col items-center justify-center ${
              !leftZone.enabled || leftZone.role === 'none' || !config.enabled
                ? 'opacity-0'
                : activeZone === 'leftEdge'
                  ? leftIsAmber
                    ? 'bg-[var(--amber-accent)]/25 ring-1 ring-inset ring-[var(--amber-accent)]/55 opacity-100'
                    : 'bg-[var(--accent)]/25 ring-1 ring-inset ring-[var(--accent)]/55 opacity-100'
                  : hoverZone === 'leftEdge' || selectedZone === 'leftEdge'
                    ? leftIsAmber
                      ? 'bg-[var(--amber-accent)]/14 ring-1 ring-inset ring-[var(--amber-accent)]/35 opacity-100'
                      : 'bg-[var(--accent)]/14 ring-1 ring-inset ring-[var(--accent)]/35 opacity-100'
                    : showGuides
                      ? leftIsAmber
                        ? 'bg-[var(--amber-accent)]/[0.07] opacity-100'
                        : 'bg-[var(--accent)]/[0.07] opacity-100'
                      : 'opacity-0'
            }`}
          >
            {renderEdgeIcon(
              leftZone.role,
              `h-3.5 w-3.5 ${leftIsAmber ? 'text-[var(--amber-accent)]' : 'text-[var(--accent)]'}`
            )}
            <span
              className={`mt-1 font-mono text-[10px] font-medium ${
                leftIsAmber ? 'text-[var(--amber-accent)]' : 'text-[var(--accent)]'
              }`}
            >
              {edgeValueLabel(leftZone.role, volume, brightness, zoomLevel)}
            </span>
          </div>

          {/* Rechte Randzone */}
          <div
            aria-hidden="true"
            style={{width: `${rightZone.edgeWidthPercent}%`}}
            className={`pointer-events-none absolute inset-y-[6%] right-0 rounded-l-xl transition-all duration-150 flex flex-col items-center justify-center ${
              !rightZone.enabled || rightZone.role === 'none' || !config.enabled
                ? 'opacity-0'
                : activeZone === 'rightEdge'
                  ? rightIsAmber
                    ? 'bg-[var(--amber-accent)]/25 ring-1 ring-inset ring-[var(--amber-accent)]/55 opacity-100'
                    : 'bg-[var(--accent)]/25 ring-1 ring-inset ring-[var(--accent)]/55 opacity-100'
                  : hoverZone === 'rightEdge' || selectedZone === 'rightEdge'
                    ? rightIsAmber
                      ? 'bg-[var(--amber-accent)]/14 ring-1 ring-inset ring-[var(--amber-accent)]/35 opacity-100'
                      : 'bg-[var(--accent)]/14 ring-1 ring-inset ring-[var(--accent)]/35 opacity-100'
                    : showGuides
                      ? rightIsAmber
                        ? 'bg-[var(--amber-accent)]/[0.07] opacity-100'
                        : 'bg-[var(--accent)]/[0.07] opacity-100'
                      : 'opacity-0'
            }`}
          >
            {renderEdgeIcon(
              rightZone.role,
              `h-3.5 w-3.5 ${rightIsAmber ? 'text-[var(--amber-accent)]' : 'text-[var(--accent)]'}`
            )}
            <span
              className={`mt-1 font-mono text-[10px] font-medium ${
                rightIsAmber ? 'text-[var(--amber-accent)]' : 'text-[var(--accent)]'
              }`}
            >
              {edgeValueLabel(rightZone.role, volume, brightness, zoomLevel)}
            </span>
          </div>

          {/* Obere Trigger-Zone */}
          <div
            aria-hidden="true"
            style={{
              left: `${topLeftPercent}%`,
              width: `${topZone.horizontalSpanPercent}%`,
              height: `${topZone.zoneHeightPercent}%`,
            }}
            className={`pointer-events-none absolute top-0 rounded-b-xl transition-all duration-150 flex items-center justify-center gap-1.5 px-2 ${
              !topZone.enabled || !config.enabled
                ? 'opacity-0'
                : activeZone === 'topTrigger'
                  ? 'bg-slate-900/18 dark:bg-white/22 ring-1 ring-inset ring-slate-900/35 dark:ring-white/40 opacity-100'
                  : hoverZone === 'topTrigger' || selectedZone === 'topTrigger'
                    ? 'bg-slate-900/10 dark:bg-white/12 ring-1 ring-inset ring-slate-900/20 dark:ring-white/25 opacity-100'
                    : showGuides
                      ? 'bg-slate-900/[0.05] dark:bg-white/[0.06] opacity-100'
                      : 'opacity-0'
            }`}
          >
            <Zap className="h-3 w-3 shrink-0 text-[var(--text-primary)]/75" />
            <span className="truncate text-[10px] font-medium text-[var(--text-primary)]/80">
              {actionSummary.title}
            </span>
          </div>

          {/* Simulierter Kontaktpunkt (größer bei Handballen, doppelt bei 2 Finger) */}
          {cursor && (
            <>
              <span
                aria-hidden="true"
                style={{left: `${cursor.x}%`, top: `${cursor.y}%`}}
                className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 transition-transform duration-75 ${
                  touchKind === 'palm'
                    ? 'h-14 w-10 rotate-12 bg-amber-500/35'
                    : activeZone && detection.phase === 'engaged'
                      ? 'h-4 w-4 bg-[var(--accent)]/65 shadow-sm'
                      : activeZone && detection.phase === 'rejected'
                        ? 'h-4 w-4 bg-[var(--amber-accent)]/65'
                        : 'h-3.5 w-3.5 bg-slate-900/25 dark:bg-white/35'
                }`}
              />
              {touchKind === 'twoFinger' && (
                <span
                  aria-hidden="true"
                  style={{left: `${Math.min(96, cursor.x + 6)}%`, top: `${cursor.y}%`}}
                  className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 bg-slate-900/25 dark:bg-white/35"
                />
              )}
            </>
          )}

          {/* Haptischer Impuls */}
          {hapticPulse && (
            <span
              key={hapticPulse.id}
              aria-hidden="true"
              style={{left: `${hapticPulse.x}%`, top: `${hapticPulse.y}%`}}
              className="pointer-events-none animate-haptic-ripple absolute h-10 w-10 rounded-full border-2 border-[var(--accent)]"
            />
          )}
        </div>
      </div>

      {/* Ruhige Live-Diagnose & Test-Kontakt-Wahl */}
      <div className="flex flex-col gap-2.5 px-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px]">
          <span className={statusColorClass}>{detection.reason}</span>
          <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
          <button
            type="button"
            onClick={() => onSelectZone('leftEdge')}
            className={`transition-colors whitespace-nowrap ${
              selectedZone === 'leftEdge'
                ? 'font-semibold text-[var(--text-primary)] underline underline-offset-4'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Links: {EDGE_ROLE_META[leftZone.role]?.shortLabel ?? 'Aus'}
          </button>
          <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
          <button
            type="button"
            onClick={() => onSelectZone('rightEdge')}
            className={`transition-colors whitespace-nowrap ${
              selectedZone === 'rightEdge'
                ? 'font-semibold text-[var(--text-primary)] underline underline-offset-4'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Rechts: {EDGE_ROLE_META[rightZone.role]?.shortLabel ?? 'Aus'}
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-black/[0.04] p-0.5 dark:bg-white/[0.05] self-start sm:self-auto">
          {testModes.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setTouchKind(mode.id)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                touchKind === mode.id
                  ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
