import { useId, type ReactNode } from "react";
import "./inspector-controls.css";

export function InspectorSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="inspector-section"><header><h3>{title}</h3>{description && <p>{description}</p>}</header><div className="inspector-section-body">{children}</div></section>;
}

export function InspectorRange({ label, ariaLabel, value, min, max, step = 1, display, disabled, onChange, onCommit }: {
  label: string; ariaLabel?: string; value: number; min: number; max: number; step?: number;
  display?: string; disabled?: boolean; onChange: (value: number) => void; onCommit: () => void;
}) {
  const id = useId();
  return <div className="inspector-range" data-disabled={disabled || undefined}>
    <div><label htmlFor={id}>{label}</label><output htmlFor={id}>{display ?? value}</output></div>
    <input id={id} type="range" aria-label={ariaLabel ?? label} value={value} min={min} max={max} step={step}
      disabled={disabled} onChange={e => onChange(Number(e.target.value))}
      onPointerUp={onCommit} onPointerCancel={onCommit} onKeyUp={onCommit} onBlur={onCommit} />
  </div>;
}

export function InspectorToggle({ label, description, checked, disabled, onChange }: {
  label: string; description?: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void;
}) {
  const descriptionId = useId();
  return <label className="inspector-toggle" data-disabled={disabled || undefined}>
    <span><strong>{label}</strong>{description && <small id={descriptionId}>{description}</small>}</span>
    <input type="checkbox" aria-label={label} aria-describedby={description ? descriptionId : undefined} checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
  </label>;
}
