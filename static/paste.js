// The paste page: check first, warn if needed, then send.
import { findPrivate } from "./checker.js";
import { findByRules, mask, restore } from "./rules.js";

const $ = (id) => document.getElementById(id);
const NAMES = {
  key: "Key or password",
  email: "Email address",
  customer: "Customer",
  project: "Project codename",
  private: "Possibly private (small model's guess)",
};

let pending; // { safe, names } while a warning is open

const model = Promise.all([import("./minilm.js"), fetch("head.json").then((r) => r.json())]);
model.then(
  () => ($("status").textContent = "Ready. Messages are checked in this browser."),
  (error) => {
    console.error(error);
    $("status").textContent = "The small model did not load. Only the exact rules are checking.";
  },
);

async function check(text) {
  const loaded = await model.catch(() => null);
  return loaded ? findPrivate(text, loaded[0].embed, loaded[1]) : findByRules(text);
}

function addMessage(who, text) {
  const p = document.createElement("p");
  p.className = "message";
  p.textContent = `${who}: ${text}`;
  $("chat").append(p);
}

function send(text, names = {}) {
  addMessage("Sent", text);
  addMessage("Scripted reply", restore(`Thanks, I got your message: "${text}"`, names));
  $("message").value = "";
  closeWarning();
}

function closeWarning() {
  pending = undefined;
  $("warning").hidden = true;
  $("form").hidden = false;
  $("message").focus();
}

function warn(text, findings) {
  pending = mask(text, findings);
  $("found").replaceChildren(
    ...findings.map(({ type, text: found }) => {
      const li = document.createElement("li");
      li.textContent = `${NAMES[type]}: ${found}`;
      return li;
    }),
  );
  $("safe").textContent = pending.safe;
  $("form").hidden = true;
  $("warning").hidden = false;
  $("warning").focus();
}

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = $("message").value;
  $("send").disabled = true;
  try {
    const findings = await check(text);
    if (findings.length) warn(text, findings);
    else send(text);
  } catch (error) {
    console.error(error);
    $("status").textContent = "The check failed, so nothing was sent. Please try again.";
  } finally {
    $("send").disabled = false;
  }
});
$("send-safe").addEventListener("click", () => send(pending.safe, pending.names));
$("edit").addEventListener("click", closeWarning);
