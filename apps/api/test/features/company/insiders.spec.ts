import { DataSource } from "typeorm";

import { InsiderFiling } from "@/features/company/entities/insider-filing.entity";
import { InsidersService } from "@/features/company/insiders.service";
import { readDealing } from "@/features/company/ownership";
import type { StockProfilesService } from "@/features/market/profiles/stock-profiles.service";
import { SecService } from "@/infrastructure/datasource/sec/sec.service";
import { dataSourceOptions } from "@/infrastructure/database/data-source";

import { json } from "../../support/fake-fetch";
import { ownDatabase } from "../../support/own-database";

const today = new Date().toISOString().slice(0, 10);

const transaction = (code: string, shares: number, price: number) => `
  <nonDerivativeTransaction>
    <transactionCoding><transactionCode>${code}</transactionCode></transactionCoding>
    <transactionAmounts>
      <transactionShares><value>${shares}</value></transactionShares>
      <transactionPricePerShare><value>${price}</value><footnoteId id="F1"/></transactionPricePerShare>
    </transactionAmounts>
  </nonDerivativeTransaction>`;

const report = (owner: string, role: string, transactions: string) => `
  <ownershipDocument>
    <reportingOwner>
      <reportingOwnerId><rptOwnerName>${owner}</rptOwnerName></reportingOwnerId>
      <reportingOwnerRelationship><${role}>1</${role}></reportingOwnerRelationship>
    </reportingOwner>
    <nonDerivativeTable>${transactions}</nonDerivativeTable>
  </ownershipDocument>`;

describe("a director's report of their dealings", () => {
  it("counts what was bought and sold on the open market, and not shares given as pay", () => {
    const xml = report(
      "DOE JANE",
      "isDirector",
      transaction("P", 100, 20) +
        transaction("A", 500, 0) +
        transaction("S", 10, 30) +
        transaction("F", 40, 30)
    );

    expect(readDealing(xml)).toEqual({
      owner: "DOE JANE",
      isInsider: true,
      bought: 2000,
      sold: 300,
    });
  });

  it("is not an insider's when it comes from a large holder alone", () => {
    const xml = report("A FUND", "isTenPercentOwner", transaction("P", 1, 1));
    expect(readDealing(xml).isInsider).toBe(false);
  });
});

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("who has been dealing in a company", () => {
  let dataSource: DataSource;
  const before = { ...process.env };
  const documents = [
    report("DOE JANE", "isDirector", transaction("P", 100, 20)),
    report("ROE RICHARD", "isOfficer", transaction("S", 10, 30)),
  ];

  beforeAll(async () => {
    process.env.SEC_CONTACT_EMAIL = "team@example.com";
    dataSource = await new DataSource({
      ...dataSourceOptions,
      url: await ownDatabase(url!, "stocks_insiders_test"),
    }).initialize();
  });
  afterAll(async () => {
    process.env = before;
    await dataSource.destroy();
  });
  beforeEach(() => dataSource.getRepository(InsiderFiling).clear());

  const profiles = {
    isUnlisted: async (ticker: string) => ticker === "PRIVATE",
  } as unknown as StockProfilesService;

  function setUp() {
    const fetched: string[] = [];
    const send = (async (input: string | URL | Request) => {
      const asked = String(input);
      if (asked.endsWith("company_tickers.json"))
        return json({
          "0": { cik_str: 7, ticker: "ACME", title: "ACME CORP" },
          "1": { cik_str: 8, ticker: "ANT", title: "ANTERO RESOURCES Corp" },
        });
      if (asked.includes("/submissions/"))
        return json({
          filings: {
            recent: {
              form: ["4", "4", "4"],
              filingDate: [today, today, "2020-01-01"],
              items: ["", "", ""],
              accessionNumber: ["0-1", "0-2", "0-3"],
              primaryDocument: ["xslF345X06/a.xml", "b.xml", "c.xml"],
            },
          },
        });
      fetched.push(asked);
      return new Response(documents[fetched.length - 1]);
    }) as typeof fetch;
    const sec = new SecService(send);
    const insiders = new InsidersService(dataSource, sec, profiles);
    return { insiders, fetched };
  }

  it("reads each recent filing once, from the XML beside the page listed", async () => {
    const { insiders, fetched } = setUp();

    const found = await insiders.read("ACME");
    await insiders.read("ACME");

    expect(found).toMatchObject({
      buyers: 1,
      bought: 2000,
      sellers: 1,
      sold: 300,
      latestBuy: { owner: "DOE JANE", date: today },
    });
    expect(fetched).toEqual([
      "https://www.sec.gov/Archives/edgar/data/7/01/a.xml",
      "https://www.sec.gov/Archives/edgar/data/7/02/b.xml",
    ]);
  });

  it("never reads another company's filings because it shares the ticker", async () => {
    const { insiders, fetched } = setUp();
    expect(await insiders.read("ANT", "Anthropic, PBC")).toBeUndefined();
    expect(fetched).toEqual([]);
  });

  it("says nothing of a company that doesn't file with the SEC, or isn't listed", async () => {
    const { insiders, fetched } = setUp();
    expect(await insiders.read("ELSEWHERE")).toBeUndefined();
    expect(await insiders.read("PRIVATE")).toBeUndefined();
    expect(fetched).toEqual([]);
  });
});
