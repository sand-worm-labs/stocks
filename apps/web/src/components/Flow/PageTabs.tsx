"use client";

import { type ReactNode, useState } from "react";

import {
  type WorkspaceTab,
  WorkspaceTabs,
} from "@/components/Workspace/WorkspaceTabs";

type PageTabsProps = {
  title?: ReactNode;
  // The page's own tabs, each a link to another page; without them the page is one tab, called `label`
  links?: ReactNode;
  label?: string;
  sources?: ReactNode;
  chat: ReactNode;
  children: ReactNode;
};

const PAGE = "page";

/// A page beside the agent: the page, its sources and the chat, each a tab of its own. A new page starts on the page itself.
export function PageTabs({
  title,
  links,
  label = "Overview",
  sources,
  chat,
  children,
}: PageTabsProps) {
  const [current, setCurrent] = useState(PAGE);
  const tabs: WorkspaceTab[] = [
    {
      id: PAGE,
      label,
      isFromLinks: Boolean(links),
      content: <div className="flex flex-col gap-4">{children}</div>,
    },
  ];
  if (sources) tabs.push({ id: "sources", label: "Sources", content: sources });
  tabs.push({
    id: "chat",
    label: "Chat",
    isScrolledInside: true,
    content: chat,
  });

  return (
    <WorkspaceTabs
      title={title}
      links={links}
      tabs={tabs}
      current={current}
      onChange={setCurrent}
    />
  );
}
