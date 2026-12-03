"use client";

import { useEffect, useState } from "react";

import {
  loadNotebookView,
  type NotebookRef,
  type NotebookView,
} from "@/lib/notebook/view";

// How often the notebook is read again: closely while it is being worked in, and now and then otherwise, since an agent outside the app
// can come back to it without the page knowing
const LIVE_MS = 5000;
const QUIET_MS = 30_000;

export function useNotebookView(
  { workspaceId, documentId }: NotebookRef,
  isLive: boolean
) {
  const [view, setView] = useState<NotebookView>();
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    let isGone = false;
    const read = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await loadNotebookView({ workspaceId, documentId });
        if (isGone) return;
        setView(next);
        setHasFailed(false);
      } catch {
        // What was last read stays on screen
        if (!isGone) setHasFailed(true);
      }
    };
    void read();
    const timer = setInterval(read, isLive ? LIVE_MS : QUIET_MS);
    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, [workspaceId, documentId, isLive]);

  return { view, hasFailed };
}
