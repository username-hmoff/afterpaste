// This folder is also a Chrome extension. It adds AfterPaste to the pages named in manifest.json, which are only our own sample chats.
const script = document.createElement("script");
script.type = "module";
script.src = chrome.runtime.getURL("addon.js");
document.body.append(script);
