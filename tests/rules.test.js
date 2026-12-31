import assert from "node:assert/strict";
import test from "node:test";
import { findPrivate } from "../static/checker.js";
import { findByRules, mask, restore } from "../static/rules.js";

const types = (text) => findByRules(text).map((f) => f.type).sort();

test("rules find each kind of private data", () => {
  assert.deepEqual(types("Email Ana Cruz at ana@example.com"), ["customer", "email"]);
  assert.deepEqual(types("use sk-test1234567890abcd"), ["key"]);
  assert.deepEqual(types("the password is Mango2027!"), ["key"]);
  assert.deepEqual(types("BLUEFIN ships in May"), ["project"]);
});

test("harmless text is left alone", () => {
  assert.deepEqual(types("How do I pick a strong password?"), []);
  assert.deepEqual(types("Explain what a secret is important for"), []);
  assert.deepEqual(types("The bluefins are fish"), []);
});

test("masking hides every spelling and can be undone", () => {
  const text = "Ana Cruz called. Tell ana cruz it costs $& today.";
  const { safe, names } = mask(text, findByRules(text));
  assert.equal(safe, "[CUSTOMER_1] called. Tell [CUSTOMER_1] it costs $& today.");
  assert.equal(restore("Hi [CUSTOMER_1]!", names), "Hi Ana Cruz!");
});

test("MiniLM only sees sentences the rules did not flag", async () => {
  const seen = [];
  const embed = async (sentences) => (seen.push(...sentences), sentences.map(() => [1]));
  const always = { weights: [9], bias: 0, threshold: 0.5 };
  const found = await findPrivate("Ana Cruz is late. She owes us money.", embed, always);
  assert.deepEqual(seen, ["She owes us money."]);
  assert.deepEqual(found.map((f) => f.type), ["customer", "private"]);
});
