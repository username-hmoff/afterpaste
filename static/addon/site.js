// The only part that depends on the chat page. Another chatbot needs its own version of this file.
export const site = {
  tool: "SampleChat",
  approvedTool: "/company-ai",
  form: document.getElementById("chat-form"),
  box: document.getElementById("message"),
  chat: document.getElementById("chat"),
  isReply: (element) => element.classList?.contains("reply"),
};
