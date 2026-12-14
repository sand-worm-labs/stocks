import { CompanyService } from "@/features/company/company.service";
import type { StockProfilesService } from "@/features/market/profiles/stock-profiles.service";
import type { NewsService } from "@/features/news/news.service";
import type { NewsCompany } from "@/features/news/news.types";
import { SecService } from "@/infrastructure/datasource/sec/sec.service";
import { YahooService } from "@/infrastructure/datasource/yahoo/yahoo.service";

import { json } from "../../support/fake-fetch";

const today = new Date().toISOString().slice(0, 10);

function answer(url: string) {
  if (url.endsWith("company_tickers.json"))
    return json({
      "0": { cik_str: 1045810, ticker: "NVDA", title: "NVIDIA CORP" },
    });
  if (url.includes("/submissions/CIK0001045810.json"))
    return json({
      filings: {
        recent: {
          form: ["8-K", "10-Q"],
          filingDate: [today, today],
          items: ["4.02,9.01", ""],
          accessionNumber: ["0001-26-000001", "0001-26-000002"],
          primaryDocument: ["report.htm", "quarter.htm"],
        },
      },
    });
  return new Response("not found", { status: 404 });
}

const HACKED = {
  title: "Nvidia says it was hacked",
  url: "https://example.com/n",
  date: today,
  kind: "hack" as const,
  provider: "Currents",
};

function setUp({
  respond = answer,
  isNewsDown = false,
}: {
  respond?: (url: string) => Response;
  isNewsDown?: boolean;
} = {}) {
  const asked: { url: string; headers: Record<string, string> }[] = [];
  const send = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    asked.push({
      url,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return respond(url);
  }) as typeof fetch;
  const searched: NewsCompany[] = [];
  const news = {
    read: async (company: NewsCompany) => {
      searched.push(company);
      if (isNewsDown) return { headlines: [] };
      return { headlines: [HACKED], checkedOn: today };
    },
  } as unknown as NewsService;
  const profiles = {
    isUnlisted: async (ticker: string) => ticker === "PRIVATE",
  } as unknown as StockProfilesService;
  const company = new CompanyService(
    new SecService(send),
    news,
    new YahooService(send),
    profiles
  );
  return { company, asked, searched };
}

describe("what is known of a company", () => {
  const before = { ...process.env };
  afterEach(() => {
    process.env = { ...before };
  });

  it("asks the SEC nothing, and says filings weren't checked, without an address to give it", async () => {
    delete process.env.SEC_CONTACT_EMAIL;
    const { company, asked } = setUp({ isNewsDown: true });

    expect(await company.readWarnings("NVDA", "NVIDIA Corporation")).toEqual({
      warnings: [],
      goodNews: [],
      isFilingsChecked: false,
      isNewsChecked: false,
    });
    expect(await company.readAccounts("NVDA")).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("gives the SEC an address to reach us at, and searches the news for what headlines call it", async () => {
    process.env.SEC_CONTACT_EMAIL = "team@example.com";
    const { company, asked, searched } = setUp();

    const found = await company.readWarnings("NVDA", "NVIDIA Corporation");

    expect(found.isFilingsChecked).toBe(true);
    expect(found.isNewsChecked).toBe(true);
    expect(found.newsCheckedOn).toBe(today);
    expect(found.warnings.map(({ source }) => source)).toEqual([
      "SEC filing",
      "News",
    ]);
    expect(found.warnings[0]!.url).toBe(
      "https://www.sec.gov/Archives/edgar/data/1045810/000126000001/report.htm"
    );
    expect(searched).toEqual([{ ticker: "NVDA", names: ["NVIDIA"] }]);
    for (const { headers } of asked)
      expect(headers["User-Agent"]).toContain("team@example.com");
  });

  it("fetches a company's figures once, however often they are read", async () => {
    process.env.SEC_CONTACT_EMAIL = "team@example.com";
    const { company, asked } = setUp({
      respond: url => {
        if (url.includes("companyfacts"))
          return json({ facts: { "us-gaap": {} } });
        if (url.includes("events=split"))
          return json({ chart: { result: [{}] } });
        return answer(url);
      },
    });

    await company.readAccounts("NVDA");
    await company.readAccounts("NVDA");

    const fetched = asked.filter(({ url }) => url.includes("companyfacts"));
    expect(fetched).toHaveLength(1);
  });

  it("says filings weren't checked when the SEC can't be reached", async () => {
    process.env.SEC_CONTACT_EMAIL = "team@example.com";
    const { company } = setUp({
      respond: () => new Response("busy", { status: 503 }),
      isNewsDown: true,
    });

    const found = await company.readWarnings("NVDA", "NVIDIA");

    expect(found.isFilingsChecked).toBe(false);
    expect(await company.readAccounts("NVDA")).toEqual([]);
  });
});
