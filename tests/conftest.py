import pytest

import cases
import terms


@pytest.fixture(autouse=True)
def no_real_search(monkeypatch, tmp_path):
    """Tests use their own database and never spend Tavily credits."""
    monkeypatch.setattr(cases, "DB", tmp_path / "test.db")
    page = "Intro. " + " ".join(quote for sample in terms.SAMPLE.values() for quote, _ in sample.values())
    monkeypatch.setattr(terms, "search", lambda *_: [{"url": f"https://{terms.TOOLS[_[0]]['site']}/a", "title": "Page", "text": page}])
