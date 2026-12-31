"""Follows the messages in checker/scenarios.json all the way: the real checker runs first, then its result goes through the server."""
import json
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import app

ROOT = Path(__file__).parent.parent
client = TestClient(app, base_url="http://localhost")


@pytest.fixture(scope="module")
def checked():
    run = subprocess.run(["node", "checker/scenarios.mjs", "--json"], cwd=ROOT, capture_output=True, encoding="utf-8", check=True)
    return json.loads(run.stdout)


def case_for(s, answer):
    new = {"tool": "SampleChat", "account": s["account"], "kinds": s["found"], "count": s["count"], "says_not_private": False, "declared": answer}
    assert client.post("/api/cases", json=new).status_code == 201
    return max(client.get("/api/cases").json(), key=lambda c: c["id"])


def test_every_private_message_ends_in_the_expected_case(checked):
    for s in (s for s in checked if "kinds" in s):
        case = case_for(s, s["answer"])
        assert case["rank"] == s["rank"], s["text"]
        assert s["who"] in case["who"].split(", "), s["text"]


def test_without_an_answer_the_analyst_is_told_what_to_ask(checked):
    for s in (s for s in checked if s.get("answer")):
        case = case_for(s, None)
        assert case["rank"] == "Needs check" or "something else was private" in case["reason"], s["text"]
        assert case["steps"][0]["text"].startswith("Ask the employee"), s["text"]
