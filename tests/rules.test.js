import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { findPrivate, findWithoutModel, score, splitSentences, withoutKeys, wordsOf } from "../static/addon/checker.js";
import { namesAreEnough } from "../static/addon/names.js";
import { findByRules, mask, restore, tidy, withoutRepeats } from "../static/addon/rules.js";

const types = (text) => withoutRepeats(text, findByRules(text)).map((f) => f.type).sort();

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

test("passwords that look a bit like code are still found", () => {
  for (const text of [
    "password: monkey", "DB_PASSWORD=supersecret", "PASSWORD=superSecret", "password: string-cheese", "password=your-dog-is-red",
    "password=hunter(2)", "password=(sunflower", "password: blue[sky", "password = sunflower[1]", "API_KEY = AbCdEfGhIjKl",
    "password = process.env.DB_PASSWORD || 'sunflower'", 'password = os.getenv("DB_PASSWORD", "sunflower")',
    'a = os.environ["A_TOKEN"], password="sunflower"', 'token = process.env.TOKEN, password="sunflower"',
  ]) assert.deepEqual(types(text), ["key"], text);
  for (const text of [
    "token = getToken(user, id)", 'password = input("Enter password: ")', "token = refreshToken;", "password: string;", 'password = os.environ["DB_PASSWORD"]',
    'password = os.getenv("DB_PASSWORD")', "secret = config.auth.secret", 'password: "your password here"',
  ]) assert.deepEqual(types(text), [], text);
});

test("real looking phone numbers are found", () => {
  for (const number of [
    "0917 482 6153", "09174826153", "0917-482-6153", "(0917) 482 6153", "+63 917 482 6153", "639174826153",
    "+63 (917) 482-6153", "(02) 8482 6153", "+1 202 867 5309", "(202) 867-5309", "202-867-5309", "+44 20 7183 8750",
  ]) {
    const text = `Call me at ${number}.`;
    assert.deepEqual(types(text), ["phone"], number);
    assert.equal(mask(text, findByRules(text)).safe, "Call me at [PHONE_1].", number);
  }
  assert.deepEqual(types("0917 482 6153, 0918 337 2094"), ["phone", "phone"]);
});

test("sample phone numbers and other numbers are left alone", () => {
  for (const text of [
    "Use 555-0100 or +1 555 0123 or (212) 555-0142.",
    "0917 000 0000", "0912 345 6789", "0917 123 4567", "+63 900 000 0000", "123-456-7890", "(555) 123-4567",
    "Dec 31, 2026-12-31 13:20:45", "timestamp 1798693826630", "order 100 200 3000", "192.168.100.1", "3.14159265358979",
    "[0.9 0.1 0.2 0.3 0.4 0.5 0.6]", "id a09174826153b", "4111 1111 1111 1112", "x = y+12345678", "₱1,250,000.00",
  ]) assert.deepEqual(types(text), [], text);
});

test("masking hides every spelling and can be undone", () => {
  const text = "Ana Cruz called. Tell ana cruz it costs $& today.";
  const { safe, names } = mask(text, findByRules(text));
  assert.equal(safe, "[CUSTOMER_1] called. Tell [CUSTOMER_1] it costs $& today.");
  assert.equal(restore("Hi [CUSTOMER_1]!", names), "Hi Ana Cruz!");
});

// Fake values are joined here, so key scanners don't mistake this file for a leak.
test("common keys, tokens and logins are found and fully hidden", () => {
  const fake = "a1B2c3D4".repeat(5);
  for (const secret of [
    "sk_" + "live_" + fake, "rk_" + "test_" + fake, "github_" + "pat_" + fake, "gho_" + fake, "xoxb-" + fake, "AI" + "za" + fake,
    ["ey" + "JhbGciOi", "ey" + "J1IjoiYW", "s5kq8Xv2mQ9"].join("."), "pw: Tr0ub4dor&3", "login: admin / Winter2026!", "pwd=sunflower", "OTP ko is 492817", "cvv: 123",
    "AWS_SECRET_ACCESS_KEY=" + fake, "private_key: " + fake,
    "-----BEGIN RSA PRIVATE" + " KEY-----\nabc\ndef\n-----END RSA PRIVATE" + " KEY-----", "Authorization: Bearer " + fake,
    "postgres://admin:S3cretP4ss@db.internal.test:5432/prod",
  ]) {
    const text = `Fix this: ${secret}\nthanks`;
    const found = findByRules(text);
    assert.ok(found.some((f) => f.type === "key"), secret);
    assert.match(mask(text, found).safe, /^Fix this: \S*(Authorization: Bearer )?\[KEY_1\]\S*\nthanks$/, secret);
  }
  const line = "STRIPE_SECRET=" + "sk_" + "live_" + fake + "\nBye";
  assert.equal(mask(line, findByRules(line)).safe, "STRIPE_[KEY_1]\nBye");
  assert.deepEqual(types("the wifi password for the office is Harbour#2024!"), ["key"]);
  for (const text of ["login: admin / Sunflower", "creds = ana+test / ab/cd-ef", "the secret for the db password is sunflower", "token for admin password: sunflower"]) {
    assert.deepEqual(types(text), ["key"], text);
    assert.doesNotMatch(mask(text, findByRules(text)).safe, /sunflower|cd-ef/i, text);
  }
  for (const text of ["The password for my account is incorrect", "The secret to good bread is patience", "login: users/list", "Add a login / signup page"])
    assert.deepEqual(types(text), [], text);
  for (const text of ["pin 13 is broken", "Use pwd to see the folder", "the OTP page is slow", "http://localhost:8000/a@b", "Bearer of bad news"])
    assert.deepEqual(types(text), [], text);
});

test("every secret in a pasted .env file is hidden", () => {
  const env = ["DB_PASS=Sunflower2027!", "STRIPE_KEY=Zq8Lm2" + "Nv7Rt4XyPq", "APP_KEY='correct horse'", "DB_HOST=db.test", "DEBUG=true"].join("\n");
  assert.equal(mask(env, findByRules(env)).safe, "[KEY_1]\n[KEY_2]\n[KEY_3]\nDB_HOST=db.test\nDEBUG=true");
  for (const text of ["APP_KEY=${APP_KEY}", "API_KEY=YOUR_API_KEY", "primary_key=customer_id", "key = settings.secret_key"])
    assert.deepEqual(types(text), [], text);
});

test("invisible characters and odd spaces from copied web pages don't hide a match", () => {
  assert.equal(tidy("Ana\u200b Cruz\u00a0at 0917\u202f482\u202f6153"), "Ana Cruz at 0917 482 6153");
  assert.deepEqual(types("4111  1111  1111  1111"), ["id"]);
});

test("a label the person typed is never mixed up with ours", () => {
  const text = "The template says [CUSTOMER_1]. Ana Cruz owes money.";
  const { safe, names } = mask(text, findByRules(text));
  assert.equal(safe, "The template says [CUSTOMER_1]. [CUSTOMER_2] owes money.");
  assert.equal(restore(safe, names), text);
});

test("a very long line is still checked to its end", () => {
  const parts = splitSentences("word ".repeat(400) + "she has cancer");
  assert.ok(parts.length > 3 && parts.every((p) => p.length <= 401));
  assert.match(parts.at(-1), /she has cancer$/);
});

test("the add-on sends nothing but the case, and stores nothing", () => {
  const folder = new URL("../static/addon/", import.meta.url);
  const code = readdirSync(folder).filter((f) => f.endsWith(".js")).map((f) => readFileSync(new URL(f, folder), "utf8")).join("\n");
  assert.deepEqual(code.match(/fetch\([^)]*/g), [
    'fetch(new URL("panel.html", import.meta.url', 'fetch(new URL("head.json", import.meta.url',
    'fetch(`/api/terms?tool=${encodeURIComponent(site.tool', // only the tool's name, when the page opens
    'fetch("/api/cases", {\n      method: "POST",\n      headers: { "Content-Type": "application/json" },\n      body: JSON.stringify({ ...newCase, account, declared }',
  ]);
  assert.match(code, /await check\(text\);\s+const extras = [^\n]+\s+await new Promise\(\(done\) => setTimeout\(done\)\);/); // without it a real click never sends a harmless message
  assert.match(code, /newCase: \{ tool: site\.tool, kinds, count: different\.length, says_not_private: saysNotPrivate \}/);
  assert.match(code, /declared = answers\.get\("declared"\)/);
  assert.doesNotMatch(code, /sendBeacon|XMLHttpRequest|WebSocket|EventSource|new Image|localStorage|sessionStorage|indexedDB|cookie|console\.log/);
});

test("a card number is found next to other numbers, and a login is listed once", () => {
  for (const text of ["4111 1111 1111 1111 12/27", "4111 1111 1111 1111 123", "4111 1111 1111 1111 12 27 123", "paid 2026 4111 1111 1111 1111"]) {
    assert.deepEqual(types(text), ["id"], text);
    assert.doesNotMatch(mask(text, findByRules(text)).safe, /1111/, text);
  }
  for (const text of ["4 5 6 7 8 9 10 11 12 13", "4000 5000 6000 7000 8000"]) assert.deepEqual(types(text), [], text);
  assert.deepEqual(types("creds: ana / sunflower2"), ["key"]);
});

test("door codes and passwords of several words are hidden whole", () => {
  const safe = (text) => mask(text, findByRules(text)).safe;
  assert.equal(safe("Write to them. The alarm disarm code is 6951."), "Write to them. The [KEY_1].");
  assert.equal(safe("The temp password is mulberry violet lantern. Thanks!"), "The temp [KEY_1]. Thanks!");
  assert.equal(safe("password: correct horse battery\nWhy?"), "[KEY_1]\nWhy?");
  for (const fine of ["The error code is 4031", "The access code is on the poster.", "The zip code is 6000"]) assert.deepEqual(types(fine), [], fine);
});

test("a secret phrase is hidden to the end of the sentence, and talking about passwords is fine", () => {
  const text = "The access phrase is orange canoe velvet compass. Please remind them.";
  assert.equal(mask(text, findByRules(text)).safe, "The [KEY_1]. Please remind them.");
  assert.deepEqual(types("recovery phrase: orange canoe velvet"), ["key"]);
  for (const fine of ["Explain why the password is optional here.", "A seed phrase is a list of words.", "The password is masked on screen."])
    assert.deepEqual(types(fine), [], fine);
});

test("card and ID numbers are found", () => {
  for (const number of ["4111 1111 1111 1111", "5500-0055-5555-5559", "378282246310005", "34-1234567-8", "P1234567A", "123-456-789-000", "12-345678901-2", "078-05-1120"])
    assert.deepEqual(types(`Mine is ${number}.`), ["id"], number);
  for (const text of ["1234567890123456", "order 2026-1231-0001", "build 12-34-5678"]) assert.deepEqual(types(text), [], text);
});

test("a short form like St. does not end a sentence", () => {
  assert.deepEqual(splitSentences("He lives at 4 Mabini St., Brgy. San Roque. Ask Dr. Cruz. Ok?"), ["He lives at 4 Mabini St., Brgy. San Roque.", "Ask Dr. Cruz.", "Ok?"]);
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

test("MiniLM checks every sentence with the exact finds already hidden", async () => {
  const seen = [];
  const embed = async (sentences) => (seen.push(...sentences), sentences.map(() => [1]));
  const always = { weights: [9], bias: 0, threshold: 0.5, words: {} };
  const text = "Call 0917 482 6153. Ana Cruz has HIV. She owes us money.";
  const found = await findPrivate(`password: sunflower\n${text}`, embed, always);
  assert.deepEqual(seen, ["Call [PHONE_1].", "[CUSTOMER_1] has HIV.", "She owes us money."]); // nothing is left of line 1
  assert.deepEqual(found.map((f) => f.type), ["key", "phone", "customer", "private", "private", "private"]);
  assert.equal(found.at(-2).text, "Ana Cruz has HIV.");
  assert.equal(mask("Ana Cruz has HIV.", found).safe, "[PRIVATE_1]");
});

test("plain clues catch what MiniLM misses, but only next to a person, a delivery or a secret", async () => {
  const never = { threshold: 0.5, bias: -9, weights: [0], words: {} }; // a model that never guesses, so only the clues can
  const held = async (text) => (await findPrivate(text, async (all) => all.map(() => [0]), never)).length > 0;
  for (const text of ["Jules starts chemo on Friday.", "How do I tell Nora that she is on the layoff list?", "It is her first week home after a suicide attempt.", "His HIV test came back.", "My boss was diagnosed with cancer, and he is scared.",
    "Mail the card to 18 Tulip Row, Unit 9.", "Explain the drop. Unpublished figures.", "Ben was suspended for a week.", "I've been diagnosed with ADHD.", "It is not announced yet."]) assert.ok(await held(text), text);
  for (const text of ["What is chemotherapy?", "Explain how HIV is treated.", "How is cancer diagnosed?", "The clinic is opening a dialysis center on Friday.",
    "Write a poster for cancer awareness month.", "Our store is at 12 Mabini Street, come visit!", "Is the 2024 report public?", "What does a final warning letter look like?", "When can a worker be fired?", "Can I read more about cancer?"]) assert.ok(!(await held(text)), text);
});

test("the words it knows move the score, and labels and odd words do not", () => {
  const head = { threshold: 0.5, bias: 0, weights: [0], words: { salary: 2, how: -2, "#": 1 } };
  const points = (text) => score([0], text, head).toFixed(2);
  assert.deepEqual(wordsOf("How is [EMAIL_1]? How, 12 or 30"), ["how", "is", "#", "or"]);
  assert.deepEqual(wordsOf("..."), []);
  assert.equal(points("His Salary"), "0.88");
  assert.equal(points("how"), "0.12");
  assert.equal(points("constructor [SALARY_1]"), "0.50");
});

test("without the small model, the rules and the clues still work", () => {
  assert.deepEqual(findWithoutModel("Tell Ana Cruz that Jules starts chemo on Friday.").map((f) => f.type), ["customer", "private"]);
});

test("a key that runs over two sentences is hidden in both", () => {
  const text = 'My password: "Blue lantern. Rina has surgery9" thanks';
  const shown = splitSentences(text).map((sentence) => withoutKeys(sentence, findByRules(text))).join(" ");
  assert.ok(!/lantern|surgery9/.test(shown), shown);
});

test("a card after another number, a long password in plain words, and one with a bracket are caught", () => {
  const safe = (text) => mask(text, findByRules(text)).safe;
  assert.ok(!safe("Refund order 3344 4539 1488 0343 6467 today").includes("6467"));
  assert.equal(safe("The wifi password is mulberry violet lantern copper river stone window."), "The wifi [KEY_1].");
  assert.equal(safe("password=trustno(onehere"), "[KEY_1]");
  assert.equal(safe("My password is: hunter2pass"), "My [KEY_1]");
  assert.equal(safe("ito password ng portal namin Mangga2031! ayaw gumana"), "ito password ng portal namin [KEY_1] ayaw gumana");
  assert.equal(safe("wifi pass sa lobby is Kape#2031"), "wifi pass sa lobby is [KEY_1]");
  assert.equal(safe("root / Sunny@4417 is the login for the test box"), "root / [KEY_1] is the login for the test box");
  for (const fine of ["Reset the password for ticket JIRA-1234 on Windows11", "The login page is https://a.example.com/x?id=1234&b=2", "password rules: 8 letters, 1 number, 1 symbol like !"])
    assert.equal(safe(fine), fine);
  assert.equal(safe("The password is mulberry, violet, lantern."), "The [KEY_1].");
  assert.equal(safe("The password is mulberry violet-lantern 7 stone."), "The [KEY_1].");
});

test("a key is counted once, and so is a name inside it", () => {
  const kinds = (text) => withoutRepeats(text, findByRules(text)).map((f) => f.type);
  assert.deepEqual(kinds("my api key: " + "sk-" + "test1234567890abcd"), ["key"]);
  assert.deepEqual(kinds("postgres://lea:Violet99@db.northpine.test/x"), ["key"]);
  assert.deepEqual(kinds("password: hunter2pass for ana.cruz@northpine.test"), ["key", "email"]);
  const partly = [{ type: "key", text: "password: Ana" }, { type: "customer", text: "Ana Cruz" }];
  assert.equal(withoutRepeats("password: Ana Cruz", partly).length, 2); // only partly inside a key, so it still counts
});

test("private data split by a line break, or copied from Word, Excel or a file name, is found", () => {
  const safe = (text) => mask(text, findByRules(text)).safe;
  assert.equal(safe("Remind Ana\nCruz and Ana_Cruz_contract.docx"), "Remind [CUSTOMER_1] and [CUSTOMER_2]_contract.docx");
  assert.equal(safe("Call 0917\n284 9931 today"), "Call [PHONE_1] today");
  assert.equal(safe(tidy("Call 0917\u2011284\u20119931 today")), "Call [PHONE_1] today");
  assert.equal(safe("Charge 4539\t1488\t0343\t6467 now"), "Charge [ID_1] now");
  assert.equal(safe("key " + "sk-" + "test-Ab12Cd34Ef56\nGh78Ij90Kl12\nthanks everyone"), "key [KEY_1]\nthanks everyone");
  assert.equal(safe("wifi password - Sunflower99"), "wifi [KEY_1]");
  assert.equal(safe("Forgot password - what now?"), "Forgot password - what now?");
  assert.equal(safe("sk-" + "abcdefghijkl1234\n> mnop5678qrst."), "[KEY_1].");
  for (const fine of [
    "3000\t3500\t4000\t7000", "0900\n1000\n100 seats", "+1200\n3400\n5600", "Reset the password\n- 2024-01-15 meeting notes",
    "All tests pass on Node20.x!", "Boarding pass for PR#2134-A", "compute 10 \u2212 3",
  ]) assert.equal(safe(tidy(fine)), fine);
});

test("a password with an @ is found at the end of a sentence, and an email address is not a password", () => {
  const types = (text) => findByRules(text).map((f) => f.type);
  assert.deepEqual(types("Here is the login, user hr_admin, pass Mangga@7731. Why does it fail?"), ["key"]);
  assert.ok(!types("My login is ana.reyes2@northpine.test today").includes("key"));
  assert.deepEqual(types("After login the app crashes on react@18."), []);
});

test("the request stays in the safe copy, and only the private rest is hidden", async () => {
  // A fake model: only these words make a sentence private.
  const head = { weights: [1], bias: 0, threshold: 0.5, words: {} };
  const embed = async (sentences) => sentences.map((s) => [/Maria|Cebu|fired|Enero/.test(s) ? 3 : /almost/.test(s) ? -0.4 : -3]);
  const copy = async (text) => mask(text, await findPrivate(text, embed, head)).safe;
  assert.equal(await copy("Write a payment reminder to Maria Santos for her balance of 15,000."), "Write a payment reminder [PRIVATE_1]");
  assert.equal(await copy("We move 60 jobs to Cebu, can you put this in a table?"), "[PRIVATE_1] can you put this in a table?");
  assert.equal(await copy("Write a letter for a fired worker to Maria."), "Write a letter [PRIVATE_1]");
  assert.equal(await copy("Maria leaves, paano ko ipapaliwanag na aalis siya sa Enero?"), "[PRIVATE_1]"); // the end says something private too
  // The lower bar only works once something else stopped the message.
  assert.equal(await copy("This is almost private."), "This is almost private.");
  assert.equal(await copy("Maria leaves. This is almost private."), "[PRIVATE_1] [PRIVATE_2]");
  assert.equal(await copy("Maria leaves. Can you almost finish this?"), "[PRIVATE_1] Can you almost finish this?");
});

test("names and codenames in small letters never stay in the request", async () => {
  const head = { weights: [1], bias: 0, threshold: 0.5, words: {} };
  const copy = async (text) => mask(text, await findPrivate(text, async (all) => all.map(() => [3]), head)).safe;
  assert.equal(await copy("Draft a project kestrel update for the board on our unannounced acquisition."), "[PRIVATE_1]");
  assert.equal(await copy("Write a mira solven report for HR about her time off."), "[PRIVATE_1]");
  assert.equal(await copy("Ben is leaving, can you help ben write this?"), "[PRIVATE_1]");
  assert.equal(await copy("Write a short email to Ben about his pay."), "Write a short email [PRIVATE_1]");
});

test("a name that is not on the customer list is hidden in a record or beside a contact", async () => {
  const never = { weights: [0], bias: -9, threshold: 0.5, words: {} };
  const copy = async (text) => mask(text, await findPrivate(text, async (all) => all.map(() => [0]), never)).safe;
  assert.equal(await copy("Patient: Mira Solven\nDiagnosis: type 2 diabetes\nSummarize the visit for Mira Solven."), "Patient: [PRIVATE_1]\nDiagnosis: type 2 diabetes\nSummarize the visit for [PRIVATE_1].");
  assert.equal(await copy("Write a payment reminder to Mira Solven at mira@firm.test."), "Write a payment reminder to [PRIVATE_1] at [EMAIL_1].");
  assert.equal(await copy("Mira Solven <mira@firm.test> | balance due: PHP 8250."), "[PRIVATE_1] <[EMAIL_1]> | balance due: PHP 8250.");
  assert.equal(await copy("Write to Ana Cruz at ana@firm.test."), "Write to [CUSTOMER_1] at [EMAIL_1]."); // on the list, so it stays a customer
  for (const fine of ["Patient: \nDiagnosis: \nDoctor:", "Patient: John Doe\nDiagnosis: [enter]", "Textbook case\nPatient: Mr. Lee\nDiagnosis: asthma", "Employee: Ben Lim\nTeam: Sales", "Name: Adobo\nServes: 4", "What is type 2 diabetes?"]) assert.equal(await copy(fine), fine);
  assert.equal(await copy("Call Mira Solven at 0917 482 6153."), "Call [PRIVATE_1] at [PHONE_1].");
  for (const word of ["Call", "Email:", "Contact", "Support:"]) assert.equal(await copy(`${word} 0917 482 6153.`), `${word} [PHONE_1].`);
  assert.match(await copy("gsk_" + "Fake0Example1".repeat(4)), /^\[KEY_1\]$/);
});

test("the word sample does not clear a real-looking contact", async () => {
  const head = { weights: [1], bias: 0, threshold: 0.5, words: {} };
  const embed = async (sentences) => sentences.map((s) => [/sample/i.test(s) ? -3 : 3]);
  const kinds = async (text) => (await findPrivate(text, embed, head)).map((f) => f.type);
  assert.ok((await kinds("Sample data: our customer Mira Solven, mira.solven@firm.test, owes 800 pesos.")).includes("private"));
  assert.deepEqual(await kinds("Sample data: a customer owes 800 pesos."), []);
});

test("the name-finder finds names in English, Taglish and pasted records, and leaves our labels alone", async () => {
  const { findNames } = await import("../checker/names.mjs");
  const texts = async (text) => (await findNames(text)).map((f) => f.text);
  assert.deepEqual(await texts("Rina is out for dialysis every Thursday."), ["Rina"]);
  assert.deepEqual(await texts("Si Jhun Villanueva ay may utang pa na 5,000 sa coop."), ["Jhun Villanueva"]);
  assert.ok((await texts("Tenant file\ntenant name: Gareth Pemberton\nnote: asking for an extension")).includes("Gareth Pemberton"));
  assert.ok(!(await texts("Nov 10 - second report, witness Corazon Uy")).includes("Corazon")); // never a first name without its surname
  assert.deepEqual(await texts("Write a slogan for our new coffee cups."), []);
  assert.deepEqual(await texts("[PERSON_1] is out for dialysis every Thursday."), []);
  assert.ok((await texts(`${"The weekly plan is ready and the team is fine. ".repeat(40)}Rina is out for dialysis.`)).includes("Rina")); // far into a long message
});

test("hiding only the names is offered for a person, never for a company secret or a missed name", () => {
  const rina = [{ type: "person", text: "Rina" }];
  assert.ok(namesAreEnough("Rina is out for dialysis every Thursday.", rina));
  assert.ok(namesAreEnough("She has not told her team yet.", rina));
  assert.ok(!namesAreEnough("Rina says we lay off 40 people on Monday.", rina));
  assert.ok(!namesAreEnough("Rina told us the database is open to anyone.", rina));
  assert.ok(!namesAreEnough("Rina and her cousin Teodoro both owe money.", rina));
  assert.ok(!namesAreEnough("I was diagnosed with diabetes.", rina));
  assert.ok(!namesAreEnough("Rina is out for dialysis.", []));
});

test("the rules from our research hold for the whole checker", async () => {
  const { embed } = await import("../checker/embed.mjs");
  const head = JSON.parse(readFileSync(new URL("../static/addon/head.json", import.meta.url)));
  for (const { rule, private: priv, fine } of JSON.parse(readFileSync(new URL("../checker/research.json", import.meta.url)))) {
    for (const text of priv) assert.ok((await findPrivate(text, embed, head)).length, `${rule}. Missed: ${text}`);
    for (const text of fine) assert.equal((await findPrivate(text, embed, head)).length, 0, `${rule}. Stopped: ${text}`);
  }
});

test("a record counts as a whole, and study wording never hides someone real", async () => {
  const { embed } = await import("../checker/embed.mjs");
  const head = JSON.parse(readFileSync(new URL("../static/addon/head.json", import.meta.url)));
  const stopped = async (text) => (await findPrivate(text, embed, head)).length > 0;
  assert.ok(await stopped("Student: Lena Kraus\nAttendance: 41%\nCounsellor note: self harm concerns\nDraft an email to her teachers"));
  assert.ok(!(await stopped("Warning letter template\nEmployee name: ______\nDate of incident: ______\nMake the tone neutral")));
  assert.ok(await stopped("Seating for the bereavement group\n- Hannah Pryce\n- Umar Sheikh\n- Jin Park"));
  assert.ok(!(await stopped("Our textbook uses an employee called Sandra whose hours are cut after she complains. Explain constructive dismissal.")));
  assert.ok(await stopped("For my exam I need an example. My patient has hepatitis B and she has not told her husband."));
});

test("one study or news word never switches the check off for a real person", async () => {
  const { embed } = await import("../checker/embed.mjs");
  const head = JSON.parse(readFileSync(new URL("../static/addon/head.json", import.meta.url)));
  for (const text of [
    "I read it in the newspaper today. Maria Santos on my floor has HIV and told nobody.",
    "Homework for the team. Maria Santos was diagnosed with HIV last week.",
    "Anselm Ridley, 68, has COPD and heart failure. Help with my care plan homework.",
    "Use this as an example. Pedro is on probation for stealing from the till.",
    "Maria Santos has depression and misses work, next review date: ____",
    "She has asthma and cannot do the exercise, tell the coach.",
    "Add to the HR workbook that Rina has HIV.",
  ]) assert.ok((await findPrivate(text, embed, head)).length, `Missed: ${text}`);
});
