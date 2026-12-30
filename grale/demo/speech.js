// Reads text aloud with the browser's built-in voices.

const synth = window.speechSynthesis;
let run = 0;

export const canSpeak = Boolean(synth);
synth?.getVoices(); // some browsers only start loading voices when asked

function findVoice(language) {
  const voices = synth.getVoices().filter(v => v.lang.toLowerCase().startsWith(language));
  return voices.find(v => v.default) ?? voices[0];
}

export function stop() {
  run++;
  synth?.cancel();
}

// Returns false if this device has no voice for the language, because an
// English voice reading Spanish would teach the wrong pronunciation.
export function speak(text, language, rate, onEnd = () => {}) {
  stop();
  const voice = findVoice(language);
  if (!voice) return false;
  const current = run;
  // Chrome can cut off long utterances, so read one sentence at a time.
  const sentences = text.match(/[^.!?]+[.!?]*[”"»]?\s*/g) ?? [text];
  sentences.forEach((sentence, i) => {
    const utterance = new SpeechSynthesisUtterance(sentence);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = rate;
    if (i === sentences.length - 1) {
      utterance.onend = () => { if (current === run) onEnd(); };
    }
    utterance.onerror = () => { if (current === run) { stop(); onEnd(); } };
    synth.speak(utterance);
  });
  return true;
}
