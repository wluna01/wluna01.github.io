import { LANGUAGES, WORD, connect, defineWords, loadStory, nextPassage, normalize } from "./story-source.js";
import { canSpeak, fetchAhead, setRate, speak, stop, useGoogle } from "./speech.js";
import * as storage from "./storage.js";
import * as vocabulary from "./vocabulary.js";

const $ = id => document.getElementById(id);

const phone = matchMedia("(max-width: 800px)"); // the same width as in reader.css
const PAUSE = 2000; // ms after a lookup before the next passage is written around it
const WORDS_PER_MINUTE = 100; // a guess at how fast a learner reads
const SPEEDS = [0.75, 1, 1.25];
const PARTS_OF_SPEECH = { noun: "Nouns", verb: "Verbs", adjective: "Adjectives", adverb: "Adverbs", other: "Other" };

const stories = {};  // language -> its story
const saved = storage.load(); // { language, sessions: { language: { shown: [passage], deck, pending, next } } }
// next is the passage after the shown ones, prepared early:
// { index, reviewWords, passage, problem }.
// A passage is { text, changes, words, clicks, heard }.
const sessions = saved.sessions ??= {};
const loading = new WeakMap(); // passage -> the request for its words
const upcoming = new WeakMap(); // session -> { result, reviewWords }: its next passage, being prepared
let pause = null;    // timer that waits for more lookups
let current = null;
let audio = false;   // whether passages are read aloud as they appear
let playing = null;  // { button, passage }: a button's sound, or a passage's first read-through
const opened = new Set(); // looked-up words whose meaning is showing in the list
let paused = null;   // { passage, from }: where a read-through was that a button interrupted
let compared = null; // index of the passage whose original is in the side panel
let busy = false;

const story = () => stories[current];
const session = () => sessions[current];
const save = () => storage.save(saved);

function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function setPlaying(button, isPlaying) {
  button.classList.toggle("playing", isPlaying);
  if (button.classList.contains("replay")) button.ariaLabel = isPlaying ? "Stop" : "Replay this passage";
  else button.textContent = isPlaying ? "Stop" : "Hear it";
}

// Stops the voice and returns the position it had reached.
function silence() {
  const position = stop();
  if (playing?.button) setPlaying(playing.button, false);
  playing = null;
  return position;
}

function endAudio() {
  silence();
  paused = null;
}

function play(text, { button = null, passage = null, from, onEnd }) {
  silence();
  const { language } = story();
  playing = { button, passage };
  if (button) setPlaying(button, true);
  speak(text, language, {
    from,
    onEnd: completed => {
      silence();
      onEnd(completed);
    },
    onProblem: (problem, isReading) => {
      const fallback = isReading ? "Using this browser’s voice instead."
        : `This browser has no ${LANGUAGES[language].englishName} voice installed, so it can’t read this aloud.`;
      $("message").textContent = [problem, fallback].filter(Boolean).join(" ");
      if (isReading) return;
      if (passage) setAudio(false);
      else endAudio();
    },
  });
}

// The automatic read-through of a passage. Finishing it earns the replay icon.
function readPassage(passage, from) {
  passage.heard = false;
  play(passage.text, { passage, from, onEnd: completed => {
    if (!completed) return;
    passage.heard = true;
    save();
    showReplays();
  } });
}

function resumePassage() {
  if (!audio || !paused) return;
  const { passage, from } = paused;
  paused = null;
  readPassage(passage, from);
}

// "Hear it" and replay buttons. They interrupt an automatic read-through,
// which picks up afterwards where it left off.
function playButton(button, text) {
  const wasPlaying = playing?.button === button;
  const passage = playing?.passage;
  const from = silence();
  $("message").textContent = "";
  if (passage) paused = { passage, from };
  if (wasPlaying) resumePassage();
  else play(text, { button, onEnd: resumePassage });
}

function hearButton(word) {
  const button = element("button", { type: "button", textContent: "Hear it", hidden: !canSpeak() });
  button.addEventListener("click", () => playButton(button, word));
  return button;
}

const REPLAY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path class="again" d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4.5h4.5"/>
  <path class="stop" d="M7 7h10v10H7z"/>
</svg>`;

function replayButton(passage) {
  const button = element("button", { type: "button", className: "replay", innerHTML: REPLAY_ICON });
  setPlaying(button, false);
  button.addEventListener("click", () => playButton(button, passage.text));
  return button;
}

// Earlier passages can always be replayed. The newest has to be read through first.
function showReplays() {
  const { shown } = session();
  shown.forEach((passage, index) => {
    const button = $("passages").children[index]?.querySelector(".replay");
    if (button) button.hidden = !audio || (index === shown.length - 1 && !passage.heard);
  });
}

function setAudio(on) {
  endAudio();
  audio = on;
  if (on) {
    $("message").textContent = "";
    readPassage(session().shown.at(-1)); // turns audio off again if there is no voice
    const { next } = session();
    if (audio && next) fetchAhead(next.passage.text, story().language);
  }
  $("audio").setAttribute("aria-checked", audio);
  $("speed").hidden = !audio;
  showReplays();
}

function speedOption(speed) {
  const input = element("input", { type: "radio", name: "speed", value: speed, checked: speed === 1 });
  input.addEventListener("change", () => setRate(speed));
  return element("label", {}, input, element("span", { textContent: `${speed === 1 ? "1.0" : speed}x` }));
}

function wordNode(word, passageIndex) {
  const node = element("span", { className: "word", textContent: word, tabIndex: 0 });
  node.setAttribute("role", "button");
  const open = () => lookUp(word, passageIndex).then(() => keepInView(node));
  node.addEventListener("click", open);
  node.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    open();
  });
  return node;
}

function paragraphs(text, passageIndex) {
  return text.split("\n\n").map(paragraph => {
    const p = element("p");
    let end = 0;
    for (const match of paragraph.matchAll(WORD)) {
      p.append(paragraph.slice(end, match.index), wordNode(match[0], passageIndex));
      end = match.index + match[0].length;
    }
    p.append(paragraph.slice(end));
    return p;
  });
}

// Shows the author's version of a passage in the side panel, and what was
// changed, in place of any other. With no passage, closes the panel.
function showOriginal(index) {
  compared = index;
  const isOpen = index !== null;
  $("original").hidden = !isOpen;
  $("original-text").lang = story().language;
  $("original-text").replaceChildren(...(isOpen ? story().passages[index].original.split("\n\n") : [])
    .map(paragraph => element("p", { textContent: paragraph })));
  const changes = (isOpen && session().shown[index].changes) || [];
  $("changes").hidden = !changes.length;
  $("changes-list").replaceChildren(...changes.map(note => element("li", { textContent: note })));
  $("original").scrollTop = 0;
  labelComparisons();
}

function labelComparisons() {
  for (const link of document.querySelectorAll(".compare")) {
    const isOpen = Number(link.value) === compared;
    link.textContent = isOpen ? "Hide original" : "Compare with original";
    link.setAttribute("aria-expanded", isOpen);
  }
}

function compareLink(index) {
  const link = element("button", { type: "button", className: "compare", value: index, textContent: "Compare with original" });
  link.setAttribute("aria-controls", "original");
  link.setAttribute("aria-expanded", false);
  link.addEventListener("click", () => showOriginal(index === compared ? null : index));
  return link;
}

function passageNode(passage, index) {
  const text = element("div", { className: "text", lang: story().language }, ...paragraphs(passage.text, index));
  text.lastChild.append(" ", replayButton(passage));
  const { original } = story().passages[index];
  return element("section", { className: "passage", tabIndex: -1, ariaLabel: `Passage ${index + 1}` },
    text, ...(passage.text === original ? [] : [compareLink(index)]));
}

// Fetches what the words of a passage mean, once.
function loadWords(passage, index, from = story()) {
  if (passage.words) return Promise.resolve();
  if (!loading.has(passage)) {
    loading.set(passage, defineWords(from, index, passage.text).then(words => {
      passage.words = words;
      save();
      markWords();
    }).finally(() => loading.delete(passage)));
  }
  return loading.get(passage);
}

// Every passage's words, quietly. A click tries again and reports problems.
function loadAllWords() {
  session().shown.forEach((passage, index) => loadWords(passage, index).catch(console.error));
}

// Mark every form of a looked-up word, so "peep" lights up after "peeped".
function markWords() {
  session().shown.forEach(({ words = {}, clicks = {} }, index) => {
    for (const node of $("passages").children[index]?.querySelectorAll(".word") ?? []) {
      const lemma = words[normalize(node.textContent)]?.lemma;
      const marked = lemma !== undefined && vocabulary.isListed(session(), lemma);
      node.setAttribute("aria-pressed", marked);
      node.classList.toggle("again", marked && clicks[lemma] === "again");
    }
  });
}

// For when there is no definition to show.
function showNote(word, note) {
  showDefinition(null);
  $("definition").replaceChildren(
    element("p", { className: "headword", lang: story().language, textContent: word }),
    element("p", { className: "note", textContent: note }),
    closeButton());
  $("definition").classList.add("open");
}

// On a phone, the definition slides up over the text, so it needs a way out.
function closeButton() {
  const button = element("button", { type: "button", className: "close", ariaLabel: "Close", textContent: "×" });
  button.addEventListener("click", () => showDefinition(null));
  return button;
}

// Keeps a word in view when the definition slides up on a phone.
function keepInView(node) {
  if (!phone.matches || !$("definition").classList.contains("open")) return;
  const hidden = node.getBoundingClientRect().bottom + 24 - (innerHeight - $("definition").offsetHeight);
  if (hidden > 0) scrollBy({ top: hidden, behavior: scrollBehavior() });
}

const scrollBehavior = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

function showDefinition(entry) {
  if (playing?.button && $("definition").contains(playing.button)) {
    silence();
    resumePassage();
  }
  $("definition").classList.toggle("open", Boolean(entry));
  if (!entry) {
    $("definition").replaceChildren(element("p", { className: "note", textContent: "Click a word to see what it means here." }));
    return;
  }
  const { language, glossLanguage } = story();
  $("definition").replaceChildren(
    element("p", { className: "headword", lang: language, textContent: entry.word }),
    ...(entry.lemma.toLowerCase() === entry.word.toLowerCase() ? [] : [
      element("p", { className: "note" }, "from ", element("i", { lang: language, textContent: entry.lemma })),
    ]),
    element("p", { lang: glossLanguage, textContent: entry.meaning }),
    hearButton(entry.word),
    closeButton());
}

// The meaning stays folded so the reader tries to recall it first. Unfolding
// it counts as looking the word up again.
function lookedUpItem(card) {
  const { language, glossLanguage } = story();
  const meaning = element("p", { lang: glossLanguage, textContent: card.meaning });
  const toggle = element("button", { type: "button", lang: language, textContent: card.lemma });
  const show = open => {
    meaning.hidden = !open;
    toggle.setAttribute("aria-expanded", open);
  };
  show(opened.has(card.lemma));
  toggle.addEventListener("click", () => {
    const open = !opened.delete(card.lemma);
    if (open) {
      opened.add(card.lemma);
      const { lemma, word, meaning, partOfSpeech } = card;
      vocabulary.hold(session(), { lemma, word, meaning, partOfSpeech }, false);
      lookedUp();
      save();
    }
    show(open);
  });
  return element("li", {}, toggle, meaning);
}

function showVocabulary() {
  const { language } = story();
  const listed = vocabulary.listed(session());
  const known = vocabulary.known(session());
  $("looked-up").replaceChildren(...listed.map(lookedUpItem));
  if (!listed.length) $("looked-up").append(element("li", { className: "note", textContent: "None yet." }));
  $("known-count").textContent = `Words you seem to know (${known.length})`;
  $("known").replaceChildren(...Object.entries(PARTS_OF_SPEECH).flatMap(([part, heading]) => {
    const words = known.filter(card => (card.partOfSpeech ?? "other") === part).map(card => card.lemma);
    if (!words.length) return [];
    words.sort((a, b) => a.localeCompare(b, language));
    return [
      element("h4", { textContent: `${heading} (${words.length})` }),
      element("p", { lang: language, textContent: words.join(", ") }),
    ];
  }));
}

function labelContinue() {
  const finished = session().shown.length === story().passages.length;
  $("continue").textContent = finished ? "Read Again" : "Read More";
}

// Clicking a word shows its meaning and holds it as a lookup. If it was already
// on the list, the reader forgot it, so it turns darker in this passage. In the
// newest passage, a second click takes the first one back.
async function lookUp(word, passageIndex) {
  const id = current;
  const { shown } = session();
  const passage = shown[passageIndex];
  if (!passage.words) showNote(word, "Looking it up…");
  try {
    await loadWords(passage, passageIndex);
  } catch (error) {
    if (id === current) showNote(word, `${error.message} Click the word to try again.`);
    return;
  }
  if (id !== current || shown[passageIndex] !== passage) return;
  const found = passage.words[normalize(word)];
  if (!found) return showNote(word, "No definition for this word.");
  const entry = { word, ...found };
  const isNewest = passageIndex === shown.length - 1;
  const clicks = passage.clicks ??= {};
  if (isNewest && Object.hasOwn(clicks, entry.lemma)) {
    delete clicks[entry.lemma];
    vocabulary.undo(session(), entry.lemma);
    tookBack(entry.lemma);
    showDefinition(null);
  } else {
    clicks[entry.lemma] = vocabulary.isLearning(session(), entry.lemma) ? "again" : "new";
    vocabulary.hold(session(), entry, isNewest);
    lookedUp();
    showDefinition(entry);
  }
  save();
  showVocabulary();
  markWords();
}

// Every distinct word in the newest passage, with its dictionary form.
async function wordsJustRead(story, { shown }) {
  const passage = shown.at(-1);
  if (!passage) return [];
  // Without definitions, the reader's own lookups still count.
  await loadWords(passage, shown.length - 1, story).catch(console.error);
  const entries = {};
  for (const [word, found] of Object.entries(passage.words ?? {})) entries[found.lemma] ??= { word, ...found };
  return Object.values(entries);
}

// The latest sentence in which the reader looked a word up.
function sentenceOf({ lemma, word }, { shown }) {
  const passage = shown.findLast(({ clicks }) => clicks && Object.hasOwn(clicks, lemma));
  const sentences = passage?.text.match(/[^.!?]+[.!?]*[”"»]?/g) ?? [];
  return sentences.find(sentence => sentence.match(WORD)?.includes(word))?.trim();
}

// What a rewrite of the next passage should take into account. It is written
// while the reader is still on the newest one, so this assumes they will read
// that one without looking up anything more.
async function describeReader(story, session) {
  const expected = structuredClone({ deck: session.deck, pending: session.pending });
  const wordsRead = await wordsJustRead(story, session);
  const minutes = (session.shown.at(-1)?.text.match(WORD)?.length ?? 0) / WORDS_PER_MINUTE;
  vocabulary.finishPassage(expected, wordsRead);
  return {
    reviewWords: vocabulary.due(expected, Date.now() + minutes * 60_000).map(card => card.lemma),
    // The longest known words stand in for the reader's level.
    knownWords: vocabulary.known(session).map(card => card.lemma).sort((a, b) => b.length - a.length).slice(0, 10),
    lookups: vocabulary.listed(expected).slice(0, 12)
      .map(card => ({ word: card.word, lemma: card.lemma, sentence: sentenceOf(card, session) })),
  };
}

// Starts writing the next passage, with its definitions and audio.
// `reviewWords` says which words it was written around, once that is known.
function prepare(story, session) {
  const index = session.shown.length % story.passages.length;
  const job = {};
  job.result = (async () => {
    const reader = await describeReader(story, session);
    if (upcoming.get(session) !== job) return upcoming.get(session).result; // replaced meanwhile
    job.reviewWords = reader.reviewWords;
    const { text, changes, problem } = await nextPassage(story, index, reader);
    const next = { index, reviewWords: reader.reviewWords, passage: { text, changes }, problem };
    if (upcoming.get(session) === job) {
      session.next = next;
      save();
      loadWords(next.passage, index, story).catch(console.error);
      if (audio) fetchAhead(text, story.language);
    }
    return next;
  })();
  delete session.next;
  upcoming.set(session, job);
  return job;
}

// Gets the next passage ready while the reader is on this one. At the end of
// the story nothing is prepared, since few people read it again.
function prepareNext() {
  const { shown, next } = session();
  if (shown.length === story().passages.length || upcoming.has(session())) return;
  // An unread author's text is prepared again, because more words may be due by
  // now, and so is one that had to be replaced with a saved version.
  if (next?.index === shown.length && next.reviewWords.length && !next.problem) {
    upcoming.set(session(), { reviewWords: next.reviewWords, result: Promise.resolve(next) });
    loadWords(next.passage, next.index, story()).catch(console.error);
  } else {
    prepare(story(), session()).result.catch(console.error);
  }
}

// If the next passage would be the author's own text, nothing is lost by
// writing it around the words looked up in this one instead. Once it has been
// written around some words, later lookups wait for the passage after it.
function useLookups(story, session) {
  const job = upcoming.get(session);
  if (job && !job.reviewWords?.length && Object.keys(session.pending).length) {
    prepare(story, session).result.catch(console.error);
  }
}

// Gives the reader a moment to look up more words before useLookups().
function lookedUp() {
  clearTimeout(pause);
  pause = setTimeout((...args) => { if (!busy) useLookups(...args); }, PAUSE, story(), session());
}

// A lookup was taken back. If the next passage was written around it, start over.
function tookBack(lemma) {
  if (busy || vocabulary.isListed(session(), lemma)) return;
  if (upcoming.get(session())?.reviewWords?.includes(lemma)) {
    prepare(story(), session()).result.catch(console.error);
  }
}

async function advance({ scroll = true } = {}) {
  if (busy) return;
  busy = true;
  $("language").disabled = true;
  endAudio();
  $("message").textContent = "";
  $("continue").disabled = true;
  $("continue").textContent = "One moment…";
  try {
    clearTimeout(pause);
    useLookups(story(), session());
    const { index, passage, problem } = await (upcoming.get(session()) ?? prepare(story(), session())).result;
    vocabulary.finishPassage(session(), await wordsJustRead(story(), session()));
    upcoming.delete(session());
    delete session().next;
    opened.clear();
    showDefinition(null);
    if (phone.matches) showOriginal(null); // it would cover the new passage
    if (problem) $("message").textContent = `${problem} Here is a saved version instead.`;
    const { shown } = session();
    if (index === 0) {
      shown.length = 0;
      showOriginal(null);
      $("passages").replaceChildren();
    }
    shown.push(passage);
    save();
    loadAllWords();
    const node = passageNode(passage, index);
    $("passages").append(node);
    showVocabulary();
    showReplays();
    if (audio) readPassage(passage);
    if (scroll) {
      node.focus({ preventScroll: true });
      node.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
    }
    markWords();
    prepareNext();
  } catch (error) {
    upcoming.delete(session()); // so that trying again starts afresh
    throw error;
  } finally {
    busy = false;
    $("language").disabled = $("continue").disabled = false;
    labelContinue();
  }
}

async function openLanguage(id) {
  endAudio();
  $("message").textContent = "";
  current = saved.language = id;
  opened.clear();
  sessions[id] ??= { shown: [], deck: {}, pending: {} };
  save();
  $("title").textContent = story().title;
  $("title").lang = story().language;
  $("byline").textContent = story().author;
  $("passages").replaceChildren(...session().shown.map(passageNode));
  showOriginal(null);
  showDefinition(null);
  if (!session().shown.length) return advance({ scroll: false });
  loadAllWords();
  labelContinue();
  showVocabulary();
  showReplays();
  if (audio && !session().shown.at(-1).heard) readPassage(session().shown.at(-1));
  markWords();
  prepareNext();
}

function reset() {
  if (!confirm(`Clear your ${LANGUAGES[current].englishName} words and go back to the first passage?`)) return;
  delete sessions[current];
  openLanguage(current);
}

try {
  const [{ live, voice }] = await Promise.all([
    connect(),
    ...Object.keys(LANGUAGES).map(async id => { stories[id] = await loadStory(id); }),
  ]);
  if (voice) useGoogle();
  $("source").textContent = live
    ? "Definitions are written live by Claude Haiku, and simplified passages by Claude Sonnet, which sees the words you looked up."
    : "Definitions and simplified passages are saved samples, not live model output.";
  $("language").append(...Object.entries(LANGUAGES).map(([id, { name }]) =>
    element("option", { value: id, lang: id, textContent: name })));
  $("language").addEventListener("change", () => openLanguage($("language").value));
  $("audio-controls").hidden = !canSpeak();
  $("audio").addEventListener("click", () => setAudio(!audio));
  $("speed").append(...SPEEDS.map(speedOption));
  $("continue").addEventListener("click", () => advance());
  window.addEventListener("pagehide", stop);
  $("original-close").addEventListener("click", () => showOriginal(null));
  $("reset").addEventListener("click", reset);
  if (Object.hasOwn(LANGUAGES, saved.language ?? "")) $("language").value = saved.language;
  await openLanguage($("language").value);
} catch (error) {
  console.error(error);
  $("message").textContent = "The stories didn’t load. Try refreshing the page.";
}
