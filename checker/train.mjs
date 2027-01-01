// Trains the small part on top of MiniLM (logistic regression). MiniLM itself is not changed.
// Run: npm run train
import { readFileSync, writeFileSync } from "node:fs";
import { score, wordsOf } from "../static/addon/checker.js";
import { embed } from "./embed.mjs";

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const ROUNDS = 3000, STEP = 2, KEEP_SMALL = 0.00012, THRESHOLD = 0.5, ENOUGH = 3, WORDS = 1.5; // WORDS: how much the single words count next to the meaning

async function load(name) {
  const { private: priv, fine } = read(name);
  const text = [...priv, ...fine];
  return { text, x: await embed(text), y: text.map((_, i) => (i < priv.length ? 1 : 0)) };
}

// Each sentence becomes 384 numbers from MiniLM, and one more for each word that at least three training sentences have.
function train({ text, x, y }) {
  const said = text.map(wordsOf);
  const times = {};
  for (const w of said.flat()) times[w] = (times[w] ?? 0) + 1;
  const known = Object.keys(times).filter((w) => times[w] >= ENOUGH).sort();
  const place = new Map(known.map((w, i) => [w, x[0].length + i]));
  const places = said.map((words) => words.filter((w) => place.has(w)).map((w) => place.get(w)));

  let bias = 0;
  const weights = new Float64Array(x[0].length + known.length);
  for (let round = 0; round < ROUNDS; round++) {
    const slope = new Float64Array(weights.length);
    let all = 0;
    x.forEach((row, i) => {
      const share = WORDS / Math.sqrt(places[i].length || 1);
      let sum = bias;
      for (let j = 0; j < row.length; j++) sum += row[j] * weights[j];
      for (const j of places[i]) sum += share * weights[j];
      const miss = 1 / (1 + Math.exp(-sum)) - y[i];
      all += miss;
      for (let j = 0; j < row.length; j++) slope[j] += miss * row[j];
      for (const j of places[i]) slope[j] += miss * share;
    });
    bias -= (STEP * all) / x.length;
    for (let j = 0; j < weights.length; j++) weights[j] -= STEP * (slope[j] / x.length + KEEP_SMALL * weights[j]);
  }
  const short = (n) => Number(n.toFixed(4));
  const words = Object.fromEntries(known.map((w) => [w, short(WORDS * weights[place.get(w)])]));
  return { threshold: THRESHOLD, bias: short(bias), weights: [...weights.slice(0, x[0].length)].map(short), words };
}

const training = await load("train.json");
const head = train(training);
writeFileSync(new URL("../static/addon/head.json", import.meta.url), JSON.stringify(head));
const byWeight = Object.keys(head.words).sort((a, b) => head.words[b] - head.words[a]);
console.log(`trained on ${training.text.length} sentences, with ${byWeight.length} words`);
console.log(`most private: ${byWeight.slice(0, 15).join(", ")}\nmost harmless: ${byWeight.slice(-15).reverse().join(", ")}`);

for (const name of ["test.json", "test-coding.json", "test-pairs.json", "test-people.json"]) {
  const test = await load(name);
  const overlap = test.text.filter((t) => training.text.includes(t));
  if (overlap.length) throw new Error(`test sentences also in training: ${overlap}`);

  const results = test.text.map((text, i) => ({ text, private: test.y[i] === 1, score: score(test.x[i], text, head) }));
  const missed = results.filter((r) => r.private && r.score < THRESHOLD);
  const falseAlarms = results.filter((r) => !r.private && r.score >= THRESHOLD);
  const count = (y) => test.y.filter((v) => v === y).length;
  console.log(`${name}: caught ${count(1) - missed.length} of ${count(1)} private, ${falseAlarms.length} false alarms in ${count(0)} fine`);
  for (const r of [...missed, ...falseAlarms]) console.log(r.private ? "  MISSED     " : "  FALSE ALARM", r.score.toFixed(2), r.text);
}
