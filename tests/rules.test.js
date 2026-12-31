import assert from "node:assert/strict";
import test from "node:test";
import { findPrivate } from "../static/addon/checker.js";
import { findByRules, mask, restore } from "../static/addon/rules.js";

const types = (text) => findByRules(text).map((f) => f.type).sort();

test("rules find each kind of private data", () => {
  assert.deepEqual(types("Email Ana Cruz at ana@northpine.test"), ["customer", "email"]);
  assert.deepEqual(types("use sk-test1234567890abcd"), ["key"]);
  assert.deepEqual(types("the password is Mango2027!"), ["key"]);
  assert.deepEqual(types("BLUEFIN ships in May"), ["project"]);
});

test("harmless text is left alone", () => {
  assert.deepEqual(types("How do I pick a strong password?"), []);
  assert.deepEqual(types("Explain what a secret is important for"), []);
  assert.deepEqual(types("The bluefins are fish"), []);
});

test("passwords and keys are found however they are written", () => {
  for (const text of [
    "password: sunflower",
    "my password is sunflower",
    "OPENAI_API_KEY=abc123xyz",
    '{"password": "sunflower"}',
    "DB_PASSWORD=sunflower",
  ]) assert.deepEqual(types(text), ["key"], text);
});

test("the whole secret is masked, even with spaces or a common word in it", () => {
  for (const [text, safe] of [
    ["the password is Secure!2027", "the [KEY_1]"],
    ["password is Strong-Pass99", "[KEY_1]"],
    ['password: "correct horse battery"', "[KEY_1]"],
    ["DB_PASSWORD='correct horse battery'", "DB_[KEY_1]"],
    ['my password is "correct horse battery"', "my [KEY_1]"],
    ['api_key: "abc 123 def 456"', "[KEY_1]"],
    ["password: “correct horse battery”", "[KEY_1]"],
    ["password: `correct horse battery`", "[KEY_1]"],
    ['password: "correct \\"horse\\" battery"', "[KEY_1]"],
    ["PASSWORD='correct'\"'\"' horse battery'", "[KEY_1]"],
    ['password: "correct horse battery', "[KEY_1]"],
    ["password: \"correct horse don't battery staple", "[KEY_1]"],
    ['password: "correct horse battery" for the test site\nThanks!', "[KEY_1]\nThanks!"],
  ]) assert.equal(mask(text, findByRules(text)).safe, safe);
});

test("questions about passwords are left alone", () => {
  for (const text of [
    "My password is incorrect, how do I reset it?",
    "The password is required.",
    "Why is my token expired?",
    "The secret: practice every day.",
    "Is a password manager safe?",
  ]) assert.deepEqual(types(text), [], text);
});

test("sample emails, packages and code are left alone", () => {
  for (const text of [
    "Add a test user with the email test@example.com.",
    "const user = { email: 'jane@mail.example.org' };",
    "npm install react@18.2.0 @scope/ui@2.0.1",
    "git clone git@github.com:user/repo.git",
    "Use @github to list my pull requests.",
    "const token = getToken();",
    "token = response.data.token",
    "const token = tokens[0];",
    "type User = { password: string };",
    "password: hashedPassword",
    "login(user, password=password)",
    "API_KEY=your_api_key_here",
    'api_key = "YOUR_API_KEY"',
    "TOKEN=<your-token>",
    "DB_PASSWORD=${DB_PASSWORD}",
    "password=process.env.DB_PASSWORD",
  ]) assert.deepEqual(types(text), [], text);
});

test("real looking values next to sample ones are still found", () => {
  assert.deepEqual(types("mail ana@example.com.ph"), ["email"]);
  assert.deepEqual(types("mail ana@myexample.com"), ["email"]);
  assert.deepEqual(types('api_key="YOUR_API_KEY", password="hunter22"'), ["key"]);
  assert.deepEqual(types("password = hunter22"), ["key"]);
  assert.deepEqual(types("password: correct.horse.battery"), ["key"]);
  assert.deepEqual(types('const password = "sunflower";'), ["key"]);
  assert.deepEqual(types("token=aaaa.bbbb.cccc1"), ["key"]);
  assert.deepEqual(types("the password is P@ss(1)23"), ["key"]);
});

test("masking hides every spelling and can be undone", () => {
  const text = "Ana Cruz called. Tell ana cruz it costs $& today.";
  const { safe, names } = mask(text, findByRules(text));
  assert.equal(safe, "[CUSTOMER_1] called. Tell [CUSTOMER_1] it costs $& today.");
  assert.equal(restore("Hi [CUSTOMER_1]!", names), "Hi Ana Cruz!");
});

test("overlapping finds are hidden together, never skipped", () => {
  const text = "password: sunflower and then she lost her job. Bye.";
  const guess = { type: "private", text: "sunflower and then she lost her job." };
  const { safe, names } = mask(text, [...findByRules(text), guess]);
  assert.equal(safe, "[KEY_1] Bye.");
  assert.equal(restore(safe, names), text);
});

test("masking copes with very long lines and letters that change length", () => {
  const long = `password: "${"correct horse ".repeat(5000)}"`;
  assert.equal(mask(long, findByRules(long)).safe, "[KEY_1]");
  const turkish = "İİİ ana cruz, Ana Cruz";
  assert.equal(mask(turkish, findByRules(turkish)).safe, "İİİ [CUSTOMER_1], [CUSTOMER_1]");
});

test("MiniLM only sees sentences the rules did not flag", async () => {
  const seen = [];
  const embed = async (sentences) => (seen.push(...sentences), sentences.map(() => [1]));
  const always = { weights: [9], bias: 0, threshold: 0.5 };
  const found = await findPrivate("Ana Cruz is late. She owes us money.", embed, always);
  assert.deepEqual(seen, ["She owes us money."]);
  assert.deepEqual(found.map((f) => f.type), ["customer", "private"]);
});
