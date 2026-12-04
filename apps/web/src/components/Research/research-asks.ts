// What the buttons of the research desk say to the agent, as if the person had typed it. Each asks for sources and for the notebook,
// so what is found stays with the strategy.
const KEEP =
  "Search the web, cite every source and add it to the research notebook.";

export const researchStockAsk = (symbol: string) =>
  `Research ${symbol}: what the company does, why it fits this strategy, its latest news and what could go wrong. ${KEEP}`;

export const webSearchAsk = (search: string) => `${search}\n\n${KEEP}`;
