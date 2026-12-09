"use client";

import { type ReactNode, useEffect, useState } from "react";

import { TAB } from "@/constants/tabs";
import { ASK_AGENT_EVENT } from "@/lib/agent/ask";
import { cn } from "@/lib/utils";

export type WorkspaceTab = {
  id: string;
  label: string;
  // Not there to be opened yet
  isLocked?: boolean;
  // The chat brings its own header and scrolls itself; everything else is scrolled by the tab
  isScrolledInside?: boolean;
  // Opened from `links` instead of a button of its own: a page's own content, whose tabs are links to its other pages
  isFromLinks?: boolean;
  content: ReactNode;
};

type WorkspaceTabsProps = {
  // The row above the tabs: the strategy's name, where it is and what to do next
  title?: ReactNode;
  // Tabs that are pages of their own (an AppLink each), put first. Clicking one shows the tab marked `isFromLinks`; the current page's
  // link looks chosen only while that tab is shown.
  links?: ReactNode;
  // Shown under the tabs whichever is open, such as how far the research has got
  banner?: ReactNode;
  tabs: WorkspaceTab[];
  current: string;
  onChange: (id: string) => void;
};

const CHAT = "chat";

/// A strategy, one thing at a time behind tabs, drawn as the market pages are. A tab is drawn when it is first opened (a chart
/// can't be drawn out of sight) and then kept, so coming back to it finds it as it was left.
export function WorkspaceTabs({
  title,
  links,
  banner,
  tabs,
  current,
  onChange,
}: WorkspaceTabsProps) {
  const [opened, setOpened] = useState([current]);
  const linksTab = tabs.find(({ isFromLinks }) => isFromLinks);
  if (!opened.includes(current)) setOpened([...opened, current]);

  // A button anywhere that asks the agent something takes the person to where the answer will be
  useEffect(() => {
    const showChat = () => onChange(CHAT);
    window.addEventListener(ASK_AGENT_EVENT, showChat);
    return () => window.removeEventListener(ASK_AGENT_EVENT, showChat);
  }, [onChange]);

  return (
    <div className="flex flex-col gap-6">
      {title && <div className="print:hidden">{title}</div>}

      <div
        role="tablist"
        aria-label="Strategy"
        className="border-border-secondary dark:border-border-tertiary -mx-4 flex flex-none gap-1 overflow-x-auto border-b px-4 md:mx-0 md:px-0 print:hidden"
      >
        {links && linksTab && (
          <div
            data-shown={linksTab.id === current}
            onClickCapture={() => onChange(linksTab.id)}
            className="group/links flex gap-1"
          >
            {links}
          </div>
        )}
        {tabs
          .filter(({ isFromLinks }) => !isFromLinks)
          .map(({ id, label, isLocked }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={id === current}
              disabled={isLocked}
              onClick={() => onChange(id)}
              className={cn(
                TAB,
                "disabled:cursor-not-allowed disabled:opacity-40",
                id === current
                  ? "border-ink-100 text-ink-100"
                  : "text-ink-400 enabled:hover:text-ink-100 border-transparent"
              )}
            >
              {label}
            </button>
          ))}
      </div>

      {banner && <div className="empty:hidden">{banner}</div>}

      {tabs.map(
        ({ id, label, isScrolledInside, content }) =>
          opened.includes(id) && (
            <section
              key={id}
              role="tabpanel"
              aria-label={label}
              hidden={id !== current}
              className={cn(
                isScrolledInside
                  ? // The chat scrolls itself, so it is given the screen's height rather than the page's
                    "bg-block-surface flex h-[calc(100dvh-14rem)] min-h-[28rem] flex-col overflow-hidden rounded-3xl"
                  : "flex flex-col gap-6",
                // Last, as the class too: a panel's own display would otherwise win over the attribute
                id !== current && "hidden"
              )}
            >
              {content}
            </section>
          )
      )}
    </div>
  );
}
