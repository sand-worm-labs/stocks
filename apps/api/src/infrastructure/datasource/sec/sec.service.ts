import { Inject, Injectable } from "@nestjs/common";
import { z } from "zod";

import { settings } from "@/config/settings";
import { RememberedCache } from "@/infrastructure/datasource/cache/ttl-cache";
import {
  MARKET_FETCH,
  SEC_DATA_URL,
  SEC_URL,
} from "@/infrastructure/datasource/datasource.constants";

const HOUR_MS = 60 * 60_000;
// The SEC allows ten requests a second. One after another with this between them stays well under it.
const SPACING_MS = 150;

const tickersSchema = z.record(
  z.object({ cik_str: z.number(), ticker: z.string(), title: z.string() })
);

const factSchema = z.object({
  start: z.string().optional(),
  end: z.string(),
  val: z.number(),
  filed: z.string(),
  form: z.string(),
});

const factsSchema = z.object({
  facts: z.object({
    "us-gaap": z
      .record(z.object({ units: z.record(z.array(factSchema)) }))
      .default({}),
  }),
});

const filingsSchema = z.object({
  filings: z.object({
    recent: z.object({
      form: z.array(z.string()),
      filingDate: z.array(z.string()),
      items: z.array(z.string()),
      accessionNumber: z.array(z.string()),
      primaryDocument: z.array(z.string()),
    }),
  }),
});

export type SecFact = z.infer<typeof factSchema>;
export type SecFacts = z.infer<typeof factsSchema>["facts"]["us-gaap"];

// One current report (an 8-K) and what it was filed about
export type SecFiling = { date: string; items: string[]; url: string };

// A company as the SEC lists it: the number it files under, and its name there
export type SecCompany = { cik: number; name: string };

// A director's or officer's report of their own dealings in the shares (a Form 4)
export type SecDealing = { accession: string; date: string; url: string };

// One entry of a company's list of filings, of the two forms that are read
type Report = {
  form: "8-K" | "4";
  date: string;
  items: string[];
  accession: string;
  document: string;
};

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Where a filing's document is kept: in a folder named by its number, without the dashes
function documentUrl(cik: number, accession: string, file: string) {
  const folder = accession.replaceAll("-", "");
  return `${SEC_URL}/Archives/edgar/data/${cik}/${folder}/${file}`;
}

/// What companies have filed with the SEC: their accounts as they reported them, and the events they had to announce. Free and official.
@Injectable()
export class SecService {
  private queue: Promise<unknown> = Promise.resolve();

  private readonly tickers = new RememberedCache<Map<string, SecCompany>>(
    24 * HOUR_MS,
    () => this.loadTickers()
  );
  private readonly reports = new RememberedCache<Report[]>(HOUR_MS, cik =>
    this.loadReports(Number(cik))
  );

  constructor(@Inject(MARKET_FETCH) private readonly send: typeof fetch) {}

  /// Whether there is an address to give the SEC, without which it isn't asked
  isSetUp() {
    return Boolean(settings().secContactEmail);
  }

  /// The company the SEC knows a ticker by. Undefined for one that doesn't file, such as a company listed elsewhere.
  async findCompany(ticker: string) {
    const tickers = await this.tickers.get("all");
    // The SEC writes a share class with a dash, as in BRK-B
    return tickers.get(ticker.toUpperCase().replace(".", "-"));
  }

  /// Every figure a company has filed. It runs to megabytes, so it is not kept here: whoever asks keeps what they work out of it.
  async getFacts(cik: number): Promise<SecFacts> {
    const padded = String(cik).padStart(10, "0");
    const found = await this.read(
      `${SEC_DATA_URL}/api/xbrl/companyfacts/CIK${padded}.json`
    );
    return factsSchema.parse(found).facts["us-gaap"];
  }

  /// The company's latest current reports, newest first
  async getFilings(cik: number): Promise<SecFiling[]> {
    const reports = await this.reports.get(String(cik));
    return reports
      .filter(({ form }) => form === "8-K")
      .map(({ date, items, accession, document }) => ({
        date,
        items,
        url: documentUrl(cik, accession, document),
      }));
  }

  /// The reports of dealings in the company's shares filed since a day, newest first
  async getDealings(cik: number, since: string): Promise<SecDealing[]> {
    const reports = await this.reports.get(String(cik));
    return reports
      .filter(({ form, date }) => form === "4" && date >= since)
      .map(({ date, accession, document }) => {
        // The address listed is a page drawn from the XML beside it, which is what can be read
        const file = document.split("/").at(-1)!;
        return { accession, date, url: documentUrl(cik, accession, file) };
      });
  }

  /// One filed document, as it was written
  async getDocument(url: string) {
    const response = await this.inTurn(url);
    return response.text();
  }

  private async loadTickers() {
    const listed = await this.read(`${SEC_URL}/files/company_tickers.json`);
    const rows = Object.values(tickersSchema.parse(listed));
    return new Map(
      rows.map(({ ticker, cik_str, title }) => [
        ticker,
        { cik: cik_str, name: title },
      ])
    );
  }

  private async loadReports(cik: number) {
    const padded = String(cik).padStart(10, "0");
    const found = await this.read(
      `${SEC_DATA_URL}/submissions/CIK${padded}.json`
    );
    const { recent } = filingsSchema.parse(found).filings;
    return recent.form.flatMap((form, i): Report[] => {
      if (form !== "8-K" && form !== "4") return [];
      return [
        {
          form,
          date: recent.filingDate[i]!,
          items: recent.items[i]!.split(","),
          accession: recent.accessionNumber[i]!,
          document: recent.primaryDocument[i]!,
        },
      ];
    });
  }

  private async read(url: string): Promise<unknown> {
    const response = await this.inTurn(url);
    return response.json();
  }

  // Requests take their turn, so a page asking about many companies at once doesn't go past what is allowed
  private inTurn(url: string): Promise<Response> {
    const answered = this.queue.then(() => this.request(url));
    this.queue = answered.catch(() => {}).then(() => wait(SPACING_MS));
    return answered;
  }

  private async request(url: string) {
    const { secContactEmail } = settings();
    if (!secContactEmail) throw new Error("SEC_CONTACT_EMAIL is not set");
    const response = await this.send(url, {
      headers: { "User-Agent": `Sandworm Stocks ${secContactEmail}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok)
      throw new Error(`The SEC answered ${response.status} for ${url}`);
    return response;
  }
}
