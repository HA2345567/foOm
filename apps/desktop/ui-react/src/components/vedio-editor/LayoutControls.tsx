import { useEffect, useId, useState } from "react";
import { Monitor, Plus, RotateCcw, Trash2, Video } from "@/components/icons/MacIcons";
import {
  type CameraLayoutRegion,
  DEFAULT_WEBCAM_COLOR_GRADING,
  type WebcamColorGrading,
  type WebcamLayoutPreset,
  type WebcamMaskShape,
} from "./types";
import styles from "./LayoutControls.module.css";
import { maxCanvasPadding } from "@/lib/canvasPadding";
import { InspectorRange, InspectorSection, InspectorToggle } from "./InspectorControls";
import { CameraLayoutPicker } from "./CameraLayoutPicker";

interface Props {
  preset: WebcamLayoutPreset; size: number; shape: WebcamMaskShape; mirrored: boolean; reactive: boolean;
  position: { cx: number; cy: number } | null; padding: number; radius: number; background: string;
  cameraLayoutRegions?: CameraLayoutRegion[];
  currentTimeMs?: number;
  durationMs?: number;
  onAddLayoutSegment?: (preset: WebcamLayoutPreset) => void;
  onRemoveLayoutSegment?: (id: string) => void;
  onUpdateLayoutSegment?: (id: string, patch: Partial<CameraLayoutRegion>) => void;
  onSeekMs?: (timeMs: number) => void;
  onSize: (value: number) => void; onShape: (value: WebcamMaskShape) => void;
  onMirror: (value: boolean) => void; onReactive: (value: boolean) => void;
  colorGrading?: WebcamColorGrading;
  onColorGrading?: (grading: WebcamColorGrading) => void;
  onPosition: (value: { cx: number; cy: number }) => void;
  onPadding: (value: number) => void; onRadius: (value: number) => void;
  onBackground: (value: string) => void; onCommit: () => void;
  onReset: (target: "camera" | "screen") => void;
  onPreset?: (preset: WebcamLayoutPreset) => void;
  hideDuringSilence?: boolean;
  analyzingSilence?: boolean;
  onHideDuringSilence?: (enabled: boolean) => void;
  faceTracking?: boolean;
  analyzingFaces?: boolean;
  onFaceTracking?: (enabled: boolean) => void;
  onCancelFaceTracking?: () => void;
}

export function LayoutControls(props: Props) {
  const [tab, setTab] = useState<"camera" | "screen">("camera");
  const id = useId();
  useEffect(() => { if (props.preset === "camera-only" && tab === "screen") setTab("camera"); }, [props.preset, tab]);
  const overlay = props.preset === "picture-in-picture";
  const cutout = props.preset === "camera-cutout";
  const canPosition = overlay || cutout;
  const fixed = props.preset === "camera-only" || props.preset === "no-webcam";
  const valueId = `${id}-panel`;
  return <section className={styles.controls} aria-label="Composition controls">
    <div className={styles.heading}>
      <div role="tablist" aria-label="Layout controls" className={styles.tabs}>
        {(["camera", "screen"] as const).map((value) => <button key={value} type="button" role="tab"
          disabled={value === "screen" && props.preset === "camera-only"}
          id={`${id}-${value}`} aria-selected={tab === value} aria-controls={valueId}
          onClick={() => setTab(value)} onKeyDown={event => {
            if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && props.preset !== "camera-only") {
              event.preventDefault(); setTab(value === "camera" ? "screen" : "camera");
              document.getElementById(`${id}-${value === "camera" ? "screen" : "camera"}`)?.focus();
            }
          }} tabIndex={tab === value ? 0 : -1}>
          {value === "camera" ? <Video size={14} /> : <Monitor size={14} />}
          <span aria-hidden="true">{value === "camera" ? "Camera" : "Screen"}</span>
          <span className={styles.srOnly}>{value === "camera" ? "Camera controls" : "Screen controls"}</span>
        </button>)}
      </div>
      <button type="button" className={styles.reset} onClick={() => props.onReset(tab)} aria-label={`Reset ${tab} controls`}><RotateCcw size={12} />Reset</button>
    </div>
    <div id={valueId} role="tabpanel" aria-labelledby={`${id}-${tab}`} className={styles.body}>
      {tab === "camera" ? <>
        {props.onPreset && <InspectorSection title="Composition" description="Choose camera, screen, or both.">
          <CameraLayoutPicker value={props.preset} onChange={props.onPreset} webcamSizePreset={props.size} primaryOnly />
        </InspectorSection>}
        <InspectorSection title="Camera framing" description="Choose how your camera appears in the video.">
        <InspectorRange label={overlay ? "Camera size" : "Camera panel"} ariaLabel="Camera size"
          value={props.size} min={10} max={50} disabled={fixed}
          display={props.preset === "camera-only" ? "Full" : props.preset === "no-webcam" ? "Off" : `${props.size}%`}
          onChange={props.onSize} onCommit={props.onCommit} />
        <div className={styles.row}><span>Shape</span><div className={styles.segment}>
          {(["rectangle", "rounded", "square", "circle"] as const).map(shape => <button type="button" key={shape}
            disabled={!overlay} aria-pressed={overlay ? props.shape === shape : shape === "rectangle"} onClick={() => props.onShape(shape)}>
            <span className={styles.shapeIcon} data-shape={shape} aria-hidden="true" />
            {shape === "rectangle" ? "Rect" : shape[0].toUpperCase() + shape.slice(1)}
          </button>)}
        </div></div>
        <div className={styles.row}><span>Position</span><div className={styles.segment}>
          {([{ name: "Top left", cx: .15, cy: .18 }, { name: "Top right", cx: .85, cy: .18 },
            { name: "Bottom left", cx: .15, cy: .82 }, { name: "Bottom right", cx: .85, cy: .82 }]).map(position => <button
            type="button" key={position.name} disabled={!canPosition} aria-label={`Camera ${position.name.toLowerCase()}`}
            aria-pressed={(props.position?.cx ?? .85) === position.cx && (props.position?.cy ?? .82) === position.cy}
            onClick={() => props.onPosition({ cx: position.cx, cy: position.cy })}>
              <span className={styles.positionIcon} aria-hidden="true"><i style={{ left: `${position.cx * 75}%`, top: `${position.cy * 65}%` }} /></span>
              {position.name}
            </button>)}
        </div></div>
        <div className={styles.toggles}>
          <InspectorToggle label="Mirror camera" description="Flip the camera horizontally." checked={props.mirrored} onChange={props.onMirror} />
          <InspectorToggle label="Shrink during zoom" description="Keep the screen in focus during close-ups." checked={props.reactive} disabled={!canPosition} onChange={props.onReactive} />
          {!canPosition && <span className={styles.note}>Panel position and shape follow the selected layout.</span>}
        </div>
        </InspectorSection>
        {props.onHideDuringSilence && <InspectorSection title="Automatic camera" description="Keep attention on the screen during quiet moments.">
          {props.onFaceTracking && <InspectorToggle label="Face tracking" description={props.analyzingFaces ? "Analyzing the camera locally…" : "Keep your face centered inside the camera frame."}
            checked={props.faceTracking ?? false} disabled={props.analyzingFaces}
            onChange={props.onFaceTracking} />}
          {props.analyzingFaces && props.onCancelFaceTracking && <button type="button" className={styles.reset} onClick={props.onCancelFaceTracking}>Cancel face analysis</button>}
          <InspectorToggle label="Hide during silence" description={props.analyzingSilence ? "Analyzing recorded audio…" : "Uses recorded audio. Creates editable timeline changes."}
            checked={props.hideDuringSilence ?? false} disabled={props.analyzingSilence}
            onChange={props.onHideDuringSilence} />
        </InspectorSection>}
        {props.onColorGrading && (() => {
          const grading = props.colorGrading ?? DEFAULT_WEBCAM_COLOR_GRADING;
          return (
            <InspectorSection title="Appearance" description="Fine-tune the camera picture.">
              {(["brightness", "contrast", "saturation"] as const).map(key => (
                <InspectorRange key={key} label={key[0].toUpperCase() + key.slice(1)} ariaLabel={`Webcam ${key}`}
                  min={key === "saturation" ? 0 : 50} max={150} step={5}
                  value={Math.round(grading[key] * 100)} display={`${Math.round(grading[key] * 100)}%`}
                  onChange={value => props.onColorGrading?.({ ...grading, [key]: value / 100 })} onCommit={props.onCommit} />
              ))}
            </InspectorSection>
          );
        })()}
        <details className={styles.advanced}>
        <summary>Timeline layout changes</summary>
        <p className={styles.note}>Add a camera layout change at the playhead.</p>
        {props.onAddLayoutSegment && (
          <div className={styles.row}>
            <span>Switch at playhead</span>
            <div className={styles.segment}>
              {([
                { preset: "camera-only", label: "Full" },
                { preset: "split-screen", label: "Split" },
                { preset: "picture-in-picture", label: "Bubble" },
                { preset: "camera-cutout", label: "Cutout" },
                { preset: "no-webcam", label: "Screen" },
              ] as const).map((item) => (
                <button
                  key={item.preset}
                  type="button"
                  onClick={() => props.onAddLayoutSegment?.(item.preset)}
                  title={`Switch to ${item.label} at current playhead`}
                >
                  <Plus size={11} style={{ display: "inline", marginRight: 2 }} />
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {props.cameraLayoutRegions && props.cameraLayoutRegions.length > 0 && (
          <div className={styles.row}>
            <span>Timeline switches</span>
            <div className={styles.regions}>
              {props.cameraLayoutRegions.map((region) => (
                <div key={region.id} className={styles.region}>
                  <div className={styles.regionHeading}>
                  <button type="button" onClick={() => props.onSeekMs?.(region.startMs)}>
                    {region.id.startsWith("camera-quiet-") ? "Quiet moment" : region.layoutPreset.replaceAll("-", " ")}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${region.layoutPreset} segment`}
                    onClick={() => props.onRemoveLayoutSegment?.(region.id)}
                  >
                    <Trash2 size={11} />
                  </button>
                  </div>
                  {props.onUpdateLayoutSegment && <div className={styles.regionTimes}>
                    <label>Start (s)<input type="number" aria-label={`Start of ${region.id}`} min={0} step={.1}
                      max={region.endMs / 1000 - .1} value={Number((region.startMs / 1000).toFixed(1))}
                      onChange={event => props.onUpdateLayoutSegment?.(region.id, { startMs: Number(event.target.value) * 1000 })} /></label>
                    <label>End (s)<input type="number" aria-label={`End of ${region.id}`} min={region.startMs / 1000 + .1} step={.1}
                      max={props.durationMs ? props.durationMs / 1000 : undefined} value={Number((region.endMs / 1000).toFixed(1))}
                      onChange={event => props.onUpdateLayoutSegment?.(region.id, { endMs: Number(event.target.value) * 1000 })} /></label>
                  </div>}
                </div>
              ))}
            </div>
          </div>
        )}
        </details>
      </> : <>
        <InspectorSection title="Screen framing" description="Adjust the space around your recording.">
        <InspectorRange label="Padding" ariaLabel="Screen padding" value={props.padding} min={0} max={maxCanvasPadding}
          display={`${Math.round(props.padding / 5)}%`} onChange={props.onPadding} onCommit={props.onCommit} />
        <InspectorRange label="Corners" ariaLabel="Screen corner radius" value={props.radius} min={0} max={40}
          disabled={props.preset === "split-screen"} display={`${props.radius}px`} onChange={props.onRadius} onCommit={props.onCommit} />
        <div className={styles.row}><span>Backdrop</span><div className={styles.swatches}>
          {["#202124", "#303238", "#44464e", "#101114"].map(color => <button type="button" key={color} aria-label={`Set backdrop ${color}`}
            aria-pressed={props.background === color} style={{ background: color }} onClick={() => props.onBackground(color)} />)}
          <label className={styles.color}>Custom<input type="color" aria-label="Custom backdrop color" value={/^#[0-9a-f]{6}$/i.test(props.background) ? props.background : "#303238"}
            onChange={event => props.onBackground(event.target.value)} /></label>
        </div></div>
        <p className={styles.note}>Framed layouts keep your complete screen visible. Split screen fills its panel and crops the edges.</p>
        </InspectorSection>
      </>}
    </div>
  </section>;
}
