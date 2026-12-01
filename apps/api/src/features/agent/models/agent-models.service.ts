import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';

import { TtlCache } from '@/infrastructure/datasource/cache/ttl-cache';
import { MARKET_FETCH } from '@/infrastructure/datasource/datasource.constants';

import type { AgentModel } from './agent-model.types';

// OpenRouter's list of models is public and needs no key. A model that can't call tools can't do what the chat does, so it isn't offered.
const MODELS_URL = 'https://openrouter.ai/api/v1/models';
const KEPT_MS = 60 * 60_000;

const modelSchema = z.object({
  id: z.string(),
  name: z.string(),
  context_length: z.number().nullish(),
  pricing: z.object({ prompt: z.string().nullish(), completion: z.string().nullish() }).partial().nullish(),
  supported_parameters: z.array(z.string()).nullish(),
});
const listSchema = z.object({ data: z.array(modelSchema) });

const perMillion = (price: string | null | undefined) => {
  const perToken = Number(price);
  return price && Number.isFinite(perToken) ? perToken * 1_000_000 : null;
};

export function modelOf(raw: z.infer<typeof modelSchema>): AgentModel {
  const prompt = perMillion(raw.pricing?.prompt);
  return {
    id: raw.id,
    name: raw.name,
    provider: raw.id.split('/')[0] ?? 'unknown',
    contextLength: raw.context_length ?? null,
    promptPricePerM: prompt,
    outputPricePerM: perMillion(raw.pricing?.completion),
    isFree: prompt === 0 || raw.id.endsWith(':free'),
  };
}

export const canCallTools = (raw: z.infer<typeof modelSchema>) => (raw.supported_parameters ?? []).includes('tools');

@Injectable()
export class AgentModels {
  private readonly cache = new TtlCache<AgentModel[]>(KEPT_MS, () => this.load());

  constructor(@Inject(MARKET_FETCH) private readonly send: typeof fetch) {}

  /// The models the chat can use, as OpenRouter lists them now. Empty when OpenRouter can't be reached and none were ever read.
  async list(): Promise<AgentModel[]> {
    return (await this.cache.get()) ?? [];
  }

  private async load(): Promise<AgentModel[]> {
    const response = await this.send(MODELS_URL, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`OpenRouter's models answered ${response.status}`);
    const { data } = listSchema.parse(await response.json());
    return data.filter(canCallTools).map(modelOf);
  }
}
