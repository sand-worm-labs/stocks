import { AgentModels, canCallTools, modelOf } from '@/features/agent/models/agent-models.service';

const raw = (over: Record<string, unknown> = {}) => ({
  id: 'anthropic/claude-sonnet-4.5',
  name: 'Claude Sonnet 4.5',
  context_length: 200_000,
  pricing: { prompt: '0.000003', completion: '0.000015' },
  supported_parameters: ['tools', 'temperature'],
  ...over,
});

const reply = (body: unknown, ok = true) => async () => ({ ok, status: ok ? 200 : 503, json: async () => body }) as Response;

describe('the models the chat can be run on', () => {
  it('says the price for a million tokens and who makes the model', () => {
    const model = modelOf(raw());
    expect(model).toMatchObject({ provider: 'anthropic', contextLength: 200_000, outputPricePerM: 15 });
    expect(model.promptPricePerM).toBeCloseTo(3);
    expect(model.isFree).toBe(false);
  });

  it('calls a model free when it costs nothing or is the free version', () => {
    expect(modelOf(raw({ pricing: { prompt: '0', completion: '0' } })).isFree).toBe(true);
    expect(modelOf(raw({ id: 'meta-llama/llama:free' })).isFree).toBe(true);
  });

  it('knows a model that can call tools from one that cannot', () => {
    expect(canCallTools(raw())).toBe(true);
    expect(canCallTools(raw({ supported_parameters: ['temperature'] }))).toBe(false);
  });

  it('offers only the models that can call tools', async () => {
    const models = new AgentModels(reply({ data: [raw(), raw({ id: 'a/no-tools', supported_parameters: [] })] }) as typeof fetch);
    expect((await models.list()).map(({ id }) => id)).toEqual(['anthropic/claude-sonnet-4.5']);
  });

  it('gives an empty list when OpenRouter cannot be reached and nothing was ever read', async () => {
    const models = new AgentModels(reply({}, false) as typeof fetch);
    expect(await models.list()).toEqual([]);
  });
});
