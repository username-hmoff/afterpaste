// The only part that depends on the chat page: where each chatbot keeps its form, its box, its chat and its replies.
const SITES = [
  { tool: "SampleChat", form: "#chat-form", box: "#message", chat: "#chat", reply: ".reply" },
  { tool: "DeskChat", form: ".ask", box: "[name=prompt]", chat: ".thread", reply: "[data-from=assistant]" },
];
const here = SITES.find(({ form }) => document.querySelector(form));

export const site = {
  tool: here.tool,
  approvedTool: "/company-ai",
  form: document.querySelector(here.form),
  box: document.querySelector(here.box),
  chat: document.querySelector(here.chat),
  isReply: (node) => node.matches?.(here.reply),
};
