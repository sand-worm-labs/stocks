import { SCALES } from "@/features/scorecard/scales";

// The split and ranking rules in Python, for the notebook's test: the same sums as features/playbook (measures.ts and shares.ts), which are
// what a purchase and a rebalance use. A test runs both on the same prices and holds them to the same answer. `days` is only given by the
// checks that nudge a measure's window.
export const METHOD_SHARES = `
from datetime import date

# How a figure becomes marks out of 100 (features/scorecard/scales.ts)
SCALES = ${JSON.stringify(SCALES)}

def momentum_of(series, days=252):
    if len(series) <= days:
        return None
    return series[-22] / series[-1 - days] - 1

def trend_of(series, days=200):
    if len(series) < days:
        return None
    return series[-1] / (sum(series[-days:]) / days) - 1

def volatility_of(series, days=63):
    if len(series) <= days:
        return None
    part = series[-1 - days:]
    moves = [part[i] / part[i - 1] - 1 for i in range(1, len(part))]
    average = sum(moves) / len(moves)
    return math.sqrt(sum((x - average) ** 2 for x in moves) / len(moves))

def accounts_on(rows, day):
    # What the company had on file before the day, unless it is too old to say anything
    found = None
    for row in rows:
        if row["filed"] < day:
            found = row
    if found is None or (date.fromisoformat(day) - date.fromisoformat(found["end"])).days > 200:
        return None
    return found

def quality_of(row, series):
    return None if row is None else row.get("quality")

def value_of(row, series):
    if row is None or not row.get("shares") or row.get("earnings") is None:
        return None
    found = row["earnings"] / (row["shares"] * series[-1])
    return found if abs(found) < 1 else None

def score_of(series, row, weights):
    # The scorecard's mark for price, business and value (features/scorecard/score.ts)
    swing = volatility_of(series)
    held = row or {}
    figures = {
        "momentum": momentum_of(series), "trend": trend_of(series),
        "volatility": None if swing is None else swing * math.sqrt(252),
        "quality": held.get("quality"), "salesGrowth": held.get("salesGrowth"),
        "earningsGrowth": held.get("earningsGrowth"), "owed": held.get("owed"),
        "earningsYield": value_of(row, series),
    }
    total = whole = 0.0
    for part in ("price", "business", "value"):
        marks = [max(0.0, min(100.0, (figures[m] - scale["none"]) / (scale["full"] - scale["none"]) * 100))
                 for m, scale in SCALES.items() if scale["part"] == part and figures[m] is not None]
        weight = weights.get(part, 1)
        if marks and weight > 0:
            total += sum(marks) / len(marks) * weight
            whole += weight
    return total / whole if whole else None

MEASURES = {"momentum": momentum_of, "trend": trend_of, "volatility": volatility_of}
ACCOUNT_MEASURES = {"quality": quality_of, "value": value_of}

def method_shares(past, rules, base, accounts=None, day=None):
    # Each stock's share of the money, from what is known up to today: \`base\` is what each gets when no rule splits or ranks
    found = {r["type"]: r for r in rules}
    cap, split, top = found.get("max-weight"), found.get("split"), found.get("pick-top")
    shares = base
    if split or top:
        chosen = list(base)
        if top:
            by = top["by"]
            if by == "score":
                weights = top.get("weights") or {}
                read = {s: score_of(past[s], accounts_on((accounts or {}).get(s, []), day), weights) for s in chosen}
            elif by in ACCOUNT_MEASURES:
                read = {s: ACCOUNT_MEASURES[by](accounts_on((accounts or {}).get(s, []), day), past[s]) for s in chosen}
            else:
                window = {"days": top["days"]} if "days" in top else {}
                read = {s: MEASURES[by](past[s], **window) for s in chosen}
            ranked = sorted([s for s in chosen if read[s] is not None], key=lambda s: read[s], reverse=by != "volatility")
            if len(ranked) >= top["count"]:
                chosen = ranked[:top["count"]]
        parts = [1.0] * len(chosen)
        if split:
            swings = [volatility_of(past[s]) for s in chosen]
            if all(swings):
                parts = [1 / swing for swing in swings]
        total, whole = sum(base.values()), sum(parts)
        shares = {s: 0.0 for s in base}
        for s, part in zip(chosen, parts):
            shares[s] = total * part / whole
    return {s: min(share, cap["limit"]) if cap else share for s, share in shares.items()}
`;
