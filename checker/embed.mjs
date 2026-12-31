// Runs the same MiniLM file as the browser, for training and tests.
import { env, pipeline } from "@huggingface/transformers";
import { fileURLToPath } from "node:url";

env.allowRemoteModels = false;
env.localModelPath = fileURLToPath(new URL("../models/", import.meta.url));

const minilm = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });

export async function embed(sentences) {
  const rows = [];
  // One at a time: padding a batch changes the numbers slightly in the compressed model.
  for (const s of sentences) rows.push((await minilm([s], { pooling: "mean", normalize: true })).tolist()[0]);
  return rows;
}
