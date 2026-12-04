import { z } from "zod";

import { ZodPipe } from "@/core/pipes/zod.pipe";
import { rulesSchema } from "@/features/strategies/rules/spec";

const pipe = new ZodPipe(z.object({ rules: rulesSchema }));
const refusalOf = (rule: object) => () => pipe.transform({ rules: [rule] });

describe("a refused body", () => {
  it("names each part that is wrong in a rule", () => {
    const refused = refusalOf({
      type: "min-liquidity",
      amount: 0,
      symbol: "TSLAc",
    });
    expect(refused).toThrow("rules.0.amount: Number must be greater than 0");
    expect(refused).toThrow("'symbol'");
  });

  it("says when the type of rule isn't one there is", () => {
    expect(refusalOf({ type: "exempt" })).toThrow(
      "rules.0.type: Not a type there is"
    );
  });
});
