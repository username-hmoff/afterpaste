// AfterPaste. Added to a chat page with one script line. It holds each message until it is checked.
import { findPrivate } from "./checker.js";
import { findByRules, mask, restore } from "./rules.js";
import { site } from "./site.js";

const NAMES = {
  key: "Key or password",
  email: "Email address",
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
    const text = site.box.value;
    try {
      const findings = await check(text);
      if (findings.length) warn(text, findings);
      else release(text);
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
const updateSafeCopy = () => ($("safe").textContent = safeCopy().safe);

let afterTelling; // sends the message once the person has seen what security gets

function tell(findings, send) {
  afterTelling = send;
  $("tell").reset();
  const different = new Map(findings.map((f) => [`${f.type} ${f.text.toLowerCase()}`, f]));
  const rows = {
    "AI tool": site.tool,
    "Kind of data": [...new Set(findings.map((f) => NAMES[f.type]))].join(", "),
    "How many": different.size,
    Time: new Date().toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" }),
    "Your staff code": STAFF_CODE,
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
  show("tell");
}

function connectButtons() {
  $("approved").href = site.approvedTool;
  $("send-safe").addEventListener("click", () => {
    const { safe, names: labels } = safeCopy();
    if (held.kept.size) tell([...held.kept], () => release(safe, labels));
    else release(safe, labels);
  });
  const sendEverything = () => tell(held.findings, () => release(held.text));
  $("not-private").addEventListener("click", sendEverything);
  $("send-all").addEventListener("click", sendEverything);
  $("tell").addEventListener("submit", (event) => {
    event.preventDefault();
    afterTelling();
    say("sent. Saving the case is not built yet, so security was not told.");
  });
  $("back").addEventListener("click", () => show("warning"));
  $("edit").addEventListener("click", () => {
    $("dialog").close();
    letGo();
  });
  // For the Escape key. The browser can report a close late, when the next message is already on screen, so check first.
  $("dialog").addEventListener("close", () => {
    if (held && !$("dialog").open) letGo();
  });
}

// Puts the real names back into the reply. The chat page can read them there, so the real extension must use its own panel.
new MutationObserver((changes) => {
  for (const { addedNodes } of changes)
    for (const node of addedNodes) if (site.isReply(node)) node.textContent = restore(node.textContent, names);
}).observe(site.chat, { childList: true });
