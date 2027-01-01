import pytest

import cases
import terms


@pytest.fixture(autouse=True)
def no_real_search(monkeypatch, tmp_path):
    """Tests use their own database and never call Tavily or Groq."""
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    terms.ask_model.cache_clear()
    monkeypatch.setattr(cases, "DB", tmp_path / "test.db")
    page = "Intro. " + " ".join(quote for sample in terms.SAMPLE.values() for quote, _ in sample.values())
    monkeypatch.setattr(terms, "search", lambda tool, account: [{"url": f"https://{terms.TOOLS[tool]['site']}/a", "title": "Page", "text": page}])
