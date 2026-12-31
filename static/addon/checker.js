// The whole check: rules first, then MiniLM on the sentences where the rules found nothing.
import { findByRules } from "./rules.js";

export const splitSentences = (text) => text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

// MiniLM turns a sentence into 384 numbers. Our trained part weighs them into one score from 0 (fine) to 1 (private).
export function score(numbers, head) {
  const sum = numbers.reduce((total, n, i) => total + n * head.weights[i], head.bias);
  return 1 / (1 + Math.exp(-sum));
}

// `embed` runs MiniLM: a list of sentences in, a list of 384 numbers per sentence out.
export async function findPrivate(text, embed, head) {
  const found = findByRules(text);
  const unclear = splitSentences(text).filter((s) => findByRules(s).length === 0);
  if (unclear.length === 0) return found;
  const numbers = await embed(unclear);
  const flagged = unclear
    .map((sentence, i) => ({ type: "private", text: sentence, score: score(numbers[i], head) }))
    .filter((f) => f.score >= head.threshold);
  return [...found, ...flagged];
}
