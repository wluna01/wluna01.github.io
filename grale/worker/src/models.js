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

function check(response, model, purpose) {
  const { input_tokens, output_tokens } = response.usage;
  const [input, output] = PRICES[model];
  const cost = (input_tokens * input + output_tokens * output) / 1e6;
  console.log(`${purpose}: ${input_tokens} tokens in, ${output_tokens} out, about $${cost.toFixed(5)}`);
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

// Defines every distinct word of a passage in its context, in several small
// requests at once so the reader waits for the slowest rather than the sum.
export async function defineWords(client, { language, glossLanguage }, text) {
  const words = [...new Set((text.match(WORD) ?? []).map(normalize))];
  const batches = [];
  for (let i = 0; i < words.length; i += WORDS_PER_REQUEST) batches.push(words.slice(i, i + WORDS_PER_REQUEST));

  const system = `You write the pop-up dictionary for a graded reader. The reader is learning ${LANGUAGES[language]} and speaks ${LANGUAGES[glossLanguage]}.

For each listed word, give:
- word: the word exactly as listed.
- lemma: its dictionary form in ${LANGUAGES[language]}, in lowercase unless it is a name. Use the infinitive for verbs, the singular for nouns, and the masculine singular for adjectives in languages with gender.
- partOfSpeech: how the word is used in this passage. Use "other" for articles, pronouns, prepositions, conjunctions, numbers and names.
- meaning: what the word means in this passage, in ${LANGUAGES[glossLanguage]}. Give a short translation of one to six words, matching the form used, and not the most common sense if the passage uses another. If the word is part of a fixed phrase, add the phrase and its meaning after a semicolon.`;

  const replies = await Promise.all(batches.map(async batch => {
    const response = await client.messages.parse({
      model: DEFINER,
      max_tokens: 8000,
      output_config: { effort: "low", format: DEFINITIONS },
      system,
      messages: [{ role: "user", content: `<passage>\n${text}\n</passage>\n\n<words>\n${batch.join("\n")}\n</words>` }],
    });
    check(response, DEFINER, "Definitions");
    return response.parsed_output?.words ?? [];
  }));

  const asked = new Set(words);
  return Object.fromEntries(replies.flat()
    .map(({ word, ...entry }) => [normalize(word), entry])
    .filter(([word]) => asked.has(word)));
}

// The original GRALE's request: simplify to the reader's level, bring back the
// words due for review, and otherwise stay close to the author.
export async function rewritePassage(client, { language, title, author, passages }, index, reviewWords, knownWords) {
  const system = `You adapt stories for people reading in their second language. You are rewriting "${title}" (${author}) passage by passage, in ${LANGUAGES[language]}.

- Simplify the passage: shorter sentences, common words, no rare punctuation.
- Keep the same events, in the same order, from the same point of view. Do not add events or details, and do not leave out anything the story needs later.
- Keep as much of the author's wording and tone as the reader can follow.
- Use every review word at least once, in a sentence that makes its meaning easy to guess. You may inflect it. If a review word can't fit without changing the story, leave it out.
- The known words show the upper limit of the reader's vocabulary. They set the level and don't need to appear.
- Keep the author's paragraph breaks as blank lines, and dialogue punctuation in the style of the original.

Reply with the rewritten passage and nothing else.`;

  const parts = [
    index > 0 && `<previous_passage>\n${passages[index - 1].original}\n</previous_passage>`,
    `<passage>\n${passages[index].original}\n</passage>`,
    `<review_words>\n${reviewWords.join("\n")}\n</review_words>`,
    `<known_words>\n${knownWords.join("\n")}\n</known_words>`,
  ];
  const response = await client.messages.create({
    model: REWRITER,
    max_tokens: 16000,
    output_config: { effort: "low" },
    system,
    messages: [{ role: "user", content: parts.filter(Boolean).join("\n\n") }],
  });
  check(response, REWRITER, "Rewrite");
  const text = response.content.filter(block => block.type === "text").map(block => block.text).join("").trim();
  if (!text) throw new UnusableReply("Rewrite: empty");
  return text;
}
