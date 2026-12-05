// Which strategies have something on its way into their research, so the research can show it is coming before it can be read

const counts = new Map<string, number>();
const listeners = new Set<() => void>();

function count(strategyId: string, by: number) {
  const next = (counts.get(strategyId) ?? 0) + by;
  if (next > 0) counts.set(strategyId, next);
  else counts.delete(strategyId);
  listeners.forEach(listener => listener());
}

/// Says a save has started. Returns how to say it is over.
export function startSaving(strategyId: string) {
  count(strategyId, 1);
  return () => count(strategyId, -1);
}

export const isSaving = (strategyId: string) => counts.has(strategyId);

export function watchSaving(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
