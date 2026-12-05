import type { z } from "zod";

// How many faults are named: enough to put the request right, without a wall of them
const MOST_NAMED = 3;

const isWrongType = ({ code, path }: z.ZodIssue) =>
  code === "invalid_literal" && path.at(-1) === "type";

// A union fails every member at once. The member that was meant is the one whose `type` matched, so only its faults are worth saying.
function findIntendedIssues(issue: z.ZodIssue): z.ZodIssue[] {
  if (issue.code !== "invalid_union") return [issue];
  const meant = issue.unionErrors.find(
    ({ issues }) => !issues.some(isWrongType)
  );
  if (meant) return meant.issues.flatMap(findIntendedIssues);
  const path = [...issue.path, "type"];
  return [{ code: "custom", path, message: "Not a type there is" }];
}

const describeIssue = ({ path, message }: z.ZodIssue) =>
  path.length ? `${path.join(".")}: ${message}` : message;

/// What a refused body got wrong, each part by its name, so a person or an agent knows what to change
export function describeRefusal(error: z.ZodError) {
  const faults = error.issues.flatMap(findIntendedIssues).slice(0, MOST_NAMED);
  return faults.map(describeIssue).join("; ");
}
