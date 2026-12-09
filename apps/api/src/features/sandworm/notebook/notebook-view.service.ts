import { Injectable } from "@nestjs/common";

import { settings } from "@/config/settings";
import { SANDWORM_WEB_URL } from "@/features/research/sandworm-link";
import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import { readNotebookDoc } from "@/infrastructure/sandworm/notebook-doc";
import { SandwormError } from "@/infrastructure/sandworm/sandworm.client";

import { toNotebookView } from "./notebook-view-of";

type NotebookRef = { workspaceId: string; documentId: string };

// A person's notebook as it stands this moment, read as them
@Injectable()
export class NotebookViewService {
  constructor(
    private readonly sandworm: SandwormApi,
    private readonly session: SandwormSession
  ) {}

  /// The notebook shared by a link alone, which anyone can open without signing in to Sandworm, and nothing lists or searches. Sandworm shows
  /// the copy it takes as it is published, so this is asked for each time one is opened, and the link stays the same every time.
  async publishUnlisted(
    userId: string,
    { workspaceId, documentId }: NotebookRef
  ) {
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
    return { url: `${origin}/notebooks/${setDocumentUnlisted.slug}` };
  }

  async readView(userId: string, { workspaceId, documentId }: NotebookRef) {
    const { wsUrl } = settings().sandworm;
    const client = await this.sandworm.as(userId);
    const token = await this.session.tokenOf(userId);
    if (!wsUrl || !token)
      throw new SandwormError("Sandworm is not set up here", 503);

    // Sandworm refuses this to someone who may not see the notebook, and its socket needs the clock
    const { getDocument } = await client.graphql<{
      getDocument: { clock: number };
    }>(
      "query ($workspaceId: String!, $documentId: String!) { getDocument(workspaceId: $workspaceId, documentId: $documentId) { clock } }",
      { workspaceId, documentId }
    );
    const doc = await readNotebookDoc({
      wsUrl,
      token,
      documentId,
      clock: getDocument.clock,
    });
    return toNotebookView(doc);
  }
}
