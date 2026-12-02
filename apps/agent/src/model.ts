import type { Config } from "./config";
import { APP_TITLE, MODEL_PROXY_PATH, OPENROUTER_PROVIDER } from "./constants";
import { anonymousId } from "./identity";

// Who the model is run for: the model they chose, their login on Sandworm and their id
export type ModelChoice = {
  model: string;
  sandwormToken: string;
  ownerId: string;
};

/// The model as an agent takes it. It is reached through Sandworm's proxy as
/// the person, so their key, their spending limit and their workspace's
/// settings stay Sandworm's.
export function modelFor(
  config: Config,
  { model, sandwormToken }: ModelChoice
) {
  const id: `${string}/${string}` = `${OPENROUTER_PROVIDER}/${model}`;
  return {
    id,
    apiKey: sandwormToken,
    url: config.modelUrl ?? `${config.sandwormApiUrl}${MODEL_PROXY_PATH}`,
    headers: { "X-Title": APP_TITLE },
  };
}

/// Tells OpenRouter one person's calls apart without naming them
export const providerOptionsFor = ({ ownerId }: ModelChoice) => ({
  openrouter: { user: anonymousId(ownerId) },
});
