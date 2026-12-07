import { loadNotebookView, type NotebookRef, type NotebookView } from "./view";

// Counted from the end of one read to the start of the next, so reads never pile up while Sandworm is slow. A notebook can be edited
// in Sandworm itself, which only looking again shows.
const EVERY_MS = 5000;
// Sent on the window when something on the page has written to a notebook, so it is read at once
const CHANGED_EVENT = "stocks:notebook-changed";

export const notifyNotebooksChanged = () =>
  window.dispatchEvent(new Event(CHANGED_EVENT));

export type NotebookReading = {
  view?: NotebookView;
  hasFailed: boolean;
  // Something was done in the notebook and what it holds now is still on its way
  isUpdating: boolean;
};

export const NOT_READ: NotebookReading = {
  hasFailed: false,
  isUpdating: false,
};

type Listener = (reading: NotebookReading) => void;

type Watch = {
  ref: NotebookRef;
  listeners: Set<Listener>;
  reading: NotebookReading;
  // What was last read, as words, so the same notebook is not drawn again
  seen?: string;
  revision?: number;
  isReading: boolean;
  // Something changed during a read, which may have been too early to see it
  isAskedAgain: boolean;
  isGone: boolean;
  timer?: ReturnType<typeof setTimeout>;
  stop: () => void;
};

// One for each notebook, however many parts of the page are showing it
const watches = new Map<string, Watch>();

function tell(watch: Watch, change: Partial<NotebookReading>) {
  const next = { ...watch.reading, ...change };
  const isSame =
    next.view === watch.reading.view &&
    next.hasFailed === watch.reading.hasFailed &&
    next.isUpdating === watch.reading.isUpdating;
  if (isSame) return;
  watch.reading = next;
  watch.listeners.forEach(listener => listener(next));
}

async function take(watch: Watch) {
  try {
    const view = await loadNotebookView(watch.ref);
    const seen = JSON.stringify(view);
    const isNew = seen !== watch.seen;
    watch.seen = seen;
    tell(watch, { hasFailed: false, ...(isNew && { view }) });
  } catch {
    // What was last read stays on screen
    tell(watch, { hasFailed: true });
  }
}

async function read(watch: Watch) {
  if (watch.isReading) {
    watch.isAskedAgain = true;
    return;
  }
  clearTimeout(watch.timer);
  watch.isReading = true;
  do {
    watch.isAskedAgain = false;
    if (document.visibilityState === "visible") await take(watch);
  } while (watch.isAskedAgain && !watch.isGone);
  watch.isReading = false;
  if (watch.isGone) return;

  tell(watch, { isUpdating: false });
  watch.timer = setTimeout(() => void read(watch), EVERY_MS);
}

function readChange(watch: Watch) {
  tell(watch, { isUpdating: true });
  void read(watch);
}

function start(ref: NotebookRef) {
  const watch: Watch = {
    ref,
    listeners: new Set(),
    reading: NOT_READ,
    isReading: false,
    isAskedAgain: false,
    isGone: false,
    stop: () => {},
  };
  const onChange = () => readChange(watch);
  const onReturn = () => void read(watch);
  window.addEventListener(CHANGED_EVENT, onChange);
  document.addEventListener("visibilitychange", onReturn);
  watch.stop = () => {
    watch.isGone = true;
    clearTimeout(watch.timer);
    window.removeEventListener(CHANGED_EVENT, onChange);
    document.removeEventListener("visibilitychange", onReturn);
  };
  watches.set(ref.documentId, watch);
  return watch;
}

/// Follows a notebook: told what it holds, and again each time that changes. Returns how to stop following.
export function watchNotebook(ref: NotebookRef, listener: Listener) {
  const known = watches.get(ref.documentId);
  const watch = known ?? start(ref);
  watch.listeners.add(listener);
  listener(watch.reading);
  if (!known) void read(watch);

  return () => {
    watch.listeners.delete(listener);
    if (watch.listeners.size) return;
    watch.stop();
    watches.delete(ref.documentId);
  };
}

/// How many things have been done in a followed notebook. It going up has the notebook read at once.
export function notifyNotebookRevised(documentId: string, revision: number) {
  const watch = watches.get(documentId);
  if (!watch) return;
  const before = watch.revision;
  if (before !== undefined && revision <= before) return;
  watch.revision = revision;
  if (before !== undefined) readChange(watch);
}
