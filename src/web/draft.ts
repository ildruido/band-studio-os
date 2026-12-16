// Keeps an unfinished form across the language switch (BS-049). The switch reloads the page, so
// each screen that has a form registers a function that returns what is typed; the switch saves
// those in sessionStorage (this tab only, gone when the tab closes) and the screen takes them
// back after the reload. Passwords are never kept: the driver types it again.
const PREFIX = "bs.draft.";
const sources = new Map<string, () => unknown>();

/** A screen with a form says how to read it; return null when no form is open. */
export function registerDraft(scope: string, read: () => unknown): void {
  sources.set(scope, read);
}

/** Called by the language switch just before it reloads. */
export function saveDrafts(store: Pick<Storage, "setItem"> = sessionStorage): void {
  for (const [scope, read] of sources) {
    try {
      const v = read();
      if (v !== null && v !== undefined) store.setItem(PREFIX + scope, JSON.stringify(v));
    } catch {
      /* storage blocked or form gone: the text is not kept */
    }
  }
}

/** What was saved for this screen before the reload, once (it is removed when read). */
export function takeDraft<T>(
  scope: string,
  store: Pick<Storage, "getItem" | "removeItem"> = sessionStorage,
): T | null {
  try {
    const raw = store.getItem(PREFIX + scope);
    store.removeItem(PREFIX + scope);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
