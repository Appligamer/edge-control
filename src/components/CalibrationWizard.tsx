import {useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import {Check, RotateCcw, X} from 'lucide-react';
import type {EdgeControlConfig} from '../types/config';

export interface CalibrationResult {
  leftWidth: number;
  rightWidth: number;
  deadzonePercent: number;
  directionLockRatio: number;
  minHoldMs: number;
  topHeight: number;
}

interface CalibrationWizardProps {
  open: boolean;
  config: EdgeControlConfig;
  onClose: () => void;
  onApply: (result: CalibrationResult) => void;
}

type StepIndex = 0 | 1 | 2 | 3;

interface DragTracker {
  startX: number;
  startY: number;
  startTime: number;
  maxAbsDX: number;
  maxAbsDY: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function CalibrationWizard({open, config, onClose, onApply}: CalibrationWizardProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragTracker | null>(null);

  const [step, setStep] = useState<StepIndex>(0);
  const [cursor, setCursor] = useState<{x: number; y: number} | null>(null);
  const [trail, setTrail] = useState<Array<{x: number; y: number}>>([]);
  const [leftSamples, setLeftSamples] = useState<number[]>([]);
  const [rightSamples, setRightSamples] = useState<number[]>([]);
  const [ratioSamples, setRatioSamples] = useState<number[]>([]);
  const [holdSamples, setHoldSamples] = useState<number[]>([]);
  const [topSamples, setTopSamples] = useState<number[]>([]);
  const [hint, setHint] = useState('');

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setCursor(null);
    setTrail([]);
    setLeftSamples([]);
    setRightSamples([]);
    setRatioSamples([]);
    setHoldSamples([]);
    setTopSamples([]);
    setHint('Ziehe einmal am linken und einmal am rechten Rand entlang.');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const avg = (arr: number[], fallback: number) =>
    arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : fallback;

  const computed: CalibrationResult = {
    leftWidth: Math.round(
      clamp(
        avg(leftSamples, config.zones.leftEdge.edgeWidthPercent) + 3.5,
        6,
        22
      )
    ),
    rightWidth: Math.round(
      clamp(
        avg(rightSamples, config.zones.rightEdge.edgeWidthPercent) + 3.5,
        6,
        22
      )
    ),
    deadzonePercent: Math.round(
      clamp(
        leftSamples.length || rightSamples.length
          ? avg([...leftSamples, ...rightSamples], 6) * 0.45
          : config.zones.leftEdge.deadzonePercent,
        2,
        10
      )
    ),
    directionLockRatio: Number(
      clamp(
        ratioSamples.length
          ? avg(ratioSamples, config.smartDetection.directionLockRatio) * 0.75
          : config.smartDetection.directionLockRatio,
        1.1,
        2.6
      ).toFixed(2)
    ),
    minHoldMs: Math.round(
      clamp(
        holdSamples.length
          ? avg(holdSamples, config.smartDetection.minHoldMs) * 0.35
          : config.smartDetection.minHoldMs,
        25,
        180
      ) / 5
    ) * 5,
    topHeight: Math.round(
      clamp(
        avg(topSamples, config.zones.topTrigger.zoneHeightPercent) + 4,
        10,
        26
      )
    ),
  };

  const getNormalized = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      nx: clamp((e.clientX - rect.left) / rect.width, 0, 1),
      ny: clamp((e.clientY - rect.top) / rect.height, 0, 1),
    };
  };

  const handleDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const coords = getNormalized(e);
    if (!coords) return;
    setCursor({x: coords.nx * 100, y: coords.ny * 100});
    setTrail([{x: coords.nx * 100, y: coords.ny * 100}]);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignoriere fehlenden Pointer-Capture
    }
    dragRef.current = {
      startX: coords.nx,
      startY: coords.ny,
      startTime: performance.now(),
      maxAbsDX: 0,
      maxAbsDY: 0,
    };
  };

  const handleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const coords = getNormalized(e);
    if (!coords) return;
    const pt = {x: coords.nx * 100, y: coords.ny * 100};
    setCursor(pt);
    if (!dragRef.current) return;
    setTrail((prev) => (prev.length > 60 ? [...prev.slice(1), pt] : [...prev, pt]));
    dragRef.current.maxAbsDX = Math.max(
      dragRef.current.maxAbsDX,
      Math.abs(coords.nx - dragRef.current.startX)
    );
    dragRef.current.maxAbsDY = Math.max(
      dragRef.current.maxAbsDY,
      Math.abs(coords.ny - dragRef.current.startY)
    );
  };

  const handleUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignoriere fehlenden Pointer-Capture
    }
    if (!drag) return;

    const elapsedMs = performance.now() - drag.startTime;

    if (step === 0) {
      if (drag.startX < 0.35) {
        const distPercent = drag.startX * 100;
        const nextLeft = [...leftSamples, distPercent];
        setLeftSamples(nextLeft);
        if (rightSamples.length > 0) {
          setStep(1);
          setTrail([]);
          setHint('Ziehe zweimal senkrecht an einem Rand — einmal langsam, einmal zügig.');
        } else {
          setHint('Links gemessen. Ziehe jetzt am rechten Rand entlang.');
        }
      } else if (drag.startX > 0.65) {
        const distPercent = (1 - drag.startX) * 100;
        const nextRight = [...rightSamples, distPercent];
        setRightSamples(nextRight);
        if (leftSamples.length > 0) {
          setStep(1);
          setTrail([]);
          setHint('Ziehe zweimal senkrecht an einem Rand — einmal langsam, einmal zügig.');
        } else {
          setHint('Rechts gemessen. Ziehe jetzt am linken Rand entlang.');
        }
      } else {
        setHint('Bitte näher am linken oder rechten Trackpad-Rand starten.');
      }
      return;
    }

    if (step === 1) {
      if (drag.maxAbsDY < 0.1) {
        setHint('Bitte etwas weiter nach oben oder unten ziehen.');
        return;
      }
      const ratio = drag.maxAbsDY / Math.max(drag.maxAbsDX, 0.012);
      const nextRatios = [...ratioSamples, clamp(ratio, 1.3, 3.8)];
      const nextHolds = [...holdSamples, clamp(elapsedMs, 70, 520)];
      setRatioSamples(nextRatios);
      setHoldSamples(nextHolds);
      if (nextRatios.length >= 2) {
        setStep(2);
        setTrail([]);
        setHint('Tippe zweimal entspannt auf den oberen mittleren Bereich.');
      } else {
        setHint('1 von 2 gemessen. Noch einmal etwas zügiger vertikal wischen.');
      }
      return;
    }

    if (step === 2) {
      if (drag.startY > 0.42) {
        setHint('Bitte weiter oben am Trackpad-Rand tippen.');
        return;
      }
      const nextTop = [...topSamples, drag.startY * 100];
      setTopSamples(nextTop);
      if (nextTop.length >= 2) {
        setStep(3);
        setTrail([]);
        setHint('Kalibrierung abgeschlossen — prüfe die vorgeschlagenen Werte.');
      } else {
        setHint('1 von 2 gemessen. Noch einmal oben mittig tippen.');
      }
    }
  };

  const resetWizard = () => {
    setStep(0);
    setLeftSamples([]);
    setRightSamples([]);
    setRatioSamples([]);
    setHoldSamples([]);
    setTopSamples([]);
    setTrail([]);
    setCursor(null);
    setHint('Ziehe einmal am linken und einmal am rechten Rand entlang.');
  };

  const advanceStep = () => {
    setTrail([]);
    if (step === 0) {
      setStep(1);
      setHint('Ziehe zweimal senkrecht an einem Rand — einmal langsam, einmal zügig.');
    } else if (step === 1) {
      setStep(2);
      setHint('Tippe zweimal entspannt auf den oberen mittleren Bereich.');
    } else if (step === 2) {
      setStep(3);
      setHint('Kalibrierung abgeschlossen — prüfe die vorgeschlagenen Werte.');
    }
  };

  const stepLabels = ['Randbreite', 'Winkel & Tempo', 'Obere Zone', 'Ergebnis'];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="calibration-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mac-surface w-full max-w-[580px] rounded-[24px] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="calibration-title"
              className="font-display text-[19px] font-semibold tracking-tight text-[var(--text-primary)]"
            >
              Kalibrierungs-Assistent
            </h2>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              Misst deinen natürlichen Greifbereich und leitet passende Zonen- &amp; Erkennungswerte ab.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Assistent schließen"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-black/[0.06] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.08]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Fortschritt */}
        <div className="mt-5 grid grid-cols-4 gap-1.5 border-b border-[var(--border-hairline)] pb-4">
          {stepLabels.map((label, idx) => {
            const done = idx < step;
            const current = idx === step;
            return (
              <div key={label} className="space-y-1.5">
                <div
                  className={`h-1 rounded-full transition-colors ${
                    done || current ? 'bg-[var(--accent)]' : 'bg-black/10 dark:bg-white/10'
                  }`}
                />
                <p
                  className={`text-[11px] font-medium truncate ${
                    current
                      ? 'text-[var(--text-primary)]'
                      : done
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-muted)]'
                  }`}
                >
                  {idx + 1}. {label}
                </p>
              </div>
            );
          })}
        </div>

        {step < 3 ? (
          <div className="mt-5 space-y-4">
            <p className="text-[13px] font-medium text-[var(--text-primary)]">{hint}</p>

            <div className="rounded-[20px] border border-[var(--border-hairline)] bg-[#e3e5e9] p-3.5 dark:bg-[#1a1d24]">
              <div
                ref={padRef}
                onPointerDown={handleDown}
                onPointerMove={handleMove}
                onPointerUp={handleUp}
                onPointerCancel={handleUp}
                className="relative mx-auto aspect-[16/9.5] w-full touch-none select-none overflow-hidden rounded-[14px] border border-black/10 bg-[#f7f8fa] cursor-crosshair dark:border-white/10 dark:bg-[#11141a]"
              >
                {step === 0 && (
                  <>
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-[6%] left-0 w-[18%] rounded-r-xl transition-colors ${
                        leftSamples.length > 0
                          ? 'bg-[var(--accent)]/20 ring-1 ring-inset ring-[var(--accent)]/50'
                          : 'bg-[var(--amber-accent)]/12 ring-1 ring-inset ring-[var(--amber-accent)]/35'
                      }`}
                    />
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-[6%] right-0 w-[18%] rounded-l-xl transition-colors ${
                        rightSamples.length > 0
                          ? 'bg-[var(--accent)]/20 ring-1 ring-inset ring-[var(--accent)]/50'
                          : 'bg-[var(--accent)]/10 ring-1 ring-inset ring-[var(--accent)]/30'
                      }`}
                    />
                  </>
                )}

                {step === 1 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-[8%] right-0 w-[18%] rounded-l-xl bg-[var(--accent)]/14 ring-1 ring-inset ring-[var(--accent)]/40 flex flex-col items-center justify-center text-[11px] font-medium text-[var(--accent)]"
                  >
                    <span>↑</span>
                    <span className="my-1">{ratioSamples.length}/2</span>
                    <span>↓</span>
                  </div>
                )}

                {step === 2 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-[24%] right-[24%] h-[24%] rounded-b-xl bg-[var(--accent)]/15 ring-1 ring-inset ring-[var(--accent)]/45 flex items-center justify-center text-[11px] font-medium text-[var(--accent)]"
                  >
                    Hier tippen ({topSamples.length}/2)
                  </div>
                )}

                <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-8 text-center">
                  <span className="text-[12px] text-[var(--text-muted)]">
                    {step === 0
                      ? `Links: ${leftSamples.length}/1 · Rechts: ${rightSamples.length}/1`
                      : step === 1
                        ? `Vertikal-Wischproben: ${ratioSamples.length}/2`
                        : `Tap-Proben oben: ${topSamples.length}/2`}
                  </span>
                </div>

                {trail.length > 1 && (
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    <polyline
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity="0.65"
                      points={trail.map((p) => `${p.x},${p.y}`).join(' ')}
                    />
                  </svg>
                )}

                {cursor && (
                  <span
                    aria-hidden="true"
                    style={{left: `${cursor.x}%`, top: `${cursor.y}%`}}
                    className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 bg-[var(--accent)]/70"
                  />
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <p className="text-[13px] font-medium text-[var(--text-primary)]">{hint}</p>

            <div className="divide-y divide-[var(--border-hairline)] rounded-2xl border border-[var(--border-hairline)] px-4">
              {(
                [
                  {
                    label: 'Randbreite links',
                    before: `${config.zones.leftEdge.edgeWidthPercent}%`,
                    after: `${computed.leftWidth}%`,
                  },
                  {
                    label: 'Randbreite rechts',
                    before: `${config.zones.rightEdge.edgeWidthPercent}%`,
                    after: `${computed.rightWidth}%`,
                  },
                  {
                    label: 'Totzone',
                    before: `${config.zones.leftEdge.deadzonePercent}%`,
                    after: `${computed.deadzonePercent}%`,
                  },
                  {
                    label: 'Richtungs-Sperre',
                    before: `${config.smartDetection.directionLockRatio.toFixed(2)}×`,
                    after: `${computed.directionLockRatio.toFixed(2)}×`,
                  },
                  {
                    label: 'Mindest-Haltezeit',
                    before: `${config.smartDetection.minHoldMs} ms`,
                    after: `${computed.minHoldMs} ms`,
                  },
                  {
                    label: 'Zonenhöhe oben',
                    before: `${config.zones.topTrigger.zoneHeightPercent}%`,
                    after: `${computed.topHeight}%`,
                  },
                ] as const
              ).map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between py-2.5 text-[13px]"
                >
                  <span className="text-[var(--text-secondary)]">{row.label}</span>
                  <span className="font-mono text-[12px]">
                    <span className="text-[var(--text-muted)]">{row.before}</span>
                    <span className="mx-2 text-[var(--text-muted)]">→</span>
                    <span className="font-semibold text-[var(--text-primary)]">{row.after}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={resetWizard}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-black/[0.04] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.06]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Neu starten
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
            >
              Abbrechen
            </button>
            {step < 3 && (
              <button
                type="button"
                onClick={advanceStep}
                className="rounded-xl border border-[var(--border-hairline)] bg-black/[0.04] px-3.5 py-2 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:bg-white/[0.06]"
              >
                Überspringen
              </button>
            )}
            {step === 3 && (
              <button
                type="button"
                onClick={() => {
                  onApply(computed);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[12px] font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                <Check className="h-3.5 w-3.5" />
                Werte übernehmen
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
