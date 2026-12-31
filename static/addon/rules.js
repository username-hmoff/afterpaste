// Step 1 of the check: exact patterns. Runs only in the browser.
import { CUSTOMERS, PROJECTS } from "./sample-data.js";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const anyOf = (names) => new RegExp(`(?<!\\w)(?:${names.map(escape).join("|")})(?!\\w)`, "gi");

// shortcut: a short word list, so a rare word after "password is" can raise a false alarm. Add words as they turn up.
const NOT_A_PASSWORD =
  "incorrect|invalid|correct|expired|required|needed|missing|wrong|strong|secure|stored|hidden|visible|unknown|" +
  "important|different|working|blocked|locked|changed|accepted|rejected|protected|encrypted|always|usually|probably|" +
  "really|already|something|called|supposed|shared";

// From a quote mark to the last quote mark on the line, or to the end of the line. It may hide too much, never half a secret.
const QUOTE = "[\"'`“”‘’]";
const QUOTED = `${QUOTE}[^\\n]{4,}${QUOTE}\\S*|${QUOTE}[^\\n]{6,}`;
const VALUE = `(?:${QUOTED}|\\S{6,})`;
const secret = (names, between, value) => new RegExp(`(?<![a-z0-9])(?:${names})${QUOTE}?${between}${value}`, "gi");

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
