import type { SVGProps } from "react";

export interface MacIconProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number;
}

function MacSvg({
  size = 20,
  strokeWidth = 1.75,
  className,
  children,
  ...props
}: MacIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={props["aria-label"] ? undefined : true}
      className={className}
      {...props}
    >
      {children}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Arrows & Chevrons                                                         */
/* -------------------------------------------------------------------------- */

export function ArrowUp(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M12 19V5.5" />
      <path d="M6.5 11 12 5.25 17.5 11" />
    </MacSvg>
  );
}

export function ArrowDown(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M12 5v13.5" />
      <path d="M6.5 13 12 18.75 17.5 13" />
    </MacSvg>
  );
}

export function ArrowLeft(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M19 12H5.5" />
      <path d="M11 6.5 5.25 12 11 17.5" />
    </MacSvg>
  );
}

export function ArrowRight(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M5 12h13.5" />
      <path d="M13 6.5 18.75 12 13 17.5" />
    </MacSvg>
  );
}

export function ChevronDown(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M6.5 9.25 12 14.75l5.5-5.5" />
    </MacSvg>
  );
}

export function ChevronUp(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M6.5 14.75 12 9.25l5.5 5.5" />
    </MacSvg>
  );
}

export function ChevronLeft(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M14.75 6.5 9.25 12l5.5 5.5" />
    </MacSvg>
  );
}

export function ChevronRight(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M9.25 6.5 14.75 12l-5.5 5.5" />
    </MacSvg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Window, Display & System Chrome                                           */
/* -------------------------------------------------------------------------- */

export function Monitor(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="2.75" y="4" width="18.5" height="12.5" rx="2.75" fill="currentColor" fillOpacity={0.14} />
      <path d="M8.5 20h7" />
      <path d="M12 16.5V20" />
    </MacSvg>
  );
}

export function MonitorDown(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="2.75" y="4" width="18.5" height="12.5" rx="2.75" fill="currentColor" fillOpacity={0.12} />
      <path d="M12 7.5v5.25" />
      <path d="M9.75 10.75 12 13l2.25-2.25" />
      <path d="M8.5 20h7" />
      <path d="M12 16.5V20" />
    </MacSvg>
  );
}

export function AppWindow(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="3" y="4.25" width="18" height="15.5" rx="3" fill="currentColor" fillOpacity={0.14} />
      <path d="M3 8.75h18" />
      <circle cx="6.25" cy="6.5" r="0.65" fill="currentColor" stroke="none" />
      <circle cx="8.75" cy="6.5" r="0.65" fill="currentColor" stroke="none" />
      <circle cx="11.25" cy="6.5" r="0.65" fill="currentColor" stroke="none" />
    </MacSvg>
  );
}

export function Layout(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="3" y="3.5" width="18" height="17" rx="3" fill="currentColor" fillOpacity={0.12} />
      <path d="M3 9h18" />
      <path d="M9.5 9v11.5" />
    </MacSvg>
  );
}

export function Columns2(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="3" y="4" width="18" height="16" rx="3" fill="currentColor" fillOpacity={0.12} />
      <path d="M12 4v16" />
    </MacSvg>
  );
}

export function GripVertical(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="9.25" cy="6.5" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="14.75" cy="6.5" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="9.25" cy="12" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="14.75" cy="12" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="9.25" cy="17.5" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="14.75" cy="17.5" r="1.15" fill="currentColor" stroke="none" />
    </MacSvg>
  );
}

export function GripHorizontal(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="6.5" cy="9.25" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="12" cy="9.25" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="9.25" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="6.5" cy="14.75" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="12" cy="14.75" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="14.75" r="1.15" fill="currentColor" stroke="none" />
    </MacSvg>
  );
}

export function Minus(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M5.5 12h13" />
    </MacSvg>
  );
}

export function Plus(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M12 5.25v13.5" />
      <path d="M5.25 12h13.5" />
    </MacSvg>
  );
}

export function X(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M6.5 6.5 17.5 17.5" />
      <path d="M17.5 6.5 6.5 17.5" />
    </MacSvg>
  );
}

export function XCircle(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="12" cy="12" r="9.25" fill="currentColor" fillOpacity={0.14} />
      <path d="M9.25 9.25 14.75 14.75" />
      <path d="M14.75 9.25 9.25 14.75" />
    </MacSvg>
  );
}

export function Check(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M5.25 12.75 9.75 17.25 18.75 7.5" />
    </MacSvg>
  );
}

export function Maximize(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M8.5 3.75H5.25A1.5 1.5 0 0 0 3.75 5.25V8.5" />
      <path d="M15.5 3.75h3.25a1.5 1.5 0 0 1 1.5 1.5V8.5" />
      <path d="M20.25 15.5v3.25a1.5 1.5 0 0 1-1.5 1.5H15.5" />
      <path d="M3.75 15.5v3.25a1.5 1.5 0 0 0 1.5 1.5H8.5" />
    </MacSvg>
  );
}

export function Minimize(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M3.75 8.5h3.25a1.5 1.5 0 0 0 1.5-1.5V3.75" />
      <path d="M20.25 8.5H17a1.5 1.5 0 0 1-1.5-1.5V3.75" />
      <path d="M15.5 20.25V17a1.5 1.5 0 0 1 1.5-1.5h3.25" />
      <path d="M8.5 20.25V17A1.5 1.5 0 0 0 7 15.5H3.75" />
    </MacSvg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Media, Recording & Audio                                                  */
/* -------------------------------------------------------------------------- */

export function Circle(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity={0.2} />
    </MacSvg>
  );
}

export function Play(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M7.5 5.5c0-.85.94-1.37 1.66-.92l9.25 5.75c.68.42.68 1.42 0 1.84l-9.25 5.75c-.72.45-1.66-.07-1.66-.92V5.5Z"
        fill="currentColor"
        fillOpacity={0.22}
      />
    </MacSvg>
  );
}

export function Pause(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="6.25" y="4.75" width="4" height="14.5" rx="1.5" fill="currentColor" fillOpacity={0.22} />
      <rect x="13.75" y="4.75" width="4" height="14.5" rx="1.5" fill="currentColor" fillOpacity={0.22} />
    </MacSvg>
  );
}

export function SkipBack(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M6 5.5v13" />
      <path
        d="M18 6.25a.9.9 0 0 0-1.38-.76l-8.25 5.75a.9.9 0 0 0 0 1.52l8.25 5.75A.9.9 0 0 0 18 17.75V6.25Z"
        fill="currentColor"
        fillOpacity={0.18}
      />
    </MacSvg>
  );
}

export function SkipForward(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M18 5.5v13" />
      <path
        d="M6 6.25a.9.9 0 0 1 1.38-.76l8.25 5.75a.9.9 0 0 1 0 1.52l-8.25 5.75A.9.9 0 0 1 6 17.75V6.25Z"
        fill="currentColor"
        fillOpacity={0.18}
      />
    </MacSvg>
  );
}

export function Square(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="5.25" y="5.25" width="13.5" height="13.5" rx="3" fill="currentColor" fillOpacity={0.24} />
    </MacSvg>
  );
}

export function Mic(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="9" y="2.75" width="6" height="11" rx="3" fill="currentColor" fillOpacity={0.18} />
      <path d="M5.5 10.75a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17.25v3.75" />
      <path d="M8.75 21h6.5" />
    </MacSvg>
  );
}

export function MicOff(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M9 9.25V5.75a3 3 0 0 1 5.65-1.4" />
      <path d="M15 9.75v1a3 3 0 0 1-5.12 2.12" />
      <path d="M5.5 10.75a6.5 6.5 0 0 0 10.5 5.1" />
      <path d="M18.35 12.25c.1-.49.15-.99.15-1.5" />
      <path d="M12 17.25v3.75" />
      <path d="M8.75 21h6.5" />
      <path d="M3.5 3.5 20.5 20.5" />
    </MacSvg>
  );
}

export function Volume2(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M11 5.25 6.75 9H3.75a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h3L11 18.75V5.25Z"
        fill="currentColor"
        fillOpacity={0.18}
      />
      <path d="M15.25 8.75a4.75 4.75 0 0 1 0 6.5" />
      <path d="M18.25 6a8.5 8.5 0 0 1 0 12" />
    </MacSvg>
  );
}

export function VolumeX(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M11 5.25 6.75 9H3.75a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h3L11 18.75V5.25Z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <path d="M15.5 9.25 20.5 14.75" />
      <path d="M20.5 9.25 15.5 14.75" />
    </MacSvg>
  );
}

export function Video(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="2.75" y="6.25" width="13.5" height="11.5" rx="2.75" fill="currentColor" fillOpacity={0.18} />
      <path d="m16.25 10.25 4.2-2.45a.65.65 0 0 1 .98.56v7.28a.65.65 0 0 1-.98.56l-4.2-2.45" fill="currentColor" fillOpacity={0.1} />
    </MacSvg>
  );
}

export function VideoOff(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M10.5 6.25h3a2.75 2.75 0 0 1 2.75 2.75v1.5" />
      <path d="M16.25 15v.25A2.75 2.75 0 0 1 13.5 18H5.5a2.75 2.75 0 0 1-2.75-2.75V9A2.75 2.75 0 0 1 5.5 6.25h.75" />
      <path d="m16.25 10.25 4.2-2.45a.65.65 0 0 1 .98.56v7.28a.65.65 0 0 1-.98.56l-4.2-2.45" />
      <path d="M3.25 3.25 20.75 20.75" />
    </MacSvg>
  );
}

export function Webcam(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="12" cy="10" r="6.75" fill="currentColor" fillOpacity={0.14} />
      <circle cx="12" cy="10" r="2.75" fill="currentColor" fillOpacity={0.22} />
      <path d="M7.5 20.5h9" />
      <path d="M12 16.75v3.75" />
    </MacSvg>
  );
}

export function Clapperboard(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2.75" fill="currentColor" fillOpacity={0.14} />
      <path d="M3 9.75h18" />
      <path d="M7.25 4 9.75 9.75" />
      <path d="M13.25 4 15.75 9.75" />
    </MacSvg>
  );
}

export function Film(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2.75" fill="currentColor" fillOpacity={0.14} />
      <path d="M7.25 4v16" />
      <path d="M16.75 4v16" />
      <path d="M3 12h18" />
      <path d="M3 8h4.25" />
      <path d="M3 16h4.25" />
      <path d="M16.75 8H21" />
      <path d="M16.75 16H21" />
    </MacSvg>
  );
}

export function FileVideo(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M14.5 2.75H7A2.25 2.25 0 0 0 4.75 5v14A2.25 2.25 0 0 0 7 21.25h10A2.25 2.25 0 0 0 19.25 19V7.5L14.5 2.75Z"
        fill="currentColor"
        fillOpacity={0.12}
      />
      <path d="M14.25 2.75V7.75h5" />
      <path d="m10 11.75 4.25 2.5-4.25 2.5v-5Z" fill="currentColor" fillOpacity={0.25} />
    </MacSvg>
  );
}

export function Music(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M9.5 17.5V5.75l9.5-2V15.5" />
      <circle cx="7" cy="17.5" r="2.5" fill="currentColor" fillOpacity={0.2} />
      <circle cx="16.5" cy="15.5" r="2.5" fill="currentColor" fillOpacity={0.2} />
    </MacSvg>
  );
}

export function AudioLines(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M3.5 10v4" />
      <path d="M7.75 6.5v11" />
      <path d="M12 3.5v17" />
      <path d="M16.25 7.5v9" />
      <path d="M20.5 10v4" />
    </MacSvg>
  );
}

export function AudioWaveform(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M2.75 12h2.5l2.25-6.5 3 13 3-10 2.5 6.5 2.25-3h3" />
    </MacSvg>
  );
}

export function Waves(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M2.75 7.5c1.75-1.5 3.5-1.5 5.25 0s3.5 1.5 5.25 0 3.5-1.5 5.25 0 2.25 1 2.75.5" />
      <path d="M2.75 12.25c1.75-1.5 3.5-1.5 5.25 0s3.5 1.5 5.25 0 3.5-1.5 5.25 0 2.25 1 2.75.5" />
      <path d="M2.75 17c1.75-1.5 3.5-1.5 5.25 0s3.5 1.5 5.25 0 3.5-1.5 5.25 0 2.25 1 2.75.5" />
    </MacSvg>
  );
}

export function Captions(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="2.75" y="4.5" width="18.5" height="15" rx="3" fill="currentColor" fillOpacity={0.14} />
      <path d="M7 14.25h4" />
      <path d="M14 14.25h3" />
      <path d="M7 10.5h3" />
      <path d="M13 10.5h4" />
    </MacSvg>
  );
}

export function Subtitles(props: MacIconProps) {
  return <Captions {...props} />;
}

/* -------------------------------------------------------------------------- */
/*  Cursor, Selection & Editing Tools                                         */
/* -------------------------------------------------------------------------- */

export function MousePointer(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M5.25 4.25 10.5 19.25l2.35-5.35 5.4-2.15L5.25 4.25Z"
        fill="currentColor"
        fillOpacity={0.2}
      />
      <path d="m13 14 4.5 4.5" />
    </MacSvg>
  );
}

export function MousePointer2(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M5.25 4.25 10.75 19.5l2.3-5.45 5.45-2.3L5.25 4.25Z"
        fill="currentColor"
        fillOpacity={0.22}
      />
    </MacSvg>
  );
}

export function Scissors(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="6.25" cy="6.5" r="2.5" fill="currentColor" fillOpacity={0.16} />
      <circle cx="6.25" cy="17.5" r="2.5" fill="currentColor" fillOpacity={0.16} />
      <path d="M8.3 8.2 20 17.5" />
      <path d="M8.3 15.8 14.25 11" />
      <path d="M16.5 9.25 20 6.5" />
    </MacSvg>
  );
}

export function Crop(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M6.75 3v12.25a2 2 0 0 0 2 2H21" />
      <path d="M3 6.75h12.25a2 2 0 0 1 2 2V21" />
    </MacSvg>
  );
}

export function ZoomIn(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="10.75" cy="10.75" r="7" fill="currentColor" fillOpacity={0.14} />
      <path d="m16 16 4.75 4.75" />
      <path d="M10.75 8v5.5" />
      <path d="M8 10.75h5.5" />
    </MacSvg>
  );
}

export function Scan(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M3.75 8V5.5a1.75 1.75 0 0 1 1.75-1.75H8" />
      <path d="M16 3.75h2.5a1.75 1.75 0 0 1 1.75 1.75V8" />
      <path d="M20.25 16v2.5a1.75 1.75 0 0 1-1.75 1.75H16" />
      <path d="M8 20.25H5.5a1.75 1.75 0 0 1-1.75-1.75V16" />
    </MacSvg>
  );
}

export function ScanEye(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M3.75 8V5.5a1.75 1.75 0 0 1 1.75-1.75H8" />
      <path d="M16 3.75h2.5a1.75 1.75 0 0 1 1.75 1.75V8" />
      <path d="M20.25 16v2.5a1.75 1.75 0 0 1-1.75 1.75H16" />
      <path d="M8 20.25H5.5a1.75 1.75 0 0 1-1.75-1.75V16" />
      <path d="M7.25 12s1.85-3.25 4.75-3.25S16.75 12 16.75 12s-1.85 3.25-4.75 3.25S7.25 12 7.25 12Z" fill="currentColor" fillOpacity={0.14} />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
    </MacSvg>
  );
}

export function Layers(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="m12 3.25 8.75 4.5L12 12.25 3.25 7.75 12 3.25Z" fill="currentColor" fillOpacity={0.18} />
      <path d="m3.25 12 8.75 4.5 8.75-4.5" />
      <path d="m3.25 16.25 8.75 4.5 8.75-4.5" />
    </MacSvg>
  );
}

export function Sparkles(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M11.5 3.25 13.25 8.5l5.25 1.75-5.25 1.75-1.75 5.25-1.75-5.25L4.5 10.25l5.25-1.75 1.75-5.25Z"
        fill="currentColor"
        fillOpacity={0.18}
      />
      <path d="M18.5 15.25v4" />
      <path d="M16.5 17.25h4" />
    </MacSvg>
  );
}

export function WandSparkles(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="m4.25 19.75 9.75-9.75" />
      <path
        d="m16.5 3.5.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6Z"
        fill="currentColor"
        fillOpacity={0.2}
      />
      <path d="M8.5 4.5v2.5" />
      <path d="M7.25 5.75h2.5" />
    </MacSvg>
  );
}

export function Zap(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M13.25 2.75 4.75 13.25h6.5l-.75 8 8.75-10.5h-6.5l.5-8Z"
        fill="currentColor"
        fillOpacity={0.18}
      />
    </MacSvg>
  );
}

export function Gauge(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M12 14.25 15.75 9.5" />
      <path d="M4.25 17.25a9 9 0 1 1 15.5 0" fill="currentColor" fillOpacity={0.12} />
      <circle cx="12" cy="14.5" r="1.25" fill="currentColor" stroke="none" />
    </MacSvg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Text Formatting & Annotations                                             */
/* -------------------------------------------------------------------------- */

export function Type(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M5 6.25V4.5h14v1.75" />
      <path d="M12 4.5v15" />
      <path d="M9 19.5h6" />
    </MacSvg>
  );
}

export function Bold(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M7 4.75h5.5a3.5 3.5 0 0 1 0 7H7V4.75Z" fill="currentColor" fillOpacity={0.12} />
      <path d="M7 11.75h6.25a3.75 3.75 0 0 1 0 7.5H7v-7.5Z" fill="currentColor" fillOpacity={0.12} />
    </MacSvg>
  );
}

export function Italic(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M10 4.75h7.5" />
      <path d="M6.5 19.25H14" />
      <path d="M14.5 4.75 9.5 19.25" />
    </MacSvg>
  );
}

export function Underline(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M6.75 4.75v6.5a5.25 5.25 0 0 0 10.5 0v-6.5" />
      <path d="M5 19.5h14" />
    </MacSvg>
  );
}

export function AlignLeft(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M4 6h16" />
      <path d="M4 10.5h11" />
      <path d="M4 15h14" />
      <path d="M4 19.5h9" />
    </MacSvg>
  );
}

export function AlignCenter(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M4 6h16" />
      <path d="M6.5 10.5h11" />
      <path d="M5 15h14" />
      <path d="M7.5 19.5h9" />
    </MacSvg>
  );
}

export function AlignRight(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M4 6h16" />
      <path d="M9 10.5h11" />
      <path d="M6 15h14" />
      <path d="M11 19.5h9" />
    </MacSvg>
  );
}

export function MessageSquare(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M4.25 5.5A2.25 2.25 0 0 1 6.5 3.25h11A2.25 2.25 0 0 1 19.75 5.5v9a2.25 2.25 0 0 1-2.25 2.25H9l-4.75 3.5V5.5Z"
        fill="currentColor"
        fillOpacity={0.14}
      />
    </MacSvg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Files, Export, Actions & Settings                                         */
/* -------------------------------------------------------------------------- */

export function FolderOpen(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M3.25 7.25a2 2 0 0 1 2-2h4.2l1.6 2h7.7a2 2 0 0 1 2 2v1.25H6.2l-2.95 8V7.25Z"
        fill="currentColor"
        fillOpacity={0.16}
      />
      <path d="M5.75 10.5h15l-2.1 7.75a1.75 1.75 0 0 1-1.7 1.25H4.5a1.5 1.5 0 0 1-1.4-2.02l2.65-6.98Z" />
    </MacSvg>
  );
}

export function Image(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="3" y="4" width="18" height="16" rx="3" fill="currentColor" fillOpacity={0.14} />
      <circle cx="8.5" cy="9" r="1.5" fill="currentColor" fillOpacity={0.4} />
      <path d="m21 15.25-4.6-4.6a1.5 1.5 0 0 0-2.12 0L6.5 18.5" />
    </MacSvg>
  );
}

export const ImageIcon = Image;

export function ImagePlus(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M16 5h5" />
      <path d="M18.5 2.5v5" />
      <path
        d="M20.5 11.25V17a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h6.75"
        fill="currentColor"
        fillOpacity={0.12}
      />
      <circle cx="8.5" cy="9" r="1.35" fill="currentColor" fillOpacity={0.4} />
      <path d="m20.5 15.75-4.35-4.35a1.5 1.5 0 0 0-2.12 0L6.5 19" />
    </MacSvg>
  );
}

export function Download(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M12 3.75v11.5" />
      <path d="M7.5 11.25 12 15.75l4.5-4.5" />
      <path d="M4.25 16.5v2a2 2 0 0 0 2 2h11.5a2 2 0 0 0 2-2v-2" />
    </MacSvg>
  );
}

export function Upload(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M12 15.75V4.25" />
      <path d="M7.5 8.25 12 3.75l4.5 4.5" />
      <path d="M4.25 16.5v2a2 2 0 0 0 2 2h11.5a2 2 0 0 0 2-2v-2" />
    </MacSvg>
  );
}

export function Share2(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="17.5" cy="5.5" r="2.5" fill="currentColor" fillOpacity={0.18} />
      <circle cx="6.5" cy="12" r="2.5" fill="currentColor" fillOpacity={0.18} />
      <circle cx="17.5" cy="18.5" r="2.5" fill="currentColor" fillOpacity={0.18} />
      <path d="m8.7 10.75 6.6-3.95" />
      <path d="m8.7 13.25 6.6 3.95" />
    </MacSvg>
  );
}

export function Save(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M15.75 3.5H5.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V8.25L15.75 3.5Z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <path d="M7.5 3.5v4.75h7.25V3.5" />
      <rect x="7.25" y="13.25" width="9.5" height="7.25" rx="1" />
    </MacSvg>
  );
}

export function Copy(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="8.5" y="8.5" width="11.75" height="11.75" rx="2.5" fill="currentColor" fillOpacity={0.14} />
      <path d="M5.75 15.5H5.5a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.25" />
    </MacSvg>
  );
}

export function Trash2(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M4.25 6.25h15.5" />
      <path d="M9.25 6.25V4.5a1.25 1.25 0 0 1 1.25-1.25h3a1.25 1.25 0 0 1 1.25 1.25v1.75" />
      <path
        d="M6.25 6.25v12.5a2 2 0 0 0 2 2h7.5a2 2 0 0 0 2-2V6.25"
        fill="currentColor"
        fillOpacity={0.12}
      />
      <path d="M10 10.25v6.25" />
      <path d="M14 10.25v6.25" />
    </MacSvg>
  );
}

export function RefreshCw(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M20 4.75v4.75h-4.75" />
      <path d="M19.25 13a7.5 7.5 0 1 1-1.6-6.25L20 9.5" />
    </MacSvg>
  );
}

export function RotateCcw(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M4 4.75v4.75h4.75" />
      <path d="M4.75 13a7.5 7.5 0 1 0 1.6-6.25L4 9.5" />
    </MacSvg>
  );
}

export function Undo2(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
    </MacSvg>
  );
}

export function Redo2(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13" />
    </MacSvg>
  );
}

export function Loader2(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M12 3a9 9 0 0 1 9 9" />
      <path d="M12 3a9 9 0 1 0 9 9" strokeOpacity={0.22} />
    </MacSvg>
  );
}

export function Sliders(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M5 20v-6.5" />
      <path d="M5 9.5V4" />
      <path d="M12 20v-8.5" />
      <path d="M12 7.5V4" />
      <path d="M19 20v-4.5" />
      <path d="M19 11.5V4" />
      <circle cx="5" cy="11.5" r="2" fill="currentColor" fillOpacity={0.2} />
      <circle cx="12" cy="9.5" r="2" fill="currentColor" fillOpacity={0.2} />
      <circle cx="19" cy="13.5" r="2" fill="currentColor" fillOpacity={0.2} />
    </MacSvg>
  );
}

export function SlidersHorizontal(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M4 7h4.5" />
      <path d="M12.5 7H20" />
      <path d="M4 17h8.5" />
      <path d="M16.5 17H20" />
      <circle cx="10.5" cy="7" r="2" fill="currentColor" fillOpacity={0.2} />
      <circle cx="14.5" cy="17" r="2" fill="currentColor" fillOpacity={0.2} />
    </MacSvg>
  );
}

export function Settings2(props: MacIconProps) {
  return <SlidersHorizontal {...props} />;
}

export function Settings(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity={0.16} />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.78 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </MacSvg>
  );
}

export function Lock(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" fill="currentColor" fillOpacity={0.16} />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </MacSvg>
  );
}

export function Unlock(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" fill="currentColor" fillOpacity={0.16} />
      <path d="M8 10.5V7.5a4 4 0 0 1 7.65-1.6" />
    </MacSvg>
  );
}

export function Keyboard(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <rect x="2.75" y="5.5" width="18.5" height="13" rx="2.75" fill="currentColor" fillOpacity={0.14} />
      <path d="M6.5 9.5h.01" />
      <path d="M10 9.5h.01" />
      <path d="M13.5 9.5h.01" />
      <path d="M17.5 9.5h.01" />
      <path d="M6.5 12.5h.01" />
      <path d="M17.5 12.5h.01" />
      <path d="M8 15.25h8" />
    </MacSvg>
  );
}

export function Languages(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="m4.5 8.5 5 5" />
      <path d="m3.5 13.5 5-5 2-2.5" />
      <path d="M2.5 6h9" />
      <path d="M7 3v3" />
      <path d="m12.5 20.5 4.25-10 4.25 10" />
      <path d="M14.25 16.75h5" />
    </MacSvg>
  );
}

export function Info(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="12" cy="12" r="9.25" fill="currentColor" fillOpacity={0.14} />
      <path d="M12 16.25V11.5" />
      <circle cx="12" cy="8.25" r="0.85" fill="currentColor" stroke="none" />
    </MacSvg>
  );
}

export function HelpCircle(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="12" cy="12" r="9.25" fill="currentColor" fillOpacity={0.14} />
      <path d="M9.5 9.25a2.65 2.65 0 0 1 5.15.85c0 1.65-2.65 2.15-2.65 3.65" />
      <circle cx="12" cy="17" r="0.85" fill="currentColor" stroke="none" />
    </MacSvg>
  );
}

export function AlertCircle(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <circle cx="12" cy="12" r="9.25" fill="currentColor" fillOpacity={0.14} />
      <path d="M12 7.75v5" />
      <circle cx="12" cy="16.25" r="0.85" fill="currentColor" stroke="none" />
    </MacSvg>
  );
}

export function ExternalLink(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path d="M14.5 3.75h5.75V9.5" />
      <path d="M10.5 13.5 20.25 3.75" />
      <path d="M18.25 13.5v5a2 2 0 0 1-2 2H5.75a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
    </MacSvg>
  );
}

export function ShieldCheck(props: MacIconProps) {
  return (
    <MacSvg {...props}>
      <path
        d="M12 2.75 4.75 5.75v5.5c0 4.85 3.1 9.05 7.25 10.25 4.15-1.2 7.25-5.4 7.25-10.25v-5.5L12 2.75Z"
        fill="currentColor"
        fillOpacity={0.16}
      />
      <path d="m9 12.25 2.15 2.15 4-4.25" />
    </MacSvg>
  );
}

export function Apple(props: MacIconProps) {
  return (
    <MacSvg {...props} stroke="none" fill="currentColor">
      <path d="M16.36 12.63c-.02-2.06 1.68-3.05 1.76-3.1-.96-1.4-2.45-1.59-2.98-1.62-1.26-.13-2.48.75-3.12.75-.64 0-1.63-.73-2.68-.71-1.38.02-2.65.8-3.36 2.04-1.44 2.5-.37 6.19 1.03 8.21.69.99 1.5 2.1 2.58 2.06 1.04-.04 1.43-.67 2.69-.67 1.25 0 1.61.67 2.7.65 1.12-.02 1.83-1.01 2.51-2 .79-1.15 1.12-2.27 1.13-2.33-.02-.01-2.24-.86-2.26-3.28ZM14.32 6.57c.57-.69.95-1.65.85-2.61-.82.03-1.82.55-2.41 1.23-.53.61-.99 1.59-.87 2.53.92.07 1.86-.46 2.43-1.15Z" />
    </MacSvg>
  );
}
