// A strategy made from an idea is opened with the agent still to answer it. The idea page marks the new strategy, and the chat takes the mark
// once, so the agent answers the idea when the chat opens and never again when it is reloaded. (Per tab: a mark that can't be kept means the
// idea is simply not answered until the person writes.)
const keyOf = (strategyId: string) => `idea-to-answer:${strategyId}`

export function markIdeaToAnswer(strategyId: string) {
  try {
    sessionStorage.setItem(keyOf(strategyId), "1")
  } catch {
    // storage is blocked: nothing to carry the mark in
  }
}

export function takeIdeaToAnswer(strategyId: string) {
  try {
    const isMarked = sessionStorage.getItem(keyOf(strategyId)) === "1"
    sessionStorage.removeItem(keyOf(strategyId))
    return isMarked
  } catch {
    return false
  }
}
