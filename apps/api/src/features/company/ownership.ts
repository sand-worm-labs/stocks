// Reads a Form 4: what one director or officer did with the company's shares. Only dealings on the open market are counted, with their own
// money: shares given as pay, or taken to cover its tax, say nothing about what they think the shares are worth.

const BOUGHT = "P";
const SOLD = "S";

export type Dealing = {
  owner: string;
  // A director or officer, not only a large holder such as a fund
  isInsider: boolean;
  // In dollars
  bought: number;
  sold: number;
};

const tag = (xml: string, name: string) =>
  xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1]?.trim();

// A figure is written inside a value tag, sometimes beside a footnote
const valueOf = (xml: string, name: string) =>
  Number(tag(tag(xml, name) ?? "", "value")) || 0;

const isTrue = (written?: string) => written === "1" || written === "true";

function dollars(transactions: string[], code: string) {
  return transactions
    .filter(one => tag(one, "transactionCode") === code)
    .reduce((sum, one) => {
      const shares = valueOf(one, "transactionShares");
      const price = valueOf(one, "transactionPricePerShare");
      return sum + shares * price;
    }, 0);
}

export function readDealing(xml: string): Dealing {
  const transactions =
    xml.match(
      /<nonDerivativeTransaction>[\s\S]*?<\/nonDerivativeTransaction>/g
    ) ?? [];
  const isDirector = isTrue(tag(xml, "isDirector"));
  const isOfficer = isTrue(tag(xml, "isOfficer"));
  return {
    owner: tag(xml, "rptOwnerName") ?? "",
    isInsider: isDirector || isOfficer,
    bought: dollars(transactions, BOUGHT),
    sold: dollars(transactions, SOLD),
  };
}
