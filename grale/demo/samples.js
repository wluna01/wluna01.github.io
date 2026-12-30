// Everything the reader needs from outside the page goes through this file.
// Today it reads saved samples. A live model can replace define() and
// nextPassage() without changes to the page.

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

// A word's meaning depends on its sentence ("well" is a water well in one
// passage), so a passage's own glosses win over the story's general glossary.
export async function define(story, passageIndex, word) {
  const key = word.toLowerCase().replaceAll("’", "'");
  const entry = story.passages[passageIndex].glosses?.[key] ?? story.glossary[key];
  return entry ? { lemma: entry[0], meaning: entry[1] } : null;
}

// As in the original GRALE, a reader with no words due for review is taken to
// be ready for the author's own text.
export async function nextPassage(story, index, reviewWords) {
  const { original, rewrite } = story.passages[index];
  return { text: rewrite && reviewWords.length ? rewrite.text : original };
}
