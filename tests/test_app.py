import pytest
from fastapi.testclient import TestClient

from app import app

client = TestClient(app, base_url="http://localhost")


def test_page_model_and_library_are_served_from_this_laptop():
    for path, kind in {
        "/": "text/html",
        "/addon/addon.js": "text/javascript",
        "/addon/head.json": "application/json",
        "/vendor/transformers/transformers.min.js": "text/javascript",
        "/vendor/ort/ort-wasm-simd-threaded.asyncify.mjs": "text/javascript",
        "/vendor/ort/ort-wasm-simd-threaded.asyncify.wasm": "application/wasm",
        "/models/Xenova/all-MiniLM-L6-v2/onnx/model_quantized.onnx": "",
    }.items():
        res = client.get(path)
        assert res.status_code == 200, path
        assert res.headers["content-type"].startswith(kind), path


@pytest.mark.parametrize("chat", ["/samplechat", "/deskchat"])
def test_each_chat_works_alone_and_afterpaste_is_one_added_line(chat):
    plain = client.get(chat).text.splitlines()
    added = client.get(f"{chat}-with-afterpaste").text.splitlines()
    assert "addon" not in "".join(plain)
    assert [line for line in added if line not in plain] == ['<script type="module" src="/addon/addon.js"></script>']


def test_the_extension_only_runs_on_our_own_sample_chats():
    pages = client.get("/addon/manifest.json").json()["content_scripts"][0]["matches"]
    assert pages == ["http://localhost:8000/samplechat", "http://localhost:8000/deskchat"]


def test_backend_has_no_place_to_send_a_paste():
    for path in ("/", "/samplechat", "/samplechat-with-afterpaste", "/deskchat", "/company-ai"):
        assert client.post(path, content="Ana Cruz").status_code == 405, path


def test_other_host_names_are_refused():
    assert client.get("/api/cases", headers={"Host": "other.example"}).status_code == 400


def test_env_file_is_not_served():
    assert client.get("/.env").status_code == 404
    assert client.get("/..%2f.env").status_code == 404
