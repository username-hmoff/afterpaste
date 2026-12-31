"""Starts AfterPaste. Run: .venv\\Scripts\\python -m uvicorn app:app --reload"""
import mimetypes
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).parent

# Windows can report the wrong type for these, and browsers then refuse to run them.
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/javascript", ".mjs")
mimetypes.add_type("application/wasm", ".wasm")

app = FastAPI(title="AfterPaste")

# MiniLM and the library that runs it come from this laptop, so checking a paste needs no outside site.
app.mount("/vendor/transformers", StaticFiles(directory=ROOT / "node_modules/@huggingface/transformers/dist"))
app.mount("/vendor/ort", StaticFiles(directory=ROOT / "node_modules/onnxruntime-web/dist"))
app.mount("/models", StaticFiles(directory=ROOT / "models"))
app.mount("/", StaticFiles(directory=ROOT / "static", html=True))
