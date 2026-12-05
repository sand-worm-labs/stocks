import { describe, expect, it } from "vitest";

import { readConfig } from "../../src/config";
import { modelFor } from "../../src/mastra/model";

const choice = { model: "openrouter/auto", sandwormToken: "s", ownerId: "o" };

describe("where the model is called", () => {
  it("is OpenRouter, with this app's own key, when it has one", () => {
    const config = readConfig({
      OPENROUTER_API_KEY: "k",
      SANDWORM_API_URL: "https://sandworm/api",
    });
    expect(modelFor(config, choice)).toMatchObject({
      url: "https://openrouter.ai/api/v1",
      apiKey: "k",
    });
  });

  it("is Sandworm's proxy, as the person, when it has none", () => {
    const config = readConfig({ SANDWORM_API_URL: "https://sandworm/api" });
    expect(modelFor(config, choice)).toMatchObject({
      url: "https://sandworm/api/model-proxy",
      apiKey: "s",
    });
  });

  it("is OpenRouter, on the person's own key, when the API sent one", () => {
    const config = readConfig({ OPENROUTER_API_KEY: "k" });
    const theirs = { ...choice, modelKey: "theirs" };
    expect(modelFor(config, theirs)).toMatchObject({
      url: "https://openrouter.ai/api/v1",
      apiKey: "theirs",
    });
  });

  it("can't start with no way to reach a model", () => {
    expect(() => readConfig({})).toThrow(/OPENROUTER_API_KEY/);
  });
});
