"use client";

import type { MouseEvent, ReactNode } from "react";

import { findPublicNotebookUrl } from "@/lib/notebook/public";

type PublicNotebookLinkProps = {
  // The notebook's own address in Sandworm, which asks for a Sandworm login. It stays the link's address, so it can be copied or opened another way.
  url: string;
  className?: string;
  children: ReactNode;
};

// A link to a notebook that opens it unlisted, so nobody needs a Sandworm login (and the wrong one never gets in the way). The tab is opened
// at once, which is what a browser lets through, and sent to the shared page when Sandworm has made it; if it can't, it goes to the notebook.
export function PublicNotebookLink({
  url,
  className,
  children,
}: PublicNotebookLinkProps) {
  const handleClick = async (event: MouseEvent<HTMLAnchorElement>) => {
    const isPlainClick =
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey;
    if (!isPlainClick) return;

    event.preventDefault();
    const tab = window.open("", "_blank");
    if (!tab) return void window.open(url, "_blank", "noopener,noreferrer");
    tab.opener = null;
    const shared = await findPublicNotebookUrl(url).catch(() => url);
    tab.location.href = shared;
  };

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      className={className}
    >
      {children}
    </a>
  );
}
