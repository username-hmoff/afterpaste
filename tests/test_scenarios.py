"""The rank and owner for the messages in checker/scenarios.json. `npm run scenarios` runs the browser half."""
import json
from pathlib import Path

import pytest

import cases

ALL = json.loads((Path(__file__).parent.parent / "checker/scenarios.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("s", [s for s in ALL if "kinds" in s], ids=lambda s: s["text"][:40])
def test_rank_and_owner(s):
    count = len(s["kinds"])
    assert cases.rank(s["kinds"], count, s["account"], True, s["answer"])[0] == s["rank"]
    assert s["who"] in cases.advice(s["kinds"], count, False, s["answer"])[0].split(", ")
