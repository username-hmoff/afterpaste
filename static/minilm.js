// Loads MiniLM into the browser from this laptop. Nothing typed on the page leaves the browser.
import { env, pipeline } from "/vendor/transformers/transformers.min.js";

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = "/models/";
env.backends.onnx.wasm.wasmPaths = {
  mjs: "/vendor/ort/ort-wasm-simd-threaded.asyncify.mjs",
  wasm: "/vendor/ort/ort-wasm-simd-threaded.asyncify.wasm",
};

const minilm = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { device: "wasm", dtype: "q8" });

export async function embed(sentences) {
  const rows = [];
  for (const s of sentences) rows.push((await minilm([s], { pooling: "mean", normalize: true })).tolist()[0]);
  return rows;
}
