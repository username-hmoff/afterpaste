"""Finds an AI tool's public terms with Tavily and checks that each quote is really on the page.

Only fixed public search texts and a public website go to Tavily. Nothing from a message or a case does.
"""
import html
import json
import os
import re
import threading
import time
import unicodedata
from datetime import datetime
from functools import lru_cache
from urllib.parse import urlsplit

import httpx

# The sample chats have no terms of their own, so each one stands in for a real tool.
TOOLS = {
    "SampleChat": {"terms_of": "ChatGPT", "site": "help.openai.com", "search": {
        "Personal": "ChatGPT data controls training chat retention and deletion for personal and business accounts",
        "Business": "ChatGPT data controls training chat retention and deletion for personal and business accounts",
    }},
    "DeskChat": {"terms_of": "Gemini", "site": "support.google.com", "search": {
        "Personal": "Gemini Apps Privacy Hub how long we retain your data, human reviewers, auto-delete, model training",
        "Business": "Google Workspace Gemini privacy: content not used for model training outside your domain, admins retain and export Gemini app conversations with Vault, chats saved until auto-deleted",
    }},
}

STORAGE = "Regular and archived chats remain saved to your account until you delete them or an applicable workspace retention policy removes them."
DELETION = "OpenAI schedules it for permanent deletion from its systems within 30 days, unless it was already de-identified and disassociated from your account or OpenAI must retain it longer for security or legal obligations."
THEN_DELETE = "When nobody needs to check the chat anymore, ask the employee to delete it. The terms say that can take 30 days, and some data can stay longer for security or legal reasons."

# Sample: picked in advance with Claude's help, not by a live model.
# Each sentence can come with the step it leads to.
SAMPLE = {
    ("SampleChat", "Personal"): {
        "Training": ("On personal workspaces with ChatGPT Free, Plus, or Pro, data sharing is enabled by default.",
                     "Ask the employee if data sharing was turned off in their settings. The terms say it is on by default."),
        "Storage": (STORAGE, None),
        "Deletion": (DELETION, THEN_DELETE),
    },
    ("SampleChat", "Business"): {
        "Training": ("By default, OpenAI does not use content from ChatGPT Business, Enterprise, or Edu workspaces to train its models.", None),
        "Storage": (STORAGE, "Ask the workspace admin how long chats are kept. The terms say a workspace policy can decide that."),
        "Deletion": (DELETION, THEN_DELETE),
    },
    ("DeskChat", "Personal"): {
        "Training": ("Even if your settings do not allow generative AI model training on your chat content, Google still uses your chats to respond to you and help protect Google, our users, and the public, including with help from human reviewers.",
                     "Treat it as something a human reviewer may read. The terms say reviewers can help even when training is off."),
        "Storage": ("You can change your auto-delete setting in Gemini History from the default of 18 months to 3 months, 36 months, or indefinite.", None),
        "Deletion": ("Chats reviewed by human reviewers (and related data like your language, device type, location info, or feedback) are not deleted when you delete your history. Instead, they are retained for up to three years.",
                     "When nobody needs to check the chat anymore, ask the employee to delete it, but do not count on that. The terms say chats that reviewers saw stay for up to three years."),
    },
    ("DeskChat", "Business"): {
        "Training": ("Your content is not human reviewed or otherwise used for Generative AI model training outside your domain without permission.", None),
        "Storage": ("When conversation history is on, new chats are saved in user accounts until they are auto-deleted according to the auto delete control.", None),
        "Deletion": ("Regardless of whether a user's action or setting causes the deletion of Gemini app conversations, admins can retain, hold, search, and export Gemini app conversations with Vault.",
                     "Ask the workspace admin if your company uses Vault and kept a copy there. The terms say admins can still search chats that someone deleted."),
    },
}


def pick_quotes(page_text, tool, account):
    """Nebius goes here: it will read page_text and pick the sentences. Until then, the sample picked in advance is used."""
    return {topic: sentence for topic, (sentence, _) in SAMPLE[tool, account].items()}


def is_official(url, tool):
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    # the public writes the forum and community pages on Google's help site
    return parts.scheme == "https" and parts.netloc == TOOLS[tool]["site"] and not re.search("/(thread|community)", parts.path)


def clean_url(url):
    """Tavily can return odd endings, like .../8809935-some-other-title. OpenAI finds the article by its number alone."""
    article = re.match(r"https://help\.openai\.com/(?:[\w-]+/)?articles/\d+|https://support\.google\.com/(?:[\w-]+/)+answer/\d+", url)
    return article[0] if article else url


def tavily(tool, query, **options):
    """One Tavily search. Returns the pages from the tool's own site."""
    if not os.environ.get("TAVILY_API_KEY"):
        raise LookupError("no Tavily key in .env")
    response = httpx.post(
        "https://api.tavily.com/search",
        headers={"Authorization": f"Bearer {os.environ['TAVILY_API_KEY']}"},
        json={
            "query": query,
            "include_domains": [TOOLS[tool]["site"]],
            "max_results": 5,
            **options,
        },
        timeout=20,
    )
    response.raise_for_status()
    return [r for r in response.json()["results"] if is_official(r["url"], tool)]


def search(tool, account):
    """The pages with the tool's terms."""
    pages = tavily(tool, TOOLS[tool]["search"][account], include_raw_content=True)
    return [{"url": clean_url(p["url"]), "text": p.get("raw_content") or ""} for p in pages]


# Full names for the question below. Nothing about a case or a person is in it.
NAMES = {
    ("SampleChat", "Personal"): "ChatGPT on a personal account",
    ("SampleChat", "Business"): "ChatGPT Business or Enterprise",
    ("DeskChat", "Personal"): "Gemini Apps on a personal account",
    ("DeskChat", "Business"): "the Gemini app in Google Workspace",
}


@lru_cache  # the same question costs one search until the server restarts. A failed search is not kept.
def look_up_deletion(tool, account):
    """Here Tavily picks the passage, not us. Only lines that are on the page are kept. Its AI answer is not used, because it once made up a fact."""
    question = f"If someone deletes a chat in {NAMES[tool, account]}, is it really deleted, and when?"
    pages = tavily(tool, question, search_depth="advanced", chunks_per_source=1, include_raw_content=True)
    for page in pages:
        lines = [line.strip(" -*") for line in page["content"].splitlines()]
        lines = [line for line in lines if re.match(r"[A-Z].*\.$", line) and is_on_page(line, page.get("raw_content") or "")]  # whole sentences, because half of one can mean the opposite
        if lines:
            return {"lines": lines, "url": clean_url(page["url"])}
    raise LookupError("no passage")


def _plain(text):
    """Removes differences that don't change the words: spacing, commas, quote marks, bold marks, links."""
    text = unicodedata.normalize("NFKC", html.unescape(text))
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text).translate(str.maketrans("‘’“”", "''\"\"", "*_`,"))
    return re.sub(r"\s+", " ", text).strip().lower()


def is_on_page(quote, page_text):
    return bool(_plain(quote)) and _plain(quote) in _plain(page_text)


def check(tool, account):
    """Searches, then keeps only quotes that are on a page. Raises if the search fails."""
    pages = search(tool, account)
    picked = pick_quotes("\n".join(p["text"] for p in pages), tool, account)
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


def steps(found, tool, account):
    """Steps that depend on what the terms say. Only a sentence that was found on the page can add its step.

    shortcut: these fit the sample sentences above. When Nebius picks sentences, it must also say what each one means.
    """
    said = {q["topic"] for q in found.get("quotes", []) if q["quote"]}
    todo = [step for topic, (_, step) in SAMPLE[tool, account].items() if step and topic in said]
    if "Deletion" not in said:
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
        for account in ("Personal", "Business"):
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
