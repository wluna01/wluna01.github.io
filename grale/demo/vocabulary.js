// What the reader seems to know. The rules follow the original GRALE: a
// looked-up word starts over, a word read without a lookup is taken as known,
// and each success pushes the next review further out.
//
// Clicks are held in `pending` while a passage is being read. The deck itself
// changes only in finishPassage(), once per passage.
//
// Vocabulary: {
//   deck: { lemma: { lemma, word, meaning, partOfSpeech, reviews, due, added } },
//   pending: { lemma: { lemma, word, meaning, partOfSpeech, final } },
// }

const MINUTE = 60_000;
const KNOWN = 10; // successful reviews at which a word counts as known

const newestFirst = (a, b) => b.added - a.added;
const has = (object, lemma) => Object.hasOwn(object, lemma);

export const isLearning = ({ deck }, lemma) => has(deck, lemma) && deck[lemma].reviews < KNOWN;
export const isListed = (vocabulary, lemma) => has(vocabulary.pending, lemma) || isLearning(vocabulary, lemma);

// Words the reader looked up, newest first.
export function listed(vocabulary) {
  const { deck, pending } = vocabulary;
  return [
    ...Object.values(pending).filter(entry => !isLearning(vocabulary, entry.lemma)).reverse(),
    ...Object.values(deck).filter(card => isLearning(vocabulary, card.lemma)).sort(newestFirst),
  ];
}

export function known({ deck, pending }) {
  return Object.values(deck).filter(card => card.reviews >= KNOWN && !has(pending, card.lemma));
}

export function due(vocabulary, now = Date.now()) {
  return listed(vocabulary).filter(card => card.due <= now).sort((a, b) => a.due - b.due);
}

// Holds a lookup until the passage is finished. A click in the newest passage
// can be undone. Asking for a meaning anywhere else can't.
export function hold(vocabulary, entry, canUndo) {
  const { pending } = vocabulary;
  const isNew = !has(pending, entry.lemma);
  if (isNew) pending[entry.lemma] = { ...entry, final: false };
  if (!canUndo && (isNew || isLearning(vocabulary, entry.lemma))) pending[entry.lemma].final = true;
}

export function undo({ pending }, lemma) {
  if (has(pending, lemma) && !pending[lemma].final) delete pending[lemma];
}

// The reader moved on from a passage holding these words. Looked-up words are
// due at once, so the next passage can bring them back.
export function finishPassage(vocabulary, wordsRead, now = Date.now()) {
  const { deck, pending } = vocabulary;
  Object.values(pending).forEach(({ final, ...entry }, i) => {
    const added = isLearning(vocabulary, entry.lemma) ? deck[entry.lemma].added : now + i;
    deck[entry.lemma] = { ...entry, reviews: 1, due: now, added };
  });
  for (const entry of wordsRead) {
    if (has(pending, entry.lemma)) continue;
    if (isLearning(vocabulary, entry.lemma)) {
      const card = deck[entry.lemma];
      card.due = now + card.reviews ** 3 * MINUTE;
      card.reviews++;
    } else if (!has(deck, entry.lemma) && isVocabulary(entry.lemma)) {
      deck[entry.lemma] = { ...entry, reviews: KNOWN, due: null, added: now };
    }
  }
  vocabulary.pending = {};
}

// Short words are mostly grammar, and capitalized ones are names.
function isVocabulary(lemma) {
  return /^\p{Ll}[\p{L}'-]{3,}$/u.test(lemma);
}
