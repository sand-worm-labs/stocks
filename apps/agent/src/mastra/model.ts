import type { Config } from "../config";
import {
  APP_TITLE,
  MODEL_PROXY_PATH,
  OPENROUTER_PROVIDER,
  OPENROUTER_URL,
} from "../constants";
import { anonymousId } from "../lib/identity";

// Who the model is run for: the model they chose, their login on Sandworm and their id
export type ModelChoice = {
  model: string;
  sandwormToken: string;
  ownerId: string;
};

// Where the model is called, and with what key: a stand-in in a test, OpenRouter with this app's own key, or else Sandworm's proxy as the person
function endpointFor(config: Config, sandwormToken: string) {
  if (config.modelUrl) return { url: config.modelUrl, apiKey: sandwormToken };
  if (config.openrouterApiKey)
    return { url: OPENROUTER_URL, apiKey: config.openrouterApiKey };
  return {
    url: `${config.sandwormApiUrl}${MODEL_PROXY_PATH}`,
    apiKey: sandwormToken,
  };
}

/// The model as an agent takes it
export function modelFor(
  config: Config,
  { model, sandwormToken }: ModelChoice
) {
  const id: `${string}/${string}` = `${OPENROUTER_PROVIDER}/${model}`;
  return {
    id,
    ...endpointFor(config, sandwormToken),
    headers: { "X-Title": APP_TITLE },
  };
}

/// Tells OpenRouter one person's calls apart without naming them
export const providerOptionsFor = ({ ownerId }: ModelChoice) => ({
  openrouter: { user: anonymousId(ownerId) },
});
