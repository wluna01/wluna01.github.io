// Reads text aloud: with Google's voices if the backend in ../worker has a key
// for them, and otherwise with the browser's own.
//
// A position says where reading stopped, so it can pick up from there. It is
// { seconds } for Google's audio and { sentence } for the browser's voice.

import { api } from "./story-source.js";

const synth = window.speechSynthesis;
synth?.getVoices(); // some browsers only start loading voices when asked

let google = false;
let run = 0; // goes up whenever reading starts or stops, so late events can tell
let rate = 1;
let position = {};
let restartSentence = null; // set while the browser's voice is reading

export const useGoogle = () => { google = true; };
export const canSpeak = () => google || Boolean(synth);

export function stop() {
  run++;
  if (!player.paused) position = { seconds: player.currentTime };
  player.pause();
  synth?.cancel();
  restartSentence = null;
  return position;
}

export function setRate(value) {
  rate = value;
  player.defaultPlaybackRate = player.playbackRate = rate;
  // The browser's voice can't change speed mid-sentence, so it starts the
  // sentence again.
  restartSentence?.();
}

// onEnd gets true if the text was read to its end. onProblem gets a message,
// and whether the text is being read in the browser's voice instead.
export function speak(text, language, { from = {}, onEnd, onProblem }) {
  stop();
  position = from;
  if (!google) {
    if (!speakWithBrowser(text, language, from, onEnd)) onProblem(null, false);
    return;
  }
  const current = ++run;
  unlock();
  speakWithGoogle(text, language, from, onEnd, () => current === run).catch(error => {
    if (current !== run) return;
    console.error(error);
    onProblem(error.message, speakWithBrowser(text, language, from, onEnd));
  });
}

// --- Google's voices ---

const player = new Audio();
const clips = new Map(); // language and text -> its audio, so replaying asks for nothing

// Browsers only let a page play sound after a click, and Safari wants the click
// and the first sound to be close together. The audio takes a moment to arrive,
// so play a silent clip on the same player in the meantime.
const SILENCE = "data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==";
let unlocked = false;
function unlock() {
  if (unlocked) return;
  player.src = SILENCE;
  player.play().then(() => { unlocked = true; }, () => {});
}

async function fetchClip(text, language) {
  const response = await fetch(api("speech"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language, text }),
  }).catch(() => { throw new Error("The Google voice couldn’t be reached."); });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(error ?? "The Google voice didn’t answer.");
  }
  return URL.createObjectURL(await response.blob());
}

function clip(text, language) {
  const key = `${language} ${text}`;
  if (!clips.has(key)) {
    clips.set(key, fetchClip(text, language).catch(error => {
      clips.delete(key);
      throw error;
    }));
  }
  return clips.get(key);
}

// Gets the audio of a text that will probably be read aloud soon.
export function fetchAhead(text, language) {
  if (google) clip(text, language).catch(console.error); // speak() will try again
}

async function speakWithGoogle(text, language, { seconds = 0 }, onEnd, isCurrent) {
  const source = await clip(text, language);
  if (!isCurrent()) return;
  player.onended = () => { if (isCurrent()) onEnd(true); };
  player.src = source;
  player.defaultPlaybackRate = player.playbackRate = rate;
  player.currentTime = seconds;
  await player.play().catch(() => { throw new Error("The browser didn’t play the Google voice."); });
}

// --- The browser's voice ---

function findVoice(language) {
  const voices = synth?.getVoices().filter(v => v.lang.toLowerCase().startsWith(language)) ?? [];
  return voices.find(v => v.default) ?? voices[0];
}

// Returns false if this device has no voice for the language, because an
// English voice reading Spanish would teach the wrong pronunciation.
function speakWithBrowser(text, language, { sentence = 0 }, onEnd) {
  const voice = findVoice(language);
  if (!voice) return false;
  // Chrome can cut off long utterances, so read one sentence at a time.
  const sentences = text.match(/[^.!?]+[.!?]*[”"»]?\s*/g) ?? [text];
  const readFrom = index => {
    const current = ++run;
    position = { sentence: index };
    if (synth.speaking) synth.cancel();
    if (index === sentences.length) {
      restartSentence = null;
      onEnd(true);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(sentences[index]);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = rate;
    utterance.onend = () => { if (current === run) readFrom(index + 1); };
    utterance.onerror = () => { if (current === run) { stop(); onEnd(false); } };
    restartSentence = () => readFrom(index);
    synth.speak(utterance);
  };
  readFrom(sentence);
  return true;
}
