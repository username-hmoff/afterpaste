import json
import sqlite3

import httpx
from fastapi.testclient import TestClient

import cases
import terms
from app import app

REAL_SEARCH = terms.search  # conftest swaps it for a fake one, so no test uses the network
client = TestClient(app, base_url="http://localhost")
TRAINING = terms.SAMPLE["SampleChat", "Personal"]["Training"][0]
UNKNOWN = {"status": "not confirmed", "quotes": []}
NEW = {"tool": "SampleChat", "account": "Personal", "kinds": ["customer", "email"], "count": 2, "says_not_private": False}


def rank(kinds, count=1, account="Business", declared=None):
    return cases.rank(kinds, count, account, declared)[0]


def test_rank_rules():
    assert rank(["key"]) == "High"
    assert rank(["customer"]) == "Medium"
    assert rank(["project"]) == "Medium"
    assert rank(["id"]) == "High"
    assert rank(["email"]) == "Low"
    assert rank(["phone"]) == "Low"
    assert rank(["email", "customer"]) == "Medium"  # the most serious kind counts


def test_the_most_serious_kind_always_decides():
    levels = [cases.LEVELS.index(start) for _, start, _, _ in cases.KINDS.values()]
    assert levels == sorted(levels, reverse=True)  # the order of the list matters
    assert rank(["customer", "id"]) == "High"
    assert rank(["id", "private"], declared="customer") == "High"


def test_rank_goes_up_one_level_at_most():
    assert rank(["customer"], account="Personal") == "High"
    assert rank(["customer"], count=10) == "High"
    assert rank(["customer"], count=9) == "Medium"
    assert rank(["email"], count=50, account="Personal") == "Medium"


def test_a_guess_is_never_ranked_without_the_employees_answer():
    assert rank(["private"], count=50, account="Personal") == "Needs check"
    assert rank(["phone", "private"]) == "Needs check"  # a guess is never Low
    assert rank(["customer", "private"]) == "Medium"
    assert rank(["private"], declared="health") == "High"
    assert rank(["private"], declared="staff") == "Medium"
    assert rank(["private"], account="Personal", declared="plans") == "High"
    assert rank(["email", "private"], declared="legal") == "Medium"


def test_how_sure_is_kept_apart_from_how_serious():
    sure = lambda kinds, declared=None, disputed=False: cases.how_sure(kinds, declared, disputed)
    assert sure(["customer", "private"]) == "Exact match"
    assert sure(["customer", "private"], "health") == "Employee's answer"  # health decides the rank here
    assert sure(["private"]) == sure(["email", "private"]) == "Only a guess"
    assert sure(["id"], disputed=True) == "Disputed"
    assert sure(["key"], disputed=True) == "Exact match"  # a key can't be waved away


def test_the_employees_answer_gives_a_guess_an_owner_and_steps():
    client.post("/api/cases", json=NEW | {"kinds": ["private"], "count": 1, "declared": "health"})
    client.post("/api/cases", json=NEW | {"kinds": ["private"], "count": 1})
    answered, silent = client.get("/api/cases").json()
    assert (answered["rank"], answered["sure"], answered["who"]) == ("High", "Employee's answer", "Privacy lead")
    assert (silent["rank"], silent["sure"], silent["who"]) == ("Needs check", "Only a guess", "Security analyst")
    assert client.post("/api/cases", json=NEW | {"declared": "her diagnosis"}).status_code == 422


def test_full_path_saves_a_ranked_case_with_checked_quotes():
    assert client.post("/api/cases", json=NEW).status_code == 201
    [case] = client.get("/api/cases").json()
    assert case["rank"] == "High"
    assert case["reason"] == "Customer data starts at Medium, because sharing it could do serious harm. Raised one level: it went to a personal account."
    assert case["terms"]["status"] == "checked"
    assert case["terms"]["quotes"][0].items() >= {"topic": "Training", "quote": TRAINING, "url": "https://help.openai.com/a"}.items()
    assert case["who"] == "Privacy lead"
    assert case["steps"]


def test_a_case_has_no_place_for_the_message():
    for extra in ({"message": "Ana Cruz"}, {"kinds": ["Ana Cruz"]}, {"tool": "Ana Cruz"}, {"account": "Ana Cruz"}):
        assert client.post("/api/cases", json=NEW | extra).status_code == 422, extra
    assert client.get("/api/cases").json() == []


def test_quote_must_be_on_the_page():
    assert terms.is_on_page("Don't  keep **chats** forever please", "We say: don’t keep chats\nforever please.")
    assert not terms.is_on_page("We never train on your chats", "We may train on your chats.")
    assert not terms.is_on_page("", "anything")


def groq_says(monkeypatch, numbers, status=200):
    """A fake Groq that picks these sentence numbers. Returns everything that was sent to it."""
    sent = []
    meanings = {"Training": "human reviewers may read chats", "Storage": "kept until someone deletes it", "Deletion": "some copies stay after deleting"}
    answer = {topic: {"number": n, "meaning": meaning} for n, (topic, meaning) in zip(numbers, meanings.items())}

    def post(url, **options):
        sent.append(options["json"])
        return httpx.Response(status, json={"choices": [{"message": {"content": json.dumps(answer)}}]}, request=httpx.Request("POST", url))

    monkeypatch.setenv("GROQ_API_KEY", "test")
    monkeypatch.setattr(terms.time, "sleep", lambda _: None)
    monkeypatch.setattr(httpx, "post", post)
    page = "People may review some of your chats to help us. We keep your chats until you delete them. Some copies are kept after you delete a chat. You can save a chat as a file."
    monkeypatch.setattr(terms, "search", lambda *_: [{"url": "https://help.openai.com/a", "text": page}])
    return sent


def test_groq_picks_the_sentences_and_gets_only_public_text(monkeypatch):
    sent = groq_says(monkeypatch, [1, 2, 3])
    steps = steps_of(account="Personal")
    [case] = client.get("/api/cases").json()
    assert case["terms"]["picked_by"] == "Groq" and case["terms"]["status"] == "checked"
    assert case["terms"]["quotes"][1]["quote"] == "We keep your chats until you delete them."
    assert any("human reviewer" in s for s in steps) and any("do not count on that" in s for s in steps)
    assert len(sent) == 1
    asked = json.dumps(sent[0]["messages"])
    assert not any(word in asked for word in ("S-104", "customer", "SampleChat", case["time"]))  # nothing about the case or the person
    steps_of(account="Personal")
    assert len(sent) == 1  # the same pages are not sent twice


def test_without_a_good_answer_from_groq_the_sample_is_used(monkeypatch):
    for numbers, status in (([1, 2, 99], 200), ([0, 2, 3], 200), ([4, 2, 3], 200), ([1, 2, 3], 429)):  # no such sentence, no sentence, a wrong meaning, over the limit
        groq_says(monkeypatch, numbers, status)
        found = terms.check("SampleChat", "Personal")
        assert found["picked_by"] == "sample" and found["status"] == "not confirmed"  # the sample sentences are not on this page


def test_code_refuses_a_meaning_the_sentence_does_not_say():
    on, off, review, until, later, stay, admin = ("chats are used for training unless it is turned off", "chats are not used for training by default", "human reviewers may read chats",
        "kept until someone deletes it", "deleted after a delay, with exceptions", "some copies stay after deleting", "admins can still find deleted chats")
    good = [("Data sharing is enabled by default.", on), ("We do not train our AI models on your chats by default.", off), ("People may review some of your chats.", review),
            ("We keep chats until you delete them.", until), ("Deleted chats are gone within 30 days.", later), ("Reviewed chats are not deleted.", stay), ("Admins can search deleted chats.", admin)]
    bad = [("We do not train our AI models on your chats by default.", on), ("Your chats are excluded from training unless you explicitly opt in.", on), ("We train on your chats by default.", off), ("Even if you do not allow training, we use your chats.", off), ("Your chats are not reviewed by people.", review),
           ("Chats are saved until they are auto-deleted.", until), ("Chats are not deleted for 30 days.", later), ("Deleted chats are not retained.", stay), ("Admins cannot search deleted chats.", admin)]
    assert all(terms.says(sentence, meaning, "Personal") for sentence, meaning in good)
    assert not any(terms.says(sentence, meaning, "Personal") for sentence, meaning in bad)
    for_companies = "By default, we do not train on chats from Business workspaces."
    assert terms.says(for_companies, off, "Business") and not terms.says(for_companies, off, "Personal")


def test_a_correction_never_removes_the_steps_for_a_found_key():
    steps_of(kinds=["key", "customer"], count=2)
    [case] = client.get("/api/cases").json()
    replace = case["steps"][0]["text"]
    assert "replace every key" in replace
    for kind in ("customer", "health", "email"):
        client.put("/api/cases/1", json={"rank": None, "kind": kind, "steps": case["steps"]})
        [case] = client.get("/api/cases").json()
        assert case["rank"] == "High" and "Key's owner" in case["who"]
        assert replace in [s["text"] for s in case["steps"]]


def test_a_correction_keeps_a_found_card_or_id_number_high():
    steps_of(kinds=["id", "customer"], count=2, account="Business")
    client.put("/api/cases/1", json={"rank": None, "kind": "customer", "steps": []})
    [case] = client.get("/api/cases").json()
    assert case["rank"] == "High"


def test_changed_terms_are_not_confirmed_and_never_change_the_rank(monkeypatch):
    monkeypatch.setattr(terms, "search", lambda *_: [{"url": "https://help.openai.com/a", "title": "", "text": "New terms."}])
    client.post("/api/cases", json=NEW | {"account": "Business"})
    [case] = client.get("/api/cases").json()
    assert case["terms"]["status"] == "not confirmed"
    assert case["rank"] == "Medium"  # a failed search says nothing about the harm
    assert "Read the tool's terms yourself" in case["steps"][-1]["text"]


def test_failed_search_uses_the_saved_copy_and_says_so(monkeypatch):
    client.post("/api/cases", json=NEW)

    def fail(*_):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(terms, "search", fail)
    client.post("/api/cases", json=NEW)
    client.post("/api/cases", json=NEW | {"account": "Business"})
    by_id = {c["id"]: c for c in client.get("/api/cases").json()}
    assert [by_id[i]["terms"]["status"] for i in (1, 2, 3)] == ["checked", "saved copy", "not confirmed"]


def test_one_missing_sentence_means_not_confirmed_and_the_saved_copy_is_dropped(monkeypatch):
    client.post("/api/cases", json=NEW)
    monkeypatch.setattr(terms, "search", lambda *_: [{"url": "https://help.openai.com/a", "text": TRAINING}])
    client.post("/api/cases", json=NEW)
    monkeypatch.setattr(terms, "search", lambda *_: None)  # now the search itself fails
    client.post("/api/cases", json=NEW)
    by_id = {c["id"]: c["terms"] for c in client.get("/api/cases").json()}
    assert [by_id[i]["status"] for i in (1, 2, 3)] == ["checked", "not confirmed", "not confirmed"]
    assert [bool(q["quote"]) for q in by_id[2]["quotes"]] == [True, False, False]  # what was found is still shown


def test_an_unexpected_error_never_leaves_a_case_checking(monkeypatch):
    monkeypatch.setattr(terms, "search", lambda *_: None)
    client.post("/api/cases", json=NEW)
    assert client.get("/api/cases").json()[0]["terms"]["status"] == "not confirmed"


def test_only_the_tools_own_site_counts_as_a_source():
    ok = lambda url: terms.is_official(url, "SampleChat")
    assert ok("https://help.openai.com/en/articles/1")
    for bad in ("http://help.openai.com/x", "https://openai.com.evil.test/x", "https://a@help.openai.com/x", "javascript:alert(1)"):
        assert not ok(bad), bad


def test_serious_cases_come_first():
    for change in ({"kinds": ["email"], "account": "Business"}, {"kinds": ["private"]}, {}, {"kinds": ["key"]}):
        client.post("/api/cases", json=NEW | change)
    assert [c["rank"] for c in client.get("/api/cases").json()] == ["High", "High", "Needs check", "Low"]
    assert client.get("/api/cases").json()[0]["kinds"] == ["key"]


def test_analyst_can_change_the_rank_and_steps_and_the_suggestion_stays():
    client.post("/api/cases", json=NEW)
    client.post("/api/cases", json=NEW | {"account": "Business"})
    steps = [{"text": " Call the employee. ", "state": "Done"}, {"text": "Reset it.", "state": "Skipped"}]
    assert client.put("/api/cases/1", json={"rank": "Low", "steps": steps}).status_code == 204
    other, case = client.get("/api/cases").json()  # case 1 now comes last
    assert (other["id"], other["changed"], other["steps"][0]["state"]) == (2, None, "To do")
    assert (case["rank"], case["suggested_rank"]) == ("Low", "High")
    assert case["steps"] == [{"text": "Call the employee.", "state": "Done"}, {"text": "Reset it.", "state": "Skipped"}]

    client.put("/api/cases/1", json={"rank": None, "steps": []})
    [case] = [c for c in client.get("/api/cases").json() if c["id"] == 1]
    assert (case["rank"], case["steps"]) == ("High", [])


def test_a_late_search_does_not_undo_the_analyst():
    new = cases.NewCase(**NEW)
    case_id = cases.save(new)
    own = {"text": "Call the employee.", "state": "To do"}
    [early] = cases.all_cases()
    cases.change(case_id, cases.Changes(rank="Low", steps=early["steps"] + [own]))
    cases.finish(case_id, new)
    [case] = cases.all_cases()
    assert case["rank"] == "Low" and own in case["steps"]
    assert any("The terms say" in s["text"] for s in case["steps"])  # what the search found is added
    assert not any("The AI company may still" in s["text"] for s in case["steps"])


def test_bad_changes_are_refused():
    good = {"rank": "Low", "steps": []}
    assert client.put("/api/cases/9", json=good).status_code == 404
    client.post("/api/cases", json=NEW)
    step = {"text": "a", "state": "Done"}
    for bad in ({"rank": "Huge"}, {"message": "x"}, {"steps": [step | {"text": " "}]}, {"steps": [step | {"text": "a" * 201}]},
                {"steps": [step | {"state": "?"}]}, {"steps": [step] * 21}):
        assert client.put("/api/cases/1", json=good | bad).status_code == 422, bad


def test_a_long_contact_list_is_not_treated_as_one_email():
    assert rank(["email"], count=100) == "High"  # starts at Medium, raised for 10 or more
    assert cases.advice(["email", "phone"], 100, "SampleChat", "Business", UNKNOWN)[0] == "Privacy lead"
    assert cases.advice(["email"], 99, "SampleChat", "Business", UNKNOWN)[0] == "Security analyst"


def test_every_serious_kind_keeps_its_owner_and_steps():
    who, steps = cases.advice(["key", "customer", "id"], 3, "SampleChat", "Business", UNKNOWN)
    assert who == "Key's owner, Privacy lead"
    assert "Check if it was used." in steps
    assert steps.count("Decide if it must be reported.") == 1
    assert any("block the card" in step for step in steps)


def test_a_disputed_case_stays_as_serious_as_it_could_be():
    client.post("/api/cases", json=NEW | {"kinds": ["id"], "count": 500, "says_not_private": True})
    [case] = client.get("/api/cases").json()
    assert (case["rank"], case["sure"], case["who"]) == ("High", "Disputed", "Security analyst, then Privacy lead")
    assert case["steps"][0]["text"].startswith("The employee marked this as not private")


def steps_of(**change):
    client.post("/api/cases", json=NEW | change)
    return [s["text"] for s in max(client.get("/api/cases").json(), key=lambda c: c["id"])["steps"]]


def test_the_terms_change_what_to_do(monkeypatch):
    personal, business = steps_of(account="Personal"), steps_of(account="Business")
    assert any("data sharing was turned off" in s for s in personal) and not any("data sharing was turned off" in s for s in business)
    assert any("workspace admin" in s for s in business) and not any("workspace admin" in s for s in personal)
    assert not any("terms" in s for s in steps_of(kinds=["key"]))  # a key has to be replaced, whatever the terms say

    monkeypatch.setattr(terms, "search", lambda *_: [{"url": "https://help.openai.com/a", "text": "New terms."}])
    unknown = steps_of(account="Personal")
    assert not any("The terms say" in s for s in unknown)
    assert any("Read the tool's terms yourself" in s for s in unknown)


def test_something_else_private_beside_an_exact_find_is_not_lost():
    client.post("/api/cases", json=NEW | {"kinds": ["customer", "private"]})
    [case] = client.get("/api/cases").json()
    assert case["reason"].endswith("AfterPaste also guessed that something else was private.")
    assert case["steps"][0]["text"] == cases.ASK_ABOUT_THE_REST


def test_the_analyst_can_correct_the_kind_and_keeps_their_own_steps():
    client.post("/api/cases", json=NEW | {"kinds": ["private"], "count": 1, "declared": "plans"})
    [before] = client.get("/api/cases").json()
    own = {"text": "Called the employee.", "state": "Done"}
    client.put("/api/cases/1", json={"rank": None, "kind": "staff", "steps": before["steps"] + [own]})
    [case] = client.get("/api/cases").json()
    assert (case["rank"], case["who"], case["sure"]) == ("High", "HR lead", "Set by the analyst")
    assert case["declared"] == "plans"  # the employee's answer stays
    texts = [s["text"] for s in case["steps"]]
    assert "Called the employee." in texts and "Decide if that person should be told." in texts
    assert "Decide if plans must change." not in texts

    client.put("/api/cases/1", json={"rank": None, "kind": "staff", "steps": [own]})  # same kind, so nothing comes back
    assert client.get("/api/cases").json()[0]["steps"] == [own]


def test_a_database_from_an_older_version_still_opens():
    with sqlite3.connect(cases.DB) as db:
        db.execute("""CREATE TABLE cases (id INTEGER PRIMARY KEY, time TEXT, tool TEXT, account TEXT, kinds TEXT, count INTEGER,
                      staff TEXT, rank TEXT, reason TEXT, terms TEXT, who TEXT, steps TEXT)""")
        db.execute("""INSERT INTO cases VALUES (1, '2026-12-31T10:00', 'SampleChat', 'Personal', '["customer"]', 1, 'S-104 (sample)',
                      'High', '', '{"status": "not confirmed", "quotes": []}', '', '[]')""")
        db.execute("CREATE TABLE changes (case_id INTEGER PRIMARY KEY, time TEXT, rank TEXT, steps TEXT, closed INTEGER)")
    db.close()
    client.post("/api/cases", json=NEW)
    assert client.put("/api/cases/1", json={"rank": "Low", "kind": "staff", "steps": []}).status_code == 204
    assert [c["rank"] for c in client.get("/api/cases").json()] == ["High", "Low"]


def test_disputed_cases_come_after_the_others_of_the_same_rank():
    for change in ({}, {"kinds": ["id"], "says_not_private": True}, {"kinds": ["email"]}):
        client.post("/api/cases", json=NEW | change)
    assert [(c["rank"], c["sure"]) for c in client.get("/api/cases").json()] == [
        ("High", "Exact match"), ("High", "Disputed"), ("Medium", "Exact match")]


def test_closed_cases_go_last_and_keep_their_rank():
    client.post("/api/cases", json=NEW | {"kinds": ["key"]})
    client.post("/api/cases", json=NEW | {"kinds": ["email"], "account": "Business"})
    client.put("/api/cases/1", json={"rank": None, "closed": True, "steps": []})
    assert [(c["id"], c["rank"], c["closed"]) for c in client.get("/api/cases").json()] == [(2, "Low", False), (1, "High", True)]


def test_links_use_the_article_number_only():
    assert terms.clean_url("https://help.openai.com/en/articles/123-odd-title?.pls=") == "https://help.openai.com/en/articles/123"
    assert terms.clean_url("https://help.openai.com/en/collections/1-a") == "https://help.openai.com/en/collections/1-a"


def test_staff_see_the_terms_for_both_accounts_with_one_search_each(monkeypatch):
    terms.last_try.clear()
    first = client.get("/api/terms?tool=SampleChat").json()
    assert "enabled by default" in first["Personal"]["quotes"][0]["quote"]
    assert "does not use content" in first["Business"]["quotes"][0]["quote"]
    monkeypatch.setattr(terms, "search", lambda *_: 1 / 0)  # saved now, so no second search
    assert client.get("/api/terms?tool=SampleChat").json() == first
    assert client.get("/api/terms?tool=Other").status_code == 422


def test_unconfirmed_terms_are_not_searched_again_at_once_and_never_lock_the_database(monkeypatch):
    terms.last_try.clear()
    searches, saved = [], []

    def search(tool, account):
        searches.append(account)
        if len(searches) == 2:  # someone sends a message while the second search is still running
            saved.append(client.post("/api/cases", json=NEW).status_code)
        return []

    monkeypatch.setattr(terms, "search", search)
    monkeypatch.setattr(cases, "finish", lambda *_: None)
    assert client.get("/api/terms?tool=SampleChat").json()["Personal"]["status"] == "not confirmed"
    assert client.get("/api/terms?tool=SampleChat").json() == {}
    assert len(searches) == 2 and saved == [201]


def test_a_missing_key_is_said_plainly_and_nothing_is_searched(monkeypatch):
    monkeypatch.setattr(terms, "search", REAL_SEARCH)
    monkeypatch.delenv("TAVILY_API_KEY", raising=False)
    monkeypatch.setattr(terms.httpx, "post", lambda *_, **__: 1 / 0)
    client.post("/api/cases", json=NEW)
    [case] = client.get("/api/cases").json()
    assert case["terms"]["no_key"] and case["terms"]["status"] == "not confirmed"


def test_a_guess_the_employee_calls_not_private_still_reaches_security():
    client.post("/api/cases", json=NEW | {"kinds": ["private"], "count": 1, "says_not_private": True})
    [case] = client.get("/api/cases").json()
    assert (case["rank"], case["sure"], case["who"], case["closed"]) == ("Needs check", "Disputed", "Security analyst", False)
    assert "close the case" in case["steps"][0]["text"]


def test_the_same_data_gets_other_steps_in_a_tool_with_other_terms():
    health = {"kinds": ["private"], "count": 1, "declared": "health"}
    client.post("/api/cases", json=NEW | health)
    client.post("/api/cases", json=NEW | health | {"tool": "DeskChat"})
    desk, sample = client.get("/api/cases").json()
    assert (desk["rank"], sample["rank"]) == ("High", "High")
    assert (desk["terms"]["terms_of"], sample["terms"]["terms_of"]) == ("Gemini", "ChatGPT")
    assert desk["steps"][:2] == sample["steps"][:2]  # the data decides these
    assert "up to three years" in desk["steps"][-1]["text"]  # the terms decide these
    assert "30 days" in sample["steps"][-1]["text"]


def test_google_pages_are_official_and_get_short_links():
    assert terms.is_official("https://support.google.com/gemini/answer/1", "DeskChat")
    assert not terms.is_official("https://support.google.com/gemini/answer/1", "SampleChat")
    assert terms.clean_url("https://support.google.com/gemini/answer/13594961?authuser=6&hl=en-HR") == "https://support.google.com/gemini/answer/13594961"


def test_tavily_looks_up_deletion_and_only_lines_on_the_page_are_shown(monkeypatch):
    asked = []
    page = "Before. Chats are gone within 30 days. After."

    class Reply:
        raise_for_status = lambda self: None
        json = lambda self: {"results": [
            {"url": "https://help.openai.com/x/thread/1/a", "content": "Chats are gone within 30 days.", "raw_content": page},
            {"url": "https://help.openai.com/x/community-guide/1/a", "content": "Chats are gone within 30 days.", "raw_content": page},
            {"url": "https://help.openai.com/en/articles/2-b", "content": "# Chats are gone within 30 days.\n- Chats are gone within 30 days.\n- This line is not there.\nwithin 30 days. After.", "raw_content": page},
        ]}

    monkeypatch.setenv("TAVILY_API_KEY", "test")
    monkeypatch.setattr(terms.httpx, "post", lambda *_, json, **__: asked.append(json["query"]) or Reply())
    terms.look_up_deletion.cache_clear()
    url = "/api/deleted-chats?tool=SampleChat&account="
    for _ in range(2):
        assert client.get(url + "Personal").json() == {"lines": ["Chats are gone within 30 days."], "url": "https://help.openai.com/en/articles/2"}
    assert len(asked) == 1  # asked once, then remembered
    assert client.get(url + "Rina").status_code == 422
    monkeypatch.setattr(terms.httpx, "post", lambda *_, **__: 1 / 0)
    assert client.get(url + "Business").status_code == 502
    terms.look_up_deletion.cache_clear()
