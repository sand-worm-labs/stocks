// How a button elsewhere on a strategy's page says something to the agent beside it, as if the person had typed it
export const ASK_AGENT_EVENT = "stocks:ask-agent";

export const askAgent = (message: string) =>
  window.dispatchEvent(new CustomEvent(ASK_AGENT_EVENT, { detail: message }));
