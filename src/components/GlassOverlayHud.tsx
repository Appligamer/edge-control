import {
  Camera,
  Command,
  PanelLeft,
  Play,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Sun,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {OverlayPayload, OverlaySettings} from '../types/config';

interface GlassOverlayHudProps {
  payload: OverlayPayload | null;
  visible: boolean;
  settings: OverlaySettings;
}

function renderHudIcon(
  iconKey: OverlayPayload['iconKey'],
  kind: OverlayPayload['kind'],
  compact: boolean
) {
  const sizeClass = compact ? 'h-4 w-4' : 'h-5 w-5';
  const colorClass =
    kind === 'brightness'
      ? 'text-[var(--amber-accent)]'
      : kind === 'volume' || kind === 'zoom'
        ? 'text-[var(--accent)]'
        : 'text-[var(--text-primary)]';

  switch (iconKey) {
    case 'volumeMute':
      return <VolumeX className={`${sizeClass} ${colorClass}`} />;
    case 'volumeLow':
      return <Volume1 className={`${sizeClass} ${colorClass}`} />;
    case 'volumeHigh':
      return <Volume2 className={`${sizeClass} ${colorClass}`} />;
    case 'brightness':
      return <Sun className={`${sizeClass} ${colorClass}`} />;
    case 'zoom':
      return <Search className={`${sizeClass} ${colorClass}`} />;
    case 'playPause':
      return <Play className={`${sizeClass} ${colorClass}`} />;
    case 'nextTrack':
      return <SkipForward className={`${sizeClass} ${colorClass}`} />;
    case 'previousTrack':
      return <SkipBack className={`${sizeClass} ${colorClass}`} />;
    case 'shortcut':
      return <Sparkles className={`${sizeClass} ${colorClass}`} />;
    case 'hotkey':
      return <Command className={`${sizeClass} ${colorClass}`} />;
    case 'screenshot':
      return <Camera className={`${sizeClass} ${colorClass}`} />;
    case 'windowSnap':
      return <PanelLeft className={`${sizeClass} ${colorClass}`} />;
  }
}

export function GlassOverlayHud({payload, visible, settings}: GlassOverlayHudProps) {
  if (!payload || settings.displayMode === 'hidden') return null;

  const isSide = settings.position === 'sideEdges';
  let positionClass = 'bottom-5 left-1/2 -translate-x-1/2';

  if (settings.position === 'center') {
    positionClass = 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2';
  } else if (settings.position === 'topRight') {
    positionClass = 'top-11 right-4';
  } else if (isSide) {
    if (payload.kind === 'brightness') {
      positionClass = 'top-1/2 left-4 -translate-y-1/2';
    } else if (payload.kind === 'volume' || payload.kind === 'zoom') {
      positionClass = 'top-1/2 right-4 -translate-y-1/2';
    } else {
      positionClass = 'bottom-5 left-1/2 -translate-x-1/2';
    }
  }

  const barColor =
    payload.kind === 'brightness' ? 'bg-[var(--amber-accent)]' : 'bg-[var(--accent)]';

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none absolute z-30 transition-opacity duration-200 ${positionClass} ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        key={payload.timestamp}
        className={`mac-glass rounded-2xl border border-white/60 dark:border-white/15 ${
          settings.compactMode ? 'w-[196px] px-3.5 py-2.5' : 'w-[244px] px-4 py-3'
        } ${visible ? 'animate-overlay-in' : ''}`}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-black/[0.05] dark:bg-white/[0.08]">
            {renderHudIcon(payload.iconKey, payload.kind, settings.compactMode)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[12px] font-semibold tracking-tight text-[var(--text-primary)]">
                {payload.label}
              </span>
              {typeof payload.value === 'number' && settings.showPercent && (
                <span className="font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                  {Math.round(payload.value)}%
                </span>
              )}
            </div>

            {typeof payload.value === 'number' ? (
              <div className="mt-1.5 h-[5px] w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{
                    width: `${Math.max(0, Math.min(100, payload.value))}%`,
                    transition: 'width 60ms linear',
                  }}
                />
              </div>
            ) : (
              payload.detail && (
                <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                  {payload.detail}
                </p>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
