import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { settings } from '@/config/settings';
import { TtlCache } from '@/infrastructure/datasource/cache/ttl-cache';
import { createSandwormClient } from '@/infrastructure/sandworm/sandworm.client';

import type { AgentModel } from './agent-model.types';

const KEPT_MS = 60 * 60_000;

// What Sandworm sends for a model: its id and name, and OpenRouter's description of it as `details`
const modelSchema = z.object({
  id: z.string(),
  name: z.string(),
  details: z.object({
    contextLength: z.number().nullish(),
    pricing: z.object({ prompt: z.string().nullish(), completion: z.string().nullish() }).partial().nullish(),
  }),
});

const perMillion = (price: string | null | undefined) => {
  const perToken = Number(price);
  return price && Number.isFinite(perToken) ? perToken * 1_000_000 : null;
};

export function modelOf({ id, name, details }: z.infer<typeof modelSchema>): AgentModel {
  const prompt = perMillion(details.pricing?.prompt);
  return {
    id,
    name,
    provider: id.split('/')[0] ?? 'unknown',
    contextLength: details.contextLength ?? null,
    promptPricePerM: prompt,
    outputPricePerM: perMillion(details.pricing?.completion),
    isFree: prompt === 0 || id.endsWith(':free'),
  };
}

// The list of models is Sandworm's, which already keeps to those that can call tools, as the chat has to. It is asked as the person, so it is
// the same for everyone and is kept once, using whichever login asked last.
@Injectable()
export class AgentModels {
  private sandwormToken = '';
  private readonly cache = new TtlCache<AgentModel[]>(KEPT_MS, () => this.load());

  /// The models the chat can use. Empty without a login on Sandworm (the chat can't be run without one), or when Sandworm can't be reached and
  /// none were ever read.
  async list(sandwormToken: string | undefined): Promise<AgentModel[]> {
    if (!sandwormToken) return [];
    this.sandwormToken = sandwormToken;
    return (await this.cache.get()) ?? [];
  }

  private async load(): Promise<AgentModel[]> {
    const baseUrl = settings().sandworm.apiUrl;
    if (!baseUrl) throw new Error('SANDWORM_API_URL is not set, so Sandworm cannot be asked for its models');
    const models = await createSandwormClient({ baseUrl, token: this.sandwormToken }).models();
    return models.map((model) => modelOf(modelSchema.parse(model)));
  }
}
