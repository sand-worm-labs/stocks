// The checks that can say no, run in the same notebook with the same engine as the test. Each tries to take the result away: the same stocks
// in equal parts, the latest part of the period on its own, rising and falling markets apart, every setting nudged, and whether the days
// ahead are more than luck would give after this many tries. The notebook prints what it found; research/evidence.ts says what that comes to.

// The last part of a period, looked at on its own. The same share is what "keep the latest days unseen" leaves out of a test.
export const LATEST_SHARE = 0.3;

// Under these many trading days a stretch of 3 months is a rising or falling market for the S&P 500, not an ordinary one
const REGIME_DAYS = 63;
const REGIME_MOVE = 0.05;

// The comparison: the same stocks bought and kept in equal parts, with no rule of the plan but its buying days
export const EQUAL_PARTS = `
def figures(series):
    peak, worst = series[0], 0.0
    for x in series:
        peak = max(peak, x)
        worst = min(worst, x / peak - 1)
    return {"cagr": round((series[-1] / series[0]) ** (252 / (len(series) - 1)) - 1, 4), "total": round(series[-1] / series[0] - 1, 4), "maxDrawdown": round(worst, 4)}

def equal_parts(spacing=None, cost=None, first=0):
    return simulate_rules(rules=rules_of("schedule"), base={s: D["equalWeight"] for s in syms}, spacing=spacing, cost=cost, first=first)["values"]

# With no rule that changes what is held, the plan is equal parts already and there is nothing to set beside it
equal = None if D.get("plain") else equal_parts()
if equal:
    print(f"The same stocks in equal parts, with no rules: each 1.00 put in ended at {equal[-1]:.2f}.")
`;

export const buildHonestChecks = (marker: string) => `
from statistics import NormalDist

compare = equal or bench
against = "equal parts" if equal else "the S&P 500"
CUT = int(n * ${1 - LATEST_SHARE})

held_back = D.get("heldBack")
latest = None if held_back else {
    "days": n - 1 - CUT, "from": dates[CUT], "strategy": round(values[-1] / values[CUT] - 1, 4),
    "equal": round(equal[-1] / equal[CUT] - 1, 4) if equal else None, "bench": round(bench[-1] / bench[CUT] - 1, 4),
}

stretches = {}
for k in range((n - 1) // ${REGIME_DAYS}):
    a, b = k * ${REGIME_DAYS}, (k + 1) * ${REGIME_DAYS}
    market = bench[b] / bench[a] - 1
    kind = "rising" if market > ${REGIME_MOVE} else "falling" if market < -${REGIME_MOVE} else "flat"
    stretches.setdefault(kind, []).append((values[b] / values[a] - 1, market))
regimes = [{"kind": kind, "count": len(found), "strategy": round(mean([x for x, _ in found]), 4), "market": round(mean([y for _, y in found]), 4)}
           for kind, found in stretches.items()]

def scaled(factor):
    most = {"take-profit": 10}
    kinds = ("portfolio-stop", "stop-loss", "trailing-stop", "take-profit")
    return [dict(r, limit=min(r["limit"] * factor, most.get(r["type"], 0.99))) if r["type"] in kinds else r for r in RULES]

def changed_pick(**change):
    return [dict(r, **change) if r["type"] == "pick-top" else r for r in RULES]

# Each nudge is (its name, the plan run that way, what it is set against run the same way)
def nudges():
    for days in (21, 63):
        if n - days > ${REGIME_DAYS}:
            yield f"start-{days}", {"first": days}, compare[days:]
    spacings = [] if rule("schedule") else [("rebalance-sooner", max(1, EVERY // 2)), ("rebalance-later", EVERY * 2)]
    for name, spacing in spacings:
        yield name, {"spacing": spacing}, equal_parts(spacing=spacing) if equal else bench
    doubled = D["cost"] * 2
    yield "cost-doubled", {"cost": doubled}, equal_parts(cost=doubled) if equal else bench
    if any(r["type"] in ("portfolio-stop", "stop-loss", "trailing-stop", "take-profit") for r in RULES):
        yield "limits-tighter", {"rules": scaled(0.75)}, compare
        yield "limits-looser", {"rules": scaled(1.25)}, compare
    top = rule("pick-top")
    if top:
        if top["count"] > 1:
            yield "count-fewer", {"rules": changed_pick(count=top["count"] - 1)}, compare
        if top["count"] + 1 < len(syms):
            yield "count-more", {"rules": changed_pick(count=top["count"] + 1)}, compare
        # Accounts have no window to shorten
        shorter = {"momentum": 189, "trend": 150, "volatility": 42}.get(top["by"])
        if shorter:
            yield "window-shorter", {"rules": changed_pick(days=shorter)}, compare

tried_nudges = []
for name, change, other in nudges():
    run = simulate_rules(**change)["values"]
    tried_nudges.append({"id": name, "ahead": run[-1] / run[0] > other[-1] / other[0]})

gaps = [a - b for a, b in zip(daily(values), daily(compare))]
spread = math.sqrt(cov(gaps, gaps))
t = mean(gaps) / spread * math.sqrt(len(gaps)) if spread > 1e-12 else 0.0
tried = D.get("tried") or 1
# The bar a lead has to clear rises with every variant tried (a Bonferroni correction of a one-sided 5% test)
bar = NormalDist().inv_cdf(1 - 0.05 / tried)

evidence = {
    "kind": "evidence", "days": n, "plain": equal is None, "heldBack": held_back,
    "equal": figures(equal) if equal else None, "latest": latest, "regimes": regimes,
    "nudges": tried_nudges, "tried": tried, "t": round(t, 2), "bar": round(bar, 2),
}
ahead_in = sum(1 for one in tried_nudges if one["ahead"])
print(f"Set against {against}:")
print(f"  with a setting nudged, still ahead in {ahead_in} of {len(tried_nudges)} runs")
if latest:
    print(f"  the latest {latest['days']} trading days (from {latest['from']}): {pct(latest['strategy'])} vs {pct(compare[-1] / compare[CUT] - 1)}")
else:
    print(f"  the latest {held_back['days']} trading days (from {held_back['from']}) were kept unseen")
for one in regimes:
    print(f"  {one['count']} {one['kind']} stretches of 3 months: {pct(one['strategy'])} on average, the S&P 500 {pct(one['market'])}")
print(f"  lead over luck: {t:.2f}, with {bar:.2f} to clear after {tried} variants tried")
print("${marker}" + json.dumps(evidence, separators=(",", ":")))
`;

// The line of the comparison on the growth chart's own days, printed apart so no line is too long to be kept
export const buildEqualChart = (marker: string) => `
import plotly.graph_objects as go
from sandworm_theme import chart

if equal:
    fig = go.Figure()
    fig.add_trace(go.Scatter(x=[dates[i] for i in idx], y=[values[i] for i in idx], name="This strategy"))
    fig.add_trace(go.Scatter(x=[dates[i] for i in idx], y=[equal[i] for i in idx], name="Same stocks, equal parts"))
    chart(fig, title="Against the same stocks in equal parts", source="Source: Yahoo Finance daily closes, the test above")
    print("${marker}" + json.dumps({"kind": "equal", "values": [round(equal[i], 3) for i in idx]}, separators=(",", ":")))
else:
    print("This plan holds its stocks in equal parts already, so there is nothing to set it against but the market.")
`;
