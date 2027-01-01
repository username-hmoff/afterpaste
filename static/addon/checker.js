// The whole check: rules first, then MiniLM on every sentence with those finds already hidden.
import { findByRules, mask, onlyLabels } from "./rules.js";

const SENTENCE_END = /(?<=[.!?])(?<!\b(?:Mr|Mrs|Ms|Dr|Atty|Engr|Jr|Sr|St|Ave|Brgy|Blk)\.)\s+|\n+/i;
// MiniLM only reads the start of a very long sentence, so those are cut between words.
const PIECE = /\S.{0,400}(?=\s|$)|\S+/g;
export const splitSentences = (text) => text
  .split(SENTENCE_END)
  .flatMap((s) => s.match(PIECE) ?? []);

// A few plain clues MiniLM often misses. Each needs two things in one sentence, so "What is chemo?" still passes.
const HEALTH = /\b(?:chemo(?:therapy)?|dialysis|biops(?:y|ies)|mammogram|radiation|surgery|transplant|rehab|miscarriage|insulin|antidepressants?|diagnosed|tumou?r|cancer|hepatitis|HIV|pregnant|depression|bipolar|dyslexi[ac]|autis(?:m|tic)|ADHD|epilepsy|dementia|asthma|diabet(?:es|ic)|buntis|suicidal|suicide attempt|drug test|(?<!\d ?)TB)\b/i;
const JOB = /\b(?:(?:final|last|written|second|third) warning|layoff list|laid off|fired(?! up)|suspended|terminated|demoted|AWOL)\b/i;
const PERSON = /\bI(?:'ve| have|'m| am| was| had| got)\b|\b(?:[Hh]e|[Ss]he|[Hh]is|[Hh]er|him)\b|\b(?!(?:The|This|That|It|What|Who|When|There|Chemo\w*|Dialysis|Surgery|Cancer|Radiation|Rehab|Insulin|How|Why|Where|Which|Alzheimer|Parkinson|Crohn|Women|Men|Children|World|Today)\b)[A-Z][a-z]+(?:'s|(?= (?:ay|has|had|is|was|may|starts?|started|begins?|began|goes|needs|got|will)\b))/;
const HOME = /\b\d{1,5} [A-Z]\w+(?: [A-Z]\w+)? (?:Street|St\.?|Road|Rd\.?|Avenue|Ave\.?|Lane|Row|Drive)\b/;
const SENT_TO = /\b(?:mail|send|deliver|ship|parcel|package|lives?|home|house|unit \d|apartment|apt)\b/i;
const SECRET = /\b(?:unpublished|embargoed|(?:not|(?:hin)?di pa) (?:yet )?(?:been )?(?:public|announced|released|published)(?: yet)?|(?:h?uwag|wag)(?: \w+){0,3} (?:ipagsabi|sasabihin|sabihin|ikalat|ipagkalat)(?: \w+){0,2} (?:kahit kanino|sa iba|muna|ha)|(?:h?uwag|wag) mo(?: \w+)? (?:ipagsabi|ikalat|ipagkalat))\b/i;
// A plain list of names can show what these people have in common (ENISA): "everyone in this recovery group: Leo Tan, Mira Solven".
const SHARED = /\b(?:recovery|rehab|support group|bereavement|grief|food bank|therapy|clinic|patients?|union|layoffs?|redundan\w+|overdue|unpaid|debtors?|utang|expelled|probation|AWOL|failed|bumagsak)\b/i;
const NAMES_IN_A_ROW = /[:,;] ?[A-Z][a-zñ]+ [A-Z][a-zñ]+(?:, | and | & |; )(?:and )?[A-Z][a-zñ]+ [A-Z][a-zñ]+/;
const NAME_LINE = /^[ \t>*•\d.)-]*[A-Z][a-zñ]+ [A-Z][a-zñ]+[ \t]*$/gm; // the same list, with one name on each line
// "In a fictional case, she has cancer" is study material. With "our" or "my" in it, it can be a real person.
const SAYS_EXERCISE = /\b(?:textbook|fictional|sample|exercise|practice|made-up|mock|template|homework)\b/i;
const FULL_NAME = /(?:^|[\n.!?:;(]\s*|[\p{Ll}\d,] )(?:[*•-] ?)?(?:(?:Mr|Mrs|Ms|Dr)\.? )?(?!(?:Family|Christmas|New|United|World|Care|Explain|Write|Draft|Help|Dear)\b)\p{Lu}\p{Ll}+ (?:de la |dela |de |del )?\p{Lu}[\p{Ll}'-]+/u; // exercises say "Rita" or "Mr A". A first and last name is often someone real.
const SAYS_MADE_UP = /\b(?:textbook|fictional|made-up|mock|word problem|sample (?:case|patient|record|data))\b/i; // narrower: "exercise" and "practice" are also everyday words
const studyOnly = (s) => SAYS_MADE_UP.test(s) && !FULL_NAME.test(s) && !/\b(?:our|my|aming|namin|ko)\b|\[[A-Z]+_\d+\]/i.test(s);
// The same for a whole message: study wording, or news that is already out, makes a guess by the model much weaker.
// It never clears a key, a contact, or someone real, such as "my client" or "our patient".
const STUDY = /\b(?:textbook|homework|word problem|fictional|made-up|flashcards?|quiz|(?:tutorial |practice )?problem \d+|case study|takdang-aralin|(?:for|para sa) (?:my|our|an?|the) (?:[\w-]+ ){0,3}(?:exam|essay|assignment|class|thesis)|report namin sa)\b/i;
const PUBLIC = /\b(?:(?:already|previously)[ -](?:published|announced|public|released|out)|(?:our|the|a|from) published|from (?:[\w']+ ){1,3}newspaper|press release|(?:is|been) on (?:the|our) (?:\w+ )?(?:website|site|page)|(?:delighted|pleased|proud|excited) to announce|(?<!\b(?:be|is|are|get|gets) )announced (?:on|last|yesterday|today))\b/i;
const SOMEONE_REAL = /\b(?:my|our|aming|naming|namin|yung)(?: \w+)? (?:clients?|patients?|customers?|students?|pupils?|learners?|tenants?|colleagues?|co-?workers?|employees?|staff|boss|manager|suppliers?|partner|section|prof\w*|adviser|friend|neighbou?r|mom|mum|dad|mother|father|parents|sister|brother|wife|husband|son|daughter|pasyente|estudyante|kliyente|katrabaho)\b|\b(?:adviser|prof|boss|nanay|tatay|kapatid|kaibigan|asawa|anak) ko\b|\b(?:patient|client|student) (?:I|we)\b|\byesterday's\b|\b(?:layoffs?|confidential|secret|embargo\w*|NDA|not (?:yet )?(?:public|announced|published)|before (?:it|we|the)\b.{0,20}\b(?:public|announced?|news))\b/i;
const isStudyOrPublic = (text, found) => (PUBLIC.test(text) || (STUDY.test(text) && !FULL_NAME.test(text))) && !found.length && !SOMEONE_REAL.test(text) && !SECRET.test(text);
const CALM_BAR = 0.95; // it only raises the bar for the model's guess. A clear clue, such as a person and an illness, still stops the message.
const hasClue = (s) => ((HEALTH.test(s) || JOB.test(s)) && PERSON.test(s) && !studyOnly(s)) || (SHARED.test(s) && NAMES_IN_A_ROW.test(s)) || (HOME.test(s) && SENT_TO.test(s)) || SECRET.test(s);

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
const BLANK_FIELD = /^[ \t>*•-]*[\p{L} ]{1,30}[:=-][ \t]*(?:_{2,}|\.{3,}|\[[^\]\d]*\]|<[^>\d]*>)[ \t]*$/u; // "Date of incident: ______" has nothing in it yet
// A pasted record about one person: three lines or more, and one says who it is about, such as "Student: Lena Kraus".
// NIST SP 800-122 says to judge the fields "when combined". So here one line that is only a little suspicious is enough.
const WHO_LINE = /^[ \t>*•-]*(?:full )?(?:name|patient|pt|client|customer|employee|emp|staff|student|learner|pupil|teacher|tenant|borrower|guest|member|resident|applicant|candidate|who|pasyente|estudyante|mag-aaral|empleyado|pangalan)\b[^:=\n-]{0,15}[:=-][ \t]*(?!n\/?a\b)\p{L}{2}/imu;
const isRecord = (text, sentences) => sentences.length >= 3 && WHO_LINE.test(text) && !SAYS_MADE_UP.test(text);
const ONLY_ASKS = /^(?:(?:[Cc]an|[Cc]ould|[Ww]ould) you|[Pp]lease|[Hh]elp me|[Pp]a-\w+|[Pp]aki\w*)\b[^A-Z\d]*$/; // no names or numbers

// `embed` runs MiniLM: a list of sentences in, a list of 384 numbers per sentence out.
export async function findPrivate(text, embed, head) {
  const found = findByRules(text);
  // "Her HIV test is positive, call 0917..." is still private after the number is hidden.
  const sentences = splitSentences(text)
    .map((sentence) => ({ sentence, hidden: doubtSample(mask(sentence, findByRules(sentence)).safe) }))
    .filter(({ hidden }) => !onlyLabels(hidden) && !BLANK_FIELD.test(hidden));
  if (sentences.length === 0) return [...found, ...findNames(text, found)];
  const numbers = await embed(sentences.map(({ hidden }) => hidden));
  const scored = sentences.map(({ sentence, hidden }, i) => ({ type: "private", text: sentence, score: score(numbers[i], hidden, head) }));
  const namedList = SHARED.test(text) && (text.match(NAME_LINE)?.length ?? 0) >= 2;
  const clue = (s) => hasClue(s) || (namedList && (SHARED.test(s) || s.match(NAME_LINE)));
  const above = (bar) => scored.filter((f) => f.score >= (ONLY_ASKS.test(f.text) ? Math.max(bar, head.threshold) : bar) || clue(f.text));
  // Once one sentence stops the message, the rest gets a lower bar. That costs no extra warning, and it keeps more out of the safe copy.
  const firstBar = isStudyOrPublic(text, found) ? CALM_BAR : isRecord(text, sentences) ? LOWER_BAR : head.threshold;
  const flagged = above(firstBar).length ? above(LOWER_BAR) : [];
  return [...found, ...findNames(text, found), ...flagged.map(withoutRequest)];
}
