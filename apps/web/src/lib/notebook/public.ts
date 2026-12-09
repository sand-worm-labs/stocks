import { call } from "@/lib/strategies/client";

import { readNotebookRef } from "./links";

/// The address anyone can open the notebook at, with no Sandworm login: Sandworm publishes it unlisted, so only people given the link see it.
/// Sandworm shows the copy taken when it was published, so this is asked for each time, and gives the same link each time.
export async function findPublicNotebookUrl(url: string) {
  const ref = readNotebookRef(url);
  if (!ref) return url;
  const { url: shared } = await call<{ url: string }>(
    `/api/sandworm/notebooks/${ref.workspaceId}/${ref.documentId}/public`,
    "POST"
  );
  return shared;
}
