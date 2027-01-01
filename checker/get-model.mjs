// Downloads the two small models once into models/, so the app never needs the internet to check a paste.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

const SMALL_FILES = ["config.json", "tokenizer.json", "tokenizer_config.json"];
const MODELS = [
  { name: "Xenova/all-MiniLM-L6-v2", version: "main", files: [...SMALL_FILES, "onnx/model_quantized.onnx"] },
  { name: "newmean-ai/pii-small", version: "1c272b3335bb8ed24efcccab41fff6e761707d31", files: [...SMALL_FILES, "onnx/model_q4.onnx"] },
];

for (const { name, version, files } of MODELS)
  for (const file of files) {
    const path = new URL(`../models/${name}/${file}`, import.meta.url);
    if (existsSync(path)) continue;
    const res = await fetch(`https://huggingface.co/${name}/resolve/${version}/${file}`);
    if (!res.ok) throw new Error(`${name} ${file}: HTTP ${res.status}`);
    mkdirSync(new URL(".", path), { recursive: true });
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
    console.log("downloaded", name, file);
  }
