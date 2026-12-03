"use client";

import type { ReactNode } from "react";

import { AgentSpace } from "@/components/Agent/window/AgentSpace";
import { AgentWindow } from "@/components/Agent/window/AgentWindow";

import { PageColumn, PhoneTabs, usePhoneTab } from "./PhoneTabs";

type AgentSplitProps = { aside: ReactNode; children: ReactNode };

// A page with the agent always there: beside it on a desktop, behind its own tab on a phone
export function AgentSplit({ aside, children }: AgentSplitProps) {
  const [tab, setTab] = usePhoneTab();

  return (
    <AgentSpace isOpen>
      <PhoneTabs current={tab} onChange={setTab} />
      <PageColumn isCovered={tab === "chat"}>{children}</PageColumn>
      <AgentWindow isOnPhone={tab === "chat"}>{aside}</AgentWindow>
    </AgentSpace>
  );
}
