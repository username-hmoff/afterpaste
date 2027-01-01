// AfterPaste. Added to a chat page with one script line. It holds each message until it is checked.
import { findPrivate, findWithoutModel, withoutKeys } from "./checker.js";
import { mask, onlyLabels, restore, tidy, withoutRepeats } from "./rules.js";
import { namesAreEnough } from "./names.js";
import { site } from "./site.js";

const NAMES = {
  key: "Key or password",
  email: "Email address",
  phone: "Phone number",
  id: "Card or ID number",
  customer: "Customer",
  project: "Project codename",
  private: "Possibly private, a guess",
  // Only from the name-finder. These are hidden in the safe copy and never go in a case.
  person: "Name",
  address: "Address or place",
  username: "Username",
  birthday: "Date of birth",
};
const STAFF_CODE = "S-104 (sample)";
const NOT_SENT = "not sent. Security was not told.";
const LONGEST_WAIT = 3000; // milliseconds to wait for the small model to load

// A shadow root keeps the chat page's styles out of our panel.
const root = document.body.appendChild(document.createElement("div")).attachShadow({ mode: "open" });
const $ = (id) => root.getElementById(id);
const say = (text) => {
  $("status").textContent = `AfterPaste: ${text}`;
  $("status").toggleAttribute("data-trouble", /failed|not ready|did not load/.test(text)); // the words already say it, this adds a color
};

let busy = false; // true from the moment a message is held until it is sent or edited
let releasing = false; // true only while we hand a message back to the chat
let held; // { text, findings, extras, labels, kept, onlyNames, changed } of the held message
let names = {}; // label -> real value for the last safe copy. shortcut: only the last message, add ids when replies can overlap

// Runs before the chat's own code, so the chat never sees a message that is still being checked.
document.addEventListener(
  "submit",
  async (event) => {
    if (event.target !== site.form || releasing) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (busy) return;
    busy = true;
    site.box.readOnly = true;
    const typed = site.box.value;
    const text = tidy(typed);
    try {
      const findings = await check(text);
      const extras = findings.length ? await namesIn(text) : [];
      await new Promise((done) => setTimeout(done)); // the browser ignores a new submit while the first one is still being handled
      if (findings.length) warn(text, findings, extras);
      else release(typed);
    } catch (error) {
      console.error(error);
      say("the check failed, so nothing was sent. Please try again.");
      letGo();
    }
  },
  true,
);

const panelReady = fetch(new URL("panel.html", import.meta.url))
  .then((r) => r.text())
  .then((html) => {
    root.innerHTML = html;
    root.querySelector("link").href = new URL("addon.css", import.meta.url);
    connectButtons();
  });

const model = Promise.all([
  import("./minilm.js"),
  fetch(new URL("head.json", import.meta.url)).then((r) => r.json()),
]);
Promise.all([model, panelReady]).then(
  () => say("ready. Messages are checked in this browser."),
  (error) => {
    console.error(error);
    panelReady.then(() => say("the small model did not load. Only the simpler rules are checking."));
  },
);

// The name-finder loads after MiniLM, so the page is ready as early as before. Without it, the safe copy works as it did.
const nameModel = model.then(() => import("./name-model.js"));
nameModel.catch((error) => console.error("The name-finder did not load, so the safe copy can keep more names.", error));
async function namesIn(text) {
  const late = new Promise((done) => setTimeout(done, LONGEST_WAIT));
  const loaded = await Promise.race([nameModel.catch(() => null), late]);
  return (await loaded?.findNames(text).catch(() => null)) ?? [];
}

// Rules plus MiniLM. If MiniLM fails or takes too long to load, the rules still run.
// The time limit is only for loading. Once loaded, a long message is always checked to the end.
async function check(text) {
  await panelReady;
  say("checking...");
  const late = new Promise((done) => setTimeout(done, LONGEST_WAIT));
  const loaded = await Promise.race([model.catch(() => null), late]);
  const findings = loaded && (await findPrivate(text, loaded[0].embed, loaded[1]).catch(() => null));
  say(findings ? "ready. Messages are checked in this browser." : "the small model was not ready. Only the simpler rules checked this message.");
  return findings ?? findWithoutModel(text);
}

function release(text, labels = {}) {
  names = labels;
  if ($("dialog").open) $("dialog").close();
  site.box.value = text;
  releasing = true;
  site.form.requestSubmit();
  releasing = false;
  letGo();
}

function letGo() {
  busy = false;
  held = undefined;
  site.box.readOnly = false;
  site.box.focus();
}

let opener; // the button that led to the next screen, so "Go back" returns to it
function show(id) {
  if (id !== "warning") opener = $("dialog").getRootNode().activeElement;
  $("dialog").setAttribute("aria-labelledby", `${id}-title`);
  for (const step of ["warning", "company", "tell"]) $(step).hidden = step !== id;
  $(`${id}-title`).focus();
}

function goBack() {
  show("warning");
  opener?.focus();
}

// `labels` are the ones already in a safe copy that the person changed and that was checked again.
function warn(text, findings, extras, { labels = {}, keptTexts = [], onlyNames = false, changed = false } = {}) {
  // A sentence that is there twice gets one tick box for both.
  findings = findings.filter((f, i) => f.type !== "private" || findings.findIndex((g) => g.type === "private" && g.text === f.text) === i);
  const guesses = findings.filter((f) => f.type === "private");
  const exact = withoutRepeats(text, findings).filter((f) => f.type !== "private");
  labels = Object.fromEntries(Object.entries(labels).filter(([label]) => text.includes(label)));
  held = { text, findings, exact, extras, labels, kept: new Set(guesses.filter((f) => keptTexts.includes(f.text))), onlyNames, changed };
  $("only-names").checked = onlyNames;
  $("only-names-row").hidden = !guesses.some((f) => namesAreEnough(f.text, extras));
  $("guessed").hidden = !guesses.length;
  $("guesses").replaceChildren(...guesses.map(guessItem));
  // A screen reader reads the heading first, so this makes it read what was found too.
  $("warning-title").setAttribute("aria-describedby", `intro found${guesses.length ? " guess-title guesses" : ""}`);
  $("send-all").textContent = changed ? "Send my version as it is" : "Send everything";
  $("not-private").hidden = findings.some((f) => f.type === "key");
  fillSafeCopy();
  if (!$("dialog").open) $("dialog").showModal();
  show("warning");
}

// "Customer Ana Cruz becomes [CUSTOMER_1]", so each label in the safe copy is easy to match.
const labelOf = ({ text }, labels) => Object.entries(labels).find(([, real]) => real.toLowerCase() === text.toLowerCase())?.[0];
function exactItem({ type, text }, label) {
  const li = document.createElement("li");
  const part = (tag, words) => Object.assign(document.createElement(tag), { textContent: words });
  // Someone may be sharing their screen, so a key is not shown whole.
  const shown = type === "key" ? `${text.slice(0, Math.min(14, text.length / 2))}...` : withoutKeys(text, held.findings);
  const becomes = part("em", label ? "" : "left out");
  if (label) becomes.append(Object.assign(part("i", "becomes "), { className: "heard" }), part("code", label)); // the column title says it on screen
  li.append(part("b", `${NAMES[type]} `), part("span", shown), " ", becomes);
  return li;
}

// Guesses get a tick box, because the model can be wrong about a sentence the message needs.
function guessItem(finding) {
  const li = document.createElement("li");
  const label = li.appendChild(document.createElement("label"));
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = held.kept.has(finding);
  box.addEventListener("change", () => {
    held.kept[box.checked ? "add" : "delete"](finding);
    fillSafeCopy();
  });
  label.append(box, withoutKeys(finding.text, held.findings));
  return li;
}

// The sentences where only the names are hidden, because the person chose that
const namesOnly = (f) => held.onlyNames && f.type === "private" && !held.kept.has(f) && namesAreEnough(f.text, held.extras);
// A sentence the person ticked is sent as it is, with its names.
const hiddenNow = () => [
  ...held.findings.filter((f) => !held.kept.has(f) && !namesOnly(f)),
  ...held.extras.filter((e) => ![...held.kept].some((f) => f.text.includes(e.text))),
];

function safeCopy() {
  const { safe, names: labels } = mask(held.text, hiddenNow());
  return { safe, labels: { ...labels, ...held.labels } }; // newest first, because it can hold an older label
}
const plain = (text) => text.replace(/\[[A-Z]+_\d+\]/g, "[]");
// The ticked sentences that are still in the box. A label can have another number there, so numbers don't count.
function stillKept() {
  if (!wasEdited()) return [...held.kept]; // an edited copy is checked again before it is sent, this one is not
  return [...held.kept].filter((f) => plain($("safe").value).includes(plain(mask(f.text, hiddenNow()).safe)));
}
const wasEdited = () => $("safe").value !== safeCopy().safe;

function fillSafeCopy() {
  $("safe").value = safeCopy().safe;
  const { labels } = safeCopy();
  const shown = [...held.exact, ...withoutRepeats(held.text, held.extras).filter((e) => labelOf(e, labels) && !held.findings.some((f) => f.text.toLowerCase() === e.text.toLowerCase()))];
  $("found").replaceChildren(...shown.map((f) => exactItem(f, labelOf(f, labels)))); // ticking a sentence can change a label
  $("found").hidden = !shown.length;
  $("intro").textContent = (held.changed ? "We checked your change and found something. " : "") + (shown.length ? "Found in your message" : "");
  $("intro").hidden = !$("intro").textContent;
  $("gets").hidden = !shown.length;
  updateButtons();
}

function updateButtons() {
  const nothingLeft = onlyLabels($("safe").value);
  const edited = wasEdited();
  const label = $("safe").value.match(/\[[A-Z]+_\d+\]/)?.[0];
  const words = $("safe").value.replace(/\[[A-Z]+_\d+\]/g, "").match(/\p{L}+/gu)?.length ?? 0;
  // A sum can't be done without its numbers, and putting them back later does not help.
  const hidden = hiddenNow().filter((f) => f.type === "private");
  const needsNumbers = /\b(?:calculate|compute|find|solve|total|sum|average|how (?:much|many)|magkano|ilan|kwentahin)\b/i.test(held.text) && hidden.some((f) => /\d/.test(f.text));
  const help = needsNumbers && !edited
    ? "The numbers are hidden too, so the AI can't work this out. Ask it for the formula instead, or use the company AI."
    : nothingLeft || (words < 6 && $("safe").value.includes("[PRIVATE_"))
    ? `${nothingLeft ? "Only labels are left" : "This may be too little for the AI"}. Write it again without the private details, or use the company AI.`
    : stillKept().length
    ? "You kept a sentence we were not sure about, so security will be told. You see what they get first."
    : held.findings.some(namesOnly)
    ? "Only the names are hidden. Read the rest: could someone still tell who it is, or learn a secret?"
    : `Read it first, because AfterPaste can miss things.${label ? " The reply shows the real words." : ""}`;
  if ($("safe-help").textContent !== help) $("safe-help").textContent = help; // a screen reader says every change
  for (const box of $("guessed").querySelectorAll("input")) box.disabled = edited; // ticking would undo what they wrote
  $("send-safe").setAttribute("aria-disabled", nothingLeft); // still reachable by keyboard, but it does nothing
  $("send-safe").textContent = stillKept().length ? "Send this and tell security" : edited ? "Send my version" : "Send without them";
}

// A safe copy the person changed is checked again, because they may have typed something private.
async function sendSafeCopy() {
  if (onlyLabels($("safe").value)) return $("safe").focus();
  const { labels } = safeCopy();
  const text = tidy($("safe").value);
  const kept = stillKept();
  const agreed = held.findings.filter(namesOnly).map((f) => plain(mask(f.text, hiddenNow()).safe)); // what the person chose to send without its names
  if (wasEdited()) {
    $("dialog").inert = true;
    const [findings, extras] = await check(text).then(async (f) => [f, await namesIn(text)]).finally(() => ($("dialog").inert = false));
    if (!$("dialog").open) return letGo(), say(NOT_SENT); // Escape while we were checking means: do not send
    const keptTexts = kept.map((f) => f.text);
    const fine = (f) => keptTexts.includes(f.text) || agreed.some((sentence) => sentence.includes(plain(f.text)));
    // With only the names hidden, a name they typed back in would say who it is.
    if (agreed.length) findings.push(...extras.filter((e) => e.type === "person" && ![...keptTexts, ...findings.map((f) => f.text)].some((t) => t.includes(e.text))).map((e) => ({ type: "private", text: e.text })));
    if (!findings.every(fine)) return warn(text, findings, extras, { labels, keptTexts, onlyNames: held.onlyNames, changed: true });
  }
  if (kept.length) tell(kept, true, () => release(text, labels), 'You kept a sentence marked "Maybe private"');
  else release(text, labels);
}

// What the tool's own terms say, so the person can decide too. Loaded with the page, before there is any message.
const terms = fetch(`/api/terms?tool=${encodeURIComponent(site.tool)}`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));

async function showTerms(account) {
  $("terms").replaceChildren("Looking up this tool's terms...");
  const found = (await terms)[account];
  if ($("tell").querySelector("[name=account]:checked")?.value !== account) return; // they picked again while we waited
  const training = found && found.status !== "not confirmed" && found.quotes.find((q) => q.topic === "Training" && q.quote);
  if (!training) return $("terms").replaceChildren("We could not confirm this tool's terms, so treat them as unknown.");
  const link = document.createElement("a");
  Object.assign(link, { href: training.url, target: "_blank", rel: "noopener noreferrer", className: "plain", textContent: "Open the page" });
  $("terms").replaceChildren(`${found.terms_of}'s terms say: "${training.quote}" (${site.tool} is a sample, so it uses these.) `, link);
}

let telling; // { newCase, send } while the person looks at what security will get

function tell(findings, saysNotPrivate, send, answer = "This is not private") {
  $("tell").reset();
  $("tell-error").textContent = "";
  $("terms").replaceChildren("Pick an account to see what this tool's terms say.");
  const different = withoutRepeats(held.text, findings);
  const kinds = [...new Set(different.map((f) => f.type))];
  // Only these leave the browser. The found text and the message stay here.
  $("kind").hidden = saysNotPrivate || !kinds.includes("private"); // only a guess needs an answer
  telling = { newCase: { tool: site.tool, kinds, count: different.length, says_not_private: saysNotPrivate }, send, answer };
  $("next-dispute").hidden = !saysNotPrivate;
  $("next-usual").hidden = saysNotPrivate;
  $("next-key").hidden = !kinds.includes("key");
  showDetails();
  show("tell");
}

// Drawn again after every answer, so it always matches what will be sent.
function showDetails() {
  const { tool, kinds, count, says_not_private: saysNotPrivate } = telling.newCase;
  const answer = (name) => $("tell").querySelector(`[name=${name}]:checked`);
  const declared = answer("declared")?.value && answer("declared").parentElement.textContent.trim();
  const rows = {
    "AI tool": tool,
    Account: answer("account")?.value ?? "Pick one above",
    "Kind of data": kinds.map((k) => NAMES[k]).join(", ") + (declared ? `. You said: ${declared}` : ""),
    "Items found": count,
    Time: new Date().toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" }),
    "Your staff code": STAFF_CODE,
    ...(saysNotPrivate && { "Your answer": telling.answer }),
  };
  $("details").replaceChildren(
    ...Object.entries(rows).flatMap(([name, value]) => {
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = name;
      dd.textContent = value;
      return [dt, dd];
    }),
  );
}

// The case is saved first. If that fails, the message is not sent, because we promised to tell security.
async function sendAndTell(event) {
  event.preventDefault();
  const { newCase, send } = telling;
  const answers = new FormData($("tell"));
  const account = answers.get("account");
  const declared = answers.get("declared") || null;
  $("dialog").inert = true; // no other button until we know the case is saved, and the message stays held
  $("dialog").closedBy = "none"; // Escape waits too, so there is no case about a message that was not sent
  try {
    const response = await fetch("/api/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newCase, account, declared }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const { id } = await response.json();
    if (!$("dialog").open) { // Escape while the case was being saved means: do not send
      letGo();
      return say(`not sent. Security already got case ${id}, so tell them you did not send it.`);
    }
    send();
    const next = newCase.kinds.includes("key") ? "Change that key or password now."
      : newCase.says_not_private ? "They will check if AfterPaste was wrong."
      : "They may talk to you about it.";
    say(`sent. Security got case ${id}, not your message. ${next}`);
  } catch (error) {
    console.error(error);
    $("tell-error").textContent = "We could not confirm that security was told, so nothing was sent. Please try again.";
    if (!$("dialog").open) $("dialog").showModal(); // pressing Escape twice can close it while we wait
  } finally {
    $("dialog").inert = false;
    $("dialog").closedBy = "closerequest";
    if ($("dialog").open) $("tell").querySelector("[type=submit]").focus();
  }
}

function connectButtons() {
  $("open-company").href = site.approvedTool;
  // The approved tool should be the easy way, so the message is copied for it. Keys and passwords are left out even there.
  $("approved").addEventListener("click", async () => {
    const keys = held.findings.filter((f) => f.type === "key");
    const names = Object.entries(held.labels).filter(([label]) => !label.startsWith("[KEY"));
    $("copy").value = restore(mask(held.text, keys).safe, Object.fromEntries(names));
    $("copied").textContent = "";
    show("company");
    const without = keys.length ? " The key or password is left out." : "";
    try {
      await navigator.clipboard.writeText($("copy").value);
      $("copied").textContent = `Your message is copied.${without} Open the company AI and paste it there.`;
    } catch {
      $("copied").textContent = `Copy this text, then paste it into the company AI.${without}`;
      $("copy").select();
    }
  });
  $("company-back").addEventListener("click", goBack);
  $("open-company").addEventListener("click", () => {
    $("dialog").close();
    letGo();
    say(NOT_SENT);
  });
  $("send-safe").addEventListener("click", sendSafeCopy);
  $("safe").addEventListener("input", updateButtons);
  $("only-names").addEventListener("change", () => {
    held.onlyNames = $("only-names").checked;
    fillSafeCopy();
  });
  const sendEverything = (saysNotPrivate) => {
    if (held.changed && wasEdited()) return sendSafeCopy(); // they changed it once more, so "as it is" means what is in the box now
    const { text, findings, labels } = held; // the message this person agreed to, never a later one
    tell(findings, saysNotPrivate, () => release(text, labels));
  };
  $("not-private").addEventListener("click", () => sendEverything(true));
  $("send-all").addEventListener("click", () => sendEverything(false));
  $("tell").addEventListener("submit", sendAndTell);
  // Enter on a choice would send the form at once. Only the button may send.
  $("tell").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.type === "radio") event.preventDefault();
  });
  $("tell").addEventListener("change", (event) => {
    showDetails();
    if (event.target.name === "account") showTerms(event.target.value);
  });
  $("back").addEventListener("click", goBack);
  $("edit").addEventListener("click", () => {
    const first = held.findings[0].text;
    $("dialog").close();
    letGo();
    say(NOT_SENT);
    const at = site.box.value.indexOf(first);
    if (at >= 0) site.box.setSelectionRange(at, at + first.length); // so it is easy to see what to change
  });
  // For the Escape key. The browser can report a close late, when the next message is already on screen, so check first.
  $("dialog").addEventListener("close", () => {
    if (!held || $("dialog").open) return;
    if ($("dialog").inert) return say("still working. Your message will not be sent.");
    letGo();
    say(NOT_SENT);
  });
}

// Puts the real names back into the reply. The chat page can read them there, so the real extension must use its own panel.
new MutationObserver((changes) => {
  for (const { addedNodes } of changes)
    for (const node of addedNodes) {
      if (!site.isReply(node)) continue;
      const parts = node.textContent.split(/(\[[A-Z]+_\d+\])/);
      if (!parts.some((part) => names[part])) continue;
      node.replaceChildren(...parts.map((part) => {
        if (!names[part]) return part;
        const real = document.createElement("u"); // underlined, so it is clear which words were put back
        real.textContent = restore(part, names);
        return real;
      }));
      const note = node.appendChild(document.createElement("span"));
      note.style.cssText = "display: block; font-weight: 600";
      note.textContent = "AfterPaste put the underlined words back on this page. The AI got labels in their place.";
    }
}).observe(site.chat, { childList: true });
