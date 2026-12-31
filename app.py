"""Starts AfterPaste. Run: .venv\\Scripts\\python -m uvicorn app:app --reload"""
import mimetypes
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles

import cases
import terms

ROOT = Path(__file__).parent
load_dotenv(ROOT / ".env")

# Windows can report the wrong type for these, and browsers then refuse to run them.
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/javascript", ".mjs")
mimetypes.add_type("application/wasm", ".wasm")

app = FastAPI(title="AfterPaste")
# There is no sign-in yet, so only this laptop may use it. This stops a website from reaching it under another name.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])

CHAT = (ROOT / "static/chat/chat.html").read_text(encoding="utf-8")
DESKCHAT = (ROOT / "static/deskchat/deskchat.html").read_text(encoding="utf-8")
ADDON = '<script type="module" src="/addon/addon.js"></script>\n'


@app.get("/samplechat", response_class=HTMLResponse)
def sample_chat():
    return CHAT


@app.get("/samplechat-with-afterpaste", response_class=HTMLResponse)
def sample_chat_with_afterpaste():
    """The same page plus one line. The browser extension adds the same line to the plain page."""
    return CHAT.replace("</body>", ADDON + "</body>")


@app.get("/deskchat", response_class=HTMLResponse)
def desk_chat():
    return DESKCHAT


@app.get("/deskchat-with-afterpaste", response_class=HTMLResponse)
def desk_chat_with_afterpaste():
    return DESKCHAT.replace("</body>", ADDON + "</body>")


@app.get("/company-ai", response_class=HTMLResponse)
def company_ai():
    return CHAT.replace("SampleChat", "Company AI").replace("A sample chatbot", "The approved sample chatbot")


@app.post("/api/cases", status_code=201)
def add_case(new: cases.NewCase, later: BackgroundTasks):
    case_id = cases.save(new)
    later.add_task(cases.finish, case_id, new)  # the Tavily search, so the employee doesn't wait for it
    return {"id": case_id}


@app.get("/api/cases")
def list_cases():
    return cases.all_cases()


@app.get("/api/terms")
def terms_for_staff(tool: Literal["SampleChat", "DeskChat"]):
    """What the employee sees before sending. Asked for when the chat page opens, so it says nothing about any message."""
    return cases.terms_for_staff(tool)


@app.get("/api/deleted-chats")
def deleted_chats(tool: Literal["SampleChat", "DeskChat"], account: Literal["Personal", "Business"]):
    """Asks Tavily live if a deleted chat is really gone. Nothing about the case is sent or saved."""
    try:
        return terms.look_up_deletion(tool, account)
    except Exception as error:
        print(f"Tavily question failed: {type(error).__name__}")
        raise HTTPException(502, "No answer")


@app.put("/api/cases/{case_id}", status_code=204)
def change_case(case_id: int, new: cases.Changes):
    if not cases.change(case_id, new):
        raise HTTPException(404, "No such case")


# MiniLM and the library that runs it come from this laptop, so checking a paste needs no outside site.
app.mount("/vendor/transformers", StaticFiles(directory=ROOT / "node_modules/@huggingface/transformers/dist"))
app.mount("/vendor/ort", StaticFiles(directory=ROOT / "node_modules/onnxruntime-web/dist"))
app.mount("/models", StaticFiles(directory=ROOT / "models"))
app.mount("/", StaticFiles(directory=ROOT / "static", html=True))
