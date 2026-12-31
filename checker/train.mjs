// Trains the small part on top of MiniLM (logistic regression). MiniLM itself is not changed.
// Run: npm run train
import { readFileSync, writeFileSync } from "node:fs";
import { score } from "../static/addon/checker.js";
import { embed } from "./embed.mjs";

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const ROUNDS = 3000, STEP = 2, KEEP_SMALL = 0.0005, THRESHOLD = 0.5;

async function load(name) {
  const { private: priv, fine } = read(name);
  const text = [...priv, ...fine];
  return { text, x: await embed(text), y: text.map((_, i) => (i < priv.length ? 1 : 0)) };
}

function train({ x, y }) {
  const head = { threshold: THRESHOLD, bias: 0, weights: Array(x[0].length).fill(0) };
  for (let round = 0; round < ROUNDS; round++) {
    const miss = x.map((row, i) => score(row, head) - y[i]);
    head.bias -= (STEP * miss.reduce((a, b) => a + b, 0)) / x.length;
    head.weights = head.weights.map((w, j) => {
      const slope = x.reduce((sum, row, i) => sum + miss[i] * row[j], 0) / x.length;
      return w - STEP * (slope + KEEP_SMALL * w);
    });
  }
  return head;
}

const training = await load("train.json");
const head = train(training);
writeFileSync(new URL("../static/addon/head.json", import.meta.url), JSON.stringify(head));
console.log(`trained on ${training.text.length} sentences`);

for (const name of ["test.json", "test-coding.json", "test-pairs.json", "test-people.json"]) {
  const test = await load(name);
  const overlap = test.text.filter((t) => training.text.includes(t));
  if (overlap.length) throw new Error(`test sentences also in training: ${overlap}`);

  const results = test.text.map((text, i) => ({ text, private: test.y[i] === 1, score: score(test.x[i], head) }));
  const missed = results.filter((r) => r.private && r.score < THRESHOLD);
  const falseAlarms = results.filter((r) => !r.private && r.score >= THRESHOLD);
  const count = (y) => test.y.filter((v) => v === y).length;
  console.log(`${name}: caught ${count(1) - missed.length} of ${count(1)} private, ${falseAlarms.length} false alarms in ${count(0)} fine`);
  for (const r of [...missed, ...falseAlarms]) console.log(r.private ? "  MISSED     " : "  FALSE ALARM", r.score.toFixed(2), r.text);
}
