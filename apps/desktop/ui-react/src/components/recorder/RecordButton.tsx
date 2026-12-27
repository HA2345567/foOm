import { Loader2, Square } from "../icons/MacIcons";
import { formatTimePadded } from "../../utils/timeUtils";

interface RecordButtonProps {
  recordingUiActive: boolean;
  countdownValue: number | null;
  finalizing: boolean;
  openingEditor: boolean;
  paused: boolean;
  elapsedSeconds: number;
  isVertical?: boolean;
  onClick: () => void;
}

export function RecordButton({
  recordingUiActive,
  countdownValue,
  finalizing,
  openingEditor,
  paused,
  elapsedSeconds,
  isVertical = false,
  onClick,
}: RecordButtonProps) {
  const label =
    countdownValue === 0
      ? "Starting recording"
      : countdownValue !== null
        ? `Recording starts in ${countdownValue}`
        : finalizing
          ? openingEditor
            ? "Opening editor"
            : "Saving recording"
          : recordingUiActive
            ? "Stop recording and open editor"
            : "Start recording";

  return (
    <>
    {recordingUiActive && countdownValue === null && !finalizing && (
      <div className="foom-take-status" data-paused={paused} data-compact={isVertical}>
        <span className="foom-take-status-label"><i aria-hidden="true" />{paused ? "Paused" : "Recording"}</span>
        <span className="foom-take-status-time" aria-label={`Elapsed time ${formatTimePadded(elapsedSeconds)}`}>{formatTimePadded(elapsedSeconds)}</span>
      </div>
    )}
    <button
      data-testid="launch-record-button"
      data-recording={recordingUiActive}
      data-compact={isVertical}
      data-paused={paused}
      data-idle={!recordingUiActive && countdownValue === null && !finalizing}
      data-phase={countdownValue !== null ? "countdown" : finalizing ? "saving" : recordingUiActive ? "recording" : "idle"}
      type="button"
      aria-label={label}
      title={label}
      disabled={finalizing}
      aria-busy={finalizing}
      onClick={onClick}
      className="foom-record-action"
      style={{ flex: "0 0 auto" }}
    >
      {countdownValue !== null ? (
        <span className="foom-record-action-countdown">
          {countdownValue === 0 ? "Starting" : countdownValue}
        </span>
      ) : finalizing ? (
        <>
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          <span className="foom-record-action-label">
            {openingEditor ? "Opening" : "Saving"}
          </span>
        </>
      ) : recordingUiActive ? (
        <>
          <Square size={13} className="fill-current shrink-0" aria-hidden="true" />
          {!isVertical && <span className="foom-record-action-label">Stop</span>}
        </>
      ) : (
        <>
          <img src="/icons/record-reference.png" className="foom-record-reference" alt="" draggable={false} />
        </>
      )}
    </button>
    </>
  );
}
