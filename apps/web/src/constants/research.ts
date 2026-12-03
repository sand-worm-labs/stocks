// Sent on the window when research has just started, so the watcher begins looking at once instead of at its next turn
export const RESEARCH_EVENT = "sandworm:research";

// What can be asked for in one tap while the research runs. A backtest is only ever run when it is asked for by name.
export const RESEARCH_ACTIONS = [
  {
    label: "Search the web",
    message:
      "Search the web for what bears on this strategy, and put each finding in a cell of the research notebook with its link.",
  },
  {
    label: "Backtest in Python",
    message:
      "Run a backtest of this strategy in Python, and add it to the research notebook.",
  },
] as const;

// For someone who wants to learn before they confirm: research first, then the rules. The wording is read for settings as any message is,
// so it names no amount, stock, goal or limit.
export const RULES_ACTIONS = [
  {
    label: "Research first",
    message:
      "Before I confirm the rules, search the web about my idea and put each finding in a cell of the research notebook with its link. Then tell me what it means for the rules, and leave them as they are for now.",
  },
  // Before any rule there is still something to test: just holding the stocks
  {
    label: "Backtest in Python",
    message:
      "Run a backtest in Python of buying and holding the stocks in my idea, and add it to the research notebook. Run it yourself in the notebook and don't confirm the rules.",
  },
] as const;
