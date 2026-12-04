import { PiCheckBold } from "react-icons/pi";

// A circle that fills with a tick when the tile around it holds a checked input
export function SelectedMark() {
  return (
    <span
      aria-hidden="true"
      className="border-border-tertiary group-has-checked:border-mark group-has-checked:bg-mark flex size-5 flex-none items-center justify-center rounded-full border transition-colors"
    >
      <PiCheckBold
        size={11}
        className="text-block-surface scale-50 opacity-0 transition-all duration-200 group-has-checked:scale-100 group-has-checked:opacity-100"
      />
    </span>
  );
}
