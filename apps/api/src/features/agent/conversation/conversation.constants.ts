// Everything the agent says in its own words, in one place, so the wording can be read and changed without reading the
// logic that picks it. A sentence with a value in it is a function of the value. Names are for where a thing is said,
// so the same words are not written twice.

// Buttons the person can press to ask the next question
export const CHIP = {
  howIsItDoing: "How is it doing?",
  whatDoIHold: "What do I hold?",
  whatAreMyRules: "What are my rules?",
  howDidItDo: "How did it do?",
  howDidTheResearchGo: "How did the research go?",
  takeOutCash: "Take out cash",
  closeTheStrategy: "Close the strategy",
  sellHalfOfEverything: "Sell half of everything",
  sell: (symbol: string) => `Sell ${symbol}`,
  sellAllOf: (symbol: string) => `Sell all of ${symbol}`,
} as const;

// The way from a strategy to buying it, each said as the person would ask the agent for it
export const NEXT_STEP = {
  research: "Research these stocks",
  backtest: "Run backtest",
  report: "Write the report",
} as const;

// How a model words the same step, so it isn't offered twice
export const SAME_AS_STEP: readonly { step: string; wording: RegExp }[] = [
  { step: NEXT_STEP.research, wording: /^research\b.*\bstocks\b/i },
  { step: NEXT_STEP.backtest, wording: /^(run|start)\b.*\bbacktest/i },
  { step: NEXT_STEP.report, wording: /^(write|make|create)\b.*\breport/i },
];

// Links to the app's own pages
export const LINK = {
  changeIt: "Change it",
  changeRules: "Change rules",
  editRules: "Edit rules",
  watchTheResearch: "Watch the research",
  reviewAndTrade: "Review and trade",
  results: "Results",
  openTheResults: "Open the results",
  activity: "Activity",
} as const;

// The headings of a note
export const NOTE = {
  fromYourWallet: "From your wallet",
  cantAddToIt: "Can't add to it",
  notEnoughCash: "Not enough cash",
  overItsLimit: "Over its limit",
  worthKnowing: "Worth knowing",
  cantSellThat: "Can't sell that",
  cantCloseIt: "Can't close it",
  refused: (rule: number, label: string) =>
    `Refused · rule ${rule} · ${label.toLowerCase()}`,
} as const;

// The headings and rows of a card
export const LABEL = {
  strategy: "Strategy",
  stocks: "Stocks",
  result: "Result",
  whatItHolds: "What it holds",
  cash: "Cash",
  yourRules: "Your rules",
  locked: "Locked",
  takeOut: "Take out",
  cashLeft: "Cash left",
  youReceive: "You receive",
  youTakeOut: "You take out",
  fees: "Fees",
} as const;

// The button that carries a step out, which is also its heading
export const TITLE = {
  closeStrategy: "Close strategy",
  sellEverything: "Sell everything",
  takeOut: (amount: string) => `Take out ${amount}`,
  sell: (share: string, what: string) => `Sell ${share} of ${what}`,
  buy: (amount: string) => `Buy ${amount}`,
  rebalance: "Put it back in balance",
  addFunds: (amount: string) => `Add ${amount}`,
} as const;

// A step is only ever proposed; this is said with every one
export const NOTHING_MOVES = "Nothing moves until you confirm.";

export const TEXT = {
  // What is said when the person stops an answer
  stopped: "Stopped.",
  // Said when the model could not answer. It may have taken steps before it failed, so neither says that nothing changed.
  modelFailed: {
    unanswered:
      "The AI couldn't answer that, so don't take it as done. Try again.",
    answeredByRules:
      "The AI couldn't answer, so this is only the app's own short answer.",
  },
  // Said when the person's AI credit is used up
  outOfCredit: {
    unanswered:
      "You're out of AI credit, so the AI couldn't answer that. Buy credits in Sandworm under Settings > Credits.",
    answeredByRules:
      "You're out of AI credit, so this is only the app's own short answer. Buy credits in Sandworm under Settings > Credits.",
  },
  // Said when the model could not be asked at all, as it is run through the person's Sandworm login
  signedOut: {
    unanswered:
      "Your AI runs through Sandworm, and Stocks needs you to reconnect it before the AI can answer.",
    answeredByRules:
      "Your AI runs through Sandworm, and Stocks needs you to reconnect it. Until then, this is only the app's own short answer.",
    fix: "connect-sandworm",
  },
  // What is said once the person has given what was asked for
  filled: {
    set: (what: string) => `Set: ${what}.`,
    horizon: (value: string) => `Horizon ${value}`,
    goal: (value: string) => `Goal ${value}`,
    stocks: (symbols: string) => `Stocks ${symbols}`,
    alreadySet: "That was already set, so nothing changed.",
    notAdded: (what: string) =>
      `Not added: ${what}. It can't be bought on Base right now.`,
    stillToChoose: (what: string) => `Still to choose: ${what}.`,
    ready:
      "That is everything I needed. Check it, then press Run backtest at the top. That locks the rules and tests them on past prices.",
  },
  // Why a strategy that is not trading can't be moved, by where it has got to
  notTrading: {
    unbuildable:
      "This idea can't be built as it was written, so there is nothing to trade.",
    atRules:
      "It isn't trading yet, and I haven't changed anything. Until the rules are confirmed you can change them on the Rules page.",
    researching:
      "It isn't trading yet: the research is still running. I'll have the results here when they're in.",
    researchFailed:
      "It isn't trading: the research stopped before it finished. You can try it again.",
    researched:
      "It is not trading yet. The research is done, so you can review the results and start it.",
  },
  closedNothingToMove:
    "This strategy is closed, so there is nothing left to move. It holds nothing.",

  walletTrades:
    "This strategy trades from your wallet, so your wallet signs every move. Ask me to add funds, sell or close and I will set it up for you to confirm, or use the buttons on its page.",
  addFromWallet:
    "Money goes in as real test USDC from your wallet now, and this is a simulated strategy from before that, so it takes no more.",

  delete: {
    stillTrading:
      "It is still trading, so it can't be deleted: it holds money. Close it first, which sells everything and takes the cash out. Then it can go to the trash.",
    howTo:
      "You can delete it from the Manage menu at the top of this page. It goes to the trash, with its chat, and stays there for 30 days in case you want it back.",
  },

  holdings: {
    all: "Here is what it holds.",
    weight: (percent: string) => `${percent} of the strategy`,
    named: (name: string, weight: string, value: string, movement: string) =>
      `${name} is ${weight}: worth ${value}, ${movement} on what was paid.`,
  },
  cash: {
    some: (amount: string) => `${amount} is in cash.`,
    none: "There is no cash: all of it is invested.",
  },
  standing: {
    level: (invested: string) => `level with the ${invested} invested`,
    moved: (movement: string, invested: string) =>
      `${movement} on the ${invested} invested`,
    summary: (name: string, value: string, against: string) =>
      `${name} is worth ${value} now, ${against}. Prices are live as of this answer.`,
    overItsLimit: (rule: number, label: string, reading: string | undefined) =>
      `Rule ${rule}, ${label}: ${reading}.`,
  },
  closed: (
    name: string,
    when: string,
    putIn: string,
    takenOut: string,
    result: string
  ) =>
    `${name} was closed${when}. You put in ${putIn} and took out ${takenOut}${result}, fees counted. It holds nothing now.`,
  closedOn: (date: string) => ` on ${date}`,
  closedResult: (movement: string) => `, ${movement} on what was put in`,

  coverage: {
    notTested: (headline: string, tested: string) =>
      `${headline}, so it was not tested. It tested ${tested}.`,
  },
  rules: {
    locked:
      "These rules are locked while it trades. This is where each one stands.",
    inDiagram:
      "Your rules are in the diagram. Change them there or tell me what to change, then confirm.",
    none: "There are no rules yet. Add them in the diagram or tell me what you want.",
    howToConfirm:
      "I haven't confirmed anything. Press Run backtest at the top: it locks your rules and tests them on past prices, so change what you want first.",
    alreadyConfirmed: "Your rules are already confirmed and locked.",
    notLockedYet: (what: "rules" | "stocks") =>
      `The ${what} aren't locked yet: you can change them on the Rules page, then confirm.`,
    lockedRules:
      "The rules are locked once confirmed, so a chat message can't change them. You can change the rules themselves.",
    lockedStocks:
      "The stocks are fixed once the rules are locked. To try a different set, change the rules.",
  },
  research: {
    none: "There are no research results yet. I'll have them here as soon as the research is done.",
  },

  help: {
    intro:
      "I can tell you how this strategy is doing, what it holds, where each rule stands and what the research found.",
    whenTrading:
      " I can take out cash or sell a simulated strategy, and I always ask you to confirm first. Buys and sales from your wallet are signed with the buttons on this page.",
    cannot: " I can't change locked rules, or buy stocks for you.",
    notLocked:
      " Your rules aren't locked yet: you can change them on the Rules page. I can't buy stocks for you.",
  },

  proposals: {
    takeOutIntro: "This takes cash out of the strategy.",
    howMuch: (cash: string) => `How much? ${cash} is in cash.`,
    notEnoughCash: (cash: string) =>
      `Only ${cash} is in cash. Sell a stock to free up more.`,
    notHeld: (named: string, held: string) =>
      `${named[0]!.toUpperCase()}${named.slice(1)} isn't in this strategy. It holds ${held}.`,
    whichStock: "Which stock, and how much of it?",
    sellIntro:
      "Here is the sale at today's prices, with the swap fee taken off.",
    closeIntro:
      "This sells everything at today's prices and takes the cash out. The strategy is then closed: it is kept to read, and can be deleted.",
    everything: "everything",
    moreOf: {
      notInStrategy: (word: string) =>
        `${word} isn't in this strategy, and the stocks are fixed once the rules are locked. To try a different set, change the rules.`,
      thatStock: "That stock",
      refused: (target: string, name: string) =>
        `I won't put ${target} in ${name}. A chat message can't change a locked rule. You can change the rule itself.`,
      weightNow: (name: string, weight: string) =>
        `${name} is ${weight} of it now. `,
      atCap: (cap: string) =>
        `That is right at the ${cap} cap, so it has no room. `,
      cantBuy:
        "I can't buy a stock from the chat. Buying spends test USDC from your wallet, which signs it on the strategy's page.",
    },
    toolIntro: "This is the step I would take.",
    wallet: {
      intro:
        "Your wallet signs this, at the prices of that moment, and you see them before you do. Nothing moves until you confirm there.",
      notReady:
        "It has nothing lined up to buy yet. Make it ready first (buy_without_research, or confirm its rules for a backtest), then ask again. One made ready before this was kept properly needs making ready once more.",
      closed: "This strategy is closed, so there is nothing to trade.",
      notTrading:
        "It isn't trading yet, so there is nothing to sell. Buy it first.",
      nothingHeld: "It holds nothing to sell.",
      howMuch: "How much do you want to put in, in USDC?",
      overBudget: (plan: string) =>
        `This strategy's budget is ${plan}. Raise the budget in its rules to put in more.`,
      simulated:
        "This is a simulated strategy from before trades used test USDC from a wallet. It can only be closed, from its page.",
      buyRow: "Buy",
      acrossRow: "Across",
      sellRow: "Sell",
      closeRow: "Sell everything and close",
      nothingToPutBack:
        "Every stock is inside its band and its cap, so there is nothing to put back.",
      rebalanceIntro:
        "This sells what has drifted past its band or its cap and spends what that frees on what is under its target.",
      overCapRow: "Over its cap",
      outOfBandRow: "Drifted past its band",
      rulesRow: "Follows",
      sellsRow: "Sells",
      buysRow: "Buys",
      feesRow: "Fees",
      walletRow: "Signed by",
      walletValue: "Your wallet",
    },
    sellRow: (share: string, symbol: string) => `${share} of ${symbol}`,
    closeRow: (symbol: string) => `sell all of ${symbol}`,
  },

  // What is said once a confirmed step has been done
  done: {
    addedFunds: (amount: string, stocks: string, cash: string) =>
      `Added ${amount}. It bought ${stocks}, and ${cash} is in cash.`,
    tookOut: (amount: string, cash: string) =>
      `Took out ${amount}. ${cash} is left in cash.`,
    closed: (takenOut: string) =>
      `Closed. Everything was sold and ${takenOut} was taken out. It is kept to read, and can be deleted whenever you like.`,
    sold: (received: string, cash: string) =>
      `Sold. You received ${received} after fees, and ${cash} is now in cash.`,
    tool: (title: string) => `Done: ${title}.`,
    walletTrade:
      "Done. It was signed in your wallet and is recorded on the strategy.",
    backtestStarted: "The rules are locked and the backtest is running.",
    stocks: (count: number) => `${count} stock${count === 1 ? "" : "s"}`,
  },

  // What happened to the strategy, said in the conversation once each
  milestones: {
    closedOn: (date: string) =>
      `Closed on ${date}: everything was sold and the cash taken out. It is kept to read, and can be deleted whenever you like.`,
    started: (how: string, stocks: string, spent: string, when: string) =>
      `Started${how}: bought ${stocks} for ${spent} USDC on ${when}. Ask me how it is doing, what your rules say, or to add funds or sell.`,
    onTestnet: " on testnet",
  },
} as const;

// A share said in a word where there is one
export const SHARE_WORDS: Record<number, string> = { 1: "all", 0.5: "half" };

// A position within this much of its cap has no room left, to the nearest cent of rounding
export const AT_CAP_FROM = 0.98;
// What a person is told they can ask, by where the strategy has got to
export const SUGGESTIONS = {
  draftResearching: [CHIP.whatAreMyRules],
  draftReady: [CHIP.howDidTheResearchGo, CHIP.whatAreMyRules],
  closed: [CHIP.howDidItDo, CHIP.whatAreMyRules],
  trading: [CHIP.howIsItDoing, CHIP.whatDoIHold, CHIP.whatAreMyRules],
} as const;
