// Reads text aloud with the browser's built-in voices.

const synth = window.speechSynthesis;
let run = 0;
let rate = 1;
let sentence = 0; // the one being read
let restartSentence = null; // set while something is being read

export const canSpeak = Boolean(synth);
synth?.getVoices(); // some browsers only start loading voices when asked

function findVoice(language) {
  const voices = synth.getVoices().filter(v => v.lang.toLowerCase().startsWith(language));
  return voices.find(v => v.default) ?? voices[0];
}

// Returns the sentence it stopped at, so reading can pick up from there.
export function stop() {
  run++;
  synth?.cancel();
  restartSentence = null;
  return sentence;
}

// A voice can't change speed mid-sentence, so if one is being read, it starts
// that sentence again at the new speed.
export function setRate(value) {
  rate = value;
  restartSentence?.();
}

// Returns false if this device has no voice for the language, because an
// English voice reading Spanish would teach the wrong pronunciation. onEnd gets
// true if the text was read to its end.
export function speak(text, language, onEnd = () => {}, from = 0) {
  stop();
  const voice = findVoice(language);
  if (!voice) return false;
  // Chrome can cut off long utterances, so read one sentence at a time.
  const sentences = text.match(/[^.!?]+[.!?]*[”"»]?\s*/g) ?? [text];
  const readFrom = index => {
    const current = ++run;
    sentence = index;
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
  readFrom(from);
  return true;
}
