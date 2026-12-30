// What the reader seems to know, kept as flashcards. The rules follow the
// original GRALE: a looked-up word starts from zero, a word read without a
// lookup is taken as known, and each success pushes the next review further out.

const MINUTE = 60_000;
const KNOWN = 10; // successful reviews at which a word counts as known

const newestFirst = (a, b) => b.added - a.added;

// Deck: { lemma: { lemma, word, meaning, partOfSpeech, reviews, due, added } }
export const learning = deck => Object.values(deck).filter(c => c.reviews < KNOWN).sort(newestFirst);
export const known = deck => Object.values(deck).filter(c => c.reviews >= KNOWN).sort(newestFirst);
export const due = (deck, now = Date.now()) => learning(deck).filter(c => c.due <= now).sort((a, b) => a.due - b.due);
export const isLearning = (deck, lemma) => Object.hasOwn(deck, lemma) && deck[lemma].reviews < KNOWN;

export function lookUp(deck, { word, lemma, meaning, partOfSpeech }, now = Date.now()) {
  deck[lemma] = { lemma, word, meaning, partOfSpeech, reviews: 0, due: now + MINUTE, added: now };
}

export function forget(deck, lemma) {
  delete deck[lemma];
}

// The reader moved on from a passage holding these words. A word just looked
// up becomes due at once, so the next passage can bring it back.
export function finishPassage(deck, entries, now = Date.now()) {
  for (const { word, lemma, meaning, partOfSpeech } of entries) {
    if (isLearning(deck, lemma)) {
      const card = deck[lemma];
      card.due = now + card.reviews ** 3 * MINUTE;
      card.reviews++;
    } else if (!Object.hasOwn(deck, lemma) && isVocabulary(lemma)) {
      deck[lemma] = { lemma, word, meaning, partOfSpeech, reviews: KNOWN, due: null, added: now };
    }
  }
}

// Short words are mostly grammar, and capitalized ones are names.
function isVocabulary(lemma) {
  return /^\p{Ll}[\p{L}'-]{3,}$/u.test(lemma);
}

export function answerCard(deck, lemma, remembered, now = Date.now()) {
  const card = deck[lemma];
  if (remembered) {
    card.due = now + Math.max(card.reviews, 1) ** 3 * MINUTE;
    card.reviews++;
  } else {
    card.reviews = 0;
    card.due = now + MINUTE;
  }
}
