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


def rank(kinds, count=1, account="Business", confirmed=True, says_not_private=False):
    return cases.rank(kinds, count, account, confirmed, says_not_private)[0]


def test_rank_rules():
    assert rank(["key"]) == "High"
    assert rank(["customer"]) == "Medium"
    assert rank(["project"]) == "Medium"
    assert rank(["email"]) == "Low"
    assert rank(["email", "customer"]) == "Medium"  # the most serious kind counts


def test_rank_goes_up_one_level_at_most():
    assert rank(["customer"], account="Personal") == "High"
    assert rank(["customer"], confirmed=False) == "High"
    assert rank(["customer"], count=10) == "High"
    assert rank(["customer"], count=9) == "Medium"
    assert rank(["email"], count=50, account="Personal", confirmed=False) == "Medium"


def test_guesses_and_false_alarms_are_never_ranked_by_code():
    assert rank(["private"], count=50, account="Personal") == "Needs check"
    assert rank(["customer"], says_not_private=True) == "Needs check"
    assert rank(["key"], says_not_private=True) == "High"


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
