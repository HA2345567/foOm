export function ToolbarSeparator({ vertical = false }: { vertical?: boolean }) {
  return (
    <div
      className="foom-recorder-separator"
      data-vertical={vertical ? "true" : "false"}
      aria-hidden="true"
    />
  );
}
