"use client";

import type { ReactNode } from "react";

import { AgentHeader } from "@/components/Agent/AgentHeader";
import { NotebookLayout } from "@/components/Workspace/NotebookLayout";
import { StudioTabs } from "@/components/Workspace/StudioTabs";
import { UnwrittenHeader } from "@/components/Workspace/UnwrittenHeader";
import {
  DRAFT_STATUS,
  STUDIO_SECTION,
  toLockedSection,
} from "@/constants/studio";

const SECTIONS = Object.values(STUDIO_SECTION).map(toLockedSection);
const nothing = () => {};

// A strategy before there is one: the studio it will be worked on in, with the ways to start it where the conversation goes
export function StartStudio({ children }: { children: ReactNode }) {
  return (
    <NotebookLayout
      initialTab="chat"
      title={<UnwrittenHeader name="New strategy" status={DRAFT_STATUS} />}
      chat={
        <div className="flex h-full min-h-0 flex-col">
          <AgentHeader />
          <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
            <div className="mx-auto w-full max-w-[820px]">{children}</div>
          </div>
        </div>
      }
      studio={
        <StudioTabs sections={SECTIONS} current={null} onChange={nothing} />
      }
    />
  );
}
