import { afterEach, describe, expect, it, vi } from "vitest";

import { describeError, logger, setLogLevel } from "../../src/lib/log";

describe("the log", () => {
  afterEach(() => {
    setLogLevel("info");
    vi.restoreAllMocks();
  });

  it("writes one line of JSON that says when, how bad, where and what", () => {
    const write = vi.spyOn(console, "log").mockImplementation(() => {});
    logger("chat").info("Answered", { requestId: "r1", ms: 12 });

    const line = JSON.parse(String(write.mock.calls[0]?.[0]));
    expect(line).toMatchObject({
      level: "info",
      context: "chat",
      message: "Answered",
      requestId: "r1",
      ms: 12,
    });
    expect(Date.parse(line.time)).not.toBeNaN();
  });

  it("writes problems where problems go", () => {
    const problems = vi.spyOn(console, "error").mockImplementation(() => {});
    logger("chat").warn("Slow");
    logger("chat").error("Broke");
    expect(problems).toHaveBeenCalledTimes(2);
  });

  it("leaves out what is below the level set", () => {
    const write = vi.spyOn(console, "log").mockImplementation(() => {});
    setLogLevel("warn");
    logger("chat").info("Quiet");
    expect(write).not.toHaveBeenCalled();
  });

  it("says what went wrong without the stack", () => {
    expect(describeError(new TypeError("bad"))).toEqual({
      error: "bad",
      name: "TypeError",
    });
    expect(describeError("plain")).toEqual({ error: "plain" });
  });
});
