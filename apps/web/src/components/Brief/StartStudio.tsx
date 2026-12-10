"use client";

import type { ReactNode } from "react";

import { AgentHeader } from "@/components/Agent/AgentHeader";
import { DraftHeading } from "@/components/Workspace/DraftHeading";
import { NotebookLayout } from "@/components/Workspace/NotebookLayout";
import { StudioTabs } from "@/components/Workspace/StudioTabs";
import { UnwrittenActions } from "@/components/Workspace/UnwrittenActions";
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
      heading={
        <DraftHeading
          name="New strategy"
          isReal={false}
          status={DRAFT_STATUS}
        />
      }
      actions={<UnwrittenActions />}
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
