// The whole check: rules first, then MiniLM on every sentence with those finds already hidden.
import { findByRules, mask, onlyLabels } from "./rules.js";

const SENTENCE_END = /(?<=[.!?])(?<!\b(?:Mr|Mrs|Ms|Dr|Atty|Engr|Jr|Sr|St|Ave|Brgy|Blk)\.)\s+|\n+/i;
// MiniLM only reads the start of a very long sentence, so those are cut between words.
const PIECE = /\S.{0,400}(?=\s|$)|\S+/g;
export const splitSentences = (text) => text
  .split(SENTENCE_END)
  .flatMap((s) => s.match(PIECE) ?? []);

// MiniLM turns a sentence into 384 numbers. Our trained part weighs them into one score from 0 (fine) to 1 (private).
export function score(numbers, head) {
  const sum = numbers.reduce((total, n, i) => total + n * head.weights[i], head.bias);
  return 1 / (1 + Math.exp(-sum));
}

// `embed` runs MiniLM: a list of sentences in, a list of 384 numbers per sentence out.
export async function findPrivate(text, embed, head) {
  const found = findByRules(text);
  // "Her HIV test is positive, call 0917..." is still private after the number is hidden.
  const sentences = splitSentences(text)
    .map((sentence) => ({ sentence, hidden: mask(sentence, findByRules(sentence)).safe }))
    .filter(({ hidden }) => !onlyLabels(hidden));
  if (sentences.length === 0) return found;
  const numbers = await embed(sentences.map(({ hidden }) => hidden));
  const flagged = sentences
    .map(({ sentence }, i) => ({ type: "private", text: sentence, score: score(numbers[i], head) }))
    .filter((f) => f.score >= head.threshold);
  return [...found, ...flagged];
}
