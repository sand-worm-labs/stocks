import { describe, expect, it } from "vitest";

import { countThatFit, MESSAGE_MAX_LENGTH } from "@/lib/agent/queue";

const long = (length: number) => "a".repeat(length);

describe("messages that waited", () => {
  it("all go together when they fit in one", () => {
    expect(countThatFit(["GOOGL", "SPCX", "ORCL"])).toBe(3);
  });

  it("go up to the most one message takes, counting the space between them", () => {
    const half = long(MESSAGE_MAX_LENGTH / 2 - 1);
    expect(countThatFit([half, half, "ORCL"])).toBe(2);
    expect(countThatFit([long(MESSAGE_MAX_LENGTH), "ORCL"])).toBe(1);
  });

  it("still send one that is too long by itself, so it is refused and said", () => {
    expect(countThatFit([long(MESSAGE_MAX_LENGTH + 1), "ORCL"])).toBe(1);
  });
});
