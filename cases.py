"""Saves cases for security and ranks them. A case never holds the message."""
import json
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

import terms

DB = Path(__file__).parent / "cases.db"
STAFF_CODE = "S-104 (sample)"  # the same sample code the add-on shows
LEVELS = ["Low", "Medium", "High"]
# The harm words come from NIST SP 800-122, section 3.1. NIST says "moderate" where we say Medium. Which data gets which level is our own choice.
HARM = {"Low": "limited", "Medium": "serious", "High": "severe"}

# Most serious first. The first kind found decides the starting rank, who should act and the suggested steps.
KINDS = {
    "key": ("A key or password", "High", "Key's owner", [
        "Ask the employee to replace every key or password they shared.",
        "Check if it was used.",
    ]),
    "health": ("Health information", "High", "Privacy lead", [
        "Ask the employee if the text could show who the person is.",
        "Decide if it must be reported.",
    ]),
    "id": ("A card or ID number", "High", "Privacy lead", [
        "Ask the employee to tell you directly whose number it was.",
        "Tell that person, so they can block the card or watch for misuse.",
        "Decide if it must be reported.",
    ]),
    "customer": ("Customer data", "Medium", "Privacy lead", [
        "Ask the employee to tell you directly who was affected.",
        "Decide if it must be reported.",
    ]),
    "staff": ("Staff or pay information", "Medium", "HR lead", [
        "Ask the employee to tell you directly who was affected.",
        "Decide if that person should be told.",
    ]),
    "legal": ("Legal or contract information", "Medium", "Legal lead", [
        "Ask the employee to tell you directly which case or contract it was.",
        "Decide if the other side must be told.",
    ]),
    "plans": ("Money or business plans", "Medium", "Owner of the plans", [
        "Ask the employee to tell you directly what was shared.",
        "Decide if plans must change.",
    ]),
    "project": ("A project name", "Medium", "Project owner", [
        "Ask the employee to tell you directly what was shared.",
        "Decide if plans must change.",
    ]),
    "email": ("An email address", "Low", "Security analyst", [
        "Ask the employee if it was private.",
        "Close the case if it was not.",
    ]),
    "phone": ("A phone number", "Low", "Security analyst", [
        "Ask the employee if it was private.",
        "Close the case if it was not.",
    ]),
}
MANY_CONTACTS = 100
ASK_WHY = "The employee marked this as not private. Ask them what it was. If they are right, close the case."
CHECK_STEPS = [
    "Ask the employee if it was about a person, about company work, or something used to log in.",
    "Pick the kind of data below. The rank, the owner and the steps then follow.",
]
ASK_ABOUT_THE_REST = "Ask the employee what else in the message was private."


class NewCase(BaseModel):
    """Everything the browser may send. Any other field is refused, so message text can't get in."""

    model_config = ConfigDict(extra="forbid")
    tool: Literal["SampleChat", "DeskChat"]
    account: Literal["Personal", "Business"]
    kinds: list[Literal["key", "id", "email", "phone", "customer", "project", "private"]] = Field(min_length=1, max_length=7)
    count: int = Field(ge=1, le=100_000)
    says_not_private: bool
    declared: Literal["customer", "health", "staff", "plans", "legal"] | None = None  # the employee's answer about a guess


class Step(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    state: Literal["To do", "Done", "Skipped"]


class Changes(BaseModel):
    """What the analyst decided. No rank or kind means the suggested one is kept."""

    model_config = ConfigDict(extra="forbid")
    rank: Literal["High", "Medium", "Low"] | None
    kind: Literal["key", "health", "customer", "id", "staff", "legal", "plans", "project", "email", "phone"] | None = None
    closed: bool = False
    steps: list[Step] = Field(max_length=20)


def rank(kinds, count, account, declared=None):
    """How serious it would be, and the reason in plain words. how_sure() says how certain that is."""
    known = [k for k in KINDS if k in kinds or k == declared]
    if not known:
        return "Needs check", "Only a guess found this, and the employee did not say what it was."
    name, start, _, _ = KINDS[known[0]]
    if start == "Low" and count >= MANY_CONTACTS:
        name, start = f"A list of {MANY_CONTACTS} or more contacts", "Medium"
    if start == "Low" and "private" in kinds:
        return "Needs check", "AfterPaste also guessed that something was private, and the employee did not say what it was."
    if start == "High":
        return "High", f"{name} starts at High, because sharing it could do severe harm. Someone must still check it."
    why = []
    if account == "Personal":
        why.append("it went to a personal account")
    if count >= 10:
        why.append("it has 10 or more items")
    rest = " AfterPaste also guessed that something else was private." if "private" in kinds and not declared else ""
    begins = f"{name} starts at {start}, because sharing it could do {HARM[start]} harm."
    if not why:
        return start, f"{begins} Nothing raised it.{rest}"
    return LEVELS[LEVELS.index(start) + 1], f"{begins} Raised one level: {', and '.join(why)}.{rest}"


def how_sure(kinds, declared, says_not_private):
    """Kept apart from the rank, so a serious case that someone disputes is still shown as serious."""
    if says_not_private and "key" not in kinds:
        return "Disputed"
    known = [k for k in KINDS if k in kinds or k == declared]
    if not known or (KINDS[known[0]][1] == "Low" and "private" in kinds):
        return "Only a guess"
    return "Exact match" if known[0] in kinds else "Employee's answer"


def advice(kinds, count, tool, account, found_terms, says_not_private=False, declared=None):
    """Who should act and what they could do. The data gives the first steps, and the tool's terms the last ones. Every serious kind counts, so a password never hides the customers beside it."""
    known = [k for k in KINDS if k in kinds or k == declared]
    serious = [k for k in known if KINDS[k][1] != "Low"]
    if not serious and count >= MANY_CONTACTS and known:
        serious = ["customer"]  # a long contact list needs the same steps as customer data
    if not serious:
        if says_not_private:
            return "Security analyst", [ASK_WHY, CHECK_STEPS[1]]
        return "Security analyst", KINDS[known[0]][3] if known and "private" not in kinds else CHECK_STEPS
    who = ", ".join(dict.fromkeys(KINDS[k][2] for k in serious))
    steps = list(dict.fromkeys(step for k in serious for step in KINDS[k][3]))
    if serious != ["key"]:  # a key has to be replaced, whatever the terms say
        steps += terms.steps(found_terms, tool, account)
    if "private" in kinds and not declared:
        steps.insert(0, ASK_ABOUT_THE_REST)
    if says_not_private and "key" not in kinds:
        who = f"Security analyst, then {who}"  # the analyst always checks a dispute first
        steps.insert(0, ASK_WHY)
    return who, steps


def suggest(case, kind=None):
    """Everything we suggest for a case, worked out from what was saved. `kind` is the analyst's correction."""
    kinds, declared, disputed = case["kinds"], case["declared"], bool(case["disputed"])
    if kind:  # an exact key, card or ID number stays, because a correction about the rest does not make it safe
        kinds, declared, disputed = [*dict.fromkeys([k for k in ("key", "id") if k in kinds] + [kind])], None, False
    level, reason = rank(kinds, case["count"], case["account"], declared)
    who, steps = advice(kinds, case["count"], case["tool"], case["account"], case["terms"], disputed, declared)
    sure = "Set by the analyst" if kind else how_sure(kinds, declared, disputed)
    return {"rank": level, "reason": reason, "who": who, "steps": steps, "sure": sure}


def connect():
    db = sqlite3.connect(DB)
    db.row_factory = sqlite3.Row
    db.executescript("""
        CREATE TABLE IF NOT EXISTS cases (
            id INTEGER PRIMARY KEY, time TEXT, tool TEXT, account TEXT, kinds TEXT, count INTEGER, staff TEXT, terms TEXT);
        CREATE TABLE IF NOT EXISTS saved_terms (tool TEXT, account TEXT, data TEXT, PRIMARY KEY (tool, account));
        CREATE TABLE IF NOT EXISTS changes (case_id INTEGER PRIMARY KEY, time TEXT, rank TEXT, steps TEXT, closed INTEGER);
    """)
    # Added later, so a database from an older version gets them too.
    for table, column in (("cases", "declared TEXT"), ("cases", "disputed INTEGER"), ("changes", "kind TEXT")):
        if column.split()[0] not in [row["name"] for row in db.execute(f"PRAGMA table_info({table})")]:
            db.execute(f"ALTER TABLE {table} ADD COLUMN {column}")
    return db


def save(new: NewCase):
    """Saves at once, before the terms are known. finish() then searches for them."""
    with closing(connect()) as db, db:
        return db.execute(
            "INSERT INTO cases (time, tool, account, kinds, count, staff, terms, declared, disputed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (datetime.now().isoformat(timespec="minutes"), new.tool, new.account, json.dumps(new.kinds), new.count,
             STAFF_CODE, json.dumps({"status": "checking"}), new.declared, new.says_not_private),
        ).lastrowid


def terms_for_staff(tool):
    with closing(connect()) as db, db:
        return terms.for_staff(tool, db)


def swap_steps(steps, old, new):
    """Puts new suggested steps in place of old ones nobody has touched. The analyst's own steps and marks stay."""
    kept = [s for s in steps if s["state"] != "To do" or s["text"] not in old]
    return kept + [{"text": text, "state": "To do"} for text in new if text not in [s["text"] for s in kept]]


def finish(case_id, new: NewCase):
    with closing(connect()) as db, db:
        found = terms.check_or_saved(new.tool, new.account, db)
    before = one_case(case_id)
    with closing(connect()) as db, db:
        db.execute("UPDATE cases SET terms = ? WHERE id = ?", (json.dumps(found), case_id))
        if before["changed"]:  # the analyst was faster than the search
            kind = before["analyst_kind"]
            steps = swap_steps(before["steps"], suggest(before, kind)["steps"], suggest(before | {"terms": found}, kind)["steps"])
            db.execute("UPDATE changes SET steps = ? WHERE case_id = ?", (json.dumps(steps), case_id))


def one_case(case_id):
    return next((c for c in all_cases() if c["id"] == case_id), None)


def change(case_id, new: Changes):
    """Saves the analyst's changes beside the case, so the suggestion is never lost. False if there is no such case."""
    case = one_case(case_id)
    if not case:
        return False
    steps = [step.model_dump() for step in new.steps]
    if new.kind != case["analyst_kind"]:
        steps = swap_steps(steps, suggest(case, case["analyst_kind"])["steps"], suggest(case, new.kind)["steps"])
    with closing(connect()) as db, db:
        db.execute("INSERT OR REPLACE INTO changes (case_id, time, rank, steps, closed, kind) VALUES (?, ?, ?, ?, ?, ?)",
                   (case_id, datetime.now().isoformat(timespec="minutes"), new.rank, json.dumps(steps), new.closed, new.kind))
    return True


def all_cases():
    """High first, then Needs check, Medium and Low. Within a rank, disputed ones go last, then keys first, then the newest. Closed cases go last."""
    with closing(connect()) as db:
        found = [dict(row) for row in db.execute(
            "SELECT id, time, tool, account, kinds, count, staff, terms, declared, disputed FROM cases ORDER BY id DESC")]
        changes = {row["case_id"]: row for row in db.execute("SELECT * FROM changes")}
    for case in found:
        case |= {"kinds": json.loads(case["kinds"]), "terms": json.loads(case["terms"])}
        mine = changes.get(case["id"])
        case["analyst_kind"] = mine["kind"] if mine else None
        case |= suggest(case, case["analyst_kind"])
        case["steps"] = json.loads(mine["steps"]) if mine else [{"text": text, "state": "To do"} for text in case["steps"]]
        case["suggested_rank"], case["analyst_rank"] = case["rank"], mine["rank"] if mine else None
        case["rank"] = case["analyst_rank"] or case["rank"]
        case["changed"], case["closed"] = (mine["time"], bool(mine["closed"])) if mine else (None, False)
    order = ["High", "Needs check", "Medium", "Low"]
    return sorted(found, key=lambda c: (c["closed"], order.index(c["rank"]), c["sure"] == "Disputed", "key" not in c["kinds"]))
