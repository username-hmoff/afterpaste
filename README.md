# AfterPaste

AfterPaste helps when staff paste company data into AI tools nobody approved. It warns the person before sending, and helps the security analyst decide what to do if the data is sent anyway.

Hack The New Year 2027, Track 2: Shadow AI. Team Hehehehe (solo).

**Status (Dec 31, 2026):** the paste page and its checker run. Cases, Tavily and Nebius are not built yet.

## The problem

A company approves one AI assistant, but staff use others too. Most of that use is harmless. Sometimes a customer's details, a key or an unreleased project goes in with it, and security doesn't know which tool was used, what was shared or how serious it is.

## The gap

Many tools try to find or block risky pastes. AfterPaste is about the decision around the paste. How serious it is depends on the AI tool's own terms, and those can differ between a personal and a business account. Someone has to look that up by hand.

## Example

Ana pastes a customer's name and email into her personal account on an AI chat tool.

1. Rules in the browser find the name and email. The page says "Not sent yet".
2. Ana can send a safe copy with `[CUSTOMER_1]` in place of the name. The browser puts the real name back into the reply.
3. She can also use the approved tool, report a false alarm, or send it as is. Sending as is opens a case, and she is told what security will see.
4. The analyst sees the tool, account type, type of data, a rank with the reason, and suggested steps. The analyst decides what to do and can change the rank or the steps. The message itself is never shown.

## How it will work

| Part | Job |
|---|---|
| Browser rules | Look for keys, customers from a made-up list, emails and project codenames. The pasted text stays in the browser. |
| Small model in the browser | MiniLM reads the sentences where the rules found nothing and guesses if they are private. We trained a small part on top of it with made-up sentences. |
| Tavily | Look up unfamiliar AI tools and search for each tool's terms. |
| Model on Nebius | Quote what the terms say about training, storage and deletion for each account type. |
| Quote check | Code confirms each quote is on the page. If not, the answer is "unknown". |
| Ranking | Keys are always high. Other data is high if the tool may train on it or the terms are unknown, and medium if not. |

Stack: Python, FastAPI, plain HTML/CSS/JS, MiniLM through Transformers.js, pytest and Node's test runner. SQLite is planned for the cases.

## Run it

You need Python 3.14 and Node 24. In PowerShell:

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
npm install
npm run model
.venv\Scripts\python -m uvicorn app:app
```

Then open http://localhost:8000. `npm run model` downloads MiniLM (23 MB) once.

Tests: `npm test` and `.venv\Scripts\python -m pytest`. Retrain the small model: `npm run train`.

## Small model results (Dec 31, 2026)

Trained on 160 made-up sentences and tested on 50 others: it caught 24 of 25 private ones and raised 2 false alarms in 25 harmless ones. The same author wrote both sets, so expect lower results on real messages.

## Privacy rules

- Pasted text is never sent to the backend, saved or logged.
- Pastes never go to Tavily or Nebius.
- A case holds a staff code instead of a name.
- This project uses made-up data only.

## Limits

- The rules and the small model will miss some text, and the small model sometimes flags harmless text. It only gives a guess, so the page says so.
- The small model is trained on English only.
- It runs on a mock chat page. Using it on real AI sites would need a browser extension.
- The quote check shows that a sentence is on the page. It does not prove the sentence was understood correctly, so a person still decides.

## Plan

- [x] Paste page with warning and safe copy
- [ ] Case list and case page with suggested steps
- [ ] Tavily search for a tool's terms
- [ ] Results from 20 made-up test cases
- [ ] Nebius reads the terms (waiting for account approval)
- [ ] Page showing which AI tools staff use

Progress is in [CHANGELOG.md](CHANGELOG.md).

## How I work with AI

I work on this hand in hand with Claude. I decide what gets built and how it should behave, and I review the work. Claude helped research and draft the idea and these documents, and AI coding tools will help write the code. The organizers confirmed that AI tools are allowed.
