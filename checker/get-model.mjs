// Downloads MiniLM once into models/, so the app never needs the internet to check a paste.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

const MODEL = "Xenova/all-MiniLM-L6-v2";
const FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model_quantized.onnx"];

for (const file of FILES) {
  const path = new URL(`../models/${MODEL}/${file}`, import.meta.url);
  if (existsSync(path)) continue;
  const res = await fetch(`https://huggingface.co/${MODEL}/resolve/main/${file}`);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  mkdirSync(new URL(".", path), { recursive: true });
  writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  console.log("downloaded", file);
}
