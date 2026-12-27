import { Clapperboard, Minus, MousePointer, Settings } from "../icons/MacIcons";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { ArrowUpRight, Keyboard, X } from "lucide-react";
import "./recording-settings.css";

interface RecordingSettingsPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cursorCaptureMode: "system" | "editable-overlay";
  supportsCursorModeToggle: boolean;
  shortcutOverlayEnabled?: boolean;
  trayLayout: "top" | "right" | "bottom" | "left";
  onToggleCursorMode: () => void;
  onToggleShortcutOverlay?: () => void;
  onOpenEditor: () => void;
  onHideControls: () => void;
}

export function RecordingSettingsPopover({
  open,
  onOpenChange,
  cursorCaptureMode,
  supportsCursorModeToggle,
  shortcutOverlayEnabled = false,
  trayLayout,
  onToggleCursorMode,
  onToggleShortcutOverlay,
  onOpenEditor,
  onHideControls,
}: RecordingSettingsPopoverProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          data-testid="launch-settings-popover-button"
          type="button"
          className="foom-recorder-control"
          aria-label="Recorder settings"
          title="Recorder settings"
        >
          <Settings size={18} strokeWidth={1.6} className="text-[#d4d4d8]" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side={trayLayout === "top" ? "bottom" : trayLayout === "left" ? "right" : trayLayout === "right" ? "left" : "top"}
        align="end"
        sideOffset={14}
        className="foom-recording-preferences"
        aria-label="Recording settings"
      >
        <div className="recording-preferences-header">
          <div>
            <h2>Recording settings</h2>
            <p>The details of your next take.</p>
          </div>
          <button type="button" className="recording-preferences-close" aria-label="Close recording settings" onClick={() => onOpenChange(false)}>
            <X size={15} aria-hidden="true" />
          </button>
        </div>

          <div className="recording-preferences-options">
          {supportsCursorModeToggle && (
            <button
              type="button"
              onClick={onToggleCursorMode}
              aria-pressed={cursorCaptureMode === "editable-overlay"}
              className="recording-preferences-toggle"
              title="Editable designer cursor"
            >
              <span className="recording-preferences-icon"><MousePointer size={18} aria-hidden="true" /></span>
              <span className="recording-preferences-copy"><strong>Designer cursor</strong><small>Edit the cursor after recording</small></span>
              <span className="recording-preferences-status">
                <span className="recording-preferences-switch" aria-hidden="true" />
                <small>{cursorCaptureMode === "editable-overlay" ? "On" : "Off"}</small>
              </span>
            </button>
          )}

          {onToggleShortcutOverlay && (
            <button
              type="button"
              data-testid="launch-shortcut-overlay-toggle"
              aria-pressed={shortcutOverlayEnabled}
              onClick={onToggleShortcutOverlay}
              className="recording-preferences-toggle"
              title="Capture keyboard shortcut overlays"
            >
              <span className="recording-preferences-icon"><Keyboard size={18} strokeWidth={1.7} aria-hidden="true" /></span>
              <span className="recording-preferences-copy"><strong>Keyboard shortcuts</strong><small>Show key combinations in the video</small></span>
              <span className="recording-preferences-status">
                <span className="recording-preferences-switch" aria-hidden="true" />
                <small>{shortcutOverlayEnabled ? "On" : "Off"}</small>
              </span>
            </button>
          )}
          </div>

          <div className="recording-preferences-actions">
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onOpenEditor();
            }}
            className="recording-preferences-action"
          >
            <Clapperboard size={16} aria-hidden="true" />
            <span>Open editor</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onHideControls();
            }}
            className="recording-preferences-action"
          >
            <Minus size={16} aria-hidden="true" />
            <span>Hide toolbar</span>
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
