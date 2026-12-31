// Shows the cases. It never gets a message, because a case does not have one.
const KINDS = {
  // most serious first
  key: "Key or password",
  customer: "Customer",
  project: "Project codename",
  email: "Email address",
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
  q(".title").textContent = `${kinds} sent to ${found.tool}`;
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
  for (const step of found.steps) add(q(".steps"), "li", step);
  return card;
}

async function load() {
  try {
    const response = await fetch("/api/cases");
    if (!response.ok) throw new Error(`status ${response.status}`);
    const cases = await response.json();
    const open = new Set([...document.querySelectorAll(".case[open]")].map((c) => c.dataset.id));
    $("cases").replaceChildren(...cases.map(draw));
    const cards = [...document.querySelectorAll(".case")];
    for (const card of cards) card.open = open.has(card.dataset.id);
    if (!open.size && cards[0]) cards[0].open = true;
    $("status").textContent = cases.length === 1 ? "1 case" : `${cases.length} cases`;
    if (cases.some((c) => c.terms.status === "checking")) setTimeout(load, 1000);
  } catch (error) {
    console.error(error);
    $("status").textContent = "The cases could not be loaded. Is the server running?";
  }
}
load();
