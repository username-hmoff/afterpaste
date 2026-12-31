// A plain sample chatbot. It knows nothing about AfterPaste.
const chat = document.getElementById("chat");
const box = document.getElementById("message");

function add(kind, text) {
  const p = document.createElement("p");
  p.className = `message ${kind}`;
  p.textContent = text;
  chat.append(p);
}

document.getElementById("chat-form").addEventListener("submit", (event) => {
  event.preventDefault();
  add("sent", box.value);
  add("reply", `Scripted reply. Here is a draft for: "${box.value}"`);
  box.value = "";
  requestAnimationFrame(() => chat.lastElementChild.scrollIntoView({ block: "end" })); // after the reply has its full size
});

// Enter sends, Shift+Enter starts a new line.
box.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (box.value.trim() && !box.readOnly) box.form.requestSubmit();
});

// Puts a sample message in the box. It never sends it.
document.getElementById("examples").addEventListener("click", ({ target }) => {
  if (!target.dataset.text || box.readOnly) return;
  box.value = target.dataset.text;
  box.focus();
});
