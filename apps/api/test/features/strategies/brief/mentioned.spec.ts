import { findMentionedStocks } from "@/features/strategies/brief/mentioned";

import { market } from "../../../support/pipeline-fixtures";

describe("stocks a person names outright", () => {
  it("finds a company by its name in any case, and a ticker in capitals", () => {
    expect(
      findMentionedStocks("put some money into tesla and NVDA", market)
    ).toEqual(["NVDAc", "TSLAc"]);
  });

  it("finds nothing where none is named", () => {
    expect(findMentionedStocks("200 usdc", market)).toEqual([]);
    expect(findMentionedStocks("mondays. no fridays. no BOTH", market)).toEqual(
      []
    );
  });
});
