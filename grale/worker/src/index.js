// The part of the demo that holds the API key. The page only ever talks to
// these addresses:
//   GET  /api/status       { live, voice }: what is available right now?
//   POST /api/definitions  { language, text }                             -> { words }
//   POST /api/passage      { language, index, reviewWords, knownWords, lookups } -> { text, changes }
//   POST /api/speech       { language, text }                             -> MP3 audio
// GET /api/usage is for the owner. The paid ones answer 429 when a limit is reached.

import Anthropic from "@anthropic-ai/sdk";
import { keep } from "./kept.js";
import { defineWords, mostForRewrite, mostForWords, rewritePassage, UnusableReply } from "./models.js";
import { readAloud, VoiceError, voiceName } from "./voice.js";
import alice from "../../demo/stories/alice.json";
import tortuga from "../../demo/stories/tortuga.json";

export { Budget } from "./budget.js";
export { Kept } from "./kept.js";

const STORIES = { en: alice, es: tortuga };
const MAX_TEXT = 3000;
const MAX_SENTENCE = 300;
const VOCABULARY = /^\p{L}[\p{L}'’ -]{0,39}$/u;

class BadRequest extends Error {}

function findStory(language) {
  if (!Object.hasOwn(STORIES, language ?? "")) throw new BadRequest("Unknown language");
  return STORIES[language];
}

function passageText(text) {
  if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT) throw new BadRequest("Bad text");
  return text;
}

// Only plain words go into a prompt, so a list can't carry instructions.
function vocabulary(list, limit) {
  if (!Array.isArray(list)) throw new BadRequest("Expected a list of words");
  return list.filter(word => typeof word === "string" && VOCABULARY.test(word)).slice(0, limit);
}

// Words the reader looked up: [{ word, lemma, sentence }].
function lookupList(list, limit) {
  if (!Array.isArray(list)) throw new BadRequest("Expected a list of lookups");
  return list
    .filter(entry => vocabulary([entry?.word, entry?.lemma], 2).length === 2)
    .slice(0, limit)
    .map(({ word, lemma, sentence }) => ({
      word, lemma, sentence: typeof sentence === "string" ? sentence.replace(/[<>\s]+/g, " ").slice(0, MAX_SENTENCE) : "",
    }));
}

class LimitReached extends Error {}

const LIMITS = {
  day: "Today’s live answers have run out.",
  address: "You’ve used today’s live answers.",
  rate: "That was a lot of requests at once.",
};

const budget = env => env.BUDGET.get(env.BUDGET.idFromName("all"));

// Who is asking, as a code that can't be turned back into an address. A home
// usually has a whole block of IPv6 addresses, so only the block counts.
async function visitor(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const block = ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
  const secret = env.ANTHROPIC_API_KEY ?? env.GOOGLE_TTS_API_KEY ?? "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${secret} ${block}`));
  return [...new Uint8Array(digest).slice(0, 12)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

// Runs something that costs money, if the limits allow. `work` gets a function
// to report dollars spent.
async function pay(request, env, most, work) {
  const { refused, reservation } = await budget(env).reserve(await visitor(request, env), most);
  if (refused) throw new LimitReached(refused);
  let dollars = 0;
  try {
    const result = await work(cost => { dollars += cost; });
    await budget(env).settle(reservation, { dollars, characters: most.characters });
    return result;
  } catch (error) {
    // Keep the whole reservation if we can't tell what was billed.
    const known = dollars || error instanceof Anthropic.APIError || error instanceof VoiceError;
    if (known) await budget(env).settle(reservation, { dollars });
    throw error;
  }
}

const routes = {
  "GET /api/status": async (request, env) => {
    const left = await budget(env).available(await visitor(request, env));
    return {
      live: Boolean(env.ANTHROPIC_API_KEY) && left.live,
      voice: Boolean(env.GOOGLE_TTS_API_KEY) && left.voice,
    };
  },

  "POST /api/definitions": async (request, env) => {
    const { language, text } = await request.json();
    const story = findStory(language);
    passageText(text);
    // Raise the number when the prompt or the model changes.
    return keep(env, ["definitions 1", language, text], async () => {
      const words = await pay(request, env, { dollars: mostForWords(text) }, spend => defineWords(client(env), story, text, spend));
      return { type: "application/json", body: JSON.stringify({ words }) };
    });
  },

  "POST /api/speech": async (request, env) => {
    const { language, text } = await request.json();
    findStory(language);
    passageText(text);
    return keep(env, ["speech 1", voiceName(language), text], async () => ({
      type: "audio/mpeg",
      body: await pay(request, env, { characters: text.length }, () => readAloud(env, language, text)),
    }));
  },

  "POST /api/passage": async (request, env) => {
    const { language, index, reviewWords, knownWords, lookups = [] } = await request.json();
    const story = findStory(language);
    if (!Number.isInteger(index) || !story.passages[index]) throw new BadRequest("Unknown passage");
    const reader = {
      reviewWords: vocabulary(reviewWords, 3),
      knownWords: vocabulary(knownWords, 10),
      lookups: lookupList(lookups, 12),
    };
    return pay(request, env, { dollars: mostForRewrite() }, spend => rewritePassage(client(env), story, index, reader, spend));
  },

  // How much each day cost, and which days reached the limit. Open on your own
  // computer. Online, it needs ?key= with the USAGE_KEY secret.
  "GET /api/usage": async (request, env) => {
    const { hostname, searchParams } = new URL(request.url);
    const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
    if (!isLocal && !(env.USAGE_KEY && searchParams.get("key") === env.USAGE_KEY)) throw new BadRequest("Not allowed");
    return new Response(await budget(env).report(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  },
};

function client(env) {
  // ANTHROPIC_BASE_URL is only for tests that stand in for the API.
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined });
}

function failure(error) {
  if (error instanceof BadRequest || error instanceof SyntaxError) return [400, error.message];
  if (error instanceof LimitReached) return [429, LIMITS[error.message]];
  if (error instanceof VoiceError) return [502, error.message];
  if (error instanceof Anthropic.AuthenticationError) return [502, "The Claude key was not accepted."];
  if (error instanceof Anthropic.RateLimitError) return [503, "The model is busy. Try again in a minute."];
  if (error instanceof Anthropic.APIConnectionError) return [502, "The model couldn’t be reached."];
  if (error instanceof Anthropic.AnthropicError || error instanceof UnusableReply) return [502, "The model couldn’t answer."];
  return [500, "Something went wrong."];
}

// The page is on another address than this Worker, so browsers ask whether it
// may read the answers. Only the sites in SITES may.
function allowed(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin || origin === new URL(request.url).origin) return {};
  if (!env.SITES.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

export default {
  async fetch(request, env) {
    const headers = allowed(request, env);
    if (!headers) return Response.json({ error: "Not allowed" }, { status: 403 });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const response = await answer(request, env);
    for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    return response;
  },
};

async function answer(request, env) {
  const route = routes[`${request.method} ${new URL(request.url).pathname}`];
  if (!route) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    if (request.method === "POST" && !await budget(env).allowRequest(await visitor(request, env))) throw new LimitReached("rate");
    const reply = await route(request, env);
    return reply instanceof Response ? reply : Response.json(reply);
  } catch (error) {
    const [status, message] = failure(error);
    if (status !== 429) console.error(status, error.name, error.message);
    return Response.json({ error: message }, { status });
  }
}
