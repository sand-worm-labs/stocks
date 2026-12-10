"use client";

import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PiCaretLeft } from "react-icons/pi";

import { cn } from "@/lib/utils";

import { useStudio } from "./NotebookLayout";
import { RAIL_BUTTON, useRail } from "./RailContext";

export type StudioSection = {
  id: string;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  // The icon's colour, so each tile is told apart at a glance
  tint: string;
  // Not there to be opened yet
  isLocked?: boolean;
  // What is in it so far, said under its name
  detail?: string;
  content: ReactNode;
};

type StudioTabsProps = {
  sections: StudioSection[];
  // The one that is open, or none: the tiles
  current: string | null;
  onChange: (id: string | null) => void;
};

function Tiles({ sections, onChange }: Omit<StudioTabsProps, "current">) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {sections.map(({ id, label, icon: Icon, tint, detail, isLocked }) => (
        <button
          key={id}
          type="button"
          disabled={isLocked}
          onClick={() => onChange(id)}
          className="border-border-secondary enabled:hover:bg-hover-bg dark:border-border-tertiary flex min-h-14 items-center gap-3 rounded-2xl border px-4 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Icon size={19} className={cn("flex-none", tint)} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{label}</span>
            {detail && (
              <span className="text-ink-400 truncate text-xs">{detail}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}

// The tiles as a column of icons, for when the studio is shut
function RailIcons({ sections, onChange }: Omit<StudioTabsProps, "current">) {
  const { slot, show } = useRail();
  if (!slot) return null;

  const open = (id: string) => {
    show();
    onChange(id);
  };

  return createPortal(
    sections.map(({ id, label, icon: Icon, tint, isLocked }) => (
      <button
        key={id}
        type="button"
        aria-label={`Open ${label}`}
        title={label}
        disabled={isLocked}
        onClick={() => open(id)}
        className={RAIL_BUTTON}
      >
        <Icon size={20} className={tint} />
      </button>
    )),
    slot
  );
}

// The studio's tiles, or the one thing opened from them. A section is drawn when it is first opened (a chart
// can't be drawn out of sight) and then kept, so coming back to it finds it as it was left.
export function StudioTabs({ sections, current, onChange }: StudioTabsProps) {
  const [opened, setOpened] = useState(current ? [current] : []);
  if (current && !opened.includes(current)) setOpened([...opened, current]);
  const open = sections.find(({ id }) => id === current);

  const { setNeedsRoom, headerSlot } = useStudio();
  useEffect(() => setNeedsRoom(Boolean(current)), [current, setNeedsRoom]);

  return (
    <div className="flex flex-col gap-4">
      <RailIcons sections={sections} onChange={onChange} />
      {open &&
        headerSlot &&
        createPortal(
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="Back to the studio"
            className="text-ink-400 hover:text-ink-100 flex max-w-full items-center gap-1.5"
          >
            <PiCaretLeft aria-hidden="true" className="flex-none" />
            <span className="truncate">
              Studio / <span className="text-ink-100">{open.label}</span>
            </span>
          </button>,
          headerSlot
        )}
      {!open && (
        <div className="print:hidden">
          <Tiles sections={sections} onChange={onChange} />
        </div>
      )}
      {sections.map(
        ({ id, label, content }) =>
          opened.includes(id) && (
            <section
              key={id}
              aria-label={label}
              hidden={id !== current}
              className="min-w-0"
            >
              {content}
            </section>
          )
      )}
    </div>
  );
}
