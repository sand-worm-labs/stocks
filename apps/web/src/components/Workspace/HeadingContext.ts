import { createContext, useContext } from "react";

// Whether the workspace names what is open itself, so the agent's own header isn't needed above it
export const HeadingContext = createContext(false);
export const useHasHeading = () => useContext(HeadingContext);
