import { PiArrowRight } from "react-icons/pi";

import { AppLink } from "@/components/AppLink/AppLink";
import { STARTER_IDEAS } from "@/constants/empty-state";

// Each opens the idea box with the words already in it, to change before sending: nothing is made by the click
export function StarterIdeas() {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-ink-400 text-sm font-medium">
        Or start from an idea
      </h3>
      <ul className="flex flex-col gap-2">
        {STARTER_IDEAS.map(({ label, idea }) => (
          <li key={label}>
            <AppLink
              route="brief"
              query={{ idea }}
              className="border-border hover:border-primary dark:border-border-tertiary group flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition-colors"
            >
              {label}
              <PiArrowRight
                aria-hidden="true"
                size={16}
                className="text-ink-400 group-hover:text-ink-100 flex-none transition-colors"
              />
            </AppLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
