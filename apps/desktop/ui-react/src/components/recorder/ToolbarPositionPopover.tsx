import { Move } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";

type Edge = "top" | "right" | "bottom" | "left";

export function ToolbarPositionPopover({ open, onOpenChange, edge, onSelect }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  edge: Edge;
  onSelect: (edge: Edge) => void;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button type="button" className="foom-recorder-control" aria-label="Toolbar position" title="Toolbar position">
          <Move size={18} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side={edge === "top" ? "bottom" : edge === "left" ? "right" : edge === "right" ? "left" : "top"}
        align="center" sideOffset={12}
        className="foom-position-popover w-[264px] rounded-2xl border border-white/10 bg-[#17181a] p-3 text-white"
      >
        <p className="mb-3 text-xs font-semibold">Toolbar position</p>
        <div className="grid grid-cols-4 gap-1.5">
          {(["top", "bottom", "left", "right"] as const).map(position => (
            <button key={position} type="button" data-testid={`launch-tray-position-${position}`}
              aria-pressed={edge === position}
              onClick={() => { onSelect(position); onOpenChange(false); }}
              className="foom-position-option">
              <span className="foom-position-preview" data-edge={position} aria-hidden="true" />
              <span>{position}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
