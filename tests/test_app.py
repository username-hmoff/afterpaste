from fastapi.testclient import TestClient

from app import app

client = TestClient(app)


def test_page_model_and_library_are_served_from_this_laptop():
    for path, kind in {
        "/": "text/html",
        "/paste.js": "text/javascript",
        "/head.json": "application/json",
        "/vendor/transformers/transformers.min.js": "text/javascript",
        "/vendor/ort/ort-wasm-simd-threaded.asyncify.mjs": "text/javascript",
        "/vendor/ort/ort-wasm-simd-threaded.asyncify.wasm": "application/wasm",
        "/models/Xenova/all-MiniLM-L6-v2/onnx/model_quantized.onnx": "",
    }.items():
        res = client.get(path)
        assert res.status_code == 200, path
        assert res.headers["content-type"].startswith(kind), path


def test_backend_has_no_place_to_send_a_paste():
    assert client.post("/", content="Ana Cruz").status_code == 405


def test_env_file_is_not_served():
    assert client.get("/.env").status_code == 404
    assert client.get("/..%2f.env").status_code == 404
