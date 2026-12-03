// What a strategy's status and stage can be, with the words the API uses in what it answers. The icons for them are the web app's, since they are only
// for display.
// A strategy that was trading and has been closed: everything sold and the cash taken out. It is kept to read, and can be deleted.
export type PortfolioStatus = "live" | "draft" | "unbuildable" | "closed";

export const DRAFT_STAGE = {
  designing: { label: "Designing", detail: "Your AI is writing its rules" },
  rules: {
    label: "Rules to confirm",
    detail: "Read the rules, then confirm them",
  },
  researching: { label: "Researching", detail: "The agent is working on it" },
  ready: {
    label: "Results ready",
    detail: "Research is done. Review the results, then trade.",
  },
} as const;

export type DraftStage = keyof typeof DRAFT_STAGE;
