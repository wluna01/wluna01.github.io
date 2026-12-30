// Where passages and definitions come from. If the backend in ../worker is
// running and has a key, they come from live models. Otherwise, as on a plain
// file server, they come from the samples saved with each story.

import { BACKEND } from "./config.js";

export const WORD = /\p{L}+(?:['’-]\p{L}+)*/gu;
export const normalize = word => word.toLowerCase().replaceAll("’", "'");

// One story per language. The first is the default.
export const LANGUAGES = {
  es: { name: "Español", englishName: "Spanish", story: "tortuga" },
  en: { name: "English", englishName: "English", story: "alice" },
};

export async function loadStory(language) {
  const { story } = LANGUAGES[language];
  const response = await fetch(`stories/${story}.json`);
  if (!response.ok) throw new Error(`Could not load the story "${story}"`);
  return response.json();
}

// On GitHub Pages the backend is somewhere else. Everywhere else, it is
// whatever serves this page.
const backend = location.hostname.endsWith(".github.io") ? BACKEND : "";
export const api = path => `${backend}/api/${path}`;

let live = false;

// Asks the backend what it has keys for. Returns { live, voice }.
export async function connect() {
  try {
    const response = await fetch(api("status"), { signal: AbortSignal.timeout(5000) });
    const status = response.ok ? await response.json() : {};
    live = status.live === true;
    return { live, voice: status.voice === true };
  } catch {
    return { live, voice: false };
  }
}

async function ask(path, body) {
  const response = await fetch(api(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const reply = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(reply.error ?? "The model couldn’t be reached."), { isLimit: response.status === 429 });
  }
  return reply;
}

// Every word of a passage with what it means there:
// { word: { lemma, meaning, partOfSpeech } }
export async function defineWords(story, index, text) {
  const { original, rewrite } = story.passages[index];
  if (live) {
    try {
      return (await ask("definitions", { language: story.language, text })).words;
    } catch (error) {
      // The saved definitions cover the saved texts. For a live rewrite, they
      // only help if there is no point in trying again.
      if (!error.isLimit && text !== original && text !== rewrite?.text) throw error;
      console.error(error);
    }
  }
  // "Well" is a water well in one passage, so a passage's own glosses win.
  const glosses = { ...story.glossary, ...story.passages[index].glosses };
  return Object.fromEntries((text.match(WORD) ?? []).map(normalize)
    .filter(word => Object.hasOwn(glosses, word))
    .map(word => {
      const [lemma, meaning, partOfSpeech = story.partsOfSpeech[lemma]] = glosses[word];
      return [word, { lemma, meaning, partOfSpeech }];
    }));
}

// As in the original GRALE, a reader with no words due for review is taken to
// be ready for the author's own text. Returns { text, changes, problem }:
// changes are short notes on how the text was simplified, and problem says why
// a live rewrite had to be replaced with a saved one.
export async function nextPassage(story, index, reader) {
  const { original, rewrite } = story.passages[index];
  if (!reader.reviewWords.length) return { text: original };
  const sample = rewrite ? { text: rewrite.text, changes: rewrite.changes } : { text: original };
  if (!live) return sample;
  try {
    return await ask("passage", { language: story.language, index, ...reader });
  } catch (error) {
    return { ...sample, problem: error.message };
  }
}
