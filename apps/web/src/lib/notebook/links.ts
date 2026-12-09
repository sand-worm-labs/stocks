import type { AgentMessage } from "@/types/agent";

import type { NotebookRef } from "./view";

const NOTEBOOK =
  /https?:\/\/[^\s)\]]+\/workspace\/([0-9a-f-]{36})\/documents\/([0-9a-f-]{36})[^\s)\]]*/gi;

export type NotebookLink = NotebookRef & { url: string };

export const isNotebookLink = (url: string) => url.match(NOTEBOOK) !== null;

/// The notebook a Sandworm link leads to, or nothing when it leads to none
export function readNotebookRef(url: string): NotebookRef | undefined {
  const [link] = findNotebookLinks(url);
  return link && { workspaceId: link.workspaceId, documentId: link.documentId };
}

const findNotebookLinks = (text: string): NotebookLink[] =>
  [...text.matchAll(NOTEBOOK)].map(([url, workspaceId, documentId]) => ({
    url,
    workspaceId: workspaceId!,
    documentId: documentId!,
  }));

// What a message says about notebooks: the one an agent worked in, and any it links to
function listAgentTexts({ from, blocks }: AgentMessage) {
  if (from !== "agent") return [];
  return blocks.flatMap(block => {
    if (block.type === "text") return [block.text];
    if (block.type === "sandworm-run" || block.type === "tool-run")
      return block.notebookUrl ? [block.notebookUrl] : [];
    return [];
  });
}

/// Where each notebook of a conversation is drawn: once, after the last message that is about it
export function mapNotebooksByMessage(messages: AgentMessage[]) {
  const latest = new Map<string, NotebookLink & { messageId: string }>();
  for (const message of messages)
    for (const link of listAgentTexts(message).flatMap(findNotebookLinks))
      latest.set(link.documentId, { ...link, messageId: message.id });

  const placed = new Map<string, NotebookLink[]>();
  for (const { messageId, ...link } of latest.values())
    placed.set(messageId, [...(placed.get(messageId) ?? []), link]);
  return placed;
}

/// Whether Sandworm's agent is still working in this notebook
export const isBeingResearched = (
  messages: AgentMessage[],
  { documentId }: NotebookRef
) =>
  messages.some(({ blocks }) =>
    blocks.some(
      block =>
        block.type === "sandworm-run" &&
        block.status === "running" &&
        Boolean(block.notebookUrl?.includes(documentId))
    )
  );

/// How many things have been done in this notebook, which going up says it has changed
export const listNotebookSteps = (
  messages: AgentMessage[],
  { documentId }: NotebookRef
) =>
  messages
    .flatMap(({ blocks }) => blocks)
    .reduce((count, block) => {
      if (block.type !== "tool-run") return count;
      if (!block.notebookUrl?.includes(documentId)) return count;
      return count + block.steps.length;
    }, 0);
