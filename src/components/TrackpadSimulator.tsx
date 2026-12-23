import {useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import {CornerUpLeft, CornerUpRight, Crosshair, Search, SkipForward, Sun, Volume2, Zap} from 'lucide-react';
import {
  EDGE_ROLE_META,
  applyAccelerationCurve,
  formatActionSummary,
  type DetectionFeedback,
  type EdgeControlConfig,
  type EdgeRole,
  type SimulatedTouchKind,
  type TriggerSlotId,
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
  onTriggerSlot: (slot: TriggerSlotId, contactX: number, contactY: number) => void;
  onOpenCalibration: () => void;
  hapticPulse: {id: number; x: number; y: number} | null;
}

interface ActiveDrag {
  zone: ZoneId;
  phase: 'candidate' | 'engaged' | 'rejected';
  startX: number;
  startY: number;
  lastY: number;
  lastTime: number;
  startTime: number;
  shiftForce: boolean;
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
  onTriggerSlot,
  onOpenCalibration,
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
  const topLeftCorner = config.zones.topLeftCorner;
  const topRightCorner = config.zones.topRightCorner;

  const actionSummary = formatActionSummary(config.topAction);
  const secondarySummary = formatActionSummary(config.topSecondaryAction);
  const leftCornerSummary = formatActionSummary(config.topLeftAction);
  const rightCornerSummary = formatActionSummary(config.topRightAction);
  const smart = config.smartDetection;

  const resolveZone = (nx: number, ny: number): ZoneId | null => {
    // Obere Ecken zuerst prüfen, damit sie nicht von den Randzonen überdeckt werden.
    if (
      topLeftCorner.enabled &&
      nx <= topLeftCorner.edgeWidthPercent / 100 &&
      ny <= topLeftCorner.zoneHeightPercent / 100
    ) {
      return 'topLeftCorner';
    }
    if (
      topRightCorner.enabled &&
      nx >= 1 - topRightCorner.edgeWidthPercent / 100 &&
      ny <= topRightCorner.zoneHeightPercent / 100
    ) {
      return 'topRightCorner';
    }

    const topEnd = topZone.zoneHeightPercent / 100;
    const halfSpan = topZone.horizontalSpanPercent / 200;
    if (topZone.enabled && ny <= topEnd && Math.abs(nx - 0.5) <= halfSpan) {
      return 'topTrigger';
    }

    const leftEnd = leftZone.edgeWidthPercent / 100;
    const rightStart = 1 - rightZone.edgeWidthPercent / 100;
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

    if (smart.enabled) {
      if (smart.multiTouchLock && touchKind === 'twoFinger') {
        dragRef.current = {
          zone: hit,
          phase: 'rejected',
          startX: coords.nx,
          startY: coords.ny,
          lastY: coords.ny,
          lastTime: now,
          startTime: now,
          shiftForce: false,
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
          lastTime: now,
          startTime: now,
          shiftForce: false,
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
          lastTime: now,
          startTime: now,
          shiftForce: false,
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
      lastTime: now,
      startTime: now,
      shiftForce: e.shiftKey,
    };

    if (hit === 'topTrigger') {
      const wantsForce =
        config.topSecondaryEnabled && (touchKind === 'forceClick' || e.shiftKey);
      setDetection({
        phase: 'candidate',
        reason: wantsForce
          ? `Force Click erkannt → ${secondarySummary.title}`
          : 'Prüfe Tap / Force Click…',
      });
    } else if (hit === 'topLeftCorner' || hit === 'topRightCorner') {
      setDetection({
        phase: 'candidate',
        reason:
          hit === 'topLeftCorner'
            ? `Ecke links · ${leftCornerSummary.title}`
            : `Ecke rechts · ${rightCornerSummary.title}`,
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

    const now = performance.now();
    const dtSec = Math.max(0.008, (now - drag.lastTime) / 1000);
    const deltaY = drag.lastY - coords.ny; // Nach oben ziehen = positiv
    drag.lastY = coords.ny;
    drag.lastTime = now;

    if (drag.zone === 'leftEdge' || drag.zone === 'rightEdge') {
      const zoneCfg = drag.zone === 'leftEdge' ? leftZone : rightZone;
      const totalDX = Math.abs(coords.nx - drag.startX);
      const totalDY = Math.abs(coords.ny - drag.startY);
      const deadzone = zoneCfg.deadzonePercent / 100;
      const edgeWidth = zoneCfg.edgeWidthPercent / 100;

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

      if (drag.phase === 'candidate') {
        const holdMs = now - drag.startTime;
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
        const speedPerSec = Math.abs(deltaY) / dtSec;
        const curvedDelta = applyAccelerationCurve(signed, speedPerSec, smart.accelerationCurve);
        const percentDelta = curvedDelta * 115 * zoneCfg.sensitivity;
        if (Math.abs(percentDelta) > 0.03) {
          onEdgeSwipe(drag.zone, percentDelta, coords.nx * 100, coords.ny * 100);
        }
      }
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const coords = getNormalizedCoords(e);

    if (drag && config.enabled && drag.phase !== 'rejected') {
      const durationMs = performance.now() - drag.startTime;
      const travel = coords
        ? Math.hypot(coords.nx - drag.startX, coords.ny - drag.startY)
        : 0;
      const minTap = smart.enabled ? smart.minTapMs : 0;
      const maxTap = smart.enabled ? smart.maxTapMs : 450;

      if (drag.zone === 'topTrigger') {
        const isForce =
          config.topSecondaryEnabled &&
          (touchKind === 'forceClick' || drag.shiftForce || (durationMs >= 420 && travel < 0.055));

        if (isForce && coords) {
          onTriggerSlot('topSecondaryAction', coords.nx * 100, coords.ny * 100);
          setDetection({
            phase: 'engaged',
            reason: `Force Click · ${secondarySummary.title}`,
          });
        } else if (durationMs < minTap) {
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
          onTriggerSlot('topTrigger', coords.nx * 100, coords.ny * 100);
          setDetection({phase: 'engaged', reason: `Ausgelöst · ${actionSummary.title}`});
        }
      } else if (drag.zone === 'topLeftCorner' || drag.zone === 'topRightCorner') {
        const cornerCfg = drag.zone === 'topLeftCorner' ? topLeftCorner : topRightCorner;
        const summary = drag.zone === 'topLeftCorner' ? leftCornerSummary : rightCornerSummary;
        if (durationMs < minTap) {
          setDetection({
            phase: 'rejected',
            reason: `Verworfen: zu kurz (${Math.round(durationMs)} ms)`,
          });
        } else if (durationMs > maxTap && cornerCfg.triggerMode === 'tap') {
          setDetection({
            phase: 'rejected',
            reason: `Verworfen: Finger lag zu lange auf (${Math.round(durationMs)} ms)`,
          });
        } else if (travel >= 0.055) {
          setDetection({phase: 'rejected', reason: 'Verworfen: zu viel Bewegung in der Ecke'});
        } else if (coords) {
          onTriggerSlot(drag.zone, coords.nx * 100, coords.ny * 100);
          setDetection({phase: 'engaged', reason: `Ausgelöst · ${summary.title}`});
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
    {id: 'forceClick', label: 'Force Click'},
    {id: 'palm', label: 'Handballen'},
    {id: 'twoFinger', label: '2 Finger'},
    {id: 'typing', label: 'Tippen'},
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
                <p className="mt-1 max-w-[340px] text-[12px] text-[var(--text-muted)]">
                  Ziehe langsam oder zügig am Rand, tippe in die oberen Ecken oder halte oben für Force Click (auch mit Shift).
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
            className={`pointer-events-none absolute bottom-[6%] top-[19%] left-0 rounded-r-xl transition-all duration-150 flex flex-col items-center justify-center ${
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
            className={`pointer-events-none absolute bottom-[6%] top-[19%] right-0 rounded-l-xl transition-all duration-150 flex flex-col items-center justify-center ${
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

          {/* Obere Ecke links */}
          <div
            aria-hidden="true"
            style={{
              width: `${topLeftCorner.edgeWidthPercent}%`,
              height: `${topLeftCorner.zoneHeightPercent}%`,
            }}
            className={`pointer-events-none absolute top-0 left-0 rounded-br-xl transition-all duration-150 flex items-center justify-center px-1 ${
              !topLeftCorner.enabled || !config.enabled
                ? 'opacity-0'
                : activeZone === 'topLeftCorner'
                  ? 'bg-[var(--accent)]/22 ring-1 ring-inset ring-[var(--accent)]/55 opacity-100'
                  : hoverZone === 'topLeftCorner' || selectedZone === 'topLeftCorner'
                    ? 'bg-[var(--accent)]/12 ring-1 ring-inset ring-[var(--accent)]/35 opacity-100'
                    : showGuides
                      ? 'bg-[var(--accent)]/[0.06] opacity-100'
                      : 'opacity-0'
            }`}
          >
            <CornerUpLeft className="h-3.5 w-3.5 text-[var(--accent)]" />
          </div>

          {/* Obere Ecke rechts */}
          <div
            aria-hidden="true"
            style={{
              width: `${topRightCorner.edgeWidthPercent}%`,
              height: `${topRightCorner.zoneHeightPercent}%`,
            }}
            className={`pointer-events-none absolute top-0 right-0 rounded-bl-xl transition-all duration-150 flex items-center justify-center px-1 ${
              !topRightCorner.enabled || !config.enabled
                ? 'opacity-0'
                : activeZone === 'topRightCorner'
                  ? 'bg-[var(--accent)]/22 ring-1 ring-inset ring-[var(--accent)]/55 opacity-100'
                  : hoverZone === 'topRightCorner' || selectedZone === 'topRightCorner'
                    ? 'bg-[var(--accent)]/12 ring-1 ring-inset ring-[var(--accent)]/35 opacity-100'
                    : showGuides
                      ? 'bg-[var(--accent)]/[0.06] opacity-100'
                      : 'opacity-0'
            }`}
          >
            <CornerUpRight className="h-3.5 w-3.5 text-[var(--accent)]" />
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
              {touchKind === 'forceClick' && config.topSecondaryEnabled
                ? `Force: ${secondarySummary.title}`
                : actionSummary.title}
            </span>
          </div>

          {/* Simulierter Kontaktpunkt */}
          {cursor && (
            <>
              <span
                aria-hidden="true"
                style={{left: `${cursor.x}%`, top: `${cursor.y}%`}}
                className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 transition-transform duration-75 ${
                  touchKind === 'palm'
                    ? 'h-14 w-10 rotate-12 bg-amber-500/35'
                    : touchKind === 'forceClick'
                      ? 'h-5 w-5 bg-[var(--accent)]/75 ring-4 ring-[var(--accent)]/25'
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

      {/* Ruhige Live-Diagnose, Kalibrierung & Test-Kontakt-Wahl */}
      <div className="flex flex-col gap-2.5 px-1">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <span className={statusColorClass}>{detection.reason}</span>

          <button
            type="button"
            onClick={onOpenCalibration}
            className="inline-flex items-center gap-1.5 font-medium text-[var(--accent)] hover:underline underline-offset-4 whitespace-nowrap"
          >
            <Crosshair className="h-3.5 w-3.5" />
            Kalibrieren
          </button>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-black/[0.04] p-0.5 dark:bg-white/[0.05] self-start">
          {testModes.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setTouchKind(mode.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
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
