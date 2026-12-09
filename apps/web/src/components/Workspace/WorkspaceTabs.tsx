"use client";

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import { TAB } from "@/constants/tabs";
import { useScreenTop } from "@/hooks/use-screen-top";
import { ASK_AGENT_EVENT } from "@/lib/agent/ask";
import { cn } from "@/lib/utils";

export type WorkspaceTab = {
  id: string;
  label: string;
  // Not there to be opened yet
  isLocked?: boolean;
  // The chat brings its own header and scrolls itself; everything else is scrolled by the tab
  isScrolledInside?: boolean;
  // Drawn from the start though not shown, as the chat is: it runs the research while another tab is open
  isAlwaysDrawn?: boolean;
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
  const [opened, setOpened] = useState(() => [
    current,
    ...tabs.filter(({ isAlwaysDrawn }) => isAlwaysDrawn).map(({ id }) => id),
  ]);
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

      {tabs.map(({ id, label, isScrolledInside, content }) => {
        if (!opened.includes(id)) return null;
        const isShown = id === current;
        if (isScrolledInside)
          return (
            <ScreenPanel key={id} label={label} isShown={isShown}>
              {content}
            </ScreenPanel>
          );
        return (
          <section
            key={id}
            role="tabpanel"
            aria-label={label}
            hidden={!isShown}
            // Last, as the class too: a panel's own display would otherwise win over the attribute
            className={cn("flex flex-col gap-6", !isShown && "hidden")}
          >
            {content}
          </section>
        );
      })}
    </div>
  );
}

type ScreenPanelProps = {
  label: string;
  isShown: boolean;
  children: ReactNode;
};

// The chat scrolls itself, so it is given what is left of the screen below the tabs, never more: its box ends where the page's bottom
// padding starts (above the bottom tabs on a phone), so only what it says scrolls, never the page around it
function ScreenPanel({ label, isShown, children }: ScreenPanelProps) {
  const ref = useRef<HTMLElement>(null);
  const top = useScreenTop(ref, isShown);

  return (
    <section
      ref={ref}
      role="tabpanel"
      aria-label={label}
      hidden={!isShown}
      // A custom property isn't one of CSSProperties' keys, so the style is cast to it
      style={{ "--screen-top": `${top}px` } as CSSProperties}
      className={cn(
        "bg-block-surface flex min-h-[24rem] flex-col overflow-hidden rounded-3xl",
        "h-[calc(100dvh-var(--screen-top)-5.5rem-env(safe-area-inset-bottom))] md:h-[calc(100dvh-var(--screen-top)-4rem)]",
        !isShown && "hidden"
      )}
    >
      {children}
    </section>
  );
}
