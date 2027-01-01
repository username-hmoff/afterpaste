// Runs the same name-finder as the browser, for tests.
import { AutoTokenizer, XLMRobertaForTokenClassification } from "@huggingface/transformers";
import "./embed.mjs"; // sets the folder the models are read from
import { nameFinder } from "../static/addon/names.js";

const MODEL = "newmean-ai/pii-small";
export const findNames = nameFinder(await AutoTokenizer.from_pretrained(MODEL), await XLMRobertaForTokenClassification.from_pretrained(MODEL, { dtype: "q4" }));
