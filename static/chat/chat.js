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
  event.target.scrollIntoView({ block: "end" }); // keeps Send on the screen after a long chat
});
