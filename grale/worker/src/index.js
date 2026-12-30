// The part of the demo that holds the API key. The page only ever talks to
// these three addresses:
//   GET  /api/status       is a live model available?
//   POST /api/definitions  { language, text }                             -> { words }
//   POST /api/passage      { language, index, reviewWords, knownWords }   -> { text }

import Anthropic from "@anthropic-ai/sdk";
import { defineWords, rewritePassage, UnusableReply } from "./models.js";
import alice from "../../demo/stories/alice.json";
import tortuga from "../../demo/stories/tortuga.json";

const STORIES = { en: alice, es: tortuga };
const MAX_TEXT = 3000;
const VOCABULARY = /^\p{L}[\p{L}'’ -]{0,39}$/u;

class BadRequest extends Error {}

function findStory(language) {
  if (!Object.hasOwn(STORIES, language ?? "")) throw new BadRequest("Unknown language");
  return STORIES[language];
}

// Only plain words go into a prompt, so a list can't carry instructions.
function vocabulary(list, limit) {
  if (!Array.isArray(list)) throw new BadRequest("Expected a list of words");
  return list.filter(word => typeof word === "string" && VOCABULARY.test(word)).slice(0, limit);
}

const routes = {
  "GET /api/status": async (_, env) => ({ live: Boolean(env.ANTHROPIC_API_KEY) }),

  "POST /api/definitions": async (request, env) => {
    const { language, text } = await request.json();
    const story = findStory(language);
    if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT) throw new BadRequest("Bad text");
    return { words: await defineWords(client(env), story, text) };
  },

  "POST /api/passage": async (request, env) => {
    const { language, index, reviewWords, knownWords } = await request.json();
    const story = findStory(language);
    if (!Number.isInteger(index) || !story.passages[index]) throw new BadRequest("Unknown passage");
    return {
      text: await rewritePassage(client(env), story, index, vocabulary(reviewWords, 3), vocabulary(knownWords, 10)),
    };
  },
};

function client(env) {
  // ANTHROPIC_BASE_URL is only for tests that stand in for the API.
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined });
}

function failure(error) {
  if (error instanceof BadRequest || error instanceof SyntaxError) return [400, error.message];
  if (error instanceof Anthropic.AuthenticationError) return [502, "The API key was not accepted."];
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
      return Response.json(await route(request, env));
    } catch (error) {
      const [status, message] = failure(error);
      console.error(status, error.name, error.message);
      return Response.json({ error: message }, { status });
    }
  },
};
