import type { ReactNode } from "react";

// The foot of a chat: the box to write in, and the reminder under it
export function ComposerDock({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-1.5 px-3 pt-2 pb-2">
      {children}
      <p className="text-ink-400 text-center text-[11px]">
        Sandworm can make mistakes, so double-check it.
      </p>
    </div>
  );
}
