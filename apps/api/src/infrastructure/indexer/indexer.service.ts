import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { z } from "zod";

import { settings } from "@/config/settings";

import type { Deployed } from "./indexer.types";

// The free query URL allows 3,000 queries a day, and one a minute is 1,440
const KEPT_MS = 60_000;
const PAGE = 1000;
const TIMEOUT_MS = 10_000;

const address = z.string().transform(value => value.toLowerCase());
const basketSchema = z.object({
  id: address,
  curator: address,
  name: z.string(),
  symbol: z.string(),
  ref: z.string(),
  isPrivate: z.boolean(),
  weighting: z.number(),
  stocks: z.array(address),
  weights: z.array(z.string()),
  createdAt: z.coerce.number(),
});
const vaultSchema = z.object({
  id: address,
  kind: z.enum(["vault", "fund"]),
  owner: address,
  details: z.string(),
  stocks: z.array(address),
  block: z.coerce.number(),
  createdAt: z.coerce.number(),
});
const pageSchema = z.object({
  data: z.object({
    baskets: z.array(basketSchema),
    vaults: z.array(vaultSchema),
  }),
});

const QUERY = `query Deployed($page: Int!, $basketsAfter: Bytes!, $vaultsAfter: Bytes!) {
  baskets(first: $page, orderBy: id, where: { id_gt: $basketsAfter }) {
    id curator name symbol ref isPrivate weighting stocks weights createdAt
  }
  vaults(first: $page, orderBy: id, where: { id_gt: $vaultsAfter }) {
    id kind owner details stocks block createdAt
  }
}`;

// Everything deployed, as the indexer has it. The app's database holds drafts only.
@Injectable()
export class IndexerService {
  private readonly logger = new Logger(IndexerService.name);
  private kept?: { at: number; deployed: Deployed };
  private asking?: Promise<Deployed>;

  async deployed(): Promise<Deployed> {
    const { url } = settings().indexer;
    // With no indexer set up there is nothing to list, and drafts still work
    if (!url) return { baskets: [], vaults: [] };
    const isFresh = this.kept && Date.now() - this.kept.at < KEPT_MS;
    if (isFresh) return this.kept!.deployed;

    this.asking ??= this.readAll(url).finally(() => {
      this.asking = undefined;
    });
    try {
      const deployed = await this.asking;
      this.kept = { at: Date.now(), deployed };
      return deployed;
    } catch (error) {
      this.logger.warn(`The indexer could not be read: ${String(error)}`);
      // An older answer beats none
      if (this.kept) return this.kept.deployed;
      throw new ServiceUnavailableException(
        "The list of what is deployed can't be read just now. Try again in a while"
      );
    }
  }

  // After something was just deployed, so the next read asks again
  forget() {
    if (this.kept) this.kept.at = 0;
  }

  private async readAll(url: string): Promise<Deployed> {
    const baskets: Deployed["baskets"] = [];
    const vaults: Deployed["vaults"] = [];
    let basketsAfter = "0x";
    let vaultsAfter = "0x";
    while (true) {
      const page = await this.readPage(url, { basketsAfter, vaultsAfter });
      baskets.push(
        ...page.baskets.map(({ id, ...basket }) => ({
          ...basket,
          address: id,
        }))
      );
      vaults.push(
        ...page.vaults.map(({ id, ...vault }) => ({ ...vault, address: id }))
      );
      const isMore =
        page.baskets.length === PAGE || page.vaults.length === PAGE;
      if (!isMore) return { baskets, vaults };
      basketsAfter = page.baskets.at(-1)?.id ?? basketsAfter;
      vaultsAfter = page.vaults.at(-1)?.id ?? vaultsAfter;
    }
  }

  private async readPage(
    url: string,
    after: { basketsAfter: string; vaultsAfter: string }
  ) {
    const body = JSON.stringify({
      query: QUERY,
      variables: { page: PAGE, ...after },
    });
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`it answered ${response.status}`);
    const answered = await response.json();
    return pageSchema.parse(answered).data;
  }
}
