// Shows the cases. It never gets a message, because a case does not have one.
const KINDS = {
  // most serious first
  key: "Key or password",
  health: "Health information",
  id: "Card or ID number",
  customer: "Customer data",
  staff: "Staff or pay information",
  legal: "Legal or contract information",
  plans: "Money or business plans",
  project: "Project codename",
  email: "Email address",
  phone: "Phone number",
  private: "Possibly private, a guess",
};
const QUESTIONS = { Training: "Used for training?", Storage: "How long is it kept?", Deletion: "What if it is deleted?" };
// How sure is kept apart from how serious.
const SURE = {
  "Exact match": "An exact rule found it.",
  "Employee's answer": "AfterPaste guessed it was private, and the employee said what kind it is. Nobody has confirmed it.",
  "Only a guess": "Only AfterPaste's guess. Nobody has confirmed it.",
  "Set by the analyst": "The analyst chose the kind of data. A found key, password, card or ID number keeps its steps.",
  Disputed: "The employee marked it as not private. Only you can confirm that.",
};
const $ = (id) => document.getElementById(id);
const when = (time) => new Date(time).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });

function add(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

function termsNote(tool, { status, terms_of, read, no_key, picked_by }) {
  if (status === "checking") return "Searching for the terms with Tavily...";
  const sample = `${tool} is a sample, so these are ${terms_of}'s public terms.`;
  if (no_key) return `${sample} This server has no Tavily key, so nothing was searched and the terms are unknown. The README says how to add one.`;
  if (!read) return `${sample} The search failed, so the terms are unknown.`;
  if (status === "not confirmed") return `${sample} Tavily searched on ${when(read)}, but not every expected sentence was on the pages. The terms may have changed or moved, so read them yourself.`;
  const source = status === "saved copy" ? "The search failed, so this is a saved copy from" : "Tavily found the pages on";
  const picker = picked_by === "Groq" ? "An AI model on Groq picked the sentences. What they mean is its reading, so open the page before you rely on it." : "Sample: the sentences were picked in advance, not by a live AI model.";
  return `${sample} ${source} ${when(read)}. ${picker} Code checked that each one is on a page Tavily returned.`;
}

// The short version of that note, so a sample is never taken for a checked quote.
function evidence({ status, read, picked_by }) {
  if (status === "checking") return "Searching";
  if (!read) return "Unknown";
  if (status !== "checked") return status === "saved copy" ? "Saved copy" : "Not confirmed";
  return picked_by === "Groq" ? "Picked by AI, found on the page" : "Sample, found on the page";
}

const opened = new Set(); // cases whose "More" part is open, so it stays open when the list is drawn again
const answers = new Map(); // Tavily's answer for each case, so it stays when the list is drawn again
// Tavily gets one fixed question about the tool, and nothing from the case.
async function askTavily({ tool, account }, answer) {
  answer.textContent = "Tavily is searching the help pages...";
  const response = await fetch(`/api/deleted-chats?${new URLSearchParams({ tool, account })}`).catch(() => ({ ok: false }));
  if (!response.ok) return (answer.textContent = "No answer. Read the tool's terms yourself.");
  const { lines, url } = await response.json();
  answer.replaceChildren();
  for (const line of lines) add(answer, "p", line);
  const note = add(answer, "p", "Tavily picked this from the page. Nobody has checked if it fits. ");
  Object.assign(add(note, "a", "Open the page"), { href: url, target: "_blank", rel: "noopener noreferrer" });
}

function draw(found) {
  const card = $("case").content.cloneNode(true);
  const q = (selector) => card.querySelector(selector);
  const { analyst_kind: chosen, declared } = found;
  const others = Object.keys(KINDS).filter((k) => found.kinds.includes(k) && k !== declared && !(declared && k === "private")).map((k) => KINDS[k]);
  const all = [...(declared ? [`${KINDS[declared]}, reported by the employee`] : []), ...others];
  const asFound = all.join(", ");
  // The title names the most serious kind only. The rest is under "More about the rank and this case".
  const worst = Object.keys(KINDS).find((k) => k === declared || found.kinds.includes(k));
  const title = KINDS[worst] + (all.length > 1 ? `, and ${all.length - 1} more` : "");
  q(".case").dataset.id = found.id;
  q(".rank").textContent = found.rank;
  q(".rank").dataset.rank = found.rank;
  const count = `${found.count} ${found.count === 1 ? "item" : "items"}`;
  q(".title").textContent = `${found.closed ? "Closed: " : ""}${chosen ? KINDS[chosen] : title}`;
  q(".disputed").hidden = !found.disputed;
  q(".meta").textContent = `Case ${found.id}, ${count}, ${found.tool}, ${found.account.toLowerCase()} account, ${when(found.time)}, staff code ${found.staff}${chosen ? `. Found as: ${title}` : ""}`;
  q(".reason").textContent = found.analyst_rank ? `The analyst set ${found.analyst_rank}. We suggested ${found.suggested_rank}: ${found.reason}` : found.reason;
  q(".sure").textContent = SURE[found.sure];
  const facts = {
    "Items found": found.count,
    "Kind of data": asFound,
    Account: `${found.account} (self-declared)`,
    Time: when(found.time),
    "Staff code": found.staff,
    Sending: "The employee pressed send. AfterPaste can't see if it arrived.",
    Message: "Never collected",
  };
  for (const [name, value] of Object.entries(facts)) {
    add(q(".facts"), "dt", name);
    add(q(".facts"), "dd", value);
  }
  const { terms_of } = found.terms; // not known yet while Tavily is searching
  q(".terms-title").textContent = terms_of ? `What ${terms_of}'s terms say (${found.tool} is a sample)` : "What the tool's terms say";
  q(".evidence").textContent = evidence(found.terms);
  q(".terms-note").textContent = termsNote(found.tool, found.terms);
  for (const { topic, quote, url } of found.terms.quotes ?? []) {
    add(q(".quotes"), "dt", QUESTIONS[topic]);
    const dd = add(q(".quotes"), "dd", quote ? `"${quote}" ` : "Not confirmed");
    if (quote) Object.assign(add(dd, "a", "Open the page"), { href: url, target: "_blank", rel: "noopener noreferrer" });
  }
  const answer = answers.get(found.id) ?? q(".answer");
  answers.set(found.id, answer);
  q(".answer").replaceWith(answer);
  q(".ask").addEventListener("click", () => askTavily(found, answer));
  q(".who").textContent = found.who;
  q(".more").open = opened.has(found.id);
  q(".more").addEventListener("toggle", (event) => opened[event.target.open ? "add" : "delete"](found.id));
  if (found.changed) {
    q(".changed").hidden = false;
    q(".changed").textContent = `Changed by the analyst on ${when(found.changed)}.`;
  }

  const form = q("form");
  form.rank.append(new Option(`As suggested (${found.suggested_rank})`, ""), ...["High", "Medium", "Low"].map((r) => new Option(r)));
  form.rank.value = found.analyst_rank ?? "";
  form.kind.append(new Option("As found", ""), ...Object.entries(KINDS).filter(([k]) => k !== "private").map(([k, name]) => new Option(name, k)));
  form.kind.value = form.dataset.kind = chosen ?? "";
  form.closed.checked = found.closed;
  for (const step of found.steps) addStep(form, step);
  form.addEventListener("input", () => {
    form.dataset.unsaved = "yes";
    document.querySelector(`#list button[data-id="${found.id}"] .unsaved`).hidden = false;
    const todo = [...form.querySelectorAll(".steps select")].filter((s) => s.value === "To do").length;
    form.querySelector(".saved").textContent = "Not saved yet." + (form.closed.checked && todo ? ` ${todo} ${todo === 1 ? "step is" : "steps are"} still "To do".` : "");
  });
  // Steps read as a plain list until the analyst wants to change them.
  const editSteps = () => {
    form.classList.add("editing");
    for (const box of form.querySelectorAll("textarea")) Object.assign(box, { readOnly: false, tabIndex: 0 });
  };
  form.querySelector(".edit").addEventListener("click", () => {
    editSteps();
    form.querySelector("textarea, .add").focus();
  });
  form.querySelector(".add").addEventListener("click", () => {
    const box = addStep(form, { text: "", state: "To do" });
    editSteps();
    box.focus();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveChanges(form, found.id);
  });
  return card;
}

function drawRow(found) {
  const row = $("row").content.cloneNode(true);
  const card = document.querySelector(`.case[data-id="${found.id}"]`);
  row.querySelector("button").dataset.id = found.id;
  row.querySelector("strong").textContent = card.querySelector(".title").textContent.replace("Closed: ", ""); // the group heading already says it
  const time = new Date(found.time).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  row.querySelector(".meta").textContent = `${found.tool}, ${found.account.toLowerCase()} account\nCase ${found.id}, ${found.closed ? `${found.rank}, ` : ""}${time}${found.disputed ? ". Disputed" : ""}`;
  row.querySelector(".unsaved").hidden = !card.querySelector("form[data-unsaved]");
  row.querySelector("button").addEventListener("click", () => {
    select(found.id);
    $("cases").scrollTop = 0;
    if (matchMedia("(max-width: 52rem), (max-height: 30rem)").matches) card.scrollIntoView();
  });
  return row;
}

let selected; // the id of the case on the right
function select(id) {
  selected = String(id);
  for (const card of document.querySelectorAll(".case")) card.hidden = card.dataset.id !== selected;
  for (const button of document.querySelectorAll("#list button[data-id]"))
    button.dataset.id === selected ? button.setAttribute("aria-current", "true") : button.removeAttribute("aria-current");
}

let expandedRank; // Keep the open group when new cases arrive.
function expandRank(rank) {
  expandedRank = rank;
  for (const button of document.querySelectorAll("#list .toggle")) {
    const open = button.parentElement.dataset.rank === rank;
    button.setAttribute("aria-expanded", String(open));
    $(button.getAttribute("aria-controls")).hidden = !open;
  }
}

function drawList(cases) {
  const groups = Map.groupBy(cases, (c) => c.closed ? "Closed" : c.rank);
  $("list").replaceChildren();
  for (const [rank, items] of groups) {
    const group = add($("list"), "li", "");
    const heading = add(group, "h2", rank);
    heading.id = rank.replace(" ", "-");
    heading.dataset.rank = rank;
    const rows = add(group, "ul", "");
    rows.append(...items.map(drawRow));
    if (rank === "High" || rank === "Medium") {
      heading.textContent = "";
      const button = add(heading, "button", `${rank} (${items.length})`);
      button.className = "toggle";
      rows.id = `${rank}-cases`;
      button.setAttribute("aria-controls", rows.id);
      button.addEventListener("click", () => expandRank(expandedRank === rank ? undefined : rank));
    }
  }
  expandRank(expandedRank);
}

function drawCounts(open) {
  const ranks = ["High", "Needs check", "Medium", "Low"].map((rank) => [rank, open.filter((c) => c.rank === rank).length]);
  $("counts").replaceChildren(...ranks.filter(([, count]) => count).map(([rank, count]) => {
    const li = document.createElement("li");
    const link = add(li, "a", `${count} ${rank}`);
    link.className = "rank";
    link.href = `#${rank.replace(" ", "-")}`;
    link.dataset.rank = rank;
    link.addEventListener("click", () => {
      const toggle = $(link.hash.slice(1))?.querySelector(".toggle");
      if (toggle) {
        expandRank(rank);
        toggle.focus();
      }
    });
    return li;
  }));
}

function addStep(form, { text, state }) {
  const step = $("step").content.cloneNode(true);
  const box = step.querySelector("textarea");
  const number = form.querySelectorAll(".steps li").length + 1;
  box.setAttribute("aria-label", `Step ${number}`);
  step.querySelector("select").setAttribute("aria-label", `Status of step ${number}`);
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
  const kind = form.kind.value || null;
  const newSteps = form.closed.checked && kind !== (form.dataset.kind || null); // a new kind brings other steps, so nobody closes a case with steps they never saw
  try {
    const response = await fetch(`/api/cases/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rank: form.rank.value || null, kind, closed: form.closed.checked && !newSteps, steps }),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    delete form.dataset.unsaved;
    shown = undefined;
    await load();
    const saved = document.querySelector(`.case[data-id="${id}"] form`);
    saved.querySelector(".saved").textContent = newSteps ? "Saved, but not closed. The steps changed, so check them first." : "Saved";
    saved.querySelector("[type=submit]").focus(); // the case may have moved in the list
  } catch (error) {
    console.error(error);
    form.querySelector(".saved").textContent = "Not saved. Please try again.";
    button.disabled = false;
  }
}

addEventListener("beforeunload", (event) => document.querySelector("form[data-unsaved]") && event.preventDefault());
const isEditing = () => Boolean(document.querySelector("textarea:not([readonly]):focus, select:focus"));
let timer;
function refreshIn(seconds) {
  clearTimeout(timer);
  timer = setTimeout(() => load(isEditing()), seconds * 1000);
}

let shown; // the last list drawn, so an unchanged one isn't drawn again
// Shows new cases and search results as they arrive. While someone is typing it only says that something is waiting.
async function load(onlyLook) {
  try {
    const response = await fetch("/api/cases");
    if (!response.ok) throw new Error(`status ${response.status}`);
    const text = await response.text();
    const cases = JSON.parse(text);
    const waiting = onlyLook && text !== shown;
    refreshIn(waiting || cases.some((c) => c.terms.status === "checking") ? 1 : 10);
    if (waiting) $("status").textContent = "The list has changed. It updates when you leave the box.";
    if (waiting || text === shown) return;
    shown = text;
    const unsaved = new Map([...document.querySelectorAll("form[data-unsaved]")].map((f) => f.closest(".case")).map((c) => [c.dataset.id, c]));
    const focused = document.activeElement;
    const at = focused.closest("[data-id]")?.dataset.id;
    const inList = focused.closest("#list");
    $("cases").replaceChildren(...cases.map((c) => unsaved.get(String(c.id)) ?? draw(c)));
    drawList(cases);
    const open = cases.filter((c) => !c.closed);
    if (focused.matches(".toggle")) $(focused.parentElement.id)?.querySelector(".toggle")?.focus({ preventScroll: true });
    if (!cases.length) add($("cases"), "p", "Nothing to review. When someone sends a message after a warning, the case shows up here, without the message.").className = "empty";
    if (cases.length) select(cases.some((c) => String(c.id) === selected) ? selected : cases[0].id);
    // Drawing the page again loses the keyboard's place. An unsaved case is still the same one, so its box is still there.
    if (at) (focused.isConnected ? focused : document.querySelector(inList ? `#list [data-id="${at}"]` : `.case[data-id="${at}"] .title`))?.focus({ preventScroll: true });
    drawCounts(open);
    $("status").textContent = cases.length ? `${open.length} open, ${cases.length - open.length} closed` : "No cases yet";
  } catch (error) {
    console.error(error);
    $("status").textContent = "The cases could not be loaded. Is the server running?";
    shown = undefined;
    refreshIn(10);
  }
}
load();
