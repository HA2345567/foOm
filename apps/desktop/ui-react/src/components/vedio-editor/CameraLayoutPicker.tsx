import { useRef } from "react";
import { Check, Columns2, Monitor, Video } from "@/components/icons/MacIcons";
import { computeCompositeLayout, type WebcamLayoutPreset } from "@/lib/compositeLayout";
import styles from "./CameraLayoutPicker.module.css";

interface CameraLayoutPickerProps {
  value: WebcamLayoutPreset;
  onChange: (value: WebcamLayoutPreset) => void;
  webcamSizePreset?: number;
  primaryOnly?: boolean;
}

export const CAMERA_LAYOUT_OPTIONS: { value: WebcamLayoutPreset; label: string; description: string }[] = [
  { value: "picture-in-picture", label: "Bubble", description: "Floating camera over screen" },
  { value: "camera-cutout", label: "Camera cutout", description: "Person cutout over screen" },
  { value: "split-screen", label: "Split screen", description: "Edge-to-edge screen and camera" },
  { value: "camera-only", label: "Full camera", description: "Your camera fills the frame" },
  { value: "no-webcam", label: "Screen only", description: "Keep the focus on your content" },
  { value: "screen-left-webcam-right", label: "Screen + camera", description: "Screen left, camera right" },
  { value: "webcam-left-screen-right", label: "Camera + screen", description: "Camera left, screen right" },
  { value: "webcam-top-screen-bottom", label: "Camera above", description: "Camera top, screen below" },
  { value: "screen-top-webcam-bottom", label: "Screen above", description: "Screen top, camera below" },
];

function LayoutPreview({ preset, size }: { preset: WebcamLayoutPreset; size: number }) {
  const layout = computeCompositeLayout({ canvasSize: { width: 1600, height: 900 },
    maxContentSize: { width: 1440, height: 780 }, screenSize: { width: 1920, height: 1080 },
    webcamSize: { width: 640, height: 480 }, layoutPreset: preset, webcamSizePreset: size,
  })!;
  const screen = layout.screenRect;
  const camera = layout.webcamRect;
  return <svg viewBox="0 0 1600 900" aria-hidden="true" className={styles.preview}>
    <rect width="1600" height="900" rx="80" fill="#1c1d20" />
    {layout.screenVisible !== false && <g>
      <rect x={screen.x} y={screen.y} width={screen.width} height={screen.height} rx={layout.screenBorderRadius ?? 30} fill="#36383e" stroke="#70737e" strokeWidth="10" />
      <rect x={screen.x + screen.width * .12} y={screen.y + screen.height * .14} width={screen.width * .5} height={screen.height * .07} rx="12" fill="#61646e" />
      <rect x={screen.x + screen.width * .12} y={screen.y + screen.height * .32} width={screen.width * .76} height={screen.height * .48} rx="18" fill="#41444c" />
    </g>}
    {camera && <g>
      {preset !== "camera-cutout" && (
        <rect x={camera.x} y={camera.y} width={camera.width} height={camera.height} rx={preset === "split-screen" || preset === "camera-only" ? 0 : preset === "picture-in-picture" ? Math.min(camera.width, camera.height) / 2 : 28} fill="#464850" stroke="#838693" strokeWidth="8" />
      )}
      <svg x={camera.x + camera.width * .18} y={camera.y + camera.height * .08} width={camera.width * .64} height={camera.height * .84} viewBox="0 0 210 245" preserveAspectRatio="xMidYMid meet">
        <circle cx="105" cy="77" r="43" fill={preset === "camera-cutout" ? "#b8bcc8" : "#90939f"} />
        <path d="M30 220V196c0-44 34-72 75-72s75 28 75 72v24Z" fill={preset === "camera-cutout" ? "#9aa0ae" : "#777b88"} />
      </svg>
    </g>}
  </svg>;
}

export function CameraLayoutPicker({ value, onChange, webcamSizePreset = 30, primaryOnly = false }: CameraLayoutPickerProps) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const selectedValue = value === "dual-frame" ? "screen-left-webcam-right" : value === "vertical-stack" ? "screen-top-webcam-bottom" : value;
  const options = primaryOnly ? CAMERA_LAYOUT_OPTIONS.filter((option, index) => index < 5 || option.value === selectedValue) : CAMERA_LAYOUT_OPTIONS;
  return <div className={styles.picker}>
    <div className={styles.intro}><Columns2 size={16} /><span>Choose your composition</span><span className={styles.count}>{options.length} layouts</span></div>
    <div className={styles.grid} role="radiogroup" aria-label="Screen and camera layouts"
      onKeyDown={event => {
        const index = options.findIndex(option => option.value === selectedValue);
        const movement = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[event.key];
        if (movement === undefined && event.key !== "Home" && event.key !== "End") return;
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
          : (Math.max(0, index) + movement! + options.length) % options.length;
        onChange(options[next].value); buttons.current[next]?.focus();
      }}>
      {options.map((option, index) => <button key={option.value}
        ref={element => { buttons.current[index] = element; }} type="button" role="radio"
        aria-checked={selectedValue === option.value} aria-label={option.label}
        tabIndex={selectedValue === option.value ? 0 : -1}
        data-compact={option.value === "no-webcam" || option.value === "camera-only" || undefined} className={styles.card} onClick={() => onChange(option.value)}>
        <div className={styles.thumbnail}><LayoutPreview preset={option.value} size={webcamSizePreset} />
          {selectedValue === option.value && <span className={styles.selected}><Check size={12} strokeWidth={3} /></span>}
        </div>
        <span className={styles.label}>{(option.value === "no-webcam" || option.value === "camera-only") && (option.value === "no-webcam" ? <Monitor size={14} /> : <Video size={14} />)}{option.label}</span>
        <span className={styles.description}>{option.description}</span>
      </button>)}
    </div>
    <p className={styles.hint}><Monitor size={12} /><Video size={12} /> Preview and export share the same layout.</p>
  </div>;
}
