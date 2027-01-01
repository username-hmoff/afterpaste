// Step 1 of the check: exact patterns. Runs only in the browser.
import { CUSTOMERS, PROJECTS } from "./sample-data.js";

// Text copied from web pages can hold invisible characters and odd spaces, which would hide a name or number.
export const tidy = (text) => text.replace(/[\u00ad\u200b\u200c\u2060\ufeff]/g, "").replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, " ").replace(/[\u2010-\u2012]/g, "-");

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A name can be split over two lines, or be part of a file name like Ana_Cruz_contract.docx.
const anyOf = (names) => new RegExp(`(?<![a-z0-9])(?:${names.map((name) => escape(name).replace(/ /g, "(?:\\s{1,3}|_)")).join("|")})(?![a-z0-9])`, "gi");

// Sample addresses like jane@example.com are reserved for examples, so nobody owns them.
// The last part must be letters, so package versions like react@18.2.0 are not emails.
const EMAIL =
  /(?<![\w.+-])(?!git@)[\w.+-]+@(?!(?:[\w-]+\.)*example\.(?:com|org|net)(?![\w-]|\.\w))[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/gi;

// Philippine mobile and landline, US style, or any number that starts with + and a country code.
// shortcut: a bare number like 8482 6153 could be anything, so it is not matched. Add shapes as they turn up.
const GAP = "[ ().–-]{0,3}";
const PHONE = new RegExp(
  "(?<![\\w@]|\\d[.,-])(?:" +
    [
      `(?:\\+?63${GAP}|\\(?0)9\\d\\d(?:${GAP}\\d){7}`,
      "\\(?09\\d\\d\\)?[ -]?(?:\\r?\\n)?\\d{3}[ -]?(?:\\r?\\n)?\\d{4}", // split over two lines
      `\\(0\\d{1,2}\\)(?:${GAP}\\d){7,8}`,
      `(?:\\+?1${GAP})?(?:\\(\\d{3}\\) ?|\\d{3}[.-])\\d{3}[ .-]\\d{4}`,
      `\\+\\d(?:${GAP}\\d){7,14}`,
    ].join("|") +
    ")(?![\\w@])",
  "g",
);

// 555-01xx is reserved for examples. Endings like 000 0000 or 345 6789 are how people write a made-up number.
function isSamplePhone(number) {
  const end = number.replace(/\D/g, "").slice(-7);
  const steps = new Set([...end].slice(1).map((digit, i) => (digit - end[i] + 10) % 10));
  return /^55501/.test(end) || (steps.size === 1 && (steps.has(0) || steps.has(1)));
}

// Philippine SSS, PhilHealth and TIN, and US social security numbers, written with their dashes.
const ID = /(?<![\w-])(?:\d\d-\d{7}-\d|\d\d-\d{9}-\d|\d{3}-\d{3}-\d{3}-\d{3,5}|\d{3}-\d\d-\d{4})(?![\w-])/g;

// The check digit every payment card has (Luhn). It lets most order numbers through.
function isCard(number) {
  const digits = [...number.replace(/\D/g, "")].reverse().map(Number);
  const sum = digits.reduce((total, d, i) => total + (i % 2 ? (d * 2 > 9 ? d * 2 - 9 : d * 2) : d), 0);
  return sum % 10 === 0 && /^[3-6]/.test(number) && new Set(digits).size > 1;
}

// The match can also hold an expiry date or CVV typed after the card, so try stopping at the end of each group of digits.
function hasCard(number) {
  if (isCard(number)) return true;
  const ends = /^\d{4}/.test(number) ? [...number.matchAll(/\d(?=[ -])/g)].map((m) => number.slice(0, m.index + 1)) : [];
  return ends.some((start) => start.replace(/\D/g, "").length >= 13 && isCard(start));
}

const RULES = [
  // Starts used by OpenAI, Stripe, GitHub, Slack, Google, Tavily, Groq, Hugging Face and AWS.
  { type: "key", pattern: /(?<![a-z0-9])(?:sk-|[sr]k_(?:live|test)_|gh[opsu]_|github_pat_|xox[abpr]-|AIza|tvly-|gsk_|hf_|AKIA)[\w-]{12,}(?:\r?\n[ \t>]*(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{8,})*/gi },
  { type: "key", pattern: /(?<![\w-])eyJ[\w-]+\.[\w-]+\.[\w-]*/g }, // a login token (JWT)
  { type: "key", pattern: /(?<=\bBearer )[\w.~+/=-]{16,}/gi },
  { type: "key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----(?:(?!-----END)[^])*(?:-----END [A-Z ]*-----)?/g },
  { type: "key", pattern: /\b[a-z][\w+.-]{0,20}:\/\/[^\s:/@]*:[^\s/@]+@[^\s"'`]*/gi }, // postgres://user:password@host
  { type: "key", pattern: /\b(?:(?:otp|pin)(?: (?:code|number|ko|is|ay|na)){0,3}[ :=]{0,3}\d{4,8}|cv[vc](?: is)?[ :=]{0,3}\d{3,4})\b/gi },
  // the alarm code is 6951
  { type: "key", pattern: /\b(?:alarm|disarm|door|gate|access|entry|lock|safe|vault|building)(?: \w+)? code(?: (?:for|to|of) [\w' -]{1,30}?)?(?: is |: ?| ?= ?)#?\d{3,8}\b/gi },
  // login: admin / sunflower, or without the ":" only when the password has a digit, because "login / signup" is normal
  { type: "key", pattern: /\b(?:login|credentials?|creds)(?: ?[:=] ?[^\s/]+ \/ \S{6,}|(?: is| are)? ?[:=]? ?[\w.@-]+ ?\/ ?(?=[^\s/]*\d)[^\s/]{6,}(?!\S))/gi },
  // access phrase: orange canoe. The words can have spaces, so hide to the end of the sentence.
  // Not an email address, and not a version like react@18.
  // A word like Name2024! soon after "password" or "login", or right before "is the login".
  { type: "key", pattern: /(?<=\b(?:password|passcode|wi-?fi pass|pw|login)\b[^.\n:=\/]{0,60}\s)(?=\S*[a-z])(?=\S*\d)(?=\S*[!@#$%^&*])(?!\S*(?:[\/=]|@[\w-]+\.\w|@\d{1,2}\.(?!\S)))\S{8,}/gi },
  { type: "key", pattern: /(?<!\S)(?=\S*[a-z])(?=\S*\d)(?=\S*[!@#$%^&*])(?!\S*(?:[\/=]|@[\w-]+\.\w|@\d{1,2}\.(?!\S)))\S{8,}(?=\s+(?:is|ay|ang)\s+(?:(?:the|our|my|yung)\s+)?(?:password|passcode|login)\b)/gi },
  { type: "key", pattern: /\b(?:access|pass|secret|security|recovery|seed) phrase(?: is (?!(?:an?|the|not|too|used|required|optional|needed|missing|wrong|incorrect)\b)|: ?| ?= ?)[^.!?\n]{6,}/gi },
  { type: "id", pattern: /\b[A-Z]\d{7}[A-Z]\b/g }, // a Philippine passport
  { type: "id", pattern: /\bpassport(?: (?:no\.?|number|#))?(?: is|:)? ?[A-Z]?\d{8,9}\b/gi },
  { type: "id", pattern: /(?<![\w-])(?=[3-6])(?:\d[ -]{0,2}){12,18}\d(?![\w-])/g, skip: (number) => !hasCard(number) },
  { type: "id", pattern: /(?<![\w-])[3-6]\d{3}(?:\t\d{4}){3}(?![\w-])/g, skip: (number) => !isCard(number) || /^(?:\d\d00\s?)+$/.test(number) }, // four Excel cells, but not a row of round amounts
  { type: "id", pattern: ID },
  { type: "email", pattern: EMAIL },
  { type: "phone", pattern: PHONE, skip: isSamplePhone },
  { type: "customer", pattern: anyOf(CUSTOMERS) },
  { type: "project", pattern: anyOf(PROJECTS) },
];

// A name, then "=", ":" or "is", then the value. "The password for the office is ..." counts too. A value that starts with a quote mark is hidden to the end of the line.
// That can hide too much, but never half a secret.
const QUOTE = "[\"'`“”‘’]";
const ENV = "(?:process\\.env|os\\.(?:environ|getenv))";
const SECRET = new RegExp(
  `(?<![a-z0-9])(password|passcode|passwd|passphrase|pwd|pw|(?:api|secret[ _-]access|access|private)[ _-]?key|secret|token)${QUOTE}?(?: (?:for|to|of|on|ng) [\\w' -]{1,40}?)?(\\s*[=:]\\s*|[ \\t]+-[ \\t]+(?=\\S*\\d)|\\s+(?:is|ay)(?:\\s*:\\s*|\\s+))(${QUOTE}[^\\n]{6,}|${ENV}[^\\n]*|\\S{6,})`,
  "gi",
);

// Lines from a .env file, such as DB_PASS=... or STRIPE_KEY=... Capitals only, because primary_key=... is ordinary code.
// API_KEY and the like are already in SECRET.
const SETTING = new RegExp(`(?<![A-Z0-9_])([A-Z][A-Z0-9_]*_(?:(?<!(?:API|ACCESS|PRIVATE)_)KEY|PASS))(\\s*=\\s*)(${QUOTE}[^\\n]{6,}|${ENV}[^\\n]*|\\S{6,})`, "g");

// Stand-ins like YOUR_API_KEY, <token> or ${DB_PASSWORD}.
const STAND_IN = new RegExp(
  `^${QUOTE}?(?:<[^>\\n]*>|\\$\\{?[A-Z_]{2,}\\}?|\\*{3,}|changeme|` +
    `[Yy]our(?:[ _-][a-z]+)*[ _-](?:password|key|secret|token)(?:[ _-]here)?|` +
    `YOUR(?:[ _-][A-Z]+)*[ _-](?:PASSWORD|KEY|SECRET|TOKEN)(?:[ _-]HERE)?)${QUOTE}?[,;)]*(?:\\s|$)`,
);
// process.env.KEY is fine, but process.env.KEY || "sunflower" has a real password as its fallback.
const READS_ENV = new RegExp(`^${ENV}`);
const FALLBACK = new RegExp(`(?:\\|\\||\\?\\?|,|\\bor\\b)\\s*${QUOTE}[^\\n]{6,}`);

// Whole pieces of code only. shortcut: password=superSecret reads as a variable name, so it passes. PASSWORD=superSecret does not.
const CALL = /^[a-z_$][\w$.]*\((?:["'`]\D*|\D*[),;])?$/i; // getToken() or the start of getToken(user, id) or input("Enter it: ")
const ITEM = /^[a-z_$][\w$.]*\[\w+\][;,)]*$/i; // tokens[0]
const VARIABLE = /^(?:string|boolean|number|undefined|(?:[a-z_$][\w$]*\.)+(?:password|key|secret|token)|[a-z]\w*(?:Password|Key|Secret|Token))\W*$/;

// shortcut: a short word list, so a rare word after "password is" can raise a false alarm. Add words as they turn up.
const NOT_A_PASSWORD =
  /^(?:incorrect|invalid|correct|expired|required|needed|missing|wrong|strong|secure|stored|hidden|visible|unknown|important|different|working|blocked|locked|optional|mandatory|allowed|masked|hashed|enough|longer|shorter|stronger|unsafe|unique|another|currently|automatically|displayed|entered|changed|accepted|rejected|protected|encrypted|always|usually|probably|really|already|something|called|supposed|shared)\W*$/i;

function isSecret(name, between, value) {
  if (STAND_IN.test(value)) return false;
  if (READS_ENV.test(value)) return FALLBACK.test(value);
  if (new RegExp(`^${QUOTE}`).test(value)) return true;
  if (value.length > 200) return true; // too long for a variable name, and slow to test as one
  const isPassword = /^p/i.test(name);
  const hasDigit = /\d/.test(value);
  if (/is/i.test(between)) return isPassword ? !NOT_A_PASSWORD.test(value) : hasDigit;
  const isSetting = name === name.toUpperCase(); // DB_PASSWORD=... holds a value, not code
  if (!isSetting && (CALL.test(value) || (!isPassword && ITEM.test(value)))) return false;
  if (hasDigit) return true;
  if (!isSetting && (VARIABLE.test(value) || value.replace(/\W+$/, "") === name)) return false;
  return isPassword || between.trim() === "="; // "the secret: practice" is normal English
}

// "The password is mulberry violet lantern." A plain word can be the first of several, so hide all the words after it too.
// This can hide words too many, but never half a password.
const moreWords = (text, value, end) => (/^[a-z]+(?:[,-][a-z]*)*$/i.test(value) && text.slice(end).match(/^(?:[ ,-]+\w+)+/)?.[0]) || "";

function findSecrets(text) {
  const found = [];
  for (const pattern of [SECRET, SETTING]) {
    pattern.lastIndex = 0;
    for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
      const [all, name, between, value] = m;
      if (isSecret(name, between, value)) found.push({ type: "key", text: all + moreWords(text, value, pattern.lastIndex) });
      else pattern.lastIndex = m.index + name.length; // look again right after the name, so "secret for the password is ..." is found
    }
  }
  return found;
}

function findPattern(text, { type, pattern, skip }) {
  const found = [];
  pattern.lastIndex = 0;
  for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
    if (skip?.(m[0])) pattern.lastIndex = m.index + 1; // look inside it too: "order 3344 4539 1488 0343 6467" ends with a card
    else found.push({ type, text: m[0] });
  }
  return found;
}

export function findByRules(text) {
  const exact = RULES.flatMap((rule) => findPattern(text, rule));
  return [...findSecrets(text), ...exact];
}

// For showing and counting only: the same find once, and nothing that is just a part of a key. Hiding always uses every find.
export function withoutRepeats(text, findings) {
  const plain = lower(text);
  const placesOf = (f) => [...everyPlace(plain, lower(f.text))].map((start) => ({ start, end: start + f.text.length }));
  const keys = findings.filter((f) => f.type === "key").flatMap(placesOf);
  const seen = new Set();
  return findings.filter((f) => {
    const found = lower(f.text);
    const isPart = f.type !== "private" && placesOf(f).every(({ start, end }) =>
      keys.some((k) => k.start <= start && end <= k.end && k.end - k.start > found.length));
    return !isPart && !seen.has(`${f.type} ${found}`) && seen.add(`${f.type} ${found}`);
  });
}

// Lower case, but never a different length, so positions still match the original text.
const lower = (text) => text.replace(/./gsu, (c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c));

function* everyPlace(text, found) {
  for (let at = text.indexOf(found); at >= 0; at = text.indexOf(found, at + found.length)) yield at;
}

// Replaces each finding with a label like [CUSTOMER_1]. `names` stays in the browser to undo it later.
export function mask(text, findings) {
  // Where every spelling of every finding starts and ends.
  const plain = lower(text);
  const different = new Map(findings.map((f) => [`${f.type} ${lower(f.text)}`, f]));
  const places = [...different.values()]
    .flatMap(({ type, text: found }) =>
      [...everyPlace(plain, lower(found))].map((start) => ({ type, start, end: start + found.length })),
    )
    .sort((a, b) => a.start - b.start);

  // Findings that overlap are hidden together. A key counts most, then a guess, because it covers the whole sentence.
  const merged = [];
  for (const place of places) {
    const last = merged.at(-1);
    if (!last || place.start >= last.end) merged.push(place);
    else {
      last.end = Math.max(last.end, place.end);
      if (place.type === "key" || (place.type === "private" && last.type !== "key")) last.type = place.type;
    }
  }

  const names = {};
  const labels = {};
  const counts = {};
  let safe = "";
  let done = 0;
  for (const { type, start, end } of merged) {
    const found = text.slice(start, end);
    const same = `${type} ${lower(found)}`;
    if (!labels[same]) {
      do {
        counts[type] = (counts[type] ?? 0) + 1;
        labels[same] = `[${type.toUpperCase()}_${counts[type]}]`;
      } while (text.includes(labels[same])); // the person may have typed a label themselves
      names[labels[same]] = found;
    }
    safe += text.slice(done, start) + labels[same];
    done = end;
  }
  return { safe: safe + text.slice(done), names };
}

// True when hiding the findings leaves no words, like "[KEY_1]."
export const onlyLabels = (safe) => !/[\p{L}\p{N}]/u.test(safe.replace(/\[[A-Z]+_\d+\]/g, ""));

export function restore(reply, names) {
  return Object.entries(names).reduce((text, [label, name]) => text.replaceAll(label, name), reply);
}
