// Loads MiniLM into the browser from this laptop. Nothing typed on the page leaves the browser.
// As an extension, this file has its own address, so the server's address must be written out.
const server = location.origin;
export const transformers = await import(`${server}/vendor/transformers/transformers.min.js`); // the name-finder uses it too
const { env, pipeline } = transformers;

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = "/models/";
env.backends.onnx.wasm.wasmPaths = {
  mjs: `${server}/vendor/ort/ort-wasm-simd-threaded.asyncify.mjs`,
  wasm: `${server}/vendor/ort/ort-wasm-simd-threaded.asyncify.wasm`,
};

const minilm = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { device: "wasm", dtype: "q8" });

const numbersFor = async (sentence) => (await minilm([sentence], { pooling: "mean", normalize: true })).tolist()[0];
await numbersFor("The first run is slow, so do it before anyone types.");

// Remembers the last message's sentences in this page's memory only, so a long message is fast to check again after a small edit.
let last = new Map();
export async function embed(sentences) {
  const now = new Map();
  let started = performance.now();
  for (const s of sentences) {
    if (!now.has(s)) now.set(s, last.get(s) ?? (await numbersFor(s)));
    if (performance.now() - started < 50) continue;
    await new Promise((next) => setTimeout(next)); // lets the page react, for example to Escape
    started = performance.now();
  }
  last = now;
  return sentences.map((s) => now.get(s));
}
