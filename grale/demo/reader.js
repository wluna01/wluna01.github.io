import { LANGUAGES, loadStory, define, nextPassage } from "./samples.js";
import { canSpeak, setRate, speak, stop } from "./speech.js";
import * as storage from "./storage.js";
import * as vocabulary from "./vocabulary.js";

const $ = id => document.getElementById(id);
const WORD = /\p{L}+(?:['’-]\p{L}+)*/gu;

const SPEEDS = [1, 0.75, 1.25];
const PARTS_OF_SPEECH = { noun: "Nouns", verb: "Verbs", adjective: "Adjectives", adverb: "Adverbs", other: "Other" };

const stories = {};  // language -> its story
const saved = storage.load(); // { language, sessions: { language: { shown: [passage], deck } } }
const sessions = saved.sessions ??= {};
let current = null;
let audio = false;   // whether passages are read aloud as they appear
let playing = null;  // { button, passage }: a button's sound, or a passage's first read-through
let paused = null;   // { passage, from }: a read-through that a button interrupted
let busy = false;
let speed = SPEEDS[0];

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

// Stops the voice and returns the sentence it had reached.
function silence() {
  const sentence = stop();
  if (playing?.button) setPlaying(playing.button, false);
  playing = null;
  return sentence;
}

function endAudio() {
  silence();
  paused = null;
}

function play(text, { button = null, passage = null, from = 0, onEnd }) {
  silence();
  $("message").textContent = "";
  const { language } = story();
  const started = speak(text, language, completed => {
    silence();
    onEnd(completed);
  }, from);
  if (!started) {
    $("message").textContent = `This browser has no ${LANGUAGES[language].englishName} voice installed, so it can’t read this aloud.`;
    return false;
  }
  playing = { button, passage };
  if (button) setPlaying(button, true);
  return true;
}

// The automatic read-through of a passage. Finishing it earns the replay icon.
function readPassage(passage, from = 0) {
  return play(passage.text, { passage, from, onEnd: completed => {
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
// which picks up afterwards at the sentence it had reached.
function playButton(button, text) {
  const wasPlaying = playing?.button === button;
  const passage = playing?.passage;
  const from = silence();
  if (passage) paused = { passage, from };
  if (wasPlaying) resumePassage();
  else if (!play(text, { button, onEnd: resumePassage })) paused = null;
}

function hearButton(word) {
  const button = element("button", { type: "button", textContent: "Hear it", hidden: !canSpeak });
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

function showReplays() {
  session().shown.forEach((passage, index) => {
    const button = $("passages").children[index]?.querySelector(".replay");
    if (button) button.hidden = !audio || !passage.heard;
  });
}

function setAudio(on) {
  endAudio();
  audio = on;
  if (on && !readPassage(session().shown.at(-1))) audio = false;
  $("audio").setAttribute("aria-checked", audio);
  showReplays();
}

function useSpeed(value) {
  speed = value;
  setRate(speed);
  const label = `${speed === 1 ? "1.0" : speed}x`;
  $("speed").textContent = label;
  $("speed").ariaLabel = `Voice speed ${label}`;
}

function wordNode(word, passageIndex) {
  const node = element("span", { className: "word", textContent: word, tabIndex: 0 });
  node.setAttribute("role", "button");
  const open = () => lookUp(word, passageIndex);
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

function passageNode(passage, index) {
  const text = element("div", { className: "text", lang: story().language }, ...paragraphs(passage.text, index));
  text.lastChild.append(" ", replayButton(passage));
  return element("section", { className: "passage", tabIndex: -1, ariaLabel: `Passage ${index + 1}` },
    text);
}

// Mark every form of a looked-up word, so "peep" lights up after "peeped".
async function markWords() {
  const { deck } = session();
  const [shownStory, sections] = [story(), [...$("passages").children]];
  for (const [index, section] of sections.entries()) {
    for (const node of section.querySelectorAll(".word")) {
      const entry = await define(shownStory, index, node.textContent);
      node.setAttribute("aria-pressed", Boolean(entry) && vocabulary.isLearning(deck, entry.lemma));
    }
  }
}

function showDefinition(entry) {
  if (playing?.button && $("definition").contains(playing.button)) {
    silence();
    resumePassage();
  }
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
    hearButton(entry.word));
}

// Cards saved before parts of speech were added get theirs from the story.
function partOfSpeech(card) {
  const part = card.partOfSpeech ?? story().partsOfSpeech[card.lemma];
  return Object.hasOwn(PARTS_OF_SPEECH, part ?? "") ? part : "other";
}

function showVocabulary() {
  const { deck } = session();
  const { language, glossLanguage } = story();
  const learning = vocabulary.learning(deck);
  const known = vocabulary.known(deck);
  $("looked-up").replaceChildren(...learning.map(card =>
    element("li", {},
      element("b", { lang: language, textContent: card.lemma }), " ",
      element("span", { lang: glossLanguage, textContent: card.meaning }))));
  if (!learning.length) $("looked-up").append(element("li", { className: "note", textContent: "None yet." }));
  $("known-count").textContent = `Words you seem to know (${known.length})`;
  $("known").replaceChildren(...Object.entries(PARTS_OF_SPEECH).flatMap(([part, heading]) => {
    const words = known.filter(card => partOfSpeech(card) === part).map(card => card.lemma);
    if (!words.length) return [];
    words.sort((a, b) => a.localeCompare(b, language));
    return [
      element("h4", { textContent: `${heading} (${words.length})` }),
      element("p", { lang: language, textContent: words.join(", ") }),
    ];
  }));
}

function button(label, onClick) {
  const node = element("button", { type: "button", textContent: label });
  node.addEventListener("click", onClick);
  return node;
}

// Outside a card, this offers practice when words are due.
function showPractice() {
  const ready = vocabulary.due(session().deck).length;
  $("looked-up").hidden = false;
  $("practice").dataset.card = "";
  $("practice").replaceChildren(...(ready
    ? [button(`Practice ${ready} ${ready === 1 ? "word" : "words"}`, showCard)]
    : []));
}

function showCard() {
  const [card] = vocabulary.due(session().deck);
  if (!card) return showPractice();
  const { language, glossLanguage } = story();
  const answer = remembered => {
    vocabulary.answerCard(session().deck, card.lemma, remembered);
    save();
    showVocabulary();
    markWords();
    showCard();
    $("practice").querySelector("button")?.focus();
  };
  const reveal = button("Show meaning", () => {
    const got = button("I knew it", () => answer(true));
    reveal.replaceWith(
      element("p", { lang: glossLanguage, textContent: card.meaning }),
      element("div", { className: "controls" }, got, button("I forgot", () => answer(false))));
    got.focus();
  });
  // The list and the last definition would give the answer away.
  $("looked-up").hidden = true;
  showDefinition(null);
  $("practice").dataset.card = card.lemma;
  $("practice").replaceChildren(element("p", { className: "headword", lang: language, textContent: card.word }), reveal);
}

function labelContinue() {
  const finished = session().shown.length === story().passages.length;
  $("continue").textContent = finished ? "Read Again" : "Read More";
}

// Clicking a word looks it up. Clicking any highlighted form of it again takes
// it off the list, so later passages no longer treat it as unknown.
async function lookUp(word, passageIndex) {
  const id = current;
  const found = await define(story(), passageIndex, word);
  if (id !== current) return;
  const { deck } = session();
  if (!found) {
    showDefinition({ word, lemma: word, meaning: "No saved definition for this word." });
    return;
  }
  const entry = { word, ...found };
  if (vocabulary.isLearning(deck, entry.lemma)) {
    vocabulary.forget(deck, entry.lemma);
    showDefinition(null);
  } else {
    vocabulary.lookUp(deck, entry);
    showDefinition(entry);
  }
  save();
  showVocabulary();
  showPractice();
  await markWords();
}

// Every distinct word in the newest passage, with its dictionary form.
async function wordsJustRead() {
  const { shown } = session();
  const entries = {};
  for (const [word] of (shown.at(-1)?.text ?? "").matchAll(WORD)) {
    const found = await define(story(), shown.length - 1, word);
    if (found) entries[found.lemma] ??= { word, ...found };
  }
  return Object.values(entries);
}

async function advance({ scroll = true } = {}) {
  if (busy) return;
  busy = true;
  $("language").disabled = true;
  endAudio();
  try {
    const { shown, deck } = session();
    vocabulary.finishPassage(deck, await wordsJustRead());
    if (shown.length === story().passages.length) {
      shown.length = 0;
      $("passages").replaceChildren();
    }
    const reviewWords = vocabulary.due(deck).map(card => card.lemma);
    shown.push(await nextPassage(story(), shown.length, reviewWords));
    save();
    const node = passageNode(shown.at(-1), shown.length - 1);
    $("passages").append(node);
    labelContinue();
    showVocabulary();
    showPractice();
    showReplays();
    if (audio) readPassage(shown.at(-1));
    if (scroll) {
      node.focus({ preventScroll: true });
      node.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    }
    await markWords();
  } finally {
    busy = false;
    $("language").disabled = false;
  }
}

async function openLanguage(id) {
  endAudio();
  $("message").textContent = "";
  current = saved.language = id;
  sessions[id] ??= { shown: [], deck: {} };
  save();
  $("title").textContent = story().title;
  $("title").lang = story().language;
  $("byline").textContent = story().author;
  $("passages").replaceChildren(...session().shown.map(passageNode));
  showDefinition(null);
  if (!session().shown.length) return advance({ scroll: false });
  labelContinue();
  showVocabulary();
  showPractice();
  showReplays();
  if (audio && !session().shown.at(-1).heard) readPassage(session().shown.at(-1));
  await markWords();
}

function reset() {
  if (!confirm(`Clear your ${LANGUAGES[current].englishName} words and go back to the first passage?`)) return;
  delete sessions[current];
  openLanguage(current);
}

try {
  await Promise.all(Object.keys(LANGUAGES).map(async id => { stories[id] = await loadStory(id); }));
  $("language").append(...Object.entries(LANGUAGES).map(([id, { name }]) =>
    element("option", { value: id, lang: id, textContent: name })));
  $("language").addEventListener("change", () => openLanguage($("language").value));
  $("audio-controls").hidden = !canSpeak;
  $("audio").addEventListener("click", () => setAudio(!audio));
  $("speed").addEventListener("click", () => useSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]));
  useSpeed(speed);
  $("continue").addEventListener("click", () => advance());
  window.addEventListener("pagehide", stop);
  $("reset").addEventListener("click", reset);
  if (Object.hasOwn(LANGUAGES, saved.language ?? "")) $("language").value = saved.language;
  await openLanguage($("language").value);
  setInterval(() => {
    if (!$("practice").dataset.card) showPractice();
  }, 15_000);
} catch (error) {
  console.error(error);
  $("message").textContent = "The stories didn’t load. Try refreshing the page.";
}
