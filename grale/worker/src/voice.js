// Reads text aloud with the Google voices the original GRALE used.

const VOICES = {
  en: { languageCode: "en-US", name: "en-US-Neural2-C" },
  es: { languageCode: "es-US", name: "es-US-Neural2-A" },
};
const PRICE = 16; // $ per million characters, after the first million each month

export class VoiceError extends Error {}

// The page gets a short message, and the terminal gets Google's own words.
async function explain(response, key) {
  const { error } = await response.json().catch(() => ({}));
  console.error(`Google said ${response.status}: ${error?.message?.replaceAll(key, "[key]")}`);
  const reason = error?.details?.find(detail => detail.reason)?.reason;
  if (reason === "API_KEY_INVALID") {
    console.error("Check GOOGLE_TTS_API_KEY in ~/.grale.env. It should be an API key from Google Cloud, under APIs & Services > Credentials. A temporary access token won't work.");
    return "The Google key was not accepted.";
  }
  if (response.status === 403) return "The Google key isn’t allowed to use Text-to-Speech.";
  if (response.status === 429) return "The Google voice has reached its limit.";
  return "The Google voice didn’t answer.";
}

async function synthesize(env, voice, text) {
  // GOOGLE_TTS_BASE_URL is only for tests that stand in for Google.
  const base = env.GOOGLE_TTS_BASE_URL || "https://texttospeech.googleapis.com";
  let response;
  try {
    response = await fetch(`${base}/v1/text:synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": env.GOOGLE_TTS_API_KEY },
      body: JSON.stringify({ input: { text }, voice, audioConfig: { audioEncoding: "MP3" } }),
    });
  } catch {
    throw new VoiceError("The Google voice couldn’t be reached.");
  }
  if (!response.ok) throw new VoiceError(await explain(response, env.GOOGLE_TTS_API_KEY));
  const { audioContent } = await response.json();
  if (!audioContent) throw new VoiceError("The Google voice didn’t answer.");
  console.log(`Audio: ${text.length} characters, about $${(text.length * PRICE / 1e6).toFixed(5)} beyond the free million a month`);
  return Uint8Array.from(atob(audioContent), char => char.charCodeAt(0));
}

// Audio is kept for a month, so a passage is paid for once however often it is
// played. The page changes the speed itself, which costs nothing.
export async function readAloud(env, language, text) {
  const voice = VOICES[language];
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${voice.name}\n${text}`));
  const hash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  const key = `https://audio.invalid/${hash}`;
  const kept = await caches.default.match(key);
  if (kept) return kept;
  const audio = new Response(await synthesize(env, voice, text), {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=2592000" },
  });
  await caches.default.put(key, audio.clone());
  return audio;
}
