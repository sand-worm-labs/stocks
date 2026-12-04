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
  // Given once there is something in it: it is then listed under the tiles
  made?: { title: string; detail: string };
  content: ReactNode;
};

type StudioTabsProps = {
  sections: StudioSection[];
  // The one that is open, or none: the tiles and the list
  current: string | null;
  onChange: (id: string | null) => void;
};

function Tiles({ sections, onChange }: Omit<StudioTabsProps, "current">) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {sections.map(({ id, label, icon: Icon, tint, isLocked }) => (
        <button
          key={id}
          type="button"
          disabled={isLocked}
          onClick={() => onChange(id)}
          className="border-border-secondary enabled:hover:bg-hover-bg dark:border-border-tertiary flex min-h-12 items-center gap-3 rounded-3xl border px-4 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Icon size={19} className={cn("flex-none", tint)} />
          <span className="truncate">{label}</span>
        </button>
      ))}
    </div>
  );
}

// What has been made so far, each a click from being read
function MadeList({ sections, onChange }: Omit<StudioTabsProps, "current">) {
  const made = sections.filter(section => section.made);
  if (!made.length)
    return (
      <p className="text-ink-400 py-6 text-center text-[13px]">
        What gets made is listed here.
      </p>
    );

  return (
    <ul aria-label="Made so far" className="flex flex-col">
      {made.map(({ id, icon: Icon, tint, made: item }) => (
        <li key={id}>
          <button
            type="button"
            onClick={() => onChange(id)}
            className="hover:bg-hover-bg flex w-full items-center gap-4 rounded-2xl px-2 py-3 text-left transition-colors dark:hover:bg-white/5"
          >
            <Icon size={20} className={cn("flex-none", tint)} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm">{item!.title}</span>
              <span className="text-ink-400 truncate text-xs">
                {item!.detail}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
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

// The studio's tiles and what has been made, or the one thing opened from them. A section is drawn when it is first opened (a chart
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
        <div className="flex flex-col gap-4 print:hidden">
          <Tiles sections={sections} onChange={onChange} />
          <MadeList sections={sections} onChange={onChange} />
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
