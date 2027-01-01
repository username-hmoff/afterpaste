// The name-finder: a second small model that marks names and addresses inside a message that is already held.
// It never starts a warning. It hides more in the safe copy, and lets a person choose to hide only the names.

import { splitSentences } from "./checker.js";

// What the model calls a find -> what our label calls it, such as [PERSON_1]
const LABELS = { PERSON: "person", ADDRESS: "address", PHONE: "phone", EMAIL: "email", ID_NUMBER: "id", USERNAME: "username", DATE_OF_BIRTH: "birthday" };
const SURE_ENOUGH = 0.4; // lower than half, because a missed name is worse than one label too many
const PART_LENGTH = 120; // a short name gets lost in a long text, so the model reads a few sentences at a time
const isLetter = (c) => /[\p{L}\p{N}]/u.test(c ?? "");

// `tokenizer` and `model` come from the browser or from a test, so both run the same code.
export const nameFinder = (tokenizer, model) => async (text) => {
  const found = [];
  for (const part of inParts(text)) found.push(...(await findInPart(part, tokenizer, model)));
  return found.filter((f, i) => found.findIndex((g) => g.type === f.type && g.text === f.text) === i);
};

function inParts(text) {
  const parts = [];
  for (const sentence of splitSentences(text)) {
    if (parts.length && parts.at(-1).length + sentence.length < PART_LENGTH) parts[parts.length - 1] += `\n${sentence}`;
    else parts.push(sentence);
  }
  return parts;
}

async function findInPart(text, tokenizer, model) {
  const scores = (await model(await tokenizer(text))).logits.tolist()[0]; // one row per piece, after a start mark
  const ours = [...text.matchAll(/\[[A-Z]+_\d+\]/g)].map((m) => [m.index, m.index + m[0].length]); // labels that are already there
  const spans = [];
  let at = 0;
  for (const [i, piece] of tokenizer.tokenize(text).entries()) {
    const word = piece.replace(/^▁/, "");
    let start = word ? text.indexOf(word, at) : -1;
    if (start < 0 || start > at + 12) continue; // a piece that is written differently in the text
    let end = (at = start + word.length);
    const type = typeOf(scores[i + 1], model.config.id2label);
    if (!type || ours.some(([from, to]) => start < to && end > from)) continue;
    // Half a name is still a name, so take the whole word.
    while (isLetter(text[start]) && isLetter(text[start - 1])) start--;
    while (isLetter(text[end - 1]) && isLetter(text[end])) end++;
    if (type === "person") end += text.slice(end).match(/^(?: \p{Lu}[\p{Ll}'-]+)*/u)[0].length; // the surname after a first name
    const last = spans.at(-1);
    if (last?.type === type && /^[ .@-]*$/.test(text.slice(last.end, start))) last.end = Math.max(last.end, end);
    else if (!last || start >= last.end) spans.push({ type, start, end });
  }
  return spans.map(({ type, start, end }) => ({ type, text: text.slice(start, end) })).filter((f) => /\p{L}{2}|\d/u.test(f.text));
}

// Adds up the chance of every kind we hide. Returns the most likely kind, or nothing.
function typeOf(scores, id2label) {
  const highest = Math.max(...scores);
  const chances = scores.map((s) => Math.exp(s - highest));
  const hide = chances.map((chance, i) => ({ chance, type: LABELS[id2label[i].replace(/^[BI]-|_L2$/g, "")] })).filter((c) => c.type);
  const sum = (list) => list.reduce((total, chance) => total + chance, 0);
  if (sum(hide.map((c) => c.chance)) / sum(chances) < SURE_ENOUGH) return undefined;
  return hide.reduce((a, b) => (b.chance > a.chance ? b : a)).type;
}

// Words that say the secret is the company's. Hiding a name does not help there, so the whole sentence stays hidden.
const COMPANY = /\bwe(?:'re|'ve|'ll)?\b(?! (?:need|want|can|cannot|can't|cant|should|must|told|gave|asked|talked|let|sent)\b)|\b(?:company|companies|board|merg\w+|acqui\w+|takeover|launch\w*|announc\w*|public|confidential|secret|quarter\w*|q[1-4]|revenue|profit\w*|margins?|budget|sales|lawsuit|sued?|settle\w*|breach\w*|hack\w*|password|server|database|vulnerab\w+|unpatched|exposed|outage|lay\w* off|layoffs?|downsiz\w*|restructur\w*|relocat\w*|offshor\w*|recall\w*|patent|prototype|roadmap|funding|investors?|valuation|competitors?|regulators?|audit\w*|clos(?:e|es|ing|ure)|shut\w*|branch\w*|plants?|factory|bid|bids|bidding|pricing|price|tender|sell\w*|deal|client'?s?|NDA|unreleased|prototypes?|payroll|cash|loan|credit line|inspection|contracts?|supplier\w*|tayo|natin|kumpanya)\b/i;
const HE_OR_SHE = /\b(?:he|she|his|her|him|hers|they|their|siya|sya|niya|nya|kanya)\b/i;
// A capital inside a sentence can be a name the model missed.
const NOT_A_NAME = /^(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|January|February|March|April|May|June|July|August|September|October|November|December|Tagalog|Taglish|English|Filipino|Excel|Word|Slack|Christmas|Mrs?|Ms|Dr|Sir|Ma'am|Ate|Kuya|Mang|Aling)$/;
function nameLeft(sentence, names) {
  const rest = names.reduce((text, name) => text.replaceAll(name.text, "#"), sentence);
  return [...rest.matchAll(/(?<=[\p{Ll}\d,;:)] )\p{Lu}\p{Ll}+/gu)].some(([word]) => !NOT_A_NAME.test(word));
}

// True when a sentence is about a person, every name in it was found, and no company word is in it.
export function namesAreEnough(sentence, names) {
  const people = names.filter((n) => n.type === "person");
  return people.length > 0 && !COMPANY.test(sentence) && !nameLeft(sentence, names)
    && (people.some((p) => sentence.includes(p.text)) || HE_OR_SHE.test(sentence));
}
