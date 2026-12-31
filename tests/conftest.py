import pytest

import cases
import terms


@pytest.fixture(autouse=True)
def no_real_search(monkeypatch, tmp_path):
    """Tests use their own database and never spend Tavily credits."""
    monkeypatch.setattr(cases, "DB", tmp_path / "test.db")
    page = "Intro. " + " ".join(q for a in terms.SAMPLE_QUOTES.values() for q in a.values())
    monkeypatch.setattr(terms, "search", lambda tool: [{"url": "https://help.openai.com/a", "title": "Page", "text": page}])
