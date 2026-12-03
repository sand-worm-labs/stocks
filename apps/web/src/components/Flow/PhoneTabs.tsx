"use client";

import { type ReactNode, useEffect, useState } from "react";
import { PiChartPieSlice, PiSparkle } from "react-icons/pi";

import { ASK_AGENT_EVENT } from "@/lib/agent/ask";
import { cn } from "@/lib/utils";

export type PhoneTab = "strategy" | "chat";

const TABS = [
  { id: "strategy", label: "Strategy", icon: PiChartPieSlice },
  { id: "chat", label: "Chat", icon: PiSparkle },
] as const;

// Below the width where the agent docks beside the page, there is room for one of the two at a time
export function usePhoneTab() {
  const [tab, setTab] = useState<PhoneTab>("strategy");

  // A button on the page that asks the agent something takes the person to where the answer will be
  useEffect(() => {
    const showChat = () => setTab("chat");
    window.addEventListener(ASK_AGENT_EVENT, showChat);
    return () => window.removeEventListener(ASK_AGENT_EVENT, showChat);
  }, []);

  return [tab, setTab] as const;
}

type PhoneTabsProps = {
  current: PhoneTab;
  onChange: (tab: PhoneTab) => void;
};

// At the bottom, within the thumb's reach. They take the place of the app's own bottom tabs (see BottomNav) while on such a page.
export function PhoneTabs({ current, onChange }: PhoneTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Strategy and chat"
      data-phone-tabs
      className="border-border-secondary bg-block-surface dark:border-border-tertiary fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] select-none lg:hidden"
    >
      <div className="flex h-16">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={id === current}
            onClick={() => onChange(id)}
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
              id === current ? "text-ink-100" : "text-ink-400"
            )}
          >
            <span
              className={cn(
                "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
                id === current && "bg-hover-bg dark:bg-white/10"
              )}
            >
              <Icon size={22} aria-hidden="true" />
            </span>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

// The page's side of the two. Covered, it is only made invisible, so it is still where the person left it when they come back.
export function PageColumn({
  isCovered,
  children,
}: {
  isCovered: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-6", isCovered && "max-lg:invisible")}>
      {children}
    </div>
  );
}
