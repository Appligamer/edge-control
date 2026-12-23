import {useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import {CornerUpLeft, CornerUpRight, Crosshair, Lock, Search, SkipForward, Sun, Volume2, Zap} from 'lucide-react';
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
  const lastTriggerRef = useRef<number>(-1000);
  const lastEdgeRef = useRef<{zone: 'leftEdge' | 'rightEdge'; releasedAt: number} | null>(null);
  const lockTimerRef = useRef<number | null>(null);

  const [touchKind, setTouchKind] = useState<SimulatedTouchKind>('finger');
  const [activeZone, setActiveZone] = useState<ZoneId | null>(null);
  const [hoverZone, setHoverZone] = useState<ZoneId | null>(null);
  const [lockedEdge, setLockedEdge] = useState<'leftEdge' | 'rightEdge' | null>(null);
  const [cursor, setCursor] = useState<{x: number; y: number} | null>(null);
  const [isHovering, setIsHovering] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [detection, setDetection] = useState<DetectionFeedback>({
    phase: 'idle',
    reason: 'Bereit — ziehe am Rand oder tippe oben',
  });

  useEffect(() => {
    const onKeyDown = () => {
      lastKeyTimestampRef.current = performance.now();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
    };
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

  // Verhindert optische und logische Überlappungen zwischen Ecken und oberer Mitte.
  const leftClearPct = topLeftCorner.enabled ? topLeftCorner.edgeWidthPercent : 0;
  const rightClearPct = topRightCorner.enabled ? topRightCorner.edgeWidthPercent : 0;
  const maxSafeSpanPct = Math.max(16, (50 - Math.max(leftClearPct, rightClearPct)) * 2);
  const effectiveTopSpanPct = Math.min(topZone.horizontalSpanPercent, maxSafeSpanPct);

  const leftTopMin = topLeftCorner.enabled ? topLeftCorner.zoneHeightPercent + 2 : 6;
  const leftAvail = Math.max(20, 94 - leftTopMin);
  const leftHeightPct = Math.min(leftAvail, leftZone.zoneHeightPercent);
  const leftEdgeTopPct = leftTopMin + (leftAvail - leftHeightPct) / 2;
  const leftEdgeBottomPct = 100 - (leftEdgeTopPct + leftHeightPct);

  const rightTopMin = topRightCorner.enabled ? topRightCorner.zoneHeightPercent + 2 : 6;
  const rightAvail = Math.max(20, 94 - rightTopMin);
  const rightHeightPct = Math.min(rightAvail, rightZone.zoneHeightPercent);
  const rightEdgeTopPct = rightTopMin + (rightAvail - rightHeightPct) / 2;
  const rightEdgeBottomPct = 100 - (rightEdgeTopPct + rightHeightPct);

  const resolveZone = (nx: number, ny: number): ZoneId | null => {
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
    const halfSpan = effectiveTopSpanPct / 200;
    if (topZone.enabled && ny <= topEnd && Math.abs(nx - 0.5) <= halfSpan) {
      return 'topTrigger';
    }

    const leftEnd = leftZone.edgeWidthPercent / 100;
    const rightStart = 1 - rightZone.edgeWidthPercent / 100;
    if (
      leftZone.enabled &&
      leftZone.role !== 'none' &&
      nx <= leftEnd &&
      ny >= leftEdgeTopPct / 100 &&
      ny <= (leftEdgeTopPct + leftHeightPct) / 100
    ) {
      return 'leftEdge';
    }
    if (
      rightZone.enabled &&
      rightZone.role !== 'none' &&
      nx >= rightStart &&
      ny >= rightEdgeTopPct / 100 &&
      ny <= (rightEdgeTopPct + rightHeightPct) / 100
    ) {
      return 'rightEdge';
    }
    return null;
  };

  const getNormalizedCoords = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return {nx, ny};
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const coords = getNormalizedCoords(e);
    if (!coords) return;
    setCursor({x: coords.nx * 100, y: coords.ny * 100});
    setHoldProgress(0);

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
      if (
        smart.edgeSwitchLock &&
        smart.oppositeEdgeCooldownMs > 0 &&
        (hit === 'leftEdge' || hit === 'rightEdge') &&
        lastEdgeRef.current &&
        lastEdgeRef.current.zone !== hit
      ) {
        const elapsed = now - lastEdgeRef.current.releasedAt;
        if (elapsed < smart.oppositeEdgeCooldownMs) {
          const remaining = Math.ceil(smart.oppositeEdgeCooldownMs - elapsed);
          const oppositeLabel = hit === 'rightEdge' ? 'Links' : 'Rechts';
          dragRef.current = {
            zone: hit,
            phase: 'rejected',
            startX: coords.nx,
            startY: coords.ny,
            lastY: coords.ny,
            lastTime: now,
            startTime: now,
            shiftForce: false,
            rejectReason: `Seitenwechsel-Sperre nach ${oppositeLabel} (${remaining} ms)`,
          };
          setDetection({
            phase: 'rejected',
            reason: `Blockiert: Seitenwechsel-Sperre nach ${oppositeLabel} (${remaining} ms)`,
          });
          return;
        }
      }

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
          rejectReason: 'Blockiert: 2-Finger-Scroll aktiv',
        };
        setDetection({phase: 'rejected', reason: 'Blockiert: 2-Finger-Scroll aktiv'});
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
          rejectReason: `Blockiert: Handballen (> ${smart.maxFingerSize.toFixed(1)})`,
        };
        setDetection({
          phase: 'rejected',
          reason: `Blockiert: Handballen (> ${smart.maxFingerSize.toFixed(1)})`,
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
          rejectReason: 'Blockiert: Schreib-Sperre aktiv',
        };
        setDetection({phase: 'rejected', reason: 'Blockiert: Schreib-Sperre aktiv'});
        return;
      }
    }

    if (hit === 'leftEdge' || hit === 'rightEdge') {
      const opp: 'leftEdge' | 'rightEdge' = hit === 'leftEdge' ? 'rightEdge' : 'leftEdge';
      if (smart.enabled && smart.edgeSwitchLock && smart.oppositeEdgeCooldownMs > 0) {
        setLockedEdge(opp);
        if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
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
          ? `Force Click → ${secondarySummary.title}`
          : `Tap → ${actionSummary.title}`,
      });
    } else if (hit === 'topLeftCorner' || hit === 'topRightCorner') {
      setDetection({
        phase: 'candidate',
        reason:
          hit === 'topLeftCorner'
            ? `Ecke links → ${leftCornerSummary.title}`
            : `Ecke rechts → ${rightCornerSummary.title}`,
      });
    } else if (initialPhase === 'candidate') {
      setDetection({
        phase: 'candidate',
        reason: 'Prüfe Haltezeit & Richtung…',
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
    const dtSec = Math.max(0.006, Math.min(0.12, (now - drag.lastTime) / 1000));
    const rawDeltaY = drag.lastY - coords.ny;
    const deltaY = Math.max(-0.08, Math.min(0.08, rawDeltaY));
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
        ((drag.zone === 'leftEdge' && coords.nx > edgeWidth * 1.55) ||
          (drag.zone === 'rightEdge' && coords.nx < 1 - edgeWidth * 1.55));

      if (driftedInward) {
        drag.phase = 'rejected';
        setHoldProgress(0);
        setDetection({phase: 'rejected', reason: 'Abgebrochen: Cursor-Drift nach innen'});
        return;
      }

      if (drag.phase === 'candidate') {
        const holdMs = now - drag.startTime;
        const ratio = totalDY / Math.max(totalDX, 0.001);
        const angleDeg = Math.round((Math.atan2(totalDY, totalDX) * 180) / Math.PI);
        const pct = smart.minHoldMs > 0 ? Math.min(1, holdMs / smart.minHoldMs) : 1;
        setHoldProgress(pct);

        if (totalDX > 0.045 && ratio < smart.directionLockRatio * 0.68) {
          drag.phase = 'rejected';
          setHoldProgress(0);
          setDetection({
            phase: 'rejected',
            reason: `Blockiert: zu flacher Winkel (${angleDeg}°)`,
            angleDeg,
          });
          return;
        }

        if (holdMs >= smart.minHoldMs && totalDY >= deadzone && ratio >= smart.directionLockRatio) {
          drag.phase = 'engaged';
          setHoldProgress(1);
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
    const now = performance.now();

    if (drag && config.enabled && drag.phase !== 'rejected') {
      const durationMs = now - drag.startTime;
      const travel = coords
        ? Math.hypot(coords.nx - drag.startX, coords.ny - drag.startY)
        : 0;
      const minTap = smart.enabled ? smart.minTapMs : 0;
      const maxTap = smart.enabled ? Math.max(smart.maxTapMs, 380) : 500;
      const canFire = now - lastTriggerRef.current > 240;

      if (drag.zone === 'topTrigger' && canFire) {
        const isForce =
          config.topSecondaryEnabled &&
          (touchKind === 'forceClick' || drag.shiftForce || (durationMs >= 420 && travel < 0.055));

        if (isForce && coords) {
          lastTriggerRef.current = now;
          onTriggerSlot('topSecondaryAction', coords.nx * 100, coords.ny * 100);
          setDetection({
            phase: 'engaged',
            reason: `Force Click · ${secondarySummary.title}`,
          });
        } else if (durationMs < minTap) {
          setDetection({
            phase: 'rejected',
            reason: `Blockiert: zu kurz (${Math.round(durationMs)} ms)`,
          });
        } else if (durationMs > maxTap && topZone.triggerMode === 'tap') {
          setDetection({
            phase: 'rejected',
            reason: `Blockiert: zu lange gehalten (${Math.round(durationMs)} ms)`,
          });
        } else if (travel >= 0.055) {
          setDetection({phase: 'rejected', reason: 'Blockiert: zu viel Bewegung'});
        } else if (coords) {
          lastTriggerRef.current = now;
          onTriggerSlot('topTrigger', coords.nx * 100, coords.ny * 100);
          setDetection({phase: 'engaged', reason: `Ausgelöst · ${actionSummary.title}`});
        }
      } else if ((drag.zone === 'topLeftCorner' || drag.zone === 'topRightCorner') && canFire) {
        const cornerCfg = drag.zone === 'topLeftCorner' ? topLeftCorner : topRightCorner;
        const summary = drag.zone === 'topLeftCorner' ? leftCornerSummary : rightCornerSummary;
        if (durationMs < minTap) {
          setDetection({
            phase: 'rejected',
            reason: `Blockiert: zu kurz (${Math.round(durationMs)} ms)`,
          });
        } else if (durationMs > maxTap && cornerCfg.triggerMode === 'tap') {
          setDetection({
            phase: 'rejected',
            reason: `Blockiert: zu lange gehalten (${Math.round(durationMs)} ms)`,
          });
        } else if (travel >= 0.055) {
          setDetection({phase: 'rejected', reason: 'Blockiert: zu viel Bewegung'});
        } else if (coords) {
          lastTriggerRef.current = now;
          onTriggerSlot(drag.zone, coords.nx * 100, coords.ny * 100);
          setDetection({phase: 'engaged', reason: `Ausgelöst · ${summary.title}`});
        }
      } else if (drag.phase === 'candidate') {
        setDetection({phase: 'rejected', reason: 'Blockiert: zu kurze Randberührung'});
      } else if (drag.phase === 'engaged') {
        setDetection({phase: 'idle', reason: 'Bereit'});
      }
    }

    if (drag && (drag.zone === 'leftEdge' || drag.zone === 'rightEdge')) {
      const wasActiveEdge =
        drag.phase === 'engaged' || (drag.phase !== 'rejected' && now - drag.startTime >= 50);
      if (wasActiveEdge && smart.enabled && smart.edgeSwitchLock && smart.oppositeEdgeCooldownMs > 0) {
        lastEdgeRef.current = {zone: drag.zone, releasedAt: now};
        const opp: 'leftEdge' | 'rightEdge' = drag.zone === 'leftEdge' ? 'rightEdge' : 'leftEdge';
        setLockedEdge(opp);
        if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
        lockTimerRef.current = window.setTimeout(() => {
          setLockedEdge(null);
        }, smart.oppositeEdgeCooldownMs);
      } else {
        setLockedEdge(null);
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
    setHoldProgress(0);
  };

  const handleDoubleClick = (e: ReactPointerEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>) => {
    if (!config.enabled) return;
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const hit = resolveZone(nx, ny);
    if (hit === 'topTrigger' || hit === 'topLeftCorner' || hit === 'topRightCorner') {
      onTriggerSlot(hit, nx * 100, ny * 100);
    }
  };

  const showGuides = config.system.showZoneGuidesOnHover || isHovering || activeZone !== null;
  const topLeftPercent = (100 - effectiveTopSpanPct) / 2;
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
          onDoubleClick={handleDoubleClick}
          className={`relative mx-auto aspect-[16/9.6] max-w-[680px] touch-none select-none overflow-hidden rounded-[18px] border border-black/10 bg-[#f7f8fa] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_8px_rgba(15,23,42,0.06)] transition-opacity duration-200 dark:border-white/10 dark:bg-[#11141a] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_4px_14px_rgba(0,0,0,0.4)] ${
            config.enabled ? 'cursor-crosshair' : 'cursor-not-allowed opacity-60'
          }`}
        >
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            {config.enabled ? (
              <>
                <p className="font-display text-[14px] font-semibold tracking-tight text-[var(--text-primary)]/75">
                  Interaktives Trackpad
                </p>
                <p className="mt-1 max-w-[320px] text-[12px] text-[var(--text-muted)]">
                  Ziehe am Rand nach oben/unten, tippe in die Ecken oder halte oben für Force Click.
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
            style={{
              width: `${leftZone.edgeWidthPercent}%`,
              top: `${leftEdgeTopPct}%`,
              bottom: `${leftEdgeBottomPct}%`,
            }}
            className={`pointer-events-none absolute left-0 rounded-r-xl transition-all duration-150 flex flex-col items-center justify-center ${
              !leftZone.enabled || leftZone.role === 'none' || !config.enabled
                ? 'opacity-0'
                : lockedEdge === 'leftEdge'
                  ? 'bg-black/[0.03] ring-1 ring-inset ring-dashed ring-slate-400/60 dark:bg-white/[0.04] dark:ring-white/25 opacity-100'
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
            {lockedEdge === 'leftEdge' ? (
              <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            ) : (
              <>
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
              </>
            )}
          </div>

          {/* Rechte Randzone */}
          <div
            aria-hidden="true"
            style={{
              width: `${rightZone.edgeWidthPercent}%`,
              top: `${rightEdgeTopPct}%`,
              bottom: `${rightEdgeBottomPct}%`,
            }}
            className={`pointer-events-none absolute right-0 rounded-l-xl transition-all duration-150 flex flex-col items-center justify-center ${
              !rightZone.enabled || rightZone.role === 'none' || !config.enabled
                ? 'opacity-0'
                : lockedEdge === 'rightEdge'
                  ? 'bg-black/[0.03] ring-1 ring-inset ring-dashed ring-slate-400/60 dark:bg-white/[0.04] dark:ring-white/25 opacity-100'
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
            {lockedEdge === 'rightEdge' ? (
              <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            ) : (
              <>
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
              </>
            )}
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
              width: `${effectiveTopSpanPct}%`,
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

          {/* Simulierter Kontaktpunkt mit Live-Fortschrittsring */}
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
                        ? 'h-4 w-4 bg-[var(--accent)]/70 shadow-sm'
                        : activeZone && detection.phase === 'rejected'
                          ? 'h-4 w-4 bg-[var(--amber-accent)]/70'
                          : 'h-3.5 w-3.5 bg-slate-900/25 dark:bg-white/35'
                }`}
              />
              {activeZone && detection.phase === 'candidate' && holdProgress > 0 && (
                <span
                  aria-hidden="true"
                  style={{
                    left: `${cursor.x}%`,
                    top: `${cursor.y}%`,
                    transform: `translate(-50%, -50%) scale(${0.7 + holdProgress * 0.9})`,
                  }}
                  className="pointer-events-none absolute h-7 w-7 rounded-full border-2 border-[var(--accent)]/60"
                />
              )}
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

      {/* Ruhige Einzeilen-Diagnose + Test-Kontakt-Wahl */}
      <div className="flex flex-col gap-2.5 px-1 sm:flex-row sm:items-center sm:justify-between">
        <span className={`text-[12px] ${statusColorClass}`}>{detection.reason}</span>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div className="flex items-center gap-0.5 rounded-lg bg-black/[0.04] p-0.5 dark:bg-white/[0.05]">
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

          <button
            type="button"
            onClick={onOpenCalibration}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            <Crosshair className="h-3.5 w-3.5" />
            Kalibrieren
          </button>
        </div>
      </div>
    </div>
  );
}
