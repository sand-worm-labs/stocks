"use client";

import {
  type ComponentType,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { TAB } from "@/constants/tabs";
import { cn } from "@/lib/utils";

import { useStudio } from "./NotebookLayout";
import { RAIL_BUTTON, useRail } from "./RailContext";

export type StudioSection = {
  id: string;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  // The icon's colour, so each one is told apart at a glance
  tint: string;
  // Not there to be opened yet
  isLocked?: boolean;
  content: ReactNode;
};

type StudioTabsProps = {
  sections: StudioSection[];
  // The one asked for. With none, the first that can be opened is shown.
  current: string | null;
  onChange: (id: string) => void;
};

type ListProps = Omit<StudioTabsProps, "current">;

// Scrolls sideways where the panel is too narrow for them all, fading at the edge to say there is more
function Tabs({ sections, current, onChange }: StudioTabsProps) {
  const row = useRef<HTMLDivElement>(null);
  // A tab opened from elsewhere may be off the side of the row
  useEffect(() => {
    const selected = row.current?.querySelector('[aria-selected="true"]');
    selected?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [current]);

  return (
    <div
      ref={row}
      role="tablist"
      aria-label="Studio"
      className="border-border-secondary dark:border-border-tertiary flex overflow-x-auto overflow-y-hidden border-b [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] pr-8 [scrollbar-width:none] print:hidden"
    >
      {sections.map(({ id, label, isLocked }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === current}
          disabled={isLocked}
          onClick={() => onChange(id)}
          className={cn(
            TAB,
            "px-3 disabled:cursor-not-allowed disabled:opacity-40",
            id === current
              ? "border-ink-100 text-ink-100"
              : "text-ink-400 enabled:hover:text-ink-100 border-transparent"
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

// The sections as a column of icons, for when the studio is shut
function RailIcons({ sections, onChange }: ListProps) {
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

// The studio: a tab for each section. One is drawn when it is first opened (a chart can't be drawn out of sight) and then kept, so coming back
// to it finds it as it was left.
export function StudioTabs({ sections, current, onChange }: StudioTabsProps) {
  const available = sections.filter(({ isLocked }) => !isLocked);
  const asked = available.find(({ id }) => id === current);
  const shown = (asked ?? available[0])?.id ?? null;
  const [opened, setOpened] = useState<string[]>([]);
  if (shown && !opened.includes(shown)) setOpened([...opened, shown]);

  const { setNeedsRoom } = useStudio();
  // With nothing to read yet the panel stays narrow, and switching tabs doesn't move it
  const needsRoom = Boolean(shown);
  useEffect(() => setNeedsRoom(needsRoom), [needsRoom, setNeedsRoom]);

  return (
    <div className="flex flex-col gap-3">
      <RailIcons sections={sections} onChange={onChange} />
      <Tabs sections={sections} current={shown} onChange={onChange} />
      {sections.map(
        ({ id, label, content }) =>
          opened.includes(id) && (
            <section
              key={id}
              aria-label={label}
              hidden={id !== shown}
              className="min-w-0"
            >
              {content}
            </section>
          )
      )}
    </div>
  );
}
