import { PiCaretLeft } from "react-icons/pi";

import { AppLink } from "@/components/AppLink/AppLink";

// The way back to all of them, before a strategy's name
export function StrategiesCrumb() {
  return (
    <p className="text-ink-400 flex flex-none items-center gap-3 text-sm">
      <AppLink
        route="portfolios"
        className="hover:text-ink-100 transition-colors max-sm:-m-2 max-sm:p-2"
      >
        {/* On a phone an arrow back, so the name has the row */}
        <PiCaretLeft aria-hidden="true" size={18} className="sm:hidden" />
        <span className="max-sm:sr-only">Strategies</span>
      </AppLink>
      <span aria-hidden="true" className="max-sm:hidden">
        /
      </span>
    </p>
  );
}
