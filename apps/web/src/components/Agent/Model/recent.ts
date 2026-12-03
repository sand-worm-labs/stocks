const STORAGE_KEY = "sandworm:recent-models";

export const MAX_RECENT = 4;

export function readRecentModelIds(): string[] {
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "[]"
    );
    return Array.isArray(stored)
      ? stored.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export function rememberModelId(id: string): string[] {
  const recent = [
    id,
    ...readRecentModelIds().filter(other => other !== id),
  ].slice(0, MAX_RECENT);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(recent));
  return recent;
}
