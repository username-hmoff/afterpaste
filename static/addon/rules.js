// Step 1 of the check: exact patterns. Runs only in the browser.
import { CUSTOMERS, PROJECTS } from "./sample-data.js";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const anyOf = (names) => new RegExp(`(?<!\\w)(?:${names.map(escape).join("|")})(?!\\w)`, "gi");

// Sample addresses like jane@example.com are reserved for examples, so nobody owns them.
// The last part must be letters, so package versions like react@18.2.0 are not emails.
const EMAIL =
  /(?<![\w.+-])(?!git@)[\w.+-]+@(?!(?:[\w-]+\.)*example\.(?:com|org|net)(?![\w-]|\.\w))[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/gi;

const RULES = [
  { type: "key", pattern: /\b(?:sk-|ghp_|tvly-|AKIA)[\w-]{12,}/g },
  { type: "email", pattern: EMAIL },
  { type: "customer", pattern: anyOf(CUSTOMERS) },
  { type: "project", pattern: anyOf(PROJECTS) },
];

// A name, then "=", ":" or "is", then the value. A value that starts with a quote mark is hidden to the end of the line.
// That can hide too much, but never half a secret.
const QUOTE = "[\"'`“”‘’]";
const SECRET = new RegExp(
  `(?<![a-z0-9])(password|passcode|api[ _-]?key|secret|token)${QUOTE}?(\\s*[=:]\\s*|\\s+is\\s+)(${QUOTE}[^\\n]{6,}|\\S{6,})`,
  "gi",
);

// Stand-ins like YOUR_API_KEY, <token>, ${DB_PASSWORD} or process.env.KEY.
const STAND_IN = new RegExp(
  `^${QUOTE}?(?:<[^>\\n]*>|\\$\\{?[A-Z_]{2,}\\}?|\\*{3,}|(?:your|YOUR)[ _-][A-Za-z _-]*|changeme|process\\.env\\S*|os\\.environ\\S*)${QUOTE}?[,;)]*(?:\\s|$)`,
);
const CALL = /^[\w.]*[([]/; // getToken() or tokens[0]
const CODE = /^(?:string|boolean|number|undefined)\b|(?:password|passcode|key|secret|token)\W*$/i; // req.body.password, string, newToken

// shortcut: a short word list, so a rare word after "password is" can raise a false alarm. Add words as they turn up.
const NOT_A_PASSWORD =
  /^(?:incorrect|invalid|correct|expired|required|needed|missing|wrong|strong|secure|stored|hidden|visible|unknown|important|different|working|blocked|locked|changed|accepted|rejected|protected|encrypted|always|usually|probably|really|already|something|called|supposed|shared)\W*$/i;

function isSecret(name, between, value) {
  if (STAND_IN.test(value)) return false;
  if (new RegExp(`^${QUOTE}`).test(value)) return true;
  const isPassword = /^pass/i.test(name);
  const hasDigit = /\d/.test(value);
  if (/is/i.test(between)) return isPassword ? !NOT_A_PASSWORD.test(value) : hasDigit;
  if (CALL.test(value)) return false;
  if (hasDigit) return true;
  // Without a digit, "the secret: practice" is normal English and "token = newToken" is code.
  return (isPassword || between === "=") && !CODE.test(value);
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
  const exact = RULES.flatMap(({ type, pattern }) => [...text.matchAll(pattern)].map((m) => ({ type, text: m[0] })));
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

  // Findings that overlap are hidden together. A key counts most, a guess least.
  const merged = [];
  for (const place of places) {
    const last = merged.at(-1);
    if (!last || place.start >= last.end) merged.push(place);
    else {
      last.end = Math.max(last.end, place.end);
      if (place.type === "key" || last.type === "private") last.type = place.type;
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

export function restore(reply, names) {
  return Object.entries(names).reduce((text, [label, name]) => text.replaceAll(label, name), reply);
}
