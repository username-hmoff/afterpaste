# AfterPaste and OWASP

OWASP is a nonprofit that publishes free security guides. Many security teams use them to name and compare risks.

A mentor suggested we use OWASP after Round 2. We read these two guides on January 1, 2027:

- [GenAI Data Security Risks and Mitigations 2026](https://genai.owasp.org/resource/owasp-genai-data-security-risks-mitigations-2026/), 21 data risks named DSGAI01 to DSGAI21
- [Top 10 for LLM Applications 2026](https://genai.owasp.org/top-10-for-llm-applications-2026/), 10 risks named LLM01 to LLM10

## The risk we work on

**DSGAI03, Shadow AI & Unsanctioned Data Flows** (page 24). OWASP describes it as employees who "use unapproved GenAI SaaS" and paste sensitive prompts, documents and code into it. Every AfterPaste case is this type of risk, so the security page names it.

| What OWASP suggests for DSGAI03 | What AfterPaste does |
|---|---|
| Send only the data the task needs, and anonymize it where possible | The safe copy puts labels like `[CUSTOMER_1]` in place of the private words |
| Offer a safe, approved AI tool | "Use the company AI" is on every warning. Here it opens a sample page. |
| Give guidance on what to remove and how to use AI safely | The warning says what was found, before anything is sent |
| Detect sensitive data going to unapproved AI tools | Rules and a small model check typed messages, on two sample chats |

What OWASP also suggests, and AfterPaste does **not** do: write the company's AI policy, find which AI tools staff use, keep a list of approved ones, check vendors and their contracts, or block uploads.

## Risks inside our own app

A tool that reads web pages and uses a model has risks too.

| Risk | What we do | What is missing |
|---|---|---|
| LLM01 Prompt Injection | The model that reads the terms can only answer with a sentence number and a meaning from our list. Code checks both. It can't write text, run anything or see a case. We hid a harmful line in a terms page, in two versions. Both times code refused the answer and the sample was used. | Two tries are a small test. A harmful line on the tool's own official page could still be picked as a quote. |
| LLM02 Sensitive Information Disclosure | AfterPaste never sends the message to its server or to Tavily. "Use the company AI" copies it to the clipboard, for the person to paste. The server refuses any field that is not on a short list. | There is no sign-in yet, so the server only answers on this laptop. |
| LLM03 Excessive Agency | AfterPaste only suggests. A person decides every step and can change the rank. | |
| LLM06 Unbounded Consumption | One search per saved case, with a time limit. Terms that could not be confirmed are searched for staff at most every 10 minutes for each account type. | No limit yet on how many cases one person can open. |
| LLM07 Misinformation | The model picks a sentence but can't write one. A quote is shown only if code finds the same words on the tool's own page. If not, it says "Not confirmed". | A real quote can still be misunderstood. |

The other five (supply chain, model poisoning, hidden context, embeddings, output handling) were not studied for this prototype.

This is our own reading. OWASP has not reviewed or approved AfterPaste.
