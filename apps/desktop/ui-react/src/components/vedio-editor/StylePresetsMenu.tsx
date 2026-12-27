import { useState } from "react";
import { Check, Pencil, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  deleteStylePreset,
  type EditorStylePreset,
  loadStylePresets,
  renameStylePreset,
  saveCustomStylePreset,
  type StylePresetSnapshot,
} from "@/lib/stylePresets";

interface StylePresetsMenuProps {
  currentStyle: StylePresetSnapshot;
  onApplyPreset: (preset: EditorStylePreset) => void;
}

export function StylePresetsMenu({ currentStyle, onApplyPreset }: StylePresetsMenuProps) {
  const [open, setOpen] = useState(false);
  const [presets, setPresets] = useState<EditorStylePreset[]>(() => loadStylePresets());
  const [draftName, setDraftName] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setPresets(loadStylePresets());
      setEditingId(null);
    }
  };

  const handleSave = () => {
    const trimmed = draftName.trim();
    if (!trimmed) {
      toast.error("Enter a preset name first.");
      return;
    }
    const created = saveCustomStylePreset(trimmed, currentStyle);
    setPresets(loadStylePresets());
    setActiveId(created.id);
    setDraftName("");
    toast.success(`Saved preset "${created.name}"`);
  };

  const handleCommitRename = (preset: EditorStylePreset) => {
    const trimmed = editingName.trim();
    setEditingId(null);
    if (!trimmed || trimmed === preset.name) return;
    setPresets(renameStylePreset(preset.id, trimmed));
    toast.success(`Renamed preset to "${trimmed}"`);
  };

  const handleApply = (preset: EditorStylePreset) => {
    onApplyPreset(preset);
    setActiveId(preset.id);
    setOpen(false);
    toast.success(`Applied "${preset.name}"`);
  };

  const handleDelete = (preset: EditorStylePreset) => {
    setPresets(deleteStylePreset(preset.id));
    if (activeId === preset.id) setActiveId(null);
    if (editingId === preset.id) setEditingId(null);
    toast.success(`Deleted "${preset.name}"`);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="style-presets-trigger"
          className="flex h-7 items-center gap-1 rounded-[6px] px-2 text-[11px] font-medium text-[#a3a3a3] hover:text-[#f5f5f5] hover:bg-[#292929] transition-colors duration-150"
          title="Style presets"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Presets
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-72 border border-[#303030] bg-[#171717] p-2 rounded-[10px] shadow-xl z-50"
        align="start"
      >
        <div className="px-1.5 pb-1.5 text-[11px] font-medium text-[#737373]">Style presets</div>
        <div className="max-h-56 space-y-1 overflow-y-auto pr-0.5">
          {presets.map((preset) => {
            const isActive = activeId === preset.id;
            const isEditing = editingId === preset.id;
            return (
              <div
                key={preset.id}
                className="flex items-center gap-1.5 rounded-[7px] px-1.5 py-1 hover:bg-[#242424] transition-colors"
              >
                {isEditing ? (
                  <input
                    type="text"
                    autoFocus
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={() => handleCommitRename(preset)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCommitRename(preset);
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    aria-label="Rename preset"
                    className="h-6 min-w-0 flex-1 rounded bg-[#101010] px-1.5 text-[12px] text-[#f5f5f5] outline-none ring-1 ring-[#b6a5ff]/60"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => handleApply(preset)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span
                      className="h-5 w-7 shrink-0 rounded-[4px] border border-white/15"
                      style={{ background: preset.style.wallpaper }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-[12px] text-[#e5e5e5]">{preset.name}</span>
                    {isActive && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-[#b6a5ff]" />}
                  </button>
                )}
                {!preset.builtin && !isEditing && (
                  <>
                    <button
                      type="button"
                      aria-label={`Rename preset ${preset.name}`}
                      onClick={() => {
                        setEditingId(preset.id);
                        setEditingName(preset.name);
                      }}
                      className="rounded p-1 text-[#737373] hover:bg-[#333333] hover:text-[#f5f5f5]"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete preset ${preset.name}`}
                      onClick={() => handleDelete(preset)}
                      className="rounded p-1 text-[#737373] hover:bg-[#333333] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex items-center gap-1.5 border-t border-[#262626] pt-2">
          <input
            type="text"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSave();
            }}
            placeholder="Save current style…"
            aria-label="New preset name"
            className="h-7 min-w-0 flex-1 rounded-[6px] border border-[#303030] bg-[#101010] px-2 text-[11px] text-[#f5f5f5] placeholder:text-[#737373] outline-none focus:border-[#b6a5ff]/60"
          />
          <button
            type="button"
            onClick={handleSave}
            className="h-7 shrink-0 rounded-[6px] bg-[#f5f5f5] px-2.5 text-[11px] font-semibold text-[#141414] hover:bg-[#e5e5e5]"
          >
            Save
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
