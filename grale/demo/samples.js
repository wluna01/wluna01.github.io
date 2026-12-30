// Everything the reader needs from outside the page goes through this file.
// Today it reads saved samples. A live model can replace define() and
// nextPassage() without changes to the page.

export const STORIES = ["alice", "tortuga"];

export async function loadStory(id) {
  const response = await fetch(`stories/${id}.json`);
  if (!response.ok) throw new Error(`Could not load the story "${id}"`);
  return response.json();
}

// A word's meaning depends on its sentence ("well" is a water well in one
// passage), so a passage's own glosses win over the story's general glossary.
export async function define(story, passageIndex, word) {
  const key = word.toLowerCase().replaceAll("’", "'");
  const entry = story.passages[passageIndex].glosses?.[key] ?? story.glossary[key];
  return entry ? { lemma: entry[0], meaning: entry[1] } : null;
}

// As in the original GRALE, a reader who hasn't looked anything up is taken
// to be ready for the author's own text.
export async function nextPassage(story, index, lookedUp) {
  const { original, rewrite } = story.passages[index];
  return rewrite && lookedUp.length
    ? { text: rewrite.text, simplifiedBy: rewrite.by }
    : { text: original, simplifiedBy: null };
}
