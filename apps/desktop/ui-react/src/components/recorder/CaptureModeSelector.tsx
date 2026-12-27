import { AppWindow, ChevronDown, Monitor, Scan } from "../icons/MacIcons";

export type CaptureMode = "screen" | "window" | "region";

interface CaptureModeSelectorProps {
  mode: CaptureMode;
  selectedSourceName: string;
  disabled?: boolean;
  vertical?: boolean;
  onOpenSourceSelector: () => void;
}

export function CaptureModeSelector({
  mode,
  selectedSourceName,
  disabled = false,
  vertical = false,
  onOpenSourceSelector,
}: CaptureModeSelectorProps) {
  const label = mode === "window" ? "Window" : mode === "region" ? "Region" : "Screen";
  const SourceIcon = mode === "window" ? AppWindow : mode === "region" ? Scan : Monitor;
  const sourceName = selectedSourceName?.trim() || "Choose a source";
  return (
    <button
      data-testid="launch-source-selector-button"
      type="button"
      disabled={disabled}
      title={`Choose a source - ${selectedSourceName}`}
      aria-label={`Choose capture source, ${selectedSourceName}`}
      aria-haspopup="dialog"
      onClick={() => {
        // Open the complete source chooser every time so display, window, and
        // region selection stay together instead of trapping users in one mode.
        localStorage.removeItem("foom-source-selector-mode");
        onOpenSourceSelector();
      }}
      className="foom-capture-source"
      data-compact={vertical}
    >
      <span className="foom-capture-source-icon" aria-hidden="true">
        <SourceIcon size={19} strokeWidth={1.7} />
      </span>
      {!vertical && (
        <>
          <span className="foom-capture-source-copy">
            <span className="foom-capture-source-kind">{label}</span>
            <span className="foom-capture-source-name">{sourceName}</span>
          </span>
          <span className="foom-capture-source-change" aria-hidden="true">
            <ChevronDown size={13} strokeWidth={1.8} />
          </span>
        </>
      )}
    </button>
  );
}
