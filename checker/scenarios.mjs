// Runs 20 made-up messages through the whole browser check. tests/test_scenarios.py checks the rank and owner of the same ones.
// Run: npm run scenarios
import { readFileSync } from "node:fs";
import { findPrivate } from "../static/addon/checker.js";
import { mask, onlyLabels } from "../static/addon/rules.js";
import { embed } from "./embed.mjs";

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const head = read("../static/addon/head.json");
const count = { private: 0, held: 0, clean: 0, useful: 0, sameKinds: 0, fine: 0, stopped: 0 };
for (const { text, kinds, hide } of read("scenarios.json")) {
  const found = await findPrivate(text, embed, head);
  if (!kinds) {
    count.fine++;
    if (found.length) count.stopped++, console.log("  FALSE ALARM", text);
    continue;
  }
  count.private++;
  if (!found.length) {
    console.log("  MISSED     ", text);
    continue;
  }
  const { safe } = mask(text, found);
  const left = hide.filter((words) => safe.includes(words));
  count.held++;
  if (left.length) console.log("  LEFT IN    ", left.join(", "), "|", safe);
  else count.clean++;
  if (!onlyLabels(safe)) count.useful++;
  const got = [...new Set(found.map((f) => f.type))].sort().join();
  if (got === [...kinds].sort().join()) count.sameKinds++;
  else console.log("  OTHER KINDS", got, "| expected", kinds.join(), "|", text);
}
console.log(`held ${count.held} of ${count.private} private messages, and ${count.stopped} of ${count.fine} harmless ones`);
console.log(`of the ${count.held} held: ${count.clean} safe copies hid everything, ${count.useful} still had words to send, ${count.sameKinds} had exactly the expected kinds`);
