import { PiSparkleFill } from "react-icons/pi";

export function RecommendedTag() {
  return (
    <span className="text-mark bg-mark-soft flex flex-none items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium">
      <PiSparkleFill aria-hidden="true" />
      Recommended
    </span>
  );
}
