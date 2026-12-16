import { Injectable, Logger } from "@nestjs/common";

import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { SANDWORM_WEB_URL } from "@/features/research/sandworm-link";
import { findNotebookAt } from "@/features/strategies/notebooks/notebook-at";
import { SandwormError } from "@/infrastructure/sandworm/sandworm.client";

import { PublishedLinks } from "./published-links.service";

type NotebookRef = { workspaceId: string; documentId: string };

// Publishes a person's notebook unlisted: anyone with the link reads it without signing in to Sandworm, and nothing lists or searches it.
// Sandworm shows the copy taken as it is published, so a notebook is published again after each change. The link stays the same.
@Injectable()
export class NotebookPublisher {
  private readonly logger = new Logger(NotebookPublisher.name);
  // One publish of a notebook at a time, as two first ones at once would each make a link and only one would last
  private readonly latest = new Map<string, Promise<string>>();
  private readonly notStarted = new Map<string, Promise<string>>();

  constructor(
    private readonly sandworm: SandwormApi,
    private readonly links: PublishedLinks
  ) {}

  /// The link to open it by: published again so it shows the latest copy, or, when that can't be done (their Sandworm login has run out),
  /// the link it was published at before. A notebook never published can't be opened without their login.
  async findLink(userId: string, notebook: NotebookRef) {
    try {
      return await this.publish(userId, notebook);
    } catch (error) {
      const kept = await this.links.find(userId, notebook.documentId);
      if (kept) return kept;
      throw error;
    }
  }

  /// The notebook's address for anyone. Asks made while one is waiting its turn share it, as it takes its copy after all of them.
  publish(userId: string, notebook: NotebookRef): Promise<string> {
    const key = `${userId}:${notebook.documentId}`;
    const waiting = this.notStarted.get(key);
    if (waiting) return waiting;

    const before = this.latest.get(key) ?? Promise.resolve();
    const start = () => {
      this.notStarted.delete(key);
      return this.send(userId, notebook);
    };
    const next = before.then(start, start);
    this.notStarted.set(key, next);
    this.latest.set(key, next);

    const forget = () => {
      if (this.latest.get(key) === next) this.latest.delete(key);
    };
    void next.then(forget, forget);
    return next;
  }

  /// For publishing no one asked for by hand: it never gets in the way of the work, so what goes wrong is only logged
  async publishQuietly(userId: string, url: string) {
    const found = findNotebookAt(url);
    if (!found) return undefined;
    const { workspaceId, id: documentId } = found;
    try {
      return await this.publish(userId, { workspaceId, documentId });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Notebook ${documentId} was not published: ${reason}`);
      return undefined;
    }
  }

  private async send(userId: string, { workspaceId, documentId }: NotebookRef) {
    const client = await this.sandworm.as(userId);
    const { setDocumentUnlisted } = await client.graphql<{
      setDocumentUnlisted: { slug: string | null };
    }>(
      `mutation ($workspaceId: String!, $documentId: String!) {
        setDocumentUnlisted(workspaceId: $workspaceId, documentId: $documentId) { slug }
      }`,
      { workspaceId, documentId }
    );
    if (!setDocumentUnlisted.slug)
      throw new SandwormError("Sandworm gave no link to share the notebook by");

    const origin = SANDWORM_WEB_URL().replace(/\/$/, "");
    const url = `${origin}/notebooks/${setDocumentUnlisted.slug}`;
    await this.links.keep(userId, documentId, url);
    return url;
  }
}
