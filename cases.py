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

# Most serious first. The first kind found decides the starting rank, who should act and the suggested steps.
KINDS = {
    "key": ("A key or password", "High", "Key's owner", [
        "Ask the employee to replace every key or password they shared.",
        "Check if it was used.",
    ]),
    "health": ("Health information", "High", "Privacy lead", [
        "Ask the employee if the text could show who the person is.",
        "Decide if it must be reported.",
        "Ask the employee to delete the chat. The AI company may still keep a copy.",
    ]),
    "customer": ("Customer data", "Medium", "Privacy lead", [
        "Ask the employee to tell you directly who was affected.",
        "Decide if it must be reported.",
        "Ask the employee to delete the chat. The AI company may still keep a copy.",
    ]),
    "id": ("A card or ID number", "Medium", "Privacy lead", [
        "Ask the employee to tell you directly whose number it was.",
        "Tell that person, so they can block the card or watch for misuse.",
        "Decide if it must be reported.",
    ]),
    "staff": ("Staff or pay information", "Medium", "HR lead", [
        "Ask the employee to tell you directly who was affected.",
        "Decide if that person should be told.",
        "Ask the employee to delete the chat. The AI company may still keep a copy.",
    ]),
    "legal": ("Legal or contract information", "Medium", "Legal lead", [
        "Ask the employee to tell you directly which case or contract it was.",
        "Decide if the other side must be told.",
        "Ask the employee to delete the chat. The AI company may still keep a copy.",
    ]),
    "plans": ("Money or business plans", "Medium", "Owner of the plans", [
        "Ask the employee to tell you directly what was shared.",
        "Decide if plans must change.",
        "Ask the employee to delete the chat. The AI company may still keep a copy.",
    ]),
    "project": ("A project name", "Medium", "Project owner", [
        "Ask the employee to tell you directly what was shared.",
        "Decide if plans must change.",
        "Ask the employee to delete the chat. The AI company may still keep a copy.",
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
CHECK_STEPS = ["Ask the employee what kind of data it was.", "Set the rank."]


class NewCase(BaseModel):
    """Everything the browser may send. Any other field is refused, so message text can't get in."""

    model_config = ConfigDict(extra="forbid")
    tool: Literal["SampleChat"]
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
    """What the analyst decided. No rank means the suggested one is kept."""

    model_config = ConfigDict(extra="forbid")
    rank: Literal["High", "Medium", "Low"] | None
    closed: bool = False
    steps: list[Step] = Field(max_length=20)


def rank(kinds, count, account, terms_confirmed, declared=None):
    """How serious it would be, and the reason in plain words. how_sure() says how certain that is."""
    known = [k for k in KINDS if k in kinds or k == declared]
    if not known:
        return "Needs check", "Only the small model's guess found this, and the employee did not say what it was."
    name, start, _, _ = KINDS[known[0]]
    if start == "Low" and count >= MANY_CONTACTS:
        name, start = f"A list of {MANY_CONTACTS} or more contacts", "Medium"
    if start == "Low" and "private" in kinds:
        return "Needs check", "The small model also guessed that something was private, and the employee did not say what it was."
    if start == "High":
        return "High", f"{name} is always High."
    why = []
    if account == "Personal":
        why.append("it went to a personal account")
    if not terms_confirmed:
        why.append("the tool's terms could not be confirmed")
    if count >= 10:
        why.append("it has 10 or more items")
    if not why:
        return start, f"{name} starts at {start}. Nothing raised it."
    return LEVELS[LEVELS.index(start) + 1], f"{name} starts at {start}. Raised one level: {', and '.join(why)}."


def how_sure(kinds, declared, says_not_private):
    """Kept apart from the rank, so a serious case that someone disputes is still shown as serious."""
    if says_not_private and "key" not in kinds:
        return "Disputed"
    known = [k for k in KINDS if k in kinds or k == declared]
    if not known or (KINDS[known[0]][1] == "Low" and "private" in kinds):
        return "Only a guess"
    return "Exact match" if known[0] in kinds else "Employee's answer"


def advice(kinds, count, says_not_private, declared=None):
    """Who should act and what they could do. Every serious kind counts, so a password never hides the customers beside it."""
    known = [k for k in KINDS if k in kinds or k == declared]
    serious = [k for k in known if KINDS[k][1] != "Low"]
    if not serious and count >= MANY_CONTACTS and known:
        serious = ["customer"]  # a long contact list needs the same steps as customer data
    if not serious:
        return "Security analyst", KINDS[known[0]][3] if known and not says_not_private and "private" not in kinds else CHECK_STEPS
    who = ", ".join(dict.fromkeys(KINDS[k][2] for k in serious))
    steps = list(dict.fromkeys(step for k in serious for step in KINDS[k][3]))
    if says_not_private and "key" not in kinds:
        steps.insert(0, "Check with the employee why this is not private. If they are right, close the case.")
    return who, steps


def connect():
    db = sqlite3.connect(DB)
    db.row_factory = sqlite3.Row
    db.executescript("""
        CREATE TABLE IF NOT EXISTS cases (
            id INTEGER PRIMARY KEY, time TEXT, tool TEXT, account TEXT, kinds TEXT, count INTEGER,
            staff TEXT, rank TEXT, reason TEXT, terms TEXT, who TEXT, steps TEXT, declared TEXT, sure TEXT);
        CREATE TABLE IF NOT EXISTS saved_terms (tool TEXT, account TEXT, data TEXT, PRIMARY KEY (tool, account));
        CREATE TABLE IF NOT EXISTS changes (case_id INTEGER PRIMARY KEY, time TEXT, rank TEXT, steps TEXT, closed INTEGER);
    """)
    return db


def save(new: NewCase):
    """Saves at once with unconfirmed terms. finish() then searches and sets the final rank."""
    level, reason = rank(new.kinds, new.count, new.account, False, new.declared)
    who, steps = advice(new.kinds, new.count, new.says_not_private, new.declared)
    with closing(connect()) as db, db:
        return db.execute(
            "INSERT INTO cases (time, tool, account, kinds, count, staff, rank, reason, terms, who, steps, declared, sure)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (datetime.now().isoformat(timespec="minutes"), new.tool, new.account, json.dumps(new.kinds), new.count,
             STAFF_CODE, level, reason, json.dumps({"status": "checking"}), who, json.dumps(steps),
             new.declared, how_sure(new.kinds, new.declared, new.says_not_private)),
        ).lastrowid


def finish(case_id, new: NewCase):
    with closing(connect()) as db, db:
        found = terms.check_or_saved(new.tool, new.account, db)
        level, reason = rank(new.kinds, new.count, new.account, found["status"] != "not confirmed", new.declared)
        db.execute("UPDATE cases SET terms = ?, rank = ?, reason = ? WHERE id = ?", (json.dumps(found), level, reason, case_id))


def change(case_id, new: Changes):
    """Saves the analyst's changes beside the case, so the suggestion is never lost. False if there is no such case."""
    with closing(connect()) as db, db:
        if not db.execute("SELECT 1 FROM cases WHERE id = ?", (case_id,)).fetchone():
            return False
        steps = json.dumps([step.model_dump() for step in new.steps])
        db.execute("INSERT OR REPLACE INTO changes VALUES (?, ?, ?, ?, ?)",
                   (case_id, datetime.now().isoformat(timespec="minutes"), new.rank, steps, new.closed))
        return True


def all_cases():
    """High first, then Needs check, Medium and Low. Within a rank, disputed ones go last, then keys first, then the newest. Closed cases go last."""
    with closing(connect()) as db:
        found = [dict(row) for row in db.execute("SELECT * FROM cases ORDER BY id DESC")]
        changes = {row["case_id"]: row for row in db.execute("SELECT * FROM changes")}
    for case in found:
        for field in ("kinds", "terms", "steps"):
            case[field] = json.loads(case[field])
        case["steps"] = [{"text": text, "state": "To do"} for text in case["steps"]]
        case["suggested_rank"], case["analyst_rank"], case["changed"] = case["rank"], None, None
        case["closed"] = False
        if mine := changes.get(case["id"]):
            case |= {"rank": mine["rank"] or case["rank"], "analyst_rank": mine["rank"],
                     "steps": json.loads(mine["steps"]), "changed": mine["time"], "closed": bool(mine["closed"])}
    order = ["High", "Needs check", "Medium", "Low"]
    return sorted(found, key=lambda c: (c["closed"], order.index(c["rank"]), c["sure"] == "Disputed", "key" not in c["kinds"]))
