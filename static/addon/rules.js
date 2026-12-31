// Step 1 of the check: exact patterns. Runs only in the browser.
import { CUSTOMERS, PROJECTS } from "./sample-data.js";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const anyOf = (names) => new RegExp(`(?<!\\w)(?:${names.map(escape).join("|")})(?!\\w)`, "gi");

// shortcut: a short word list, so a rare word after "password is" can raise a false alarm. Add words as they turn up.
const NOT_A_PASSWORD =
  "incorrect|invalid|correct|expired|required|needed|missing|wrong|strong|secure|stored|hidden|visible|unknown|" +
  "important|different|working|blocked|locked|changed|accepted|rejected|protected|encrypted|always|usually|probably|" +
  "really|already|something|called|supposed|shared";

const QUOTED = `"[^"\\n]{6,}"|'[^'\\n]{6,}'`; // the whole quoted text, spaces included
const VALUE = `(?:${QUOTED}|\\S{6,})`;
const secret = (names, between, value) => new RegExp(`(?<![a-z0-9])(?:${names})["']?${between}${value}`, "gi");

const RULES = [
  { type: "key", pattern: /\b(?:sk-|ghp_|tvly-|AKIA)[\w-]{12,}/g },
  // name=value, like DB_PASSWORD=sunflower
  { type: "key", pattern: secret("password|passcode|api[ _-]?key|secret|token", "\\s*=\\s*", VALUE) },
  // "password: sunflower" or "my password is sunflower", but not "my password is incorrect"
  { type: "key", pattern: secret("password|passcode", "\\s*:\\s*", VALUE) },
  { type: "key", pattern: secret("password|passcode", `\\s+is\\s+(?!(?:${NOT_A_PASSWORD})[.,;:!?]*(?:\\s|$))`, VALUE) },
  // for other secrets an unquoted value needs a digit, because "the secret: practice" is normal English
  { type: "key", pattern: secret("api[ _-]?key|secret|token", "\\s*(?::|is)\\s*", `(?:${QUOTED}|(?=\\S*\\d)\\S{6,})`) },
  { type: "email", pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { type: "customer", pattern: anyOf(CUSTOMERS) },
  { type: "project", pattern: anyOf(PROJECTS) },
];

export function findByRules(text) {
  return RULES.flatMap(({ type, pattern }) => [...text.matchAll(pattern)].map((m) => ({ type, text: m[0] })));
}

// Replaces each finding with a label like [CUSTOMER_1]. `names` stays in the browser to undo it later.
export function mask(text, findings) {
  const names = {};
  const counts = {};
  const longestFirst = [...findings].sort((a, b) => b.text.length - a.text.length);
  let safe = text;
  for (const { type, text: found } of longestFirst) {
    const everySpelling = new RegExp(escape(found), "gi");
    if (!everySpelling.test(safe)) continue;
    counts[type] = (counts[type] ?? 0) + 1;
    const label = `[${type.toUpperCase()}_${counts[type]}]`;
    names[label] = found;
    safe = safe.replace(new RegExp(escape(found), "gi"), () => label);
  }
  return { safe, names };
}

export function restore(reply, names) {
  return Object.entries(names).reduce((text, [label, name]) => text.replaceAll(label, name), reply);
}
