// Shows the cases. It never gets a message, because a case does not have one.
const KINDS = {
  // most serious first
  key: "Key or password",
  id: "Card or ID number",
  customer: "Customer",
  project: "Project codename",
  email: "Email address",
  phone: "Phone number",
  private: "Possibly private, a guess",
};
const $ = (id) => document.getElementById(id);
const when = (time) => new Date(time).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });

function add(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

function termsNote({ status, terms_of, read }) {
  if (status === "checking") return "Searching for the terms with Tavily...";
  if (status === "not confirmed") return `Not confirmed. We could not find the expected text in ${terms_of}'s terms, so the rank treats them as unknown.`;
  const source = status === "saved copy" ? "The search failed, so this is a saved copy from" : "Found with Tavily on";
  return `SampleChat is a sample, so these are ${terms_of}'s public terms. ${source} ${when(read)}. Sample: the sentences were picked in advance, not by a live AI model. Code checked that each one shown is on the page.`;
}

function draw(found) {
  const card = $("case").content.cloneNode(true);
  const q = (selector) => card.querySelector(selector);
  const kinds = Object.keys(KINDS).filter((k) => found.kinds.includes(k)).map((k) => KINDS[k]).join(", ");
  q(".case").dataset.id = found.id;
  q(".rank").textContent = found.rank;
  q(".rank").dataset.rank = found.rank;
  q(".title").textContent = `${found.closed ? "Closed: " : ""}${kinds} sent to ${found.tool}`;
  q(".meta").textContent = `Case ${found.id}, ${found.account.toLowerCase()} account, ${when(found.time)}`;
  if (found.closed) q(".case").classList.add("closed");
  q(".reason").textContent = found.reason;
  const facts = {
    "How many": found.count,
    Account: `${found.account} (self-declared)`,
    Time: when(found.time),
    "Staff code": found.staff,
    Message: "Never collected",
  };
  for (const [name, value] of Object.entries(facts)) {
    add(q(".facts"), "dt", name);
    add(q(".facts"), "dd", value);
  }
  q(".terms-note").textContent = termsNote(found.terms);
  for (const { topic, quote, url } of found.terms.quotes ?? []) {
    add(q(".quotes"), "dt", topic);
    const dd = add(q(".quotes"), "dd", quote ? `"${quote}" ` : "Not confirmed");
    if (quote) Object.assign(add(dd, "a", "Open the page"), { href: url, target: "_blank", rel: "noopener noreferrer" });
  }
  q(".who").textContent = found.who;
  if (found.changed) {
    q(".changed").hidden = false;
    q(".changed").textContent = `Changed by the analyst on ${when(found.changed)}. The suggested rank was ${found.suggested_rank}.`;
  }

  const form = q("form");
  form.rank.append(new Option(`As suggested (${found.suggested_rank})`, ""), ...["High", "Medium", "Low"].map((r) => new Option(r)));
  form.rank.value = found.analyst_rank ?? "";
  form.closed.checked = found.closed;
  for (const step of found.steps) addStep(form, step);
  form.addEventListener("input", () => {
    form.dataset.unsaved = "yes";
    form.querySelector(".saved").textContent = "Not saved yet";
  });
  form.querySelector(".add").addEventListener("click", () => addStep(form, { text: "", state: "To do" }).focus());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveChanges(form, found.id);
  });
  return card;
}

function addStep(form, { text, state }) {
  const step = $("step").content.cloneNode(true);
  const box = step.querySelector("textarea");
  box.value = text;
  step.querySelector("select").value = state;
  form.querySelector(".steps").append(step);
  return box;
}

async function saveChanges(form, id) {
  const steps = [...form.querySelectorAll(".steps li")]
    .map((li) => ({ text: li.querySelector("textarea").value.trim(), state: li.querySelector("select").value }))
    .filter((step) => step.text);
  const button = form.querySelector("[type=submit]");
  button.disabled = true;
  try {
    const response = await fetch(`/api/cases/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rank: form.rank.value || null, closed: form.closed.checked, steps }),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    delete form.dataset.unsaved;
    shown = undefined;
    await load();
    const saved = document.querySelector(`.case[data-id="${id}"] form`);
    saved.querySelector(".saved").textContent = "Saved";
    saved.querySelector("[type=submit]").focus(); // the case may have moved in the list
  } catch (error) {
    console.error(error);
    form.querySelector(".saved").textContent = "Not saved. Please try again.";
    button.disabled = false;
  }
}

const isEditing = () => document.querySelector("form[data-unsaved], textarea:focus, select:focus");
// Shows new cases and search results as they arrive, but never while someone is typing.
let timer;
function refreshIn(seconds) {
  clearTimeout(timer);
  timer = setTimeout(() => (isEditing() ? refreshIn(1) : load()), seconds * 1000);
}

let shown; // the last list drawn, so an unchanged one isn't drawn again
async function load() {
  try {
    const response = await fetch("/api/cases");
    if (!response.ok) throw new Error(`status ${response.status}`);
    const text = await response.text();
    const cases = JSON.parse(text);
    refreshIn(cases.some((c) => c.terms.status === "checking") ? 1 : 10);
    if (text === shown) return;
    shown = text;
    const open = new Set([...document.querySelectorAll(".case[open]")].map((c) => c.dataset.id));
    const unsaved = new Map([...document.querySelectorAll("form[data-unsaved]")].map((f) => f.closest(".case")).map((c) => [c.dataset.id, c]));
    $("cases").replaceChildren(...cases.map((c) => unsaved.get(String(c.id)) ?? draw(c)));
    const cards = [...document.querySelectorAll(".case")];
    for (const card of cards) card.open = open.has(card.dataset.id);
    if (!open.size && cards[0]) cards[0].open = true;
    const closed = cases.filter((c) => c.closed).length;
    $("status").textContent = `${cases.length - closed} open, ${closed} closed`;
  } catch (error) {
    console.error(error);
    $("status").textContent = "The cases could not be loaded. Is the server running?";
    shown = undefined;
    refreshIn(10);
  }
}
load();
