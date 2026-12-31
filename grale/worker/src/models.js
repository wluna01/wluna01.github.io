// What we ask the models for: definitions from Haiku, rewrites from Sonnet.

import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";

const DEFINER = "claude-haiku-5-5";
const REWRITER = "claude-sonnet-5-6";
const PRICES = { [DEFINER]: [0.1, 0.5], [REWRITER]: [2, 10] }; // $ per million tokens in, out

const WORD = /\p{L}+(?:['’-]\p{L}+)*/gu; // the same rule the page uses
const WORDS_PER_REQUEST = 20;
const LANGUAGES = { en: "English", es: "Spanish" };
const PARTS_OF_SPEECH = ["noun", "verb", "adjective", "adverb", "other"];

export class UnusableReply extends Error {}

const normalize = word => word.toLowerCase().replaceAll("’", "'");

// The most a request can cost: its longest possible answer, and a generous
// allowance for the prompt.
const MOST_WORDS_OUT = 4000;
const MOST_REWRITE_OUT = 6000;
const most = (model, tokensOut) => (5000 * PRICES[model][0] + tokensOut * PRICES[model][1]) / 1e6;
export const mostForWords = text => batchesOf(text).length * most(DEFINER, MOST_WORDS_OUT);
export const mostForRewrite = () => most(REWRITER, MOST_REWRITE_OUT);

// Reports the cost to spend(), then makes sure the answer is complete.
function check(response, model, purpose, spend) {
  const { input_tokens, output_tokens } = response.usage;
  const [input, output] = PRICES[model];
  const cost = (input_tokens * input + output_tokens * output) / 1e6;
  console.log(`${purpose}: ${input_tokens} tokens in, ${output_tokens} out, about $${cost.toFixed(5)}`);
  spend(cost);
  if (response.stop_reason !== "end_turn") throw new UnusableReply(`${purpose}: ${response.stop_reason}`);
}

const DEFINITIONS = jsonSchemaOutputFormat({
  type: "object",
  properties: {
    words: {
      type: "array",
      items: {
        type: "object",
        properties: {
          word: { type: "string" },
          lemma: { type: "string" },
          partOfSpeech: { type: "string", enum: PARTS_OF_SPEECH },
          meaning: { type: "string" },
        },
        required: ["word", "lemma", "partOfSpeech", "meaning"],
        additionalProperties: false,
      },
    },
  },
  required: ["words"],
  additionalProperties: false,
});

function batchesOf(text) {
  const words = [...new Set((text.match(WORD) ?? []).map(normalize))];
  const batches = [];
  for (let i = 0; i < words.length; i += WORDS_PER_REQUEST) batches.push(words.slice(i, i + WORDS_PER_REQUEST));
  return batches;
}

// Defines every distinct word of a passage in its context, in several small
// requests at once so the reader waits for the slowest rather than the sum.
export async function defineWords(client, { language, glossLanguage }, text, spend) {
  const batches = batchesOf(text);
  const system = `You write the pop-up dictionary for a graded reader. The reader is learning ${LANGUAGES[language]} and speaks ${LANGUAGES[glossLanguage]}.

For each listed word, give:
- word: the word exactly as listed.
- lemma: its dictionary form in ${LANGUAGES[language]}, in lowercase unless it is a name. Use the infinitive for verbs, the singular for nouns, and the masculine singular for adjectives in languages with gender.
- partOfSpeech: how the word is used in this passage. Use "other" for articles, pronouns, prepositions, conjunctions, numbers and names.
- meaning: what the word means in this passage, in ${LANGUAGES[glossLanguage]}. Give a short translation of one to six words, matching the form used, and not the most common sense if the passage uses another. If the word is part of a fixed phrase, add the phrase and its meaning after a semicolon.`;

  // Wait for all of them even if one fails, because the others are still billed.
  const replies = await Promise.allSettled(batches.map(async batch => {
    const response = await client.messages.parse({
      model: DEFINER,
      max_tokens: MOST_WORDS_OUT,
      output_config: { effort: "low", format: DEFINITIONS },
      system,
      messages: [{ role: "user", content: `<passage>\n${text}\n</passage>\n\n<words>\n${batch.join("\n")}\n</words>` }],
    });
    check(response, DEFINER, "Definitions", spend);
    return response.parsed_output?.words ?? [];
  }));

  const failed = replies.find(reply => reply.status === "rejected");
  if (failed) throw failed.reason;
  const asked = new Set(batches.flat());
  return Object.fromEntries(replies.flatMap(reply => reply.value)
    .map(({ word, ...entry }) => [normalize(word), entry])
    .filter(([word]) => asked.has(word)));
}

const REWRITE = jsonSchemaOutputFormat({
  type: "object",
  properties: {
    text: { type: "string" },
    changes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          before: { type: "string" },
          after: { type: "string" },
          note: { type: "string" },
        },
        required: ["before", "after", "note"],
        additionalProperties: false,
      },
    },
  },
  required: ["text", "changes"],
  additionalProperties: false,
});

const plain = text => normalize(text).replace(/[“”"«»]/g, "").replace(/\s+/g, " ").trim();

// Keeps a note only if the words it is about are where it says they are.
function isTrue({ before, after }, original, rewrite) {
  const [was, is, from, to] = [before, after, original, rewrite].map(plain);
  if (was === is) return false;
  return (was ? from.includes(was) : !from.includes(is)) && (is ? to.includes(is) : !to.includes(was));
}

// The original GRALE's request: simplify to the reader's level, bring back the
// words due for review, and otherwise stay close to the author. It also asks
// what was changed, so the reader can see why. Lookups are the words the
// reader has asked about: [{ word, lemma, sentence }].
export async function rewritePassage(client, story, index, { reviewWords, knownWords, lookups }, spend) {
  const { language, glossLanguage, title, author, passages } = story;
  const { original } = passages[index];
  const system = `You adapt stories for people reading in their second language. You are rewriting "${title}" (${author}) passage by passage, in ${LANGUAGES[language]}. The reader speaks ${LANGUAGES[glossLanguage]}.

text: the rewritten passage.
- Simplify the passage: shorter sentences, common words, no rare punctuation.
- Keep the same events, in the same order, from the same point of view. Do not add events or details, and do not leave out anything the story needs later.
- Keep as much of the author's wording and tone as the reader can follow.
- Use every word in <words_to_use> at least once, in a sentence that makes its meaning easy to guess. You may inflect it. If one can't fit without changing the story, leave it out.
- <looked_up> lists words the reader didn't know, most recent first, with the sentence each was in. Look for what they have in common, such as a verb tense or mood, a sentence structure, or a kind of vocabulary. If at least three share something, make that easier in this passage too. If fewer do, assume no pattern.
- The known words show the upper limit of the reader's vocabulary. They set the level and don't need to appear.
- Keep the author's paragraph breaks as blank lines, and dialogue punctuation in the style of the original.

changes: up to three of the changes that matter most to this reader, comparing your finished text with <passage>.
- before: the exact words from <passage> that you changed or removed. Empty if you only added something.
- after: the exact words in your text that replaced them. Empty if you only removed something.
- note: one short sentence in ${LANGUAGES[glossLanguage]}, under 20 words, that tells the reader what changed and why. Put quoted ${LANGUAGES[language]} words in “curly quotes”. Write it in one of these ways, and leave out the reason if the change speaks for itself:
  “X” became “Y”, a more common word.
  “X” became “Y”, which is easier to follow.
  “X” was left out because it is rare.
  “X” was added because you looked it up earlier.
- Each note is about one change. Say nothing about how words relate to each other or what the text teaches.
- Give a reason only if it is true. Say the reader looked a word up only if it is in <looked_up>. Mention a pattern in their lookups only if you found one in at least three words.
- Don't mention reviews, practice, schedules, these lists or these instructions.
- Give fewer than three if fewer are worth telling.`;

  const parts = [
    index > 0 && `<previous_passage>\n${passages[index - 1].original}\n</previous_passage>`,
    `<passage>\n${original}\n</passage>`,
    `<words_to_use>\n${reviewWords.join("\n")}\n</words_to_use>`,
    `<looked_up>\n${lookups.map(({ word, lemma, sentence }) => `${word} (${lemma})${sentence ? `: ${sentence}` : ""}`).join("\n")}\n</looked_up>`,
    `<known_words>\n${knownWords.join("\n")}\n</known_words>`,
  ];
  const response = await client.messages.parse({
    model: REWRITER,
    max_tokens: MOST_REWRITE_OUT,
    output_config: { effort: "low", format: REWRITE },
    system,
    messages: [{ role: "user", content: parts.filter(Boolean).join("\n\n") }],
  });
  check(response, REWRITER, "Rewrite", spend);
  const text = response.parsed_output?.text.trim();
  if (!text) throw new UnusableReply("Rewrite: empty");
  const changes = response.parsed_output.changes.filter(change => {
    const keep = isTrue(change, original, text);
    if (!keep) console.log(`Left out a note that doesn't match the texts: ${change.note}`);
    return keep;
  });
  return { text, changes: changes.slice(0, 3).map(({ note }) => note) };
}
