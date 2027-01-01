// The whole check: rules first, then MiniLM on every sentence with those finds already hidden.
import { findByRules, mask, onlyLabels } from "./rules.js";

const SENTENCE_END = /(?<=[.!?])(?<!\b(?:Mr|Mrs|Ms|Dr|Atty|Engr|Jr|Sr|St|Ave|Brgy|Blk)\.)\s+|\n+/i;
// MiniLM only reads the start of a very long sentence, so those are cut between words.
const PIECE = /\S.{0,400}(?=\s|$)|\S+/g;
export const splitSentences = (text) => text
  .split(SENTENCE_END)
  .flatMap((s) => s.match(PIECE) ?? []);

// A few plain clues MiniLM often misses. Each needs two things in one sentence, so "What is chemo?" still passes.
const HEALTH = /\b(?:chemo(?:therapy)?|dialysis|biops(?:y|ies)|mammogram|radiation|surgery|transplant|rehab|miscarriage|insulin|antidepressants?|diagnosed|tumou?r|cancer|hepatitis|HIV|pregnant|buntis|drug test|(?<!\d ?)TB)\b/i;
const JOB = /\b(?:(?:final|last|written|second|third) warning|layoff list|laid off|fired(?! up)|suspended|terminated|demoted|AWOL)\b/i;
const PERSON = /\bI(?:'ve| have|'m| am| was| had| got)\b|\b(?:[Hh]e|[Ss]he|[Hh]is|[Hh]er|him)\b|\b[A-Z][a-z]+(?:'s|(?= (?:ay|has|had|is|was|may|starts?|started|begins?|began|goes|needs|got|will)\b))/;
const NOT_A_PERSON = /^(?:The|This|That|It|What|Who|When|There|How|Why|Where|Which|Chemo\w*|Dialysis|Surgery|Cancer|Radiation|Rehab|Insulin)\b/;
const HOME = /\b\d{1,5} [A-Z]\w+(?: [A-Z]\w+)? (?:Street|St\.?|Road|Rd\.?|Avenue|Ave\.?|Lane|Row|Drive)\b/;
const SENT_TO = /\b(?:mail|send|deliver|ship|parcel|package|lives?|home|house|unit \d|apartment|apt)\b/i;
const SECRET = /\b(?:unpublished|embargoed|(?:not|(?:hin)?di pa) (?:yet )?(?:been )?(?:public|announced|released|published)(?: yet)?|(?:h?uwag|wag)(?: \w+){0,3} (?:ipagsabi|sasabihin|sabihin|ikalat|ipagkalat)(?: \w+){0,2} (?:kahit kanino|sa iba|muna|ha)|(?:h?uwag|wag) mo(?: \w+)? (?:ipagsabi|ikalat|ipagkalat))\b/i;
const hasClue = (s) => ((HEALTH.test(s) || JOB.test(s)) && PERSON.test(s) && !NOT_A_PERSON.test(s)) || (HOME.test(s) && SENT_TO.test(s)) || SECRET.test(s);

// Hides keys in one sentence from the message. A key can run over several sentences, so each part of it is hidden too.
export const withoutKeys = (sentence, findings) => mask(sentence, findings
  .filter((f) => f.type === "key")
  .flatMap((f) => [f, ...splitSentences(f.text).map((part) => ({ type: "key", text: part }))])).safe;

// Everything that works without MiniLM, for when it did not load.
export const findWithoutModel = (text) => [
  ...findByRules(text),
  ...splitSentences(text).filter(hasClue).map((sentence) => ({ type: "private", text: sentence })),
];

// The different words of a sentence. Every number counts as the same word, "#", and labels like [EMAIL_1] are left out.
export const wordsOf = (sentence) => [...new Set(sentence.toLowerCase().replace(/\[[a-z]+_\d+\]/g, " ").match(/[a-zñ']+|\d+/g)?.map((w) => (/\d/.test(w) ? "#" : w)))];

// MiniLM turns a sentence into 384 numbers, for its meaning. Our trained part weighs those and the words it knows
// into one score from 0 (fine) to 1 (private). Words like "our" or "his" push it up, words like "how" push it down.
export function score(numbers, sentence, head) {
  const meaning = numbers.reduce((total, n, i) => total + n * head.weights[i], head.bias);
  const known = wordsOf(sentence).filter((w) => Object.hasOwn(head.words, w));
  const words = known.reduce((total, w) => total + head.words[w], 0) / Math.sqrt(known.length || 1);
  return 1 / (1 + Math.exp(-meaning - words));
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
    .map(({ sentence, hidden }, i) => ({ type: "private", text: sentence, score: score(numbers[i], hidden, head) }))
    .filter((f) => f.score >= head.threshold || hasClue(f.text));
  return [...found, ...flagged];
}
