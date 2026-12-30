import { LANGUAGES, loadStory, define, nextPassage } from "./samples.js";
import { canSpeak, setRate, speak, stop } from "./speech.js";

const $ = id => document.getElementById(id);
const WORD = /\p{L}+(?:['’-]\p{L}+)*/gu;

const SPEEDS = [1, 0.75, 1.25];

const stories = {};  // language -> its story
const sessions = {}; // language -> { shown: [passage], lookedUp: [word] }
let current = null;
let playing = null;  // the Listen or "Hear it" button in use
let busy = false;
let speed = SPEEDS[0];

const story = () => stories[current];
const session = () => sessions[current];

function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function stopReading() {
  stop();
  if (playing) playing.textContent = playing.dataset.label;
  playing = null;
}

function readAloud(button, text) {
  const wasPlaying = playing === button;
  stopReading();
  $("message").textContent = "";
  if (wasPlaying) return;
  const { language } = story();
  const started = speak(text, language, stopReading);
  if (!started) {
    $("message").textContent = `This browser has no ${LANGUAGES[language].englishName} voice installed, so it can’t read this aloud.`;
    return;
  }
  playing = button;
  button.textContent = "Stop";
}

function hearButton(word) {
  const button = element("button", { type: "button", textContent: "Hear it", hidden: !canSpeak });
  button.dataset.label = "Hear it";
  button.addEventListener("click", () => readAloud(button, word));
  return button;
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
  return element("section", { className: "passage", tabIndex: -1, ariaLabel: `Passage ${index + 1}` },
    text);
}

// Mark every form of a looked-up word, so "peep" lights up after "peeped".
async function markWords() {
  const lemmas = new Set(session().lookedUp.map(w => w.lemma));
  const [shownStory, sections] = [story(), [...$("passages").children]];
  for (const [index, section] of sections.entries()) {
    for (const node of section.querySelectorAll(".word")) {
      const entry = await define(shownStory, index, node.textContent);
      node.setAttribute("aria-pressed", Boolean(entry) && lemmas.has(entry.lemma));
    }
  }
}

function showDefinition(entry) {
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

function showLookedUp() {
  const { lookedUp } = session();
  $("looked-up").replaceChildren(...lookedUp.map(entry =>
    element("li", {},
      element("b", { lang: story().language, textContent: entry.lemma }), " ",
      element("span", { lang: story().glossLanguage, textContent: entry.meaning }))));
  if (!lookedUp.length) $("looked-up").append(element("li", { className: "note", textContent: "None yet." }));
}

function showProgress() {
  const read = session().shown.length;
  const total = story().passages.length;
  $("progress").textContent = read === total ? `Passage ${read} of ${total}. That’s the end of this sample.` : `Passage ${read} of ${total}`;
  $("continue").disabled = read === total;
}

// Clicking a word looks it up. Clicking any highlighted form of it again takes
// it off the list, so later passages no longer treat it as unknown.
async function lookUp(word, passageIndex) {
  const id = current;
  const found = await define(story(), passageIndex, word);
  if (id !== current) return;
  if (playing && playing !== $("listen")) stopReading();
  const { lookedUp } = session();
  const listed = lookedUp.findIndex(w => w.lemma === found?.lemma);
  if (listed !== -1) {
    lookedUp.splice(listed, 1);
    showDefinition(null);
    showLookedUp();
    await markWords();
    return;
  }
  const entry = found ? { word, ...found } : { word, lemma: word, meaning: "No saved definition for this word." };
  showDefinition(entry);
  if (!found) return;
  lookedUp.unshift(entry);
  showLookedUp();
  await markWords();
}

async function advance() {
  const { shown, lookedUp } = session();
  if (busy || shown.length === story().passages.length) return;
  busy = true;
  stopReading();
  try {
    const id = current;
    const passage = await nextPassage(story(), shown.length, lookedUp);
    shown.push(passage);
    if (id !== current) return;
    const node = passageNode(passage, shown.length - 1);
    $("passages").append(node);
    showProgress();
    if (shown.length > 1) {
      node.focus({ preventScroll: true });
      node.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    }
    await markWords();
  } finally {
    busy = false;
  }
}

async function openLanguage(id) {
  stopReading();
  $("message").textContent = "";
  current = id;
  sessions[id] ??= { shown: [], lookedUp: [] };
  $("title").textContent = story().title;
  $("title").lang = story().language;
  $("byline").textContent = story().author;
  $("passages").replaceChildren(...session().shown.map(passageNode));
  showDefinition(null);
  showLookedUp();
  if (session().shown.length) {
    showProgress();
    await markWords();
  } else {
    await advance();
  }
}

try {
  await Promise.all(Object.keys(LANGUAGES).map(async id => { stories[id] = await loadStory(id); }));
  $("language").append(...Object.entries(LANGUAGES).map(([id, { name }]) =>
    element("option", { value: id, lang: id, textContent: name })));
  $("language").addEventListener("change", () => openLanguage($("language").value));
  $("listen").hidden = $("speed").hidden = !canSpeak;
  $("listen").addEventListener("click", () => readAloud($("listen"), session().shown.at(-1).text));
  $("speed").addEventListener("click", () => useSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]));
  useSpeed(speed);
  $("continue").addEventListener("click", advance);
  window.addEventListener("pagehide", stop);
  await openLanguage($("language").value);
} catch (error) {
  console.error(error);
  $("message").textContent = "The stories didn’t load. Try refreshing the page.";
}
