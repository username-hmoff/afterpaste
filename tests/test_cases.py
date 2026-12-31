import httpx
import pytest
from fastapi.testclient import TestClient

import cases
import terms
from app import app

client = TestClient(app, base_url="http://localhost")
TRAINING = terms.SAMPLE_QUOTES["Personal"]["Training"]
NEW = {"tool": "SampleChat", "account": "Personal", "kinds": ["customer", "email"], "count": 2, "says_not_private": False}


@pytest.fixture(autouse=True)
def no_real_search(monkeypatch, tmp_path):
    """Tests use their own database and never spend Tavily credits."""
    monkeypatch.setattr(cases, "DB", tmp_path / "test.db")
    page = "Intro. " + " ".join(q for a in terms.SAMPLE_QUOTES.values() for q in a.values())
    monkeypatch.setattr(terms, "search", lambda tool: [{"url": "https://help.openai.com/a", "title": "Page", "text": page}])


def rank(kinds, count=1, account="Business", confirmed=True, declared=None):
    return cases.rank(kinds, count, account, confirmed, declared)[0]


def test_rank_rules():
    assert rank(["key"]) == "High"
    assert rank(["customer"]) == "Medium"
    assert rank(["project"]) == "Medium"
    assert rank(["id"]) == "Medium"
    assert rank(["email"]) == "Low"
    assert rank(["phone"]) == "Low"
    assert rank(["email", "customer"]) == "Medium"  # the most serious kind counts


def test_rank_goes_up_one_level_at_most():
    assert rank(["customer"], account="Personal") == "High"
    assert rank(["customer"], confirmed=False) == "High"
    assert rank(["customer"], count=10) == "High"
    assert rank(["customer"], count=9) == "Medium"
    assert rank(["email"], count=50, account="Personal", confirmed=False) == "Medium"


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
    assert case["reason"] == "Customer data starts at Medium. Raised one level: it went to a personal account."
    assert case["terms"]["status"] == "checked"
    assert case["terms"]["quotes"][0] == {"topic": "Training", "quote": TRAINING, "url": "https://help.openai.com/a"}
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


def test_changed_terms_are_not_confirmed_and_raise_the_rank(monkeypatch):
    monkeypatch.setattr(terms, "search", lambda tool: [{"url": "https://help.openai.com/a", "title": "", "text": "New terms."}])
    client.post("/api/cases", json=NEW | {"account": "Business"})
    [case] = client.get("/api/cases").json()
    assert case["terms"]["status"] == "not confirmed"
    assert case["rank"] == "High"
    assert "could not be confirmed" in case["reason"]


def test_failed_search_uses_the_saved_copy_and_says_so(monkeypatch):
    client.post("/api/cases", json=NEW)

    def fail(tool):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(terms, "search", fail)
    client.post("/api/cases", json=NEW)
    client.post("/api/cases", json=NEW | {"account": "Business"})
    by_id = {c["id"]: c for c in client.get("/api/cases").json()}
    assert [by_id[i]["terms"]["status"] for i in (1, 2, 3)] == ["checked", "saved copy", "not confirmed"]


def test_one_missing_sentence_means_not_confirmed_and_the_saved_copy_is_dropped(monkeypatch):
    client.post("/api/cases", json=NEW)
    monkeypatch.setattr(terms, "search", lambda tool: [{"url": "https://help.openai.com/a", "text": TRAINING}])
    client.post("/api/cases", json=NEW)
    monkeypatch.setattr(terms, "search", lambda tool: None)  # now the search itself fails
    client.post("/api/cases", json=NEW)
    by_id = {c["id"]: c["terms"] for c in client.get("/api/cases").json()}
    assert [by_id[i]["status"] for i in (1, 2, 3)] == ["checked", "not confirmed", "not confirmed"]
    assert [bool(q["quote"]) for q in by_id[2]["quotes"]] == [True, False, False]  # what was found is still shown


def test_an_unexpected_error_never_leaves_a_case_checking(monkeypatch):
    monkeypatch.setattr(terms, "search", lambda tool: None)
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
    cases.change(case_id, cases.Changes(rank="Low", steps=[]))
    cases.finish(case_id, new)
    assert cases.all_cases()[0]["rank"] == "Low"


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
    assert cases.advice(["email", "phone"], 100, False)[0] == "Privacy lead"
    assert cases.advice(["email"], 99, False)[0] == "Security analyst"


def test_every_serious_kind_keeps_its_owner_and_steps():
    who, steps = cases.advice(["key", "customer", "id"], 3, False)
    assert who == "Key's owner, Privacy lead"
    assert "Check if it was used." in steps
    assert steps.count("Decide if it must be reported.") == 1
    assert any("block the card" in step for step in steps)


def test_a_disputed_case_stays_as_serious_as_it_could_be():
    client.post("/api/cases", json=NEW | {"kinds": ["id"], "count": 500, "says_not_private": True})
    [case] = client.get("/api/cases").json()
    assert (case["rank"], case["sure"], case["who"]) == ("High", "Disputed", "Privacy lead")
    assert case["steps"][0]["text"].startswith("Check with the employee why")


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
