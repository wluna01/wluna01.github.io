// Keeps the reader's place and flashcards in this browser.

const KEY = "grale-demo-1";

export function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {}; // storage is blocked or unreadable, so start fresh
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // The reader still works without storage. It just won't remember.
  }
}
