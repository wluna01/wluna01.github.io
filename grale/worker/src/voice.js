// Reads text aloud with the Google voices the original GRALE used.

const VOICES = {
  en: { languageCode: "en-US", name: "en-US-Neural2-C" },
  es: { languageCode: "es-US", name: "es-US-Neural2-A" },
};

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
  console.log(`Audio: ${text.length} characters`);
  return Uint8Array.from(atob(audioContent), char => char.charCodeAt(0));
}

export const voiceName = language => VOICES[language].name;

export async function readAloud(env, language, text) {
  return new Response(await synthesize(env, VOICES[language], text), { headers: { "Content-Type": "audio/mpeg" } });
}
