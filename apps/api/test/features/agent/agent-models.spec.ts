import { AgentModels, modelOf } from '@/features/agent/models/agent-models.service';

const raw = (over: Record<string, unknown> = {}) => ({
  id: 'anthropic/claude-sonnet-4.5',
  name: 'Claude Sonnet 4.5',
  details: { contextLength: 200_000, pricing: { prompt: '0.000003', completion: '0.000015' } },
  ...over,
});

describe('the models the chat can be run on', () => {
  it('says the price for a million tokens and who makes the model', () => {
    const model = modelOf(raw());
    expect(model).toMatchObject({ provider: 'anthropic', contextLength: 200_000, outputPricePerM: 15 });
    expect(model.promptPricePerM).toBeCloseTo(3);
    expect(model.isFree).toBe(false);
  });

  it('calls a model free when it costs nothing or is the free version', () => {
    expect(modelOf(raw({ details: { pricing: { prompt: '0', completion: '0' } } })).isFree).toBe(true);
    expect(modelOf(raw({ id: 'meta-llama/llama:free' })).isFree).toBe(true);
  });

  it('gives an empty list without a login on Sandworm', async () => {
    expect(await new AgentModels().list(undefined)).toEqual([]);
  });
});
