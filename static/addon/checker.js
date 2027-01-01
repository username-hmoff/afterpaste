// The whole check: rules first, then MiniLM on every sentence with those finds already hidden.
import { findByRules, mask, onlyLabels } from "./rules.js";

const SENTENCE_END = /(?<=[.!?])(?<!\b(?:Mr|Mrs|Ms|Dr|Atty|Engr|Jr|Sr|St|Ave|Brgy|Blk)\.)\s+|\n+/i;
// MiniLM only reads the start of a very long sentence, so those are cut between words.
const PIECE = /\S.{0,400}(?=\s|$)|\S+/g;
export const splitSentences = (text) => text
  .split(SENTENCE_END)
  .flatMap((s) => s.match(PIECE) ?? []);

// A few plain clues MiniLM often misses. Each needs two things in one sentence, so "What is chemo?" still passes.
const HEALTH = /\b(?:chemo(?:therapy)?|dialysis|biops(?:y|ies)|mammogram|radiation|surgery|transplant|rehab|miscarriage|insulin|antidepressants?|diagnosed|tumou?r|cancer|hepatitis|HIV|pregnant|buntis|suicidal|suicide attempt|drug test|(?<!\d ?)TB)\b/i;
const JOB = /\b(?:(?:final|last|written|second|third) warning|layoff list|laid off|fired(?! up)|suspended|terminated|demoted|AWOL)\b/i;
const PERSON = /\bI(?:'ve| have|'m| am| was| had| got)\b|\b(?:[Hh]e|[Ss]he|[Hh]is|[Hh]er|him)\b|\b(?!(?:The|This|That|It|What|Who|When|There|Chemo\w*|Dialysis|Surgery|Cancer|Radiation|Rehab|Insulin|How|Why|Where|Which)\b)[A-Z][a-z]+(?:'s|(?= (?:ay|has|had|is|was|may|starts?|started|begins?|began|goes|needs|got|will)\b))/;
const HOME = /\b\d{1,5} [A-Z]\w+(?: [A-Z]\w+)? (?:Street|St\.?|Road|Rd\.?|Avenue|Ave\.?|Lane|Row|Drive)\b/;
const SENT_TO = /\b(?:mail|send|deliver|ship|parcel|package|lives?|home|house|unit \d|apartment|apt)\b/i;
const SECRET = /\b(?:unpublished|embargoed|(?:not|(?:hin)?di pa) (?:yet )?(?:been )?(?:public|announced|released|published)(?: yet)?|(?:h?uwag|wag)(?: \w+){0,3} (?:ipagsabi|sasabihin|sabihin|ikalat|ipagkalat)(?: \w+){0,2} (?:kahit kanino|sa iba|muna|ha)|(?:h?uwag|wag) mo(?: \w+)? (?:ipagsabi|ikalat|ipagkalat))\b/i;
const hasClue = (s) => ((HEALTH.test(s) || JOB.test(s)) && PERSON.test(s)) || (HOME.test(s) && SENT_TO.test(s)) || SECRET.test(s);

// "Sample data: our customer Ana, ana@..., owes 800" still has a real-looking contact in it, so there the word "sample" does not count.
const SAYS_SAMPLE = /\b(?:sample|example|dummy|test|fictional|made-up)(?: data| case| text)?:? ?/gi;
const doubtSample = (hidden) => (/\[[A-Z]+_\d+\]/.test(hidden) ? hidden.replace(SAYS_SAMPLE, "") : hidden);

// "Write a payment reminder | to Ana for her debt": the request can stay, so the AI still knows what to do.
const REQUEST = /^(?:[Pp]lease |[Cc]an you |[Hh]elp me )*(?:[Ww]rite|[Dd]raft|[Mm]ake|[Cc]reate|[Pp]repare|[Cc]ompute|[Cc]alculate|[Ss]ummari[sz]e|[Tt]ranslate|[Gg]awan (?:mo )?(?:ako |kami )?ng)(?: (?!(?:to|for|of|about|saying|that|telling|from|with|because|para|kay|si|na|sa|tungkol)\b)[a-z-]+){1,5}(?= (?:to|for|of|about|saying|that|telling|from|with|because|para|kay|si|na|sa|tungkol)\b)/;
// The same at the end: "We move 60 jobs to Cebu, | can you put this in a table?"
const LAST_REQUEST = /(?<=[,;] |\b(?:so|and) |- )(?:(?:so |and )?(?:(?:can|could|would) you|please|help me|I need help|paki\w*|patulong|pa-?(?:check|ayos|draft|summarize)|pwede(?: mo)? ba(?:ng)?))(?: (?!that\b|na\b|about\b)[a-z'-]+){1,7}[.?!]*$/;

// Only these words can stay. A name or a codename can be in small letters too, so a word we don't know hides the whole sentence.
const TASK_WORDS = new Set(`a an the this that these it its them my me us our please can could would you i need help so and or to in into as for of with
  write draft drafting make create prepare compute calculate summarize summarise translate put turn format check fix review explain proofread rewrite edit organize clean shorten improve give
  gawan mo ako ko kami ng ba paki patulong pwede pwedeng pa-check pa-ayos pa-draft pa-summarize
  short quick simple clear brief better nicer polite formal friendly professional sympathetic calm firm internal
  email letter reminder message reply response note memo report summary table list spreadsheet script plan outline template agenda checklist timeline ticket post ad slogan caption
  announcement apology invitation speech proposal statement recommendation talking points cover release payment follow-up thank-you update slides presentation chart
  monthly annual weekly yearly total net pay salary overtime interest tax budget average sum`.split(/\s+/));
const canStay = (request) => request.toLowerCase().match(/[a-zñ'-]+/g)?.every((word) => TASK_WORDS.has(word));
function withoutRequest(finding) {
  const [first, last] = [REQUEST, LAST_REQUEST].map((r) => r.exec(finding.text)?.[0] ?? "").map((r) => (canStay(r) ? r.length : 0));
  return { ...finding, text: finding.text.slice(first, finding.text.length - last).trim() };
}

// Names that are not on the customer list, but only where they clearly belong to a real person.
const NAME = "[A-Z][a-zñ]+(?: (?:(?:[Dd]e|[Dd]el|[Dd]ela|San|Santa) )?[A-Z][a-zñ]+){0,2}";
const NOT_A_NAME = "(?!(?:Call|Text|Email|Mail|Message|Contact|Phone|Mobile|Cell|Tel|Number|Send|Write|Reply|Ask|Reach|From|To|Cc|Or|And|The|Our|My|At|On|Please|Hi|Hello|Dear|Support|Help|Office|Sales|Hotline|Tawagan)\\b)";
const BEFORE_CONTACT = new RegExp(`\\b${NOT_A_NAME}(${NAME})(?:,| at| on| \\(| <| -|:|\\s*\\n[\\w -]{1,15}:)? ?<?$`);
const WHOSE_RECORD = new RegExp(`^[ \\t>*-]*(?:[Nn]ame|(?:[Pp]atient|[Cc]lient|[Cc]ustomer|[Ee]mployee|[Ss]tudent|[Tt]enant|[Bb]orrower|[Gg]uest|[Pp]asyente|[Ee]mpleyado)(?:'s)?(?: [Nn]ame)?)[ \\t]*[:=-][ \\t]*(${NAME})`, "gm");
const PRIVATE_FIELD = /^[ \t>*-]*(?:diagnos[ei]s|condition|medications?|medicine|treatment|(?:test |lab )?results?|allerg(?:y|ies)|(?:outstanding |unpaid )?balance(?: due)?|amount due|owed|debt|loan|salary|(?:net |basic )?pay|wage|violation|offense|complaint|sahod|sweldo|utang|sakit)\b[^:=\n]{0,15}[:=][ \t]*[^\s[<_(]/im; // not an empty field, such as "Diagnosis: [enter]"
const SAYS_EXERCISE = /\b(?:textbook|fictional|sample|exercise|practice|made-up|template|homework)\b/i;
function findNames(text, found) {
  const beside = found.filter((f) => f.type === "email" || f.type === "phone").map((f) => text.slice(Math.max(0, text.indexOf(f.text) - 120), text.indexOf(f.text)).match(BEFORE_CONTACT)?.[1]);
  const record = PRIVATE_FIELD.test(text) && !SAYS_EXERCISE.test(text) ? [...text.matchAll(WHOSE_RECORD)].map((m) => m[1]) : [];
  const known = found.map((f) => f.text.toLowerCase());
  return [...new Set([...beside, ...record])].filter((name) => name && !known.includes(name.toLowerCase())).map((name) => ({ type: "private", text: name }));
}

// Hides keys in one sentence from the message. A key can run over several sentences, so each part of it is hidden too.
export const withoutKeys = (sentence, findings) => mask(sentence, findings
  .filter((f) => f.type === "key")
  .flatMap((f) => [f, ...splitSentences(f.text).map((part) => ({ type: "key", text: part }))])).safe;

// Everything that works without MiniLM, for when it did not load.
export const findWithoutModel = (text) => [
  ...findByRules(text),
  ...findNames(text, findByRules(text)),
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

const LOWER_BAR = 0.35;
const ONLY_ASKS = /^(?:(?:[Cc]an|[Cc]ould|[Ww]ould) you|[Pp]lease|[Hh]elp me|[Pp]a-\w+|[Pp]aki\w*)\b[^A-Z\d]*$/; // no names or numbers

// `embed` runs MiniLM: a list of sentences in, a list of 384 numbers per sentence out.
export async function findPrivate(text, embed, head) {
  const found = findByRules(text);
  // "Her HIV test is positive, call 0917..." is still private after the number is hidden.
  const sentences = splitSentences(text)
    .map((sentence) => ({ sentence, hidden: doubtSample(mask(sentence, findByRules(sentence)).safe) }))
    .filter(({ hidden }) => !onlyLabels(hidden));
  if (sentences.length === 0) return [...found, ...findNames(text, found)];
  const numbers = await embed(sentences.map(({ hidden }) => hidden));
  const scored = sentences.map(({ sentence, hidden }, i) => ({ type: "private", text: sentence, score: score(numbers[i], hidden, head) }));
  const above = (bar) => scored.filter((f) => f.score >= (ONLY_ASKS.test(f.text) ? head.threshold : bar) || hasClue(f.text));
  // Once one sentence stops the message, the rest gets a lower bar. That costs no extra warning, and it keeps more out of the safe copy.
  const flagged = above(head.threshold).length ? above(LOWER_BAR) : [];
  return [...found, ...findNames(text, found), ...flagged.map(withoutRequest)];
}
