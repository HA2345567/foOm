/**
 * @file FloatingRecordingControls.tsx
 * @description Screen Studio-Style Floating Glass Recording Toolbar for foOm Screen Recorder.
 *
 * Performance Contract:
 * - Glass morphism uses backdrop-filter blur capped at max 40px (backdrop-blur-2xl).
 * - Auto-sleep timer (2.6s) minimizes visual footprint during recording.
 * - Tauri native startDragging() with web drag fallback.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  Pause,
  Square,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Sparkles,
  MousePointer,
  GripHorizontal,
  Monitor,
  Layout,
  Maximize,
} from "./icons/MacIcons";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ToolbarSeparator } from "./recorder/ToolbarSeparator";
import "./recorder/recorder-toolbar.css";

export interface FloatingRecordingControlsProps {
  status: "idle" | "requesting" | "countdown" | "recording" | "paused" | "stopped";
  countdown: number | null;
  durationMs: number;
  autoZoomEnabled: boolean;
  micEnabled: boolean;
  webcamEnabled: boolean;
  cursorEnabled: boolean;
  selectedSource: "screen" | "window" | "area";
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onToggleAutoZoom: () => void;
  onToggleMic: () => void;
  onToggleWebcam: () => void;
  onToggleCursor: () => void;
  onSelectSource: (source: "screen" | "window" | "area") => void;
}

export const FloatingRecordingControls: React.FC<FloatingRecordingControlsProps> = ({
  status,
  countdown,
  durationMs,
  autoZoomEnabled,
  micEnabled,
  webcamEnabled,
  cursorEnabled,
  selectedSource,
  onStart,
  onPause,
  onResume,
  onStop,
  onToggleAutoZoom,
  onToggleMic,
  onToggleWebcam,
  onToggleCursor,
  onSelectSource,
}) => {
  const [isAsleep, setIsAsleep] = useState(false);
  const sleepTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-sleep after 2.6s of inactivity during recording
  const resetSleepTimer = useCallback(() => {
    setIsAsleep(false);
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    if (status === "recording") {
      sleepTimerRef.current = setTimeout(() => {
        setIsAsleep(true);
      }, 2600);
    }
  }, [status]);

  useEffect(() => {
    resetSleepTimer();
    return () => {
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    };
  }, [status, resetSleepTimer]);

  // Keyboard Shortcuts (Space = Pause/Resume, Esc = Stop)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (status === "recording" && e.code === "Space") {
        e.preventDefault();
        onPause();
      } else if (status === "paused" && e.code === "Space") {
        e.preventDefault();
        onResume();
      } else if ((status === "recording" || status === "paused") && e.code === "Escape") {
        e.preventDefault();
        onStop();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [status, onPause, onResume, onStop]);

  // Native Tauri Dragging with Web fallback
  const handleDragStart = async () => {
    try {
      const appWindow = getCurrentWindow();
      await appWindow.startDragging();
    } catch {
      // Fallback in web browser mode
    }
  };

  const formatTime = (ms: number) => {
    const sec = Math.floor(ms / 1000);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <>
      {/* Countdown Overlay */}
      <AnimatePresence>
        {countdown !== null && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1.2, opacity: 1 }}
            exit={{ scale: 2, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md pointer-events-none"
          >
            <span className="text-9xl font-black bg-gradient-to-r from-orange-400 via-pink-500 to-purple-600 bg-clip-text text-transparent drop-shadow-2xl">
              {countdown}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Toolbar Container */}
      <motion.div
        onMouseMove={resetSleepTimer}
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 25 }}
        className="fixed bottom-8 left-1/2 -translate-x-1/2 z-40"
      >
        <div
          data-vertical="false"
          className={`foom-recorder-capsule flex items-center gap-3 text-[#f5f5f5] transition-all duration-200 ${
            isAsleep ? "opacity-40 scale-95 hover:opacity-100 hover:scale-100" : "opacity-100 scale-100"
          }`}
        >
          {/* Drag Handle */}
          <button
            onMouseDown={handleDragStart}
            className="flex h-8 w-5 items-center justify-center text-[#737373] hover:text-[#f5f5f5] cursor-grab active:cursor-grabbing transition-colors"
            title="Drag toolbar"
            aria-label="Drag toolbar"
          >
            <GripHorizontal className="w-4 h-4" />
          </button>

          {/* Source Selector (Idle Mode) */}
          {status === "idle" && (
            <div className="foom-recorder-segmented">
              <button
                onClick={() => onSelectSource("screen")}
                data-active={selectedSource === "screen"}
                className="foom-recorder-segment"
              >
                <Monitor className="w-[18px] h-[18px]" /> Screen
              </button>
              <button
                onClick={() => onSelectSource("window")}
                data-active={selectedSource === "window"}
                className="foom-recorder-segment"
              >
                <Layout className="w-[18px] h-[18px]" /> Window
              </button>
              <button
                onClick={() => onSelectSource("area")}
                data-active={selectedSource === "area"}
                className="foom-recorder-segment"
              >
                <Maximize className="w-[18px] h-[18px]" /> Region
              </button>
            </div>
          )}

          {/* Recording Timer Display */}
          {(status === "recording" || status === "paused") && (
            <div className="flex items-center gap-2 px-3 h-10 bg-[#111111] rounded-[12px] border border-[#2a2a2a] font-mono text-[13px] font-medium tabular-nums">
              <span className={`w-2 h-2 rounded-full ${status === "recording" ? "bg-[#ef4444] animate-pulse" : "bg-[#a3a3a3]"}`} />
              {formatTime(durationMs)}
            </div>
          )}

          <ToolbarSeparator />

          {/* Feature Toggles */}
          <div className="flex items-center gap-1.5">
            {/* Smart AutoZoom Toggle */}
            <button
              onClick={onToggleAutoZoom}
              aria-pressed={autoZoomEnabled}
              className="foom-recorder-control"
              title="Smart Autozoom (Spring Physics)"
              aria-label="Toggle Smart Autozoom"
            >
              <Sparkles className="w-[18px] h-[18px]" />
            </button>

            {/* Mic Toggle */}
            <button
              onClick={onToggleMic}
              aria-pressed={micEnabled}
              className="foom-recorder-control"
              title="Toggle Microphone"
              aria-label="Toggle Microphone"
            >
              {micEnabled ? <Mic className="w-[18px] h-[18px]" /> : <MicOff className="w-[18px] h-[18px]" />}
            </button>

            {/* Webcam Toggle */}
            <button
              onClick={onToggleWebcam}
              aria-pressed={webcamEnabled}
              className="foom-recorder-control"
              title="Toggle Webcam Overlay"
              aria-label="Toggle Webcam Overlay"
            >
              {webcamEnabled ? <Video className="w-[18px] h-[18px]" /> : <VideoOff className="w-[18px] h-[18px]" />}
            </button>

            {/* Cursor Overlay Toggle */}
            <button
              onClick={onToggleCursor}
              aria-pressed={cursorEnabled}
              className="foom-recorder-control"
              title="Toggle Designer Cursor"
              aria-label="Toggle Designer Cursor"
            >
              <MousePointer className="w-[18px] h-[18px]" />
            </button>
          </div>

          <ToolbarSeparator />

          {/* Action Buttons: Record / Pause / Resume / Stop */}
          {status === "idle" && (
            <button
              onClick={onStart}
              className="foom-recorder-record-btn"
              title="Start recording"
              aria-label="Start recording"
            >
              <span
                aria-hidden="true"
                className="flex h-[22px] w-[22px] items-center justify-center rounded-full border-[1.8px] border-[#ef4444]"
              >
                <span className="h-[12px] w-[12px] rounded-full bg-[#ef4444]" />
              </span>
            </button>
          )}

          {status === "recording" && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={onPause}
                className="foom-recorder-control"
                title="Pause (Space)"
                aria-label="Pause recording"
              >
                <Pause className="w-[18px] h-[18px]" />
              </button>
              <button
                onClick={onStop}
                className="foom-recorder-record-btn"
                data-recording="true"
                title="Stop (Esc)"
                aria-label="Stop recording"
              >
                <Square className="w-3.5 h-3.5 fill-[#ef4444] text-[#ef4444]" />
                <span className="text-[12px] font-medium">Stop</span>
              </button>
            </div>
          )}

          {status === "paused" && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={onResume}
                className="foom-recorder-control"
                aria-pressed="true"
                title="Resume (Space)"
                aria-label="Resume recording"
              >
                <Play className="w-[18px] h-[18px] fill-current" />
              </button>
              <button
                onClick={onStop}
                className="foom-recorder-record-btn"
                data-recording="true"
                title="Stop (Esc)"
                aria-label="Stop recording"
              >
                <Square className="w-3.5 h-3.5 fill-[#ef4444] text-[#ef4444]" />
                <span className="text-[12px] font-medium">Stop</span>
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </>
  );
};
