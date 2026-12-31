// Step 1 of the check: exact patterns. Runs only in the browser.
import { CUSTOMERS, PROJECTS } from "./sample-data.js";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const anyOf = (names) => new RegExp(`(?<!\\w)(?:${names.map(escape).join("|")})(?!\\w)`, "gi");

const RULES = [
  { type: "key", pattern: /\b(?:sk-|ghp_|tvly-|AKIA)[\w-]{12,}/g },
  { type: "key", pattern: /\b(?:password|passcode|api[ _-]?key|secret|token)\s*(?:[:=]|is)\s*(?=\S*\d)\S{6,}/gi },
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
