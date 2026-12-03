"use client";

import { type ReactNode, useState } from "react";

import { AgentPanelContext } from "@/components/Agent/AgentPanelContext";
import { AgentSpace } from "@/components/Agent/window/AgentSpace";
import { AgentWindow } from "@/components/Agent/window/AgentWindow";
import { SparkleAI } from "@/components/ui/sparkle-ai";

import { PageColumn, type PhoneTab, PhoneTabs, usePhoneTab } from "./PhoneTabs";

type AgentDockProps = { aside: ReactNode; children: ReactNode };

export function AgentDock({ aside, children }: AgentDockProps) {
  const [open, setOpen] = useState(false);
  // Not drawn until the first time it is opened, so it starts its conversation when it is wanted
  const [opened, setOpened] = useState(false);
  const [tab, setTab] = usePhoneTab();

  const showTab = (next: PhoneTab) => {
    if (next === "chat") setOpened(true);
    setTab(next);
  };

  const toggle = (next: boolean) => {
    if (next && !opened) {
      // The panel is drawn closed first and slid in once it has settled, so there is a closed state for it to slide out of and the slide does not share frames with drawing it
      setOpened(true);
      setTimeout(() => setOpen(true), 100);
      return;
    }
    setOpen(next);
  };

  return (
    <AgentSpace isOpen={open} isAnimated>
      <PhoneTabs current={tab} onChange={showTab} />
      <PageColumn isCovered={tab === "chat"}>{children}</PageColumn>
      {opened && (
        // A drawer when docked: its width opens from the right edge and closes again, in the same frames as the page's padding, so the
        // two never drift apart. Closed, it is still there, so its conversation is kept.
        <AgentWindow isOpen={open} isOnPhone={tab === "chat"} isDrawer>
          <AgentPanelContext value={{ close: () => toggle(false) }}>
            {aside}
          </AgentPanelContext>
        </AgentWindow>
      )}
      {!open && (
        <button
          type="button"
          onClick={() => toggle(true)}
          className="animate-fade-up border-border-secondary fixed right-6 bottom-6 z-30 hidden items-center gap-2.5 rounded-xl border bg-white py-1.5 pr-6 pl-3 text-sm font-medium text-black shadow-[0_4px_16px_rgba(15,15,15,0.14),0_1px_3px_rgba(15,15,15,0.1)] transition-shadow hover:shadow-[0_6px_22px_rgba(15,15,15,0.2),0_1px_3px_rgba(15,15,15,0.12)] lg:flex"
        >
          <SparkleAI size={32} />
          Ask the agent
        </button>
      )}
    </AgentSpace>
  );
}
