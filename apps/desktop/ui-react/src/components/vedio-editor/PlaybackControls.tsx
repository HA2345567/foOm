import { Maximize, Minimize, Pause, Play, SkipBack, SkipForward } from "../icons/MacIcons";
import { useScopedT } from "@/contexts/I18nContext";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";

interface PlaybackControlsProps {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  aspectRatioLabel?: string;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onTogglePlayPause: () => void;
  onSeek: (time: number) => void;
}

const FRAME_STEP_SEC = 1 / 30;

export default function PlaybackControls({
  isPlaying,
  currentTime,
  duration,
  aspectRatioLabel,
  isFullscreen = false,
  onToggleFullscreen,
  onTogglePlayPause,
  onSeek,
}: PlaybackControlsProps) {
  const t = useScopedT("common");

  function formatTime(seconds: number) {
    if (!isFinite(seconds) || isNaN(seconds) || seconds < 0) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }

  function handleSeekChange(e: React.ChangeEvent<HTMLInputElement>) {
    onSeek(parseFloat(e.target.value));
  }

  const progress = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3">
      {/* Left group: Composition metadata */}
      <div className="flex items-center gap-2">
        {aspectRatioLabel && (
          <span className="inline-flex h-6 items-center rounded-[5px] border border-[#262626] bg-[#1b1b1b] px-2 text-[11px] font-medium text-[#a3a3a3] tabular-nums">
            {aspectRatioLabel}
          </span>
        )}
      </div>

      {/* Center group: Frame step + Play/Pause + Scrub bar */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onSeek(Math.max(0, currentTime - FRAME_STEP_SEC))}
            className="h-7 w-7 rounded-[6px] text-[#a3a3a3] hover:bg-[#292929] hover:text-[#f5f5f5]"
            aria-label="Previous frame"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </Button>

          <Button
            type="button"
            onClick={onTogglePlayPause}
            size="icon"
            className={cn(
              "h-7 w-7 rounded-[6px] border transition-colors duration-150",
              isPlaying
                ? "border-[#303030] bg-[#262626] text-[#f5f5f5] hover:bg-[#292929]"
                : "border-[#f5f5f5] bg-[#f5f5f5] text-[#141414] hover:bg-[#e5e5e5]",
            )}
            aria-label={isPlaying ? t("playback.pause") : t("playback.play")}
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onSeek(Math.min(duration || 0, currentTime + FRAME_STEP_SEC))}
            className="h-7 w-7 rounded-[6px] text-[#a3a3a3] hover:bg-[#292929] hover:text-[#f5f5f5]"
            aria-label="Next frame"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </Button>
        </div>

        <span className="w-9 text-right font-mono text-[11px] font-medium text-[#a3a3a3] tabular-nums">
          {formatTime(currentTime)}
        </span>

        <div className="relative flex h-5 flex-1 items-center group">
          <div className="absolute left-0 right-0 h-[2px] rounded-full bg-[#262626] overflow-hidden">
            <div className="h-full bg-[#f5f5f5]" style={{ width: `${progress}%` }} />
          </div>

          <input
            type="range"
            min="0"
            max={duration || 100}
            value={currentTime}
            onChange={handleSeekChange}
            step="0.01"
            aria-label="Seek timeline"
            className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
          />

          <div
            className="pointer-events-none absolute h-2.5 w-2.5 rounded-full bg-[#f5f5f5] transition-transform duration-100 group-hover:scale-125"
            style={{
              left: `${progress}%`,
              transform: "translateX(-50%)",
            }}
          />
        </div>

        <span className="w-9 font-mono text-[11px] font-medium text-[#737373] tabular-nums">
          {formatTime(duration)}
        </span>
      </div>

      {/* Right group: Fullscreen */}
      <div className="flex items-center gap-1">
        {onToggleFullscreen && (
          <Button
            type="button"
            onClick={onToggleFullscreen}
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 rounded-[6px] text-[#a3a3a3] hover:bg-[#292929] hover:text-[#f5f5f5]"
            aria-label={isFullscreen ? t("playback.exitFullscreen") : t("playback.fullscreen")}
          >
            {isFullscreen ? (
              <Minimize className="h-3.5 w-3.5" />
            ) : (
              <Maximize className="h-3.5 w-3.5" />
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
