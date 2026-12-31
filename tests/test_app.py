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


def test_the_chat_works_alone_and_afterpaste_is_one_added_line():
    plain = client.get("/samplechat").text.splitlines()
    added = client.get("/samplechat-with-afterpaste").text.splitlines()
    assert "addon" not in "".join(plain)
    assert [line for line in added if line not in plain] == ['<script type="module" src="/addon/addon.js"></script>']


def test_backend_has_no_place_to_send_a_paste():
    for path in ("/", "/samplechat", "/samplechat-with-afterpaste", "/company-ai"):
        assert client.post(path, content="Ana Cruz").status_code == 405, path


def test_other_host_names_are_refused():
    assert client.get("/api/cases", headers={"Host": "other.example"}).status_code == 400


def test_env_file_is_not_served():
    assert client.get("/.env").status_code == 404
    assert client.get("/..%2f.env").status_code == 404
