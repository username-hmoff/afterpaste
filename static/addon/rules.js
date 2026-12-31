// Step 1 of the check: exact patterns. Runs only in the browser.
import { CUSTOMERS, PROJECTS } from "./sample-data.js";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const anyOf = (names) => new RegExp(`(?<!\\w)(?:${names.map(escape).join("|")})(?!\\w)`, "gi");

// Sample addresses like jane@example.com are reserved for examples, so nobody owns them.
// The last part must be letters, so package versions like react@18.2.0 are not emails.
const EMAIL =
  /(?<![\w.+-])(?!git@)[\w.+-]+@(?!(?:[\w-]+\.)*example\.(?:com|org|net)(?![\w-]|\.\w))[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/gi;

// Philippine mobile and landline, US style, or any number that starts with + and a country code.
// shortcut: a bare number like 8482 6153 could be anything, so it is not matched. Add shapes as they turn up.
const GAP = "[ \\u00a0().–-]{0,3}";
const PHONE = new RegExp(
  "(?<![\\w@]|\\d[.,-])(?:" +
    [
      `(?:\\+?63${GAP}|\\(?0)9\\d\\d(?:${GAP}\\d){7}`,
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

const RULES = [
  { type: "key", pattern: /\b(?:sk-|ghp_|tvly-|AKIA)[\w-]{12,}/g },
  { type: "email", pattern: EMAIL },
  { type: "phone", pattern: PHONE, skip: isSamplePhone },
  { type: "customer", pattern: anyOf(CUSTOMERS) },
  { type: "project", pattern: anyOf(PROJECTS) },
];

// A name, then "=", ":" or "is", then the value. A value that starts with a quote mark is hidden to the end of the line.
// That can hide too much, but never half a secret.
const QUOTE = "[\"'`“”‘’]";
const ENV = "(?:process\\.env|os\\.(?:environ|getenv))";
const SECRET = new RegExp(
  `(?<![a-z0-9])(password|passcode|api[ _-]?key|secret|token)${QUOTE}?(\\s*[=:]\\s*|\\s+is\\s+)(${QUOTE}[^\\n]{6,}|${ENV}[^\\n]*|\\S{6,})`,
  "gi",
);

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
const CALL = /^[a-z_$][\w$.]*\([^()\d]*(?:\)|,$)[;,)]*$/i; // getToken() or the start of getToken(user, id)
const ITEM = /^[a-z_$][\w$.]*\[\w+\][;,)]*$/i; // tokens[0]
const VARIABLE = /^(?:string|boolean|number|undefined|(?:[a-z_$][\w$]*\.)+(?:password|key|secret|token)|[a-z]\w*(?:Password|Key|Secret|Token))\W*$/;

// shortcut: a short word list, so a rare word after "password is" can raise a false alarm. Add words as they turn up.
const NOT_A_PASSWORD =
  /^(?:incorrect|invalid|correct|expired|required|needed|missing|wrong|strong|secure|stored|hidden|visible|unknown|important|different|working|blocked|locked|changed|accepted|rejected|protected|encrypted|always|usually|probably|really|already|something|called|supposed|shared)\W*$/i;

function isSecret(name, between, value) {
  if (STAND_IN.test(value)) return false;
  if (READS_ENV.test(value)) return FALLBACK.test(value);
  if (new RegExp(`^${QUOTE}`).test(value)) return true;
  const isPassword = /^pass/i.test(name);
  const hasDigit = /\d/.test(value);
  if (/is/i.test(between)) return isPassword ? !NOT_A_PASSWORD.test(value) : hasDigit;
  const isSetting = name === name.toUpperCase(); // DB_PASSWORD=... holds a value, not code
  if (!isSetting && (CALL.test(value) || (!isPassword && ITEM.test(value)))) return false;
  if (hasDigit) return true;
  if (!isSetting && (VARIABLE.test(value) || value.replace(/\W+$/, "") === name)) return false;
  return isPassword || between.trim() === "="; // "the secret: practice" is normal English
}

function findSecrets(text) {
  const found = [];
  SECRET.lastIndex = 0;
  for (let m = SECRET.exec(text); m; m = SECRET.exec(text)) {
    const [all, name, between, value] = m;
    if (isSecret(name, between, value)) found.push({ type: "key", text: all });
    else SECRET.lastIndex = m.index + all.length - value.length; // look again inside the rest of the line
  }
  return found;
}

export function findByRules(text) {
  const exact = RULES.flatMap(({ type, pattern, skip = () => false }) =>
    [...text.matchAll(pattern)].filter((m) => !skip(m[0])).map((m) => ({ type, text: m[0] })),
  );
  return [...findSecrets(text), ...exact];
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
      counts[type] = (counts[type] ?? 0) + 1;
      labels[same] = `[${type.toUpperCase()}_${counts[type]}]`;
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
