// An idea sent before signing in, kept in this tab until it can be sent for them
const PENDING_BRIEF_KEY = "sw_pending_brief";

export const keepPendingBrief = (brief: string) =>
  sessionStorage.setItem(PENDING_BRIEF_KEY, brief);

export const readPendingBrief = () => sessionStorage.getItem(PENDING_BRIEF_KEY);

export const dropPendingBrief = () =>
  sessionStorage.removeItem(PENDING_BRIEF_KEY);
