"""Finds an AI tool's public terms with Tavily and checks that each quote is really on the page.

Only a fixed public search text and a public website go to Tavily. Nothing from a message or a case does.
"""
import html
import json
import os
import re
import threading
import time
import unicodedata
from datetime import datetime
from urllib.parse import urlsplit

import httpx

# The sample chat has no terms of its own, so it stands in for ChatGPT.
TOOLS = {
    "SampleChat": {
        "terms_of": "ChatGPT",
        "site": "help.openai.com",
        "search": "ChatGPT data controls training chat retention and deletion for personal and business accounts",
    }
}

STORAGE = "Regular and archived chats remain saved to your account until you delete them or an applicable workspace retention policy removes them."
DELETION = "OpenAI schedules it for permanent deletion from its systems within 30 days, unless it was already de-identified and disassociated from your account or OpenAI must retain it longer for security or legal obligations."

# Sample: picked in advance on Dec 31, 2026 with Claude's help, not by a live model. Manuel: read them on OpenAI's pages.
SAMPLE_QUOTES = {
    "Personal": {
        "Training": "On personal workspaces with ChatGPT Free, Plus, or Pro, data sharing is enabled by default.",
        "Storage": STORAGE,
        "Deletion": DELETION,
    },
    "Business": {
        "Training": "By default, OpenAI does not use content from ChatGPT Business, Enterprise, or Edu workspaces to train its models.",
        "Storage": STORAGE,
        "Deletion": DELETION,
    },
}


def pick_quotes(page_text, account):
    """Nebius goes here: it will read page_text and pick the sentences. Until then, the sample picked in advance is used."""
    return SAMPLE_QUOTES[account]


def is_official(url, tool):
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    return parts.scheme == "https" and parts.netloc == TOOLS[tool]["site"]


def clean_url(url):
    """Tavily can return odd endings, like .../8809935-some-other-title. OpenAI finds the article by its number alone."""
    article = re.match(r"https://help\.openai\.com/(?:[\w-]+/)?articles/\d+", url)
    return article[0] if article else url


def search(tool):
    """One Tavily search. Returns the pages from the tool's own site."""
    if not os.environ.get("TAVILY_API_KEY"):
        raise LookupError("no Tavily key in .env")
    response = httpx.post(
        "https://api.tavily.com/search",
        headers={"Authorization": f"Bearer {os.environ['TAVILY_API_KEY']}"},
        json={
            "query": TOOLS[tool]["search"],
            "include_domains": [TOOLS[tool]["site"]],
            "include_raw_content": True,
            "max_results": 5,
        },
        timeout=20,
    )
    response.raise_for_status()
    return [
        {"url": clean_url(r["url"]), "text": r.get("raw_content") or ""}
        for r in response.json()["results"]
        if is_official(r["url"], tool)
    ]


def _plain(text):
    """Removes differences that don't change the words: spacing, quote marks, bold marks, links."""
    text = unicodedata.normalize("NFKC", html.unescape(text))
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text).translate(str.maketrans("‘’“”", "''\"\"", "*_`"))
    return re.sub(r"\s+", " ", text).strip().lower()


def is_on_page(quote, page_text):
    return bool(_plain(quote)) and _plain(quote) in _plain(page_text)


def check(tool, account):
    """Searches, then keeps only quotes that are on a page. Raises if the search fails."""
    pages = search(tool)
    picked = pick_quotes("\n".join(p["text"] for p in pages), account)
    quotes = []
    for topic, quote in picked.items():
        page = next((p for p in pages if is_on_page(quote, p["text"])), None)
        quotes.append({"topic": topic, "quote": quote if page else None, "url": page["url"] if page else None})
    confirmed = all(q["quote"] for q in quotes)  # one missing sentence can mean the terms changed
    return {
        "status": "checked" if confirmed else "not confirmed",
        "terms_of": TOOLS[tool]["terms_of"],
        "read": datetime.now().isoformat(timespec="minutes"),
        "quotes": quotes,
    }


def steps(found, account):
    """Steps that depend on what the terms say. Only a sentence that was found on the page can add its step.

    shortcut: these fit the sample sentences above. When Nebius picks sentences, it must also say what each one means.
    """
    said = {q["topic"] for q in found.get("quotes", []) if q["quote"]}
    todo = []
    if account == "Personal" and "Training" in said:
        todo.append("Ask the employee if training was turned off in their settings. The terms say it is on by default.")
    if account == "Business" and "Storage" in said:
        todo.append("Ask the workspace admin how long chats are kept. The terms say a workspace policy can decide that.")
    if "Deletion" in said:
        todo.append("When nobody needs to check the chat anymore, ask the employee to delete it. The terms say that can take 30 days, and some copies can stay longer.")
    else:
        todo.append("When nobody needs to check the chat anymore, ask the employee to delete it. The AI company may still keep a copy.")
    if found["status"] == "not confirmed":
        todo.append("Read the tool's terms yourself, because not everything could be confirmed.")
    return todo


WAIT = 600  # seconds before searching again for terms that could not be confirmed
last_try = {}
one_at_a_time = threading.Lock()


def for_staff(tool, db):
    """The terms for both account types, so the page never has to say which one a person picked. Searches only if nothing is saved yet."""
    with one_at_a_time:
        found = {account: json.loads(data) for account, data in db.execute("SELECT account, data FROM saved_terms WHERE tool = ?", (tool,))}
        for account in SAMPLE_QUOTES:
            if account not in found and time.monotonic() - last_try.get((tool, account), -WAIT) >= WAIT:
                last_try[tool, account] = time.monotonic()
                found[account] = check_or_saved(tool, account, db)
                db.commit()  # so the next search does not keep the database locked while a case is saved
        return found


def check_or_saved(tool, account, db):
    """If the search fails, uses the last checked quotes and labels them as a saved copy."""
    try:
        found = check(tool, account)
    except Exception as error:  # whatever went wrong, the case must not stay on "checking"
        no_key = not os.environ.get("TAVILY_API_KEY")
        print("No Tavily key in .env, so nothing was searched" if no_key else f"Tavily search failed: {type(error).__name__}")
        saved = db.execute("SELECT data FROM saved_terms WHERE tool = ? AND account = ?", (tool, account)).fetchone()
        if saved:
            return json.loads(saved[0]) | {"status": "saved copy"}
        return {"status": "not confirmed", "terms_of": TOOLS[tool]["terms_of"], "read": None, "no_key": no_key, "quotes": []}
    db.execute("DELETE FROM saved_terms WHERE tool = ? AND account = ?", (tool, account))  # never fall back on terms a newer search could not confirm
    if found["status"] == "checked":
        db.execute("INSERT INTO saved_terms VALUES (?, ?, ?)", (tool, account, json.dumps(found)))
    return found
