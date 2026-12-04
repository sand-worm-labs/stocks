import { describe, expect, it } from "vitest";

import type { Config } from "../../../src/config";
import { answerInTime } from "../../../src/mastra/agents/answer-in-time";

const config = { maxSeconds: 100, maxSteps: 5 } as Config;

describe("keeping room to answer", () => {
  it("leaves the tools while there is time and there are steps", () => {
    const prepare = answerInTime(config, Date.now());

    expect(prepare({ stepNumber: 0 })).toBeUndefined();
  });

  it("allows no more calls on the last step, or when time is nearly out", () => {
    const fresh = answerInTime(config, Date.now());
    const late = answerInTime(config, Date.now() - 80_000);

    expect(fresh({ stepNumber: 4 })).toEqual({ toolChoice: "none" });
    expect(late({ stepNumber: 1 })).toEqual({ toolChoice: "none" });
  });
});
