"use client";

import { useEffect, useState } from "react";

import type { NotebookRef } from "@/lib/notebook/view";
import {
  NOT_READ,
  type NotebookReading,
  notifyNotebookRevised,
  watchNotebook,
} from "@/lib/notebook/watch-notebook";

// Without a notebook there is nothing to read
export function useNotebookView(ref: NotebookRef | undefined) {
  const workspaceId = ref?.workspaceId;
  const documentId = ref?.documentId;
  const revision = ref?.revision ?? 0;
  const [read, setRead] = useState<NotebookReading & { documentId?: string }>(
    NOT_READ
  );

  useEffect(() => {
    if (!workspaceId || !documentId) return;
    return watchNotebook({ workspaceId, documentId }, reading =>
      setRead({ ...reading, documentId })
    );
  }, [workspaceId, documentId]);

  useEffect(() => {
    if (documentId) notifyNotebookRevised(documentId, revision);
  }, [documentId, revision]);

  // What was read of another notebook is not this one's
  return read.documentId === documentId ? read : NOT_READ;
}
