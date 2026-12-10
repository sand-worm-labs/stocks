"use client";

import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PiCaretLeft, PiCaretRight } from "react-icons/pi";

import { TRADING_SECTION } from "@/constants/studio";
import { TAB } from "@/constants/tabs";
import { WORKSPACE_ROW } from "@/constants/workspace";
import { cn } from "@/lib/utils";

import { useStudio } from "./NotebookLayout";
import { RAIL_BUTTON, useRail } from "./RailContext";

export type StudioSection = {
  id: string;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  // The icon's colour, so each one is told apart at a glance
  tint: string;
  // A tab of its own beside Overview, instead of a line in it
  isTab?: boolean;
  // Not there to be opened yet
  isLocked?: boolean;
  // What is in it so far, said at the end of its line
  detail?: string;
  content: ReactNode;
};

type StudioTabsProps = {
  sections: StudioSection[];
  // The one that is open, or none: the overview
  current: string | null;
  onChange: (id: string | null) => void;
};

type ListProps = Omit<StudioTabsProps, "current">;

// A strategy that trades has an overview of its own to show; one being made has only the lines
const { id: OVERVIEW, label: OVERVIEW_LABEL } = TRADING_SECTION.overview;

function Tabs({ sections, current, onChange }: StudioTabsProps) {
  const hasOverview = sections.some(({ id }) => id === OVERVIEW);
  const tabs = [
    { id: OVERVIEW, label: OVERVIEW_LABEL, isLocked: false },
    ...sections.filter(({ isTab }) => isTab),
  ];

  return (
    <div
      role="tablist"
      aria-label="Studio"
      className="border-border-secondary dark:border-border-tertiary flex border-b print:hidden"
    >
      {tabs.map(({ id, label, isLocked }) => {
        const isShown = id === (current ?? OVERVIEW);
        const target = id === OVERVIEW && !hasOverview ? null : id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={isShown}
            disabled={isLocked}
            onClick={() => onChange(target)}
            className={cn(
              TAB,
              "disabled:cursor-not-allowed disabled:opacity-40",
              isShown
                ? "border-ink-100 text-ink-100"
                : "text-ink-400 enabled:hover:text-ink-100 border-transparent"
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

// Everything else, a line each, in the overview
function Lines({ sections, onChange }: ListProps) {
  return (
    <ul className="flex flex-col print:hidden">
      {sections
        .filter(({ id, isTab }) => !isTab && id !== OVERVIEW)
        .map(({ id, label, icon: Icon, tint, detail, isLocked }) => (
          <li key={id}>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => onChange(id)}
              className={cn(
                WORKSPACE_ROW,
                "min-h-11 disabled:cursor-not-allowed disabled:opacity-40"
              )}
            >
              <Icon size={19} className={cn("flex-none", tint)} />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              {detail && (
                <span className="text-ink-400 truncate text-xs">{detail}</span>
              )}
              <PiCaretRight aria-hidden="true" className="text-ink-400" />
            </button>
          </li>
        ))}
    </ul>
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

// The studio: three tabs, the overview with a line for everything else, or the one thing opened from it. A section is drawn when it is
// first opened (a chart can't be drawn out of sight) and then kept, so coming back to it finds it as it was left.
export function StudioTabs({ sections, current, onChange }: StudioTabsProps) {
  const [opened, setOpened] = useState(current ? [current] : []);
  if (current && !opened.includes(current)) setOpened([...opened, current]);

  const open = sections.find(({ id }) => id === current);
  const overview = sections.find(({ id }) => id === OVERVIEW);
  const isOnOverview = !open || open.id === OVERVIEW;
  const isOnTab = isOnOverview || Boolean(open.isTab);

  const { setNeedsRoom, headerSlot } = useStudio();
  // The tabs share one width, so switching between them doesn't move the panel
  const needsRoom = isOnTab ? Boolean(overview) : true;
  useEffect(() => setNeedsRoom(needsRoom), [needsRoom, setNeedsRoom]);

  return (
    <div className="flex flex-col gap-3">
      <RailIcons sections={sections} onChange={onChange} />
      {open &&
        !isOnTab &&
        headerSlot &&
        createPortal(
          <button
            type="button"
            onClick={() => onChange(overview ? OVERVIEW : null)}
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
      {isOnTab && (
        <Tabs sections={sections} current={current} onChange={onChange} />
      )}
      {isOnOverview && <Lines sections={sections} onChange={onChange} />}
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
