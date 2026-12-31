// A second sample chatbot. Like the first, it knows nothing about AfterPaste.
const thread = document.querySelector(".thread");
const ask = document.querySelector(".ask");
const { prompt } = ask.elements;

function add(from, text) {
  const article = document.createElement("article");
  article.dataset.from = from;
  article.textContent = text;
  thread.append(article);
}

ask.addEventListener("submit", (event) => {
  event.preventDefault();
  add("person", prompt.value);
  add("assistant", `Scripted reply. Here is a draft for: "${prompt.value}"`);
  prompt.value = "";
  requestAnimationFrame(() => thread.lastElementChild.scrollIntoView({ block: "end" }));
});

// Enter sends, Shift+Enter starts a new line.
prompt.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (prompt.value.trim() && !prompt.readOnly) ask.requestSubmit();
});

// Puts a sample message in the box. It never sends it.
document.querySelector("nav").addEventListener("click", ({ target }) => {
  if (!target.dataset.text || prompt.readOnly) return;
  prompt.value = target.dataset.text;
  prompt.focus();
});
