import {
  rateEvidence,
  verdictOf,
  type EvidenceLine,
} from "@/features/research/evidence";
import { researchResultSchema } from "@/features/research/research-result";

// Three years, ahead of everything, in every run
const line: EvidenceLine = {
  kind: "evidence",
  days: 756,
  plain: false,
  heldBack: null,
  equal: { cagr: 0.1, total: 0.33, maxDrawdown: -0.3 },
  latest: {
    days: 226,
    from: "2026-01-02",
    strategy: 0.12,
    equal: 0.08,
    bench: 0.05,
  },
  regimes: [
    { kind: "falling", count: 3, strategy: -0.03, market: -0.08 },
    { kind: "rising", count: 6, strategy: 0.09, market: 0.08 },
  ],
  nudges: [
    { id: "start-21", ahead: true },
    { id: "start-63", ahead: true },
    { id: "cost-doubled", ahead: false },
  ],
  tried: 3,
  t: 2.5,
  bar: 2.13,
};

const made = {
  cagr: 0.16,
  benchCagr: 0.09,
  maxDrawdown: -0.28,
};

const passed = (of: EvidenceLine, result = made) =>
  rateEvidence(of, result).checks.map(check => check.passed);

describe("how much the past says for a plan", () => {
  it("holds up only when every check passes", () => {
    const evidence = rateEvidence(line, made);
    expect(evidence.rating).toBe("holds-up");
    expect(passed(line)).toEqual(["yes", "yes", "yes", "yes", "yes"]);
    expect(verdictOf(evidence)).toEqual({ tone: "good", label: "Holds up" });
    expect(evidence.periods).toBe(
      "In 3-month stretches it averaged: +9.0% in 6 rising ones (S&P 500 +8.0%); −3.0% in 3 falling ones (S&P 500 −8.0%)."
    );
    expect(evidence.caveat).toContain("not a chance of profit");
  });

  it("is weak when it is behind the market, equal parts, the latest stretch or its own nudges", () => {
    expect(rateEvidence(line, { ...made, cagr: 0.05 }).rating).toBe("weak");
    const behindEqual = { ...line, equal: { ...line.equal!, cagr: 0.2 } };
    expect(rateEvidence(behindEqual, made).rating).toBe("weak");
    const behindLately = {
      ...line,
      latest: { ...line.latest!, strategy: 0.01 },
    };
    expect(rateEvidence(behindLately, made).rating).toBe("weak");
    const fragile = {
      ...line,
      nudges: [
        { id: "start-21", ahead: true },
        { id: "start-63", ahead: false },
      ],
    };
    expect(rateEvidence(fragile, made).rating).toBe("weak");
  });

  it("counts a shallower worst fall for no less return as adding something", () => {
    const sameReturn = { ...line, equal: { ...line.equal!, cagr: 0.16 } };
    expect(passed(sameReturn, { ...made, maxDrawdown: -0.2 })[1]).toBe("yes");
    expect(passed(sameReturn, { ...made, maxDrawdown: -0.29 })[1]).toBe("no");
  });

  it("can't tell when the lead could be luck, or there is too little to go on", () => {
    expect(rateEvidence({ ...line, t: 1.9 }, made).rating).toBe("cant-tell");
    const short = rateEvidence({ ...line, days: 400 }, made);
    expect(short.rating).toBe("cant-tell");
    expect(short.caveat).toContain("Under 2 years");
  });

  it("can't tell for a plan that is equal parts already, or with the latest days unseen", () => {
    const plain = { ...line, plain: true, equal: null };
    expect(rateEvidence(plain, made).rating).toBe("cant-tell");
    expect(passed(plain)[1]).toBe("unknown");

    const unseen = {
      ...line,
      latest: null,
      heldBack: { days: 226, from: "2026-01-02" },
    };
    expect(rateEvidence(unseen, made).rating).toBe("cant-tell");
    expect(passed(unseen)[2]).toBe("unknown");
    expect(rateEvidence(unseen, made).checks[2]!.text).toContain("2026-01-02");
  });

  it("reads a test under a year over the whole of it", () => {
    const short = rateEvidence(
      { ...line, days: 60, nudges: [] },
      { ...made, isShort: true, total: 0.04, benchTotal: 0.01 }
    );
    expect(short.checks[0]!.text).toContain("+4.0% vs +1.0% over the test");
    expect(short.checks[3]!.passed).toBe("unknown");
  });

  it("fits in what a result may hold", () => {
    const schema = researchResultSchema.shape.evidence;
    for (const of of [line, { ...line, days: 60, heldBack: null }])
      expect(schema.safeParse(rateEvidence(of, made)).success).toBe(true);
  });
});
