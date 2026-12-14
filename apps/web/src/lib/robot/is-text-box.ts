// Whether an event came from somewhere words are typed
export const isTextBox = (
  target: EventTarget | null
): target is HTMLTextAreaElement | HTMLInputElement =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && target.type === "text");
