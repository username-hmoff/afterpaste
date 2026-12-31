// AfterPaste. Added to a chat page with one script line. It holds each message until it is checked.
import { findPrivate } from "./checker.js";
import { findByRules, mask, onlyLabels, restore, tidy } from "./rules.js";
import { site } from "./site.js";

const NAMES = {
  key: "Key or password",
  email: "Email address",
  phone: "Phone number",
  id: "Card or ID number",
  customer: "Customer",
  project: "Project codename",
  private: "Possibly private, a guess",
};
const STAFF_CODE = "S-104 (sample)";
const LONGEST_WAIT = 3000; // milliseconds to wait for the small model to load

// A shadow root keeps the chat page's styles out of our panel.
const root = document.body.appendChild(document.createElement("div")).attachShadow({ mode: "open" });
const $ = (id) => root.getElementById(id);
const say = (text) => ($("status").textContent = `AfterPaste: ${text}`);

let busy = false; // true from the moment a message is held until it is sent or edited
let releasing = false; // true only while we hand a message back to the chat
let held; // { text, findings, kept } of the held message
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
      if (findings.length) warn(text, findings);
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
    panelReady.then(() => say("the small model did not load. Only the exact rules are checking."));
  },
);

// Rules plus MiniLM. If MiniLM fails or takes too long to load, the rules still run.
// The time limit is only for loading. Once loaded, a long message is always checked to the end.
async function check(text) {
  await panelReady;
  say("checking...");
  const late = new Promise((done) => setTimeout(done, LONGEST_WAIT));
  const loaded = await Promise.race([model.catch(() => null), late]);
  const findings = loaded && (await findPrivate(text, loaded[0].embed, loaded[1]).catch(() => null));
  say(findings ? "ready. Messages are checked in this browser." : "the small model was not ready. Only the exact rules checked this message.");
  return findings ?? findByRules(text);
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

function show(id) {
  $("warning").hidden = id !== "warning";
  $("tell").hidden = id !== "tell";
  $(`${id}-title`).focus();
}

function warn(text, findings) {
  held = { text, findings, kept: new Set() };
  $("intro").textContent = findings.every((f) => f.type === "private")
    ? "This might be private. It is only a guess:"
    : "Your message has private information:";
  $("found").replaceChildren(...findings.map(listItem));
  $("not-private").hidden = findings.some((f) => f.type === "key");
  updateSafeCopy();
  $("dialog").showModal();
  show("warning");
}

// Guesses get a tick box, because the model can be wrong about a sentence the message needs.
function listItem(finding) {
  const li = document.createElement("li");
  li.textContent = `${NAMES[finding.type]}: ${finding.text}`;
  if (finding.type === "private") {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.ariaLabel = `This sentence is fine, keep it: ${finding.text}`;
    box.addEventListener("change", () => {
      held.kept[box.checked ? "add" : "delete"](finding);
      updateSafeCopy();
    });
    label.append(box, " This sentence is fine, keep it");
    li.append(document.createElement("br"), label);
  }
  return li;
}

const safeCopy = () => mask(held.text, held.findings.filter((f) => !held.kept.has(f)));

function updateSafeCopy() {
  const { safe } = safeCopy();
  const nothingLeft = onlyLabels(safe);
  $("safe").textContent = safe;
  for (const id of ["safe-title", "safe", "send-safe"]) $(id).hidden = nothingLeft;
  $("edit").classList.toggle("quiet", !nothingLeft); // with nothing left to send, editing is the main button
  $("send-safe").textContent = held.kept.size ? "Send this and tell security" : "Send without them";
}

let telling; // { newCase, send } while the person looks at what security will get

function tell(findings, saysNotPrivate, send) {
  $("tell").reset();
  $("tell-error").textContent = "";
  const different = new Map(findings.map((f) => [`${f.type} ${f.text.toLowerCase()}`, f]));
  const kinds = [...new Set(findings.map((f) => f.type))];
  // Only these leave the browser. The found text and the message stay here.
  $("kind").hidden = saysNotPrivate || !kinds.includes("private"); // only a guess needs an answer
  telling = { newCase: { tool: site.tool, kinds, count: different.size, says_not_private: saysNotPrivate }, send };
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
    ...(saysNotPrivate && { "Your answer": "This is not private" }),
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
  try {
    const response = await fetch("/api/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newCase, account, declared }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    send();
    say("sent. Security got the case, not your message.");
  } catch (error) {
    console.error(error);
    $("tell-error").textContent = "We could not confirm that security was told, so nothing was sent. Please try again.";
    if (!$("dialog").open) $("dialog").showModal(); // pressing Escape twice can close it while we wait
  } finally {
    $("dialog").inert = false;
  }
}

function connectButtons() {
  $("approved").href = site.approvedTool;
  // The company AI opens in a new tab. The message stays here, selected, so it can be copied.
  $("approved").addEventListener("click", () => {
    $("dialog").close();
    letGo();
    site.box.select();
    say("your message was not sent. It is selected, so you can copy it to the company AI.");
  });
  $("send-safe").addEventListener("click", () => {
    const { safe, names: labels } = safeCopy();
    if (held.kept.size) tell([...held.kept], true, () => release(safe, labels));
    else release(safe, labels);
  });
  const sendEverything = (saysNotPrivate) => {
    const { text, findings } = held; // the message this person agreed to, never a later one
    tell(findings, saysNotPrivate, () => release(text));
  };
  $("not-private").addEventListener("click", () => sendEverything(true));
  $("send-all").addEventListener("click", () => sendEverything(false));
  $("tell").addEventListener("submit", sendAndTell);
  $("tell").addEventListener("change", showDetails);
  $("back").addEventListener("click", () => show("warning"));
  $("edit").addEventListener("click", () => {
    const first = held.findings[0].text;
    $("dialog").close();
    letGo();
    const at = site.box.value.indexOf(first);
    if (at >= 0) site.box.setSelectionRange(at, at + first.length); // so it is easy to see what to change
  });
  // For the Escape key. The browser can report a close late, when the next message is already on screen, so check first.
  $("dialog").addEventListener("close", () => {
    if (held && !$("dialog").open && !$("dialog").inert) letGo();
  });
}

// Puts the real names back into the reply. The chat page can read them there, so the real extension must use its own panel.
new MutationObserver((changes) => {
  for (const { addedNodes } of changes)
    for (const node of addedNodes) {
      if (!site.isReply(node)) continue;
      const reply = restore(node.textContent, names);
      if (reply === node.textContent) continue;
      node.textContent = reply;
      const note = node.appendChild(document.createElement("span"));
      note.style.cssText = "display: block; font-weight: 600";
      note.textContent = "AfterPaste put the real details back on your screen. The chat only got labels.";
    }
}).observe(site.chat, { childList: true });
