// The part of the demo that holds the API key. The page only ever talks to
// these four addresses:
//   GET  /api/status       { live, voice }: which keys are there?
//   POST /api/definitions  { language, text }                             -> { words }
//   POST /api/passage      { language, index, reviewWords, knownWords, lookups } -> { text, changes }
//   POST /api/speech       { language, text }                             -> MP3 audio

import Anthropic from "@anthropic-ai/sdk";
import { defineWords, rewritePassage, UnusableReply } from "./models.js";
import { readAloud, VoiceError } from "./voice.js";
import alice from "../../demo/stories/alice.json";
import tortuga from "../../demo/stories/tortuga.json";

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

const routes = {
  "GET /api/status": async (_, env) => ({
    live: Boolean(env.ANTHROPIC_API_KEY),
    voice: Boolean(env.GOOGLE_TTS_API_KEY),
  }),

  "POST /api/definitions": async (request, env) => {
    const { language, text } = await request.json();
    const story = findStory(language);
    return { words: await defineWords(client(env), story, passageText(text)) };
  },

  "POST /api/speech": async (request, env) => {
    const { language, text } = await request.json();
    findStory(language);
    return readAloud(env, language, passageText(text));
  },

  "POST /api/passage": async (request, env) => {
    const { language, index, reviewWords, knownWords, lookups = [] } = await request.json();
    const story = findStory(language);
    if (!Number.isInteger(index) || !story.passages[index]) throw new BadRequest("Unknown passage");
    return rewritePassage(client(env), story, index, {
      reviewWords: vocabulary(reviewWords, 3),
      knownWords: vocabulary(knownWords, 10),
      lookups: lookupList(lookups, 12),
    });
  },
};

function client(env) {
  // ANTHROPIC_BASE_URL is only for tests that stand in for the API.
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined });
}

function failure(error) {
  if (error instanceof BadRequest || error instanceof SyntaxError) return [400, error.message];
  if (error instanceof VoiceError) return [502, error.message];
  if (error instanceof Anthropic.AuthenticationError) return [502, "The Claude key was not accepted."];
  if (error instanceof Anthropic.RateLimitError) return [503, "The model is busy. Try again in a minute."];
  if (error instanceof Anthropic.APIConnectionError) return [502, "The model couldn’t be reached."];
  if (error instanceof Anthropic.AnthropicError || error instanceof UnusableReply) return [502, "The model couldn’t answer."];
  return [500, "Something went wrong."];
}

export default {
  async fetch(request, env) {
    const route = routes[`${request.method} ${new URL(request.url).pathname}`];
    if (!route) return Response.json({ error: "Not found" }, { status: 404 });
    try {
      const reply = await route(request, env);
      return reply instanceof Response ? reply : Response.json(reply);
    } catch (error) {
      const [status, message] = failure(error);
      console.error(status, error.name, error.message);
      return Response.json({ error: message }, { status });
    }
  },
};
