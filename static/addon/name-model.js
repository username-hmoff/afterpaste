// Loads the name-finder into the browser from this laptop, with the same library as MiniLM.
import { transformers } from "./minilm.js";
import { nameFinder } from "./names.js";

const MODEL = "newmean-ai/pii-small";
const [tokenizer, model] = await Promise.all([
  transformers.AutoTokenizer.from_pretrained(MODEL),
  transformers.XLMRobertaForTokenClassification.from_pretrained(MODEL, { device: "wasm", dtype: "q4" }),
]);
export const findNames = nameFinder(tokenizer, model);
await findNames("The first run is slow, so do it before anyone types.");
