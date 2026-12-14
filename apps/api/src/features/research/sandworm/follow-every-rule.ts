// Every rule of a strategy, followed day by day in NautilusTrader (installed in Sandworm's notebooks): orders, fills and each trade's cost as a
// real account sees them, with the whole portfolio in view before each order. It is the test: there is no other. It reads the variables the test
// cell sets before it, and its condition readings work as features/strategies/language/indicators.ts does. The test can be run again with
// other rules, settings or a later start, which is how the checks on it are made.
import { METHOD_SHARES } from "./method-cells";

export const FOLLOW_EVERY_RULE = `
${METHOD_SHARES}
# Every rule of the strategy, followed day by day in NautilusTrader: orders, fills and fees as a real account sees them, with the
# whole portfolio in view before each order.

RULES = D.get("rules") or []
# What the rules read: the days before the test, then the test's own. \`at\` counts from the test's first day, \`at + WARM\` from the first price.
BEFORE = D.get("before") or {}
history = {s: BEFORE.get(s, []) + closes[s] for s in closes}
WARM = len(BEFORE.get(D["benchmark"], []))
def rules_of(kind):
    return [r for r in RULES if r["type"] == kind]
def rule(kind):
    found = rules_of(kind)
    return found[0] if found else None

def reading(sym, at, ind):
    s, at = history.get(sym), at + WARM
    if not s or at >= len(s):
        return None
    k, d = ind["kind"], ind.get("days", 0)
    if k == "price":
        return s[at]
    if k in ("sma", "std-price"):
        if at < d - 1:
            return None
        part = s[at - d + 1:at + 1]
        m = sum(part) / d
        return m if k == "sma" else math.sqrt(sum((p - m) ** 2 for p in part) / d)
    if k == "ema":
        if at < d - 1:
            return None
        v, a = sum(s[:d]) / d, 2 / (d + 1)
        for i in range(d, at + 1):
            v = s[i] * a + v * (1 - a)
        return v
    if at < d:
        return None
    part = s[at - d:at + 1]
    moves = [part[i] / part[i - 1] - 1 for i in range(1, len(part))]
    if k == "return":
        return s[at] / s[at - d] - 1
    if k == "sma-return":
        return sum(moves) / len(moves)
    if k == "volatility":
        m = sum(moves) / len(moves)
        return math.sqrt(sum((x - m) ** 2 for x in moves) / len(moves))
    if k == "drawdown":
        peak, worst = part[0], 0.0
        for p in part:
            peak = max(peak, p)
            worst = min(worst, p / peak - 1)
        return worst
    if k == "rsi":
        up = sum(max(part[i] - part[i - 1], 0) for i in range(1, len(part)))
        down = sum(max(part[i - 1] - part[i], 0) for i in range(1, len(part)))
        return 50.0 if up == down == 0 else 100.0 if down == 0 else 100 - 100 / (1 + up / down)

def holds(c, at):
    if "all" in c:
        return all(holds(x, at) for x in c["all"])
    if "any" in c:
        return any(holds(x, at) for x in c["any"])
    left = reading(c["left"]["symbol"], at, c["left"]["indicator"])
    right = c["right"]["value"] if "value" in c["right"] else reading(c["right"]["symbol"], at, c["right"]["indicator"])
    if left is None or right is None:
        return False
    return left > right if c["op"] == ">" else left < right

def buy_day(at, sched, spacing, first):
    if not sched:
        return (at - first) % spacing == 0
    from datetime import date
    day = date.fromisoformat(dates[at])
    seen_before = at > 0 and date.fromisoformat(dates[at - 1])
    every, interval = sched["every"], sched.get("interval", 1)
    if every == "day":
        ok = True
    elif every == "week":
        ok = day.isoweekday() in sched["weekdays"]
    elif every in ("month", "quarter"):
        ok = day.day >= sched["day"] and (at == first or seen_before.day < sched["day"] or seen_before.month != day.month)
        ok = ok and (every == "month" or day.month % 3 == 1)
    else:
        ok = (day.month, day.day) >= (sched["month"], sched["day"]) and (at == first or (seen_before.month, seen_before.day) < (sched["month"], sched["day"]) or seen_before.year != day.year)
    if ok and interval > 1:
        start = date.fromisoformat(sched["from"])
        gap = {"day": (day - start).days, "week": (day - start).days // 7, "month": (day.year - start.year) * 12 + day.month - start.month,
               "quarter": ((day.year - start.year) * 12 + day.month - start.month) // 3, "year": day.year - start.year}[every]
        ok = gap % interval == 0
    return ok

# The test itself. Given nothing it is the plan as asked; the checks on it give other rules, shares, costs, spacing or a later first day.
def simulate_rules(rules=None, base=None, spacing=None, cost=None, first=0):
    rules = RULES if rules is None else rules
    base = w if base is None else base
    spacing = spacing or EVERY
    cost = D["cost"] if cost is None else cost
    def rules_of(kind):
        return [r for r in rules if r["type"] == kind]
    def rule(kind):
        found = rules_of(kind)
        return found[0] if found else None
    from bisect import bisect_left
    from decimal import Decimal
    from datetime import datetime, timezone
    from nautilus_trader.backtest.engine import BacktestEngine, BacktestEngineConfig
    from nautilus_trader.config import LoggingConfig
    from nautilus_trader.model.currencies import USD
    from nautilus_trader.model.data import Bar, BarType
    from nautilus_trader.model.enums import AccountType, OmsType, OrderSide
    from nautilus_trader.model.identifiers import InstrumentId, Symbol, Venue
    from nautilus_trader.model.instruments import Equity
    from nautilus_trader.model.objects import Money, Price, Quantity
    from nautilus_trader.trading.strategy import Strategy

    CAPITAL = 1_000_000.0
    scale = CAPITAL / (D.get("budget") or 1.0)
    venue = Venue("SIM")
    engine = BacktestEngine(BacktestEngineConfig(logging=LoggingConfig(bypass_logging=True)))
    engine.add_venue(venue=venue, oms_type=OmsType.NETTING, account_type=AccountType.CASH, base_currency=USD,
                     starting_balances=[Money(CAPITAL, USD)])
    times = [int(datetime.fromisoformat(d).replace(hour=21, tzinfo=timezone.utc).timestamp() * 1e9) for d in dates]
    day_of = {t: i for i, t in enumerate(times)}
    ids, bar_types = {}, {}
    for s in syms:
        iid = InstrumentId(Symbol(s), venue)
        engine.add_instrument(Equity(instrument_id=iid, raw_symbol=Symbol(s), currency=USD, price_precision=4,
                                     price_increment=Price.from_str("0.0001"), lot_size=Quantity.from_int(1),
                                     ts_event=0, ts_init=0, maker_fee=Decimal(str(cost)), taker_fee=Decimal(str(cost))))
        bt = BarType.from_str(f"{s}.SIM-1-DAY-LAST-EXTERNAL")
        engine.add_data([Bar(bt, Price(c, 4), Price(c, 4), Price(c, 4), Price(c, 4), Quantity.from_int(10**9), times[t], times[t])
                         for t, c in enumerate(closes[s]) if t >= first])
        ids[s], bar_types[s] = iid, bt

    stop = rule("portfolio-stop")
    fired = {}
    def fire(kind):
        fired[kind] = fired.get(kind, 0) + 1
    # Each fill as NautilusTrader reports it: the day, the stock, whether it bought, and its value
    out, fills, state = [], [], {"high": CAPITAL, "paused": 0, "stops": 0, "peak": {}, "since": {}, "done": False, "topup": False}
    # What each rebalance aimed for
    aimed = []

    class Rules(Strategy):
        def on_start(self):
            # An order fills on the next day's price, so what is still to fill is counted with what is held
            self.seen, self.pending, self.cash = {}, {}, 0.0
            for s in syms:
                self.subscribe_bars(bar_types[s])

        def qty(self, s):
            return float(self.portfolio.net_position(ids[s])) + self.pending.get(s, 0)

        def value(self, at):
            cash = float(self.portfolio.account(venue).balance_total(USD).as_double())
            return cash + sum(float(self.portfolio.net_position(ids[s])) * closes[s][at] for s in syms)

        def trade(self, s, shares, at):
            shares = int(shares)
            if shares == 0:
                return
            side = OrderSide.BUY if shares > 0 else OrderSide.SELL
            self.submit_order(self.order_factory.market(ids[s], side, Quantity.from_int(abs(shares))))
            self.pending[s] = self.pending.get(s, 0) + shares

        def sell(self, s, at, share=1.0):
            self.trade(s, -math.floor(self.qty(s) * share) if share < 1 else -self.qty(s), at)

        def on_bar(self, bar):
            self.seen[bar.ts_event] = self.seen.get(bar.ts_event, 0) + 1
            if self.seen[bar.ts_event] == len(syms):
                at = day_of[bar.ts_event]
                self.day(at)
                out.append(self.value(at) / CAPITAL)

        def on_order_filled(self, event):
            at = min(bisect_left(times, event.ts_event), len(dates) - 1)
            fills.append((at, event.instrument_id.symbol.value, event.order_side == OrderSide.BUY, float(event.last_qty) * float(event.last_px)))

        def day(self, at):
            price = {s: closes[s][at] for s in syms}
            # Yesterday's orders have filled. Only cash already there is spent: a sale's money is there the day after.
            self.pending = {}
            self.cash = float(self.portfolio.account(venue).balance_free(USD).as_double()) * 0.99
            for s in syms:
                if self.qty(s) > 0:
                    state["since"].setdefault(s, at)
                    state["peak"][s] = max(state["peak"].get(s, price[s]), price[s])
                else:
                    state["since"].pop(s, None)
                    state["peak"].pop(s, None)
            value = self.value(at)
            if state["paused"]:
                state["paused"] -= 1
                if state["paused"] == 0:
                    state["high"], state["topup"] = value, True
                    self.rebalance(at, value)
                return
            sell_by = rule("sell-by")
            if sell_by and dates[at] >= sell_by["date"]:
                if not state["done"]:
                    fire("sell-by")
                for s in syms:
                    self.sell(s, at)
                state["done"] = True
                return
            state["high"] = max(state["high"], value)
            if stop and value < state["high"] * (1 - stop["limit"]):
                fire("portfolio-stop")
                for s in syms:
                    self.sell(s, at)
                state["stops"] += 1
                state["paused"] = stop.get("pause") or D["pause"]
                return
            min_hold = rule("min-hold")
            for s in syms:
                if self.qty(s) <= 0 or (min_hold and at - state["since"].get(s, at) < min_hold["days"]):
                    continue
                paid = float(self.cache.positions_open(instrument_id=ids[s])[0].avg_px_open)
                exits = [("stop-loss", lambda r: price[s] <= paid * (1 - r["limit"])),
                         ("take-profit", lambda r: price[s] >= paid * (1 + r["limit"])),
                         ("trailing-stop", lambda r: price[s] <= state["peak"][s] * (1 - r["limit"])),
                         ("limit-sell", lambda r: r["symbol"] == s and price[s] >= r["price"]),
                         ("sell-when", lambda r: holds(r["condition"], at))]
                hit = next((k for k, test in exits for r in rules_of(k) if test(r)), None)
                if hit:
                    fire(hit)
                    self.sell(s, at)
                    continue
                for r in rules_of("sell-on-fall"):
                    past, now = history[s], at + WARM
                    if now >= r["days"] and price[s] <= past[now - r["days"]] * (1 - r["fall"]):
                        fire("sell-on-fall")
                        self.sell(s, at, r.get("share", 1.0))
                        break
            is_buy_day = buy_day(at, rule("schedule"), spacing, first)
            if is_buy_day or state["topup"]:
                state["topup"] = is_buy_day
                self.rebalance(at, self.value(at))

        def rebalance(self, at, value):
            for r in rules_of("condition"):
                if holds(r["condition"], at) == (r["mode"] == "never"):
                    fire("condition")
                    return
            min_hold = rule("min-hold")
            # Worked out from the closes up to today only, so a ranking never sees what came after
            target = method_shares({s: history[s][:at + WARM + 1] for s in syms}, rules, base, D.get("accounts"), dates[at])
            aimed.append(target)
            wanted = {s: value * target[s] / closes[s][at] - self.qty(s) for s in syms}
            for s, change in wanted.items():
                if change < 0 and not (min_hold and at - state["since"].get(s, at) < min_hold["days"]):
                    self.trade(s, math.ceil(change), at)
            def is_dip(s, r):
                past, now = history[s], at + WARM
                return now >= r["days"] and closes[s][at] <= max(past[now - r["days"]:now + 1]) * (1 - r["fall"])

            buy_rules = [("buy-when", lambda s, r: holds(r["condition"], at)),
                         ("buy-dip", is_dip),
                         ("limit-buy", lambda s, r: r["symbol"] != s or closes[s][at] <= r["price"])]
            per_buy, most = rule("max-per-buy"), rule("max-invested")
            for s, change in wanted.items():
                if change <= 0 or state["done"]:
                    continue
                held_back = next((k for k, test in buy_rules for r in rules_of(k) if not test(s, r)), None)
                if held_back:
                    fire(held_back)
                    continue
                spend = change * closes[s][at]
                if per_buy and spend > per_buy["amount"] * scale:
                    spend = per_buy["amount"] * scale
                    fire("max-per-buy")
                if most:
                    invested = sum(float(p.avg_px_open) * float(p.quantity) for p in self.cache.positions_open())
                    room = max(most["amount"] * scale - invested, 0)
                    if spend > room:
                        spend = room
                        fire("max-invested")
                shares = math.floor(min(spend, self.cash / (1 + cost)) / closes[s][at])
                self.cash -= shares * closes[s][at] * (1 + cost)
                self.trade(s, shares, at)

    engine.add_strategy(Rules())
    engine.run()
    engine.dispose()
    if len(out) < n - first:
        raise RuntimeError(f"the test stopped on {dates[first + len(out)]}")
    return {"values": out, "stops": state["stops"], "fired": fired, "fills": fills, "aimed": aimed}

base_run = simulate_rules()
values, stops, fired, fills = (base_run[key] for key in ("values", "stops", "fired", "fills"))
print(f"Every rule was followed day by day in NautilusTrader: {len(fills)} fills, each paying its cost.")
for kind, count in sorted(fired.items()):
    print(f"  {kind}: acted {count} time(s)")
if rule("approval"):
    print("  approval: every buy is taken as approved")
if rule("min-liquidity"):
    print("  min-liquidity: not tested, as there is no history of pool sizes")
`;
