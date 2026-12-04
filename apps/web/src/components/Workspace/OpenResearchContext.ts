import { createContext, useContext } from "react";

type ResearchInStudio = {
  open: () => void;
  // Turns the Studio to a panel without taking the person away from the chat, which on a phone is all they can see
  follow?: (panel: "research" | "rules") => void;
  // The notebook the Research panel is drawing, so a link to that one can open the panel instead
  documentId?: string;
};

// How something in the chat shows the strategy's research. Given only where there is a Studio to show it in.
export const OpenResearchContext = createContext<ResearchInStudio | undefined>(
  undefined
);
export const useResearchInStudio = () => useContext(OpenResearchContext);
